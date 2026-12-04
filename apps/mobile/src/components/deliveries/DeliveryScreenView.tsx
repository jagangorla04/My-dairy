import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiClientError,
  bulkSaveDeliveries,
  getDeliveries,
  listMonthlyBills,
} from '../../lib/api-client';
import {
  calculateDeliveryAmountPaise,
  formatIndianDate,
  formatInputForUnit,
  formatMlDual,
  formatMlToLiters,
  formatPaiseToInr,
  getKolkataToday,
  isValidMilkQuantityMl,
  MILK_STEP_ML,
  parseQuantityInputToMl,
  shiftKolkataDate,
} from '../../lib/format';
import { useNetworkStatus } from '../../lib/network';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import type {
  BulkDeliveryEntryInput,
  DeliverySession,
  SessionDeliveryItem,
} from '../../types/dairy';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';
import { QuantityStepper250 } from './QuantityStepper250';

type StatusFilter = 'all' | 'pending' | 'delivered' | 'skipped';

interface RowDraft {
  selected: boolean;
  unit: 'ml' | 'L';
  inputText: string;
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

function DeliveryCustomerCard({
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
  onChangeText,
  onToggleUnit,
  onDecrement,
  onIncrement,
  onSelectQuickMl,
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
  onToggleSelected: () => void;
  onChangeText: (text: string) => void;
  onToggleUnit: () => void;
  onDecrement: () => void;
  onIncrement: () => void;
  onSelectQuickMl: (ml: number) => void;
}) {
  const { t } = useLanguage();
  const effectiveMl = selected ? validDraftMl : 0;
  const previewAmountPaise =
    effectiveMl !== null
      ? calculateDeliveryAmountPaise(effectiveMl, item.ratePerLiterPaise)
      : null;

  const disabledControls = !isOnline || isMonthLocked || isSavingBatch;

  const statusTone =
    item.status === 'delivered' ? 'success' : item.status === 'skipped' ? 'warning' : 'neutral';
  const statusLabel =
    item.status === 'delivered'
      ? t.statusDelivered
      : item.status === 'skipped'
        ? t.statusSkipped
        : t.statusPending;

  return (
    <DairyCard
      style={
        selected
          ? styles.customerCard
          : { ...styles.customerCard, ...styles.customerCardSkipped }
      }
    >
      <View style={styles.cardHeaderRow}>
        <Pressable
          testID={`select-checkbox-${item.customerId}`}
          accessibilityRole="checkbox"
          accessibilityLabel={`Deliver milk to ${item.customerName}`}
          accessibilityState={{ checked: selected, disabled: disabledControls }}
          disabled={disabledControls}
          onPress={onToggleSelected}
          style={[
            styles.checkboxHitArea,
            disabledControls && styles.btnDisabled,
          ]}
        >
          <View style={[styles.checkboxBox, selected ? styles.checkboxChecked : styles.checkboxUnchecked]}>
            {selected ? (
              <Ionicons name="checkmark" size={18} color={DAIRY_COLORS.white} />
            ) : null}
          </View>
        </Pressable>

        <View style={styles.customerTitleCol}>
          <View style={styles.nameIntentRow}>
            <Text style={styles.customerName}>
              {item.routeOrder}. {item.customerName}
            </Text>
            <StatusBadge
              tone={selected ? 'success' : 'warning'}
              label={selected ? t.deliverLabel : t.skipLabel}
            />
          </View>
          <Text style={styles.customerMeta}>
            {t.defaultLabel}: {formatMlDual(item.defaultQuantityMl)} · {t.rateLabel}:{' '}
            {formatPaiseToInr(item.ratePerLiterPaise)}/L
          </Text>
        </View>

        <View style={styles.badgesCol}>
          <StatusBadge tone={statusTone} label={statusLabel} />
          {isMonthLocked ? <StatusBadge tone="danger" label={t.monthLocked} /> : null}
        </View>
      </View>

      <QuantityStepper250
        customerId={item.customerId}
        inputText={selected ? inputText : formatInputForUnit(0, unit)}
        unit={unit}
        disabled={disabledControls || (!selected && parsedMl === 0 && inputText === '0')}
        onChangeText={onChangeText}
        onToggleUnit={onToggleUnit}
        onDecrement={onDecrement}
        onIncrement={onIncrement}
        onSelectQuickMl={onSelectQuickMl}
      />

      {selected && (validDraftMl === null || validDraftMl < MILK_STEP_ML) ? (
        <Text testID={`qty-selected-error-${item.customerId}`} style={styles.selectionWarningText}>
          Selected deliveries require ≥ 250 ml (250 ml increments). Uncheck box to Skip.
        </Text>
      ) : null}

      <View style={styles.amountPreviewRow}>
        <Text style={styles.amountLabel}>
          {selected ? t.deliverLabel : t.skipLabel}:
        </Text>
        <Text testID={`amount-preview-${item.customerId}`} style={styles.amountValue}>
          {previewAmountPaise !== null ? formatPaiseToInr(previewAmountPaise) : '--'}
        </Text>
      </View>
    </DairyCard>
  );
}

export function DeliveryScreenView({ initialSession }: { initialSession?: DeliverySession }) {
  const queryClient = useQueryClient();
  const { language, t } = useLanguage();
  const { isOnline } = useNetworkStatus();
  const today = getKolkataToday();

  const [sessionState, setSessionState] = useState<{
    source: DeliverySession | undefined;
    current: DeliverySession;
  }>({
    source: initialSession,
    current: initialSession ?? 'morning',
  });
  const session =
    initialSession !== sessionState.source && initialSession
      ? initialSession
      : sessionState.current;
  const setSession = (nextSession: DeliverySession) => {
    setSessionState({ source: initialSession, current: nextSession });
  };
  const [deliveryDate, setDeliveryDate] = useState<string>(today);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [draftState, setDraftState] = useState<{
    key: string;
    drafts: Record<string, RowDraft>;
  }>({ key: '', drafts: {} });

  const billingMonth = deliveryDate.slice(0, 7);
  const sessionKey = `${deliveryDate}:${session}`;
  const currentDrafts = draftState.key === sessionKey ? draftState.drafts : {};

  const deliveriesQuery = useQuery({
    queryKey: ['deliveries', deliveryDate, session],
    queryFn: () => getDeliveries(deliveryDate, session),
    refetchInterval: 60_000,
  });

  const billsQuery = useQuery({
    queryKey: ['monthly-bills', billingMonth],
    queryFn: () => listMonthlyBills(billingMonth),
  });

  const lockedCustomerIds = useMemo(() => {
    const bills = billsQuery.data?.bills ?? [];
    return new Set(
      bills
        .filter((b) => b.status === 'finalized' || b.status === 'paid')
        .map((b) => b.customerId)
    );
  }, [billsQuery.data]);

  const items = useMemo(
    () => deliveriesQuery.data?.items ?? [],
    [deliveriesQuery.data]
  );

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

  const updateRowDraft = (
    customerId: string,
    item: SessionDeliveryItem,
    updater: (prev: RowDraft) => RowDraft
  ) => {
    setActionError(null);
    setActionSuccess(null);
    setDraftState((prev) => {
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
    setDraftState({ key: sessionKey, drafts: nextDrafts });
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
    setDraftState({ key: sessionKey, drafts: nextDrafts });
  };

  const bulkMutation = useMutation({
    mutationFn: bulkSaveDeliveries,
    onSuccess: async (data) => {
      setActionError(null);
      setActionSuccess(
        language === 'te'
          ? `${data.deliveredCount} వేసినవి · ${data.skippedCount} ఆపినవి (${formatMlToLiters(data.totalDeliveredMl)}, ${formatPaiseToInr(data.totalAmountPaise)}) సేవ్ అయ్యాయి.`
          : `Saved ${data.deliveredCount} delivered and ${data.skippedCount} skipped (${formatMlToLiters(data.totalDeliveredMl)} · ${formatPaiseToInr(data.totalAmountPaise)}).`
      );
      setDraftState({ key: sessionKey, drafts: {} });
      await queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
      await queryClient.invalidateQueries({ queryKey: ['customer-deliveries'] });
    },
    onError: (err) => {
      setActionSuccess(null);
      setActionError(err instanceof ApiClientError ? err.message : 'Bulk delivery submission failed');
    },
  });

  const savedCounts = useMemo(() => {
    let delivered = 0;
    let skipped = 0;
    let pending = 0;
    let totalDeliveredMl = 0;

    for (const item of items) {
      if (item.status === 'delivered') {
        delivered += 1;
        totalDeliveredMl += item.quantityMl ?? 0;
      } else if (item.status === 'skipped') {
        skipped += 1;
      } else {
        pending += 1;
      }
    }
    return { delivered, skipped, pending, totalDeliveredMl };
  }, [items]);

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

  const selectedCount = rowSummaries.filter((r) => !r.isLocked && r.effectiveSelected).length;
  const skippedSelectionCount = rowSummaries.filter((r) => !r.isLocked && !r.effectiveSelected).length;
  const expectedTotalMl = rowSummaries.reduce((sum, r) => sum + (r.effectiveQuantityMl ?? 0), 0);
  const estimatedTotalPaise = rowSummaries.reduce(
    (sum, r) =>
      sum +
      (r.effectiveQuantityMl !== null
        ? calculateDeliveryAmountPaise(r.effectiveQuantityMl, r.item.ratePerLiterPaise)
        : 0),
    0
  );
  const invalidRowCount = rowSummaries.filter((r) => r.isRowInvalid).length;

  const q = search.trim().toLowerCase();
  const filteredSummaries = rowSummaries.filter(({ item }) => {
    if (statusFilter === 'pending' && item.deliveryId !== null) return false;
    if (statusFilter === 'delivered' && item.status !== 'delivered') return false;
    if (statusFilter === 'skipped' && item.status !== 'skipped') return false;

    if (!q) return true;
    return (
      item.customerName.toLowerCase().includes(q) ||
      item.phone.toLowerCase().includes(q)
    );
  });

  const handleConfirmBulkSubmit = () => {
    const payloadEntries: BulkDeliveryEntryInput[] = rowSummaries
      .filter((r) => !r.isLocked)
      .map((r) => ({
        customer_id: r.item.customerId,
        quantity_ml: r.effectiveSelected ? (r.effectiveQuantityMl ?? 0) : 0,
        status: r.effectiveSelected ? 'delivered' : 'skipped',
        notes: r.item.notes,
      }));

    Alert.alert(
      t.confirmBulkTitle,
      `${t.confirmBulkMessage}\n\n${t.selectedCustomers}: ${selectedCount} · ${t.skippedCustomers}: ${skippedSelectionCount}\n${t.expectedMilk}: ${formatMlToLiters(expectedTotalMl)} (${formatPaiseToInr(estimatedTotalPaise)})`,
      [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.confirm,
          onPress: () => {
            bulkMutation.mutate({
              date: deliveryDate,
              session,
              deliveries: payloadEntries,
            });
          },
        },
      ]
    );
  };

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={deliveriesQuery.isRefetching}
          onRefresh={() => void deliveriesQuery.refetch()}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      {/* Session Selector */}
      <View style={styles.sessionToggle}>
        <Pressable
          testID="session-morning-btn"
          accessibilityRole="button"
          onPress={() => setSession('morning')}
          style={[
            styles.sessionTab,
            session === 'morning' && styles.sessionTabActive,
          ]}
        >
          <Ionicons
            name="sunny-outline"
            size={18}
            color={session === 'morning' ? DAIRY_COLORS.white : DAIRY_COLORS.primary800}
          />
          <Text
            style={[
              styles.sessionTabText,
              session === 'morning' && styles.sessionTabTextActive,
            ]}
          >
            {t.morning}
          </Text>
        </Pressable>

        <Pressable
          testID="session-evening-btn"
          accessibilityRole="button"
          onPress={() => setSession('evening')}
          style={[
            styles.sessionTab,
            session === 'evening' && styles.sessionTabActive,
          ]}
        >
          <Ionicons
            name="moon-outline"
            size={18}
            color={session === 'evening' ? DAIRY_COLORS.white : DAIRY_COLORS.primary800}
          />
          <Text
            style={[
              styles.sessionTabText,
              session === 'evening' && styles.sessionTabTextActive,
            ]}
          >
            {t.evening}
          </Text>
        </Pressable>
      </View>

      {/* Date Selector */}
      <DairyCard style={styles.dateCard}>
        <View style={styles.dateRow}>
          <Pressable
            testID="date-prev-btn"
            accessibilityRole="button"
            accessibilityLabel="Previous day"
            onPress={() => setDeliveryDate((d) => shiftKolkataDate(d, -1))}
            style={styles.dateIconBtn}
          >
            <Ionicons name="chevron-back" size={20} color={DAIRY_COLORS.primary800} />
          </Pressable>

          <View style={styles.dateCenter}>
            <Text testID="delivery-date-label" style={styles.dateMain}>
              {formatIndianDate(deliveryDate)}
            </Text>
            <Text style={styles.dateIso}>{deliveryDate}</Text>
          </View>

          {deliveryDate !== today ? (
            <Pressable
              testID="date-today-btn"
              onPress={() => setDeliveryDate(today)}
              style={styles.todayChip}
            >
              <Text style={styles.todayText}>Today</Text>
            </Pressable>
          ) : null}

          <Pressable
            testID="date-next-btn"
            accessibilityRole="button"
            accessibilityLabel="Next day"
            onPress={() => setDeliveryDate((d) => shiftKolkataDate(d, 1))}
            style={styles.dateIconBtn}
          >
            <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.primary800} />
          </Pressable>
        </View>
      </DairyCard>

      {/* Saved DB Counts */}
      <View style={styles.countsRow}>
        <DairyCard style={styles.countCard}>
          <Text testID="count-delivered" style={[styles.countNum, { color: DAIRY_COLORS.primary700 }]}>
            {savedCounts.delivered}
          </Text>
          <Text style={styles.countLabel}>{t.deliveredCount}</Text>
        </DairyCard>
        <DairyCard style={styles.countCard}>
          <Text testID="count-pending" style={[styles.countNum, { color: DAIRY_COLORS.text }]}>
            {savedCounts.pending}
          </Text>
          <Text style={styles.countLabel}>{t.pendingCount}</Text>
        </DairyCard>
        <DairyCard style={styles.countCard}>
          <Text testID="count-skipped" style={[styles.countNum, { color: DAIRY_COLORS.warningText }]}>
            {savedCounts.skipped}
          </Text>
          <Text style={styles.countLabel}>{t.skippedCount}</Text>
        </DairyCard>
        <DairyCard style={styles.countCard}>
          <Text testID="count-liters" style={[styles.countNum, { color: DAIRY_COLORS.primary800 }]}>
            {formatMlToLiters(savedCounts.totalDeliveredMl)}
          </Text>
          <Text style={styles.countLabel}>{t.expectedMilk}</Text>
        </DairyCard>
      </View>

      {/* Bulk Batch Board Controls & Live Summary */}
      <DairyCard style={styles.bulkBoardCard}>
        <View style={styles.bulkStatsRow}>
          <View style={styles.bulkStatItem}>
            <Text style={styles.bulkStatLabel}>{t.selectedCustomers}</Text>
            <Text testID="bulk-selected-count" style={styles.bulkStatValue}>
              {selectedCount}
            </Text>
          </View>
          <View style={styles.bulkStatItem}>
            <Text style={styles.bulkStatLabel}>{t.skippedCustomers}</Text>
            <Text testID="bulk-skipped-count" style={[styles.bulkStatValue, { color: DAIRY_COLORS.warningText }]}>
              {skippedSelectionCount}
            </Text>
          </View>
          <View style={styles.bulkStatItem}>
            <Text style={styles.bulkStatLabel}>{t.expectedMilk}</Text>
            <Text testID="bulk-expected-liters" style={styles.bulkStatValue}>
              {formatMlToLiters(expectedTotalMl)}
            </Text>
          </View>
          <View style={styles.bulkStatItem}>
            <Text style={styles.bulkStatLabel}>{t.estimatedAmount}</Text>
            <Text testID="bulk-estimated-amount" style={styles.bulkStatValue}>
              {formatPaiseToInr(estimatedTotalPaise)}
            </Text>
          </View>
        </View>

        <View style={styles.selectControlsRow}>
          <Pressable
            testID="select-all-btn"
            accessibilityRole="button"
            disabled={!isOnline || bulkMutation.isPending || editableItems.length === 0}
            onPress={handleSelectAll}
            style={[
              styles.selectControlBtn,
              styles.selectAllBtn,
              (!isOnline || bulkMutation.isPending || editableItems.length === 0) && styles.btnDisabled,
            ]}
          >
            <Ionicons name="checkbox-outline" size={16} color={DAIRY_COLORS.primary800} />
            <Text style={styles.selectAllBtnText}>{t.selectAll}</Text>
          </Pressable>

          <Pressable
            testID="deselect-all-btn"
            accessibilityRole="button"
            disabled={!isOnline || bulkMutation.isPending || editableItems.length === 0}
            onPress={handleDeselectAll}
            style={[
              styles.selectControlBtn,
              styles.deselectAllBtn,
              (!isOnline || bulkMutation.isPending || editableItems.length === 0) && styles.btnDisabled,
            ]}
          >
            <Ionicons name="square-outline" size={16} color={DAIRY_COLORS.warningText} />
            <Text style={styles.deselectAllBtnText}>{t.deselectAll}</Text>
          </Pressable>
        </View>

        <Pressable
          testID="confirm-bulk-deliveries-btn"
          accessibilityRole="button"
          disabled={
            !isOnline ||
            bulkMutation.isPending ||
            editableItems.length === 0 ||
            invalidRowCount > 0
          }
          onPress={handleConfirmBulkSubmit}
          style={[
            styles.confirmBulkBtn,
            (!isOnline ||
              bulkMutation.isPending ||
              editableItems.length === 0 ||
              invalidRowCount > 0) && styles.btnDisabled,
          ]}
        >
          {bulkMutation.isPending ? (
            <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
          ) : (
            <Ionicons name="checkmark-done-outline" size={20} color={DAIRY_COLORS.white} />
          )}
          <Text style={styles.confirmBulkBtnText}>
            {bulkMutation.isPending
              ? t.confirmingDeliveries
              : `${t.confirmDeliveries} (${selectedCount})`}
          </Text>
        </Pressable>
      </DairyCard>

      {/* Search & Status Filters */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={DAIRY_COLORS.textMuted} />
        <TextInput
          testID="delivery-search-input"
          value={search}
          onChangeText={setSearch}
          placeholder={t.searchCustomersPlaceholder}
          placeholderTextColor={DAIRY_COLORS.textMuted}
          style={styles.searchInput}
        />
      </View>

      <View style={styles.filterRow}>
        {(['all', 'pending', 'delivered', 'skipped'] as const).map((tab) => {
          const active = statusFilter === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setStatusFilter(tab)}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {actionError ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Text style={styles.errorBannerText}>{actionError}</Text>
        </View>
      ) : null}

      {actionSuccess ? (
        <View testID="bulk-success-banner" style={styles.successBanner} accessibilityRole="text">
          <Text style={styles.successBannerText}>{actionSuccess}</Text>
        </View>
      ) : null}

      {deliveriesQuery.isLoading && items.length === 0 ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.loadingText}>Loading {session} route...</Text>
        </DairyCard>
      ) : null}

      {deliveriesQuery.isError && items.length === 0 ? (
        <DairyCard>
          <Text style={styles.errorBannerText}>
            {deliveriesQuery.error instanceof Error
              ? deliveriesQuery.error.message
              : 'Failed to load deliveries'}
          </Text>
        </DairyCard>
      ) : null}

      {!deliveriesQuery.isLoading && filteredSummaries.length === 0 ? (
        <DairyCard>
          <Text style={styles.emptyText}>No customers match this filter.</Text>
        </DairyCard>
      ) : null}

      <View style={styles.listGap}>
        {filteredSummaries.map(({ item, isLocked, draft, parsedMl, validDraftMl }) => (
          <DeliveryCustomerCard
            key={`${deliveryDate}:${session}:${item.customerId}`}
            item={item}
            selected={isLocked ? item.status === 'delivered' : draft.selected}
            unit={draft.unit}
            inputText={draft.inputText}
            parsedMl={parsedMl}
            validDraftMl={validDraftMl}
            isOnline={isOnline}
            isMonthLocked={isLocked}
            isSavingBatch={bulkMutation.isPending}
            onToggleSelected={() => {
              updateRowDraft(item.customerId, item, (prev) => {
                const nextSelected = !prev.selected;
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
            onChangeText={(text) => {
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
                  inputText:
                    curParsed !== null ? formatInputForUnit(curParsed, nextUnit) : prev.inputText,
                };
              });
            }}
            onDecrement={() => {
              updateRowDraft(item.customerId, item, (prev) => {
                const curParsed = parseQuantityInputToMl(prev.inputText, prev.unit);
                const base =
                  prev.selected && curParsed !== null && isValidMilkQuantityMl(curParsed)
                    ? curParsed
                    : 0;
                const snapped = Math.round(base / MILK_STEP_ML) * MILK_STEP_ML;
                const nextMl = Math.max(0, Math.min(100_000, snapped - MILK_STEP_ML));
                return {
                  ...prev,
                  selected: nextMl >= MILK_STEP_ML,
                  inputText: formatInputForUnit(nextMl, prev.unit),
                };
              });
            }}
            onIncrement={() => {
              updateRowDraft(item.customerId, item, (prev) => {
                const curParsed = parseQuantityInputToMl(prev.inputText, prev.unit);
                const base =
                  prev.selected && curParsed !== null && isValidMilkQuantityMl(curParsed)
                    ? curParsed
                    : 0;
                const snapped = Math.round(base / MILK_STEP_ML) * MILK_STEP_ML;
                const nextMl = Math.max(0, Math.min(100_000, snapped + MILK_STEP_ML));
                return {
                  ...prev,
                  selected: nextMl >= MILK_STEP_ML,
                  inputText: formatInputForUnit(nextMl, prev.unit),
                };
              });
            }}
            onSelectQuickMl={(ml) => {
              const clamped = Math.max(0, Math.min(100_000, ml));
              updateRowDraft(item.customerId, item, (prev) => ({
                ...prev,
                selected: clamped >= MILK_STEP_ML,
                inputText: formatInputForUnit(clamped, prev.unit),
              }));
            }}
          />
        ))}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  sessionToggle: {
    flexDirection: 'row',
    backgroundColor: DAIRY_COLORS.primary50,
    borderRadius: DAIRY_RADIUS.lg,
    padding: 4,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    marginBottom: DAIRY_SPACING.md,
    gap: 4,
  },
  sessionTab: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderRadius: DAIRY_RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sessionTabActive: {
    backgroundColor: DAIRY_COLORS.primary700,
  },
  sessionTabText: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
  sessionTabTextActive: {
    color: DAIRY_COLORS.white,
  },
  dateCard: {
    paddingVertical: DAIRY_SPACING.sm,
    paddingHorizontal: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.md,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateIconBtn: {
    minWidth: TOUCH_TARGET_MIN_HEIGHT,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary50,
  },
  dateCenter: {
    flex: 1,
    alignItems: 'center',
  },
  dateMain: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  dateIso: {
    fontSize: 11,
    color: DAIRY_COLORS.textMuted,
  },
  todayChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: DAIRY_RADIUS.pill,
    backgroundColor: DAIRY_COLORS.primary100,
  },
  todayText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
  countsRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.xs,
    marginBottom: DAIRY_SPACING.md,
  },
  countCard: {
    flex: 1,
    paddingVertical: DAIRY_SPACING.sm,
    paddingHorizontal: 4,
    alignItems: 'center',
  },
  countNum: {
    fontSize: 15,
    fontWeight: '800',
  },
  countLabel: {
    fontSize: 11,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
    textAlign: 'center',
  },
  bulkBoardCard: {
    marginBottom: DAIRY_SPACING.md,
    padding: DAIRY_SPACING.md,
    borderColor: DAIRY_COLORS.primary200,
    backgroundColor: DAIRY_COLORS.primary50,
    gap: DAIRY_SPACING.sm,
  },
  bulkStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  bulkStatItem: {
    flex: 1,
    backgroundColor: DAIRY_COLORS.white,
    borderRadius: DAIRY_RADIUS.sm,
    paddingVertical: 6,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  bulkStatLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
    textAlign: 'center',
  },
  bulkStatValue: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
    marginTop: 2,
  },
  selectControlsRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
  },
  selectControlBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: DAIRY_RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
  },
  selectAllBtn: {
    backgroundColor: DAIRY_COLORS.white,
    borderColor: DAIRY_COLORS.primary200,
  },
  selectAllBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
  deselectAllBtn: {
    backgroundColor: DAIRY_COLORS.warningBg,
    borderColor: DAIRY_COLORS.warningBorder,
  },
  deselectAllBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.warningText,
  },
  confirmBulkBtn: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT + 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: DAIRY_COLORS.primary700,
    borderRadius: DAIRY_RADIUS.md,
    paddingHorizontal: 14,
  },
  confirmBulkBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: DAIRY_COLORS.white,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: DAIRY_COLORS.white,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    paddingHorizontal: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.sm,
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontSize: 14,
    color: DAIRY_COLORS.text,
  },
  filterRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.xs,
    marginBottom: DAIRY_SPACING.md,
  },
  filterPill: {
    flex: 1,
    minHeight: 36,
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: DAIRY_COLORS.primary700,
    borderColor: DAIRY_COLORS.primary700,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
  },
  filterTextActive: {
    color: DAIRY_COLORS.white,
  },
  errorBanner: {
    backgroundColor: DAIRY_COLORS.dangerBg,
    borderColor: DAIRY_COLORS.dangerBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    padding: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.md,
  },
  errorBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
  },
  successBanner: {
    backgroundColor: DAIRY_COLORS.primary50,
    borderColor: DAIRY_COLORS.primary200,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    padding: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.md,
  },
  successBannerText: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 14,
    color: DAIRY_COLORS.textSecondary,
  },
  emptyText: {
    fontSize: 14,
    color: DAIRY_COLORS.textSecondary,
    textAlign: 'center',
  },
  listGap: {
    gap: DAIRY_SPACING.md,
  },
  customerCard: {
    padding: DAIRY_SPACING.md,
  },
  customerCardSkipped: {
    backgroundColor: DAIRY_COLORS.warningBg,
    borderColor: DAIRY_COLORS.warningBorder,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  checkboxHitArea: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBox: {
    width: 26,
    height: 26,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: DAIRY_COLORS.primary700,
    borderColor: DAIRY_COLORS.primary700,
  },
  checkboxUnchecked: {
    backgroundColor: DAIRY_COLORS.white,
    borderColor: DAIRY_COLORS.warningText,
  },
  customerTitleCol: {
    flex: 1,
  },
  nameIntentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  customerName: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  customerMeta: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  badgesCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  selectionWarningText: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.warningText,
  },
  amountPreviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: DAIRY_SPACING.md,
    paddingTop: DAIRY_SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: DAIRY_COLORS.border,
  },
  amountLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
  },
  amountValue: {
    fontSize: 18,
    fontWeight: '800',
    color: DAIRY_COLORS.primary800,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
