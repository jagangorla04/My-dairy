import { z } from 'zod';
import type { AppConfig } from '../config/env';
import { MethodNotAllowedError, NotFoundError } from '../errors/api-error';
import { requireAuth, requireRole, verifyMutationSecurity } from '../middleware/auth';
import { parseJsonBody, parseQueryParams } from '../middleware/validate';
import { DairyRepository } from '../repositories/dairy-repository';
import { ExpenseRepository } from '../repositories/expense-repository';
import { ExpenseService } from '../services/expense-service';
import { dateSchema, jsonSuccess, monthSchema } from '../utils/http';

const groupTypeSchema = z.enum(['FEED', 'MEDICINE', 'OTHER']);
const unitSchema = z.enum(['kg', 'gram', 'litre', 'bag', 'katta', 'piece', 'other']);
const paymentStatusSchema = z.enum(['paid', 'unpaid']);
const animalScopeSchema = z.enum(['dairy', 'single', 'multiple']);
const periodSchema = z.enum(['today', 'week', 'month', 'custom']);
const exportTypeSchema = z.enum([
  'daily',
  'monthly',
  'category',
  'feed',
  'medicine',
  'animal',
  'supplier',
  'pnl',
]);

const listActiveQuerySchema = z.object({
  includeInactive: z.enum(['true', 'false']).optional(),
});

const createCategorySchema = z.object({
  groupType: groupTypeSchema,
  name: z.string().trim().min(2).max(80),
  teluguName: z.string().trim().max(80).optional(),
  sortOrder: z.number().int().min(1).max(9999).optional(),
});

const updateCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    teluguName: z.string().trim().max(80).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(1).max(9999).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one category field to update',
  });

const createAnimalSchema = z.object({
  tagOrName: z.string().trim().min(1).max(80),
  animalType: z.string().trim().min(1).max(40),
  purchaseDate: dateSchema.nullable().optional(),
  notes: z.string().trim().max(300).optional(),
});

const updateAnimalSchema = z
  .object({
    tagOrName: z.string().trim().min(1).max(80).optional(),
    animalType: z.string().trim().min(1).max(40).optional(),
    purchaseDate: dateSchema.nullable().optional(),
    isActive: z.boolean().optional(),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one animal field to update',
  });

const listExpensesQuerySchema = z.object({
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  groupType: groupTypeSchema.optional(),
  categoryId: z.string().trim().min(1).optional(),
  paymentStatus: paymentStatusSchema.optional(),
  supplier: z.string().trim().max(120).optional(),
  animalId: z.string().trim().min(1).optional(),
  search: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

const createExpenseSchema = z.object({
  categoryId: z.string().trim().min(1),
  itemName: z.string().trim().min(1).max(120),
  purchaseDate: dateSchema,
  quantityMilli: z.number().int().min(1).max(1_000_000_000),
  unit: unitSchema,
  unitPricePaise: z.number().int().min(0).max(100_000_000),
  totalAmountPaise: z.number().int().min(0).max(1_000_000_000).optional(),
  supplierName: z.string().trim().max(120).optional(),
  paymentMethod: z.enum(['cash']).optional(),
  paymentStatus: paymentStatusSchema,
  animalScope: animalScopeSchema.optional(),
  animalIds: z.array(z.string().trim().min(1)).max(200).optional(),
  doctorName: z.string().trim().max(100).optional(),
  treatmentPurpose: z.string().trim().max(200).optional(),
  followUpDate: dateSchema.nullable().optional(),
  notes: z.string().trim().max(400).optional(),
});

const updateExpenseSchema = z
  .object({
    categoryId: z.string().trim().min(1).optional(),
    itemName: z.string().trim().min(1).max(120).optional(),
    purchaseDate: dateSchema.optional(),
    quantityMilli: z.number().int().min(1).max(1_000_000_000).optional(),
    unit: unitSchema.optional(),
    unitPricePaise: z.number().int().min(0).max(100_000_000).optional(),
    totalAmountPaise: z.number().int().min(0).max(1_000_000_000).optional(),
    supplierName: z.string().trim().max(120).optional(),
    paymentStatus: paymentStatusSchema.optional(),
    animalScope: animalScopeSchema.optional(),
    animalIds: z.array(z.string().trim().min(1)).max(200).optional(),
    doctorName: z.string().trim().max(100).optional(),
    treatmentPurpose: z.string().trim().max(200).optional(),
    followUpDate: dateSchema.nullable().optional(),
    isFinalized: z.boolean().optional(),
    notes: z.string().trim().max(400).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'Provide at least one expense field to update',
  });

const summaryQuerySchema = z.object({
  period: periodSchema.optional(),
  date: dateSchema.optional(),
  month: monthSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

const exportQuerySchema = z.object({
  type: exportTypeSchema.default('monthly'),
  period: periodSchema.optional(),
  date: dateSchema.optional(),
  month: monthSchema.optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

export async function handleExpensesRoutes(
  request: Request,
  url: URL,
  db: D1Database,
  config: AppConfig,
  requestId: string
): Promise<Response> {
  const auth = await requireAuth(request, db, config);
  const service = new ExpenseService(new ExpenseRepository(db), new DairyRepository(db));
  const path = url.pathname;

  // 1. Expense Categories (/api/expense-categories, /api/expense-categories/:id)
  if (path === '/api/expense-categories') {
    if (request.method === 'GET') {
      const q = parseQueryParams(url, listActiveQuerySchema);
      const includeInactive = q.includeInactive !== 'false';
      const categories = await service.listCategories(includeInactive);
      return jsonSuccess({ categories }, requestId);
    }
    if (request.method === 'POST') {
      requireRole(auth, ['owner']);
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, createCategorySchema);
      const category = await service.createCategory(auth.user.id, body);
      return jsonSuccess({ category }, requestId, 201);
    }
    throw new MethodNotAllowedError(request.method);
  }

  const categoryMatch = path.match(/^\/api\/expense-categories\/([^/]+)$/);
  if (categoryMatch) {
    const categoryId = decodeURIComponent(categoryMatch[1]!);
    if (request.method === 'PATCH') {
      requireRole(auth, ['owner']);
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, updateCategorySchema);
      const category = await service.updateCategory(auth.user.id, categoryId, body);
      return jsonSuccess({ category }, requestId);
    }
    throw new MethodNotAllowedError(request.method);
  }

  // 2. Animals Register (/api/animals, /api/animals/:id)
  if (path === '/api/animals') {
    if (request.method === 'GET') {
      const q = parseQueryParams(url, listActiveQuerySchema);
      const includeInactive = q.includeInactive !== 'false';
      const animals = await service.listAnimals(includeInactive);
      return jsonSuccess({ animals }, requestId);
    }
    if (request.method === 'POST') {
      requireRole(auth, ['owner']);
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, createAnimalSchema);
      const animal = await service.createAnimal(auth.user.id, body);
      return jsonSuccess({ animal }, requestId, 201);
    }
    throw new MethodNotAllowedError(request.method);
  }

  const animalMatch = path.match(/^\/api\/animals\/([^/]+)$/);
  if (animalMatch) {
    const animalId = decodeURIComponent(animalMatch[1]!);
    if (request.method === 'PATCH') {
      requireRole(auth, ['owner']);
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, updateAnimalSchema);
      const animal = await service.updateAnimal(auth.user.id, animalId, body);
      return jsonSuccess({ animal }, requestId);
    }
    throw new MethodNotAllowedError(request.method);
  }

  // 3. Expense Summary, P&L & Excel CSV Export (/api/reports/expenses/*)
  if (path === '/api/reports/expenses/summary') {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    const q = parseQueryParams(url, summaryQuerySchema);
    const report = await service.getExpenseSummaryReport(q);
    return jsonSuccess(report, requestId);
  }

  if (path === '/api/reports/expenses/export') {
    if (request.method !== 'GET') {
      throw new MethodNotAllowedError(request.method);
    }
    requireRole(auth, ['owner']);
    const q = parseQueryParams(url, exportQuerySchema);
    const { filename, csv } = await service.exportExpenseCsv(q);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  }

  // 4. Dairy Expenses CRUD (/api/expenses, /api/expenses/:id)
  if (path === '/api/expenses') {
    if (request.method === 'GET') {
      const q = parseQueryParams(url, listExpensesQuerySchema);
      const expenses = await service.listExpenses({
        fromDate: q.from,
        toDate: q.to,
        groupType: q.groupType,
        categoryId: q.categoryId,
        paymentStatus: q.paymentStatus,
        supplier: q.supplier,
        animalId: q.animalId,
        search: q.search,
        limit: q.limit,
      });
      return jsonSuccess({ expenses }, requestId);
    }
    if (request.method === 'POST') {
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, createExpenseSchema);
      const expense = await service.createExpense(auth.user, body);
      return jsonSuccess({ expense }, requestId, 201);
    }
    throw new MethodNotAllowedError(request.method);
  }

  const expenseMatch = path.match(/^\/api\/expenses\/([^/]+)$/);
  if (expenseMatch) {
    const expenseId = decodeURIComponent(expenseMatch[1]!);
    if (request.method === 'GET') {
      const details = await service.getExpenseDetails(expenseId);
      return jsonSuccess(details, requestId);
    }
    if (request.method === 'PATCH') {
      requireRole(auth, ['owner']);
      await verifyMutationSecurity(request, auth, config);
      const body = await parseJsonBody(request, updateExpenseSchema);
      const expense = await service.updateExpense(auth.user.id, expenseId, body);
      return jsonSuccess({ expense }, requestId);
    }
    if (request.method === 'DELETE') {
      requireRole(auth, ['owner']);
      await verifyMutationSecurity(request, auth, config);
      await service.deleteExpense(auth.user.id, expenseId);
      return jsonSuccess({ deleted: true, id: expenseId }, requestId);
    }
    throw new MethodNotAllowedError(request.method);
  }

  throw new NotFoundError(`Route ${path} does not exist`);
}
