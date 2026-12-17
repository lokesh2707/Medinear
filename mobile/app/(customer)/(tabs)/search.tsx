import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScanBarcode, Search, X } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { useCustomerLocation } from '../../../src/features/customer/location/locationStore';
import { MedicineCard } from '../../../src/features/customer/medicines/MedicineCard';
import { useMedicinesQuery, useOverviewQuery } from '../../../src/hooks/useCustomerQueries';
import { useDebounce } from '../../../src/hooks/useDebounce';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

type SortOption = 'top' | 'lowest_price' | 'highest_price' | 'nearest' | 'most_available';

export default function MedicineSearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ q?: string; category?: string }>();
  const { location } = useCustomerLocation();

  const [queryText, setQueryText] = useState(params.q ?? '');
  const [selectedCategory, setSelectedCategory] = useState<string>(params.category ?? 'all');
  const [rxFilter, setRxFilter] = useState<'' | 'rx' | 'otc'>('');
  const [sortBy, setSortBy] = useState<SortOption>('top');

  const debouncedQuery = useDebounce(queryText, 350);

  const overviewQuery = useOverviewQuery();
  const medicinesQuery = useMedicinesQuery({
    q: debouncedQuery,
    category: selectedCategory,
    rx: rxFilter,
    lat: location?.lat ?? null,
    lng: location?.lng ?? null,
  });

  const sortedMedicines = useMemo(() => {
    const items = [...(medicinesQuery.data ?? [])];
    if (sortBy === 'lowest_price') {
      return items.sort((a, b) => (a.lowest_price ?? a.mrp) - (b.lowest_price ?? b.mrp));
    }
    if (sortBy === 'highest_price') {
      return items.sort((a, b) => (b.lowest_price ?? b.mrp) - (a.lowest_price ?? a.mrp));
    }
    if (sortBy === 'nearest') {
      return items.sort(
        (a, b) => (a.nearest_km ?? Number.POSITIVE_INFINITY) - (b.nearest_km ?? Number.POSITIVE_INFINITY)
      );
    }
    if (sortBy === 'most_available') {
      return items.sort((a, b) => b.total_available_units - a.total_available_units);
    }
    return items.sort((a, b) => (b.smart_score ?? 0) - (a.smart_score ?? 0));
  }, [medicinesQuery.data, sortBy]);

  const categories = overviewQuery.data?.categories ?? [];

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.controlsWrap}>
        <View style={styles.searchBar}>
          <Search size={18} color={colors.textMuted} />
          <TextInput
            value={queryText}
            onChangeText={setQueryText}
            placeholder="Search brand, generic, strength, barcode..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            returnKeyType="search"
            style={styles.searchInput}
          />
          {queryText.length > 0 ? (
            <Pressable
              onPress={() => setQueryText('')}
              hitSlop={8}
              accessibilityLabel="Clear search"
            >
              <X size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => router.push('/(customer)/barcode')}
            hitSlop={8}
            accessibilityLabel="Scan barcode"
            style={styles.scanIconBtn}
          >
            <ScanBarcode size={18} color={colors.primary} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          <Pressable
            onPress={() => setSelectedCategory('all')}
            style={[styles.chip, selectedCategory === 'all' && styles.chipActive]}
          >
            <Text style={[styles.chipText, selectedCategory === 'all' && styles.chipTextActive]}>
              All Categories
            </Text>
          </Pressable>
          {categories.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setSelectedCategory(cat.id)}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{cat.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {(
            [
              { key: '', label: 'All Types' },
              { key: 'otc', label: 'OTC' },
              { key: 'rx', label: 'Rx Required' },
            ] as const
          ).map((item) => {
            const active = rxFilter === item.key;
            return (
              <Pressable
                key={item.key || 'all'}
                onPress={() => setRxFilter(item.key)}
                style={[styles.chipSmall, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}

          {(
            [
              { key: 'top', label: 'Top Recommended' },
              { key: 'lowest_price', label: 'Price: Low to High' },
              { key: 'highest_price', label: 'Price: High to Low' },
              { key: 'nearest', label: 'Nearest' },
              { key: 'most_available', label: 'Most Stock' },
            ] as const
          ).map((item) => {
            const active = sortBy === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setSortBy(item.key)}
                style={[styles.chipSmall, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{item.label}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {medicinesQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.centerText}>Searching medicines…</Text>
        </View>
      ) : medicinesQuery.isError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(medicinesQuery.error, 'Failed to load medicines.')}
          />
          <PrimaryButton title="Retry" onPress={() => void medicinesQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={sortedMedicines}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          refreshing={medicinesQuery.isRefetching}
          onRefresh={() => void medicinesQuery.refetch()}
          renderItem={({ item, index }) => (
            <MedicineCard
              medicine={item}
              isTopPick={sortBy === 'top' && index < 3 && item.pharmacies_in_stock > 0}
              onPress={() => router.push(`/(customer)/medicine/${item.id}`)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No matching medicines</Text>
              <Text style={styles.emptyCopy}>
                Try a different brand name, generic molecule, or clear your category filters.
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
  controlsWrap: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    gap: spacing.sm,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
  },
  scanIconBtn: {
    paddingLeft: spacing.xs,
  },
  filterRow: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.raisedSurface,
  },
  chipSmall: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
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
  listContent: {
    padding: spacing.lg,
    flexGrow: 1,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  centerText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  errorBox: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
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
