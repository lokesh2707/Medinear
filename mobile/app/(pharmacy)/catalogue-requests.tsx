import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FolderPlus, Pill } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../src/api/client';
import { EmptyStateCard } from '../../src/components/EmptyStateCard';
import { FormInput } from '../../src/components/FormInput';
import { PrimaryButton } from '../../src/components/PrimaryButton';
import { StatusBadge, type BadgeTone } from '../../src/components/StatusBadge';
import { StatusBanner } from '../../src/components/StatusBanner';
import { usePharmacyBranch } from '../../src/features/pharmacy/branch/branchStore';
import { usePharmacyDashboardQuery } from '../../src/hooks/usePharmacyQueries';
import { pharmacyService } from '../../src/services/pharmacy.service';
import type { CatalogueRequestStatus } from '../../src/types/pharmacy.types';
import { colors } from '../../src/theme/colors';
import { radius, spacing } from '../../src/theme/spacing';
import { typography } from '../../src/theme/typography';

function statusTone(status: CatalogueRequestStatus): BadgeTone {
  switch (status) {
    case 'approved':
      return 'success';
    case 'in_review':
      return 'warning';
    case 'changes_requested':
      return 'primary';
    case 'rejected':
      return 'error';
    default:
      return 'neutral';
  }
}

export default function CatalogueRequestsScreen() {
  const { selectedBranchId } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);

  const [catId, setCatId] = useState('');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');

  const [medId, setMedId] = useState('');
  const [brandName, setBrandName] = useState('');
  const [moleculeName, setMoleculeName] = useState('');
  const [categoryKey, setCategoryKey] = useState('');
  const [strength, setStrength] = useState('');
  const [dosageForm, setDosageForm] = useState('Tablet');
  const [packSize, setPackSize] = useState('10 Tablets');
  const [mrp, setMrp] = useState('');
  const [barcode, setBarcode] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [rxRequired, setRxRequired] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const categories = dashboardQuery.data?.categories ?? [];
  const categoryRequests = dashboardQuery.data?.categoryRequests ?? [];
  const medicineRequests = dashboardQuery.data?.medicineRequests ?? [];

  const handleSaveCategory = async (status: 'draft' | 'in_review') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (!catName.trim()) {
      setErrorMsg('Enter a category name first.');
      return;
    }
    setSubmitting(true);
    try {
      if (catId) {
        await pharmacyService.updateCategoryRequest(catId, {
          name: catName.trim(),
          description: catDesc.trim(),
          status,
        });
      } else {
        await pharmacyService.createCategoryRequest({
          pharmacy_id: selectedBranchId ?? undefined,
          name: catName.trim(),
          description: catDesc.trim(),
          status,
        });
      }
      setCatId('');
      setCatName('');
      setCatDesc('');
      setSuccessMsg(
        status === 'draft'
          ? 'Category saved as draft.'
          : 'Category submitted for Super Admin approval.'
      );
      void dashboardQuery.refetch();
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not submit category.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveMedicine = async (status: 'draft' | 'in_review') => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (
      !brandName.trim() ||
      !moleculeName.trim() ||
      !categoryKey ||
      !strength.trim() ||
      !dosageForm.trim() ||
      !barcode.trim() ||
      !Number(mrp)
    ) {
      setErrorMsg('Fill in brand, molecule, category, strength, dosage form, MRP, and barcode.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        pharmacy_id: selectedBranchId ?? undefined,
        brand_name: brandName.trim(),
        molecule_name: moleculeName.trim(),
        category_id: categoryKey.startsWith('cat:') ? categoryKey.slice(4) : '',
        category_request_id: categoryKey.startsWith('creq:') ? categoryKey.slice(5) : '',
        strength: strength.trim(),
        dosage_form: dosageForm.trim(),
        pack_size: packSize.trim() || '10 Tablets',
        mrp: Number(mrp),
        barcode: barcode.trim(),
        manufacturer: manufacturer.trim(),
        rx_required: rxRequired,
        status,
      };
      if (medId) {
        await pharmacyService.updateMedicineRequest(medId, payload);
      } else {
        await pharmacyService.createMedicineRequest(payload);
      }
      setMedId('');
      setBrandName('');
      setMoleculeName('');
      setCategoryKey('');
      setStrength('');
      setDosageForm('Tablet');
      setPackSize('10 Tablets');
      setMrp('');
      setBarcode('');
      setManufacturer('');
      setRxRequired(false);
      setSuccessMsg(
        status === 'draft'
          ? 'Medicine saved as draft.'
          : 'Medicine submitted for Super Admin approval.'
      );
      void dashboardQuery.refetch();
    } catch (err) {
      setErrorMsg(extractApiErrorMessage(err, 'Could not submit medicine.'));
    } finally {
      setSubmitting(false);
    }
  };

  const categoryChoices = [
    ...categories.map((c) => ({ key: `cat:${c.id}`, label: `[Live] ${c.name}` })),
    ...categoryRequests
      .filter((cr) => cr.status !== 'rejected' && cr.status !== 'approved')
      .map((cr) => ({ key: `creq:${cr.id}`, label: `[Submitted] ${cr.name}` })),
  ];

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          {successMsg ? <StatusBanner variant="success" message={successMsg} /> : null}
          {errorMsg ? <StatusBanner variant="error" message={errorMsg} /> : null}

          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <FolderPlus size={18} color={colors.primary} />
              <Text style={styles.cardTitle}>
                {catId ? 'Edit Category Submission' : '1. Submit New Medicine Category'}
              </Text>
            </View>
            <FormInput
              label="Category Name"
              required
              placeholder="e.g. Analgesics & Fever"
              value={catName}
              onChangeText={setCatName}
            />
            <FormInput
              label="Description (Optional)"
              placeholder="Short description"
              value={catDesc}
              onChangeText={setCatDesc}
            />
            <View style={styles.btnRow}>
              <PrimaryButton
                title={catId ? 'Resubmit' : 'Submit for Approval'}
                onPress={() => void handleSaveCategory('in_review')}
                loading={submitting}
                style={styles.flexBtn}
              />
              <PrimaryButton
                title="Save Draft"
                variant="outline"
                onPress={() => void handleSaveCategory('draft')}
                disabled={submitting}
                style={styles.flexBtn}
              />
            </View>
          </View>

          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Pill size={18} color={colors.primary} />
              <Text style={styles.cardTitle}>
                {medId ? 'Edit Medicine Submission' : '2. Submit New Medicine for Approval'}
              </Text>
            </View>

            <FormInput
              label="Brand Name"
              required
              placeholder="e.g. Dolo 650"
              value={brandName}
              onChangeText={setBrandName}
            />
            <FormInput
              label="Generic Molecule"
              required
              placeholder="e.g. Paracetamol"
              value={moleculeName}
              onChangeText={setMoleculeName}
            />

            <Text style={styles.fieldLabel}>Category *</Text>
            {categoryChoices.length === 0 ? (
              <Text style={styles.helperText}>
                Submit a category above first, then select it here.
              </Text>
            ) : (
              <View style={styles.chipsWrap}>
                {categoryChoices.map((opt) => {
                  const active = categoryKey === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setCategoryKey(opt.key)}
                      style={[styles.chip, active && styles.chipActive]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}

            <View style={styles.row}>
              <View style={styles.half}>
                <FormInput
                  label="Strength"
                  required
                  placeholder="650 mg"
                  value={strength}
                  onChangeText={setStrength}
                />
              </View>
              <View style={styles.half}>
                <FormInput
                  label="Dosage Form"
                  required
                  placeholder="Tablet"
                  value={dosageForm}
                  onChangeText={setDosageForm}
                />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.half}>
                <FormInput
                  label="Pack Size"
                  placeholder="15 Tablets"
                  value={packSize}
                  onChangeText={setPackSize}
                />
              </View>
              <View style={styles.half}>
                <FormInput
                  label="MRP ($)"
                  required
                  keyboardType="decimal-pad"
                  placeholder="46.00"
                  value={mrp}
                  onChangeText={setMrp}
                />
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.half}>
                <FormInput
                  label="Barcode / SKU"
                  required
                  placeholder="8901058000012"
                  value={barcode}
                  onChangeText={setBarcode}
                />
              </View>
              <View style={styles.half}>
                <FormInput
                  label="Manufacturer"
                  placeholder="Micro Labs"
                  value={manufacturer}
                  onChangeText={setManufacturer}
                />
              </View>
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Prescription Required (Rx)</Text>
              <Switch
                value={rxRequired}
                onValueChange={setRxRequired}
                trackColor={{ true: colors.primary }}
              />
            </View>

            <View style={styles.btnRow}>
              <PrimaryButton
                title={medId ? 'Resubmit' : 'Submit Medicine'}
                onPress={() => void handleSaveMedicine('in_review')}
                loading={submitting}
                style={styles.flexBtn}
              />
              <PrimaryButton
                title="Save Draft"
                variant="outline"
                onPress={() => void handleSaveMedicine('draft')}
                disabled={submitting}
                style={styles.flexBtn}
              />
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>My Catalogue Submissions</Text>
            {categoryRequests.length === 0 && medicineRequests.length === 0 ? (
              <EmptyStateCard
                title="No submissions yet"
                message="Submitted categories and medicines appear here with live Super Admin review status."
              />
            ) : (
              <>
                {categoryRequests.map((cr) => (
                  <View key={cr.id} style={styles.subItem}>
                    <View style={styles.subTop}>
                      <Text style={styles.subTitle}>[Category] {cr.name}</Text>
                      <StatusBadge
                        label={cr.status.replace('_', ' ').toUpperCase()}
                        tone={statusTone(cr.status)}
                      />
                    </View>
                    {cr.review_notes ? (
                      <Text style={styles.subNote}>Note: {cr.review_notes}</Text>
                    ) : null}
                    {(cr.status === 'draft' || cr.status === 'changes_requested') && (
                      <PrimaryButton
                        title="Edit & Resubmit"
                        variant="secondary"
                        onPress={() => {
                          setCatId(cr.id);
                          setCatName(cr.name);
                          setCatDesc(cr.description || '');
                        }}
                      />
                    )}
                  </View>
                ))}

                {medicineRequests.map((mr) => (
                  <View key={mr.id} style={styles.subItem}>
                    <View style={styles.subTop}>
                      <Text style={styles.subTitle}>
                        [Medicine] {mr.brand_name} ({mr.strength})
                      </Text>
                      <StatusBadge
                        label={mr.status.replace('_', ' ').toUpperCase()}
                        tone={statusTone(mr.status)}
                      />
                    </View>
                    <Text style={styles.subMeta}>
                      {mr.molecule_name} · {mr.category_name} · MRP ${mr.mrp}
                    </Text>
                    {mr.review_notes ? (
                      <Text style={styles.subNote}>Note: {mr.review_notes}</Text>
                    ) : null}
                    {(mr.status === 'draft' || mr.status === 'changes_requested') && (
                      <PrimaryButton
                        title="Edit & Resubmit"
                        variant="secondary"
                        onPress={() => {
                          setMedId(mr.id);
                          setBrandName(mr.brand_name);
                          setMoleculeName(mr.molecule_name);
                          setCategoryKey(
                            mr.category_id
                              ? `cat:${mr.category_id}`
                              : mr.category_request_id
                              ? `creq:${mr.category_request_id}`
                              : ''
                          );
                          setStrength(mr.strength);
                          setDosageForm(mr.dosage_form);
                          setPackSize(mr.pack_size || '10 Tablets');
                          setMrp(String(mr.mrp));
                          setBarcode(mr.barcode);
                          setManufacturer(mr.manufacturer || '');
                          setRxRequired(Boolean(mr.rx_required));
                        }}
                      />
                    )}
                  </View>
                ))}
              </>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  container: { padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxxl },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  cardTitle: { ...typography.h3, color: colors.text },
  btnRow: { flexDirection: 'row', gap: spacing.sm },
  flexBtn: { flex: 1 },
  fieldLabel: { ...typography.label, color: colors.text },
  helperText: { ...typography.caption, color: colors.textMuted, marginBottom: spacing.sm },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  chip: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { ...typography.caption, color: colors.text },
  chipTextActive: { color: colors.white, fontWeight: '600' },
  row: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
  },
  switchLabel: { ...typography.bodyMedium, color: colors.text },
  subItem: {
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.background,
    gap: spacing.xs,
  },
  subTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
  subTitle: { ...typography.bodyMedium, color: colors.text, flex: 1 },
  subMeta: { ...typography.caption, color: colors.textSecondary },
  subNote: { ...typography.caption, color: colors.primaryDark },
});
