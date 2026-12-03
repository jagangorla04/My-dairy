import { env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiSuccessResponse } from '../src/types/api';

function extractCookie(response: Response): string {
  const setCookie = response.headers.get('Set-Cookie') ?? '';
  const match = setCookie.match(/my_dairy_session=([^;]+)/);
  if (!match || !match[1]) {
    throw new Error('Missing session cookie');
  }
  return `my_dairy_session=${match[1]}`;
}

describe('Phase 2 Audit Hardening (Rates, Pending/Missed, Duplicate Payments, Reconciliation)', () => {
  let ownerCookie = '';
  let ownerCsrf = '';

  beforeAll(async () => {
    const setupRes = await SELF.fetch('http://localhost/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'audit_owner',
        fullName: 'Audit Owner',
        password: 'AuditPassword123!',
      }),
    });
    expect(setupRes.status).toBe(201);
    ownerCookie = extractCookie(setupRes);
    const body = (await setupRes.json()) as ApiSuccessResponse<{ csrfToken: string }>;
    ownerCsrf = body.data.csrfToken;
  });

  it('handles pending vs missed (skipped) deliveries without overwriting skipped rows during bulk-default', async () => {
    // Create two active customers
    const c1Res = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        fullName: 'Customer Pending',
        morningMl: 1000,
        eveningMl: 0,
        ratePerLiterPaise: 6000,
      }),
    });
    const c1 = ((await c1Res.json()) as ApiSuccessResponse<{ customer: { id: string } }>).data
      .customer;

    const c2Res = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        fullName: 'Customer Skipped',
        morningMl: 1500,
        eveningMl: 0,
        ratePerLiterPaise: 6000,
      }),
    });
    const c2 = ((await c2Res.json()) as ApiSuccessResponse<{ customer: { id: string } }>).data
      .customer;

    // Mark Customer 2 as missed/skipped for 2026-10-05 morning
    const skipRes = await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: c2.id,
        deliveryDate: '2026-10-05',
        session: 'morning',
        quantityMl: 1500,
        status: 'skipped',
        notes: 'Customer out of town',
      }),
    });
    expect(skipRes.status).toBe(200);

    // Check session list: c1 is pending (deliveryId null, status null), c2 is skipped (0 ml, 0 paise)
    const beforeBulk = await SELF.fetch(
      'http://localhost/api/deliveries?date=2026-10-05&session=morning',
      { headers: { Cookie: ownerCookie } }
    );
    const beforeItems = (
      (await beforeBulk.json()) as ApiSuccessResponse<{
        items: Array<{
          customerId: string;
          deliveryId: string | null;
          status: string | null;
          quantityMl: number | null;
          amountPaise: number | null;
        }>;
      }>
    ).data.items;

    const c1Before = beforeItems.find((i) => i.customerId === c1.id);
    const c2Before = beforeItems.find((i) => i.customerId === c2.id);
    expect(c1Before?.deliveryId).toBeNull();
    expect(c1Before?.status).toBeNull();
    expect(c2Before?.status).toBe('skipped');
    expect(c2Before?.quantityMl).toBe(0);
    expect(c2Before?.amountPaise).toBe(0);

    // Bulk-default marks ONLY pending c1, leaving skipped c2 untouched
    const bulkRes = await SELF.fetch('http://localhost/api/deliveries/bulk-default', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({ deliveryDate: '2026-10-05', session: 'morning' }),
    });
    expect(bulkRes.status).toBe(200);
    const bulkData = ((await bulkRes.json()) as ApiSuccessResponse<{ recordedCount: number }>).data;
    expect(bulkData.recordedCount).toBe(1);

    const summaryRes = await SELF.fetch(
      'http://localhost/api/reports/summary?date=2026-10-05&month=2026-10',
      { headers: { Cookie: ownerCookie } }
    );
    const summary = ((await summaryRes.json()) as ApiSuccessResponse<{
      todayMorning: { litersMl: number; amountPaise: number; recordedCount: number };
    }>).data;
    expect(summary.todayMorning.litersMl).toBe(1000);
    expect(summary.todayMorning.amountPaise).toBe(6000);
    expect(summary.todayMorning.recordedCount).toBe(2);
  });

  it('preserves historical rates for past/backdated deliveries and records customer rate history', async () => {
    const custRes = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        fullName: 'Rate History Customer',
        morningMl: 1000,
        eveningMl: 0,
        ratePerLiterPaise: 6000,
      }),
    });
    const custId = ((await custRes.json()) as ApiSuccessResponse<{ customer: { id: string } }>).data
      .customer.id;

    // Delivery on 2026-11-05 at ₹60/L
    const del1Res = await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        deliveryDate: '2026-11-05',
        session: 'morning',
        quantityMl: 1000,
        status: 'delivered',
      }),
    });
    expect(del1Res.status).toBe(200);
    const del1Data = ((await del1Res.json()) as ApiSuccessResponse<{
      id: string;
      amountPaise: number;
      ratePerLiterPaise: number;
    }>).data;
    expect(del1Data.ratePerLiterPaise).toBe(6000);
    expect(del1Data.amountPaise).toBe(6000);

    // Update customer rate to ₹70/L effective from 2026-11-15
    const patchRes = await SELF.fetch(`http://localhost/api/customers/${custId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        ratePerLiterPaise: 7000,
        effectiveFrom: '2026-11-15',
      }),
    });
    expect(patchRes.status).toBe(200);

    // Backdated delivery on 2026-11-10 still uses historical ₹60/L
    const delBackdatedRes = await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        deliveryDate: '2026-11-10',
        session: 'morning',
        quantityMl: 1000,
        status: 'delivered',
      }),
    });
    expect(delBackdatedRes.status).toBe(200);
    const delBackdated = ((await delBackdatedRes.json()) as ApiSuccessResponse<{
      amountPaise: number;
      ratePerLiterPaise: number;
    }>).data;
    expect(delBackdated.ratePerLiterPaise).toBe(6000);

    // Delivery on 2026-11-20 uses new ₹70/L
    const delNewRes = await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        deliveryDate: '2026-11-20',
        session: 'morning',
        quantityMl: 1000,
        status: 'delivered',
      }),
    });
    expect(delNewRes.status).toBe(200);
    const delNew = ((await delNewRes.json()) as ApiSuccessResponse<{
      amountPaise: number;
      ratePerLiterPaise: number;
    }>).data;
    expect(delNew.ratePerLiterPaise).toBe(7000);
    expect(delNew.amountPaise).toBe(7000);

    // Earlier 2026-11-05 record in DB remains untouched at 6000 paise
    const row = await env.DB.prepare(
      'SELECT rate_per_liter_paise, amount_paise FROM deliveries WHERE id = ?1'
    )
      .bind(del1Data.id)
      .first<{ rate_per_liter_paise: number; amount_paise: number }>();
    expect(row).toEqual({ rate_per_liter_paise: 6000, amount_paise: 6000 });

    // Rate history endpoint lists both rates
    const histRes = await SELF.fetch(`http://localhost/api/customers/${custId}/rate-history`, {
      headers: { Cookie: ownerCookie },
    });
    expect(histRes.status).toBe(200);
    const histData = ((await histRes.json()) as ApiSuccessResponse<{
      history: Array<{ ratePerLiterPaise: number; effectiveFrom: string }>;
    }>).data;
    expect(histData.history.length).toBe(2);
    expect(histData.history[0]?.ratePerLiterPaise).toBe(7000);
    expect(histData.history[1]?.ratePerLiterPaise).toBe(6000);
  });

  it('prevents duplicate cash payments and reconciles pre-bill payments, overpayments, and finalized locks', async () => {
    const custRes = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        fullName: 'Reconcile Customer',
        morningMl: 1000,
        eveningMl: 0,
        ratePerLiterPaise: 6000,
      }),
    });
    const custId = ((await custRes.json()) as ApiSuccessResponse<{ customer: { id: string } }>).data
      .customer.id;

    // 1. Pre-bill advance cash payment of ₹100.00 (10000 paise) in 2026-08 with idempotencyKey
    const idempKey = 'pay-req-unique-0001';
    const pay1 = await SELF.fetch('http://localhost/api/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        billingMonth: '2026-08',
        amountPaise: 10000,
        paymentDate: '2026-08-02',
        notes: 'Advance cash',
        idempotencyKey: idempKey,
      }),
    });
    expect(pay1.status).toBe(201);

    // 2. Duplicate retry with same idempotencyKey is rejected with 409 CONFLICT
    const payDup = await SELF.fetch('http://localhost/api/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        billingMonth: '2026-08',
        amountPaise: 10000,
        paymentDate: '2026-08-02',
        notes: 'Advance cash',
        idempotencyKey: idempKey,
      }),
    });
    expect(payDup.status).toBe(409);
    const dupBody = (await payDup.json()) as ApiErrorResponse;
    expect(dupBody.error.code).toBe('CONFLICT');

    // 3. Duplicate submission without idempotencyKey within 60s is also blocked
    const payNoKey1 = await SELF.fetch('http://localhost/api/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        billingMonth: '2026-08',
        amountPaise: 2000,
        paymentDate: '2026-08-03',
        notes: 'Extra cash',
      }),
    });
    expect(payNoKey1.status).toBe(201);

    const payNoKey2 = await SELF.fetch('http://localhost/api/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        billingMonth: '2026-08',
        amountPaise: 2000,
        paymentDate: '2026-08-03',
        notes: 'Extra cash',
      }),
    });
    expect(payNoKey2.status).toBe(409);

    // 4. Record 2026-08 delivery of ₹60.00 (6000 paise); total paid is ₹120.00 -> -₹60.00 advance credit!
    await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        deliveryDate: '2026-08-05',
        session: 'morning',
        quantityMl: 1000,
        status: 'delivered',
      }),
    });

    const genAugRes = await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({ month: '2026-08' }),
    });
    expect(genAugRes.status).toBe(200);
    const augBills = (
      (await genAugRes.json()) as ApiSuccessResponse<{
        bills: Array<{
          id: string;
          customerId: string;
          milkAmountPaise: number;
          cashPaidPaise: number;
          balanceDuePaise: number;
          status: string;
        }>;
      }>
    ).data.bills;

    const augBill = augBills.find((b) => b.customerId === custId);
    expect(augBill).toMatchObject({
      milkAmountPaise: 6000,
      cashPaidPaise: 12000,
      balanceDuePaise: -6000,
      status: 'paid',
    });

    // Pre-bill cash payments are now linked to monthly_bill_id
    const linkedPayments = await env.DB.prepare(
      'SELECT COUNT(*) AS linked FROM cash_payments WHERE customer_id = ?1 AND billing_month = ?2 AND monthly_bill_id = ?3'
    )
      .bind(custId, '2026-08', augBill!.id)
      .first<{ linked: number }>();
    expect(linkedPayments?.linked).toBe(2);

    // Delivery modification is blocked because 2026-08 bill is 'paid'
    const lockedDeliveryRes = await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        deliveryDate: '2026-08-06',
        session: 'morning',
        quantityMl: 1000,
        status: 'delivered',
      }),
    });
    expect(lockedDeliveryRes.status).toBe(409);

    // 5. In 2026-09, record ₹90.00 delivery; advance -₹60.00 carries forward -> balance due = ₹30.00 (3000 paise)
    await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId: custId,
        deliveryDate: '2026-09-01',
        session: 'morning',
        quantityMl: 1500,
        status: 'delivered',
      }),
    });

    const genSepRes = await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({ month: '2026-09' }),
    });
    const sepBills = (
      (await genSepRes.json()) as ApiSuccessResponse<{
        bills: Array<{
          customerId: string;
          milkAmountPaise: number;
          previousDuePaise: number;
          totalDuePaise: number;
          cashPaidPaise: number;
          balanceDuePaise: number;
          status: string;
        }>;
      }>
    ).data.bills;
    const sepBill = sepBills.find((b) => b.customerId === custId);
    expect(sepBill).toMatchObject({
      milkAmountPaise: 9000,
      previousDuePaise: -6000,
      totalDuePaise: 3000,
      cashPaidPaise: 0,
      balanceDuePaise: 3000,
      status: 'open',
    });

    // 6. Audit logs endpoint is accessible to Owner and contains expected entries
    const auditRes = await SELF.fetch('http://localhost/api/audit-logs', {
      headers: { Cookie: ownerCookie },
    });
    expect(auditRes.status).toBe(200);
    const auditLogs = ((await auditRes.json()) as ApiSuccessResponse<{
      logs: Array<{ action: string }>;
    }>).data.logs;
    expect(auditLogs.some((l) => l.action === 'CUSTOMER_RATE_CHANGED')).toBe(true);
    expect(auditLogs.some((l) => l.action === 'CASH_PAYMENT_RECORDED')).toBe(true);
  });
});
