import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { AppUpdateBanner } from '../../components/ui/AppUpdateBanner';
import { DairyCard } from '../../components/ui/DairyCard';
import { ScreenContainer } from '../../components/ui/ScreenContainer';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';

export default function MoreTabScreen() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const { language, t, toggleLanguage } = useLanguage();
  const [signingOut, setSigningOut] = useState(false);
  const isOwner = user?.role === 'owner';

  const handleConfirmSignOut = () => {
    Alert.alert(t.signOut, t.signOut, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.signOut,
        style: 'destructive',
        onPress: () => {
          setSigningOut(true);
          void signOut().finally(() => setSigningOut(false));
        },
      },
    ]);
  };

  return (
    <ScreenContainer>
      <DairyCard style={styles.profileCard}>
        <View style={styles.profileRow}>
          <View style={styles.avatarCircle}>
            <Ionicons name="person" size={24} color={DAIRY_COLORS.white} />
          </View>
          <View style={styles.profileText}>
            <Text style={styles.name}>{user?.fullName ?? 'Staff Member'}</Text>
            <Text style={styles.username}>@{user?.username ?? ''}</Text>
          </View>
          <StatusBadge
            tone={isOwner ? 'success' : 'neutral'}
            label={isOwner ? 'OWNER' : 'MANAGER'}
          />
        </View>
      </DairyCard>

      <Text style={styles.sectionTitle}>{t.appUpdates}</Text>
      <AppUpdateBanner showAlways />

      <Text style={styles.sectionTitle}>Language / భాష</Text>
      <Pressable
        testID="more-language-toggle"
        accessibilityRole="button"
        accessibilityLabel={`Switch language to ${t.switchLanguageTo}`}
        onPress={toggleLanguage}
      >
        <DairyCard style={styles.menuCard}>
          <View style={styles.menuRow}>
            <Ionicons name="language-outline" size={22} color={DAIRY_COLORS.primary700} />
            <View style={styles.menuTextCol}>
              <Text style={styles.menuTitle}>
                {language === 'en' ? 'English (Switch to తెలుగు)' : 'తెలుగు (Switch to English)'}
              </Text>
              <Text style={styles.menuSub}>
                {language === 'en'
                  ? 'Tap to view all screens in Telugu'
                  : 'అన్ని వివరాలను ఇంగ్లీషులోకి మార్చండి'}
              </Text>
            </View>
            <StatusBadge tone="success" label={language === 'en' ? 'EN → తెలుగు' : 'తెలుగు → EN'} />
          </View>
        </DairyCard>
      </Pressable>

      <Text style={[styles.sectionTitle, { marginTop: DAIRY_SPACING.md }]}>Operations &amp; Admin</Text>
      <View style={styles.menuList}>
        <Pressable onPress={() => router.push('/expenses')}>
          <DairyCard style={styles.menuCard}>
            <View style={styles.menuRow}>
              <Ionicons name="wallet-outline" size={22} color={DAIRY_COLORS.primary700} />
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t.headerExpenses}</Text>
                <Text style={styles.menuSub}>
                  Feed, Veterinary medicines, supplier dues &amp; dairy costs
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
            </View>
          </DairyCard>
        </Pressable>

        <Pressable onPress={() => router.push('/expenses/reports')}>
          <DairyCard style={styles.menuCard}>
            <View style={styles.menuRow}>
              <Ionicons name="analytics-outline" size={22} color={DAIRY_COLORS.primary700} />
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t.headerExpenseReports}</Text>
                <Text style={styles.menuSub}>
                  Operating surplus, supplier/animal reports &amp; Excel (.csv) export
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
            </View>
          </DairyCard>
        </Pressable>

        <Pressable onPress={() => router.push('/animals')}>
          <DairyCard style={styles.menuCard}>
            <View style={styles.menuRow}>
              <Ionicons name="paw-outline" size={22} color={DAIRY_COLORS.primary700} />
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t.headerAnimals}</Text>
                <Text style={styles.menuSub}>
                  Buffalo &amp; cow register for animal-wise feed &amp; medicine tracking
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
            </View>
          </DairyCard>
        </Pressable>

        <Pressable onPress={() => router.push('/billing')}>
          <DairyCard style={styles.menuCard}>
            <View style={styles.menuRow}>
              <Ionicons name="receipt-outline" size={22} color={DAIRY_COLORS.primary700} />
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t.headerBilling}</Text>
                <Text style={styles.menuSub}>
                  {isOwner
                    ? 'Generate, review & finalize monthly bills'
                    : 'View customer bills & advance balances'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
            </View>
          </DairyCard>
        </Pressable>

        <Pressable onPress={() => router.push('/reports')}>
          <DairyCard style={styles.menuCard}>
            <View style={styles.menuRow}>
              <Ionicons name="bar-chart-outline" size={22} color={DAIRY_COLORS.primary700} />
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t.headerReports}</Text>
                <Text style={styles.menuSub}>
                  Daily, Morning/Evening, Missed, Outstanding &amp; Monthly ₹ reports
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
            </View>
          </DairyCard>
        </Pressable>

        <Pressable onPress={() => router.push('/settings')}>
          <DairyCard style={styles.menuCard}>
            <View style={styles.menuRow}>
              <Ionicons name="settings-outline" size={22} color={DAIRY_COLORS.primary700} />
              <View style={styles.menuTextCol}>
                <Text style={styles.menuTitle}>{t.headerSettings}</Text>
                <Text style={styles.menuSub}>
                  {isOwner
                    ? 'Dairy rates, Manager accounts, Active devices & Audit logs'
                    : 'Dairy info, Active devices & Password change'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={DAIRY_COLORS.textMuted} />
            </View>
          </DairyCard>
        </Pressable>
      </View>

      <Pressable
        testID="logout-button"
        accessibilityRole="button"
        accessibilityLabel="Sign Out"
        disabled={signingOut}
        onPress={handleConfirmSignOut}
        style={({ pressed }) => [
          styles.logoutButton,
          pressed && styles.logoutPressed,
          signingOut && styles.logoutDisabled,
        ]}
      >
        <Ionicons name="log-out-outline" size={20} color={DAIRY_COLORS.dangerText} />
        <Text style={styles.logoutText}>
          {signingOut ? 'Signing Out...' : t.signOut}
        </Text>
      </Pressable>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  profileCard: {
    marginBottom: DAIRY_SPACING.lg,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DAIRY_SPACING.md,
  },
  avatarCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: DAIRY_COLORS.primary700,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileText: {
    flex: 1,
  },
  name: {
    fontSize: 17,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  username: {
    fontSize: 13,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
    marginBottom: DAIRY_SPACING.sm,
  },
  menuList: {
    gap: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.xl,
  },
  menuCard: {
    paddingVertical: DAIRY_SPACING.md,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DAIRY_SPACING.md,
  },
  menuTextCol: {
    flex: 1,
  },
  menuTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  menuSub: {
    fontSize: 12,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 2,
  },
  logoutButton: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT + 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: DAIRY_SPACING.sm,
    backgroundColor: DAIRY_COLORS.dangerBg,
    borderColor: DAIRY_COLORS.dangerBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
  },
  logoutPressed: {
    opacity: 0.8,
  },
  logoutDisabled: {
    opacity: 0.6,
  },
  logoutText: {
    fontSize: 15,
    fontWeight: '700',
    color: DAIRY_COLORS.dangerText,
  },
});
