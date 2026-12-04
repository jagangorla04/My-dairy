import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { History, KeyRound, Save, Shield, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'react-router-dom';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { PageHeader } from '../components/ui/PageHeader';
import { ErrorState, LoadingState } from '../components/ui/StateViews';
import { StatusBadge } from '../components/ui/StatusBadge';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import {
  ApiClientError,
  changePassword,
  createUser,
  getSettings,
  listAuditLogs,
  listUsers,
  updateSettings,
  updateUser,
  type AuthUser,
} from '../lib/api-client';
import { formatIndianDateTime, rupeesToPaise } from '../lib/format';
import { useNetworkStatus } from '../lib/pwa';

export function SettingsPage() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const { hash } = useLocation();
  const isOwner = user?.role === 'owner';
  const isOnline = useNetworkStatus();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!hash) {
      return;
    }
    const targetId = hash.replace(/^#/, '');
    const el = document.getElementById(targetId);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash]);

  const settingsQuery = useQuery({
    queryKey: ['dairy-settings'],
    queryFn: getSettings,
  });

  const usersQuery = useQuery({
    queryKey: ['staff-users'],
    queryFn: listUsers,
    enabled: isOwner,
  });

  const auditLogsQuery = useQuery({
    queryKey: ['audit-logs'],
    queryFn: listAuditLogs,
    enabled: isOwner,
  });

  const [dairyName, setDairyName] = useState('My Dairy');
  const [defaultRateRupees, setDefaultRateRupees] = useState('60');
  const [contactPhone, setContactPhone] = useState('');
  const [billFooterNote, setBillFooterNote] = useState('');
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsErr, setSettingsErr] = useState<string | null>(null);

  useEffect(() => {
    if (settingsQuery.data?.settings) {
      const s = settingsQuery.data.settings;
      setDairyName(s.dairyName);
      setDefaultRateRupees(String(s.defaultRatePaise / 100));
      setContactPhone(s.contactPhone);
      setBillFooterNote(s.billFooterNote);
    }
  }, [settingsQuery.data]);

  const settingsMutation = useMutation({
    mutationFn: updateSettings,
    onSuccess: async () => {
      setSettingsErr(null);
      setSettingsMsg('Dairy settings saved.');
      await queryClient.invalidateQueries({ queryKey: ['dairy-settings'] });
    },
    onError: (err) => {
      setSettingsMsg(null);
      setSettingsErr(err instanceof ApiClientError ? err.message : 'Unable to save settings');
    },
  });

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const pwMutation = useMutation({
    mutationFn: changePassword,
    onSuccess: () => {
      setPwErr(null);
      setPwMsg('Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
    },
    onError: (err) => {
      setPwMsg(null);
      setPwErr(err instanceof ApiClientError ? err.message : 'Unable to update password');
    },
  });

  const [staffUsername, setStaffUsername] = useState('');
  const [staffFullName, setStaffFullName] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffMsg, setStaffMsg] = useState<string | null>(null);
  const [staffErr, setStaffErr] = useState<string | null>(null);
  const [confirmToggleStaff, setConfirmToggleStaff] = useState<AuthUser | null>(null);

  const createStaffMutation = useMutation({
    mutationFn: createUser,
    onSuccess: async () => {
      setStaffErr(null);
      setStaffMsg('Manager account created.');
      setStaffUsername('');
      setStaffFullName('');
      setStaffPassword('');
      await queryClient.invalidateQueries({ queryKey: ['staff-users'] });
      await queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    },
    onError: (err) => {
      setStaffMsg(null);
      setStaffErr(err instanceof ApiClientError ? err.message : 'Unable to create manager');
    },
  });

  const toggleStaffMutation = useMutation({
    mutationFn: (vars: { id: string; isActive: boolean }) =>
      updateUser(vars.id, { isActive: vars.isActive }),
    onSuccess: async () => {
      setConfirmToggleStaff(null);
      await queryClient.invalidateQueries({ queryKey: ['staff-users'] });
      await queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
    },
    onError: () => {
      setConfirmToggleStaff(null);
    },
  });

  function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    setSettingsErr(null);
    setSettingsMsg(null);
    settingsMutation.mutate({
      dairyName: dairyName.trim(),
      defaultRatePaise: rupeesToPaise(defaultRateRupees),
      contactPhone: contactPhone.trim(),
      billFooterNote: billFooterNote.trim(),
    });
  }

  function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setPwErr(null);
    setPwMsg(null);
    pwMutation.mutate({ currentPassword, newPassword });
  }

  function handleCreateManager(e: FormEvent) {
    e.preventDefault();
    setStaffErr(null);
    setStaffMsg(null);
    createStaffMutation.mutate({
      username: staffUsername.trim(),
      fullName: staffFullName.trim(),
      password: staffPassword,
      role: 'manager',
    });
  }

  return (
    <section className="space-y-5">
      <PageHeader
        title={t.settingsTitle}
        subtitle="Dairy defaults, password security, Manager accounts, and audit logs."
        badge={<StatusBadge tone="success" label={`Role: ${user?.role ?? 'user'}`} />}
      />

      {settingsQuery.isPending ? (
        <LoadingState title="Loading settings..." />
      ) : settingsQuery.isError ? (
        <ErrorState
          title="Could not load settings"
          message={
            settingsQuery.error instanceof ApiClientError
              ? settingsQuery.error.message
              : 'Unable to load settings'
          }
          onRetry={() => void settingsQuery.refetch()}
        />
      ) : (
        <form
          onSubmit={handleSaveSettings}
          className="space-y-4 rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-6"
        >
          <h2 className="text-lg font-bold text-slate-900">Dairy Business Profile</h2>
          {settingsErr ? (
            <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
              {settingsErr}
            </div>
          ) : null}
          {settingsMsg ? (
            <div role="status" className="rounded-xl bg-dairy-50 px-4 py-3 text-sm text-dairy-900">
              {settingsMsg}
            </div>
          ) : null}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div>
              <label htmlFor="set-dairy-name" className="block text-sm font-semibold text-slate-800">
                Dairy Name
              </label>
              <input
                id="set-dairy-name"
                type="text"
                disabled={!isOwner || !isOnline}
                value={dairyName}
                onChange={(e) => setDairyName(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="set-rate" className="block text-sm font-semibold text-slate-800">
                Default Milk Rate (₹ / Liter)
              </label>
              <input
                id="set-rate"
                type="number"
                inputMode="decimal"
                step="0.5"
                min="1"
                disabled={!isOwner || !isOnline}
                value={defaultRateRupees}
                onChange={(e) => setDefaultRateRupees(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="set-phone" className="block text-sm font-semibold text-slate-800">
                Contact Phone
              </label>
              <input
                id="set-phone"
                type="tel"
                inputMode="tel"
                disabled={!isOwner || !isOnline}
                value={contactPhone}
                onChange={(e) => setContactPhone(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="set-footer" className="block text-sm font-semibold text-slate-800">
                Monthly Bill Footer Note
              </label>
              <input
                id="set-footer"
                type="text"
                disabled={!isOwner || !isOnline}
                value={billFooterNote}
                onChange={(e) => setBillFooterNote(e.target.value)}
                className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base disabled:bg-slate-50"
              />
            </div>
          </div>

          {isOwner ? (
            <button
              type="submit"
              disabled={!isOnline || settingsMutation.isPending}
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-dairy-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-dairy-800 disabled:opacity-50 sm:w-auto"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>Save Settings</span>
            </button>
          ) : null}
        </form>
      )}

      <form
        onSubmit={handleChangePassword}
        className="space-y-4 rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-6"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-dairy-700" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">Change My Password</h2>
        </div>

        {pwErr ? (
          <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
            {pwErr}
          </div>
        ) : null}
        {pwMsg ? (
          <div role="status" className="rounded-xl bg-dairy-50 px-4 py-3 text-sm text-dairy-900">
            {pwMsg}
          </div>
        ) : null}

        <div className="grid gap-3.5 sm:grid-cols-2">
          <div>
            <label htmlFor="cur-pw" className="block text-sm font-semibold text-slate-800">
              Current Password
            </label>
            <input
              id="cur-pw"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-sm font-semibold text-slate-800">
              New Password (min 8 chars)
            </label>
            <input
              id="new-pw"
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="mt-1 min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-base"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={!isOnline || pwMutation.isPending}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-dairy-200 bg-dairy-50 px-5 py-2.5 text-sm font-semibold text-dairy-900 transition hover:bg-dairy-100 disabled:opacity-50 sm:w-auto"
        >
          <span>Update Password</span>
        </button>
      </form>

      {isOwner ? (
        <>
          <div
            id="team-accounts"
            className="space-y-4 rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-6"
          >
            <div className="flex items-center gap-2">
              <Shield className="h-5 w-5 text-dairy-700" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">Team Accounts (Owner Only)</h2>
            </div>

            {staffErr ? (
              <div role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900">
                {staffErr}
              </div>
            ) : null}
            {staffMsg ? (
              <div role="status" className="rounded-xl bg-dairy-50 px-4 py-3 text-sm text-dairy-900">
                {staffMsg}
              </div>
            ) : null}

            <form onSubmit={handleCreateManager} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label htmlFor="mgr-username" className="sr-only">
                  Manager username
                </label>
                <input
                  id="mgr-username"
                  type="text"
                  required
                  minLength={3}
                  placeholder="Manager username"
                  value={staffUsername}
                  onChange={(e) => setStaffUsername(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="mgr-fullname" className="sr-only">
                  Manager full name
                </label>
                <input
                  id="mgr-fullname"
                  type="text"
                  required
                  minLength={2}
                  placeholder="Full name"
                  value={staffFullName}
                  onChange={(e) => setStaffFullName(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="mgr-password" className="sr-only">
                  Initial password
                </label>
                <input
                  id="mgr-password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="Initial password (8+ chars)"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  className="min-h-12 w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={!isOnline || createStaffMutation.isPending}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-dairy-700 px-4 py-2 text-sm font-semibold text-white hover:bg-dairy-800 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Add Manager</span>
              </button>
            </form>

            <div className="divide-y divide-slate-100">
              {(usersQuery.data?.users ?? []).map((member) => (
                <div
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">
                      {member.fullName}{' '}
                      <span className="text-xs font-normal text-slate-500">@{member.username}</span>
                    </p>
                    <p className="text-xs capitalize text-slate-500">{member.role}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge
                      tone={member.isActive ? 'success' : 'neutral'}
                      label={member.isActive ? 'Active' : 'Disabled'}
                    />
                    {member.id !== user?.id ? (
                      <button
                        type="button"
                        disabled={!isOnline}
                        onClick={() => setConfirmToggleStaff(member)}
                        className="min-h-11 rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {member.isActive ? 'Disable' : 'Enable'}
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div
            id="audit-logs"
            className="space-y-4 rounded-2xl border border-dairy-100 bg-white p-4 shadow-xs sm:p-6"
          >
            <div className="flex items-center gap-2">
              <History className="h-5 w-5 text-dairy-700" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">Recent Audit Logs (Owner Only)</h2>
            </div>

            {auditLogsQuery.isPending ? (
              <LoadingState title="Loading audit logs..." />
            ) : auditLogsQuery.isError ? (
              <ErrorState
                title="Could not load audit logs"
                message="Unable to fetch security audit logs."
              />
            ) : (auditLogsQuery.data?.logs ?? []).length === 0 ? (
              <p className="text-sm text-slate-600">No audit events recorded yet.</p>
            ) : (
              <div className="space-y-2">
                {(auditLogsQuery.data?.logs ?? []).slice(0, 20).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs sm:text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-dairy-900">{log.action}</span>
                      <span className="text-xs text-slate-500">
                        {formatIndianDateTime(log.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">{log.summary}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}

      <ConfirmDialog
        isOpen={Boolean(confirmToggleStaff)}
        title={
          confirmToggleStaff?.isActive
            ? `Disable ${confirmToggleStaff.fullName}?`
            : `Enable ${confirmToggleStaff?.fullName}?`
        }
        description={
          confirmToggleStaff?.isActive
            ? 'Disabling this account immediately revokes active sessions and blocks future logins.'
            : 'Enabling this account allows the user to sign in again.'
        }
        confirmLabel={confirmToggleStaff?.isActive ? 'Disable Account' : 'Enable Account'}
        tone={confirmToggleStaff?.isActive ? 'danger' : 'primary'}
        isBusy={toggleStaffMutation.isPending}
        onCancel={() => setConfirmToggleStaff(null)}
        onConfirm={() => {
          if (confirmToggleStaff) {
            toggleStaffMutation.mutate({
              id: confirmToggleStaff.id,
              isActive: !confirmToggleStaff.isActive,
            });
          }
        }}
      />
    </section>
  );
}
