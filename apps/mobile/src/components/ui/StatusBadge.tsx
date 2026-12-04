import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { DAIRY_COLORS, DAIRY_RADIUS } from '../../theme/tokens';

export type BadgeTone = 'success' | 'warning' | 'danger' | 'neutral';

const TONE_MAP: Record<BadgeTone, { bg: string; border: string; text: string }> = {
  success: {
    bg: DAIRY_COLORS.successBg,
    border: DAIRY_COLORS.successBorder,
    text: DAIRY_COLORS.successText,
  },
  warning: {
    bg: DAIRY_COLORS.warningBg,
    border: DAIRY_COLORS.warningBorder,
    text: DAIRY_COLORS.warningText,
  },
  danger: {
    bg: DAIRY_COLORS.dangerBg,
    border: DAIRY_COLORS.dangerBorder,
    text: DAIRY_COLORS.dangerText,
  },
  neutral: {
    bg: DAIRY_COLORS.surfaceMuted,
    border: DAIRY_COLORS.border,
    text: DAIRY_COLORS.textSecondary,
  },
};

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: BadgeTone }) {
  const palette = TONE_MAP[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Text style={[styles.label, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    borderRadius: DAIRY_RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
});
