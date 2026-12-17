import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pill, ShieldCheck } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { AlternativesSection } from '../../../src/features/customer/alternatives/AlternativesSection';
import { StockListingCard } from '../../../src/features/customer/stock/StockListingCard';
import { useMedicineDetailQuery } from '../../../src/hooks/useCustomerQueries';
import { useAuth } from '../../../src/store/auth.store';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function MedicineDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { status, user, setPendingAuthAction } = useAuth();
  const detailQuery = useMedicineDetailQuery(id);
  const isAuthenticatedCustomer = status === 'authenticated' && user?.role === 'customer';

  if (detailQuery.isLoading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.centerText}>Loading medicine details…</Text>
      </View>
    );
  }

  if (detailQuery.isError || !detailQuery.data?.medicine) {
    return (
      <View style={styles.errorBox}>
        <StatusBanner
          variant="error"
          message={extractApiErrorMessage(detailQuery.error, 'Medicine not found.')}
        />
        <PrimaryButton title="Retry" onPress={() => void detailQuery.refetch()} />
      </View>
    );
  }

  const { medicine, listings, alternatives } = detailQuery.data;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.iconWrap}>
              <Pill size={22} color={colors.primary} />
            </View>
            <View style={styles.titleWrap}>
              <Text style={styles.brandName}>{medicine.brand_name}</Text>
              <Text style={styles.molecule}>
                {medicine.molecule_name || 'Generic'} · {medicine.strength} ·{' '}
                {medicine.dosage_form}
              </Text>
            </View>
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
                {medicine.rx_required ? 'Rx Required' : 'OTC'}
              </Text>
            </View>
          </View>

          <View style={styles.metaGrid}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Category</Text>
              <Text style={styles.metaValue}>{medicine.category_name || '—'}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Manufacturer</Text>
              <Text style={styles.metaValue}>{medicine.manufacturer}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Pack Size</Text>
              <Text style={styles.metaValue}>{medicine.pack_size}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>MRP</Text>
              <Text style={styles.metaValue}>${Number(medicine.mrp).toFixed(2)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Barcode</Text>
              <Text style={[styles.metaValue, typography.mono]}>{medicine.barcode}</Text>
            </View>
          </View>

          {medicine.description ? (
            <Text style={styles.description}>{medicine.description}</Text>
          ) : null}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <ShieldCheck size={18} color={colors.primary} />
            <Text style={styles.sectionTitle}>
              Pharmacy StockProof Availability ({listings.length})
            </Text>
          </View>

          {listings.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                No verified pharmacies currently list this medicine.
              </Text>
            </View>
          ) : (
            listings.map((listing) => (
              <View key={listing.id} style={styles.listingGroup}>
                <StockListingCard
                  listing={listing}
                  onPressPharmacy={(pharmacyId) =>
                    router.push(`/(customer)/pharmacy/${pharmacyId}`)
                  }
                />
                {listing.available_qty > 0 ? (
                  <View style={styles.listingActions}>
                    <PrimaryButton
                      title="Reserve Stock"
                      onPress={() => {
                        const invId = listing.inventory_id ?? listing.id;
                        const phmName = `${listing.parent_org_name} — ${listing.branch_name}`;
                        if (!isAuthenticatedCustomer) {
                          setPendingAuthAction({
                            type: 'reserve',
                            params: {
                              inventoryId: invId,
                              medicineId: medicine.id,
                              medicineName: medicine.brand_name,
                              pharmacyName: phmName,
                              price: String(listing.price),
                              availableQty: String(listing.available_qty),
                            },
                          });
                          router.push('/(auth)/login');
                          return;
                        }
                        router.push(
                          `/(customer)/reserve?inventoryId=${encodeURIComponent(
                            invId
                          )}&medicineId=${encodeURIComponent(
                            medicine.id
                          )}&medicineName=${encodeURIComponent(
                            medicine.brand_name
                          )}&pharmacyName=${encodeURIComponent(phmName)}&price=${encodeURIComponent(
                            String(listing.price)
                          )}&availableQty=${encodeURIComponent(String(listing.available_qty))}`
                        );
                      }}
                      style={styles.reserveBtn}
                    />
                    <PrimaryButton
                      title="Report Issue"
                      variant="outline"
                      onPress={() => {
                        const invId = listing.inventory_id ?? listing.id;
                        if (!isAuthenticatedCustomer) {
                          setPendingAuthAction({
                            type: 'dispute',
                            params: {
                              inventoryId: invId,
                              medicineName: medicine.brand_name,
                            },
                          });
                          router.push('/(auth)/login');
                          return;
                        }
                        router.push(
                          `/(customer)/disputes?inventoryId=${encodeURIComponent(
                            invId
                          )}&medicineName=${encodeURIComponent(medicine.brand_name)}`
                        );
                      }}
                    />
                  </View>
                ) : null}
              </View>
            ))
          )}
        </View>

        <AlternativesSection
          alternatives={alternatives}
          onSelectAlternative={(altId) => router.push(`/(customer)/medicine/${altId}`)}
        />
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
  heroCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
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
  brandName: {
    ...typography.h2,
    color: colors.text,
  },
  molecule: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  rxBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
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
  metaGrid: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  metaLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  metaValue: {
    ...typography.label,
    color: colors.text,
    textAlign: 'right',
    flexShrink: 1,
  },
  description: {
    ...typography.body,
    color: colors.textSecondary,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingTop: spacing.md,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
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
  listingGroup: {
    gap: spacing.xs,
  },
  listingActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  reserveBtn: {
    flex: 1,
  },
});
