import * as Crypto from 'expo-crypto';
import { MOBILE_CONFIG } from '../config/env';
import type { AuthUser, MobileAuthSessionResponse, UserRole, UserSessionInfo } from '../types/auth';
import type {
  AuditLogRecord,
  BulkDeliveryEntryInput,
  BulkDeliveryResult,
  CashPaymentRecord,
  CustomerDeliveryHistoryRecord,
  CustomerRateHistoryRecord,
  CustomerRecord,
  DairySettings,
  DeliverySession,
  DeliveryStatus,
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
  }>
): Promise<{ settings: DairySettings }> {
  return apiRequest<{ settings: DairySettings }>('/api/settings', {
    method: 'PATCH',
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
