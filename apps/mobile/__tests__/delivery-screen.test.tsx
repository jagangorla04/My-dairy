import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { DeliveryScreenView } from '../src/components/deliveries/DeliveryScreenView';
import { getKolkataToday } from '../src/lib/format';

describe('DeliveryScreenView & 250 ml Stepper', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('supports 250 ml stepper, Telugu labels, manual validation, historical rate preview, Delivered & Skipped submission, and month locks', async () => {
    const today = getKolkataToday();
    const postBodies: Record<string, unknown>[] = [];

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/deliveries') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              date: today,
              session: 'morning',
              items: [
                {
                  customerId: 'cust-1',
                  customerName: 'Lakshmi Devi',
                  phone: '9876543210',
                  address: 'Main Road',
                  routeOrder: 1,
                  defaultQuantityMl: 500,
                  customerRatePaise: 6500,
                  deliveryId: null,
                  quantityMl: null,
                  ratePerLiterPaise: 6500,
                  amountPaise: null,
                  status: null,
                  notes: '',
                  updatedAt: null,
                },
                {
                  customerId: 'cust-locked',
                  customerName: 'Locked Customer',
                  phone: '9999999999',
                  address: 'Street 2',
                  routeOrder: 2,
                  defaultQuantityMl: 1000,
                  customerRatePaise: 7000,
                  deliveryId: 'del-locked',
                  quantityMl: 1000,
                  ratePerLiterPaise: 7000,
                  amountPaise: 7000,
                  status: 'delivered',
                  notes: '',
                  updatedAt: '2026-12-04T02:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r1', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/api/billing')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              month: today.slice(0, 7),
              bills: [
                {
                  id: 'b-locked',
                  customerId: 'cust-locked',
                  customerName: 'Locked Customer',
                  customerPhone: '9999999999',
                  billingMonth: today.slice(0, 7),
                  morningMl: 1000,
                  eveningMl: 0,
                  totalMl: 1000,
                  milkAmountPaise: 7000,
                  previousDuePaise: 0,
                  totalDuePaise: 7000,
                  cashPaidPaise: 0,
                  balanceDuePaise: 7000,
                  status: 'finalized',
                  finalizedAt: '2026-12-04T03:00:00Z',
                  updatedAt: '2026-12-04T03:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r2', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      if (url.includes('/api/deliveries') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        postBodies.push(body);
        return new Response(
          JSON.stringify({
            success: true,
            data: { id: 'del-1', amountPaise: 4875, ratePerLiterPaise: 6500 },
            meta: { requestId: 'r3', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { getByTestId, findByTestId } = await render(
      <QueryClientProvider client={qc}>
        <DeliveryScreenView initialSession="morning" />
      </QueryClientProvider>
    );

    expect(await findByTestId('qty-input-cust-1')).toBeTruthy();

    // Verify counts: 1 Delivered, 1 Pending, 0 Skipped
    expect(getByTestId('count-delivered').props.children).toBe(1);
    expect(getByTestId('count-pending').props.children).toBe(1);
    expect(getByTestId('count-skipped').props.children).toBe(0);

    // Default 500 ml = అర లీటర్ @ ₹65/L = ₹32.50
    expect(getByTestId('qty-telugu-cust-1').props.children).toBe('అర లీటర్');
    expect(getByTestId('amount-preview-cust-1').props.children).toBe('₹32.50');

    // +250 ml -> 750 ml (ముప్పావు లీటర్) @ ₹65/L = ₹48.75
    await fireEvent.press(getByTestId('qty-inc-cust-1'));
    expect(getByTestId('qty-display-cust-1').props.children).toBe('750 ml (0.75 L)');
    expect(getByTestId('qty-telugu-cust-1').props.children).toBe('ముప్పావు లీటర్');
    expect(getByTestId('amount-preview-cust-1').props.children).toBe('₹48.75');

    // Invalid manual quantity 300 ml shows error & disables Deliver
    await fireEvent.changeText(getByTestId('qty-input-cust-1'), '300');
    expect(getByTestId('qty-error-cust-1')).toBeTruthy();
    expect(getByTestId('deliver-btn-cust-1').props.accessibilityState?.disabled ?? true).toBe(true);

    // Decrement down to 0 ml disables decrement button
    await fireEvent.changeText(getByTestId('qty-input-cust-1'), '250');
    expect(getByTestId('qty-telugu-cust-1').props.children).toBe('పావు లీటర్');
    await fireEvent.press(getByTestId('qty-dec-cust-1'));
    expect(getByTestId('qty-display-cust-1').props.children).toBe('0 ml (0 L)');
    expect(getByTestId('qty-dec-cust-1').props.accessibilityState?.disabled).toBe(true);

    // Quick-select 750 ml and Mark Delivered
    await fireEvent.press(getByTestId('qty-quick-cust-1-750'));
    await fireEvent.press(getByTestId('deliver-btn-cust-1'));

    await waitFor(() => {
      expect(postBodies.length).toBe(1);
    });
    expect(postBodies[0]).toEqual({
      customerId: 'cust-1',
      deliveryDate: today,
      session: 'morning',
      quantityMl: 750,
      status: 'delivered',
      notes: '',
    });

    // Skip sends 0 ml + status 'skipped'
    await fireEvent.press(getByTestId('skip-btn-cust-1'));
    await waitFor(() => {
      expect(postBodies.length).toBe(2);
    });
    expect(postBodies[1]).toEqual({
      customerId: 'cust-1',
      deliveryDate: today,
      session: 'morning',
      quantityMl: 0,
      status: 'skipped',
      notes: '',
    });

    // Locked customer in finalized month cannot save or skip
    expect(getByTestId('deliver-btn-cust-locked').props.accessibilityState?.disabled).toBe(true);
    expect(getByTestId('skip-btn-cust-locked').props.accessibilityState?.disabled).toBe(true);
  });
});
