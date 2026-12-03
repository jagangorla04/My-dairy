import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiSuccessResponse } from '../src/types/api';

function extractSessionCookie(response: Response): string {
  const setCookie = response.headers.get('Set-Cookie') ?? '';
  const match = setCookie.match(/my_dairy_session=([^;]+)/);
  if (!match || !match[1]) {
    throw new Error('Expected my_dairy_session Set-Cookie header');
  }
  return `my_dairy_session=${match[1]}`;
}

describe('Phase 2 Auth, CSRF, Rate Limiting & RBAC', () => {
  it('enforces one-time Owner setup, CSRF tokens, RBAC, rate limiting, and logout revocation', async () => {
    // 1. Setup status before any user exists
    const statusRes1 = await SELF.fetch('http://localhost/api/auth/setup-status');
    expect(statusRes1.status).toBe(200);
    const statusBody1 = (await statusRes1.json()) as ApiSuccessResponse<{
      needsInitialSetup: boolean;
    }>;
    expect(statusBody1.data.needsInitialSetup).toBe(true);

    // 2. Unauthenticated request is rejected
    const unauthRes = await SELF.fetch('http://localhost/api/customers');
    expect(unauthRes.status).toBe(401);

    // 3. Initial Owner setup succeeds
    const setupRes = await SELF.fetch('http://localhost/api/auth/setup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        username: 'owner_raj',
        fullName: 'Rajesh Patel',
        password: 'StrongPassword123!',
      }),
    });
    expect(setupRes.status).toBe(201);
    const ownerCookie = extractSessionCookie(setupRes);
    const setupBody = (await setupRes.json()) as ApiSuccessResponse<{
      user: { id: string; username: string; role: string };
      csrfToken: string;
    }>;
    expect(setupBody.data.user.role).toBe('owner');
    const ownerCsrf = setupBody.data.csrfToken;

    // 4. Subsequent setup attempts are blocked
    const setupAgainRes = await SELF.fetch('http://localhost/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'attacker',
        fullName: 'Attacker',
        password: 'StrongPassword123!',
      }),
    });
    expect(setupAgainRes.status).toBe(403);

    // 5. CSRF enforcement on state-changing requests
    const missingCsrfRes = await SELF.fetch('http://localhost/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        username: 'mgr_amit',
        fullName: 'Amit Kumar',
        password: 'ManagerPass123!',
        role: 'manager',
      }),
    });
    expect(missingCsrfRes.status).toBe(403);

    // 6. Disallowed Origin is blocked
    const badOriginRes = await SELF.fetch('http://localhost/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
        Origin: 'https://evil.example.com',
      },
      body: JSON.stringify({
        username: 'mgr_amit',
        fullName: 'Amit Kumar',
        password: 'ManagerPass123!',
        role: 'manager',
      }),
    });
    expect(badOriginRes.status).toBe(403);

    // 7. Owner creates Manager account with valid CSRF + Origin
    const createMgrRes = await SELF.fetch('http://localhost/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: ownerCookie,
        'X-CSRF-Token': ownerCsrf,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        username: 'mgr_amit',
        fullName: 'Amit Kumar',
        password: 'ManagerPass123!',
        role: 'manager',
      }),
    });
    expect(createMgrRes.status).toBe(201);

    // 8. Manager signs in
    const mgrLoginRes = await SELF.fetch('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'mgr_amit',
        password: 'ManagerPass123!',
      }),
    });
    expect(mgrLoginRes.status).toBe(200);
    const mgrCookie = extractSessionCookie(mgrLoginRes);
    const mgrLoginBody = (await mgrLoginRes.json()) as ApiSuccessResponse<{
      user: { role: string };
      csrfToken: string;
    }>;
    expect(mgrLoginBody.data.user.role).toBe('manager');

    // 9. RBAC: Manager cannot create customers, generate bills, list users, or update settings
    const mgrCreateCust = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: mgrCookie,
        'X-CSRF-Token': mgrLoginBody.data.csrfToken,
      },
      body: JSON.stringify({ fullName: 'Blocked Customer' }),
    });
    expect(mgrCreateCust.status).toBe(403);

    const mgrListUsers = await SELF.fetch('http://localhost/api/users', {
      headers: { Cookie: mgrCookie },
    });
    expect(mgrListUsers.status).toBe(403);

    const mgrGenBills = await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: mgrCookie,
        'X-CSRF-Token': mgrLoginBody.data.csrfToken,
      },
      body: JSON.stringify({ month: '2026-12' }),
    });
    expect(mgrGenBills.status).toBe(403);

    // 10. Rate limiting after 5 failed login attempts
    for (let i = 0; i < 5; i++) {
      const failRes = await SELF.fetch('http://localhost/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'CF-Connecting-IP': '198.51.100.42',
        },
        body: JSON.stringify({
          username: 'mgr_amit',
          password: 'WrongPassword!',
        }),
      });
      expect(failRes.status).toBe(401);
    }

    const rateLimitedRes = await SELF.fetch('http://localhost/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '198.51.100.42',
      },
      body: JSON.stringify({
        username: 'mgr_amit',
        password: 'ManagerPass123!',
      }),
    });
    expect(rateLimitedRes.status).toBe(429);
    expect(rateLimitedRes.headers.get('Retry-After')).toBeTruthy();
    const rlBody = (await rateLimitedRes.json()) as ApiErrorResponse;
    expect(rlBody.error.code).toBe('RATE_LIMITED');

    // 11. Logout revokes session
    const logoutRes = await SELF.fetch('http://localhost/api/auth/logout', {
      method: 'POST',
      headers: {
        Cookie: mgrCookie,
        'X-CSRF-Token': mgrLoginBody.data.csrfToken,
      },
    });
    expect(logoutRes.status).toBe(200);

    const meAfterLogout = await SELF.fetch('http://localhost/api/auth/me', {
      headers: { Cookie: mgrCookie },
    });
    expect(meAfterLogout.status).toBe(401);
  });
});
