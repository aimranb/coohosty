import { describe, expect, it } from 'vitest';
import { createTranslator } from 'next-intl';
import { casablancaAreas } from '@/config/casablanca-areas';
import { casablancaMarket, OPEN_MONTHS } from '@/config/casablanca-market';
import { studyZoneFor } from '@/config/casablanca-study';
import { comparableRange } from '@/lib/listing-market';
import { marketContext, priceGrade } from '@/lib/listing-audit';
import fr from '../messages/fr.json';
import en from '../messages/en.json';
import ar from '../messages/ar.json';

const at = (areaId: string, areaOther = '', bedrooms = 1) => ({ city: 'Casablanca' as const, cityOther: '', areaId, areaOther, type: 'apartment' as const, bedrooms });
const grade = (areaOther: string, nightlyPrice: number, reviews = 20) => priceGrade({ ...at('', areaOther), nightlyPrice, reviews } as never, comparableRange(at('', areaOther))!)!;

describe('price grade follows the distance from the market, in percent', () => {
  it('never gives a better grade where the price is further from the range', () => {
    const rows = ['Maârif', 'Gauthier', 'Racine', 'CFC', 'Casa Port', 'Oasis', 'Bourgogne', 'Palmier'].flatMap(name => {
      const range = comparableRange(at('', name))!;
      return [250, 350, 450, 800, 1000, 1500].map(price => ({ gap: price < range.low ? 1 - price / range.low : price > range.high ? price / range.high - 1 : 0, measured: grade(name, price).measured! }));
    }).sort((a, b) => a.gap - b.gap);
    rows.forEach((row, i) => { if (i) expect(row.measured).toBeLessThanOrEqual(rows[i - 1].measured + 1e-9); });
  });
  it('calls a price wrong only when it is really far', () => {
    const range = comparableRange(at('', 'Maârif'))!;
    expect(grade('Maârif', range.low).level).toBe('ok');
    expect(grade('Maârif', Math.round(range.low * 0.8)).level).toBe('mid');
    expect(grade('Maârif', Math.round(range.low * 0.5)).level).toBe('ko');
    expect(grade('Maârif', Math.round(range.high * 1.5)).level).toBe('ko');
  });
});

describe('areas outside our own survey use the published local price', () => {
  it('is never more expensive than the published figures', () => {
    for (const [name, median] of [['Roches Noires', 500], ['Belvédère', 500], ['Mers Sultan', 515]] as const) {
      expect(studyZoneFor('', name)).toBeNull();
      const range = comparableRange(at('', name))!;
      expect(range.base).toBeCloseTo(median, -1.1);
      expect(range.period).toContain('AirROI');
    }
  });
  it('keeps the average month close to the published average revenue', () => {
    const month = casablancaMarket.airroi.city.annualRevenue / 12;
    const low = marketContext(at('', 'Un autre quartier') as never).scenarios!.low;
    expect(low).toBeGreaterThan(month * 0.6);
    expect(low).toBeLessThan(month * 1.1);
    expect(OPEN_MONTHS).toBe(8);
  });
  it('never puts the cautious figure above the average published for the area', () => {
    for (const area of casablancaAreas.filter(item => item.source === 'airroi')) for (const bedrooms of [0, 1, 2, 3]) {
      const { scenarios } = marketContext({ ...at(area.id, ''), bedrooms } as never);
      const { byBedrooms, city } = casablancaMarket.airroi;
      expect(scenarios!.low).toBeLessThanOrEqual(area.annualRevenue / 12 * byBedrooms[bedrooms as 0 | 1 | 2 | 3].annualRevenue / city.annualRevenue + 1);
      expect(scenarios!.low).toBeLessThan(scenarios!.mid);
    }
  });
  it('names Aïn Diab clearly instead of Anfa', () => {
    expect(casablancaAreas.find(area => area.id === 'anfa')!.name).toBe('Aïn Diab, Corniche');
  });
});

it('writes the reference sentence in the three languages for each kind of source', () => {
  for (const [locale, messages] of [['fr', fr], ['en', en], ['ar', ar]] as const) for (const sample of ['published', 'sector', 'city']) {
    const t = createTranslator({ locale, messages: messages as never }) as unknown as (key: string, values: object) => string;
    const key = Object.entries(messages).find(([, value]) => typeof value === 'object' && 'marketReference' in (value as object))?.[0];
    const text = t(`${key}.marketReference`, { name: 'Mers Sultan', count: 23, low: 420, high: 670, sample });
    expect(text).toContain('Mers Sultan'); expect(text).not.toMatch(/[{}]/);
    if (sample === 'published') expect(text).toContain('AirROI');
    const published = t(`${key}.flow.prudent`, { basis: 'published', months: 8 }), open = t(`${key}.flow.prudent`, { basis: 'open', months: 8 });
    expect(published).toContain('AirROI'); expect(open).toContain('8'); expect(published + open).not.toMatch(/[{}]/);
  }
});
