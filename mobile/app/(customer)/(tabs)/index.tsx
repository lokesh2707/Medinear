import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import {
  Bell,
  Building2,
  ChevronRight,
  LogOut,
  MapPin,
  ScanBarcode,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { EmptyStateCard } from '../../../src/components/EmptyStateCard';
import { LoadingState } from '../../../src/components/LoadingState';
import { LogoutNotice } from '../../../src/components/LogoutNotice';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { useCustomerLocation } from '../../../src/features/customer/location/locationStore';
import { MedicineCard } from '../../../src/features/customer/medicines/MedicineCard';
import { useMedicinesQuery, useOverviewQuery } from '../../../src/hooks/useCustomerQueries';
import { useAuth } from '../../../src/store/auth.store';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function CustomerDashboardScreen() {
  const router = useRouter();
  const { user, unreadCount, logout } = useAuth();
  const { location } = useCustomerLocation();
  const [quickQuery, setQuickQuery] = useState('');
  const [signingOut, setSigningOut] = useState(false);

  const overviewQuery = useOverviewQuery();
  const medicinesQuery = useMedicinesQuery({
    lat: location?.lat ?? null,
    lng: location?.lng ?? null,
  });

  const isCustomer = Boolean(user && user.role === 'customer');

  if (user && user.role !== 'customer') {
    return null;
  }

  const handleSearchSubmit = () => {
    const q = quickQuery.trim();
    router.push(q ? `/(customer)/search?q=${encodeURIComponent(q)}` : '/(customer)/search');
  };

  const handleLogout = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
    }
  };

  const categories = overviewQuery.data?.categories ?? [];
  const stats = overviewQuery.data?.stats;
  const featuredMedicines = (medicinesQuery.data ?? []).slice(0, 5);
  const refreshing = overviewQuery.isRefetching || medicinesQuery.isRefetching;

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              void overviewQuery.refetch();
              void medicinesQuery.refetch();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <LogoutNotice />
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <View style={styles.greetingWrap}>
              <Text style={styles.greeting} numberOfLines={1}>
                {isCustomer && user ? `Hello, ${user.full_name}` : 'Find medicines near you'}
              </Text>
              <Pressable
                onPress={() => router.push('/(customer)/location')}
                style={styles.locPill}
              >
                <MapPin size={12} color={colors.primary} />
                <Text style={styles.subGreeting} numberOfLines={1}>
                  {location ? location.label : 'Set location for nearby stock'}
                </Text>
              </Pressable>
            </View>
          </View>
          {isCustomer ? (
            <View style={styles.headerActions}>
              <Pressable
                onPress={() => router.push('/(customer)/(tabs)/profile')}
                style={styles.iconBtn}
                accessibilityLabel="Customer account"
                hitSlop={8}
              >
                <User size={18} color={colors.primary} />
              </Pressable>
              <Pressable
                onPress={() => router.push('/(customer)/notifications')}
                style={styles.iconBtn}
                accessibilityLabel="Notifications"
                hitSlop={8}
              >
                <Bell size={18} color={colors.textSecondary} />
                {unreadCount > 0 ? (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{unreadCount > 9 ? '9+' : unreadCount}</Text>
                  </View>
                ) : null}
              </Pressable>
              <Pressable
                onPress={handleLogout}
                disabled={signingOut}
                style={styles.iconBtn}
                accessibilityLabel="Sign out"
                hitSlop={8}
              >
                <LogOut size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
          ) : (
            <View style={styles.guestHeaderActions}>
              <Pressable
                onPress={() => router.push('/(auth)/login')}
                style={styles.guestSignInBtn}
                accessibilityLabel="Customer sign in"
              >
                <Text style={styles.guestSignInText}>Sign In</Text>
              </Pressable>
              <Pressable
                onPress={() => router.push('/(auth)/login')}
                style={styles.guestPharmacyBtn}
                accessibilityLabel="Pharmacy login"
              >
                <Building2 size={14} color={colors.textSecondary} />
                <Text style={styles.guestPharmacyText}>Pharmacy</Text>
              </Pressable>
            </View>
          )}
        </View>

        <View style={styles.searchCard}>
          <Text style={styles.searchHeading}>Find medicines near you</Text>
          <View style={styles.searchRow}>
            <View style={styles.searchInputWrap}>
              <Search size={18} color={colors.textMuted} />
              <TextInput
                value={quickQuery}
                onChangeText={setQuickQuery}
                onSubmitEditing={handleSearchSubmit}
                placeholder="Brand, generic molecule, or strength"
                placeholderTextColor={colors.textMuted}
                returnKeyType="search"
                style={styles.searchInput}
              />
            </View>
            <Pressable
              onPress={handleSearchSubmit}
              style={styles.searchGoBtn}
              accessibilityLabel="Search medicines"
            >
              <Text style={styles.searchGoText}>Search</Text>
            </Pressable>
          </View>

          <View style={styles.quickActions}>
            <PrimaryButton
              title="Scan Barcode"
              variant="secondary"
              onPress={() => router.push('/(customer)/barcode')}
              icon={<ScanBarcode size={18} color={colors.primaryDark} />}
              style={styles.actionBtn}
            />
            <PrimaryButton
              title="Nearby Map"
              variant="outline"
              onPress={() => router.push('/(customer)/nearby')}
              icon={<Building2 size={18} color={colors.text} />}
              style={styles.actionBtn}
            />
          </View>
        </View>

        {stats ? (
          <View style={styles.statsStrip}>
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{stats.verifiedPharmacies}</Text>
              <Text style={styles.statLabel}>Verified Pharmacies</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{stats.freshStockProofRatio}%</Text>
              <Text style={styles.statLabel}>Fresh StockProof</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statItem}>
              <Text style={styles.statValue}>{stats.totalAvailableUnits}</Text>
              <Text style={styles.statLabel}>Available Units</Text>
            </View>
          </View>
        ) : null}

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Categories</Text>
            <Pressable onPress={() => router.push('/(customer)/search')} hitSlop={8}>
              <Text style={styles.sectionLink}>View all</Text>
            </Pressable>
          </View>

          {overviewQuery.isLoading ? (
            <LoadingState label="Loading categories…" compact />
          ) : overviewQuery.isError ? (
            <StatusBanner
              variant="error"
              message={extractApiErrorMessage(overviewQuery.error, 'Could not load categories.')}
            />
          ) : categories.length === 0 ? (
            <EmptyStateCard
              title="No categories yet"
              message="Medicine categories will appear once catalog data is available."
            />
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryList}
            >
              {categories.map((cat) => (
                <Pressable
                  key={cat.id}
                  onPress={() =>
                    router.push(`/(customer)/search?category=${encodeURIComponent(cat.id)}`)
                  }
                  style={({ pressed }) => [styles.categoryCard, pressed && styles.pressed]}
                >
                  <Text style={styles.categoryName} numberOfLines={1}>
                    {cat.name}
                  </Text>
                  <Text style={styles.categoryCount}>
                    {cat.medicine_count} {cat.medicine_count === 1 ? 'item' : 'items'}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleRow}>
              <ShieldCheck size={18} color={colors.primary} />
              <Text style={styles.sectionTitle}>Catalog Medicines</Text>
            </View>
            <Pressable
              onPress={() => router.push('/(customer)/search')}
              style={styles.allRow}
              hitSlop={8}
            >
              <Text style={styles.sectionLink}>Browse</Text>
              <ChevronRight size={14} color={colors.primary} />
            </Pressable>
          </View>

          {medicinesQuery.isLoading ? (
            <LoadingState label="Loading catalog medicines…" compact />
          ) : medicinesQuery.isError ? (
            <StatusBanner
              variant="error"
              message={extractApiErrorMessage(medicinesQuery.error, 'Could not load medicines.')}
            />
          ) : featuredMedicines.length === 0 ? (
            <EmptyStateCard
              title="No medicines found"
              message="No medicines matched your active location or catalog."
              actionLabel="Browse all medicines"
              onAction={() => router.push('/(customer)/search')}
            />
          ) : (
            featuredMedicines.map((med) => (
              <MedicineCard
                key={med.id}
                medicine={med}
                onPress={() => router.push(`/(customer)/medicine/${med.id}`)}
              />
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
    gap: spacing.lg,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    flex: 1,
  },
  greetingWrap: {
    flex: 1,
  },
  greeting: {
    ...typography.h2,
    color: colors.text,
  },
  locPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  subGreeting: {
    ...typography.caption,
    color: colors.primaryDark,
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  guestHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  guestSignInBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 3,
    borderRadius: radius.md,
  },
  guestSignInText: {
    ...typography.label,
    color: colors.white,
  },
  guestPharmacyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  guestPharmacyText: {
    ...typography.caption,
    fontWeight: '600',
    color: colors.textSecondary,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '700',
  },
  searchCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  searchHeading: {
    ...typography.h3,
    color: colors.text,
  },
  searchRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  searchInputWrap: {
    flex: 1,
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
  searchGoBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    justifyContent: 'center',
    minHeight: 46,
  },
  searchGoText: {
    ...typography.label,
    color: colors.white,
  },
  quickActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  actionBtn: {
    flex: 1,
  },
  statsStrip: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  statValue: {
    ...typography.h3,
    color: colors.primaryDark,
  },
  statLabel: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.hairline,
  },
  section: {
    gap: spacing.md,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.text,
  },
  sectionLink: {
    ...typography.label,
    color: colors.primary,
  },
  allRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  categoryList: {
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  categoryCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    minWidth: 130,
    gap: 2,
  },
  categoryName: {
    ...typography.label,
    color: colors.text,
  },
  categoryCount: {
    ...typography.caption,
    color: colors.textMuted,
  },
  pressed: {
    opacity: 0.88,
  },
  loader: {
    marginVertical: spacing.md,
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
