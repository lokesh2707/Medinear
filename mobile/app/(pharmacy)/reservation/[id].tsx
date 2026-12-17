import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CheckCircle2, Clock, QrCode, XCircle } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { formatServerCountdown } from '../../../src/features/customer/reservations/reservationUtils';
import {
  useCancelPharmacyReservationMutation,
  useConfirmPharmacyReservationMutation,
  usePharmacyReservationDetailQuery,
} from '../../../src/hooks/usePharmacyQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function PharmacyReservationDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detailQuery = usePharmacyReservationDetailQuery(id);
  const confirmMutation = useConfirmPharmacyReservationMutation();
  const cancelMutation = useCancelPharmacyReservationMutation();

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (detailQuery.isLoading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primary} />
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
  const countdown = formatServerCountdown(res.expires_at, nowMs);
  const isActive = (res.status === 'pending' || res.status === 'confirmed') && !countdown.expired;

  const handleConfirmReady = async () => {
    if (confirmMutation.isPending) return;
    setActionError(null);
    setActionSuccess(null);
    try {
      await confirmMutation.mutateAsync(res.id);
      setActionSuccess('Reservation confirmed ready for pickup.');
      await detailQuery.refetch();
    } catch (err) {
      setActionError(extractApiErrorMessage(err, 'Could not confirm reservation.'));
    }
  };

  const handleCancelPress = () => {
    Alert.alert(
      'Cancel Reservation',
      `Cancel ${res.code} and release ${res.quantity} locked unit(s) back to shelf stock?`,
      [
        { text: 'Keep', style: 'cancel' },
        {
          text: 'Cancel Reservation',
          style: 'destructive',
          onPress: () => {
            setActionError(null);
            setActionSuccess(null);
            void cancelMutation
              .mutateAsync(res.id)
              .then(() => {
                setActionSuccess('Reservation cancelled and stock lock released.');
                return detailQuery.refetch();
              })
              .catch((err) =>
                setActionError(extractApiErrorMessage(err, 'Could not cancel reservation.'))
              );
          },
        },
      ]
    );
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
              <Text style={styles.medName}>{res.brand_name || res.medicine_id}</Text>
              <Text style={styles.branch}>
                {res.parent_org_name} — {res.branch_name}
              </Text>
            </View>
            <View
              style={[
                styles.badge,
                res.status === 'fulfilled' || res.status === 'confirmed'
                  ? { backgroundColor: colors.successSoft }
                  : res.status === 'pending'
                  ? { backgroundColor: colors.warningSoft }
                  : { backgroundColor: colors.errorSoft },
              ]}
            >
              <Text
                style={[
                  styles.badgeText,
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

          {res.status === 'pending' || res.status === 'confirmed' ? (
            <View style={styles.countdownRow}>
              <Clock size={15} color={countdown.expired ? colors.error : colors.primaryDark} />
              <Text
                style={[
                  styles.countdownText,
                  countdown.expired && { color: colors.error },
                ]}
              >
                {countdown.expired
                  ? 'Reservation expired — pull to refresh'
                  : `Expires in ${countdown.label}`}
              </Text>
            </View>
          ) : null}

          <View style={styles.metaGrid}>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Customer</Text>
              <Text style={styles.metaValue}>{res.customer_name || '—'}</Text>
            </View>
            {res.customer_phone ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Phone</Text>
                <Text style={styles.metaValue}>{res.customer_phone}</Text>
              </View>
            ) : null}
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Quantity</Text>
              <Text style={styles.metaValue}>{res.quantity}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Total Price</Text>
              <Text style={styles.metaValue}>${Number(res.total_price).toFixed(2)}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Created</Text>
              <Text style={styles.metaValue}>{new Date(res.created_at).toLocaleString()}</Text>
            </View>
            <View style={styles.metaRow}>
              <Text style={styles.metaLabel}>Expires At</Text>
              <Text style={styles.metaValue}>{new Date(res.expires_at).toLocaleString()}</Text>
            </View>
            {res.fulfilled_at ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Fulfilled At</Text>
                <Text style={styles.metaValue}>{new Date(res.fulfilled_at).toLocaleString()}</Text>
              </View>
            ) : null}
            {res.notes ? (
              <View style={styles.metaRow}>
                <Text style={styles.metaLabel}>Customer Notes</Text>
                <Text style={styles.metaValue}>{res.notes}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {res.prescription_image ? (
          <View style={styles.card}>
            <Text style={styles.rxTitle}>Customer Prescription</Text>
            <Image
              source={{ uri: res.prescription_image }}
              style={styles.rxImage}
              resizeMode="contain"
            />
          </View>
        ) : null}

        {actionError ? <StatusBanner variant="error" message={actionError} /> : null}
        {actionSuccess ? <StatusBanner variant="success" message={actionSuccess} /> : null}

        {isActive ? (
          <View style={styles.actionsWrap}>
            {res.status === 'pending' ? (
              <PrimaryButton
                title="Confirm Ready for Pickup"
                onPress={() => void handleConfirmReady()}
                loading={confirmMutation.isPending}
                icon={<CheckCircle2 size={18} color={colors.white} />}
              />
            ) : null}

            <PrimaryButton
              title="Verify Pickup QR"
              variant="secondary"
              onPress={() => router.push('/(pharmacy)/qr-scanner')}
              icon={<QrCode size={18} color={colors.primaryDark} />}
            />

            <PrimaryButton
              title="Cancel Reservation & Release Stock"
              variant="danger"
              onPress={handleCancelPress}
              loading={cancelMutation.isPending}
              icon={<XCircle size={18} color={colors.white} />}
            />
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
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    padding: spacing.lg,
    gap: spacing.md,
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
  branch: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  badge: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.full,
  },
  badgeText: {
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
  actionsWrap: {
    gap: spacing.sm,
  },
  rxTitle: {
    ...typography.h3,
    color: colors.text,
  },
  rxImage: {
    width: '100%',
    height: 260,
    borderRadius: radius.md,
    backgroundColor: colors.raisedSurface,
  },
});
