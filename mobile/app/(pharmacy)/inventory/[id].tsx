import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ShieldCheck, Trash2 } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { FormInput } from '../../../src/components/FormInput';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import {
  useConfirmStockMutation,
  useDeleteInventoryMutation,
  usePharmacyDashboardQuery,
  useUpdateInventoryMutation,
} from '../../../src/hooks/usePharmacyQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function EditInventoryScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { selectedBranchId } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);

  const updateMutation = useUpdateInventoryMutation();
  const confirmMutation = useConfirmStockMutation();
  const deleteMutation = useDeleteInventoryMutation();

  const item = (dashboardQuery.data?.inventory ?? []).find((x) => x.id === id);

  const [priceText, setPriceText] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (item) {
      setPriceText(String(item.price));
      setQtyText(String(item.total_qty));
    }
  }, [item]);

  if (dashboardQuery.isLoading) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!item) {
    return (
      <View style={styles.errorBox}>
        <StatusBanner variant="error" message="Inventory SKU not found for the selected branch." />
        <PrimaryButton title="Back" onPress={() => router.back()} />
      </View>
    );
  }

  const handleSave = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const nextPrice = Number(priceText);
    const nextQty = Number(qtyText);

    if (!Number.isFinite(nextPrice) || nextPrice <= 0) {
      setErrorMsg('Price must be positive.');
      return;
    }
    if (!Number.isInteger(nextQty) || nextQty < item.locked_qty) {
      setErrorMsg(
        `Total stock cannot be lower than locked reservation quantity (${item.locked_qty}).`
      );
      return;
    }

    try {
      await updateMutation.mutateAsync({
        inventoryId: item.id,
        payload: {
          price: nextPrice,
          total_qty: nextQty,
          notes: notes.trim() || undefined,
        },
      });
      setSuccessMsg('Inventory updated and StockProof verified.');
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not update inventory.'));
    }
  };

  const handleConfirmShelf = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const nextQty = Number(qtyText);
    if (!Number.isInteger(nextQty) || nextQty < item.locked_qty) {
      setErrorMsg(`Confirmed count must be at least ${item.locked_qty}.`);
      return;
    }

    try {
      const res = await confirmMutation.mutateAsync({
        inventoryId: item.id,
        confirmed_qty: nextQty,
        notes: notes.trim() || undefined,
      });
      setSuccessMsg(`Shelf count confirmed. Branch reliability: ${res.reliability_score}%`);
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Stock confirmation failed.'));
    }
  };

  const handleDeletePress = () => {
    if (item.locked_qty > 0) {
      setErrorMsg(
        `Cannot remove SKU while ${item.locked_qty} unit(s) are locked by active reservations.`
      );
      return;
    }

    Alert.alert(
      'Delete Inventory SKU',
      `Remove "${item.brand_name}" (${item.strength}) and its batches from this branch?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            void deleteMutation
              .mutateAsync(item.id)
              .then(() => router.back())
              .catch((err) =>
                setErrorMsg(extractApiErrorMessage(err, 'Could not delete inventory SKU.'))
              );
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <Text style={styles.brand}>{item.brand_name}</Text>
          <Text style={styles.sub}>
            {item.molecule_name} · {item.strength} · {item.dosage_form}
          </Text>
          <Text style={styles.meta}>
            Available: {item.available_qty} · Locked: {item.locked_qty} · MRP: $
            {Number(item.mrp).toFixed(2)}
          </Text>
          <Text style={styles.meta}>
            Status: {item.confirmation_status} · Freshness: {item.freshness?.label ?? 'Unverified'}
          </Text>

          <View style={styles.divider} />

          <FormInput
            label="Selling Price"
            required
            keyboardType="decimal-pad"
            value={priceText}
            onChangeText={setPriceText}
          />
          <FormInput
            label="Total Stock Quantity"
            required
            keyboardType="number-pad"
            value={qtyText}
            onChangeText={setQtyText}
            helperText={`Minimum ${item.locked_qty} (locked by reservations).`}
          />
          <FormInput
            label="Adjustment / StockProof Notes"
            placeholder="e.g. Morning shelf recount"
            value={notes}
            onChangeText={setNotes}
            maxLength={200}
          />

          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}
          {successMsg ? <StatusBanner variant="success" message={successMsg} /> : null}

          <PrimaryButton
            title="Save Changes"
            onPress={() => void handleSave()}
            loading={updateMutation.isPending}
          />
          <PrimaryButton
            title="Confirm Shelf Count (StockProof)"
            variant="secondary"
            onPress={() => void handleConfirmShelf()}
            loading={confirmMutation.isPending}
            icon={<ShieldCheck size={17} color={colors.primaryDark} />}
          />
          <PrimaryButton
            title="Delete SKU from Branch"
            variant="danger"
            onPress={handleDeletePress}
            loading={deleteMutation.isPending}
            icon={<Trash2 size={17} color={colors.white} />}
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
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm,
  },
  brand: {
    ...typography.h2,
    color: colors.text,
  },
  sub: {
    ...typography.body,
    color: colors.textSecondary,
  },
  meta: {
    ...typography.caption,
    color: colors.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: colors.hairline,
    marginVertical: spacing.sm,
  },
});
