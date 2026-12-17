import React, { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Camera, ImagePlus, Lock } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { FormInput } from '../../src/components/FormInput';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import {
  useCreateReservationMutation,
  useMedicineDetailQuery,
} from '../../src/hooks/useCustomerQueries';
import { useAuth } from '../../src/store/auth.store';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

export default function CreateReservationScreen() {
  const router = useRouter();
  const { status, user, setPendingAuthAction } = useAuth();
  const isAuthenticatedCustomer = status === 'authenticated' && user?.role === 'customer';
  const params = useLocalSearchParams<{
    inventoryId: string;
    medicineId?: string;
    medicineName?: string;
    pharmacyName?: string;
    price?: string;
    availableQty?: string;
    quantity?: string;
  }>();

  const medicineDetailQuery = useMedicineDetailQuery(params.medicineId ?? '');
  const liveListing = medicineDetailQuery?.data?.listings?.find(
    (l) => (l.inventory_id ?? l.id) === params.inventoryId,
  );
  const liveMedicineName =
    medicineDetailQuery?.data?.medicine?.brand_name ?? params.medicineName ?? 'Selected Medicine';

  const initialPrice = Number(params.price) || 0;
  const initialAvailable = Number(params.availableQty);
  const unitPrice = liveListing ? liveListing.price : initialPrice;
  const isOutOfStock = Boolean(liveListing && liveListing.available_qty <= 0);
  const isUnavailable = Boolean(
    params.medicineId && medicineDetailQuery?.isSuccess && !liveListing,
  );
  const liveAvailable = liveListing
    ? liveListing.available_qty
    : Number.isFinite(initialAvailable) && initialAvailable > 0
      ? initialAvailable
      : 20;
  const maxAvailable = isOutOfStock || isUnavailable ? 0 : Math.min(20, Math.max(1, liveAvailable));

  const priceChanged = Boolean(
    liveListing &&
      params.price !== undefined &&
      Number(params.price) > 0 &&
      Math.abs(liveListing.price - Number(params.price)) > 0.009,
  );
  const stockDropped = Boolean(
    liveListing &&
      params.availableQty !== undefined &&
      Number(params.availableQty) > 0 &&
      liveListing.available_qty < Number(params.availableQty),
  );

  const initialQtyParam = Number(params.quantity);
  const validInitialQty =
    Number.isInteger(initialQtyParam) && initialQtyParam >= 1 && initialQtyParam <= 20
      ? String(initialQtyParam)
      : '1';

  const [quantityText, setQuantityText] = useState(validInitialQty);
  const [reconfirmedChanges, setReconfirmedChanges] = useState(false);
  const [notes, setNotes] = useState('');
  const [prescriptionImage, setPrescriptionImage] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const handlePickPrescription = async (source: 'library' | 'camera') => {
    setErrorMsg(null);
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setErrorMsg('Camera permission is required to capture a prescription photo.');
          return;
        }
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setErrorMsg('Photo library permission is required to select a prescription image.');
          return;
        }
      }

      const result =
        source === 'camera'
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              base64: true,
              quality: 0.4,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              base64: true,
              quality: 0.4,
            });

      if (result.canceled || !result.assets?.[0]) return;
      const asset = result.assets[0];
      if (!asset.base64) {
        setErrorMsg('Could not read image data. Please try another photo.');
        return;
      }
      const mime = asset.mimeType === 'image/png' ? 'image/png' : 'image/jpeg';
      const dataUrl = `data:${mime};base64,${asset.base64}`;
      if (dataUrl.length > 750_000) {
        setErrorMsg('Selected image is too large. Please choose a smaller photo.');
        return;
      }
      setPrescriptionImage(dataUrl);
    } catch {
      setErrorMsg('Could not open image picker.');
    }
  };

  const createMutation = useCreateReservationMutation();

  const parsedQty = Number(quantityText);
  const qtyValid = Number.isInteger(parsedQty) && parsedQty >= 1 && parsedQty <= 20;
  const needsReconfirm = (priceChanged || stockDropped) && !reconfirmedChanges;

  const handleSignInToReserve = () => {
    if (!params.inventoryId) return;
    setPendingAuthAction({
      type: 'reserve',
      params: {
        inventoryId: params.inventoryId,
        medicineId: params.medicineId,
        medicineName: liveMedicineName,
        pharmacyName: params.pharmacyName,
        price: unitPrice > 0 ? String(unitPrice) : params.price,
        availableQty: String(liveAvailable),
        quantity: qtyValid ? parsedQty : 1,
      },
    });
    router.push('/(auth)/login');
  };

  const handleConfirmReserve = async () => {
    if (submittingRef.current || createMutation.isPending) return;
    setErrorMsg(null);

    if (!isAuthenticatedCustomer) {
      setErrorMsg('Please sign in with a customer account to reserve stock.');
      return;
    }
    if (!params.inventoryId) {
      setErrorMsg('Missing inventory listing ID.');
      return;
    }
    if (isOutOfStock || isUnavailable) {
      setErrorMsg('This listing is currently out of stock or unavailable.');
      return;
    }
    if (needsReconfirm) {
      setErrorMsg('Please confirm the updated price or stock availability before reserving.');
      return;
    }
    if (!qtyValid) {
      setErrorMsg('Quantity must be a whole number between 1 and 20.');
      return;
    }
    if (parsedQty > maxAvailable) {
      setErrorMsg(`Only ${maxAvailable} unit(s) currently available.`);
      return;
    }

    submittingRef.current = true;
    try {
      const created = await createMutation.mutateAsync({
        inventory_id: params.inventoryId,
        quantity: parsedQty,
        notes: notes.trim(),
        ...(prescriptionImage ? { prescription_image: prescriptionImage } : {}),
      });
      router.replace(`/(customer)/reservation/${created.id}`);
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not create reservation.'));
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Lock size={18} color={colors.primary} />
            <Text style={styles.title}>Reserve Medicine with StockProof</Text>
          </View>
          <Text style={styles.subtitle}>
            Reserving locks stock at the pharmacy counter until the server expiration timestamp.
          </Text>

          <View style={styles.summaryBox}>
            <Text style={styles.medName}>{liveMedicineName}</Text>
            <Text style={styles.phmName}>
              {liveListing
                ? `${liveListing.parent_org_name} (${liveListing.branch_name})`
                : (params.pharmacyName ?? 'Verified Pharmacy')}
            </Text>
            <Text style={styles.meta}>
              Unit price: ${unitPrice.toFixed(2)} · Available:{' '}
              {liveListing ? liveListing.available_qty : (params.availableQty ?? '—')}
            </Text>
          </View>

          {isUnavailable || isOutOfStock ? (
            <StatusBanner
              variant="error"
              message="Live stock check shows this listing is currently out of stock or unavailable."
            />
          ) : null}

          {needsReconfirm && !isOutOfStock && !isUnavailable ? (
            <View style={{ gap: spacing.xs }}>
              <StatusBanner
                variant="info"
                message={`Live inventory updated: $${unitPrice.toFixed(2)}/unit · ${liveAvailable} available. Please confirm to proceed.`}
              />
              <PrimaryButton
                title="Confirm Updated Terms"
                variant="outline"
                onPress={() => setReconfirmedChanges(true)}
              />
            </View>
          ) : null}

          <View style={styles.qtyPresetsRow}>
            {[1, 2, 5, 10]
              .filter((n) => n <= maxAvailable)
              .map((preset) => {
                const active = parsedQty === preset;
                return (
                  <Pressable
                    key={preset}
                    onPress={() => setQuantityText(String(preset))}
                    style={[styles.qtyPresetChip, active && styles.qtyPresetChipActive]}
                  >
                    <Text style={[styles.qtyPresetText, active && styles.qtyPresetTextActive]}>
                      {preset}
                    </Text>
                  </Pressable>
                );
              })}
          </View>

          <FormInput
            label="Quantity (1–20)"
            required
            keyboardType="number-pad"
            value={quantityText}
            onChangeText={(text) => setQuantityText(text.replace(/\D/g, ''))}
            helperText={`Maximum 20 units per reservation (currently ${maxAvailable} available).`}
          />

          <FormInput
            label="Pickup Notes (optional)"
            placeholder="e.g. Will pick up within 30 minutes"
            value={notes}
            onChangeText={setNotes}
            maxLength={240}
          />

          <View style={styles.rxBox}>
            <Text style={styles.rxLabel}>Prescription Image (Optional)</Text>
            <View style={styles.rxActions}>
              <Pressable
                onPress={() => void handlePickPrescription('library')}
                style={styles.rxBtn}
              >
                <ImagePlus size={16} color={colors.primaryDark} />
                <Text style={styles.rxBtnText}>Gallery</Text>
              </Pressable>
              <Pressable
                onPress={() => void handlePickPrescription('camera')}
                style={styles.rxBtn}
              >
                <Camera size={16} color={colors.primaryDark} />
                <Text style={styles.rxBtnText}>Camera</Text>
              </Pressable>
            </View>
            {prescriptionImage ? (
              <View style={styles.rxPreviewWrap}>
                <Image
                  source={{ uri: prescriptionImage }}
                  style={styles.rxPreview}
                  resizeMode="contain"
                />
                <Pressable onPress={() => setPrescriptionImage('')}>
                  <Text style={styles.rxRemoveText}>Remove Prescription</Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          {qtyValid && unitPrice > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Estimated Total</Text>
              <Text style={styles.totalValue}>${(unitPrice * parsedQty).toFixed(2)}</Text>
            </View>
          ) : null}

          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}

          {!isAuthenticatedCustomer ? (
            <View style={{ gap: spacing.xs }}>
              <StatusBanner
                variant="info"
                message="Sign in or create a customer account to lock this stock."
              />
              <PrimaryButton
                title="Sign In to Reserve"
                onPress={handleSignInToReserve}
              />
            </View>
          ) : (
            <PrimaryButton
              title="Confirm Stock Lock"
              onPress={() => void handleConfirmReserve()}
              loading={createMutation.isPending}
              disabled={
                createMutation.isPending ||
                isOutOfStock ||
                isUnavailable ||
                needsReconfirm
              }
            />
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
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  title: {
    ...typography.h2,
    color: colors.text,
    flex: 1,
  },
  subtitle: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  summaryBox: {
    backgroundColor: colors.raisedSurface,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  medName: {
    ...typography.h3,
    color: colors.text,
  },
  phmName: {
    ...typography.body,
    color: colors.textSecondary,
  },
  meta: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '600',
  },
  qtyPresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
  },
  qtyPresetChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  qtyPresetChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  qtyPresetText: {
    ...typography.label,
    color: colors.text,
  },
  qtyPresetTextActive: {
    color: colors.white,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  totalLabel: {
    ...typography.label,
    color: colors.textSecondary,
  },
  totalValue: {
    ...typography.h2,
    color: colors.primaryDark,
  },
  rxBox: {
    gap: spacing.xs + 2,
  },
  rxLabel: {
    ...typography.label,
    color: colors.text,
  },
  rxActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  rxBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.raisedSurface,
  },
  rxBtnText: {
    ...typography.label,
    color: colors.primaryDark,
  },
  rxPreviewWrap: {
    marginTop: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.raisedSurface,
    padding: spacing.sm,
    alignItems: 'center',
    gap: spacing.xs,
  },
  rxPreview: {
    width: '100%',
    height: 160,
    borderRadius: radius.sm,
  },
  rxRemoveText: {
    ...typography.caption,
    color: colors.error,
    fontWeight: '600',
  },
});
