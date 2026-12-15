import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { ChevronRight, PackagePlus, Search, ShieldCheck, X } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../src/api/client';
import { PrimaryButton } from '../../../src/components/PrimaryButton';
import { StatusBanner } from '../../../src/components/StatusBanner';
import { BranchSelectorBar } from '../../../src/features/pharmacy/branch/BranchSelectorBar';
import { usePharmacyBranch } from '../../../src/features/pharmacy/branch/branchStore';
import {
  useConfirmStockMutation,
  usePharmacyDashboardQuery,
} from '../../../src/hooks/usePharmacyQueries';
import { colors } from '../../../src/theme/colors';
import { radius, spacing } from '../../../src/theme/spacing';
import { typography } from '../../../src/theme/typography';

type InventoryFilter = 'all' | 'low_stock' | 'out_of_stock' | 'needs_confirm';

export default function PharmacyInventoryScreen() {
  const router = useRouter();
  const { selectedBranchId } = usePharmacyBranch();
  const dashboardQuery = usePharmacyDashboardQuery(selectedBranchId);
  const confirmMutation = useConfirmStockMutation();

  const [queryText, setQueryText] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [filter, setFilter] = useState<InventoryFilter>('all');
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);

  const inventory = dashboardQuery.data?.inventory ?? [];

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const item of inventory) {
      if (item.category_name) set.add(item.category_name);
    }
    return ['all', ...Array.from(set).sort()];
  }, [inventory]);

  const filteredInventory = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return inventory.filter((item) => {
      if (selectedCategory !== 'all' && item.category_name !== selectedCategory) return false;
      if (filter === 'low_stock' && !item.is_low_stock) return false;
      if (filter === 'out_of_stock' && item.available_qty > 0) return false;
      if (filter === 'needs_confirm' && item.confirmation_status === 'confirmed') return false;
      if (q) {
        const hay = `${item.brand_name} ${item.molecule_name} ${item.barcode} ${item.strength}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [inventory, selectedCategory, filter, queryText]);

  const handleQuickConfirm = async (inventoryId: string) => {
    if (confirmMutation.isPending) return;
    setFeedbackError(null);
    setConfirmingId(inventoryId);
    try {
      await confirmMutation.mutateAsync({ inventoryId });
    } catch (err) {
      setFeedbackError(extractApiErrorMessage(err, 'Stock confirmation failed.'));
    } finally {
      setConfirmingId(null);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.controlsWrap}>
        <BranchSelectorBar />

        <View style={styles.searchRow}>
          <View style={styles.searchBar}>
            <Search size={17} color={colors.textMuted} />
            <TextInput
              value={queryText}
              onChangeText={setQueryText}
              placeholder="Search SKU, molecule, barcode..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              style={styles.searchInput}
            />
            {queryText.length > 0 ? (
              <Pressable onPress={() => setQueryText('')} hitSlop={8}>
                <X size={17} color={colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
          <Pressable
            onPress={() => router.push('/(pharmacy)/inventory/add')}
            style={styles.addBtn}
            accessibilityLabel="Add inventory SKU"
          >
            <PackagePlus size={18} color={colors.white} />
          </Pressable>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {(
            [
              { key: 'all', label: 'All' },
              { key: 'low_stock', label: 'Low Stock' },
              { key: 'out_of_stock', label: 'Out of Stock' },
              { key: 'needs_confirm', label: 'Needs Confirm' },
            ] as const
          ).map((f) => (
            <Pressable
              key={f.key}
              onPress={() => setFilter(f.key)}
              style={[styles.chip, filter === f.key && styles.chipActive]}
            >
              <Text style={[styles.chipText, filter === f.key && styles.chipTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {categories.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {categories.map((cat) => (
              <Pressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[styles.chipSmall, selectedCategory === cat && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    selectedCategory === cat && styles.chipTextActive,
                  ]}
                >
                  {cat === 'all' ? 'All Categories' : cat}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        {feedbackError ? <StatusBanner variant="error" message={feedbackError} /> : null}
      </View>

      {dashboardQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.centerText}>Loading branch inventory…</Text>
        </View>
      ) : dashboardQuery.isError ? (
        <View style={styles.errorBox}>
          <StatusBanner
            variant="error"
            message={extractApiErrorMessage(dashboardQuery.error, 'Could not load inventory.')}
          />
          <PrimaryButton title="Retry" onPress={() => void dashboardQuery.refetch()} />
        </View>
      ) : (
        <FlatList
          data={filteredInventory}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          refreshing={dashboardQuery.isRefetching}
          onRefresh={() => void dashboardQuery.refetch()}
          renderItem={({ item }) => {
            const isConfirmed = item.confirmation_status === 'confirmed';
            const isFresh = item.freshness?.label === 'Fresh';

            return (
              <Pressable
                onPress={() => router.push(`/(pharmacy)/inventory/${item.id}`)}
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              >
                <View style={styles.topRow}>
                  <View style={styles.titleWrap}>
                    <Text style={styles.brandName}>{item.brand_name}</Text>
                    <Text style={styles.metaSub}>
                      {item.molecule_name} · {item.strength} · {item.dosage_form}
                    </Text>
                  </View>
                  <View style={styles.priceCol}>
                    <Text style={styles.price}>${Number(item.price).toFixed(2)}</Text>
                    <Text style={styles.mrp}>MRP ${Number(item.mrp).toFixed(2)}</Text>
                  </View>
                </View>

                <View style={styles.qtyRow}>
                  <Text style={styles.qtyText}>
                    Avail {item.available_qty} / Total {item.total_qty}
                    {item.locked_qty > 0 ? ` (${item.locked_qty} locked)` : ''}
                  </Text>
                  <View
                    style={[
                      styles.statusPill,
                      isConfirmed && isFresh
                        ? { backgroundColor: colors.successSoft }
                        : { backgroundColor: colors.warningSoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        isConfirmed && isFresh
                          ? { color: colors.success }
                          : { color: colors.warning },
                      ]}
                    >
                      {item.confirmation_status} · {item.freshness?.label ?? 'Unverified'}
                    </Text>
                  </View>
                </View>

                <View style={styles.footerRow}>
                  <Pressable
                    onPress={() => void handleQuickConfirm(item.id)}
                    disabled={confirmingId === item.id}
                    style={styles.confirmBtn}
                  >
                    <ShieldCheck size={14} color={colors.primaryDark} />
                    <Text style={styles.confirmBtnText}>
                      {confirmingId === item.id ? 'Confirming…' : 'Confirm Shelf'}
                    </Text>
                  </Pressable>
                  <View style={styles.editLink}>
                    <Text style={styles.editLinkText}>Edit / Delete</Text>
                    <ChevronRight size={14} color={colors.textMuted} />
                  </View>
                </View>
              </Pressable>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No inventory items match</Text>
              <Text style={styles.emptyCopy}>
                Add a medicine SKU to this branch or adjust your filters.
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  controlsWrap: {
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    gap: spacing.sm,
  },
  searchRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    ...typography.body,
    color: colors.text,
  },
  addBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipRow: {
    gap: spacing.xs + 2,
    paddingVertical: 2,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.raisedSurface,
  },
  chipSmall: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.raisedSurface,
  },
  chipActive: {
    backgroundColor: colors.primary,
  },
  chipText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.white,
  },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  centerText: {
    ...typography.body,
    color: colors.textSecondary,
  },
  errorBox: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  listContent: {
    padding: spacing.lg,
    flexGrow: 1,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    marginBottom: spacing.md,
    gap: spacing.sm + 2,
  },
  pressed: {
    opacity: 0.9,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  titleWrap: {
    flex: 1,
    gap: 2,
  },
  brandName: {
    ...typography.h3,
    color: colors.text,
  },
  metaSub: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  priceCol: {
    alignItems: 'flex-end',
  },
  price: {
    ...typography.h3,
    color: colors.primaryDark,
  },
  mrp: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
  },
  qtyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    flexWrap: 'wrap',
  },
  qtyText: {
    ...typography.label,
    color: colors.text,
  },
  statusPill: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  statusText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '600',
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.md,
  },
  confirmBtnText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '700',
  },
  editLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  editLinkText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    gap: spacing.sm,
  },
  emptyTitle: {
    ...typography.h3,
    color: colors.text,
  },
  emptyCopy: {
    ...typography.body,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
