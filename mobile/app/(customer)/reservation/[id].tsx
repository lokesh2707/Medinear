import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Clock, XCircle } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { ReservationQrCard } from '../../../src/features/customer/reservations/ReservationQrCard';
import { formatServerCountdown } from '../../../src/features/customer/reservations/reservationUtils';
import {
  useCancelReservationMutation,
  useReservationDetailQuery,
} from '../../../src/hooks/useCustomerQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function ReservationDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detailQuery = useReservationDetailQuery(id);
  const cancelMutation = useCancelReservationMutation();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (detailQuery.isLoading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.centerText}>Loading reservation…</Text>
      </View>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <View style={styles.errorBox}>
        <StatusBanner
          variant="error"
          message={extractApiErrorMessage(detailQuery.error, 'Reservation not found.')}
        />
        <PrimaryButton title="Retry" onPress={() => void detailQuery.refetch()} />
      </View>
    );
  }

  const res = detailQuery.data;
  const isActiveStatus = res.status === 'pending' || res.status === 'confirmed';
  const countdown = formatServerCountdown(res.expires_at, nowMs);
  const canCancel = isActiveStatus && !countdown.expired;

  const handleCancel = async () => {
    setActionError(null);
    try {
      await cancelMutation.mutateAsync(res.id);
      await detailQuery.refetch();
    } catch (err) {
      setActionError(extractApiErrorMessage(err, 'Could not cancel reservation.'));
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={detailQuery.isRefetching}
            onRefresh={() => void detailQuery.refetch()}
            tintColor={colors.primary}
          />
        }
      >
        <View style={styles.card}>
          <View style={styles.topRow}>
            <View style={styles.titleWrap}>
              <Text style={styles.code}>{res.code}</Text>
              <Text style={styles.medName}>{res.brand_name}</Text>
              <Text style={styles.phmName}>
                {res.parent_org_name} — {res.branch_name}
              </Text>
            </View>
            <View
              style={[
                styles.statusBadge,
                res.status === 'fulfilled' || res.status === 'confirmed'
                  ? { backgroundColor: colors.successSoft }
                  : res.status === 'pending'
                  ? { backgroundColor: colors.warningSoft }
                  : { backgroundColor: colors.errorSoft },
              ]}
            >
              <Text
                style={[
                  styles.statusText,
                  res.status === 'fulfilled' || res.status === 'confirmed'
                    ? { color: colors.success }
                    : res.status === 'pending'
                    ? { color: colors.warning }
                    : { color: colors.error },
                ]}
              >
                {res.status.toUpperCase()}
              </Text>
            </View>
          </View>

          {isActiveStatus ? (
            <View style={styles.countdownRow}>
              <Clock size={16} color={countdown.expired ? colors.error : colors.primaryDark} />
              <Text
                style={[
                  styles.countdownText,
                  countdown.expired && { color: colors.error },
                ]}
              >
                {countdown.expired
                  ? 'Stock lock expired — pull to refresh status'
                  : `Stock lock expires in ${countdown.label}`}
              </Text>
            </View>
          ) : null}

          <View style={styles.metaGrid}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Quantity</Text>
              <Text style={styles.metaValue}>{res.quantity}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Total Price</Text>
              <Text style={styles.metaValue}>${Number(res.total_price).toFixed(2)}</Text>
            </View>
            {res.address ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Address</Text>
                <Text style={styles.metaValue}>{res.address}</Text>
              </View>
            ) : null}
            {res.notes ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Notes</Text>
                <Text style={styles.metaValue}>{res.notes}</Text>
              </View>
            ) : null}
          </View>
        </View>

        <ReservationQrCard reservation={res} nowMs={nowMs} />

        {res.prescription_image ? (
          <View style={styles.card}>
            <Text style={styles.rxTitle}>Uploaded Prescription</Text>
            <Image
              source={{ uri: res.prescription_image }}
              style={styles.rxImage}
              resizeMode="contain"
            />
          </View>
        ) : null}

        {actionError ? <StatusBanner variant="error" message={actionError} /> : null}

        {canCancel ? (
          <PrimaryButton
            title="Cancel Reservation & Release Stock"
            variant="danger"
            onPress={() => void handleCancel()}
            loading={cancelMutation.isPending}
            icon={<XCircle size={18} color={colors.white} />}
          />
        ) : null}

        <PrimaryButton
          title="Report Stock Issue"
          variant="outline"
          onPress={() =>
            router.push(
              `/(customer)/disputes?inventoryId=${encodeURIComponent(
                res.inventory_id
              )}&medicineName=${encodeURIComponent(res.brand_name)}`
            )
          }
        />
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
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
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
    ...typography.h2,
    color: colors.text,
  },
  phmName: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  statusBadge: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  statusText: {
    ...typography.caption,
    fontWeight: '700',
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    backgroundColor: colors.primarySoft,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
  },
  countdownText: {
    ...typography.label,
    color: colors.primaryDark,
  },
  metaGrid: {
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  metaLabel: {
    ...typography.caption,
    color: colors.textMuted,
  },
  metaValue: {
    ...typography.label,
    color: colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  rxTitle: {
    ...typography.h3,
    color: colors.text,
  },
  rxImage: {
    width: '100%',
    height: 220,
    borderRadius: radius.md,
    backgroundColor: colors.raisedSurface,
  },
});
