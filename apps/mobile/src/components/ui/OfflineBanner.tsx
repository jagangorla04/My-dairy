import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DAIRY_COLORS, DAIRY_RADIUS, DAIRY_SPACING } from '../../theme/tokens';

export function OfflineBanner({ visible }: { visible: boolean }) {
  if (!visible) {
    return null;
  }

  return (
    <View style={styles.banner} accessibilityRole="alert">
      <Ionicons name="cloud-offline-outline" size={18} color={DAIRY_COLORS.warningText} />
      <Text style={styles.text}>
        Offline mode — showing cached read-only data. Saving deliveries and payments requires internet.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: DAIRY_SPACING.sm,
    backgroundColor: DAIRY_COLORS.warningBg,
    borderColor: DAIRY_COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: DAIRY_RADIUS.md,
    paddingHorizontal: DAIRY_SPACING.md,
    paddingVertical: DAIRY_SPACING.sm,
    marginBottom: DAIRY_SPACING.md,
  },
  text: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: DAIRY_COLORS.warningText,
  },
});
