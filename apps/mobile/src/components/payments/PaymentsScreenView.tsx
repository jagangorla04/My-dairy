import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ApiClientError,
  createIdempotencyKey,
  listCashPayments,
  listCustomers,
  listMonthlyBills,
  recordCashPayment,
} from '../../lib/api-client';
import {
  formatIndianDate,
  formatPaiseToInr,
  getKolkataCurrentMonth,
  getKolkataToday,
  rupeesToPaise,
  shiftKolkataMonth,
} from '../../lib/format';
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

export function PaymentsScreenView({
  initialCustomerId,
  initialMonth,
}: {
  initialCustomerId?: string;
  initialMonth?: string;
}) {
  const queryClient = useQueryClient();
  const { isOnline } = useNetworkStatus();
  const currentMonth = getKolkataCurrentMonth();
  const today = getKolkataToday();

  const [customerSelection, setCustomerSelection] = useState<{
    source: string | undefined;
    current: string;
  }>({
    source: initialCustomerId,
    current: initialCustomerId ?? '',
  });
  const customerId =
    initialCustomerId && initialCustomerId !== customerSelection.source
      ? initialCustomerId
      : customerSelection.current;
  const setCustomerId = (nextId: string) => {
    setCustomerSelection({ source: initialCustomerId, current: nextId });
  };

  const [monthSelection, setMonthSelection] = useState<{
    source: string | undefined;
    current: string;
  }>({
    source: initialMonth,
    current: initialMonth ?? currentMonth,
  });
  const billingMonth =
    initialMonth && initialMonth !== monthSelection.source
      ? initialMonth
      : monthSelection.current;
  const setBillingMonth = (nextMonth: string) => {
    setMonthSelection({ source: initialMonth, current: nextMonth });
  };

  const [customerSearch, setCustomerSearch] = useState('');
  const [amountRupees, setAmountRupees] = useState('');
  const [paymentDate, setPaymentDate] = useState(today);
  const [notes, setNotes] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => createIdempotencyKey());
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => listCustomers(true),
  });

  const billsQuery = useQuery({
    queryKey: ['monthly-bills', billingMonth],
    queryFn: () => listMonthlyBills(billingMonth),
  });

  const paymentsQuery = useQuery({
    queryKey: ['cash-payments', billingMonth],
    queryFn: () => listCashPayments({ month: billingMonth }),
  });

  const paymentMutation = useMutation({
    mutationFn: recordCashPayment,
    onSuccess: async () => {
      submittingRef.current = false;
      setFormError(null);
      setFormSuccess('Cash payment saved to server ledger.');
      setAmountRupees('');
      setNotes('');
      setIdempotencyKey(createIdempotencyKey());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['cash-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['monthly-bills'] }),
        queryClient.invalidateQueries({ queryKey: ['customer-bills'] }),
        queryClient.invalidateQueries({ queryKey: ['summary-report'] }),
      ]);
    },
    onError: (err) => {
      submittingRef.current = false;
      setFormSuccess(null);
      // Keep idempotencyKey intact on network errors so safe retries don't duplicate
      if (err instanceof ApiClientError && err.status === 409) {
        setIdempotencyKey(createIdempotencyKey());
      }
      setFormError(
        err instanceof ApiClientError ? err.message : 'Unable to save cash payment'
      );
    },
  });

  const customers = useMemo(
    () => customersQuery.data?.customers ?? [],
    [customersQuery.data]
  );
  const bills = useMemo(() => billsQuery.data?.bills ?? [], [billsQuery.data]);
  const payments = useMemo(() => paymentsQuery.data?.payments ?? [], [paymentsQuery.data]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.id === customerId
    );
  }, [customers, customerSearch, customerId]);

  const selectedCustomer = customers.find((c) => c.id === customerId) ?? null;
  const selectedCustomerBill = bills.find((b) => b.customerId === customerId) ?? null;

  const totalCollectedPaise = payments.reduce((sum, p) => sum + p.amountPaise, 0);

  const handleSubmit = () => {
    if (submittingRef.current || paymentMutation.isPending) {
      return;
    }
    setFormError(null);
    setFormSuccess(null);

    if (!customerId) {
      setFormError('Please select a customer first.');
      return;
    }

    const amountPaise = rupeesToPaise(amountRupees);
    if (amountPaise < 100) {
      setFormError('Minimum cash payment is ₹1.00.');
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate.trim())) {
      setFormError('Payment date must be YYYY-MM-DD.');
      return;
    }

    submittingRef.current = true;
    paymentMutation.mutate({
      customerId,
      billingMonth,
      amountPaise,
      paymentDate: paymentDate.trim(),
      notes: notes.trim(),
      idempotencyKey,
    });
  };

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={paymentsQuery.isRefetching}
          onRefresh={() =>
            void Promise.all([
              customersQuery.refetch(),
              billsQuery.refetch(),
              paymentsQuery.refetch(),
            ])
          }
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      {/* Billing Month Switcher */}
      <DairyCard style={styles.monthCard}>
        <View style={styles.monthRow}>
          <Pressable
            onPress={() => setBillingMonth(shiftKolkataMonth(billingMonth, -1))}
            style={styles.monthBtn}
          >
            <Ionicons name="chevron-back" size={20} color={DAIRY_COLORS.primary800} />
          </Pressable>
          <View style={styles.monthCenter}>
            <Text style={styles.monthTitle}>{billingMonth}</Text>
            <Text style={styles.monthSub}>
              Collected: {formatPaiseToInr(totalCollectedPaise)}
            </Text>
          </View>
          <Pressable
            onPress={() => setBillingMonth(shiftKolkataMonth(billingMonth, 1))}
            style={styles.monthBtn}
          >
            <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.primary800} />
          </Pressable>
        </View>
      </DairyCard>

      {/* Cash Collection Form */}
      <DairyCard style={styles.formCard}>
        <Text style={styles.sectionTitle}>Record Cash Payment</Text>

        {formError ? (
          <View testID="payment-error-banner" style={styles.errorBox} accessibilityRole="alert">
            <Text style={styles.errorText}>{formError}</Text>
          </View>
        ) : null}

        {formSuccess ? (
          <View testID="payment-success-banner" style={styles.successBox}>
            <Text style={styles.successText}>{formSuccess}</Text>
          </View>
        ) : null}

        <Text style={styles.label}>Search Customer</Text>
        <TextInput
          testID="payment-customer-search"
          value={customerSearch}
          onChangeText={setCustomerSearch}
          placeholder="Search customer name or phone..."
          placeholderTextColor={DAIRY_COLORS.textMuted}
          style={styles.input}
        />

        <View style={styles.customerPickerList}>
          {filteredCustomers.slice(0, 6).map((c) => {
            const selected = c.id === customerId;
            const bill = bills.find((b) => b.customerId === c.id);
            return (
              <Pressable
                key={c.id}
                testID={`payment-pick-${c.id}`}
                onPress={() => setCustomerId(c.id)}
                style={[styles.customerChip, selected && styles.customerChipSelected]}
              >
                <Text style={[styles.chipName, selected && styles.chipTextSelected]}>
                  {c.fullName}
                </Text>
                {bill ? (
                  <Text style={[styles.chipBal, selected && styles.chipTextSelected]}>
                    {bill.balanceDuePaise < 0
                      ? `Adv ${formatPaiseToInr(Math.abs(bill.balanceDuePaise))}`
                      : `Due ${formatPaiseToInr(bill.balanceDuePaise)}`}
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {selectedCustomer ? (
          <View style={styles.selectedSummary}>
            <Text style={styles.selectedName}>
              Selected: {selectedCustomer.fullName}
            </Text>
            {selectedCustomerBill ? (
              <Text testID="payment-customer-balance" style={styles.selectedBalance}>
                {selectedCustomerBill.balanceDuePaise < 0
                  ? `Advance Balance: ${formatPaiseToInr(Math.abs(selectedCustomerBill.balanceDuePaise))}`
                  : `Outstanding Balance: ${formatPaiseToInr(selectedCustomerBill.balanceDuePaise)}`}
              </Text>
            ) : (
              <Text style={styles.selectedBalance}>
                No generated bill yet for {billingMonth} (payment will credit as advance/ledger).
              </Text>
            )}
          </View>
        ) : null}

        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={styles.label}>Amount (₹) *</Text>
            <TextInput
              testID="payment-amount-input"
              value={amountRupees}
              onChangeText={setAmountRupees}
              placeholder="e.g. 500"
              keyboardType="decimal-pad"
              style={styles.input}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Payment Date</Text>
            <TextInput
              testID="payment-date-input"
              value={paymentDate}
              onChangeText={setPaymentDate}
              placeholder="YYYY-MM-DD"
              style={styles.input}
            />
          </View>
        </View>

        <Text style={styles.label}>Notes</Text>
        <TextInput
          testID="payment-notes-input"
          value={notes}
          onChangeText={setNotes}
          placeholder="Optional receipt / cash note"
          maxLength={250}
          style={styles.input}
        />

        <Pressable
          testID="payment-submit-btn"
          accessibilityRole="button"
          disabled={!isOnline || paymentMutation.isPending}
          onPress={handleSubmit}
          style={[
            styles.submitBtn,
            (!isOnline || paymentMutation.isPending) && styles.btnDisabled,
          ]}
        >
          {paymentMutation.isPending ? (
            <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
          ) : (
            <Ionicons name="cash-outline" size={20} color={DAIRY_COLORS.white} />
          )}
          <Text style={styles.submitText}>
            {paymentMutation.isPending ? 'Saving Payment...' : 'Record Cash Payment'}
          </Text>
        </Pressable>
      </DairyCard>

      {/* Payment History */}
      <Text style={styles.historyTitle}>Payment History ({billingMonth})</Text>
      {paymentsQuery.isLoading && payments.length === 0 ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.loadingText}>Loading payments...</Text>
        </DairyCard>
      ) : null}

      {!paymentsQuery.isLoading && payments.length === 0 ? (
        <DairyCard>
          <Text style={styles.emptyText}>No cash payments recorded for {billingMonth}.</Text>
        </DairyCard>
      ) : null}

      <View style={styles.listGap}>
        {payments.map((p) => (
          <DairyCard key={p.id} style={styles.paymentCard}>
            <View style={styles.paymentTop}>
              <View style={styles.flex}>
                <Text style={styles.paymentCustomer}>{p.customerName}</Text>
                <Text style={styles.paymentMeta}>
                  {formatIndianDate(p.paymentDate)} · By {p.collectedByName}
                </Text>
                {p.notes ? <Text style={styles.paymentNotes}>{p.notes}</Text> : null}
              </View>
              <StatusBadge tone="success" label={formatPaiseToInr(p.amountPaise)} />
            </View>
          </DairyCard>
        ))}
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
  },
  monthBtn: {
    minWidth: TOUCH_TARGET_MIN_HEIGHT,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary50,
  },
  monthCenter: {
    alignItems: 'center',
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  monthSub: {
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.primary700,
  },
  formCard: {
    marginBottom: DAIRY_SPACING.lg,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.sm,
  },
  errorBox: {
    backgroundColor: DAIRY_COLORS.dangerBg,
    borderColor: DAIRY_COLORS.dangerBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    padding: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.sm,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
  },
  successBox: {
    backgroundColor: DAIRY_COLORS.successBg,
    borderColor: DAIRY_COLORS.successBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    padding: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.sm,
  },
  successText: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.successText,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginTop: 8,
    marginBottom: 6,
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
  customerPickerList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: DAIRY_SPACING.sm,
  },
  customerChip: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.surfaceMuted,
  },
  customerChipSelected: {
    backgroundColor: DAIRY_COLORS.primary700,
    borderColor: DAIRY_COLORS.primary700,
  },
  chipName: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  chipBal: {
    fontSize: 11,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 1,
  },
  chipTextSelected: {
    color: DAIRY_COLORS.white,
  },
  selectedSummary: {
    marginTop: DAIRY_SPACING.sm,
    backgroundColor: DAIRY_COLORS.primary50,
    borderColor: DAIRY_COLORS.primary200,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    padding: DAIRY_SPACING.sm,
  },
  selectedName: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
  selectedBalance: {
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.primary800,
    marginTop: 2,
  },
  row2: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
  },
  col: {
    flex: 1,
  },
  submitBtn: {
    marginTop: DAIRY_SPACING.lg,
    minHeight: 52,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: { opacity: 0.5 },
  submitText: {
    color: DAIRY_COLORS.white,
    fontSize: 15,
    fontWeight: '700',
  },
  historyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.sm,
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
  paymentCard: {
    padding: DAIRY_SPACING.md,
  },
  paymentTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  paymentCustomer: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  paymentMeta: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  paymentNotes: {
    fontSize: 12,
    color: DAIRY_COLORS.textMuted,
    marginTop: 4,
  },
});
