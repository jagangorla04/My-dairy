import { z } from 'zod';
import type { ApiSuccessResponse } from '../types/api';

export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format');

export const monthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, 'Month must use YYYY-MM format');

export function jsonSuccess<T>(
  data: T,
  requestId: string,
  status = 200,
  headers?: HeadersInit
): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta: { requestId, timestamp: new Date().toISOString() },
  };
  return Response.json(payload, { status, headers });
}
