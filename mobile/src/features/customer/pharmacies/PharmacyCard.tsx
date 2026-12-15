import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Building2, ChevronRight, Clock, ShieldCheck } from 'lucide-react-native';
import type { PharmacySummary } from '../../../types/customer.types';
import { colors } from '../../../theme/colors';
import { radius, spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';

interface PharmacyCardProps {
  pharmacy: PharmacySummary;
  onPress: () => void;
}

export function PharmacyCard({ pharmacy, onPress }: PharmacyCardProps) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`View pharmacy ${pharmacy.parent_org_name} ${pharmacy.branch_name}`}
    >
      <View style={styles.topRow}>
        <View style={styles.iconWrap}>
          <Building2 size={18} color={colors.primary} />
        </View>
        <View style={styles.titleWrap}>
          <Text style={styles.name} numberOfLines={1}>
            {pharmacy.parent_org_name} — {pharmacy.branch_name}
          </Text>
          <Text style={styles.address} numberOfLines={2}>
            {pharmacy.address}
            {pharmacy.city ? `, ${pharmacy.city}` : ''}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </View>

      <View style={styles.metricsRow}>
        {typeof pharmacy.distance_km === 'number' ? (
          <View style={styles.metricPill}>
            <Text style={styles.metricText}>{pharmacy.distance_km.toFixed(1)} km</Text>
          </View>
        ) : null}
        <View style={styles.metricPill}>
          <ShieldCheck size={13} color={colors.primaryDark} />
          <Text style={styles.metricText}>Reliability {pharmacy.reliability_score}%</Text>
        </View>
        {typeof pharmacy.in_stock_skus === 'number' ? (
          <View style={styles.neutralPill}>
            <Text style={styles.neutralText}>
              {pharmacy.in_stock_skus}/{pharmacy.total_skus ?? pharmacy.in_stock_skus} SKUs in stock
            </Text>
          </View>
        ) : null}
        {pharmacy.is_24_7 ? (
          <View style={styles.openPill}>
            <Text style={styles.openText}>24/7</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.footerRow}>
        <Clock size={12} color={colors.textMuted} />
        <Text style={styles.hoursText} numberOfLines={1}>
          {pharmacy.hours}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  pressed: {
    opacity: 0.9,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  name: {
    ...typography.h3,
    color: colors.text,
  },
  address: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  metricPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  metricText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '600',
  },
  neutralPill: {
    backgroundColor: colors.raisedSurface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  neutralText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '500',
  },
  openPill: {
    backgroundColor: colors.successSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  openText: {
    ...typography.caption,
    color: colors.success,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  hoursText: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
  },
});
