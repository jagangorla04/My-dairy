import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CheckCheck,
  CheckSquare,
  Lock,
  Minus,
  Moon,
  Plus,
  Search,
  Square,
  Sun,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiClientError,
  bulkSaveDeliveries,
  getDeliveries,
  listMonthlyBills,
  type BulkDeliveryItemInput,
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

interface RowDraft {
  selected: boolean;
  unit: 'ml' | 'L';
  inputText: string;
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

function getDefaultSelected(item: SessionDeliveryItem): boolean {
  if (item.status === 'skipped') {
    return false;
  }
  if (item.status === 'delivered') {
    return true;
  }
  return item.defaultQuantityMl > 0;
}

function getDefaultQuantityMl(item: SessionDeliveryItem): number {
  if (item.status === 'delivered' && item.quantityMl !== null && item.quantityMl > 0) {
    return item.quantityMl;
  }
  return item.defaultQuantityMl;
}

function DeliveryRowCard({
  item,
  selected,
  unit,
  inputText,
  parsedMl,
  validDraftMl,
  isOnline,
  isMonthLocked,
  isSavingBatch,
  onToggleSelected,
  onChangeInput,
  onToggleUnit,
  onSetExactMl,
  onAdjustMl,
}: {
  item: SessionDeliveryItem;
  selected: boolean;
  unit: 'ml' | 'L';
  inputText: string;
  parsedMl: number | null;
  validDraftMl: number | null;
  isOnline: boolean;
  isMonthLocked: boolean;
  isSavingBatch: boolean;
  onToggleSelected: (nextSelected: boolean) => void;
  onChangeInput: (text: string) => void;
  onToggleUnit: () => void;
  onSetExactMl: (ml: number) => void;
  onAdjustMl: (deltaMl: number) => void;
}) {
  const { t } = useLanguage();
  const applicableRatePaise = item.ratePerLiterPaise;
  const effectiveMl = selected ? validDraftMl : 0;
  const previewAmountPaise =
    effectiveMl !== null ? calculateDeliveryAmountPaise(effectiveMl, applicableRatePaise) : null;
  const teluguLabel = effectiveMl !== null ? getTeluguQuantityLabel(effectiveMl) : null;
  const isZeroOrLess = parsedMl !== null && parsedMl <= 0;
  const isValidStep = validDraftMl !== null;

  const disabled = !isOnline || isSavingBatch || isMonthLocked;

  let validationMessage: string | null = null;
  if (selected) {
    if (inputText.trim() === '') {
      validationMessage = 'Enter a quantity in 250 ml increments.';
    } else if (parsedMl === null || !isValidStep) {
      validationMessage =
        'Enter a non-negative multiple of 250 ml (e.g. 250 ml, 500 ml, 750 ml, 1 L, 1.25 L).';
    } else if (parsedMl < MILK_STEP_ML) {
      validationMessage = 'Selected deliveries must be ≥ 250 ml. Uncheck to Skip.';
    }
  }

  const savedStatusBadge =
    item.status === 'delivered' ? (
      <StatusBadge
        tone="success"
        label={`${t.statusDelivered} ${formatMlToLiters(item.quantityMl ?? 0)} · ${formatPaiseToInr(item.amountPaise ?? 0)}`}
      />
    ) : item.status === 'skipped' ? (
      <StatusBadge tone="warning" label={t.statusSkipped} />
    ) : (
      <StatusBadge tone="neutral" label={t.statusPending} />
    );

  return (
    <article
      className={`rounded-2xl border bg-white p-3.5 shadow-xs transition sm:p-4 ${
        selected ? 'border-dairy-200' : 'border-amber-200 bg-amber-50/20'
      }`}
    >
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            <label className="mt-0.5 flex cursor-pointer items-center">
              <input
                type="checkbox"
                aria-label={`Deliver milk to ${item.customerName}`}
                checked={selected}
                disabled={disabled}
                onChange={(e) => onToggleSelected(e.target.checked)}
                className="h-6 w-6 rounded-md border-2 border-dairy-400 text-dairy-700 accent-dairy-700 focus:ring-2 focus:ring-dairy-600 disabled:cursor-not-allowed disabled:opacity-50"
              />
            </label>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-bold text-slate-900">{item.customerName}</h2>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    selected
                      ? 'bg-dairy-100 text-dairy-900'
                      : 'bg-amber-100 text-amber-900'
                  }`}
                >
                  {selected ? t.deliverLabel : t.skipLabel}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {t.defaultLabel}: <span className="font-semibold">{formatMlDual(item.defaultQuantityMl)}</span>{' '}
                · {t.rateLabel}: <span className="font-semibold">{formatPaiseToInr(applicableRatePaise)}/L</span>
                {item.address ? ` · ${item.address}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {savedStatusBadge}
            {isMonthLocked ? (
              <StatusBadge
                tone="neutral"
                label={t.monthLocked}
                icon={<Lock className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />}
              />
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-dairy-50/70 px-3 py-2 text-xs sm:px-3.5 sm:py-2.5 sm:text-sm">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-slate-600">Quantity:</span>
            <strong
              aria-label={`Selected quantity for ${item.customerName}`}
              className="text-dairy-900"
            >
              {effectiveMl !== null ? formatMlDual(effectiveMl) : 'Invalid'}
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
            disabled={disabled || !selected || isZeroOrLess}
            onClick={() => onAdjustMl(-MILK_STEP_ML)}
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
              disabled={disabled || !selected}
              value={selected ? inputText : formatInputForUnit(0, unit)}
              onChange={(e) => onChangeInput(e.target.value)}
              className="min-h-12 w-full min-w-0 px-2 text-center text-base font-bold tabular-nums text-slate-900 focus:outline-none disabled:bg-slate-50 sm:px-3"
            />
            <button
              type="button"
              disabled={disabled || !selected}
              onClick={onToggleUnit}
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
            onClick={() => onAdjustMl(MILK_STEP_ML)}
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
            const isSelectedQty = selected && validDraftMl === qtyMl;
            return (
              <button
                key={qtyMl}
                type="button"
                disabled={disabled}
                onClick={() => onSetExactMl(qtyMl)}
                className={`min-h-10 rounded-xl border px-1.5 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                  isSelectedQty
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
      </div>
    </article>
  );
}

export function DeliverySessionBoard({ session, title, subtitle }: DeliverySessionBoardProps) {
  const queryClient = useQueryClient();
  const { language, t } = useLanguage();
  const isOnline = useNetworkStatus();
  const [deliveryDate, setDeliveryDate] = useState<string>(() => getKolkataToday());
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);
  const [sessionState, setSessionState] = useState<{
    key: string;
    drafts: Record<string, RowDraft>;
  }>({ key: '', drafts: {} });

  const deliveryMonth = deliveryDate.slice(0, 7);
  const sessionKey = `${deliveryDate}:${session}`;
  const currentDrafts = sessionState.key === sessionKey ? sessionState.drafts : {};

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

  const items = query.data?.items ?? [];

  const resolveDraft = (item: SessionDeliveryItem): RowDraft => {
    const existing = currentDrafts[item.customerId];
    if (existing) {
      return existing;
    }
    const defaultMl = getDefaultQuantityMl(item);
    return {
      selected: getDefaultSelected(item),
      unit: 'ml',
      inputText: formatInputForUnit(defaultMl, 'ml'),
    };
  };

  const updateRowDraft = (customerId: string, item: SessionDeliveryItem, updater: (prev: RowDraft) => RowDraft) => {
    setActionError(null);
    setActionSuccess(null);
    setSessionState((prev) => {
      const baseMap = prev.key === sessionKey ? prev.drafts : {};
      const current = baseMap[customerId] ?? {
        selected: getDefaultSelected(item),
        unit: 'ml' as const,
        inputText: formatInputForUnit(getDefaultQuantityMl(item), 'ml'),
      };
      return {
        key: sessionKey,
        drafts: {
          ...baseMap,
          [customerId]: updater(current),
        },
      };
    });
  };

  const editableItems = useMemo(
    () => items.filter((item) => !lockedCustomerIds.has(item.customerId)),
    [items, lockedCustomerIds]
  );

  const handleSelectAll = () => {
    setActionError(null);
    setActionSuccess(null);
    const nextDrafts: Record<string, RowDraft> = { ...currentDrafts };
    for (const item of editableItems) {
      const prevDraft = resolveDraft(item);
      const parsed = parseQuantityInputToMl(prevDraft.inputText, prevDraft.unit);
      const safeMl =
        parsed !== null && isValidMilkQuantityMl(parsed) && parsed >= MILK_STEP_ML
          ? parsed
          : item.defaultQuantityMl >= MILK_STEP_ML
            ? item.defaultQuantityMl
            : MILK_STEP_ML;
      nextDrafts[item.customerId] = {
        ...prevDraft,
        selected: true,
        inputText: formatInputForUnit(safeMl, prevDraft.unit),
      };
    }
    setSessionState({ key: sessionKey, drafts: nextDrafts });
  };

  const handleDeselectAll = () => {
    setActionError(null);
    setActionSuccess(null);
    const nextDrafts: Record<string, RowDraft> = { ...currentDrafts };
    for (const item of editableItems) {
      const prevDraft = resolveDraft(item);
      nextDrafts[item.customerId] = {
        ...prevDraft,
        selected: false,
      };
    }
    setSessionState({ key: sessionKey, drafts: nextDrafts });
  };

  const rowSummaries = items.map((item) => {
    const isLocked = lockedCustomerIds.has(item.customerId);
    const draft = resolveDraft(item);
    const parsedMl = parseQuantityInputToMl(draft.inputText, draft.unit);
    const validDraftMl = parsedMl !== null && isValidMilkQuantityMl(parsedMl) ? parsedMl : null;
    const effectiveSelected = isLocked ? item.status === 'delivered' : draft.selected;
    const effectiveQuantityMl = isLocked
      ? item.status === 'delivered'
        ? item.quantityMl ?? 0
        : 0
      : effectiveSelected
        ? validDraftMl
        : 0;
    const isRowInvalid =
      !isLocked && effectiveSelected && (effectiveQuantityMl === null || effectiveQuantityMl < MILK_STEP_ML);

    return {
      item,
      isLocked,
      draft,
      parsedMl,
      validDraftMl,
      effectiveSelected,
      effectiveQuantityMl,
      isRowInvalid,
    };
  });

  const selectedCustomerCount = rowSummaries.filter((r) => !r.isLocked && r.effectiveSelected).length;
  const skippedCustomerCount = rowSummaries.filter((r) => !r.isLocked && !r.effectiveSelected).length;
  const totalExpectedMl = rowSummaries.reduce(
    (sum, r) => sum + (r.effectiveQuantityMl ?? 0),
    0
  );
  const totalEstimatedPaise = rowSummaries.reduce(
    (sum, r) =>
      sum +
      (r.effectiveQuantityMl !== null
        ? calculateDeliveryAmountPaise(r.effectiveQuantityMl, r.item.ratePerLiterPaise)
        : 0),
    0
  );
  const invalidRowCount = rowSummaries.filter((r) => r.isRowInvalid).length;

  const bulkMutation = useMutation({
    mutationFn: bulkSaveDeliveries,
    onSuccess: async (data) => {
      setConfirmBulkOpen(false);
      setActionError(null);
      setActionSuccess(
        language === 'te'
          ? `${data.deliveredCount} వేసినవి · ${data.skippedCount} ఆపినవి (${formatMlToLiters(data.totalDeliveredMl)}, ${formatPaiseToInr(data.totalAmountPaise)}) సేవ్ అయ్యాయి.`
          : `Saved ${data.deliveredCount} delivered and ${data.skippedCount} skipped (${formatMlToLiters(data.totalDeliveredMl)} · ${formatPaiseToInr(data.totalAmountPaise)}).`
      );
      setSessionState({ key: sessionKey, drafts: {} });
      await queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
    },
    onError: (err) => {
      setConfirmBulkOpen(false);
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to save bulk deliveries');
    },
  });

  function handleConfirmBulkSubmit() {
    const deliveriesPayload: BulkDeliveryItemInput[] = rowSummaries
      .filter((r) => !r.isLocked)
      .map((r) => ({
        customer_id: r.item.customerId,
        quantity_ml: r.effectiveSelected ? (r.effectiveQuantityMl ?? 0) : 0,
        status: r.effectiveSelected ? 'delivered' : 'skipped',
        notes: r.item.notes,
      }));

    bulkMutation.mutate({
      date: deliveryDate,
      session,
      deliveries: deliveriesPayload,
    });
  }

  const filteredSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rowSummaries;
    return rowSummaries.filter(
      ({ item }) =>
        item.customerName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q) ||
        item.address.toLowerCase().includes(q)
    );
  }, [rowSummaries, search]);

  const savedDeliveredCount = items.filter((item) => item.status === 'delivered').length;
  const savedSkippedCount = items.filter((item) => item.status === 'skipped').length;
  const savedPendingCount = items.filter((item) => item.deliveryId === null).length;

  return (
    <section className="space-y-4 pb-24 sm:space-y-5 lg:pb-8">
      <PageHeader
        title={language === 'te' ? (session === 'morning' ? t.navMorning : t.navEvening) : title}
        subtitle={`${subtitle} (${formatIndianDate(deliveryDate)})`}
        badge={
          <StatusBadge
            tone="success"
            label={`${savedDeliveredCount} ${t.deliveredCount} · ${savedSkippedCount} ${t.skippedCount} · ${savedPendingCount} ${t.pendingCount}`}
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
              disabled={!isOnline || bulkMutation.isPending || editableItems.length === 0 || invalidRowCount > 0}
              onClick={() => setConfirmBulkOpen(true)}
              className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-dairy-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-50"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              <span>
                {bulkMutation.isPending ? t.confirmingDeliveries : t.confirmDeliveries}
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
          <span>{t.morning}</span>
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
          <span>{t.evening}</span>
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dairy-100 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!isOnline || bulkMutation.isPending || editableItems.length === 0}
            onClick={handleSelectAll}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-dairy-200 bg-dairy-50 px-3.5 py-2 text-xs font-bold text-dairy-900 transition hover:bg-dairy-100 disabled:opacity-50 sm:text-sm"
          >
            <CheckSquare className="h-4 w-4 text-dairy-700" aria-hidden="true" />
            <span>{t.selectAll}</span>
          </button>

          <button
            type="button"
            disabled={!isOnline || bulkMutation.isPending || editableItems.length === 0}
            onClick={handleDeselectAll}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50 sm:text-sm"
          >
            <Square className="h-4 w-4 text-amber-700" aria-hidden="true" />
            <span>{t.deselectAll}</span>
          </button>
        </div>

        <button
          type="button"
          disabled={!isOnline || bulkMutation.isPending || editableItems.length === 0 || invalidRowCount > 0}
          onClick={() => setConfirmBulkOpen(true)}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-dairy-700 px-4 py-2 text-sm font-bold text-white transition hover:bg-dairy-800 disabled:opacity-50 sm:w-auto"
        >
          <CheckCheck className="h-4 w-4" aria-hidden="true" />
          <span>
            {bulkMutation.isPending
              ? t.confirmingDeliveries
              : `${t.confirmDeliveries} (${selectedCustomerCount})`}
          </span>
        </button>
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
          placeholder={t.searchCustomersPlaceholder}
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

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        <div className="rounded-2xl border border-dairy-100 bg-white p-3 shadow-xs sm:p-4">
          <p className="text-[11px] font-medium text-slate-500 sm:text-xs">{t.selectedCustomers}</p>
          <p className="mt-1 text-base font-bold tabular-nums text-dairy-800 sm:text-lg">
            {selectedCustomerCount}
          </p>
        </div>
        <div className="rounded-2xl border border-dairy-100 bg-white p-3 shadow-xs sm:p-4">
          <p className="text-[11px] font-medium text-slate-500 sm:text-xs">{t.skippedCustomers}</p>
          <p className="mt-1 text-base font-bold tabular-nums text-amber-800 sm:text-lg">
            {skippedCustomerCount}
          </p>
        </div>
        <div className="rounded-2xl border border-dairy-100 bg-white p-3 shadow-xs sm:p-4">
          <p className="text-[11px] font-medium text-slate-500 sm:text-xs">{t.expectedMilk}</p>
          <p className="mt-1 text-base font-bold tabular-nums text-slate-900 sm:text-lg">
            {formatMlToLiters(totalExpectedMl)}
          </p>
        </div>
        <div className="rounded-2xl border border-dairy-100 bg-white p-3 shadow-xs sm:p-4">
          <p className="text-[11px] font-medium text-slate-500 sm:text-xs">{t.estimatedAmount}</p>
          <p className="mt-1 text-base font-bold tabular-nums text-slate-900 sm:text-lg">
            {formatPaiseToInr(totalEstimatedPaise)}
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
      ) : filteredSummaries.length === 0 ? (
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
          {filteredSummaries.map(({ item, isLocked, draft, parsedMl, validDraftMl }) => (
            <DeliveryRowCard
              key={item.customerId}
              item={item}
              selected={isLocked ? item.status === 'delivered' : draft.selected}
              unit={draft.unit}
              inputText={draft.inputText}
              parsedMl={parsedMl}
              validDraftMl={validDraftMl}
              isOnline={isOnline}
              isMonthLocked={isLocked}
              isSavingBatch={bulkMutation.isPending}
              onToggleSelected={(nextSelected) => {
                updateRowDraft(item.customerId, item, (prev) => {
                  if (!nextSelected) {
                    return { ...prev, selected: false };
                  }
                  const curParsed = parseQuantityInputToMl(prev.inputText, prev.unit);
                  const restoredMl =
                    curParsed !== null && isValidMilkQuantityMl(curParsed) && curParsed >= MILK_STEP_ML
                      ? curParsed
                      : item.defaultQuantityMl >= MILK_STEP_ML
                        ? item.defaultQuantityMl
                        : MILK_STEP_ML;
                  return {
                    ...prev,
                    selected: true,
                    inputText: formatInputForUnit(restoredMl, prev.unit),
                  };
                });
              }}
              onChangeInput={(text) => {
                updateRowDraft(item.customerId, item, (prev) => ({
                  ...prev,
                  selected: true,
                  inputText: text,
                }));
              }}
              onToggleUnit={() => {
                updateRowDraft(item.customerId, item, (prev) => {
                  const nextUnit: 'ml' | 'L' = prev.unit === 'ml' ? 'L' : 'ml';
                  const curParsed = parseQuantityInputToMl(prev.inputText, prev.unit);
                  return {
                    ...prev,
                    unit: nextUnit,
                    inputText: curParsed !== null ? formatInputForUnit(curParsed, nextUnit) : prev.inputText,
                  };
                });
              }}
              onSetExactMl={(nextMl) => {
                const clamped = Math.max(0, Math.min(100_000, nextMl));
                updateRowDraft(item.customerId, item, (prev) => ({
                  ...prev,
                  selected: clamped >= MILK_STEP_ML,
                  inputText: formatInputForUnit(clamped, prev.unit),
                }));
              }}
              onAdjustMl={(delta) => {
                updateRowDraft(item.customerId, item, (prev) => {
                  const curParsed = parseQuantityInputToMl(prev.inputText, prev.unit);
                  const base =
                    prev.selected && curParsed !== null && isValidMilkQuantityMl(curParsed)
                      ? curParsed
                      : 0;
                  const snappedBase = Math.round(base / MILK_STEP_ML) * MILK_STEP_ML;
                  const nextMl = Math.max(0, Math.min(100_000, snappedBase + delta));
                  return {
                    ...prev,
                    selected: nextMl >= MILK_STEP_ML,
                    inputText: formatInputForUnit(nextMl, prev.unit),
                  };
                });
              }}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        isOpen={confirmBulkOpen}
        title={t.confirmBulkTitle}
        description={`${t.confirmBulkDescription} (${t.selectedCustomers}: ${selectedCustomerCount}, ${t.skippedCustomers}: ${skippedCustomerCount}, ${t.expectedMilk}: ${formatMlToLiters(totalExpectedMl)} · ${formatPaiseToInr(totalEstimatedPaise)} on ${formatIndianDate(deliveryDate)})`}
        confirmLabel={t.confirmDeliveries}
        cancelLabel={t.cancel}
        isBusy={bulkMutation.isPending}
        onCancel={() => setConfirmBulkOpen(false)}
        onConfirm={handleConfirmBulkSubmit}
      />
    </section>
  );
}
