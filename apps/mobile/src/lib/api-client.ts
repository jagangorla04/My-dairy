import * as Crypto from 'expo-crypto';
import { MOBILE_CONFIG } from '../config/env';
import type { AuthUser, MobileAuthSessionResponse, UserRole, UserSessionInfo } from '../types/auth';
import type {
  AnimalRecord,
  AnimalScope,
  AuditLogRecord,
  BulkDeliveryEntryInput,
  BulkDeliveryResult,
  CashPaymentRecord,
  CustomerDeliveryHistoryRecord,
  CustomerRateHistoryRecord,
  CustomerRecord,
  DairyExpenseRecord,
  DairySettings,
  DeliverySession,
  DeliveryStatus,
  ExpenseAuditRecord,
  ExpenseCategoryRecord,
  ExpenseExportType,
  ExpenseGroupType,
  ExpensePaymentStatus,
  ExpensePeriod,
  ExpenseSummaryReport,
  ExpenseUnit,
  MonthlyBillRecord,
  SessionDeliveryItem,
  SummaryReportData,
} from '../types/dairy';

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorEnvelope {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  meta?: {
    requestId?: string;
    timestamp?: string;
  };
}

export interface ApiSuccessEnvelope<T> {
  success: true;
  data: T;
  meta: {
    requestId: string;
    timestamp: string;
  };
}

export interface HealthStatus {
  status: 'ok' | 'degraded';
  service: string;
  appName: string;
  environment: 'development' | 'production' | 'test';
  timezone: string;
  currency: 'INR';
  database: {
    connected: boolean;
    schemaReady: boolean;
  };
  mobileApp?: {
    latestVersion: string;
    latestVersionCode: number;
    otaChannel: string;
    apkUrl: string | null;
  };
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];
  public readonly requestId?: string;

  constructor(
    message: string,
    options: {
      status: number;
      code: string;
      details?: ApiErrorDetail[];
      requestId?: string;
    }
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.code = options.code;
    this.details = options.details;
    this.requestId = options.requestId;
  }

  get isRateLimited(): boolean {
    return this.status === 429 || this.code === 'RATE_LIMITED';
  }

  get isUnauthorized(): boolean {
    return this.status === 401 || this.code === 'UNAUTHORIZED';
  }
}

interface AuthSessionMemory {
  sessionToken: string | null;
  csrfToken: string | null;
}

const sessionMemory: AuthSessionMemory = {
  sessionToken: null,
  csrfToken: null,
};

let unauthorizedHandler: (() => void) | null = null;

export function setMobileAuthTokens(tokens: {
  sessionToken: string | null;
  csrfToken: string | null;
}): void {
  sessionMemory.sessionToken = tokens.sessionToken;
  sessionMemory.csrfToken = tokens.csrfToken;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

function buildUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${MOBILE_CONFIG.apiBaseUrl}${normalizedPath}`;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit & { skipUnauthorizedCallback?: boolean } = {}
): Promise<T> {
  const { skipUnauthorizedCallback, ...fetchInit } = init;
  const headers = new Headers(fetchInit.headers);
  const method = (fetchInit.method ?? 'GET').toUpperCase();

  headers.set('X-My-Dairy-Client', MOBILE_CONFIG.clientHeaderValue);
  headers.set('Accept', 'application/json');

  if (fetchInit.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (sessionMemory.sessionToken) {
    headers.set('Authorization', `Bearer ${sessionMemory.sessionToken}`);
  }

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && sessionMemory.csrfToken) {
    headers.set('X-CSRF-Token', sessionMemory.csrfToken);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      ...fetchInit,
      headers,
      credentials: 'omit',
    });
  } catch {
    throw new ApiClientError(
      'Unable to reach the My Dairy server. Check your internet connection and try again.',
      { status: 0, code: 'NETWORK_ERROR' }
    );
  }

  let jsonBody: unknown = null;
  const contentType = response.headers.get('Content-Type') ?? '';
  if (contentType.includes('application/json')) {
    try {
      jsonBody = await response.json();
    } catch {
      jsonBody = null;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && !skipUnauthorizedCallback && unauthorizedHandler) {
      unauthorizedHandler();
    }

    const errEnv = jsonBody as Partial<ApiErrorEnvelope> | null;
    throw new ApiClientError(
      errEnv?.error?.message || `Request failed with status ${response.status}`,
      {
        status: response.status,
        code: errEnv?.error?.code || 'HTTP_ERROR',
        details: errEnv?.error?.details,
        requestId: errEnv?.meta?.requestId,
      }
    );
  }

  const successEnv = jsonBody as Partial<ApiSuccessEnvelope<T>> | null;
  if (!successEnv || successEnv.success !== true || successEnv.data === undefined) {
    throw new ApiClientError('Unexpected server response format', {
      status: response.status,
      code: 'INVALID_RESPONSE',
    });
  }

  return successEnv.data;
}

export function fetchHealthStatus(): Promise<HealthStatus> {
  return apiRequest<HealthStatus>('/api/health', { skipUnauthorizedCallback: true });
}

export async function loginMobile(input: {
  username: string;
  password: string;
  deviceLabel?: string;
}): Promise<MobileAuthSessionResponse> {
  return apiRequest<MobileAuthSessionResponse>('/api/auth/mobile/login', {
    method: 'POST',
    body: JSON.stringify(input),
    skipUnauthorizedCallback: true,
  });
}

export async function fetchCurrentSession(): Promise<MobileAuthSessionResponse> {
  return apiRequest<MobileAuthSessionResponse>('/api/auth/me');
}

export async function logoutMobile(): Promise<void> {
  try {
    await apiRequest<{ loggedOut: boolean }>('/api/auth/logout', {
      method: 'POST',
      skipUnauthorizedCallback: true,
    });
  } finally {
    setMobileAuthTokens({ sessionToken: null, csrfToken: null });
  }
}

export function changePassword(input: {
  currentPassword: string;
  newPassword: string;
}): Promise<{ changed: boolean }> {
  return apiRequest<{ changed: boolean }>('/api/auth/change-password', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listActiveSessions(): Promise<{ sessions: UserSessionInfo[] }> {
  return apiRequest<{ sessions: UserSessionInfo[] }>('/api/auth/sessions');
}

export function revokeSession(sessionId: string): Promise<{ revoked: boolean }> {
  return apiRequest<{ revoked: boolean }>(
    `/api/auth/sessions/${encodeURIComponent(sessionId)}/revoke`,
    { method: 'POST' }
  );
}

export function getSummaryReport(params?: {
  date?: string;
  month?: string;
}): Promise<SummaryReportData> {
  const qs = new URLSearchParams();
  if (params?.date) {
    qs.set('date', params.date);
  }
  if (params?.month) {
    qs.set('month', params.month);
  }
  const q = qs.toString();
  return apiRequest<SummaryReportData>(`/api/reports/summary${q ? `?${q}` : ''}`);
}

export function getDeliveries(
  date: string,
  session: DeliverySession
): Promise<{ date: string; session: DeliverySession; items: SessionDeliveryItem[] }> {
  return apiRequest<{ date: string; session: DeliverySession; items: SessionDeliveryItem[] }>(
    `/api/deliveries?date=${encodeURIComponent(date)}&session=${encodeURIComponent(session)}`
  );
}

export function recordDelivery(input: {
  customerId: string;
  deliveryDate: string;
  session: DeliverySession;
  quantityMl: number;
  status: DeliveryStatus;
  notes: string;
}): Promise<{ id: string; amountPaise: number; ratePerLiterPaise: number }> {
  return apiRequest<{ id: string; amountPaise: number; ratePerLiterPaise: number }>(
    '/api/deliveries',
    {
      method: 'POST',
      body: JSON.stringify(input),
    }
  );
}

export function bulkSaveDeliveries(input: {
  date: string;
  session: DeliverySession;
  deliveries: BulkDeliveryEntryInput[];
}): Promise<BulkDeliveryResult> {
  return apiRequest<BulkDeliveryResult>('/api/deliveries/bulk', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function bulkRecordDefaultDeliveries(input: {
  deliveryDate: string;
  session: DeliverySession;
}): Promise<{ recordedCount: number }> {
  return apiRequest<{ recordedCount: number }>('/api/deliveries/bulk-default', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function listMonthlyBills(
  month: string
): Promise<{ month: string; bills: MonthlyBillRecord[] }> {
  return apiRequest<{ month: string; bills: MonthlyBillRecord[] }>(
    `/api/billing?month=${encodeURIComponent(month)}`
  );
}

export function createIdempotencyKey(): string {
  return Crypto.randomUUID();
}

export function listCustomerBills(
  customerId: string
): Promise<{ month: string | null; bills: MonthlyBillRecord[] }> {
  return apiRequest<{ month: string | null; bills: MonthlyBillRecord[] }>(
    `/api/billing?customerId=${encodeURIComponent(customerId)}`
  );
}

export function generateMonthlyBills(
  month: string
): Promise<{ month: string; bills: MonthlyBillRecord[] }> {
  return apiRequest<{ month: string; bills: MonthlyBillRecord[] }>('/api/billing/generate', {
    method: 'POST',
    body: JSON.stringify({ month }),
  });
}

export function finalizeMonthlyBill(billId: string): Promise<{ bill: MonthlyBillRecord }> {
  return apiRequest<{ bill: MonthlyBillRecord }>(
    `/api/billing/${encodeURIComponent(billId)}/finalize`,
    { method: 'POST' }
  );
}

export function recordCashPayment(input: {
  customerId: string;
  billingMonth: string;
  amountPaise: number;
  paymentDate: string;
  notes: string;
  idempotencyKey?: string;
}): Promise<{ id: string }> {
  return apiRequest<{ id: string }>('/api/payments', {
    method: 'POST',
    headers: input.idempotencyKey ? { 'Idempotency-Key': input.idempotencyKey } : undefined,
    body: JSON.stringify(input),
  });
}

export function listCustomers(includeInactive = true): Promise<{ customers: CustomerRecord[] }> {
  return apiRequest<{ customers: CustomerRecord[] }>(
    `/api/customers?includeInactive=${includeInactive ? 'true' : 'false'}`
  );
}

export function createCustomer(input: {
  fullName: string;
  phone: string;
  address: string;
  routeOrder: number;
  morningMl: number;
  eveningMl: number;
  ratePerLiterPaise?: number;
  notes: string;
}): Promise<{ customer: CustomerRecord }> {
  return apiRequest<{ customer: CustomerRecord }>('/api/customers', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateCustomer(
  id: string,
  input: Partial<{
    fullName: string;
    phone: string;
    address: string;
    routeOrder: number;
    morningMl: number;
    eveningMl: number;
    ratePerLiterPaise: number;
    effectiveFrom: string;
    isActive: boolean;
    notes: string;
  }>
): Promise<{ customer: CustomerRecord }> {
  return apiRequest<{ customer: CustomerRecord }>(`/api/customers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function getCustomerRateHistory(
  customerId: string
): Promise<{ history: CustomerRateHistoryRecord[] }> {
  return apiRequest<{ history: CustomerRateHistoryRecord[] }>(
    `/api/customers/${encodeURIComponent(customerId)}/rate-history`
  );
}

export function getCustomerDeliveries(
  customerId: string,
  month?: string
): Promise<{ deliveries: CustomerDeliveryHistoryRecord[] }> {
  const qs = month ? `?month=${encodeURIComponent(month)}` : '';
  return apiRequest<{ deliveries: CustomerDeliveryHistoryRecord[] }>(
    `/api/customers/${encodeURIComponent(customerId)}/deliveries${qs}`
  );
}

export function getSettings(): Promise<{ settings: DairySettings }> {
  return apiRequest<{ settings: DairySettings }>('/api/settings');
}

export function updateSettings(
  input: Partial<{
    dairyName: string;
    defaultRatePaise: number;
    contactPhone: string;
    billFooterNote: string;
    managerCanRecordExpenses: boolean;
  }>
): Promise<{ settings: DairySettings }> {
  return apiRequest<{ settings: DairySettings }>('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function listExpenseCategories(
  includeInactive = true
): Promise<{ categories: ExpenseCategoryRecord[] }> {
  return apiRequest<{ categories: ExpenseCategoryRecord[] }>(
    `/api/expense-categories?includeInactive=${includeInactive ? 'true' : 'false'}`
  );
}

export function createExpenseCategory(input: {
  groupType: ExpenseGroupType;
  name: string;
  teluguName?: string;
  sortOrder?: number;
}): Promise<{ category: ExpenseCategoryRecord }> {
  return apiRequest<{ category: ExpenseCategoryRecord }>('/api/expense-categories', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateExpenseCategory(
  id: string,
  input: { name?: string; teluguName?: string; isActive?: boolean; sortOrder?: number }
): Promise<{ category: ExpenseCategoryRecord }> {
  return apiRequest<{ category: ExpenseCategoryRecord }>(
    `/api/expense-categories/${encodeURIComponent(id)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(input),
    }
  );
}

export function listAnimals(includeInactive = true): Promise<{ animals: AnimalRecord[] }> {
  return apiRequest<{ animals: AnimalRecord[] }>(
    `/api/animals?includeInactive=${includeInactive ? 'true' : 'false'}`
  );
}

export function createAnimal(input: {
  tagOrName: string;
  animalType: string;
  purchaseDate?: string | null;
  notes?: string;
}): Promise<{ animal: AnimalRecord }> {
  return apiRequest<{ animal: AnimalRecord }>('/api/animals', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateAnimal(
  id: string,
  input: {
    tagOrName?: string;
    animalType?: string;
    purchaseDate?: string | null;
    isActive?: boolean;
    notes?: string;
  }
): Promise<{ animal: AnimalRecord }> {
  return apiRequest<{ animal: AnimalRecord }>(`/api/animals/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function listExpenses(filters?: {
  from?: string;
  to?: string;
  groupType?: ExpenseGroupType;
  categoryId?: string;
  paymentStatus?: ExpensePaymentStatus;
  supplier?: string;
  animalId?: string;
  search?: string;
  limit?: number;
}): Promise<{ expenses: DairyExpenseRecord[] }> {
  const qs = new URLSearchParams();
  if (filters?.from) qs.set('from', filters.from);
  if (filters?.to) qs.set('to', filters.to);
  if (filters?.groupType) qs.set('groupType', filters.groupType);
  if (filters?.categoryId) qs.set('categoryId', filters.categoryId);
  if (filters?.paymentStatus) qs.set('paymentStatus', filters.paymentStatus);
  if (filters?.supplier) qs.set('supplier', filters.supplier);
  if (filters?.animalId) qs.set('animalId', filters.animalId);
  if (filters?.search) qs.set('search', filters.search);
  if (filters?.limit) qs.set('limit', String(filters.limit));
  const queryStr = qs.toString();
  return apiRequest<{ expenses: DairyExpenseRecord[] }>(
    `/api/expenses${queryStr ? `?${queryStr}` : ''}`
  );
}

export function getExpenseDetails(
  id: string
): Promise<{ expense: DairyExpenseRecord; auditLogs: ExpenseAuditRecord[] }> {
  return apiRequest<{ expense: DairyExpenseRecord; auditLogs: ExpenseAuditRecord[] }>(
    `/api/expenses/${encodeURIComponent(id)}`
  );
}

export function createExpense(input: {
  categoryId: string;
  itemName: string;
  purchaseDate: string;
  quantityMilli: number;
  unit: ExpenseUnit;
  unitPricePaise: number;
  totalAmountPaise?: number;
  supplierName?: string;
  paymentMethod?: 'cash';
  paymentStatus: ExpensePaymentStatus;
  animalScope?: AnimalScope;
  animalIds?: string[];
  doctorName?: string;
  treatmentPurpose?: string;
  followUpDate?: string | null;
  notes?: string;
}): Promise<{ expense: DairyExpenseRecord }> {
  return apiRequest<{ expense: DairyExpenseRecord }>('/api/expenses', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateExpense(
  id: string,
  input: Partial<{
    categoryId: string;
    itemName: string;
    purchaseDate: string;
    quantityMilli: number;
    unit: ExpenseUnit;
    unitPricePaise: number;
    totalAmountPaise: number;
    supplierName: string;
    paymentStatus: ExpensePaymentStatus;
    animalScope: AnimalScope;
    animalIds: string[];
    doctorName: string;
    treatmentPurpose: string;
    followUpDate: string | null;
    isFinalized: boolean;
    notes: string;
  }>
): Promise<{ expense: DairyExpenseRecord }> {
  return apiRequest<{ expense: DairyExpenseRecord }>(`/api/expenses/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteExpense(id: string): Promise<{ deleted: boolean; id: string }> {
  return apiRequest<{ deleted: boolean; id: string }>(`/api/expenses/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
}

export function getExpenseSummaryReport(params?: {
  period?: ExpensePeriod;
  date?: string;
  month?: string;
  from?: string;
  to?: string;
}): Promise<ExpenseSummaryReport> {
  const qs = new URLSearchParams();
  if (params?.period) qs.set('period', params.period);
  if (params?.date) qs.set('date', params.date);
  if (params?.month) qs.set('month', params.month);
  if (params?.from) qs.set('from', params.from);
  if (params?.to) qs.set('to', params.to);
  const q = qs.toString();
  return apiRequest<ExpenseSummaryReport>(`/api/reports/expenses/summary${q ? `?${q}` : ''}`);
}

export async function downloadExpenseCsvText(params: {
  type: ExpenseExportType;
  period?: ExpensePeriod;
  date?: string;
  month?: string;
  from?: string;
  to?: string;
}): Promise<{ filename: string; csv: string }> {
  const qs = new URLSearchParams();
  qs.set('type', params.type);
  if (params.period) qs.set('period', params.period);
  if (params.date) qs.set('date', params.date);
  if (params.month) qs.set('month', params.month);
  if (params.from) qs.set('from', params.from);
  if (params.to) qs.set('to', params.to);

  const headers = new Headers();
  headers.set('X-My-Dairy-Client', MOBILE_CONFIG.clientHeaderValue);
  headers.set('Accept', 'text/csv');
  if (sessionMemory.sessionToken) {
    headers.set('Authorization', `Bearer ${sessionMemory.sessionToken}`);
  }

  const response = await fetch(buildUrl(`/api/reports/expenses/export?${qs.toString()}`), {
    method: 'GET',
    headers,
    credentials: 'omit',
  });

  if (!response.ok) {
    let message = `Export failed with status ${response.status}`;
    try {
      const errBody = (await response.json()) as Partial<ApiErrorEnvelope>;
      if (errBody.error?.message) {
        message = errBody.error.message;
      }
    } catch {
      // Ignore parse fallback
    }
    throw new ApiClientError(message, { status: response.status, code: 'EXPORT_ERROR' });
  }

  const disposition = response.headers.get('Content-Disposition') ?? '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match?.[1] ?? `my-dairy-${params.type}.csv`;
  const csv = await response.text();
  return { filename, csv };
}

export function listUsers(): Promise<{ users: AuthUser[] }> {
  return apiRequest<{ users: AuthUser[] }>('/api/users');
}

export function createUser(input: {
  username: string;
  fullName: string;
  password: string;
  role: UserRole;
}): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>('/api/users', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateUser(
  userId: string,
  input: { fullName?: string; isActive?: boolean; resetPassword?: string }
): Promise<{ user: AuthUser }> {
  return apiRequest<{ user: AuthUser }>(`/api/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function listAuditLogs(): Promise<{ logs: AuditLogRecord[] }> {
  return apiRequest<{ logs: AuditLogRecord[] }>('/api/audit-logs');
}

export function listCashPayments(filters?: {
  month?: string;
  customerId?: string;
}): Promise<{ payments: CashPaymentRecord[] }> {
  const params = new URLSearchParams();
  if (filters?.month) {
    params.set('month', filters.month);
  }
  if (filters?.customerId) {
    params.set('customerId', filters.customerId);
  }
  const qs = params.toString();
  return apiRequest<{ payments: CashPaymentRecord[] }>(`/api/payments${qs ? `?${qs}` : ''}`);
}
