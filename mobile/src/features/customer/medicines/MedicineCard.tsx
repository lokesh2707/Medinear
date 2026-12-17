import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Pill, ShieldCheck } from 'lucide-react-native';
import type { MedicineSummary } from '../../../types/customer.types';
import { colors } from '../../../theme/colors';
import { radius, spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';

interface MedicineCardProps {
  medicine: MedicineSummary;
  onPress: () => void;
  isTopPick?: boolean;
}

export function MedicineCard({ medicine, onPress, isTopPick = false }: MedicineCardProps) {
  const inStock = medicine.pharmacies_in_stock > 0;

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`View details for ${medicine.brand_name}`}
    >
      <View style={styles.topRow}>
        <View style={styles.iconWrap}>
          <Pill size={18} color={colors.primary} />
        </View>
        <View style={styles.titleWrap}>
          <View style={styles.nameRow}>
            <Text style={styles.brandName} numberOfLines={1}>
              {medicine.brand_name}
            </Text>
            {isTopPick ? (
              <View style={styles.topPickBadge}>
                <Text style={styles.topPickText}>Top Pick</Text>
              </View>
            ) : null}
            <View
              style={[
                styles.rxBadge,
                medicine.rx_required ? styles.rxRequired : styles.otcBadge,
              ]}
            >
              <Text
                style={[
                  styles.rxText,
                  medicine.rx_required ? styles.rxRequiredText : styles.otcText,
                ]}
              >
                {medicine.rx_required ? 'Rx' : 'OTC'}
              </Text>
            </View>
          </View>
          <Text style={styles.molecule} numberOfLines={1}>
            {medicine.molecule_name} · {medicine.strength} · {medicine.dosage_form}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.textMuted} />
      </View>

      <View style={styles.metaRow}>
        <View style={styles.priceCol}>
          {medicine.lowest_price !== null ? (
            <View style={styles.priceLine}>
              <Text style={styles.price}>${medicine.lowest_price.toFixed(2)}</Text>
              {medicine.savings_vs_mrp > 0 ? (
                <Text style={styles.mrp}>MRP ${medicine.mrp.toFixed(2)}</Text>
              ) : null}
            </View>
          ) : (
            <Text style={styles.mrpOnly}>MRP ${medicine.mrp.toFixed(2)}</Text>
          )}
          <Text style={styles.manufacturer} numberOfLines={1}>
            {medicine.manufacturer}
          </Text>
        </View>

        <View style={styles.stockCol}>
          <View style={[styles.stockPill, inStock ? styles.inStockPill : styles.outStockPill]}>
            <Text style={[styles.stockText, inStock ? styles.inStockText : styles.outStockText]}>
              {inStock
                ? `${medicine.pharmacies_in_stock} ${
                    medicine.pharmacies_in_stock === 1 ? 'pharmacy' : 'pharmacies'
                  }`
                : 'Out of stock'}
            </Text>
          </View>
          {medicine.fresh_verified_count > 0 ? (
            <View style={styles.freshRow}>
              <ShieldCheck size={12} color={colors.primary} />
              <Text style={styles.freshText}>
                {medicine.fresh_verified_count} fresh StockProof
              </Text>
            </View>
          ) : null}
        </View>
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
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brandName: {
    ...typography.h3,
    color: colors.text,
    flexShrink: 1,
  },
  rxBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  rxRequired: {
    backgroundColor: colors.warningSoft,
  },
  otcBadge: {
    backgroundColor: colors.raisedSurface,
  },
  rxText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
  },
  rxRequiredText: {
    color: colors.warning,
  },
  otcText: {
    color: colors.textSecondary,
  },
  topPickBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
  },
  topPickText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  molecule: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    gap: spacing.md,
  },
  priceCol: {
    flex: 1,
    gap: 2,
  },
  priceLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: spacing.sm,
  },
  price: {
    ...typography.h3,
    color: colors.primaryDark,
  },
  mrp: {
    ...typography.caption,
    color: colors.textMuted,
    textDecorationLine: 'line-through',
  },
  mrpOnly: {
    ...typography.bodyMedium,
    color: colors.textSecondary,
  },
  manufacturer: {
    ...typography.caption,
    color: colors.textMuted,
  },
  stockCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  stockPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  inStockPill: {
    backgroundColor: colors.successSoft,
  },
  outStockPill: {
    backgroundColor: colors.errorSoft,
  },
  stockText: {
    ...typography.caption,
    fontWeight: '600',
  },
  inStockText: {
    color: colors.success,
  },
  outStockText: {
    color: colors.error,
  },
  freshRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  freshText: {
    ...typography.caption,
    fontSize: 11,
    color: colors.primaryDark,
    fontWeight: '500',
  },
});
