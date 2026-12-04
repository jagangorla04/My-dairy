import { Ionicons } from '@expo/vector-icons';
import { zodResolver } from '@hookform/resolvers/zod';
import React, { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { ApiClientError } from '../../lib/api-client';
import { useNetworkStatus } from '../../lib/network';
import {
  DAIRY_COLORS,
  DAIRY_RADIUS,
  DAIRY_SPACING,
  TOUCH_TARGET_MIN_HEIGHT,
} from '../../theme/tokens';
import { StatusBadge } from '../ui/StatusBadge';

export const loginFormSchema = z.object({
  username: z.string().trim().min(1, 'Username is required').max(64, 'Username is too long'),
  password: z.string().min(1, 'Password is required').max(128, 'Password is too long'),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;

export function LoginScreenView({ onSignedIn }: { onSignedIn?: () => void }) {
  const { signIn, sessionExpiredNotice, clearSessionNotice } = useAuth();
  const { language, t, toggleLanguage } = useLanguage();
  const { isOnline } = useNetworkStatus();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<{
    message: string;
    isRateLimit: boolean;
  } | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      username: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    clearSessionNotice();
    try {
      await signIn({
        username: values.username.trim(),
        password: values.password,
      });
      onSignedIn?.();
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.isRateLimited) {
          setServerError({
            message:
              error.message ||
              'Too many failed login attempts. Please wait 15 minutes before trying again.',
            isRateLimit: true,
          });
          return;
        }
        setServerError({
          message: error.message,
          isRateLimit: false,
        });
        return;
      }

      setServerError({
        message: 'Unable to sign in right now. Please try again.',
        isRateLimit: false,
      });
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.langRow}>
            <Pressable
              testID="login-language-toggle"
              accessibilityRole="button"
              accessibilityLabel={`Switch language to ${t.switchLanguageTo}`}
              onPress={toggleLanguage}
              style={styles.langToggleBtn}
            >
              <Ionicons name="language-outline" size={16} color={DAIRY_COLORS.primary800} />
              <Text style={styles.langToggleText}>
                {language === 'en' ? 'తెలుగు / Telugu' : 'English / ఇంగ్లీష్'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.brandHeader}>
            <Image
              source={require('../../../assets/images/icon.png')}
              style={styles.logoImage}
              accessibilityLabel="Mana Dairy logo"
            />
            <Text style={styles.brandTitle}>{t.appTitle}</Text>
            <Text style={styles.brandSubtitle}>{t.dashboardSubtitle}</Text>
            <View style={styles.statusRow}>
              <StatusBadge
                tone={isOnline ? 'success' : 'warning'}
                label={isOnline ? 'Server Online' : 'No Internet'}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>{t.signInTitle}</Text>
            <Text style={styles.cardSubtitle}>{t.signInSubtitle}</Text>

            {sessionExpiredNotice ? (
              <View style={[styles.alertBox, styles.warningBox]} accessibilityRole="alert">
                <Ionicons name="time-outline" size={18} color={DAIRY_COLORS.warningText} />
                <Text style={styles.warningText}>{sessionExpiredNotice}</Text>
              </View>
            ) : null}

            {serverError ? (
              <View
                style={[
                  styles.alertBox,
                  serverError.isRateLimit ? styles.warningBox : styles.errorBox,
                ]}
                accessibilityRole="alert"
              >
                <Ionicons
                  name={serverError.isRateLimit ? 'shield-outline' : 'alert-circle-outline'}
                  size={18}
                  color={
                    serverError.isRateLimit ? DAIRY_COLORS.warningText : DAIRY_COLORS.dangerText
                  }
                />
                <Text
                  style={
                    serverError.isRateLimit ? styles.warningText : styles.errorText
                  }
                >
                  {serverError.message}
                </Text>
              </View>
            ) : null}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>{t.usernameLabel}</Text>
              <Controller
                control={control}
                name="username"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    testID="login-username-input"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    placeholder="Enter username"
                    placeholderTextColor={DAIRY_COLORS.textMuted}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="username"
                    returnKeyType="next"
                    editable={!isSubmitting}
                    style={[styles.input, errors.username ? styles.inputError : null]}
                  />
                )}
              />
              {errors.username ? (
                <Text style={styles.fieldError}>{errors.username.message}</Text>
              ) : null}
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>{t.passwordLabel}</Text>
              <View style={[styles.passwordWrapper, errors.password ? styles.inputError : null]}>
                <Controller
                  control={control}
                  name="password"
                  render={({ field: { onChange, onBlur, value } }) => (
                    <TextInput
                      testID="login-password-input"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      placeholder="Enter password"
                      placeholderTextColor={DAIRY_COLORS.textMuted}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      textContentType="password"
                      returnKeyType="done"
                      onSubmitEditing={() => {
                        void handleSubmit(onSubmit)();
                      }}
                      editable={!isSubmitting}
                      style={styles.passwordInput}
                    />
                  )}
                />
                <Pressable
                  testID="toggle-password-visibility"
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={styles.eyeButton}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={22}
                    color={DAIRY_COLORS.textSecondary}
                  />
                </Pressable>
              </View>
              {errors.password ? (
                <Text style={styles.fieldError}>{errors.password.message}</Text>
              ) : null}
            </View>

            <Pressable
              testID="login-submit-button"
              accessibilityRole="button"
              accessibilityLabel="Sign In"
              disabled={isSubmitting || !isOnline}
              onPress={() => {
                void handleSubmit(onSubmit)();
              }}
              style={({ pressed }) => [
                styles.submitButton,
                (isSubmitting || !isOnline) && styles.submitDisabled,
                pressed && !isSubmitting && isOnline ? styles.submitPressed : null,
              ]}
            >
              {isSubmitting ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color={DAIRY_COLORS.white} size="small" />
                  <Text style={styles.submitText}>{t.signingIn}</Text>
                </View>
              ) : (
                <Text style={styles.submitText}>
                  {isOnline ? t.signInButton : 'Connect to Internet to Sign In'}
                </Text>
              )}
            </Pressable>

            <Text style={styles.footerNote}>
              Public registration is disabled. Only the Dairy Owner can create or reset Manager accounts.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: DAIRY_COLORS.primary50,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: DAIRY_SPACING.lg,
    paddingVertical: DAIRY_SPACING.xxl,
  },
  langRow: {
    alignItems: 'flex-end',
    marginBottom: DAIRY_SPACING.md,
  },
  langToggleBtn: {
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    backgroundColor: DAIRY_COLORS.white,
  },
  langToggleText: {
    fontSize: 13,
    fontWeight: '700',
    color: DAIRY_COLORS.primary800,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: DAIRY_SPACING.xl,
  },
  logoImage: {
    width: 96,
    height: 96,
    borderRadius: 24,
    marginBottom: DAIRY_SPACING.md,
  },
  brandTitle: {
    fontSize: 28,
    fontWeight: '800',
    color: DAIRY_COLORS.primary900,
  },
  brandSubtitle: {
    fontSize: 14,
    color: DAIRY_COLORS.textSecondary,
    textAlign: 'center',
    marginTop: DAIRY_SPACING.xs,
  },
  statusRow: {
    marginTop: DAIRY_SPACING.md,
  },
  card: {
    backgroundColor: DAIRY_COLORS.surface,
    borderRadius: DAIRY_RADIUS.xl,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.primary200,
    padding: DAIRY_SPACING.xl,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: DAIRY_COLORS.text,
  },
  cardSubtitle: {
    fontSize: 14,
    color: DAIRY_COLORS.textSecondary,
    marginTop: 4,
    marginBottom: DAIRY_SPACING.lg,
  },
  alertBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: DAIRY_SPACING.sm,
    borderRadius: DAIRY_RADIUS.md,
    borderWidth: 1,
    padding: DAIRY_SPACING.md,
    marginBottom: DAIRY_SPACING.md,
  },
  errorBox: {
    backgroundColor: DAIRY_COLORS.dangerBg,
    borderColor: DAIRY_COLORS.dangerBorder,
  },
  warningBox: {
    backgroundColor: DAIRY_COLORS.warningBg,
    borderColor: DAIRY_COLORS.warningBorder,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
  },
  warningText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: DAIRY_COLORS.warningText,
  },
  fieldGroup: {
    marginBottom: DAIRY_SPACING.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: DAIRY_COLORS.text,
    marginBottom: 6,
  },
  input: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.borderStrong,
    borderRadius: DAIRY_RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 16,
    color: DAIRY_COLORS.text,
    backgroundColor: DAIRY_COLORS.white,
  },
  passwordWrapper: {
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: DAIRY_COLORS.borderStrong,
    borderRadius: DAIRY_RADIUS.md,
    backgroundColor: DAIRY_COLORS.white,
  },
  passwordInput: {
    flex: 1,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    paddingHorizontal: 14,
    fontSize: 16,
    color: DAIRY_COLORS.text,
  },
  eyeButton: {
    minWidth: TOUCH_TARGET_MIN_HEIGHT,
    minHeight: TOUCH_TARGET_MIN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputError: {
    borderColor: DAIRY_COLORS.dangerText,
  },
  fieldError: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '600',
    color: DAIRY_COLORS.dangerText,
  },
  submitButton: {
    minHeight: 52,
    backgroundColor: DAIRY_COLORS.primary700,
    borderRadius: DAIRY_RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: DAIRY_SPACING.sm,
    paddingHorizontal: DAIRY_SPACING.lg,
  },
  submitDisabled: {
    opacity: 0.6,
  },
  submitPressed: {
    backgroundColor: DAIRY_COLORS.primary800,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DAIRY_SPACING.sm,
  },
  submitText: {
    color: DAIRY_COLORS.white,
    fontSize: 16,
    fontWeight: '700',
  },
  footerNote: {
    marginTop: DAIRY_SPACING.lg,
    fontSize: 12,
    lineHeight: 17,
    color: DAIRY_COLORS.textMuted,
    textAlign: 'center',
  },
});
