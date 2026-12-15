import React from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { History } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { BranchSelectorBar } from '../../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import { usePharmacyMovementsQuery } from '../../../src/hooks/usePharmacyQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function PharmacyMovementsScreen() {
  const { selectedBranchId, activeBranch } = usePharmacyBranch();
  const movementsQuery = usePharmacyMovementsQuery(selectedBranchId);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.topWrap}>
        <BranchSelectorBar />
      </View>

      {movementsQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : movementsQuery.isError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(
              movementsQuery.error,
              'Could not load stock movements.'
            )}
          />
          <PrimaryButton title="Retry" onPress={() => void movementsQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={movementsQuery.data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={movementsQuery.isRefetching}
          onRefresh={() => void movementsQuery.refetch()}
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={styles.topRow}>
                <Text style={styles.label}>{item.label}</Text>
                {item.quantity !== null ? (
                  <Text style={styles.qty}>Qty {item.quantity}</Text>
                ) : null}
              </View>
              {item.medicine_name ? (
                <Text style={styles.medName}>{item.medicine_name}</Text>
              ) : null}
              {item.notes ? <Text style={styles.notes}>{item.notes}</Text> : null}
              <View style={styles.footerRow}>
                <Text style={styles.meta}>
                  {activeBranch?.branch_name} · {item.actor}
                </Text>
                <Text style={styles.meta}>
                  {new Date(item.created_at).toLocaleString()}
                </Text>
              </View>
            </View>
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <History size={28} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No stock movements recorded</Text>
              <Text style={styles.emptyCopy}>
                Stock confirmations, adjustments, batch quarantines, and fulfilled pickups appear
                here.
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
    gap: spacing.xs + 2,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  label: {
    ...typography.h3,
    color: colors.text,
    flex: 1,
  },
  qty: {
    ...typography.mono,
    fontWeight: '700',
    color: colors.primaryDark,
  },
  medName: {
    ...typography.label,
    color: colors.primary,
  },
  notes: {
    ...typography.body,
    color: colors.textSecondary,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  meta: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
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
