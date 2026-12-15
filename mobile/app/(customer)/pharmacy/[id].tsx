import React from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Building2, ChevronRight, Clock, Phone, ShieldCheck } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { PharmacyReviewsSection } from '../../../src/features/customer/reviews/PharmacyReviewsSection';
import { classifyStockStatus } from '../../../src/features/customer/stock/stockStatus';
import { usePharmacyDetailQuery } from '../../../src/hooks/useCustomerQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function PharmacyDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detailQuery = usePharmacyDetailQuery(id);

  if (detailQuery.isLoading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.centerText}>Loading pharmacy inventory…</Text>
      </View>
    );
  }

  if (detailQuery.isError || !detailQuery.data?.pharmacy) {
    return (
      <View style={styles.errorBox}>
        <StatusBanner
          variant="error"
          message={extractApiErrorMessage(detailQuery.error, 'Pharmacy not found.')}
        />
        <PrimaryButton title="Retry" onPress={() => void detailQuery.refetch()} />
      </View>
    );
  }

  const { pharmacy, inventory, reviews } = detailQuery.data;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerCard}>
          <View style={styles.topRow}>
            <View style={styles.iconWrap}>
              <Building2 size={22} color={colors.primary} />
            </View>
            <View style={styles.titleWrap}>
              <Text style={styles.name}>
                {pharmacy.parent_org_name} — {pharmacy.branch_name}
              </Text>
              <Text style={styles.address}>
                {pharmacy.address}
                {pharmacy.city ? `, ${pharmacy.city}` : ''}
              </Text>
            </View>
          </View>

          <View style={styles.metaRows}>
            <View style={styles.metaItem}>
              <Clock size={14} color={colors.textMuted} />
              <Text style={styles.metaText}>{pharmacy.hours}</Text>
            </View>
            <View style={styles.metaItem}>
              <Phone size={14} color={colors.textMuted} />
              <Text style={styles.metaText}>{pharmacy.phone}</Text>
            </View>
            <View style={styles.metaItem}>
              <ShieldCheck size={14} color={colors.primary} />
              <Text style={styles.metaText}>
                Reliability {pharmacy.reliability_score}% · Rating {pharmacy.rating_avg} (
                {pharmacy.review_count})
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Available Stock ({inventory.length})</Text>
          {inventory.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>No medicines currently listed at this branch.</Text>
            </View>
          ) : (
            inventory.map((item) => {
              const status = classifyStockStatus(
                item.available_qty,
                item.confirmation_status,
                item.freshness
              );
              const badgeBg =
                status.tier === 'confirmed'
                  ? colors.successSoft
                  : status.tier === 'unavailable'
                  ? colors.errorSoft
                  : colors.warningSoft;
              const badgeFg =
                status.tier === 'confirmed'
                  ? colors.success
                  : status.tier === 'unavailable'
                  ? colors.error
                  : colors.warning;

              return (
                <Pressable
                  key={item.id}
                  onPress={() => router.push(`/(customer)/medicine/${item.medicine_id}`)}
                  style={({ pressed }) => [styles.itemCard, pressed && styles.pressed]}
                >
                  <View style={styles.itemTop}>
                    <View style={styles.itemTitleWrap}>
                      <Text style={styles.itemBrand}>{item.brand_name}</Text>
                      <Text style={styles.itemMeta}>
                        {item.molecule_name} · {item.strength} · {item.dosage_form}
                      </Text>
                    </View>
                    <Text style={styles.itemPrice}>${Number(item.price).toFixed(2)}</Text>
                  </View>

                  <View style={styles.itemFooter}>
                    <View style={[styles.statusPill, { backgroundColor: badgeBg }]}>
                      <Text style={[styles.statusText, { color: badgeFg }]}>{status.label}</Text>
                    </View>
                    <View style={styles.rightFooter}>
                      <Text style={styles.qtyText}>{item.available_qty} avail</Text>
                      <ChevronRight size={16} color={colors.textMuted} />
                    </View>
                  </View>
                </Pressable>
              );
            })
          )}
        </View>

        <PharmacyReviewsSection pharmacyId={pharmacy.id} reviews={reviews} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    padding: spacing.lg,
    gap: spacing.xl,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  centerText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  errorBox: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  iconWrap: {
    width: 44,
    height: 44,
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
    ...typography.h2,
    color: colors.text,
  },
  address: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metaRows: {
    gap: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingTop: spacing.md,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  section: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.text,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
  },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm + 2,
  },
  pressed: {
    opacity: 0.9,
  },
  itemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  itemTitleWrap: {
    flex: 1,
    gap: 2,
  },
  itemBrand: {
    ...typography.h3,
    color: colors.text,
  },
  itemMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  itemPrice: {
    ...typography.h3,
    color: colors.primaryDark,
  },
  itemFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  statusPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusText: {
    ...typography.caption,
    fontWeight: '600',
  },
  rightFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  qtyText: {
    ...typography.label,
    color: colors.text,
  },
});
