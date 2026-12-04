import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';
import React from 'react';
import { ReportsScreenView } from '../src/components/reports/ReportsScreenView';
import { SettingsScreenView } from '../src/components/settings/SettingsScreenView';
import { useAuth } from '../src/context/AuthContext';
import { getKolkataCurrentMonth, getKolkataToday } from '../src/lib/format';

jest.mock('../src/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

describe('ReportsScreenView & SettingsScreenView', () => {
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

  it('displays daily, morning/evening, missed/skipped, outstanding, and monthly reports', async () => {
    const today = getKolkataToday();
    const month = getKolkataCurrentMonth();

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/reports/summary')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              date: today,
              month,
              activeCustomers: 4,
              todayMorning: { litersMl: 3000, amountPaise: 19500, recordedCount: 3 },
              todayEvening: { litersMl: 1500, amountPaise: 9750, recordedCount: 2 },
              monthly: {
                totalMl: 50000,
                milkAmountPaise: 325000,
                cashCollectedPaise: 250000,
                outstandingBalancePaise: 75000,
              },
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
                  customerName: 'Padma',
                  customerPhone: '9000011111',
                  billingMonth: month,
                  morningMl: 30000,
                  eveningMl: 20000,
                  totalMl: 50000,
                  milkAmountPaise: 325000,
                  previousDuePaise: 0,
                  totalDuePaise: 325000,
                  cashPaidPaise: 250000,
                  balanceDuePaise: 75000,
                  status: 'finalized',
                  finalizedAt: '2026-12-04T00:00:00Z',
                  updatedAt: '2026-12-04T00:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r2', timestamp: '2026-12-04T00:00:00Z' },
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
                  customerId: 'c-skip',
                  customerName: 'Skipped Customer',
                  phone: '',
                  address: '',
                  routeOrder: 1,
                  defaultQuantityMl: 500,
                  customerRatePaise: 6000,
                  deliveryId: 'd-skip',
                  quantityMl: 0,
                  ratePerLiterPaise: 6000,
                  amountPaise: 0,
                  status: 'skipped',
                  notes: '',
                  updatedAt: '2026-12-04T06:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r3', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          success: true,
          data: { date: today, session: 'evening', items: [] },
          meta: { requestId: 'r4', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { getByTestId, findByText, findAllByText } = await render(
      <QueryClientProvider client={qc}>
        <ReportsScreenView />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(getByTestId('report-daily-milk').props.children).toBe('4.5 L');
    });
    expect(getByTestId('report-monthly-sales').props.children).toBe('₹3,250.00');
    expect(getByTestId('report-monthly-collection').props.children).toBe('₹2,500.00');
    expect(await findByText('Skipped Customer (Morning)')).toBeTruthy();
    expect((await findAllByText('Padma')).length).toBe(2);
  });

  it('enforces Owner vs Manager visibility in Settings, Users, Sessions, and Audit Logs', async () => {
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/settings')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              settings: {
                dairyName: 'My Dairy',
                defaultRatePaise: 6500,
                contactPhone: '9999988888',
                billFooterNote: 'Pay by 5th',
                updatedAt: '2026-12-01T00:00:00Z',
              },
            },
            meta: { requestId: 'r1', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/auth/sessions')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              sessions: [
                {
                  id: 's1',
                  clientType: 'mobile',
                  deviceLabel: 'Google Pixel 8',
                  expiresAt: '2026-12-05T00:00:00Z',
                  lastSeenAt: '2026-12-04T05:00:00Z',
                  createdAt: '2026-12-04T04:00:00Z',
                  isCurrent: true,
                },
              ],
            },
            meta: { requestId: 'r2', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/users')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              users: [
                {
                  id: 'u1',
                  username: 'owner',
                  fullName: 'Owner',
                  role: 'owner',
                  isActive: true,
                  createdAt: '2026-12-01T00:00:00Z',
                },
                {
                  id: 'u2',
                  username: 'brother',
                  fullName: 'Brother Manager',
                  role: 'manager',
                  isActive: true,
                  createdAt: '2026-12-02T00:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r3', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/audit-logs')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              logs: [
                {
                  id: 'l1',
                  actorUserId: 'u1',
                  action: 'LOGIN',
                  entityType: 'session',
                  entityId: 'u1',
                  summary: 'Owner signed in via mobile',
                  createdAt: '2026-12-04T05:00:00Z',
                },
              ],
            },
            meta: { requestId: 'r4', timestamp: '2026-12-04T00:00:00Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    // Owner sees Settings save, Manager users, and Audit Logs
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
        <SettingsScreenView />
      </QueryClientProvider>
    );

    expect(await ownerView.findByTestId('settings-save-btn')).toBeTruthy();
    expect(await ownerView.findByTestId('owner-users-section')).toBeTruthy();
    expect(await ownerView.findByTestId('owner-audit-logs-section')).toBeTruthy();
    expect(await ownerView.findByText('Owner signed in via mobile')).toBeTruthy();

    // Manager does NOT see Owner-only controls or audit logs
    mockedUseAuth.mockReturnValue({
      user: {
        id: 'u2',
        username: 'brother',
        fullName: 'Brother Manager',
        role: 'manager',
        isActive: true,
        createdAt: '2026-12-02T00:00:00Z',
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
        <SettingsScreenView />
      </QueryClientProvider>
    );

    expect(await mgrView.findByTestId('pw-submit-btn')).toBeTruthy();
    expect(await mgrView.findByText('Google Pixel 8')).toBeTruthy();
    expect(mgrView.queryByTestId('settings-save-btn')).toBeNull();
    expect(mgrView.queryByTestId('owner-users-section')).toBeNull();
    expect(mgrView.queryByTestId('owner-audit-logs-section')).toBeNull();
  });
});
