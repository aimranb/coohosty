import { describe, expect, it } from 'vitest';
import { defaultPricing, pricingPlan } from '@/lib/audit-tools';
import { startPricing } from '@/lib/listing-audit';
import { priceLabsSettings } from '@/lib/pricelabs';

describe('PriceLabs settings in the report', () => {
  const pricing = pricingPlan(defaultPricing(640));
  it('reuses the report prices and adds the Casablanca special dates', () => {
    const rows = priceLabsSettings({ pricing, city: 'Casablanca', start: null });
    const value = (name: string) => rows.find(row => row.setting.startsWith(name))?.value;
    expect(value('Prix de base')).toBe('640 MAD');
    expect(value('Prix minimum')).toBe('480 MAD');
    expect(value('Prix maximum')).toBe('960 MAD');
    expect(value('Jours de la semaine')).toBe('Aucun ajustement en plus au départ');
    expect(rows.find(row => row.setting.startsWith('Jours'))?.why).toContain('198 annonces');
    expect(rows.some(row => row.setting.startsWith('Dates spéciales'))).toBe(true);
    expect(JSON.stringify(rows)).not.toMatch(/USD|\$|garanti/);
  });
  it('starts a new listing at the launch price and leaves Casablanca details out elsewhere', () => {
    const rows = priceLabsSettings({ pricing, city: 'Meknès', start: startPricing(pricing, null, 0) });
    expect(rows[0]).toMatchObject({ value: '510 MAD' });
    expect(rows[0].why).toContain('640 MAD');
    expect(rows.some(row => row.setting.startsWith('Dates spéciales'))).toBe(false);
    expect(JSON.stringify(rows)).not.toContain('198 annonces');
  });
});

describe('comparison sentence', () => {
  it('names the one-bedroom survey for updated sectors and the older mixed survey elsewhere', async () => {
    const { comparableRange, comparisonText } = await import('@/lib/listing-market');
    expect(comparisonText(comparableRange({ areaId: 'maarif', bedrooms: 1 })!)).toContain('Maârif · 20 annonces, relevé du 21 décembre 2026, 1 chambre, prix moyen week-end et semaine');
    expect(comparisonText(comparableRange({ areaId: '', areaOther: 'Casa Port', bedrooms: 1 })!)).toContain('23 annonces, relevé du 21 décembre 2026, zone élargie, 1 chambre avec avis');
    expect(comparisonText(comparableRange({ areaId: '', areaOther: 'Sidi Maarouf', bedrooms: 1 })!)).toContain('surtout studios et une chambre, 2 nuits mi-janvier 2027');
  });
});

describe('free score reference sentence', () => {
  it('describes the one-bedroom sector survey or the older city mix, in every language', async () => {
    const { createTranslator } = await import('next-intl');
    const values = { name: 'Casa Port, ancienne médina', count: 23, low: 790, high: 1090 };
    for (const [locale, sector, city] of [['fr', 'appartements d’une chambre relevés en décembre 2026', 'surtout studios et une chambre'], ['en', 'one-bedroom apartments surveyed in December 2026', 'mostly studios'], ['ar', 'شقق بغرفة واحدة', 'أغلبها استوديوهات']] as const) {
      const messages = (await import(`../messages/${locale}.json`)).default;
      const t = createTranslator({ locale, messages, namespace: 'listingAudit' });
      expect(t('marketReference', { ...values, sample: 'sector' })).toContain(sector);
      expect(t('marketReference', { ...values, sample: 'city' })).toContain(city);
    }
  });
});
