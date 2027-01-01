// Prix des 60 prochaines nuits, prix minimum selon les coûts, et cohérence entre le texte et les équipements.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { PricePlan } from '@/components/listing-audit/price-plan';
import { datedPeriods } from '@/config/casablanca-seasons';
import { personalPricing, priceSteps, startPricing } from '@/lib/listing-audit';
import { untickedAmenities } from '@/lib/listing-signals';
import { costFloor, costVerdict, lastMinute, lastMinuteCut, moroccoDay, priceCalendar, priceStages } from '@/lib/price-calendar';
import { reportCopy } from '@/lib/report-copy';

const pricing = personalPricing(600, { rating: 4.9, reviews: 40 });
const factor = pricing.months.map(month => month.price / pricing.base);
const full = priceStages(pricing, null, null, 600)[0];
const calendar = (extra: Partial<Parameters<typeof priceCalendar>[0]> = {}) => priceCalendar({ stage: full, monthFactor: factor, casablanca: true, today: '2027-01-01', ...extra });

describe('prices for the next 60 nights', () => {
  it('covers every night once, in order, inside the minimum and the maximum', () => {
    for (const today of ['2027-01-01', '2027-02-20', '2027-12-15']) for (const bookedNights of [null, 2, 14, 25]) {
      const rows = calendar({ today, bookedNights });
      expect(rows.reduce((sum, row) => sum + row.nights, 0)).toBe(60);
      expect(rows[0].from).toBe(today);
      rows.forEach((row, index) => {
        expect(Date.parse(row.to) - Date.parse(row.from)).toBe((row.nights - 1) * 86400000);
        if (index) expect(Date.parse(row.from) - Date.parse(rows[index - 1].to)).toBe(86400000);
        expect(row.price).toBeGreaterThanOrEqual(full.min); expect(row.price).toBeLessThanOrEqual(full.max); expect(row.price % 10).toBe(0);
      });
      expect(rows.length).toBeLessThanOrEqual(10);
    }
  });
  it('uses the same last-minute numbers as the PriceLabs settings of the report', () => {
    const t = reportCopy('fr').pl;
    for (const [kind, text] of [['low', t.byDemand.low.last], ['high', t.byDemand.high.last], ['average', t.lastValue]] as const) {
      const rule = lastMinute(kind, false);
      expect(text).toContain(`-${rule.percent} %`); expect(text).toContain(`${rule.days} derniers jours`);
    }
    expect([0, 4, 5, 9, 10, 13, 14].map(day => Math.round(lastMinuteCut({ percent: 20, days: 14 }, day)))).toEqual([20, 20, 13, 13, 7, 7, 0]);
    expect([0, 4, 5].map(day => lastMinuteCut({ percent: 5, days: 5 }, day))).toEqual([5, 5, 0]);
  });
  it('lowers the closest nights first and never raises the price for Ramadan', () => {
    const rows = calendar({ bookedNights: 2 });
    expect(rows.slice(0, 3).map(row => [row.nights, row.price])).toEqual([[5, 480], [5, 520], [4, 560]]);
    const ramadan = rows.find(row => row.reason === 'ramadan')!;
    expect(ramadan.from).toBe('2027-02-08'); expect(ramadan.raise).toBe(0);
    expect(ramadan.price).toBe(rows.find(row => row.reason !== 'soon' && row.from.startsWith('2027-02'))!.price);
  });
  it('raises by 10% for Eid, and for a fair only next to it', () => {
    const at = (areaId: string) => calendar({ today: '2027-02-15', areaId });
    const march = Math.round(600 * factor[2] / 10) * 10;
    const eid = at('maarif').find(row => row.reason === 'eid')!;
    expect(eid).toMatchObject({ from: '2027-03-09', to: '2027-03-12', minStay: 2, approx: true });
    expect(eid.price).toBe(Math.round(600 * factor[2] * 1.1 / 10) * 10); expect(eid.price).toBeGreaterThan(march);
    expect(at('maarif').some(row => row.reason === 'fair')).toBe(false); expect(at('bourgogne').some(row => row.reason === 'fair')).toBe(true);
    expect(datedPeriods.every(period => period.percent <= 10 && period.from <= period.to)).toBe(true);
  });
  it('starts from the current price and climbs with the steps of the report', () => {
    const start = startPricing(pricing, 400, 40), steps = priceSteps(400, pricing.base)!;
    const stages = priceStages(pricing, start, steps, 400);
    expect(stages.map(stage => stage.base)).toEqual(steps);
    expect(stages[0]).toMatchObject({ base: start!.base, min: start!.min, max: start!.max, seasonal: false });
    expect(stages.at(-1)).toMatchObject({ base: pricing.base, min: pricing.min, seasonal: true });
    for (const stage of stages) expect(stage.min).toBeLessThanOrEqual(stage.base);
    const launch = startPricing(pricing, null, 0)!;
    expect(priceStages(pricing, launch, null, null)).toEqual([{ base: launch.base, min: launch.min, max: launch.max, seasonal: false }]);
  });
  it('uses the date in Morocco', () => { expect(moroccoDay(new Date('2027-07-01T23:30:00Z'))).toMatch(/^2027-07-0[12]$/); expect(moroccoDay(new Date('2027-01-01T12:00:00Z'))).toBe('2027-01-01'); });
});

describe('the true minimum price', () => {
  it('pays the cleaning, the monthly costs and the platform fee', () => {
    // 200 MAD de ménage pour 2 nuits = 100 par nuit ; 3 000 MAD par mois sur 10 nuits = 300 par nuit ; 15,5 % de frais.
    const floor = costFloor({ cleaning: 200, stay: 2, fixed: 3000, nights: 10 }, 600)!;
    expect(floor).toEqual({ empty: 120, full: 480, needed: 8 });
    expect(floor.full * 0.845 * 10).toBeGreaterThanOrEqual(3000 + 1000); expect((floor.full - 10) * 0.845 * 10).toBeLessThan(4000);
    expect(8 * (600 * 0.845 - 100)).toBeGreaterThanOrEqual(3000); expect(7 * (600 * 0.845 - 100)).toBeLessThan(3000);
  });
  it('gives the right verdict', () => {
    const verdict = (fixed: number, nights = 10) => costVerdict(costFloor({ cleaning: 200, stay: 2, fixed, nights }, 600)!, { base: 600, min: 450 });
    expect([verdict(2000), verdict(3000), verdict(6000), verdict(20000)]).toEqual(['covered', 'raise', 'nights', 'loss']);
  });
  it('refuses impossible numbers', () => {
    for (const bad of [{ stay: 0 }, { nights: 0 }, { nights: 40 }, { cleaning: -5 }, { fixed: NaN }]) expect(costFloor({ cleaning: 100, stay: 2, fixed: 1000, nights: 10, ...bad }, 600)).toBeNull();
    expect(costFloor({ cleaning: 1000, stay: 1, fixed: 100, nights: 5 }, 600)!.needed).toBeNull();
  });
});

describe('text and ticked amenities', () => {
  const ticked = ['Wifi', 'Cuisine', 'Climatisation', 'Patio ou balcon', 'Télévision HD', 'Eau chaude'];
  it('finds what the text promises but the listing does not tick', () => {
    expect(untickedAmenities('Appartement avec parking, climatisation et balcon. Ascenseur, machine à laver.', ticked)).toEqual(['Parking', 'Lave-linge', 'Ascenseur']);
    expect(untickedAmenities('Modern flat with washing machine and elevator', ticked)).toEqual(['Lave-linge', 'Ascenseur']);
  });
  it('understands a negative sentence and keeps quiet without a list', () => {
    expect(untickedAmenities('Il n’y a pas d’ascenseur. Sans parking. No elevator.', ticked)).toEqual([]);
    expect(untickedAmenities('Parking privé', ['Wifi'])).toEqual([]);
  });
});

describe('the price plan on the page', () => {
  const render = (locale: 'fr' | 'en' | 'ar') => renderToStaticMarkup(<PricePlan locale={locale} today="2027-01-01" casablanca areaId="maarif" bookedNights={8} stages={[full]} advised={{ base: 600, min: 450 }} fromCurrent={false} monthFactor={factor} usualNights={11}/>);
  it('speaks the three languages', () => {
    expect(render('fr')).toContain('Prix des 60 prochaines nuits'); expect(render('fr')).toContain('Ramadan : pas de hausse');
    expect(render('en')).toContain('Prices for the next 60 nights'); expect(render('ar')).toContain('أسعار الليالي');
    for (const locale of ['en', 'ar'] as const) expect(render(locale)).not.toMatch(/prochaines|Dernière|Votre/);
  });
});
