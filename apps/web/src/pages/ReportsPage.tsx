import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download, SkipForward } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  ApiClientError,
  getDeliveries,
  getSummaryReport,
  listMonthlyBills,
} from '../lib/api-client';
import {
  formatIndianDate,
  formatMlToLiters,
  formatPaiseToInr,
  getKolkataCurrentMonth,
  getKolkataToday,
} from '../lib/format';

export function ReportsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isOwner = user?.role === 'owner';
  const [date, setDate] = useState(() => getKolkataToday());
  const [month, setMonth] = useState(() => getKolkataCurrentMonth());

  const summaryQuery = useQuery({
    queryKey: ['summary-report', date, month],
    queryFn: () => getSummaryReport({ date, month }),
  });

  const billsQuery = useQuery({
    queryKey: ['monthly-bills', month],
    queryFn: () => listMonthlyBills(month),
  });

  const morningQuery = useQuery({
    queryKey: ['deliveries', date, 'morning'],
    queryFn: () => getDeliveries(date, 'morning'),
  });

  const eveningQuery = useQuery({
    queryKey: ['deliveries', date, 'evening'],
    queryFn: () => getDeliveries(date, 'evening'),
  });

  const missedDeliveries = useMemo(() => {
    const morningSkipped = (morningQuery.data?.items ?? [])
      .filter((item) => item.status === 'skipped')
      .map((item) => ({ ...item, session: 'Morning' as const }));
    const eveningSkipped = (eveningQuery.data?.items ?? [])
      .filter((item) => item.status === 'skipped')
      .map((item) => ({ ...item, session: 'Evening' as const }));
    return [...morningSkipped, ...eveningSkipped];
  }, [morningQuery.data, eveningQuery.data]);

  function handleExportCsv() {
    const bills = billsQuery.data?.bills ?? [];
    const header = [
      'Customer',
      'Phone',
      'Month',
      'Morning Liters',
      'Evening Liters',
      'Total Liters',
      'Milk Amount (INR)',
      'Previous Due (INR)',
      'Cash Paid (INR)',
      'Balance Due (INR)',
      'Status',
    ];
    const rows = bills.map((b) => [
      `"${b.customerName.replace(/"/g, '""')}"`,
      `"${b.customerPhone}"`,
      b.billingMonth,
      (b.morningMl / 1000).toFixed(2),
      (b.eveningMl / 1000).toFixed(2),
      (b.totalMl / 1000).toFixed(2),
      (b.milkAmountPaise / 100).toFixed(2),
      (b.previousDuePaise / 100).toFixed(2),
      (b.cashPaidPaise / 100).toFixed(2),
      (b.balanceDuePaise / 100).toFixed(2),
      b.status,
    ]);

    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `my-dairy-bills-${month}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  const summary = summaryQuery.data;
  const bills = billsQuery.data?.bills ?? [];

  return (
    <section className="space-y-5">
      <PageHeader
        title={t.reportsTitle}
        subtitle="Daily deliveries, missed routes, and monthly ₹ sales vs collection."
        badge={<StatusBadge tone="neutral" label={month} />}
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <input
              type="date"
              aria-label="Report date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="min-h-12 rounded-xl border border-dairy-200 bg-white px-3 py-2 text-sm font-semibold"
            />
            <input
              type="month"
              aria-label="Report month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="min-h-12 rounded-xl border border-dairy-200 bg-white px-3 py-2 text-sm font-semibold"
            />
            {isOwner && bills.length > 0 ? (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-dairy-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dairy-800"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
            ) : null}
          </div>
        }
      />

      {summaryQuery.isPending ? (
        <LoadingState title="Loading reports..." message="Aggregating deliveries and cash collections." />
      ) : summaryQuery.isError ? (
        <ErrorState
          title="Could not load report"
          message={
            summaryQuery.error instanceof ApiClientError
              ? summaryQuery.error.message
              : 'Unable to load summary report'
          }
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : summary ? (
        <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              {t.morning} ({formatIndianDate(summary.date)})
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {formatMlToLiters(summary.todayMorning.litersMl)}
            </p>
            <p className="mt-1 text-sm text-dairy-800">
              {formatPaiseToInr(summary.todayMorning.amountPaise)}
            </p>
          </div>

          <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-5">
            <p className="text-xs font-medium text-slate-500">
              {t.evening} ({formatIndianDate(summary.date)})
            </p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {formatMlToLiters(summary.todayEvening.litersMl)}
            </p>
            <p className="mt-1 text-sm text-dairy-800">
              {formatPaiseToInr(summary.todayEvening.amountPaise)}
            </p>
          </div>

          <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-slate-500">Monthly Volume ({summary.month})</p>
              <BarChart3 className="h-4 w-4 text-dairy-700" aria-hidden="true" />
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {formatMlToLiters(summary.monthly.totalMl)}
            </p>
            <p className="mt-1 text-sm text-slate-600">
              Active customers: {summary.activeCustomers}
            </p>
          </div>

          <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-5">
            <p className="text-xs font-medium text-slate-500">Monthly Sales</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
              {formatPaiseToInr(summary.monthly.milkAmountPaise)}
            </p>
          </div>

          <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-5">
            <p className="text-xs font-medium text-slate-500">Cash Collected ({summary.month})</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-dairy-800">
              {formatPaiseToInr(summary.monthly.cashCollectedPaise)}
            </p>
          </div>

          <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-5">
            <p className="text-xs font-medium text-slate-500">Outstanding Balance</p>
            <p className="mt-2 text-2xl font-bold tabular-nums text-amber-800">
              {formatPaiseToInr(summary.monthly.outstandingBalancePaise)}
            </p>
          </div>
        </div>
      ) : null}

      <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SkipForward className="h-5 w-5 text-amber-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900 sm:text-lg">
              Missed / Skipped Deliveries ({formatIndianDate(date)})
            </h2>
          </div>
          <StatusBadge
            tone={missedDeliveries.length > 0 ? 'warning' : 'success'}
            label={`${missedDeliveries.length} Skipped`}
          />
        </div>

        {missedDeliveries.length === 0 ? (
          <p className="mt-3 text-sm text-slate-600">
            No missed or skipped deliveries recorded for {formatIndianDate(date)}.
          </p>
        ) : (
          <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {missedDeliveries.map((item) => (
              <div
                key={`${item.customerId}-${item.session}`}
                className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/60 px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-slate-900">{item.customerName}</p>
                  <p className="text-xs text-slate-600">
                    {item.session} · Default {formatMlToLiters(item.defaultQuantityMl)}
                    {item.notes ? ` · ${item.notes}` : ''}
                  </p>
                </div>
                <StatusBadge tone="warning" label={item.session} />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="space-y-3">
        <h2 className="text-base font-bold text-slate-900 sm:text-lg">
          Customer-Wise Monthly Summary ({month})
        </h2>

        {bills.length === 0 ? (
          <EmptyState
            title={`No customer bills generated for ${month}`}
            description="Generate bills from Monthly Billing to view customer-wise monthly sales and collections."
          />
        ) : (
          <>
            <div className="space-y-2.5 md:hidden">
              {bills.map((bill) => (
                <article
                  key={bill.id}
                  className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold text-slate-900">
                        {bill.customerName}
                      </h3>
                      <p className="text-xs text-slate-500">
                        {formatMlToLiters(bill.totalMl)} delivered
                      </p>
                    </div>
                    <StatusBadge
                      tone={bill.status === 'paid' ? 'success' : 'neutral'}
                      label={bill.status.toUpperCase()}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div>
                      <span className="block text-slate-500">Milk ₹</span>
                      <span className="font-semibold text-slate-900">
                        {formatPaiseToInr(bill.milkAmountPaise)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-500">Paid</span>
                      <span className="font-semibold text-dairy-800">
                        {formatPaiseToInr(bill.cashPaidPaise)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-slate-500">Balance</span>
                      <span className="font-bold text-slate-900">
                        {bill.balanceDuePaise < 0
                          ? `Adv ${formatPaiseToInr(Math.abs(bill.balanceDuePaise))}`
                          : formatPaiseToInr(bill.balanceDuePaise)}
                      </span>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            <div className="hidden overflow-x-auto rounded-2xl border border-dairy-100 bg-white shadow-xs md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-dairy-100 bg-dairy-50/70 text-xs font-semibold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-3.5">Customer</th>
                    <th className="px-4 py-3.5">Total Liters</th>
                    <th className="px-4 py-3.5">Milk ₹</th>
                    <th className="px-4 py-3.5">Cash Paid</th>
                    <th className="px-4 py-3.5">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {bills.map((bill) => (
                    <tr key={bill.id}>
                      <td className="px-4 py-3.5 font-semibold text-slate-900">
                        {bill.customerName}
                      </td>
                      <td className="px-4 py-3.5">{formatMlToLiters(bill.totalMl)}</td>
                      <td className="px-4 py-3.5">{formatPaiseToInr(bill.milkAmountPaise)}</td>
                      <td className="px-4 py-3.5 font-medium text-dairy-800">
                        {formatPaiseToInr(bill.cashPaidPaise)}
                      </td>
                      <td className="px-4 py-3.5 font-bold text-slate-900">
                        {bill.balanceDuePaise < 0
                          ? `Advance ${formatPaiseToInr(Math.abs(bill.balanceDuePaise))}`
                          : formatPaiseToInr(bill.balanceDuePaise)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
