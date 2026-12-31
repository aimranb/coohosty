import { OPEN_SHARE } from '@/config/casablanca-market';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { auditPreview, buildAudit, launchPrice, orderFixes, isPaid, listingAuditSchema, marketContext, needsLaunchPrice, priceSteps, orderNumber, platformOf, requestComments, splitComments, totalMadGain, withMadGains, modelOutputSchema, type ModelOutput } from '@/lib/listing-audit';
import { prefillFromRequest } from '@/lib/estimate-prefill';
import { listingCriteria } from '@/lib/audit-tools';
import { generateAudit, marketBrief, userPrompt } from '@/server/listing-audit-ai';
import { occupancyScenarios } from '@/lib/estimator';
import { areaFromName, searchAreas } from '@/config/casablanca-areas';
import { casablancaStudy, casablancaStudyBrief, studyBasePrice, studyZoneFor } from '@/config/casablanca-study';
import { seasonsBrief } from '@/config/casablanca-seasons';
import en from '../messages/en.json';

const image = { mediaType: 'image/jpeg' as const, data: 'A'.repeat(200) };
const input = {
  listingUrl: 'https://www.airbnb.fr/rooms/123456', title: 'Bel appartement', description: 'Appartement au Maârif.',
  city: 'Casablanca', cityOther: '', areaId: 'racine', type: 'apartment', bedrooms: '2', nightlyPrice: '750', rating: '4.6', reviews: '12',
  images: [image, image], fullName: 'Samir Alaoui', phone: '+212 600 000 000', email: '', consent: true, locale: 'fr',
  submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d', honeypot: '',
};
const data = listingAuditSchema.parse(input);
const output: ModelOutput = {
  summary: 'Annonce correcte, photos sombres.', strengths: ['Bon quartier'],
  criteria: listingCriteria.map((item, index) => ({ id: item.id, level: index === 0 ? 'ko' : index === 1 ? 'mid' : item.id === 'cancellation' ? 'unknown' : 'ok', observation: `Vu ${item.id}`, fix: index === 0 ? 'Refaire 30 photos en plein jour.' : '' })),
  titles: [{ lang: 'fr', text: '2 ch. lumineux · Racine · Wi-Fi rapide' }, { lang: 'en', text: 'Bright 2BR · Racine · Fast Wi-Fi' }],
  descriptionFr: 'Description FR', descriptionEn: 'Description EN', photoPlan: ['Séjour en premier'], amenitiesToAdd: ['Espace de travail'],
  pricingAdvice: 'Baissez un peu en semaine.', visibilityActions: ['Activer la réservation instantanée'],
};

describe('listing audit input', () => {
  it('accepts Airbnb, Booking.com and Vrbo links only', () => {
    expect(platformOf('https://www.airbnb.com/rooms/1')?.name).toBe('Airbnb');
    expect(platformOf('https://fr.airbnb.ma/rooms/1')?.name).toBe('Airbnb');
    expect(platformOf('https://www.booking.com/hotel/ma/x.html')?.name).toBe('Booking.com');
    expect(platformOf('https://www.vrbo.com/123')?.name).toBe('Vrbo');
    expect(platformOf('https://airbnb.com.evil.example/rooms/1')).toBeNull();
    expect(platformOf('javascript:alert(1)')).toBeNull();
    expect(listingAuditSchema.safeParse({ ...input, listingUrl: 'https://example.com' }).success).toBe(false);
  });
  it('needs a title and a screenshot only when the link cannot be read, and a city name when the city is not listed', () => {
    expect(listingAuditSchema.safeParse({ ...input, images: [], title: '' }).success).toBe(true);
    expect(listingAuditSchema.safeParse({ ...input, listingUrl: 'https://www.airbnb.fr/s/Casablanca/homes', images: [] }).success).toBe(false);
    const booking = listingAuditSchema.safeParse({ ...input, listingUrl: 'https://www.booking.com/hotel/ma/x.html', images: [], title: '' });
    expect(booking.error?.issues.map(issue => issue.path[0]).sort()).toEqual(['images', 'title']);
    const other = listingAuditSchema.safeParse({ ...input, city: 'other', cityOther: '' });
    expect(other.success).toBe(false);
    expect(other.error?.issues[0].path[0]).toBe('cityOther');
  });
  it('turns optional numbers into null', () => {
    const parsed = listingAuditSchema.parse({ ...input, nightlyPrice: '', rating: '', reviews: '' });
    expect([parsed.nightlyPrice, parsed.rating, parsed.reviews]).toEqual([null, null, null]);
    expect(data.bedrooms).toBe(2);
  });
});

describe('listing audit result', () => {
  const audit = buildAudit(data, output, 'test-model', new Date('2026-12-17T10:00:00Z'));
  it('scores only the visible criteria and keeps the specific fix from the analysis', () => {
    expect(audit.score).toBe(81); // 97 points notés (annulation non visible), 78,5 gagnés
    expect(audit.fixes[0]).toMatchObject({ id: 'photos', fix: 'Refaire 30 photos en plein jour.', gain: 14 });
    expect(audit.fixes[1]).toMatchObject({ id: 'cover', gain: 4.5 });
    expect(audit.criteria.find(item => item.id === 'cancellation')?.level).toBe('unknown');
  });
  it('projects at the size-adjusted reference rate and separates the management target', () => {
    expect(audit.market.areaName).toBe('Racine');
    // Note de 4,6 sur l’exemple : prix de base 5 % sous le repère de 930 MAD. Les revenus restent ceux d’un logement comparable.
    expect(audit.market.pricing).toMatchObject({ base: 880, reference: 930, cut: 5 });
    expect(audit.market.scenarios?.low).toBeCloseTo(930 * 0.35 * 30.4 * OPEN_SHARE, 0);
    expect(audit.market.scenarios?.mid).toBeCloseTo(930 * 0.47 * 30.4, 0);
    expect(audit.market.scenarios?.high).toBeCloseTo(930 * 0.47 * 30.4, 0);
    expect(audit.market.scenarios?.method).toContain('sans garantie');
    expect(audit.market.months).toHaveLength(12);
    expect(marketContext({ city: 'other', cityOther: 'Rabat', areaId: '', bedrooms: 2 }).scenarios).toBeNull();
  });
  it('shows only the score, labels and first fix before payment', () => {
    const preview = auditPreview(audit);
    expect(preview).toMatchObject({ score: 81, fixesCount: 2, fixLabels: ['Photos', 'Première photo'], topFix: { label: 'Photos' } });
    expect(JSON.stringify(preview)).not.toContain('Description FR');
  });
  it('stores the audit after the readable answers and reads it back', () => {
    const comments = requestComments(data, en.estimate.fields, audit);
    const { text, audit: stored } = splitComments(comments);
    expect(text).toContain('Annonce (Airbnb): https://www.airbnb.fr/rooms/123456');
    expect(text).not.toContain('Description FR');
    expect(stored?.score).toBe(81);
    const prefill = prefillFromRequest({ id: 'r1', fullName: 'Samir', phone: '+212', comments, property: null });
    expect(prefill).toMatchObject({ city: 'Casablanca', bedrooms: 2, address: 'Racine' });
  });
  it('unlocks only after a payment entry and numbers the order', () => {
    expect(isPaid([{ action: 'Estimation · x' }])).toBe(false);
    expect(isPaid([{ action: 'Paiement reçu · 490 MAD par virement' }])).toBe(true);
    expect(orderNumber('cmabc123xyz789')).toBe('AUD-XYZ789');
  });
});

describe('listing audit prompt', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  it('gives Claude the market figures and the criteria', () => {
    const prompt = userPrompt(data);
    expect(prompt).toContain('secteur Racine');
    expect(prompt).toContain('photos (Photos, 14 points)');
    expect(marketBrief({ ...data, city: 'other', cityOther: 'Rabat' })).toContain('Pas de données de marché fiables');
  });
  it('sends the screenshots and reads the JSON answer', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(output) }] }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(generateAudit(data)).resolves.toMatchObject({ summary: output.summary });
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.messages[0].content.filter((block: { type: string }) => block.type === 'image')).toHaveLength(2);
    expect(body.output_config.format.type).toBe('json_schema');
  });
  it('logs the provider usage without the listing, guest or generated text', async () => {
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(Response.json({
        model: 'test-model', usage: { input_tokens: 810, output_tokens: 143, cache_read_input_tokens: 30 },
        content: [{ type: 'text', text: JSON.stringify(output) }],
      })));
      await generateAudit(data);
      expect(info).toHaveBeenCalledWith('listing-audit.usage', {
        model: 'test-model', durationMs: expect.any(Number), stopReason: null, galleryPhotos: 0, screenshots: 2,
        inputTokens: 810, outputTokens: 143, cacheReadTokens: 30, cacheWriteTokens: 0,
      });
    } finally { info.mockRestore(); }
  });
  it('refuses an answer that does not match the format', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{"summary":1}' }] }), { status: 200 })));
    await expect(generateAudit(data)).rejects.toThrow('schema');
  });
});

describe('listing audit pricing and Casablanca area', () => {
  it('requires a neighbourhood in Casablanca only', () => {
    const noArea = listingAuditSchema.safeParse({ ...input, areaId: '' });
    expect(noArea.success).toBe(false);
    expect(noArea.error?.issues.some(issue => issue.path[0] === 'areaId' && issue.message === 'required')).toBe(true);
    expect(listingAuditSchema.safeParse({ ...input, city: 'Meknès', areaId: '' }).success).toBe(true);
  });
  it('raises a low price by steps of 12 % at most', () => {
    const steps = priceSteps(357, 590)!;
    expect(steps.at(-1)).toBe(590);
    [357, ...steps].forEach((price, index, all) => { if (index) expect(price / all[index - 1]).toBeLessThanOrEqual(1.12); });
    expect(priceSteps(580, 590)).toBeNull();
    expect(priceSteps(null, 590)).toBeNull();
    expect(priceSteps(800, 590)).toBeNull();
  });
  it('offers a launch price only to listings with few reviews', () => {
    expect(needsLaunchPrice(null)).toBe(true);
    expect(needsLaunchPrice(3)).toBe(true);
    expect(needsLaunchPrice(29)).toBe(false);
    expect(marketBrief({ ...data, reviews: 29, nightlyPrice: 400 })).toContain('ne proposez pas de prix de lancement');
    expect(marketBrief({ ...data, reviews: 29, nightlyPrice: 400 })).toContain('Paliers de prix prudents');
    expect(marketBrief({ ...data, reviews: 0, nightlyPrice: null })).toContain('prix de lancement conseillé');
  });

  it('never puts reviews first for a new listing, and never sets a launch price above the current price', () => {
    const fixes = [{ id: 'reviews' }, { id: 'photos' }, { id: 'title' }];
    expect(orderFixes(fixes, 0).map(f => f.id)).toEqual(['photos', 'title', 'reviews']);
    expect(orderFixes(fixes, null)[0].id).toBe('photos');
    expect(orderFixes(fixes, 12)[0].id).toBe('reviews');
    expect(launchPrice(520, 504)).toEqual({ price: 504, keepCurrent: true });
    expect(launchPrice(520, 700)).toEqual({ price: 520, keepCurrent: false });
    expect(launchPrice(520, null)).toEqual({ price: 520, keepCurrent: false });
    expect(marketBrief({ ...data, bedrooms: 1, reviews: 0, nightlyPrice: 300 })).toContain('sert déjà de prix de lancement');
    const audit = buildAudit({ ...data, reviews: 0 }, { ...output, criteria: output.criteria.map(c => c.id === 'reviews' ? { ...c, level: 'ko' as const } : c) }, 'test');
    expect(audit.fixes[0].id).not.toBe('reviews');
  });

  it('adds the Casablanca winning-listing benchmarks to the prompt (Coohosty Score)', () => {
    const casa = userPrompt({ ...data, city: 'Casablanca', bedrooms: 1 });
    expect(casa).toContain('11 sur 15 citent un atout concret');
    // Une seule série de prix dans la consigne : le relevé par secteur.
    expect(casa).not.toContain('médiane 610 MAD');
    expect(userPrompt({ ...data, city: 'other', cityOther: 'Rabat' })).not.toContain('11 sur 15');
  });
  it('lists the criteria that were not visible in the preview', () => {
    expect(auditPreview(buildAudit(data, output, 'test')).unknownLabels).toHaveLength(1);
  });
});

describe('revenue from price and occupancy', () => {
  it('uses the advised base price when the listing price is missing', () => {
    const market = marketContext({ city: 'Casablanca', cityOther: '', areaId: 'maarif', bedrooms: 1 });
    expect(market.scenarios?.mid).toBeCloseTo(market.pricing!.base * 0.45 * 30.4, -1);
  });
  it('puts the typical level between the city average and the target without a neighbourhood', () => {
    const result = occupancyScenarios({ city: 'Meknès', nightly: 400 });
    expect(result.low).toBeCloseTo(400 * 0.29 * 30.4, 5);
    expect(result.mid).toBeCloseTo(400 * 0.45 * 30.4, 5);
    expect(result.high).toBeCloseTo(400 * 0.6 * 30.4, 5);
  });
});

describe('neighbourhood typed by the owner', () => {
  it('recognises known names and other spellings, without accents', () => {
    expect(areaFromName('maarif')?.id).toBe('maarif');
    expect(areaFromName('  Aïn Diab ')?.id).toBe('anfa');
    expect(areaFromName('ain sebaa')?.id).toBe('ain-sebaa');
    expect(areaFromName('Californie')).toBeNull();
  });
  it('suggests matching neighbourhoods while typing', () => {
    expect(searchAreas('maa').map(area => area.id)).toContain('maarif');
    expect(searchAreas('belved').map(area => area.id)).toEqual(['roches-noires']);
    expect(searchAreas('').length).toBe(8);
  });
  it('accepts a neighbourhood that is not in the list and keeps its name', () => {
    expect(listingAuditSchema.safeParse({ ...input, areaId: '', areaOther: 'Californie' }).success).toBe(true);
    expect(listingAuditSchema.safeParse({ ...input, areaId: '', areaOther: '' }).success).toBe(false);
    const written = marketContext({ city: 'Casablanca', cityOther: '', areaId: '', areaOther: 'Californie', bedrooms: 2, nightlyPrice: 600 });
    expect(written).toMatchObject({ areaName: 'Californie', area: null });
    expect(written.scenarios?.mid).toBeCloseTo(760 * 0.37 * 30.4, 0);
    expect(marketContext({ city: 'Casablanca', cityOther: '', areaId: '', areaOther: 'Gauthier', bedrooms: 2 }).area?.occupancy).toBe(47);
    expect(marketBrief(listingAuditSchema.parse({ ...input, areaId: '', areaOther: 'Californie' }))).toContain('Quartier indiqué par le propriétaire : Californie');
  });
});

describe('market figures are always in dirhams, as a sourced range', () => {
  it('converts Airbtics prices from dollars to MAD', () => {
    const market = marketContext({ city: 'Casablanca', cityOther: '', areaId: 'maarif', bedrooms: 1 });
    expect(market.area).toMatchObject({ currency: 'MAD', adr: 620, source: 'Airbtics' });
    const brief = marketBrief({ ...data, areaId: 'maarif' });
    expect(brief).toContain('prix moyen 620 MAD par nuit');
    expect(brief).not.toMatch(/USD|\$/);
  });
  it('keeps AirROI prices unchanged', () => {
    expect(marketContext({ city: 'Casablanca', cityOther: '', areaId: 'anfa', bedrooms: 1 }).area).toMatchObject({ currency: 'MAD', adr: 836 });
  });
  it('gives Claude the figures for the same size from both sources, with no dollar amount', () => {
    const two = userPrompt({ ...data, city: 'Casablanca', areaId: 'maarif', bedrooms: 2 });
    expect(two).toContain('Logements de 2 chambres (AirROI');
    expect(two).toContain('899 MAD la nuit et 37 %');
    expect(two).toContain('47 % d\'occupation et 627 MAD');
    expect(two).not.toMatch(/USD|\$/);
    expect(userPrompt({ ...data, city: 'Casablanca', bedrooms: 0 })).toContain('Studios (AirROI');
    expect(userPrompt({ ...data, city: 'Casablanca', bedrooms: 6 })).toContain('Données insuffisantes');
    expect(userPrompt({ ...data, city: 'other', cityOther: 'Rabat' })).not.toContain('Repères du marché de Casablanca');
  });
});

describe('Casablanca study', () => {
  it('maps neighbourhoods chosen or written to a study area', () => {
    expect(studyZoneFor('maarif')).toBe('maarif');
    expect(studyZoneFor('anfa')).toBe('ain-diab');
    expect(studyZoneFor('', 'Anfa Park, CFC')).toBe('cfc');
    expect(studyZoneFor('', 'près de Casa Port')).toBe('casa-port');
    expect(studyZoneFor('', 'Derb Ghallef')).toBeNull();
    expect(studyZoneFor('', 'Palmier')).toBe('palmier');
    expect(studyZoneFor('', 'près du Parc de la Ligue Arabe')).toBe('palmier');
  });
  it('gives every sector the 21 December 2026 one-bedroom benchmark', () => {
    const brief = casablancaStudyBrief({ areaId: '', areaOther: 'Palmier', bedrooms: 1, nightlyPrice: 600 });
    expect(brief).toContain('Secteur Palmier (20 annonces relevées, relevé du 21 décembre 2026, 1 chambre, prix moyen week-end et semaine)');
    expect(brief).toContain('prix médian 598 MAD');
    expect(brief).toMatch(/Secteur Palmier[^\n]*parking 95 %/);
    expect(casablancaStudyBrief({ areaId: 'maarif', bedrooms: 1, nightlyPrice: null })).toMatch(/Secteur Maârif[^\n]*parking 70 %/);
    expect(studyBasePrice({ areaId: '', areaOther: 'Palmier', bedrooms: 1 })).toEqual({ price: 600, zone: 'Palmier' });
    expect(studyBasePrice({ areaId: '', areaOther: 'Casa Port', bedrooms: 1 }).price).toBe(1010);
  });
  it('gives Claude the area benchmarks, the price position and the ranking signals', () => {
    const brief = casablancaStudyBrief({ areaId: 'maarif', bedrooms: 1, nightlyPrice: 520 });
    expect(brief).toContain('Secteur Maârif (20 annonces');
    expect(brief).toContain('prix médian 635 MAD');
    expect(brief).toContain('-18 % du prix médian du secteur');
    expect(brief).toContain('10 % les moins appréciés');
    expect(brief).toContain('-3 %');
    expect(brief).not.toMatch(/USD|\$/);
    expect(casablancaStudyBrief({ areaId: '', areaOther: 'Derb Ghallef', bedrooms: 1, nightlyPrice: null })).toContain('pas dans les 17 secteurs');
    expect(casablancaStudyBrief({ areaId: 'gauthier', bedrooms: 2, nightlyPrice: 700 })).toContain(`${casablancaStudy.twoBedrooms.n} annonces de 2 chambres`);
  });
  it('is part of the Casablanca prompt only', () => {
    expect(userPrompt({ ...data, city: 'Casablanca', areaId: 'cfc' as never, areaOther: 'CFC', bedrooms: 1 })).toContain('Étude COOHOSTY des annonces de Casablanca');
    expect(userPrompt({ ...data, city: 'other', cityOther: 'Rabat' })).not.toContain('Étude COOHOSTY');
  });
  it('scores self check-in as its own criterion', () => {
    expect(listingCriteria.find(item => item.id === 'selfcheckin')?.points).toBe(8);
  });
});

describe('advised price and MAD gain from the Casablanca study', () => {
  it('starts the advised base price from the neighbourhood median of the study', () => {
    expect(studyBasePrice({ areaId: 'maarif', bedrooms: 1 }).price).toBe(640);
    expect(studyBasePrice({ areaId: '', areaOther: 'Derb Ghallef', bedrooms: 1 }).price).toBe(550);
    expect(studyBasePrice({ areaId: 'maarif', bedrooms: 2 }).price).toBe(880);
    expect(marketContext({ city: 'Casablanca', cityOther: '', areaId: 'maarif', bedrooms: 1 }).pricing?.base).toBe(640);
  });
  it('caps the combined illustrative gains at 30 percent of typical income', () => {
    const fixes = withMadGains([{ gain: 32 }, { gain: 8 }], { low: 3000, mid: 4500, high: 6000, source: 'market', method: '' });
    expect(fixes.map(item => item.mad)).toEqual([{ low: 540, high: 1080 }, { low: 130, high: 270 }]);
    expect(totalMadGain(fixes)).toEqual({ low: 670, high: 1350 });
    // Une annonce presque parfaite n'a presque plus rien à gagner : 3 points perdus sur 40, pas tout l'écart.
    expect(totalMadGain(withMadGains([{ gain: 3 }], { low: 3000, mid: 4500, high: 6000, source: 'market', method: '' }))!.high).toBe(100);
    expect(withMadGains([{ gain: 8 }], null)[0].mad).toBeUndefined();
    expect(totalMadGain([{}])).toBeNull();
  });
  it('stores the MAD gain in the audit', () => {
    const audit = buildAudit(data, output, 'test');
    const total = totalMadGain(audit.fixes)!;
    expect(audit.fixes.every(item => item.mad && item.mad.high >= item.mad.low)).toBe(true);
    expect(total.high).toBeLessThanOrEqual(Math.min(audit.market.scenarios!.mid * 0.30, 900 * 30.4 * 0.60 - audit.market.scenarios!.mid));
  });
});

describe('seasons and special periods', () => {
  it('gives Claude the seasons, Ramadan and the MRE summer, with Casablanca events only for Casablanca', () => {
    const casa = userPrompt({ ...data, city: 'Casablanca', areaId: 'maarif' });
    for (const text of ['Saisons et périodes spéciales', 'Été (juin à septembre)', 'Hiver (novembre à mars)', 'Ramadan 2027', 'opération Marhaba', 'Jazzablanca', 'Foire internationale de Casablanca']) expect(casa).toContain(text);
    const meknes = userPrompt({ ...data, city: 'Meknès' });
    expect(meknes).toContain('Ramadan 2027');
    expect(meknes).not.toContain('Jazzablanca');
    expect(seasonsBrief('Casablanca')).not.toMatch(/USD|\$/);
  });
  it('accepts seasonal titles and a seasonal plan, and still reads older audits', () => {
    expect(modelOutputSchema.parse({ ...output, titles: [{ lang: 'fr', text: 'Studio clim · Corniche', season: 'ete' }], seasonalPlan: ['Été : climatisation'] }).seasonalPlan).toEqual(['Été : climatisation']);
    expect(modelOutputSchema.parse(output).seasonalPlan).toBeUndefined();
  });
});

describe('settings given by the owner', () => {
  it('scores instant booking, cancellation and calendar from the owner’s answers, over Claude’s reading', () => {
    const owned = listingAuditSchema.parse({ ...input, instantBook: 'no', cancellation: 'flexible', minNights: '3', calendarMonths: '12' });
    const unknown = { ...output, criteria: output.criteria.map(item => ['instant', 'calendar', 'cancellation'].includes(item.id) ? { ...item, level: 'unknown' as const, fix: '' } : item) };
    const audit = buildAudit(owned, unknown, 'test');
    const level = (id: string) => audit.criteria.find(item => item.id === id)?.level;
    expect([level('instant'), level('cancellation'), level('calendar')]).toEqual(['ko', 'ok', 'mid']);
    expect(audit.criteria.find(item => item.id === 'instant')?.observation).toContain('réservation instantanée désactivée');
    expect(audit.fixes.find(item => item.id === 'instant')?.fix).toContain('réservation instantanée');
    expect(audit.score).not.toBe(buildAudit(data, unknown, 'test').score);
    expect(buildAudit(listingAuditSchema.parse({ ...input, calendarMonths: '1' }), unknown, 'test').criteria.find(item => item.id === 'calendar')?.level).toBe('ko');
  });
  it('tells Claude the owner’s settings and keeps them in the request notes', () => {
    const owned = listingAuditSchema.parse({ ...input, instantBook: 'yes', minNights: '2' });
    expect(userPrompt(owned)).toContain('- Réservation instantanée : activée');
    expect(userPrompt(owned)).toContain('- Séjour minimum : 2 nuits');
    expect(userPrompt(data)).not.toContain('Réglages indiqués par le propriétaire');
    expect(requestComments(owned, { type: 'Type', bedrooms: 'Chambres', city: 'Ville', address: 'Quartier' })).toContain('Réservation instantanée : activée');
    expect(listingAuditSchema.safeParse({ ...input, cancellation: 'none' }).success).toBe(false);
  });
});
