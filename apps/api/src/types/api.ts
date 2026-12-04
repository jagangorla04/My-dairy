export interface ApiMeta {
  requestId: string;
  timestamp: string;
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: ApiErrorDetail[];
  };
  meta: ApiMeta;
}

export interface HealthStatusData {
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
