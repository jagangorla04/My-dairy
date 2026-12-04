import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Edit3,
  History,
  PauseCircle,
  Phone,
  PlayCircle,
  Plus,
  Search,
  Users,
  X,
} from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';
import { EmptyState, ErrorState, LoadingState } from '../components/ui/StateViews';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  ApiClientError,
  createCustomer,
  getCustomerRateHistory,
  getSettings,
  listCustomers,
  updateCustomer,
  type CustomerRecord,
} from '../lib/api-client';
import {
  formatIndianDate,
  formatMlToLiters,
  formatPaiseToInr,
  getKolkataToday,
  isValidMilkQuantityMl,
  parseQuantityInputToMl,
  rupeesToPaise,
} from '../lib/format';
import { useNetworkStatus } from '../lib/pwa';

export function CustomersPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isOwner = user?.role === 'owner';
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'paused'>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);
  const [historyCustomer, setHistoryCustomer] = useState<CustomerRecord | null>(null);
  const [confirmToggleCustomer, setConfirmToggleCustomer] = useState<CustomerRecord | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [routeOrder, setRouteOrder] = useState('10');
  const [morningLiters, setMorningLiters] = useState('1');
  const [eveningLiters, setEveningLiters] = useState('0');
  const [rateRupees, setRateRupees] = useState('60');
  const [effectiveFrom, setEffectiveFrom] = useState(() => getKolkataToday());
  const [notes, setNotes] = useState('');

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => listCustomers(true),
  });

  const settingsQuery = useQuery({
    queryKey: ['dairy-settings'],
    queryFn: getSettings,
  });

  const rateHistoryQuery = useQuery({
    queryKey: ['customer-rate-history', historyCustomer?.id],
    queryFn: () => getCustomerRateHistory(historyCustomer!.id),
    enabled: Boolean(historyCustomer),
  });

  const resetForm = () => {
    setFullName('');
    setPhone('');
    setAddress('');
    setRouteOrder('10');
    setMorningLiters('1');
    setEveningLiters('0');
    setRateRupees(
      settingsQuery.data ? String(settingsQuery.data.settings.defaultRatePaise / 100) : '60'
    );
    setEffectiveFrom(getKolkataToday());
    setNotes('');
    setEditingCustomer(null);
    setFormError(null);
  };

  const openCreateForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (customer: CustomerRecord) => {
    setEditingCustomer(customer);
    setFullName(customer.fullName);
    setPhone(customer.phone);
    setAddress(customer.address);
    setRouteOrder(String(customer.routeOrder));
    setMorningLiters(String(customer.morningMl / 1000));
    setEveningLiters(String(customer.eveningMl / 1000));
    setRateRupees(String(customer.ratePerLiterPaise / 100));
    setEffectiveFrom(getKolkataToday());
    setNotes(customer.notes);
    setFormError(null);
    setShowForm(true);
  };

  const createMutation = useMutation({
    mutationFn: createCustomer,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
      setShowForm(false);
      resetForm();
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to save customer');
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vars: { id: string; input: Parameters<typeof updateCustomer>[1] }) =>
      updateCustomer(vars.id, vars.input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['deliveries'] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
      await queryClient.invalidateQueries({ queryKey: ['customer-rate-history'] });
      setShowForm(false);
      setConfirmToggleCustomer(null);
      resetForm();
    },
    onError: (err) => {
      setConfirmToggleCustomer(null);
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to update customer');
    },
  });

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);

    const parsedRatePaise = rupeesToPaise(rateRupees);
    const parsedMorningMl = parseQuantityInputToMl(morningLiters, 'L');
    const parsedEveningMl = parseQuantityInputToMl(eveningLiters, 'L');

    if (fullName.trim().length < 2) {
      setFormError('Customer name must be at least 2 characters.');
      return;
    }
    if (!isValidMilkQuantityMl(parsedMorningMl) || !isValidMilkQuantityMl(parsedEveningMl)) {
      setFormError('Morning and evening quantities must be in 250 ml (0.25 L) increments.');
      return;
    }
    if (parsedRatePaise < 100) {
      setFormError('Milk rate must be at least ₹1.00 per liter.');
      return;
    }

    if (editingCustomer) {
      const rateChanged = parsedRatePaise !== editingCustomer.ratePerLiterPaise;
      updateMutation.mutate({
        id: editingCustomer.id,
        input: {
          fullName: fullName.trim(),
          phone: phone.trim(),
          address: address.trim(),
          routeOrder: Math.max(1, Number(routeOrder) || 100),
          morningMl: parsedMorningMl,
          eveningMl: parsedEveningMl,
          ratePerLiterPaise: parsedRatePaise,
          ...(rateChanged ? { effectiveFrom } : {}),
          notes: notes.trim(),
        },
      });
    } else {
      createMutation.mutate({
        fullName: fullName.trim(),
        phone: phone.trim(),
        address: address.trim(),
        routeOrder: Math.max(1, Number(routeOrder) || 100),
        morningMl: parsedMorningMl,
        eveningMl: parsedEveningMl,
        ratePerLiterPaise: parsedRatePaise,
        notes: notes.trim(),
      });
    }
  }

  const customers = customersQuery.data?.customers ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter === 'active' && !c.isActive) return false;
      if (statusFilter === 'paused' && c.isActive) return false;
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.address.toLowerCase().includes(q)
      );
    });
  }, [customers, search, statusFilter]);

  return (
    <section className="space-y-4 sm:space-y-5">
      <PageHeader
        title={t.customersTitle}
        subtitle="Manage household milk quantities, routes, and historical ₹/L rates."
        badge={
          <StatusBadge
            tone="success"
            label={`${customers.filter((c) => c.isActive).length} ${t.activeBadge}`}
          />
        }
        actions={
          isOwner ? (
            <button
              type="button"
              disabled={!isOnline}
              onClick={openCreateForm}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-dairy-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-50 sm:w-auto"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{t.addCustomer}</span>
            </button>
          ) : (
            <StatusBadge tone="neutral" label={t.readOnlyManager} />
          )
        }
      />

      {showForm && isOwner ? (
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-2xl border border-dairy-200 bg-white p-4 shadow-xs sm:p-6"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">
              {editingCustomer ? `Edit ${editingCustomer.fullName}` : 'Add New Customer'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              className="min-h-11 rounded-xl px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            >
              Cancel
            </button>
          </div>

          {formError ? (
            <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
              {formError}
            </div>
          ) : null}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="cust-name" className="block text-sm font-semibold text-slate-800">
                Customer Name *
              </label>
              <input
                id="cust-name"
                type="text"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>

            <div>
              <label htmlFor="cust-phone" className="block text-sm font-semibold text-slate-800">
                Phone Number
              </label>
              <input
                id="cust-phone"
                type="tel"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="cust-address" className="block text-sm font-semibold text-slate-800">
                House / Street Address
              </label>
              <input
                id="cust-address"
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>

            <div>
              <label htmlFor="cust-morning" className="block text-sm font-semibold text-slate-800">
                Morning Default (Liters)
              </label>
              <input
                id="cust-morning"
                type="number"
                inputMode="decimal"
                step="0.25"
                min="0"
                value={morningLiters}
                onChange={(e) => setMorningLiters(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>

            <div>
              <label htmlFor="cust-evening" className="block text-sm font-semibold text-slate-800">
                Evening Default (Liters)
              </label>
              <input
                id="cust-evening"
                type="number"
                inputMode="decimal"
                step="0.25"
                min="0"
                value={eveningLiters}
                onChange={(e) => setEveningLiters(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>

            <div>
              <label htmlFor="cust-rate" className="block text-sm font-semibold text-slate-800">
                Milk Rate (₹ per Liter)
              </label>
              <input
                id="cust-rate"
                type="number"
                inputMode="decimal"
                step="0.5"
                min="1"
                required
                value={rateRupees}
                onChange={(e) => setRateRupees(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
              />
            </div>

            {editingCustomer &&
            rupeesToPaise(rateRupees) !== editingCustomer.ratePerLiterPaise ? (
              <div>
                <label
                  htmlFor="cust-effective-from"
                  className="block text-sm font-semibold text-slate-800"
                >
                  New Rate Effective From (IST)
                </label>
                <input
                  id="cust-effective-from"
                  type="date"
                  required
                  value={effectiveFrom}
                  onChange={(e) => setEffectiveFrom(e.target.value)}
                  className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
            ) : (
              <div>
                <label htmlFor="cust-route" className="block text-sm font-semibold text-slate-800">
                  Route Order
                </label>
                <input
                  id="cust-route"
                  type="number"
                  inputMode="numeric"
                  min="1"
                  value={routeOrder}
                  onChange={(e) => setRouteOrder(e.target.value)}
                  className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
                />
              </div>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
            <button
              type="submit"
              disabled={!isOnline || createMutation.isPending || updateMutation.isPending}
              className="inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-dairy-700 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-50 sm:w-auto"
            >
              {editingCustomer ? 'Save Changes' : 'Create Customer'}
            </button>
          </div>
        </form>
      ) : null}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <label htmlFor="customer-search" className="sr-only">
            Search customers
          </label>
          <input
            id="customer-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, phone, or address..."
            className="min-h-12 w-full rounded-xl border border-dairy-100 bg-white pl-11 pr-4 text-sm text-slate-900 shadow-xs focus:border-dairy-700"
          />
        </div>

        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-dairy-100 bg-white p-1 shadow-xs sm:w-auto">
          {(['all', 'active', 'paused'] as const).map((filter) => (
            <button
              key={filter}
              type="button"
              onClick={() => setStatusFilter(filter)}
              className={`min-h-10 rounded-lg px-3 text-xs font-semibold capitalize transition ${
                statusFilter === filter
                  ? 'bg-dairy-700 text-white'
                  : 'text-slate-600 hover:bg-dairy-50'
              }`}
            >
              {filter}
            </button>
          ))}
        </div>
      </div>

      {customersQuery.isPending ? (
        <LoadingState title="Loading customers..." message="Fetching customer directory." />
      ) : customersQuery.isError ? (
        <ErrorState
          title="Could not load customers"
          message={
            customersQuery.error instanceof ApiClientError
              ? customersQuery.error.message
              : 'Unable to load customers'
          }
          onRetry={() => void customersQuery.refetch()}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Users className="h-7 w-7" aria-hidden="true" />}
          title={customers.length === 0 ? 'No customers added yet' : 'No matching customers'}
          description={
            customers.length === 0
              ? 'Add your first dairy customer to configure morning/evening default liters and ₹ rates.'
              : 'Try clearing or changing your search filter.'
          }
        />
      ) : (
        <div className="grid gap-3">
          {filtered.map((customer) => (
            <article
              key={customer.id}
              className="rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-5"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="truncate text-base font-bold text-slate-900">
                      {customer.fullName}
                    </h2>
                    <StatusBadge
                      tone={customer.isActive ? 'success' : 'neutral'}
                      label={customer.isActive ? 'Active' : 'Paused'}
                    />
                  </div>

                  <div className="mt-2 grid grid-cols-3 gap-2 rounded-xl bg-dairy-50/60 p-2.5 text-center sm:inline-flex sm:gap-4 sm:bg-transparent sm:p-0 sm:text-left">
                    <div>
                      <span className="block text-[11px] text-slate-500">Morning</span>
                      <span className="text-sm font-bold text-slate-900">
                        {formatMlToLiters(customer.morningMl)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">Evening</span>
                      <span className="text-sm font-bold text-slate-900">
                        {formatMlToLiters(customer.eveningMl)}
                      </span>
                    </div>
                    <div>
                      <span className="block text-[11px] text-slate-500">Rate</span>
                      <span className="text-sm font-bold text-dairy-800">
                        {formatPaiseToInr(customer.ratePerLiterPaise)}/L
                      </span>
                    </div>
                  </div>

                  {(customer.phone || customer.address) ? (
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                      {customer.phone ? (
                        <a
                          href={`tel:${customer.phone}`}
                          className="inline-flex items-center gap-1 font-semibold text-dairy-800 hover:underline"
                        >
                          <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{customer.phone}</span>
                        </a>
                      ) : null}
                      {customer.address ? <span>{customer.address}</span> : null}
                    </div>
                  ) : null}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHistoryCustomer(customer)}
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 sm:text-sm"
                  >
                    <History className="h-4 w-4" aria-hidden="true" />
                    <span>Rate History</span>
                  </button>

                  {isOwner ? (
                    <>
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => openEditForm(customer)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-dairy-200 bg-dairy-50 px-3.5 py-2 text-xs font-semibold text-dairy-900 transition hover:bg-dairy-100 disabled:opacity-50 sm:text-sm"
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        disabled={!isOnline || updateMutation.isPending}
                        onClick={() => setConfirmToggleCustomer(customer)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 sm:text-sm"
                      >
                        {customer.isActive ? (
                          <>
                            <PauseCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Resume</span>
                          </>
                        )}
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {historyCustomer ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Rate history for ${historyCustomer.fullName}`}
        >
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 pb-safe shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Rate History</h2>
                <p className="text-xs text-slate-500">{historyCustomer.fullName}</p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryCustomer(null)}
                aria-label="Close rate history"
                className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-2.5 overflow-y-auto">
              {rateHistoryQuery.isPending ? (
                <LoadingState title="Loading rate history..." />
              ) : rateHistoryQuery.isError ? (
                <ErrorState
                  title="Could not load rate history"
                  message="Unable to fetch historical rates."
                />
              ) : (rateHistoryQuery.data?.history ?? []).length === 0 ? (
                <p className="text-sm text-slate-600">No rate history entries recorded.</p>
              ) : (
                (rateHistoryQuery.data?.history ?? []).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-xl border border-dairy-100 bg-dairy-50/40 px-4 py-3"
                  >
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {formatPaiseToInr(entry.ratePerLiterPaise)} / L
                      </p>
                      <p className="text-xs text-slate-600">
                        Effective from:{' '}
                        {entry.effectiveFrom === '1970-01-01'
                          ? 'Initial Baseline'
                          : formatIndianDate(entry.effectiveFrom)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        isOpen={Boolean(confirmToggleCustomer)}
        title={
          confirmToggleCustomer?.isActive
            ? `Pause ${confirmToggleCustomer.fullName}?`
            : `Resume ${confirmToggleCustomer?.fullName}?`
        }
        description={
          confirmToggleCustomer?.isActive
            ? 'Paused customers are hidden from future daily delivery checklists, while past deliveries and bills remain intact.'
            : 'Resuming this customer makes them active again on daily delivery routes.'
        }
        confirmLabel={confirmToggleCustomer?.isActive ? 'Pause Customer' : 'Resume Customer'}
        tone={confirmToggleCustomer?.isActive ? 'danger' : 'primary'}
        isBusy={updateMutation.isPending}
        onCancel={() => setConfirmToggleCustomer(null)}
        onConfirm={() => {
          if (confirmToggleCustomer) {
            updateMutation.mutate({
              id: confirmToggleCustomer.id,
              input: { isActive: !confirmToggleCustomer.isActive },
            });
          }
        }}
      />
    </section>
  );
}
