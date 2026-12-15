import { classifyStockStatus } from '../src/features/customer/stock/stockStatus';

describe('classifyStockStatus', () => {
  it('marks positive confirmed stock with Fresh freshness as confirmed', () => {
    const res = classifyStockStatus(14, 'confirmed', {
      score: 95,
      label: 'Fresh',
      ageMinutes: 12,
    });
    expect(res.tier).toBe('confirmed');
    expect(res.label).toBe('Confirmed · Fresh');
    expect(res.freshnessText).toContain('Verified 12m ago');
  });

  it('marks positive confirmed stock with Stale freshness as stale', () => {
    const res = classifyStockStatus(6, 'confirmed', {
      score: 30,
      label: 'Stale',
      ageMinutes: 720,
    });
    expect(res.tier).toBe('stale');
    expect(res.label).toBe('Stale Stock Proof');
    expect(res.description).toContain('not verified recently');
  });

  it('marks disputed or needs_reverification stock as unconfirmed', () => {
    const disputed = classifyStockStatus(5, 'disputed', {
      score: 90,
      label: 'Fresh',
      ageMinutes: 10,
    });
    expect(disputed.tier).toBe('unconfirmed');
    expect(disputed.label).toBe('Disputed Stock');

    const reverif = classifyStockStatus(5, 'needs_reverification', {
      score: 70,
      label: 'Aging',
      ageMinutes: 180,
    });
    expect(reverif.tier).toBe('unconfirmed');
    expect(reverif.label).toBe('Needs Reverification');
  });

  it('marks zero available quantity as unavailable regardless of confirmation', () => {
    const res = classifyStockStatus(0, 'confirmed', {
      score: 99,
      label: 'Fresh',
      ageMinutes: 2,
    });
    expect(res.tier).toBe('unavailable');
    expect(res.label).toBe('Out of Stock');
  });
});
