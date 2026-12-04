import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { Alert } from 'react-native';
import { DeliveryScreenView } from '../src/components/deliveries/DeliveryScreenView';
import { LanguageProvider } from '../src/context/LanguageContext';
import { getKolkataToday } from '../src/lib/format';

describe('DeliveryScreenView Bulk Management & 250 ml Stepper', () => {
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

  it('auto-selects active unlocked customers, supports Select All / Deselect All, 250 ml stepper, Skip toggle, Telugu UI, and Confirm Deliveries bulk API', async () => {
    const today = getKolkataToday();
    const bulkPostBodies: Record<string, unknown>[] = [];
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation((_title, _msg, buttons) => {
      const confirmBtn = buttons?.find((b) => b.style !== 'cancel');
      confirmBtn?.onPress?.();
    });

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/deliveries/bulk') && init?.method === 'POST') {
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        bulkPostBodies.push(body);
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              date: today,
              session: 'morning',
              totalCount: 2,
              deliveredCount: 1,
              skippedCount: 1,
              pendingCount: 0,
              totalDeliveredMl: 750,
              totalAmountPaise: 4875,
            },
            meta: { requestId: 'r-bulk', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }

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
                  customerId: 'cust-2',
                  customerName: 'Ramesh Rao',
                  phone: '9111111111',
                  address: 'Temple Street',
                  routeOrder: 2,
                  defaultQuantityMl: 1000,
                  customerRatePaise: 6000,
                  deliveryId: null,
                  quantityMl: null,
                  ratePerLiterPaise: 6000,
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
                  routeOrder: 3,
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

      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { getByTestId, findByTestId } = await render(
      <QueryClientProvider client={qc}>
        <LanguageProvider>
          <DeliveryScreenView initialSession="morning" />
        </LanguageProvider>
      </QueryClientProvider>
    );

    expect(await findByTestId('qty-input-cust-1')).toBeTruthy();

    // Auto-selection: cust-1 and cust-2 are unlocked active -> 2 Selected, 0 Skipped
    expect(getByTestId('select-checkbox-cust-1').props.accessibilityState?.checked).toBe(true);
    expect(getByTestId('select-checkbox-cust-2').props.accessibilityState?.checked).toBe(true);
    expect(getByTestId('select-checkbox-cust-locked').props.accessibilityState?.disabled).toBe(true);
    expect(getByTestId('bulk-selected-count').props.children).toBe(2);
    expect(getByTestId('bulk-skipped-count').props.children).toBe(0);

    // +250 ml -> 750 ml (ముప్పావు లీటర్) @ ₹65/L = ₹48.75
    await fireEvent.press(getByTestId('qty-inc-cust-1'));
    expect(getByTestId('qty-display-cust-1').props.children).toBe('750 ml (0.75 L)');
    expect(getByTestId('qty-telugu-cust-1').props.children).toBe('ముప్పావు లీటర్');
    expect(getByTestId('amount-preview-cust-1').props.children).toBe('₹48.75');

    // Invalid manual quantity 300 ml shows error & disables Confirm Deliveries
    await fireEvent.changeText(getByTestId('qty-input-cust-1'), '300');
    expect(getByTestId('qty-error-cust-1')).toBeTruthy();
    expect(getByTestId('confirm-bulk-deliveries-btn').props.accessibilityState?.disabled).toBe(true);

    // Restore via quick-select 750 ml
    await fireEvent.press(getByTestId('qty-quick-cust-1-750'));
    expect(getByTestId('confirm-bulk-deliveries-btn').props.accessibilityState?.disabled).toBe(false);

    // Deselect All -> 0 Selected, 2 Skipped, then Select All -> 2 Selected
    await fireEvent.press(getByTestId('deselect-all-btn'));
    expect(getByTestId('bulk-selected-count').props.children).toBe(0);
    expect(getByTestId('bulk-skipped-count').props.children).toBe(2);
    await fireEvent.press(getByTestId('select-all-btn'));
    expect(getByTestId('bulk-selected-count').props.children).toBe(2);

    // Uncheck cust-2 -> 1 Delivered (cust-1 @ 750 ml) + 1 Skipped (cust-2 @ 0 ml)
    await fireEvent.press(getByTestId('select-checkbox-cust-2'));
    expect(getByTestId('bulk-selected-count').props.children).toBe(1);
    expect(getByTestId('bulk-skipped-count').props.children).toBe(1);
    expect(getByTestId('amount-preview-cust-2').props.children).toBe('₹0.00');

    // Tap Confirm Deliveries -> Alert confirmation -> POST /api/deliveries/bulk
    await fireEvent.press(getByTestId('confirm-bulk-deliveries-btn'));
    await waitFor(() => {
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(bulkPostBodies.length).toBe(1);
    });

    expect(bulkPostBodies[0]).toEqual({
      date: today,
      session: 'morning',
      deliveries: [
        { customer_id: 'cust-1', quantity_ml: 750, status: 'delivered', notes: '' },
        { customer_id: 'cust-2', quantity_ml: 0, status: 'skipped', notes: '' },
      ],
    });
    expect(await findByTestId('bulk-success-banner')).toBeTruthy();
  });
});
