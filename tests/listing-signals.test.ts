import { describe, expect, it } from 'vitest';
import { arrivalSignal, demandSignal, descriptionSignal, responseSignal, titleSignal } from '@/lib/listing-signals';
import { casablancaMonths, levelPoints, listingCriteria, scoreListing } from '@/lib/audit-tools';
import { buildAudit, currentRevenue, fitTitle, listingAuditSchema, marketContext, projectedScore, type ModelOutput } from '@/lib/listing-audit';
import { parseListingPage } from '@/server/listing-reader';

const input = { listingUrl: 'https://www.airbnb.fr/rooms/12345678', city: 'Casablanca', areaId: 'maarif', type: 'apartment', bedrooms: 1, nightlyPrice: 504, bookedNights: 9, reviews: 0,
  fullName: 'Test interne', phone: '00000000', consent: true, honeypot: '', locale: 'fr', submissionKey: '6b0d3a4e-6a53-4d2e-9b0e-0d9b2b2d6f11' };
const output: ModelOutput = { summary: '', strengths: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [], pricingAdvice: '', visibilityActions: [],
  titles: [{ lang: 'fr', text: 'Appartement lumineux | Balcon & Clim | Proche du tram | Maârif Casablanca' }, { lang: 'fr', text: 'Balcon & Clim | Maârif' }],
  criteria: listingCriteria.map(({ id }) => ({ id, level: id === 'title' || id === 'photos' ? 'ko' as const : 'ok' as const, observation: '', fix: '' })) };

describe('signals read from the listing text', () => {
  it.each([
    ['The Maarif Spot | Your Urban Getaway', 'mid'], ['Appart design | Balcon & Clim | Maârif', 'ok'], ['Private Cinema 2BR | Mosque View | Casa Port', 'ok'],
    ['Bel appartement à Casablanca', 'ko'], ['Studio avec terrasse', 'mid'], ['Cozy & Luxury Stay near Maârif_4', 'mid'],
  ] as const)('rates the title %s as %s', (title, level) => expect(titleSignal(title, 'Casablanca')?.level).toBe(level));
  it('leaves the title of other cities to Claude', () => expect(titleSignal('Riad médina', 'Fès')).toBeNull());
  it('counts the facts of a description, and does not take a surface for a distance', () => {
    expect(descriptionSignal('').level).toBe('ko');
    expect(descriptionSignal('Appartement de 68 m² très agréable. '.repeat(5)).observation).toContain('une distance');
    const full = 'Appartement de 68 m² à 5 min à pied du tram, idéal pour un couple ou un voyage d’affaires. '.repeat(5);
    expect(descriptionSignal(full)).toMatchObject({ level: 'ok' });
  });
  it('reads the response time and the arrival, in French and English', () => {
    expect(responseSignal('Répond dans l’heure', 'Taux de réponse : 100 %')?.level).toBe('ok');
    expect(responseSignal('responds within a few hours')?.level).toBe('mid');
    expect(responseSignal('Répond en quelques jours ou plus')?.level).toBe('ko');
    expect(responseSignal('')).toBeNull();
    expect(arrivalSignal(['Boîte à clé sécurisée'], [])?.level).toBe('ok');
    expect(arrivalSignal(['Wi-Fi'], ['Arrivée autonome'])?.level).toBe('ko');
    expect(arrivalSignal(['Wi-Fi'], [])).toBeNull();
  });
  it('never advises a higher price when the calendar is emptier than the median listing', () => {
    expect(demandSignal(9)).toMatchObject({ kind: 'low', occupancy: 30 });
    expect(demandSignal(20)?.kind).toBe('high');
    expect(demandSignal(null)).toBeNull();
  });
});

describe('finer score', () => {
  it('gives 24 photos more than 15, and keeps each level inside its own band', () => {
    expect(scoreListing({ photos: 'mid' }, { photos: 24 / 25 * 0.9 }).score).toBeGreaterThan(scoreListing({ photos: 'mid' }, { photos: 15 / 25 * 0.9 }).score!);
    expect(levelPoints('ko', 0.9)).toBe(0.25);
    expect(levelPoints('mid', 0)).toBe(0.3);
    expect(levelPoints('mid')).toBe(0.5);
    expect(levelPoints('ok', 0)).toBe(1);
  });
  it('shows the score reached after the quick fixes', () => {
    const audit = buildAudit(listingAuditSchema.parse(input), output, 'test');
    expect(projectedScore(audit, ['title'])!).toBeGreaterThan(audit.score!);
    expect(projectedScore(audit, ['title', 'photos'])).toBe(100);
  });
});

describe('figures', () => {
  it('reads the title written by the host, not the Airbnb translation', () => {
    const page = { pdpPresentation: { title: { content: { localizedString: 'Votre escapade urbaine', source: 'Your Urban Getaway' } }, descriptions: { longDescriptionHtml: { localizedString: 'Profitez', source: 'Enjoy' } } } };
    expect(parseListingPage(`<script id="data-deferred-state-0">${JSON.stringify(page)}</script>`)).toMatchObject({ title: 'Your Urban Getaway', description: 'Enjoy' });
  });
  it('does not treat the Africa Cup winter as a normal high season', () => {
    const [january, , , , , , july, , , , , december] = casablancaMonths;
    expect(january.adr).toBeLessThan(july.adr);
    expect(december.revenue).toBeLessThan(july.revenue * 0.85);
  });
  it('compares the owner with the market from the nights booked', () => {
    const data = listingAuditSchema.parse(input);
    const audit = buildAudit(data, output, 'test');
    expect(currentRevenue(audit.listing)).toBe(4536);
    expect(audit.market.top!.revenue).toBeGreaterThan(audit.market.scenarios!.mid);
    expect(listingAuditSchema.safeParse({ ...input, bookedNights: 40 }).success).toBe(false);
    expect(currentRevenue(buildAudit(listingAuditSchema.parse({ ...input, bookedNights: '' }), output, 'test').listing)).toBeNull();
  });
  it('does not price the Anfa neighbourhood like the seafront', () => {
    const base = (areaId: string) => marketContext({ city: 'Casablanca', cityOther: '', areaId, bedrooms: 1 }).pricing!.base;
    expect(base('anfa-quartier')).toBeLessThan(base('anfa') * 0.7);
  });
  it('shortens long titles at a separator', () => {
    expect(fitTitle('Appartement lumineux | Balcon & Clim | Proche du tram | Maârif')).toBe('Appartement lumineux | Balcon & Clim');
    expect(fitTitle('x'.repeat(60))).toBe('');
    expect(buildAudit(listingAuditSchema.parse(input), output, 'test').ai.titles.every(title => title.text.length <= 50)).toBe(true);
  });
});
