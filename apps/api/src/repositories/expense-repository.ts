import { ConflictError } from '../errors/api-error';

export type ExpenseGroupType = 'FEED' | 'MEDICINE' | 'OTHER';
export type ExpenseUnit = 'kg' | 'gram' | 'litre' | 'bag' | 'katta' | 'piece' | 'other';
export type ExpensePaymentMethod = 'cash';
export type ExpensePaymentStatus = 'paid' | 'unpaid';
export type AnimalScope = 'dairy' | 'single' | 'multiple';
export type ExpensePeriod = 'today' | 'week' | 'month' | 'custom';
export type ExpenseExportType =
  | 'daily'
  | 'monthly'
  | 'category'
  | 'feed'
  | 'medicine'
  | 'animal'
  | 'supplier'
  | 'pnl';

export interface ExpenseCategoryRecord {
  id: string;
  groupType: ExpenseGroupType;
  name: string;
  teluguName: string;
  isSystem: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface AnimalRecord {
  id: string;
  tagOrName: string;
  animalType: string;
  purchaseDate: string | null;
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface LinkedAnimalSummary {
  id: string;
  tagOrName: string;
  animalType: string;
}

export interface DairyExpenseRecord {
  id: string;
  categoryId: string;
  categoryName: string;
  categoryTeluguName: string;
  groupType: ExpenseGroupType;
  itemName: string;
  purchaseDate: string;
  quantityMilli: number;
  unit: ExpenseUnit;
  unitPricePaise: number;
  totalAmountPaise: number;
  paidAmountPaise: number;
  supplierName: string;
  paymentMethod: ExpensePaymentMethod;
  paymentStatus: ExpensePaymentStatus;
  animalScope: AnimalScope;
  animals: LinkedAnimalSummary[];
  doctorName: string;
  treatmentPurpose: string;
  followUpDate: string | null;
  isFinalized: boolean;
  notes: string;
  recordedByUserId: string;
  recordedByName: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExpenseAuditRecord {
  id: string;
  expenseId: string;
  actorUserId: string | null;
  actorName: string;
  action: 'CREATE' | 'UPDATE' | 'MARK_PAID' | 'FINALIZE' | 'UNFINALIZE' | 'DELETE';
  summary: string;
  previousSnapshotJson: string | null;
  newSnapshotJson: string | null;
  createdAt: string;
}

export interface ExpensePeriodBreakdown {
  fromDate: string;
  toDate: string;
  feedPaise: number;
  medicinePaise: number;
  otherPaise: number;
  totalExpensesPaise: number;
  paidExpensesPaise: number;
  outstandingSupplierPaise: number;
  expenseCount: number;
  unpaidCount: number;
}

export interface ProfitAndLossSummary {
  fromDate: string;
  toDate: string;
  billingMonthReference: string;
  milkSalesRevenuePaise: number;
  feedExpensesPaise: number;
  medicineExpensesPaise: number;
  otherExpensesPaise: number;
  totalRecordedExpensesPaise: number;
  operatingSurplusPaise: number;
  cashCollectedPaise: number;
  customerOutstandingPaise: number;
  customerAdvancePaise: number;
  expensesActuallyPaidPaise: number;
  supplierOutstandingPaise: number;
}

export interface CategoryExpenseSummary {
  categoryId: string;
  categoryName: string;
  categoryTeluguName: string;
  groupType: ExpenseGroupType;
  totalAmountPaise: number;
  paidAmountPaise: number;
  unpaidAmountPaise: number;
  entryCount: number;
}

export interface SupplierExpenseSummary {
  supplierName: string;
  totalAmountPaise: number;
  paidAmountPaise: number;
  outstandingPaise: number;
  entryCount: number;
}

export interface AnimalExpenseSummary {
  animalId: string;
  tagOrName: string;
  animalType: string;
  isActive: boolean;
  directAmountPaise: number;
  sharedAllocatedPaise: number;
  totalAllocatedPaise: number;
  entryCount: number;
}

export interface DailyExpenseSummary {
  date: string;
  feedPaise: number;
  medicinePaise: number;
  otherPaise: number;
  totalPaise: number;
  entryCount: number;
}

export interface ExpenseSummaryReport {
  todayDate: string;
  month: string;
  todaySummary: ExpensePeriodBreakdown;
  monthSummary: ExpensePeriodBreakdown;
  periodSummary: ExpensePeriodBreakdown;
  profitAndLoss: ProfitAndLossSummary;
  byCategory: CategoryExpenseSummary[];
  bySupplier: SupplierExpenseSummary[];
  byAnimal: AnimalExpenseSummary[];
  dailyTrend: DailyExpenseSummary[];
}

export function calculateExpenseTotalPaise(quantityMilli: number, unitPricePaise: number): number {
  const scaled = BigInt(quantityMilli) * BigInt(unitPricePaise) + 500n;
  return Number(scaled / 1000n);
}

interface CategoryRow {
  id: string;
  group_type: ExpenseGroupType;
  name: string;
  telugu_name: string;
  is_system: number;
  is_active: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface AnimalRow {
  id: string;
  tag_or_name: string;
  animal_type: string;
  purchase_date: string | null;
  is_active: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

interface ExpenseRow {
  id: string;
  category_id: string;
  category_name: string;
  category_telugu_name: string;
  group_type: ExpenseGroupType;
  item_name: string;
  purchase_date: string;
  quantity_milli: number;
  unit: ExpenseUnit;
  unit_price_paise: number;
  total_amount_paise: number;
  paid_amount_paise: number;
  supplier_name: string;
  payment_method: ExpensePaymentMethod;
  payment_status: ExpensePaymentStatus;
  animal_scope: AnimalScope;
  doctor_name: string;
  treatment_purpose: string;
  follow_up_date: string | null;
  is_finalized: number;
  notes: string;
  recorded_by_user_id: string;
  recorded_by_name: string | null;
  created_at: string;
  updated_at: string;
}

function mapCategory(row: CategoryRow): ExpenseCategoryRecord {
  return {
    id: row.id,
    groupType: row.group_type,
    name: row.name,
    teluguName: row.telugu_name,
    isSystem: row.is_system === 1,
    isActive: row.is_active === 1,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAnimal(row: AnimalRow): AnimalRecord {
  return {
    id: row.id,
    tagOrName: row.tag_or_name,
    animalType: row.animal_type,
    purchaseDate: row.purchase_date,
    isActive: row.is_active === 1,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ExpenseRepository {
  constructor(private readonly db: D1Database) {}

  async listCategories(includeInactive = true): Promise<ExpenseCategoryRecord[]> {
    const sql = includeInactive
      ? `SELECT id, group_type, name, telugu_name, is_system, is_active, sort_order, created_at, updated_at
         FROM expense_categories
         ORDER BY group_type ASC, sort_order ASC, name ASC`
      : `SELECT id, group_type, name, telugu_name, is_system, is_active, sort_order, created_at, updated_at
         FROM expense_categories
         WHERE is_active = 1
         ORDER BY group_type ASC, sort_order ASC, name ASC`;

    const { results } = await this.db.prepare(sql).all<CategoryRow>();
    return results.map(mapCategory);
  }

  async getCategoryById(id: string): Promise<ExpenseCategoryRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT id, group_type, name, telugu_name, is_system, is_active, sort_order, created_at, updated_at
         FROM expense_categories WHERE id = ?1 LIMIT 1`
      )
      .bind(id)
      .first<CategoryRow>();
    return row ? mapCategory(row) : null;
  }

  async findCategoryByGroupAndName(
    groupType: ExpenseGroupType,
    name: string
  ): Promise<ExpenseCategoryRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT id, group_type, name, telugu_name, is_system, is_active, sort_order, created_at, updated_at
         FROM expense_categories
         WHERE group_type = ?1 AND LOWER(name) = LOWER(?2)
         LIMIT 1`
      )
      .bind(groupType, name.trim())
      .first<CategoryRow>();
    return row ? mapCategory(row) : null;
  }

  async createCategory(input: {
    id: string;
    groupType: ExpenseGroupType;
    name: string;
    teluguName: string;
    sortOrder: number;
    actorUserId: string;
  }): Promise<ExpenseCategoryRecord> {
    const now = new Date().toISOString();
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO expense_categories (
             id, group_type, name, telugu_name, is_system, is_active, sort_order, created_by_user_id, created_at, updated_at
           )
           VALUES (?1, ?2, ?3, ?4, 0, 1, ?5, ?6, ?7, ?7)`
        )
        .bind(
          input.id,
          input.groupType,
          input.name,
          input.teluguName,
          input.sortOrder,
          input.actorUserId,
          now
        ),
      this.db
        .prepare(
          `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
           VALUES (?1, ?2, 'EXPENSE_CATEGORY_CREATE', 'expense_categories', ?3, ?4, ?5)`
        )
        .bind(
          crypto.randomUUID(),
          input.actorUserId,
          input.id,
          `Created ${input.groupType} expense category "${input.name}"`,
          now
        ),
    ]);

    return (await this.getCategoryById(input.id))!;
  }

  async updateCategory(
    id: string,
    input: {
      name?: string;
      teluguName?: string;
      isActive?: boolean;
      sortOrder?: number;
    },
    actorUserId: string
  ): Promise<ExpenseCategoryRecord> {
    const existing = await this.getCategoryById(id);
    if (!existing) {
      throw new ConflictError('Expense category does not exist');
    }
    const now = new Date().toISOString();
    const nextName = input.name ?? existing.name;
    const nextTelugu = input.teluguName ?? existing.teluguName;
    const nextActive = input.isActive ?? existing.isActive;
    const nextOrder = input.sortOrder ?? existing.sortOrder;

    await this.db.batch([
      this.db
        .prepare(
          `UPDATE expense_categories
           SET name = ?1, telugu_name = ?2, is_active = ?3, sort_order = ?4, updated_at = ?5
           WHERE id = ?6`
        )
        .bind(nextName, nextTelugu, nextActive ? 1 : 0, nextOrder, now, id),
      this.db
        .prepare(
          `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
           VALUES (?1, ?2, 'EXPENSE_CATEGORY_UPDATE', 'expense_categories', ?3, ?4, ?5)`
        )
        .bind(
          crypto.randomUUID(),
          actorUserId,
          id,
          `Updated ${existing.groupType} category "${nextName}" (${nextActive ? 'active' : 'inactive'})`,
          now
        ),
    ]);

    return (await this.getCategoryById(id))!;
  }

  async listAnimals(includeInactive = true): Promise<AnimalRecord[]> {
    const sql = includeInactive
      ? `SELECT id, tag_or_name, animal_type, purchase_date, is_active, notes, created_at, updated_at
         FROM animals
         ORDER BY is_active DESC, tag_or_name ASC`
      : `SELECT id, tag_or_name, animal_type, purchase_date, is_active, notes, created_at, updated_at
         FROM animals
         WHERE is_active = 1
         ORDER BY tag_or_name ASC`;

    const { results } = await this.db.prepare(sql).all<AnimalRow>();
    return results.map(mapAnimal);
  }

  async getAnimalById(id: string): Promise<AnimalRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT id, tag_or_name, animal_type, purchase_date, is_active, notes, created_at, updated_at
         FROM animals WHERE id = ?1 LIMIT 1`
      )
      .bind(id)
      .first<AnimalRow>();
    return row ? mapAnimal(row) : null;
  }

  async getAnimalByTagOrName(tagOrName: string): Promise<AnimalRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT id, tag_or_name, animal_type, purchase_date, is_active, notes, created_at, updated_at
         FROM animals WHERE LOWER(tag_or_name) = LOWER(?1) LIMIT 1`
      )
      .bind(tagOrName.trim())
      .first<AnimalRow>();
    return row ? mapAnimal(row) : null;
  }

  async getAnimalsByIds(ids: string[]): Promise<AnimalRecord[]> {
    if (ids.length === 0) {
      return [];
    }
    const placeholders = ids.map((_, idx) => `?${idx + 1}`).join(', ');
    const { results } = await this.db
      .prepare(
        `SELECT id, tag_or_name, animal_type, purchase_date, is_active, notes, created_at, updated_at
         FROM animals WHERE id IN (${placeholders})`
      )
      .bind(...ids)
      .all<AnimalRow>();
    return results.map(mapAnimal);
  }

  async createAnimal(input: {
    id: string;
    tagOrName: string;
    animalType: string;
    purchaseDate: string | null;
    notes: string;
    actorUserId: string;
  }): Promise<AnimalRecord> {
    const now = new Date().toISOString();
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO animals (
             id, tag_or_name, animal_type, purchase_date, is_active, notes, created_by_user_id, created_at, updated_at
           )
           VALUES (?1, ?2, ?3, ?4, 1, ?5, ?6, ?7, ?7)`
        )
        .bind(
          input.id,
          input.tagOrName,
          input.animalType,
          input.purchaseDate,
          input.notes,
          input.actorUserId,
          now
        ),
      this.db
        .prepare(
          `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
           VALUES (?1, ?2, 'ANIMAL_CREATE', 'animals', ?3, ?4, ?5)`
        )
        .bind(
          crypto.randomUUID(),
          input.actorUserId,
          input.id,
          `Added animal ${input.tagOrName} (${input.animalType})`,
          now
        ),
    ]);
    return (await this.getAnimalById(input.id))!;
  }

  async updateAnimal(
    id: string,
    input: {
      tagOrName?: string;
      animalType?: string;
      purchaseDate?: string | null;
      isActive?: boolean;
      notes?: string;
    },
    actorUserId: string
  ): Promise<AnimalRecord> {
    const existing = await this.getAnimalById(id);
    if (!existing) {
      throw new ConflictError('Animal does not exist');
    }
    const now = new Date().toISOString();
    const nextTag = input.tagOrName ?? existing.tagOrName;
    const nextType = input.animalType ?? existing.animalType;
    const nextPurchaseDate =
      input.purchaseDate === undefined ? existing.purchaseDate : input.purchaseDate;
    const nextActive = input.isActive ?? existing.isActive;
    const nextNotes = input.notes ?? existing.notes;

    await this.db.batch([
      this.db
        .prepare(
          `UPDATE animals
           SET tag_or_name = ?1, animal_type = ?2, purchase_date = ?3, is_active = ?4, notes = ?5, updated_at = ?6
           WHERE id = ?7`
        )
        .bind(nextTag, nextType, nextPurchaseDate, nextActive ? 1 : 0, nextNotes, now, id),
      this.db
        .prepare(
          `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
           VALUES (?1, ?2, 'ANIMAL_UPDATE', 'animals', ?3, ?4, ?5)`
        )
        .bind(
          crypto.randomUUID(),
          actorUserId,
          id,
          `Updated animal ${nextTag} (${nextActive ? 'active' : 'inactive'})`,
          now
        ),
    ]);

    return (await this.getAnimalById(id))!;
  }

  private async hydrateExpenses(rows: ExpenseRow[]): Promise<DairyExpenseRecord[]> {
    if (rows.length === 0) {
      return [];
    }
    const ids = rows.map((r) => r.id);
    const placeholders = ids.map((_, idx) => `?${idx + 1}`).join(', ');
    const { results: links } = await this.db
      .prepare(
        `SELECT ea.expense_id, a.id AS animal_id, a.tag_or_name, a.animal_type
         FROM expense_animals ea
         JOIN animals a ON a.id = ea.animal_id
         WHERE ea.expense_id IN (${placeholders})
         ORDER BY a.tag_or_name ASC`
      )
      .bind(...ids)
      .all<{
        expense_id: string;
        animal_id: string;
        tag_or_name: string;
        animal_type: string;
      }>();

    const animalMap = new Map<string, LinkedAnimalSummary[]>();
    for (const link of links) {
      const list = animalMap.get(link.expense_id) ?? [];
      list.push({
        id: link.animal_id,
        tagOrName: link.tag_or_name,
        animalType: link.animal_type,
      });
      animalMap.set(link.expense_id, list);
    }

    return rows.map((row) => ({
      id: row.id,
      categoryId: row.category_id,
      categoryName: row.category_name,
      categoryTeluguName: row.category_telugu_name,
      groupType: row.group_type,
      itemName: row.item_name,
      purchaseDate: row.purchase_date,
      quantityMilli: row.quantity_milli,
      unit: row.unit,
      unitPricePaise: row.unit_price_paise,
      totalAmountPaise: row.total_amount_paise,
      paidAmountPaise: row.paid_amount_paise,
      supplierName: row.supplier_name,
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      animalScope: row.animal_scope,
      animals: animalMap.get(row.id) ?? [],
      doctorName: row.doctor_name,
      treatmentPurpose: row.treatment_purpose,
      followUpDate: row.follow_up_date,
      isFinalized: row.is_finalized === 1,
      notes: row.notes,
      recordedByUserId: row.recorded_by_user_id,
      recordedByName: row.recorded_by_name ?? 'Staff',
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async getExpenseById(id: string): Promise<DairyExpenseRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT e.id, e.category_id, c.name AS category_name, c.telugu_name AS category_telugu_name,
                e.group_type, e.item_name, e.purchase_date, e.quantity_milli, e.unit,
                e.unit_price_paise, e.total_amount_paise, e.paid_amount_paise, e.supplier_name,
                e.payment_method, e.payment_status, e.animal_scope, e.doctor_name,
                e.treatment_purpose, e.follow_up_date, e.is_finalized, e.notes,
                e.recorded_by_user_id, u.full_name AS recorded_by_name,
                e.created_at, e.updated_at
         FROM dairy_expenses e
         JOIN expense_categories c ON c.id = e.category_id
         LEFT JOIN users u ON u.id = e.recorded_by_user_id
         WHERE e.id = ?1 AND e.is_deleted = 0
         LIMIT 1`
      )
      .bind(id)
      .first<ExpenseRow>();

    if (!row) {
      return null;
    }
    const hydrated = await this.hydrateExpenses([row]);
    return hydrated[0] ?? null;
  }

  async listExpenses(filters: {
    fromDate?: string;
    toDate?: string;
    groupType?: ExpenseGroupType;
    categoryId?: string;
    paymentStatus?: ExpensePaymentStatus;
    supplier?: string;
    animalId?: string;
    search?: string;
    limit?: number;
  }): Promise<DairyExpenseRecord[]> {
    const clauses: string[] = ['e.is_deleted = 0'];
    const bindings: (string | number)[] = [];
    let paramIndex = 1;

    if (filters.fromDate) {
      clauses.push(`e.purchase_date >= ?${paramIndex}`);
      bindings.push(filters.fromDate);
      paramIndex += 1;
    }
    if (filters.toDate) {
      clauses.push(`e.purchase_date <= ?${paramIndex}`);
      bindings.push(filters.toDate);
      paramIndex += 1;
    }
    if (filters.groupType) {
      clauses.push(`e.group_type = ?${paramIndex}`);
      bindings.push(filters.groupType);
      paramIndex += 1;
    }
    if (filters.categoryId) {
      clauses.push(`e.category_id = ?${paramIndex}`);
      bindings.push(filters.categoryId);
      paramIndex += 1;
    }
    if (filters.paymentStatus) {
      clauses.push(`e.payment_status = ?${paramIndex}`);
      bindings.push(filters.paymentStatus);
      paramIndex += 1;
    }
    if (filters.supplier) {
      clauses.push(`LOWER(e.supplier_name) = LOWER(?${paramIndex})`);
      bindings.push(filters.supplier.trim());
      paramIndex += 1;
    }
    if (filters.animalId) {
      clauses.push(
        `EXISTS (SELECT 1 FROM expense_animals ea WHERE ea.expense_id = e.id AND ea.animal_id = ?${paramIndex})`
      );
      bindings.push(filters.animalId);
      paramIndex += 1;
    }
    if (filters.search) {
      const like = `%${filters.search.trim().toLowerCase()}%`;
      clauses.push(
        `(LOWER(e.item_name) LIKE ?${paramIndex} OR LOWER(e.supplier_name) LIKE ?${paramIndex} OR LOWER(c.name) LIKE ?${paramIndex} OR LOWER(e.notes) LIKE ?${paramIndex})`
      );
      bindings.push(like);
      paramIndex += 1;
    }

    const limitVal = Math.max(1, Math.min(500, filters.limit ?? 200));
    const sql = `
      SELECT e.id, e.category_id, c.name AS category_name, c.telugu_name AS category_telugu_name,
             e.group_type, e.item_name, e.purchase_date, e.quantity_milli, e.unit,
             e.unit_price_paise, e.total_amount_paise, e.paid_amount_paise, e.supplier_name,
             e.payment_method, e.payment_status, e.animal_scope, e.doctor_name,
             e.treatment_purpose, e.follow_up_date, e.is_finalized, e.notes,
             e.recorded_by_user_id, u.full_name AS recorded_by_name,
             e.created_at, e.updated_at
      FROM dairy_expenses e
      JOIN expense_categories c ON c.id = e.category_id
      LEFT JOIN users u ON u.id = e.recorded_by_user_id
      WHERE ${clauses.join(' AND ')}
      ORDER BY e.purchase_date DESC, e.created_at DESC
      LIMIT ?${paramIndex}
    `;
    bindings.push(limitVal);

    const { results } = await this.db.prepare(sql).bind(...bindings).all<ExpenseRow>();
    return this.hydrateExpenses(results);
  }

  async createExpense(input: {
    id: string;
    categoryId: string;
    groupType: ExpenseGroupType;
    itemName: string;
    purchaseDate: string;
    quantityMilli: number;
    unit: ExpenseUnit;
    unitPricePaise: number;
    totalAmountPaise: number;
    paidAmountPaise: number;
    supplierName: string;
    paymentMethod: ExpensePaymentMethod;
    paymentStatus: ExpensePaymentStatus;
    animalScope: AnimalScope;
    animalIds: string[];
    doctorName: string;
    treatmentPurpose: string;
    followUpDate: string | null;
    notes: string;
    recordedByUserId: string;
    auditSummary: string;
    snapshotJson: string;
  }): Promise<DairyExpenseRecord> {
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [
      this.db
        .prepare(
          `INSERT INTO dairy_expenses (
             id, category_id, group_type, item_name, purchase_date, quantity_milli, unit,
             unit_price_paise, total_amount_paise, paid_amount_paise, supplier_name,
             payment_method, payment_status, animal_scope, doctor_name, treatment_purpose,
             follow_up_date, is_finalized, is_deleted, notes, recorded_by_user_id,
             updated_by_user_id, created_at, updated_at
           )
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, ?16, ?17, 0, 0, ?18, ?19, ?19, ?20, ?20)`
        )
        .bind(
          input.id,
          input.categoryId,
          input.groupType,
          input.itemName,
          input.purchaseDate,
          input.quantityMilli,
          input.unit,
          input.unitPricePaise,
          input.totalAmountPaise,
          input.paidAmountPaise,
          input.supplierName,
          input.paymentMethod,
          input.paymentStatus,
          input.animalScope,
          input.doctorName,
          input.treatmentPurpose,
          input.followUpDate,
          input.notes,
          input.recordedByUserId,
          now
        ),
    ];

    for (const animalId of input.animalIds) {
      statements.push(
        this.db
          .prepare(`INSERT INTO expense_animals (expense_id, animal_id) VALUES (?1, ?2)`)
          .bind(input.id, animalId)
      );
    }

    statements.push(
      this.db
        .prepare(
          `INSERT INTO expense_audit_logs (
             id, expense_id, actor_user_id, action, previous_snapshot_json, new_snapshot_json, summary, created_at
           )
           VALUES (?1, ?2, ?3, 'CREATE', NULL, ?4, ?5, ?6)`
        )
        .bind(
          crypto.randomUUID(),
          input.id,
          input.recordedByUserId,
          input.snapshotJson,
          input.auditSummary,
          now
        ),
      this.db
        .prepare(
          `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
           VALUES (?1, ?2, 'EXPENSE_CREATE', 'dairy_expenses', ?3, ?4, ?5)`
        )
        .bind(
          crypto.randomUUID(),
          input.recordedByUserId,
          input.id,
          input.auditSummary,
          now
        )
    );

    await this.db.batch(statements);
    return (await this.getExpenseById(input.id))!;
  }

  async updateExpense(
    id: string,
    input: {
      categoryId: string;
      groupType: ExpenseGroupType;
      itemName: string;
      purchaseDate: string;
      quantityMilli: number;
      unit: ExpenseUnit;
      unitPricePaise: number;
      totalAmountPaise: number;
      paidAmountPaise: number;
      supplierName: string;
      paymentMethod: ExpensePaymentMethod;
      paymentStatus: ExpensePaymentStatus;
      animalScope: AnimalScope;
      animalIds: string[];
      doctorName: string;
      treatmentPurpose: string;
      followUpDate: string | null;
      isFinalized: boolean;
      notes: string;
      actorUserId: string;
      auditAction: 'UPDATE' | 'MARK_PAID' | 'FINALIZE' | 'UNFINALIZE';
      previousSnapshotJson: string;
      newSnapshotJson: string;
      auditSummary: string;
    }
  ): Promise<DairyExpenseRecord> {
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = [
      this.db
        .prepare(
          `UPDATE dairy_expenses
           SET category_id = ?1, group_type = ?2, item_name = ?3, purchase_date = ?4,
               quantity_milli = ?5, unit = ?6, unit_price_paise = ?7, total_amount_paise = ?8,
               paid_amount_paise = ?9, supplier_name = ?10, payment_method = ?11,
               payment_status = ?12, animal_scope = ?13, doctor_name = ?14,
               treatment_purpose = ?15, follow_up_date = ?16, is_finalized = ?17,
               notes = ?18, updated_by_user_id = ?19, updated_at = ?20
           WHERE id = ?21 AND is_deleted = 0`
        )
        .bind(
          input.categoryId,
          input.groupType,
          input.itemName,
          input.purchaseDate,
          input.quantityMilli,
          input.unit,
          input.unitPricePaise,
          input.totalAmountPaise,
          input.paidAmountPaise,
          input.supplierName,
          input.paymentMethod,
          input.paymentStatus,
          input.animalScope,
          input.doctorName,
          input.treatmentPurpose,
          input.followUpDate,
          input.isFinalized ? 1 : 0,
          input.notes,
          input.actorUserId,
          now,
          id
        ),
      this.db.prepare(`DELETE FROM expense_animals WHERE expense_id = ?1`).bind(id),
    ];

    for (const animalId of input.animalIds) {
      statements.push(
        this.db
          .prepare(`INSERT INTO expense_animals (expense_id, animal_id) VALUES (?1, ?2)`)
          .bind(id, animalId)
      );
    }

    statements.push(
      this.db
        .prepare(
          `INSERT INTO expense_audit_logs (
             id, expense_id, actor_user_id, action, previous_snapshot_json, new_snapshot_json, summary, created_at
           )
           VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)`
        )
        .bind(
          crypto.randomUUID(),
          id,
          input.actorUserId,
          input.auditAction,
          input.previousSnapshotJson,
          input.newSnapshotJson,
          input.auditSummary,
          now
        ),
      this.db
        .prepare(
          `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
           VALUES (?1, ?2, ?3, 'dairy_expenses', ?4, ?5, ?6)`
        )
        .bind(
          crypto.randomUUID(),
          input.actorUserId,
          `EXPENSE_${input.auditAction}`,
          id,
          input.auditSummary,
          now
        )
    );

    await this.db.batch(statements);
    return (await this.getExpenseById(id))!;
  }

  async softDeleteExpense(
    id: string,
    actorUserId: string,
    previousSnapshotJson: string,
    summary: string
  ): Promise<void> {
    const now = new Date().toISOString();
    await this.db.batch([
      this.db
        .prepare(
          `UPDATE dairy_expenses
           SET is_deleted = 1, updated_by_user_id = ?1, updated_at = ?2
           WHERE id = ?3 AND is_deleted = 0`
        )
        .bind(actorUserId, now, id),
      this.db
        .prepare(
          `INSERT INTO expense_audit_logs (
             id, expense_id, actor_user_id, action, previous_snapshot_json, new_snapshot_json, summary, created_at
           )
           VALUES (?1, ?2, ?3, 'DELETE', ?4, NULL, ?5, ?6)`
        )
        .bind(crypto.randomUUID(), id, actorUserId, previousSnapshotJson, summary, now),
      this.db
        .prepare(
          `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
           VALUES (?1, ?2, 'EXPENSE_DELETE', 'dairy_expenses', ?3, ?4, ?5)`
        )
        .bind(crypto.randomUUID(), actorUserId, id, summary, now),
    ]);
  }

  async getExpenseAuditLogs(expenseId: string): Promise<ExpenseAuditRecord[]> {
    const { results } = await this.db
      .prepare(
        `SELECT l.id, l.expense_id, l.actor_user_id, u.full_name AS actor_name,
                l.action, l.previous_snapshot_json, l.new_snapshot_json, l.summary, l.created_at
         FROM expense_audit_logs l
         LEFT JOIN users u ON u.id = l.actor_user_id
         WHERE l.expense_id = ?1
         ORDER BY l.created_at DESC`
      )
      .bind(expenseId)
      .all<{
        id: string;
        expense_id: string;
        actor_user_id: string | null;
        actor_name: string | null;
        action: ExpenseAuditRecord['action'];
        previous_snapshot_json: string | null;
        new_snapshot_json: string | null;
        summary: string;
        created_at: string;
      }>();

    return results.map((r) => ({
      id: r.id,
      expenseId: r.expense_id,
      actorUserId: r.actor_user_id,
      actorName: r.actor_name ?? 'System',
      action: r.action,
      previousSnapshotJson: r.previous_snapshot_json,
      newSnapshotJson: r.new_snapshot_json,
      summary: r.summary,
      createdAt: r.created_at,
    }));
  }

  private async aggregatePeriod(fromDate: string, toDate: string): Promise<ExpensePeriodBreakdown> {
    const row = await this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN group_type = 'FEED' THEN total_amount_paise ELSE 0 END), 0) AS feed_paise,
           COALESCE(SUM(CASE WHEN group_type = 'MEDICINE' THEN total_amount_paise ELSE 0 END), 0) AS medicine_paise,
           COALESCE(SUM(CASE WHEN group_type = 'OTHER' THEN total_amount_paise ELSE 0 END), 0) AS other_paise,
           COALESCE(SUM(total_amount_paise), 0) AS total_expenses_paise,
           COALESCE(SUM(paid_amount_paise), 0) AS paid_expenses_paise,
           COALESCE(SUM(total_amount_paise - paid_amount_paise), 0) AS outstanding_supplier_paise,
           COUNT(*) AS expense_count,
           COALESCE(SUM(CASE WHEN payment_status = 'unpaid' THEN 1 ELSE 0 END), 0) AS unpaid_count
         FROM dairy_expenses
         WHERE is_deleted = 0 AND purchase_date >= ?1 AND purchase_date <= ?2`
      )
      .bind(fromDate, toDate)
      .first<{
        feed_paise: number;
        medicine_paise: number;
        other_paise: number;
        total_expenses_paise: number;
        paid_expenses_paise: number;
        outstanding_supplier_paise: number;
        expense_count: number;
        unpaid_count: number;
      }>();

    return {
      fromDate,
      toDate,
      feedPaise: Number(row?.feed_paise ?? 0),
      medicinePaise: Number(row?.medicine_paise ?? 0),
      otherPaise: Number(row?.other_paise ?? 0),
      totalExpensesPaise: Number(row?.total_expenses_paise ?? 0),
      paidExpensesPaise: Number(row?.paid_expenses_paise ?? 0),
      outstandingSupplierPaise: Number(row?.outstanding_supplier_paise ?? 0),
      expenseCount: Number(row?.expense_count ?? 0),
      unpaidCount: Number(row?.unpaid_count ?? 0),
    };
  }

  async getSummaryReport(params: {
    todayDate: string;
    month: string;
    fromDate: string;
    toDate: string;
  }): Promise<ExpenseSummaryReport> {
    const monthStart = `${params.month}-01`;
    const monthEnd = `${params.month}-31`;

    const [todaySummary, monthSummary, periodSummary] = await Promise.all([
      this.aggregatePeriod(params.todayDate, params.todayDate),
      this.aggregatePeriod(monthStart, monthEnd),
      this.aggregatePeriod(params.fromDate, params.toDate),
    ]);

    const milkSalesRow = await this.db
      .prepare(
        `SELECT COALESCE(SUM(amount_paise), 0) AS revenue_paise
         FROM deliveries
         WHERE status = 'delivered' AND delivery_date >= ?1 AND delivery_date <= ?2`
      )
      .bind(params.fromDate, params.toDate)
      .first<{ revenue_paise: number }>();

    const cashRow = await this.db
      .prepare(
        `SELECT COALESCE(SUM(amount_paise), 0) AS cash_paise
         FROM cash_payments
         WHERE payment_date >= ?1 AND payment_date <= ?2`
      )
      .bind(params.fromDate, params.toDate)
      .first<{ cash_paise: number }>();

    const billsMonth = params.toDate.slice(0, 7);
    const billSummaryRow = await this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN balance_due_paise > 0 THEN balance_due_paise ELSE 0 END), 0) AS customer_outstanding_paise,
           COALESCE(SUM(CASE WHEN balance_due_paise < 0 THEN ABS(balance_due_paise) ELSE 0 END), 0) AS customer_advance_paise
         FROM monthly_bills
         WHERE billing_month = ?1`
      )
      .bind(billsMonth)
      .first<{
        customer_outstanding_paise: number;
        customer_advance_paise: number;
      }>();

    const milkSalesRevenuePaise = Number(milkSalesRow?.revenue_paise ?? 0);
    const operatingSurplusPaise =
      milkSalesRevenuePaise -
      periodSummary.feedPaise -
      periodSummary.medicinePaise -
      periodSummary.otherPaise;

    const { results: catRows } = await this.db
      .prepare(
        `SELECT
           c.id AS category_id,
           c.name AS category_name,
           c.telugu_name AS category_telugu_name,
           e.group_type,
           COALESCE(SUM(e.total_amount_paise), 0) AS total_amount_paise,
           COALESCE(SUM(e.paid_amount_paise), 0) AS paid_amount_paise,
           COALESCE(SUM(e.total_amount_paise - e.paid_amount_paise), 0) AS unpaid_amount_paise,
           COUNT(*) AS entry_count
         FROM dairy_expenses e
         JOIN expense_categories c ON c.id = e.category_id
         WHERE e.is_deleted = 0 AND e.purchase_date >= ?1 AND e.purchase_date <= ?2
         GROUP BY c.id, c.name, c.telugu_name, e.group_type
         ORDER BY total_amount_paise DESC, c.name ASC`
      )
      .bind(params.fromDate, params.toDate)
      .all<{
        category_id: string;
        category_name: string;
        category_telugu_name: string;
        group_type: ExpenseGroupType;
        total_amount_paise: number;
        paid_amount_paise: number;
        unpaid_amount_paise: number;
        entry_count: number;
      }>();

    const { results: supplierRows } = await this.db
      .prepare(
        `SELECT
           CASE WHEN TRIM(supplier_name) = '' THEN 'Unspecified Supplier' ELSE TRIM(supplier_name) END AS supplier_label,
           COALESCE(SUM(total_amount_paise), 0) AS total_amount_paise,
           COALESCE(SUM(paid_amount_paise), 0) AS paid_amount_paise,
           COALESCE(SUM(total_amount_paise - paid_amount_paise), 0) AS outstanding_paise,
           COUNT(*) AS entry_count
         FROM dairy_expenses
         WHERE is_deleted = 0 AND purchase_date >= ?1 AND purchase_date <= ?2
         GROUP BY supplier_label
         ORDER BY total_amount_paise DESC, supplier_label ASC`
      )
      .bind(params.fromDate, params.toDate)
      .all<{
        supplier_label: string;
        total_amount_paise: number;
        paid_amount_paise: number;
        outstanding_paise: number;
        entry_count: number;
      }>();

    const { results: animalRows } = await this.db
      .prepare(
        `WITH link_counts AS (
           SELECT expense_id, COUNT(*) AS animal_count
           FROM expense_animals
           GROUP BY expense_id
         )
         SELECT
           a.id AS animal_id,
           a.tag_or_name,
           a.animal_type,
           a.is_active,
           COALESCE(SUM(CASE WHEN lc.animal_count = 1 THEN e.total_amount_paise ELSE 0 END), 0) AS direct_amount_paise,
           COALESCE(SUM(CASE WHEN lc.animal_count > 1 THEN CAST(ROUND(CAST(e.total_amount_paise AS REAL) / lc.animal_count) AS INTEGER) ELSE 0 END), 0) AS shared_allocated_paise,
           COUNT(*) AS entry_count
         FROM expense_animals ea
         JOIN animals a ON a.id = ea.animal_id
         JOIN dairy_expenses e ON e.id = ea.expense_id
         JOIN link_counts lc ON lc.expense_id = ea.expense_id
         WHERE e.is_deleted = 0 AND e.purchase_date >= ?1 AND e.purchase_date <= ?2
         GROUP BY a.id, a.tag_or_name, a.animal_type, a.is_active
         ORDER BY (direct_amount_paise + shared_allocated_paise) DESC, a.tag_or_name ASC`
      )
      .bind(params.fromDate, params.toDate)
      .all<{
        animal_id: string;
        tag_or_name: string;
        animal_type: string;
        is_active: number;
        direct_amount_paise: number;
        shared_allocated_paise: number;
        entry_count: number;
      }>();

    const { results: dailyRows } = await this.db
      .prepare(
        `SELECT
           purchase_date AS date,
           COALESCE(SUM(CASE WHEN group_type = 'FEED' THEN total_amount_paise ELSE 0 END), 0) AS feed_paise,
           COALESCE(SUM(CASE WHEN group_type = 'MEDICINE' THEN total_amount_paise ELSE 0 END), 0) AS medicine_paise,
           COALESCE(SUM(CASE WHEN group_type = 'OTHER' THEN total_amount_paise ELSE 0 END), 0) AS other_paise,
           COALESCE(SUM(total_amount_paise), 0) AS total_paise,
           COUNT(*) AS entry_count
         FROM dairy_expenses
         WHERE is_deleted = 0 AND purchase_date >= ?1 AND purchase_date <= ?2
         GROUP BY purchase_date
         ORDER BY purchase_date DESC`
      )
      .bind(params.fromDate, params.toDate)
      .all<{
        date: string;
        feed_paise: number;
        medicine_paise: number;
        other_paise: number;
        total_paise: number;
        entry_count: number;
      }>();

    return {
      todayDate: params.todayDate,
      month: params.month,
      todaySummary,
      monthSummary,
      periodSummary,
      profitAndLoss: {
        fromDate: params.fromDate,
        toDate: params.toDate,
        billingMonthReference: billsMonth,
        milkSalesRevenuePaise,
        feedExpensesPaise: periodSummary.feedPaise,
        medicineExpensesPaise: periodSummary.medicinePaise,
        otherExpensesPaise: periodSummary.otherPaise,
        totalRecordedExpensesPaise: periodSummary.totalExpensesPaise,
        operatingSurplusPaise,
        cashCollectedPaise: Number(cashRow?.cash_paise ?? 0),
        customerOutstandingPaise: Number(billSummaryRow?.customer_outstanding_paise ?? 0),
        customerAdvancePaise: Number(billSummaryRow?.customer_advance_paise ?? 0),
        expensesActuallyPaidPaise: periodSummary.paidExpensesPaise,
        supplierOutstandingPaise: periodSummary.outstandingSupplierPaise,
      },
      byCategory: catRows.map((c) => ({
        categoryId: c.category_id,
        categoryName: c.category_name,
        categoryTeluguName: c.category_telugu_name,
        groupType: c.group_type,
        totalAmountPaise: Number(c.total_amount_paise),
        paidAmountPaise: Number(c.paid_amount_paise),
        unpaidAmountPaise: Number(c.unpaid_amount_paise),
        entryCount: Number(c.entry_count),
      })),
      bySupplier: supplierRows.map((s) => ({
        supplierName: s.supplier_label,
        totalAmountPaise: Number(s.total_amount_paise),
        paidAmountPaise: Number(s.paid_amount_paise),
        outstandingPaise: Number(s.outstanding_paise),
        entryCount: Number(s.entry_count),
      })),
      byAnimal: animalRows.map((a) => ({
        animalId: a.animal_id,
        tagOrName: a.tag_or_name,
        animalType: a.animal_type,
        isActive: a.is_active === 1,
        directAmountPaise: Number(a.direct_amount_paise),
        sharedAllocatedPaise: Number(a.shared_allocated_paise),
        totalAllocatedPaise: Number(a.direct_amount_paise) + Number(a.shared_allocated_paise),
        entryCount: Number(a.entry_count),
      })),
      dailyTrend: dailyRows.map((d) => ({
        date: d.date,
        feedPaise: Number(d.feed_paise),
        medicinePaise: Number(d.medicine_paise),
        otherPaise: Number(d.other_paise),
        totalPaise: Number(d.total_paise),
        entryCount: Number(d.entry_count),
      })),
    };
  }
}
