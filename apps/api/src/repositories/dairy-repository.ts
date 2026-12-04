import { ConflictError, NotFoundError } from '../errors/api-error';
import { getKolkataDateString, getPreviousMonthString } from '../utils/date';

export type DeliverySession = 'morning' | 'evening';
export type DeliveryStatus = 'pending' | 'delivered' | 'skipped';
export type BillStatus = 'open' | 'finalized' | 'paid';

export interface DairySettings {
  dairyName: string;
  defaultRatePaise: number;
  contactPhone: string;
  billFooterNote: string;
  managerCanRecordExpenses: boolean;
  updatedAt: string;
}

export interface CustomerRecord {
  id: string;
  fullName: string;
  phone: string;
  address: string;
  routeOrder: number;
  morningMl: number;
  eveningMl: number;
  ratePerLiterPaise: number;
  isActive: boolean;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerRateHistoryRecord {
  id: string;
  customerId: string;
  ratePerLiterPaise: number;
  effectiveFrom: string;
  createdByUserId: string | null;
  createdAt: string;
}

export interface SessionDeliveryItem {
  customerId: string;
  customerName: string;
  phone: string;
  address: string;
  routeOrder: number;
  defaultQuantityMl: number;
  customerRatePaise: number;
  deliveryId: string | null;
  quantityMl: number | null;
  ratePerLiterPaise: number;
  amountPaise: number | null;
  status: DeliveryStatus | null;
  notes: string;
  updatedAt: string | null;
}

export interface CustomerDeliveryHistoryRecord {
  id: string;
  deliveryDate: string;
  session: DeliverySession;
  quantityMl: number;
  ratePerLiterPaise: number;
  amountPaise: number;
  status: DeliveryStatus;
  notes: string;
  updatedAt: string;
}

export interface MonthlyBillRecord {
  id: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  billingMonth: string;
  morningMl: number;
  eveningMl: number;
  totalMl: number;
  milkAmountPaise: number;
  previousDuePaise: number;
  totalDuePaise: number;
  cashPaidPaise: number;
  balanceDuePaise: number;
  status: BillStatus;
  finalizedAt: string | null;
  updatedAt: string;
}

export interface CashPaymentRecord {
  id: string;
  customerId: string;
  customerName: string;
  monthlyBillId: string | null;
  billingMonth: string;
  amountPaise: number;
  paymentDate: string;
  collectedByName: string;
  notes: string;
  createdAt: string;
}

export interface SummaryReportData {
  date: string;
  month: string;
  activeCustomers: number;
  todayMorning: {
    litersMl: number;
    amountPaise: number;
    recordedCount: number;
    deliveredCount: number;
    skippedCount: number;
    pendingCount: number;
  };
  todayEvening: {
    litersMl: number;
    amountPaise: number;
    recordedCount: number;
    deliveredCount: number;
    skippedCount: number;
    pendingCount: number;
  };
  monthly: {
    totalMl: number;
    milkAmountPaise: number;
    cashCollectedPaise: number;
    outstandingBalancePaise: number;
  };
}

export interface BulkDeliveryResult {
  date: string;
  session: DeliverySession;
  totalCount: number;
  deliveredCount: number;
  skippedCount: number;
  pendingCount: number;
  totalDeliveredMl: number;
  totalAmountPaise: number;
}

export function calculateAmountPaise(quantityMl: number, ratePerLiterPaise: number): number {
  const scaled = BigInt(quantityMl) * BigInt(ratePerLiterPaise) + 500n;
  return Number(scaled / 1000n);
}

interface CustomerRow {
  id: string;
  full_name: string;
  phone: string;
  address: string;
  route_order: number;
  morning_ml: number;
  evening_ml: number;
  rate_per_liter_paise: number;
  is_active: number;
  notes: string;
  created_at: string;
  updated_at: string;
}

function mapCustomer(row: CustomerRow): CustomerRecord {
  return {
    id: row.id,
    fullName: row.full_name,
    phone: row.phone,
    address: row.address,
    routeOrder: row.route_order,
    morningMl: row.morning_ml,
    eveningMl: row.evening_ml,
    ratePerLiterPaise: row.rate_per_liter_paise,
    isActive: row.is_active === 1,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class DairyRepository {
  constructor(private readonly db: D1Database) {}

  async getSettings(): Promise<DairySettings> {
    const row = await this.db
      .prepare(
        `SELECT dairy_name, default_rate_paise, contact_phone, bill_footer_note,
                COALESCE(manager_can_record_expenses, 0) AS manager_can_record_expenses,
                updated_at
         FROM dairy_settings WHERE id = 1 LIMIT 1`
      )
      .first<{
        dairy_name: string;
        default_rate_paise: number;
        contact_phone: string;
        bill_footer_note: string;
        manager_can_record_expenses: number;
        updated_at: string;
      }>();

    if (!row) {
      return {
        dairyName: 'My Dairy',
        defaultRatePaise: 6000,
        contactPhone: '',
        billFooterNote: 'Cash payment due by 5th of next month. Thank you!',
        managerCanRecordExpenses: false,
        updatedAt: new Date().toISOString(),
      };
    }

    return {
      dairyName: row.dairy_name,
      defaultRatePaise: row.default_rate_paise,
      contactPhone: row.contact_phone,
      billFooterNote: row.bill_footer_note,
      managerCanRecordExpenses: row.manager_can_record_expenses === 1,
      updatedAt: row.updated_at,
    };
  }

  async updateSettings(input: {
    dairyName?: string;
    defaultRatePaise?: number;
    contactPhone?: string;
    billFooterNote?: string;
    managerCanRecordExpenses?: boolean;
  }): Promise<DairySettings> {
    const current = await this.getSettings();
    const now = new Date().toISOString();
    const next: DairySettings = {
      dairyName: input.dairyName ?? current.dairyName,
      defaultRatePaise: input.defaultRatePaise ?? current.defaultRatePaise,
      contactPhone: input.contactPhone ?? current.contactPhone,
      billFooterNote: input.billFooterNote ?? current.billFooterNote,
      managerCanRecordExpenses:
        input.managerCanRecordExpenses ?? current.managerCanRecordExpenses,
      updatedAt: now,
    };

    await this.db
      .prepare(
        `INSERT INTO dairy_settings (
           id, dairy_name, default_rate_paise, contact_phone, bill_footer_note,
           manager_can_record_expenses, updated_at
         )
         VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6)
         ON CONFLICT(id) DO UPDATE SET
           dairy_name = excluded.dairy_name,
           default_rate_paise = excluded.default_rate_paise,
           contact_phone = excluded.contact_phone,
           bill_footer_note = excluded.bill_footer_note,
           manager_can_record_expenses = excluded.manager_can_record_expenses,
           updated_at = excluded.updated_at`
      )
      .bind(
        next.dairyName,
        next.defaultRatePaise,
        next.contactPhone,
        next.billFooterNote,
        next.managerCanRecordExpenses ? 1 : 0,
        now
      )
      .run();

    return next;
  }

  async listCustomers(includeInactive = true): Promise<CustomerRecord[]> {
    const sql = includeInactive
      ? `SELECT id, full_name, phone, address, route_order, morning_ml, evening_ml, rate_per_liter_paise, is_active, notes, created_at, updated_at
         FROM customers ORDER BY is_active DESC, route_order ASC, full_name ASC`
      : `SELECT id, full_name, phone, address, route_order, morning_ml, evening_ml, rate_per_liter_paise, is_active, notes, created_at, updated_at
         FROM customers WHERE is_active = 1 ORDER BY route_order ASC, full_name ASC`;

    const { results } = await this.db.prepare(sql).all<CustomerRow>();
    return results.map(mapCustomer);
  }

  async getCustomerById(id: string): Promise<CustomerRecord | null> {
    const row = await this.db
      .prepare(
        `SELECT id, full_name, phone, address, route_order, morning_ml, evening_ml, rate_per_liter_paise, is_active, notes, created_at, updated_at
         FROM customers WHERE id = ?1 LIMIT 1`
      )
      .bind(id)
      .first<CustomerRow>();
    return row ? mapCustomer(row) : null;
  }

  async createCustomer(input: {
    id: string;
    fullName: string;
    phone: string;
    address: string;
    routeOrder: number;
    morningMl: number;
    eveningMl: number;
    ratePerLiterPaise: number;
    notes: string;
    createdByUserId: string;
  }): Promise<CustomerRecord> {
    const now = new Date().toISOString();
    await this.db.batch([
      this.db
        .prepare(
          `INSERT INTO customers (
            id, full_name, phone, address, route_order, morning_ml, evening_ml,
            rate_per_liter_paise, is_active, notes, created_at, updated_at
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 1, ?9, ?10, ?10)`
        )
        .bind(
          input.id,
          input.fullName,
          input.phone,
          input.address,
          input.routeOrder,
          input.morningMl,
          input.eveningMl,
          input.ratePerLiterPaise,
          input.notes,
          now
        ),
      this.db
        .prepare(
          `INSERT INTO customer_rate_history (
            id, customer_id, rate_per_liter_paise, effective_from, created_by_user_id, created_at
          ) VALUES (?1, ?2, ?3, '1970-01-01', ?4, ?5)`
        )
        .bind(
          crypto.randomUUID(),
          input.id,
          input.ratePerLiterPaise,
          input.createdByUserId,
          now
        ),
    ]);

    return {
      id: input.id,
      fullName: input.fullName,
      phone: input.phone,
      address: input.address,
      routeOrder: input.routeOrder,
      morningMl: input.morningMl,
      eveningMl: input.eveningMl,
      ratePerLiterPaise: input.ratePerLiterPaise,
      notes: input.notes,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    };
  }

  async updateCustomer(
    id: string,
    updates: Partial<{
      fullName: string;
      phone: string;
      address: string;
      routeOrder: number;
      morningMl: number;
      eveningMl: number;
      ratePerLiterPaise: number;
      effectiveFrom: string;
      isActive: boolean;
      notes: string;
    }>,
    actorUserId: string
  ): Promise<{ customer: CustomerRecord; rateChanged: boolean; previousRatePaise: number }> {
    const existing = await this.getCustomerById(id);
    if (!existing) {
      throw new NotFoundError('Customer not found');
    }

    const now = new Date().toISOString();
    const rateChanged =
      updates.ratePerLiterPaise !== undefined &&
      updates.ratePerLiterPaise !== existing.ratePerLiterPaise;

    const next: CustomerRecord = {
      ...existing,
      fullName: updates.fullName ?? existing.fullName,
      phone: updates.phone ?? existing.phone,
      address: updates.address ?? existing.address,
      routeOrder: updates.routeOrder ?? existing.routeOrder,
      morningMl: updates.morningMl ?? existing.morningMl,
      eveningMl: updates.eveningMl ?? existing.eveningMl,
      ratePerLiterPaise: updates.ratePerLiterPaise ?? existing.ratePerLiterPaise,
      isActive: updates.isActive ?? existing.isActive,
      notes: updates.notes ?? existing.notes,
      updatedAt: now,
    };

    const statements: D1PreparedStatement[] = [
      this.db
        .prepare(
          `UPDATE customers
           SET full_name = ?1, phone = ?2, address = ?3, route_order = ?4,
               morning_ml = ?5, evening_ml = ?6, rate_per_liter_paise = ?7,
               is_active = ?8, notes = ?9, updated_at = ?10
           WHERE id = ?11`
        )
        .bind(
          next.fullName,
          next.phone,
          next.address,
          next.routeOrder,
          next.morningMl,
          next.eveningMl,
          next.ratePerLiterPaise,
          next.isActive ? 1 : 0,
          next.notes,
          now,
          id
        ),
    ];

    if (rateChanged && updates.ratePerLiterPaise !== undefined) {
      const effectiveFrom = updates.effectiveFrom ?? getKolkataDateString();
      statements.push(
        this.db
          .prepare(
            `INSERT INTO customer_rate_history (
              id, customer_id, rate_per_liter_paise, effective_from, created_by_user_id, created_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6)`
          )
          .bind(
            crypto.randomUUID(),
            id,
            updates.ratePerLiterPaise,
            effectiveFrom,
            actorUserId,
            now
          )
      );
    }

    await this.db.batch(statements);
    return {
      customer: next,
      rateChanged,
      previousRatePaise: existing.ratePerLiterPaise,
    };
  }

  async getRateHistory(customerId: string): Promise<CustomerRateHistoryRecord[]> {
    const { results } = await this.db
      .prepare(
        `SELECT id, customer_id, rate_per_liter_paise, effective_from, created_by_user_id, created_at
         FROM customer_rate_history
         WHERE customer_id = ?1
         ORDER BY effective_from DESC, created_at DESC`
      )
      .bind(customerId)
      .all<{
        id: string;
        customer_id: string;
        rate_per_liter_paise: number;
        effective_from: string;
        created_by_user_id: string | null;
        created_at: string;
      }>();

    return results.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      ratePerLiterPaise: row.rate_per_liter_paise,
      effectiveFrom: row.effective_from,
      createdByUserId: row.created_by_user_id,
      createdAt: row.created_at,
    }));
  }

  async getCustomerDeliveries(
    customerId: string,
    month?: string
  ): Promise<CustomerDeliveryHistoryRecord[]> {
    const sql = month
      ? `SELECT id, delivery_date, session, quantity_ml, rate_per_liter_paise, amount_paise, status, notes, updated_at
         FROM deliveries
         WHERE customer_id = ?1 AND delivery_date LIKE ?2
         ORDER BY delivery_date DESC, CASE session WHEN 'evening' THEN 0 ELSE 1 END
         LIMIT 90`
      : `SELECT id, delivery_date, session, quantity_ml, rate_per_liter_paise, amount_paise, status, notes, updated_at
         FROM deliveries
         WHERE customer_id = ?1
         ORDER BY delivery_date DESC, CASE session WHEN 'evening' THEN 0 ELSE 1 END
         LIMIT 60`;

    const stmt = this.db.prepare(sql);
    const bound = month ? stmt.bind(customerId, `${month}-%`) : stmt.bind(customerId);
    const { results } = await bound.all<{
      id: string;
      delivery_date: string;
      session: DeliverySession;
      quantity_ml: number;
      rate_per_liter_paise: number;
      amount_paise: number;
      status: DeliveryStatus;
      notes: string;
      updated_at: string;
    }>();

    return results.map((row) => ({
      id: row.id,
      deliveryDate: row.delivery_date,
      session: row.session,
      quantityMl: row.quantity_ml,
      ratePerLiterPaise: row.rate_per_liter_paise,
      amountPaise: row.amount_paise,
      status: row.status,
      notes: row.notes,
      updatedAt: row.updated_at,
    }));
  }

  async getEffectiveRateForDate(
    customerId: string,
    deliveryDate: string,
    fallbackRatePaise: number
  ): Promise<number> {
    const row = await this.db
      .prepare(
        `SELECT rate_per_liter_paise
         FROM customer_rate_history
         WHERE customer_id = ?1 AND effective_from <= ?2
         ORDER BY effective_from DESC, created_at DESC
         LIMIT 1`
      )
      .bind(customerId, deliveryDate)
      .first<{ rate_per_liter_paise: number }>();

    return row?.rate_per_liter_paise ?? fallbackRatePaise;
  }

  async isBillingMonthLockedForCustomer(customerId: string, billingMonth: string): Promise<boolean> {
    const row = await this.db
      .prepare(
        `SELECT status FROM monthly_bills
         WHERE customer_id = ?1 AND billing_month = ?2 AND status IN ('finalized', 'paid')
         LIMIT 1`
      )
      .bind(customerId, billingMonth)
      .first<{ status: BillStatus }>();
    return Boolean(row);
  }

  async getSessionDeliveries(
    deliveryDate: string,
    session: DeliverySession
  ): Promise<SessionDeliveryItem[]> {
    const defaultCol = session === 'morning' ? 'c.morning_ml' : 'c.evening_ml';
    const { results } = await this.db
      .prepare(
        `SELECT
           c.id AS customer_id,
           c.full_name AS customer_name,
           c.phone,
           c.address,
           c.route_order,
           ${defaultCol} AS default_quantity_ml,
           COALESCE(
             (SELECT h.rate_per_liter_paise
              FROM customer_rate_history h
              WHERE h.customer_id = c.id AND h.effective_from <= ?1
              ORDER BY h.effective_from DESC, h.created_at DESC
              LIMIT 1),
             c.rate_per_liter_paise
           ) AS customer_rate_paise,
           d.id AS delivery_id,
           d.quantity_ml,
           COALESCE(
             d.rate_per_liter_paise,
             (SELECT h.rate_per_liter_paise
              FROM customer_rate_history h
              WHERE h.customer_id = c.id AND h.effective_from <= ?1
              ORDER BY h.effective_from DESC, h.created_at DESC
              LIMIT 1),
             c.rate_per_liter_paise
           ) AS rate_per_liter_paise,
           d.amount_paise,
           d.status,
           COALESCE(d.notes, '') AS notes,
           d.updated_at
         FROM customers c
         LEFT JOIN deliveries d
           ON d.customer_id = c.id
          AND d.delivery_date = ?1
          AND d.session = ?2
         WHERE c.is_active = 1 OR d.id IS NOT NULL
         ORDER BY c.route_order ASC, c.full_name ASC`
      )
      .bind(deliveryDate, session)
      .all<{
        customer_id: string;
        customer_name: string;
        phone: string;
        address: string;
        route_order: number;
        default_quantity_ml: number;
        customer_rate_paise: number;
        delivery_id: string | null;
        quantity_ml: number | null;
        rate_per_liter_paise: number;
        amount_paise: number | null;
        status: DeliveryStatus | null;
        notes: string;
        updated_at: string | null;
      }>();

    return results.map((row) => ({
      customerId: row.customer_id,
      customerName: row.customer_name,
      phone: row.phone,
      address: row.address,
      routeOrder: row.route_order,
      defaultQuantityMl: row.default_quantity_ml,
      customerRatePaise: row.customer_rate_paise,
      deliveryId: row.delivery_id,
      quantityMl: row.quantity_ml,
      ratePerLiterPaise: row.rate_per_liter_paise,
      amountPaise: row.amount_paise,
      status: row.status,
      notes: row.notes,
      updatedAt: row.updated_at,
    }));
  }

  async upsertDelivery(input: {
    customerId: string;
    deliveryDate: string;
    session: DeliverySession;
    quantityMl: number;
    ratePerLiterPaise: number;
    amountPaise: number;
    status: DeliveryStatus;
    recordedByUserId: string;
    notes: string;
  }): Promise<{ id: string }> {
    const newId = crypto.randomUUID();
    const now = new Date().toISOString();

    const row = await this.db
      .prepare(
        `INSERT INTO deliveries (
          id, customer_id, delivery_date, session, quantity_ml, rate_per_liter_paise,
          amount_paise, status, recorded_by_user_id, notes, created_at, updated_at
        ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)
        ON CONFLICT(customer_id, delivery_date, session) DO UPDATE SET
          quantity_ml = excluded.quantity_ml,
          rate_per_liter_paise = excluded.rate_per_liter_paise,
          amount_paise = excluded.amount_paise,
          status = excluded.status,
          recorded_by_user_id = excluded.recorded_by_user_id,
          notes = excluded.notes,
          updated_at = excluded.updated_at
        RETURNING id`
      )
      .bind(
        newId,
        input.customerId,
        input.deliveryDate,
        input.session,
        input.quantityMl,
        input.ratePerLiterPaise,
        input.amountPaise,
        input.status,
        input.recordedByUserId,
        input.notes,
        now
      )
      .first<{ id: string }>();

    return { id: row?.id ?? newId };
  }

  async bulkInsertUnrecordedDefaults(
    deliveryDate: string,
    session: DeliverySession,
    recordedByUserId: string
  ): Promise<number> {
    const billingMonth = deliveryDate.slice(0, 7);
    const items = await this.getSessionDeliveries(deliveryDate, session);
    const pending = items.filter(
      (item) => item.deliveryId === null && item.defaultQuantityMl > 0
    );

    if (pending.length === 0) {
      return 0;
    }

    const { results: lockedBills } = await this.db
      .prepare(
        `SELECT customer_id FROM monthly_bills
         WHERE billing_month = ?1 AND status IN ('finalized', 'paid')`
      )
      .bind(billingMonth)
      .all<{ customer_id: string }>();

    const lockedSet = new Set(lockedBills.map((b) => b.customer_id));
    const eligible = pending.filter((item) => !lockedSet.has(item.customerId));

    if (eligible.length === 0) {
      return 0;
    }

    const now = new Date().toISOString();
    const statements = eligible.map((item) => {
      const amountPaise = calculateAmountPaise(item.defaultQuantityMl, item.customerRatePaise);
      return this.db
        .prepare(
          `INSERT INTO deliveries (
            id, customer_id, delivery_date, session, quantity_ml, rate_per_liter_paise,
            amount_paise, status, recorded_by_user_id, notes, created_at, updated_at
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'delivered', ?8, '', ?9, ?9)
          ON CONFLICT(customer_id, delivery_date, session) DO NOTHING`
        )
        .bind(
          crypto.randomUUID(),
          item.customerId,
          deliveryDate,
          session,
          item.defaultQuantityMl,
          item.customerRatePaise,
          amountPaise,
          recordedByUserId,
          now
        );
    });

    await this.db.batch(statements);
    return eligible.length;
  }

  async bulkSaveDeliveries(input: {
    deliveryDate: string;
    session: DeliverySession;
    recordedByUserId: string;
    items: Array<{
      customerId: string;
      quantityMl: number;
      ratePerLiterPaise: number;
      amountPaise: number;
      status: DeliveryStatus;
      notes: string;
    }>;
    auditSummary: string;
  }): Promise<void> {
    const now = new Date().toISOString();
    const statements: D1PreparedStatement[] = input.items.map((item) =>
      this.db
        .prepare(
          `INSERT INTO deliveries (
            id, customer_id, delivery_date, session, quantity_ml, rate_per_liter_paise,
            amount_paise, status, recorded_by_user_id, notes, created_at, updated_at
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?11)
          ON CONFLICT(customer_id, delivery_date, session) DO UPDATE SET
            quantity_ml = excluded.quantity_ml,
            rate_per_liter_paise = excluded.rate_per_liter_paise,
            amount_paise = excluded.amount_paise,
            status = excluded.status,
            recorded_by_user_id = excluded.recorded_by_user_id,
            notes = excluded.notes,
            updated_at = excluded.updated_at`
        )
        .bind(
          crypto.randomUUID(),
          item.customerId,
          input.deliveryDate,
          input.session,
          item.quantityMl,
          item.ratePerLiterPaise,
          item.amountPaise,
          item.status,
          input.recordedByUserId,
          item.notes,
          now
        )
    );

    statements.push(
      this.db
        .prepare(
          `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, summary, created_at)
           VALUES (?1, ?2, 'DELIVERY_BULK_SAVE', 'delivery', ?3, ?4, ?5)`
        )
        .bind(
          crypto.randomUUID(),
          input.recordedByUserId,
          `${input.deliveryDate}:${input.session}`,
          input.auditSummary,
          now
        )
    );

    await this.db.batch(statements);
  }

  async listMonthlyBills(billingMonth: string): Promise<MonthlyBillRecord[]> {
    return this.listMonthlyBillsFiltered({ billingMonth });
  }

  async listMonthlyBillsFiltered(filters: {
    billingMonth?: string;
    customerId?: string;
  }): Promise<MonthlyBillRecord[]> {
    const conditions: string[] = [];
    const bindings: unknown[] = [];

    if (filters.billingMonth) {
      bindings.push(filters.billingMonth);
      conditions.push(`b.billing_month = ?${bindings.length}`);
    }
    if (filters.customerId) {
      bindings.push(filters.customerId);
      conditions.push(`b.customer_id = ?${bindings.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const orderBy = filters.customerId
      ? 'ORDER BY b.billing_month DESC, c.route_order ASC'
      : 'ORDER BY c.route_order ASC, c.full_name ASC';

    const stmt = this.db.prepare(
      `SELECT
         b.id,
         b.customer_id,
         c.full_name AS customer_name,
         c.phone AS customer_phone,
         b.billing_month,
         b.morning_ml,
         b.evening_ml,
         b.total_ml,
         b.milk_amount_paise,
         b.previous_due_paise,
         b.total_due_paise,
         b.cash_paid_paise,
         b.balance_due_paise,
         b.status,
         b.finalized_at,
         b.updated_at
       FROM monthly_bills b
       INNER JOIN customers c ON c.id = b.customer_id
       ${whereClause}
       ${orderBy}
       LIMIT 200`
    );

    const bound = bindings.length > 0 ? stmt.bind(...bindings) : stmt;
    const { results } = await bound.all<{
        id: string;
        customer_id: string;
        customer_name: string;
        customer_phone: string;
        billing_month: string;
        morning_ml: number;
        evening_ml: number;
        total_ml: number;
        milk_amount_paise: number;
        previous_due_paise: number;
        total_due_paise: number;
        cash_paid_paise: number;
        balance_due_paise: number;
        status: BillStatus;
        finalized_at: string | null;
        updated_at: string;
      }>();

    return results.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      customerName: row.customer_name,
      customerPhone: row.customer_phone,
      billingMonth: row.billing_month,
      morningMl: row.morning_ml,
      eveningMl: row.evening_ml,
      totalMl: row.total_ml,
      milkAmountPaise: row.milk_amount_paise,
      previousDuePaise: row.previous_due_paise,
      totalDuePaise: row.total_due_paise,
      cashPaidPaise: row.cash_paid_paise,
      balanceDuePaise: row.balance_due_paise,
      status: row.status,
      finalizedAt: row.finalized_at,
      updatedAt: row.updated_at,
    }));
  }

  async generateMonthlyBills(billingMonth: string, generatedByUserId: string): Promise<MonthlyBillRecord[]> {
    const prevMonth = getPreviousMonthString(billingMonth);
    const monthLike = `${billingMonth}-%`;
    const now = new Date().toISOString();

    const { results: deliveryAgg } = await this.db
      .prepare(
        `SELECT
           c.id AS customer_id,
           COALESCE(SUM(CASE WHEN d.session = 'morning' AND d.status = 'delivered' THEN d.quantity_ml ELSE 0 END), 0) AS morning_ml,
           COALESCE(SUM(CASE WHEN d.session = 'evening' AND d.status = 'delivered' THEN d.quantity_ml ELSE 0 END), 0) AS evening_ml,
           COALESCE(SUM(CASE WHEN d.status = 'delivered' THEN d.amount_paise ELSE 0 END), 0) AS milk_amount_paise
         FROM customers c
         LEFT JOIN deliveries d
           ON d.customer_id = c.id
          AND d.delivery_date LIKE ?1
         WHERE c.is_active = 1 OR d.id IS NOT NULL
         GROUP BY c.id`
      )
      .bind(monthLike)
      .all<{
        customer_id: string;
        morning_ml: number;
        evening_ml: number;
        milk_amount_paise: number;
      }>();

    const { results: prevBills } = await this.db
      .prepare('SELECT customer_id, balance_due_paise FROM monthly_bills WHERE billing_month = ?1')
      .bind(prevMonth)
      .all<{ customer_id: string; balance_due_paise: number }>();

    const { results: monthPayments } = await this.db
      .prepare(
        `SELECT customer_id, COALESCE(SUM(amount_paise), 0) AS paid_paise
         FROM cash_payments WHERE billing_month = ?1 GROUP BY customer_id`
      )
      .bind(billingMonth)
      .all<{ customer_id: string; paid_paise: number }>();

    const { results: existingBills } = await this.db
      .prepare('SELECT id, customer_id, status FROM monthly_bills WHERE billing_month = ?1')
      .bind(billingMonth)
      .all<{ id: string; customer_id: string; status: BillStatus }>();

    const prevMap = new Map(prevBills.map((b) => [b.customer_id, b.balance_due_paise]));
    const paidMap = new Map(monthPayments.map((p) => [p.customer_id, p.paid_paise]));
    const existingMap = new Map(existingBills.map((b) => [b.customer_id, b]));

    const statements: D1PreparedStatement[] = [];
    for (const row of deliveryAgg) {
      const existing = existingMap.get(row.customer_id);
      if (existing && (existing.status === 'finalized' || existing.status === 'paid')) {
        continue;
      }

      const previousDuePaise = prevMap.get(row.customer_id) ?? 0;
      const totalMl = row.morning_ml + row.evening_ml;
      const totalDuePaise = row.milk_amount_paise + previousDuePaise;
      const cashPaidPaise = paidMap.get(row.customer_id) ?? 0;
      const balanceDuePaise = totalDuePaise - cashPaidPaise;
      const nextStatus: BillStatus =
        balanceDuePaise <= 0 && (totalDuePaise > 0 || cashPaidPaise > 0) ? 'paid' : 'open';

      if (totalMl === 0 && previousDuePaise === 0 && cashPaidPaise === 0 && !existing) {
        continue;
      }

      const billId = existing?.id ?? crypto.randomUUID();

      statements.push(
        this.db
          .prepare(
            `INSERT INTO monthly_bills (
              id, customer_id, billing_month, morning_ml, evening_ml, total_ml,
              milk_amount_paise, previous_due_paise, total_due_paise, cash_paid_paise,
              balance_due_paise, status, generated_by_user_id, finalized_at, created_at, updated_at
            ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, NULL, ?14, ?14)
            ON CONFLICT(customer_id, billing_month) DO UPDATE SET
              morning_ml = excluded.morning_ml,
              evening_ml = excluded.evening_ml,
              total_ml = excluded.total_ml,
              milk_amount_paise = excluded.milk_amount_paise,
              previous_due_paise = excluded.previous_due_paise,
              total_due_paise = excluded.total_due_paise,
              cash_paid_paise = excluded.cash_paid_paise,
              balance_due_paise = excluded.balance_due_paise,
              status = excluded.status,
              generated_by_user_id = excluded.generated_by_user_id,
              updated_at = excluded.updated_at`
          )
          .bind(
            billId,
            row.customer_id,
            billingMonth,
            row.morning_ml,
            row.evening_ml,
            totalMl,
            row.milk_amount_paise,
            previousDuePaise,
            totalDuePaise,
            cashPaidPaise,
            balanceDuePaise,
            nextStatus,
            generatedByUserId,
            now
          )
      );

      if (cashPaidPaise > 0) {
        statements.push(
          this.db
            .prepare(
              `UPDATE cash_payments SET monthly_bill_id = ?1
               WHERE customer_id = ?2 AND billing_month = ?3 AND monthly_bill_id IS NULL`
            )
            .bind(billId, row.customer_id, billingMonth)
        );
      }
    }

    if (statements.length > 0) {
      await this.db.batch(statements);
    }

    return this.listMonthlyBills(billingMonth);
  }

  async finalizeMonthlyBill(billId: string): Promise<MonthlyBillRecord> {
    const row = await this.db
      .prepare('SELECT id, billing_month, balance_due_paise, status FROM monthly_bills WHERE id = ?1 LIMIT 1')
      .bind(billId)
      .first<{ id: string; billing_month: string; balance_due_paise: number; status: BillStatus }>();

    if (!row) {
      throw new NotFoundError('Monthly bill not found');
    }

    const now = new Date().toISOString();
    const nextStatus: BillStatus = row.balance_due_paise <= 0 ? 'paid' : 'finalized';

    await this.db
      .prepare('UPDATE monthly_bills SET status = ?1, finalized_at = COALESCE(finalized_at, ?2), updated_at = ?2 WHERE id = ?3')
      .bind(nextStatus, now, billId)
      .run();

    const bills = await this.listMonthlyBills(row.billing_month);
    const updated = bills.find((b) => b.id === billId);
    if (!updated) {
      throw new NotFoundError('Monthly bill not found');
    }
    return updated;
  }

  async listCashPayments(filters: {
    billingMonth?: string;
    customerId?: string;
  }): Promise<CashPaymentRecord[]> {
    const conditions: string[] = [];
    const bindings: unknown[] = [];

    if (filters.billingMonth) {
      bindings.push(filters.billingMonth);
      conditions.push(`p.billing_month = ?${bindings.length}`);
    }
    if (filters.customerId) {
      bindings.push(filters.customerId);
      conditions.push(`p.customer_id = ?${bindings.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT
        p.id,
        p.customer_id,
        c.full_name AS customer_name,
        p.monthly_bill_id,
        p.billing_month,
        p.amount_paise,
        p.payment_date,
        u.full_name AS collected_by_name,
        p.notes,
        p.created_at
      FROM cash_payments p
      INNER JOIN customers c ON c.id = p.customer_id
      INNER JOIN users u ON u.id = p.collected_by_user_id
      ${whereClause}
      ORDER BY p.payment_date DESC, p.created_at DESC
      LIMIT 200
    `;

    const stmt = this.db.prepare(sql);
    const bound = bindings.length > 0 ? stmt.bind(...bindings) : stmt;
    const { results } = await bound.all<{
      id: string;
      customer_id: string;
      customer_name: string;
      monthly_bill_id: string | null;
      billing_month: string;
      amount_paise: number;
      payment_date: string;
      collected_by_name: string;
      notes: string;
      created_at: string;
    }>();

    return results.map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      customerName: row.customer_name,
      monthlyBillId: row.monthly_bill_id,
      billingMonth: row.billing_month,
      amountPaise: row.amount_paise,
      paymentDate: row.payment_date,
      collectedByName: row.collected_by_name,
      notes: row.notes,
      createdAt: row.created_at,
    }));
  }

  async recordCashPayment(input: {
    customerId: string;
    billingMonth: string;
    amountPaise: number;
    paymentDate: string;
    collectedByUserId: string;
    notes: string;
    idempotencyKey?: string;
  }): Promise<{ id: string }> {
    if (input.idempotencyKey) {
      const existingByKey = await this.db
        .prepare('SELECT id FROM cash_payments WHERE idempotency_key = ?1 LIMIT 1')
        .bind(input.idempotencyKey)
        .first<{ id: string }>();

      if (existingByKey) {
        throw new ConflictError('Duplicate payment submission blocked');
      }
    } else {
      const windowStart = new Date(Date.now() - 60_000).toISOString();
      const recentDuplicate = await this.db
        .prepare(
          `SELECT id FROM cash_payments
           WHERE customer_id = ?1
             AND billing_month = ?2
             AND amount_paise = ?3
             AND payment_date = ?4
             AND notes = ?5
             AND created_at >= ?6
           LIMIT 1`
        )
        .bind(
          input.customerId,
          input.billingMonth,
          input.amountPaise,
          input.paymentDate,
          input.notes,
          windowStart
        )
        .first<{ id: string }>();

      if (recentDuplicate) {
        throw new ConflictError(
          'A matching payment was just recorded. Please refresh before submitting again.'
        );
      }
    }

    const paymentId = crypto.randomUUID();
    const now = new Date().toISOString();

    const bill = await this.db
      .prepare(
        `SELECT id, total_due_paise, cash_paid_paise, status
         FROM monthly_bills WHERE customer_id = ?1 AND billing_month = ?2 LIMIT 1`
      )
      .bind(input.customerId, input.billingMonth)
      .first<{ id: string; total_due_paise: number; cash_paid_paise: number; status: BillStatus }>();

    const statements: D1PreparedStatement[] = [
      this.db
        .prepare(
          `INSERT INTO cash_payments (
            id, customer_id, monthly_bill_id, billing_month, amount_paise,
            payment_date, collected_by_user_id, notes, idempotency_key, created_at
          ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)`
        )
        .bind(
          paymentId,
          input.customerId,
          bill?.id ?? null,
          input.billingMonth,
          input.amountPaise,
          input.paymentDate,
          input.collectedByUserId,
          input.notes,
          input.idempotencyKey ?? null,
          now
        ),
    ];

    if (bill) {
      const nextPaid = bill.cash_paid_paise + input.amountPaise;
      const nextBalance = bill.total_due_paise - nextPaid;
      const nextStatus: BillStatus =
        nextBalance <= 0 && (bill.total_due_paise > 0 || nextPaid > 0) ? 'paid' : bill.status;

      statements.push(
        this.db
          .prepare(
            `UPDATE monthly_bills
             SET cash_paid_paise = ?1, balance_due_paise = ?2, status = ?3, updated_at = ?4
             WHERE id = ?5`
          )
          .bind(nextPaid, nextBalance, nextStatus, now, bill.id)
      );
    }

    try {
      await this.db.batch(statements);
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.includes('UNIQUE') || msg.includes('constraint')) {
        throw new ConflictError('Duplicate payment submission blocked');
      }
      throw error;
    }

    return { id: paymentId };
  }

  async getSummaryReport(date: string, month: string): Promise<SummaryReportData> {
    const activeRow = await this.db
      .prepare('SELECT COUNT(*) AS total FROM customers WHERE is_active = 1')
      .first<{ total: number }>();

    const { results: todayRows } = await this.db
      .prepare(
        `SELECT
           session,
           COALESCE(SUM(CASE WHEN status = 'delivered' THEN quantity_ml ELSE 0 END), 0) AS liters_ml,
           COALESCE(SUM(CASE WHEN status = 'delivered' THEN amount_paise ELSE 0 END), 0) AS amount_paise,
           COALESCE(SUM(CASE WHEN status = 'delivered' THEN 1 ELSE 0 END), 0) AS delivered_count,
           COALESCE(SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END), 0) AS skipped_count,
           COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS explicit_pending_count,
           COUNT(*) AS recorded_count
         FROM deliveries
         WHERE delivery_date = ?1
         GROUP BY session`
      )
      .bind(date)
      .all<{
        session: DeliverySession;
        liters_ml: number;
        amount_paise: number;
        delivered_count: number;
        skipped_count: number;
        explicit_pending_count: number;
        recorded_count: number;
      }>();

    const { results: unrecordedPendingRows } = await this.db
      .prepare(
        `SELECT 'morning' AS session, COUNT(*) AS pending_count
         FROM customers c
         LEFT JOIN deliveries d
           ON d.customer_id = c.id AND d.delivery_date = ?1 AND d.session = 'morning'
         WHERE c.is_active = 1 AND c.morning_ml > 0 AND d.id IS NULL
         UNION ALL
         SELECT 'evening' AS session, COUNT(*) AS pending_count
         FROM customers c
         LEFT JOIN deliveries d
           ON d.customer_id = c.id AND d.delivery_date = ?1 AND d.session = 'evening'
         WHERE c.is_active = 1 AND c.evening_ml > 0 AND d.id IS NULL`
      )
      .bind(date)
      .all<{ session: DeliverySession; pending_count: number }>();

    const monthLike = `${month}-%`;
    const monthDeliveryRow = await this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN status = 'delivered' THEN quantity_ml ELSE 0 END), 0) AS total_ml,
           COALESCE(SUM(CASE WHEN status = 'delivered' THEN amount_paise ELSE 0 END), 0) AS milk_amount_paise
         FROM deliveries
         WHERE delivery_date LIKE ?1`
      )
      .bind(monthLike)
      .first<{ total_ml: number; milk_amount_paise: number }>();

    const monthCashRow = await this.db
      .prepare(
        `SELECT COALESCE(SUM(amount_paise), 0) AS cash_collected_paise
         FROM cash_payments
         WHERE billing_month = ?1`
      )
      .bind(month)
      .first<{ cash_collected_paise: number }>();

    const outstandingRow = await this.db
      .prepare(
        `SELECT COALESCE(SUM(CASE WHEN balance_due_paise > 0 THEN balance_due_paise ELSE 0 END), 0) AS outstanding_balance_paise
         FROM monthly_bills
         WHERE billing_month = ?1`
      )
      .bind(month)
      .first<{ outstanding_balance_paise: number }>();

    const morning = todayRows.find((r) => r.session === 'morning');
    const evening = todayRows.find((r) => r.session === 'evening');
    const morningUnrecorded =
      unrecordedPendingRows.find((r) => r.session === 'morning')?.pending_count ?? 0;
    const eveningUnrecorded =
      unrecordedPendingRows.find((r) => r.session === 'evening')?.pending_count ?? 0;

    return {
      date,
      month,
      activeCustomers: Number(activeRow?.total ?? 0),
      todayMorning: {
        litersMl: Number(morning?.liters_ml ?? 0),
        amountPaise: Number(morning?.amount_paise ?? 0),
        recordedCount: Number(morning?.recorded_count ?? 0),
        deliveredCount: Number(morning?.delivered_count ?? 0),
        skippedCount: Number(morning?.skipped_count ?? 0),
        pendingCount: Number(morning?.explicit_pending_count ?? 0) + Number(morningUnrecorded),
      },
      todayEvening: {
        litersMl: Number(evening?.liters_ml ?? 0),
        amountPaise: Number(evening?.amount_paise ?? 0),
        recordedCount: Number(evening?.recorded_count ?? 0),
        deliveredCount: Number(evening?.delivered_count ?? 0),
        skippedCount: Number(evening?.skipped_count ?? 0),
        pendingCount: Number(evening?.explicit_pending_count ?? 0) + Number(eveningUnrecorded),
      },
      monthly: {
        totalMl: Number(monthDeliveryRow?.total_ml ?? 0),
        milkAmountPaise: Number(monthDeliveryRow?.milk_amount_paise ?? 0),
        cashCollectedPaise: Number(monthCashRow?.cash_collected_paise ?? 0),
        outstandingBalancePaise: Number(outstandingRow?.outstanding_balance_paise ?? 0),
      },
    };
  }
}
