import { applyD1Migrations, env, type D1Migration } from 'cloudflare:test';
import { beforeAll } from 'vitest';

declare module 'cloudflare:test' {
  interface ProvidedEnv {
    DB: D1Database;
    TEST_MIGRATIONS: D1Migration[];
    APP_NAME?: string;
    APP_ENV?: string;
    APP_TIMEZONE?: string;
    CORS_ALLOWED_ORIGIN?: string;
    CSRF_SECRET?: string;
  }
}

beforeAll(async () => {
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
