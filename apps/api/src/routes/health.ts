import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError } from '../errors/api-error';
import { parseQueryParams } from '../middleware/validate';
import { HealthRepository } from '../repositories/health-repository';
import { HealthService } from '../services/health-service';
import type { ApiSuccessResponse, HealthStatusData } from '../types/api';

const healthQuerySchema = z.object({}).strict();

export async function handleHealthRoute(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  if (request.method !== 'GET') {
    throw new MethodNotAllowedError(request.method);
  }

  // Reject unexpected query parameters to demonstrate strict input validation
  parseQueryParams(url, healthQuerySchema);

  const repository = new HealthRepository(db);
  const service = new HealthService(repository, config);
  const health = await service.getHealthStatus();

  const payload: ApiSuccessResponse<HealthStatusData> = {
    success: true,
    data: health,
    meta: {
      requestId,
      timestamp: new Date().toISOString(),
    },
  };

  return Response.json(payload, {
    status: health.status === 'ok' ? 200 : 503,
  });
}
