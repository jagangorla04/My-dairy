import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiSuccessResponse, HealthStatusData } from '../src/types/api';

describe('API Health & D1 Connectivity', () => {
  it('returns 200 OK and confirms D1 connectivity and schema readiness', async () => {
    const response = await SELF.fetch('http://localhost/api/health', {
      headers: {
        Origin: 'http://localhost:5173',
      },
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('X-Frame-Options')).toBe('DENY');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
    expect(response.headers.get('X-Request-Id')).toBeTruthy();

    const body = (await response.json()) as ApiSuccessResponse<HealthStatusData>;
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('ok');
    expect(body.data.appName).toBe('My Dairy');
    expect(body.data.timezone).toBe('Asia/Kolkata');
    expect(body.data.currency).toBe('INR');
    expect(body.data.database.connected).toBe(true);
    expect(body.data.database.schemaReady).toBe(true);
  });

  it('reads seeded foundation metadata from migrated D1 database', async () => {
    const result = await env.DB.prepare(
      'SELECT key, value FROM app_metadata WHERE key = ?1'
    )
      .bind('currency_code')
      .first<{ key: string; value: string }>();

    expect(result).toEqual({ key: 'currency_code', value: 'INR' });
  });

  it('rejects unexpected query parameters on /api/health with 400 VALIDATION_ERROR', async () => {
    const response = await SELF.fetch('http://localhost/api/health?debug=1');
    expect(response.status).toBe(400);

    const body = (await response.json()) as ApiErrorResponse;
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects unsupported HTTP methods on /api/health with 405 METHOD_NOT_ALLOWED', async () => {
    const response = await SELF.fetch('http://localhost/api/health', {
      method: 'POST',
    });
    expect(response.status).toBe(405);

    const body = (await response.json()) as ApiErrorResponse;
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('METHOD_NOT_ALLOWED');
  });

  it('returns 404 NOT_FOUND for unknown API routes', async () => {
    const response = await SELF.fetch('http://localhost/api/nonexistent');
    expect(response.status).toBe(404);

    const body = (await response.json()) as ApiErrorResponse;
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('rejects disallowed CORS preflight origins with 403 FORBIDDEN', async () => {
    const response = await SELF.fetch('http://localhost/api/health', {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://evil.example.com',
      },
    });
    expect(response.status).toBe(403);
  });
});
