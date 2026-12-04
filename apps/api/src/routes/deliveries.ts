import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import { requireAuth, verifyMutationSecurity } from '../middleware/auth';
import { parseJsonBody, parseQueryParams } from '../middleware/validate';
import { AuthRepository } from '../repositories/auth-repository';
import { DairyRepository } from '../repositories/dairy-repository';
import { DairyService } from '../services/dairy-service';
import { getKolkataDateString } from '../utils/date';
import { dateSchema, jsonSuccess } from '../utils/http';

const getDeliveriesQuerySchema = z.object({
  date: dateSchema.optional(),
  session: z.enum(['morning', 'evening']),
});

const recordDeliverySchema = z
  .object({
    customerId: z.string().trim().min(1),
    deliveryDate: dateSchema,
    session: z.enum(['morning', 'evening']),
    quantityMl: z
      .number()
      .int()
      .min(0)
      .max(100_000)
      .refine((val) => val % 250 === 0, {
        message: 'Quantity must be in 250 ml increments',
      }),
    status: z.enum(['delivered', 'skipped']),
    notes: z.string().trim().max(250).default(''),
  })
  .refine((data) => data.status === 'skipped' || data.quantityMl >= 250, {
    message: 'Delivered quantity must be at least 250 ml (use Skipped for 0 ml)',
    path: ['quantityMl'],
  });

const bulkDefaultSchema = z.object({
  deliveryDate: dateSchema,
  session: z.enum(['morning', 'evening']),
});

const bulkDeliveryItemSchema = z
  .object({
    customerId: z.string().trim().min(1).optional(),
    customer_id: z.union([z.string(), z.number()]).optional(),
    quantityMl: z.number().int().min(0).max(100_000).optional(),
    quantity_ml: z.number().int().min(0).max(100_000).optional(),
    status: z.enum(['pending', 'delivered', 'skipped']),
    notes: z.string().trim().max(250).default(''),
  })
  .transform((val, ctx) => {
    const rawId = val.customerId ?? (val.customer_id !== undefined ? String(val.customer_id).trim() : '');
    const rawQty = val.quantityMl ?? val.quantity_ml ?? 0;

    if (!rawId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'customer_id is required',
        path: ['customer_id'],
      });
      return z.NEVER;
    }
    if (rawQty % 250 !== 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Quantity must be in 250 ml increments',
        path: ['quantity_ml'],
      });
      return z.NEVER;
    }
    if (val.status === 'delivered' && rawQty < 250) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Delivered quantity must be at least 250 ml',
        path: ['quantity_ml'],
      });
      return z.NEVER;
    }

    return {
      customerId: rawId,
      quantityMl: val.status === 'delivered' ? rawQty : 0,
      status: val.status,
      notes: val.notes,
    };
  });

const bulkSaveDeliveriesSchema = z
  .object({
    date: dateSchema.optional(),
    deliveryDate: dateSchema.optional(),
    session: z.enum(['morning', 'evening']),
    deliveries: z.array(bulkDeliveryItemSchema).min(1).max(500),
  })
  .transform((val, ctx) => {
    const resolvedDate = val.date ?? val.deliveryDate;
    if (!resolvedDate) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'date is required (YYYY-MM-DD)',
        path: ['date'],
      });
      return z.NEVER;
    }
    return {
      deliveryDate: resolvedDate,
      session: val.session,
      deliveries: val.deliveries,
    };
  });

export async function handleDeliveriesRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  const auth = await requireAuth(request, db, config);
  const service = new DairyService(new DairyRepository(db), new AuthRepository(db));
  const path = url.pathname;

  if (path === '/api/deliveries') {
    if (request.method === 'GET') {
      const query = parseQueryParams(url, getDeliveriesQuerySchema);
      const deliveryDate = query.date ?? getKolkataDateString();
      const items = await service.getSessionDeliveries(deliveryDate, query.session);
      return jsonSuccess({ date: deliveryDate, session: query.session, items }, requestId);
    }

    if (request.method === 'POST') {
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, recordDeliverySchema);
      const result = await service.recordDelivery(auth.user.id, body);
      return jsonSuccess(result, requestId);
    }

    throw new MethodNotAllowedError(request.method);
  }

  if (path === '/api/deliveries/bulk-default') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    await verifyMutationSecurity(request, auth, config);
    const body = await parseJsonBody(request, bulkDefaultSchema);
    const result = await service.bulkRecordDefaultDeliveries(
      auth.user.id,
      body.deliveryDate,
      body.session
    );
    return jsonSuccess(result, requestId);
  }

  if (path === '/api/deliveries/bulk') {
    if (request.method !== 'POST') {
      throw new MethodNotAllowedError(request.method);
    }
    await verifyMutationSecurity(request, auth, config);
    const body = await parseJsonBody(request, bulkSaveDeliveriesSchema);
    const result = await service.bulkSaveDeliveries(auth.user.id, body);
    return jsonSuccess(result, requestId);
  }

  throw new NotFoundError(`Route ${path} does not exist`);
}
