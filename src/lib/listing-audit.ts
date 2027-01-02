// Audit d'annonce en ligne : le propriétaire colle le lien et le contenu de son annonce, Claude prépare l'audit,
// le propriétaire voit un aperçu et reçoit l'audit complet après le virement de 490 MAD.
// Ce fichier contient ce qui est partagé entre le site, l'API et l'admin (aucun appel externe ici).
import { z } from 'zod';
import { locales } from '@/config/site';
import { estimatorCities, cityBaselines, type EstimatorCity, type Scenarios } from './estimator';
import { listingCriteria, scoreListing, monthlyProjection, pricingPlan, defaultPricing, type Level } from './audit-tools';
import { auditTranslator } from './audit-i18n';
import { demandSignal, titleSignal } from './listing-signals';
import { comparableRange, marketConfidence, listingScenarios, type Comparison } from './listing-market';
import type { ListingWatch } from './listing-watch';
import { casablancaMarket } from '@/config/casablanca-market';
import { casablancaStudy } from '@/config/casablanca-study';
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
  { id: 'airbnb', name: 'Airbnb', hosts: /(^|\.)(airbnb\.[a-z.]{2,8}|abnb\.me)$/ },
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

/** Lien complet d'une annonce Airbnb (…/rooms/123). */
const roomLink = (url: string) => /\/rooms\/(?:plus\/)?\d{3,25}(?:[/?#]|$)/.test(url);
/** Lien court partagé depuis l'application Airbnb (abnb.me/…, airbnb.fr/l/…, /slink/…, /h/…) : le serveur retrouve l'annonce. */
export function shareLink(url: string) {
  if (platformOf(url)?.id !== 'airbnb' || roomLink(url)) return false;
  const { hostname, pathname } = new URL(url);
  return /(^|\.)abnb\.me$/i.test(hostname) ? pathname.length > 1 : /^\/(l|slink|h)\/[^/]+/.test(pathname);
}
/** Vrai pour un lien Airbnb que le site sait lire : le titre et les captures deviennent facultatifs. */
export function readableLink(url: string) {
  return platformOf(url)?.id === 'airbnb' && (roomLink(url) || shareLink(url));
}
/** Lien Airbnb qui n'est pas une annonce (recherche, accueil, messages…) : on le dit tout de suite au propriétaire. */
export const notListing = (url: string) => platformOf(url)?.id === 'airbnb' && !readableLink(url);
/** Lien de l'espace hôte (modifier l'annonce, calendrier) : il contient le numéro de l'annonce publique. */
const HOST_LINK = /^\/(?:hosting\/listings(?:\/editor)?|manage-your-space|manage-listing|multicalendar|preview)\/(\d{3,25})(?:\/|$)/;
function publicLink(url: string) {
  if (platformOf(url)?.id !== 'airbnb') return url;
  const { origin, pathname } = new URL(url);
  const id = pathname.match(HOST_LINK)?.[1];
  return id ? `${origin}/rooms/${id}` : url;
}
/** Garde le lien dans ce que le propriétaire colle : l'application partage souvent une phrase avec le lien, parfois sans https. */
export function cleanListingUrl(value: string) {
  const text = value.trim();
  const link = text.match(/https?:\/\/[^\s<>"']+/i)?.[0] ?? text.match(/(?:[a-z0-9-]+\.)*(?:airbnb\.[a-z]{2,3}(?:\.[a-z]{2})?|abnb\.me|booking\.com|vrbo\.com|abritel\.fr)\/[^\s<>"']+/i)?.[0];
  if (!link) return text;
  const trimmed = link.replace(/[).,;!»]+$/, '');
  return publicLink(/^https?:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
}

const text = (max: number) => z.string().trim().max(max, 'tooLong').refine(value => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value), 'invalid');
const optionalNumber = (max: number) => z.union([z.literal(''), z.coerce.number().finite().min(0).max(max)]).optional().transform(value => value === '' || value === undefined ? null : value);

const auditFields = z.object({
  listingUrl: z.string().max(3000).transform(cleanListingUrl).pipe(z.string().max(1000)).refine(value => platformOf(value) !== null, 'url'),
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
  selfCheckin: z.enum(['', 'yes', 'no']).default(''),
  calendarMonths: z.enum(['', '1', '3', '6', '12']).default(''),
  // Nuits réservées sur les 30 derniers jours : permet de comparer le revenu réel au marché.
  bookedNights: optionalNumber(30).refine(n => n === null || Number.isInteger(n), 'invalid'),
  images: z.array(z.object({ mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']), data: z.string().min(100).max(MAX_IMAGE_CHARS).regex(/^[A-Za-z0-9+/=]+$/) })).max(MAX_IMAGES, 'images').default([]),
  // Publicité d'où vient le visiteur (utm_source / utm_campaign / utm_content), pour savoir quelle vidéo amène des clients.
  origin: text(200).default(''),
  // Les coordonnées arrivent après l'analyse et avant la note, par contactSchema.
  fullName: text(120).default(''), phone: z.string().trim().max(24).default(''),
  email: z.union([z.literal(''), z.email('email').max(254)]).default('').transform(value => value.trim().toLowerCase()),
  consent: z.boolean().default(false),
  locale: z.enum(locales), submissionKey: z.uuid(), honeypot: z.string().max(0, 'invalid'), turnstileToken: z.string().max(2048).optional(),
}).refine(value => value.city !== 'other' || value.cityOther.length >= 2, { path: ['cityOther'], message: 'required' })
  .refine(value => value.city !== 'Casablanca' || value.areaId.length > 0 || value.areaOther.length >= 2, { path: ['areaId'], message: 'required' })
  .refine(value => readableLink(value.listingUrl) || value.title.length >= 3, { path: ['title'], message: 'required' })
  .refine(value => readableLink(value.listingUrl) || value.images.length > 0, { path: ['images'], message: 'images' });
export const listingAuditSchema = auditFields;
export const followUpSchema = auditFields.safeExtend({ consent: z.boolean().refine(value => value, 'consent') });
// Un faux numéro (« 00000000 », « 0612 ») ferait perdre le client : un mobile écrit 06… ou 07… a dix chiffres, un numéro marocain en a neuf après 212.
const realPhone = (value: string) => {
  if (!/^\+?[\d ().-]{8,24}$/.test(value)) return false;
  const digits = value.replace(/\D/g, '').replace(/^00/, '');
  if (digits.length < 8 || digits.length > 15 || new Set(digits).size < 3) return false;
  if (/^0[67]/.test(digits)) return digits.length === 10;
  return !digits.startsWith('212') || /^2120?[5-8]\d{8}$/.test(digits);
};
/** Coordonnées demandées une fois l'analyse prête, pour afficher la note et la première correction. */
export const contactSchema = z.object({
  fullName: text(120).pipe(z.string().min(2, 'required')),
  phone: z.string().trim().max(24).refine(realPhone, 'phone'),
  consent: z.boolean().refine(value => value, 'consent'),
});
export type ListingContact = z.output<typeof contactSchema>;
/** Nom affiché dans l'admin tant que le visiteur n'a pas laissé son numéro. */
export const NO_CONTACT = 'Sans contact';
/** Réponses rapides après la note : ce que la page publique d'Airbnb ne montre pas. */
export const quickAnswersSchema = z.object({
  instantBook: auditFields.shape.instantBook, selfCheckin: auditFields.shape.selfCheckin,
  calendarMonths: auditFields.shape.calendarMonths, minNights: auditFields.shape.minNights, cancellation: auditFields.shape.cancellation,
  nightlyPrice: auditFields.shape.nightlyPrice, bookedNights: auditFields.shape.bookedNights,
});
export type QuickAnswers = z.output<typeof quickAnswersSchema>;
export type ListingAuditInput = z.input<typeof listingAuditSchema>;
export type ListingAuditData = z.output<typeof listingAuditSchema>;

// Ce que Claude renvoie (format JSON imposé).
export const criterionIds = listingCriteria.map(item => item.id) as [string, ...string[]];
export const modelOutputSchema = z.object({
  summary: z.string(),
  strengths: z.array(z.string()),
  criteria: z.array(z.object({ id: z.enum(criterionIds), level: z.enum(['ok', 'mid', 'ko', 'unknown']), observation: z.string(), fix: z.string(), measured: z.number().min(0).max(1).optional(), urgent: z.literal(true).optional() })),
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
  scenarios: Scenarios | null; pricing: PersonalPricing | null; months: ReturnType<typeof monthlyProjection> | null;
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
export function marketContext(input: Pick<ListingAuditData, 'city' | 'cityOther' | 'areaId' | 'bedrooms'> & { areaOther?: string; nightlyPrice?: number | null; type?: string; rating?: number | null; reviews?: number | null; bookedNights?: number | null }): MarketContext {
  if (input.city === 'other') return { city: input.cityOther, marketCity: null, areaName: null, area: null, scenarios: null, pricing: null, months: null };
  const city = input.city;
  // Quartier choisi dans les suggestions, sinon reconnu dans le nom écrit ; un quartier inconnu garde son nom mais prend les chiffres de la ville.
  const area = city === 'Casablanca' ? casablancaAreas.find(item => item.id === input.areaId) ?? areaFromName(input.areaOther ?? '') : null;
  const writtenArea = city === 'Casablanca' && !area && input.areaOther ? input.areaOther : null;
  const source = area ? areaSources[area.source] : null;
  const comparison = city === 'Casablanca' ? comparableRange(input) : null;
  const base = city === 'Casablanca' ? comparison?.base : cityBaselines[city].adr;
  const projection = base ? listingScenarios(city, base, comparison, area?.occupancy, area?.source === 'airroi' ? area.annualRevenue : undefined) : null;
  return {
    city, marketCity: city, comparison, rates: projection?.rates, areaName: area?.name ?? writtenArea,
    // Toujours en dirhams : un prix en dollars recopié tel quel finissait dans le rapport (« 63 USD »).
    area: area && source ? { adr: areaAdrMad(area), occupancy: area.occupancy, listings: area.listings, currency: 'MAD', source: source.name, period: area.period ?? source.period } : null,
    top: base ? topQuarter(city, base) : null,
    scenarios: projection?.scenarios ?? null, pricing: base ? personalPricing(base, input) : null,
    months: city === 'Casablanca' && projection ? monthlyProjection(projection.scenarios.mid) : null,
  };
}

type Reputation = { rating?: number | null; reviews?: number | null; bookedNights?: number | null };
/**
 * Baisse du prix de base, en %, quand la note est sous 4,7 : le voyageur ne paie pas le prix médian pour un logement moins
 * bien noté que ses voisins (médiane autour de 4,9 dans notre relevé). Rien avant 5 avis (le prix de lancement s'en charge),
 * ni quand le calendrier se remplit bien : les voyageurs acceptent déjà le prix. Règle prudente de COOHOSTY, pas une mesure.
 */
export function ratingCut({ rating, reviews, bookedNights }: Reputation): number {
  if (!rating || rating >= 4.7 || needsLaunchPrice(reviews ?? null) || demandSignal(bookedNights)?.kind === 'high') return 0;
  return rating >= 4.5 ? 5 : rating >= 4.2 ? 10 : 15;
}
/** reference et cut : prix du marché et baisse appliquée. kept : la note est faible mais le calendrier plein justifie le prix du marché. */
export type PersonalPricing = ReturnType<typeof pricingPlan> & { reference?: number; cut?: number; kept?: true };
/** Prix conseillés pour cette annonce. Les prix mois par mois restent ceux d'un logement comparable bien noté. */
export function personalPricing(base: number, reputation: Reputation): PersonalPricing {
  const market = pricingPlan(defaultPricing(base)), cut = ratingCut(reputation);
  if (cut) return { ...pricingPlan(defaultPricing(base * (1 - cut / 100))), months: market.months, reference: market.base, cut };
  return ratingCut({ ...reputation, bookedNights: null }) ? { ...market, kept: true } : market;
}

/** Prix de lancement : jamais au-dessus du prix actuel (sinon on garde le prix actuel jusqu'aux 5 premiers avis). */
export function launchPrice(launch: number, current: number | null): { price: number; keepCurrent: boolean } {
  return current !== null && current > 0 && current <= launch ? { price: current, keepCurrent: true } : { price: launch, keepCurrent: false };
}
/** Annonce neuve (moins de 5 avis) : les avis ne se corrigent pas tout de suite, la correction n° 1 doit être actionnable. */
export function orderFixes<T extends { id: string }>(fixes: T[], reviews: number | null, urgent: string[] = []): T[] {
  // La propreté d'abord : aucun titre ne compense un logement sale.
  if (urgent.length) return [...fixes.filter(item => urgent.includes(item.id)), ...orderFixes(fixes.filter(item => !urgent.includes(item.id)), reviews)];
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

/**
 * Réglages à mettre aujourd'hui quand le prix doit monter par paliers ou rester au prix de lancement. Le minimum n'est
 * jamais au-dessus du prix actuel : recopié dans PriceLabs, il ferait bondir le prix en une journée. Null si le prix de
 * base conseillé peut servir tout de suite.
 */
export function startPricing(pricing: ReturnType<typeof pricingPlan>, current: number | null, reviews: number | null) {
  const round = (value: number) => Math.round(value / 10) * 10;
  if (needsLaunchPrice(reviews)) {
    const launch = launchPrice(pricing.launch, current);
    return { kind: 'launch' as const, base: launch.price, min: Math.min(pricing.min, round(launch.price * 0.9)), weekend: Math.min(pricing.weekend, round(launch.price * 1.1)), max: launch.keepCurrent ? Math.min(pricing.max, round(launch.price * 1.25)) : pricing.max, steps: 0 };
  }
  const steps = priceSteps(current, pricing.base);
  if (!steps?.length || current === null) return null;
  return { kind: 'steps' as const, base: steps[0], min: Math.min(pricing.min, current), weekend: steps[0], max: Math.min(pricing.max, round(steps[0] * 1.25)), steps: steps.length };
}

/** Une annonce avec moins de 5 avis a encore besoin d'un prix de lancement. */
export const needsLaunchPrice = (reviews: number | null) => reviews === null || reviews < 5;

// L'audit complet, tel qu'il est enregistré dans la demande.
export type ListingAudit = {
  version: 1;
  settings?: Pick<ListingAuditData, 'city' | 'cityOther' | 'areaId' | 'areaOther' | 'type' | 'instantBook' | 'cancellation' | 'minNights' | 'calendarMonths'> & { selfCheckin?: ListingAuditData['selfCheckin'] };
  photosChecked?: number;
  // Ce que le site a lu sur l'annonce, pour la comparer à son quartier (absent des audits d'avant le 22/12/2026).
  facts?: { cover: string | null; photos: number; amenities: number; newListing: boolean };
  // Note calculée sans Claude : les textes manquent, l'audit doit être terminé à la main.
  provisional?: true;
  // Avis graves (moins de 4,5 ou alerte « 10 % les moins appréciés ») : la note est plafonnée tant qu'ils ne sont pas corrigés.
  reviewLimit?: true;
  followUp?: ListingAudit;
  // Dernière relecture automatique de l'annonce d'un client qui a payé.
  watch?: ListingWatch;
  // Phrases de l'audit dans la langue du propriétaire (arabe ou anglais), à côté du texte français.
  i18n?: { locale: string; texts: Record<string, string> };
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
  selfCheckin: { yes: 'oui', no: 'non, clés remises en main propre' },
  cancellation: { flexible: 'flexibles', moderate: 'modérées', strict: 'strictes' },
  minNights: { '1': '1 nuit', '2': '2 nuits', '3': '3 nuits ou plus' },
  calendarMonths: { '1': '1 mois', '3': '3 mois', '6': '6 mois', '12': '12 mois' },
} as const;

/** Réglages donnés par le propriétaire, en phrases simples (pour Claude et pour le rapport). */
type OwnerAnswers = Pick<ListingAuditData, 'instantBook' | 'cancellation' | 'minNights' | 'calendarMonths'> & { selfCheckin?: ListingAuditData['selfCheckin'] };
export function ownerSettings(data: OwnerAnswers) {
  const lines: string[] = [];
  if (data.instantBook) lines.push(`Réservation instantanée : ${ownerLabels.instantBook[data.instantBook]}`);
  if (data.selfCheckin) lines.push(`Arrivée autonome : ${ownerLabels.selfCheckin[data.selfCheckin]}`);
  if (data.cancellation) lines.push(`Conditions d’annulation : ${ownerLabels.cancellation[data.cancellation]}`);
  if (data.minNights) lines.push(`Séjour minimum : ${ownerLabels.minNights[data.minNights]}`);
  if (data.calendarMonths) lines.push(`Calendrier ouvert sur ${ownerLabels.calendarMonths[data.calendarMonths]}`);
  return lines;
}

/** Niveau des critères que le propriétaire a renseignés lui-même. Ils priment sur la lecture de Claude. */
export function ownerLevels(data: OwnerAnswers) {
  const levels: Partial<Record<'instant' | 'selfcheckin' | 'cancellation' | 'calendar', { level: Level; observation: string }>> = {};
  if (data.instantBook) levels.instant = { level: data.instantBook === 'yes' ? 'ok' : 'ko', observation: `Indiqué par le propriétaire : réservation instantanée ${ownerLabels.instantBook[data.instantBook]}.` };
  if (data.selfCheckin) levels.selfcheckin = { level: data.selfCheckin === 'yes' ? 'ok' : 'ko', observation: `Indiqué par le propriétaire : arrivée autonome ${ownerLabels.selfCheckin[data.selfCheckin]}.` };
  if (data.cancellation) levels.cancellation = { level: data.cancellation === 'strict' ? 'ko' : 'ok', observation: `Indiqué par le propriétaire : conditions d’annulation ${ownerLabels.cancellation[data.cancellation]}.` };
  if (data.calendarMonths || data.minNights === '3') {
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

/** Note, verdict et corrections classées, à partir du niveau de chaque critère. */
function scoreCriteria(criteria: { id: string; level: string; fix: string; measured?: number; urgent?: true }[], listing: Pick<ListingAudit['listing'], 'reviews' | 'nightlyPrice' | 'bookedNights'>, market: MarketContext) {
  const { reviews } = listing;
  const byId = new Map(criteria.map(item => [item.id, item]));
  const rated = criteria.filter(item => item.level !== 'unknown');
  const scored = scoreListing(Object.fromEntries(rated.map(item => [item.id, item.level as Level])), Object.fromEntries(rated.map(item => [item.id, item.measured])));
  const reviewLimit = hasReviewLimit(byId.get('reviews')?.level, reviews);
  const score = limitScore(scored.score, reviewLimit);
  return {
    score, verdict: score === scored.score ? scored.verdict : 'Annonce à retravailler', ...(reviewLimit ? { reviewLimit: true as const } : {}),
    fixes: withMadGains(orderFixes(scored.fixes.map(item => ({ ...item, fix: byId.get(item.id)?.fix.trim() || item.fix })), reviews, criteria.filter(item => item.urgent).map(item => item.id)),
      market.scenarios && market.top ? { ...market.scenarios, high: market.top.revenue } : null, currentRevenue(listing)),
  };
}

/** Prix comparé à la fourchette du secteur. Null sans prix, ou hors de l'étude de Casablanca. */
/** Au-delà de 40 % d'écart avec la fourchette du quartier, le prix est « à corriger ». */
const PRICE_GAP = 0.4;
export function priceGrade(input: { city: string; bedrooms: number; nightlyPrice: number | null; reviews: number | null }, c: Comparison | null | undefined) {
  const price = input.nightlyPrice;
  if (price === null || !c || input.city !== 'Casablanca') return null;
  // Écart en pourcentage avec le bord de la fourchette : le même prix ne doit pas être mieux noté dans un quartier où il est
  // encore plus loin du marché. Avant, l'écart se comparait à la largeur de la fourchette, différente dans chaque quartier.
  const gap = price < c.low ? 1 - price / c.low : price > c.high ? price / c.high - 1 : 0;
  const measured = Math.max(0, 0.9 - 1.5 * gap);
  // Repère indicatif (taille ajustée ou secteur hors étude) : jamais « ko », un écart reste « à vérifier ».
  const indicative = !c.local || input.bedrooms > 1;
  const level: Level = gap === 0 ? 'ok' : gap > PRICE_GAP && !indicative ? 'ko' : 'mid';
  if (indicative) return { level, measured, observation: `${price} MAD indiqués. Repère indicatif de ${c.low} à ${c.high} MAD (${c.name}, ajusté selon la taille)${c.period.includes('AirROI') ? '' : ', frais inclus'}. Vérifiez les dates et les frais.` };
  // Une annonce neuve un peu sous la fourchette a déjà un bon prix de lancement : ce n'est pas un défaut.
  if (needsLaunchPrice(input.reviews) && price < c.low && price >= c.base * 0.75) return { level: 'ok' as Level, observation: `${price} MAD, un peu sous la fourchette de ${c.low} à ${c.high} MAD à ${c.name} : bon prix de lancement jusqu’aux 5 premiers avis.` };
  return { level, measured, observation: `${price} MAD indiqués. Fourchette de ${c.low} à ${c.high} MAD à ${c.name}, frais inclus. Vérifiez les dates et les frais.` };
}
export function priceFixText(price: number, limit: Comparison) {
  return price > limit.high
    ? `Vérifiez les frais et les dates puis testez un prix entre ${limit.low} et ${limit.high} MAD, autour de ${limit.base} MAD. Suivez les réservations avant un nouvel ajustement.`
    : `Vérifiez les frais et la demande. Si le calendrier se remplit, passez à ${Math.min(limit.low, Math.floor(price * 112 / 100))} MAD, puis rapprochez-vous de ${limit.low} MAD : 12 % maximum à la fois, un palier toutes les 2 semaines.`;
}

/** Critères que le propriétaire peut compléter d'un geste après la note, s'ils n'ont pas pu être lus. */
export const quickCriteria = ['instant', 'selfcheckin', 'calendar', 'cancellation', 'price'] as const;
export type QuickAsk = typeof quickCriteria[number] | 'nights';
/**
 * Complète la note avec les réponses rapides du propriétaire, sans nouvel appel à Claude (donc sans coût).
 * Seuls les critères « non visibles » changent : une réponse ne remplace jamais ce que le site a lu.
 */
export function completeAudit(audit: ListingAudit, answers: QuickAnswers): ListingAudit {
  const missing = new Set(audit.criteria.filter(item => item.level === 'unknown').map(item => item.id));
  const levels = new Map<string, { level: Level; observation: string; measured?: number }>();
  for (const [id, given] of Object.entries(ownerLevels(answers))) if (given && missing.has(id)) levels.set(id, given);
  const settings = audit.settings;
  const nightlyPrice = audit.listing.nightlyPrice ?? answers.nightlyPrice;
  const listing = { ...audit.listing, nightlyPrice, bookedNights: audit.listing.bookedNights ?? answers.bookedNights ?? null };
  // Nuits indiquées après coup : un calendrier plein annule la baisse liée à la note.
  const { pricing } = audit.market;
  const market = pricing?.cut && pricing.reference && !ratingCut(listing) ? { ...audit.market, pricing: personalPricing(pricing.reference, listing) } : audit.market;
  const comparison = audit.market.comparison;
  const price = missing.has('price') && settings ? priceGrade({ city: settings.city, bedrooms: audit.listing.bedrooms, nightlyPrice, reviews: audit.listing.reviews }, comparison) : null;
  if (price) levels.set('price', price);
  const criteria = audit.criteria.map(item => {
    const given = levels.get(item.id);
    if (!given) return item;
    const fix = given.level === 'ok' ? '' : item.id === 'price' && comparison && nightlyPrice ? priceFixText(nightlyPrice, comparison) : listingCriteria.find(criterion => criterion.id === item.id)!.fix;
    return { id: item.id, label: item.label, points: item.points, level: given.level, observation: given.observation, fix, ...(given.measured === undefined ? {} : { measured: Math.min(1, Math.max(0, given.measured)) }) };
  });
  return {
    ...audit, criteria, listing, market,
    ...(settings ? { settings: { ...settings, instantBook: answers.instantBook || settings.instantBook, selfCheckin: answers.selfCheckin || settings.selfCheckin, calendarMonths: answers.calendarMonths || settings.calendarMonths, minNights: answers.minNights || settings.minNights, cancellation: answers.cancellation || settings.cancellation } } : {}),
    ...scoreCriteria(criteria, listing, audit.market),
  };
}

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
  const { city, cityOther, areaId, areaOther, type, instantBook, cancellation, minNights, calendarMonths, selfCheckin } = data;
  const { criteria: _criteria, ...ai } = { ...output, titles: output.titles.map(item => ({ ...item, text: fitTitle(item.text) })).filter((item, index, all) => item.text && all.findIndex(other => other.text === item.text) === index) };
  void _criteria;
  // Le titre proposé en premier respecte la règle qui sert à noter : un atout concret et un quartier ou un repère.
  const passes = (title: { lang: string; text: string; season?: string }) => title.lang === 'fr' && (!title.season || title.season === 'annee') && titleSignal(title.text, market.city, market.areaName ?? '')?.level === 'ok';
  ai.titles = [...ai.titles.filter(passes), ...ai.titles.filter(title => !passes(title))];
  const best = ai.titles.find(title => title.lang === 'fr' && (!title.season || title.season === 'annee'));
  const title = byId.get('title');
  if (best && title && title.level !== 'ok' && title.level !== 'unknown') byId.set('title', { ...title, fix: title.fix.trim() && title.fix !== fixFor('title') ? title.fix : `Remplacez-le par « ${best.text} » (${best.text.length} caractères), si chaque mot est vrai pour votre logement.` });
  return {
    version: 1, settings: { city, cityOther, areaId, areaOther, type, instantBook, cancellation, minNights, calendarMonths, selfCheckin }, createdAt: now.toISOString(), model,
    listing: { url: data.listingUrl, platform: platformOf(data.listingUrl)?.name ?? '', title: data.title, city: market.city, areaName: market.areaName, type: typeLabels[data.type], bedrooms: data.bedrooms, nightlyPrice: data.nightlyPrice, rating: data.rating, reviews: data.reviews, images: data.images.length, bookedNights: data.bookedNights },
    ...scoreCriteria([...byId.values()], data, market),
    criteria: listingCriteria.map(item => ({ id: item.id, label: item.label, points: item.points, level: byId.get(item.id)?.level ?? 'unknown', observation: byId.get(item.id)?.observation ?? '', fix: byId.get(item.id)?.fix ?? '', ...(byId.get(item.id)?.urgent ? { urgent: true as const } : {}), ...(byId.get(item.id)?.measured === undefined ? {} : { measured: byId.get(item.id)!.measured }) })),
    ai, market,
  };
}

/**
 * Gain estimé en MAD par mois pour chaque correction : l'écart entre le revenu typique du quartier et celui du meilleur
 * quart des annonces, plafonné à 30 % du scénario central et réparti selon les points perdus.
 * L'écart entier ne vaut que pour une annonce qui perd au moins 40 points : une annonce à 97/100 n'a presque plus rien à gagner.
 * Avec les nuits et le prix du propriétaire, l'écart part de son revenu réel : au-dessus du meilleur quart, plus rien n'est promis.
 * La somme des gains ne dépasse jamais cet écart. Estimation COOHOSTY, pas une garantie.
 */
const FULL_POTENTIAL_POINTS = 40;
export function withMadGains<T extends { gain: number }>(fixes: T[], scenarios: Scenarios | null, current: number | null = null): (T & { mad?: { low: number; high: number } })[] {
  const lost = fixes.reduce((sum, item) => sum + item.gain, 0);
  const gap = scenarios ? Math.max(0, Math.min(scenarios.high - (current ?? scenarios.mid), scenarios.mid * 0.30)) : 0;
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
/** Étape d'une correction pour cette annonce : une hausse par paliers ou un détecteur à installer ne se font pas « aujourd'hui ». */
export type FixStage = 'today' | 'week' | 'month' | 'steps';
export function fixStage(audit: Pick<ListingAudit, 'criteria' | 'listing' | 'market'>, id: string): FixStage {
  if (id === 'price' && audit.market.pricing && !needsLaunchPrice(audit.listing.reviews) && (priceSteps(audit.listing.nightlyPrice, audit.market.pricing.base)?.length ?? 0) > 1) return 'steps';
  if (id === 'amenities' && /détecteur de fumée/i.test(audit.criteria.find(item => item.id === 'amenities')?.observation ?? '')) return 'week';
  return fixTiming[id] ?? 'week';
}
/** Note obtenue si toutes les corrections d'une étape (et des précédentes) sont faites. */
export function projectedScore(audit: Pick<ListingAudit, 'criteria' | 'score' | 'reviewLimit'>, done: string[]) {
  const rated = audit.criteria.filter(item => item.level !== 'unknown');
  if (audit.score === null || !rated.length) return null;
  const answers = Object.fromEntries(rated.map(item => [item.id, done.includes(item.id) ? 'ok' as const : item.level as Level]));
  return limitScore(scoreListing(answers, Object.fromEntries(rated.map(item => [item.id, item.measured]))).score, audit.reviewLimit === true && !done.includes('reviews'));
}

/** Titres utilisables : 50 caractères au plus (limite d'Airbnb). Un titre trop long perd ses derniers mots-clés, jamais un mot coupé. */
export function fitTitle(text: string, max = 50) {
  // « Été : 2 chambres… » : la saison est une étiquette du rapport, pas un mot à publier dans le titre.
  let title = text.trim().replace(/\s+/g, ' ').replace(/^(?:été|ete|hiver|summer|winter|ramadan)\s*[:|–-]\s*/i, '');
  title = title.charAt(0).toUpperCase() + title.slice(1);
  while (title.length > max) {
    const cut = Math.max(...['|', '·', '•', '–', ' - ', ','].map(mark => title.lastIndexOf(mark)));
    if (cut < 10) return '';
    title = title.slice(0, cut).trim();
  }
  return title;
}

/**
 * Aperçu montré avant le paiement : la note, les points à corriger et la première correction, sans le contenu des autres.
 * Il ne part qu'une fois le prénom et le numéro WhatsApp laissés : voir auditResult.
 */
/** Base du scénario prudent : annonce ouverte une partie de l'année, ou revenu moyen publié du secteur. Null pour les audits d'avant le 26 décembre 2026. */
export const prudentBasis = (scenarios: { method: string } | null) => scenarios?.method.includes('mois sur 12') ? 'open' as const : scenarios?.method.includes('revenu moyen publié') ? 'published' as const : null;
export function auditPreview(audit: ListingAudit) {
  const tr = auditTranslator(audit, audit.i18n?.locale ?? 'fr');
  const cover = audit.criteria.find(item => item.id === 'cover');
  const zone = audit.market.comparison;
  const current = currentRevenue(audit.listing);
  return {
    // La photo du propriétaire avec ce qu'il faut y corriger, puis son annonce face à celles de son quartier.
    cover: audit.facts?.cover && cover && cover.level !== 'unknown' ? { url: audit.facts.cover, level: cover.level, observation: tr(cover.observation) } : null,
    // Hors de notre relevé, les médianes de photos et d'équipements restent celles de toute la ville.
    versus: audit.facts && zone ? { name: zone.local ? zone.name : audit.listing.city, wholeCity: !zone.local, count: zone.local ? zone.details ?? zone.count : casablancaStudy.listings, photos: [audit.facts.photos, zone.photos] as const, amenities: [audit.facts.amenities, zone.amenities] as const } : null,
    ask: [
      ...quickCriteria.filter(id => audit.criteria.some(item => item.id === id && item.level === 'unknown') && (id !== 'price' || (zone && audit.settings?.city === 'Casablanca' && audit.listing.nightlyPrice === null))),
      // Sans les nuits réservées, le gain affiché reste celui d'un logement comparable, pas le sien.
      ...(audit.market.scenarios && typeof audit.listing.bookedNights !== 'number' ? ['nights' as const] : []),
    ] as QuickAsk[],
    income: current !== null && audit.market.scenarios ? { current, nights: audit.listing.bookedNights!, price: audit.listing.nightlyPrice!, reference: Math.round(audit.market.scenarios.mid / 100) * 100 } : null,
    coverage: { rated: audit.criteria.filter(c => c.level !== 'unknown').length, total: audit.criteria.length },
    confidence: marketConfidence(audit.market.comparison),
    comparison: audit.market.comparison ? { name: audit.market.comparison.name, count: audit.market.comparison.count, low: audit.market.comparison.low, high: audit.market.comparison.high, sample: audit.market.comparison.local ? 'sector' : audit.market.comparison.published ? 'published' : 'city' } : null,
    rates: audit.market.rates, prudent: prudentBasis(audit.market.scenarios), base: audit.market.pricing?.base, photosChecked: audit.photosChecked,
    cleaning: audit.criteria.some(item => item.urgent),
    provisional: audit.provisional === true, reviewLimit: audit.reviewLimit === true,
    score: audit.score, verdict: audit.verdict, fixesCount: audit.fixes.length,
    fixLabels: audit.fixes.map(item => item.label), unknownLabels: audit.criteria.filter(item => item.level === 'unknown').map(item => item.label), topFix: audit.fixes[0] ? { label: audit.fixes[0].label, fix: tr(audit.fixes[0].fix) } : null,
    revenue: audit.market.scenarios ? { low: Math.round(audit.market.scenarios.low / 100) * 100, high: Math.round(audit.market.scenarios.high / 100) * 100 } : null,
    // Identifiants : l'aperçu gratuit traduit les critères et le verdict dans la langue du site.
    fixIds: audit.fixes.map(item => item.id), unknownIds: audit.criteria.filter(item => item.level === 'unknown').map(item => item.id),
    level: audit.score === null ? null : audit.score >= 80 ? 'good' as const : audit.score >= 60 ? 'fair' as const : 'poor' as const,
    // Ce que le propriétaire peut gagner : note atteinte avec les corrections rapides, et potentiel total.
    reach: projectedScore(audit, audit.fixes.filter(fix => fixStage(audit, fix.id) === 'today').map(fix => fix.id)), gain: totalMadGain(audit.fixes), fixGains: audit.fixes.map(item => item.gain),
    titles: audit.ai.titles.length, strengths: audit.ai.strengths.length,
  };
}
export type AuditPreview = ReturnType<typeof auditPreview>;
/** Ce que voit le visiteur avant de laisser son prénom et son WhatsApp : jamais la note, ni de quoi la deviner. */
export type AuditTeaser = { fixes: number; photos: number };
/** Le serveur ne donne la note qu'une fois le numéro laissé : la cacher seulement à l'écran la laisserait lisible dans la page. */
export const auditResult = (audit: ListingAudit, unlocked: boolean): { preview: AuditPreview | null; teaser: AuditTeaser | null } => unlocked
  ? { preview: auditPreview(audit), teaser: null }
  : { preview: null, teaser: { fixes: audit.fixes.length, photos: audit.photosChecked ?? 0 } };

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
    ...(data.origin ? [`${ORIGIN_LABEL}: ${data.origin}`] : []),
  ];
  return lines.join('\n') + (audit ? AUDIT_MARKER + JSON.stringify(audit) : '');
}
const ORIGIN_LABEL = 'Origine publicité';
/** Publicité d'où vient la demande, ou une chaîne vide pour une visite directe. */
export const requestOrigin = (comments: string | null) => comments?.match(new RegExp(`^${ORIGIN_LABEL}: (.+)$`, 'm'))?.[1].trim() ?? '';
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
