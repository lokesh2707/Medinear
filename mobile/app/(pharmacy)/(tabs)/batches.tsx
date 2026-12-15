import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Layers, Plus, ShieldAlert } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { BranchSelectorBar } from '../../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import {
  usePharmacyDashboardQuery,
  useQuarantineBatchMutation,
} from '../../../src/hooks/usePharmacyQueries';
import type { BatchRecord } from '../../../src/types/pharmacy.types';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function PharmacyBatchesScreen() {
  const router = useRouter();
  const { selectedBranchId } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);
  const quarantineMutation = useQuarantineBatchMutation();

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [quarantiningId, setQuarantiningId] = useState<string | null>(null);

  const batches = (dashboardQuery.data?.batches ?? []).filter(
    (b) => b.status !== 'quarantined'
  );

  const confirmQuarantine = (batch: BatchRecord) => {
    Alert.alert(
      'Quarantine Batch',
      `Quarantine batch ${batch.batch_number} (${batch.brand_name || batch.medicine_id})? Active units will be deducted from shelf stock and cannot be unquarantined from mobile.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Quarantine',
          style: 'destructive',
          onPress: () => {
            setErrorMsg(null);
            setQuarantiningId(batch.id);
            void quarantineMutation
              .mutateAsync(batch.id)
              .catch((err) =>
                setErrorMsg(extractApiErrorMessage(err, 'Failed to quarantine batch.'))
              )
              .finally(() => setQuarantiningId(null));
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.topWrap}>
        <BranchSelectorBar />
        <PrimaryButton
          title="Add New Batch"
          onPress={() => router.push('/(pharmacy)/batches/add')}
          icon={<Plus size={18} color={colors.white} />}
        />
        {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}
      </View>

      {dashboardQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : dashboardQuery.isError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(dashboardQuery.error, 'Could not load batches.')}
          />
          <PrimaryButton title="Retry" onPress={() => void dashboardQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={batches}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={dashboardQuery.isRefetching}
          onRefresh={() => void dashboardQuery.refetch()}
          renderItem={({ item }) => {
            const isExpired = item.expiry_status === 'expired';
            const isCritical = item.expiry_status === 'critical';
            const isWarning = item.expiry_status === 'warning';
            const badgeBg = isExpired
              ? colors.errorSoft
              : isCritical || isWarning
              ? colors.warningSoft
              : colors.successSoft;
            const badgeFg = isExpired
              ? colors.error
              : isCritical || isWarning
              ? colors.warning
              : colors.success;

            return (
              <View style={styles.card}>
                <View style={styles.topRow}>
                  <View style={styles.titleWrap}>
                    <Text style={styles.brand}>{item.brand_name || item.medicine_id}</Text>
                    <Text style={styles.batchNo}>Batch: {item.batch_number}</Text>
                  </View>
                  <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                    <Text style={[styles.badgeText, { color: badgeFg }]}>
                      {item.expiry_status.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={styles.metaGrid}>
                  <Text style={styles.metaText}>Qty: {item.quantity}</Text>
                  <Text style={styles.metaText}>Mfg: {item.manufacture_date}</Text>
                  <Text style={styles.metaText}>
                    Exp: {item.expiry_date} ({item.days_to_expiry}d)
                  </Text>
                </View>

                <PrimaryButton
                  title="Quarantine Batch"
                  variant="outline"
                  loading={quarantiningId === item.id}
                  disabled={quarantiningId !== null}
                  onPress={() => confirmQuarantine(item)}
                  icon={<ShieldAlert size={16} color={colors.error} />}
                />
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Layers size={28} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No active batches</Text>
              <Text style={styles.emptyCopy}>
                Add a batch to track manufacture and expiry dates for this branch.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  topWrap: {
    backgroundColor: colors.surface,
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    gap: spacing.md,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  listContent: {
    padding: spacing.lg,
    flexGrow: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  brand: {
    ...typography.h3,
    color: colors.text,
  },
  batchNo: {
    ...typography.mono,
    color: colors.textSecondary,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  badgeText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  metaText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.text,
  },
  emptyCopy: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
