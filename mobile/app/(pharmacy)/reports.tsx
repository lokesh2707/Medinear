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
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { BarChart3, Download } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import { BranchSelectorBar } from '../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../src/features/pharmacy/branch/branchStore';
import {
  useExportReportMutation,
  usePharmacyDashboardQuery,
} from '../../src/hooks/usePharmacyQueries';
import type { ReportExportFormat, ReportExportType } from '../../src/services/pharmacy.service';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

export default function PharmacyReportsScreen() {
  const { selectedBranchId, activeBranch } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);
  const exportMutation = useExportReportMutation();

  const [reportType, setReportType] = useState<ReportExportType>('inventory');
  const [format, setFormat] = useState<ReportExportFormat>('csv');
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

  const data = dashboardQuery.data;
  const kpis = data?.kpis;
  const analytics = data?.analytics;

  const handleExport = async () => {
    if (!selectedBranchId || exportMutation.isPending) return;
    setExportError(null);
    setExportSuccess(null);

    try {
      const content = await exportMutation.mutateAsync({
        branchId: selectedBranchId,
        type: reportType,
        format,
      });

      const filename = `medinear-${reportType}-${selectedBranchId}.${format}`;
      const file = new File(Paths.cache, filename);
      file.write(content);

      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(file.uri, {
          mimeType: format === 'csv' ? 'text/csv' : 'application/json',
          dialogTitle: `Export ${filename}`,
        });
      }
      setExportSuccess(`Exported ${filename}`);
    } catch (err) {
      setExportError(extractApiErrorMessage(err, 'Could not export report.'));
    }
  };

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

        {dashboardQuery.isLoading ? (
          <ActivityIndicator size="large" color={colors.primary} style={styles.loader} />
        ) : dashboardQuery.isError ? (
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(dashboardQuery.error, 'Could not load reports.')}
          />
        ) : !kpis ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No report metrics available for this branch.</Text>
          </View>
        ) : (
          <>
            <View style={styles.card}>
              <View style={styles.headerRow}>
                <BarChart3 size={18} color={colors.primary} />
                <Text style={styles.title}>
                  Branch Summary — {activeBranch?.branch_name}
                </Text>
              </View>
              <View style={styles.metricRow}>
                <Text style={styles.metricLbl}>Inventory Value</Text>
                <Text style={styles.metricVal}>${Number(kpis.inventoryValue).toFixed(2)}</Text>
              </View>
              <View style={styles.metricRow}>
                <Text style={styles.metricLbl}>Fulfilled Revenue</Text>
                <Text style={styles.metricVal}>${Number(kpis.fulfilledRevenue).toFixed(2)}</Text>
              </View>
              <View style={styles.metricRow}>
                <Text style={styles.metricLbl}>Fresh StockProof</Text>
                <Text style={styles.metricVal}>{kpis.freshCompliancePct}%</Text>
              </View>
              <View style={styles.metricRow}>
                <Text style={styles.metricLbl}>Low-Stock SKUs</Text>
                <Text style={styles.metricVal}>{kpis.lowStockCount}</Text>
              </View>
              <View style={styles.metricRow}>
                <Text style={styles.metricLbl}>Expiry Alerts</Text>
                <Text style={styles.metricVal}>{kpis.expiryAlertCount}</Text>
              </View>
            </View>

            {analytics?.categoryValuation && analytics.categoryValuation.length > 0 ? (
              <View style={styles.card}>
                <Text style={styles.title}>Category Valuation</Text>
                {analytics.categoryValuation.map((c) => (
                  <View key={c.category} style={styles.metricRow}>
                    <Text style={styles.metricLbl}>
                      {c.category} ({c.units} units)
                    </Text>
                    <Text style={styles.metricVal}>${Number(c.value).toFixed(2)}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.card}>
              <Text style={styles.title}>Export Report</Text>
              <Text style={styles.note}>
                Backend supports CSV and JSON exports. PDF export is not supported.
              </Text>

              <Text style={styles.label}>Report Type</Text>
              <View style={styles.chipRow}>
                {(['inventory', 'reservations', 'expiry'] as const).map((t) => (
                  <Pressable
                    key={t}
                    onPress={() => setReportType(t)}
                    style={[styles.chip, reportType === t && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, reportType === t && styles.chipTextActive]}>
                      {t}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={styles.label}>Format</Text>
              <View style={styles.chipRow}>
                {(['csv', 'json'] as const).map((f) => (
                  <Pressable
                    key={f}
                    onPress={() => setFormat(f)}
                    style={[styles.chip, format === f && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, format === f && styles.chipTextActive]}>
                      {f.toUpperCase()}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {exportError ? <StatusBanner variant="error" message={exportError} /> : null}
              {exportSuccess ? <StatusBanner variant="success" message={exportSuccess} /> : null}

              <PrimaryButton
                title="Download & Share Report"
                onPress={() => void handleExport()}
                loading={exportMutation.isPending}
                disabled={!selectedBranchId}
                icon={<Download size={17} color={colors.white} />}
              />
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
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm + 2,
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
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  metricLbl: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  metricVal: {
    ...typography.label,
    color: colors.text,
  },
  note: {
    ...typography.caption,
    color: colors.textMuted,
  },
  label: {
    ...typography.label,
    color: colors.text,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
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
    textTransform: 'capitalize',
  },
  chipTextActive: {
    color: colors.white,
  },
});
