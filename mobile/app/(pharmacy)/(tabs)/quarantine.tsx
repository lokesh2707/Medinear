import React from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertOctagon } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { BranchSelectorBar } from '../../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import { usePharmacyDashboardQuery } from '../../../src/hooks/usePharmacyQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function PharmacyQuarantineScreen() {
  const { selectedBranchId } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);

  const quarantinedBatches = (dashboardQuery.data?.batches ?? []).filter(
    (b) => b.status === 'quarantined'
  );
  const disputedInventory = (dashboardQuery.data?.inventory ?? []).filter(
    (i) => i.confirmation_status === 'disputed' || i.incorrect_flag_count > 0
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void dashboardQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <BranchSelectorBar />

        <StatusBanner
          variant="info"
          message="Quarantined batches are automatically deducted from active shelf stock. Backend rules do not allow releasing a quarantined batch back into active stock."
        />

        {dashboardQuery.isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
        ) : dashboardQuery.isError ? (
          <View style={styles.errorBox}>
            <StatusBanner
              variant="error"
              message={extractApiErrorMessage(
                dashboardQuery.error,
                'Could not load quarantine data.'
              )}
            />
            <PrimaryButton title="Retry" onPress={() => void dashboardQuery.refetch()} />
          </View>
        ) : (
          <>
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                Quarantined Batches ({quarantinedBatches.length})
              </Text>
              {quarantinedBatches.length === 0 ? (
                <View style={styles.emptyCard}>
                  <AlertOctagon size={22} color={colors.textMuted} />
                  <Text style={styles.emptyText}>No quarantined batches for this branch.</Text>
                </View>
              ) : (
                quarantinedBatches.map((b) => (
                  <View key={b.id} style={styles.card}>
                    <View style={styles.topRow}>
                      <Text style={styles.brand}>{b.brand_name || b.medicine_id}</Text>
                      <View style={styles.qBadge}>
                        <Text style={styles.qBadgeText}>QUARANTINED</Text>
                      </View>
                    </View>
                    <Text style={styles.meta}>Batch: {b.batch_number}</Text>
                    <Text style={styles.meta}>
                      Qty: {b.quantity} · Expiry: {b.expiry_date}
                    </Text>
                  </View>
                ))
              )}
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionTitle}>
                Disputed / Flagged Inventory ({disputedInventory.length})
              </Text>
              {disputedInventory.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyText}>No disputed or flagged SKUs.</Text>
                </View>
              ) : (
                disputedInventory.map((inv) => (
                  <View key={inv.id} style={styles.card}>
                    <View style={styles.topRow}>
                      <Text style={styles.brand}>{inv.brand_name}</Text>
                      <View style={styles.flagBadge}>
                        <Text style={styles.flagBadgeText}>
                          {inv.incorrect_flag_count} flag(s)
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.meta}>
                      Status: {inv.confirmation_status} · Avail: {inv.available_qty}
                    </Text>
                  </View>
                ))
              )}
            </View>
          </>
        )}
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
    gap: spacing.lg,
  },
  loader: {
    marginVertical: spacing.xl,
  },
  errorBox: {
    gap: spacing.md,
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
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.xs,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  brand: {
    ...typography.h3,
    color: colors.text,
    flex: 1,
  },
  qBadge: {
    backgroundColor: colors.errorSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  qBadgeText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    color: colors.error,
  },
  flagBadge: {
    backgroundColor: colors.warningSoft,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  flagBadgeText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    color: colors.warning,
  },
  meta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
