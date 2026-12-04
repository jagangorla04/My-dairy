import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import {
  assertNativeMobileClient,
  buildClearedSessionCookie,
  buildSessionCookie,
  getClientIp,
  requireAuth,
  verifyMutationSecurity,
  verifyRequestOriginIfPresent,
} from '../middleware/auth';
import { parseJsonBody } from '../middleware/validate';
import { AuthRepository } from '../repositories/auth-repository';
import { AuthService } from '../services/auth-service';
import type { ApiSuccessResponse } from '../types/api';

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(32, 'Username must be at most 32 characters')
  .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain only letters, numbers, ., _, and -');

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

const setupOwnerSchema = z.object({
  username: usernameSchema,
  fullName: z.string().trim().min(2, 'Full name is required').max(80),
  password: passwordSchema,
});

const mobileSetupOwnerSchema = setupOwnerSchema.extend({
  deviceLabel: z.string().trim().max(60).optional(),
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'Username is required').max(64),
  password: z.string().min(1, 'Password is required').max(128),
});

const mobileLoginSchema = loginSchema.extend({
  deviceLabel: z.string().trim().max(60).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(128),
  newPassword: passwordSchema,
});

function jsonSuccess<T>(data: T, requestId: string, status = 200, headers?: HeadersInit): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: { requestId, timestamp: new Date().toISOString() },
  };
  return Response.json(payload, { status, headers });
}

export async function handleAuthRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  const authService = new AuthService(new AuthRepository(db), config.csrfSecret);
  const path = url.pathname;

  if (path === '/api/auth/setup-status') {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const status = await authService.getSetupStatus();
    return jsonSuccess(status, requestId);
  }

  if (path === '/api/auth/setup') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    verifyRequestOriginIfPresent(request, config);
    const body = await parseJsonBody(request, setupOwnerSchema);
    const session = await authService.setupInitialOwner(body);
    return jsonSuccess(
      { user: session.user, csrfToken: session.csrfToken },
      requestId,
      201,
      { 'Set-Cookie': buildSessionCookie(session.sessionToken, request) }
    );
  }

  if (path === '/api/auth/login') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    verifyRequestOriginIfPresent(request, config);
    const body = await parseJsonBody(request, loginSchema);
    const session = await authService.login({
      username: body.username,
      password: body.password,
      clientIp: getClientIp(request),
    });
    return jsonSuccess(
      { user: session.user, csrfToken: session.csrfToken },
      requestId,
      200,
      { 'Set-Cookie': buildSessionCookie(session.sessionToken, request) }
    );
  }

  if (path === '/api/auth/mobile/setup') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    assertNativeMobileClient(request);
    const body = await parseJsonBody(request, mobileSetupOwnerSchema);
    const session = await authService.setupInitialOwner({
      username: body.username,
      fullName: body.fullName,
      password: body.password,
      clientType: 'mobile',
      deviceLabel: body.deviceLabel,
    });
    return jsonSuccess(
      {
        user: session.user,
        sessionToken: session.sessionToken,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
        sessionId: session.sessionId,
      },
      requestId,
      201
    );
  }

  if (path === '/api/auth/mobile/login') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    assertNativeMobileClient(request);
    const body = await parseJsonBody(request, mobileLoginSchema);
    const session = await authService.login({
      username: body.username,
      password: body.password,
      clientIp: getClientIp(request),
      clientType: 'mobile',
      deviceLabel: body.deviceLabel,
    });
    return jsonSuccess(
      {
        user: session.user,
        sessionToken: session.sessionToken,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
        sessionId: session.sessionId,
      },
      requestId,
      200
    );
  }

  if (path === '/api/auth/me') {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const auth = await requireAuth(request, db, config);
    return jsonSuccess(
      { user: auth.user, csrfToken: auth.csrfToken, expiresAt: auth.expiresAt },
      requestId
    );
  }

  if (path === '/api/auth/logout') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    const auth = await requireAuth(request, db, config);
    await verifyMutationSecurity(request, auth, config);
    await authService.logout(auth.sessionId, auth.user.id);
    const headers: HeadersInit | undefined =
      auth.authScheme === 'cookie' ? { 'Set-Cookie': buildClearedSessionCookie(request) } : undefined;
    return jsonSuccess({ loggedOut: true }, requestId, 200, headers);
  }

  if (path === '/api/auth/sessions') {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const auth = await requireAuth(request, db, config);
    const sessions = await authService.listUserSessions(auth.user.id, auth.sessionId);
    return jsonSuccess({ sessions }, requestId);
  }

  const revokeMatch = path.match(/^\/api\/auth\/sessions\/([^/]+)\/revoke$/);
  if (revokeMatch && revokeMatch[1]) {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    const auth = await requireAuth(request, db, config);
    await verifyMutationSecurity(request, auth, config);
    await authService.revokeOwnedSession(auth.user.id, revokeMatch[1]);
    return jsonSuccess({ revoked: true }, requestId);
  }

  if (path === '/api/auth/change-password') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    const auth = await requireAuth(request, db, config);
    await verifyMutationSecurity(request, auth, config);
    const body = await parseJsonBody(request, changePasswordSchema);
    await authService.changePassword({
      userId: auth.user.id,
      currentSessionId: auth.sessionId,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });
    return jsonSuccess({ changed: true }, requestId);
  }

  throw new NotFoundError(`Route ${path} does not exist`);
}
