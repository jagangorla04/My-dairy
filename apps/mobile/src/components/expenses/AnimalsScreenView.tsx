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
  TextInput,
  View,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  ApiClientError,
  createAnimal,
  listAnimals,
  updateAnimal,
} from '../../lib/api-client';
import { formatIndianDate } from '../../lib/format';
import { useNetworkStatus } from '../../lib/network';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import type { AnimalRecord } from '../../types/dairy';
import { DairyCard } from '../ui/DairyCard';
import { ScreenContainer } from '../ui/ScreenContainer';
import { StatusBadge } from '../ui/StatusBadge';

export function AnimalsScreenView() {
  const { user } = useAuth();
  const { t } = useLanguage();
  const isOwner = user?.role === 'owner';
  const { isOnline } = useNetworkStatus();
  const queryClient = useQueryClient();

  const [showForm, setShowForm] = useState(false);
  const [editingAnimal, setEditingAnimal] = useState<AnimalRecord | null>(null);
  const [tagOrName, setTagOrName] = useState('');
  const [animalType, setAnimalType] = useState('Buffalo');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const animalsQuery = useQuery({
    queryKey: ['animals'],
    queryFn: () => listAnimals(true),
  });

  const resetForm = () => {
    setEditingAnimal(null);
    setTagOrName('');
    setAnimalType('Buffalo');
    setPurchaseDate('');
    setNotes('');
    setFormError(null);
  };

  const createMutation = useMutation({
    mutationFn: createAnimal,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['animals'] });
      setShowForm(false);
      resetForm();
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to register animal');
    },
  });

  const updateMutation = useMutation({
    mutationFn: (vars: {
      id: string;
      input: Parameters<typeof updateAnimal>[1];
    }) => updateAnimal(vars.id, vars.input),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['animals'] });
      await queryClient.invalidateQueries({ queryKey: ['expense-summary'] });
      setShowForm(false);
      resetForm();
    },
    onError: (err) => {
      setFormError(err instanceof ApiClientError ? err.message : 'Unable to update animal');
    },
  });

  const handleSave = () => {
    setFormError(null);
    if (tagOrName.trim().length < 1 || animalType.trim().length < 1) {
      setFormError('Enter animal name/tag number and animal type.');
      return;
    }
    const cleanPurchaseDate = purchaseDate.trim();
    if (cleanPurchaseDate && !/^\d{4}-\d{2}-\d{2}$/.test(cleanPurchaseDate)) {
      setFormError('Purchase date must be YYYY-MM-DD (or left blank).');
      return;
    }

    if (editingAnimal) {
      updateMutation.mutate({
        id: editingAnimal.id,
        input: {
          tagOrName: tagOrName.trim(),
          animalType: animalType.trim(),
          purchaseDate: cleanPurchaseDate || null,
          notes: notes.trim(),
        },
      });
    } else {
      createMutation.mutate({
        tagOrName: tagOrName.trim(),
        animalType: animalType.trim(),
        purchaseDate: cleanPurchaseDate || null,
        notes: notes.trim(),
      });
    }
  };

  const confirmToggleActive = (animal: AnimalRecord) => {
    const nextActive = !animal.isActive;
    Alert.alert(
      nextActive ? 'Reactivate Animal?' : 'Mark Animal Inactive?',
      `Mark "${animal.tagOrName}" as ${nextActive ? 'Active' : 'Inactive'}?`,
      [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.confirm,
          onPress: () =>
            updateMutation.mutate({
              id: animal.id,
              input: { isActive: nextActive },
            }),
        },
      ]
    );
  };

  const animals = animalsQuery.data?.animals ?? [];
  const isBusy = createMutation.isPending || updateMutation.isPending;

  return (
    <ScreenContainer
      refreshControl={
        <RefreshControl
          refreshing={animalsQuery.isRefetching}
          onRefresh={() => void animalsQuery.refetch()}
          tintColor={DAIRY_COLORS.primary700}
        />
      }
    >
      <View style={styles.headerRow}>
        <Text style={styles.countText}>
          {animals.filter((a) => a.isActive).length} Active / {animals.length} Total
        </Text>
        {isOwner ? (
          <Pressable
            testID="add-animal-btn"
            disabled={!isOnline}
            onPress={() => {
              resetForm();
              setShowForm((prev) => !prev);
            }}
            style={[styles.addBtn, !isOnline && styles.btnDisabled]}
          >
            <Ionicons name={showForm ? 'close' : 'add'} size={18} color={DAIRY_COLORS.white} />
            <Text style={styles.addBtnText}>{showForm ? t.cancel : 'Add Animal'}</Text>
          </Pressable>
        ) : (
          <StatusBadge tone="neutral" label={t.readOnlyManager} />
        )}
      </View>

      {showForm && isOwner ? (
        <DairyCard style={styles.formCard}>
          <Text style={styles.formTitle}>
            {editingAnimal ? `Edit ${editingAnimal.tagOrName}` : 'Register Animal'}
          </Text>
          {formError ? <Text style={styles.errorText}>{formError}</Text> : null}

          <Text style={styles.label}>Animal Name or Tag ID *</Text>
          <TextInput
            testID="animal-tag-input"
            value={tagOrName}
            onChangeText={setTagOrName}
            placeholder="e.g. BUF-101 Lakshmi"
            style={styles.input}
          />

          <Text style={styles.label}>Animal Type *</Text>
          <View style={styles.typeRow}>
            {(['Buffalo', 'Cow', 'Calf', 'Heifer'] as const).map((tp) => {
              const active = animalType === tp;
              return (
                <Pressable
                  key={tp}
                  onPress={() => setAnimalType(tp)}
                  style={[styles.typePill, active && styles.typePillActive]}
                >
                  <Text style={[styles.typeText, active && styles.typeTextActive]}>{tp}</Text>
                </Pressable>
              );
            })}
          </View>
          <TextInput
            testID="animal-type-input"
            value={animalType}
            onChangeText={setAnimalType}
            placeholder="Custom animal type"
            style={styles.input}
          />

          <Text style={styles.label}>Purchase Date (Optional YYYY-MM-DD)</Text>
          <TextInput
            testID="animal-purchase-date-input"
            value={purchaseDate}
            onChangeText={setPurchaseDate}
            placeholder="YYYY-MM-DD"
            style={styles.input}
          />

          <Text style={styles.label}>Notes</Text>
          <TextInput
            testID="animal-notes-input"
            value={notes}
            onChangeText={setNotes}
            placeholder="Breed, lactation or health notes"
            style={styles.input}
          />

          <Pressable
            testID="save-animal-btn"
            disabled={!isOnline || isBusy}
            onPress={handleSave}
            style={[styles.saveBtn, (!isOnline || isBusy) && styles.btnDisabled]}
          >
            {isBusy ? (
              <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
            ) : (
              <Text style={styles.saveBtnText}>
                {editingAnimal ? 'Save Animal Changes' : 'Save Animal'}
              </Text>
            )}
          </Pressable>
        </DairyCard>
      ) : null}

      {animalsQuery.isLoading && animals.length === 0 ? (
        <DairyCard style={styles.loadingCard}>
          <ActivityIndicator size="small" color={DAIRY_COLORS.primary700} />
          <Text style={styles.mutedText}>Loading animals...</Text>
        </DairyCard>
      ) : null}

      {!animalsQuery.isLoading && animals.length === 0 ? (
        <DairyCard>
          <Text style={styles.emptyText}>
            No animals registered yet. Optional: register animals to link feed or medicine expenses per animal.
          </Text>
        </DairyCard>
      ) : null}

      <View style={styles.listGap}>
        {animals.map((animal) => (
          <DairyCard key={animal.id} style={styles.animalCard}>
            <View style={styles.cardRow}>
              <View style={styles.flex}>
                <Text style={styles.animalTitle}>{animal.tagOrName}</Text>
                <Text style={styles.mutedText}>
                  {animal.animalType}
                  {animal.purchaseDate ? ` · Purchased ${formatIndianDate(animal.purchaseDate)}` : ''}
                </Text>
                {animal.notes ? <Text style={styles.notesText}>{animal.notes}</Text> : null}
              </View>
              <StatusBadge
                tone={animal.isActive ? 'success' : 'neutral'}
                label={animal.isActive ? 'ACTIVE' : 'INACTIVE'}
              />
            </View>

            {isOwner ? (
              <View style={styles.cardActions}>
                <Pressable
                  testID={`edit-animal-${animal.id}`}
                  onPress={() => {
                    setEditingAnimal(animal);
                    setTagOrName(animal.tagOrName);
                    setAnimalType(animal.animalType);
                    setPurchaseDate(animal.purchaseDate ?? '');
                    setNotes(animal.notes);
                    setFormError(null);
                    setShowForm(true);
                  }}
                  style={styles.smallBtn}
                >
                  <Text style={styles.smallBtnText}>Edit</Text>
                </Pressable>
                <Pressable
                  testID={`toggle-animal-${animal.id}`}
                  onPress={() => confirmToggleActive(animal)}
                  style={styles.smallBtn}
                >
                  <Text style={styles.smallBtnText}>
                    {animal.isActive ? 'Deactivate' : 'Activate'}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </DairyCard>
        ))}
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: DAIRY_SPACING.md,
  },
  countText: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
  },
  addBtn: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  addBtnText: {
    color: DAIRY_COLORS.white,
    fontSize: 13,
    fontWeight: '700',
  },
  formCard: {
    marginBottom: DAIRY_SPACING.md,
    gap: 8,
  },
  formTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
    marginTop: 4,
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
  typeRow: {
    flexDirection: 'row',
    gap: 6,
  },
  typePill: {
    flex: 1,
    minHeight: 34,
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    backgroundColor: DAIRY_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  typePillActive: {
    backgroundColor: DAIRY_COLORS.primary700,
    borderColor: DAIRY_COLORS.primary700,
  },
  typeText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.textSecondary,
  },
  typeTextActive: {
    color: DAIRY_COLORS.white,
  },
  saveBtn: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    marginTop: 8,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: {
    color: DAIRY_COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },
  errorText: {
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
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
  emptyText: {
    fontSize: 13,
    color: DAIRY_COLORS.textSecondary,
    textAlign: 'center',
  },
  listGap: {
    gap: DAIRY_SPACING.sm,
  },
  animalCard: {
    padding: DAIRY_SPACING.md,
    gap: 8,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  animalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: DAIRY_COLORS.text,
  },
  notesText: {
    fontSize: 12,
    color: DAIRY_COLORS.textMuted,
    marginTop: 2,
  },
  cardActions: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: DAIRY_COLORS.border,
  },
  smallBtn: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: DAIRY_RADIUS.sm,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    backgroundColor: DAIRY_COLORS.primary50,
    justifyContent: 'center',
  },
  smallBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
  btnDisabled: {
    opacity: 0.5,
  },
});
