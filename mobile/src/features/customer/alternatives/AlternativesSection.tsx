import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, Info, Layers } from 'lucide-react-native';
import type { MedicineAlternative } from '../../../types/customer.types';
import { colors } from '../../../theme/colors';
import { radius, spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';

interface AlternativesSectionProps {
  alternatives: MedicineAlternative[];
  onSelectAlternative: (medicineId: string) => void;
}

export function AlternativesSection({
  alternatives,
  onSelectAlternative,
}: AlternativesSectionProps) {
  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <Layers size={18} color={colors.primary} />
        <Text style={styles.sectionTitle}>Listed Alternatives</Text>
      </View>

      <View style={styles.disclaimerBox}>
        <Info size={16} color={colors.primaryDark} style={styles.disclaimerIcon} />
        <Text style={styles.disclaimerText}>
          Informational only. Consult a qualified pharmacist or doctor before substituting any
          medicine.
        </Text>
      </View>

      {alternatives.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>
            No backend-listed alternatives are recorded for this medicine.
          </Text>
        </View>
      ) : (
        alternatives.map((alt) => (
          <Pressable
            key={alt.id}
            onPress={() => onSelectAlternative(alt.id)}
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            accessibilityRole="button"
            accessibilityLabel={`Open alternative ${alt.brand_name}`}
          >
            <View style={styles.cardTop}>
              <View style={styles.cardTitleWrap}>
                <Text style={styles.brandName}>{alt.brand_name}</Text>
                <Text style={styles.subText}>
                  {alt.molecule_name} · {alt.strength} · {alt.dosage_form}
                </Text>
              </View>
              <ChevronRight size={18} color={colors.textMuted} />
            </View>

            <View style={styles.badgeRow}>
              <View style={styles.eqBadge}>
                <Text style={styles.eqText}>{alt.equivalence_type}</Text>
              </View>
              <Text style={styles.priceText}>
                From ${Number(alt.lowest_price).toFixed(2)} · {alt.pharmacies_available}{' '}
                {alt.pharmacies_available === 1 ? 'branch' : 'branches'}
              </Text>
            </View>

            {alt.notes ? <Text style={styles.notesText}>{alt.notes}</Text> : null}
          </Pressable>
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionTitle: {
    ...typography.h2,
    color: colors.text,
  },
  disclaimerBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  disclaimerIcon: {
    marginTop: 2,
  },
  disclaimerText: {
    flex: 1,
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '500',
    lineHeight: 18,
  },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm,
  },
  pressed: {
    opacity: 0.9,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardTitleWrap: {
    flex: 1,
    gap: 2,
  },
  brandName: {
    ...typography.h3,
    color: colors.text,
  },
  subText: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  eqBadge: {
    backgroundColor: colors.raisedSurface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  eqText: {
    ...typography.caption,
    color: colors.text,
    fontWeight: '600',
  },
  priceText: {
    ...typography.caption,
    color: colors.primaryDark,
    fontWeight: '600',
  },
  notesText: {
    ...typography.caption,
    color: colors.textMuted,
  },
});
