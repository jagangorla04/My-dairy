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
  View,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import {
  ApiClientError,
  finalizeMonthlyBill,
  generateMonthlyBills,
  listMonthlyBills,
} from '../../lib/api-client';
import {
  formatMlToLiters,
  formatPaiseToInr,
  getKolkataCurrentMonth,
  shiftKolkataMonth,
} from '../../lib/format';
import { useNetworkStatus } from '../../lib/network';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import type { MonthlyBillRecord } from '../../types/dairy';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';

export function BillingScreenView({
  onCollectCash,
}: {
  onCollectCash?: (customerId: string, month: string) => void;
}) {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const { isOnline } = useNetworkStatus();
  const queryClient = useQueryClient();
  const currentMonth = getKolkataCurrentMonth();

  const [month, setMonth] = useState(currentMonth);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const billsQuery = useQuery({
    queryKey: ['monthly-bills', month],
    queryFn: () => listMonthlyBills(month),
  });

  const generateMutation = useMutation({
    mutationFn: generateMonthlyBills,
    onSuccess: async (res) => {
      setActionError(null);
      setActionSuccess(`Generated/refreshed ${res.bills.length} bills for ${res.month}.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['monthly-bills', month] }),
        queryClient.invalidateQueries({ queryKey: ['summary-report'] }),
      ]);
    },
    onError: (err) => {
      setActionSuccess(null);
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to generate bills');
    },
  });

  const finalizeMutation = useMutation({
    mutationFn: finalizeMonthlyBill,
    onSuccess: async (res) => {
      setActionError(null);
      setActionSuccess(`Finalized ${res.bill.billingMonth} bill for ${res.bill.customerName}.`);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['monthly-bills', month] }),
        queryClient.invalidateQueries({ queryKey: ['customer-bills', res.bill.customerId] }),
      ]);
    },
    onError: (err) => {
      setActionSuccess(null);
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to finalize bill');
    },
  });

  const bills = useMemo(() => billsQuery.data?.bills ?? [], [billsQuery.data]);

  const totals = useMemo(() => {
    let milkAmountPaise = 0;
    let cashPaidPaise = 0;
    let outstandingPaise = 0;
    let advancePaise = 0;

    for (const bill of bills) {
      milkAmountPaise += bill.milkAmountPaise;
      cashPaidPaise += bill.cashPaidPaise;
      if (bill.balanceDuePaise > 0) {
        outstandingPaise += bill.balanceDuePaise;
      } else if (bill.balanceDuePaise < 0) {
        advancePaise += Math.abs(bill.balanceDuePaise);
      }
    }
    return { milkAmountPaise, cashPaidPaise, outstandingPaise, advancePaise };
  }, [bills]);

  const confirmFinalize = (bill: MonthlyBillRecord) => {
    Alert.alert(
      'Finalize Monthly Bill',
      `Finalize ${bill.billingMonth} bill for ${bill.customerName}? Deliveries in ${bill.billingMonth} will be locked once finalized.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Finalize',
          onPress: () => finalizeMutation.mutate(bill.id),
        },
      ]
    );
  };

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={billsQuery.isRefetching}
          onRefresh={() => void billsQuery.refetch()}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      {/* Month Selector */}
      <DairyCard style={styles.monthCard}>
        <View style={styles.monthRow}>
          <Pressable
            testID="billing-month-prev"
            accessibilityRole="button"
            onPress={() => setMonth((m) => shiftKolkataMonth(m, -1))}
            style={styles.monthIconBtn}
          >
            <Ionicons name="chevron-back" size={20} color={DAIRY_COLORS.primary800} />
          </Pressable>
          <View style={styles.monthCenter}>
            <Text testID="billing-month-label" style={styles.monthText}>
              {month}
            </Text>
            <Text style={styles.monthSub}>Billing Month</Text>
          </View>
          {month !== currentMonth ? (
            <Pressable
              onPress={() => setMonth(currentMonth)}
              style={styles.currentChip}
            >
              <Text style={styles.currentChipText}>Current</Text>
            </Pressable>
          ) : null}
          <Pressable
            testID="billing-month-next"
            accessibilityRole="button"
            onPress={() => setMonth((m) => shiftKolkataMonth(m, 1))}
            style={styles.monthIconBtn}
          >
            <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.primary800} />
          </Pressable>
        </View>
      </DairyCard>

      {/* Summary Strip */}
      <View style={styles.summaryGrid}>
        <DairyCard style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Milk Billed</Text>
          <Text testID="billing-total-milk" style={styles.summaryValue}>
            {formatPaiseToInr(totals.milkAmountPaise)}
          </Text>
        </DairyCard>
        <DairyCard style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Cash Paid</Text>
          <Text testID="billing-total-paid" style={styles.summaryValue}>
            {formatPaiseToInr(totals.cashPaidPaise)}
          </Text>
        </DairyCard>
        <DairyCard style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Outstanding</Text>
          <Text testID="billing-total-outstanding" style={[styles.summaryValue, styles.dangerVal]}>
            {formatPaiseToInr(totals.outstandingPaise)}
          </Text>
        </DairyCard>
        <DairyCard style={styles.summaryCard}>
          <Text style={styles.summaryLabel}>Customer Advances</Text>
          <Text testID="billing-total-advance" style={[styles.summaryValue, styles.successVal]}>
            {formatPaiseToInr(totals.advancePaise)}
          </Text>
        </DairyCard>
      </View>

      {isOwner ? (
        <Pressable
          testID="generate-bills-btn"
          disabled={!isOnline || generateMutation.isPending}
          onPress={() => generateMutation.mutate(month)}
          style={[
            styles.generateBtn,
            (!isOnline || generateMutation.isPending) && styles.btnDisabled,
          ]}
        >
          {generateMutation.isPending ? (
            <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
          ) : (
            <Ionicons name="calculator-outline" size={20} color={DAIRY_COLORS.white} />
          )}
          <Text style={styles.generateBtnText}>
            {generateMutation.isPending
              ? 'Generating Bills...'
              : `Generate / Refresh ${month} Bills`}
          </Text>
        </Pressable>
      ) : (
        <Text style={styles.managerNote}>
          Manager view: only the Dairy Owner can generate or finalize monthly bills.
        </Text>
      )}

      {actionError ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Text style={styles.errorText}>{actionError}</Text>
        </View>
      ) : null}

      {actionSuccess ? (
        <View style={styles.successBanner}>
          <Text style={styles.successText}>{actionSuccess}</Text>
        </View>
      ) : null}

      {billsQuery.isLoading && bills.length === 0 ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.loadingText}>Loading monthly bills...</Text>
        </DairyCard>
      ) : null}

      {!billsQuery.isLoading && bills.length === 0 ? (
        <DairyCard>
          <Text style={styles.emptyText}>
            No bills generated for {month} yet.
          </Text>
        </DairyCard>
      ) : null}

      <View style={styles.listGap}>
        {bills.map((bill) => {
          const isAdvance = bill.balanceDuePaise < 0;
          const balanceTone =
            bill.status === 'paid'
              ? 'success'
              : bill.status === 'finalized'
                ? 'warning'
                : 'neutral';

          return (
            <DairyCard key={bill.id} style={styles.billCard}>
              <View style={styles.billTopRow}>
                <View style={styles.flex}>
                  <Text style={styles.customerName}>{bill.customerName}</Text>
                  <Text style={styles.customerMeta}>
                    {bill.billingMonth} · {bill.customerPhone || 'No phone'}
                  </Text>
                </View>
                <StatusBadge tone={balanceTone} label={bill.status.toUpperCase()} />
              </View>

              <View style={styles.detailGrid}>
                <Text style={styles.detailLine}>
                  AM: {formatMlToLiters(bill.morningMl)} · PM: {formatMlToLiters(bill.eveningMl)} · Total:{' '}
                  <Text style={styles.bold}>{formatMlToLiters(bill.totalMl)}</Text>
                </Text>
                <Text style={styles.detailLine}>
                  Milk: <Text style={styles.bold}>{formatPaiseToInr(bill.milkAmountPaise)}</Text> · Prev Due:{' '}
                  <Text style={styles.bold}>{formatPaiseToInr(bill.previousDuePaise)}</Text>
                </Text>
                <Text style={styles.detailLine}>
                  Cash Paid: <Text style={styles.bold}>{formatPaiseToInr(bill.cashPaidPaise)}</Text>
                </Text>
              </View>

              <View style={styles.balanceRow}>
                <Text style={styles.balanceLabel}>
                  {isAdvance ? 'Advance Balance' : 'Current Balance'}
                </Text>
                <Text
                  testID={`bill-balance-${bill.customerId}`}
                  style={[
                    styles.balanceValue,
                    isAdvance ? styles.successVal : bill.balanceDuePaise > 0 ? styles.dangerVal : null,
                  ]}
                >
                  {isAdvance
                    ? `Advance ${formatPaiseToInr(Math.abs(bill.balanceDuePaise))}`
                    : formatPaiseToInr(bill.balanceDuePaise)}
                </Text>
              </View>

              <View style={styles.actionsRow}>
                {onCollectCash ? (
                  <Pressable
                    testID={`bill-collect-${bill.customerId}`}
                    onPress={() => onCollectCash(bill.customerId, bill.billingMonth)}
                    style={styles.collectBtn}
                  >
                    <Ionicons name="cash-outline" size={16} color={DAIRY_COLORS.primary800} />
                    <Text style={styles.collectBtnText}>Collect Cash</Text>
                  </Pressable>
                ) : null}

                {isOwner && bill.status === 'open' ? (
                  <Pressable
                    testID={`finalize-bill-${bill.id}`}
                    disabled={!isOnline || finalizeMutation.isPending}
                    onPress={() => confirmFinalize(bill)}
                    style={[
                      styles.finalizeBtn,
                      (!isOnline || finalizeMutation.isPending) && styles.btnDisabled,
                    ]}
                  >
                    <Ionicons name="lock-closed-outline" size={16} color={DAIRY_COLORS.white} />
                    <Text style={styles.finalizeBtnText}>Finalize</Text>
                  </Pressable>
                ) : null}
              </View>
            </DairyCard>
          );
        })}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  monthCard: {
    paddingVertical: DAIRY_SPACING.sm,
    paddingHorizontal: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.md,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  monthIconBtn: {
    minWidth: TOUCH_TARGET_MIN_HEIGHT,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary50,
  },
  monthCenter: {
    flex: 1,
    alignItems: 'center',
  },
  monthText: {
    fontSize: 17,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  monthSub: {
    fontSize: 11,
    color: DAIRY_COLORS.textMuted,
  },
  currentChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: DAIRY_RADIUS.pill,
    backgroundColor: DAIRY_COLORS.primary100,
  },
  currentChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.md,
  },
  summaryCard: {
    width: '48.5%',
    flexGrow: 1,
    padding: DAIRY_SPACING.md,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
  },
  summaryValue: {
    fontSize: 17,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
    marginTop: 4,
  },
  dangerVal: { color: DAIRY_COLORS.dangerText },
  successVal: { color: DAIRY_COLORS.primary700 },
  generateBtn: {
    minHeight: 50,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: DAIRY_SPACING.md,
  },
  generateBtnText: {
    color: DAIRY_COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  managerNote: {
    fontSize: 12,
    color: DAIRY_COLORS.textMuted,
    fontStyle: 'italic',
    marginBottom: DAIRY_SPACING.md,
  },
  btnDisabled: { opacity: 0.5 },
  errorBanner: {
    backgroundColor: DAIRY_COLORS.dangerBg,
    borderColor: DAIRY_COLORS.dangerBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    padding: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.md,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
  },
  successBanner: {
    backgroundColor: DAIRY_COLORS.successBg,
    borderColor: DAIRY_COLORS.successBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    padding: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.md,
  },
  successText: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.successText,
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
  billCard: {
    padding: DAIRY_SPACING.md,
  },
  billTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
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
  detailGrid: {
    marginTop: DAIRY_SPACING.sm,
    gap: 4,
  },
  detailLine: {
    fontSize: 13,
    color: DAIRY_COLORS.textSecondary,
  },
  bold: {
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: DAIRY_SPACING.sm,
    paddingTop: DAIRY_SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: DAIRY_COLORS.border,
  },
  balanceLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
  },
  balanceValue: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
    marginTop: DAIRY_SPACING.md,
  },
  collectBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary50,
    borderColor: DAIRY_COLORS.primary200,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  collectBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
  finalizeBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  finalizeBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.white,
  },
});
