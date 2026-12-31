// Cas réel du 25 décembre 2026 : un 2 chambres de Mers Sultan à 400 MAD. Le rapport contenait huit erreurs ; aucune ne doit revenir.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ListingAuditReport } from '@/components/listing-audit/report';
import { TikTokPixel, trackTikTok } from '@/components/analytics/tiktok-pixel';
import { listingCriteria } from '@/lib/audit-tools';
import { auditTexts, auditTranslator } from '@/lib/audit-i18n';
import { auditPreview, buildAudit, completeAudit, fixStage, listingAuditSchema, quickAnswersSchema, startPricing, withMadGains, type ModelOutput } from '@/lib/listing-audit';
import { bedConflict, cleaningIssue, titleSignal } from '@/lib/listing-signals';
import { priceLabsSettings } from '@/lib/pricelabs';
import { userPrompt } from '@/server/listing-audit-ai';
import { hasDialect, translateAudit } from '@/server/listing-audit-i18n';
import { publishable, stableOutput } from '@/server/listing-evaluation';
import { parseListingPage, snapshotBrief } from '@/server/listing-reader';

const text = (value: string) => ({ localizedString: value, source: value });
const stop = (name: string, bed: string) => ({ name, description: { descriptions: [{ text: bed }] } });
const DESCRIPTION = 'Découvrez cet appartement moderne, au cœur de Casablanca. Il se compose d’un vaste salon, de deux chambres élégantes (l’une avec un lit double et l’autre avec deux lits simples), d’une cuisine équipée et d’un garage privé sécurisé. Parfait pour les familles et les groupes d’amis. L’immeuble est sécurisé et la télévision est à votre disposition. Une petite table à manger pour 4 personnes est parfaite pour partager un repas convivial entre amis ou en famille, dans un cadre chaleureux.';
const page = { pdpPresentation: {
  title: { content: text('agréable appartement au centre de casablanca') }, descriptions: { longDescriptionHtml: text(DESCRIPTION) },
  heroMedia: { edges: Array.from({ length: 48 }, (_, index) => ({ node: { image: { uri: `https://a0.muscache.com/im/${index}.jpeg`, tags: [] } } })) },
  amenities: { seeAllAmenitiesGroups: [{ amenities: [...Array.from({ length: 32 }, (_, index) => ({ title: `Équipement ${index}`, available: true })), { title: 'Détecteur de fumée', available: false }] }] },
  sleepingArrangements: { stops: [stop('Chambre 1', '2 lits doubles'), stop('Chambre 2', '1 lit simple'), stop('Salon', '2 canapés')] },
  quality: { reviewTags: [{ localizedName: 'Propreté', count: 20, summary: text('La plupart des clients trouvent l’appartement propre, mais quelques-uns ont signalé en arrivant qu’il était sale ou non nettoyé.') }] },
}, listingRatingStats: { overallRatingStats: { ratingCount: '58', ratingAverage: 4.79 }, categoryRatingStats: [{ categoryTypeA: 'CLEANLINESS', value: { ratingAverage: 4.64 } }] } };
const snapshot = parseListingPage(`<script id="data-deferred-state-0">${JSON.stringify(page)}</script>`)!;
const data = listingAuditSchema.parse({ listingUrl: 'https://www.airbnb.fr/rooms/12345678', title: snapshot.title, description: snapshot.description, city: 'Casablanca', areaId: 'mers-sultan', type: 'apartment', bedrooms: 2,
  nightlyPrice: 400, reviews: 58, rating: 4.79, honeypot: '', locale: 'ar', submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d' });
const model: ModelOutput = { summary: 'Bilan.', strengths: ['Garage privé'], descriptionFr: 'Texte', descriptionEn: 'Text', photoPlan: ['Séjour'], amenitiesToAdd: [], pricingAdvice: 'Montez par paliers.', visibilityActions: [], seasonalPlan: [],
  titles: [{ lang: 'fr', text: 'Bel appartement familial', season: 'annee' }, { lang: 'fr', text: '2 chambres | Garage privé | Mers Sultan', season: 'annee' }],
  criteria: listingCriteria.map(({ id }) => ({ id, level: id === 'title' || id === 'cover' || id === 'reviews' ? 'mid' as const : id === 'selfcheckin' ? 'ko' as const : 'ok' as const, observation: '', fix: id === 'title' ? '' : `Conseil ${id}` })) };
const build = async (extra = {}) => { const input = { ...data, ...extra }; return buildAudit(input, await stableOutput(input, snapshot, [{ mediaType: 'image/jpeg', data: 'x', number: 1 }], model), 'test'); };

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('1. price settings never make the price jump', () => {
  it('starts at the first step, with a minimum that is not above the current price', async () => {
    const audit = await build();
    const start = startPricing(audit.market.pricing!, 400, 58)!;
    expect(start).toMatchObject({ kind: 'steps', base: 448, min: 400, weekend: 448 });
    expect(start.max).toBeLessThanOrEqual(400 * 1.4);
    const rows = priceLabsSettings({ pricing: audit.market.pricing!, city: 'Casablanca', start });
    expect(rows.slice(0, 2).map(row => row.value)).toEqual(['448 MAD', '400 MAD']);
    const html = renderToStaticMarkup(<ListingAuditReport audit={audit} order="AUD-X"/>);
    expect(html).toContain('À régler maintenant');
    expect(html).not.toContain(`${audit.market.pricing!.min} MAD`);
    expect(userPrompt(data, snapshot)).toContain('prix de base 448 MAD, minimum 400 MAD');
  });
  it.each([300, 400, 500, 600, 700, 900])('holds for a current price of %s MAD, with or without reviews', async price => {
    const { market } = await build();
    for (const reviews of [0, 58]) { const start = startPricing(market.pricing!, price, reviews); if (start) { expect(start.min).toBeLessThanOrEqual(price); expect(start.min).toBeLessThanOrEqual(start.base); expect(start.base).toBeLessThanOrEqual(Math.max(price * 1.12, 1)); } }
  });
});

it('2. the title advice only uses words from this listing', async () => {
  const audit = await build();
  expect(audit.ai.titles[0].text).toBe('2 chambres | Garage privé | Mers Sultan');
  expect(audit.fixes.find(fix => fix.id === 'title')?.fix).toContain('« 2 chambres | Garage privé | Mers Sultan »');
  expect(JSON.stringify(listingCriteria)).not.toMatch(/Terrasse · Maârif/);
  expect(titleSignal('Studio balcon Sidi Othmane', 'Casablanca', 'Sidi Othmane')?.level).toBe('ok');
});

it('3. the quick score leaves out what takes weeks', async () => {
  const audit = await build();
  expect(fixStage(audit, 'price')).toBe('steps');
  expect(fixStage(audit, 'amenities')).toBe('week');
  expect(fixStage(audit, 'title')).toBe('today');
  const preview = auditPreview(audit);
  expect(preview.reach! - preview.score!).toBeLessThan(20);
  expect(renderToStaticMarkup(<ListingAuditReport audit={audit} order="AUD-X"/>)).toContain('environ 10 semaines');
});

it('4. cleaning comes first, in the free result and in the report', async () => {
  const audit = await build();
  expect(audit.fixes[0].id).toBe('reviews');
  expect(audit.fixes[0].fix).toContain('ménage');
  expect(auditPreview(audit)).toMatchObject({ cleaning: true, fixIds: expect.arrayContaining(['reviews']) });
  expect(auditPreview(audit).fixIds[0]).toBe('reviews');
  expect(renderToStaticMarkup(<ListingAuditReport audit={audit} order="AUD-X"/>)).toContain('À régler avant tout : la propreté');
  expect(cleaningIssue([{ label: 'Propreté', value: 4.9 }], [{ label: 'Propreté', summary: 'Logement impeccable et très propre.' }])).toBeNull();
  expect(completeAudit(audit, quickAnswersSchema.parse({ instantBook: 'no' })).fixes[0].id).toBe('reviews');
});

it('5. the money potential uses the owner’s own income', async () => {
  const unknown = auditPreview(await build());
  expect(unknown.income).toBeNull();
  expect(unknown.ask).toContain('nights');
  const known = completeAudit(await build(), quickAnswersSchema.parse({ bookedNights: '20' }));
  expect(auditPreview(known)).toMatchObject({ income: { current: 8000, nights: 20, price: 400 } });
  expect(auditPreview(known).ask).not.toContain('nights');
  const scenarios = { low: 8000, mid: 8600, high: 13700, source: 'market' as const, method: '' };
  expect(withMadGains([{ gain: 40 }], scenarios, 13000)[0].mad!.high).toBe(700);
  expect(withMadGains([{ gain: 40 }], scenarios, 20000)[0].mad).toBeUndefined();
});

it('6. beds announced in the text but not on Airbnb are reported', async () => {
  expect(snapshot.beds).toEqual(['Chambre 1 : 2 lits doubles', 'Chambre 2 : 1 lit simple', 'Salon : 2 canapés']);
  expect(bedConflict(DESCRIPTION, snapshot.beds!)).toEqual({ announced: 2, listed: 1, name: 'lits simples' });
  expect(bedConflict('Une chambre avec un lit double et une chambre avec un lit simple.', snapshot.beds!)).toBeNull();
  expect(bedConflict('Bedroom with 2 double beds', ['Bedroom 1 : 1 double bed'])).toMatchObject({ announced: 2, listed: 1 });
  expect(bedConflict(DESCRIPTION, [])).toBeNull();
  const item = (await build()).criteria.find(criterion => criterion.id === 'description')!;
  expect(item.level).toBe('mid');
  expect(item.observation).toContain('annonce 2 lits simples, la page Airbnb en déclare 1');
  expect(snapshotBrief(snapshot, 0)).toContain('Couchages déclarés sur Airbnb : Chambre 1 : 2 lits doubles');
});

it('7. TikTok is loaded only with a valid pixel number, and receives the events', () => {
  expect(renderToStaticMarkup(<TikTokPixel id=""/>)).toBe('');
  expect(renderToStaticMarkup(<TikTokPixel id="abc');alert(1)//"/>)).toBe('');
  const track = vi.fn();
  vi.stubGlobal('window', { ttq: { track } });
  trackTikTok('Lead', { content_name: 'listing-audit' });
  expect(track).toHaveBeenCalledWith('Lead', { content_name: 'listing-audit' });
});

describe('8. the report speaks the owner’s language', () => {
  it('gives a full calendar its market price back when the nights come after the audit', () => {
    const weak = { ...data, rating: 4.3 };
    const audit = buildAudit(weak, model, 'test'), base = audit.market.pricing!;
    expect(base).toMatchObject({ cut: 10 });
    const answers = (bookedNights: number) => completeAudit(audit, quickAnswersSchema.parse({ bookedNights })).market.pricing;
    expect(answers(24)).toMatchObject({ base: base.reference, kept: true });
    expect(answers(5)).toEqual(base);
    expect(userPrompt(weak)).toContain('sous 4,7');
    for (const locale of ['fr', 'en', 'ar'] as const) {
      const html = renderToStaticMarkup(<ListingAuditReport audit={completeAudit(audit, quickAnswersSchema.parse({ bookedNights: 5 }))} order="AUD-X" locale={locale}/>);
      expect(html).toContain('10');
      expect(html).not.toMatch(/undefined|NaN|\[object/);
    }
  });
  it('asks again, once, for the Arabic sentences written in Darija', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test');
    const audit = await build(), calls: number[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
      const sent = JSON.parse(JSON.parse(init.body).messages[0].content) as { n: number; text: string }[];
      calls.push(sent.length);
      return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ texts: sent.map(({ n }) => ({ n, text: calls.length === 1 && n < 2 ? 'الصورة كتبين الصالون، مضيء بزاف' : 'صورة مضيئة جدًا' })) }) }] }));
    }));
    const arabic = await translateAudit(audit, 'ar');
    expect(calls).toEqual([auditTexts(audit).length, 2]);
    expect(Object.values(arabic.i18n!.texts).some(hasDialect)).toBe(false);
    // Phrases vues en ligne le 30 décembre 2026, puis de l'arabe standard qui ne doit pas être pris pour de la darija.
    for (const mixed of ['خلي شي واحد يدوز بلائحة مراقبة', 'قرا التقييمات الخمسة باش تعرف', 'الصورة 1 كتبين الصالون']) expect(hasDialect(mixed)).toBe(true);
    for (const clean of ['اقرأ التقييمات الخمسة لكي تعرف سبب خيبة الضيوف', 'وضّح كتابةً كيفية الوصول', 'كيلومتران من الشاطئ، وكتاب ترحيب', 'اكتب شيئًا عن الحي', 'الأشياء كثيرة في كتالوج جاهز']) expect(hasDialect(clean)).toBe(false);
  });
  it('translates every sentence of the listing, and keeps French when the service fails', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test');
    const audit = await build();
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: { body: string }) => {
      const sent = JSON.parse(JSON.parse(init.body).messages[0].content) as { n: number; text: string }[];
      return new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ texts: sent.map(({ n }) => ({ n, text: `جملة ${n}` })) }) }] }));
    }));
    const arabic = await translateAudit(audit, 'ar');
    const tr = auditTranslator(arabic, 'ar');
    expect(auditTexts(audit).every(sentence => tr(sentence).startsWith('جملة'))).toBe(true);
    const html = renderToStaticMarkup(<ListingAuditReport audit={arabic} order="AUD-X" locale="ar"/>);
    expect(html).toContain('dir="rtl"');
    // Il ne reste en français que le titre, les textes à publier et les noms de lieux.
    const visible = html.replace(/<[^>]+>/g, ' ');
    expect(visible).not.toMatch(/[ÀÉà-ÿ]{0}(Votre|corrections|semaines|Prix de|par mois|Bilan|chambres?\b(?! \|))/);
    expect(auditPreview(arabic).topFix?.fix).toMatch(/^جملة/);
    expect(auditTranslator({ i18n: { locale: 'ar', texts: { a: 'استبدله بـ « 2 ch | Parking » الآن' } } }, 'ar')('a')).toContain('«\u20662 ch | Parking\u2069»');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 500 })));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const failed = await translateAudit(audit, 'en');
    expect(auditTranslator(failed, 'en')('Bilan.')).toBe('Bilan.');
    expect(failed.score).toBe(audit.score);
    await expect(translateAudit(audit, 'fr')).resolves.toBe(audit);
  });
});

describe('live tests of 26 December: texts the owner can paste as they are', () => {
  const texts = { ...model, descriptionFr: 'Idéal pour les familles, les couples mariés. Fibre et Wifi fibre.', descriptionEn: 'For families and married couples.', titles: [
    { lang: 'fr' as const, text: '2 chambres | Garage privé | Mers Sultan', season: 'annee' as const },
    { lang: 'fr' as const, text: 'Été : 2 ch. balcon | Mers Sultan', season: 'ete' as const },
    { lang: 'fr' as const, text: '2 ch, Wifi fibre, chauffage | Mers Sultan', season: 'hiver' as const }],
    criteria: model.criteria.map(item => item.id === 'title' ? { ...item, fix: 'Remplacez-le par « 2 chambres | Garage privé | Mers Sultan » (49 caractères).' } : item) };
  it('drops the season label, unverified fibre, wrong letter counts and any sorting of couples', async () => {
    const audit = buildAudit(data, await stableOutput(data, snapshot, [], texts), 'test');
    const titles = audit.ai.titles.map(item => item.text);
    expect(titles).toContain('2 ch. balcon | Mers Sultan');
    expect(titles).toContain('2 ch, Wifi, chauffage | Mers Sultan');
    expect(audit.ai.descriptionFr).toContain('les couples.');
    expect(`${audit.ai.descriptionFr} ${audit.ai.descriptionEn}`).not.toMatch(/fibre|mariés|married/i);
    expect(audit.criteria.find(item => item.id === 'title')!.fix).toBe('Remplacez-le par « 2 chambres | Garage privé | Mers Sultan ».');
  });
  it('keeps fibre when the listing says so', () => {
    expect(publishable(texts, 'Wifi par fibre').titles[2].text).toContain('fibre');
    expect(publishable(texts, 'Wifi').titles[2].text).not.toContain('fibre');
  });
  it('does not call the whole city a neighbourhood', async () => {
    const audit = await build({ areaId: '', areaOther: 'Belvédère' });
    audit.facts = { cover: null, photos: 28, amenities: 34, newListing: false };
    expect(auditPreview(audit).versus).toMatchObject({ name: 'Casablanca', wholeCity: true });
    const known = await build({ areaId: 'maarif' }); known.facts = audit.facts;
    expect(auditPreview(known).versus!.wholeCity).toBe(false);
  });
});
