import { env, SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { ApiSuccessResponse } from '../src/types/api';

function extractCookie(response: Response): string {
  const setCookie = response.headers.get('Set-Cookie') ?? '';
  const match = setCookie.match(/my_dairy_session=([^;]+)/);
  if (!match || !match[1]) {
    throw new Error('Missing session cookie');
  }
  return `my_dairy_session=${match[1]}`;
}

function sqlLiteral(val: unknown): string {
  if (val === null || val === undefined) {
    return 'NULL';
  }
  if (typeof val === 'number') {
    return String(val);
  }
  return `'${String(val).replace(/'/g, "''")}'`;
}

describe('Database Backup Export & Restore Consistency', () => {
  it('exports all business tables and restores them cleanly with zero reconciliation drift', async () => {
    // 1. Seed business data through real API routes
    const setupRes = await SELF.fetch('http://localhost/api/auth/setup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'backup_owner',
        fullName: 'Backup Owner',
        password: 'BackupPassword123!',
      }),
    });
    expect(setupRes.status).toBe(201);
    const cookie = extractCookie(setupRes);
    const csrf = ((await setupRes.json()) as ApiSuccessResponse<{ csrfToken: string }>).data
      .csrfToken;

    const custRes = await SELF.fetch('http://localhost/api/customers', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        fullName: 'Backup Test Customer',
        phone: '9998887776',
        morningMl: 2000,
        eveningMl: 1000,
        ratePerLiterPaise: 6200,
      }),
    });
    const customerId = ((await custRes.json()) as ApiSuccessResponse<{ customer: { id: string } }>)
      .data.customer.id;

    await SELF.fetch('http://localhost/api/deliveries', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        customerId,
        deliveryDate: '2026-12-03',
        session: 'morning',
        quantityMl: 2000,
        status: 'delivered',
      }),
    });

    await SELF.fetch('http://localhost/api/billing/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({ month: '2026-12' }),
    });

    await SELF.fetch('http://localhost/api/payments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: cookie,
        'X-CSRF-Token': csrf,
      },
      body: JSON.stringify({
        customerId,
        billingMonth: '2026-12',
        amountPaise: 5000,
        paymentDate: '2026-12-03',
        notes: 'Backup test payment',
        idempotencyKey: 'backup-pay-001',
      }),
    });

    // 2. Export logical SQL INSERT statements in foreign-key dependency order
    const tablesInOrder = [
      'dairy_settings',
      'users',
      'sessions',
      'customers',
      'customer_rate_history',
      'deliveries',
      'monthly_bills',
      'cash_payments',
      'audit_logs',
    ] as const;

    const exportedStatements: string[] = [];
    const expectedCounts: Record<string, number> = {};

    for (const table of tablesInOrder) {
      const { results } = await env.DB.prepare(`SELECT * FROM ${table}`).all<
        Record<string, unknown>
      >();
      expectedCounts[table] = results.length;
      for (const row of results) {
        const cols = Object.keys(row);
        const vals = cols.map((c) => sqlLiteral(row[c]));
        exportedStatements.push(
          `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${vals.join(', ')});`
        );
      }
    }

    expect(expectedCounts.customers).toBe(1);
    expect(expectedCounts.customer_rate_history).toBe(1);
    expect(expectedCounts.deliveries).toBe(1);
    expect(expectedCounts.monthly_bills).toBe(1);
    expect(expectedCounts.cash_payments).toBe(1);

    // 3. Wipe business tables (reverse FK order) to simulate clean restore target
    for (const table of [...tablesInOrder].reverse()) {
      await env.DB.prepare(`DELETE FROM ${table}`).run();
    }

    const wipedCount = await env.DB.prepare('SELECT COUNT(*) AS total FROM customers').first<{
      total: number;
    }>();
    expect(wipedCount?.total).toBe(0);

    // 4. Restore from exported SQL statements
    await env.DB.batch(exportedStatements.map((sql) => env.DB.prepare(sql)));

    // 5. Verify exact row counts and reconciled bill numbers after restore
    for (const table of tablesInOrder) {
      const row = await env.DB.prepare(`SELECT COUNT(*) AS total FROM ${table}`).first<{
        total: number;
      }>();
      expect(row?.total).toBe(expectedCounts[table]);
    }

    const restoredBill = await env.DB.prepare(
      'SELECT milk_amount_paise, cash_paid_paise, balance_due_paise, status FROM monthly_bills WHERE customer_id = ?1'
    )
      .bind(customerId)
      .first<{
        milk_amount_paise: number;
        cash_paid_paise: number;
        balance_due_paise: number;
        status: string;
      }>();

    expect(restoredBill).toEqual({
      milk_amount_paise: 12400, // 2.0 L * ₹62/L = ₹124.00
      cash_paid_paise: 5000, // ₹50.00
      balance_due_paise: 7400, // ₹74.00
      status: 'open',
    });
  });
});
