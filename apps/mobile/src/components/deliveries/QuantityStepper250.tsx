import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import {
  formatMlDual,
  formatQuickQuantityLabel,
  getTeluguQuantityLabel,
  isValidMilkQuantityMl,
  MILK_STEP_ML,
  parseQuantityInputToMl,
  QUICK_MILK_QUANTITIES_ML,
} from '../../lib/format';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';

export interface QuantityStepper250Props {
  customerId: string;
  inputText: string;
  unit: 'ml' | 'L';
  disabled?: boolean;
  onChangeText: (nextText: string) => void;
  onToggleUnit: () => void;
  onDecrement: () => void;
  onIncrement: () => void;
  onSelectQuickMl: (ml: number) => void;
}

export function QuantityStepper250({
  customerId,
  inputText,
  unit,
  disabled = false,
  onChangeText,
  onToggleUnit,
  onDecrement,
  onIncrement,
  onSelectQuickMl,
}: QuantityStepper250Props) {
  const parsedMl = parseQuantityInputToMl(inputText, unit);
  const validStep = isValidMilkQuantityMl(parsedMl);
  const validMl = validStep ? parsedMl : null;
  const decrementDisabled = disabled || (parsedMl !== null && parsedMl <= 0);
  const teluguLabel = validMl !== null ? getTeluguQuantityLabel(validMl) : null;

  let validationError: string | null = null;
  if (inputText.trim() === '') {
    validationError = 'Enter a quantity in 250 ml increments.';
  } else if (parsedMl === null || !validStep) {
    validationError = 'Quantity must be a non-negative multiple of 250 ml (e.g. 250, 500, 750, 1000).';
  }

  return (
    <View style={styles.container}>
      <View style={styles.stepperRow}>
        <Pressable
          testID={`qty-dec-${customerId}`}
          accessibilityRole="button"
          accessibilityLabel="Decrease 250 ml"
          disabled={decrementDisabled}
          onPress={onDecrement}
          style={({ pressed }) => [
            styles.stepBtn,
            styles.stepBtnLeft,
            decrementDisabled && styles.stepBtnDisabled,
            pressed && !decrementDisabled && styles.stepBtnPressed,
          ]}
        >
          <Ionicons
            name="remove"
            size={20}
            color={decrementDisabled ? DAIRY_COLORS.textMuted : DAIRY_COLORS.primary800}
          />
          <Text
            style={[
              styles.stepBtnLabel,
              decrementDisabled && styles.stepBtnLabelDisabled,
            ]}
          >
            -250 ml
          </Text>
        </Pressable>

        <View style={styles.centerInputBox}>
          <TextInput
            testID={`qty-input-${customerId}`}
            accessibilityLabel="Delivery quantity"
            value={inputText}
            onChangeText={onChangeText}
            editable={!disabled}
            keyboardType={unit === 'ml' ? 'number-pad' : 'decimal-pad'}
            selectTextOnFocus
            style={styles.input}
          />
          <Pressable
            testID={`qty-unit-${customerId}`}
            accessibilityRole="button"
            accessibilityLabel={`Switch quantity unit from ${unit}`}
            disabled={disabled}
            onPress={onToggleUnit}
            style={styles.unitPill}
          >
            <Text style={styles.unitText}>{unit}</Text>
          </Pressable>
        </View>

        <Pressable
          testID={`qty-inc-${customerId}`}
          accessibilityRole="button"
          accessibilityLabel="Increase 250 ml"
          disabled={disabled}
          onPress={onIncrement}
          style={({ pressed }) => [
            styles.stepBtn,
            styles.stepBtnRight,
            disabled && styles.stepBtnDisabled,
            pressed && !disabled && styles.stepBtnPressed,
          ]}
        >
          <Ionicons
            name="add"
            size={20}
            color={disabled ? DAIRY_COLORS.textMuted : DAIRY_COLORS.primary800}
          />
          <Text
            style={[styles.stepBtnLabel, disabled && styles.stepBtnLabelDisabled]}
          >
            +250 ml
          </Text>
        </Pressable>
      </View>

      <View style={styles.metaRow}>
        <Text testID={`qty-display-${customerId}`} style={styles.dualLabel}>
          {validMl !== null ? formatMlDual(validMl) : '--'}
        </Text>
        {teluguLabel ? (
          <Text testID={`qty-telugu-${customerId}`} style={styles.teluguLabel}>
            {teluguLabel}
          </Text>
        ) : null}
      </View>

      {validationError ? (
        <Text testID={`qty-error-${customerId}`} style={styles.errorText}>
          {validationError}
        </Text>
      ) : null}

      <View style={styles.quickRow}>
        {QUICK_MILK_QUANTITIES_ML.map((ml) => {
          const isSelected = validMl === ml;
          return (
            <Pressable
              key={ml}
              testID={`qty-quick-${customerId}-${ml}`}
              accessibilityRole="button"
              disabled={disabled}
              onPress={() => onSelectQuickMl(ml)}
              style={[
                styles.quickChip,
                isSelected && styles.quickChipSelected,
                disabled && styles.quickChipDisabled,
              ]}
            >
              <Text style={[styles.quickText, isSelected && styles.quickTextSelected]}>
                {formatQuickQuantityLabel(ml)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {validMl === 0 ? (
        <Text style={styles.zeroHint}>
          0 ml cannot be counted as a sale; use Skip (0 ml) or increase to {MILK_STEP_ML} ml+.
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginTop: DAIRY_SPACING.sm,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    borderRadius: DAIRY_RADIUS.md,
    overflow: 'hidden',
    backgroundColor: DAIRY_COLORS.white,
    minHeight: TOUCH_TARGET_MIN_HEIGHT + 4,
  },
  stepBtn: {
    paddingHorizontal: 10,
    minWidth: 76,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: DAIRY_COLORS.primary50,
    gap: 1,
  },
  stepBtnLeft: {
    borderRightWidth: 1,
    borderRightColor: DAIRY_COLORS.primary200,
  },
  stepBtnRight: {
    borderLeftWidth: 1,
    borderLeftColor: DAIRY_COLORS.primary200,
  },
  stepBtnPressed: {
    backgroundColor: DAIRY_COLORS.primary100,
  },
  stepBtnDisabled: {
    backgroundColor: DAIRY_COLORS.surfaceMuted,
  },
  stepBtnLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
  stepBtnLabelDisabled: {
    color: DAIRY_COLORS.textMuted,
  },
  centerInputBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    minWidth: 90,
  },
  input: {
    flex: 1,
    textAlign: 'center',
    fontSize: 17,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
    paddingVertical: 8,
    minWidth: 44,
  },
  unitPill: {
    backgroundColor: DAIRY_COLORS.surfaceMuted,
    borderRadius: DAIRY_RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
  },
  unitText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    gap: 6,
  },
  dualLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
  teluguLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.primary700,
  },
  errorText: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
  },
  zeroHint: {
    marginTop: 6,
    fontSize: 12,
    color: DAIRY_COLORS.warningText,
    fontWeight: '600',
  },
  quickRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: DAIRY_SPACING.sm,
  },
  quickChip: {
    minHeight: 36,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.surfaceMuted,
    justifyContent: 'center',
  },
  quickChipSelected: {
    backgroundColor: DAIRY_COLORS.primary700,
    borderColor: DAIRY_COLORS.primary700,
  },
  quickChipDisabled: {
    opacity: 0.6,
  },
  quickText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  quickTextSelected: {
    color: DAIRY_COLORS.white,
  },
});
