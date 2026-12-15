import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { MapPin, Scale, Search, X } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import {
  isValidCoordinatePair,
  useCustomerLocation,
} from '../../../src/features/customer/location/locationStore';
import { OsmLeafletMap } from '../../../src/features/customer/maps/OsmLeafletMap';
import { PharmacyCard } from '../../../src/features/customer/pharmacies/PharmacyCard';
import { usePharmaciesQuery } from '../../../src/hooks/useCustomerQueries';
import { useDebounce } from '../../../src/hooks/useDebounce';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function NearbyPharmaciesScreen() {
  const router = useRouter();
  const { location, radiusKm, locating, setRadiusKm, requestGpsLocation } = useCustomerLocation();
  const [queryText, setQueryText] = useState('');
  const [showMap, setShowMap] = useState(true);
  const debouncedQuery = useDebounce(queryText, 350);

  const pharmaciesQuery = usePharmaciesQuery({
    q: debouncedQuery,
    lat: location?.lat ?? null,
    lng: location?.lng ?? null,
    radius: location ? radiusKm : null,
  });

  const markers = useMemo(() => {
    return (pharmaciesQuery.data ?? [])
      .filter((p) => isValidCoordinatePair(p.lat, p.lng))
      .map((p) => ({
        id: p.id,
        name: `${p.parent_org_name} — ${p.branch_name}`,
        lat: p.lat as number,
        lng: p.lng as number,
        reliability_score: p.reliability_score,
        in_stock_skus: p.in_stock_skus,
      }));
  }, [pharmaciesQuery.data]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.controlsWrap}>
        <View style={styles.locationRow}>
          <Pressable
            onPress={() => router.push('/(customer)/location')}
            style={styles.locBtn}
          >
            <MapPin size={15} color={colors.primary} />
            <Text style={styles.locText} numberOfLines={1}>
              {location ? location.label : 'Set location (GPS or address)'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => router.push('/(customer)/compare')}
            style={styles.compareBtn}
          >
            <Scale size={15} color={colors.primaryDark} />
            <Text style={styles.compareText}>Compare</Text>
          </Pressable>
        </View>

        <View style={styles.searchBar}>
          <Search size={18} color={colors.textMuted} />
          <TextInput
            value={queryText}
            onChangeText={setQueryText}
            placeholder="Filter by pharmacy, area, city, or PIN..."
            placeholderTextColor={colors.textMuted}
            autoCapitalize="none"
            style={styles.searchInput}
          />
          {queryText.length > 0 ? (
            <Pressable onPress={() => setQueryText('')} hitSlop={8}>
              <X size={18} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.radiusRow}>
          {location ? (
            <View style={styles.radiusChips}>
              {[5, 10, 25, 50].map((r) => (
                <Pressable
                  key={r}
                  onPress={() => setRadiusKm(r)}
                  style={[styles.chip, radiusKm === r && styles.chipActive]}
                >
                  <Text style={[styles.chipText, radiusKm === r && styles.chipTextActive]}>
                    {r} km
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : (
            <Text style={styles.noLocNote}>Showing all verified pharmacies (no location set)</Text>
          )}
          <Pressable onPress={() => setShowMap((v) => !v)} hitSlop={6}>
            <Text style={styles.toggleMapText}>{showMap ? 'Hide Map' : 'Show Map'}</Text>
          </Pressable>
        </View>
      </View>

      {pharmaciesQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.centerText}>Loading pharmacies…</Text>
        </View>
      ) : pharmaciesQuery.isError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(pharmaciesQuery.error, 'Could not load pharmacies.')}
          />
          <PrimaryButton title="Retry" onPress={() => void pharmaciesQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={pharmaciesQuery.data ?? []}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={pharmaciesQuery.isRefetching}
          onRefresh={() => void pharmaciesQuery.refetch()}
          ListHeaderComponent={
            showMap ? (
              <View style={styles.mapWrap}>
                <OsmLeafletMap
                  center={
                    location
                      ? { lat: location.lat, lng: location.lng }
                      : markers[0]
                      ? { lat: markers[0].lat, lng: markers[0].lng }
                      : null
                  }
                  pharmacies={markers}
                  height={240}
                  locating={locating}
                  onRequestCurrentLocation={() => void requestGpsLocation()}
                  onSelectPharmacy={(id) => router.push(`/(customer)/pharmacy/${id}`)}
                />
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <PharmacyCard
              pharmacy={item}
              onPress={() => router.push(`/(customer)/pharmacy/${item.id}`)}
            />
          )}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No pharmacies found</Text>
              <Text style={styles.emptyCopy}>
                Try expanding your search radius or clearing your area filter.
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
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    gap: spacing.sm,
  },
  locationRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  locBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  locText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '600',
    flex: 1,
  },
  compareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.raisedSurface,
    paddingHorizontal: spacing.md,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  compareText: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '600',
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
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
  },
  radiusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  radiusChips: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  chip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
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
  noLocNote: {
    ...typography.caption,
    color: colors.textMuted,
    flex: 1,
  },
  toggleMapText: {
    ...typography.label,
    color: colors.primary,
  },
  mapWrap: {
    marginBottom: spacing.md,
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
