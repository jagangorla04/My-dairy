import NetInfo from '@react-native-community/netinfo';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, waitFor } from '@testing-library/react-native';
import * as Sharing from 'expo-sharing';
import React from 'react';
import { AnimalsScreenView } from '../src/components/expenses/AnimalsScreenView';
import { ExpenseFormView } from '../src/components/expenses/ExpenseFormView';
import { ExpenseReportsPnlView } from '../src/components/expenses/ExpenseReportsPnlView';
import { ExpensesDashboardView } from '../src/components/expenses/ExpensesDashboardView';
import { useAuth } from '../src/context/AuthContext';
import { LanguageProvider } from '../src/context/LanguageContext';

jest.mock('../src/context/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

const MOCK_CATEGORIES = [
  {
    id: 'cat-feed-dhana',
    groupType: 'FEED',
    name: 'Concentrate feed / Dhana',
    teluguName: 'దాణా',
    isSystem: true,
    isActive: true,
    sortOrder: 50,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-med-vet',
    groupType: 'MEDICINE',
    name: 'Veterinary medicines',
    teluguName: 'పశువుల మందులు',
    isSystem: true,
    isActive: true,
    sortOrder: 10,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'cat-other-elec',
    groupType: 'OTHER',
    name: 'Electricity',
    teluguName: 'కరెంటు బిల్లు',
    isSystem: true,
    isActive: true,
    sortOrder: 30,
    createdAt: '',
    updatedAt: '',
  },
];

const MOCK_ANIMALS = [
  {
    id: 'animal-1',
    tagOrName: 'BUF-101 Lakshmi',
    animalType: 'Buffalo',
    purchaseDate: '2025-05-01',
    isActive: true,
    notes: '',
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'animal-2',
    tagOrName: 'COW-202 Ganga',
    animalType: 'Cow',
    purchaseDate: null,
    isActive: true,
    notes: '',
    createdAt: '',
    updatedAt: '',
  },
];

describe('Mobile Feed, Medicine, Animals, Expenses & P&L Module', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    jest.clearAllMocks();
    (NetInfo.fetch as jest.Mock).mockResolvedValue({
      isConnected: true,
      isInternetReachable: true,
    });
    mockedUseAuth.mockReturnValue({
      user: {
        id: 'u-owner',
        username: 'owner',
        fullName: 'Ramesh Owner',
        role: 'owner',
        isActive: true,
        createdAt: '',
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

  it('auto-calculates totals across units, supports medicine doctor fields + multi-animal selection, and submits POST /api/expenses', async () => {
    const postBodies: Record<string, unknown>[] = [];
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/api/expense-categories')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { categories: MOCK_CATEGORIES },
            meta: { requestId: 'r1', timestamp: '' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/animals')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { animals: MOCK_ANIMALS },
            meta: { requestId: 'r2', timestamp: '' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/expenses') && init?.method === 'POST') {
        postBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(
          JSON.stringify({
            success: true,
            data: { expense: { id: 'exp-new' } },
            meta: { requestId: 'r3', timestamp: '' },
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const onSaved = jest.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { getByTestId, findByTestId } = await render(
      <QueryClientProvider client={qc}>
        <LanguageProvider>
          <ExpenseFormView onSaved={onSaved} />
        </LanguageProvider>
      </QueryClientProvider>
    );

    expect(await findByTestId('cat-chip-cat-feed-dhana')).toBeTruthy();

    // Feed auto-calc check: 1.5 bag @ ₹850.00 = ₹1,275.00
    await fireEvent.changeText(getByTestId('exp-qty-input'), '1.5');
    await fireEvent.changeText(getByTestId('exp-unit-price-input'), '850');
    expect(getByTestId('exp-calculated-total').props.children).toBe('₹1,275.00');

    // Switch to MEDICINE + unit litre + multi-animal selection + doctor details
    await fireEvent.press(getByTestId('form-group-MEDICINE'));
    await fireEvent.press(getByTestId('unit-chip-litre'));
    await fireEvent.changeText(getByTestId('exp-item-name-input'), 'Calcium Tonic');
    await fireEvent.changeText(getByTestId('exp-qty-input'), '2');
    await fireEvent.changeText(getByTestId('exp-unit-price-input'), '250');
    expect(getByTestId('exp-calculated-total').props.children).toBe('₹500.00');

    await fireEvent.press(getByTestId('payment-status-unpaid'));
    await fireEvent.press(getByTestId('animal-scope-multiple'));
    await fireEvent.press(getByTestId('pick-animal-animal-1'));
    await fireEvent.press(getByTestId('pick-animal-animal-2'));
    await fireEvent.changeText(getByTestId('exp-doctor-input'), 'Dr. Srinivas');
    await fireEvent.changeText(getByTestId('exp-purpose-input'), 'Booster');
    await fireEvent.press(getByTestId('submit-expense-btn'));

    await waitFor(() => {
      expect(postBodies.length).toBe(1);
    });
    expect(postBodies[0]).toMatchObject({
      categoryId: 'cat-med-vet',
      itemName: 'Calcium Tonic',
      quantityMilli: 2000,
      unit: 'litre',
      unitPricePaise: 25000,
      totalAmountPaise: 50000,
      paymentStatus: 'unpaid',
      animalScope: 'multiple',
      animalIds: ['animal-1', 'animal-2'],
      doctorName: 'Dr. Srinivas',
    });
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('shows Expense Dashboard KPIs, restricts Add Expense for Manager when disabled, and displays P&L Operating Surplus + CSV Export for Owner', async () => {
    const summaryPayload = {
      todayDate: '2026-12-04',
      month: '2026-12',
      todaySummary: {
        fromDate: '2026-12-04',
        toDate: '2026-12-04',
        feedPaise: 9000,
        medicinePaise: 3000,
        otherPaise: 0,
        totalExpensesPaise: 12000,
        paidExpensesPaise: 9000,
        outstandingSupplierPaise: 3000,
        expenseCount: 2,
        unpaidCount: 1,
      },
      monthSummary: {
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        feedPaise: 9000,
        medicinePaise: 3000,
        otherPaise: 2000,
        totalExpensesPaise: 14000,
        paidExpensesPaise: 11000,
        outstandingSupplierPaise: 3000,
        expenseCount: 3,
        unpaidCount: 1,
      },
      periodSummary: {
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        feedPaise: 9000,
        medicinePaise: 3000,
        otherPaise: 2000,
        totalExpensesPaise: 14000,
        paidExpensesPaise: 11000,
        outstandingSupplierPaise: 3000,
        expenseCount: 3,
        unpaidCount: 1,
      },
      profitAndLoss: {
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        billingMonthReference: '2026-12',
        milkSalesRevenuePaise: 20000,
        feedExpensesPaise: 9000,
        medicineExpensesPaise: 3000,
        otherExpensesPaise: 2000,
        totalRecordedExpensesPaise: 14000,
        operatingSurplusPaise: 6000,
        cashCollectedPaise: 50000,
        customerOutstandingPaise: 0,
        customerAdvancePaise: 30000,
        expensesActuallyPaidPaise: 11000,
        supplierOutstandingPaise: 3000,
      },
      byCategory: [],
      bySupplier: [],
      byAnimal: [],
      dailyTrend: [],
    };

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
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
                managerCanRecordExpenses: false,
                updatedAt: '',
              },
            },
            meta: { requestId: 's1', timestamp: '' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/reports/expenses/summary')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: summaryPayload,
            meta: { requestId: 'sum1', timestamp: '' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/reports/expenses/export')) {
        return new Response('\uFEFFMetric,Amount\r\nOperating Surplus,60.00', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition': 'attachment; filename="my-dairy-pnl.csv"',
          },
        });
      }
      if (url.includes('/api/expenses')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { expenses: [] },
            meta: { requestId: 'l1', timestamp: '' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/animals')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { animals: MOCK_ANIMALS },
            meta: { requestId: 'a1', timestamp: '' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    // 1. Manager view: cannot add expense when managerCanRecordExpenses = false
    mockedUseAuth.mockReturnValue({
      user: {
        id: 'u-mgr',
        username: 'mgr',
        fullName: 'Brother Manager',
        role: 'manager',
        isActive: true,
        createdAt: '',
      },
      isLoading: false,
      sessionExpiredNotice: null,
      clearSessionNotice: jest.fn(),
      signIn: jest.fn(),
      signOut: jest.fn(),
      refreshSession: jest.fn(),
    });

    const qcMgr = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const mgrDash = await render(
      <QueryClientProvider client={qcMgr}>
        <LanguageProvider>
          <ExpensesDashboardView
            navigation={{
              onAddExpense: jest.fn(),
              onEditExpense: jest.fn(),
              onOpenReports: jest.fn(),
              onOpenAnimals: jest.fn(),
            }}
          />
        </LanguageProvider>
      </QueryClientProvider>
    );
    expect(await mgrDash.findByTestId('exp-today-feed')).toBeTruthy();
    expect(mgrDash.getByTestId('exp-today-feed').props.children).toBe('₹90.00');
    expect(mgrDash.getByTestId('exp-supplier-due').props.children).toBe('₹30.00');
    expect(mgrDash.queryByTestId('add-expense-btn')).toBeNull();
    qcMgr.clear();
    mgrDash.unmount();
  });

  it('displays Dairy Operating Surplus P&L and exports Excel CSV for Owner', async () => {
    const summaryPayload = {
      todayDate: '2026-12-04',
      month: '2026-12',
      todaySummary: {
        fromDate: '2026-12-04',
        toDate: '2026-12-04',
        feedPaise: 9000,
        medicinePaise: 3000,
        otherPaise: 0,
        totalExpensesPaise: 12000,
        paidExpensesPaise: 9000,
        outstandingSupplierPaise: 3000,
        expenseCount: 2,
        unpaidCount: 1,
      },
      monthSummary: {
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        feedPaise: 9000,
        medicinePaise: 3000,
        otherPaise: 2000,
        totalExpensesPaise: 14000,
        paidExpensesPaise: 11000,
        outstandingSupplierPaise: 3000,
        expenseCount: 3,
        unpaidCount: 1,
      },
      periodSummary: {
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        feedPaise: 9000,
        medicinePaise: 3000,
        otherPaise: 2000,
        totalExpensesPaise: 14000,
        paidExpensesPaise: 11000,
        outstandingSupplierPaise: 3000,
        expenseCount: 3,
        unpaidCount: 1,
      },
      profitAndLoss: {
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        billingMonthReference: '2026-12',
        milkSalesRevenuePaise: 20000,
        feedExpensesPaise: 9000,
        medicineExpensesPaise: 3000,
        otherExpensesPaise: 2000,
        totalRecordedExpensesPaise: 14000,
        operatingSurplusPaise: 6000,
        cashCollectedPaise: 50000,
        customerOutstandingPaise: 0,
        customerAdvancePaise: 30000,
        expensesActuallyPaidPaise: 11000,
        supplierOutstandingPaise: 3000,
      },
      byCategory: [],
      bySupplier: [],
      byAnimal: [],
      dailyTrend: [],
    };

    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/reports/expenses/summary')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: summaryPayload,
            meta: { requestId: 'sum2', timestamp: '' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/api/reports/expenses/export')) {
        return new Response('\uFEFFMetric,Amount\r\nOperating Surplus,60.00', {
          status: 200,
          headers: {
            'Content-Type': 'text/csv',
            'Content-Disposition': 'attachment; filename="my-dairy-pnl.csv"',
          },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const qcOwner = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const pnlScreen = await render(
      <QueryClientProvider client={qcOwner}>
        <LanguageProvider>
          <ExpenseReportsPnlView />
        </LanguageProvider>
      </QueryClientProvider>
    );
    expect(await pnlScreen.findByTestId('pnl-operating-surplus')).toBeTruthy();
    expect(pnlScreen.getByTestId('pnl-milk-revenue').props.children).toBe('₹200.00');
    expect(pnlScreen.getByTestId('pnl-operating-surplus').props.children).toBe('₹60.00');
    expect(pnlScreen.getByTestId('pnl-cash-collected').props.children).toBe('₹500.00');
    expect(pnlScreen.getByTestId('pnl-customer-advance').props.children).toBe('₹300.00');

    await fireEvent.press(pnlScreen.getByTestId('export-expense-csv-btn'));
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    expect(Sharing.shareAsync).toHaveBeenCalledTimes(1);
    qcOwner.clear();
    pnlScreen.unmount();
  });

  it('displays Animal Register entries for registered dairy animals', async () => {
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/api/animals')) {
        return new Response(
          JSON.stringify({
            success: true,
            data: { animals: MOCK_ANIMALS },
            meta: { requestId: 'a1', timestamp: '' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    }) as unknown as typeof fetch;

    const qcAnimals = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
    const animalsScreen = await render(
      <QueryClientProvider client={qcAnimals}>
        <LanguageProvider>
          <AnimalsScreenView />
        </LanguageProvider>
      </QueryClientProvider>
    );
    await waitFor(() => {
      expect(animalsScreen.getByText('BUF-101 Lakshmi')).toBeTruthy();
    });
    expect(animalsScreen.getByText('COW-202 Ganga')).toBeTruthy();
    qcAnimals.clear();
    animalsScreen.unmount();
  });
});
