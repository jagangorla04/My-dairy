import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { DashboardScreenView } from '../src/components/dashboard/DashboardScreenView';
import { LanguageProvider } from '../src/context/LanguageContext';
import { useAuth } from '../src/context/AuthContext';
import { getKolkataCurrentMonth, getKolkataToday } from '../src/lib/format';

jest.mock('../src/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

describe('DashboardScreenView', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
    mockedUseAuth.mockReturnValue({
      user: {
        id: 'u1',
        username: 'owner',
        fullName: 'Ramesh Owner',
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
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('displays live backend metrics and triggers quick actions', async () => {
    const today = getKolkataToday();
    const month = getKolkataCurrentMonth();

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/health')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              status: 'ok',
              service: 'my-dairy-api',
              appName: 'My Dairy',
              environment: 'production',
              timezone: 'Asia/Kolkata',
              currency: 'INR',
              database: { connected: true, schemaReady: true },
            },
            meta: { requestId: 'r1', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/reports/summary')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              date: today,
              month,
              activeCustomers: 12,
              todayMorning: { litersMl: 5500, amountPaise: 35750, recordedCount: 5 },
              todayEvening: { litersMl: 2000, amountPaise: 13000, recordedCount: 2 },
              monthly: {
                totalMl: 120000,
                milkAmountPaise: 780000,
                cashCollectedPaise: 500000,
                outstandingBalancePaise: 280000,
              },
            },
            meta: { requestId: 'r2', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/payments')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              payments: [
                {
                  id: 'p1',
                  customerId: 'c1',
                  customerName: 'Sita',
                  monthlyBillId: null,
                  billingMonth: month,
                  amountPaise: 15000,
                  paymentDate: today,
                  collectedByName: 'Ramesh',
                  notes: '',
                  createdAt: '2026-12-04T02:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r3', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('session=morning')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              date: today,
              session: 'morning',
              items: [
                {
                  customerId: 'c1',
                  customerName: 'Sita',
                  phone: '',
                  address: '',
                  routeOrder: 1,
                  defaultQuantityMl: 1000,
                  customerRatePaise: 6500,
                  deliveryId: null,
                  quantityMl: null,
                  ratePerLiterPaise: 6500,
                  amountPaise: null,
                  status: null,
                  notes: '',
                  updatedAt: null,
                },
              ],
            },
            meta: { requestId: 'r4', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: { date: today, session: 'evening', items: [] },
          meta: { requestId: 'r5', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const onMorning = jest.fn();
    const onEvening = jest.fn();
    const onCustomers = jest.fn();
    const onPayments = jest.fn();

    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const { getByTestId, getByText } = await render(
      <QueryClientProvider client={qc}>
        <LanguageProvider>
          <DashboardScreenView
            navigation={{
              onMorningDelivery: onMorning,
              onEveningDelivery: onEvening,
              onCustomers,
              onPayments,
            }}
          />
        </LanguageProvider>
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(getByTestId('kpi-today-total-milk').props.children).toBe('7.5 L');
    });

    expect(getByTestId('kpi-today-sales').props.children).toBe('₹487.50');
    expect(getByTestId('kpi-morning-liters').props.children).toBe('5.5 L');
    expect(getByTestId('kpi-evening-liters').props.children).toBe('2 L');
    expect(getByTestId('kpi-today-cash').props.children).toBe('₹150.00');
    expect(getByTestId('kpi-pending-count').props.children).toBe(1);
    expect(getByTestId('kpi-monthly-collections').props.children).toBe('₹5,000.00');
    expect(getByTestId('kpi-monthly-outstanding').props.children).toBe('₹2,800.00');

    // Toggle EN -> తెలుగు updates Dashboard metrics & quick actions to Telugu
    await fireEvent.press(getByTestId('dashboard-language-toggle'));
    expect(getByText('నేటి మొత్తం పాలు')).toBeTruthy();
    expect(getByText('ఉదయం డెలివరీ')).toBeTruthy();
    await fireEvent.press(getByTestId('dashboard-language-toggle'));
    expect(getByText("Today's Total Milk")).toBeTruthy();

    await fireEvent.press(getByTestId('qa-morning-delivery'));
    await fireEvent.press(getByTestId('qa-evening-delivery'));
    await fireEvent.press(getByTestId('qa-view-customers'));
    await fireEvent.press(getByTestId('qa-collect-cash'));

    expect(onMorning).toHaveBeenCalledTimes(1);
    expect(onEvening).toHaveBeenCalledTimes(1);
    expect(onCustomers).toHaveBeenCalledTimes(1);
    expect(onPayments).toHaveBeenCalledTimes(1);
  });
});
