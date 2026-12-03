import { ForbiddenError } from '../errors/api-error';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
};

export function resolveAllowedOrigin(request: Request, allowedOrigins: string[]): string | null {
  const origin = request.headers.get('Origin');
  if (!origin) {
    return null;
  }

  const normalizedOrigin = origin.trim().replace(/\/+$/, '');
  return allowedOrigins.includes(normalizedOrigin) ? normalizedOrigin : null;
}

export function handlePreflight(request: Request, allowedOrigins: string[]): Response {
  const origin = request.headers.get('Origin');
  const matchedOrigin = resolveAllowedOrigin(request, allowedOrigins);

  if (origin && !matchedOrigin) {
    throw new ForbiddenError('Origin is not allowed');
  }

  const headers = new Headers(SECURITY_HEADERS);
  if (matchedOrigin) {
    headers.set('Access-Control-Allow-Origin', matchedOrigin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');
    headers.set('Access-Control-Max-Age', '600');
    headers.set('Vary', 'Origin');
  }

  return new Response(null, { status: 204, headers });
}

export function applyResponseHeaders(
  response: Response,
  request: Request,
  allowedOrigins: string[],
  requestId: string
): Response {
  const headers = new Headers(response.headers);

  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  }

  headers.set('X-Request-Id', requestId);

  const matchedOrigin = resolveAllowedOrigin(request, allowedOrigins);
  if (matchedOrigin) {
    headers.set('Access-Control-Allow-Origin', matchedOrigin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set('Vary', 'Origin');
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
