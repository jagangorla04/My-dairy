import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiClientError,
  downloadExpenseCsvText,
  getExpenseSummaryReport,
  listExpenses,
} from '../../lib/api-client';
import {
  formatIndianDate,
  formatMilliUnits,
  formatPaiseToInr,
  getKolkataCurrentMonth,
  getKolkataToday,
} from '../../lib/format';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import type { ExpenseExportType, ExpensePeriod } from '../../types/dairy';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';

type ReportTab = ExpenseExportType;

const REPORT_TABS: { key: ReportTab; label: string }[] = [
  { key: 'pnl', label: 'P&L Surplus' },
  { key: 'daily', label: 'Daily' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'category', label: 'Category' },
  { key: 'feed', label: 'Feed History' },
  { key: 'medicine', label: 'Medicine' },
  { key: 'animal', label: 'By Animal' },
  { key: 'supplier', label: 'By Supplier' },
];

export function ExpenseReportsPnlView() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isOwner = user?.role === 'owner';

  const today = getKolkataToday();
  const currentMonth = getKolkataCurrentMonth();
  const [period, setPeriod] = useState<ExpensePeriod>('month');
  const [customFrom, setCustomFrom] = useState(`${currentMonth}-01`);
  const [customTo, setCustomTo] = useState(today);
  const [activeTab, setActiveTab] = useState<ReportTab>('pnl');
  const [exporting, setExporting] = useState(false);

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

  const fromDate = summaryQuery.data?.periodSummary.fromDate ?? `${currentMonth}-01`;
  const toDate = summaryQuery.data?.periodSummary.toDate ?? today;

  const historyQuery = useQuery({
    queryKey: ['expenses-report-list', activeTab, fromDate, toDate],
    queryFn: () =>
      listExpenses({
        from: fromDate,
        to: toDate,
        groupType:
          activeTab === 'feed'
            ? 'FEED'
            : activeTab === 'medicine'
              ? 'MEDICINE'
              : undefined,
      }),
    enabled: activeTab === 'monthly' || activeTab === 'feed' || activeTab === 'medicine',
  });

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const { filename, csv } = await downloadExpenseCsvText({
        type: activeTab,
        period,
        date: today,
        month: currentMonth,
        ...(period === 'custom' ? { from: customFrom, to: customTo } : {}),
      });

      const canShareFile = await Sharing.isAvailableAsync();
      if (canShareFile) {
        const csvFile = new File(Paths.cache, filename);
        csvFile.write(csv);
        await Sharing.shareAsync(csvFile.uri, {
          mimeType: 'text/csv',
          dialogTitle: filename,
          UTI: 'public.comma-separated-values-text',
        });
      } else {
        await Share.share({ message: csv, title: filename });
      }
    } catch (error) {
      Alert.alert(
        'Export Failed',
        error instanceof ApiClientError || error instanceof Error
          ? error.message
          : 'Unable to export CSV report.'
      );
    } finally {
      setExporting(false);
    }
  };

  const report = summaryQuery.data;
  const pnl = report?.profitAndLoss;
  const entries = historyQuery.data?.expenses ?? [];

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={summaryQuery.isRefetching || historyQuery.isRefetching}
          onRefresh={() => {
            void summaryQuery.refetch();
            void historyQuery.refetch();
          }}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      {/* Period Selector */}
      <View style={styles.pillRow}>
        {(['today', 'week', 'month', 'custom'] as const).map((p) => {
          const active = period === p;
          return (
            <Pressable
              key={p}
              testID={`pnl-period-${p}`}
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
            value={customFrom}
            onChangeText={setCustomFrom}
            placeholder="From YYYY-MM-DD"
            style={[styles.dateInput, styles.flex]}
          />
          <TextInput
            value={customTo}
            onChangeText={setCustomTo}
            placeholder="To YYYY-MM-DD"
            style={[styles.dateInput, styles.flex]}
          />
        </View>
      ) : null}

      {/* Owner-only Excel (.csv) Export */}
      {isOwner ? (
        <Pressable
          testID="export-expense-csv-btn"
          accessibilityRole="button"
          accessibilityState={{ disabled: exporting || !report }}
          disabled={exporting || !report}
          onPress={() => void handleExportCsv()}
          style={[styles.exportBtn, (exporting || !report) && styles.btnDisabled]}
        >
          {exporting ? (
            <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
          ) : (
            <Ionicons name="download-outline" size={18} color={DAIRY_COLORS.white} />
          )}
          <Text style={styles.exportBtnText}>
            {t.exportExcelCsv} ({REPORT_TABS.find((x) => x.key === activeTab)?.label})
          </Text>
        </Pressable>
      ) : null}

      {/* Report Tab Switcher */}
      <View style={styles.tabsGrid}>
        {REPORT_TABS.map((tab) => {
          const active = activeTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              testID={`report-tab-${tab.key}`}
              onPress={() => setActiveTab(tab.key)}
              style={[styles.tabChip, active && styles.tabChipActive]}
            >
              <Text style={[styles.tabChipText, active && styles.tabChipTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {summaryQuery.isLoading && !report ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.mutedText}>Calculating financial summary...</Text>
        </DairyCard>
      ) : null}

      {activeTab === 'pnl' && pnl ? (
        <>
          <Text style={styles.sectionTitle}>
            {t.operatingSurplus} ({formatIndianDate(pnl.fromDate)} – {formatIndianDate(pnl.toDate)})
          </Text>
          <DairyCard style={styles.pnlCard}>
            <View style={styles.pnlRow}>
              <Text style={styles.pnlLabel}>{t.milkSalesRevenue}</Text>
              <Text testID="pnl-milk-revenue" style={styles.pnlPositive}>
                {formatPaiseToInr(pnl.milkSalesRevenuePaise)}
              </Text>
            </View>
            <View style={styles.pnlRow}>
              <Text style={styles.pnlLabel}>(-) {t.feedLabel}</Text>
              <Text testID="pnl-feed-exp" style={styles.pnlNegative}>
                {formatPaiseToInr(pnl.feedExpensesPaise)}
              </Text>
            </View>
            <View style={styles.pnlRow}>
              <Text style={styles.pnlLabel}>(-) {t.medicineLabel}</Text>
              <Text testID="pnl-med-exp" style={styles.pnlNegative}>
                {formatPaiseToInr(pnl.medicineExpensesPaise)}
              </Text>
            </View>
            <View style={styles.pnlRow}>
              <Text style={styles.pnlLabel}>(-) {t.otherExpenseLabel}</Text>
              <Text testID="pnl-other-exp" style={styles.pnlNegative}>
                {formatPaiseToInr(pnl.otherExpensesPaise)}
              </Text>
            </View>
            <View style={styles.pnlDivider} />
            <View style={styles.pnlRow}>
              <Text style={styles.pnlLabelBold}>Total Recorded Expenses</Text>
              <Text style={styles.pnlLabelBold}>
                {formatPaiseToInr(pnl.totalRecordedExpensesPaise)}
              </Text>
            </View>
            <View style={styles.pnlSurplusRow}>
              <Text style={styles.surplusTitle}>Operating Surplus</Text>
              <Text
                testID="pnl-operating-surplus"
                style={[
                  styles.surplusValue,
                  pnl.operatingSurplusPaise < 0 && { color: DAIRY_COLORS.dangerText },
                ]}
              >
                {formatPaiseToInr(pnl.operatingSurplusPaise)}
              </Text>
            </View>
            <Text style={styles.disclosureText}>
              Operating surplus = Milk sales revenue − Feed − Medicine − Other recorded expenses. Excludes depreciation, livestock capital costs, or unrecorded expenses. Customer cash/advances are tracked separately below without double-counting.
            </Text>
          </DairyCard>

          <Text style={styles.sectionTitle}>Cash Flow &amp; Balance Separation</Text>
          <View style={styles.grid}>
            <DairyCard style={styles.statCard}>
              <Text style={styles.statLabel}>Cash Collected (Period)</Text>
              <Text testID="pnl-cash-collected" style={styles.statVal}>
                {formatPaiseToInr(pnl.cashCollectedPaise)}
              </Text>
            </DairyCard>
            <DairyCard style={styles.statCard}>
              <Text style={styles.statLabel}>Expenses Paid (Period)</Text>
              <Text testID="pnl-expenses-paid" style={styles.statVal}>
                {formatPaiseToInr(pnl.expensesActuallyPaidPaise)}
              </Text>
            </DairyCard>
            <DairyCard style={styles.statCard}>
              <Text style={styles.statLabel}>Customer Outstanding ({pnl.billingMonthReference})</Text>
              <Text style={styles.statVal}>{formatPaiseToInr(pnl.customerOutstandingPaise)}</Text>
            </DairyCard>
            <DairyCard style={styles.statCard}>
              <Text style={styles.statLabel}>Customer Advance ({pnl.billingMonthReference})</Text>
              <Text testID="pnl-customer-advance" style={styles.statVal}>
                {formatPaiseToInr(pnl.customerAdvancePaise)}
              </Text>
            </DairyCard>
            <DairyCard style={styles.statCard}>
              <Text style={styles.statLabel}>Supplier Outstanding Payable</Text>
              <Text
                testID="pnl-supplier-due"
                style={[
                  styles.statVal,
                  pnl.supplierOutstandingPaise > 0 && { color: DAIRY_COLORS.warningText },
                ]}
              >
                {formatPaiseToInr(pnl.supplierOutstandingPaise)}
              </Text>
            </DairyCard>
          </View>
        </>
      ) : null}

      {activeTab === 'daily' && report ? (
        <DairyCard style={styles.listCard}>
          {report.dailyTrend.length === 0 ? (
            <Text style={styles.mutedText}>No daily expenses in this range.</Text>
          ) : (
            report.dailyTrend.map((d, idx) => (
              <View key={d.date} style={[styles.listRow, idx > 0 && styles.rowDivider]}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{formatIndianDate(d.date)}</Text>
                  <Text style={styles.mutedText}>
                    Feed {formatPaiseToInr(d.feedPaise)} · Med {formatPaiseToInr(d.medicinePaise)} · Other{' '}
                    {formatPaiseToInr(d.otherPaise)}
                  </Text>
                </View>
                <Text style={styles.rowVal}>{formatPaiseToInr(d.totalPaise)}</Text>
              </View>
            ))
          )}
        </DairyCard>
      ) : null}

      {activeTab === 'category' && report ? (
        <DairyCard style={styles.listCard}>
          {report.byCategory.length === 0 ? (
            <Text style={styles.mutedText}>No category expenses in this range.</Text>
          ) : (
            report.byCategory.map((c, idx) => (
              <View key={c.categoryId} style={[styles.listRow, idx > 0 && styles.rowDivider]}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>
                    {c.categoryName} ({c.groupType})
                  </Text>
                  <Text style={styles.mutedText}>
                    {c.entryCount} entries · Unpaid {formatPaiseToInr(c.unpaidAmountPaise)}
                  </Text>
                </View>
                <Text style={styles.rowVal}>{formatPaiseToInr(c.totalAmountPaise)}</Text>
              </View>
            ))
          )}
        </DairyCard>
      ) : null}

      {activeTab === 'supplier' && report ? (
        <DairyCard style={styles.listCard}>
          {report.bySupplier.length === 0 ? (
            <Text style={styles.mutedText}>No supplier records in this range.</Text>
          ) : (
            report.bySupplier.map((s, idx) => (
              <View key={s.supplierName} style={[styles.listRow, idx > 0 && styles.rowDivider]}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>{s.supplierName}</Text>
                  <Text style={styles.mutedText}>
                    Paid {formatPaiseToInr(s.paidAmountPaise)} · Due{' '}
                    {formatPaiseToInr(s.outstandingPaise)}
                  </Text>
                </View>
                <Text style={styles.rowVal}>{formatPaiseToInr(s.totalAmountPaise)}</Text>
              </View>
            ))
          )}
        </DairyCard>
      ) : null}

      {activeTab === 'animal' && report ? (
        <DairyCard style={styles.listCard}>
          {report.byAnimal.length === 0 ? (
            <Text style={styles.mutedText}>
              No animal-linked expenses in this range (entire-dairy expenses are counted in P&amp;L).
            </Text>
          ) : (
            report.byAnimal.map((a, idx) => (
              <View key={a.animalId} style={[styles.listRow, idx > 0 && styles.rowDivider]}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>
                    {a.tagOrName} ({a.animalType})
                  </Text>
                  <Text style={styles.mutedText}>
                    Direct {formatPaiseToInr(a.directAmountPaise)} · Shared{' '}
                    {formatPaiseToInr(a.sharedAllocatedPaise)} · {a.entryCount} entries
                  </Text>
                </View>
                <Text style={styles.rowVal}>{formatPaiseToInr(a.totalAllocatedPaise)}</Text>
              </View>
            ))
          )}
        </DairyCard>
      ) : null}

      {(activeTab === 'monthly' || activeTab === 'feed' || activeTab === 'medicine') ? (
        <DairyCard style={styles.listCard}>
          {entries.length === 0 ? (
            <Text style={styles.mutedText}>No matching purchase records in this period.</Text>
          ) : (
            entries.map((e, idx) => (
              <View key={e.id} style={[styles.listRow, idx > 0 && styles.rowDivider]}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle}>
                    {e.itemName} ({e.categoryName})
                  </Text>
                  <Text style={styles.mutedText}>
                    {formatIndianDate(e.purchaseDate)} · {formatMilliUnits(e.quantityMilli, e.unit)} ·{' '}
                    {e.supplierName || 'No supplier'}
                  </Text>
                  {e.groupType === 'MEDICINE' && e.doctorName ? (
                    <Text style={styles.mutedText}>
                      Dr: {e.doctorName}
                      {e.treatmentPurpose ? ` · ${e.treatmentPurpose}` : ''}
                    </Text>
                  ) : null}
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Text style={styles.rowVal}>{formatPaiseToInr(e.totalAmountPaise)}</Text>
                  <StatusBadge
                    tone={e.paymentStatus === 'paid' ? 'success' : 'warning'}
                    label={e.paymentStatus.toUpperCase()}
                  />
                </View>
              </View>
            ))
          )}
        </DairyCard>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
    minHeight: 40,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    paddingHorizontal: 10,
    fontSize: 13,
  },
  exportBtn: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginBottom: DAIRY_SPACING.md,
  },
  exportBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.white,
  },
  tabsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: DAIRY_SPACING.md,
  },
  tabChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
  },
  tabChipActive: {
    backgroundColor: DAIRY_COLORS.primary800,
    borderColor: DAIRY_COLORS.primary800,
  },
  tabChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
  },
  tabChipTextActive: {
    color: DAIRY_COLORS.white,
  },
  loadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mutedText: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.xs,
  },
  pnlCard: {
    marginBottom: DAIRY_SPACING.md,
    gap: 6,
  },
  pnlRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pnlLabel: {
    fontSize: 13,
    color: DAIRY_COLORS.textSecondary,
  },
  pnlLabelBold: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  pnlPositive: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.primary800,
  },
  pnlNegative: {
    fontSize: 14,
    fontWeight: '700',
    color: DAIRY_COLORS.dangerText,
  },
  pnlDivider: {
    height: 1,
    backgroundColor: DAIRY_COLORS.border,
    marginVertical: 4,
  },
  pnlSurplusRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: DAIRY_COLORS.primary50,
    padding: 10,
    borderRadius: DAIRY_RADIUS.sm,
    marginTop: 4,
  },
  surplusTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
  },
  surplusValue: {
    fontSize: 18,
    fontWeight: '800',
    color: DAIRY_COLORS.primary800,
  },
  disclosureText: {
    fontSize: 11,
    color: DAIRY_COLORS.textMuted,
    marginTop: 4,
    lineHeight: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.lg,
  },
  statCard: {
    width: '48.5%',
    flexGrow: 1,
    padding: DAIRY_SPACING.md,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
  },
  statVal: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
    marginTop: 4,
  },
  listCard: {
    marginBottom: DAIRY_SPACING.lg,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 10,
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
  rowVal: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
