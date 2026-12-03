import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { parseAppConfig, type WorkerEnv } from '../src/config/env';
import { toErrorResponse, ValidationError } from '../src/errors/api-error';
import { parseJsonBody, parseQueryParams } from '../src/middleware/validate';

describe('Input Validation & Centralized Error Handling', () => {
  const sampleSchema = z.object({
    customerName: z.string().trim().min(2),
    liters: z.number().positive(),
  });

  it('parses valid JSON request bodies', async () => {
    const request = new Request('http://localhost/api/sample', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: 'Ramesh', liters: 2.5 }),
    });

    const data = await parseJsonBody(request, sampleSchema);
    expect(data).toEqual({ customerName: 'Ramesh', liters: 2.5 });
  });

  it('rejects non-JSON Content-Type headers', async () => {
    const request = new Request('http://localhost/api/sample', {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: 'customerName=Ramesh',
    });

    await expect(parseJsonBody(request, sampleSchema)).rejects.toThrow(ValidationError);
  });

  it('rejects malformed JSON bodies', async () => {
    const request = new Request('http://localhost/api/sample', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });

    await expect(parseJsonBody(request, sampleSchema)).rejects.toThrow(ValidationError);
  });

  it('returns field-level error details on Zod schema failure', async () => {
    const request = new Request('http://localhost/api/sample', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ customerName: 'A', liters: -1 }),
    });

    try {
      await parseJsonBody(request, sampleSchema);
      expect.unreachable('Expected ValidationError');
    } catch (error) {
      expect(error).toBeInstanceOf(ValidationError);
      const formatted = toErrorResponse(error, 'req-123');
      expect(formatted.status).toBe(400);
      expect(formatted.body.error.details?.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('validates query parameters strictly', () => {
    const querySchema = z.object({
      session: z.enum(['morning', 'evening']),
    });

    const validUrl = new URL('http://localhost/api/deliveries?session=morning');
    expect(parseQueryParams(validUrl, querySchema)).toEqual({ session: 'morning' });

    const invalidUrl = new URL('http://localhost/api/deliveries?session=night');
    expect(() => parseQueryParams(invalidUrl, querySchema)).toThrow(ValidationError);
  });

  it('masks unexpected internal errors without leaking sensitive details', () => {
    const unexpected = new Error('SQLITE_ERROR: secret table dump');
    const result = toErrorResponse(unexpected, 'req-999');

    expect(result.status).toBe(500);
    expect(result.body.success).toBe(false);
    expect(result.body.error.code).toBe('INTERNAL_SERVER_ERROR');
    expect(result.body.error.message).toBe('An unexpected error occurred');
    expect(JSON.stringify(result.body)).not.toContain('SQLITE_ERROR');
  });

  it('throws ConfigurationError when DB binding is missing', () => {
    expect(() => parseAppConfig({} as WorkerEnv)).toThrow('Database binding (DB) is not configured');
  });

  it('enforces strict CSRF_SECRET and https:// CORS_ALLOWED_ORIGIN in production', () => {
    const fakeDb = {} as D1Database;

    expect(() =>
      parseAppConfig({
        DB: fakeDb,
        APP_ENV: 'production',
        CORS_ALLOWED_ORIGIN: 'https://my-dairy.pages.dev',
      })
    ).toThrow('CSRF_SECRET must be at least 32 characters in production');

    expect(() =>
      parseAppConfig({
        DB: fakeDb,
        APP_ENV: 'production',
        CSRF_SECRET: '0123456789abcdef0123456789abcdef',
      })
    ).toThrow('CORS_ALLOWED_ORIGIN must be configured in production');

    expect(() =>
      parseAppConfig({
        DB: fakeDb,
        APP_ENV: 'production',
        CSRF_SECRET: '0123456789abcdef0123456789abcdef',
        CORS_ALLOWED_ORIGIN: '*',
      })
    ).toThrow('Production CORS_ALLOWED_ORIGIN must use explicit https:// origins');

    expect(() =>
      parseAppConfig({
        DB: fakeDb,
        APP_ENV: 'production',
        CSRF_SECRET: '0123456789abcdef0123456789abcdef',
        CORS_ALLOWED_ORIGIN: 'http://my-dairy.pages.dev',
      })
    ).toThrow('Production CORS_ALLOWED_ORIGIN must use explicit https:// origins');

    const validProd = parseAppConfig({
      DB: fakeDb,
      APP_ENV: 'production',
      CSRF_SECRET: '0123456789abcdef0123456789abcdef',
      CORS_ALLOWED_ORIGIN: 'https://my-dairy.pages.dev/',
    });
    expect(validProd.allowedOrigins).toEqual(['https://my-dairy.pages.dev']);
  });
});
