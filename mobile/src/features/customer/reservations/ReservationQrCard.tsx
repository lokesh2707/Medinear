import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { QrCode } from 'lucide-react-native';
import type { ReservationRecord } from '../../../types/customer.types';
import { colors } from '../../../theme/colors';
import { radius, spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';
import { canDisplayReservationQr } from './reservationUtils';

interface ReservationQrCardProps {
  reservation: ReservationRecord;
  nowMs?: number;
}

export function ReservationQrCard({ reservation, nowMs }: ReservationQrCardProps) {
  const showQr = canDisplayReservationQr(
    reservation.status,
    reservation.expires_at,
    reservation.qr_token,
    nowMs
  );

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <QrCode size={18} color={colors.primary} />
        <Text style={styles.title}>Pickup QR Pass</Text>
      </View>

      {showQr ? (
        <>
          <View style={styles.qrFrame}>
            <QRCode
              value={reservation.qr_token}
              size={176}
              color={colors.text}
              backgroundColor={colors.white}
            />
          </View>
          <Text style={styles.code}>{reservation.code}</Text>
          <Text style={styles.note}>
            {reservation.status === 'confirmed'
              ? 'Pharmacy confirmed pickup readiness. Present this QR pass at the counter.'
              : 'Stock is locked while awaiting pharmacy confirmation. Present this QR pass only after pickup is ready.'}
          </Text>
        </>
      ) : (
        <View style={styles.unavailableBox}>
          <Text style={styles.unavailableTitle}>QR Pass Unavailable</Text>
          <Text style={styles.unavailableText}>
            {reservation.status === 'fulfilled'
              ? 'This reservation has already been fulfilled.'
              : reservation.status === 'cancelled'
              ? 'This reservation was cancelled and its stock lock was released.'
              : 'This reservation has expired. Create a new reservation if stock is available.'}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
  },
  title: {
    ...typography.h3,
    color: colors.text,
  },
  qrFrame: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  code: {
    ...typography.mono,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  note: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  unavailableBox: {
    width: '100%',
    backgroundColor: colors.raisedSurface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  unavailableTitle: {
    ...typography.label,
    color: colors.text,
  },
  unavailableText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
