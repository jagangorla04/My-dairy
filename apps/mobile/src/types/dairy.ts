export type DeliverySession = 'morning' | 'evening';
export type DeliveryStatus = 'pending' | 'delivered' | 'skipped';
export type BillStatus = 'open' | 'finalized' | 'paid';

export interface CustomerRecord {
  id: string;
  fullName: string;
  phone: string;
  address: string;
  routeOrder: number;
  morningMl: number;
  eveningMl: number;
  ratePerLiterPaise: number;
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRateHistoryRecord {
  id: string;
  customerId: string;
  ratePerLiterPaise: number;
  effectiveFrom: string;
  createdByUserId: string | null;
  createdAt: string;
}

export interface CustomerDeliveryHistoryRecord {
  id: string;
  deliveryDate: string;
  session: DeliverySession;
  quantityMl: number;
  ratePerLiterPaise: number;
  amountPaise: number;
  status: DeliveryStatus;
  notes: string;
  updatedAt: string;
}

export interface SessionDeliveryItem {
  customerId: string;
  customerName: string;
  phone: string;
  address: string;
  routeOrder: number;
  defaultQuantityMl: number;
  customerRatePaise: number;
  deliveryId: string | null;
  quantityMl: number | null;
  ratePerLiterPaise: number;
  amountPaise: number | null;
  status: DeliveryStatus | null;
  notes: string;
  updatedAt: string | null;
}

export interface MonthlyBillRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  billingMonth: string;
  morningMl: number;
  eveningMl: number;
  totalMl: number;
  milkAmountPaise: number;
  previousDuePaise: number;
  totalDuePaise: number;
  cashPaidPaise: number;
  balanceDuePaise: number;
  status: BillStatus;
  finalizedAt: string | null;
  updatedAt: string;
}

export interface CashPaymentRecord {
  id: string;
  customerId: string;
  customerName: string;
  monthlyBillId: string | null;
  billingMonth: string;
  amountPaise: number;
  paymentDate: string;
  collectedByName: string;
  notes: string;
  createdAt: string;
}

export interface SummarySessionTotals {
  litersMl: number;
  amountPaise: number;
  recordedCount: number;
  deliveredCount?: number;
  skippedCount?: number;
  pendingCount?: number;
}

export interface BulkDeliveryEntryInput {
  customer_id: string;
  quantity_ml: number;
  status: DeliveryStatus;
  notes?: string;
}

export interface BulkDeliveryResult {
  date: string;
  session: DeliverySession;
  totalCount: number;
  deliveredCount: number;
  skippedCount: number;
  pendingCount: number;
  totalDeliveredMl: number;
  totalAmountPaise: number;
}

export interface SummaryReportData {
  date: string;
  month: string;
  activeCustomers: number;
  todayMorning: SummarySessionTotals;
  todayEvening: SummarySessionTotals;
  monthly: {
    totalMl: number;
    milkAmountPaise: number;
    cashCollectedPaise: number;
    outstandingBalancePaise: number;
  };
}

export interface DairySettings {
  dairyName: string;
  defaultRatePaise: number;
  contactPhone: string;
  billFooterNote: string;
  managerCanRecordExpenses: boolean;
  updatedAt: string;
}

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
}

export type ExpenseGroupType = 'FEED' | 'MEDICINE' | 'OTHER';
export type ExpenseUnit = 'kg' | 'gram' | 'litre' | 'bag' | 'katta' | 'piece' | 'other';
export type ExpensePaymentMethod = 'cash';
export type ExpensePaymentStatus = 'paid' | 'unpaid';
export type AnimalScope = 'dairy' | 'single' | 'multiple';
export type ExpensePeriod = 'today' | 'week' | 'month' | 'custom';
export type ExpenseExportType =
  | 'daily'
  | 'monthly'
  | 'category'
  | 'feed'
  | 'medicine'
  | 'animal'
  | 'supplier'
  | 'pnl';

export interface ExpenseCategoryRecord {
  id: string;
  groupType: ExpenseGroupType;
  name: string;
  teluguName: string;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AnimalRecord {
  id: string;
  tagOrName: string;
  animalType: string;
  purchaseDate: string | null;
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LinkedAnimalSummary {
  id: string;
  tagOrName: string;
  animalType: string;
}

export interface DairyExpenseRecord {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryTeluguName: string;
  groupType: ExpenseGroupType;
  itemName: string;
  purchaseDate: string;
  quantityMilli: number;
  unit: ExpenseUnit;
  unitPricePaise: number;
  totalAmountPaise: number;
  paidAmountPaise: number;
  supplierName: string;
  paymentMethod: ExpensePaymentMethod;
  paymentStatus: ExpensePaymentStatus;
  animalScope: AnimalScope;
  animals: LinkedAnimalSummary[];
  doctorName: string;
  treatmentPurpose: string;
  followUpDate: string | null;
  isFinalized: boolean;
  notes: string;
  recordedByUserId: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseAuditRecord {
  id: string;
  expenseId: string;
  actorUserId: string | null;
  actorName: string;
  action: 'CREATE' | 'UPDATE' | 'MARK_PAID' | 'FINALIZE' | 'UNFINALIZE' | 'DELETE';
  summary: string;
  previousSnapshotJson: string | null;
  newSnapshotJson: string | null;
  createdAt: string;
}

export interface ExpensePeriodBreakdown {
  fromDate: string;
  toDate: string;
  feedPaise: number;
  medicinePaise: number;
  otherPaise: number;
  totalExpensesPaise: number;
  paidExpensesPaise: number;
  outstandingSupplierPaise: number;
  expenseCount: number;
  unpaidCount: number;
}

export interface ProfitAndLossSummary {
  fromDate: string;
  toDate: string;
  billingMonthReference: string;
  milkSalesRevenuePaise: number;
  feedExpensesPaise: number;
  medicineExpensesPaise: number;
  otherExpensesPaise: number;
  totalRecordedExpensesPaise: number;
  operatingSurplusPaise: number;
  cashCollectedPaise: number;
  customerOutstandingPaise: number;
  customerAdvancePaise: number;
  expensesActuallyPaidPaise: number;
  supplierOutstandingPaise: number;
}

export interface CategoryExpenseSummary {
  categoryId: string;
  categoryName: string;
  categoryTeluguName: string;
  groupType: ExpenseGroupType;
  totalAmountPaise: number;
  paidAmountPaise: number;
  unpaidAmountPaise: number;
  entryCount: number;
}

export interface SupplierExpenseSummary {
  supplierName: string;
  totalAmountPaise: number;
  paidAmountPaise: number;
  outstandingPaise: number;
  entryCount: number;
}

export interface AnimalExpenseSummary {
  animalId: string;
  tagOrName: string;
  animalType: string;
  isActive: boolean;
  directAmountPaise: number;
  sharedAllocatedPaise: number;
  totalAllocatedPaise: number;
  entryCount: number;
}

export interface DailyExpenseSummary {
  date: string;
  feedPaise: number;
  medicinePaise: number;
  otherPaise: number;
  totalPaise: number;
  entryCount: number;
}

export interface ExpenseSummaryReport {
  todayDate: string;
  month: string;
  todaySummary: ExpensePeriodBreakdown;
  monthSummary: ExpensePeriodBreakdown;
  periodSummary: ExpensePeriodBreakdown;
  profitAndLoss: ProfitAndLossSummary;
  byCategory: CategoryExpenseSummary[];
  bySupplier: SupplierExpenseSummary[];
  byAnimal: AnimalExpenseSummary[];
  dailyTrend: DailyExpenseSummary[];
}
