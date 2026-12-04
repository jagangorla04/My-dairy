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
  View,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import {
  ApiClientError,
  getCustomerDeliveries,
  getCustomerRateHistory,
  listCustomerBills,
  listCustomers,
  updateCustomer,
} from '../../lib/api-client';
import { formatIndianDate, formatMlDual, formatMlToLiters, formatPaiseToInr } from '../../lib/format';
import { useNetworkStatus } from '../../lib/network';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';
import { CustomerFormModal } from './CustomerFormModal';

export function CustomerDetailView({ customerId }: { customerId: string }) {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const { isOnline } = useNetworkStatus();
  const queryClient = useQueryClient();

  const [showEditModal, setShowEditModal] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => listCustomers(true),
  });

  const rateHistoryQuery = useQuery({
    queryKey: ['customer-rate-history', customerId],
    queryFn: () => getCustomerRateHistory(customerId),
  });

  const deliveriesQuery = useQuery({
    queryKey: ['customer-deliveries', customerId],
    queryFn: () => getCustomerDeliveries(customerId),
  });

  const billsQuery = useQuery({
    queryKey: ['customer-bills', customerId],
    queryFn: () => listCustomerBills(customerId),
  });

  const updateMutation = useMutation({
    mutationFn: (updates: Parameters<typeof updateCustomer>[1]) =>
      updateCustomer(customerId, updates),
    onSuccess: async () => {
      setEditError(null);
      setShowEditModal(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['customers'] }),
        queryClient.invalidateQueries({ queryKey: ['customer-rate-history', customerId] }),
        queryClient.invalidateQueries({ queryKey: ['deliveries'] }),
      ]);
    },
    onError: (err) => {
      setEditError(err instanceof ApiClientError ? err.message : 'Unable to update customer');
    },
  });

  const customer = customersQuery.data?.customers.find((c) => c.id === customerId) ?? null;
  const bills = billsQuery.data?.bills ?? [];
  const latestBill = bills[0] ?? null;
  const rateHistory = rateHistoryQuery.data?.history ?? [];
  const deliveries = deliveriesQuery.data?.deliveries ?? [];

  const handleRefresh = () => {
    void Promise.all([
      customersQuery.refetch(),
      rateHistoryQuery.refetch(),
      deliveriesQuery.refetch(),
      billsQuery.refetch(),
    ]);
  };

  const handleToggleActive = () => {
    if (!customer) return;
    const nextActive = !customer.isActive;
    Alert.alert(
      nextActive ? 'Activate Customer' : 'Pause Customer',
      nextActive
        ? `Resume daily milk routes for ${customer.fullName}?`
        : `Pause daily milk routes for ${customer.fullName}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: nextActive ? 'Activate' : 'Pause',
          onPress: () => updateMutation.mutate({ isActive: nextActive }),
        },
      ]
    );
  };

  if (customersQuery.isLoading && !customer) {
    return (
      <ScreenContainer>
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.loadingText}>Loading customer details...</Text>
        </DairyCard>
      </ScreenContainer>
    );
  }

  if (!customer) {
    return (
      <ScreenContainer>
        <DairyCard>
          <Text style={styles.emptyText}>Customer record not found.</Text>
        </DairyCard>
      </ScreenContainer>
    );
  }

  const latestBalancePaise = latestBill?.balanceDuePaise ?? 0;

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={rateHistoryQuery.isRefetching || deliveriesQuery.isRefetching}
          onRefresh={handleRefresh}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      {/* Profile Card */}
      <DairyCard style={styles.profileCard}>
        <View style={styles.topRow}>
          <View style={styles.flex}>
            <Text style={styles.name}>{customer.fullName}</Text>
            <Text style={styles.meta}>
              Route #{customer.routeOrder} · {customer.phone || 'No phone'}
            </Text>
            {customer.address ? <Text style={styles.meta}>{customer.address}</Text> : null}
          </View>
          <StatusBadge
            tone={customer.isActive ? 'success' : 'warning'}
            label={customer.isActive ? 'ACTIVE' : 'PAUSED'}
          />
        </View>

        <View style={styles.defaultsGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Current Rate</Text>
            <Text testID="detail-current-rate" style={styles.statValue}>
              {`${formatPaiseToInr(customer.ratePerLiterPaise)}/L`}
            </Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Morning Default</Text>
            <Text style={styles.statValue}>{formatMlDual(customer.morningMl)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>Evening Default</Text>
            <Text style={styles.statValue}>{formatMlDual(customer.eveningMl)}</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statLabel}>
              {latestBalancePaise < 0 ? 'Advance Balance' : 'Outstanding'}
            </Text>
            <Text
              testID="detail-balance"
              style={[
                styles.statValue,
                latestBalancePaise < 0 && { color: DAIRY_COLORS.primary700 },
                latestBalancePaise > 0 && { color: DAIRY_COLORS.dangerText },
              ]}
            >
              {formatPaiseToInr(Math.abs(latestBalancePaise))}
            </Text>
          </View>
        </View>

        {isOwner ? (
          <View style={styles.ownerActionsRow}>
            <Pressable
              testID="edit-customer-btn"
              disabled={!isOnline}
              onPress={() => {
                setEditError(null);
                setShowEditModal(true);
              }}
              style={[styles.editBtn, !isOnline && styles.btnDisabled]}
            >
              <Ionicons name="create-outline" size={18} color={DAIRY_COLORS.white} />
              <Text style={styles.editBtnText}>Edit / Change Rate</Text>
            </Pressable>

            <Pressable
              testID="toggle-active-btn"
              disabled={!isOnline || updateMutation.isPending}
              onPress={handleToggleActive}
              style={[styles.toggleBtn, (!isOnline || updateMutation.isPending) && styles.btnDisabled]}
            >
              <Text style={styles.toggleBtnText}>
                {customer.isActive ? 'Pause' : 'Activate'}
              </Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.readOnlyNote}>
            Manager view: only the Dairy Owner can edit customer details or rates.
          </Text>
        )}
      </DairyCard>

      {/* Historical Rate List */}
      <Text style={styles.sectionTitle}>Rate History</Text>
      <DairyCard style={styles.sectionCard}>
        {rateHistory.length === 0 ? (
          <Text style={styles.emptyText}>No rate entries found.</Text>
        ) : (
          rateHistory.map((entry, idx) => (
            <View
              key={entry.id}
              style={[styles.rowItem, idx > 0 && styles.rowDivider]}
            >
              <Text style={styles.rowPrimary}>
                {formatPaiseToInr(entry.ratePerLiterPaise)}/L
              </Text>
              <Text style={styles.rowSecondary}>
                Effective from {formatIndianDate(entry.effectiveFrom)}
              </Text>
            </View>
          ))
        )}
      </DairyCard>

      {/* Monthly Bill History */}
      <Text style={styles.sectionTitle}>Monthly Bill History</Text>
      <DairyCard style={styles.sectionCard}>
        {bills.length === 0 ? (
          <Text style={styles.emptyText}>No monthly bills generated yet.</Text>
        ) : (
          bills.map((bill, idx) => (
            <View
              key={bill.id}
              style={[styles.rowItem, idx > 0 && styles.rowDivider]}
            >
              <View style={styles.rowLeft}>
                <Text style={styles.rowPrimary}>{bill.billingMonth}</Text>
                <Text style={styles.rowSecondary}>
                  {formatMlToLiters(bill.totalMl)} · Milk {formatPaiseToInr(bill.milkAmountPaise)} · Paid{' '}
                  {formatPaiseToInr(bill.cashPaidPaise)}
                </Text>
              </View>
              <View style={styles.rowRight}>
                <StatusBadge
                  tone={
                    bill.status === 'paid'
                      ? 'success'
                      : bill.status === 'finalized'
                        ? 'warning'
                        : 'neutral'
                  }
                  label={bill.status.toUpperCase()}
                />
                <Text style={styles.balanceTag}>
                  {bill.balanceDuePaise < 0
                    ? `Adv ${formatPaiseToInr(Math.abs(bill.balanceDuePaise))}`
                    : formatPaiseToInr(bill.balanceDuePaise)}
                </Text>
              </View>
            </View>
          ))
        )}
      </DairyCard>

      {/* Delivery History */}
      <Text style={styles.sectionTitle}>Recent Deliveries</Text>
      <DairyCard style={styles.sectionCard}>
        {deliveries.length === 0 ? (
          <Text style={styles.emptyText}>No deliveries recorded yet.</Text>
        ) : (
          deliveries.map((del, idx) => (
            <View
              key={del.id}
              style={[styles.rowItem, idx > 0 && styles.rowDivider]}
            >
              <View style={styles.rowLeft}>
                <Text style={styles.rowPrimary}>
                  {formatIndianDate(del.deliveryDate)} ({del.session})
                </Text>
                <Text style={styles.rowSecondary}>
                  {del.status === 'delivered'
                    ? `${formatMlDual(del.quantityMl)} @ ${formatPaiseToInr(del.ratePerLiterPaise)}/L`
                    : 'Skipped (0 ml)'}
                </Text>
              </View>
              <Text style={styles.rowPrimary}>{formatPaiseToInr(del.amountPaise)}</Text>
            </View>
          ))
        )}
      </DairyCard>

      {showEditModal ? (
        <CustomerFormModal
          visible={showEditModal}
          editingCustomer={customer}
          defaultRatePaise={customer.ratePerLiterPaise}
          isSubmitting={updateMutation.isPending}
          serverError={editError}
          onClose={() => setShowEditModal(false)}
          onSubmit={(values) => updateMutation.mutate(values)}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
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
    fontSize: 13,
    color: DAIRY_COLORS.textSecondary,
  },
  profileCard: {
    marginBottom: DAIRY_SPACING.lg,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  name: {
    fontSize: 20,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  meta: {
    fontSize: 13,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  defaultsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: DAIRY_SPACING.sm,
    marginTop: DAIRY_SPACING.md,
  },
  statBox: {
    width: '48%',
    flexGrow: 1,
    backgroundColor: DAIRY_COLORS.primary50,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary100,
    padding: DAIRY_SPACING.sm,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: DAIRY_COLORS.textSecondary,
  },
  statValue: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
    marginTop: 2,
  },
  ownerActionsRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
    marginTop: DAIRY_SPACING.md,
  },
  editBtn: {
    flex: 1.6,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  editBtnText: {
    color: DAIRY_COLORS.white,
    fontWeight: '700',
    fontSize: 14,
  },
  toggleBtn: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.borderStrong,
    backgroundColor: DAIRY_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnText: {
    fontWeight: '700',
    fontSize: 14,
    color: DAIRY_COLORS.text,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  readOnlyNote: {
    marginTop: DAIRY_SPACING.md,
    fontSize: 12,
    color: DAIRY_COLORS.textMuted,
    fontStyle: 'italic',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.xs,
  },
  sectionCard: {
    marginBottom: DAIRY_SPACING.lg,
    paddingVertical: DAIRY_SPACING.sm,
  },
  rowItem: {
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
  rowLeft: {
    flex: 1,
  },
  rowRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  rowPrimary: {
    fontSize: 14,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  rowSecondary: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  balanceTag: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
});
