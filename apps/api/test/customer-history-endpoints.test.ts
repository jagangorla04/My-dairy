import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { ApiSuccessResponse } from '../src/types/api';

const NATIVE_HEADER = { 'X-My-Dairy-Client': 'android-native' } as const;

describe('Customer Delivery & Monthly Bill History Queries', () => {
  it('returns per-customer delivery history and monthly bill history for Owner and Manager', async () => {
    const setupRes = await SELF.fetch('http://localhost/api/auth/mobile/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...NATIVE_HEADER },
      body: JSON.stringify({
        username: 'owner_hist',
        fullName: 'Owner History',
        password: 'StrongPassword123!',
      }),
    });
    const setupBody = (await setupRes.json()) as ApiSuccessResponse<{
      sessionToken: string;
      csrfToken: string;
    }>;
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${setupBody.data.sessionToken}`,
      'X-CSRF-Token': setupBody.data.csrfToken,
      ...NATIVE_HEADER,
    };

    const custRes = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        fullName: 'Sita Devi',
        phone: '9000011111',
        address: 'Road 1',
        routeOrder: 1,
        morningMl: 750,
        eveningMl: 500,
        ratePerLiterPaise: 6000,
      }),
    });
    expect(custRes.status).toBe(201);
    const custBody = (await custRes.json()) as ApiSuccessResponse<{
      customer: { id: string };
    }>;
    const customerId = custBody.data.customer.id;

    // Record a 750 ml morning delivery
    const delRes = await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        customerId,
        deliveryDate: '2026-12-03',
        session: 'morning',
        quantityMl: 750,
        status: 'delivered',
        notes: '',
      }),
    });
    expect(delRes.status).toBe(200);

    // Generate December 2026 bill
    const billGenRes = await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ month: '2026-12' }),
    });
    expect(billGenRes.status).toBe(200);

    // Fetch per-customer deliveries
    const custDelRes = await SELF.fetch(
      `http://localhost/api/customers/${customerId}/deliveries`,
      { headers: { Authorization: `Bearer ${setupBody.data.sessionToken}` } }
    );
    expect(custDelRes.status).toBe(200);
    const custDelBody = (await custDelRes.json()) as ApiSuccessResponse<{
      deliveries: { deliveryDate: string; quantityMl: number; amountPaise: number }[];
    }>;
    expect(custDelBody.data.deliveries).toHaveLength(1);
    expect(custDelBody.data.deliveries[0]?.quantityMl).toBe(750);
    expect(custDelBody.data.deliveries[0]?.amountPaise).toBe(4500);

    // Fetch per-customer bills
    const custBillsRes = await SELF.fetch(
      `http://localhost/api/billing?customerId=${encodeURIComponent(customerId)}`,
      { headers: { Authorization: `Bearer ${setupBody.data.sessionToken}` } }
    );
    expect(custBillsRes.status).toBe(200);
    const custBillsBody = (await custBillsRes.json()) as ApiSuccessResponse<{
      bills: { billingMonth: string; milkAmountPaise: number }[];
    }>;
    expect(custBillsBody.data.bills).toHaveLength(1);
    expect(custBillsBody.data.bills[0]?.billingMonth).toBe('2026-12');
    expect(custBillsBody.data.bills[0]?.milkAmountPaise).toBe(4500);

    // Unknown customer returns 404
    const notFoundRes = await SELF.fetch('http://localhost/api/customers/does-not-exist/deliveries', {
      headers: { Authorization: `Bearer ${setupBody.data.sessionToken}` },
    });
    expect(notFoundRes.status).toBe(404);
  });
});
