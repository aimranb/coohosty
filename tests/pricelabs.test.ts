import { describe, expect, it } from 'vitest';
import { defaultPricing, pricingPlan } from '@/lib/audit-tools';
import { personalPricing, ratingCut, startPricing } from '@/lib/listing-audit';
import { priceLabsIntro, priceLabsSettings } from '@/lib/pricelabs';
import { feePrices } from '@/config/airbnb-fees';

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

describe('personal settings', () => {
  const find = (rows: ReturnType<typeof priceLabsSettings>, name: string) => rows.find(row => row.setting.startsWith(name))!;
  it('lowers the base price when the rating is weak, and says from which reference', () => {
    expect([4.9, 4.7, 4.6, 4.3, 3.4].map(rating => ratingCut({ rating, reviews: 20 }))).toEqual([0, 0, 5, 10, 15]);
    // Cas réel du 30 décembre 2026 : Cheikh Khalifa, 560 MAD de repère, note 3,4 sur 5 avis.
    const pricing = personalPricing(560, { rating: 3.4, reviews: 5 });
    expect(pricing).toMatchObject({ base: 480, min: 360, max: 720, reference: 560, cut: 15 });
    expect(pricing.months).toEqual(pricingPlan(defaultPricing(560)).months);
    expect(find(priceLabsSettings({ pricing, city: 'Casablanca', start: null }), 'Prix de base').why).toContain('15 % sous le repère du secteur (560 MAD)');
  });
  it('keeps the market price for a new listing, an unknown rating or a full calendar', () => {
    for (const listing of [{ rating: 3, reviews: 2 }, { rating: null, reviews: 30 }, { rating: 8.4, reviews: 30 }]) expect(personalPricing(560, listing)).toEqual(pricingPlan(defaultPricing(560)));
    expect(personalPricing(560, { rating: 4.4, reviews: 30, bookedNights: 22 })).toMatchObject({ base: 560, kept: true });
    expect(personalPricing(560, { rating: 4.4, reviews: 30, bookedNights: 12 })).toMatchObject({ base: 500, cut: 10 });
  });
  it('separates the price paid by the guest, the price to enter and the payout', () => {
    expect(feePrices(560)).toEqual({ guest: 560, enter: 560, enterSplit: 490, receive: 470 });
    const pricing = pricingPlan(defaultPricing(560));
    const fees = (airbnb: boolean) => priceLabsSettings({ pricing, city: 'Casablanca', start: null, airbnb }).filter(row => row.fees).length;
    expect([fees(true), fees(false)]).toEqual([3, 0]);
    // Un palier qui part du prix actuel se saisit tel quel : jamais un prix plus bas à cause des frais partagés.
    expect(priceLabsSettings({ pricing, city: 'Casablanca', start: startPricing(pricing, 332, 150) })[0].fees).toMatchObject({ enter: 371, enterSplit: null });
    expect(priceLabsSettings({ pricing, city: 'Casablanca', start: startPricing(pricing, null, 0) })[0].fees).toMatchObject({ enter: 450, enterSplit: 390 });
  });
  it('adapts the discounts and the minimum stay to the booked nights, in every language', () => {
    const pricing = pricingPlan(defaultPricing(560));
    const values = (bookedNights: number | null, start: ReturnType<typeof startPricing> = null) => { const rows = priceLabsSettings({ pricing, city: 'Meknès', start, bookedNights }); return ['Dernière minute', 'Séjour minimum', 'Remises'].map(name => find(rows, name).value); };
    expect(values(4)).toEqual(['% progressif : -20 % sur les 14 derniers jours', '1 nuit du dimanche au jeudi, 2 nuits le vendredi et le samedi', '-15 % dès 7 nuits, -25 % dès 28 nuits']);
    expect(values(25)).toEqual(['% progressif : -5 % sur les 5 derniers jours', '2 nuits', '-5 % dès 7 nuits, -10 % dès 28 nuits']);
    expect(values(null)).toEqual(values(13));
    // Un prix de départ déjà bas ne prend pas en plus la forte baisse de dernière minute.
    expect(values(4, startPricing(pricing, 400, 30))[0]).toContain('-15 %');
    for (const locale of ['fr', 'en', 'ar'] as const) {
      expect(new Set([null, 4, 13, 25].map(nights => priceLabsIntro(nights, locale))).size).toBe(4);
      expect(priceLabsIntro(4, locale)).toContain('4');
    }
  });
});

describe('comparison sentence', () => {
  it('names the one-bedroom survey for updated sectors and the older mixed survey elsewhere', async () => {
    const { comparableRange, comparisonText } = await import('@/lib/listing-market');
    expect(comparisonText(comparableRange({ areaId: 'maarif', bedrooms: 1 })!)).toContain('Maârif · 20 annonces, relevé du 21 décembre 2026, 1 chambre, prix moyen week-end et semaine');
    expect(comparisonText(comparableRange({ areaId: '', areaOther: 'Casa Port', bedrooms: 1 })!)).toContain('23 annonces, relevé du 21 décembre 2026, zone élargie, 1 chambre avec avis');
    expect(comparisonText(comparableRange({ areaId: '', areaOther: 'Derb Ghallef', bedrooms: 1 })!)).toContain('surtout studios et une chambre, 2 nuits mi-janvier 2027');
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
