import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import { requireAuth, verifyMutationSecurity } from '../middleware/auth';
import { parseJsonBody, parseQueryParams } from '../middleware/validate';
import { AuthRepository } from '../repositories/auth-repository';
import { DairyRepository } from '../repositories/dairy-repository';
import { DairyService } from '../services/dairy-service';
import { getKolkataDateString, getKolkataMonthString } from '../utils/date';
import { dateSchema, jsonSuccess, monthSchema } from '../utils/http';

const paymentsQuerySchema = z.object({
  month: monthSchema.optional(),
  customerId: z.string().trim().min(1).optional(),
});

const createPaymentSchema = z.object({
  customerId: z.string().trim().min(1),
  billingMonth: monthSchema.optional(),
  amountPaise: z.number().int().min(100, 'Minimum payment is ₹1.00').max(10_000_000),
  paymentDate: dateSchema.optional(),
  notes: z.string().trim().max(250).default(''),
  idempotencyKey: z.string().trim().min(8).max(128).optional(),
});

export async function handlePaymentsRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  const auth = await requireAuth(request, db, config);
  const service = new DairyService(new DairyRepository(db), new AuthRepository(db));
  const path = url.pathname;

  if (path !== '/api/payments') {
    throw new NotFoundError(`Route ${path} does not exist`);
  }

  if (request.method === 'GET') {
    const query = parseQueryParams(url, paymentsQuerySchema);
    const payments = await service.listCashPayments({
      billingMonth: query.month,
      customerId: query.customerId,
    });
    return jsonSuccess({ payments }, requestId);
  }

  if (request.method === 'POST') {
    await verifyMutationSecurity(request, auth, config);
    const body = await parseJsonBody(request, createPaymentSchema);
    const headerKey = request.headers.get('Idempotency-Key')?.trim();
    const idempotencyKey =
      body.idempotencyKey ?? (headerKey && headerKey.length >= 8 ? headerKey : undefined);
    const paymentDate = body.paymentDate ?? getKolkataDateString();
    const billingMonth = body.billingMonth ?? getKolkataMonthString();
    const payment = await service.recordCashPayment(auth.user.id, {
      customerId: body.customerId,
      billingMonth,
      amountPaise: body.amountPaise,
      paymentDate,
      notes: body.notes,
      idempotencyKey,
    });
    return jsonSuccess(payment, requestId, 201);
  }

  throw new MethodNotAllowedError(request.method);
}
