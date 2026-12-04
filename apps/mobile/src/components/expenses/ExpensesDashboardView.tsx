import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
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
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiClientError,
  deleteExpense,
  getExpenseSummaryReport,
  getSettings,
  listExpenses,
  updateExpense,
} from '../../lib/api-client';
import {
  formatIndianDate,
  formatMilliUnits,
  formatPaiseToInr,
  getKolkataCurrentMonth,
  getKolkataToday,
} from '../../lib/format';
import { useNetworkStatus } from '../../lib/network';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import type {
  DairyExpenseRecord,
  ExpenseGroupType,
  ExpensePaymentStatus,
  ExpensePeriod,
} from '../../types/dairy';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';

export interface ExpensesDashboardNavigation {
  onAddExpense: () => void;
  onEditExpense: (expenseId: string) => void;
  onOpenReports: () => void;
  onOpenAnimals: () => void;
}

export function ExpensesDashboardView({
  navigation,
}: {
  navigation: ExpensesDashboardNavigation;
}) {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const { isOnline } = useNetworkStatus();
  const queryClient = useQueryClient();
  const isOwner = user?.role === 'owner';

  const today = getKolkataToday();
  const currentMonth = getKolkataCurrentMonth();

  const [period, setPeriod] = useState<ExpensePeriod>('month');
  const [customFrom, setCustomFrom] = useState(`${currentMonth}-01`);
  const [customTo, setCustomTo] = useState(today);
  const [groupFilter, setGroupFilter] = useState<'ALL' | ExpenseGroupType>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | ExpensePaymentStatus>('ALL');
  const [search, setSearch] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: ['dairy-settings'],
    queryFn: getSettings,
  });

  const canRecordExpense =
    isOwner || Boolean(settingsQuery.data?.settings.managerCanRecordExpenses);

  const summaryQuery = useQuery({
    queryKey: ['expense-summary', period, today, currentMonth, customFrom, customTo],
    queryFn: () =>
      getExpenseSummaryReport({
        period,
        date: today,
        month: currentMonth,
        ...(period === 'custom' ? { from: customFrom, to: customTo } : {}),
      }),
  });

  const resolvedFrom =
    period === 'today'
      ? today
      : period === 'custom'
        ? customFrom
        : summaryQuery.data?.periodSummary.fromDate ?? `${currentMonth}-01`;
  const resolvedTo =
    period === 'today'
      ? today
      : period === 'custom'
        ? customTo
        : summaryQuery.data?.periodSummary.toDate ?? today;

  const expensesQuery = useQuery({
    queryKey: [
      'expenses',
      resolvedFrom,
      resolvedTo,
      groupFilter,
      paymentFilter,
      search,
    ],
    queryFn: () =>
      listExpenses({
        from: resolvedFrom,
        to: resolvedTo,
        groupType: groupFilter === 'ALL' ? undefined : groupFilter,
        paymentStatus: paymentFilter === 'ALL' ? undefined : paymentFilter,
        search: search.trim() ? search.trim() : undefined,
      }),
  });

  const invalidateExpenseQueries = async () => {
    await queryClient.invalidateQueries({ queryKey: ['expenses'] });
    await queryClient.invalidateQueries({ queryKey: ['expense-summary'] });
    await queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
  };

  const markPaidMutation = useMutation({
    mutationFn: (id: string) => updateExpense(id, { paymentStatus: 'paid' }),
    onSuccess: async () => {
      setActionError(null);
      await invalidateExpenseQueries();
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to mark expense paid');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteExpense,
    onSuccess: async () => {
      setActionError(null);
      await invalidateExpenseQueries();
    },
    onError: (err) => {
      setActionError(err instanceof ApiClientError ? err.message : 'Unable to delete expense');
    },
  });

  const confirmDelete = (exp: DairyExpenseRecord) => {
    Alert.alert(
      'Delete Expense?',
      `Delete "${exp.itemName}" (${formatPaiseToInr(exp.totalAmountPaise)})? This action is recorded in audit logs.`,
      [
        { text: t.cancel, style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => deleteMutation.mutate(exp.id),
        },
      ]
    );
  };

  const handleRefresh = () => {
    void Promise.all([
      settingsQuery.refetch(),
      summaryQuery.refetch(),
      expensesQuery.refetch(),
    ]);
  };

  const summary = summaryQuery.data;
  const expenses = expensesQuery.data?.expenses ?? [];
  const isRefreshing =
    summaryQuery.isRefetching || expensesQuery.isRefetching || settingsQuery.isRefetching;

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefresh}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      {/* Quick Navigation Row */}
      <View style={styles.topActionRow}>
        {canRecordExpense ? (
          <Pressable
            testID="add-expense-btn"
            accessibilityRole="button"
            disabled={!isOnline}
            onPress={navigation.onAddExpense}
            style={[styles.primaryCtaBtn, !isOnline && styles.btnDisabled]}
          >
            <Ionicons name="add-circle-outline" size={20} color={DAIRY_COLORS.white} />
            <Text style={styles.primaryCtaText}>{t.addExpenseBtn}</Text>
          </Pressable>
        ) : null}

        <Pressable
          testID="open-expense-reports-btn"
          accessibilityRole="button"
          onPress={navigation.onOpenReports}
          style={styles.secondaryCtaBtn}
        >
          <Ionicons name="analytics-outline" size={18} color={DAIRY_COLORS.primary800} />
          <Text style={styles.secondaryCtaText}>P&amp;L &amp; CSV</Text>
        </Pressable>

        <Pressable
          testID="open-animals-btn"
          accessibilityRole="button"
          onPress={navigation.onOpenAnimals}
          style={styles.secondaryCtaBtn}
        >
          <Ionicons name="paw-outline" size={18} color={DAIRY_COLORS.primary800} />
          <Text style={styles.secondaryCtaText}>{t.animalsTitle}</Text>
        </Pressable>
      </View>

      {!canRecordExpense ? (
        <DairyCard style={styles.noticeCard}>
          <Text style={styles.noticeText}>
            Manager expense entry is currently disabled by Owner in Settings (View-Only mode).
          </Text>
        </DairyCard>
      ) : null}

      {/* Dashboard Summary KPI Cards */}
      {summary ? (
        <>
          <Text style={styles.sectionTitle}>
            Today &amp; Month Summary ({currentMonth})
          </Text>
          <View style={styles.grid}>
            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.todayFeed}</Text>
              <Text testID="exp-today-feed" style={styles.kpiValue}>
                {formatPaiseToInr(summary.todaySummary.feedPaise)}
              </Text>
              <Text style={styles.kpiSub}>{formatIndianDate(summary.todayDate)}</Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.todayMedicine}</Text>
              <Text testID="exp-today-med" style={styles.kpiValue}>
                {formatPaiseToInr(summary.todaySummary.medicinePaise)}
              </Text>
              <Text style={styles.kpiSub}>
                Other: {formatPaiseToInr(summary.todaySummary.otherPaise)}
              </Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.monthFeed}</Text>
              <Text testID="exp-month-feed" style={styles.kpiValue}>
                {formatPaiseToInr(summary.monthSummary.feedPaise)}
              </Text>
              <Text style={styles.kpiSub}>{t.feedLabel}</Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.monthMedicine}</Text>
              <Text testID="exp-month-med" style={styles.kpiValue}>
                {formatPaiseToInr(summary.monthSummary.medicinePaise)}
              </Text>
              <Text style={styles.kpiSub}>
                {t.otherExpenseLabel}: {formatPaiseToInr(summary.monthSummary.otherPaise)}
              </Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.totalMonthExpenses}</Text>
              <Text testID="exp-month-total" style={styles.kpiValue}>
                {formatPaiseToInr(summary.monthSummary.totalExpensesPaise)}
              </Text>
              <Text style={styles.kpiSub}>
                Paid: {formatPaiseToInr(summary.monthSummary.paidExpensesPaise)}
              </Text>
            </DairyCard>

            <DairyCard
              style={
                summary.monthSummary.outstandingSupplierPaise > 0
                  ? { ...styles.kpiCard, ...styles.dueKpiCard }
                  : styles.kpiCard
              }
            >
              <Text style={styles.kpiLabel}>{t.supplierOutstanding}</Text>
              <Text
                testID="exp-supplier-due"
                style={[
                  styles.kpiValue,
                  summary.monthSummary.outstandingSupplierPaise > 0 && {
                    color: DAIRY_COLORS.warningText,
                  },
                ]}
              >
                {formatPaiseToInr(summary.monthSummary.outstandingSupplierPaise)}
              </Text>
              <Text style={styles.kpiSub}>{summary.monthSummary.unpaidCount} unpaid bills</Text>
            </DairyCard>
          </View>
        </>
      ) : null}

      {/* Period Filters */}
      <Text style={styles.sectionTitle}>Filter Expenses</Text>
      <View style={styles.pillRow}>
        {(['today', 'week', 'month', 'custom'] as const).map((p) => {
          const active = period === p;
          return (
            <Pressable
              key={p}
              testID={`exp-period-${p}`}
              onPress={() => setPeriod(p)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                {p === 'today'
                  ? 'Daily'
                  : p === 'week'
                    ? 'Weekly'
                    : p === 'month'
                      ? 'Monthly'
                      : 'Custom'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {period === 'custom' ? (
        <View style={styles.customDateRow}>
          <TextInput
            testID="exp-custom-from"
            value={customFrom}
            onChangeText={setCustomFrom}
            placeholder="From YYYY-MM-DD"
            style={[styles.dateInput, styles.flex]}
          />
          <TextInput
            testID="exp-custom-to"
            value={customTo}
            onChangeText={setCustomTo}
            placeholder="To YYYY-MM-DD"
            style={[styles.dateInput, styles.flex]}
          />
        </View>
      ) : null}

      {/* Group Filter */}
      <View style={styles.pillRow}>
        {(['ALL', 'FEED', 'MEDICINE', 'OTHER'] as const).map((g) => {
          const active = groupFilter === g;
          return (
            <Pressable
              key={g}
              testID={`exp-group-${g}`}
              onPress={() => setGroupFilter(g)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                {g === 'ALL'
                  ? 'All'
                  : g === 'FEED'
                    ? t.feedLabel
                    : g === 'MEDICINE'
                      ? t.medicineLabel
                      : t.otherExpenseLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Payment Filter + Search */}
      <View style={styles.pillRow}>
        {(['ALL', 'paid', 'unpaid'] as const).map((st) => {
          const active = paymentFilter === st;
          return (
            <Pressable
              key={st}
              testID={`exp-status-${st}`}
              onPress={() => setPaymentFilter(st)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillText, active && styles.pillTextActive]}>
                {st === 'ALL' ? 'All Status' : st === 'paid' ? t.paidStatus : t.unpaidStatus}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={DAIRY_COLORS.textMuted} />
        <TextInput
          testID="expense-search-input"
          value={search}
          onChangeText={setSearch}
          placeholder="Search item, supplier, category..."
          placeholderTextColor={DAIRY_COLORS.textMuted}
          style={styles.searchInput}
        />
      </View>

      {actionError ? (
        <View style={styles.errorBanner} accessibilityRole="alert">
          <Text style={styles.errorText}>{actionError}</Text>
        </View>
      ) : null}

      {expensesQuery.isLoading && expenses.length === 0 ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.mutedText}>Loading expenses...</Text>
        </DairyCard>
      ) : null}

      {!expensesQuery.isLoading && expenses.length === 0 ? (
        <DairyCard>
          <Text style={styles.emptyText}>No expenses recorded for the selected filters.</Text>
        </DairyCard>
      ) : null}

      <View style={styles.listGap}>
        {expenses.map((exp) => (
          <DairyCard key={exp.id} style={styles.expenseCard}>
            <View style={styles.cardTopRow}>
              <View style={styles.flex}>
                <Text style={styles.expItemName}>{exp.itemName}</Text>
                <Text style={styles.expCategoryLine}>
                  {exp.groupType} ·{' '}
                  {language === 'te' && exp.categoryTeluguName
                    ? exp.categoryTeluguName
                    : exp.categoryName}
                </Text>
              </View>
              <View style={styles.badgeCol}>
                <Text testID={`exp-total-${exp.id}`} style={styles.expAmount}>
                  {formatPaiseToInr(exp.totalAmountPaise)}
                </Text>
                <View style={styles.badgeRow}>
                  <StatusBadge
                    tone={exp.paymentStatus === 'paid' ? 'success' : 'warning'}
                    label={exp.paymentStatus === 'paid' ? t.paidStatus : t.unpaidStatus}
                  />
                  {exp.isFinalized ? <StatusBadge tone="neutral" label="LOCKED" /> : null}
                </View>
              </View>
            </View>

            <Text style={styles.metaText}>
              {formatIndianDate(exp.purchaseDate)} · {formatMilliUnits(exp.quantityMilli, exp.unit)} @{' '}
              {formatPaiseToInr(exp.unitPricePaise)}/{exp.unit}
              {exp.supplierName ? ` · Supplier: ${exp.supplierName}` : ''}
            </Text>

            {exp.animals.length > 0 ? (
              <Text style={styles.animalText}>
                Animals: {exp.animals.map((a) => a.tagOrName).join(', ')}
              </Text>
            ) : (
              <Text style={styles.metaText}>Scope: Entire Dairy</Text>
            )}

            {exp.groupType === 'MEDICINE' &&
            (exp.doctorName || exp.treatmentPurpose || exp.followUpDate) ? (
              <View style={styles.medBox}>
                {exp.doctorName ? (
                  <Text style={styles.medText}>Doctor: {exp.doctorName}</Text>
                ) : null}
                {exp.treatmentPurpose ? (
                  <Text style={styles.medText}>Purpose: {exp.treatmentPurpose}</Text>
                ) : null}
                {exp.followUpDate ? (
                  <Text style={styles.medText}>
                    Follow-up: {formatIndianDate(exp.followUpDate)}
                  </Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.cardActionRow}>
              <Pressable
                testID={`exp-detail-btn-${exp.id}`}
                onPress={() => navigation.onEditExpense(exp.id)}
                style={styles.smallBtn}
              >
                <Ionicons name="document-text-outline" size={16} color={DAIRY_COLORS.primary800} />
                <Text style={styles.smallBtnText}>
                  {isOwner && !exp.isFinalized ? 'Edit & Audit' : 'View Details'}
                </Text>
              </Pressable>

              {isOwner && exp.paymentStatus === 'unpaid' && !exp.isFinalized ? (
                <Pressable
                  testID={`exp-mark-paid-btn-${exp.id}`}
                  disabled={!isOnline || markPaidMutation.isPending}
                  onPress={() => markPaidMutation.mutate(exp.id)}
                  style={styles.paidQuickBtn}
                >
                  <Ionicons name="checkmark-outline" size={16} color={DAIRY_COLORS.white} />
                  <Text style={styles.paidQuickText}>Mark Paid</Text>
                </Pressable>
              ) : null}

              {isOwner && !exp.isFinalized ? (
                <Pressable
                  testID={`exp-delete-btn-${exp.id}`}
                  disabled={!isOnline || deleteMutation.isPending}
                  onPress={() => confirmDelete(exp)}
                  style={styles.deleteBtn}
                >
                  <Ionicons name="trash-outline" size={16} color={DAIRY_COLORS.dangerText} />
                </Pressable>
              ) : null}
            </View>
          </DairyCard>
        ))}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topActionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.md,
  },
  primaryCtaBtn: {
    flex: 1.4,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    minWidth: 150,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  primaryCtaText: {
    color: DAIRY_COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
  secondaryCtaBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    minWidth: 105,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    backgroundColor: DAIRY_COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  secondaryCtaText: {
    color: DAIRY_COLORS.primary900,
    fontSize: 13,
    fontWeight: '700',
  },
  noticeCard: {
    backgroundColor: DAIRY_COLORS.warningBg,
    borderColor: DAIRY_COLORS.warningBorder,
    marginBottom: DAIRY_SPACING.md,
  },
  noticeText: {
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.warningText,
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
    marginBottom: DAIRY_SPACING.md,
  },
  kpiCard: {
    width: '48.5%',
    flexGrow: 1,
    padding: DAIRY_SPACING.md,
  },
  dueKpiCard: {
    backgroundColor: DAIRY_COLORS.warningBg,
    borderColor: DAIRY_COLORS.warningBorder,
  },
  kpiLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
    marginTop: 4,
  },
  kpiSub: {
    fontSize: 11,
    color: DAIRY_COLORS.textMuted,
    marginTop: 2,
  },
  pillRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.xs,
    marginBottom: DAIRY_SPACING.sm,
  },
  pill: {
    flex: 1,
    minHeight: 36,
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  pillActive: {
    backgroundColor: DAIRY_COLORS.primary700,
    borderColor: DAIRY_COLORS.primary700,
  },
  pillText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
  },
  pillTextActive: {
    color: DAIRY_COLORS.white,
  },
  customDateRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.sm,
  },
  dateInput: {
    minHeight: 42,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    paddingHorizontal: 10,
    fontSize: 13,
    color: DAIRY_COLORS.text,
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
    marginBottom: DAIRY_SPACING.md,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    fontSize: 14,
    color: DAIRY_COLORS.text,
  },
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
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mutedText: {
    fontSize: 13,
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
  expenseCard: {
    padding: DAIRY_SPACING.md,
    gap: 6,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  expItemName: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  expCategoryLine: {
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.primary800,
    marginTop: 2,
  },
  badgeCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  expAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
  },
  badgeRow: {
    flexDirection: 'row',
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
  },
  animalText: {
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.primary800,
  },
  medBox: {
    backgroundColor: DAIRY_COLORS.primary50,
    borderRadius: DAIRY_RADIUS.sm,
    padding: 8,
    gap: 2,
  },
  medText: {
    fontSize: 12,
    color: DAIRY_COLORS.text,
  },
  cardActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: DAIRY_COLORS.border,
  },
  smallBtn: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: DAIRY_RADIUS.sm,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    backgroundColor: DAIRY_COLORS.primary50,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
  paidQuickBtn: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: DAIRY_RADIUS.sm,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  paidQuickText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.white,
  },
  deleteBtn: {
    minHeight: 36,
    minWidth: 36,
    marginLeft: 'auto',
    borderRadius: DAIRY_RADIUS.sm,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.dangerBorder,
    backgroundColor: DAIRY_COLORS.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
