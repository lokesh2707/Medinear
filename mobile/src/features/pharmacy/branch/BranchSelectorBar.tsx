import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Building2, CheckCircle2, Clock, ShieldAlert } from 'lucide-react-native';
import { usePharmacyBranch } from './branchStore';
import { colors } from '../../../theme/colors';
import { radius, spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';

export function BranchSelectorBar() {
  const { branches, activeBranch, selectBranch } = usePharmacyBranch();

  if (branches.length === 0) {
    return null;
  }

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        <Building2 size={14} color={colors.primary} />
        <Text style={styles.label}>
          {branches.length === 1 ? 'Active Branch' : `Select Branch (${branches.length})`}
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
      >
        {branches.map((branch) => {
          const isSelected = branch.id === activeBranch?.id;
          const isVerified = branch.verification_status === 'verified';
          const isPending = branch.verification_status === 'pending';

          return (
            <Pressable
              key={branch.id}
              onPress={() => selectBranch(branch.id)}
              style={[styles.chip, isSelected && styles.chipActive]}
              accessibilityRole="button"
              accessibilityLabel={`Select branch ${branch.branch_name}`}
            >
              <Text
                style={[styles.chipTitle, isSelected && styles.chipTitleActive]}
                numberOfLines={1}
              >
                {branch.branch_name}
              </Text>
              <View style={styles.statusDotRow}>
                {isVerified ? (
                  <CheckCircle2
                    size={12}
                    color={isSelected ? colors.white : colors.success}
                  />
                ) : isPending ? (
                  <Clock size={12} color={isSelected ? colors.white : colors.warning} />
                ) : (
                  <ShieldAlert size={12} color={isSelected ? colors.white : colors.error} />
                )}
                <Text
                  style={[
                    styles.statusText,
                    isSelected && { color: colors.white },
                  ]}
                >
                  {branch.verification_status}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.xs,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    ...typography.label,
    color: colors.textSecondary,
  },
  list: {
    gap: spacing.sm,
    paddingVertical: 2,
  },
  chip: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minWidth: 130,
    gap: 2,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipTitle: {
    ...typography.label,
    color: colors.text,
  },
  chipTitleActive: {
    color: colors.white,
  },
  statusDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  statusText: {
    ...typography.caption,
    fontSize: 11,
    color: colors.textMuted,
    textTransform: 'capitalize',
  },
});
