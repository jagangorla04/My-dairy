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
