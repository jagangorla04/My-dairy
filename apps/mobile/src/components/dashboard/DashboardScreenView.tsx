import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  fetchHealthStatus,
  getDeliveries,
  getSummaryReport,
  listCashPayments,
} from '../../lib/api-client';
import {
  formatIndianDate,
  formatMlToLiters,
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
import { AppUpdateBanner } from '../ui/AppUpdateBanner';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';

export interface DashboardNavigation {
  onMorningDelivery: () => void;
  onEveningDelivery: () => void;
  onCustomers: () => void;
  onPayments: () => void;
  onExpenses?: () => void;
}

export function DashboardScreenView({ navigation }: { navigation: DashboardNavigation }) {
  const { user } = useAuth();
  const { language, t, toggleLanguage } = useLanguage();
  const { isOnline } = useNetworkStatus();
  const today = getKolkataToday();
  const currentMonth = getKolkataCurrentMonth();

  const healthQuery = useQuery({
    queryKey: ['system-health'],
    queryFn: fetchHealthStatus,
    refetchInterval: 60_000,
  });

  const summaryQuery = useQuery({
    queryKey: ['summary-report', today, currentMonth],
    queryFn: () => getSummaryReport({ date: today, month: currentMonth }),
    refetchInterval: 60_000,
  });

  const paymentsQuery = useQuery({
    queryKey: ['cash-payments', currentMonth],
    queryFn: () => listCashPayments({ month: currentMonth }),
    refetchInterval: 60_000,
  });

  const morningQuery = useQuery({
    queryKey: ['deliveries', today, 'morning'],
    queryFn: () => getDeliveries(today, 'morning'),
    refetchInterval: 60_000,
  });

  const eveningQuery = useQuery({
    queryKey: ['deliveries', today, 'evening'],
    queryFn: () => getDeliveries(today, 'evening'),
    refetchInterval: 60_000,
  });

  const isRefreshing =
    healthQuery.isRefetching ||
    summaryQuery.isRefetching ||
    paymentsQuery.isRefetching ||
    morningQuery.isRefetching ||
    eveningQuery.isRefetching;

  const handleRefreshAll = () => {
    void Promise.all([
      healthQuery.refetch(),
      summaryQuery.refetch(),
      paymentsQuery.refetch(),
      morningQuery.refetch(),
      eveningQuery.refetch(),
    ]);
  };

  const summary = summaryQuery.data;
  const health = healthQuery.data;

  const todayMorningMl = summary?.todayMorning.litersMl ?? 0;
  const todayEveningMl = summary?.todayEvening.litersMl ?? 0;
  const todayTotalMl = todayMorningMl + todayEveningMl;
  const todaySalesPaise =
    (summary?.todayMorning.amountPaise ?? 0) + (summary?.todayEvening.amountPaise ?? 0);

  const summaryDate = summary?.date ?? today;
  const todayCashPaise = (paymentsQuery.data?.payments ?? [])
    .filter((p) => p.paymentDate === summaryDate)
    .reduce((sum, p) => sum + p.amountPaise, 0);

  const morningDeliveredCount =
    summary?.todayMorning.deliveredCount ??
    (morningQuery.data?.items ?? []).filter((i) => i.status === 'delivered').length;
  const morningSkippedCount =
    summary?.todayMorning.skippedCount ??
    (morningQuery.data?.items ?? []).filter((i) => i.status === 'skipped').length;
  const pendingMorning =
    summary?.todayMorning.pendingCount ??
    (morningQuery.data?.items ?? []).filter(
      (item) => item.deliveryId === null && item.defaultQuantityMl > 0
    ).length;

  const eveningDeliveredCount =
    summary?.todayEvening.deliveredCount ??
    (eveningQuery.data?.items ?? []).filter((i) => i.status === 'delivered').length;
  const eveningSkippedCount =
    summary?.todayEvening.skippedCount ??
    (eveningQuery.data?.items ?? []).filter((i) => i.status === 'skipped').length;
  const pendingEvening =
    summary?.todayEvening.pendingCount ??
    (eveningQuery.data?.items ?? []).filter(
      (item) => item.deliveryId === null && item.defaultQuantityMl > 0
    ).length;
  const totalPendingDeliveries = pendingMorning + pendingEvening;

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={handleRefreshAll}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      <DairyCard style={styles.heroCard}>
        <View style={styles.heroHeaderRow}>
          <View style={styles.heroTextCol}>
            <Text style={styles.greeting}>Hello, {user?.fullName ?? 'Staff'}</Text>
            <Text style={styles.dateText}>{formatIndianDate(summaryDate)} · {currentMonth}</Text>
          </View>
          <View style={styles.heroBadges}>
            <Pressable
              testID="dashboard-language-toggle"
              accessibilityRole="button"
              accessibilityLabel={`Switch language to ${t.switchLanguageTo}`}
              onPress={toggleLanguage}
              style={styles.langTogglePill}
            >
              <Text style={styles.langToggleText}>{language === 'en' ? 'తెలుగు' : 'EN'}</Text>
            </Pressable>
            <StatusBadge
              tone={user?.role === 'owner' ? 'success' : 'neutral'}
              label={user?.role === 'owner' ? 'OWNER' : 'MANAGER'}
            />
            <Pressable
              testID="dashboard-refresh-button"
              accessibilityRole="button"
              accessibilityLabel="Refresh Dashboard"
              onPress={handleRefreshAll}
              style={styles.refreshBtn}
            >
              {isRefreshing ? (
                <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
              ) : (
                <Ionicons name="refresh-outline" size={20} color={DAIRY_COLORS.primary700} />
              )}
            </Pressable>
          </View>
        </View>

        <View style={styles.healthRow}>
          <StatusBadge
            tone={
              !isOnline
                ? 'warning'
                : healthQuery.isError
                  ? 'danger'
                  : health?.status === 'ok'
                    ? 'success'
                    : 'neutral'
            }
            label={
              !isOnline
                ? 'Cached Data (Offline)'
                : healthQuery.isError
                  ? 'Server Unreachable'
                  : health?.database.connected
                    ? 'Live Sync Ready'
                    : 'Checking Server...'
            }
          />
        </View>
      </DairyCard>

      <AppUpdateBanner />

      {summaryQuery.isLoading && !summary ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.loadingText}>Loading today&apos;s dairy summary...</Text>
        </DairyCard>
      ) : null}

      {summaryQuery.isError && !summary ? (
        <DairyCard style={styles.errorCard}>
          <Text style={styles.errorTitle}>Unable to load dashboard</Text>
          <Text style={styles.errorText}>
            {summaryQuery.error instanceof Error
              ? summaryQuery.error.message
              : 'Please check your connection and try again.'}
          </Text>
          <Pressable style={styles.retryBtn} onPress={handleRefreshAll}>
            <Text style={styles.retryText}>Retry</Text>
          </Pressable>
        </DairyCard>
      ) : null}

      {summary ? (
        <>
          <Text style={styles.sectionTitle}>Today&apos;s Operations</Text>
          <View style={styles.grid}>
            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.todaysMilk}</Text>
              <Text testID="kpi-today-total-milk" style={styles.kpiValue}>
                {formatMlToLiters(todayTotalMl)}
              </Text>
              <Text style={styles.kpiSub}>
                {t.morning}: {formatMlToLiters(todayMorningMl)} · {t.evening}: {formatMlToLiters(todayEveningMl)}
              </Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.todaysSales}</Text>
              <Text testID="kpi-today-sales" style={styles.kpiValue}>
                {formatPaiseToInr(todaySalesPaise)}
              </Text>
              <Text style={styles.kpiSub}>{t.morning} + {t.evening}</Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.morningMilk}</Text>
              <Text testID="kpi-morning-liters" style={styles.kpiValue}>
                {formatMlToLiters(todayMorningMl)}
              </Text>
              <Text style={styles.kpiSub}>
                {formatPaiseToInr(summary.todayMorning.amountPaise)} · {morningDeliveredCount}D/{morningSkippedCount}S/{pendingMorning}P
              </Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.eveningMilk}</Text>
              <Text testID="kpi-evening-liters" style={styles.kpiValue}>
                {formatMlToLiters(todayEveningMl)}
              </Text>
              <Text style={styles.kpiSub}>
                {formatPaiseToInr(summary.todayEvening.amountPaise)} · {eveningDeliveredCount}D/{eveningSkippedCount}S/{pendingEvening}P
              </Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.todaysCash}</Text>
              <Text testID="kpi-today-cash" style={styles.kpiValue}>
                {formatPaiseToInr(todayCashPaise)}
              </Text>
              <Text style={styles.kpiSub}>{t.monthlyCollections}</Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.pendingDeliveries}</Text>
              <Text testID="kpi-pending-count" style={styles.kpiValue}>
                {totalPendingDeliveries}
              </Text>
              <Text style={styles.kpiSub}>
                {t.morning}: {pendingMorning} · {t.evening}: {pendingEvening} · {summary.activeCustomers} {t.activeCustomers}
              </Text>
            </DairyCard>
          </View>

          <Text style={styles.sectionTitle}>Monthly Overview ({summary.month})</Text>
          <View style={styles.grid}>
            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.monthlyCollections}</Text>
              <Text testID="kpi-monthly-collections" style={styles.kpiValue}>
                {formatPaiseToInr(summary.monthly.cashCollectedPaise)}
              </Text>
              <Text style={styles.kpiSub}>
                Sales {formatPaiseToInr(summary.monthly.milkAmountPaise)}
              </Text>
            </DairyCard>

            <DairyCard style={styles.kpiCard}>
              <Text style={styles.kpiLabel}>{t.monthlyOutstanding}</Text>
              <Text testID="kpi-monthly-outstanding" style={styles.kpiValue}>
                {formatPaiseToInr(summary.monthly.outstandingBalancePaise)}
              </Text>
              <Text style={styles.kpiSub}>{summary.activeCustomers} {t.activeCustomers}</Text>
            </DairyCard>
          </View>
        </>
      ) : null}

      <Text style={styles.sectionTitle}>{t.quickActions}</Text>
      <View style={styles.actionsList}>
        <Pressable
          testID="qa-morning-delivery"
          style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
          onPress={navigation.onMorningDelivery}
        >
          <Ionicons name="sunny-outline" size={22} color={DAIRY_COLORS.primary700} />
          <View style={styles.actionTextCol}>
            <Text style={styles.actionTitle}>{t.recordMorning}</Text>
            <Text style={styles.actionSub}>250 ml · {t.selectAll}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
        </Pressable>

        <Pressable
          testID="qa-evening-delivery"
          style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
          onPress={navigation.onEveningDelivery}
        >
          <Ionicons name="moon-outline" size={22} color={DAIRY_COLORS.primary700} />
          <View style={styles.actionTextCol}>
            <Text style={styles.actionTitle}>{t.recordEvening}</Text>
            <Text style={styles.actionSub}>250 ml · {t.selectAll}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
        </Pressable>

        <Pressable
          testID="qa-view-customers"
          style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
          onPress={navigation.onCustomers}
        >
          <Ionicons name="people-outline" size={22} color={DAIRY_COLORS.primary700} />
          <View style={styles.actionTextCol}>
            <Text style={styles.actionTitle}>{t.viewCustomers}</Text>
            <Text style={styles.actionSub}>{t.activeCustomers}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
        </Pressable>

        <Pressable
          testID="qa-collect-cash"
          style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
          onPress={navigation.onPayments}
        >
          <Ionicons name="cash-outline" size={22} color={DAIRY_COLORS.primary700} />
          <View style={styles.actionTextCol}>
            <Text style={styles.actionTitle}>{t.collectCash}</Text>
            <Text style={styles.actionSub}>₹ {t.recordCashPayment}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
        </Pressable>

        {navigation.onExpenses ? (
          <Pressable
            testID="qa-expenses"
            style={({ pressed }) => [styles.actionBtn, pressed && styles.actionPressed]}
            onPress={navigation.onExpenses}
          >
            <Ionicons name="wallet-outline" size={22} color={DAIRY_COLORS.primary700} />
            <View style={styles.actionTextCol}>
              <Text style={styles.actionTitle}>{t.headerExpenses}</Text>
              <Text style={styles.actionSub}>
                {t.feedLabel} · {t.medicineLabel} · {t.operatingSurplus}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    backgroundColor: DAIRY_COLORS.primary50,
    borderColor: DAIRY_COLORS.primary200,
    marginBottom: DAIRY_SPACING.lg,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: DAIRY_SPACING.sm,
  },
  heroTextCol: {
    flex: 1,
  },
  heroBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DAIRY_SPACING.sm,
  },
  langTogglePill: {
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: DAIRY_RADIUS.pill,
    backgroundColor: DAIRY_COLORS.white,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  langToggleText: {
    fontSize: 12,
    fontWeight: '800',
    color: DAIRY_COLORS.primary800,
  },
  refreshBtn: {
    minWidth: 40,
    minHeight: 40,
    borderRadius: DAIRY_RADIUS.pill,
    backgroundColor: DAIRY_COLORS.white,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  greeting: {
    fontSize: 20,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
  },
  dateText: {
    fontSize: 13,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  healthRow: {
    marginTop: DAIRY_SPACING.md,
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.lg,
  },
  loadingText: {
    fontSize: 14,
    color: DAIRY_COLORS.textSecondary,
  },
  errorCard: {
    borderColor: DAIRY_COLORS.dangerBorder,
    backgroundColor: DAIRY_COLORS.dangerBg,
    marginBottom: DAIRY_SPACING.lg,
  },
  errorTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.dangerText,
  },
  errorText: {
    fontSize: 13,
    color: DAIRY_COLORS.dangerText,
    marginTop: 4,
  },
  retryBtn: {
    marginTop: DAIRY_SPACING.md,
    minHeight: 44,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.dangerText,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    color: DAIRY_COLORS.white,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.sm,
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
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
  },
  kpiValue: {
    fontSize: 20,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
    marginTop: 4,
  },
  kpiSub: {
    fontSize: 11,
    color: DAIRY_COLORS.textMuted,
    marginTop: 4,
  },
  actionsList: {
    gap: DAIRY_SPACING.sm,
  },
  actionBtn: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: DAIRY_SPACING.md,
    backgroundColor: DAIRY_COLORS.white,
    borderRadius: DAIRY_RADIUS.lg,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    paddingHorizontal: DAIRY_SPACING.lg,
    paddingVertical: DAIRY_SPACING.md,
  },
  actionPressed: {
    backgroundColor: DAIRY_COLORS.primary50,
  },
  actionTextCol: {
    flex: 1,
  },
  actionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  actionSub: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
});
