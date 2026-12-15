import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useFocusEffect, useRouter } from 'expo-router';
import { Camera, RefreshCw, Search } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { FormInput } from '../../src/components/FormInput';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import { useBarcodeLookupMutation } from '../../src/hooks/useCustomerQueries';
import type { MedicineRecord } from '../../src/types/customer.types';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

export default function BarcodeScannerScreen() {
  const router = useRouter();
  const [isFocused, setIsFocused] = useState(true);
  const [permission, requestPermission] = useCameraPermissions();

  const [manualCode, setManualCode] = useState('');
  const [matchedMedicine, setMatchedMedicine] = useState<MedicineRecord | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [scanLocked, setScanLocked] = useState(false);
  const lastScannedRef = useRef<string | null>(null);

  const barcodeMutation = useBarcodeLookupMutation();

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

  const performLookup = async (rawCode: string) => {
    const cleaned = rawCode.trim();
    if (!cleaned || barcodeMutation.isPending) return;

    setLookupError(null);
    setMatchedMedicine(null);
    try {
      const med = await barcodeMutation.mutateAsync(cleaned);
      setMatchedMedicine(med);
    } catch (err) {
      setLookupError(
        extractApiErrorMessage(err, `No medicine found matching barcode ${cleaned}.`)
      );
    }
  };

  const handleBarcodeScanned = (result: BarcodeScanningResult) => {
    const value = result.data?.trim();
    if (!value || scanLocked || barcodeMutation.isPending) return;
    if (lastScannedRef.current === value) return;

    lastScannedRef.current = value;
    setScanLocked(true);
    setManualCode(value);
    void performLookup(value);
  };

  const handleResetScan = () => {
    lastScannedRef.current = null;
    setScanLocked(false);
    setMatchedMedicine(null);
    setLookupError(null);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.container}>
        <View style={styles.cameraBox}>
          {!permission ? (
            <View style={styles.cameraFallback}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.fallbackText}>Checking camera permission…</Text>
            </View>
          ) : !permission.granted ? (
            <View style={styles.cameraFallback}>
              <Camera size={28} color={colors.textMuted} />
              <Text style={styles.fallbackTitle}>Camera access needed</Text>
              <Text style={styles.fallbackText}>
                Grant camera permission to scan medicine pack barcodes, or enter a barcode manually
                below.
              </Text>
              <PrimaryButton
                title="Allow Camera"
                onPress={() => void requestPermission()}
              />
            </View>
          ) : cameraError ? (
            <View style={styles.cameraFallback}>
              <Text style={styles.fallbackTitle}>Camera unavailable</Text>
              <Text style={styles.fallbackText}>{cameraError}</Text>
            </View>
          ) : isFocused ? (
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{
                barcodeTypes: ['ean13', 'ean8', 'code128', 'upc_a'],
              }}
              onBarcodeScanned={scanLocked ? undefined : handleBarcodeScanned}
              onMountError={(e) => setCameraError(e.message || 'Unable to start camera preview.')}
            />
          ) : null}
        </View>

        <View style={styles.panel}>
          <FormInput
            label="Barcode Number"
            placeholder="e.g. 8901058000012"
            value={manualCode}
            onChangeText={setManualCode}
            keyboardType="number-pad"
            returnKeyType="search"
            onSubmitEditing={() => void performLookup(manualCode)}
          />

          <View style={styles.btnRow}>
            <PrimaryButton
              title="Look Up Barcode"
              onPress={() => void performLookup(manualCode)}
              loading={barcodeMutation.isPending}
              disabled={!manualCode.trim()}
              style={styles.flexBtn}
            />
            {scanLocked ? (
              <PrimaryButton
                title="Scan Again"
                variant="outline"
                onPress={handleResetScan}
                icon={<RefreshCw size={16} color={colors.text} />}
              />
            ) : null}
          </View>

          {lookupError ? <StatusBanner variant="error" message={lookupError} /> : null}

          {matchedMedicine ? (
            <View style={styles.resultCard}>
              <Text style={styles.resultLabel}>Matched Medicine</Text>
              <Text style={styles.resultName}>{matchedMedicine.brand_name}</Text>
              <Text style={styles.resultMeta}>
                {matchedMedicine.molecule_name} · {matchedMedicine.strength} ·{' '}
                {matchedMedicine.dosage_form}
              </Text>
              <PrimaryButton
                title="View Medicine & Availability"
                onPress={() => router.push(`/(customer)/medicine/${matchedMedicine.id}`)}
              />
            </View>
          ) : null}

          <PrimaryButton
            title="Search by Name Instead"
            variant="secondary"
            onPress={() => router.push('/(customer)/search')}
            icon={<Search size={16} color={colors.text} />}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  cameraBox: {
    height: 230,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.raisedSurface,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  camera: {
    flex: 1,
  },
  cameraFallback: {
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
  panel: {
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
  resultCard: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  resultLabel: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  resultName: {
    ...typography.h3,
    color: colors.text,
  },
  resultMeta: {
    ...typography.caption,
    color: colors.textSecondary,
  },
});
