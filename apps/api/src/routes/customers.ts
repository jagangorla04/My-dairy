import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import { requireAuth, requireRole, verifyMutationSecurity } from '../middleware/auth';
import { parseJsonBody, parseQueryParams } from '../middleware/validate';
import { AuthRepository } from '../repositories/auth-repository';
import { DairyRepository } from '../repositories/dairy-repository';
import { DairyService } from '../services/dairy-service';
import { dateSchema, jsonSuccess, monthSchema } from '../utils/http';

const listCustomersQuerySchema = z.object({
  includeInactive: z.enum(['true', 'false']).optional(),
});

const customerDeliveriesQuerySchema = z.object({
  month: monthSchema.optional(),
});

const quantityStepSchema = z
  .number()
  .int()
  .min(0)
  .max(100_000)
  .refine((val) => val % 250 === 0, {
    message: 'Quantity must be in 250 ml increments',
  });

const createCustomerSchema = z.object({
  fullName: z.string().trim().min(2, 'Customer name is required').max(100),
  phone: z.string().trim().max(20).default(''),
  address: z.string().trim().max(200).default(''),
  routeOrder: z.number().int().min(1).max(9999).default(100),
  morningMl: quantityStepSchema.default(0),
  eveningMl: quantityStepSchema.default(0),
  ratePerLiterPaise: z.number().int().min(100).max(1_000_000).optional(),
  notes: z.string().trim().max(300).default(''),
});

const updateCustomerSchema = z
  .object({
    fullName: z.string().trim().min(2).max(100).optional(),
    phone: z.string().trim().max(20).optional(),
    address: z.string().trim().max(200).optional(),
    routeOrder: z.number().int().min(1).max(9999).optional(),
    morningMl: quantityStepSchema.optional(),
    eveningMl: quantityStepSchema.optional(),
    ratePerLiterPaise: z.number().int().min(100).max(1_000_000).optional(),
    effectiveFrom: dateSchema.optional(),
    isActive: z.boolean().optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one customer field to update',
  });

export async function handleCustomersRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  const auth = await requireAuth(request, db, config);
  const service = new DairyService(new DairyRepository(db), new AuthRepository(db));
  const path = url.pathname;

  if (path === '/api/customers') {
    if (request.method === 'GET') {
      const query = parseQueryParams(url, listCustomersQuerySchema);
      const includeInactive = query.includeInactive !== 'false';
      const customers = await service.listCustomers(includeInactive);
      return jsonSuccess({ customers }, requestId);
    }

    if (request.method === 'POST') {
      requireRole(auth, ['owner']);
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, createCustomerSchema);
      const customer = await service.createCustomer(auth.user.id, body);
      return jsonSuccess({ customer }, requestId, 201);
    }

    throw new MethodNotAllowedError(request.method);
  }

  const historyMatch = path.match(/^\/api\/customers\/([^/]+)\/rate-history$/);
  if (historyMatch && historyMatch[1]) {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const history = await service.getCustomerRateHistory(historyMatch[1]);
    return jsonSuccess({ history }, requestId);
  }

  const deliveriesMatch = path.match(/^\/api\/customers\/([^/]+)\/deliveries$/);
  if (deliveriesMatch && deliveriesMatch[1]) {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const query = parseQueryParams(url, customerDeliveriesQuerySchema);
    const deliveries = await service.getCustomerDeliveries(deliveriesMatch[1], query.month);
    return jsonSuccess({ deliveries }, requestId);
  }

  const match = path.match(/^\/api\/customers\/([^/]+)$/);
  if (match && match[1]) {
    if (request.method !== 'PATCH') {
      throw new MethodNotAllowedError(request.method);
    }
    requireRole(auth, ['owner']);
    await verifyMutationSecurity(request, auth, config);
    const body = await parseJsonBody(request, updateCustomerSchema);
    const customer = await service.updateCustomer(auth.user.id, match[1], body);
    return jsonSuccess({ customer }, requestId);
  }

  throw new NotFoundError(`Route ${path} does not exist`);
}
