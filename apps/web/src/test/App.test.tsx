import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes, AuthenticatedGate } from '../App';
import { AuthProvider } from '../context/AuthContext';
import { createAppQueryClient } from '../lib/query-client';

function jsonResponse(data: unknown, status = 200) {
  return new Response(
    JSON.stringify({
      success: status < 400,
      ...(status < 400 ? { data } : { error: data }),
      meta: { requestId: 'req-test', timestamp: '2026-12-03T10:00:00.000Z' },
    }),
    { status, headers: { 'Content-Type': 'application/json' } }
  );
}

function renderWithAuth(initialRoute = '/') {
  const queryClient = createAppQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AuthenticatedGate />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function renderAuthenticatedRoutes(initialRoute: string) {
  const queryClient = createAppQueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <MemoryRouter initialEntries={[initialRoute]}>
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}

function mockCommonApi(role: 'owner' | 'manager' = 'owner') {
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = String(input);
    const method = (init?.method ?? 'GET').toUpperCase();

    if (url.endsWith('/api/auth/me')) {
      return Promise.resolve(
        jsonResponse({
          user: {
            id: 'u1',
            username: role,
            fullName: role === 'owner' ? 'Rajesh Patel' : 'Amit Kumar',
            role,
            isActive: true,
            createdAt: '2026-12-03T00:00:00Z',
          },
          csrfToken: 'csrf-123',
        })
      );
    }
    if (url.endsWith('/api/health')) {
      return Promise.resolve(
        jsonResponse({
          status: 'ok',
          service: 'my-dairy-api',
          appName: 'My Dairy',
          environment: 'test',
          timezone: 'Asia/Kolkata',
          currency: 'INR',
          database: { connected: true, schemaReady: true },
        })
      );
    }
    if (url.includes('/api/reports/summary')) {
      return Promise.resolve(
        jsonResponse({
          date: '2026-12-03',
          month: '2026-12',
          activeCustomers: 2,
          todayMorning: { litersMl: 2500, amountPaise: 15000, recordedCount: 2 },
          todayEvening: { litersMl: 1000, amountPaise: 6000, recordedCount: 1 },
          monthly: {
            totalMl: 3500,
            milkAmountPaise: 21000,
            cashCollectedPaise: 10000,
            outstandingBalancePaise: 11000,
          },
        })
      );
    }
    if (url.includes('/api/customers')) {
      return Promise.resolve(
        jsonResponse({
          customers: [
            {
              id: 'c1',
              fullName: 'Sita Devi',
              phone: '9876543210',
              address: 'House 12',
              routeOrder: 1,
              morningMl: 1500,
              eveningMl: 500,
              ratePerLiterPaise: 6000,
              isActive: true,
              notes: '',
              createdAt: '',
              updatedAt: '',
            },
          ],
        })
      );
    }
    if (url.includes('/api/settings')) {
      return Promise.resolve(
        jsonResponse({
          settings: {
            dairyName: 'My Dairy',
            defaultRatePaise: 6000,
            contactPhone: '9999999999',
            billFooterNote: 'Thank you!',
            updatedAt: '',
          },
        })
      );
    }
    if (url.includes('/api/users')) {
      return Promise.resolve(jsonResponse({ users: [] }));
    }
    if (url.includes('/api/audit-logs')) {
      return Promise.resolve(jsonResponse({ logs: [] }));
    }
    if (url.includes('/api/deliveries/bulk-default') && method === 'POST') {
      return Promise.resolve(jsonResponse({ recordedCount: 1 }));
    }
    if (url.includes('/api/deliveries') && method === 'POST') {
      return Promise.resolve(
        jsonResponse({ id: 'd-new', amountPaise: 9000, ratePerLiterPaise: 6000 })
      );
    }
    if (url.includes('/api/deliveries')) {
      return Promise.resolve(
        jsonResponse({
          date: '2026-12-03',
          session: 'morning',
          items: [
            {
              customerId: 'c1',
              customerName: 'Delivered Customer',
              phone: '',
              address: '',
              routeOrder: 1,
              defaultQuantityMl: 1000,
              customerRatePaise: 6000,
              deliveryId: 'd1',
              quantityMl: 1000,
              ratePerLiterPaise: 6000,
              amountPaise: 6000,
              status: 'delivered',
              notes: '',
              updatedAt: '2026-12-03T06:00:00Z',
            },
            {
              customerId: 'c2',
              customerName: 'Missed Customer',
              phone: '',
              address: '',
              routeOrder: 2,
              defaultQuantityMl: 1500,
              customerRatePaise: 6000,
              deliveryId: 'd2',
              quantityMl: 0,
              ratePerLiterPaise: 6000,
              amountPaise: 0,
              status: 'skipped',
              notes: 'Out of station',
              updatedAt: '2026-12-03T06:05:00Z',
            },
            {
              customerId: 'c3',
              customerName: 'Pending Customer',
              phone: '',
              address: '',
              routeOrder: 3,
              defaultQuantityMl: 500,
              customerRatePaise: 6000,
              deliveryId: null,
              quantityMl: null,
              ratePerLiterPaise: 6000,
              amountPaise: null,
              status: null,
              notes: '',
              updatedAt: null,
            },
          ],
        })
      );
    }
    if (url.includes('/api/billing')) {
      return Promise.resolve(
        jsonResponse({
          month: '2026-12',
          bills: [
            {
              id: 'b1',
              customerId: 'c1',
              customerName: 'Sita Devi',
              customerPhone: '9876543210',
              billingMonth: '2026-12',
              morningMl: 3000,
              eveningMl: 1000,
              totalMl: 4000,
              milkAmountPaise: 24000,
              previousDuePaise: 0,
              totalDuePaise: 24000,
              cashPaidPaise: 30000,
              balanceDuePaise: -6000,
              status: 'paid',
              finalizedAt: null,
              updatedAt: '',
            },
          ],
        })
      );
    }
    if (url.includes('/api/payments')) {
      return Promise.resolve(
        jsonResponse({
          payments: [
            {
              id: 'p1',
              customerId: 'c1',
              customerName: 'Sita Devi',
              monthlyBillId: 'b1',
              billingMonth: '2026-12',
              amountPaise: 10000,
              paymentDate: '2026-12-03',
              collectedByName: 'Rajesh Patel',
              notes: 'Cash received',
              createdAt: '2026-12-03T09:00:00Z',
            },
          ],
        })
      );
    }
    return Promise.resolve(jsonResponse({}));
  });
}

describe('My Dairy Mobile-First UI & Workflows', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('shows initial Owner setup screen when no users exist', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return Promise.resolve(jsonResponse({ code: 'UNAUTHORIZED', message: 'Auth required' }, 401));
      }
      if (url.endsWith('/api/auth/setup-status')) {
        return Promise.resolve(jsonResponse({ needsInitialSetup: true }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderWithAuth('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Set Up My Dairy Owner' })).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Create Owner Account' })).toBeInTheDocument();
  });

  it('shows Sign In screen when setup is complete and logs in to Dashboard without writing tokens to localStorage', async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, 'fetch').mockImplementation((input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/me')) {
        return Promise.resolve(jsonResponse({ code: 'UNAUTHORIZED', message: 'Auth required' }, 401));
      }
      if (url.endsWith('/api/auth/setup-status')) {
        return Promise.resolve(jsonResponse({ needsInitialSetup: false }));
      }
      if (url.endsWith('/api/auth/login')) {
        return Promise.resolve(
          jsonResponse({
            user: {
              id: 'u1',
              username: 'owner',
              fullName: 'Rajesh Patel',
              role: 'owner',
              isActive: true,
              createdAt: '2026-12-03T00:00:00Z',
            },
            csrfToken: 'csrf-123',
          })
        );
      }
      if (url.endsWith('/api/health')) {
        return Promise.resolve(
          jsonResponse({
            status: 'ok',
            service: 'my-dairy-api',
            appName: 'My Dairy',
            environment: 'test',
            timezone: 'Asia/Kolkata',
            currency: 'INR',
            database: { connected: true, schemaReady: true },
          })
        );
      }
      if (url.includes('/api/reports/summary')) {
        return Promise.resolve(
          jsonResponse({
            date: '2026-12-03',
            month: '2026-12',
            activeCustomers: 2,
            todayMorning: { litersMl: 2500, amountPaise: 15000, recordedCount: 2 },
            todayEvening: { litersMl: 1000, amountPaise: 6000, recordedCount: 1 },
            monthly: {
              totalMl: 3500,
              milkAmountPaise: 21000,
              cashCollectedPaise: 10000,
              outstandingBalancePaise: 11000,
            },
          })
        );
      }
      if (url.includes('/api/payments')) {
        return Promise.resolve(jsonResponse({ payments: [] }));
      }
      if (url.includes('/api/deliveries')) {
        return Promise.resolve(jsonResponse({ date: '2026-12-03', session: 'morning', items: [] }));
      }
      return Promise.resolve(jsonResponse({}));
    });

    renderWithAuth('/');

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Sign In to My Dairy' })).toBeInTheDocument();
    });

    await user.type(screen.getByLabelText('Username'), 'owner');
    await user.type(screen.getByLabelText('Password'), 'StrongPass123!');
    await user.click(screen.getByRole('button', { name: 'Sign In' }));

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'My Dairy Dashboard' })).toBeInTheDocument();
    });

    expect(screen.getByText('3.5 L')).toBeInTheDocument();
    expect(screen.getByText('₹210.00')).toBeInTheDocument();
    expect(localStorage.length).toBe(0);
  });

  it('renders 5-tab mobile bottom bar and safe bottom clearance across mobile & tablet breakpoints', async () => {
    const viewports = [320, 360, 375, 390, 430, 768, 1024];
    mockCommonApi('owner');

    for (const width of viewports) {
      Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: width });
      const { container, unmount } = renderAuthenticatedRoutes('/');

      await waitFor(() => {
        expect(screen.getByRole('heading', { name: 'My Dairy Dashboard' })).toBeInTheDocument();
      });

      const mobileNav = screen.getByRole('navigation', { name: 'Quick Mobile Navigation' });
      const links = within(mobileNav).getAllByRole('link');
      expect(links.map((l) => l.textContent)).toEqual([
        'Home',
        'Delivery',
        'Customers',
        'Payments',
        'More',
      ]);

      // Bottom nav labels must never use truncate (prevents Custom... on 320-390px phones)
      for (const link of links) {
        expect(link).toHaveClass('min-h-12');
        const labelSpan = link.querySelector('span');
        expect(labelSpan).toHaveClass('whitespace-nowrap');
        expect(labelSpan).not.toHaveClass('truncate');
      }

      // Header dairy title must not truncate on mobile
      const headerEl = container.querySelector('header');
      expect(headerEl).toBeTruthy();
      const mobileTitle = within(headerEl!).getByText('My Dairy');
      expect(mobileTitle).toHaveClass('whitespace-nowrap');
      expect(mobileTitle).not.toHaveClass('truncate');

      // Touch target checks for header buttons
      expect(within(headerEl!).getByRole('button', { name: 'Open navigation menu' })).toHaveClass(
        'h-11',
        'w-11'
      );
      expect(within(headerEl!).getByRole('button', { name: 'Sign out' })).toHaveClass(
        'h-11',
        'min-w-11'
      );

      const mainEl = container.querySelector('main');
      expect(mainEl).toHaveClass('main-safe-bottom');
      const rootShell = container.firstElementChild;
      expect(rootShell).toHaveClass('overflow-x-hidden');

      unmount();
    }

    // Verify More page cards render cleanly on 320px screen
    Object.defineProperty(window, 'innerWidth', { writable: true, configurable: true, value: 320 });
    const moreView = renderAuthenticatedRoutes('/more');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'More' })).toBeInTheDocument();
    });
    expect(screen.getByText('Dairy Settings & Password')).toBeInTheDocument();
    expect(screen.getByText('Security Audit Logs')).toBeInTheDocument();
    moreView.unmount();
  });

  it('supports 3-section 250 ml stepper, decrement disable at zero, manual ml/L validation, Telugu labels, and bulk confirmation', async () => {
    const user = userEvent.setup();
    const fetchSpy = mockCommonApi('manager');

    renderAuthenticatedRoutes('/delivery/morning');

    await waitFor(() => {
      expect(screen.getByText('Delivered 1 · Skipped 1 · Pending 1')).toBeInTheDocument();
    });

    expect(screen.getByText('Missed / Skipped')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();

    // Default for Pending Customer is 500 ml (అర లీటర్)
    expect(screen.getByLabelText('Selected quantity for Pending Customer')).toHaveTextContent(
      '500 ml (0.5 L)'
    );
    expect(
      screen.getByLabelText('Telugu quantity description for Pending Customer')
    ).toHaveTextContent('అర లీటర్');

    // Tap +250 ml on Pending Customer (500 ml -> 750 ml, ముప్పావు లీటర్, @ ₹60/L = ₹45.00)
    await user.click(
      screen.getByRole('button', { name: 'Increase quantity by 250 ml for Pending Customer' })
    );
    expect(screen.getByLabelText('Selected quantity for Pending Customer')).toHaveTextContent(
      '750 ml (0.75 L)'
    );
    expect(
      screen.getByLabelText('Telugu quantity description for Pending Customer')
    ).toHaveTextContent('ముప్పావు లీటర్');
    expect(screen.getByLabelText('Calculated amount for Pending Customer')).toHaveTextContent(
      '₹45.00'
    );

    // Tap +250 ml again (750 ml -> 1000 ml, ఒక లీటర్, @ ₹60/L = ₹60.00)
    await user.click(
      screen.getByRole('button', { name: 'Increase quantity by 250 ml for Pending Customer' })
    );
    expect(screen.getByLabelText('Selected quantity for Pending Customer')).toHaveTextContent(
      '1000 ml (1 L)'
    );
    expect(
      screen.getByLabelText('Telugu quantity description for Pending Customer')
    ).toHaveTextContent('ఒక లీటర్');

    // Quick-select 1.25 L (1250 ml @ ₹60/L = ₹75.00)
    const quickGroup = screen.getByRole('group', {
      name: 'Quick select quantities for Pending Customer',
    });
    await user.click(within(quickGroup).getByRole('button', { name: '1.25 L' }));
    expect(screen.getByLabelText('Selected quantity for Pending Customer')).toHaveTextContent(
      '1250 ml (1.25 L)'
    );
    expect(screen.getByLabelText('Calculated amount for Pending Customer')).toHaveTextContent(
      '₹75.00'
    );

    // Manual entry of invalid 300 ml shows validation message
    const manualInput = screen.getByLabelText('Manual quantity for Pending Customer');
    await user.clear(manualInput);
    await user.type(manualInput, '300');
    expect(
      screen.getByText(/Enter a non-negative multiple of 250 ml/i)
    ).toBeInTheDocument();

    // Switch unit to L and enter 0.25 -> valid 250 ml (పావు లీటర్, ₹15.00)
    await user.click(
      screen.getByRole('button', { name: 'Switch quantity unit for Pending Customer' })
    );
    await user.clear(manualInput);
    await user.type(manualInput, '0.25');
    expect(screen.getByLabelText('Selected quantity for Pending Customer')).toHaveTextContent(
      '250 ml (0.25 L)'
    );
    expect(
      screen.getByLabelText('Telugu quantity description for Pending Customer')
    ).toHaveTextContent('పావు లీటర్');
    expect(screen.getByLabelText('Calculated amount for Pending Customer')).toHaveTextContent(
      '₹15.00'
    );

    // Decrement by 250 ml -> 0 ml disables decrement button
    const decrementBtn = screen.getByRole('button', {
      name: 'Decrease quantity by 250 ml for Pending Customer',
    });
    expect(decrementBtn).toBeEnabled();
    await user.click(decrementBtn);
    expect(screen.getByLabelText('Selected quantity for Pending Customer')).toHaveTextContent(
      '0 ml (0 L)'
    );
    expect(decrementBtn).toBeDisabled();

    // Tap Bulk Default -> opens confirmation dialog before executing
    await user.click(screen.getByRole('button', { name: /Mark 1 Pending Default/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Confirm Bulk Delivery' }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/deliveries/bulk-default',
        expect.objectContaining({ method: 'POST' })
      );
    });
  });

  it('enforces Owner vs Manager RBAC across Customers, Billing, Reports, and More', async () => {
    // Manager: read-only on Customers, sees More options without Manager Accounts/Audit Logs
    mockCommonApi('manager');
    const mgrCustView = renderAuthenticatedRoutes('/customers');
    await waitFor(() => {
      expect(screen.getByText('Sita Devi')).toBeInTheDocument();
    });
    expect(screen.getByText('Read-Only (Manager)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add Customer' })).not.toBeInTheDocument();
    mgrCustView.unmount();

    const mgrMoreView = renderAuthenticatedRoutes('/more');
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'More' })).toBeInTheDocument();
    });
    expect(screen.getAllByText('Monthly Billing').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Manager Accounts')).not.toBeInTheDocument();
    mgrMoreView.unmount();

    // Owner: sees Advance credit on Monthly Billing and missed deliveries on Reports
    vi.restoreAllMocks();
    mockCommonApi('owner');
    const ownerBillView = renderAuthenticatedRoutes('/billing');
    await waitFor(() => {
      expect(screen.getAllByText('Advance ₹60.00').length).toBeGreaterThanOrEqual(1);
    });
    ownerBillView.unmount();

    const ownerReportView = renderAuthenticatedRoutes('/reports');
    await waitFor(() => {
      expect(screen.getAllByText('Missed Customer').length).toBeGreaterThanOrEqual(1);
    });
    expect(screen.getByRole('button', { name: 'Export CSV' })).toBeInTheDocument();
    ownerReportView.unmount();
  });

  it('opens and closes mobile navigation drawer', async () => {
    const user = userEvent.setup();
    mockCommonApi('owner');

    renderAuthenticatedRoutes('/customers');
    await waitFor(() => {
      expect(screen.getByText('Sita Devi')).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: 'Open navigation menu' }));
    expect(screen.getByRole('dialog', { name: 'Mobile Navigation' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Close navigation menu' }));
    expect(screen.queryByRole('dialog', { name: 'Mobile Navigation' })).not.toBeInTheDocument();
  });
});
