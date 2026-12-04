import {
  ApiClientError,
  apiRequest,
  setMobileAuthTokens,
  setUnauthorizedHandler,
} from '../src/lib/api-client';

describe('Mobile API Client security and error handling', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
    setMobileAuthTokens({ sessionToken: null, csrfToken: null });
    setUnauthorizedHandler(null);
  });

  it('attaches Bearer, X-CSRF-Token, and native client header on mutations without cookies', async () => {
    setMobileAuthTokens({ sessionToken: 'tok_123', csrfToken: 'csrf_456' });
    const mockFetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: true,
          data: { ok: true },
          meta: { requestId: 'req-1', timestamp: '2026-12-04T00:00:00Z' },
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    globalThis.fetch = mockFetch as unknown as typeof fetch;

    await apiRequest('/api/deliveries', {
      method: 'POST',
      body: JSON.stringify({ test: true }),
    });

    expect(mockFetch).toHaveBeenCalledTimes(1);
    const [, init] = mockFetch.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Headers;
    expect(init.credentials).toBe('omit');
    expect(headers.get('Authorization')).toBe('Bearer tok_123');
    expect(headers.get('X-CSRF-Token')).toBe('csrf_456');
    expect(headers.get('X-My-Dairy-Client')).toBe('android-native');
  });

  it('invokes unauthorized handler on 401 and flags 429 rate limit errors', async () => {
    const onUnauth = jest.fn();
    setUnauthorizedHandler(onUnauth);

    globalThis.fetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'UNAUTHORIZED', message: 'Session is invalid or expired' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    await expect(apiRequest('/api/auth/me')).rejects.toThrow(ApiClientError);
    expect(onUnauth).toHaveBeenCalledTimes(1);

    globalThis.fetch = jest.fn(async () =>
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'RATE_LIMITED', message: 'Too many failed login attempts' },
        }),
        { status: 429, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    try {
      await apiRequest('/api/auth/mobile/login', {
        method: 'POST',
        skipUnauthorizedCallback: true,
      });
      throw new Error('Expected failure');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      expect((err as ApiClientError).isRateLimited).toBe(true);
    }
  });
});
