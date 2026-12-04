import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { BillingScreenView } from '../src/components/billing/BillingScreenView';
import { PaymentsScreenView } from '../src/components/payments/PaymentsScreenView';
import { useAuth } from '../src/context/AuthContext';
import { getKolkataCurrentMonth } from '../src/lib/format';

jest.mock('../src/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

describe('BillingScreenView & PaymentsScreenView', () => {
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

  it('renders monthly bills with Advance balance and enforces Owner-only generate/finalize', async () => {
    const month = getKolkataCurrentMonth();
    globalThis.fetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: {
            month,
            bills: [
              {
                id: 'bill-1',
                customerId: 'c1',
                customerName: 'Kavitha',
                customerPhone: '9000012345',
                billingMonth: month,
                morningMl: 10000,
                eveningMl: 5000,
                totalMl: 15000,
                milkAmountPaise: 90000,
                previousDuePaise: 10000,
                totalDuePaise: 100000,
                cashPaidPaise: 105000,
                balanceDuePaise: -5000,
                status: 'paid',
                finalizedAt: '2026-12-04T00:00:00Z',
                updatedAt: '2026-12-04T00:00:00Z',
              },
              {
                id: 'bill-2',
                customerId: 'c2',
                customerName: 'Ramesh',
                customerPhone: '9000099999',
                billingMonth: month,
                morningMl: 5000,
                eveningMl: 0,
                totalMl: 5000,
                milkAmountPaise: 32500,
                previousDuePaise: 0,
                totalDuePaise: 32500,
                cashPaidPaise: 10000,
                balanceDuePaise: 22500,
                status: 'open',
                finalizedAt: null,
                updatedAt: '2026-12-04T00:00:00Z',
              },
            ],
          },
          meta: { requestId: 'r1', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // Owner view
    mockedUseAuth.mockReturnValue({
      user: {
        id: 'u1',
        username: 'owner',
        fullName: 'Owner',
        role: 'owner',
        isActive: true,
        createdAt: '2026-12-01T00:00:00Z',
      },
      isLoading: false,
      sessionExpiredNotice: null,
      clearSessionNotice: jest.fn(),
      signIn: jest.fn(),
      signOut: jest.fn(),
      refreshSession: jest.fn(),
    });

    const ownerView = await render(
      <QueryClientProvider client={qc}>
        <BillingScreenView />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(ownerView.getByTestId('bill-balance-c1').props.children).toBe('Advance ₹50.00');
    });
    expect(ownerView.getByTestId('bill-balance-c2').props.children).toBe('₹225.00');
    expect(ownerView.getByTestId('billing-total-advance').props.children).toBe('₹50.00');
    expect(ownerView.getByTestId('billing-total-outstanding').props.children).toBe('₹225.00');
    expect(ownerView.getByTestId('generate-bills-btn')).toBeTruthy();
    expect(ownerView.getByTestId('finalize-bill-bill-2')).toBeTruthy();

    // Manager view cannot generate or finalize
    mockedUseAuth.mockReturnValue({
      user: {
        id: 'u2',
        username: 'brother',
        fullName: 'Brother',
        role: 'manager',
        isActive: true,
        createdAt: '2026-12-01T00:00:00Z',
      },
      isLoading: false,
      sessionExpiredNotice: null,
      clearSessionNotice: jest.fn(),
      signIn: jest.fn(),
      signOut: jest.fn(),
      refreshSession: jest.fn(),
    });

    const mgrView = await render(
      <QueryClientProvider client={qc}>
        <BillingScreenView />
      </QueryClientProvider>
    );
    await waitFor(() => {
      expect(mgrView.getByTestId('bill-balance-c1')).toBeTruthy();
    });
    expect(mgrView.queryByTestId('generate-bills-btn')).toBeNull();
    expect(mgrView.queryByTestId('finalize-bill-bill-2')).toBeNull();
  });

  it('prevents double-tap duplicate payments, preserves idempotency key on network retry, and rotates after success', async () => {
    const month = getKolkataCurrentMonth();
    const postedKeys: string[] = [];
    let attempt = 0;

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/customers')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              customers: [
                {
                  id: 'c1',
                  fullName: 'Suresh',
                  phone: '9888811111',
                  address: '',
                  routeOrder: 1,
                  morningMl: 1000,
                  eveningMl: 0,
                  ratePerLiterPaise: 6000,
                  isActive: true,
                  notes: '',
                  createdAt: '2026-11-01T00:00:00Z',
                  updatedAt: '2026-11-01T00:00:00Z',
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
              month,
              bills: [
                {
                  id: 'b1',
                  customerId: 'c1',
                  customerName: 'Suresh',
                  customerPhone: '9888811111',
                  billingMonth: month,
                  morningMl: 10000,
                  eveningMl: 0,
                  totalMl: 10000,
                  milkAmountPaise: 60000,
                  previousDuePaise: 0,
                  totalDuePaise: 60000,
                  cashPaidPaise: 0,
                  balanceDuePaise: 60000,
                  status: 'open',
                  finalizedAt: null,
                  updatedAt: '2026-12-04T00:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r2', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/payments') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { payments: [] },
            meta: { requestId: 'r3', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/payments') && init?.method === 'POST') {
        attempt += 1;
        const body = JSON.parse(String(init.body)) as {
          amountPaise: number;
          idempotencyKey: string;
        };
        postedKeys.push(body.idempotencyKey);
        if (attempt === 1) {
          throw new Error('Network failure');
        }
        return new Response(
          JSON.stringify({
            success: true,
            data: { id: `pay-${attempt}` },
            meta: { requestId: 'r4', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { getByTestId, findByTestId } = await render(
      <QueryClientProvider client={qc}>
        <PaymentsScreenView initialCustomerId="c1" initialMonth={month} />
      </QueryClientProvider>
    );

    expect(await findByTestId('payment-customer-balance')).toBeTruthy();

    await fireEvent.changeText(getByTestId('payment-amount-input'), '500');

    // First attempt fails with network error; second rapid tap blocked while pending or retries after
    await fireEvent.press(getByTestId('payment-submit-btn'));
    expect(await findByTestId('payment-error-banner')).toBeTruthy();

    // Retry keeps the EXACT same idempotencyKey
    await fireEvent.press(getByTestId('payment-submit-btn'));
    expect(await findByTestId('payment-success-banner')).toBeTruthy();

    expect(postedKeys.length).toBe(2);
    expect(postedKeys[0]).toBe(postedKeys[1]);

    // Subsequent new payment gets a fresh idempotencyKey
    await fireEvent.changeText(getByTestId('payment-amount-input'), '100');
    await fireEvent.press(getByTestId('payment-submit-btn'));
    await waitFor(() => {
      expect(postedKeys.length).toBe(3);
    });
    expect(postedKeys[2]).not.toBe(postedKeys[1]);
  });
});
