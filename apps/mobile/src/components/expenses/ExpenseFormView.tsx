import { Ionicons } from '@expo/vector-icons';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiClientError,
  createExpense,
  createExpenseCategory,
  getExpenseDetails,
  listAnimals,
  listExpenseCategories,
  updateExpense,
} from '../../lib/api-client';
import {
  calculateExpenseTotalPaise,
  formatIndianDateTime,
  formatMilliUnits,
  formatPaiseToInr,
  getKolkataToday,
  parseScaledDecimal,
} from '../../lib/format';
import { useNetworkStatus } from '../../lib/network';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import type {
  AnimalScope,
  ExpenseGroupType,
  ExpensePaymentStatus,
  ExpenseUnit,
} from '../../types/dairy';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';

const EXPENSE_UNITS: ExpenseUnit[] = ['kg', 'gram', 'litre', 'bag', 'katta', 'piece', 'other'];

interface ExpenseFormDraft {
  groupType?: ExpenseGroupType;
  categoryId?: string;
  itemName?: string;
  purchaseDate?: string;
  quantityText?: string;
  unit?: ExpenseUnit;
  unitPriceText?: string;
  supplierName?: string;
  paymentStatus?: ExpensePaymentStatus;
  animalScope?: AnimalScope;
  animalIds?: string[];
  doctorName?: string;
  treatmentPurpose?: string;
  followUpDate?: string;
  notes?: string;
}

export function ExpenseFormView({
  expenseId,
  onSaved,
  onOpenAnimals,
}: {
  expenseId?: string;
  onSaved: () => void;
  onOpenAnimals?: () => void;
}) {
  const { user } = useAuth();
  const { language, t } = useLanguage();
  const isOwner = user?.role === 'owner';
  const { isOnline } = useNetworkStatus();
  const queryClient = useQueryClient();

  const isEditMode = Boolean(expenseId);
  const today = getKolkataToday();

  const categoriesQuery = useQuery({
    queryKey: ['expense-categories'],
    queryFn: () => listExpenseCategories(false),
  });

  const animalsQuery = useQuery({
    queryKey: ['animals'],
    queryFn: () => listAnimals(false),
  });

  const detailsQuery = useQuery({
    queryKey: ['expense-detail', expenseId],
    queryFn: () => getExpenseDetails(expenseId!),
    enabled: isEditMode,
  });

  const existing = detailsQuery.data?.expense;
  const auditLogs = detailsQuery.data?.auditLogs ?? [];

  const [draft, setDraft] = useState<ExpenseFormDraft>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [showAddCat, setShowAddCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [newCatTelugu, setNewCatTelugu] = useState('');

  const allCategories = categoriesQuery.data?.categories ?? [];
  const activeAnimals = animalsQuery.data?.animals ?? [];

  const groupType: ExpenseGroupType = draft.groupType ?? existing?.groupType ?? 'FEED';
  const groupCategories = allCategories.filter((c) => c.groupType === groupType);
  const selectedCategoryId =
    draft.categoryId ??
    (existing?.groupType === groupType ? existing.categoryId : undefined) ??
    groupCategories[0]?.id ??
    '';

  const itemName = draft.itemName ?? existing?.itemName ?? '';
  const purchaseDate = draft.purchaseDate ?? existing?.purchaseDate ?? today;
  const quantityText =
    draft.quantityText ??
    (existing ? formatMilliUnits(existing.quantityMilli) : '1');
  const unit: ExpenseUnit = draft.unit ?? existing?.unit ?? 'bag';
  const unitPriceText =
    draft.unitPriceText ??
    (existing ? (existing.unitPricePaise / 100).toFixed(2).replace(/\.00$/, '') : '');
  const supplierName = draft.supplierName ?? existing?.supplierName ?? '';
  const paymentStatus: ExpensePaymentStatus =
    draft.paymentStatus ?? existing?.paymentStatus ?? 'paid';
  const animalScope: AnimalScope = draft.animalScope ?? existing?.animalScope ?? 'dairy';
  const selectedAnimalIds =
    draft.animalIds ?? (existing ? existing.animals.map((a) => a.id) : []);
  const doctorName = draft.doctorName ?? existing?.doctorName ?? '';
  const treatmentPurpose = draft.treatmentPurpose ?? existing?.treatmentPurpose ?? '';
  const followUpDate = draft.followUpDate ?? existing?.followUpDate ?? '';
  const notes = draft.notes ?? existing?.notes ?? '';

  const parsedQtyMilli = parseScaledDecimal(quantityText, 3);
  const parsedUnitPricePaise =
    unitPriceText.trim() === '' ? null : parseScaledDecimal(unitPriceText, 2);
  const calculatedTotalPaise =
    parsedQtyMilli !== null && parsedQtyMilli > 0 && parsedUnitPricePaise !== null
      ? calculateExpenseTotalPaise(parsedQtyMilli, parsedUnitPricePaise)
      : null;

  const isLockedRecord = Boolean(existing?.isFinalized);
  const readOnly = (isEditMode && !isOwner) || isLockedRecord || !isOnline;

  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: ['expenses'] });
    await queryClient.invalidateQueries({ queryKey: ['expense-summary'] });
    await queryClient.invalidateQueries({ queryKey: ['expense-detail', expenseId] });
    await queryClient.invalidateQueries({ queryKey: ['audit-logs'] });
  };

  const createCategoryMutation = useMutation({
    mutationFn: createExpenseCategory,
    onSuccess: async (res) => {
      setShowAddCat(false);
      setNewCatName('');
      setNewCatTelugu('');
      await queryClient.invalidateQueries({ queryKey: ['expense-categories'] });
      setDraft((d) => ({
        ...d,
        groupType: res.category.groupType,
        categoryId: res.category.id,
      }));
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to add category');
    },
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      if (!selectedCategoryId) {
        throw new Error('Select an expense category.');
      }
      if (itemName.trim().length < 1) {
        throw new Error('Enter expense item or description.');
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate.trim())) {
        throw new Error('Purchase date must use YYYY-MM-DD format.');
      }
      if (parsedQtyMilli === null || parsedQtyMilli <= 0) {
        throw new Error('Quantity must be greater than zero.');
      }
      if (parsedUnitPricePaise === null || parsedUnitPricePaise < 0) {
        throw new Error('Enter a valid non-negative unit price.');
      }
      if (animalScope === 'single' && selectedAnimalIds.length !== 1) {
        throw new Error('Select exactly one animal or switch animal scope.');
      }
      if (animalScope === 'multiple' && selectedAnimalIds.length < 1) {
        throw new Error('Select at least one animal or switch animal scope.');
      }
      const cleanFollowUp = followUpDate.trim();
      if (cleanFollowUp && !/^\d{4}-\d{2}-\d{2}$/.test(cleanFollowUp)) {
        throw new Error('Follow-up date must be YYYY-MM-DD or left blank.');
      }

      const payload = {
        categoryId: selectedCategoryId,
        itemName: itemName.trim(),
        purchaseDate: purchaseDate.trim(),
        quantityMilli: parsedQtyMilli,
        unit,
        unitPricePaise: parsedUnitPricePaise,
        totalAmountPaise: calculateExpenseTotalPaise(parsedQtyMilli, parsedUnitPricePaise),
        supplierName: supplierName.trim(),
        paymentStatus,
        animalScope,
        animalIds: animalScope === 'dairy' ? [] : selectedAnimalIds,
        doctorName: groupType === 'MEDICINE' ? doctorName.trim() : '',
        treatmentPurpose: groupType === 'MEDICINE' ? treatmentPurpose.trim() : '',
        followUpDate: groupType === 'MEDICINE' && cleanFollowUp ? cleanFollowUp : null,
        notes: notes.trim(),
      };

      if (isEditMode && expenseId) {
        return updateExpense(expenseId, payload);
      }
      return createExpense({ ...payload, paymentMethod: 'cash' });
    },
    onSuccess: async () => {
      setFormError(null);
      await invalidateAll();
      onSaved();
    },
    onError: (err) => {
      setFormError(err instanceof Error ? err.message : 'Unable to save expense');
    },
  });

  const lockMutation = useMutation({
    mutationFn: (finalize: boolean) => updateExpense(expenseId!, { isFinalized: finalize }),
    onSuccess: async () => {
      await invalidateAll();
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to update lock state');
    },
  });

  const toggleAnimalSelection = (animalId: string) => {
    if (readOnly) return;
    if (animalScope === 'single') {
      setDraft((d) => ({ ...d, animalIds: [animalId] }));
      return;
    }
    const exists = selectedAnimalIds.includes(animalId);
    const next = exists
      ? selectedAnimalIds.filter((id) => id !== animalId)
      : [...selectedAnimalIds, animalId];
    setDraft((d) => ({ ...d, animalIds: next }));
  };

  if (isEditMode && detailsQuery.isLoading && !existing) {
    return (
      <ScreenContainer>
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.mutedText}>Loading expense details...</Text>
        </DairyCard>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer>
      {isEditMode && existing ? (
        <DairyCard style={styles.statusBannerCard}>
          <View style={styles.statusHeaderRow}>
            <StatusBadge
              tone={existing.isFinalized ? 'warning' : 'success'}
              label={existing.isFinalized ? 'FINALIZED (LOCKED)' : 'EDITABLE'}
            />
            {isOwner ? (
              <Pressable
                testID="toggle-finalize-expense-btn"
                disabled={!isOnline || lockMutation.isPending}
                onPress={() => {
                  const nextLock = !existing.isFinalized;
                  Alert.alert(
                    nextLock ? 'Finalize Expense Record?' : 'Unlock Finalized Expense?',
                    nextLock
                      ? 'Finalized records cannot be edited or deleted without explicit Owner unlock.'
                      : 'Unlocking allows editing and records an UNFINALIZE audit entry.',
                    [
                      { text: t.cancel, style: 'cancel' },
                      { text: t.confirm, onPress: () => lockMutation.mutate(nextLock) },
                    ]
                  );
                }}
                style={styles.smallOutlineBtn}
              >
                <Text style={styles.smallOutlineText}>
                  {existing.isFinalized ? 'Unlock (Owner)' : 'Finalize'}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </DairyCard>
      ) : null}

      <DairyCard style={styles.formCard}>
        {formError ? (
          <View style={styles.errorBanner} accessibilityRole="alert">
            <Text testID="expense-form-error" style={styles.errorText}>
              {formError}
            </Text>
          </View>
        ) : null}

        <Text style={styles.label}>Expense Group *</Text>
        <View style={styles.pillRow}>
          {(['FEED', 'MEDICINE', 'OTHER'] as const).map((g) => {
            const active = groupType === g;
            return (
              <Pressable
                key={g}
                testID={`form-group-${g}`}
                disabled={readOnly}
                onPress={() => {
                  const firstCat = allCategories.find((c) => c.groupType === g)?.id ?? '';
                  setDraft((d) => ({ ...d, groupType: g, categoryId: firstCat }));
                }}
                style={[styles.pill, active && styles.pillActive, readOnly && styles.disabledOpacity]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {g === 'FEED'
                    ? t.feedLabel
                    : g === 'MEDICINE'
                      ? t.medicineLabel
                      : t.otherExpenseLabel}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.labelRow}>
          <Text style={styles.label}>Category *</Text>
          {isOwner && !readOnly ? (
            <Pressable
              testID="toggle-add-category-btn"
              onPress={() => setShowAddCat((prev) => !prev)}
            >
              <Text style={styles.linkText}>{showAddCat ? 'Close' : '+ Custom Category'}</Text>
            </Pressable>
          ) : null}
        </View>

        {showAddCat && isOwner ? (
          <DairyCard style={styles.inlineCatCard}>
            <TextInput
              testID="new-category-name-input"
              value={newCatName}
              onChangeText={setNewCatName}
              placeholder={`New ${groupType} category name`}
              style={styles.input}
            />
            <TextInput
              value={newCatTelugu}
              onChangeText={setNewCatTelugu}
              placeholder="Telugu name (optional)"
              style={styles.input}
            />
            <Pressable
              testID="save-new-category-btn"
              disabled={!isOnline || createCategoryMutation.isPending || newCatName.trim().length < 2}
              onPress={() =>
                createCategoryMutation.mutate({
                  groupType,
                  name: newCatName.trim(),
                  teluguName: newCatTelugu.trim(),
                })
              }
              style={styles.smallPrimaryBtn}
            >
              <Text style={styles.smallPrimaryText}>Add Category</Text>
            </Pressable>
          </DairyCard>
        ) : null}

        <View style={styles.catGrid}>
          {groupCategories.map((cat) => {
            const active = selectedCategoryId === cat.id;
            return (
              <Pressable
                key={cat.id}
                testID={`cat-chip-${cat.id}`}
                disabled={readOnly}
                onPress={() => setDraft((d) => ({ ...d, categoryId: cat.id }))}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                  {language === 'te' && cat.teluguName ? cat.teluguName : cat.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Item Name / Description *</Text>
        <TextInput
          testID="exp-item-name-input"
          editable={!readOnly}
          value={itemName}
          onChangeText={(val) => setDraft((d) => ({ ...d, itemName: val }))}
          placeholder="e.g. Concentrates Bag or Dr. Srinivas Visit"
          style={styles.input}
        />

        <Text style={styles.label}>Purchase Date (YYYY-MM-DD) *</Text>
        <TextInput
          testID="exp-date-input"
          editable={!readOnly}
          value={purchaseDate}
          onChangeText={(val) => setDraft((d) => ({ ...d, purchaseDate: val }))}
          placeholder="YYYY-MM-DD"
          style={styles.input}
        />

        <View style={styles.row2}>
          <View style={styles.col}>
            <Text style={styles.label}>Quantity *</Text>
            <TextInput
              testID="exp-qty-input"
              editable={!readOnly}
              value={quantityText}
              onChangeText={(val) => setDraft((d) => ({ ...d, quantityText: val }))}
              keyboardType="decimal-pad"
              placeholder="e.g. 1.5"
              style={styles.input}
            />
          </View>
          <View style={styles.col}>
            <Text style={styles.label}>Unit Price (₹) *</Text>
            <TextInput
              testID="exp-unit-price-input"
              editable={!readOnly}
              value={unitPriceText}
              onChangeText={(val) => setDraft((d) => ({ ...d, unitPriceText: val }))}
              keyboardType="decimal-pad"
              placeholder="e.g. 850"
              style={styles.input}
            />
          </View>
        </View>

        <Text style={styles.label}>Unit *</Text>
        <View style={styles.catGrid}>
          {EXPENSE_UNITS.map((u) => {
            const active = unit === u;
            return (
              <Pressable
                key={u}
                testID={`unit-chip-${u}`}
                disabled={readOnly}
                onPress={() => setDraft((d) => ({ ...d, unit: u }))}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                  {u}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <DairyCard style={styles.totalPreviewCard}>
          <Text style={styles.totalLabel}>Total Expense Amount (Auto-Calculated)</Text>
          <Text testID="exp-calculated-total" style={styles.totalValue}>
            {calculatedTotalPaise !== null ? formatPaiseToInr(calculatedTotalPaise) : '--'}
          </Text>
        </DairyCard>

        <Text style={styles.label}>Supplier / Vendor Name</Text>
        <TextInput
          testID="exp-supplier-input"
          editable={!readOnly}
          value={supplierName}
          onChangeText={(val) => setDraft((d) => ({ ...d, supplierName: val }))}
          placeholder="Optional supplier or shop name"
          style={styles.input}
        />

        <Text style={styles.label}>Payment Status (Cash) *</Text>
        <View style={styles.pillRow}>
          {(['paid', 'unpaid'] as const).map((st) => {
            const active = paymentStatus === st;
            return (
              <Pressable
                key={st}
                testID={`payment-status-${st}`}
                disabled={readOnly}
                onPress={() => setDraft((d) => ({ ...d, paymentStatus: st }))}
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {st === 'paid' ? t.paidStatus : t.unpaidStatus}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.labelRow}>
          <Text style={styles.label}>Animal Association</Text>
          {onOpenAnimals ? (
            <Pressable onPress={onOpenAnimals}>
              <Text style={styles.linkText}>Manage Animals</Text>
            </Pressable>
          ) : null}
        </View>
        <View style={styles.pillRow}>
          {(['dairy', 'single', 'multiple'] as const).map((sc) => {
            const active = animalScope === sc;
            return (
              <Pressable
                key={sc}
                testID={`animal-scope-${sc}`}
                disabled={readOnly}
                onPress={() =>
                  setDraft((d) => ({
                    ...d,
                    animalScope: sc,
                    animalIds: sc === 'dairy' ? [] : selectedAnimalIds.slice(0, sc === 'single' ? 1 : undefined),
                  }))
                }
                style={[styles.pill, active && styles.pillActive]}
              >
                <Text style={[styles.pillText, active && styles.pillTextActive]}>
                  {sc === 'dairy' ? 'Entire Dairy' : sc === 'single' ? 'One Animal' : 'Multiple'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {animalScope !== 'dairy' ? (
          <View style={styles.catGrid}>
            {activeAnimals.length === 0 ? (
              <Text style={styles.mutedText}>
                No active animals found. Add animals in Animal Register first.
              </Text>
            ) : (
              activeAnimals.map((animal) => {
                const picked = selectedAnimalIds.includes(animal.id);
                return (
                  <Pressable
                    key={animal.id}
                    testID={`pick-animal-${animal.id}`}
                    disabled={readOnly}
                    onPress={() => toggleAnimalSelection(animal.id)}
                    style={[styles.catChip, picked && styles.catChipActive]}
                  >
                    <Text style={[styles.catChipText, picked && styles.catChipTextActive]}>
                      {animal.tagOrName}
                    </Text>
                  </Pressable>
                );
              })
            )}
          </View>
        ) : null}

        {groupType === 'MEDICINE' ? (
          <View style={styles.medSection}>
            <Text style={styles.medHeader}>Veterinary &amp; Treatment Notes (Optional)</Text>
            <TextInput
              testID="exp-doctor-input"
              editable={!readOnly}
              value={doctorName}
              onChangeText={(val) => setDraft((d) => ({ ...d, doctorName: val }))}
              placeholder="Veterinary doctor name"
              style={styles.input}
            />
            <TextInput
              testID="exp-purpose-input"
              editable={!readOnly}
              value={treatmentPurpose}
              onChangeText={(val) => setDraft((d) => ({ ...d, treatmentPurpose: val }))}
              placeholder="Treatment / Vaccination purpose"
              style={styles.input}
            />
            <TextInput
              testID="exp-followup-input"
              editable={!readOnly}
              value={followUpDate}
              onChangeText={(val) => setDraft((d) => ({ ...d, followUpDate: val }))}
              placeholder="Follow-up date (YYYY-MM-DD)"
              style={styles.input}
            />
          </View>
        ) : null}

        <Text style={styles.label}>Notes</Text>
        <TextInput
          testID="exp-notes-input"
          editable={!readOnly}
          value={notes}
          onChangeText={(val) => setDraft((d) => ({ ...d, notes: val }))}
          placeholder="Bill number or additional remarks"
          style={styles.input}
        />

        {!readOnly ? (
          <Pressable
            testID="submit-expense-btn"
            disabled={saveMutation.isPending}
            onPress={() => saveMutation.mutate()}
            style={[styles.submitBtn, saveMutation.isPending && styles.disabledOpacity]}
          >
            {saveMutation.isPending ? (
              <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
            ) : (
              <Ionicons name="checkmark-circle-outline" size={20} color={DAIRY_COLORS.white} />
            )}
            <Text style={styles.submitBtnText}>
              {isEditMode ? 'Update Expense' : 'Save Expense'}
            </Text>
          </Pressable>
        ) : null}
      </DairyCard>

      {isEditMode && auditLogs.length > 0 ? (
        <>
          <Text style={styles.auditSectionTitle}>Expense Audit Trail</Text>
          <DairyCard style={styles.auditCard}>
            {auditLogs.map((log, idx) => (
              <View key={log.id} style={[styles.auditRow, idx > 0 && styles.rowDivider]}>
                <View style={styles.statusHeaderRow}>
                  <StatusBadge tone="neutral" label={log.action} />
                  <Text style={styles.mutedText}>{formatIndianDateTime(log.createdAt)}</Text>
                </View>
                <Text style={styles.auditSummary}>
                  {log.actorName}: {log.summary}
                </Text>
              </View>
            ))}
          </DairyCard>
        </>
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  statusBannerCard: {
    marginBottom: DAIRY_SPACING.md,
    padding: DAIRY_SPACING.md,
  },
  statusHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  smallOutlineBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: DAIRY_RADIUS.sm,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    justifyContent: 'center',
  },
  smallOutlineText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
  formCard: {
    gap: 8,
    marginBottom: DAIRY_SPACING.lg,
  },
  errorBanner: {
    backgroundColor: DAIRY_COLORS.dangerBg,
    borderColor: DAIRY_COLORS.dangerBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.sm,
    padding: 10,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
    marginTop: 4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  linkText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary700,
  },
  pillRow: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.xs,
  },
  pill: {
    flex: 1,
    minHeight: 38,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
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
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  catChip: {
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    justifyContent: 'center',
  },
  catChipActive: {
    backgroundColor: DAIRY_COLORS.primary700,
    borderColor: DAIRY_COLORS.primary700,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  catChipTextActive: {
    color: DAIRY_COLORS.white,
  },
  inlineCatCard: {
    backgroundColor: DAIRY_COLORS.primary50,
    borderColor: DAIRY_COLORS.primary200,
    gap: 6,
  },
  smallPrimaryBtn: {
    minHeight: 36,
    borderRadius: DAIRY_RADIUS.sm,
    backgroundColor: DAIRY_COLORS.primary700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPrimaryText: {
    color: DAIRY_COLORS.white,
    fontSize: 12,
    fontWeight: '700',
  },
  input: {
    minHeight: 42,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    paddingHorizontal: 10,
    fontSize: 14,
    color: DAIRY_COLORS.text,
  },
  row2: {
    flexDirection: 'row',
    gap: DAIRY_SPACING.sm,
  },
  col: {
    flex: 1,
  },
  totalPreviewCard: {
    backgroundColor: DAIRY_COLORS.primary50,
    borderColor: DAIRY_COLORS.primary200,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  totalLabel: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
  totalValue: {
    fontSize: 20,
    fontWeight: '800',
    color: DAIRY_COLORS.primary800,
  },
  medSection: {
    backgroundColor: DAIRY_COLORS.primary50,
    borderRadius: DAIRY_RADIUS.md,
    padding: 10,
    gap: 6,
    marginTop: 4,
  },
  medHeader: {
    fontSize: 12,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
  },
  submitBtn: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT + 4,
    marginTop: 10,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  submitBtnText: {
    fontSize: 15,
    fontWeight: '800',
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
  auditSectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.xs,
  },
  auditCard: {
    marginBottom: DAIRY_SPACING.xl,
  },
  auditRow: {
    paddingVertical: 8,
    gap: 4,
  },
  rowDivider: {
    borderTopWidth: 1,
    borderTopColor: DAIRY_COLORS.border,
  },
  auditSummary: {
    fontSize: 13,
    color: DAIRY_COLORS.text,
  },
  disabledOpacity: {
    opacity: 0.5,
  },
});
