import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { ApiErrorResponse, ApiSuccessResponse } from '../src/types/api';

const NATIVE_HEADER = { 'X-My-Dairy-Client': 'android-native' } as const;

describe('Feed, Medicine & Dairy Expense Management Module', () => {
  it('supports seeded categories, animals, scaled unit/price math, unpaid dues, RBAC settings, audit logs, P&L separation, and Excel CSV export', async () => {
    // 1. Setup Owner & Manager
    const setupRes = await SELF.fetch('http://localhost/api/auth/mobile/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...NATIVE_HEADER },
      body: JSON.stringify({
        username: 'owner_exp',
        fullName: 'Ramesh Owner',
        password: 'StrongPassword123!',
      }),
    });
    expect(setupRes.status).toBe(201);
    const ownerAuth = (await setupRes.json()) as ApiSuccessResponse<{
      sessionToken: string;
      csrfToken: string;
    }>;
    const ownerHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ownerAuth.data.sessionToken}`,
      'X-CSRF-Token': ownerAuth.data.csrfToken,
      ...NATIVE_HEADER,
    };

    await SELF.fetch('http://localhost/api/users', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        username: 'mgr_exp',
        fullName: 'Brother Manager',
        password: 'ManagerPassword123!',
        role: 'manager',
      }),
    });

    const mgrLogin = await SELF.fetch('http://localhost/api/auth/mobile/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...NATIVE_HEADER },
      body: JSON.stringify({ username: 'mgr_exp', password: 'ManagerPassword123!' }),
    });
    const mgrAuth = (await mgrLogin.json()) as ApiSuccessResponse<{
      sessionToken: string;
      csrfToken: string;
    }>;
    const mgrHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${mgrAuth.data.sessionToken}`,
      'X-CSRF-Token': mgrAuth.data.csrfToken,
      ...NATIVE_HEADER,
    };

    // 2. Verify all 20 default categories (8 FEED, 6 MEDICINE, 6 OTHER)
    const catListRes = await SELF.fetch('http://localhost/api/expense-categories', {
      headers: ownerHeaders,
    });
    expect(catListRes.status).toBe(200);
    const catListBody = (await catListRes.json()) as ApiSuccessResponse<{
      categories: Array<{ id: string; groupType: string; name: string }>;
    }>;
    expect(catListBody.data.categories.length).toBe(20);
    expect(catListBody.data.categories.filter((c) => c.groupType === 'FEED').length).toBe(8);
    expect(catListBody.data.categories.filter((c) => c.groupType === 'MEDICINE').length).toBe(6);
    expect(catListBody.data.categories.filter((c) => c.groupType === 'OTHER').length).toBe(6);

    // Owner creates custom category; Manager is blocked (403)
    const mgrCatRes = await SELF.fetch('http://localhost/api/expense-categories', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({ groupType: 'FEED', name: 'Silage Maize' }),
    });
    expect(mgrCatRes.status).toBe(403);

    const ownerCatRes = await SELF.fetch('http://localhost/api/expense-categories', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        groupType: 'FEED',
        name: 'Silage Maize',
        teluguName: 'మొక్కజొన్న సైలేజ్',
      }),
    });
    expect(ownerCatRes.status).toBe(201);

    // 3. Register 2 active animals (arbitrary count supported)
    const a1Res = await SELF.fetch('http://localhost/api/animals', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        tagOrName: 'BUF-101 Lakshmi',
        animalType: 'Murrah Buffalo',
        purchaseDate: '2025-05-10',
        notes: 'High yielder',
      }),
    });
    expect(a1Res.status).toBe(201);
    const a1Id = ((await a1Res.json()) as ApiSuccessResponse<{ animal: { id: string } }>).data.animal.id;

    const a2Res = await SELF.fetch('http://localhost/api/animals', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        tagOrName: 'COW-202 Ganga',
        animalType: 'HF Cow',
      }),
    });
    expect(a2Res.status).toBe(201);
    const a2Id = ((await a2Res.json()) as ApiSuccessResponse<{ animal: { id: string } }>).data.animal.id;

    // 4. Create Customer + Delivered Milk Sales (2000 ml @ ₹70/L = ₹140.00 = 14000 paise) + Advance Cash Payment (₹500.00 = 50000 paise)
    const custRes = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        fullName: 'Revenue Customer',
        morningMl: 2000,
        eveningMl: 0,
        ratePerLiterPaise: 7000,
      }),
    });
    const custId = ((await custRes.json()) as ApiSuccessResponse<{ customer: { id: string } }>).data.customer.id;

    const delRes = await SELF.fetch('http://localhost/api/deliveries/bulk', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        date: '2026-12-04',
        session: 'morning',
        deliveries: [{ customer_id: custId, quantity_ml: 2000, status: 'delivered' }],
      }),
    });
    expect(delRes.status).toBe(200);

    // Record ₹500 cash payment (exceeds ₹140 milk bill => creates ₹360 customer advance credit in billing)
    await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({ month: '2026-12' }),
    });
    await SELF.fetch('http://localhost/api/payments', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        customerId: custId,
        billingMonth: '2026-12',
        amountPaise: 50000,
        paymentDate: '2026-12-04',
        idempotencyKey: 'exp-pay-1',
      }),
    });

    // 5. Manager expense creation is blocked initially (managerCanRecordExpenses = false)
    const mgrDeniedExp = await SELF.fetch('http://localhost/api/expenses', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({
        categoryId: 'cat-feed-rice-straw',
        itemName: 'Tractor Rice Straw',
        purchaseDate: '2026-12-04',
        quantityMilli: 1000,
        unit: 'katta',
        unitPricePaise: 4000,
        paymentStatus: 'paid',
      }),
    });
    expect(mgrDeniedExp.status).toBe(403);

    // Owner enables Manager expense recording in Settings
    const enableMgrRes = await SELF.fetch('http://localhost/api/settings', {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ managerCanRecordExpenses: true }),
    });
    expect(enableMgrRes.status).toBe(200);

    // 6. Create Feed expense (1.5 bag Dhana @ ₹60/bag = ₹90.00 = 9000 paise, paid, entire dairy)
    const feedRes = await SELF.fetch('http://localhost/api/expenses', {
      method: 'POST',
      headers: mgrHeaders,
      body: JSON.stringify({
        categoryId: 'cat-feed-concentrate-dhana',
        itemName: 'Godrej Pellets Dhana',
        purchaseDate: '2026-12-04',
        quantityMilli: 1500, // 1.5 bags
        unit: 'bag',
        unitPricePaise: 6000, // ₹60.00
        supplierName: 'Sri Lakshmi Feeds',
        paymentStatus: 'paid',
        animalScope: 'dairy',
      }),
    });
    expect(feedRes.status).toBe(201);
    const feedExp = (
      (await feedRes.json()) as ApiSuccessResponse<{
        expense: { id: string; totalAmountPaise: number; paidAmountPaise: number };
      }>
    ).data.expense;
    expect(feedExp.totalAmountPaise).toBe(9000);
    expect(feedExp.paidAmountPaise).toBe(9000);

    // 7. Create Unpaid Medicine expense shared across 2 animals (2 litre @ ₹15 = ₹30.00 = 3000 paise)
    const medRes = await SELF.fetch('http://localhost/api/expenses', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        categoryId: 'cat-med-supplements',
        itemName: 'Calcium Tonic + Vet Visit',
        purchaseDate: '2026-12-04',
        quantityMilli: 2000, // 2 litre
        unit: 'litre',
        unitPricePaise: 1500, // ₹15.00
        supplierName: '=VetClinic & Agro', // tests formula-injection escaping too!
        paymentStatus: 'unpaid',
        animalScope: 'multiple',
        animalIds: [a1Id, a2Id],
        doctorName: 'Dr. Srinivas',
        treatmentPurpose: 'Post-calving calcium boost',
        followUpDate: '2026-12-11',
      }),
    });
    expect(medRes.status).toBe(201);
    const medExpId = (
      (await medRes.json()) as ApiSuccessResponse<{
        expense: { id: string; totalAmountPaise: number; paidAmountPaise: number };
      }>
    ).data.expense.id;

    // 8. Negative quantity or mismatched total validation -> 400
    const badRes = await SELF.fetch('http://localhost/api/expenses', {
      method: 'POST',
      headers: ownerHeaders,
      body: JSON.stringify({
        categoryId: 'cat-other-electricity',
        itemName: 'Motor Bill',
        purchaseDate: '2026-12-04',
        quantityMilli: -1000,
        unit: 'piece',
        unitPricePaise: 1000,
        paymentStatus: 'paid',
      }),
    });
    expect(badRes.status).toBe(400);
    const badBody = (await badRes.json()) as ApiErrorResponse;
    expect(badBody.error.code).toBe('VALIDATION_ERROR');

    // 9. P&L & Summary Report:
    // Milk sales revenue = 14000 paise (₹140.00), NOT 50000 cash collected!
    // Feed = 9000 (paid), Medicine = 3000 (unpaid => supplier outstanding = 3000)
    // Operating Surplus = 14000 - 9000 - 3000 = 2000 paise (₹20.00)
    // Animal allocation: 3000 / 2 = 1500 paise per animal
    const reportRes = await SELF.fetch(
      'http://localhost/api/reports/expenses/summary?period=month&date=2026-12-04&month=2026-12',
      { headers: mgrHeaders }
    );
    expect(reportRes.status).toBe(200);
    const report = (
      (await reportRes.json()) as ApiSuccessResponse<{
        todaySummary: { feedPaise: number; medicinePaise: number; totalExpensesPaise: number };
        profitAndLoss: {
          milkSalesRevenuePaise: number;
          feedExpensesPaise: number;
          medicineExpensesPaise: number;
          otherExpensesPaise: number;
          totalRecordedExpensesPaise: number;
          operatingSurplusPaise: number;
          cashCollectedPaise: number;
          customerAdvancePaise: number;
          expensesActuallyPaidPaise: number;
          supplierOutstandingPaise: number;
        };
        byAnimal: Array<{ animalId: string; totalAllocatedPaise: number }>;
      }>
    ).data;

    expect(report.todaySummary.feedPaise).toBe(9000);
    expect(report.todaySummary.medicinePaise).toBe(3000);
    expect(report.profitAndLoss.milkSalesRevenuePaise).toBe(14000);
    expect(report.profitAndLoss.operatingSurplusPaise).toBe(2000);
    expect(report.profitAndLoss.cashCollectedPaise).toBe(50000);
    expect(report.profitAndLoss.customerAdvancePaise).toBe(36000);
    expect(report.profitAndLoss.expensesActuallyPaidPaise).toBe(9000);
    expect(report.profitAndLoss.supplierOutstandingPaise).toBe(3000);
    expect(report.byAnimal.find((a) => a.animalId === a1Id)?.totalAllocatedPaise).toBe(1500);
    expect(report.byAnimal.find((a) => a.animalId === a2Id)?.totalAllocatedPaise).toBe(1500);

    // 10. RBAC + Editing + Finalize Lock + Audit Logs
    const mgrEditBlocked = await SELF.fetch(`http://localhost/api/expenses/${medExpId}`, {
      method: 'PATCH',
      headers: mgrHeaders,
      body: JSON.stringify({ paymentStatus: 'paid' }),
    });
    expect(mgrEditBlocked.status).toBe(403);

    // Owner marks medicine expense paid and finalizes
    const ownerMarkPaid = await SELF.fetch(`http://localhost/api/expenses/${medExpId}`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ paymentStatus: 'paid', isFinalized: true }),
    });
    expect(ownerMarkPaid.status).toBe(200);

    // Finalized expense rejects edit (409) and delete (409)
    const editLocked = await SELF.fetch(`http://localhost/api/expenses/${medExpId}`, {
      method: 'PATCH',
      headers: ownerHeaders,
      body: JSON.stringify({ notes: 'Silent tamper attempt' }),
    });
    expect(editLocked.status).toBe(409);

    const deleteLocked = await SELF.fetch(`http://localhost/api/expenses/${medExpId}`, {
      method: 'DELETE',
      headers: ownerHeaders,
    });
    expect(deleteLocked.status).toBe(409);

    // Detail endpoint includes expense_audit_logs with CREATE + FINALIZE history
    const detailRes = await SELF.fetch(`http://localhost/api/expenses/${medExpId}`, {
      headers: ownerHeaders,
    });
    expect(detailRes.status).toBe(200);
    const detailBody = (await detailRes.json()) as ApiSuccessResponse<{
      auditLogs: Array<{ action: string }>;
    }>;
    expect(detailBody.data.auditLogs.map((l) => l.action)).toContain('CREATE');
    expect(detailBody.data.auditLogs.map((l) => l.action)).toContain('FINALIZE');

    // 11. Excel CSV Export: Manager blocked (403), Owner succeeds with BOM + sanitized formula cells
    const mgrExportRes = await SELF.fetch(
      'http://localhost/api/reports/expenses/export?type=pnl&month=2026-12',
      { headers: mgrHeaders }
    );
    expect(mgrExportRes.status).toBe(403);

    const medExportRes = await SELF.fetch(
      'http://localhost/api/reports/expenses/export?type=medicine&month=2026-12',
      { headers: ownerHeaders }
    );
    expect(medExportRes.status).toBe(200);
    const medBytes = new Uint8Array(await medExportRes.arrayBuffer());
    expect(medBytes[0]).toBe(0xef);
    expect(medBytes[1]).toBe(0xbb);
    expect(medBytes[2]).toBe(0xbf);
    const medCsv = new TextDecoder('utf-8').decode(medBytes.slice(3));
    expect(medCsv).toContain("'=VetClinic & Agro");
    expect(medCsv).toContain('Dr. Srinivas');

    const pnlExportRes = await SELF.fetch(
      'http://localhost/api/reports/expenses/export?type=pnl&month=2026-12',
      { headers: ownerHeaders }
    );
    expect(pnlExportRes.status).toBe(200);
    const pnlCsv = await pnlExportRes.text();
    expect(pnlCsv).toContain('Operating Surplus');
    expect(pnlCsv).toContain('20.00');
  });
});
