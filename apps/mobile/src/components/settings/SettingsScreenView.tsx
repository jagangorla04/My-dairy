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
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiClientError,
  changePassword,
  createUser,
  getSettings,
  listActiveSessions,
  listAuditLogs,
  listUsers,
  revokeSession,
  updateSettings,
  updateUser,
} from '../../lib/api-client';
import { formatIndianDateTime, rupeesToPaise } from '../../lib/format';
import { useNetworkStatus } from '../../lib/network';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import type { AuthUser } from '../../types/auth';
import { AppUpdateBanner } from '../ui/AppUpdateBanner';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';

export function SettingsScreenView() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isOwner = user?.role === 'owner';
  const { isOnline } = useNetworkStatus();
  const queryClient = useQueryClient();

  const settingsQuery = useQuery({
    queryKey: ['dairy-settings'],
    queryFn: getSettings,
  });

  const sessionsQuery = useQuery({
    queryKey: ['active-sessions'],
    queryFn: listActiveSessions,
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

  // Dairy Settings Draft (derived from query data unless edited)
  const loadedSettings = settingsQuery.data?.settings;
  const [settingsDraft, setSettingsDraft] = useState<{
    dairyName?: string;
    defaultRateRupees?: string;
    contactPhone?: string;
    billFooterNote?: string;
    managerCanRecordExpenses?: boolean;
  }>({});
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [settingsErr, setSettingsErr] = useState<string | null>(null);

  const dairyName = settingsDraft.dairyName ?? loadedSettings?.dairyName ?? 'My Dairy';
  const defaultRateRupees =
    settingsDraft.defaultRateRupees ??
    (loadedSettings ? (loadedSettings.defaultRatePaise / 100).toFixed(0) : '60');
  const contactPhone = settingsDraft.contactPhone ?? loadedSettings?.contactPhone ?? '';
  const billFooterNote = settingsDraft.billFooterNote ?? loadedSettings?.billFooterNote ?? '';
  const managerCanRecordExpenses =
    settingsDraft.managerCanRecordExpenses ??
    loadedSettings?.managerCanRecordExpenses ??
    false;

  const settingsMutation = useMutation({
    mutationFn: updateSettings,
    onSuccess: async () => {
      setSettingsErr(null);
      setSettingsMsg('Dairy settings updated.');
      setSettingsDraft({});
      await queryClient.invalidateQueries({ queryKey: ['dairy-settings'] });
    },
    onError: (err) => {
      setSettingsMsg(null);
      setSettingsErr(err instanceof ApiClientError ? err.message : 'Unable to save settings');
    },
  });

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState<string | null>(null);
  const [pwErr, setPwErr] = useState<string | null>(null);

  const pwMutation = useMutation({
    mutationFn: changePassword,
    onSuccess: async () => {
      setPwErr(null);
      setPwMsg('Password updated. Other sessions have been signed out.');
      setCurrentPassword('');
      setNewPassword('');
      await queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
    onError: (err) => {
      setPwMsg(null);
      setPwErr(err instanceof ApiClientError ? err.message : 'Unable to change password');
    },
  });

  // Session revocation
  const revokeMutation = useMutation({
    mutationFn: revokeSession,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
  });

  // Owner-only Manager Creation State
  const [mgrUsername, setMgrUsername] = useState('');
  const [mgrFullName, setMgrFullName] = useState('');
  const [mgrPassword, setMgrPassword] = useState('');
  const [mgrMsg, setMgrMsg] = useState<string | null>(null);
  const [mgrErr, setMgrErr] = useState<string | null>(null);

  const createUserMutation = useMutation({
    mutationFn: createUser,
    onSuccess: async (res) => {
      setMgrErr(null);
      setMgrMsg(`Created ${res.user.role} account (${res.user.username}).`);
      setMgrUsername('');
      setMgrFullName('');
      setMgrPassword('');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['staff-users'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
    onError: (err) => {
      setMgrMsg(null);
      setMgrErr(err instanceof ApiClientError ? err.message : 'Unable to create account');
    },
  });

  const updateUserMutation = useMutation({
    mutationFn: ({ userId, isActive }: { userId: string; isActive: boolean }) =>
      updateUser(userId, { isActive }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['staff-users'] }),
        queryClient.invalidateQueries({ queryKey: ['audit-logs'] }),
      ]);
    },
  });

  const sessions = useMemo(() => sessionsQuery.data?.sessions ?? [], [sessionsQuery.data]);
  const staffUsers = useMemo(() => usersQuery.data?.users ?? [], [usersQuery.data]);
  const auditLogs = useMemo(() => auditLogsQuery.data?.logs ?? [], [auditLogsQuery.data]);

  const handleSaveSettings = () => {
    setSettingsErr(null);
    setSettingsMsg(null);
    const ratePaise = rupeesToPaise(defaultRateRupees);
    if (dairyName.trim().length < 2) {
      setSettingsErr('Dairy name must be at least 2 characters.');
      return;
    }
    if (ratePaise < 100) {
      setSettingsErr('Default rate must be at least ₹1.00.');
      return;
    }
    settingsMutation.mutate({
      dairyName: dairyName.trim(),
      defaultRatePaise: ratePaise,
      contactPhone: contactPhone.trim(),
      billFooterNote: billFooterNote.trim(),
      managerCanRecordExpenses,
    });
  };

  const handleChangePassword = () => {
    setPwErr(null);
    setPwMsg(null);
    if (!currentPassword || newPassword.length < 8) {
      setPwErr('Enter your current password and a new password (at least 8 characters).');
      return;
    }
    pwMutation.mutate({ currentPassword, newPassword });
  };

  const handleCreateManager = () => {
    setMgrErr(null);
    setMgrMsg(null);
    if (mgrUsername.trim().length < 3 || mgrFullName.trim().length < 2 || mgrPassword.length < 8) {
      setMgrErr('Enter username (3+ chars), full name, and password (8+ chars).');
      return;
    }
    createUserMutation.mutate({
      username: mgrUsername.trim(),
      fullName: mgrFullName.trim(),
      password: mgrPassword,
      role: 'manager',
    });
  };

  const confirmToggleUser = (staff: AuthUser) => {
    const nextActive = !staff.isActive;
    Alert.alert(
      nextActive ? 'Reactivate Account' : 'Deactivate Account',
      nextActive
        ? `Allow ${staff.fullName} to sign in again?`
        : `Deactivate ${staff.fullName}? Active mobile/web sessions will end immediately.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: nextActive ? 'Activate' : 'Deactivate',
          onPress: () => updateUserMutation.mutate({ userId: staff.id, isActive: nextActive }),
        },
      ]
    );
  };

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={settingsQuery.isRefetching || sessionsQuery.isRefetching}
          onRefresh={() =>
            void Promise.all([
              settingsQuery.refetch(),
              sessionsQuery.refetch(),
              ...(isOwner ? [usersQuery.refetch(), auditLogsQuery.refetch()] : []),
            ])
          }
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      <AppUpdateBanner showAlways />

      {/* 1. Dairy Information */}
      <Text style={styles.sectionTitle}>Dairy Information</Text>
      <DairyCard style={styles.card}>
        {settingsErr ? <Text style={styles.errorText}>{settingsErr}</Text> : null}
        {settingsMsg ? <Text style={styles.successText}>{settingsMsg}</Text> : null}

        <Text style={styles.label}>Dairy Name</Text>
        <TextInput
          testID="settings-dairy-name"
          editable={isOwner && isOnline}
          value={dairyName}
          onChangeText={(val) => setSettingsDraft((d) => ({ ...d, dairyName: val }))}
          style={[styles.input, !isOwner && styles.readOnlyInput]}
        />

        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={styles.label}>Default Rate (₹/L)</Text>
            <TextInput
              testID="settings-default-rate"
              editable={isOwner && isOnline}
              value={defaultRateRupees}
              onChangeText={(val) => setSettingsDraft((d) => ({ ...d, defaultRateRupees: val }))}
              keyboardType="decimal-pad"
              style={[styles.input, !isOwner && styles.readOnlyInput]}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Contact Phone</Text>
            <TextInput
              editable={isOwner && isOnline}
              value={contactPhone}
              onChangeText={(val) => setSettingsDraft((d) => ({ ...d, contactPhone: val }))}
              keyboardType="phone-pad"
              style={[styles.input, !isOwner && styles.readOnlyInput]}
            />
          </View>
        </View>

        <Text style={styles.label}>Bill Footer Note</Text>
        <TextInput
          editable={isOwner && isOnline}
          value={billFooterNote}
          onChangeText={(val) => setSettingsDraft((d) => ({ ...d, billFooterNote: val }))}
          style={[styles.input, !isOwner && styles.readOnlyInput]}
        />

        <Pressable
          testID="toggle-manager-expenses-btn"
          accessibilityRole="switch"
          accessibilityState={{ checked: managerCanRecordExpenses, disabled: !isOwner || !isOnline }}
          disabled={!isOwner || !isOnline}
          onPress={() =>
            setSettingsDraft((d) => ({
              ...d,
              managerCanRecordExpenses: !managerCanRecordExpenses,
            }))
          }
          style={styles.listRow}
        >
          <View style={styles.flex}>
            <Text style={styles.label}>{t.allowManagerExpenses}</Text>
            <Text style={styles.noteText}>
              {managerCanRecordExpenses ? 'Enabled (Manager can record new expenses)' : 'Disabled (Owner-only entry)'}
            </Text>
          </View>
          <StatusBadge
            tone={managerCanRecordExpenses ? 'success' : 'neutral'}
            label={managerCanRecordExpenses ? 'ON' : 'OFF'}
          />
        </Pressable>

        {isOwner ? (
          <Pressable
            testID="settings-save-btn"
            disabled={!isOnline || settingsMutation.isPending}
            onPress={handleSaveSettings}
            style={[
              styles.primaryBtn,
              (!isOnline || settingsMutation.isPending) && styles.btnDisabled,
            ]}
          >
            {settingsMutation.isPending ? (
              <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
            ) : (
              <Ionicons name="save-outline" size={18} color={DAIRY_COLORS.white} />
            )}
            <Text style={styles.primaryBtnText}>Save Dairy Settings</Text>
          </Pressable>
        ) : (
          <Text style={styles.noteText}>Only the Dairy Owner can modify dairy settings.</Text>
        )}
      </DairyCard>

      {/* 2. Change Password */}
      <Text style={styles.sectionTitle}>Change Password</Text>
      <DairyCard style={styles.card}>
        {pwErr ? <Text style={styles.errorText}>{pwErr}</Text> : null}
        {pwMsg ? <Text style={styles.successText}>{pwMsg}</Text> : null}

        <Text style={styles.label}>Current Password</Text>
        <TextInput
          testID="pw-current-input"
          value={currentPassword}
          onChangeText={setCurrentPassword}
          secureTextEntry
          style={styles.input}
        />

        <Text style={styles.label}>New Password (min 8 chars)</Text>
        <TextInput
          testID="pw-new-input"
          value={newPassword}
          onChangeText={setNewPassword}
          secureTextEntry
          style={styles.input}
        />

        <Pressable
          testID="pw-submit-btn"
          disabled={!isOnline || pwMutation.isPending}
          onPress={handleChangePassword}
          style={[styles.primaryBtn, (!isOnline || pwMutation.isPending) && styles.btnDisabled]}
        >
          <Text style={styles.primaryBtnText}>
            {pwMutation.isPending ? 'Updating...' : 'Update Password'}
          </Text>
        </Pressable>
      </DairyCard>

      {/* 3. Active Devices / Sessions */}
      <Text style={styles.sectionTitle}>Active Devices &amp; Sessions</Text>
      <DairyCard style={styles.card}>
        {sessions.length === 0 ? (
          <Text style={styles.noteText}>No active sessions loaded.</Text>
        ) : (
          sessions.map((s, idx) => (
            <View key={s.id} style={[styles.listRow, idx > 0 && styles.rowDivider]}>
              <View style={styles.flex}>
                <Text style={styles.rowTitle}>
                  {s.deviceLabel || (s.clientType === 'mobile' ? 'Android Device' : 'Web Browser')}
                </Text>
                <Text style={styles.rowSub}>
                  {s.clientType.toUpperCase()} · Last seen {formatIndianDateTime(s.lastSeenAt)}
                </Text>
              </View>
              {s.isCurrent ? (
                <StatusBadge tone="success" label="THIS DEVICE" />
              ) : (
                <Pressable
                  disabled={!isOnline || revokeMutation.isPending}
                  onPress={() => revokeMutation.mutate(s.id)}
                  style={styles.revokeBtn}
                >
                  <Text style={styles.revokeText}>Revoke</Text>
                </Pressable>
              )}
            </View>
          ))
        )}
      </DairyCard>

      {/* 4. Owner-only Manager Accounts */}
      {isOwner ? (
        <>
          <Text style={styles.sectionTitle}>Staff &amp; Manager Accounts</Text>
          <DairyCard testID="owner-users-section" style={styles.card}>
            {mgrErr ? <Text style={styles.errorText}>{mgrErr}</Text> : null}
            {mgrMsg ? <Text style={styles.successText}>{mgrMsg}</Text> : null}

            <Text style={styles.subHeading}>Create Manager Account</Text>
            <TextInput
              testID="new-mgr-username"
              value={mgrUsername}
              onChangeText={setMgrUsername}
              placeholder="Username (e.g. brother)"
              autoCapitalize="none"
              style={styles.input}
            />
            <TextInput
              testID="new-mgr-fullname"
              value={mgrFullName}
              onChangeText={setMgrFullName}
              placeholder="Full Name"
              style={[styles.input, styles.mt8]}
            />
            <TextInput
              testID="new-mgr-password"
              value={mgrPassword}
              onChangeText={setMgrPassword}
              placeholder="Initial Password (min 8 chars)"
              secureTextEntry
              style={[styles.input, styles.mt8]}
            />
            <Pressable
              testID="create-mgr-btn"
              disabled={!isOnline || createUserMutation.isPending}
              onPress={handleCreateManager}
              style={[
                styles.primaryBtn,
                (!isOnline || createUserMutation.isPending) && styles.btnDisabled,
              ]}
            >
              <Text style={styles.primaryBtnText}>Create Manager Account</Text>
            </Pressable>

            <View style={styles.staffList}>
              {staffUsers.map((staff, idx) => (
                <View key={staff.id} style={[styles.listRow, idx > 0 && styles.rowDivider]}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>
                      {staff.fullName} (@{staff.username})
                    </Text>
                    <Text style={styles.rowSub}>
                      {staff.role.toUpperCase()} · {staff.isActive ? 'Active' : 'Inactive'}
                    </Text>
                  </View>
                  {staff.id !== user?.id ? (
                    <Pressable
                      disabled={!isOnline || updateUserMutation.isPending}
                      onPress={() => confirmToggleUser(staff)}
                      style={styles.toggleBtn}
                    >
                      <Text style={styles.toggleText}>
                        {staff.isActive ? 'Deactivate' : 'Activate'}
                      </Text>
                    </Pressable>
                  ) : (
                    <StatusBadge tone="success" label="YOU" />
                  )}
                </View>
              ))}
            </View>
          </DairyCard>

          {/* 5. Owner-only Audit Logs */}
          <Text style={styles.sectionTitle}>Owner Audit Logs</Text>
          <DairyCard testID="owner-audit-logs-section" style={styles.card}>
            {auditLogs.length === 0 ? (
              <Text style={styles.noteText}>No audit logs recorded yet.</Text>
            ) : (
              auditLogs.slice(0, 25).map((log, idx) => (
                <View key={log.id} style={[styles.logItem, idx > 0 && styles.rowDivider]}>
                  <View style={styles.logHeader}>
                    <StatusBadge tone="neutral" label={log.action} />
                    <Text style={styles.logTime}>{formatIndianDateTime(log.createdAt)}</Text>
                  </View>
                  <Text style={styles.logSummary}>{log.summary}</Text>
                </View>
              ))
            )}
          </DairyCard>
        </>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  mt8: { marginTop: 8 },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.xs,
  },
  subHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
    marginBottom: 8,
  },
  card: {
    marginBottom: DAIRY_SPACING.lg,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
    marginTop: 8,
    marginBottom: 4,
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.borderStrong,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.white,
    paddingHorizontal: 12,
    fontSize: 15,
    color: DAIRY_COLORS.text,
  },
  readOnlyInput: {
    backgroundColor: DAIRY_COLORS.surfaceMuted,
    color: DAIRY_COLORS.textSecondary,
  },
  row2: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
  },
  col: { flex: 1 },
  primaryBtn: {
    marginTop: DAIRY_SPACING.md,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    color: DAIRY_COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  btnDisabled: { opacity: 0.5 },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
    marginBottom: 6,
  },
  successText: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.successText,
    marginBottom: 6,
  },
  noteText: {
    marginTop: 8,
    fontSize: 12,
    color: DAIRY_COLORS.textMuted,
    fontStyle: 'italic',
  },
  staffList: {
    marginTop: DAIRY_SPACING.md,
  },
  listRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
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
  revokeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.dangerBg,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.dangerBorder,
  },
  revokeText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.dangerText,
  },
  toggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.borderStrong,
    backgroundColor: DAIRY_COLORS.white,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  logItem: {
    paddingVertical: 10,
  },
  logHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  logTime: {
    fontSize: 11,
    color: DAIRY_COLORS.textMuted,
  },
  logSummary: {
    fontSize: 13,
    color: DAIRY_COLORS.text,
    marginTop: 4,
  },
});
