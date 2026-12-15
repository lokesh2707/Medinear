import type { ConfirmationStatus, FreshnessInfo } from '../../../types/customer.types';

export type StockDisplayTier = 'confirmed' | 'stale' | 'unconfirmed' | 'unavailable';

export interface StockDisplayStatus {
  tier: StockDisplayTier;
  label: string;
  description: string;
  freshnessText: string;
}

/**
 * Maps backend-provided availability, confirmation_status, and freshness
 * into a clear UI classification without recomputing freshness rules.
 */
export function classifyStockStatus(
  availableQty: number,
  confirmationStatus: ConfirmationStatus,
  freshness?: FreshnessInfo
): StockDisplayStatus {
  const freshnessLabel = freshness?.label ?? 'Unverified';
  const ageText =
    freshness?.ageMinutes === null || freshness?.ageMinutes === undefined
      ? 'No timestamp'
      : freshness.ageMinutes < 1
      ? 'Verified just now'
      : freshness.ageMinutes < 60
      ? `Verified ${freshness.ageMinutes}m ago`
      : `Verified ${Math.floor(freshness.ageMinutes / 60)}h ago`;

  if (availableQty <= 0) {
    return {
      tier: 'unavailable',
      label: 'Out of Stock',
      description: 'Currently unavailable at this branch.',
      freshnessText: ageText,
    };
  }

  if (confirmationStatus === 'disputed' || confirmationStatus === 'needs_reverification' || confirmationStatus === 'unverified') {
    return {
      tier: 'unconfirmed',
      label:
        confirmationStatus === 'disputed'
          ? 'Disputed Stock'
          : confirmationStatus === 'needs_reverification'
          ? 'Needs Reverification'
          : 'Unconfirmed Stock',
      description: 'Availability is not currently confirmed by StockProof.',
      freshnessText: `${freshnessLabel} · ${ageText}`,
    };
  }

  if (freshnessLabel === 'Stale' || freshnessLabel === 'Unverified') {
    return {
      tier: 'stale',
      label: 'Stale Stock Proof',
      description: 'Shelf count was not verified recently; call branch before visiting.',
      freshnessText: `${freshnessLabel} · ${ageText}`,
    };
  }

  return {
    tier: 'confirmed',
    label: freshnessLabel === 'Fresh' ? 'Confirmed · Fresh' : 'Confirmed · Aging',
    description: 'Shelf count confirmed by pharmacy StockProof.',
    freshnessText: `${freshnessLabel} (${freshness?.score ?? 0}%) · ${ageText}`,
  };
}
