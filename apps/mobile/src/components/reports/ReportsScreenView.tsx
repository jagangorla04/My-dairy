import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { getDeliveries, getSummaryReport, listMonthlyBills } from '../../lib/api-client';
import {
  formatIndianDate,
  formatMlToLiters,
  formatPaiseToInr,
  getKolkataCurrentMonth,
  getKolkataToday,
  shiftKolkataDate,
  shiftKolkataMonth,
} from '../../lib/format';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';

export function ReportsScreenView() {
  const today = getKolkataToday();
  const currentMonth = getKolkataCurrentMonth();
  const [date, setDate] = useState(today);
  const [month, setMonth] = useState(currentMonth);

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

  const bills = useMemo(() => billsQuery.data?.bills ?? [], [billsQuery.data]);
  const morningItems = useMemo(() => morningQuery.data?.items ?? [], [morningQuery.data]);
  const eveningItems = useMemo(() => eveningQuery.data?.items ?? [], [eveningQuery.data]);

  const skippedRows = useMemo(() => {
    const m = morningItems
      .filter((i) => i.status === 'skipped')
      .map((i) => ({ ...i, sessionLabel: 'Morning' }));
    const e = eveningItems
      .filter((i) => i.status === 'skipped')
      .map((i) => ({ ...i, sessionLabel: 'Evening' }));
    return [...m, ...e];
  }, [morningItems, eveningItems]);

  const missedPendingRows = useMemo(() => {
    const m = morningItems
      .filter((i) => i.deliveryId === null && i.defaultQuantityMl > 0)
      .map((i) => ({ ...i, sessionLabel: 'Morning' }));
    const e = eveningItems
      .filter((i) => i.deliveryId === null && i.defaultQuantityMl > 0)
      .map((i) => ({ ...i, sessionLabel: 'Evening' }));
    return [...m, ...e];
  }, [morningItems, eveningItems]);

  const outstandingBills = useMemo(
    () =>
      bills
        .filter((b) => b.balanceDuePaise > 0)
        .sort((a, b) => b.balanceDuePaise - a.balanceDuePaise),
    [bills]
  );

  const summary = summaryQuery.data;
  const dailyTotalMl =
    (summary?.todayMorning.litersMl ?? 0) + (summary?.todayEvening.litersMl ?? 0);
  const dailyTotalPaise =
    (summary?.todayMorning.amountPaise ?? 0) + (summary?.todayEvening.amountPaise ?? 0);

  const handleShareSummary = async () => {
    if (!summary) return;
    const text = [
      `My Dairy Report (${formatIndianDate(date)} / ${month})`,
      `Daily Total: ${formatMlToLiters(dailyTotalMl)} (${formatPaiseToInr(dailyTotalPaise)})`,
      `Morning: ${formatMlToLiters(summary.todayMorning.litersMl)} (${formatPaiseToInr(summary.todayMorning.amountPaise)})`,
      `Evening: ${formatMlToLiters(summary.todayEvening.litersMl)} (${formatPaiseToInr(summary.todayEvening.amountPaise)})`,
      `Monthly Sales: ${formatMlToLiters(summary.monthly.totalMl)} (${formatPaiseToInr(summary.monthly.milkAmountPaise)})`,
      `Monthly Collection: ${formatPaiseToInr(summary.monthly.cashCollectedPaise)}`,
      `Outstanding: ${formatPaiseToInr(summary.monthly.outstandingBalancePaise)}`,
    ].join('\n');
    await Share.share({ message: text });
  };

  const handleRefresh = () => {
    void Promise.all([
      summaryQuery.refetch(),
      billsQuery.refetch(),
      morningQuery.refetch(),
      eveningQuery.refetch(),
    ]);
  };

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={summaryQuery.isRefetching || billsQuery.isRefetching}
          onRefresh={handleRefresh}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      {/* Date & Month Selectors */}
      <DairyCard style={styles.controlsCard}>
        <View style={styles.switcherRow}>
          <Pressable
            onPress={() => setDate((d) => shiftKolkataDate(d, -1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-back" size={18} color={DAIRY_COLORS.primary800} />
          </Pressable>
          <View style={styles.centerBox}>
            <Text style={styles.controlLabel}>Daily Report Date</Text>
            <Text testID="report-date-label" style={styles.controlValue}>
              {formatIndianDate(date)} ({date})
            </Text>
          </View>
          <Pressable
            onPress={() => setDate((d) => shiftKolkataDate(d, 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-forward" size={18} color={DAIRY_COLORS.primary800} />
          </Pressable>
        </View>

        <View style={[styles.switcherRow, styles.switcherDivider]}>
          <Pressable
            onPress={() => setMonth((m) => shiftKolkataMonth(m, -1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-back" size={18} color={DAIRY_COLORS.primary800} />
          </Pressable>
          <View style={styles.centerBox}>
            <Text style={styles.controlLabel}>Monthly Report</Text>
            <Text testID="report-month-label" style={styles.controlValue}>
              {month}
            </Text>
          </View>
          <Pressable
            onPress={() => setMonth((m) => shiftKolkataMonth(m, 1))}
            style={styles.navBtn}
          >
            <Ionicons name="chevron-forward" size={18} color={DAIRY_COLORS.primary800} />
          </Pressable>
        </View>

        {summary ? (
          <Pressable onPress={() => void handleShareSummary()} style={styles.shareBtn}>
            <Ionicons name="share-social-outline" size={18} color={DAIRY_COLORS.primary800} />
            <Text style={styles.shareBtnText}>Share Summary</Text>
          </Pressable>
        ) : null}
      </DairyCard>

      {summaryQuery.isLoading && !summary ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.loadingText}>Loading reports...</Text>
        </DairyCard>
      ) : null}

      {summary ? (
        <>
          {/* 1. Daily & Morning/Evening Delivery Report */}
          <Text style={styles.sectionTitle}>Daily &amp; Morning / Evening Report</Text>
          <View style={styles.grid}>
            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Daily Milk Total</Text>
              <Text testID="report-daily-milk" style={styles.kpiValue}>
                {formatMlToLiters(dailyTotalMl)}
              </Text>
              <Text style={styles.kpiSub}>{formatPaiseToInr(dailyTotalPaise)}</Text>
            </DairyCard>
            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Morning vs Evening</Text>
              <Text style={styles.kpiSmall}>
                AM: {formatMlToLiters(summary.todayMorning.litersMl)} ({formatPaiseToInr(summary.todayMorning.amountPaise)})
              </Text>
              <Text style={styles.kpiSmall}>
                PM: {formatMlToLiters(summary.todayEvening.litersMl)} ({formatPaiseToInr(summary.todayEvening.amountPaise)})
              </Text>
            </DairyCard>
          </View>

          {/* 2. Monthly Sales & Collection Report */}
          <Text style={styles.sectionTitle}>Monthly Sales &amp; Collection ({month})</Text>
          <View style={styles.grid}>
            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Monthly Sales</Text>
              <Text testID="report-monthly-sales" style={styles.kpiValue}>
                {formatPaiseToInr(summary.monthly.milkAmountPaise)}
              </Text>
              <Text style={styles.kpiSub}>{formatMlToLiters(summary.monthly.totalMl)} delivered</Text>
            </DairyCard>
            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>Monthly Collection</Text>
              <Text testID="report-monthly-collection" style={styles.kpiValue}>
                {formatPaiseToInr(summary.monthly.cashCollectedPaise)}
              </Text>
              <Text style={styles.kpiSub}>
                Due: {formatPaiseToInr(summary.monthly.outstandingBalancePaise)}
              </Text>
            </DairyCard>
          </View>
        </>
      ) : null}

      {/* 3. Missed & Skipped Delivery Report */}
      <Text style={styles.sectionTitle}>
        Missed &amp; Skipped Deliveries ({formatIndianDate(date)})
      </Text>
      <DairyCard style={styles.listCard}>
        {skippedRows.length === 0 && missedPendingRows.length === 0 ? (
          <Text style={styles.emptyText}>No skipped or pending routes for {formatIndianDate(date)}.</Text>
        ) : (
          <>
            {skippedRows.map((item) => (
              <View key={`skip-${item.sessionLabel}-${item.customerId}`} style={styles.listRow}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>
                    {item.customerName} ({item.sessionLabel})
                  </Text>
                  <Text style={styles.rowSub}>Marked Skipped (0 ml)</Text>
                </View>
                <StatusBadge tone="warning" label="SKIPPED" />
              </View>
            ))}
            {missedPendingRows.map((item) => (
              <View key={`pend-${item.sessionLabel}-${item.customerId}`} style={styles.listRow}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>
                    {item.customerName} ({item.sessionLabel})
                  </Text>
                  <Text style={styles.rowSub}>
                    Unrecorded default: {formatMlToLiters(item.defaultQuantityMl)}
                  </Text>
                </View>
                <StatusBadge tone="neutral" label="PENDING" />
              </View>
            ))}
          </>
        )}
      </DairyCard>

      {/* 4. Outstanding Balances */}
      <Text style={styles.sectionTitle}>Outstanding Balances ({month})</Text>
      <DairyCard style={styles.listCard}>
        {outstandingBills.length === 0 ? (
          <Text style={styles.emptyText}>No outstanding balances for {month}.</Text>
        ) : (
          outstandingBills.map((bill, idx) => (
            <View
              key={bill.id}
              style={[styles.listRow, idx > 0 && styles.rowDivider]}
            >
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{bill.customerName}</Text>
                <Text style={styles.rowSub}>
                  Billed {formatPaiseToInr(bill.totalDuePaise)} · Paid {formatPaiseToInr(bill.cashPaidPaise)}
                </Text>
              </View>
              <Text style={styles.dueText}>{formatPaiseToInr(bill.balanceDuePaise)}</Text>
            </View>
          ))
        )}
      </DairyCard>

      {/* 5. Customer-wise Delivery Report */}
      <Text style={styles.sectionTitle}>Customer-wise Monthly Report ({month})</Text>
      <DairyCard style={styles.listCard}>
        {bills.length === 0 ? (
          <Text style={styles.emptyText}>No customer bills generated for {month} yet.</Text>
        ) : (
          bills.map((bill, idx) => (
            <View
              key={`cw-${bill.id}`}
              style={[styles.listRow, idx > 0 && styles.rowDivider]}
            >
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>{bill.customerName}</Text>
                <Text style={styles.rowSub}>
                  AM {formatMlToLiters(bill.morningMl)} · PM {formatMlToLiters(bill.eveningMl)} · Total{' '}
                  {formatMlToLiters(bill.totalMl)}
                </Text>
              </View>
              <Text style={styles.amountText}>{formatPaiseToInr(bill.milkAmountPaise)}</Text>
            </View>
          ))
        )}
      </DairyCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  controlsCard: {
    marginBottom: DAIRY_SPACING.lg,
    padding: DAIRY_SPACING.md,
  },
  switcherRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  switcherDivider: {
    marginTop: DAIRY_SPACING.sm,
    paddingTop: DAIRY_SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: DAIRY_COLORS.border,
  },
  navBtn: {
    minWidth: 44,
    minHeight: 44,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary50,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
  },
  controlLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: DAIRY_COLORS.textMuted,
  },
  controlValue: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
    marginTop: 2,
  },
  shareBtn: {
    marginTop: DAIRY_SPACING.md,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    backgroundColor: DAIRY_COLORS.primary50,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  shareBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: DAIRY_SPACING.md,
  },
  loadingText: {
    fontSize: 14,
    color: DAIRY_COLORS.textSecondary,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.xs,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.lg,
  },
  kpiCard: {
    width: '48.5%',
    flexGrow: 1,
    padding: DAIRY_SPACING.md,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
    marginTop: 4,
  },
  kpiSmall: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginTop: 4,
  },
  kpiSub: {
    fontSize: 11,
    color: DAIRY_COLORS.textMuted,
    marginTop: 3,
  },
  listCard: {
    marginBottom: DAIRY_SPACING.lg,
    paddingVertical: DAIRY_SPACING.sm,
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 8,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: DAIRY_COLORS.border,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  rowSub: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  dueText: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.dangerText,
  },
  amountText: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.primary800,
  },
  emptyText: {
    fontSize: 13,
    color: DAIRY_COLORS.textSecondary,
    paddingVertical: 6,
  },
});
