import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { DAIRY_COLORS, DAIRY_RADIUS, DAIRY_SPACING } from '../../theme/tokens';

export function DairyCard({
  children,
  style,
  testID,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  testID?: string;
}) {
  return (
    <View testID={testID} style={[styles.card, style]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: DAIRY_COLORS.surface,
    borderRadius: DAIRY_RADIUS.lg,
    borderWidth: 1,
    borderColor: DAIRY_COLORS.border,
    padding: DAIRY_SPACING.lg,
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 1,
  },
});
