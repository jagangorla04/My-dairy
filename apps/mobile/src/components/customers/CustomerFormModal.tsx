import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  formatInputForUnit,
  getKolkataToday,
  isValidMilkQuantityMl,
  parseQuantityInputToMl,
  rupeesToPaise,
} from '../../lib/format';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import type { CustomerRecord } from '../../types/dairy';

export interface CustomerFormSubmitValues {
  fullName: string;
  phone: string;
  address: string;
  routeOrder: number;
  morningMl: number;
  eveningMl: number;
  ratePerLiterPaise: number;
  effectiveFrom?: string;
  notes: string;
}

export function CustomerFormModal({
  visible,
  editingCustomer,
  defaultRatePaise,
  isSubmitting,
  serverError,
  onClose,
  onSubmit,
}: {
  visible: boolean;
  editingCustomer: CustomerRecord | null;
  defaultRatePaise: number;
  isSubmitting: boolean;
  serverError: string | null;
  onClose: () => void;
  onSubmit: (values: CustomerFormSubmitValues) => void;
}) {
  const [fullName, setFullName] = useState(editingCustomer?.fullName ?? '');
  const [phone, setPhone] = useState(editingCustomer?.phone ?? '');
  const [address, setAddress] = useState(editingCustomer?.address ?? '');
  const [routeOrder, setRouteOrder] = useState(
    editingCustomer ? String(editingCustomer.routeOrder) : '10'
  );
  const [morningLiters, setMorningLiters] = useState(
    editingCustomer ? formatInputForUnit(editingCustomer.morningMl, 'L') : '1'
  );
  const [eveningLiters, setEveningLiters] = useState(
    editingCustomer ? formatInputForUnit(editingCustomer.eveningMl, 'L') : '0'
  );
  const [rateRupees, setRateRupees] = useState(
    editingCustomer
      ? (editingCustomer.ratePerLiterPaise / 100).toFixed(0)
      : (defaultRatePaise / 100).toFixed(0)
  );
  const [effectiveFrom, setEffectiveFrom] = useState(getKolkataToday());
  const [notes, setNotes] = useState(editingCustomer?.notes ?? '');
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSave = () => {
    setValidationError(null);
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setValidationError('Customer name must be at least 2 characters.');
      return;
    }

    const parsedRoute = Number(routeOrder.trim());
    if (!Number.isInteger(parsedRoute) || parsedRoute < 1 || parsedRoute > 9999) {
      setValidationError('Route order must be a whole number from 1 to 9999.');
      return;
    }

    const morningMl = parseQuantityInputToMl(morningLiters, 'L');
    if (!isValidMilkQuantityMl(morningMl)) {
      setValidationError('Morning default must be in 0.25 L (250 ml) increments.');
      return;
    }

    const eveningMl = parseQuantityInputToMl(eveningLiters, 'L');
    if (!isValidMilkQuantityMl(eveningMl)) {
      setValidationError('Evening default must be in 0.25 L (250 ml) increments.');
      return;
    }

    const ratePaise = rupeesToPaise(rateRupees);
    if (ratePaise < 100) {
      setValidationError('Rate per litre must be at least ₹1.00.');
      return;
    }

    const rateChanged =
      editingCustomer !== null && ratePaise !== editingCustomer.ratePerLiterPaise;
    if (rateChanged && !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom.trim())) {
      setValidationError('Effective date must be YYYY-MM-DD.');
      return;
    }

    onSubmit({
      fullName: trimmedName,
      phone: phone.trim(),
      address: address.trim(),
      routeOrder: parsedRoute,
      morningMl,
      eveningMl,
      ratePerLiterPaise: ratePaise,
      effectiveFrom: rateChanged ? effectiveFrom.trim() : undefined,
      notes: notes.trim(),
    });
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.headerTitle}>
            {editingCustomer ? 'Edit Customer' : 'Add Customer'}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close form"
            onPress={onClose}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={24} color={DAIRY_COLORS.white} />
          </Pressable>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {validationError || serverError ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{validationError ?? serverError}</Text>
            </View>
          ) : null}

          <Text style={styles.label}>Full Name *</Text>
          <TextInput
            testID="customer-form-name"
            value={fullName}
            onChangeText={setFullName}
            placeholder="e.g. Lakshmi Devi"
            style={styles.input}
          />

          <Text style={styles.label}>Phone Number</Text>
          <TextInput
            testID="customer-form-phone"
            value={phone}
            onChangeText={setPhone}
            placeholder="e.g. 9876543210"
            keyboardType="phone-pad"
            style={styles.input}
          />

          <Text style={styles.label}>Address / Street</Text>
          <TextInput
            value={address}
            onChangeText={setAddress}
            placeholder="House no / street"
            style={styles.input}
          />

          <View style={styles.row2}>
            <View style={styles.col}>
              <Text style={styles.label}>Morning Default (L) *</Text>
              <TextInput
                testID="customer-form-morning"
                value={morningLiters}
                onChangeText={setMorningLiters}
                placeholder="1 or 0.75"
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>Evening Default (L) *</Text>
              <TextInput
                testID="customer-form-evening"
                value={eveningLiters}
                onChangeText={setEveningLiters}
                placeholder="0 or 0.5"
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
          </View>

          <View style={styles.row2}>
            <View style={styles.col}>
              <Text style={styles.label}>Milk Rate (₹/L) *</Text>
              <TextInput
                testID="customer-form-rate"
                value={rateRupees}
                onChangeText={setRateRupees}
                placeholder="65"
                keyboardType="decimal-pad"
                style={styles.input}
              />
            </View>
            <View style={styles.col}>
              <Text style={styles.label}>Route Order *</Text>
              <TextInput
                value={routeOrder}
                onChangeText={setRouteOrder}
                placeholder="10"
                keyboardType="number-pad"
                style={styles.input}
              />
            </View>
          </View>

          {editingCustomer && rupeesToPaise(rateRupees) !== editingCustomer.ratePerLiterPaise ? (
            <>
              <Text style={styles.label}>New Rate Effective From (YYYY-MM-DD)</Text>
              <TextInput
                testID="customer-form-effective-from"
                value={effectiveFrom}
                onChangeText={setEffectiveFrom}
                placeholder="YYYY-MM-DD"
                style={styles.input}
              />
            </>
          ) : null}

          <Text style={styles.label}>Notes</Text>
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="Delivery instructions"
            style={styles.input}
          />

          <Pressable
            testID="customer-form-submit"
            disabled={isSubmitting}
            onPress={handleSave}
            style={[styles.saveBtn, isSubmitting && styles.disabledBtn]}
          >
            {isSubmitting ? (
              <ActivityIndicator color={DAIRY_COLORS.white} size="small" />
            ) : (
              <Text style={styles.saveBtnText}>
                {editingCustomer ? 'Save Changes' : 'Create Customer'}
              </Text>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: DAIRY_COLORS.background,
  },
  header: {
    backgroundColor: DAIRY_COLORS.primary700,
    paddingTop: 48,
    paddingBottom: 14,
    paddingHorizontal: DAIRY_SPACING.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: DAIRY_COLORS.white,
  },
  closeBtn: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    padding: DAIRY_SPACING.lg,
    paddingBottom: 40,
  },
  errorBox: {
    backgroundColor: DAIRY_COLORS.dangerBg,
    borderColor: DAIRY_COLORS.dangerBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    padding: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.md,
  },
  errorText: {
    color: DAIRY_COLORS.dangerText,
    fontSize: 13,
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: 6,
    marginTop: 8,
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
  row2: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
  },
  col: {
    flex: 1,
  },
  saveBtn: {
    marginTop: DAIRY_SPACING.xl,
    minHeight: 52,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledBtn: {
    opacity: 0.6,
  },
  saveBtnText: {
    color: DAIRY_COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
});
