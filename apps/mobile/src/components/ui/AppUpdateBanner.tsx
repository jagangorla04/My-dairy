import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppUpdate } from '../../context/AppUpdateContext';
import { useLanguage } from '../../context/LanguageContext';
import { DAIRY_COLORS, DAIRY_RADIUS, DAIRY_SPACING } from '../../theme/tokens';
import { DairyCard } from './DairyCard';

export function AppUpdateBanner({ showAlways = false }: { showAlways?: boolean }) {
  const { t } = useLanguage();
  const {
    status,
    currentVersion,
    latestVersion,
    errorMessage,
    checkForUpdates,
    applyUpdate,
  } = useAppUpdate();

  const hasUpdate = status === 'ota-available' || status === 'apk-available' || status === 'downloading';

  if (!hasUpdate && !showAlways) {
    return null;
  }

  return (
    <DairyCard
      style={
        hasUpdate
          ? { ...styles.card, ...styles.updateReadyCard }
          : styles.card
      }
    >
      <View style={styles.topRow}>
        <Ionicons
          name={hasUpdate ? 'cloud-download-outline' : 'checkmark-circle-outline'}
          size={22}
          color={DAIRY_COLORS.primary800}
        />
        <View style={styles.textCol}>
          <Text style={styles.title}>
            {hasUpdate ? t.updateAvailableTitle : t.appUpdates}
          </Text>
          <Text style={styles.subtitle}>
            {hasUpdate
              ? `${t.updateAvailableDesc}${latestVersion ? ` (v${latestVersion})` : ''}`
              : status === 'up-to-date'
                ? `${t.appUpToDate} (v${currentVersion})`
                : status === 'error' && errorMessage
                  ? errorMessage
                  : `${t.currentVersionLabel}: v${currentVersion}`}
          </Text>
        </View>
      </View>

      <View style={styles.actionsRow}>
        {hasUpdate ? (
          <Pressable
            testID="apply-app-update-btn"
            accessibilityRole="button"
            disabled={status === 'downloading'}
            onPress={() => void applyUpdate()}
            style={styles.updateNowBtn}
          >
            {status === 'downloading' ? (
              <ActivityIndicator size="small" color={DAIRY_COLORS.white} />
            ) : (
              <Ionicons name="refresh-outline" size={16} color={DAIRY_COLORS.white} />
            )}
            <Text style={styles.updateNowText}>
              {status === 'downloading' ? t.updatingApp : t.updateNow}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            testID="check-app-update-btn"
            accessibilityRole="button"
            disabled={status === 'checking'}
            onPress={() => void checkForUpdates(true)}
            style={styles.checkBtn}
          >
            {status === 'checking' ? (
              <ActivityIndicator size="small" color={DAIRY_COLORS.primary800} />
            ) : (
              <Ionicons name="sync-outline" size={16} color={DAIRY_COLORS.primary800} />
            )}
            <Text style={styles.checkBtnText}>
              {status === 'checking' ? t.checkingUpdates : t.checkForUpdates}
            </Text>
          </Pressable>
        )}
      </View>
    </DairyCard>
  );
}

const styles = StyleSheet.create({
  card: {
    marginBottom: DAIRY_SPACING.md,
    padding: DAIRY_SPACING.md,
    gap: DAIRY_SPACING.sm,
  },
  updateReadyCard: {
    backgroundColor: DAIRY_COLORS.primary50,
    borderColor: DAIRY_COLORS.primary600,
    borderWidth: 1.5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: DAIRY_SPACING.sm,
  },
  textCol: {
    flex: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
  },
  subtitle: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  updateNowBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.primary700,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  updateNowText: {
    fontSize: 13,
    fontWeight: '800',
    color: DAIRY_COLORS.white,
  },
  checkBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    backgroundColor: DAIRY_COLORS.white,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  checkBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: DAIRY_COLORS.primary900,
  },
});
