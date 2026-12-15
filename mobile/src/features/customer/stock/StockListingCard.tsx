import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, Building2, CheckCircle2, ChevronRight, Clock, XCircle } from 'lucide-react-native';
import type { InventoryListing } from '../../../types/customer.types';
import { colors } from '../../../theme/colors';
import { radius, spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';
import { classifyStockStatus } from './stockStatus';

interface StockListingCardProps {
  listing: InventoryListing;
  onPressPharmacy: (pharmacyId: string) => void;
}

export function StockListingCard({ listing, onPressPharmacy }: StockListingCardProps) {
  const status = classifyStockStatus(
    listing.available_qty,
    listing.confirmation_status,
    listing.freshness
  );

  const badgeStyle =
    status.tier === 'confirmed'
      ? { bg: colors.successSoft, fg: colors.success, Icon: CheckCircle2 }
      : status.tier === 'stale' || status.tier === 'unconfirmed'
      ? { bg: colors.warningSoft, fg: colors.warning, Icon: AlertTriangle }
      : { bg: colors.errorSoft, fg: colors.error, Icon: XCircle };

  const StatusIcon = badgeStyle.Icon;

  return (
    <Pressable
      onPress={() => onPressPharmacy(listing.pharmacy_id)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`View ${listing.parent_org_name} ${listing.branch_name}`}
    >
      <View style={styles.headerRow}>
        <View style={styles.pharmacyWrap}>
          <View style={styles.nameRow}>
            <Building2 size={16} color={colors.primary} />
            <Text style={styles.orgName} numberOfLines={1}>
              {listing.parent_org_name} — {listing.branch_name}
            </Text>
          </View>
          <Text style={styles.address} numberOfLines={2}>
            {listing.address}
            {listing.neighborhood ? ` · ${listing.neighborhood}` : ''}
          </Text>
        </View>
        <View style={styles.priceWrap}>
          <Text style={styles.price}>${Number(listing.price).toFixed(2)}</Text>
          <Text style={styles.reliability}>Reliability {listing.reliability_score}%</Text>
        </View>
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.statusBadge, { backgroundColor: badgeStyle.bg }]}>
          <StatusIcon size={14} color={badgeStyle.fg} />
          <Text style={[styles.statusLabel, { color: badgeStyle.fg }]}>{status.label}</Text>
        </View>
        <Text style={styles.qtyText}>
          {listing.available_qty > 0 ? `${listing.available_qty} available` : '0 available'}
        </Text>
      </View>

      <View style={styles.footerRow}>
        <View style={styles.metaItem}>
          <Clock size={12} color={colors.textMuted} />
          <Text style={styles.metaText}>{status.freshnessText}</Text>
        </View>
        <View style={styles.viewLink}>
          <Text style={styles.viewLinkText}>Pharmacy details</Text>
          <ChevronRight size={14} color={colors.primary} />
        </View>
      </View>

      {status.tier !== 'confirmed' ? (
        <Text style={styles.cautionText}>{status.description}</Text>
      ) : null}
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
    gap: spacing.sm + 2,
  },
  pressed: {
    opacity: 0.9,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  pharmacyWrap: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  orgName: {
    ...typography.h3,
    color: colors.text,
    flex: 1,
  },
  address: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  priceWrap: {
    alignItems: 'flex-end',
  },
  price: {
    ...typography.h2,
    color: colors.primaryDark,
  },
  reliability: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  statusLabel: {
    ...typography.caption,
    fontWeight: '600',
  },
  qtyText: {
    ...typography.label,
    color: colors.text,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  metaText: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textMuted,
  },
  viewLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewLinkText: {
    ...typography.caption,
    color: colors.primary,
    fontWeight: '600',
  },
  cautionText: {
    ...typography.caption,
    fontSize: 12,
    color: colors.textSecondary,
    backgroundColor: colors.raisedSurface,
    padding: spacing.sm,
    borderRadius: radius.sm,
  },
});
