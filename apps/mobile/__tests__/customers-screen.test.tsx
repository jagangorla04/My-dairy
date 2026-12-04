import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { CustomerDetailView } from '../src/components/customers/CustomerDetailView';
import { CustomersScreenView } from '../src/components/customers/CustomersScreenView';
import { useAuth } from '../src/context/AuthContext';

jest.mock('../src/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

const SAMPLE_CUSTOMERS = [
  {
    id: 'c1',
    fullName: 'Anitha Reddy',
    phone: '9848011111',
    address: 'Lane 1',
    routeOrder: 1,
    morningMl: 1000,
    eveningMl: 500,
    ratePerLiterPaise: 6500,
    isActive: true,
    notes: '',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
  {
    id: 'c2',
    fullName: 'Raju Yadav',
    phone: '9848022222',
    address: 'Lane 2',
    routeOrder: 2,
    morningMl: 500,
    eveningMl: 0,
    ratePerLiterPaise: 6000,
    isActive: false,
    notes: 'Out of station',
    createdAt: '2026-11-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  },
];

describe('CustomersScreenView & CustomerDetailView', () => {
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

  function mockCustomerApi() {
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/customers/c1/rate-history')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              history: [
                {
                  id: 'h2',
                  customerId: 'c1',
                  ratePerLiterPaise: 6500,
                  effectiveFrom: '2026-12-01',
                  createdByUserId: 'u1',
                  createdAt: '2026-12-01T00:00:00Z',
                },
                {
                  id: 'h1',
                  customerId: 'c1',
                  ratePerLiterPaise: 6000,
                  effectiveFrom: '1970-01-01',
                  createdByUserId: 'u1',
                  createdAt: '2026-11-01T00:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r1', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/customers/c1/deliveries')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              deliveries: [
                {
                  id: 'd1',
                  deliveryDate: '2026-12-03',
                  session: 'morning',
                  quantityMl: 1000,
                  ratePerLiterPaise: 6500,
                  amountPaise: 6500,
                  status: 'delivered',
                  notes: '',
                  updatedAt: '2026-12-03T06:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r2', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/billing')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              month: null,
              bills: [
                {
                  id: 'b1',
                  customerId: 'c1',
                  customerName: 'Anitha Reddy',
                  customerPhone: '9848011111',
                  billingMonth: '2026-12',
                  morningMl: 3000,
                  eveningMl: 1500,
                  totalMl: 4500,
                  milkAmountPaise: 29250,
                  previousDuePaise: 0,
                  totalDuePaise: 29250,
                  cashPaidPaise: 35000,
                  balanceDuePaise: -5750,
                  status: 'paid',
                  finalizedAt: '2026-12-04T00:00:00Z',
                  updatedAt: '2026-12-04T00:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r3', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/settings')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              settings: {
                dairyName: 'My Dairy',
                defaultRatePaise: 6000,
                contactPhone: '',
                billFooterNote: '',
                updatedAt: '2026-12-01T00:00:00Z',
              },
            },
            meta: { requestId: 'r4', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: { customers: SAMPLE_CUSTOMERS },
          meta: { requestId: 'r5', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;
  }

  it('shows Add button to Owner, filters list, and opens customer details', async () => {
    mockCustomerApi();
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

    const onSelectCustomer = jest.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const { getByTestId, findByText, queryByText } = await render(
      <QueryClientProvider client={qc}>
        <CustomersScreenView onSelectCustomer={onSelectCustomer} />
      </QueryClientProvider>
    );

    expect(await findByText('1. Anitha Reddy')).toBeTruthy();
    expect(getByTestId('add-customer-btn')).toBeTruthy();

    await fireEvent.changeText(getByTestId('customers-search-input'), 'Anitha');
    expect(queryByText('2. Raju Yadav')).toBeNull();

    await fireEvent.press(getByTestId('customer-card-c1'));
    expect(onSelectCustomer).toHaveBeenCalledWith('c1');
  });

  it('enforces Manager read-only access and renders historical rates, deliveries, and advance balance on details', async () => {
    mockCustomerApi();
    mockedUseAuth.mockReturnValue({
      user: {
        id: 'u2',
        username: 'brother',
        fullName: 'Brother Manager',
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

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const listView = await render(
      <QueryClientProvider client={qc}>
        <CustomersScreenView onSelectCustomer={jest.fn()} />
      </QueryClientProvider>
    );
    await waitFor(() => {
      expect(listView.queryByTestId('add-customer-btn')).toBeNull();
    });

    const detailView = await render(
      <QueryClientProvider client={qc}>
        <CustomerDetailView customerId="c1" />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(detailView.getByTestId('detail-current-rate').props.children).toBe('₹65.00/L');
    });
    expect(detailView.getByTestId('detail-balance').props.children).toBe('₹57.50');
    expect(detailView.queryByTestId('edit-customer-btn')).toBeNull();
    expect(await detailView.findByText('₹60.00/L')).toBeTruthy();
    expect(await detailView.findByText('2026-12')).toBeTruthy();
  });
});
