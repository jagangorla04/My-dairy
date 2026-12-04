import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, CheckCircle2, Eye, IndianRupee, ReceiptText, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  ApiClientError,
  finalizeMonthlyBill,
  generateMonthlyBills,
  getSettings,
  listMonthlyBills,
  type MonthlyBillRecord,
} from '../lib/api-client';
import { formatMlToLiters, formatPaiseToInr, getKolkataCurrentMonth } from '../lib/format';
import { useNetworkStatus } from '../lib/pwa';

function BillBalanceDisplay({ balanceDuePaise }: { balanceDuePaise: number }) {
  if (balanceDuePaise < 0) {
    return (
      <span className="font-bold text-dairy-800">
        Advance {formatPaiseToInr(Math.abs(balanceDuePaise))}
      </span>
    );
  }
  return <span className="font-bold text-slate-900">{formatPaiseToInr(balanceDuePaise)}</span>;
}

function BillStatusBadge({ status }: { status: MonthlyBillRecord['status'] }) {
  const tone =
    status === 'paid' ? 'success' : status === 'finalized' ? 'warning' : 'neutral';
  return <StatusBadge tone={tone} label={status.toUpperCase()} />;
}

export function MonthlyBillingPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isOwner = user?.role === 'owner';
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();

  const [month, setMonth] = useState<string>(() => getKolkataCurrentMonth());
  const [actionError, setActionError] = useState<string | null>(null);
  const [selectedBill, setSelectedBill] = useState<MonthlyBillRecord | null>(null);
  const [confirmFinalizeBill, setConfirmFinalizeBill] = useState<MonthlyBillRecord | null>(null);

  const billsQuery = useQuery({
    queryKey: ['monthly-bills', month],
    queryFn: () => listMonthlyBills(month),
  });

  const settingsQuery = useQuery({
    queryKey: ['dairy-settings'],
    queryFn: getSettings,
  });

  const generateMutation = useMutation({
    mutationFn: generateMonthlyBills,
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['monthly-bills', month] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to generate bills');
    },
  });

  const finalizeMutation = useMutation({
    mutationFn: finalizeMonthlyBill,
    onSuccess: async (res) => {
      setActionError(null);
      setConfirmFinalizeBill(null);
      if (selectedBill?.id === res.bill.id) {
        setSelectedBill(res.bill);
      }
      await queryClient.invalidateQueries({ queryKey: ['monthly-bills', month] });
    },
    onError: (err) => {
      setConfirmFinalizeBill(null);
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to finalize bill');
    },
  });

  const bills = billsQuery.data?.bills ?? [];
  const totalBilledPaise = bills.reduce((sum, b) => sum + b.milkAmountPaise, 0);
  const totalBalancePaise = bills.reduce(
    (sum, b) => sum + (b.balanceDuePaise > 0 ? b.balanceDuePaise : 0),
    0
  );

  return (
    <section className="space-y-4 sm:space-y-5">
      <PageHeader
        title={t.monthlyBillingTitle}
        subtitle="Customer-wise monthly ₹ bills, carried-forward balances, and finalization."
        badge={<StatusBadge tone="neutral" label={month} />}
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <label className="flex items-center justify-between gap-2 rounded-xl border border-dairy-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700">
              <span>Month</span>
              <input
                type="month"
                aria-label="Billing month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="min-h-10 bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
              />
            </label>

            {isOwner ? (
              <button
                type="button"
                disabled={!isOnline || generateMutation.isPending}
                onClick={() => generateMutation.mutate(month)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-dairy-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-50"
              >
                <Calculator className="h-4 w-4" aria-hidden="true" />
                <span>
                  {generateMutation.isPending ? 'Calculating...' : t.generateBills}
                </span>
              </button>
            ) : null}
          </div>
        }
      />

      {actionError ? (
        <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
          {actionError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-3">
        <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Customer Bills</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">{bills.length}</p>
        </div>
        <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Month Milk Billed</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-dairy-800">
            {formatPaiseToInr(totalBilledPaise)}
          </p>
        </div>
        <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Balance Due</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-900">
            {formatPaiseToInr(totalBalancePaise)}
          </p>
        </div>
      </div>

      {billsQuery.isPending ? (
        <LoadingState title="Loading monthly bills..." message={`Reading bills for ${month}.`} />
      ) : billsQuery.isError ? (
        <ErrorState
          title="Could not load bills"
          message={
            billsQuery.error instanceof ApiClientError ? billsQuery.error.message : 'Unable to load bills'
          }
          onRetry={() => void billsQuery.refetch()}
        />
      ) : bills.length === 0 ? (
        <EmptyState
          icon={<ReceiptText className="h-7 w-7" aria-hidden="true" />}
          title={`No bills generated for ${month}`}
          description={
            isOwner
              ? 'Tap "Generate / Refresh Bills" to calculate monthly totals from recorded morning and evening deliveries.'
              : 'Ask the Owner to generate monthly bills once deliveries are recorded.'
          }
        />
      ) : (
        <>
          <div className="space-y-3 md:hidden">
            {bills.map((bill) => (
              <article
                key={bill.id}
                className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-base font-bold text-slate-900">
                      {bill.customerName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Total: {formatMlToLiters(bill.totalMl)} (M: {formatMlToLiters(bill.morningMl)} ·
                      E: {formatMlToLiters(bill.eveningMl)})
                    </p>
                  </div>
                  <BillStatusBadge status={bill.status} />
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <div>
                    <span className="block text-slate-500">Milk Amount</span>
                    <span className="font-semibold text-slate-900">
                      {formatPaiseToInr(bill.milkAmountPaise)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Prev Due</span>
                    <span className="font-semibold text-slate-900">
                      {formatPaiseToInr(bill.previousDuePaise)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Cash Paid</span>
                    <span className="font-semibold text-dairy-800">
                      {formatPaiseToInr(bill.cashPaidPaise)}
                    </span>
                  </div>
                  <div>
                    <span className="block text-slate-500">Balance</span>
                    <BillBalanceDisplay balanceDuePaise={bill.balanceDuePaise} />
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedBill(bill)}
                    className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Details</span>
                  </button>

                  {isOwner && bill.status === 'open' ? (
                    <button
                      type="button"
                      disabled={!isOnline || finalizeMutation.isPending}
                      onClick={() => setConfirmFinalizeBill(bill)}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-dairy-200 bg-dairy-50 px-3 py-2 text-xs font-semibold text-dairy-900 hover:bg-dairy-100 disabled:opacity-50"
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Finalize</span>
                    </button>
                  ) : null}

                  {bill.balanceDuePaise > 0 ? (
                    <Link
                      to={`/payments?customerId=${encodeURIComponent(bill.customerId)}&month=${encodeURIComponent(bill.billingMonth)}`}
                      className="inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-dairy-700 px-3 py-2 text-xs font-semibold text-white hover:bg-dairy-800"
                    >
                      <IndianRupee className="h-4 w-4" aria-hidden="true" />
                      <span>Collect Cash</span>
                    </Link>
                  ) : null}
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
                  <th className="px-4 py-3.5">Prev Due</th>
                  <th className="px-4 py-3.5">Cash Paid</th>
                  <th className="px-4 py-3.5">Balance Due</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bills.map((bill) => (
                  <tr key={bill.id}>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-slate-900">{bill.customerName}</p>
                      <p className="text-xs text-slate-500">
                        M: {formatMlToLiters(bill.morningMl)} · E: {formatMlToLiters(bill.eveningMl)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-800">
                      {formatMlToLiters(bill.totalMl)}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-slate-800">
                      {formatPaiseToInr(bill.milkAmountPaise)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">
                      {formatPaiseToInr(bill.previousDuePaise)}
                    </td>
                    <td className="px-4 py-3.5 font-medium text-dairy-800">
                      {formatPaiseToInr(bill.cashPaidPaise)}
                    </td>
                    <td className="px-4 py-3.5">
                      <BillBalanceDisplay balanceDuePaise={bill.balanceDuePaise} />
                    </td>
                    <td className="px-4 py-3.5">
                      <BillStatusBadge status={bill.status} />
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedBill(bill)}
                          className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Details</span>
                        </button>
                        {isOwner && bill.status === 'open' ? (
                          <button
                            type="button"
                            disabled={!isOnline || finalizeMutation.isPending}
                            onClick={() => setConfirmFinalizeBill(bill)}
                            className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-dairy-200 bg-dairy-50 px-3 py-1.5 text-xs font-semibold text-dairy-900 hover:bg-dairy-100 disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Finalize</span>
                          </button>
                        ) : null}
                        {bill.balanceDuePaise > 0 ? (
                          <Link
                            to={`/payments?customerId=${encodeURIComponent(bill.customerId)}&month=${encodeURIComponent(bill.billingMonth)}`}
                            className="inline-flex min-h-10 items-center gap-1 rounded-lg bg-dairy-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-dairy-800"
                          >
                            <IndianRupee className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Collect Cash</span>
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {selectedBill ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Bill details for ${selectedBill.customerName}`}
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-safe shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <p className="text-xs font-semibold uppercase text-dairy-700">
                  {settingsQuery.data?.settings.dairyName ?? 'My Dairy'} · {selectedBill.billingMonth}
                </p>
                <h2 className="mt-0.5 text-lg font-bold text-slate-900">
                  {selectedBill.customerName}
                </h2>
                {selectedBill.customerPhone ? (
                  <p className="text-xs text-slate-500">{selectedBill.customerPhone}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setSelectedBill(null)}
                aria-label="Close bill details"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <dl className="mt-4 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-600">Morning Milk</dt>
                <dd className="font-semibold text-slate-900">
                  {formatMlToLiters(selectedBill.morningMl)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Evening Milk</dt>
                <dd className="font-semibold text-slate-900">
                  {formatMlToLiters(selectedBill.eveningMl)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Total Delivered</dt>
                <dd className="font-bold text-slate-900">
                  {formatMlToLiters(selectedBill.totalMl)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-100 pt-2">
                <dt className="text-slate-600">Milk Charges</dt>
                <dd className="font-semibold text-slate-900">
                  {formatPaiseToInr(selectedBill.milkAmountPaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Previous Month Balance</dt>
                <dd className="font-semibold text-slate-900">
                  {formatPaiseToInr(selectedBill.previousDuePaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Total Payable</dt>
                <dd className="font-semibold text-slate-900">
                  {formatPaiseToInr(selectedBill.totalDuePaise)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-600">Cash Paid</dt>
                <dd className="font-semibold text-dairy-800">
                  {formatPaiseToInr(selectedBill.cashPaidPaise)}
                </dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2.5 text-base">
                <dt className="font-bold text-slate-900">Net Balance</dt>
                <dd>
                  <BillBalanceDisplay balanceDuePaise={selectedBill.balanceDuePaise} />
                </dd>
              </div>
            </dl>

            {settingsQuery.data?.settings.billFooterNote ? (
              <p className="mt-4 rounded-xl bg-dairy-50/70 p-3 text-xs text-slate-600">
                {settingsQuery.data.settings.billFooterNote}
              </p>
            ) : null}

            <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:justify-end">
              {selectedBill.balanceDuePaise > 0 ? (
                <Link
                  to={`/payments?customerId=${encodeURIComponent(selectedBill.customerId)}&month=${encodeURIComponent(selectedBill.billingMonth)}`}
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-dairy-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-dairy-800"
                >
                  <IndianRupee className="h-4 w-4" aria-hidden="true" />
                  <span>Record Cash Payment</span>
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        isOpen={Boolean(confirmFinalizeBill)}
        title={`Finalize ${confirmFinalizeBill?.billingMonth} Bill?`}
        description={`Finalizing the bill for ${confirmFinalizeBill?.customerName} locks deliveries for ${confirmFinalizeBill?.billingMonth} so historical totals cannot accidentally change.`}
        confirmLabel="Finalize Bill"
        isBusy={finalizeMutation.isPending}
        onCancel={() => setConfirmFinalizeBill(null)}
        onConfirm={() => {
          if (confirmFinalizeBill) {
            finalizeMutation.mutate(confirmFinalizeBill.id);
          }
        }}
      />
    </section>
  );
}
