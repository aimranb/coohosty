// Suivi automatique des annonces payées : le site relit la page publique une fois par semaine et compare avec le rapport.
// Aucun appel payant : seulement ce que le site sait lire et mesurer lui-même.
import type { Level } from './audit-tools';
import type { ListingAudit } from './listing-audit';
import { arrivalSignal, descriptionSignal, titleSignal } from './listing-signals';

const DAY = 86400000;
export const WATCH_EVERY = 7 * DAY;
/** Après 60 jours, les corrections sont faites et le suivi gratuit est passé : on ne relit plus l'annonce. */
export const WATCH_FOR = 60 * DAY;

/** Ce que le site a vu à la dernière relecture. done : corrections constatées. left : corrections encore à faire. alert : à traiter vite. */
export type ListingWatch = { checkedAt: string; done: string[]; left: string[]; news: string[]; alert?: string; missed?: number };
export type WatchedPage = { title: string; description: string; photos: number; amenities: string[]; rules: string[]; highlights: string[]; missing: string[]; rating: number | null; reviews: number | null };

const fr = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Compare la page d'aujourd'hui avec le rapport. Seuls les critères que le site lit sans jugement sont comparés. */
export function compareListing(audit: Pick<ListingAudit, 'listing' | 'criteria' | 'fixes' | 'facts'>, page: WatchedPage, now: Date): ListingWatch {
  const { listing, facts } = audit;
  const amenities = new Set(page.amenities).size;
  const levels: Record<string, Level | undefined> = {
    title: titleSignal(page.title, listing.city, listing.areaName ?? '')?.level ?? (same(page.title, listing.title) ? undefined : 'ok'),
    description: descriptionSignal(page.description).level,
    photos: page.photos ? page.photos >= 25 ? 'ok' : 'mid' : undefined,
    amenities: amenities ? amenities >= 35 && !page.missing.some(item => /fumée|smoke alarm/i.test(item)) ? 'ok' : 'mid' : undefined,
    selfcheckin: arrivalSignal([...page.amenities, ...page.rules, ...page.highlights], page.missing)?.level,
  };
  const label = (id: string) => audit.criteria.find(item => item.id === id)?.label ?? id;
  const checked = audit.fixes.filter(fix => levels[fix.id]);
  const news: string[] = [];
  if (page.title && !same(page.title, listing.title)) news.push(`Titre changé : « ${page.title} »`);
  if (facts?.photos && page.photos && page.photos !== facts.photos) news.push(`Photos : ${facts.photos} → ${page.photos}`);
  if (facts?.amenities && amenities && amenities !== facts.amenities) news.push(`Équipements : ${facts.amenities} → ${amenities}`);
  const before = listing.rating, after = page.rating;
  if (before !== null && after !== null && Math.abs(after - before) >= 0.01) news.push(`Note : ${fr(before)} → ${fr(after)}`);
  const reviews = (page.reviews ?? 0) - (listing.reviews ?? 0);
  if (reviews > 0) news.push(`${reviews} nouvel${reviews > 1 ? 's' : ''} avis`.replace('nouvels', 'nouveaux'));
  return {
    checkedAt: now.toISOString(), news,
    done: checked.filter(fix => levels[fix.id] === 'ok').map(fix => label(fix.id)), left: checked.filter(fix => levels[fix.id] !== 'ok').map(fix => label(fix.id)),
    // 0,1 point de moins : avec peu d'avis, c'est souvent un seul séjour qui s'est mal passé. À traiter avant la réservation suivante.
    ...(before !== null && after !== null && before - after >= 0.095 ? { alert: `La note baisse : ${fr(before)} → ${fr(after)}. Lisez le dernier avis.` } : {}),
  };
}
/** Page illisible : une panne d'un jour n'est pas une alerte, deux semaines de suite si. */
export function missedListing(previous: ListingWatch | undefined, now: Date): ListingWatch {
  const missed = (previous?.missed ?? 0) + 1;
  return { done: previous?.done ?? [], left: previous?.left ?? [], news: [], checkedAt: now.toISOString(), missed, ...(missed >= 2 ? { alert: 'Annonce introuvable deux semaines de suite : est-elle encore en ligne ?' } : {}) };
}
/** Une commande payée se relit tous les 7 jours, pendant 60 jours, en commençant 7 jours après le paiement. */
export function watchDue(paidAt: Date | null, watch: ListingWatch | undefined, now: Date) {
  if (!paidAt) return false;
  const age = now.getTime() - paidAt.getTime();
  // Une heure de marge : la tâche du matin ne part pas toujours à la même minute.
  return age >= WATCH_EVERY - 3600000 && age <= WATCH_FOR && (!watch || now.getTime() - Date.parse(watch.checkedAt) >= WATCH_EVERY - 3600000);
}
