import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { IndianRupee, PlusCircle, Search } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useLanguage } from '../context/LanguageContext';
import {
  ApiClientError,
  listCashPayments,
  listCustomers,
  listMonthlyBills,
  recordCashPayment,
} from '../lib/api-client';
import {
  formatIndianDate,
  formatPaiseToInr,
  getKolkataCurrentMonth,
  getKolkataToday,
  rupeesToPaise,
} from '../lib/format';
import { useNetworkStatus } from '../lib/pwa';

export function CashPaymentsPage() {
  const [searchParams] = useSearchParams();
  const { t } = useLanguage();
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();

  const [customerSearch, setCustomerSearch] = useState('');
  const [customerId, setCustomerId] = useState(searchParams.get('customerId') ?? '');
  const [billingMonth, setBillingMonth] = useState(
    searchParams.get('month') ?? getKolkataCurrentMonth()
  );
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentDate, setPaymentDate] = useState(getKolkataToday());
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => listCustomers(true),
  });

  const billsQuery = useQuery({
    queryKey: ['monthly-bills', billingMonth],
    queryFn: () => listMonthlyBills(billingMonth),
  });

  const paymentsQuery = useQuery({
    queryKey: ['cash-payments', billingMonth],
    queryFn: () => listCashPayments({ month: billingMonth }),
  });

  const mutation = useMutation({
    mutationFn: recordCashPayment,
    onSuccess: async () => {
      setFormError(null);
      setFormSuccess('Cash payment saved to server ledger.');
      setAmountRupees('');
      setNotes('');
      setIdempotencyKey(crypto.randomUUID());
      await queryClient.invalidateQueries({ queryKey: ['cash-payments'] });
      await queryClient.invalidateQueries({ queryKey: ['monthly-bills'] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
    },
    onError: (err) => {
      setFormSuccess(null);
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save cash payment');
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const amountPaise = rupeesToPaise(amountRupees);
    if (!customerId) {
      setFormError('Please select a customer.');
      return;
    }
    if (amountPaise < 100) {
      setFormError('Minimum cash payment is ₹1.00.');
      return;
    }

    mutation.mutate({
      customerId,
      billingMonth,
      amountPaise,
      paymentDate,
      notes,
      idempotencyKey,
    });
  }

  const customers = customersQuery.data?.customers ?? [];
  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.id === customerId
    );
  }, [customers, customerSearch, customerId]);

  const bills = billsQuery.data?.bills ?? [];
  const selectedCustomerBill = bills.find((b) => b.customerId === customerId);
  const payments = paymentsQuery.data?.payments ?? [];
  const totalCollectedPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);
  const totalOutstandingPaise = bills.reduce(
    (sum, b) => sum + (b.balanceDuePaise > 0 ? b.balanceDuePaise : 0),
    0
  );

  return (
    <section className="space-y-4 sm:space-y-5">
      <PageHeader
        title={t.cashPaymentsTitle}
        subtitle="Record cash-only customer collections in ₹."
        badge={
          <StatusBadge
            tone="success"
            label={`${t.monthlyCollections}: ${formatPaiseToInr(totalCollectedPaise)}`}
          />
        }
      />

      <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2">
        <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Collected ({billingMonth})</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-dairy-800">
            {formatPaiseToInr(totalCollectedPaise)}
          </p>
        </div>
        <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Outstanding Bills ({billingMonth})</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-amber-800">
            {formatPaiseToInr(totalOutstandingPaise)}
          </p>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-6"
      >
        <h2 className="text-lg font-bold text-slate-900">{t.recordCashPayment}</h2>

        {formError ? (
          <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
            {formError}
          </div>
        ) : null}
        {formSuccess ? (
          <div
            role="status"
            className="rounded-xl bg-dairy-50 px-4 py-3 text-sm font-medium text-dairy-900"
          >
            {formSuccess}
          </div>
        ) : null}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="pay-customer-search" className="block text-sm font-semibold text-slate-800">
              Find Customer
            </label>
            <div className="relative mt-1">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="pay-customer-search"
                type="search"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                placeholder="Filter customer list by name or phone..."
                className="min-h-11 w-full rounded-xl border border-slate-300 pl-10 pr-3.5 py-2 text-sm"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="pay-customer" className="block text-sm font-semibold text-slate-800">
              Customer *
            </label>
            <select
              id="pay-customer"
              required
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-base"
            >
              <option value="">Select customer...</option>
              {filteredCustomers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} {c.phone ? `(${c.phone})` : ''}
                </option>
              ))}
            </select>

            {selectedCustomerBill ? (
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-dairy-50/70 px-3.5 py-2 text-xs">
                <span className="font-medium text-slate-700">
                  {billingMonth} Balance:{' '}
                  <strong className="text-slate-900">
                    {selectedCustomerBill.balanceDuePaise < 0
                      ? `Advance ${formatPaiseToInr(Math.abs(selectedCustomerBill.balanceDuePaise))}`
                      : formatPaiseToInr(selectedCustomerBill.balanceDuePaise)}
                  </strong>
                </span>
                {selectedCustomerBill.balanceDuePaise > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setAmountRupees(String(selectedCustomerBill.balanceDuePaise / 100))
                    }
                    className="rounded-lg bg-dairy-700 px-2.5 py-1 font-semibold text-white hover:bg-dairy-800"
                  >
                    Fill Full Due
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div>
            <label htmlFor="pay-amount" className="block text-sm font-semibold text-slate-800">
              Cash Amount (₹) *
            </label>
            <input
              id="pay-amount"
              type="number"
              inputMode="decimal"
              min="1"
              step="1"
              required
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              placeholder="e.g. 1800"
              className="mt-1 min-h-14 w-full rounded-xl border border-dairy-200 bg-dairy-50/30 px-4 py-2 text-xl font-bold tabular-nums text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 gap-3.5 min-[420px]:grid-cols-2">
            <div>
              <label htmlFor="pay-month" className="block text-sm font-semibold text-slate-800">
                Billing Month
              </label>
              <input
                id="pay-month"
                type="month"
                required
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm sm:text-base"
              />
            </div>

            <div>
              <label htmlFor="pay-date" className="block text-sm font-semibold text-slate-800">
                Payment Date (IST)
              </label>
              <input
                id="pay-date"
                type="date"
                required
                value={paymentDate}
                onChange={(e) => setPaymentDate(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm sm:text-base"
              />
            </div>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="pay-notes" className="block text-sm font-semibold text-slate-800">
              Note (Optional)
            </label>
            <input
              id="pay-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Received in cash at morning delivery"
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!isOnline || mutation.isPending}
          className="inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-xl bg-dairy-700 px-6 py-3 text-base font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-50 sm:w-auto"
        >
          <PlusCircle className="h-5 w-5" aria-hidden="true" />
          <span>{mutation.isPending ? 'Saving...' : 'Record Cash Payment'}</span>
        </button>
      </form>

      {paymentsQuery.isPending ? (
        <LoadingState title="Loading cash ledger..." message="Fetching recorded cash collections." />
      ) : paymentsQuery.isError ? (
        <ErrorState
          title="Could not load payments"
          message={
            paymentsQuery.error instanceof ApiClientError
              ? paymentsQuery.error.message
              : 'Unable to load payments'
          }
          onRetry={() => void paymentsQuery.refetch()}
        />
      ) : payments.length === 0 ? (
        <EmptyState
          icon={<IndianRupee className="h-7 w-7" aria-hidden="true" />}
          title={`No cash payments recorded for ${billingMonth}`}
          description="Use the form above to record cash collected from a customer."
        />
      ) : (
        <>
          <div className="space-y-2.5 md:hidden">
            {payments.map((payment) => (
              <article
                key={payment.id}
                className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-base font-bold text-slate-900">
                      {payment.customerName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {formatIndianDate(payment.paymentDate)} · By {payment.collectedByName}
                    </p>
                  </div>
                  <p className="shrink-0 text-base font-bold tabular-nums text-dairy-800">
                    {formatPaiseToInr(payment.amountPaise)}
                  </p>
                </div>
                {payment.notes ? (
                  <p className="mt-2 text-xs text-slate-600">{payment.notes}</p>
                ) : null}
              </article>
            ))}
          </div>

          <div className="hidden overflow-x-auto rounded-2xl border border-dairy-100 bg-white shadow-xs md:block">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-dairy-100 bg-dairy-50/70 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3.5">Date</th>
                  <th className="px-4 py-3.5">Customer</th>
                  <th className="px-4 py-3.5">Amount (₹)</th>
                  <th className="px-4 py-3.5">Collected By</th>
                  <th className="px-4 py-3.5">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="px-4 py-3.5 font-medium text-slate-700">
                      {formatIndianDate(payment.paymentDate)}
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-900">
                      {payment.customerName}
                    </td>
                    <td className="px-4 py-3.5 font-bold text-dairy-800">
                      {formatPaiseToInr(payment.amountPaise)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-600">{payment.collectedByName}</td>
                    <td className="px-4 py-3.5 text-slate-500">{payment.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
