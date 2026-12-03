import type { ApiErrorDetail, ApiErrorResponse } from '../types/api';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: ApiErrorDetail[];
  public readonly retryAfterSeconds?: number;

  constructor(
    message: string,
    options: {
      statusCode: number;
      code: string;
      details?: ApiErrorDetail[];
      retryAfterSeconds?: number;
    }
  ) {
    super(message);
    this.name = new.target.name;
    this.statusCode = options.statusCode;
    this.code = options.code;
    this.details = options.details;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Request validation failed', details?: ApiErrorDetail[]) {
    super(message, { statusCode: 400, code: 'VALIDATION_ERROR', details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, { statusCode: 401, code: 'UNAUTHORIZED' });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to perform this action') {
    super(message, { statusCode: 403, code: 'FORBIDDEN' });
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, { statusCode: 404, code: 'NOT_FOUND' });
  }
}

export class MethodNotAllowedError extends AppError {
  constructor(method: string) {
    super(`HTTP method ${method} is not allowed for this endpoint`, {
      statusCode: 405,
      code: 'METHOD_NOT_ALLOWED',
    });
  }
}

export class ConflictError extends AppError {
  constructor(message = 'Resource already exists or conflicts with current state') {
    super(message, { statusCode: 409, code: 'CONFLICT' });
  }
}

export class RateLimitError extends AppError {
  constructor(message = 'Too many attempts. Please try again later.', retryAfterSeconds = 900) {
    super(message, {
      statusCode: 429,
      code: 'RATE_LIMITED',
      retryAfterSeconds,
    });
  }
}

export class DatabaseError extends AppError {
  constructor(message = 'Database service is temporarily unavailable') {
    super(message, { statusCode: 503, code: 'DATABASE_UNAVAILABLE' });
  }
}

export class ConfigurationError extends AppError {
  constructor(message = 'Server configuration error') {
    super(message, { statusCode: 500, code: 'CONFIGURATION_ERROR' });
  }
}

export function toErrorResponse(
  error: unknown,
  requestId: string
): { status: number; body: ApiErrorResponse; headers?: Record<string, string> } {
  const timestamp = new Date().toISOString();

  if (error instanceof AppError) {
    if (error.statusCode >= 500) {
      console.error(`[${requestId}] ${error.code}: ${error.message}`);
    }

    const headers: Record<string, string> = {};
    if (error.retryAfterSeconds !== undefined) {
      headers['Retry-After'] = String(error.retryAfterSeconds);
    }

    return {
      status: error.statusCode,
      headers,
      body: {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details && error.details.length > 0 ? { details: error.details } : {}),
        },
        meta: { requestId, timestamp },
      },
    };
  }

  console.error(`[${requestId}] UNHANDLED_ERROR`, error instanceof Error ? error.name : 'UnknownError');

  return {
    status: 500,
    body: {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
      },
      meta: { requestId, timestamp },
    },
  };
}
