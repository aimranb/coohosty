// Outils de l'audit COOHOSTY : note de l'annonce, revenus mois par mois et stratégie de prix.

// 1. Note de l'annonce actuelle, sur 100 points.
export type Level = 'ok' | 'mid' | 'ko';
export type Criterion = { id: string; label: string; points: number; levels: Record<Level, string>; fix: string };

export const listingCriteria: Criterion[] = [
  { id: 'photos', label: 'Photos', points: 14, levels: { ok: '25 photos ou plus, nettes et lumineuses', mid: 'Entre 15 et 25 photos, ou qualité inégale', ko: 'Moins de 15 photos, ou photos sombres ou floues' }, fix: 'Refaire les photos en plein jour (25 à 40), chaque pièce et chaque salle de bain, avec une légende sur chacune.' },
  { id: 'cover', label: 'Première photo', points: 9, levels: { ok: 'La plus belle pièce, lumineuse', mid: 'Correcte mais pas la meilleure', ko: 'Sombre, mal cadrée ou peu attirante' }, fix: 'Mettre la plus belle photo en premier : séjour ou vue, en plein jour, lumières allumées.' },
  { id: 'title', label: 'Titre', points: 7, levels: { ok: 'Concret : atout + quartier', mid: 'Vague ou trop général', ko: 'Générique (« Bel appartement »)' }, fix: 'Réécrire le titre avec un atout que votre logement a vraiment et le nom de votre quartier ou d’un repère proche, en 50 caractères au plus.' },
  { id: 'description', label: 'Description', points: 6, levels: { ok: 'Complète (400 caractères ou plus) avec au moins deux faits : surface, distance à un repère, voyageur visé', mid: 'Courte, ou vague : moins de deux de ces faits', ko: 'Absente ou moins de 120 caractères' }, fix: 'Commencer la description par des faits : la surface en m², la distance à pied d’un repère (tram, gare, plage) et le voyageur visé.' },
  { id: 'amenities', label: 'Équipements cochés', points: 8, levels: { ok: 'Tous les équipements réels cochés (35 ou plus), détecteurs compris', mid: 'Quelques oublis, ou pas de détecteur de fumée', ko: 'Beaucoup d’équipements non cochés (moins de 25)' }, fix: 'Cocher tous les équipements réels (Wi-Fi, climatisation, espace de travail, lave-linge, parking…) pour apparaître dans les filtres.' },
  { id: 'instant', label: 'Réservation instantanée', points: 8, levels: { ok: 'Activée', mid: 'Activée avec restrictions fortes', ko: 'Désactivée' }, fix: 'Activer la réservation instantanée : Airbnb et Booking mettent en avant les annonces faciles à réserver.' },
  { id: 'selfcheckin', label: 'Arrivée autonome', points: 8, levels: { ok: 'Arrivée autonome (boîte à clés, serrure à code ou gardien 24 h sur 24)', mid: 'Autonome seulement à certaines heures', ko: 'Clés remises en main propre uniquement' }, fix: 'Installer une boîte à clés ou une serrure à code : environ 8 annonces sur 10 relevées à Casablanca le proposent.' },
  { id: 'response', label: 'Réactivité', points: 7, levels: { ok: 'Réponse en moins d’une heure', mid: 'En quelques heures', ko: 'Plus d’une journée' }, fix: 'Répondre en moins d’une heure, avec des messages préparés à l’avance.' },
  { id: 'reviews', label: 'Avis', points: 13, levels: { ok: 'Note 4,8 ou plus, 10 avis ou plus, aucune catégorie sous 4,7', mid: 'Note entre 4,5 et 4,8, moins de 10 avis, une catégorie sous 4,7, ou annonce « Nouveau » sans avis', ko: 'Note sous 4,5, aucun avis (hors annonce « Nouveau »), ou label « 10 % les moins appréciés »' }, fix: 'Obtenir des avis : ménage irréprochable, guide d’accueil, message après le départ pour demander un avis.' },
  { id: 'price', label: 'Prix comparé aux voisins', points: 12, levels: { ok: 'Proche du prix médian des annonces comparables du secteur', mid: 'Un peu trop haut ou trop bas', ko: 'Très éloigné du marché' }, fix: 'Se placer près du prix médian des annonces comparables du secteur, un peu en dessous pour remonter dans les résultats, puis ajuster selon la demande.' },
  { id: 'calendar', label: 'Calendrier et séjour minimum', points: 5, levels: { ok: 'Ouvert 6 mois, séjour minimum adapté', mid: 'Peu ouvert ou séjour minimum rigide', ko: 'Calendrier fermé ou séjour minimum trop long' }, fix: 'Ouvrir le calendrier sur 6 mois et adapter le séjour minimum (2 nuits, 1 nuit pour combler les trous).' },
  { id: 'cancellation', label: 'Conditions d’annulation', points: 3, levels: { ok: 'Flexibles ou modérées', mid: 'Modérées avec restrictions', ko: 'Strictes' }, fix: 'Passer à des conditions d’annulation modérées : elles rassurent et augmentent les réservations.' },
];

export type ListingAnswers = Partial<Record<string, Level>>;
const levelShare: Record<Level, number> = { ok: 1, mid: 0.5, ko: 0 };

/**
 * Part des points obtenue pour un critère. Le niveau (bon, à améliorer, à corriger) fixe les limites ; quand le critère se
 * compte (photos, équipements, avis, prix), la part mesurée affine la note : 24 photos valent plus que 15.
 */
export function levelPoints(level: Level, measured?: number) {
  if (level === 'ok') return 1;
  if (measured === undefined || !Number.isFinite(measured)) return levelShare[level];
  return level === 'mid' ? Math.min(0.9, Math.max(0.3, measured)) : Math.min(0.25, Math.max(0, measured));
}

/** Note sur 100 et corrections, de la plus importante à la moins importante. Seuls les critères renseignés comptent. */
export function scoreListing(answers: ListingAnswers, measured: Partial<Record<string, number>> = {}) {
  const rated = listingCriteria.filter(item => answers[item.id]);
  const share = (id: string) => levelPoints(answers[id]!, measured[id]);
  const max = rated.reduce((sum, item) => sum + item.points, 0);
  const earned = rated.reduce((sum, item) => sum + item.points * share(item.id), 0);
  const fixes = rated
    .map(item => ({ id: item.id, label: item.label, fix: item.fix, gain: Math.round(item.points * (1 - share(item.id)) * 10) / 10 }))
    .filter(item => item.gain > 0)
    .sort((a, b) => b.gain - a.gain);
  const score = max ? Math.round(earned / max * 100) : null;
  const verdict = score === null ? '' : score >= 80 ? 'Bonne annonce' : score >= 60 ? 'Annonce correcte, à améliorer' : 'Annonce à retravailler';
  return { score, rated: rated.length, total: listingCriteria.length, fixes, verdict };
}

// 2. Saisonnalité de Casablanca (AirROI, page de Casablanca relevée le 21 décembre 2026).
// Revenu : moyenne de chaque mois sur deux ans (nov. 2024 – oct. 2026). Une seule année donnait décembre et janvier trop hauts :
// la CAN s'est jouée au Maroc du 21 décembre 2025 au 18 janvier 2026, avec des matchs à Casablanca, et ne se répète pas.
// Occupation et prix : moyennes par saison publiées par AirROI (haute : juillet à septembre ; moyenne : juin, octobre,
// décembre, janvier ; basse : février à mai et novembre).
export const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'] as const;
const HIGH = { occupancy: 43, adr: 748 }, SHOULDER = { occupancy: 39, adr: 717 }, LOW = { occupancy: 35, adr: 690 };
export const casablancaMonths = [
  { revenue: 8210, ...SHOULDER }, { revenue: 6320, ...LOW }, { revenue: 6560, ...LOW }, { revenue: 7490, ...LOW },
  { revenue: 7640, ...LOW }, { revenue: 8110, ...SHOULDER }, { revenue: 11600, ...HIGH }, { revenue: 11800, ...HIGH },
  { revenue: 9480, ...HIGH }, { revenue: 8850, ...SHOULDER }, { revenue: 6760, ...LOW }, { revenue: 9080, ...SHOULDER },
];
export const SEASONALITY_SOURCE = 'AirROI, annonces actives de Casablanca, moyenne sur deux ans (nov. 2024 – oct. 2026)';
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const revenueMean = average(casablancaMonths.map(month => month.revenue));
const adrMean = average(casablancaMonths.map(month => month.adr));
const LOW_SEASON = new Set([1, 2, 3, 4, 10]); // février à mai et novembre : basse saison selon AirROI

/** Revenus mois par mois : le revenu mensuel moyen estimé, réparti selon le profil saisonnier de Casablanca. */
export function monthlyProjection(monthlyMid: number) {
  return casablancaMonths.map((month, index) => ({
    month: MONTHS[index], revenue: monthlyMid * month.revenue / revenueMean, occupancy: month.occupancy, priceIndex: month.adr / adrMean, low: LOW_SEASON.has(index),
  }));
}

// 3. Stratégie de prix.
// Prix moyen par nuit des logements entiers de Casablanca selon la taille (AirROI, nov. 2025 – oct. 2026).
export const casablancaAdrByBedrooms: Record<0 | 1 | 2 | 3 | 4, number> = { 0: 636, 1: 665, 2: 893, 3: 1402, 4: 1673 };
export type PricingSettings = { base: number; minPercent: number; maxPercent: number; weekendPercent: number; minStay: number; launchPercent: number };
export const defaultPricing = (base: number): PricingSettings => ({ base: Math.round(base / 10) * 10, minPercent: 25, maxPercent: 50, weekendPercent: 10, minStay: 2, launchPercent: 20 });

/** Prix de base de départ : prix moyen des comparables s'il y en a 3, sinon prix moyen de Casablanca pour la taille, corrigé par le secteur et l'ajustement. */
export function suggestedBasePrice(bedrooms: number, adjustmentPercent: number, comparablesNightly: number | null, areaAdrFactor = 1) {
  if (comparablesNightly) return comparablesNightly * (1 + adjustmentPercent / 100);
  const key = Math.min(Math.max(Math.round(bedrooms), 0), 4) as 0 | 1 | 2 | 3 | 4;
  return casablancaAdrByBedrooms[key] * areaAdrFactor * (1 + adjustmentPercent / 100);
}

export function pricingPlan(settings: PricingSettings) {
  const round = (value: number) => Math.round(value / 10) * 10;
  return {
    base: round(settings.base),
    min: round(settings.base * (1 - settings.minPercent / 100)),
    max: round(settings.base * (1 + settings.maxPercent / 100)),
    weekend: round(settings.base * (1 + settings.weekendPercent / 100)),
    launch: round(settings.base * (1 - settings.launchPercent / 100)),
    months: casablancaMonths.map((month, index) => ({ month: MONTHS[index], price: round(settings.base * month.adr / adrMean), low: LOW_SEASON.has(index) })),
  };
}
