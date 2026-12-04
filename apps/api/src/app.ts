import { parseAppConfig, type WorkerEnv } from './config/env';
import { NotFoundError, toErrorResponse } from './errors/api-error';
import { applyResponseHeaders, handlePreflight } from './middleware/cors';
import { handleAuthRoutes } from './routes/auth';
import { handleBillingRoutes } from './routes/billing';
import { handleCustomersRoutes } from './routes/customers';
import { handleDeliveriesRoutes } from './routes/deliveries';
import { handleExpensesRoutes } from './routes/expenses';
import { handleHealthRoute } from './routes/health';
import { handlePaymentsRoutes } from './routes/payments';
import { handleReportsRoutes } from './routes/reports';
import { handleSettingsRoutes } from './routes/settings';
import { handleUsersRoutes } from './routes/users';

export function createRequestId(): string {
  return crypto.randomUUID();
}

export function createApp() {
  return {
    async fetch(request: Request, env: WorkerEnv): Promise<Response> {
      const requestId = createRequestId();
      let allowedOrigins: string[] = [];

      try {
        const config = parseAppConfig(env);
        allowedOrigins = config.allowedOrigins;

        if (request.method === 'OPTIONS') {
          const preflight = handlePreflight(request, allowedOrigins);
          return applyResponseHeaders(preflight, request, allowedOrigins, requestId);
        }

        const url = new URL(request.url);
        const path = url.pathname;
        let response: Response;

        if (path === '/api/health') {
          response = await handleHealthRoute(request, url, env.DB, config, requestId);
        } else if (path.startsWith('/api/auth/')) {
          response = await handleAuthRoutes(request, url, env.DB, config, requestId);
        } else if (path === '/api/users' || path.startsWith('/api/users/') || path === '/api/audit-logs') {
          response = await handleUsersRoutes(request, url, env.DB, config, requestId);
        } else if (path === '/api/customers' || path.startsWith('/api/customers/')) {
          response = await handleCustomersRoutes(request, url, env.DB, config, requestId);
        } else if (path === '/api/deliveries' || path.startsWith('/api/deliveries/')) {
          response = await handleDeliveriesRoutes(request, url, env.DB, config, requestId);
        } else if (path === '/api/billing' || path.startsWith('/api/billing/')) {
          response = await handleBillingRoutes(request, url, env.DB, config, requestId);
        } else if (path === '/api/payments') {
          response = await handlePaymentsRoutes(request, url, env.DB, config, requestId);
        } else if (
          path === '/api/expenses' ||
          path.startsWith('/api/expenses/') ||
          path === '/api/expense-categories' ||
          path.startsWith('/api/expense-categories/') ||
          path === '/api/animals' ||
          path.startsWith('/api/animals/') ||
          path.startsWith('/api/reports/expenses')
        ) {
          response = await handleExpensesRoutes(request, url, env.DB, config, requestId);
        } else if (path.startsWith('/api/reports/')) {
          response = await handleReportsRoutes(request, url, env.DB, config, requestId);
        } else if (path === '/api/settings') {
          response = await handleSettingsRoutes(request, url, env.DB, config, requestId);
        } else {
          throw new NotFoundError(`Route ${path} does not exist`);
        }

        return applyResponseHeaders(response, request, allowedOrigins, requestId);
      } catch (error) {
        const { status, body, headers } = toErrorResponse(error, requestId);
        const errorResponse = Response.json(body, { status, headers });
        return applyResponseHeaders(errorResponse, request, allowedOrigins, requestId);
      }
    },
  };
}
