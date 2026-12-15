import React, { useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Check, Layers } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { FormInput } from '../../../src/components/FormInput';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import {
  useAddBatchMutation,
  usePharmacyDashboardQuery,
} from '../../../src/hooks/usePharmacyQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function AddBatchScreen() {
  const router = useRouter();
  const { selectedBranchId } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);
  const addBatchMutation = useAddBatchMutation();

  const inventory = dashboardQuery.data?.inventory ?? [];
  const [selectedInventoryId, setSelectedInventoryId] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [manufactureDate, setManufactureDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const handleSubmit = async () => {
    if (submittingRef.current || addBatchMutation.isPending) return;
    setErrorMsg(null);

    const qty = Number(qtyText);
    if (!selectedInventoryId) {
      setErrorMsg('Select an inventory SKU.');
      return;
    }
    if (!batchNumber.trim()) {
      setErrorMsg('Batch number is required.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryDate.trim())) {
      setErrorMsg('Expiry date must be in YYYY-MM-DD format.');
      return;
    }
    if (!Number.isInteger(qty) || qty < 1) {
      setErrorMsg('Quantity must be a positive whole number.');
      return;
    }

    submittingRef.current = true;
    try {
      await addBatchMutation.mutateAsync({
        inventory_id: selectedInventoryId,
        batch_number: batchNumber.trim(),
        manufacture_date: manufactureDate.trim() || undefined,
        expiry_date: expiryDate.trim(),
        quantity: qty,
      });
      router.back();
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not add batch.'));
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <Layers size={18} color={colors.primary} />
            <Text style={styles.title}>Add Medicine Batch</Text>
          </View>

          <Text style={styles.label}>Select Inventory SKU *</Text>
          {inventory.length === 0 ? (
            <Text style={styles.emptyText}>
              No inventory SKUs in this branch. Add a medicine SKU first.
            </Text>
          ) : (
            <View style={styles.skuList}>
              {inventory.map((inv) => {
                const selected = selectedInventoryId === inv.id;
                return (
                  <Pressable
                    key={inv.id}
                    onPress={() => setSelectedInventoryId(inv.id)}
                    style={[styles.skuRow, selected && styles.skuRowActive]}
                  >
                    <Text style={styles.skuName}>
                      {inv.brand_name} ({inv.strength})
                    </Text>
                    {selected ? <Check size={16} color={colors.primaryDark} /> : null}
                  </Pressable>
                );
              })}
            </View>
          )}

          <FormInput
            label="Batch Number"
            required
            placeholder="e.g. LOT-2026-09"
            value={batchNumber}
            onChangeText={setBatchNumber}
          />
          <FormInput
            label="Manufacture Date (YYYY-MM-DD)"
            placeholder="e.g. 2026-01-10"
            value={manufactureDate}
            onChangeText={setManufactureDate}
          />
          <FormInput
            label="Expiry Date (YYYY-MM-DD)"
            required
            placeholder="e.g. 2027-06-30"
            value={expiryDate}
            onChangeText={setExpiryDate}
          />
          <FormInput
            label="Batch Quantity"
            required
            keyboardType="number-pad"
            placeholder="e.g. 50"
            value={qtyText}
            onChangeText={setQtyText}
          />

          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}

          <PrimaryButton
            title="Save Batch"
            onPress={() => void handleSubmit()}
            loading={addBatchMutation.isPending}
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
    gap: spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  title: {
    ...typography.h2,
    color: colors.text,
  },
  label: {
    ...typography.label,
    color: colors.text,
  },
  emptyText: {
    ...typography.caption,
    color: colors.textMuted,
  },
  skuList: {
    gap: spacing.xs,
    marginBottom: spacing.sm,
  },
  skuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  skuRowActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  skuName: {
    ...typography.label,
    color: colors.text,
  },
});
