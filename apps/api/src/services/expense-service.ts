import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../errors/api-error';
import type { PublicUser } from '../repositories/auth-repository';
import { DairyRepository } from '../repositories/dairy-repository';
import {
  calculateExpenseTotalPaise,
  ExpenseRepository,
  type AnimalRecord,
  type AnimalScope,
  type DairyExpenseRecord,
  type ExpenseAuditRecord,
  type ExpenseCategoryRecord,
  type ExpenseExportType,
  type ExpenseGroupType,
  type ExpensePaymentStatus,
  type ExpensePeriod,
  type ExpenseSummaryReport,
  type ExpenseUnit,
} from '../repositories/expense-repository';
import { getKolkataDateString, getKolkataMonthString } from '../utils/date';

function shiftIsoDate(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, (d ?? 1) + deltaDays));
  const year = dt.getUTCFullYear();
  const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const day = String(dt.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function toCsvLine(cells: (string | number | null | undefined)[]): string {
  return cells.map(escapeCsvCell).join(',');
}

function formatPaiseDecimal(paise: number): string {
  return (paise / 100).toFixed(2);
}

function formatMilliDecimal(milli: number): string {
  return (milli / 1000).toFixed(3).replace(/\.?0+$/, '');
}

function buildExpenseSnapshot(e: DairyExpenseRecord): string {
  return JSON.stringify({
    categoryId: e.categoryId,
    groupType: e.groupType,
    itemName: e.itemName,
    purchaseDate: e.purchaseDate,
    quantityMilli: e.quantityMilli,
    unit: e.unit,
    unitPricePaise: e.unitPricePaise,
    totalAmountPaise: e.totalAmountPaise,
    paidAmountPaise: e.paidAmountPaise,
    supplierName: e.supplierName,
    paymentStatus: e.paymentStatus,
    animalScope: e.animalScope,
    animalIds: e.animals.map((a) => a.id),
    doctorName: e.doctorName,
    treatmentPurpose: e.treatmentPurpose,
    followUpDate: e.followUpDate,
    isFinalized: e.isFinalized,
    notes: e.notes,
  });
}

export class ExpenseService {
  constructor(
    private readonly expenseRepo: ExpenseRepository,
    private readonly dairyRepo: DairyRepository
  ) {}

  async listCategories(includeInactive: boolean): Promise<ExpenseCategoryRecord[]> {
    return this.expenseRepo.listCategories(includeInactive);
  }

  async createCategory(
    actorUserId: string,
    input: {
      groupType: ExpenseGroupType;
      name: string;
      teluguName?: string;
      sortOrder?: number;
    }
  ): Promise<ExpenseCategoryRecord> {
    const existing = await this.expenseRepo.findCategoryByGroupAndName(
      input.groupType,
      input.name
    );
    if (existing) {
      throw new ConflictError(`Category "${input.name}" already exists under ${input.groupType}`);
    }
    return this.expenseRepo.createCategory({
      id: `cat-${crypto.randomUUID().slice(0, 8)}`,
      groupType: input.groupType,
      name: input.name.trim(),
      teluguName: (input.teluguName ?? '').trim(),
      sortOrder: input.sortOrder ?? 100,
      actorUserId,
    });
  }

  async updateCategory(
    actorUserId: string,
    id: string,
    input: {
      name?: string;
      teluguName?: string;
      isActive?: boolean;
      sortOrder?: number;
    }
  ): Promise<ExpenseCategoryRecord> {
    const existing = await this.expenseRepo.getCategoryById(id);
    if (!existing) {
      throw new NotFoundError('Expense category not found');
    }
    if (input.name && input.name.trim().toLowerCase() !== existing.name.toLowerCase()) {
      const clash = await this.expenseRepo.findCategoryByGroupAndName(
        existing.groupType,
        input.name
      );
      if (clash && clash.id !== id) {
        throw new ConflictError(`Category "${input.name}" already exists under ${existing.groupType}`);
      }
    }
    return this.expenseRepo.updateCategory(
      id,
      {
        name: input.name?.trim(),
        teluguName: input.teluguName?.trim(),
        isActive: input.isActive,
        sortOrder: input.sortOrder,
      },
      actorUserId
    );
  }

  async listAnimals(includeInactive: boolean): Promise<AnimalRecord[]> {
    return this.expenseRepo.listAnimals(includeInactive);
  }

  async createAnimal(
    actorUserId: string,
    input: {
      tagOrName: string;
      animalType: string;
      purchaseDate?: string | null;
      notes?: string;
    }
  ): Promise<AnimalRecord> {
    const existing = await this.expenseRepo.getAnimalByTagOrName(input.tagOrName);
    if (existing) {
      throw new ConflictError(`Animal "${input.tagOrName}" is already registered`);
    }
    return this.expenseRepo.createAnimal({
      id: `animal-${crypto.randomUUID().slice(0, 8)}`,
      tagOrName: input.tagOrName.trim(),
      animalType: input.animalType.trim(),
      purchaseDate: input.purchaseDate ? input.purchaseDate : null,
      notes: (input.notes ?? '').trim(),
      actorUserId,
    });
  }

  async updateAnimal(
    actorUserId: string,
    id: string,
    input: {
      tagOrName?: string;
      animalType?: string;
      purchaseDate?: string | null;
      isActive?: boolean;
      notes?: string;
    }
  ): Promise<AnimalRecord> {
    const existing = await this.expenseRepo.getAnimalById(id);
    if (!existing) {
      throw new NotFoundError('Animal not found');
    }
    if (input.tagOrName && input.tagOrName.trim().toLowerCase() !== existing.tagOrName.toLowerCase()) {
      const clash = await this.expenseRepo.getAnimalByTagOrName(input.tagOrName);
      if (clash && clash.id !== id) {
        throw new ConflictError(`Animal "${input.tagOrName}" is already registered`);
      }
    }
    return this.expenseRepo.updateAnimal(
      id,
      {
        tagOrName: input.tagOrName?.trim(),
        animalType: input.animalType?.trim(),
        purchaseDate: input.purchaseDate,
        isActive: input.isActive,
        notes: input.notes?.trim(),
      },
      actorUserId
    );
  }

  private async validateAnimalSelection(
    animalScope: AnimalScope,
    rawAnimalIds: string[] | undefined,
    requireActiveAnimals: boolean
  ): Promise<string[]> {
    const uniqueIds = Array.from(new Set((rawAnimalIds ?? []).filter((id) => id.trim().length > 0)));
    if (animalScope === 'dairy') {
      if (uniqueIds.length > 0) {
        throw new ValidationError('Entire dairy expenses cannot specify individual animals');
      }
      return [];
    }
    if (animalScope === 'single' && uniqueIds.length !== 1) {
      throw new ValidationError('Select exactly one animal for single-animal expense scope');
    }
    if (animalScope === 'multiple' && uniqueIds.length < 1) {
      throw new ValidationError('Select at least one animal for multiple-animal expense scope');
    }
    const found = await this.expenseRepo.getAnimalsByIds(uniqueIds);
    if (found.length !== uniqueIds.length) {
      throw new NotFoundError('One or more selected animals were not found');
    }
    if (requireActiveAnimals) {
      const inactive = found.find((a) => !a.isActive);
      if (inactive) {
        throw new ConflictError(`Animal "${inactive.tagOrName}" is inactive`);
      }
    }
    return uniqueIds;
  }

  async createExpense(
    actor: PublicUser,
    input: {
      categoryId: string;
      itemName: string;
      purchaseDate: string;
      quantityMilli: number;
      unit: ExpenseUnit;
      unitPricePaise: number;
      totalAmountPaise?: number;
      supplierName?: string;
      paymentMethod?: 'cash';
      paymentStatus: ExpensePaymentStatus;
      animalScope?: AnimalScope;
      animalIds?: string[];
      doctorName?: string;
      treatmentPurpose?: string;
      followUpDate?: string | null;
      notes?: string;
    }
  ): Promise<DairyExpenseRecord> {
    if (actor.role !== 'owner') {
      const settings = await this.dairyRepo.getSettings();
      if (!settings.managerCanRecordExpenses) {
        throw new ForbiddenError(
          'Manager expense recording is disabled by Owner settings'
        );
      }
    }

    const category = await this.expenseRepo.getCategoryById(input.categoryId);
    if (!category || !category.isActive) {
      throw new NotFoundError('Active expense category not found');
    }

    if (input.quantityMilli <= 0) {
      throw new ValidationError('Quantity must be greater than zero');
    }
    if (input.unitPricePaise < 0) {
      throw new ValidationError('Unit price cannot be negative');
    }

    const calculatedTotalPaise = calculateExpenseTotalPaise(
      input.quantityMilli,
      input.unitPricePaise
    );
    if (
      input.totalAmountPaise !== undefined &&
      input.totalAmountPaise !== calculatedTotalPaise
    ) {
      throw new ValidationError(
        `Total amount (${input.totalAmountPaise}) must equal quantity × unit price (${calculatedTotalPaise} paise)`
      );
    }

    const animalScope = input.animalScope ?? 'dairy';
    const animalIds = await this.validateAnimalSelection(animalScope, input.animalIds, true);
    const paidAmountPaise = input.paymentStatus === 'paid' ? calculatedTotalPaise : 0;
    const expenseId = `exp-${crypto.randomUUID().slice(0, 12)}`;

    const snapshotJson = JSON.stringify({
      categoryId: category.id,
      groupType: category.groupType,
      itemName: input.itemName.trim(),
      purchaseDate: input.purchaseDate,
      quantityMilli: input.quantityMilli,
      unit: input.unit,
      unitPricePaise: input.unitPricePaise,
      totalAmountPaise: calculatedTotalPaise,
      paidAmountPaise,
      paymentStatus: input.paymentStatus,
      animalScope,
      animalIds,
    });

    const summary = `${category.groupType}: ${input.itemName.trim()} (${formatMilliDecimal(input.quantityMilli)} ${input.unit}) ₹${formatPaiseDecimal(calculatedTotalPaise)} [${input.paymentStatus.toUpperCase()}]`;

    return this.expenseRepo.createExpense({
      id: expenseId,
      categoryId: category.id,
      groupType: category.groupType,
      itemName: input.itemName.trim(),
      purchaseDate: input.purchaseDate,
      quantityMilli: input.quantityMilli,
      unit: input.unit,
      unitPricePaise: input.unitPricePaise,
      totalAmountPaise: calculatedTotalPaise,
      paidAmountPaise,
      supplierName: (input.supplierName ?? '').trim(),
      paymentMethod: input.paymentMethod ?? 'cash',
      paymentStatus: input.paymentStatus,
      animalScope,
      animalIds,
      doctorName: (input.doctorName ?? '').trim(),
      treatmentPurpose: (input.treatmentPurpose ?? '').trim(),
      followUpDate: input.followUpDate ? input.followUpDate : null,
      notes: (input.notes ?? '').trim(),
      recordedByUserId: actor.id,
      auditSummary: summary,
      snapshotJson,
    });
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
    return this.expenseRepo.listExpenses(filters);
  }

  async getExpenseDetails(
    id: string
  ): Promise<{ expense: DairyExpenseRecord; auditLogs: ExpenseAuditRecord[] }> {
    const expense = await this.expenseRepo.getExpenseById(id);
    if (!expense) {
      throw new NotFoundError('Expense record not found');
    }
    const auditLogs = await this.expenseRepo.getExpenseAuditLogs(id);
    return { expense, auditLogs };
  }

  async updateExpense(
    actorUserId: string,
    id: string,
    input: {
      categoryId?: string;
      itemName?: string;
      purchaseDate?: string;
      quantityMilli?: number;
      unit?: ExpenseUnit;
      unitPricePaise?: number;
      totalAmountPaise?: number;
      supplierName?: string;
      paymentStatus?: ExpensePaymentStatus;
      animalScope?: AnimalScope;
      animalIds?: string[];
      doctorName?: string;
      treatmentPurpose?: string;
      followUpDate?: string | null;
      isFinalized?: boolean;
      notes?: string;
    }
  ): Promise<DairyExpenseRecord> {
    const existing = await this.expenseRepo.getExpenseById(id);
    if (!existing) {
      throw new NotFoundError('Expense record not found');
    }

    const explicitlyUnfinalizing = existing.isFinalized && input.isFinalized === false;
    const isOnlyUnfinalizingOrUnlocking =
      explicitlyUnfinalizing && Object.keys(input).length === 1;

    if (existing.isFinalized && !explicitlyUnfinalizing) {
      throw new ConflictError(
        'Finalized expense records are locked. Unfinalize the record first to edit it.'
      );
    }

    const nextCategory = input.categoryId
      ? await this.expenseRepo.getCategoryById(input.categoryId)
      : await this.expenseRepo.getCategoryById(existing.categoryId);

    if (!nextCategory) {
      throw new NotFoundError('Expense category not found');
    }

    const nextQtyMilli = input.quantityMilli ?? existing.quantityMilli;
    const nextUnitPricePaise = input.unitPricePaise ?? existing.unitPricePaise;
    if (nextQtyMilli <= 0) {
      throw new ValidationError('Quantity must be greater than zero');
    }
    if (nextUnitPricePaise < 0) {
      throw new ValidationError('Unit price cannot be negative');
    }

    const calculatedTotalPaise = calculateExpenseTotalPaise(nextQtyMilli, nextUnitPricePaise);
    if (
      input.totalAmountPaise !== undefined &&
      input.totalAmountPaise !== calculatedTotalPaise
    ) {
      throw new ValidationError(
        `Total amount (${input.totalAmountPaise}) must equal quantity × unit price (${calculatedTotalPaise} paise)`
      );
    }

    const nextPaymentStatus = input.paymentStatus ?? existing.paymentStatus;
    const nextPaidAmountPaise = nextPaymentStatus === 'paid' ? calculatedTotalPaise : 0;
    const nextAnimalScope = input.animalScope ?? existing.animalScope;
    const nextAnimalIds =
      input.animalScope !== undefined || input.animalIds !== undefined
        ? await this.validateAnimalSelection(
            nextAnimalScope,
            input.animalIds ?? existing.animals.map((a) => a.id),
            false
          )
        : existing.animals.map((a) => a.id);

    const nextItemName = (input.itemName ?? existing.itemName).trim();
    const nextPurchaseDate = input.purchaseDate ?? existing.purchaseDate;
    const nextUnit = input.unit ?? existing.unit;
    const nextSupplierName = (input.supplierName ?? existing.supplierName).trim();
    const nextDoctorName = (input.doctorName ?? existing.doctorName).trim();
    const nextTreatmentPurpose = (input.treatmentPurpose ?? existing.treatmentPurpose).trim();
    const nextFollowUpDate =
      input.followUpDate === undefined ? existing.followUpDate : input.followUpDate;
    const nextNotes = (input.notes ?? existing.notes).trim();
    const nextFinalized = input.isFinalized ?? existing.isFinalized;

    let auditAction: 'UPDATE' | 'MARK_PAID' | 'FINALIZE' | 'UNFINALIZE' = 'UPDATE';
    if (explicitlyUnfinalizing && isOnlyUnfinalizingOrUnlocking) {
      auditAction = 'UNFINALIZE';
    } else if (!existing.isFinalized && nextFinalized) {
      auditAction = 'FINALIZE';
    } else if (existing.paymentStatus === 'unpaid' && nextPaymentStatus === 'paid') {
      auditAction = 'MARK_PAID';
    }

    const prevSnapshot = buildExpenseSnapshot(existing);
    const nextSnapshot = JSON.stringify({
      categoryId: nextCategory.id,
      groupType: nextCategory.groupType,
      itemName: nextItemName,
      purchaseDate: nextPurchaseDate,
      quantityMilli: nextQtyMilli,
      unit: nextUnit,
      unitPricePaise: nextUnitPricePaise,
      totalAmountPaise: calculatedTotalPaise,
      paidAmountPaise: nextPaidAmountPaise,
      supplierName: nextSupplierName,
      paymentStatus: nextPaymentStatus,
      animalScope: nextAnimalScope,
      animalIds: nextAnimalIds,
      doctorName: nextDoctorName,
      treatmentPurpose: nextTreatmentPurpose,
      followUpDate: nextFollowUpDate,
      isFinalized: nextFinalized,
      notes: nextNotes,
    });

    const summary = `${auditAction} ${nextCategory.groupType} "${nextItemName}" ₹${formatPaiseDecimal(calculatedTotalPaise)} [${nextPaymentStatus.toUpperCase()}${nextFinalized ? ', FINALIZED' : ''}]`;

    return this.expenseRepo.updateExpense(id, {
      categoryId: nextCategory.id,
      groupType: nextCategory.groupType,
      itemName: nextItemName,
      purchaseDate: nextPurchaseDate,
      quantityMilli: nextQtyMilli,
      unit: nextUnit,
      unitPricePaise: nextUnitPricePaise,
      totalAmountPaise: calculatedTotalPaise,
      paidAmountPaise: nextPaidAmountPaise,
      supplierName: nextSupplierName,
      paymentMethod: existing.paymentMethod,
      paymentStatus: nextPaymentStatus,
      animalScope: nextAnimalScope,
      animalIds: nextAnimalIds,
      doctorName: nextDoctorName,
      treatmentPurpose: nextTreatmentPurpose,
      followUpDate: nextFollowUpDate,
      isFinalized: nextFinalized,
      notes: nextNotes,
      actorUserId,
      auditAction,
      previousSnapshotJson: prevSnapshot,
      newSnapshotJson: nextSnapshot,
      auditSummary: summary,
    });
  }

  async deleteExpense(actorUserId: string, id: string): Promise<void> {
    const existing = await this.expenseRepo.getExpenseById(id);
    if (!existing) {
      throw new NotFoundError('Expense record not found');
    }
    if (existing.isFinalized) {
      throw new ConflictError('Cannot delete a finalized expense record');
    }
    const prevSnapshot = buildExpenseSnapshot(existing);
    const summary = `Deleted ${existing.groupType} "${existing.itemName}" ₹${formatPaiseDecimal(existing.totalAmountPaise)}`;
    await this.expenseRepo.softDeleteExpense(id, actorUserId, prevSnapshot, summary);
  }

  resolveDateRange(params: {
    period?: ExpensePeriod;
    date?: string;
    month?: string;
    from?: string;
    to?: string;
  }): { todayDate: string; month: string; fromDate: string; toDate: string } {
    const todayDate = params.date ?? getKolkataDateString();
    const month = params.month ?? params.date?.slice(0, 7) ?? getKolkataMonthString();
    const period = params.period ?? 'month';

    if (period === 'today') {
      return { todayDate, month, fromDate: todayDate, toDate: todayDate };
    }
    if (period === 'week') {
      return {
        todayDate,
        month,
        fromDate: shiftIsoDate(todayDate, -6),
        toDate: todayDate,
      };
    }
    if (period === 'custom') {
      if (!params.from || !params.to) {
        throw new ValidationError('Custom period requires both "from" and "to" YYYY-MM-DD dates');
      }
      if (params.from > params.to) {
        throw new ValidationError('"from" date must not be after "to" date');
      }
      return { todayDate, month: params.to.slice(0, 7), fromDate: params.from, toDate: params.to };
    }

    return {
      todayDate,
      month,
      fromDate: `${month}-01`,
      toDate: `${month}-31`,
    };
  }

  async getExpenseSummaryReport(params: {
    period?: ExpensePeriod;
    date?: string;
    month?: string;
    from?: string;
    to?: string;
  }): Promise<ExpenseSummaryReport> {
    const range = this.resolveDateRange(params);
    return this.expenseRepo.getSummaryReport(range);
  }

  async exportExpenseCsv(params: {
    type: ExpenseExportType;
    period?: ExpensePeriod;
    date?: string;
    month?: string;
    from?: string;
    to?: string;
  }): Promise<{ filename: string; csv: string }> {
    const range = this.resolveDateRange(params);
    const report = await this.expenseRepo.getSummaryReport(range);
    const lines: string[] = [];

    if (params.type === 'daily') {
      lines.push(
        toCsvLine([
          'Date',
          'Feed Expenses (INR)',
          'Medicine Expenses (INR)',
          'Other Expenses (INR)',
          'Total Expenses (INR)',
          'Entry Count',
        ])
      );
      for (const row of report.dailyTrend) {
        lines.push(
          toCsvLine([
            row.date,
            formatPaiseDecimal(row.feedPaise),
            formatPaiseDecimal(row.medicinePaise),
            formatPaiseDecimal(row.otherPaise),
            formatPaiseDecimal(row.totalPaise),
            row.entryCount,
          ])
        );
      }
    } else if (params.type === 'category') {
      lines.push(
        toCsvLine([
          'Group',
          'Category',
          'Total Incurred (INR)',
          'Paid (INR)',
          'Unpaid / Due (INR)',
          'Entries',
        ])
      );
      for (const c of report.byCategory) {
        lines.push(
          toCsvLine([
            c.groupType,
            c.categoryName,
            formatPaiseDecimal(c.totalAmountPaise),
            formatPaiseDecimal(c.paidAmountPaise),
            formatPaiseDecimal(c.unpaidAmountPaise),
            c.entryCount,
          ])
        );
      }
    } else if (params.type === 'supplier') {
      lines.push(
        toCsvLine([
          'Supplier',
          'Total Billed (INR)',
          'Paid (INR)',
          'Outstanding Payable (INR)',
          'Purchases',
        ])
      );
      for (const s of report.bySupplier) {
        lines.push(
          toCsvLine([
            s.supplierName,
            formatPaiseDecimal(s.totalAmountPaise),
            formatPaiseDecimal(s.paidAmountPaise),
            formatPaiseDecimal(s.outstandingPaise),
            s.entryCount,
          ])
        );
      }
    } else if (params.type === 'animal') {
      lines.push(
        toCsvLine([
          'Animal',
          'Type',
          'Status',
          'Direct Expenses (INR)',
          'Shared Allocated (INR)',
          'Total Allocated (INR)',
          'Entries',
        ])
      );
      for (const a of report.byAnimal) {
        lines.push(
          toCsvLine([
            a.tagOrName,
            a.animalType,
            a.isActive ? 'Active' : 'Inactive',
            formatPaiseDecimal(a.directAmountPaise),
            formatPaiseDecimal(a.sharedAllocatedPaise),
            formatPaiseDecimal(a.totalAllocatedPaise),
            a.entryCount,
          ])
        );
      }
    } else if (params.type === 'pnl') {
      const p = report.profitAndLoss;
      lines.push(toCsvLine(['Metric', 'Period', 'Amount (INR)', 'Notes']));
      lines.push(
        toCsvLine([
          'Milk Sales Revenue (Generated)',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.milkSalesRevenuePaise),
          'Delivered milk revenue (excludes cash collections to prevent double counting)',
        ])
      );
      lines.push(
        toCsvLine([
          'Feed Expenses',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.feedExpensesPaise),
          'Recorded feed purchases',
        ])
      );
      lines.push(
        toCsvLine([
          'Medicine Expenses',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.medicineExpensesPaise),
          'Veterinary medicines, vaccinations, doctor & treatment costs',
        ])
      );
      lines.push(
        toCsvLine([
          'Other Operating Expenses',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.otherExpensesPaise),
          'Labour, transport, electricity, water, maintenance',
        ])
      );
      lines.push(
        toCsvLine([
          'Total Recorded Expenses',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.totalRecordedExpensesPaise),
          'Feed + Medicine + Other',
        ])
      );
      lines.push(
        toCsvLine([
          'Operating Surplus',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.operatingSurplusPaise),
          'Milk Sales Revenue - Total Recorded Expenses (excludes depreciation/unrecorded costs)',
        ])
      );
      lines.push(
        toCsvLine([
          'Cash Actually Collected (Customer)',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.cashCollectedPaise),
          'Cash payments received during period',
        ])
      );
      lines.push(
        toCsvLine([
          'Customer Outstanding Balance',
          p.billingMonthReference,
          formatPaiseDecimal(p.customerOutstandingPaise),
          'Open customer dues in billing ledger',
        ])
      );
      lines.push(
        toCsvLine([
          'Customer Advance Payments',
          p.billingMonthReference,
          formatPaiseDecimal(p.customerAdvancePaise),
          'Prepaid credit held for customers',
        ])
      );
      lines.push(
        toCsvLine([
          'Expenses Actually Paid',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.expensesActuallyPaidPaise),
          'Cash paid against expenses',
        ])
      );
      lines.push(
        toCsvLine([
          'Supplier Outstanding Payable',
          `${p.fromDate} to ${p.toDate}`,
          formatPaiseDecimal(p.supplierOutstandingPaise),
          'Unpaid expense balances owed to suppliers',
        ])
      );
    } else {
      const groupFilter: ExpenseGroupType | undefined =
        params.type === 'feed' ? 'FEED' : params.type === 'medicine' ? 'MEDICINE' : undefined;
      const expenses = await this.expenseRepo.listExpenses({
        fromDate: range.fromDate,
        toDate: range.toDate,
        groupType: groupFilter,
        limit: 500,
      });

      lines.push(
        toCsvLine([
          'Date',
          'Group',
          'Category',
          'Item Name',
          'Quantity',
          'Unit',
          'Unit Price (INR)',
          'Total Amount (INR)',
          'Paid (INR)',
          'Payment Status',
          'Supplier',
          'Animal Scope',
          'Animals',
          'Doctor Name',
          'Treatment Purpose',
          'Follow-up Date',
          'Finalized',
          'Notes',
          'Recorded By',
        ])
      );
      for (const e of expenses) {
        lines.push(
          toCsvLine([
            e.purchaseDate,
            e.groupType,
            e.categoryName,
            e.itemName,
            formatMilliDecimal(e.quantityMilli),
            e.unit,
            formatPaiseDecimal(e.unitPricePaise),
            formatPaiseDecimal(e.totalAmountPaise),
            formatPaiseDecimal(e.paidAmountPaise),
            e.paymentStatus.toUpperCase(),
            e.supplierName,
            e.animalScope,
            e.animals.map((a) => a.tagOrName).join('; '),
            e.doctorName,
            e.treatmentPurpose,
            e.followUpDate ?? '',
            e.isFinalized ? 'YES' : 'NO',
            e.notes,
            e.recordedByName,
          ])
        );
      }
    }

    const csv = '\uFEFF' + lines.join('\r\n');
    const filename = `my-dairy-${params.type}-${range.fromDate}-to-${range.toDate}.csv`;
    return { filename, csv };
  }
}
