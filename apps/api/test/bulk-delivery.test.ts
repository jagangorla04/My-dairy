import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiSuccessResponse } from '../src/types/api';

const NATIVE_HEADER = { 'X-My-Dairy-Client': 'android-native' } as const;

describe('Bulk Delivery Management (POST /api/deliveries/bulk & Dashboard Counts)', () => {
  it('processes bulk Morning & Evening deliveries atomically with historical rates, RBAC, month locks, and 30-customer scale', async () => {
    // 1. Setup Owner & Manager
    const setupRes = await SELF.fetch('http://localhost/api/auth/mobile/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...NATIVE_HEADER },
      body: JSON.stringify({
        username: 'owner_bulk',
        fullName: 'Owner Bulk',
        password: 'StrongPassword123!',
      }),
    });
    expect(setupRes.status).toBe(201);
    const ownerBody = (await setupRes.json()) as ApiSuccessResponse<{
      sessionToken: string;
      csrfToken: string;
    }>;
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerBody.data.sessionToken}`,
      'X-CSRF-Token': ownerBody.data.csrfToken,
      ...NATIVE_HEADER,
    };

    const mgrCreateRes = await SELF.fetch('http://localhost/api/users', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        username: 'brother_bulk',
        fullName: 'Brother Manager',
        password: 'ManagerPassword123!',
        role: 'manager',
      }),
    });
    expect(mgrCreateRes.status).toBe(201);

    const mgrLoginRes = await SELF.fetch('http://localhost/api/auth/mobile/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...NATIVE_HEADER },
      body: JSON.stringify({
        username: 'brother_bulk',
        password: 'ManagerPassword123!',
      }),
    });
    const mgrBody = (await mgrLoginRes.json()) as ApiSuccessResponse<{
      sessionToken: string;
      csrfToken: string;
    }>;
    const mgrHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${mgrBody.data.sessionToken}`,
      'X-CSRF-Token': mgrBody.data.csrfToken,
      ...NATIVE_HEADER,
    };

    // 2. Create 3 active customers + 1 paused customer
    const createdIds: string[] = [];
    for (const spec of [
      { fullName: 'Cust A', morningMl: 1000, eveningMl: 500, ratePerLiterPaise: 6000 },
      { fullName: 'Cust B', morningMl: 1500, eveningMl: 0, ratePerLiterPaise: 7000 },
      { fullName: 'Cust C', morningMl: 750, eveningMl: 250, ratePerLiterPaise: 6500 },
    ]) {
      const r = await SELF.fetch('http://localhost/api/customers', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify(spec),
      });
      expect(r.status).toBe(201);
      const b = (await r.json()) as ApiSuccessResponse<{ customer: { id: string } }>;
      createdIds.push(b.data.customer.id);
    }

    const pausedCreateRes = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        fullName: 'Cust Paused',
        morningMl: 500,
        ratePerLiterPaise: 6000,
      }),
    });
    const pausedBody = (await pausedCreateRes.json()) as ApiSuccessResponse<{
      customer: { id: string };
    }>;
    const pausedId = pausedBody.data.customer.id;
    await SELF.fetch(`http://localhost/api/customers/${pausedId}`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ isActive: false }),
    });

    // Unauthorized request rejected
    const unauthBulk = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        date: '2026-12-04',
        session: 'morning',
        deliveries: [{ customer_id: createdIds[0], quantity_ml: 1000, status: 'delivered' }],
      }),
    });
    expect(unauthBulk.status).toBe(401);

    // 3. Manager CANNOT change rates, CAN submit bulk deliveries
    const mgrRateFail = await SELF.fetch(`http://localhost/api/customers/${createdIds[0]}`, {
      method: 'PATCH',
      headers: mgrHeaders,
      body: JSON.stringify({ ratePerLiterPaise: 8000 }),
    });
    expect(mgrRateFail.status).toBe(403);

    // 4. Atomic rollback check: if 1 row targets paused customer, ZERO rows in batch are saved
    const pausedBatchRes = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({
        date: '2026-12-04',
        session: 'morning',
        deliveries: [
          { customer_id: createdIds[0], quantity_ml: 1500, status: 'delivered' },
          { customer_id: pausedId, quantity_ml: 500, status: 'delivered' },
        ],
      }),
    });
    expect(pausedBatchRes.status).toBe(400);

    const checkEmptyRes = await SELF.fetch(
      'http://localhost/api/deliveries?date=2026-12-04&session=morning',
      { headers: { Authorization: `Bearer ${mgrBody.data.sessionToken}` } }
    );
    const checkEmptyBody = (await checkEmptyRes.json()) as ApiSuccessResponse<{
      items: Array<{ deliveryId: string | null }>;
    }>;
    expect(checkEmptyBody.data.items.every((i) => i.deliveryId === null)).toBe(true);

    // 5. Invalid quantity (300 ml) rejected atomically
    const invalidQtyRes = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({
        date: '2026-12-04',
        session: 'morning',
        deliveries: [{ customer_id: createdIds[0], quantity_ml: 300, status: 'delivered' }],
      }),
    });
    expect(invalidQtyRes.status).toBe(400);

    // 6. Manager submits valid Morning bulk: Cust A delivered 1500ml (@60=₹90), Cust B skipped (0ml, ₹0), Cust C remains pending!
    const morningBulkRes = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({
        date: '2026-12-04',
        session: 'morning',
        deliveries: [
          { customer_id: createdIds[0], quantity_ml: 1500, status: 'delivered' },
          { customer_id: createdIds[1], quantity_ml: 0, status: 'skipped' },
        ],
      }),
    });
    expect(morningBulkRes.status).toBe(200);
    const morningBulkBody = (await morningBulkRes.json()) as ApiSuccessResponse<{
      deliveredCount: number;
      skippedCount: number;
      totalDeliveredMl: number;
      totalAmountPaise: number;
    }>;
    expect(morningBulkBody.data.deliveredCount).toBe(1);
    expect(morningBulkBody.data.skippedCount).toBe(1);
    expect(morningBulkBody.data.totalDeliveredMl).toBe(1500);
    expect(morningBulkBody.data.totalAmountPaise).toBe(9000);

    // 7. Evening session remains independent until submitted separately
    const eveningBulkRes = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({
        date: '2026-12-04',
        session: 'evening',
        deliveries: [
          { customer_id: createdIds[0], quantity_ml: 500, status: 'delivered' },
        ],
      }),
    });
    expect(eveningBulkRes.status).toBe(200);

    // 8. Dashboard summary updates Morning/Evening litres, amount, and Delivered/Skipped/Pending counts
    const summaryRes = await SELF.fetch(
      'http://localhost/api/reports/summary?date=2026-12-04&month=2026-12',
      { headers: { Authorization: `Bearer ${ownerBody.data.sessionToken}` } }
    );
    expect(summaryRes.status).toBe(200);
    const summaryBody = (await summaryRes.json()) as ApiSuccessResponse<{
      todayMorning: {
        litersMl: number;
        amountPaise: number;
        deliveredCount: number;
        skippedCount: number;
        pendingCount: number;
      };
      todayEvening: {
        litersMl: number;
        amountPaise: number;
        deliveredCount: number;
        skippedCount: number;
        pendingCount: number;
      };
    }>;
    expect(summaryBody.data.todayMorning.litersMl).toBe(1500);
    expect(summaryBody.data.todayMorning.amountPaise).toBe(9000);
    expect(summaryBody.data.todayMorning.deliveredCount).toBe(1);
    expect(summaryBody.data.todayMorning.skippedCount).toBe(1);
    expect(summaryBody.data.todayMorning.pendingCount).toBe(1); // Cust C unrecorded

    expect(summaryBody.data.todayEvening.litersMl).toBe(500);
    expect(summaryBody.data.todayEvening.amountPaise).toBe(3000);
    expect(summaryBody.data.todayEvening.deliveredCount).toBe(1);
    expect(summaryBody.data.todayEvening.pendingCount).toBe(1); // Cust C has eveningMl=250

    // 9. Finalize 2026-12 bill for Cust A -> bulk update touching Cust A rejects atomically (409)
    await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ month: '2026-12' }),
    });
    const billsListRes = await SELF.fetch('http://localhost/api/billing?month=2026-12', {
      headers: { Authorization: `Bearer ${ownerBody.data.sessionToken}` },
    });
    const billsList = (await billsListRes.json()) as ApiSuccessResponse<{
      bills: Array<{ id: string; customerId: string }>;
    }>;
    const custABill = billsList.data.bills.find((b) => b.customerId === createdIds[0]);
    expect(custABill).toBeTruthy();

    await SELF.fetch(`http://localhost/api/billing/${custABill!.id}/finalize`, {
      method: 'POST',
      headers: ownerHeaders,
    });

    const lockedBulkRes = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        date: '2026-12-04',
        session: 'morning',
        deliveries: [
          { customer_id: createdIds[2], quantity_ml: 750, status: 'delivered' },
          { customer_id: createdIds[0], quantity_ml: 2000, status: 'delivered' },
        ],
      }),
    });
    expect(lockedBulkRes.status).toBe(409);
    const lockedErr = (await lockedBulkRes.json()) as ApiErrorResponse;
    expect(lockedErr.error.code).toBe('CONFLICT');

    // Cust C must still be pending (zero partial batch save!)
    const afterLockedCheck = await SELF.fetch(
      'http://localhost/api/deliveries?date=2026-12-04&session=morning',
      { headers: { Authorization: `Bearer ${ownerBody.data.sessionToken}` } }
    );
    const afterLockedBody = (await afterLockedCheck.json()) as ApiSuccessResponse<{
      items: Array<{ customerId: string; deliveryId: string | null }>;
    }>;
    expect(afterLockedBody.data.items.find((i) => i.customerId === createdIds[2])?.deliveryId).toBeNull();

    // 10. Repeated bulk submission (same date/session/customer) updates cleanly without duplicates
    const repeatRes = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({
        date: '2026-12-04',
        session: 'morning',
        deliveries: [
          { customer_id: createdIds[1], quantity_ml: 1750, status: 'delivered' },
          { customer_id: createdIds[2], quantity_ml: 750, status: 'delivered' },
        ],
      }),
    });
    expect(repeatRes.status).toBe(200);

    // 11. 30-customer bulk batch completes in a single call
    const bulk30Ids: string[] = [];
    for (let i = 0; i < 30; i++) {
      const r = await SELF.fetch('http://localhost/api/customers', {
        method: 'POST',
        headers: ownerHeaders,
        body: JSON.stringify({
          fullName: `Route Customer ${i + 1}`,
          morningMl: 500,
          ratePerLiterPaise: 6000,
        }),
      });
      const b = (await r.json()) as ApiSuccessResponse<{ customer: { id: string } }>;
      bulk30Ids.push(b.data.customer.id);
    }

    const batch30Res = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({
        date: '2026-12-05',
        session: 'morning',
        deliveries: bulk30Ids.map((id, idx) => ({
          customer_id: id,
          quantity_ml: idx % 5 === 0 ? 0 : 750,
          status: idx % 5 === 0 ? 'skipped' : 'delivered',
        })),
      }),
    });
    expect(batch30Res.status).toBe(200);
    const batch30Body = (await batch30Res.json()) as ApiSuccessResponse<{
      totalCount: number;
      deliveredCount: number;
      skippedCount: number;
    }>;
    expect(batch30Body.data.totalCount).toBe(30);
    expect(batch30Body.data.deliveredCount).toBe(24);
    expect(batch30Body.data.skippedCount).toBe(6);

    // 12. Verify DELIVERY_BULK_SAVE audit log recorded
    const logsRes = await SELF.fetch('http://localhost/api/audit-logs', {
      headers: { Authorization: `Bearer ${ownerBody.data.sessionToken}` },
    });
    const logsBody = (await logsRes.json()) as ApiSuccessResponse<{
      logs: Array<{ action: string }>;
    }>;
    expect(logsBody.data.logs.some((l) => l.action === 'DELIVERY_BULK_SAVE')).toBe(true);
  });
});
