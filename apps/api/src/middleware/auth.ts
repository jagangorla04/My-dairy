import type { AppConfig } from '../config/env';
import { ForbiddenError, UnauthorizedError } from '../errors/api-error';
import { AuthRepository, type PublicUser, type UserRole } from '../repositories/auth-repository';
import { AuthService, SESSION_TTL_SECONDS } from '../services/auth-service';
import { verifyCsrfToken } from '../utils/crypto';

export const SESSION_COOKIE_NAME = 'my_dairy_session';

export interface AuthContext {
  user: PublicUser;
  sessionId: string;
  csrfToken: string;
}

export function parseCookies(request: Request): Record<string, string> {
  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) {
    return {};
  }

  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const name = part.slice(0, eqIndex).trim();
    const value = part.slice(eqIndex + 1).trim();
    if (name) {
      cookies[name] = value;
    }
  }
  return cookies;
}

function isSecureRequest(request: Request): boolean {
  const url = new URL(request.url);
  if (url.protocol === 'https:') {
    return true;
  }
  const forwardedProto = request.headers.get('X-Forwarded-Proto');
  return forwardedProto === 'https';
}

export function buildSessionCookie(
  token: string,
  request: Request,
  maxAgeSeconds: number = SESSION_TTL_SECONDS
): string {
  const secure = isSecureRequest(request);
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
  ];

  if (secure) {
    parts.push('Secure', 'SameSite=None');
  } else {
    parts.push('SameSite=Lax');
  }

  return parts.join('; ');
}

export function buildClearedSessionCookie(request: Request): string {
  return buildSessionCookie('', request, 0);
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get('CF-Connecting-IP') ??
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ??
    '127.0.0.1'
  );
}

export function verifyRequestOriginIfPresent(request: Request, config: AppConfig): void {
  const origin = request.headers.get('Origin');
  const secFetchSite = request.headers.get('Sec-Fetch-Site');

  if (!origin) {
    if (secFetchSite === 'cross-site') {
      throw new ForbiddenError('Cross-site requests without an allowed Origin are not permitted');
    }
    return;
  }

  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  if (!config.allowedOrigins.includes(normalizedOrigin)) {
    throw new ForbiddenError('Request origin is not permitted');
  }
}

export async function requireAuth(
  request: Request,
  db: D1Database,
  config: AppConfig
): Promise<AuthContext> {
  const cookies = parseCookies(request);
  const sessionToken = cookies[SESSION_COOKIE_NAME];
  if (!sessionToken) {
    throw new UnauthorizedError('Authentication required');
  }

  const authService = new AuthService(new AuthRepository(db), config.csrfSecret);
  const session = await authService.authenticateToken(sessionToken);
  if (!session) {
    throw new UnauthorizedError('Session is invalid or expired');
  }

  return session;
}

export async function verifyMutationSecurity(
  request: Request,
  auth: AuthContext,
  config: AppConfig
): Promise<void> {
  verifyRequestOriginIfPresent(request, config);

  const csrfHeader = request.headers.get('X-CSRF-Token') ?? '';
  const validCsrf = await verifyCsrfToken(csrfHeader, auth.sessionId, config.csrfSecret);
  if (!validCsrf) {
    throw new ForbiddenError('Invalid or missing CSRF token');
  }
}

export function requireRole(auth: AuthContext, allowedRoles: readonly UserRole[]): void {
  if (!allowedRoles.includes(auth.user.role)) {
    throw new ForbiddenError('Your role does not have permission for this action');
  }
}
