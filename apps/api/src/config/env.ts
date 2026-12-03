import { z } from 'zod';
import { ConfigurationError } from '../errors/api-error';

export interface WorkerEnv {
  DB: D1Database;
  APP_NAME?: string;
  APP_ENV?: string;
  APP_TIMEZONE?: string;
  CORS_ALLOWED_ORIGIN?: string;
  CSRF_SECRET?: string;
}

const envVarsSchema = z.object({
  APP_NAME: z.string().trim().min(1).default('My Dairy'),
  APP_ENV: z.enum(['development', 'production', 'test']).default('development'),
  APP_TIMEZONE: z.string().trim().min(1).default('Asia/Kolkata'),
  CORS_ALLOWED_ORIGIN: z.string().trim().optional(),
  CSRF_SECRET: z.string().optional(),
});

export interface AppConfig {
  appName: string;
  environment: 'development' | 'production' | 'test';
  timezone: string;
  allowedOrigins: string[];
  csrfSecret: string;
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
  };
}
