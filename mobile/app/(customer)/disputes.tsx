import React, { useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AlertTriangle } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { FormInput } from '../../src/components/FormInput';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import { useCreateDisputeMutation, useMyDisputesQuery } from '../../src/hooks/useCustomerQueries';
import { useAuth } from '../../src/store/auth.store';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

const DISPUTE_REASONS = [
  'Out of Stock at Counter',
  'Price Mismatch / Over-MRP',
  'Near-Expiry or Expired Batch',
  'Wrong Dosage / Pack Size Listed',
] as const;

export default function CustomerDisputesScreen() {
  const router = useRouter();
  const { status, user, setPendingAuthAction } = useAuth();
  const isAuthenticatedCustomer = status === 'authenticated' && user?.role === 'customer';
  const params = useLocalSearchParams<{ inventoryId?: string; medicineName?: string }>();
  const disputesQuery = useMyDisputesQuery();
  const createDisputeMutation = useCreateDisputeMutation();

  const [reason, setReason] = useState<string>(DISPUTE_REASONS[0]);
  const [details, setDetails] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleSignInForDispute = () => {
    setPendingAuthAction({
      type: 'dispute',
      params: {
        inventoryId: params.inventoryId,
        medicineName: params.medicineName,
      },
    });
    router.push('/(auth)/login');
  };

  if (!isAuthenticatedCustomer) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <ScrollView contentContainerStyle={styles.container}>
          <View style={styles.card}>
            <View style={styles.headerRow}>
              <AlertTriangle size={18} color={colors.warning} />
              <Text style={styles.title}>Sign In Required for Stock Disputes</Text>
            </View>
            <StatusBanner
              variant="info"
              message="Customer authentication is required to submit or track stock disputes."
            />
            <PrimaryButton title="Sign In to Continue" onPress={handleSignInForDispute} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const handleSubmit = async () => {
    setFormError(null);
    setSuccessMsg(null);
    if (!params.inventoryId) {
      setFormError('Open a medicine or reservation to select an inventory listing to dispute.');
      return;
    }
    if (reason.trim().length < 3) {
      setFormError('Select a valid dispute reason.');
      return;
    }

    try {
      await createDisputeMutation.mutateAsync({
        inventory_id: params.inventoryId,
        reason,
        details: details.trim(),
      });
      setDetails('');
      setSuccessMsg('Stock dispute submitted for review.');
    } catch (err) {
      setFormError(extractApiErrorMessage(err, 'Could not submit dispute.'));
    }
  };

  const disputes = disputesQuery.data ?? [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={disputesQuery.isRefetching}
            onRefresh={() => void disputesQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        {params.inventoryId ? (
          <View style={styles.card}>
            <View style={styles.headerRow}>
              <AlertTriangle size={18} color={colors.warning} />
              <Text style={styles.title}>
                Report Stock Issue{params.medicineName ? ` — ${params.medicineName}` : ''}
              </Text>
            </View>

            <Text style={styles.label}>Dispute Reason</Text>
            <View style={styles.reasonList}>
              {DISPUTE_REASONS.map((r) => {
                const active = reason === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setReason(r)}
                    style={[styles.reasonChip, active && styles.reasonChipActive]}
                  >
                    <Text style={[styles.reasonText, active && styles.reasonTextActive]}>
                      {r}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <FormInput
              label="Details (optional)"
              placeholder="Describe what happened at the counter..."
              value={details}
              onChangeText={setDetails}
              multiline
              numberOfLines={3}
              maxLength={500}
            />

            {formError ? <StatusBanner variant="error" message={formError} /> : null}
            {successMsg ? <StatusBanner variant="success" message={successMsg} /> : null}

            <PrimaryButton
              title="Submit Dispute"
              onPress={() => void handleSubmit()}
              loading={createDisputeMutation.isPending}
            />
          </View>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>My Submitted Disputes ({disputes.length})</Text>
          {disputesQuery.isLoading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : disputesQuery.isError ? (
            <StatusBanner
              variant="error"
              message={extractApiErrorMessage(disputesQuery.error, 'Could not load disputes.')}
            />
          ) : disputes.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>
                You have not submitted any stock disputes. You can report an issue from any
                medicine listing or reservation.
              </Text>
            </View>
          ) : (
            disputes.map((d) => (
              <View key={d.id} style={styles.disputeCard}>
                <View style={styles.disputeTop}>
                  <Text style={styles.disputeMed}>{d.brand_name || d.medicine_id}</Text>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusText}>{d.status.replace(/_/g, ' ')}</Text>
                  </View>
                </View>
                <Text style={styles.disputePhm}>
                  {d.parent_org_name} — {d.branch_name}
                </Text>
                <Text style={styles.disputeReason}>{d.reason}</Text>
                {d.details ? <Text style={styles.disputeDetails}>{d.details}</Text> : null}
                {d.pharmacy_response ? (
                  <View style={styles.responseBox}>
                    <Text style={styles.responseLabel}>Pharmacy Response</Text>
                    <Text style={styles.responseText}>{d.pharmacy_response}</Text>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </View>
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
    flex: 1,
  },
  label: {
    ...typography.label,
    color: colors.text,
  },
  reasonList: {
    gap: spacing.xs + 2,
  },
  reasonChip: {
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.raisedSurface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  reasonChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  reasonText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  reasonTextActive: {
    color: colors.primaryDark,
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
  disputeCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.xs + 2,
  },
  disputeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  disputeMed: {
    ...typography.h3,
    color: colors.text,
    flex: 1,
  },
  statusPill: {
    backgroundColor: colors.raisedSurface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  disputePhm: {
    ...typography.caption,
    color: colors.textMuted,
  },
  disputeReason: {
    ...typography.label,
    color: colors.text,
  },
  disputeDetails: {
    ...typography.body,
    color: colors.textSecondary,
  },
  responseBox: {
    marginTop: spacing.xs,
    backgroundColor: colors.primarySoft,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    gap: 2,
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
});
