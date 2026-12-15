import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MessageSquare, Star } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../../api/client';
import { FormInput } from '../../../components/FormInput';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { StatusBanner } from '../../../components/StatusBanner';
import { useSubmitReviewMutation } from '../../../hooks/useCustomerQueries';
import { colors } from '../../../theme/colors';
import { radius, spacing } from '../../../theme/spacing';
import { typography } from '../../../theme/typography';

interface ReviewItem {
  id: string;
  customer_name?: string;
  rating: number;
  comment: string;
  created_at: string;
}

interface PharmacyReviewsSectionProps {
  pharmacyId: string;
  reviews: ReviewItem[];
}

export function PharmacyReviewsSection({
  pharmacyId,
  reviews,
}: PharmacyReviewsSectionProps) {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const submitMutation = useSubmitReviewMutation(pharmacyId);

  const handleSubmit = async () => {
    setFormError(null);
    setSuccessMsg(null);
    const trimmed = comment.trim();
    if (trimmed.length < 4 || trimmed.length > 600) {
      setFormError('Please write a review between 4 and 600 characters.');
      return;
    }

    try {
      await submitMutation.mutateAsync({ rating, comment: trimmed });
      setComment('');
      setRating(5);
      setSuccessMsg('Review submitted.');
    } catch (err) {
      setFormError(extractApiErrorMessage(err, 'Could not submit review.'));
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.headerRow}>
        <MessageSquare size={18} color={colors.primary} />
        <Text style={styles.sectionTitle}>Customer Reviews ({reviews.length})</Text>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.formTitle}>Leave a Review</Text>
        <View style={styles.starsRow}>
          {[1, 2, 3, 4, 5].map((star) => (
            <Pressable
              key={star}
              onPress={() => setRating(star)}
              hitSlop={6}
              accessibilityLabel={`Rate ${star} out of 5`}
            >
              <Star
                size={24}
                color={star <= rating ? colors.warning : colors.border}
                fill={star <= rating ? colors.warning : 'transparent'}
              />
            </Pressable>
          ))}
          <Text style={styles.ratingLabel}>{rating}/5</Text>
        </View>

        <FormInput
          label="Comment"
          required
          placeholder="Share your pickup or stock experience (4–600 chars)"
          value={comment}
          onChangeText={setComment}
          multiline
          numberOfLines={3}
        />

        {formError ? <StatusBanner variant="error" message={formError} /> : null}
        {successMsg ? <StatusBanner variant="success" message={successMsg} /> : null}

        <PrimaryButton
          title="Submit Review"
          onPress={() => void handleSubmit()}
          loading={submitMutation.isPending}
        />
      </View>

      {reviews.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyText}>No customer reviews yet for this pharmacy.</Text>
        </View>
      ) : (
        reviews.map((rev) => (
          <View key={rev.id} style={styles.reviewCard}>
            <View style={styles.reviewTop}>
              <Text style={styles.reviewer}>{rev.customer_name || 'Customer'}</Text>
              <Text style={styles.reviewRating}>{rev.rating} / 5</Text>
            </View>
            <Text style={styles.reviewComment}>{rev.comment}</Text>
          </View>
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
  formCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.sm,
  },
  formTitle: {
    ...typography.h3,
    color: colors.text,
  },
  starsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs,
  },
  ratingLabel: {
    ...typography.label,
    color: colors.textSecondary,
    marginLeft: spacing.xs,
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
  reviewCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    gap: spacing.xs,
  },
  reviewTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  reviewer: {
    ...typography.label,
    color: colors.text,
  },
  reviewRating: {
    ...typography.caption,
    color: colors.warning,
    fontWeight: '700',
  },
  reviewComment: {
    ...typography.body,
    color: colors.textSecondary,
  },
});
