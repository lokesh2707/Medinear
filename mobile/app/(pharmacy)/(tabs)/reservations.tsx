import React, { useEffect, useMemo, useState } from 'react';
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
import { useRouter } from 'expo-router';
import { CalendarCheck2, ChevronRight, Clock, QrCode, Search, X } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { formatServerCountdown } from '../../../src/features/customer/reservations/reservationUtils';
import { BranchSelectorBar } from '../../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import { usePharmacyDashboardQuery } from '../../../src/hooks/usePharmacyQueries';
import type { PharmacyReservationStatus } from '../../../src/types/pharmacy.types';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

type ReservationFilter = 'all' | PharmacyReservationStatus;

export default function PharmacyReservationsScreen() {
  const router = useRouter();
  const { selectedBranchId } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);

  const [queryText, setQueryText] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReservationFilter>('all');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  const reservations = dashboardQuery.data?.reservations ?? [];

  const counts = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let fulfilled = 0;
    let closed = 0;
    for (const r of reservations) {
      if (r.status === 'pending') pending++;
      else if (r.status === 'confirmed') confirmed++;
      else if (r.status === 'fulfilled') fulfilled++;
      else closed++;
    }
    return { total: reservations.length, pending, confirmed, fulfilled, closed };
  }, [reservations]);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return reservations.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (q) {
        const hay = `${r.code} ${r.brand_name ?? ''} ${r.customer_name ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reservations, statusFilter, queryText]);

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.topWrap}>
        <BranchSelectorBar />

        <View style={styles.metricsRow}>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{counts.total}</Text>
            <Text style={styles.metricLbl}>Total</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={[styles.metricVal, { color: colors.warning }]}>{counts.pending}</Text>
            <Text style={styles.metricLbl}>Pending</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={[styles.metricVal, { color: colors.primaryDark }]}>
              {counts.confirmed}
            </Text>
            <Text style={styles.metricLbl}>Confirmed</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={[styles.metricVal, { color: colors.success }]}>{counts.fulfilled}</Text>
            <Text style={styles.metricLbl}>Fulfilled</Text>
          </View>
        </View>

        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Search size={17} color={colors.textMuted} />
            <TextInput
              value={queryText}
              onChangeText={setQueryText}
              placeholder="Search code, medicine, customer..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={styles.searchInput}
            />
            {queryText.length > 0 ? (
              <Pressable onPress={() => setQueryText('')} hitSlop={8}>
                <X size={17} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.push('/(pharmacy)/qr-scanner')}
            style={styles.qrBtn}
            accessibilityLabel="Open QR scanner"
          >
            <QrCode size={18} color={colors.white} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'pending', label: 'Pending' },
              { key: 'confirmed', label: 'Confirmed' },
              { key: 'fulfilled', label: 'Fulfilled' },
              { key: 'cancelled', label: 'Cancelled' },
              { key: 'expired', label: 'Expired' },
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
      </View>

      {dashboardQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
        </View>
      ) : dashboardQuery.isError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(
              dashboardQuery.error,
              'Could not load reservations.'
            )}
          />
          <PrimaryButton title="Retry" onPress={() => void dashboardQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={dashboardQuery.isRefetching}
          onRefresh={() => void dashboardQuery.refetch()}
          renderItem={({ item }) => {
            const isActive = item.status === 'pending' || item.status === 'confirmed';
            const countdown = formatServerCountdown(item.expires_at, nowMs);

            return (
              <Pressable
                onPress={() => router.push(`/(pharmacy)/reservation/${item.id}`)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <View style={styles.topRow}>
                  <View style={styles.titleWrap}>
                    <Text style={styles.code}>{item.code}</Text>
                    <Text style={styles.medName}>
                      {item.brand_name || item.medicine_id} ({item.quantity}x)
                    </Text>
                    <Text style={styles.customer}>
                      Customer: {item.customer_name || 'Customer'}
                      {item.prescription_image ? ' · Prescription attached' : ''}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.badge,
                      item.status === 'fulfilled' || item.status === 'confirmed'
                        ? { backgroundColor: colors.successSoft }
                        : item.status === 'pending'
                        ? { backgroundColor: colors.warningSoft }
                        : { backgroundColor: colors.errorSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        item.status === 'fulfilled' || item.status === 'confirmed'
                          ? { color: colors.success }
                          : item.status === 'pending'
                          ? { color: colors.warning }
                          : { color: colors.error },
                      ]}
                    >
                      {item.status.toUpperCase()}
                    </Text>
                  </View>
                </View>

                <View style={styles.footerRow}>
                  <View style={styles.footerLeft}>
                    <Text style={styles.price}>${Number(item.total_price).toFixed(2)}</Text>
                    {isActive ? (
                      <View style={styles.timerRow}>
                        <Clock
                          size={12}
                          color={countdown.expired ? colors.error : colors.primaryDark}
                        />
                        <Text
                          style={[
                            styles.timerText,
                            countdown.expired && { color: colors.error },
                          ]}
                        >
                          {countdown.expired ? 'Expired' : countdown.label}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <ChevronRight size={16} color={colors.textMuted} />
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <CalendarCheck2 size={28} color={colors.textMuted} />
              <Text style={styles.emptyTitle}>No reservations match</Text>
              <Text style={styles.emptyCopy}>
                Customer reservations for the selected branch appear here.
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
    gap: spacing.sm,
  },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricVal: {
    ...typography.h3,
    color: colors.text,
  },
  metricLbl: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
  },
  searchRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  searchBar: {
    flex: 1,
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
  qrBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    gap: spacing.xs + 2,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: spacing.md,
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
    gap: spacing.sm + 2,
  },
  pressed: {
    opacity: 0.9,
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
  code: {
    ...typography.mono,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  medName: {
    ...typography.h3,
    color: colors.text,
  },
  customer: {
    ...typography.caption,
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
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  footerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  price: {
    ...typography.label,
    color: colors.text,
  },
  timerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timerText: {
    ...typography.mono,
    color: colors.primaryDark,
    fontWeight: '700',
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
