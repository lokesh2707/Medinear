import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { CalendarCheck2, ChevronRight, Clock } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { formatServerCountdown } from '../../../src/features/customer/reservations/reservationUtils';
import { useReservationsQuery } from '../../../src/hooks/useCustomerQueries';
import { useAuth } from '../../../src/store/auth.store';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function ReservationsListScreen() {
  const router = useRouter();
  const { status, user } = useAuth();
  const isAuthenticatedCustomer = status === 'authenticated' && user?.role === 'customer';
  const reservationsQuery = useReservationsQuery();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!isAuthenticatedCustomer) return;
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [isAuthenticatedCustomer]);

  if (!isAuthenticatedCustomer) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['bottom']}>
        <View style={styles.guestContainer}>
          <View style={styles.guestCard}>
            <View style={styles.guestIconWrap}>
              <CalendarCheck2 size={28} color={colors.primaryDark} />
            </View>
            <Text style={styles.guestTitle}>Sign in to view your reservations</Text>
            <Text style={styles.guestCopy}>
              Sign in with a customer account to lock medicine stock, track live StockProof
              countdowns, and view your QR pickup passes.
            </Text>
            <View style={styles.guestActions}>
              <PrimaryButton
                title="Customer Sign In"
                onPress={() => router.push('/(auth)/login')}
              />
              <PrimaryButton
                title="Create Account"
                variant="outline"
                onPress={() => router.push('/(auth)/register')}
              />
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  if (reservationsQuery.isLoading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.centerText}>Loading reservations…</Text>
      </View>
    );
  }

  if (reservationsQuery.isError) {
    return (
      <View style={styles.errorBox}>
        <StatusBanner
          variant="error"
          message={extractApiErrorMessage(
            reservationsQuery.error,
            'Could not load reservations.'
          )}
        />
        <PrimaryButton title="Retry" onPress={() => void reservationsQuery.refetch()} />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <FlatList
        data={reservationsQuery.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        refreshing={reservationsQuery.isRefetching}
        onRefresh={() => void reservationsQuery.refetch()}
        renderItem={({ item }) => {
          const isActive = item.status === 'pending' || item.status === 'confirmed';
          const countdown = formatServerCountdown(item.expires_at, nowMs);

          return (
            <Pressable
              onPress={() => router.push(`/(customer)/reservation/${item.id}`)}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={styles.topRow}>
                <View style={styles.titleWrap}>
                  <Text style={styles.code}>{item.code}</Text>
                  <Text style={styles.medName}>{item.brand_name}</Text>
                  <Text style={styles.phmName} numberOfLines={1}>
                    {item.parent_org_name} — {item.branch_name}
                  </Text>
                </View>
                <View
                  style={[
                    styles.statusBadge,
                    item.status === 'fulfilled' || item.status === 'confirmed'
                      ? { backgroundColor: colors.successSoft }
                      : item.status === 'pending'
                      ? { backgroundColor: colors.warningSoft }
                      : { backgroundColor: colors.errorSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.statusText,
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
                <View style={styles.metaLeft}>
                  <Text style={styles.qtyPrice}>
                    Qty {item.quantity} · ${Number(item.total_price).toFixed(2)}
                  </Text>
                  {isActive ? (
                    <View style={styles.timerRow}>
                      <Clock size={12} color={countdown.expired ? colors.error : colors.primaryDark} />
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
                <ChevronRight size={18} color={colors.textMuted} />
              </View>
            </Pressable>
          );
        }}
        ListEmptyComponent={
          <View style={styles.emptyBox}>
            <CalendarCheck2 size={28} color={colors.textMuted} />
            <Text style={styles.emptyTitle}>No reservations yet</Text>
            <Text style={styles.emptyCopy}>
              Search for a medicine and reserve stock at a verified pharmacy to generate a QR
              pickup pass.
            </Text>
            <PrimaryButton
              title="Find Medicines"
              onPress={() => router.push('/(customer)/search')}
            />
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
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
    gap: spacing.md,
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
  phmName: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '700',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  qtyPrice: {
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
    gap: spacing.md,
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
  guestContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  guestCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  guestIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestTitle: {
    ...typography.h2,
    color: colors.text,
    textAlign: 'center',
  },
  guestCopy: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  guestActions: {
    width: '100%',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});
