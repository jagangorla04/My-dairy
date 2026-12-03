import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import { requireAuth, requireRole, verifyMutationSecurity } from '../middleware/auth';
import { parseJsonBody } from '../middleware/validate';
import { AuthRepository } from '../repositories/auth-repository';
import { AuthService } from '../services/auth-service';
import type { ApiSuccessResponse } from '../types/api';

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_.-]+$/, 'Username may contain only letters, numbers, ., _, and -'),
  fullName: z.string().trim().min(2).max(80),
  password: z.string().min(8).max(128),
  role: z.enum(['owner', 'manager']).default('manager'),
});

const updateUserSchema = z
  .object({
    fullName: z.string().trim().min(2).max(80).optional(),
    isActive: z.boolean().optional(),
    resetPassword: z.string().min(8).max(128).optional(),
  })
  .refine(
    (data) =>
      data.fullName !== undefined || data.isActive !== undefined || data.resetPassword !== undefined,
    { message: 'Provide at least one field to update' }
  );

function jsonSuccess<T>(data: T, requestId: string, status = 200): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: { requestId, timestamp: new Date().toISOString() },
  };
  return Response.json(payload, { status });
}

export async function handleUsersRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  const auth = await requireAuth(request, db, config);
  requireRole(auth, ['owner']);

  const authService = new AuthService(new AuthRepository(db), config.csrfSecret);
  const path = url.pathname;

  if (path === '/api/audit-logs') {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const logs = await authService.listAuditLogs(50);
    return jsonSuccess({ logs }, requestId);
  }

  if (path === '/api/users') {
    if (request.method === 'GET') {
      const users = await authService.listUsers();
      return jsonSuccess({ users }, requestId);
    }

    if (request.method === 'POST') {
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, createUserSchema);
      const user = await authService.createStaffUser(auth.user.id, body);
      return jsonSuccess({ user }, requestId, 201);
    }

    throw new MethodNotAllowedError(request.method);
  }

  const match = path.match(/^\/api\/users\/([^/]+)$/);
  if (match && match[1]) {
    if (request.method !== 'PATCH') {
      throw new MethodNotAllowedError(request.method);
    }
    await verifyMutationSecurity(request, auth, config);
    const body = await parseJsonBody(request, updateUserSchema);
    const user = await authService.updateStaffUser(auth.user.id, match[1], body);
    return jsonSuccess({ user }, requestId);
  }

  throw new NotFoundError(`Route ${path} does not exist`);
}
