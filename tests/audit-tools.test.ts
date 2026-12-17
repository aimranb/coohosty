import { describe, expect, it } from 'vitest';
import { casablancaMonths, defaultPricing, listingCriteria, monthlyProjection, pricingPlan, scoreListing, suggestedBasePrice } from '@/lib/audit-tools';

describe('listing score', () => {
  it('weighs the criteria to exactly 100 points', () => {
    expect(listingCriteria.reduce((sum, item) => sum + item.points, 0)).toBe(100);
  });
  it('scores only the rated criteria and lists the fixes by points to gain', () => {
    const result = scoreListing({ photos: 'ko', cover: 'mid', title: 'ok', reviews: 'mid' });
    // (0 + 5 + 8 + 6) / (15 + 10 + 8 + 12) = 19 / 45
    expect(result.score).toBe(Math.round(19 / 45 * 100));
    expect(result.rated).toBe(4);
    expect(result.fixes.map(item => item.id)).toEqual(['photos', 'reviews', 'cover']);
    expect(result.verdict).toBe('Annonce à retravailler');
  });
  it('gives no score when nothing is rated, and a top verdict for a strong listing', () => {
    expect(scoreListing({}).score).toBeNull();
    const all = Object.fromEntries(listingCriteria.map(item => [item.id, 'ok' as const]));
    expect(scoreListing(all)).toMatchObject({ score: 100, verdict: 'Bonne annonce', fixes: [] });
  });
});

describe('seasonality', () => {
  it('spreads the monthly estimate over the year without changing the yearly total', () => {
    const months = monthlyProjection(5000);
    expect(months).toHaveLength(12);
    expect(months.reduce((sum, month) => sum + month.revenue, 0)).toBeCloseTo(60000);
    const july = months[6], february = months[1];
    expect(july.revenue / february.revenue).toBeCloseTo(casablancaMonths[6].revenue / casablancaMonths[1].revenue);
    expect(february.low).toBe(true);
    expect(july.low).toBe(false);
  });
});

describe('pricing', () => {
  it('starts from the comparables when there are enough, otherwise from the Casablanca rate for the size', () => {
    expect(suggestedBasePrice(2, 10, 700)).toBeCloseTo(770);
    expect(suggestedBasePrice(2, 0, null)).toBe(893);
    expect(suggestedBasePrice(0, 0, null, 1.1)).toBeCloseTo(636 * 1.1);
  });
  it('derives the floor, ceiling, weekend, launch and monthly prices from the base price', () => {
    const plan = pricingPlan(defaultPricing(800));
    expect(plan).toMatchObject({ base: 800, min: 600, max: 1200, weekend: 880, launch: 640 });
    expect(plan.months).toHaveLength(12);
    expect(plan.months[11].price).toBeGreaterThan(plan.months[2].price);
  });
});
