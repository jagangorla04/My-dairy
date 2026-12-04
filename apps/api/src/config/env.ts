import { z } from 'zod';
import { ConfigurationError } from '../errors/api-error';

export interface WorkerEnv {
  DB: D1Database;
  APP_NAME?: string;
  APP_ENV?: string;
  APP_TIMEZONE?: string;
  CORS_ALLOWED_ORIGIN?: string;
  CSRF_SECRET?: string;
  MOBILE_LATEST_VERSION?: string;
  MOBILE_LATEST_VERSION_CODE?: string;
  MOBILE_APK_URL?: string;
}

const envVarsSchema = z.object({
  APP_NAME: z.string().trim().min(1).default('My Dairy'),
  APP_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_TIMEZONE: z.string().trim().min(1).default('Asia/Kolkata'),
  CORS_ALLOWED_ORIGIN: z.string().trim().optional(),
  CSRF_SECRET: z.string().optional(),
  MOBILE_LATEST_VERSION: z.string().trim().min(1).default('1.1.0'),
  MOBILE_LATEST_VERSION_CODE: z.coerce.number().int().min(1).default(2),
  MOBILE_APK_URL: z.string().trim().optional(),
});

export interface AppConfig {
  appName: string;
  environment: 'development' | 'production' | 'test';
  timezone: string;
  allowedOrigins: string[];
  csrfSecret: string;
  mobileLatestVersion: string;
  mobileLatestVersionCode: number;
  mobileApkUrl: string | null;
}

const DEV_FALLBACK_CSRF_SECRET = 'local-dev-only-csrf-secret-change-in-production';

export function parseAppConfig(env: WorkerEnv): AppConfig {
  if (!env.DB) {
    throw new ConfigurationError('Database binding (DB) is not configured');
  }

  const parsed = envVarsSchema.safeParse({
    APP_NAME: env.APP_NAME,
    APP_ENV: env.APP_ENV,
    APP_TIMEZONE: env.APP_TIMEZONE,
    CORS_ALLOWED_ORIGIN: env.CORS_ALLOWED_ORIGIN,
    CSRF_SECRET: env.CSRF_SECRET,
    MOBILE_LATEST_VERSION: env.MOBILE_LATEST_VERSION,
    MOBILE_LATEST_VERSION_CODE: env.MOBILE_LATEST_VERSION_CODE,
    MOBILE_APK_URL: env.MOBILE_APK_URL,
  });

  if (!parsed.success) {
    throw new ConfigurationError('Invalid environment configuration');
  }

  const csrfSecret = parsed.data.CSRF_SECRET?.trim() ?? '';
  if (parsed.data.APP_ENV === 'production' && csrfSecret.length < 32) {
    throw new ConfigurationError('CSRF_SECRET must be at least 32 characters in production');
  }

  const resolvedCsrfSecret =
    csrfSecret.length >= 16
      ? csrfSecret
      : parsed.data.APP_ENV === 'development'
        ? DEV_FALLBACK_CSRF_SECRET
        : (() => {
            throw new ConfigurationError('CSRF_SECRET must be configured');
          })();

  const rawOrigins = parsed.data.CORS_ALLOWED_ORIGIN?.trim() ?? '';
  if (parsed.data.APP_ENV === 'production' && rawOrigins.length === 0) {
    throw new ConfigurationError('CORS_ALLOWED_ORIGIN must be configured in production');
  }

  const resolvedRawOrigins = rawOrigins.length > 0 ? rawOrigins : 'http://localhost:5173';
  const allowedOrigins = resolvedRawOrigins
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);

  if (parsed.data.APP_ENV === 'production') {
    if (allowedOrigins.length === 0) {
      throw new ConfigurationError('CORS_ALLOWED_ORIGIN must contain at least one origin');
    }
    for (const origin of allowedOrigins) {
      if (origin === '*' || !origin.startsWith('https://')) {
        throw new ConfigurationError(
          'Production CORS_ALLOWED_ORIGIN must use explicit https:// origins (wildcards and http:// are rejected)'
        );
      }
    }
  }

  return {
    appName: parsed.data.APP_NAME,
    environment: parsed.data.APP_ENV,
    timezone: parsed.data.APP_TIMEZONE,
    allowedOrigins,
    csrfSecret: resolvedCsrfSecret,
    mobileLatestVersion: parsed.data.MOBILE_LATEST_VERSION,
    mobileLatestVersionCode: parsed.data.MOBILE_LATEST_VERSION_CODE,
    mobileApkUrl: parsed.data.MOBILE_APK_URL && parsed.data.MOBILE_APK_URL.length > 0 ? parsed.data.MOBILE_APK_URL : null,
  };
}
