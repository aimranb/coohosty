// Audit d'annonce en ligne : le propriétaire colle le lien et le contenu de son annonce, Claude prépare l'audit,
// le propriétaire voit un aperçu et reçoit l'audit complet après le virement de 490 MAD.
// Ce fichier contient ce qui est partagé entre le site, l'API et l'admin (aucun appel externe ici).
import { z } from 'zod';
import { locales } from '@/config/site';
import { estimatorCities, cityBaselines, type EstimatorCity, type Scenarios } from './estimator';
import { listingCriteria, scoreListing, monthlyProjection, pricingPlan, defaultPricing, type Level } from './audit-tools';
import { comparableRange, marketConfidence, listingScenarios, type Comparison } from './listing-market';
import { casablancaMarket } from '@/config/casablanca-market';
import { casablancaAreas, areaSources, areaAdrMad, areaFromName } from '@/config/casablanca-areas';

export const LISTING_AUDIT_SOURCE = 'listing-audit';
export const LISTING_AUDIT_PRICE = 490;
export const PAYMENT_PREFIX = 'Paiement reçu';
export const AUDIT_MARKER = '\n\n=== AUDIT JSON ===\n';
export const MAX_IMAGES = 6;
export const MAX_IMAGE_CHARS = 900_000;

export const listingTypes = ['apartment', 'studio', 'villa', 'riad'] as const;
export const typeLabels: Record<typeof listingTypes[number], string> = { apartment: 'Appartement', studio: 'Studio', villa: 'Villa', riad: 'Riad ou maison' };
export const auditCities = [...estimatorCities, 'other'] as const;

const PLATFORMS: { id: string; name: string; hosts: RegExp }[] = [
  { id: 'airbnb', name: 'Airbnb', hosts: /(^|\.)airbnb\.[a-z.]{2,8}$/ },
  { id: 'booking', name: 'Booking.com', hosts: /(^|\.)booking\.com$/ },
  { id: 'vrbo', name: 'Vrbo', hosts: /(^|\.)(vrbo\.com|abritel\.fr|homeaway\.[a-z.]{2,8})$/ },
];
/** Plateforme d'un lien d'annonce, ou null si le lien n'est pas une annonce Airbnb, Booking.com ou Vrbo. */
export function platformOf(url: string) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    const host = parsed.hostname.toLowerCase();
    return PLATFORMS.find(platform => platform.hosts.test(host)) ?? null;
  } catch { return null; }
}

/** Vrai pour un lien d'annonce Airbnb, que le site sait lire : le titre et les captures deviennent facultatifs. */
export function readableLink(url: string) {
  return platformOf(url)?.id === 'airbnb' && /\/rooms\/(?:plus\/)?\d{3,25}(?:[/?#]|$)/.test(url);
}

const text = (max: number) => z.string().trim().max(max, 'tooLong').refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value), 'invalid');
const optionalNumber = (max: number) => z.union([z.literal(''), z.coerce.number().finite().min(0).max(max)]).optional().transform(value => value === '' || value === undefined ? null : value);

const auditFields = z.object({
  listingUrl: z.string().trim().max(1000).refine(value => platformOf(value) !== null, 'url'),
  // Facultatif pour Airbnb : le site lit le titre sur la page de l'annonce. Obligatoire pour Booking.com et Vrbo.
  title: text(200).default(''),
  description: text(8000).default(''),
  city: z.enum(auditCities), cityOther: text(80).default(''),
  areaId: z.string().max(40).default(''),
  // Quartier écrit par le propriétaire quand il n'est pas dans les suggestions.
  areaOther: text(80).default(''),
  type: z.enum(listingTypes), bedrooms: z.coerce.number().int().min(0).max(10),
  nightlyPrice: optionalNumber(100_000).refine(n => n === null || n >= 1, 'invalid'), rating: optionalNumber(5), reviews: optionalNumber(100_000),
  // Réglages que la page publique d'Airbnb ne montre pas : le propriétaire les choisit dans le formulaire (facultatifs).
  instantBook: z.enum(['', 'yes', 'no']).default(''),
  cancellation: z.enum(['', 'flexible', 'moderate', 'strict']).default(''),
  minNights: z.enum(['', '1', '2', '3']).default(''),
  calendarMonths: z.enum(['', '1', '3', '6', '12']).default(''),
  // Nuits réservées sur les 30 derniers jours : permet de comparer le revenu réel au marché.
  bookedNights: optionalNumber(30).refine(n => n === null || Number.isInteger(n), 'invalid'),
  images: z.array(z.object({ mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(100).max(MAX_IMAGE_CHARS).regex(/^[A-Za-z0-9+/=]+$/) })).max(MAX_IMAGES, 'images').default([]),
  fullName: text(120).pipe(z.string().min(2, 'required')),
  phone: z.string().trim().max(24).refine(value => /^\+?[\d ().-]{8,24}$/.test(value) && value.replace(/\D/g, '').length >= 8 && value.replace(/\D/g, '').length <= 15, 'phone'),
  email: z.union([z.literal(''), z.email('email').max(254)]).default('').transform(value => value.trim().toLowerCase()),
  consent: z.boolean().refine(value => value, 'consent'),
  locale: z.enum(locales), submissionKey: z.uuid(), honeypot: z.string().max(0, 'invalid'), turnstileToken: z.string().max(2048).optional(),
}).refine(value => value.city !== 'other' || value.cityOther.length >= 2, { path: ['cityOther'], message: 'required' })
  .refine(value => value.city !== 'Casablanca' || value.areaId.length > 0 || value.areaOther.length >= 2, { path: ['areaId'], message: 'required' })
  .refine(value => readableLink(value.listingUrl) || value.title.length >= 3, { path: ['title'], message: 'required' })
  .refine(value => readableLink(value.listingUrl) || value.images.length > 0, { path: ['images'], message: 'images' });
export const listingAuditSchema = auditFields;
export const followUpSchema = auditFields.safeExtend({ fullName: z.string(), phone: z.string() });
export type ListingAuditInput = z.input<typeof listingAuditSchema>;
export type ListingAuditData = z.output<typeof listingAuditSchema>;

// Ce que Claude renvoie (format JSON imposé).
export const criterionIds = listingCriteria.map(item => item.id) as [string, ...string[]];
export const modelOutputSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  criteria: z.array(z.object({ id: z.enum(criterionIds), level: z.enum(['ok', 'mid', 'ko', 'unknown']), observation: z.string(), fix: z.string(), measured: z.number().min(0).max(1).optional() })),
  // season : « annee » pour un titre de toute l'année, « ete » ou « hiver » pour un titre de saison (absent des anciens audits).
  titles: z.array(z.object({ lang: z.enum(['fr', 'en']), text: z.string(), season: z.enum(['annee', 'ete', 'hiver']).optional() })),
  descriptionFr: z.string(), descriptionEn: z.string(),
  photoPlan: z.array(z.string()), amenitiesToAdd: z.array(z.string()),
  pricingAdvice: z.string(), visibilityActions: z.array(z.string()),
  // Calendrier de saison : période, mots-clés et changements à faire (absent des anciens audits).
  seasonalPlan: z.array(z.string()).optional(),
});
export type ModelOutput = z.infer<typeof modelOutputSchema>;

// Données de marché utilisées pour l'audit (les mêmes que l'estimateur de l'admin).
export type MarketContext = {
  city: string; marketCity: EstimatorCity | null; areaName: string | null;
  // « USD » ne reste que pour relire les anciens audits enregistrés ; les nouveaux sont toujours en MAD.
  area: { adr: number; occupancy: number; listings: number; currency: 'MAD' | 'USD'; source: string; period: string } | null;
  comparison?: Comparison | null;
  rates?: { low: number; typical: number; high: number };
  // Revenu au tarif de référence avec l'occupation du meilleur quart des annonces (absent des anciens audits).
  top?: { occupancy: number | null; revenue: number } | null;
  scenarios: Scenarios | null; pricing: ReturnType<typeof pricingPlan> | null; months: ReturnType<typeof monthlyProjection> | null;
};
/** Meilleur quart des annonces, observé par AirROI : ce que font déjà 1 annonce sur 4, pas un objectif commercial. */
function topQuarter(city: EstimatorCity, base: number) {
  if (city === 'Casablanca') {
    const occupancy = casablancaMarket.airroi.occupancySpread.topQuarter;
    return { occupancy, revenue: base * 30.4 * occupancy / 100 };
  }
  const revenue = cityBaselines[city].topQuartile;
  return revenue ? { occupancy: null, revenue } : null;
}
export function marketContext(input: Pick<ListingAuditData, 'city' | 'cityOther' | 'areaId' | 'bedrooms'> & { areaOther?: string; nightlyPrice?: number | null; type?: string }): MarketContext {
  if (input.city === 'other') return { city: input.cityOther, marketCity: null, areaName: null, area: null, scenarios: null, pricing: null, months: null };
  const city = input.city;
  // Quartier choisi dans les suggestions, sinon reconnu dans le nom écrit ; un quartier inconnu garde son nom mais prend les chiffres de la ville.
  const area = city === 'Casablanca' ? casablancaAreas.find(item => item.id === input.areaId) ?? areaFromName(input.areaOther ?? '') : null;
  const writtenArea = city === 'Casablanca' && !area && input.areaOther ? input.areaOther : null;
  const source = area ? areaSources[area.source] : null;
  const comparison = city === 'Casablanca' ? comparableRange(input) : null;
  const base = city === 'Casablanca' ? comparison?.base : cityBaselines[city].adr;
  const projection = base ? listingScenarios(city, base, comparison, area?.occupancy) : null;
  return {
    city, marketCity: city, comparison, rates: projection?.rates, areaName: area?.name ?? writtenArea,
    // Toujours en dirhams : un prix en dollars recopié tel quel finissait dans le rapport (« 63 USD »).
    area: area && source ? { adr: areaAdrMad(area), occupancy: area.occupancy, listings: area.listings, currency: 'MAD', source: source.name, period: area.period ?? source.period } : null,
    top: base ? topQuarter(city, base) : null,
    scenarios: projection?.scenarios ?? null, pricing: base ? pricingPlan(defaultPricing(base)) : null,
    months: city === 'Casablanca' && projection ? monthlyProjection(projection.scenarios.mid) : null,
  };
}

/** Prix de lancement : jamais au-dessus du prix actuel (sinon on garde le prix actuel jusqu'aux 5 premiers avis). */
export function launchPrice(launch: number, current: number | null): { price: number; keepCurrent: boolean } {
  return current !== null && current > 0 && current <= launch ? { price: current, keepCurrent: true } : { price: launch, keepCurrent: false };
}
/** Annonce neuve (moins de 5 avis) : les avis ne se corrigent pas tout de suite, la correction n° 1 doit être actionnable. */
export function orderFixes<T extends { id: string }>(fixes: T[], reviews: number | null): T[] {
  if (!needsLaunchPrice(reviews)) return fixes;
  return [...fixes.filter(item => item.id !== 'reviews'), ...fixes.filter(item => item.id === 'reviews')];
}
/** Montée de prix prudente : paliers de 12 % au plus, jusqu'au prix de base conseillé. Null si le prix actuel est déjà proche ou au-dessus. */
export function priceSteps(current: number | null, base: number): number[] | null {
  if (current === null || current <= 0 || current >= base * 0.92) return null;
  const steps: number[] = [];
  let price = current;
  while (price < base && steps.length < 5) {
    const next = Math.min(base, Math.floor((price * 112) / 100));
    if (next <= price) break;
    price = next;
    steps.push(price);
  }
  return steps;
}

/** Une annonce avec moins de 5 avis a encore besoin d'un prix de lancement. */
export const needsLaunchPrice = (reviews: number | null) => reviews === null || reviews < 5;

// L'audit complet, tel qu'il est enregistré dans la demande.
export type ListingAudit = {
  version: 1;
  settings?: Pick<ListingAuditData, 'city' | 'cityOther' | 'areaId' | 'areaOther' | 'type' | 'instantBook' | 'cancellation' | 'minNights' | 'calendarMonths'>;
  photosChecked?: number;
  // Note calculée sans Claude : les textes manquent, l'audit doit être terminé à la main.
  provisional?: true;
  // Avis graves (moins de 4,5 ou alerte « 10 % les moins appréciés ») : la note est plafonnée tant qu'ils ne sont pas corrigés.
  reviewLimit?: true;
  followUp?: ListingAudit;
  createdAt: string; model: string;
  listing: { url: string; platform: string; title: string; city: string; areaName: string | null; type: string; bedrooms: number; nightlyPrice: number | null; rating: number | null; reviews: number | null; images: number; bookedNights?: number | null };
  score: number | null; verdict: string;
  // mad : gain estimé en MAD par mois (absent des audits enregistrés avant le 19/12/2026).
  fixes: { id: string; label: string; fix: string; gain: number; mad?: { low: number; high: number } }[];
  criteria: (ModelOutput['criteria'][number] & { label: string; points: number })[];
  ai: Omit<ModelOutput, 'criteria'>;
  market: MarketContext;
};

const ownerLabels = {
  instantBook: { yes: 'activée', no: 'désactivée' },
  cancellation: { flexible: 'flexibles', moderate: 'modérées', strict: 'strictes' },
  minNights: { '1': '1 nuit', '2': '2 nuits', '3': '3 nuits ou plus' },
  calendarMonths: { '1': '1 mois', '3': '3 mois', '6': '6 mois', '12': '12 mois' },
} as const;

/** Réglages donnés par le propriétaire, en phrases simples (pour Claude et pour le rapport). */
export function ownerSettings(data: Pick<ListingAuditData, 'instantBook' | 'cancellation' | 'minNights' | 'calendarMonths'>) {
  const lines: string[] = [];
  if (data.instantBook) lines.push(`Réservation instantanée : ${ownerLabels.instantBook[data.instantBook]}`);
  if (data.cancellation) lines.push(`Conditions d’annulation : ${ownerLabels.cancellation[data.cancellation]}`);
  if (data.minNights) lines.push(`Séjour minimum : ${ownerLabels.minNights[data.minNights]}`);
  if (data.calendarMonths) lines.push(`Calendrier ouvert sur ${ownerLabels.calendarMonths[data.calendarMonths]}`);
  return lines;
}

/** Niveau des critères que le propriétaire a renseignés lui-même. Ils priment sur la lecture de Claude. */
export function ownerLevels(data: Pick<ListingAuditData, 'instantBook' | 'cancellation' | 'minNights' | 'calendarMonths'>) {
  const levels: Partial<Record<'instant' | 'cancellation' | 'calendar', { level: Level; observation: string }>> = {};
  if (data.instantBook) levels.instant = { level: data.instantBook === 'yes' ? 'ok' : 'ko', observation: `Indiqué par le propriétaire : réservation instantanée ${ownerLabels.instantBook[data.instantBook]}.` };
  if (data.cancellation) levels.cancellation = { level: data.cancellation === 'strict' ? 'ko' : 'ok', observation: `Indiqué par le propriétaire : conditions d’annulation ${ownerLabels.cancellation[data.cancellation]}.` };
  if (data.calendarMonths === '1' || data.minNights === '3' || (data.minNights && data.calendarMonths)) {
    const months = data.calendarMonths ? Number(data.calendarMonths) : null;
    const nights = data.minNights ? Number(data.minNights) : null;
    const level: Level = months === 1 ? 'ko' : (months !== null && months < 6) || nights === 3 ? 'mid' : 'ok';
    const parts = [nights !== null && `séjour minimum de ${ownerLabels.minNights[data.minNights as '1' | '2' | '3']}`, months !== null && `calendrier ouvert sur ${ownerLabels.calendarMonths[data.calendarMonths as '1' | '3' | '6' | '12']}`].filter(Boolean);
    levels.calendar = { level, observation: `Indiqué par le propriétaire : ${parts.join(', ')}.` };
  }
  return levels;
}

/** Note maximale quand les avis signalent un vrai problème : de bons réglages ne compensent pas un logement qui déçoit. */
export const REVIEW_LIMIT = 59;
/** En dessous de 3 avis, une seule mauvaise note peut tout faire baisser : pas de plafond. */
const MIN_REVIEWS_FOR_LIMIT = 3;
export const hasReviewLimit = (level: string | undefined, reviews: number | null) => level === 'ko' && (reviews ?? 0) >= MIN_REVIEWS_FOR_LIMIT;
export const limitScore = (score: number | null, limited: boolean) => score !== null && limited ? Math.min(score, REVIEW_LIMIT) : score;

export function buildAudit(data: ListingAuditData, output: ModelOutput, model: string, now = new Date()): ListingAudit {
  const market = marketContext(data);
  const fixFor = (id: string) => listingCriteria.find(item => item.id === id)?.fix ?? '';
  const owner = ownerLevels(data);
  const byId = new Map(output.criteria.map(item => {
    const given = owner[item.id as keyof typeof owner];
    if (!given) return [item.id, item];
    const same = item.level === given.level;
    return [item.id, { ...item, level: given.level, observation: same && item.observation ? item.observation : given.observation, fix: given.level === 'ok' ? '' : same && item.fix ? item.fix : fixFor(item.id) }];
  }));
  for (const [id, given] of Object.entries(owner)) if (given && !byId.has(id)) byId.set(id, { id, level: given.level, observation: given.observation, fix: given.level === 'ok' ? '' : fixFor(id) });
  const measured = Object.fromEntries([...byId].map(([id, item]) => [id, item.measured]));
  const answers = Object.fromEntries([...byId].filter(([, item]) => item.level !== 'unknown').map(([id, item]) => [id, item.level as Level]));
  const raw = scoreListing(answers, measured);
  const reviewLimit = hasReviewLimit(answers.reviews, data.reviews);
  const score = limitScore(raw.score, reviewLimit);
  const scored = { ...raw, score, verdict: score === raw.score ? raw.verdict : 'Annonce à retravailler' };
  const { city, cityOther, areaId, areaOther, type, instantBook, cancellation, minNights, calendarMonths } = data;
  const { criteria: _criteria, ...ai } = { ...output, titles: output.titles.map(item => ({ ...item, text: fitTitle(item.text) })).filter((item, index, all) => item.text && all.findIndex(other => other.text === item.text) === index) };
  void _criteria;
  return {
    version: 1, settings: { city, cityOther, areaId, areaOther, type, instantBook, cancellation, minNights, calendarMonths }, createdAt: now.toISOString(), model,
    listing: { url: data.listingUrl, platform: platformOf(data.listingUrl)?.name ?? '', title: data.title, city: market.city, areaName: market.areaName, type: typeLabels[data.type], bedrooms: data.bedrooms, nightlyPrice: data.nightlyPrice, rating: data.rating, reviews: data.reviews, images: data.images.length, bookedNights: data.bookedNights },
    score: scored.score, verdict: scored.verdict, ...(reviewLimit ? { reviewLimit: true as const } : {}),
    fixes: withMadGains(orderFixes(scored.fixes.map(item => ({ ...item, fix: byId.get(item.id)?.fix.trim() || item.fix })), data.reviews),
      market.scenarios && market.top ? { ...market.scenarios, high: market.top.revenue } : null),
    criteria: listingCriteria.map(item => ({ id: item.id, label: item.label, points: item.points, level: byId.get(item.id)?.level ?? 'unknown', observation: byId.get(item.id)?.observation ?? '', fix: byId.get(item.id)?.fix ?? '', ...(byId.get(item.id)?.measured === undefined ? {} : { measured: byId.get(item.id)!.measured }) })),
    ai, market,
  };
}

/**
 * Gain estimé en MAD par mois pour chaque correction : l'écart entre le revenu typique du quartier et celui du meilleur
 * quart des annonces, plafonné à 30 % du scénario central et réparti selon les points perdus.
 * L'écart entier ne vaut que pour une annonce qui perd au moins 40 points : une annonce à 97/100 n'a presque plus rien à gagner.
 * La somme des gains ne dépasse jamais cet écart. Estimation COOHOSTY, pas une garantie.
 */
const FULL_POTENTIAL_POINTS = 40;
export function withMadGains<T extends { gain: number }>(fixes: T[], scenarios: Scenarios | null): (T & { mad?: { low: number; high: number } })[] {
  const lost = fixes.reduce((sum, item) => sum + item.gain, 0);
  const gap = scenarios ? Math.max(0, Math.min(scenarios.high - scenarios.mid, scenarios.mid * 0.30)) : 0;
  const potential = gap * Math.min(1, lost / FULL_POTENTIAL_POINTS);
  if (!potential || !lost) return fixes;
  const round = (value: number) => Math.floor(value / 10) * 10;
  return fixes.map(item => ({ ...item, mad: { low: round(potential * item.gain / lost / 2), high: round(potential * item.gain / lost) } }));
}
/** Gain total estimé si toutes les corrections sont faites, ou null pour un ancien audit. */
export function totalMadGain(fixes: { mad?: { low: number; high: number } }[]) {
  const withGain = fixes.filter(item => item.mad);
  if (!withGain.length) return null;
  return { low: withGain.reduce((sum, item) => sum + item.mad!.low, 0), high: withGain.reduce((sum, item) => sum + item.mad!.high, 0) };
}

/** Revenu brut des 30 derniers jours, d'après le prix et les nuits indiqués par le propriétaire. Null s'il manque un chiffre. */
export function currentRevenue(listing: Pick<ListingAudit['listing'], 'nightlyPrice' | 'bookedNights'>) {
  return listing.nightlyPrice && listing.bookedNights !== null && listing.bookedNights !== undefined ? listing.nightlyPrice * listing.bookedNights : null;
}

// Temps nécessaire pour chaque correction : ce qui se change dans l'application passe avant ce qui demande une visite.
export const fixTiming: Record<string, 'today' | 'week' | 'month'> = {
  title: 'today', description: 'today', amenities: 'today', instant: 'today', cancellation: 'today', calendar: 'today', price: 'today', cover: 'today',
  photos: 'week', selfcheckin: 'week', response: 'month', reviews: 'month',
};
/** Note obtenue si toutes les corrections d'une étape (et des précédentes) sont faites. */
export function projectedScore(audit: Pick<ListingAudit, 'criteria' | 'score' | 'reviewLimit'>, done: string[]) {
  const rated = audit.criteria.filter(item => item.level !== 'unknown');
  if (audit.score === null || !rated.length) return null;
  const answers = Object.fromEntries(rated.map(item => [item.id, done.includes(item.id) ? 'ok' as const : item.level as Level]));
  return limitScore(scoreListing(answers, Object.fromEntries(rated.map(item => [item.id, item.measured]))).score, audit.reviewLimit === true && !done.includes('reviews'));
}

/** Titres utilisables : 50 caractères au plus (limite d'Airbnb). Un titre trop long perd ses derniers mots-clés, jamais un mot coupé. */
export function fitTitle(text: string, max = 50) {
  let title = text.trim().replace(/\s+/g, ' ');
  while (title.length > max) {
    const cut = Math.max(...['|', '·', '•', '–', ' - ', ','].map(mark => title.lastIndexOf(mark)));
    if (cut < 10) return '';
    title = title.slice(0, cut).trim();
  }
  return title;
}

/** Aperçu montré avant le paiement : la note et les points à corriger, sans le contenu des corrections. */
export function auditPreview(audit: ListingAudit) {
  return {
    coverage: { rated: audit.criteria.filter(c => c.level !== 'unknown').length, total: audit.criteria.length },
    confidence: marketConfidence(audit.market.comparison),
    comparison: audit.market.comparison ? { name: audit.market.comparison.name, count: audit.market.comparison.count, low: audit.market.comparison.low, high: audit.market.comparison.high, sample: audit.market.comparison.local ? 'sector' : 'city' } : null,
    rates: audit.market.rates, base: audit.market.pricing?.base, photosChecked: audit.photosChecked,
    provisional: audit.provisional === true, reviewLimit: audit.reviewLimit === true,
    score: audit.score, verdict: audit.verdict, fixesCount: audit.fixes.length,
    fixLabels: audit.fixes.map(item => item.label), unknownLabels: audit.criteria.filter(item => item.level === 'unknown').map(item => item.label), topFix: audit.fixes[0] ? { label: audit.fixes[0].label, fix: audit.fixes[0].fix } : null,
    revenue: audit.market.scenarios ? { low: Math.round(audit.market.scenarios.low / 100) * 100, high: Math.round(audit.market.scenarios.high / 100) * 100 } : null,
    // Identifiants : l'aperçu gratuit traduit les critères et le verdict dans la langue du site.
    fixIds: audit.fixes.map(item => item.id), unknownIds: audit.criteria.filter(item => item.level === 'unknown').map(item => item.id),
    level: audit.score === null ? null : audit.score >= 80 ? 'good' as const : audit.score >= 60 ? 'fair' as const : 'poor' as const,
    // Ce que le propriétaire peut gagner : note atteinte avec les corrections rapides, et potentiel total.
    reach: projectedScore(audit, audit.fixes.filter(fix => fixTiming[fix.id] === 'today').map(fix => fix.id)), gain: totalMadGain(audit.fixes), fixGains: audit.fixes.map(item => item.gain),
    titles: audit.ai.titles.length, strengths: audit.ai.strengths.length,
  };
}
export type AuditPreview = ReturnType<typeof auditPreview>;

export const orderNumber = (id: string) => `AUD-${id.slice(-6).toUpperCase()}`;

// La demande garde les réponses du propriétaire en texte (lisibles dans l'admin et par « Estimer ce bien »),
// puis l'audit en JSON après une ligne de séparation.
export function requestComments(data: ListingAuditData, labels: { type: string; bedrooms: string; city: string; address: string }, audit?: ListingAudit | null) {
  const platform = platformOf(data.listingUrl)?.name ?? '';
  const market = marketContext(data);
  const lines = [
    `${labels.type}: ${typeLabels[data.type]}`, `${labels.bedrooms}: ${data.bedrooms}`, `${labels.city}: ${market.city}`, `${labels.address}: ${market.areaName ?? ''}`,
    `Annonce (${platform}): ${data.listingUrl}`, `Titre: ${data.title}`,
    ...(data.nightlyPrice !== null ? [`Prix par nuit: ${data.nightlyPrice} MAD`] : []),
    ...(data.rating !== null ? [`Note: ${data.rating}`] : []), ...(data.reviews !== null ? [`Avis: ${data.reviews}`] : []),
    ...(data.bookedNights !== null ? [`Nuits réservées sur 30 jours: ${data.bookedNights}`] : []),
    ...ownerSettings(data), `Captures: ${data.images.length}`, `Commande audit: ${LISTING_AUDIT_PRICE} MAD par virement`,
  ];
  return lines.join('\n') + (audit ? AUDIT_MARKER + JSON.stringify(audit) : '');
}
export function splitComments(comments: string | null): { text: string; audit: ListingAudit | null } {
  if (!comments) return { text: '', audit: null };
  const index = comments.indexOf(AUDIT_MARKER);
  if (index < 0) return { text: comments, audit: null };
  try { return { text: comments.slice(0, index), audit: JSON.parse(comments.slice(index + AUDIT_MARKER.length)) as ListingAudit }; }
  catch { return { text: comments.slice(0, index), audit: null }; }
}
/** Vrai si le propriétaire peut lire l'audit complet : une note provisoire n'a pas encore ses textes. */
export const isComplete = (audit: ListingAudit | null): audit is ListingAudit & { provisional?: undefined } => audit !== null && !audit.provisional;
export const isPaid = (activities: { action: string }[]) => activities.some(activity => activity.action.startsWith(PAYMENT_PREFIX));
