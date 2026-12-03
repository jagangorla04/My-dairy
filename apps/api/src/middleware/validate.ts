import { z } from 'zod';
import { ValidationError } from '../errors/api-error';
import type { ApiErrorDetail } from '../types/api';

function formatZodIssues(issues: z.ZodIssue[]): ApiErrorDetail[] {
  return issues.map((issue) => ({
    field: issue.path.length > 0 ? issue.path.join('.') : undefined,
    message: issue.message,
  }));
}

export async function parseJsonBody<TSchema extends z.ZodTypeAny>(
  request: Request,
  schema: TSchema
): Promise<z.infer<TSchema>> {
  const contentType = request.headers.get('Content-Type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new ValidationError('Content-Type header must be application/json');
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    throw new ValidationError('Request body must contain valid JSON');
  }

  const parsed = schema.safeParse(rawBody);
  if (!parsed.success) {
    throw new ValidationError('Request body validation failed', formatZodIssues(parsed.error.issues));
  }

  return parsed.data;
}

export function parseQueryParams<TSchema extends z.ZodTypeAny>(
  url: URL,
  schema: TSchema
): z.infer<TSchema> {
  const rawParams: Record<string, string> = {};
  for (const [key, value] of url.searchParams.entries()) {
    rawParams[key] = value;
  }

  const parsed = schema.safeParse(rawParams);
  if (!parsed.success) {
    throw new ValidationError('Query parameter validation failed', formatZodIssues(parsed.error.issues));
  }

  return parsed.data;
}
