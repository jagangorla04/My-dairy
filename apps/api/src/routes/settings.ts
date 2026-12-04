import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import { requireAuth, requireRole, verifyMutationSecurity } from '../middleware/auth';
import { parseJsonBody } from '../middleware/validate';
import { AuthRepository } from '../repositories/auth-repository';
import { DairyRepository } from '../repositories/dairy-repository';
import { DairyService } from '../services/dairy-service';
import { jsonSuccess } from '../utils/http';

const updateSettingsSchema = z
  .object({
    dairyName: z.string().trim().min(2).max(100).optional(),
    defaultRatePaise: z.number().int().min(100).max(1_000_000).optional(),
    contactPhone: z.string().trim().max(20).optional(),
    billFooterNote: z.string().trim().max(250).optional(),
    managerCanRecordExpenses: z.boolean().optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one setting to update',
  });

export async function handleSettingsRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  const auth = await requireAuth(request, db, config);
  const service = new DairyService(new DairyRepository(db), new AuthRepository(db));

  if (url.pathname !== '/api/settings') {
    throw new NotFoundError(`Route ${url.pathname} does not exist`);
  }

  if (request.method === 'GET') {
    const settings = await service.getSettings();
    return jsonSuccess({ settings }, requestId);
  }

  if (request.method === 'PATCH') {
    requireRole(auth, ['owner']);
    await verifyMutationSecurity(request, auth, config);
    const body = await parseJsonBody(request, updateSettingsSchema);
    const settings = await service.updateSettings(auth.user.id, body);
    return jsonSuccess({ settings }, requestId);
  }

  throw new MethodNotAllowedError(request.method);
}
