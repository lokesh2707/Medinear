import React, { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  CheckCircle2,
  History,
  Layers,
  PackagePlus,
  QrCode,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { EmptyStateCard } from '../../../src/components/EmptyStateCard';
import { LoadingState } from '../../../src/components/LoadingState';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { BranchSelectorBar } from '../../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import {
  useBulkConfirmStockMutation,
  usePharmacyDashboardQuery,
  usePharmacyMovementsQuery,
} from '../../../src/hooks/usePharmacyQueries';
import { useAuth } from '../../../src/store/auth.store';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function PharmacyDashboardScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { selectedBranchId, activeBranch } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);
  const movementsQuery = usePharmacyMovementsQuery(selectedBranchId);
  const bulkConfirmMutation = useBulkConfirmStockMutation();

  const [bulkMessage, setBulkMessage] = useState<string | null>(null);
  const [bulkError, setBulkError] = useState<string | null>(null);

  if (!user || user.role !== 'pharmacy') {
    return null;
  }

  const data = dashboardQuery.data;
  const kpis = data?.kpis;
  const inventory = data?.inventory ?? [];
  const batches = data?.batches ?? [];

  const outOfStockCount = inventory.filter((i) => i.available_qty <= 0).length;
  const pendingConfirmCount = inventory.filter(
    (i) => i.confirmation_status !== 'confirmed'
  ).length;
  const quarantinedCount = batches.filter((b) => b.status === 'quarantined').length;
  const recentMovements = (movementsQuery.data ?? []).slice(0, 4);

  const handleBulkConfirm = async () => {
    if (!selectedBranchId || bulkConfirmMutation.isPending) return;
    setBulkMessage(null);
    setBulkError(null);
    try {
      const res = await bulkConfirmMutation.mutateAsync(selectedBranchId);
      setBulkMessage(
        `Bulk verified ${res.confirmedCount} SKU(s). Reliability: ${res.reliability_score}%`
      );
    } catch (err) {
      setBulkError(extractApiErrorMessage(err, 'Bulk confirmation failed.'));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching || movementsQuery.isRefetching}
            onRefresh={() => {
              void dashboardQuery.refetch();
              void movementsQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <BranchSelectorBar />

        {activeBranch?.verification_status === 'pending' ? (
          <StatusBanner
            variant="warning"
            message="This branch is pending Super Admin verification. You can prepare inventory, but customers only see verified branches."
          />
        ) : null}

        {dashboardQuery.isLoading ? (
          <LoadingState label="Loading branch dashboard…" />
        ) : dashboardQuery.isError ? (
          <View style={styles.errorWrap}>
            <StatusBanner
              variant="error"
              message={extractApiErrorMessage(
                dashboardQuery.error,
                'Could not load pharmacy dashboard.'
              )}
            />
            <PrimaryButton title="Retry" onPress={() => void dashboardQuery.refetch()} />
          </View>
        ) : !kpis ? (
          <EmptyStateCard
            title="No branch metrics yet"
            message="Select a verified branch or add inventory items to see branch KPIs."
            actionLabel="Refresh"
            onAction={() => void dashboardQuery.refetch()}
          />
        ) : (
          <>
            <View style={styles.kpiGrid}>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiValue}>{kpis.totalSkus}</Text>
                <Text style={styles.kpiLabel}>Total SKUs</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiValue}>{kpis.totalUnits - kpis.lockedUnits}</Text>
                <Text style={styles.kpiLabel}>Available Units</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={[styles.kpiValue, { color: colors.warning }]}>
                  {kpis.lowStockCount}
                </Text>
                <Text style={styles.kpiLabel}>Low Stock</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={[styles.kpiValue, { color: colors.error }]}>
                  {outOfStockCount}
                </Text>
                <Text style={styles.kpiLabel}>Out of Stock</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={[styles.kpiValue, { color: colors.warning }]}>
                  {pendingConfirmCount}
                </Text>
                <Text style={styles.kpiLabel}>Needs Confirm</Text>
              </View>
              <View style={styles.kpiCard}>
                <Text style={styles.kpiValue}>{quarantinedCount}</Text>
                <Text style={styles.kpiLabel}>Quarantined</Text>
              </View>
            </View>

            <View style={styles.actionsCard}>
              <Text style={styles.sectionTitle}>Quick Actions</Text>
              {bulkMessage ? <StatusBanner variant="success" message={bulkMessage} /> : null}
              {bulkError ? <StatusBanner variant="error" message={bulkError} /> : null}
              <PrimaryButton
                title="Bulk Confirm All Stock (StockProof)"
                onPress={() => void handleBulkConfirm()}
                loading={bulkConfirmMutation.isPending}
                disabled={!selectedBranchId || inventory.length === 0}
                icon={<ShieldCheck size={18} color={colors.white} />}
              />
              <View style={styles.actionRow}>
                <PrimaryButton
                  title="Scan QR"
                  variant="secondary"
                  onPress={() => router.push('/(pharmacy)/qr-scanner')}
                  icon={<QrCode size={16} color={colors.primaryDark} />}
                  style={styles.flexBtn}
                />
                <PrimaryButton
                  title="Add Inventory"
                  variant="outline"
                  onPress={() => router.push('/(pharmacy)/inventory/add')}
                  icon={<PackagePlus size={16} color={colors.text} />}
                  style={styles.flexBtn}
                />
              </View>
              <View style={styles.actionRow}>
                <PrimaryButton
                  title="Batches"
                  variant="outline"
                  onPress={() => router.push('/(pharmacy)/batches')}
                  icon={<Layers size={15} color={colors.text} />}
                  style={styles.flexBtn}
                />
                <PrimaryButton
                  title="Quarantine"
                  variant="outline"
                  onPress={() => router.push('/(pharmacy)/quarantine')}
                  icon={<ShieldAlert size={15} color={colors.text} />}
                  style={styles.flexBtn}
                />
              </View>
              <View style={styles.actionRow}>
                <PrimaryButton
                  title="Disputes"
                  variant="outline"
                  onPress={() => router.push('/(pharmacy)/disputes')}
                  icon={<AlertTriangle size={15} color={colors.text} />}
                  style={styles.flexBtn}
                />
                <PrimaryButton
                  title="Reports"
                  variant="outline"
                  onPress={() => router.push('/(pharmacy)/reports')}
                  icon={<BarChart3 size={15} color={colors.text} />}
                  style={styles.flexBtn}
                />
              </View>
              <View style={styles.actionRow}>
                <PrimaryButton
                  title="Movements"
                  variant="outline"
                  onPress={() => router.push('/(pharmacy)/movements')}
                  icon={<History size={15} color={colors.text} />}
                  style={styles.flexBtn}
                />
                <PrimaryButton
                  title="Notifications"
                  variant="outline"
                  onPress={() => router.push('/(pharmacy)/notifications')}
                  icon={<Bell size={15} color={colors.text} />}
                  style={styles.flexBtn}
                />
              </View>
              <PrimaryButton
                title="Submit New Category / Medicine"
                variant="secondary"
                onPress={() => router.push('/(pharmacy)/catalogue-requests')}
                icon={<PackagePlus size={16} color={colors.primaryDark} />}
              />
            </View>

            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <CheckCircle2 size={18} color={colors.primary} />
                <Text style={styles.sectionTitle}>Recent Stock Movements</Text>
              </View>
              {recentMovements.length === 0 ? (
                <Text style={styles.emptyText}>No stock movements recorded yet.</Text>
              ) : (
                recentMovements.map((m) => (
                  <View key={m.id} style={styles.moveRow}>
                    <View style={styles.moveTextWrap}>
                      <Text style={styles.moveLabel}>{m.label}</Text>
                      <Text style={styles.moveSub} numberOfLines={1}>
                        {m.medicine_name ? `${m.medicine_name} · ` : ''}
                        {m.notes || m.actor}
                      </Text>
                    </View>
                    {m.quantity !== null ? (
                      <Text style={styles.moveQty}>{m.quantity}</Text>
                    ) : null}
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
  centerBox: {
    paddingVertical: spacing.xxxl,
    alignItems: 'center',
    gap: spacing.md,
  },
  centerText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  errorWrap: {
    gap: spacing.md,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    width: '31.5%',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    gap: 2,
  },
  kpiValue: {
    ...typography.h2,
    color: colors.primaryDark,
  },
  kpiLabel: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
  actionsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h3,
    color: colors.text,
  },
  moveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    gap: spacing.md,
  },
  moveTextWrap: {
    flex: 1,
    gap: 2,
  },
  moveLabel: {
    ...typography.label,
    color: colors.text,
  },
  moveSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  moveQty: {
    ...typography.mono,
    fontWeight: '700',
    color: colors.primaryDark,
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
});
