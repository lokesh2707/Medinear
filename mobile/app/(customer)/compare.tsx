import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CheckSquare, Scale, Square } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { StatusBanner } from '../../src/components/StatusBanner';
import { useCustomerLocation } from '../../src/features/customer/location/locationStore';
import { usePharmaciesQuery, usePharmacyCompareQuery } from '../../src/hooks/useCustomerQueries';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

export default function PharmacyCompareScreen() {
  const router = useRouter();
  const { location } = useCustomerLocation();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const pharmaciesQuery = usePharmaciesQuery({
    lat: location?.lat ?? null,
    lng: location?.lng ?? null,
  });

  const compareQuery = usePharmacyCompareQuery(
    selectedIds,
    [],
    location ? { lat: location.lat, lng: location.lng } : undefined
  );

  const toggleSelection = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 4) return prev;
      return [...prev, id];
    });
  };

  const pharmacies = pharmaciesQuery.data ?? [];
  const comparison = compareQuery.data ?? [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Scale size={18} color={colors.primary} />
            <Text style={styles.title}>Select 2–4 Pharmacies to Compare</Text>
          </View>

          {pharmaciesQuery.isLoading ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : pharmaciesQuery.isError ? (
            <StatusBanner
              variant="error"
              message={extractApiErrorMessage(pharmaciesQuery.error, 'Could not load pharmacies.')}
            />
          ) : pharmacies.length === 0 ? (
            <Text style={styles.emptyText}>No verified pharmacies available to compare.</Text>
          ) : (
            pharmacies.map((p) => {
              const checked = selectedIds.includes(p.id);
              return (
                <Pressable
                  key={p.id}
                  onPress={() => toggleSelection(p.id)}
                  style={[styles.selectRow, checked && styles.selectRowActive]}
                >
                  {checked ? (
                    <CheckSquare size={18} color={colors.primary} />
                  ) : (
                    <Square size={18} color={colors.textMuted} />
                  )}
                  <Text style={styles.selectLabel} numberOfLines={1}>
                    {p.parent_org_name} — {p.branch_name}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>

        {selectedIds.length >= 2 ? (
          <View style={styles.resultsWrap}>
            <Text style={styles.sectionTitle}>Comparison</Text>
            {compareQuery.isLoading ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : compareQuery.isError ? (
              <StatusBanner
                variant="error"
                message={extractApiErrorMessage(compareQuery.error, 'Comparison failed.')}
              />
            ) : comparison.length === 0 ? (
              <Text style={styles.emptyText}>Comparison data is unavailable.</Text>
            ) : (
              comparison.map((item) => (
                <Pressable
                  key={item.id}
                  onPress={() => router.push(`/(customer)/pharmacy/${item.id}`)}
                  style={styles.compareCard}
                >
                  <Text style={styles.compareName}>
                    {item.parent_org_name} — {item.branch_name}
                  </Text>
                  <View style={styles.metricRow}>
                    <Text style={styles.metricLabel}>Reliability</Text>
                    <Text style={styles.metricValue}>{item.reliability_score}%</Text>
                  </View>
                  <View style={styles.metricRow}>
                    <Text style={styles.metricLabel}>Avg Freshness</Text>
                    <Text style={styles.metricValue}>{item.avg_freshness_score}%</Text>
                  </View>
                  <View style={styles.metricRow}>
                    <Text style={styles.metricLabel}>Avg Discount vs MRP</Text>
                    <Text style={styles.metricValue}>{item.avg_discount_pct}%</Text>
                  </View>
                  <View style={styles.metricRow}>
                    <Text style={styles.metricLabel}>Listed SKUs</Text>
                    <Text style={styles.metricValue}>{item.sku_count}</Text>
                  </View>
                  {location && typeof item.distance_km === 'number' ? (
                    <View style={styles.metricRow}>
                      <Text style={styles.metricLabel}>Distance</Text>
                      <Text style={styles.metricValue}>{item.distance_km.toFixed(1)} km</Text>
                    </View>
                  ) : null}
                </Pressable>
              ))
            )}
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
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h3,
    color: colors.text,
  },
  selectRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  selectRowActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  selectLabel: {
    flex: 1,
    ...typography.body,
    color: colors.text,
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
  },
  resultsWrap: {
    gap: spacing.md,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.text,
  },
  compareCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.xs + 2,
  },
  compareName: {
    ...typography.h3,
    color: colors.text,
    marginBottom: spacing.xs,
  },
  metricRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 3,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  metricLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  metricValue: {
    ...typography.label,
    color: colors.text,
  },
});
