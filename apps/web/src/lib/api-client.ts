import { APP_CONFIG } from '../config/app-config';

export type UserRole = 'owner' | 'manager';
export type DeliverySession = 'morning' | 'evening';
export type DeliveryStatus = 'delivered' | 'skipped';
export type BillStatus = 'open' | 'finalized' | 'paid';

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
}

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface AuthSessionResponse {
  user: AuthUser;
  csrfToken: string;
}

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

export interface SummaryReportData {
  date: string;
  month: string;
  activeCustomers: number;
  todayMorning: {
    litersMl: number;
    amountPaise: number;
    recordedCount: number;
    deliveredCount?: number;
    skippedCount?: number;
    pendingCount?: number;
  };
  todayEvening: {
    litersMl: number;
    amountPaise: number;
    recordedCount: number;
    deliveredCount?: number;
    skippedCount?: number;
    pendingCount?: number;
  };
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
}

// Stored only in JS memory (never localStorage or caches)
let inMemoryCsrfToken: string | null = null;

export function setCsrfToken(token: string | null): void {
  inMemoryCsrfToken = token;
}

export function getCsrfToken(): string | null {
  return inMemoryCsrfToken;
}

function buildUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${APP_CONFIG.apiBaseUrl}${normalizedPath}`;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const method = (init.method ?? 'GET').toUpperCase();

  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && inMemoryCsrfToken) {
    headers.set('X-CSRF-Token', inMemoryCsrfToken);
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path), {
      ...init,
      headers,
      credentials: 'include',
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

  if (contentType.includes('text/html')) {
    throw new ApiClientError(
      'API returned HTML instead of JSON. Verify VITE_API_BASE_URL points to your Cloudflare Worker URL.',
      {
        status: response.status,
        code: 'MISCONFIGURED_API_URL',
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
  return apiRequest<HealthStatus>('/api/health');
}

export function fetchSetupStatus(): Promise<{ needsInitialSetup: boolean }> {
  return apiRequest<{ needsInitialSetup: boolean }>('/api/auth/setup-status');
}

export async function setupInitialOwner(input: {
  username: string;
  fullName: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const res = await apiRequest<AuthSessionResponse>('/api/auth/setup', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  setCsrfToken(res.csrfToken);
  return res;
}

export async function login(input: {
  username: string;
  password: string;
}): Promise<AuthSessionResponse> {
  const res = await apiRequest<AuthSessionResponse>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
  setCsrfToken(res.csrfToken);
  return res;
}

export async function fetchCurrentSession(): Promise<AuthSessionResponse> {
  const res = await apiRequest<AuthSessionResponse>('/api/auth/me');
  setCsrfToken(res.csrfToken);
  return res;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<{ loggedOut: boolean }>('/api/auth/logout', { method: 'POST' });
  } finally {
    setCsrfToken(null);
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
}): Promise<{ id: string; amountPaise: number }> {
  return apiRequest<{ id: string; amountPaise: number }>('/api/deliveries', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export interface BulkDeliveryItemInput {
  customer_id: string;
  quantity_ml: number;
  status: 'pending' | 'delivered' | 'skipped';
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

export function bulkSaveDeliveries(input: {
  date: string;
  session: DeliverySession;
  deliveries: BulkDeliveryItemInput[];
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
    body: JSON.stringify(input),
  });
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

export function getSettings(): Promise<{ settings: DairySettings }> {
  return apiRequest<{ settings: DairySettings }>('/api/settings');
}

export function updateSettings(
  input: Partial<{
    dairyName: string;
    defaultRatePaise: number;
    contactPhone: string;
    billFooterNote: string;
  }>
): Promise<{ settings: DairySettings }> {
  return apiRequest<{ settings: DairySettings }>('/api/settings', {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function listAuditLogs(): Promise<{ logs: AuditLogRecord[] }> {
  return apiRequest<{ logs: AuditLogRecord[] }>('/api/audit-logs');
}
