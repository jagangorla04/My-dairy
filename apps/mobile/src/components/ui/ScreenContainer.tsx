import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNetworkStatus } from '../../lib/network';
import { DAIRY_COLORS, DAIRY_SPACING } from '../../theme/tokens';
import { OfflineBanner } from './OfflineBanner';

interface ScreenContainerProps {
  children: React.ReactNode;
  scrollable?: boolean;
  refreshControl?: ScrollViewProps['refreshControl'];
  hideOfflineBanner?: boolean;
}

export function ScreenContainer({
  children,
  scrollable = true,
  refreshControl,
  hideOfflineBanner = false,
}: ScreenContainerProps) {
  const { isOnline } = useNetworkStatus();

  const content = (
    <View style={styles.inner}>
      {!hideOfflineBanner ? <OfflineBanner visible={!isOnline} /> : null}
      {children}
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {scrollable ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
            refreshControl={refreshControl}
          >
            {content}
          </ScrollView>
        ) : (
          content
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: DAIRY_COLORS.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingBottom: DAIRY_SPACING.xxl,
  },
  inner: {
    flex: 1,
    paddingHorizontal: DAIRY_SPACING.lg,
    paddingTop: DAIRY_SPACING.md,
  },
});
