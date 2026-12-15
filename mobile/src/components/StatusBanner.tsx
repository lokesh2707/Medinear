import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { colors } from '../theme/colors';
import { radius, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';

type BannerVariant = 'error' | 'success' | 'warning' | 'info';

export function StatusBanner({
  variant,
  message,
}: {
  variant: BannerVariant;
  message: string;
}) {
  const bg =
    variant === 'error'
      ? colors.errorSoft
      : variant === 'success'
      ? colors.successSoft
      : variant === 'warning'
      ? colors.warningSoft
      : colors.primarySoft;

  const fg =
    variant === 'error'
      ? colors.error
      : variant === 'success'
      ? colors.success
      : variant === 'warning'
      ? colors.warning
      : colors.primaryDark;

  const Icon =
    variant === 'success' ? CheckCircle2 : variant === 'info' ? Info : AlertCircle;

  return (
    <View style={[styles.container, { backgroundColor: bg, borderColor: fg }]}>
      <Icon size={18} color={fg} style={styles.icon} />
      <Text style={[styles.text, { color: fg }]}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  icon: {
    marginTop: 2,
  },
  text: {
    flex: 1,
    ...typography.caption,
    fontWeight: '500',
    lineHeight: 18,
  },
});
