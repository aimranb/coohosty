// Vérifie que la note suit la réalité : nuits réservées déclarées par les propriétaires, comparées à leur note.
import type { ListingAudit } from './listing-audit';

export const MIN_LISTINGS = 10;
export type CheckedListing = { url: string; title: string; score: number; nights: number; criteria: { id: string; label: string; level: string }[] };

/** Une ligne par annonce (la plus récente d'abord dans la liste reçue), avec une note et des nuits connues. */
export function checkedListings(audits: ListingAudit[]): CheckedListing[] {
  const seen = new Set<string>();
  return audits.flatMap(audit => {
    const { url, title, bookedNights } = audit.listing;
    if (audit.score === null || bookedNights === null || bookedNights === undefined || seen.has(url)) return [];
    seen.add(url);
    return [{ url, title, score: audit.score, nights: bookedNights, criteria: audit.criteria.map(({ id, label, level }) => ({ id, label, level })) }];
  });
}

const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
/** Rangs, avec le rang moyen en cas d'égalité. */
function ranks(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  return values.map(value => (sorted.indexOf(value) + sorted.lastIndexOf(value)) / 2);
}
/** Corrélation de rang de Spearman, de -1 à 1. Null si toutes les valeurs sont égales. */
export function rankCorrelation(a: number[], b: number[]) {
  const x = ranks(a), y = ranks(b), mx = mean(x), my = mean(y);
  const sum = (pick: (i: number) => number) => x.reduce((total, _, i) => total + pick(i), 0);
  const spread = Math.sqrt(sum(i => (x[i] - mx) ** 2) * sum(i => (y[i] - my) ** 2));
  return spread ? sum(i => (x[i] - mx) * (y[i] - my)) / spread : null;
}

export function scoreCheck(listings: CheckedListing[]) {
  const groups = [
    { label: 'Moins de 60', match: (score: number) => score < 60 }, { label: '60 à 79', match: (score: number) => score >= 60 && score < 80 }, { label: '80 et plus', match: (score: number) => score >= 80 },
  ].map(({ label, match }) => { const own = listings.filter(item => match(item.score)); return { label, count: own.length, nights: own.length ? mean(own.map(item => item.nights)) : null }; });
  const correlation = listings.length >= MIN_LISTINGS ? rankCorrelation(listings.map(item => item.score), listings.map(item => item.nights)) : null;
  const verdict = listings.length < MIN_LISTINGS ? 'wait' as const : correlation === null || correlation < 0.2 ? 'no' as const : correlation < 0.5 ? 'weak' as const : 'yes' as const;
  // Écart de nuits entre les annonces bonnes sur un critère et les autres : aide à revoir le poids de chaque critère.
  const criteria = listings.length < MIN_LISTINGS ? [] : (listings[0]?.criteria ?? []).flatMap(({ id, label }) => {
    const level = (item: CheckedListing) => item.criteria.find(criterion => criterion.id === id)?.level;
    const good = listings.filter(item => level(item) === 'ok'), poor = listings.filter(item => level(item) === 'mid' || level(item) === 'ko');
    return good.length >= 3 && poor.length >= 3 ? [{ id, label, gap: mean(good.map(item => item.nights)) - mean(poor.map(item => item.nights)), good: good.length, poor: poor.length }] : [];
  }).sort((a, b) => b.gap - a.gap);
  return { groups, correlation, verdict, criteria };
}
