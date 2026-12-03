import { env, SELF } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ApiSuccessResponse } from '../src/types/api';

function extractSessionCookie(response: Response): string {
  const setCookie = response.headers.get('Set-Cookie') ?? '';
  const match = setCookie.match(/my_dairy_session=([^;]+)/);
  if (!match || !match[1]) {
    throw new Error('Expected my_dairy_session Set-Cookie header');
  }
  return `my_dairy_session=${match[1]}`;
}

describe('Phase 2 Dairy Workflow (Customers, Deliveries, Billing, Cash, Reports)', () => {
  let ownerCookie = '';
  let ownerCsrf = '';

  beforeAll(async () => {
    // Ensure a clean user/business state if setup hasn't run in this isolate
    const statusRes = await SELF.fetch('http://localhost/api/auth/setup-status');
    const status = (await statusRes.json()) as ApiSuccessResponse<{ needsInitialSetup: boolean }>;

    if (status.data.needsInitialSetup) {
      const setupRes = await SELF.fetch('http://localhost/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'workflow_owner',
          fullName: 'Dairy Owner',
          password: 'OwnerPassword123!',
        }),
      });
      ownerCookie = extractSessionCookie(setupRes);
      const body = (await setupRes.json()) as ApiSuccessResponse<{ csrfToken: string }>;
      ownerCsrf = body.data.csrfToken;
    } else {
      const loginRes = await SELF.fetch('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'owner_raj',
          password: 'StrongPassword123!',
        }),
      });
      ownerCookie = extractSessionCookie(loginRes);
      const body = (await loginRes.json()) as ApiSuccessResponse<{ csrfToken: string }>;
      ownerCsrf = body.data.csrfToken;
    }
  });

  it('tracks customer creation, morning/evening deliveries, monthly ₹ billing, and cash collection', async () => {
    // 1. Create customer (1.5 L morning, 0.5 L evening, ₹60/L = 6000 paise)
    const createCustRes = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        fullName: 'Sita Devi',
        phone: '9876543210',
        address: 'House 12, Green Park',
        routeOrder: 1,
        morningMl: 1500,
        eveningMl: 500,
        ratePerLiterPaise: 6000,
        notes: 'Ring bell once',
      }),
    });
    expect(createCustRes.status).toBe(201);
    const custBody = (await createCustRes.json()) as ApiSuccessResponse<{
      customer: { id: string; fullName: string };
    }>;
    const customerId = custBody.data.customer.id;

    // 2. Record morning delivery (1500 ml = ₹90.00 = 9000 paise)
    const morningRes = await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId,
        deliveryDate: '2026-12-03',
        session: 'morning',
        quantityMl: 1500,
        status: 'delivered',
        notes: '',
      }),
    });
    expect(morningRes.status).toBe(200);
    const morningBody = (await morningRes.json()) as ApiSuccessResponse<{ amountPaise: number }>;
    expect(morningBody.data.amountPaise).toBe(9000);

    // 3. Bulk record evening default (500 ml = ₹30.00 = 3000 paise)
    const bulkEveningRes = await SELF.fetch('http://localhost/api/deliveries/bulk-default', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        deliveryDate: '2026-12-03',
        session: 'evening',
      }),
    });
    expect(bulkEveningRes.status).toBe(200);
    const bulkBody = (await bulkEveningRes.json()) as ApiSuccessResponse<{ recordedCount: number }>;
    expect(bulkBody.data.recordedCount).toBe(1);

    // 4. Generate monthly bills for 2026-12
    const genBillsRes = await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({ month: '2026-12' }),
    });
    expect(genBillsRes.status).toBe(200);
    const billsBody = (await genBillsRes.json()) as ApiSuccessResponse<{
      bills: Array<{
        id: string;
        customerId: string;
        morningMl: number;
        eveningMl: number;
        totalMl: number;
        milkAmountPaise: number;
        balanceDuePaise: number;
        status: string;
      }>;
    }>;
    const sitaBill = billsBody.data.bills.find((b) => b.customerId === customerId);
    expect(sitaBill).toBeDefined();
    expect(sitaBill?.morningMl).toBe(1500);
    expect(sitaBill?.eveningMl).toBe(500);
    expect(sitaBill?.totalMl).toBe(2000);
    expect(sitaBill?.milkAmountPaise).toBe(12000);
    expect(sitaBill?.balanceDuePaise).toBe(12000);
    expect(sitaBill?.status).toBe('open');

    // 5. Record partial cash payment (₹100 = 10000 paise)
    const pay1Res = await SELF.fetch('http://localhost/api/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId,
        billingMonth: '2026-12',
        amountPaise: 10000,
        paymentDate: '2026-12-03',
        notes: 'Partial cash',
      }),
    });
    expect(pay1Res.status).toBe(201);

    // 6. Verify summary report reflects deliveries and cash collected
    const summaryRes = await SELF.fetch(
      'http://localhost/api/reports/summary?date=2026-12-03&month=2026-12',
      { headers: { Cookie: ownerCookie } }
    );
    expect(summaryRes.status).toBe(200);
    const summaryBody = (await summaryRes.json()) as ApiSuccessResponse<{
      activeCustomers: number;
      todayMorning: { litersMl: number; amountPaise: number };
      todayEvening: { litersMl: number; amountPaise: number };
      monthly: {
        totalMl: number;
        milkAmountPaise: number;
        cashCollectedPaise: number;
        outstandingBalancePaise: number;
      };
    }>;
    expect(summaryBody.data.activeCustomers).toBe(1);
    expect(summaryBody.data.todayMorning.litersMl).toBe(1500);
    expect(summaryBody.data.todayEvening.litersMl).toBe(500);
    expect(summaryBody.data.monthly.cashCollectedPaise).toBe(10000);
    expect(summaryBody.data.monthly.outstandingBalancePaise).toBe(2000);

    // 7. Record remaining ₹20 (2000 paise) -> bill becomes 'paid'
    const pay2Res = await SELF.fetch('http://localhost/api/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        customerId,
        billingMonth: '2026-12',
        amountPaise: 2000,
        paymentDate: '2026-12-03',
        notes: 'Settled balance',
      }),
    });
    expect(pay2Res.status).toBe(201);

    const updatedBill = await env.DB.prepare(
      'SELECT status, balance_due_paise, cash_paid_paise FROM monthly_bills WHERE id = ?1'
    )
      .bind(sitaBill!.id)
      .first<{ status: string; balance_due_paise: number; cash_paid_paise: number }>();

    expect(updatedBill).toEqual({
      status: 'paid',
      balance_due_paise: 0,
      cash_paid_paise: 12000,
    });
  });
});
