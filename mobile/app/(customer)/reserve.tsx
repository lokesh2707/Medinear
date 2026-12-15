import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Lock } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { FormInput } from '../../src/components/FormInput';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBanner } from '../../src/components/StatusBanner';
import { useCreateReservationMutation } from '../../src/hooks/useCustomerQueries';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

export default function CreateReservationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    inventoryId: string;
    medicineName?: string;
    pharmacyName?: string;
    price?: string;
    availableQty?: string;
  }>();

  const maxAvailable = Math.min(20, Math.max(1, Number(params.availableQty) || 20));
  const unitPrice = Number(params.price) || 0;

  const [quantityText, setQuantityText] = useState('1');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const createMutation = useCreateReservationMutation();

  const parsedQty = Number(quantityText);
  const qtyValid = Number.isInteger(parsedQty) && parsedQty >= 1 && parsedQty <= 20;

  const handleConfirmReserve = async () => {
    if (submittingRef.current || createMutation.isPending) return;
    setErrorMsg(null);

    if (!params.inventoryId) {
      setErrorMsg('Missing inventory listing ID.');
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
            <Text style={styles.medName}>{params.medicineName || 'Selected Medicine'}</Text>
            <Text style={styles.phmName}>{params.pharmacyName || 'Verified Pharmacy'}</Text>
            <Text style={styles.meta}>
              Unit price: ${unitPrice.toFixed(2)} · Available: {params.availableQty ?? '—'}
            </Text>
          </View>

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

          {qtyValid && unitPrice > 0 ? (
            <View style={styles.totalRow}>
              <Text style={styles.totalLabel}>Estimated Total</Text>
              <Text style={styles.totalValue}>${(unitPrice * parsedQty).toFixed(2)}</Text>
            </View>
          ) : null}

          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}

          <PrimaryButton
            title="Confirm Stock Lock"
            onPress={() => void handleConfirmReserve()}
            loading={createMutation.isPending}
            disabled={createMutation.isPending}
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
});
