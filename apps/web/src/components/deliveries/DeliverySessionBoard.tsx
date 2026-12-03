import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Check,
  CheckCheck,
  Lock,
  Minus,
  Moon,
  Plus,
  Search,
  SkipForward,
  Sun,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ApiClientError,
  bulkRecordDefaultDeliveries,
  getDeliveries,
  listMonthlyBills,
  recordDelivery,
  type DeliverySession,
  type SessionDeliveryItem,
} from '../../lib/api-client';
import {
  calculateDeliveryAmountPaise,
  formatIndianDate,
  formatMlDual,
  formatMlToLiters,
  formatPaiseToInr,
  formatQuickQuantityLabel,
  getKolkataToday,
  getTeluguQuantityLabel,
  isValidMilkQuantityMl,
  MILK_STEP_ML,
  parseQuantityInputToMl,
  QUICK_MILK_QUANTITIES_ML,
} from '../../lib/format';
import { useNetworkStatus } from '../../lib/pwa';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { PageHeader } from '../ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../ui/StateViews';
import { StatusBadge } from '../ui/StatusBadge';

interface DeliverySessionBoardProps {
  session: DeliverySession;
  title: string;
  subtitle: string;
}

function formatInputForUnit(ml: number, unit: 'ml' | 'L'): string {
  if (unit === 'ml') {
    return String(ml);
  }
  const whole = Math.trunc(ml / 1000);
  const rem = ml % 1000;
  if (rem === 0) {
    return String(whole);
  }
  return `${whole}.${String(rem).padStart(3, '0').replace(/0+$/, '')}`;
}

function DeliveryRowCard({
  item,
  deliveryDate,
  session,
  isOnline,
  isMonthLocked,
  onSave,
  isSavingThisRow,
  isRecentlySaved,
}: {
  item: SessionDeliveryItem;
  deliveryDate: string;
  session: DeliverySession;
  isOnline: boolean;
  isMonthLocked: boolean;
  onSave: (payload: {
    customerId: string;
    deliveryDate: string;
    session: DeliverySession;
    quantityMl: number;
    status: 'delivered' | 'skipped';
    notes: string;
  }) => void;
  isSavingThisRow: boolean;
  isRecentlySaved: boolean;
}) {
  const initialMl = item.quantityMl ?? item.defaultQuantityMl;
  const [unit, setUnit] = useState<'ml' | 'L'>('ml');
  const [inputText, setInputText] = useState<string>(() => formatInputForUnit(initialMl, 'ml'));

  useEffect(() => {
    const nextMl = item.quantityMl ?? item.defaultQuantityMl;
    setInputText(formatInputForUnit(nextMl, unit));
  }, [item.quantityMl, item.defaultQuantityMl, unit]);

  const parsedMl = parseQuantityInputToMl(inputText, unit);
  const isValidStep = isValidMilkQuantityMl(parsedMl);
  const validDraftMl = isValidStep ? parsedMl : null;
  const canDeliver = validDraftMl !== null && validDraftMl >= MILK_STEP_ML;
  const canSkip = parsedMl === null || isValidStep;

  const applicableRatePaise = item.ratePerLiterPaise;
  const previewAmountPaise =
    validDraftMl !== null ? calculateDeliveryAmountPaise(validDraftMl, applicableRatePaise) : null;
  const teluguLabel = validDraftMl !== null ? getTeluguQuantityLabel(validDraftMl) : null;
  const isZeroOrLess = parsedMl !== null && parsedMl <= 0;

  const setExactMl = (nextMl: number) => {
    const clamped = Math.max(0, Math.min(100_000, nextMl));
    setInputText(formatInputForUnit(clamped, unit));
  };

  const adjustMl = (delta: number) => {
    const base = validDraftMl ?? item.quantityMl ?? item.defaultQuantityMl;
    const snappedBase = Math.round(base / MILK_STEP_ML) * MILK_STEP_ML;
    setExactMl(snappedBase + delta);
  };

  const handleToggleUnit = () => {
    const nextUnit: 'ml' | 'L' = unit === 'ml' ? 'L' : 'ml';
    if (parsedMl !== null) {
      setInputText(formatInputForUnit(parsedMl, nextUnit));
    }
    setUnit(nextUnit);
  };

  const disabled = !isOnline || isSavingThisRow || isMonthLocked;

  let validationMessage: string | null = null;
  if (inputText.trim() !== '') {
    if (parsedMl === null || !isValidStep) {
      validationMessage =
        'Enter a non-negative multiple of 250 ml (e.g. 250 ml, 500 ml, 750 ml, 1 L, 1.25 L).';
    } else if (parsedMl === 0 && item.status !== 'skipped') {
      validationMessage = '0 ml is only allowed for Skipped deliveries. Tap Skip or select ≥ 250 ml.';
    }
  } else {
    validationMessage = 'Enter a quantity in 250 ml increments.';
  }

  const statusBadge =
    item.status === 'delivered' ? (
      <StatusBadge
        tone="success"
        label={`Delivered ${formatMlToLiters(item.quantityMl ?? 0)} · ${formatPaiseToInr(item.amountPaise ?? 0)}`}
      />
    ) : item.status === 'skipped' ? (
      <StatusBadge tone="warning" label="Missed / Skipped" />
    ) : (
      <StatusBadge tone="neutral" label="Pending" />
    );

  return (
    <article className="rounded-2xl border border-dairy-100 bg-white p-3.5 shadow-xs sm:p-4">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-bold text-slate-900">{item.customerName}</h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Default: <span className="font-semibold">{formatMlDual(item.defaultQuantityMl)}</span>{' '}
              · Rate: <span className="font-semibold">{formatPaiseToInr(applicableRatePaise)}/L</span>
              {item.address ? ` · ${item.address}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {statusBadge}
            {isMonthLocked ? (
              <StatusBadge
                tone="neutral"
                label="Month Locked"
                icon={<Lock className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />}
              />
            ) : null}
            {isRecentlySaved ? <StatusBadge tone="success" label="Saved" /> : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-dairy-50/70 px-3 py-2 text-xs sm:px-3.5 sm:py-2.5 sm:text-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-600">Quantity:</span>
            <strong
              aria-label={`Selected quantity for ${item.customerName}`}
              className="text-dairy-900"
            >
              {validDraftMl !== null ? formatMlDual(validDraftMl) : 'Invalid'}
            </strong>
            {teluguLabel ? (
              <span
                aria-label={`Telugu quantity description for ${item.customerName}`}
                className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-dairy-800 ring-1 ring-dairy-200"
              >
                {teluguLabel}
              </span>
            ) : null}
          </div>
          <div>
            <span className="text-slate-600">Amount: </span>
            <strong
              aria-label={`Calculated amount for ${item.customerName}`}
              className="tabular-nums text-slate-900"
            >
              {previewAmountPaise !== null ? formatPaiseToInr(previewAmountPaise) : '—'}
            </strong>
          </div>
        </div>

        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-stretch gap-1.5 sm:gap-2">
          <button
            type="button"
            aria-label={`Decrease quantity by 250 ml for ${item.customerName}`}
            disabled={disabled || isZeroOrLess}
            onClick={() => adjustMl(-MILK_STEP_ML)}
            className="inline-flex min-h-12 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-dairy-200 bg-dairy-50/60 px-2.5 text-xs font-bold text-dairy-900 transition hover:bg-dairy-100 disabled:cursor-not-allowed disabled:opacity-45 sm:px-3.5 sm:text-sm"
          >
            <Minus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>250 ml</span>
          </button>

          <div className="flex min-w-0 items-stretch overflow-hidden rounded-xl border-2 border-dairy-200 bg-white focus-within:border-dairy-700">
            <input
              type="text"
              inputMode="decimal"
              aria-label={`Manual quantity for ${item.customerName}`}
              disabled={disabled}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              className="min-h-12 w-full min-w-0 px-2 text-center text-base font-bold tabular-nums text-slate-900 focus:outline-none disabled:bg-slate-50 sm:px-3"
            />
            <button
              type="button"
              disabled={disabled}
              onClick={handleToggleUnit}
              aria-label={`Switch quantity unit for ${item.customerName}`}
              className="min-h-12 shrink-0 border-l border-dairy-200 bg-dairy-50 px-2.5 text-xs font-bold text-dairy-900 hover:bg-dairy-100 disabled:opacity-50 sm:px-3"
            >
              {unit}
            </button>
          </div>

          <button
            type="button"
            aria-label={`Increase quantity by 250 ml for ${item.customerName}`}
            disabled={disabled}
            onClick={() => adjustMl(MILK_STEP_ML)}
            className="inline-flex min-h-12 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-dairy-200 bg-dairy-50/60 px-2.5 text-xs font-bold text-dairy-900 transition hover:bg-dairy-100 disabled:cursor-not-allowed disabled:opacity-45 sm:px-3.5 sm:text-sm"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>250 ml</span>
          </button>
        </div>

        <div
          role="group"
          aria-label={`Quick select quantities for ${item.customerName}`}
          className="grid grid-cols-4 gap-1.5 sm:grid-cols-8"
        >
          {QUICK_MILK_QUANTITIES_ML.map((qtyMl) => {
            const isSelected = validDraftMl === qtyMl;
            return (
              <button
                key={qtyMl}
                type="button"
                disabled={disabled}
                onClick={() => setExactMl(qtyMl)}
                className={`min-h-10 rounded-xl border px-1.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                  isSelected
                    ? 'border-dairy-700 bg-dairy-700 text-white'
                    : 'border-dairy-100 bg-dairy-50/40 text-dairy-900 hover:bg-dairy-100'
                }`}
              >
                {formatQuickQuantityLabel(qtyMl)}
              </button>
            );
          })}
        </div>

        {validationMessage ? (
          <p role="status" className="text-xs font-medium text-amber-800">
            {validationMessage}
          </p>
        ) : null}

        <div className="grid grid-cols-2 gap-2 sm:flex sm:justify-end">
          <button
            type="button"
            disabled={disabled || !canDeliver || validDraftMl === null}
            onClick={() => {
              if (validDraftMl !== null) {
                onSave({
                  customerId: item.customerId,
                  deliveryDate,
                  session,
                  quantityMl: validDraftMl,
                  status: 'delivered',
                  notes: item.notes,
                });
              }
            }}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-dairy-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-50 sm:flex-none"
          >
            <Check className="h-4 w-4" aria-hidden="true" />
            <span>{isSavingThisRow ? 'Saving...' : 'Delivered'}</span>
          </button>

          <button
            type="button"
            disabled={disabled || !canSkip}
            onClick={() => {
              setExactMl(0);
              onSave({
                customerId: item.customerId,
                deliveryDate,
                session,
                quantityMl: 0,
                status: 'skipped',
                notes: item.notes,
              });
            }}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50 sm:flex-none"
          >
            <SkipForward className="h-4 w-4" aria-hidden="true" />
            <span>Skip</span>
          </button>
        </div>
      </div>
    </article>
  );
}

export function DeliverySessionBoard({ session, title, subtitle }: DeliverySessionBoardProps) {
  const queryClient = useQueryClient();
  const isOnline = useNetworkStatus();
  const [deliveryDate, setDeliveryDate] = useState<string>(() => getKolkataToday());
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [savingCustomerId, setSavingCustomerId] = useState<string | null>(null);
  const [recentlySavedCustomerId, setRecentlySavedCustomerId] = useState<string | null>(null);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);

  const deliveryMonth = deliveryDate.slice(0, 7);

  const query = useQuery({
    queryKey: ['deliveries', deliveryDate, session],
    queryFn: () => getDeliveries(deliveryDate, session),
  });

  const billsQuery = useQuery({
    queryKey: ['monthly-bills', deliveryMonth],
    queryFn: () => listMonthlyBills(deliveryMonth),
  });

  const lockedCustomerIds = useMemo(() => {
    const bills = billsQuery.data?.bills ?? [];
    return new Set(
      bills
        .filter((b) => b.status === 'finalized' || b.status === 'paid')
        .map((b) => b.customerId)
    );
  }, [billsQuery.data]);

  const invalidateRelated = async () => {
    await queryClient.invalidateQueries({ queryKey: ['deliveries', deliveryDate, session] });
    await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
  };

  const saveMutation = useMutation({
    mutationFn: recordDelivery,
    onMutate: (variables) => {
      setSavingCustomerId(variables.customerId);
      setActionError(null);
      setActionSuccess(null);
    },
    onSuccess: async (_data, variables) => {
      setRecentlySavedCustomerId(variables.customerId);
      setActionSuccess(
        variables.status === 'delivered'
          ? `Saved ${formatMlDual(variables.quantityMl)} delivery.`
          : 'Marked customer as skipped (0 ml).'
      );
      await invalidateRelated();
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to save delivery');
    },
    onSettled: () => {
      setSavingCustomerId(null);
    },
  });

  const bulkMutation = useMutation({
    mutationFn: bulkRecordDefaultDeliveries,
    onSuccess: async (data) => {
      setConfirmBulkOpen(false);
      setActionError(null);
      setActionSuccess(`Recorded ${data.recordedCount} pending default deliveries.`);
      await invalidateRelated();
    },
    onError: (err) => {
      setConfirmBulkOpen(false);
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to save bulk deliveries');
    },
  });

  const items = query.data?.items ?? [];
  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.customerName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q)
    );
  }, [items, search]);

  const totalDeliveredMl = items.reduce(
    (sum, item) => sum + (item.status === 'delivered' ? item.quantityMl ?? 0 : 0),
    0
  );
  const totalAmountPaise = items.reduce(
    (sum, item) => sum + (item.status === 'delivered' ? item.amountPaise ?? 0 : 0),
    0
  );

  const deliveredCount = items.filter((item) => item.status === 'delivered').length;
  const skippedCount = items.filter((item) => item.status === 'skipped').length;
  const pendingCount = items.filter((item) => item.deliveryId === null).length;
  const pendingWithDefault = items.filter(
    (item) =>
      item.deliveryId === null &&
      item.defaultQuantityMl > 0 &&
      !lockedCustomerIds.has(item.customerId)
  ).length;

  return (
    <section className="space-y-4 sm:space-y-5">
      <PageHeader
        title={title}
        subtitle={`${subtitle} (${formatIndianDate(deliveryDate)})`}
        badge={
          <StatusBadge
            tone="success"
            label={`Delivered ${deliveredCount} · Skipped ${skippedCount} · Pending ${pendingCount}`}
          />
        }
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <label className="flex items-center justify-between gap-2 rounded-xl border border-dairy-200 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700">
              <span>Date</span>
              <input
                type="date"
                aria-label="Delivery date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="min-h-10 bg-transparent text-sm font-semibold text-slate-900 focus:outline-none"
              />
            </label>

            <button
              type="button"
              disabled={!isOnline || bulkMutation.isPending || pendingWithDefault === 0}
              onClick={() => setConfirmBulkOpen(true)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-dairy-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-50"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {bulkMutation.isPending
                  ? 'Recording...'
                  : `Mark ${pendingWithDefault} Pending Default`}
              </span>
            </button>
          </div>
        }
      />

      <div
        role="tablist"
        aria-label="Delivery Session Selector"
        className="grid grid-cols-2 gap-2 rounded-2xl border border-dairy-100 bg-white p-1.5 shadow-xs"
      >
        <Link
          to="/delivery/morning"
          role="tab"
          aria-selected={session === 'morning'}
          className={`flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${
            session === 'morning'
              ? 'bg-dairy-700 text-white shadow-xs'
              : 'text-slate-700 hover:bg-dairy-50'
          }`}
        >
          <Sun className="h-4 w-4" aria-hidden="true" />
          <span>Morning</span>
        </Link>
        <Link
          to="/delivery/evening"
          role="tab"
          aria-selected={session === 'evening'}
          className={`flex min-h-12 items-center justify-center gap-2 rounded-xl text-sm font-bold transition ${
            session === 'evening'
              ? 'bg-dairy-700 text-white shadow-xs'
              : 'text-slate-700 hover:bg-dairy-50'
          }`}
        >
          <Moon className="h-4 w-4" aria-hidden="true" />
          <span>Evening</span>
        </Link>
      </div>

      <div className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <label htmlFor="delivery-search" className="sr-only">
          Search customers
        </label>
        <input
          id="delivery-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search customer name, phone, or address..."
          className="min-h-12 w-full rounded-xl border border-dairy-100 bg-white pl-11 pr-4 text-sm text-slate-900 shadow-xs focus:border-dairy-700"
        />
      </div>

      {actionError ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-900"
        >
          {actionError}
        </div>
      ) : null}

      {actionSuccess ? (
        <div
          role="status"
          className="rounded-xl border border-dairy-200 bg-dairy-50 px-4 py-3 text-sm font-medium text-dairy-900"
        >
          {actionSuccess}
        </div>
      ) : null}

      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="rounded-2xl border border-dairy-100 bg-white p-3 shadow-xs sm:p-4">
          <p className="text-[11px] font-medium text-slate-500 sm:text-xs">Delivered</p>
          <p className="mt-1 text-base font-bold tabular-nums text-dairy-800 sm:text-lg">
            {formatMlToLiters(totalDeliveredMl)}
          </p>
        </div>
        <div className="rounded-2xl border border-dairy-100 bg-white p-3 shadow-xs sm:p-4">
          <p className="text-[11px] font-medium text-slate-500 sm:text-xs">Sales Value</p>
          <p className="mt-1 text-base font-bold tabular-nums text-slate-900 sm:text-lg">
            {formatPaiseToInr(totalAmountPaise)}
          </p>
        </div>
        <div className="rounded-2xl border border-dairy-100 bg-white p-3 shadow-xs sm:p-4">
          <p className="text-[11px] font-medium text-slate-500 sm:text-xs">Counts</p>
          <p className="mt-1 text-xs font-bold text-slate-800 sm:text-sm">
            {deliveredCount}D · {skippedCount}S · {pendingCount}P
          </p>
        </div>
      </div>

      {query.isPending ? (
        <LoadingState title="Loading delivery list..." message="Fetching customers and saved entries." />
      ) : query.isError ? (
        <ErrorState
          title="Could not load deliveries"
          message={
            query.error instanceof ApiClientError ? query.error.message : 'Unable to load deliveries'
          }
          onRetry={() => void query.refetch()}
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title={items.length === 0 ? 'No active customers yet' : 'No matching customers'}
          description={
            items.length === 0
              ? 'Add active customers on the Customers page to start recording daily deliveries.'
              : 'Try a different customer search term.'
          }
        />
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => (
            <DeliveryRowCard
              key={item.customerId}
              item={item}
              deliveryDate={deliveryDate}
              session={session}
              isOnline={isOnline}
              isMonthLocked={lockedCustomerIds.has(item.customerId)}
              isSavingThisRow={savingCustomerId === item.customerId}
              isRecentlySaved={recentlySavedCustomerId === item.customerId}
              onSave={(payload) => saveMutation.mutate(payload)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmBulkOpen}
        title={`Mark ${pendingWithDefault} Pending Deliveries?`}
        description={`This will record default ${session} quantities for ${pendingWithDefault} pending customers on ${formatIndianDate(deliveryDate)}. Existing Delivered and Skipped records will not be overwritten.`}
        confirmLabel="Confirm Bulk Delivery"
        isBusy={bulkMutation.isPending}
        onCancel={() => setConfirmBulkOpen(false)}
        onConfirm={() => bulkMutation.mutate({ deliveryDate, session })}
      />
    </section>
  );
}
