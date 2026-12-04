import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  Database,
  IndianRupee,
  Milk,
  Moon,
  RefreshCw,
  Server,
  Sun,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../components/ui/StateViews';
import { StatusBadge } from '../components/ui/StatusBadge';
import { APP_CONFIG } from '../config/app-config';
import { useLanguage } from '../context/LanguageContext';
import {
  ApiClientError,
  fetchHealthStatus,
  getDeliveries,
  getSummaryReport,
  listCashPayments,
} from '../lib/api-client';
import {
  formatIndianDate,
  formatMlToLiters,
  formatPaiseToInr,
  getKolkataCurrentMonth,
  getKolkataToday,
} from '../lib/format';

export function DashboardPage() {
  const { t } = useLanguage();
  const today = getKolkataToday();
  const currentMonth = getKolkataCurrentMonth();

  const quickActions = [
    {
      title: t.recordMorningDelivery,
      description: `${t.morning} & ${t.evening}`,
      to: '/delivery/morning',
      icon: Milk,
    },
    {
      title: t.viewCustomers,
      description: t.activeCustomers,
      to: '/customers',
      icon: Users,
    },
    {
      title: t.collectCash,
      description: `${APP_CONFIG.currencySymbol} ${t.cashPaymentsTitle}`,
      to: '/payments',
      icon: IndianRupee,
    },
  ];

  const healthQuery = useQuery({
    queryKey: ['system-health'],
    queryFn: fetchHealthStatus,
  });

  const summaryQuery = useQuery({
    queryKey: ['summary-report', today, currentMonth],
    queryFn: () => getSummaryReport({ date: today, month: currentMonth }),
  });

  const paymentsQuery = useQuery({
    queryKey: ['cash-payments', currentMonth],
    queryFn: () => listCashPayments({ month: currentMonth }),
  });

  const morningQuery = useQuery({
    queryKey: ['deliveries', today, 'morning'],
    queryFn: () => getDeliveries(today, 'morning'),
  });

  const eveningQuery = useQuery({
    queryKey: ['deliveries', today, 'evening'],
    queryFn: () => getDeliveries(today, 'evening'),
  });

  const health = healthQuery.data;
  const summary = summaryQuery.data;

  const todayTotalMl =
    (summary?.todayMorning.litersMl ?? 0) + (summary?.todayEvening.litersMl ?? 0);
  const todaySalesPaise =
    (summary?.todayMorning.amountPaise ?? 0) + (summary?.todayEvening.amountPaise ?? 0);

  const todayCashPaise = (paymentsQuery.data?.payments ?? [])
    .filter((p) => p.paymentDate === (summary?.date ?? today))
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

  const isRefreshing =
    healthQuery.isFetching ||
    summaryQuery.isFetching ||
    paymentsQuery.isFetching ||
    morningQuery.isFetching ||
    eveningQuery.isFetching;

  return (
    <section className="space-y-5">
      <PageHeader
        title={t.dashboardTitle}
        subtitle={`${formatIndianDate(summary?.date ?? today)} · ${APP_CONFIG.timezone}`}
        badge={
          health ? (
            <StatusBadge
              tone={health.status === 'ok' ? 'success' : 'warning'}
              label={health.status === 'ok' ? 'System Ready' : 'Database Degraded'}
            />
          ) : null
        }
        actions={
          <button
            type="button"
            onClick={() => {
              void healthQuery.refetch();
              void summaryQuery.refetch();
              void paymentsQuery.refetch();
              void morningQuery.refetch();
              void eveningQuery.refetch();
            }}
            disabled={isRefreshing}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dairy-200 bg-white px-4 py-2.5 text-sm font-semibold text-dairy-900 transition hover:bg-dairy-50 disabled:opacity-60 sm:w-auto"
          >
            <RefreshCw
              className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{t.refresh}</span>
          </button>
        }
      />

      <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-3">
        {quickActions.map((action) => {
          const Icon = action.icon;
          return (
            <Link
              key={action.to}
              to={action.to}
              className="flex min-h-14 items-center gap-3 rounded-2xl border border-dairy-200 bg-white p-3.5 shadow-xs transition hover:border-dairy-300 hover:bg-dairy-50/50"
            >
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-dairy-700 text-white">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 sm:text-base">
                  {action.title}
                </p>
                <p className="truncate text-xs text-slate-600">{action.description}</p>
              </div>
            </Link>
          );
        })}
      </div>

      {summaryQuery.isPending ? (
        <LoadingState title="Loading daily summary..." message="Fetching today's dairy totals." />
      ) : summaryQuery.isError ? (
        <ErrorState
          title="Could not load dairy summary"
          message={
            summaryQuery.error instanceof ApiClientError
              ? summaryQuery.error.message
              : 'Unable to load dashboard summary'
          }
          onRetry={() => void summaryQuery.refetch()}
        />
      ) : summary ? (
        <>
          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{t.todaysMilk}</span>
                <Milk className="h-4 w-4 text-dairy-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {formatMlToLiters(todayTotalMl)}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {t.morning}: {formatMlToLiters(summary.todayMorning.litersMl)} · {t.evening}:{' '}
                {formatMlToLiters(summary.todayEvening.litersMl)}
              </p>
            </div>

            <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{t.todaysSales}</span>
                <IndianRupee className="h-4 w-4 text-dairy-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-dairy-800">
                {formatPaiseToInr(todaySalesPaise)}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {t.morning}: {formatPaiseToInr(summary.todayMorning.amountPaise)}
              </p>
            </div>

            <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{t.todaysCash}</span>
                <IndianRupee className="h-4 w-4 text-dairy-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {formatPaiseToInr(todayCashPaise)}
              </p>
              <p className="mt-1 text-xs text-slate-600">{t.monthlyCollections}: {formatPaiseToInr(summary.monthly.cashCollectedPaise)}</p>
            </div>

            <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{t.pendingDeliveries}</span>
                <Clock className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                {totalPendingDeliveries}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {t.morning}: {pendingMorning} · {t.evening}: {pendingEvening}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 lg:grid-cols-4">
            <Link
              to="/delivery/morning"
              className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs transition hover:border-dairy-200"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{t.morningMilk}</span>
                <Sun className="h-4 w-4 text-amber-600" aria-hidden="true" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
                {formatMlToLiters(summary.todayMorning.litersMl)}
              </p>
              <p className="mt-1 text-xs font-medium text-dairy-800">
                {formatPaiseToInr(summary.todayMorning.amountPaise)}
              </p>
              <p className="mt-1 text-[11px] font-medium text-slate-600">
                {morningDeliveredCount} {t.deliveredCount} · {morningSkippedCount} {t.skippedCount} · {pendingMorning} {t.pendingCount}
              </p>
            </Link>

            <Link
              to="/delivery/evening"
              className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs transition hover:border-dairy-200"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{t.eveningMilk}</span>
                <Moon className="h-4 w-4 text-dairy-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
                {formatMlToLiters(summary.todayEvening.litersMl)}
              </p>
              <p className="mt-1 text-xs font-medium text-dairy-800">
                {formatPaiseToInr(summary.todayEvening.amountPaise)}
              </p>
              <p className="mt-1 text-[11px] font-medium text-slate-600">
                {eveningDeliveredCount} {t.deliveredCount} · {eveningSkippedCount} {t.skippedCount} · {pendingEvening} {t.pendingCount}
              </p>
            </Link>

            <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500">{t.activeCustomers}</span>
                <Users className="h-4 w-4 text-dairy-700" aria-hidden="true" />
              </div>
              <p className="mt-2 text-xl font-bold tabular-nums text-slate-900">
                {summary.activeCustomers}
              </p>
              <p className="mt-1 text-xs text-slate-600">{t.customersTitle}</p>
            </div>

            <div className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
              <span className="text-xs font-medium text-slate-500">
                {t.monthlyCollections} ({summary.month})
              </span>
              <p className="mt-2 text-lg font-bold tabular-nums text-dairy-800">
                {formatPaiseToInr(summary.monthly.cashCollectedPaise)}
              </p>
              <p className="mt-1 text-xs text-amber-800">
                {t.monthlyOutstanding}: {formatPaiseToInr(summary.monthly.outstandingBalancePaise)}
              </p>
            </div>
          </div>
        </>
      ) : null}

      {health ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
            <div className="flex min-w-0 items-center gap-3">
              <Server className="h-5 w-5 shrink-0 text-dairy-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">Backend API</p>
                <p className="truncate text-xs text-slate-500">
                  {health.service} ({health.environment})
                </p>
              </div>
            </div>
            <StatusBadge tone="success" label="Connected" />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs">
            <div className="flex min-w-0 items-center gap-3">
              <Database className="h-5 w-5 shrink-0 text-dairy-700" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-slate-900">D1 Database</p>
                <p className="truncate text-xs text-slate-500">
                  {APP_CONFIG.currencySymbol} {health.currency} · {health.timezone}
                </p>
              </div>
            </div>
            <StatusBadge
              tone={health.database.connected ? 'success' : 'danger'}
              label={health.database.connected ? 'Reachable' : 'Disconnected'}
            />
          </div>
        </div>
      ) : null}
    </section>
  );
}
