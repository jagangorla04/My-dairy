import type { AppConfig } from '../config/env';
import { ForbiddenError, UnauthorizedError } from '../errors/api-error';
import { AuthRepository, type PublicUser, type UserRole } from '../repositories/auth-repository';
import { AuthService, SESSION_TTL_SECONDS } from '../services/auth-service';
import { verifyCsrfToken } from '../utils/crypto';

export const SESSION_COOKIE_NAME = 'my_dairy_session';
export const NATIVE_CLIENT_HEADER = 'X-My-Dairy-Client';
export const EXPECTED_NATIVE_CLIENT = 'android-native';

export type AuthScheme = 'cookie' | 'bearer';

export interface AuthContext {
  user: PublicUser;
  sessionId: string;
  csrfToken: string;
  expiresAt: string;
  authScheme: AuthScheme;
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

export function assertNativeMobileClient(request: Request): void {
  const clientHeader = request.headers.get(NATIVE_CLIENT_HEADER)?.trim();
  if (clientHeader !== EXPECTED_NATIVE_CLIENT) {
    throw new ForbiddenError('Missing or invalid native mobile client header');
  }

  const origin = request.headers.get('Origin');
  const secFetchSite = request.headers.get('Sec-Fetch-Site');
  if (origin || secFetchSite === 'cross-site') {
    throw new ForbiddenError('Browser origins cannot use native mobile authentication');
  }
}

export async function requireAuth(
  request: Request,
  db: D1Database,
  config: AppConfig
): Promise<AuthContext> {
  const authService = new AuthService(new AuthRepository(db), config.csrfSecret);
  const authHeader = request.headers.get('Authorization');

  if (authHeader !== null) {
    const trimmed = authHeader.trim();
    const match = trimmed.match(/^Bearer\s+(\S+)$/i);
    const bearerToken = match?.[1]?.trim();
    if (!bearerToken) {
      throw new UnauthorizedError('Invalid Authorization header');
    }

    const session = await authService.authenticateToken(bearerToken, 'mobile');
    if (!session) {
      throw new UnauthorizedError('Session is invalid or expired');
    }

    return {
      user: session.user,
      sessionId: session.sessionId,
      csrfToken: session.csrfToken,
      expiresAt: session.expiresAt,
      authScheme: 'bearer',
    };
  }

  const cookies = parseCookies(request);
  const sessionToken = cookies[SESSION_COOKIE_NAME];
  if (!sessionToken) {
    throw new UnauthorizedError('Authentication required');
  }

  const session = await authService.authenticateToken(sessionToken, 'web');
  if (!session) {
    throw new UnauthorizedError('Session is invalid or expired');
  }

  return {
    user: session.user,
    sessionId: session.sessionId,
    csrfToken: session.csrfToken,
    expiresAt: session.expiresAt,
    authScheme: 'cookie',
  };
}

export async function verifyMutationSecurity(
  request: Request,
  auth: AuthContext,
  config: AppConfig
): Promise<void> {
  if (auth.authScheme === 'bearer') {
    assertNativeMobileClient(request);
  } else {
    verifyRequestOriginIfPresent(request, config);
  }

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
