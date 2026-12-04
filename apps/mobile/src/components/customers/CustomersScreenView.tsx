import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import {
  ApiClientError,
  createCustomer,
  getSettings,
  listCustomers,
} from '../../lib/api-client';
import { formatMlToLiters, formatPaiseToInr } from '../../lib/format';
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

type ActiveFilter = 'all' | 'active' | 'paused';

export function CustomersScreenView({
  onSelectCustomer,
}: {
  onSelectCustomer: (customerId: string) => void;
}) {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const { isOnline } = useNetworkStatus();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ActiveFilter>('all');
  const [showAddModal, setShowAddModal] = useState(false);
  const [formServerError, setFormServerError] = useState<string | null>(null);

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => listCustomers(true),
  });

  const settingsQuery = useQuery({
    queryKey: ['dairy-settings'],
    queryFn: getSettings,
  });

  const createMutation = useMutation({
    mutationFn: createCustomer,
    onSuccess: async () => {
      setFormServerError(null);
      setShowAddModal(false);
      await queryClient.invalidateQueries({ queryKey: ['customers'] });
      await queryClient.invalidateQueries({ queryKey: ['summary-report'] });
    },
    onError: (err) => {
      setFormServerError(
        err instanceof ApiClientError ? err.message : 'Unable to create customer'
      );
    },
  });

  const customers = useMemo(
    () => customersQuery.data?.customers ?? [],
    [customersQuery.data]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (filter === 'active' && !c.isActive) return false;
      if (filter === 'paused' && c.isActive) return false;
      if (!q) return true;
      return c.fullName.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
    });
  }, [customers, filter, search]);

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={customersQuery.isRefetching}
          onRefresh={() => void customersQuery.refetch()}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      <View style={styles.topRow}>
        <View style={styles.topInfo}>
          <Text style={styles.heading}>Customers ({customers.length})</Text>
          <Text style={styles.subheading}>
            {isOwner ? 'Tap a customer to view or edit' : 'Read-only route directory'}
          </Text>
        </View>
        {isOwner ? (
          <Pressable
            testID="add-customer-btn"
            accessibilityRole="button"
            disabled={!isOnline}
            onPress={() => {
              setFormServerError(null);
              setShowAddModal(true);
            }}
            style={[styles.addBtn, !isOnline && styles.btnDisabled]}
          >
            <Ionicons name="add" size={20} color={DAIRY_COLORS.white} />
            <Text style={styles.addBtnText}>Add</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.searchBox}>
        <Ionicons name="search-outline" size={18} color={DAIRY_COLORS.textMuted} />
        <TextInput
          testID="customers-search-input"
          value={search}
          onChangeText={setSearch}
          placeholder="Search name or phone..."
          placeholderTextColor={DAIRY_COLORS.textMuted}
          style={styles.searchInput}
        />
      </View>

      <View style={styles.filterRow}>
        {(['all', 'active', 'paused'] as const).map((tab) => {
          const active = filter === tab;
          return (
            <Pressable
              key={tab}
              onPress={() => setFilter(tab)}
              style={[styles.filterPill, active && styles.filterPillActive]}
            >
              <Text style={[styles.filterText, active && styles.filterTextActive]}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {customersQuery.isLoading && customers.length === 0 ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.loadingText}>Loading customers...</Text>
        </DairyCard>
      ) : null}

      {!customersQuery.isLoading && filtered.length === 0 ? (
        <DairyCard>
          <Text style={styles.emptyText}>No customers found.</Text>
        </DairyCard>
      ) : null}

      <View style={styles.listGap}>
        {filtered.map((customer) => (
          <Pressable
            key={customer.id}
            testID={`customer-card-${customer.id}`}
            onPress={() => onSelectCustomer(customer.id)}
          >
            <DairyCard style={styles.card}>
              <View style={styles.cardTopRow}>
                <View style={styles.nameCol}>
                  <Text style={styles.name}>
                    {customer.routeOrder}. {customer.fullName}
                  </Text>
                  <Text style={styles.phone}>
                    {customer.phone ? customer.phone : 'No phone'}
                  </Text>
                </View>
                <StatusBadge
                  tone={customer.isActive ? 'success' : 'warning'}
                  label={customer.isActive ? 'ACTIVE' : 'PAUSED'}
                />
              </View>

              <View style={styles.metricsRow}>
                <Text style={styles.metricText}>
                  Rate: <Text style={styles.metricBold}>{formatPaiseToInr(customer.ratePerLiterPaise)}/L</Text>
                </Text>
                <Text style={styles.metricText}>
                  AM: <Text style={styles.metricBold}>{formatMlToLiters(customer.morningMl)}</Text>
                </Text>
                <Text style={styles.metricText}>
                  PM: <Text style={styles.metricBold}>{formatMlToLiters(customer.eveningMl)}</Text>
                </Text>
              </View>
            </DairyCard>
          </Pressable>
        ))}
      </View>

      {showAddModal ? (
        <CustomerFormModal
          visible={showAddModal}
          editingCustomer={null}
          defaultRatePaise={settingsQuery.data?.settings.defaultRatePaise ?? 6000}
          isSubmitting={createMutation.isPending}
          serverError={formServerError}
          onClose={() => setShowAddModal(false)}
          onSubmit={(values) => {
            createMutation.mutate(values);
          }}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: DAIRY_SPACING.md,
    gap: DAIRY_SPACING.sm,
  },
  topInfo: {
    flex: 1,
  },
  heading: {
    fontSize: 19,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  subheading: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  addBtn: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    paddingHorizontal: 14,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addBtnText: {
    color: DAIRY_COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },
  btnDisabled: {
    opacity: 0.5,
  },
  searchBox: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: DAIRY_COLORS.white,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.borderStrong,
    paddingHorizontal: 12,
    marginBottom: DAIRY_SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
    color: DAIRY_COLORS.text,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: DAIRY_SPACING.md,
  },
  filterPill: {
    flex: 1,
    minHeight: 38,
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterPillActive: {
    backgroundColor: DAIRY_COLORS.primary700,
    borderColor: DAIRY_COLORS.primary700,
  },
  filterText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
  },
  filterTextActive: {
    color: DAIRY_COLORS.white,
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
    gap: DAIRY_SPACING.sm,
  },
  card: {
    padding: DAIRY_SPACING.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  nameCol: {
    flex: 1,
  },
  name: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  phone: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: DAIRY_SPACING.sm,
    paddingTop: DAIRY_SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: DAIRY_COLORS.border,
  },
  metricText: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
  },
  metricBold: {
    fontWeight: '800',
    color: DAIRY_COLORS.primary800,
  },
});
