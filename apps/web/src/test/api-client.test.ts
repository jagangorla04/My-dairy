import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  apiRequest,
  fetchHealthStatus,
  getCsrfToken,
  logout,
  setCsrfToken,
} from '../lib/api-client';

describe('API Client', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    setCsrfToken(null);
  });

  it('unwraps valid success JSON envelopes and sends credentials include', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: true,
          data: {
            status: 'ok',
            service: 'my-dairy-api',
            appName: 'My Dairy',
            environment: 'test',
            timezone: 'Asia/Kolkata',
            currency: 'INR',
            database: { connected: true, schemaReady: true },
          },
          meta: { requestId: 'req-1', timestamp: '2026-12-03T10:00:00.000Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );

    const data = await fetchHealthStatus();
    expect(data.status).toBe('ok');
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/health',
      expect.objectContaining({ credentials: 'include' })
    );
  });

  it('attaches X-CSRF-Token on state-changing requests and clears it on logout', async () => {
    setCsrfToken('csrf-secret-token');
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { ok: true },
            meta: { requestId: 'req-post', timestamp: '2026-12-03T10:00:00.000Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            success: true,
            data: { loggedOut: true },
            meta: { requestId: 'req-out', timestamp: '2026-12-03T10:00:00.000Z' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    await apiRequest('/api/customers', {
      method: 'POST',
      body: JSON.stringify({ fullName: 'Test' }),
    });

    const firstCallHeaders = fetchSpy.mock.calls[0]?.[1]?.headers as Headers;
    expect(firstCallHeaders.get('X-CSRF-Token')).toBe('csrf-secret-token');

    await logout();
    expect(getCsrfToken()).toBeNull();
  });

  it('throws ApiClientError on structured error responses', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          success: false,
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Invalid query parameter',
            details: [{ field: 'session', message: 'Invalid enum value' }],
          },
          meta: { requestId: 'req-err' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    );

    await expect(apiRequest('/api/health?bad=1')).rejects.toMatchObject({
      name: 'ApiClientError',
      status: 400,
      code: 'VALIDATION_ERROR',
      message: 'Invalid query parameter',
      requestId: 'req-err',
    });
  });

  it('throws NETWORK_ERROR ApiClientError when fetch rejects', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new TypeError('Network down'));

    try {
      await fetchHealthStatus();
      expect.unreachable('Expected ApiClientError');
    } catch (error) {
      expect(error).toBeInstanceOf(ApiClientError);
      expect((error as ApiClientError).code).toBe('NETWORK_ERROR');
      expect((error as ApiClientError).status).toBe(0);
    }
  });
});
