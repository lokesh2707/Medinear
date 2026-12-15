import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'error';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
}

const TONE_STYLES: Record<BadgeTone, { bg: string; text: string }> = {
  neutral: { bg: colors.raisedSurface, text: colors.textSecondary },
  primary: { bg: colors.primarySoft, text: colors.primaryDark },
  success: { bg: colors.successSoft, text: '#15803D' },
  warning: { bg: colors.warningSoft, text: '#B45309' },
  error: { bg: colors.errorSoft, text: '#B91C1C' },
};

export function StatusBadge({ label, tone = 'neutral' }: StatusBadgeProps) {
  const palette = TONE_STYLES[tone];
  return (
    <View style={[styles.badge, { backgroundColor: palette.bg }]}>
      <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    alignSelf: 'flex-start',
  },
  text: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
  },
});
