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
import {
  ApiClientError,
  bulkRecordDefaultDeliveries,
  getDeliveries,
  listMonthlyBills,
  recordDelivery,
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
import type { DeliverySession, SessionDeliveryItem } from '../../types/dairy';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';
import { QuantityStepper250 } from './QuantityStepper250';

type StatusFilter = 'all' | 'pending' | 'delivered' | 'skipped';

function DeliveryCustomerCard({
  item,
  deliveryDate,
  session,
  isOnline,
  isMonthLocked,
  isSaving,
  isSavedRecently,
  onSubmitDelivery,
}: {
  item: SessionDeliveryItem;
  deliveryDate: string;
  session: DeliverySession;
  isOnline: boolean;
  isMonthLocked: boolean;
  isSaving: boolean;
  isSavedRecently: boolean;
  onSubmitDelivery: (payload: {
    customerId: string;
    deliveryDate: string;
    session: DeliverySession;
    quantityMl: number;
    status: 'delivered' | 'skipped';
    notes: string;
  }) => void;
}) {
  const initialMl = item.quantityMl ?? item.defaultQuantityMl;
  const [unit, setUnit] = useState<'ml' | 'L'>('ml');
  const [inputText, setInputText] = useState(() => formatInputForUnit(initialMl, 'ml'));

  const parsedMl = parseQuantityInputToMl(inputText, unit);
  const validDraftMl = isValidMilkQuantityMl(parsedMl) ? parsedMl : null;
  const canDeliver =
    isOnline && !isMonthLocked && !isSaving && validDraftMl !== null && validDraftMl >= MILK_STEP_ML;
  const canSkip = isOnline && !isMonthLocked && !isSaving;

  const previewAmountPaise =
    validDraftMl !== null
      ? calculateDeliveryAmountPaise(validDraftMl, item.ratePerLiterPaise)
      : null;

  const disabledControls = !isOnline || isMonthLocked || isSaving;

  const adjustMl = (delta: number) => {
    const base = validDraftMl ?? item.quantityMl ?? item.defaultQuantityMl;
    const snapped = Math.round(base / MILK_STEP_ML) * MILK_STEP_ML;
    const clamped = Math.max(0, Math.min(100_000, snapped + delta));
    setInputText(formatInputForUnit(clamped, unit));
  };

  const handleToggleUnit = () => {
    const nextUnit: 'ml' | 'L' = unit === 'ml' ? 'L' : 'ml';
    if (parsedMl !== null) {
      setInputText(formatInputForUnit(parsedMl, nextUnit));
    }
    setUnit(nextUnit);
  };

  const statusTone =
    item.status === 'delivered' ? 'success' : item.status === 'skipped' ? 'warning' : 'neutral';
  const statusLabel =
    item.status === 'delivered'
      ? 'DELIVERED'
      : item.status === 'skipped'
        ? 'SKIPPED'
        : 'PENDING';

  return (
    <DairyCard style={styles.customerCard}>
      <View style={styles.cardHeaderRow}>
        <View style={styles.customerTitleCol}>
          <Text style={styles.customerName}>
            {item.routeOrder}. {item.customerName}
          </Text>
          <Text style={styles.customerMeta}>
            Default: {formatMlDual(item.defaultQuantityMl)} · Rate:{' '}
            {formatPaiseToInr(item.ratePerLiterPaise)}/L
          </Text>
        </View>
        <View style={styles.badgesCol}>
          <StatusBadge tone={statusTone} label={statusLabel} />
          {isMonthLocked ? <StatusBadge tone="danger" label="LOCKED" /> : null}
          {isSavedRecently ? <StatusBadge tone="success" label="SAVED" /> : null}
        </View>
      </View>

      <QuantityStepper250
        customerId={item.customerId}
        inputText={inputText}
        unit={unit}
        disabled={disabledControls}
        onChangeText={setInputText}
        onToggleUnit={handleToggleUnit}
        onDecrement={() => adjustMl(-MILK_STEP_ML)}
        onIncrement={() => adjustMl(MILK_STEP_ML)}
        onSelectQuickMl={(ml) => setInputText(formatInputForUnit(ml, unit))}
      />

      <View style={styles.amountPreviewRow}>
        <Text style={styles.amountLabel}>Calculated Amount:</Text>
        <Text testID={`amount-preview-${item.customerId}`} style={styles.amountValue}>
          {previewAmountPaise !== null ? formatPaiseToInr(previewAmountPaise) : '--'}
        </Text>
      </View>

      <View style={styles.actionRow}>
        <Pressable
          testID={`deliver-btn-${item.customerId}`}
          accessibilityRole="button"
          disabled={!canDeliver}
          onPress={() => {
            if (validDraftMl === null || validDraftMl < MILK_STEP_ML) {
              return;
            }
            onSubmitDelivery({
              customerId: item.customerId,
              deliveryDate,
              session,
              quantityMl: validDraftMl,
              status: 'delivered',
              notes: item.notes,
            });
          }}
          style={({ pressed }) => [
            styles.deliverBtn,
            !canDeliver && styles.btnDisabled,
            pressed && canDeliver && styles.deliverBtnPressed,
          ]}
        >
          {isSaving ? (
            <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
          ) : (
            <Ionicons name="checkmark-circle-outline" size={18} color={DAIRY_COLORS.white} />
          )}
          <Text style={styles.deliverBtnText}>
            {item.status === 'delivered' ? 'Update Delivered' : 'Mark Delivered'}
          </Text>
        </Pressable>

        <Pressable
          testID={`skip-btn-${item.customerId}`}
          accessibilityRole="button"
          disabled={!canSkip}
          onPress={() => {
            onSubmitDelivery({
              customerId: item.customerId,
              deliveryDate,
              session,
              quantityMl: 0,
              status: 'skipped',
              notes: item.notes,
            });
          }}
          style={({ pressed }) => [
            styles.skipBtn,
            !canSkip && styles.btnDisabled,
            pressed && canSkip && styles.skipBtnPressed,
          ]}
        >
          <Ionicons name="play-skip-forward-outline" size={18} color={DAIRY_COLORS.warningText} />
          <Text style={styles.skipBtnText}>Skip (0 ml)</Text>
        </Pressable>
      </View>
    </DairyCard>
  );
}

export function DeliveryScreenView({ initialSession }: { initialSession?: DeliverySession }) {
  const queryClient = useQueryClient();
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
  const [savingCustomerId, setSavingCustomerId] = useState<string | null>(null);
  const [recentSavedId, setRecentSavedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const billingMonth = deliveryDate.slice(0, 7);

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

  const saveMutation = useMutation({
    mutationFn: recordDelivery,
    onMutate: (vars) => {
      setActionError(null);
      setSavingCustomerId(vars.customerId);
    },
    onSuccess: async (_res, vars) => {
      setSavingCustomerId(null);
      setRecentSavedId(vars.customerId);
      await queryClient.invalidateQueries({ queryKey: ['deliveries', deliveryDate, session] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
    },
    onError: (err) => {
      setSavingCustomerId(null);
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to save delivery');
    },
  });

  const bulkMutation = useMutation({
    mutationFn: bulkRecordDefaultDeliveries,
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({ queryKey: ['deliveries', deliveryDate, session] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Bulk delivery failed');
    },
  });

  const items = useMemo(
    () => deliveriesQuery.data?.items ?? [],
    [deliveriesQuery.data]
  );

  const counts = useMemo(() => {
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

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (statusFilter === 'pending' && item.deliveryId !== null) return false;
      if (statusFilter === 'delivered' && item.status !== 'delivered') return false;
      if (statusFilter === 'skipped' && item.status !== 'skipped') return false;

      if (!q) return true;
      return (
        item.customerName.toLowerCase().includes(q) ||
        item.phone.toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  const pendingWithDefaultCount = items.filter(
    (item) =>
      item.deliveryId === null &&
      item.defaultQuantityMl > 0 &&
      !lockedCustomerIds.has(item.customerId)
  ).length;

  const handleConfirmBulk = () => {
    Alert.alert(
      'Mark Pending Defaults',
      `Mark ${pendingWithDefaultCount} pending ${session} deliveries for ${formatIndianDate(deliveryDate)} at their saved defaults?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm',
          onPress: () => {
            bulkMutation.mutate({ deliveryDate, session });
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
            Morning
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
            Evening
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

      {/* Counts Summary */}
      <View style={styles.countsRow}>
        <DairyCard style={styles.countCard}>
          <Text testID="count-delivered" style={[styles.countNum, { color: DAIRY_COLORS.primary700 }]}>
            {counts.delivered}
          </Text>
          <Text style={styles.countLabel}>Delivered</Text>
        </DairyCard>
        <DairyCard style={styles.countCard}>
          <Text testID="count-pending" style={[styles.countNum, { color: DAIRY_COLORS.text }]}>
            {counts.pending}
          </Text>
          <Text style={styles.countLabel}>Pending</Text>
        </DairyCard>
        <DairyCard style={styles.countCard}>
          <Text testID="count-skipped" style={[styles.countNum, { color: DAIRY_COLORS.warningText }]}>
            {counts.skipped}
          </Text>
          <Text style={styles.countLabel}>Skipped</Text>
        </DairyCard>
        <DairyCard style={styles.countCard}>
          <Text testID="count-liters" style={[styles.countNum, { color: DAIRY_COLORS.primary800 }]}>
            {formatMlToLiters(counts.totalDeliveredMl)}
          </Text>
          <Text style={styles.countLabel}>Total Milk</Text>
        </DairyCard>
      </View>

      {/* Search & Status Filters */}
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={DAIRY_COLORS.textMuted} />
        <TextInput
          testID="delivery-search-input"
          value={search}
          onChangeText={setSearch}
          placeholder="Search customer name or phone..."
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

      {pendingWithDefaultCount > 0 ? (
        <Pressable
          testID="bulk-default-btn"
          disabled={!isOnline || bulkMutation.isPending}
          onPress={handleConfirmBulk}
          style={[
            styles.bulkBtn,
            (!isOnline || bulkMutation.isPending) && styles.btnDisabled,
          ]}
        >
          <Ionicons name="checkmark-done-outline" size={18} color={DAIRY_COLORS.primary800} />
          <Text style={styles.bulkBtnText}>
            {bulkMutation.isPending
              ? 'Recording Defaults...'
              : `Mark ${pendingWithDefaultCount} Pending at Default`}
          </Text>
        </Pressable>
      ) : null}

      {actionError ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Text style={styles.errorBannerText}>{actionError}</Text>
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

      {!deliveriesQuery.isLoading && filteredItems.length === 0 ? (
        <DairyCard>
          <Text style={styles.emptyText}>No customers match this filter.</Text>
        </DairyCard>
      ) : null}

      <View style={styles.listGap}>
        {filteredItems.map((item) => (
          <DeliveryCustomerCard
            key={`${deliveryDate}:${session}:${item.customerId}:${item.updatedAt ?? 'pending'}`}
            item={item}
            deliveryDate={deliveryDate}
            session={session}
            isOnline={isOnline}
            isMonthLocked={lockedCustomerIds.has(item.customerId)}
            isSaving={savingCustomerId === item.customerId}
            isSavedRecently={recentSavedId === item.customerId}
            onSubmitDelivery={(payload) => {
              if (savingCustomerId === payload.customerId) {
                return;
              }
              saveMutation.mutate(payload);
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
    paddingVertical: 8,
    borderRadius: DAIRY_RADIUS.pill,
    backgroundColor: DAIRY_COLORS.primary100,
  },
  todayText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
  countsRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: DAIRY_SPACING.md,
  },
  countCard: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  countNum: {
    fontSize: 17,
    fontWeight: '800',
  },
  countLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  searchBox: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: DAIRY_COLORS.white,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.borderStrong,
    paddingHorizontal: 12,
    marginBottom: DAIRY_SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: DAIRY_COLORS.text,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: DAIRY_SPACING.md,
  },
  filterPill: {
    flex: 1,
    minHeight: 38,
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
  bulkBtn: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: DAIRY_COLORS.primary100,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    borderRadius: DAIRY_RADIUS.md,
    marginBottom: DAIRY_SPACING.md,
    paddingHorizontal: 12,
  },
  bulkBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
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
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  customerTitleCol: {
    flex: 1,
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
  actionRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
    marginTop: DAIRY_SPACING.md,
  },
  deliverBtn: {
    flex: 1.4,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: DAIRY_COLORS.primary700,
    borderRadius: DAIRY_RADIUS.md,
    paddingHorizontal: 10,
  },
  deliverBtnPressed: {
    backgroundColor: DAIRY_COLORS.primary800,
  },
  deliverBtnText: {
    color: DAIRY_COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  skipBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: DAIRY_COLORS.warningBg,
    borderColor: DAIRY_COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    paddingHorizontal: 10,
  },
  skipBtnPressed: {
    opacity: 0.85,
  },
  skipBtnText: {
    color: DAIRY_COLORS.warningText,
    fontSize: 13,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
