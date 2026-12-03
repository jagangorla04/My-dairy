import { SELF } from 'cloudflare:test';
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

describe('Flexible Milk Quantities (250 ml Increments)', () => {
  let ownerCookie = '';
  let ownerCsrf = '';

  beforeAll(async () => {
    const setupRes = await SELF.fetch('http://localhost/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'qty_owner',
        fullName: 'Quantity Owner',
        password: 'QtyPassword123!',
      }),
    });
    expect(setupRes.status).toBe(201);
    ownerCookie = extractCookie(setupRes);
    ownerCsrf = ((await setupRes.json()) as ApiSuccessResponse<{ csrfToken: string }>).data
      .csrfToken;
  });

  async function createCustomer(name: string, ratePerLiterPaise: number, morningMl = 250) {
    const res = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        fullName: name,
        morningMl,
        eveningMl: 0,
        ratePerLiterPaise,
      }),
    });
    expect(res.status).toBe(201);
    return ((await res.json()) as ApiSuccessResponse<{ customer: { id: string } }>).data.customer
      .id;
  }

  async function recordDeliveryReq(payload: {
    customerId: string;
    deliveryDate: string;
    session: 'morning' | 'evening';
    quantityMl: number;
    status: 'delivered' | 'skipped';
  }) {
    return SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify(payload),
    });
  }

  it('rejects invalid 100 ml and 300 ml quantities on customers and deliveries, and enforces zero-quantity status rules', async () => {
    // Reject invalid customer default quantities
    for (const invalidMl of [100, 300]) {
      const badCustRes = await SELF.fetch('http://localhost/api/customers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: ownerCookie,
          'X-CSRF-Token': ownerCsrf,
        },
        body: JSON.stringify({
          fullName: `Bad Qty ${invalidMl}`,
          morningMl: invalidMl,
          eveningMl: 0,
          ratePerLiterPaise: 6000,
        }),
      });
      expect(badCustRes.status).toBe(400);
      const errBody = (await badCustRes.json()) as ApiErrorResponse;
      expect(errBody.error.code).toBe('VALIDATION_ERROR');
    }

    const custId = await createCustomer('Validation Customer', 6000, 250);

    // Reject invalid 100 ml and 300 ml deliveries
    for (const invalidMl of [100, 300]) {
      const badDelRes = await recordDeliveryReq({
        customerId: custId,
        deliveryDate: '2026-06-01',
        session: 'morning',
        quantityMl: invalidMl,
        status: 'delivered',
      });
      expect(badDelRes.status).toBe(400);
      const errBody = (await badDelRes.json()) as ApiErrorResponse;
      expect(errBody.error.code).toBe('VALIDATION_ERROR');
    }

    // Reject 0 ml when status is 'delivered'
    const zeroDeliveredRes = await recordDeliveryReq({
      customerId: custId,
      deliveryDate: '2026-06-01',
      session: 'morning',
      quantityMl: 0,
      status: 'delivered',
    });
    expect(zeroDeliveredRes.status).toBe(400);

    // Allow 0 ml when status is 'skipped'
    const zeroSkippedRes = await recordDeliveryReq({
      customerId: custId,
      deliveryDate: '2026-06-01',
      session: 'morning',
      quantityMl: 0,
      status: 'skipped',
    });
    expect(zeroSkippedRes.status).toBe(200);
    const skipBody = (await zeroSkippedRes.json()) as ApiSuccessResponse<{ amountPaise: number }>;
    expect(skipBody.data.amountPaise).toBe(0);
  });

  it('calculates exact integer paise amounts at ₹60, ₹65, and ₹70 per litre for 250ml, 500ml, 750ml, 1L, and 1.25L', async () => {
    const rateCases: Array<{
      ratePaise: number;
      expected: Array<[number, number]>;
    }> = [
      {
        ratePaise: 6000, // ₹60/L
        expected: [
          [250, 1500], // ₹15.00
          [500, 3000], // ₹30.00
          [750, 4500], // ₹45.00
          [1000, 6000], // ₹60.00
          [1250, 7500], // ₹75.00
        ],
      },
      {
        ratePaise: 6500, // ₹65/L
        expected: [
          [250, 1625], // ₹16.25
          [500, 3250], // ₹32.50
          [750, 4875], // ₹48.75
          [1000, 6500], // ₹65.00
          [1250, 8125], // ₹81.25
        ],
      },
      {
        ratePaise: 7000, // ₹70/L
        expected: [
          [250, 1750], // ₹17.50
          [500, 3500], // ₹35.00
          [750, 5250], // ₹52.50
          [1000, 7000], // ₹70.00
          [1250, 8750], // ₹87.50
        ],
      },
    ];

    for (let rIdx = 0; rIdx < rateCases.length; rIdx++) {
      const { ratePaise, expected } = rateCases[rIdx]!;
      const custId = await createCustomer(`Rate ${ratePaise}`, ratePaise, 250);

      for (let dIdx = 0; dIdx < expected.length; dIdx++) {
        const [qtyMl, expectedPaise] = expected[dIdx]!;
        const date = `2026-07-${String(dIdx + 1).padStart(2, '0')}`;
        const res = await recordDeliveryReq({
          customerId: custId,
          deliveryDate: date,
          session: 'morning',
          quantityMl: qtyMl,
          status: 'delivered',
        });
        expect(res.status).toBe(200);
        const body = (await res.json()) as ApiSuccessResponse<{ amountPaise: number }>;
        expect(body.data.amountPaise).toBe(expectedPaise);
      }
    }
  });

  it('reconciles monthly billing and reports accurately across mixed 250 ml increments and historical rates', async () => {
    const custId = await createCustomer('Mixed Qty Customer', 6000, 750);

    // 2026-05-01 Morning: 250 ml @ ₹60/L = ₹15.00 (1500)
    expect(
      (
        await recordDeliveryReq({
          customerId: custId,
          deliveryDate: '2026-05-01',
          session: 'morning',
          quantityMl: 250,
          status: 'delivered',
        })
      ).status
    ).toBe(200);

    // 2026-05-01 Evening: 750 ml @ ₹60/L = ₹45.00 (4500)
    expect(
      (
        await recordDeliveryReq({
          customerId: custId,
          deliveryDate: '2026-05-01',
          session: 'evening',
          quantityMl: 750,
          status: 'delivered',
        })
      ).status
    ).toBe(200);

    // 2026-05-02 Morning: skipped (0 ml, 0 paise)
    expect(
      (
        await recordDeliveryReq({
          customerId: custId,
          deliveryDate: '2026-05-02',
          session: 'morning',
          quantityMl: 0,
          status: 'skipped',
        })
      ).status
    ).toBe(200);

    // Change customer rate to ₹65/L effective 2026-05-10
    const rateUpdateRes = await SELF.fetch(`http://localhost/api/customers/${custId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        ratePerLiterPaise: 6500,
        effectiveFrom: '2026-05-10',
      }),
    });
    expect(rateUpdateRes.status).toBe(200);

    // 2026-05-12 Morning: 1250 ml (1.25 L) @ ₹65/L = ₹81.25 (8125)
    expect(
      (
        await recordDeliveryReq({
          customerId: custId,
          deliveryDate: '2026-05-12',
          session: 'morning',
          quantityMl: 1250,
          status: 'delivered',
        })
      ).status
    ).toBe(200);

    // 2026-05-12 Evening: 500 ml @ ₹65/L = ₹32.50 (3250)
    expect(
      (
        await recordDeliveryReq({
          customerId: custId,
          deliveryDate: '2026-05-12',
          session: 'evening',
          quantityMl: 500,
          status: 'delivered',
        })
      ).status
    ).toBe(200);

    // Generate May 2026 monthly bills:
    // Morning: 250 + 1250 = 1500 ml; Evening: 750 + 500 = 1250 ml; Total: 2750 ml (2.75 L)
    // Total Amount: 1500 + 4500 + 8125 + 3250 = 17375 paise (₹173.75)
    const billRes = await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({ month: '2026-05' }),
    });
    expect(billRes.status).toBe(200);
    const bills = (
      (await billRes.json()) as ApiSuccessResponse<{
        bills: Array<{
          customerId: string;
          morningMl: number;
          eveningMl: number;
          totalMl: number;
          milkAmountPaise: number;
          balanceDuePaise: number;
        }>;
      }>
    ).data.bills;

    const bill = bills.find((b) => b.customerId === custId);
    expect(bill).toMatchObject({
      morningMl: 1500,
      eveningMl: 1250,
      totalMl: 2750,
      milkAmountPaise: 17375,
      balanceDuePaise: 17375,
    });

    const summaryRes = await SELF.fetch(
      'http://localhost/api/reports/summary?date=2026-05-12&month=2026-05',
      { headers: { Cookie: ownerCookie } }
    );
    expect(summaryRes.status).toBe(200);
    const summary = ((await summaryRes.json()) as ApiSuccessResponse<{
      todayMorning: { litersMl: number; amountPaise: number };
      todayEvening: { litersMl: number; amountPaise: number };
      monthly: { totalMl: number; milkAmountPaise: number; outstandingBalancePaise: number };
    }>).data;

    expect(summary.todayMorning).toMatchObject({ litersMl: 1250, amountPaise: 8125 });
    expect(summary.todayEvening).toMatchObject({ litersMl: 500, amountPaise: 3250 });
    expect(summary.monthly).toMatchObject({
      totalMl: 2750,
      milkAmountPaise: 17375,
      outstandingBalancePaise: 17375,
    });
  });
});
