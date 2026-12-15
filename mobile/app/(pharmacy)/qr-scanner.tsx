import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { Camera, CheckCircle2, RefreshCw } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { FormInput } from '../../src/components/FormInput';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import { useVerifyReservationQrMutation } from '../../src/hooks/usePharmacyQueries';
import type { VerifyQrResponse } from '../../src/types/pharmacy.types';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

export default function PharmacyQrScannerScreen() {
  const router = useRouter();
  const [isFocused, setIsFocused] = useState(true);
  const [permission, requestPermission] = useCameraPermissions();

  const [manualCode, setManualCode] = useState('');
  const [scanLocked, setScanLocked] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [verifiedResult, setVerifiedResult] = useState<
    (VerifyQrResponse['reservation'] & { verifiedAt: string }) | null
  >(null);
  const lastScannedRef = useRef<string | null>(null);

  const verifyMutation = useVerifyReservationQrMutation();

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => {
        setIsFocused(false);
        lastScannedRef.current = null;
        setScanLocked(false);
      };
    }, [])
  );

  const submitVerification = async (rawCode: string) => {
    const cleaned = rawCode.trim();
    if (!cleaned || verifyMutation.isPending) return;

    setVerifyError(null);
    setVerifiedResult(null);
    try {
      const res = await verifyMutation.mutateAsync(cleaned);
      setVerifiedResult({
        ...res.reservation,
        verifiedAt: new Date().toLocaleString(),
      });
    } catch (err) {
      setVerifyError(extractApiErrorMessage(err, 'QR verification failed.'));
    }
  };

  const handleQrScanned = (result: BarcodeScanningResult) => {
    const value = result.data?.trim();
    if (!value || scanLocked || verifyMutation.isPending) return;
    if (lastScannedRef.current === value) return;

    lastScannedRef.current = value;
    setScanLocked(true);
    void submitVerification(value);
  };

  const handleReset = () => {
    lastScannedRef.current = null;
    setScanLocked(false);
    setVerifyError(null);
    setVerifiedResult(null);
    setManualCode('');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.cameraBox}>
          {!permission ? (
            <View style={styles.fallbackBox}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.fallbackText}>Checking camera permission…</Text>
            </View>
          ) : !permission.granted ? (
            <View style={styles.fallbackBox}>
              <Camera size={28} color={colors.textMuted} />
              <Text style={styles.fallbackTitle}>Camera permission required</Text>
              <Text style={styles.fallbackText}>
                Allow camera access to scan customer pickup QR codes, or enter the pickup code
                manually below.
              </Text>
              <PrimaryButton
                title="Allow Camera"
                onPress={() => void requestPermission()}
              />
            </View>
          ) : cameraError ? (
            <View style={styles.fallbackBox}>
              <Text style={styles.fallbackTitle}>Camera unavailable</Text>
              <Text style={styles.fallbackText}>{cameraError}</Text>
            </View>
          ) : isFocused ? (
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={scanLocked ? undefined : handleQrScanned}
              onMountError={(e) => setCameraError(e.message || 'Unable to start camera.')}
            />
          ) : null}
        </View>

        <View style={styles.card}>
          <FormInput
            label="Pickup Code or QR Token"
            placeholder="e.g. MN-123456"
            value={manualCode}
            onChangeText={setManualCode}
            autoCapitalize="characters"
            returnKeyType="done"
            onSubmitEditing={() => void submitVerification(manualCode)}
          />

          <View style={styles.btnRow}>
            <PrimaryButton
              title="Verify & Fulfill Pickup"
              onPress={() => void submitVerification(manualCode)}
              loading={verifyMutation.isPending}
              disabled={!manualCode.trim() || verifyMutation.isPending}
              style={styles.flexBtn}
            />
            {scanLocked || verifiedResult || verifyError ? (
              <PrimaryButton
                title="Reset"
                variant="outline"
                onPress={handleReset}
                icon={<RefreshCw size={16} color={colors.text} />}
              />
            ) : null}
          </View>

          {verifyError ? <StatusBanner variant="error" message={verifyError} /> : null}

          {verifiedResult ? (
            <View style={styles.successCard}>
              <View style={styles.successHeader}>
                <CheckCircle2 size={20} color={colors.success} />
                <Text style={styles.successTitle}>Pickup Verified &amp; Fulfilled</Text>
              </View>
              <Text style={styles.successMeta}>Code: {verifiedResult.code}</Text>
              <Text style={styles.successMeta}>
                Medicine: {verifiedResult.brand_name} ({verifiedResult.quantity}x)
              </Text>
              <Text style={styles.successMeta}>
                Customer: {verifiedResult.customer_name}
              </Text>
              <Text style={styles.successMeta}>
                Branch: {verifiedResult.branch_name} · Total: $
                {Number(verifiedResult.total_price).toFixed(2)}
              </Text>
              <Text style={styles.successMeta}>Verified: {verifiedResult.verifiedAt}</Text>
            </View>
          ) : null}

          <PrimaryButton
            title="Close Scanner"
            variant="secondary"
            onPress={() => router.back()}
          />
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
  cameraBox: {
    height: 240,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.raisedSurface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  camera: {
    flex: 1,
  },
  fallbackBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.sm,
  },
  fallbackTitle: {
    ...typography.h3,
    color: colors.text,
  },
  fallbackText: {
    ...typography.caption,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  btnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flexBtn: {
    flex: 1,
  },
  successCard: {
    backgroundColor: colors.successSoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  successHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 4,
  },
  successTitle: {
    ...typography.h3,
    color: colors.success,
  },
  successMeta: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '500',
  },
});
