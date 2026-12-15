import React, { useMemo, useState } from 'react';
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
import { AlertTriangle } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { FormInput } from '../../src/components/FormInput';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import { BranchSelectorBar } from '../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../src/features/pharmacy/branch/branchStore';
import {
  usePharmacyDashboardQuery,
  useRespondDisputeMutation,
} from '../../src/hooks/usePharmacyQueries';
import type { PharmacyDisputeStatus } from '../../src/types/pharmacy.types';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

type DisputeFilter = 'all' | PharmacyDisputeStatus;

export default function PharmacyDisputesScreen() {
  const { selectedBranchId } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);
  const respondMutation = useRespondDisputeMutation();

  const [statusFilter, setStatusFilter] = useState<DisputeFilter>('all');
  const [activeDisputeId, setActiveDisputeId] = useState<string | null>(null);
  const [responseText, setResponseText] = useState('');
  const [correctedQtyText, setCorrectedQtyText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const disputes = dashboardQuery.data?.disputes ?? [];

  const filtered = useMemo(() => {
    if (statusFilter === 'all') return disputes;
    return disputes.filter((d) => d.status === statusFilter);
  }, [disputes, statusFilter]);

  const handleRespond = async (disputeId: string) => {
    if (respondMutation.isPending) return;
    setFormError(null);
    setFormSuccess(null);

    if (responseText.trim().length < 4) {
      setFormError('Please provide a clear resolution response (at least 4 characters).');
      return;
    }

    let correctedQty: number | null = null;
    if (correctedQtyText.trim() !== '') {
      const n = Number(correctedQtyText);
      if (!Number.isInteger(n) || n < 0) {
        setFormError('Corrected shelf quantity must be a non-negative whole number.');
        return;
      }
      correctedQty = n;
    }

    try {
      await respondMutation.mutateAsync({
        disputeId,
        response: responseText.trim(),
        corrected_qty: correctedQty,
      });
      setActiveDisputeId(null);
      setResponseText('');
      setCorrectedQtyText('');
      setFormSuccess('Dispute response submitted.');
    } catch (err) {
      setFormError(extractApiErrorMessage(err, 'Could not submit dispute response.'));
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
            onRefresh={() => void dashboardQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <BranchSelectorBar />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'open', label: 'Open' },
              { key: 'pharmacy_responded', label: 'Responded' },
              { key: 'upheld', label: 'Upheld' },
              { key: 'dismissed', label: 'Dismissed' },
            ] as const
          ).map((f) => (
            <Pressable
              key={f.key}
              onPress={() => setStatusFilter(f.key)}
              style={[styles.chip, statusFilter === f.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, statusFilter === f.key && styles.chipTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {formSuccess ? <StatusBanner variant="success" message={formSuccess} /> : null}

        {dashboardQuery.isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
        ) : dashboardQuery.isError ? (
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(dashboardQuery.error, 'Could not load disputes.')}
          />
        ) : filtered.length === 0 ? (
          <View style={styles.emptyCard}>
            <AlertTriangle size={24} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No disputes match</Text>
            <Text style={styles.emptyText}>
              Customer stock disputes for this branch will appear here.
            </Text>
          </View>
        ) : (
          filtered.map((d) => {
            const isEditing = activeDisputeId === d.id;
            return (
              <View key={d.id} style={styles.card}>
                <View style={styles.topRow}>
                  <Text style={styles.medName}>{d.brand_name || d.medicine_id}</Text>
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{d.status.replace(/_/g, ' ')}</Text>
                  </View>
                </View>

                <Text style={styles.meta}>
                  Customer: {d.customer_name || 'Customer'} ·{' '}
                  {new Date(d.created_at).toLocaleDateString()}
                </Text>
                <Text style={styles.reason}>{d.reason}</Text>
                {d.details ? <Text style={styles.details}>{d.details}</Text> : null}

                {d.pharmacy_response ? (
                  <View style={styles.responseBox}>
                    <Text style={styles.responseLabel}>Pharmacy Response</Text>
                    <Text style={styles.responseText}>{d.pharmacy_response}</Text>
                  </View>
                ) : null}

                {d.status === 'open' ? (
                  isEditing ? (
                    <View style={styles.formWrap}>
                      <FormInput
                        label="Resolution Response"
                        required
                        placeholder="Explain shelf recount or stock status..."
                        value={responseText}
                        onChangeText={setResponseText}
                        multiline
                        numberOfLines={3}
                      />
                      <FormInput
                        label="Corrected Shelf Quantity (optional)"
                        keyboardType="number-pad"
                        placeholder="Leave blank if unchanged"
                        value={correctedQtyText}
                        onChangeText={setCorrectedQtyText}
                      />
                      {formError ? <StatusBanner variant="error" message={formError} /> : null}
                      <View style={styles.btnRow}>
                        <PrimaryButton
                          title="Submit Response"
                          onPress={() => void handleRespond(d.id)}
                          loading={respondMutation.isPending}
                          style={styles.flexBtn}
                        />
                        <PrimaryButton
                          title="Cancel"
                          variant="outline"
                          onPress={() => {
                            setActiveDisputeId(null);
                            setFormError(null);
                          }}
                        />
                      </View>
                    </View>
                  ) : (
                    <PrimaryButton
                      title="Respond to Dispute"
                      variant="secondary"
                      onPress={() => {
                        setActiveDisputeId(d.id);
                        setResponseText('');
                        setCorrectedQtyText('');
                        setFormError(null);
                      }}
                    />
                  )
                ) : null}
              </View>
            );
          })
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
    gap: spacing.md,
  },
  chipRow: {
    gap: spacing.xs + 2,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.raisedSurface,
  },
  chipActive: {
    backgroundColor: colors.primary,
  },
  chipText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.white,
  },
  loader: {
    marginVertical: spacing.xl,
  },
  emptyCard: {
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
    gap: spacing.xs + 2,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  medName: {
    ...typography.h3,
    color: colors.text,
    flex: 1,
  },
  badge: {
    backgroundColor: colors.raisedSurface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  badgeText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
    textTransform: 'capitalize',
  },
  meta: {
    ...typography.caption,
    color: colors.textMuted,
  },
  reason: {
    ...typography.label,
    color: colors.text,
  },
  details: {
    ...typography.body,
    color: colors.textSecondary,
  },
  responseBox: {
    backgroundColor: colors.primarySoft,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    gap: 2,
    marginTop: spacing.xs,
  },
  responseLabel: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  responseText: {
    ...typography.caption,
    color: colors.text,
  },
  formWrap: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  btnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
});
