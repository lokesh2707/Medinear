import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ArrowLeftRight, Building2, Check, Plus } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { FormInput } from '../../../src/components/FormInput';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { BranchSelectorBar } from '../../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import {
  usePharmacyDashboardQuery,
  usePharmacyMovementsQuery,
  useTransferStockMutation,
} from '../../../src/hooks/usePharmacyQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function PharmacyBranchesScreen() {
  const router = useRouter();
  const { branches, selectedBranchId, activeBranch } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);
  const movementsQuery = usePharmacyMovementsQuery(selectedBranchId);
  const transferMutation = useTransferStockMutation();

  const destinationBranches = useMemo(
    () => branches.filter((b) => b.id !== selectedBranchId),
    [branches, selectedBranchId]
  );

  const [toBranchId, setToBranchId] = useState<string>('');
  const [selectedMedicineId, setSelectedMedicineId] = useState<string>('');
  const [qtyText, setQtyText] = useState('');
  const [transferError, setTransferError] = useState<string | null>(null);
  const [transferSuccess, setTransferSuccess] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const transferableItems = useMemo(
    () => (dashboardQuery.data?.inventory ?? []).filter((i) => i.available_qty > 0),
    [dashboardQuery.data?.inventory]
  );

  const selectedSku = transferableItems.find((i) => i.medicine_id === selectedMedicineId);

  const transferHistory = useMemo(
    () =>
      (movementsQuery.data ?? []).filter((m) =>
        /MULTI_BRANCH_TRANSFER|TRANSFER/i.test(m.label)
      ),
    [movementsQuery.data]
  );

  const handleTransfer = async () => {
    if (submittingRef.current || transferMutation.isPending) return;
    setTransferError(null);
    setTransferSuccess(null);

    const effectiveTo =
      destinationBranches.find((b) => b.id === toBranchId)?.id ??
      destinationBranches[0]?.id ??
      '';

    if (!selectedBranchId || !effectiveTo || selectedBranchId === effectiveTo) {
      setTransferError('Select two distinct authorized branches.');
      return;
    }
    if (!selectedMedicineId || !selectedSku) {
      setTransferError('Select an in-stock medicine to transfer.');
      return;
    }
    const qty = Number(qtyText);
    if (!Number.isInteger(qty) || qty < 1 || qty > 500) {
      setTransferError('Transfer quantity must be a whole number between 1 and 500.');
      return;
    }
    if (qty > selectedSku.available_qty) {
      setTransferError(
        `Only ${selectedSku.available_qty} unlocked unit(s) available in ${activeBranch?.branch_name}.`
      );
      return;
    }

    submittingRef.current = true;
    try {
      await transferMutation.mutateAsync({
        from_branch_id: selectedBranchId,
        to_branch_id: effectiveTo,
        medicine_id: selectedMedicineId,
        quantity: qty,
      });
      setQtyText('');
      setTransferSuccess(`Transferred ${qty}x ${selectedSku.brand_name}.`);
    } catch (err) {
      setTransferError(extractApiErrorMessage(err, 'Stock transfer failed.'));
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => {
              void dashboardQuery.refetch();
              void movementsQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <BranchSelectorBar />

        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Building2 size={18} color={colors.primary} />
            <Text style={styles.title}>Authorized Branches ({branches.length})</Text>
          </View>

          {branches.map((b) => (
            <View key={b.id} style={styles.branchCard}>
              <View style={styles.branchTop}>
                <Text style={styles.branchName}>
                  {b.parent_org_name} — {b.branch_name}
                </Text>
                <Text style={styles.statusText}>{b.verification_status.toUpperCase()}</Text>
              </View>
              <Text style={styles.meta}>
                {b.address}, {b.city} · {b.hours}
              </Text>
              <Text style={styles.meta}>
                License: {b.license_number} · Reliability: {b.reliability_score}%
              </Text>
            </View>
          ))}

          <PrimaryButton
            title="Add New Branch"
            variant="secondary"
            onPress={() => router.push('/(pharmacy)/branches/add')}
            icon={<Plus size={17} color={colors.primaryDark} />}
          />
        </View>

        <View style={styles.card}>
          <View style={styles.headerRow}>
            <ArrowLeftRight size={18} color={colors.primary} />
            <Text style={styles.title}>Inter-Branch Stock Transfer</Text>
          </View>

          {destinationBranches.length === 0 ? (
            <Text style={styles.emptyText}>
              You need at least 2 branches to transfer inventory between branches.
            </Text>
          ) : dashboardQuery.isLoading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <>
              <Text style={styles.label}>
                Source Branch: {activeBranch?.branch_name ?? '—'}
              </Text>

              <Text style={styles.label}>Destination Branch *</Text>
              <View style={styles.listWrap}>
                {destinationBranches.map((b) => {
                  const effectiveTo = toBranchId || destinationBranches[0]?.id;
                  const active = effectiveTo === b.id;
                  return (
                    <Pressable
                      key={b.id}
                      onPress={() => setToBranchId(b.id)}
                      style={[styles.selectRow, active && styles.selectRowActive]}
                    >
                      <Text style={styles.selectText}>{b.branch_name}</Text>
                      {active ? <Check size={16} color={colors.primaryDark} /> : null}
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>Medicine from Source Branch *</Text>
              {transferableItems.length === 0 ? (
                <Text style={styles.emptyText}>No unlocked inventory available to transfer.</Text>
              ) : (
                <View style={styles.listWrap}>
                  {transferableItems.slice(0, 10).map((item) => {
                    const active = selectedMedicineId === item.medicine_id;
                    return (
                      <Pressable
                        key={item.id}
                        onPress={() => setSelectedMedicineId(item.medicine_id)}
                        style={[styles.selectRow, active && styles.selectRowActive]}
                      >
                        <Text style={styles.selectText}>
                          {item.brand_name} ({item.available_qty} avail)
                        </Text>
                        {active ? <Check size={16} color={colors.primaryDark} /> : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}

              <FormInput
                label="Transfer Quantity (1–500)"
                required
                keyboardType="number-pad"
                placeholder="e.g. 5"
                value={qtyText}
                onChangeText={setQtyText}
              />

              {transferError ? <StatusBanner variant="error" message={transferError} /> : null}
              {transferSuccess ? (
                <StatusBanner variant="success" message={transferSuccess} />
              ) : null}

              <PrimaryButton
                title="Transfer Stock"
                onPress={() => void handleTransfer()}
                loading={transferMutation.isPending}
                disabled={transferableItems.length === 0}
              />
            </>
          )}
        </View>

        {transferHistory.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.title}>Recent Transfer Movements</Text>
            {transferHistory.map((m) => (
              <View key={m.id} style={styles.historyRow}>
                <Text style={styles.historyNotes}>{m.notes}</Text>
                <Text style={styles.historyTime}>
                  {new Date(m.created_at).toLocaleString()}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h3,
    color: colors.text,
  },
  branchCard: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: 2,
  },
  branchTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  branchName: {
    ...typography.label,
    color: colors.text,
    flex: 1,
  },
  statusText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  meta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  label: {
    ...typography.label,
    color: colors.text,
  },
  listWrap: {
    gap: spacing.xs,
  },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  selectRowActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  selectText: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '600',
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
  },
  historyRow: {
    paddingVertical: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    gap: 2,
  },
  historyNotes: {
    ...typography.caption,
    color: colors.text,
  },
  historyTime: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
  },
});
