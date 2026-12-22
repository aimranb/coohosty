import { describe, expect, it } from 'vitest';
import { locales } from '@/config/site';
import { performanceOfferContent } from '@/content/performance-offer';
import { exampleMonths, performanceShare, referenceRevenue } from '@/lib/performance-offer';

describe('pay-on-results offer', () => {
  it('charges 30% of the added revenue and nothing without an increase', () => {
    expect(performanceShare(4500, 7500)).toEqual({ added: 3000, fee: 900, kept: 2100 });
    expect(performanceShare(7500, 7500)).toEqual({ added: 0, fee: 0, kept: 0 });
    expect(performanceShare(7500, 4500)).toEqual({ added: 0, fee: 0, kept: 0 });
  });
  it('gives the same totals as the contract annex', () => {
    const references = exampleMonths.map(referenceRevenue);
    expect(references).toEqual([4000, 5500, 4000]);
    const actual = exampleMonths.reduce((total, month) => total + month.actual, 0);
    expect(performanceShare(references.reduce((a, b) => a + b), actual)).toEqual({ added: 9000, fee: 2700, kept: 6300 });
  });
  it('says the same thing in every language', () => {
    const shape = (value: unknown): unknown => Array.isArray(value) ? value.map(shape) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, shape(item)])) : typeof value;
    for (const locale of locales) {
      expect(shape(performanceOfferContent[locale])).toEqual(shape(performanceOfferContent.fr));
      for (const key of ['{added}', '{fee}', '{kept}']) expect(performanceOfferContent[locale].result).toContain(key);
    }
  });
});
