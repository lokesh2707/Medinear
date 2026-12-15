import React, { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Check, PackagePlus } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { FormInput } from '../../../src/components/FormInput';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import {
  useAddInventoryMutation,
  usePharmacyDashboardQuery,
} from '../../../src/hooks/usePharmacyQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

export default function AddInventoryScreen() {
  const router = useRouter();
  const { selectedBranchId, activeBranch } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);
  const addMutation = useAddInventoryMutation();

  const [selectedMedicineId, setSelectedMedicineId] = useState<string>('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [priceText, setPriceText] = useState('');
  const [qtyText, setQtyText] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [mfgDate, setMfgDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const existingMedIds = useMemo(
    () => new Set((dashboardQuery.data?.inventory ?? []).map((i) => i.medicine_id)),
    [dashboardQuery.data?.inventory]
  );

  const availableCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    return (dashboardQuery.data?.masterCatalog ?? []).filter((m) => {
      if (existingMedIds.has(m.id)) return false;
      if (!q) return true;
      return `${m.brand_name} ${m.molecule_name} ${m.barcode}`.toLowerCase().includes(q);
    });
  }, [dashboardQuery.data?.masterCatalog, existingMedIds, catalogSearch]);

  const handleSubmit = async () => {
    if (submittingRef.current || addMutation.isPending) return;
    setErrorMsg(null);

    if (!selectedBranchId) {
      setErrorMsg('No active branch selected.');
      return;
    }
    if (!selectedMedicineId) {
      setErrorMsg('Please select a medicine from the master catalog.');
      return;
    }

    const price = Number(priceText);
    const quantity = Number(qtyText);
    if (!Number.isFinite(price) || price <= 0) {
      setErrorMsg('Selling price must be a positive number.');
      return;
    }
    if (!Number.isInteger(quantity) || quantity < 0) {
      setErrorMsg('Quantity must be a non-negative whole number.');
      return;
    }
    if ((batchNumber.trim() && !expiryDate.trim()) || (!batchNumber.trim() && expiryDate.trim())) {
      setErrorMsg('Provide both Batch Number and Expiry Date (YYYY-MM-DD), or leave both blank.');
      return;
    }

    submittingRef.current = true;
    try {
      await addMutation.mutateAsync({
        pharmacy_id: selectedBranchId,
        medicine_id: selectedMedicineId,
        price,
        quantity,
        batch_number: batchNumber.trim() || undefined,
        manufacture_date: mfgDate.trim() || undefined,
        expiry_date: expiryDate.trim() || undefined,
      });
      router.back();
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not add inventory SKU.'));
    } finally {
      submittingRef.current = false;
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <View style={styles.headerRow}>
            <PackagePlus size={18} color={colors.primary} />
            <Text style={styles.title}>
              Add SKU to {activeBranch?.branch_name ?? 'Branch'}
            </Text>
          </View>

          <FormInput
            label="Filter Master Catalog"
            placeholder="Search brand, molecule, or barcode..."
            value={catalogSearch}
            onChangeText={setCatalogSearch}
          />

          <Text style={styles.sectionLabel}>Select Medicine *</Text>
          {availableCatalog.length === 0 ? (
            <Text style={styles.emptyText}>
              All matching catalog medicines are already in this branch inventory.
            </Text>
          ) : (
            <View style={styles.catalogList}>
              {availableCatalog.slice(0, 12).map((med) => {
                const selected = selectedMedicineId === med.id;
                return (
                  <Pressable
                    key={med.id}
                    onPress={() => {
                      setSelectedMedicineId(med.id);
                      if (!priceText) setPriceText(String(med.mrp));
                    }}
                    style={[styles.catalogRow, selected && styles.catalogRowActive]}
                  >
                    <View style={styles.catalogInfo}>
                      <Text style={styles.catalogBrand}>{med.brand_name}</Text>
                      <Text style={styles.catalogSub}>
                        {med.molecule_name} · {med.strength} · MRP ${med.mrp.toFixed(2)}
                      </Text>
                    </View>
                    {selected ? <Check size={16} color={colors.primaryDark} /> : null}
                  </Pressable>
                );
              })}
            </View>
          )}

          <FormInput
            label="Selling Price"
            required
            keyboardType="decimal-pad"
            placeholder="e.g. 14.50"
            value={priceText}
            onChangeText={setPriceText}
          />
          <FormInput
            label="Initial Quantity"
            required
            keyboardType="number-pad"
            placeholder="e.g. 25"
            value={qtyText}
            onChangeText={setQtyText}
          />

          <Text style={styles.optionalHeading}>Optional Initial Batch</Text>
          <FormInput
            label="Batch Number"
            placeholder="e.g. B-2026-01"
            value={batchNumber}
            onChangeText={setBatchNumber}
          />
          <FormInput
            label="Manufacture Date (YYYY-MM-DD)"
            placeholder="e.g. 2026-01-15"
            value={mfgDate}
            onChangeText={setMfgDate}
          />
          <FormInput
            label="Expiry Date (YYYY-MM-DD)"
            placeholder="e.g. 2027-12-31"
            value={expiryDate}
            onChangeText={setExpiryDate}
          />

          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}

          <PrimaryButton
            title="Add to Branch Inventory"
            onPress={() => void handleSubmit()}
            loading={addMutation.isPending}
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
    flex: 1,
  },
  sectionLabel: {
    ...typography.label,
    color: colors.text,
  },
  emptyText: {
    ...typography.caption,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  catalogList: {
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  catalogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  catalogRowActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  catalogInfo: {
    flex: 1,
    gap: 2,
  },
  catalogBrand: {
    ...typography.label,
    color: colors.text,
  },
  catalogSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  optionalHeading: {
    ...typography.label,
    color: colors.textSecondary,
    marginTop: spacing.sm,
  },
});
