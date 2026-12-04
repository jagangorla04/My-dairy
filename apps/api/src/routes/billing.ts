import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import { requireAuth, requireRole, verifyMutationSecurity } from '../middleware/auth';
import { parseJsonBody, parseQueryParams } from '../middleware/validate';
import { AuthRepository } from '../repositories/auth-repository';
import { DairyRepository } from '../repositories/dairy-repository';
import { DairyService } from '../services/dairy-service';
import { getKolkataMonthString } from '../utils/date';
import { jsonSuccess, monthSchema } from '../utils/http';

const billingQuerySchema = z.object({
  month: monthSchema.optional(),
  customerId: z.string().trim().min(1).optional(),
});

const generateBillingSchema = z.object({
  month: monthSchema,
});

export async function handleBillingRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  const auth = await requireAuth(request, db, config);
  const service = new DairyService(new DairyRepository(db), new AuthRepository(db));
  const path = url.pathname;

  if (path === '/api/billing') {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const query = parseQueryParams(url, billingQuerySchema);
    if (query.customerId) {
      const bills = await service.listMonthlyBillsFiltered({
        billingMonth: query.month,
        customerId: query.customerId,
      });
      return jsonSuccess({ month: query.month ?? null, bills }, requestId);
    }
    const month = query.month ?? getKolkataMonthString();
    const bills = await service.listMonthlyBills(month);
    return jsonSuccess({ month, bills }, requestId);
  }

  if (path === '/api/billing/generate') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    requireRole(auth, ['owner']);
    await verifyMutationSecurity(request, auth, config);
    const body = await parseJsonBody(request, generateBillingSchema);
    const bills = await service.generateMonthlyBills(auth.user.id, body.month);
    return jsonSuccess({ month: body.month, bills }, requestId);
  }

  const finalizeMatch = path.match(/^\/api\/billing\/([^/]+)\/finalize$/);
  if (finalizeMatch && finalizeMatch[1]) {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    requireRole(auth, ['owner']);
    await verifyMutationSecurity(request, auth, config);
    const bill = await service.finalizeMonthlyBill(auth.user.id, finalizeMatch[1]);
    return jsonSuccess({ bill }, requestId);
  }

  throw new NotFoundError(`Route ${path} does not exist`);
}
