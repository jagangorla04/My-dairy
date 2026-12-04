import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiSuccessResponse } from '../src/types/api';

const NATIVE_HEADER = { 'X-My-Dairy-Client': 'android-native' } as const;

function extractSessionCookieValue(response: Response): string {
  const setCookie = response.headers.get('Set-Cookie') ?? '';
  const match = setCookie.match(/my_dairy_session=([^;]+)/);
  if (!match || !match[1]) {
    throw new Error('Expected my_dairy_session Set-Cookie header');
  }
  return match[1];
}

describe('Phase 3 Native Mobile Authentication, Isolation, CSRF & Session Management', () => {
  it('supports isolated Bearer login, native CSRF, RBAC, session revocation, and password-change invalidation', async () => {
    // 1. Mobile setup rejects missing client header or browser Origin
    const missingHeaderRes = await SELF.fetch('http://localhost/api/auth/mobile/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'owner_mobile',
        fullName: 'Owner Mobile',
        password: 'StrongPassword123!',
      }),
    });
    expect(missingHeaderRes.status).toBe(403);

    const browserOriginRes = await SELF.fetch('http://localhost/api/auth/mobile/setup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...NATIVE_HEADER,
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        username: 'owner_mobile',
        fullName: 'Owner Mobile',
        password: 'StrongPassword123!',
      }),
    });
    expect(browserOriginRes.status).toBe(403);

    // 2. Native Owner setup returns Bearer sessionToken + csrfToken with no Set-Cookie
    const mobileSetupRes = await SELF.fetch('http://localhost/api/auth/mobile/setup', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...NATIVE_HEADER,
      },
      body: JSON.stringify({
        username: 'owner_mobile',
        fullName: 'Owner Mobile',
        password: 'StrongPassword123!',
        deviceLabel: 'Google Pixel 8',
      }),
    });
    expect(mobileSetupRes.status).toBe(201);
    expect(mobileSetupRes.headers.get('Set-Cookie')).toBeNull();

    const setupBody = (await mobileSetupRes.json()) as ApiSuccessResponse<{
      user: { id: string; role: string };
      sessionToken: string;
      csrfToken: string;
      expiresAt: string;
      sessionId: string;
    }>;
    expect(setupBody.data.user.role).toBe('owner');
    expect(setupBody.data.sessionToken.length).toBeGreaterThanOrEqual(32);

    const ownerToken = setupBody.data.sessionToken;
    const ownerCsrf = setupBody.data.csrfToken;
    const ownerMobileSessionId = setupBody.data.sessionId;

    // 3. Mobile token CANNOT be replayed as a web cookie
    const replayAsCookie = await SELF.fetch('http://localhost/api/auth/me', {
      headers: { Cookie: `my_dairy_session=${ownerToken}` },
    });
    expect(replayAsCookie.status).toBe(401);

    // 4. Web login still works via Set-Cookie and web cookie CANNOT be used as Bearer
    const webLoginRes = await SELF.fetch('http://localhost/api/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'http://localhost:5173',
      },
      body: JSON.stringify({
        username: 'owner_mobile',
        password: 'StrongPassword123!',
      }),
    });
    expect(webLoginRes.status).toBe(200);
    const webBody = (await webLoginRes.json()) as ApiSuccessResponse<{
      user: { id: string };
      csrfToken: string;
      sessionToken?: string;
    }>;
    expect(webBody.data.sessionToken).toBeUndefined();
    const webCookieValue = extractSessionCookieValue(webLoginRes);

    const replayCookieAsBearer = await SELF.fetch('http://localhost/api/auth/me', {
      headers: { Authorization: `Bearer ${webCookieValue}` },
    });
    expect(replayCookieAsBearer.status).toBe(401);

    // 5. Bearer mutations STILL require valid X-CSRF-Token and native client header
    const noCsrfMutation = await SELF.fetch('http://localhost/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
        ...NATIVE_HEADER,
      },
      body: JSON.stringify({
        username: 'brother_mgr',
        fullName: 'Brother Manager',
        password: 'ManagerPassword123!',
        role: 'manager',
      }),
    });
    expect(noCsrfMutation.status).toBe(403);

    const noClientHeaderMutation = await SELF.fetch('http://localhost/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
        'X-CSRF-Token': ownerCsrf,
      },
      body: JSON.stringify({
        username: 'brother_mgr',
        fullName: 'Brother Manager',
        password: 'ManagerPassword123!',
        role: 'manager',
      }),
    });
    expect(noClientHeaderMutation.status).toBe(403);

    // 6. Valid Bearer + CSRF + Native header succeeds and creates Manager account
    const createMgrRes = await SELF.fetch('http://localhost/api/users', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${ownerToken}`,
        'X-CSRF-Token': ownerCsrf,
        ...NATIVE_HEADER,
      },
      body: JSON.stringify({
        username: 'brother_mgr',
        fullName: 'Brother Manager',
        password: 'ManagerPassword123!',
        role: 'manager',
      }),
    });
    expect(createMgrRes.status).toBe(201);

    // 7. Device session listing shows both web & mobile sessions; owner can revoke web session
    const sessionsRes = await SELF.fetch('http://localhost/api/auth/sessions', {
      headers: { Authorization: `Bearer ${ownerToken}` },
    });
    expect(sessionsRes.status).toBe(200);
    const sessionsBody = (await sessionsRes.json()) as ApiSuccessResponse<{
      sessions: Array<{ id: string; clientType: string; deviceLabel: string; isCurrent: boolean }>;
    }>;
    expect(sessionsBody.data.sessions.length).toBe(2);
    const webSession = sessionsBody.data.sessions.find((s) => s.clientType === 'web');
    const mobileSession = sessionsBody.data.sessions.find((s) => s.id === ownerMobileSessionId);
    expect(mobileSession?.isCurrent).toBe(true);
    expect(mobileSession?.deviceLabel).toBe('Google Pixel 8');
    expect(webSession).toBeTruthy();

    const revokeRes = await SELF.fetch(
      `http://localhost/api/auth/sessions/${webSession!.id}/revoke`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${ownerToken}`,
          'X-CSRF-Token': ownerCsrf,
          ...NATIVE_HEADER,
        },
      }
    );
    expect(revokeRes.status).toBe(200);

    const revokedWebMe = await SELF.fetch('http://localhost/api/auth/me', {
      headers: { Cookie: `my_dairy_session=${webCookieValue}` },
    });
    expect(revokedWebMe.status).toBe(401);

    // 8. Manager signs in on second phone; RBAC blocks Owner-only routes
    const mgrLoginRes = await SELF.fetch('http://localhost/api/auth/mobile/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...NATIVE_HEADER,
      },
      body: JSON.stringify({
        username: 'brother_mgr',
        password: 'ManagerPassword123!',
        deviceLabel: 'Redmi Note',
      }),
    });
    expect(mgrLoginRes.status).toBe(200);
    const mgrBody = (await mgrLoginRes.json()) as ApiSuccessResponse<{
      user: { role: string };
      sessionToken: string;
      csrfToken: string;
    }>;
    expect(mgrBody.data.user.role).toBe('manager');

    const mgrDeniedRes = await SELF.fetch('http://localhost/api/audit-logs', {
      headers: { Authorization: `Bearer ${mgrBody.data.sessionToken}` },
    });
    expect(mgrDeniedRes.status).toBe(403);

    const mgrAllowedRes = await SELF.fetch('http://localhost/api/customers', {
      headers: { Authorization: `Bearer ${mgrBody.data.sessionToken}` },
    });
    expect(mgrAllowedRes.status).toBe(200);

    // 9. Second Manager phone session gets revoked when Manager changes password on first phone
    const mgrLogin2Res = await SELF.fetch('http://localhost/api/auth/mobile/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...NATIVE_HEADER,
      },
      body: JSON.stringify({
        username: 'brother_mgr',
        password: 'ManagerPassword123!',
        deviceLabel: 'Old Phone',
      }),
    });
    const mgr2Body = (await mgrLogin2Res.json()) as ApiSuccessResponse<{
      sessionToken: string;
    }>;

    const changePwRes = await SELF.fetch('http://localhost/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${mgrBody.data.sessionToken}`,
        'X-CSRF-Token': mgrBody.data.csrfToken,
        ...NATIVE_HEADER,
      },
      body: JSON.stringify({
        currentPassword: 'ManagerPassword123!',
        newPassword: 'UpdatedManagerPassword123!',
      }),
    });
    expect(changePwRes.status).toBe(200);

    const oldPhoneMe = await SELF.fetch('http://localhost/api/auth/me', {
      headers: { Authorization: `Bearer ${mgr2Body.data.sessionToken}` },
    });
    expect(oldPhoneMe.status).toBe(401);

    // 10. Mobile logout revokes current Bearer session
    const logoutRes = await SELF.fetch('http://localhost/api/auth/logout', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${mgrBody.data.sessionToken}`,
        'X-CSRF-Token': mgrBody.data.csrfToken,
        ...NATIVE_HEADER,
      },
    });
    expect(logoutRes.status).toBe(200);

    const afterLogoutMe = await SELF.fetch('http://localhost/api/auth/me', {
      headers: { Authorization: `Bearer ${mgrBody.data.sessionToken}` },
    });
    expect(afterLogoutMe.status).toBe(401);

    // 11. Mobile login preserves login rate limiting after 5 failed attempts
    for (let i = 0; i < 5; i++) {
      const failRes = await SELF.fetch('http://localhost/api/auth/mobile/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...NATIVE_HEADER,
        },
        body: JSON.stringify({
          username: 'brother_mgr',
          password: 'WrongPassword!',
        }),
      });
      expect(failRes.status).toBe(401);
    }

    const rateLimitedRes = await SELF.fetch('http://localhost/api/auth/mobile/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...NATIVE_HEADER,
      },
      body: JSON.stringify({
        username: 'brother_mgr',
        password: 'UpdatedManagerPassword123!',
      }),
    });
    expect(rateLimitedRes.status).toBe(429);
    const rateBody = (await rateLimitedRes.json()) as ApiErrorResponse;
    expect(rateBody.error.code).toBe('RATE_LIMITED');
  });
});
