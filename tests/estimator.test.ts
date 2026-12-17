import { describe, expect, it } from 'vitest';
import { comparableScenarios, marketScenarios, ownerKeeps, pricelabsScenarios } from '@/lib/estimator';
import { parseRevenueBenchmark } from '@/server/revenue-benchmark';

describe('admin estimator', () => {
  it('uses the Casablanca median for the same bedroom count and keeps the managed uplift at 20 %', () => {
    const result = marketScenarios('Casablanca', 2, 0);
    expect(Math.round(result.mid)).toBe(Math.round(54700 / 12));
    expect(Math.round(marketScenarios('Casablanca', 0, 0).mid)).toBe(Math.round(32700 / 12));
    expect(Math.round(marketScenarios('Casablanca', 6, 0).mid)).toBe(Math.round(93300 / 12));
    expect(result.high / result.mid).toBeCloseTo(1.2);
    expect(result.source).toBe('market');
  });
  it('only trusts comparables when at least three valid listings are entered', () => {
    expect(comparableScenarios([{ name: 'a', nightly: 500, occupancy: 50 }, { name: 'b', nightly: 600, occupancy: 60 }], 0)).toBeNull();
    const result = comparableScenarios([{ name: 'a', nightly: 500, occupancy: 50 }, { name: 'b', nightly: 600, occupancy: 60 }, { name: 'c', nightly: 700, occupancy: 70 }, { name: 'bad', nightly: 0, occupancy: 80 }], 0);
    expect(result?.mid).toBeCloseTo(600 * 0.6 * 30.4);
  });
  it('maps the PriceLabs quartiles to the prudent and high scenarios without adding an uplift', () => {
    const result = pricelabsScenarios({ lower: 400, upper: 600, listings: 25 }, 10);
    expect(result).toMatchObject({ low: 4000, mid: 5000, high: 6000, source: 'pricelabs' });
  });
  it('computes what the owner keeps after the Airbnb fee, the commission on the payout and the charges', () => {
    const result = ownerKeeps(10000, 3, 20, 600);
    expect(result.payout).toBe(9700);
    expect(result.commission).toBe(1940);
    expect(result.keeps).toBe(7160);
  });
  it('keeps the requested currency on PriceLabs results', () => {
    const raw = { KPIsByBedroomCategory: { '2': { Revenue25PercentileSum: 48000, Revenue75PercentileSum: 72000, NoOfListings: 20 } } };
    expect(parseRevenueBenchmark(raw, 2, 'MAD')).toMatchObject({ lower: 4000, upper: 6000, currency: 'MAD' });
  });
});
