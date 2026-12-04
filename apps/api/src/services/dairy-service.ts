import { ConflictError, NotFoundError, ValidationError } from '../errors/api-error';
import { AuthRepository } from '../repositories/auth-repository';
import {
  calculateAmountPaise,
  DairyRepository,
  type CashPaymentRecord,
  type CustomerDeliveryHistoryRecord,
  type CustomerRateHistoryRecord,
  type CustomerRecord,
  type DairySettings,
  type DeliverySession,
  type DeliveryStatus,
  type MonthlyBillRecord,
  type SessionDeliveryItem,
  type SummaryReportData,
} from '../repositories/dairy-repository';

export class DairyService {
  constructor(
    private readonly dairyRepo: DairyRepository,
    private readonly authRepo: AuthRepository
  ) {}

  async getSettings(): Promise<DairySettings> {
    return this.dairyRepo.getSettings();
  }

  async updateSettings(
    actorUserId: string,
    input: {
      dairyName?: string;
      defaultRatePaise?: number;
      contactPhone?: string;
      billFooterNote?: string;
    }
  ): Promise<DairySettings> {
    const updated = await this.dairyRepo.updateSettings(input);
    await this.authRepo.writeAuditLog({
      actorUserId,
      action: 'SETTINGS_UPDATED',
      entityType: 'dairy_settings',
      entityId: '1',
      summary: `Updated dairy settings (default rate ₹${(updated.defaultRatePaise / 100).toFixed(2)}/L)`,
    });
    return updated;
  }

  async listCustomers(includeInactive: boolean): Promise<CustomerRecord[]> {
    return this.dairyRepo.listCustomers(includeInactive);
  }

  async getCustomerRateHistory(customerId: string): Promise<CustomerRateHistoryRecord[]> {
    const customer = await this.dairyRepo.getCustomerById(customerId);
    if (!customer) {
      throw new NotFoundError('Customer not found');
    }
    return this.dairyRepo.getRateHistory(customerId);
  }

  async getCustomerDeliveries(
    customerId: string,
    month?: string
  ): Promise<CustomerDeliveryHistoryRecord[]> {
    const customer = await this.dairyRepo.getCustomerById(customerId);
    if (!customer) {
      throw new NotFoundError('Customer not found');
    }
    return this.dairyRepo.getCustomerDeliveries(customerId, month);
  }

  async createCustomer(
    actorUserId: string,
    input: {
      fullName: string;
      phone: string;
      address: string;
      routeOrder: number;
      morningMl: number;
      eveningMl: number;
      ratePerLiterPaise?: number;
      notes: string;
    }
  ): Promise<CustomerRecord> {
    const settings = await this.dairyRepo.getSettings();
    const rate = input.ratePerLiterPaise ?? settings.defaultRatePaise;
    const customer = await this.dairyRepo.createCustomer({
      id: crypto.randomUUID(),
      fullName: input.fullName.trim(),
      phone: input.phone.trim(),
      address: input.address.trim(),
      routeOrder: input.routeOrder,
      morningMl: input.morningMl,
      eveningMl: input.eveningMl,
      ratePerLiterPaise: rate,
      notes: input.notes.trim(),
      createdByUserId: actorUserId,
    });

    await this.authRepo.writeAuditLog({
      actorUserId,
      action: 'CUSTOMER_CREATED',
      entityType: 'customer',
      entityId: customer.id,
      summary: `Added customer ${customer.fullName} at ₹${(customer.ratePerLiterPaise / 100).toFixed(2)}/L`,
    });

    return customer;
  }

  async updateCustomer(
    actorUserId: string,
    customerId: string,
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
    }>
  ): Promise<CustomerRecord> {
    const { customer, rateChanged, previousRatePaise } = await this.dairyRepo.updateCustomer(
      customerId,
      updates,
      actorUserId
    );

    await this.authRepo.writeAuditLog({
      actorUserId,
      action: rateChanged ? 'CUSTOMER_RATE_CHANGED' : 'CUSTOMER_UPDATED',
      entityType: 'customer',
      entityId: customerId,
      summary: rateChanged
        ? `Updated ${customer.fullName} rate from ₹${(previousRatePaise / 100).toFixed(2)}/L to ₹${(customer.ratePerLiterPaise / 100).toFixed(2)}/L`
        : `Updated customer ${customer.fullName}`,
    });

    return customer;
  }

  async getSessionDeliveries(
    deliveryDate: string,
    session: DeliverySession
  ): Promise<SessionDeliveryItem[]> {
    return this.dairyRepo.getSessionDeliveries(deliveryDate, session);
  }

  async recordDelivery(
    actorUserId: string,
    input: {
      customerId: string;
      deliveryDate: string;
      session: DeliverySession;
      quantityMl: number;
      status: DeliveryStatus;
      notes: string;
    }
  ): Promise<{ id: string; amountPaise: number; ratePerLiterPaise: number }> {
    const customer = await this.dairyRepo.getCustomerById(input.customerId);
    if (!customer) {
      throw new NotFoundError('Customer not found');
    }

    const billingMonth = input.deliveryDate.slice(0, 7);
    const isLocked = await this.dairyRepo.isBillingMonthLockedForCustomer(customer.id, billingMonth);
    if (isLocked) {
      throw new ConflictError(
        `Cannot modify deliveries for ${billingMonth} because the monthly bill is already finalized or paid`
      );
    }

    const effectiveQuantityMl = input.status === 'skipped' ? 0 : input.quantityMl;
    if (effectiveQuantityMl % 250 !== 0) {
      throw new ValidationError('Milk quantity must be in 250 ml increments');
    }
    if (input.status === 'delivered' && effectiveQuantityMl < 250) {
      throw new ValidationError('Delivered quantity must be at least 250 ml');
    }

    const effectiveRatePaise = await this.dairyRepo.getEffectiveRateForDate(
      customer.id,
      input.deliveryDate,
      customer.ratePerLiterPaise
    );

    const amountPaise =
      input.status === 'delivered'
        ? calculateAmountPaise(effectiveQuantityMl, effectiveRatePaise)
        : 0;

    const { id } = await this.dairyRepo.upsertDelivery({
      customerId: customer.id,
      deliveryDate: input.deliveryDate,
      session: input.session,
      quantityMl: effectiveQuantityMl,
      ratePerLiterPaise: effectiveRatePaise,
      amountPaise,
      status: input.status,
      recordedByUserId: actorUserId,
      notes: input.notes.trim(),
    });

    await this.authRepo.writeAuditLog({
      actorUserId,
      action: 'DELIVERY_RECORDED',
      entityType: 'delivery',
      entityId: id,
      summary: `${input.deliveryDate} ${input.session} for ${customer.fullName}: ${input.status} (${effectiveQuantityMl} ml @ ₹${(effectiveRatePaise / 100).toFixed(2)}/L)`,
    });

    return { id, amountPaise, ratePerLiterPaise: effectiveRatePaise };
  }

  async bulkRecordDefaultDeliveries(
    actorUserId: string,
    deliveryDate: string,
    session: DeliverySession
  ): Promise<{ recordedCount: number }> {
    const recordedCount = await this.dairyRepo.bulkInsertUnrecordedDefaults(
      deliveryDate,
      session,
      actorUserId
    );

    if (recordedCount > 0) {
      await this.authRepo.writeAuditLog({
        actorUserId,
        action: 'DELIVERY_BULK_DEFAULT',
        entityType: 'delivery',
        entityId: `${deliveryDate}:${session}`,
        summary: `Marked ${recordedCount} default ${session} deliveries for ${deliveryDate}`,
      });
    }

    return { recordedCount };
  }

  async listMonthlyBills(billingMonth: string): Promise<MonthlyBillRecord[]> {
    return this.dairyRepo.listMonthlyBills(billingMonth);
  }

  async listMonthlyBillsFiltered(filters: {
    billingMonth?: string;
    customerId?: string;
  }): Promise<MonthlyBillRecord[]> {
    return this.dairyRepo.listMonthlyBillsFiltered(filters);
  }

  async generateMonthlyBills(
    actorUserId: string,
    billingMonth: string
  ): Promise<MonthlyBillRecord[]> {
    const bills = await this.dairyRepo.generateMonthlyBills(billingMonth, actorUserId);
    await this.authRepo.writeAuditLog({
      actorUserId,
      action: 'BILLS_GENERATED',
      entityType: 'monthly_bill',
      entityId: billingMonth,
      summary: `Generated/refreshed ${bills.length} monthly bills for ${billingMonth}`,
    });
    return bills;
  }

  async finalizeMonthlyBill(actorUserId: string, billId: string): Promise<MonthlyBillRecord> {
    const bill = await this.dairyRepo.finalizeMonthlyBill(billId);
    await this.authRepo.writeAuditLog({
      actorUserId,
      action: 'BILL_FINALIZED',
      entityType: 'monthly_bill',
      entityId: billId,
      summary: `Finalized ${bill.billingMonth} bill for ${bill.customerName}`,
    });
    return bill;
  }

  async listCashPayments(filters: {
    billingMonth?: string;
    customerId?: string;
  }): Promise<CashPaymentRecord[]> {
    return this.dairyRepo.listCashPayments(filters);
  }

  async recordCashPayment(
    actorUserId: string,
    input: {
      customerId: string;
      billingMonth: string;
      amountPaise: number;
      paymentDate: string;
      notes: string;
      idempotencyKey?: string;
    }
  ): Promise<{ id: string }> {
    const customer = await this.dairyRepo.getCustomerById(input.customerId);
    if (!customer) {
      throw new NotFoundError('Customer not found');
    }

    const result = await this.dairyRepo.recordCashPayment({
      customerId: input.customerId,
      billingMonth: input.billingMonth,
      amountPaise: input.amountPaise,
      paymentDate: input.paymentDate,
      collectedByUserId: actorUserId,
      notes: input.notes.trim(),
      idempotencyKey: input.idempotencyKey,
    });

    await this.authRepo.writeAuditLog({
      actorUserId,
      action: 'CASH_PAYMENT_RECORDED',
      entityType: 'cash_payment',
      entityId: result.id,
      summary: `Recorded ₹${(input.amountPaise / 100).toFixed(2)} cash payment from ${customer.fullName} (${input.billingMonth})`,
    });

    return result;
  }

  async getSummaryReport(date: string, month: string): Promise<SummaryReportData> {
    return this.dairyRepo.getSummaryReport(date, month);
  }
}
