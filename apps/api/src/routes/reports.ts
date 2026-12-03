import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import { requireAuth } from '../middleware/auth';
import { parseQueryParams } from '../middleware/validate';
import { AuthRepository } from '../repositories/auth-repository';
import { DairyRepository } from '../repositories/dairy-repository';
import { DairyService } from '../services/dairy-service';
import { getKolkataDateString, getKolkataMonthString } from '../utils/date';
import { dateSchema, jsonSuccess, monthSchema } from '../utils/http';

const summaryQuerySchema = z.object({
  date: dateSchema.optional(),
  month: monthSchema.optional(),
});

export async function handleReportsRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  await requireAuth(request, db, config);
  const service = new DairyService(new DairyRepository(db), new AuthRepository(db));

  if (url.pathname === '/api/reports/summary') {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const query = parseQueryParams(url, summaryQuerySchema);
    const date = query.date ?? getKolkataDateString();
    const month = query.month ?? getKolkataMonthString();
    const summary = await service.getSummaryReport(date, month);
    return jsonSuccess(summary, requestId);
  }

  throw new NotFoundError(`Route ${url.pathname} does not exist`);
}
