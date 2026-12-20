// Outils de l'audit COOHOSTY : note de l'annonce, revenus mois par mois et stratégie de prix.

// 1. Note de l'annonce actuelle, sur 100 points.
export type Level = 'ok' | 'mid' | 'ko';
export type Criterion = { id: string; label: string; points: number; levels: Record<Level, string>; fix: string };

export const listingCriteria: Criterion[] = [
  { id: 'photos', label: 'Photos', points: 14, levels: { ok: '25 photos ou plus, nettes et lumineuses', mid: 'Entre 15 et 25 photos, ou qualité inégale', ko: 'Moins de 15 photos, ou photos sombres ou floues' }, fix: 'Refaire les photos en plein jour (25 à 40), chaque pièce et chaque salle de bain, avec une légende sur chacune.' },
  { id: 'cover', label: 'Première photo', points: 9, levels: { ok: 'La plus belle pièce, lumineuse', mid: 'Correcte mais pas la meilleure', ko: 'Sombre, mal cadrée ou peu attirante' }, fix: 'Mettre la plus belle photo en premier : séjour ou vue, en plein jour, lumières allumées.' },
  { id: 'title', label: 'Titre', points: 7, levels: { ok: 'Concret : atout + quartier', mid: 'Vague ou trop général', ko: 'Générique (« Bel appartement »)' }, fix: 'Réécrire le titre avec l’atout principal et le quartier, par exemple « 2 ch. lumineux · Terrasse · Maârif · Wi-Fi rapide ».' },
  { id: 'description', label: 'Description', points: 6, levels: { ok: 'Claire, en français et en anglais', mid: 'Incomplète ou une seule langue', ko: 'Absente ou très courte' }, fix: 'Réécrire la description en français et en anglais : pour qui, arrivée, ce qui est à pied.' },
  { id: 'amenities', label: 'Équipements cochés', points: 8, levels: { ok: 'Tous les équipements réels cochés (35 ou plus), détecteurs compris', mid: 'Quelques oublis, ou pas de détecteur de fumée', ko: 'Beaucoup d’équipements non cochés (moins de 25)' }, fix: 'Cocher tous les équipements réels (Wi-Fi, climatisation, espace de travail, lave-linge, parking…) pour apparaître dans les filtres.' },
  { id: 'instant', label: 'Réservation instantanée', points: 8, levels: { ok: 'Activée', mid: 'Activée avec restrictions fortes', ko: 'Désactivée' }, fix: 'Activer la réservation instantanée : Airbnb et Booking mettent en avant les annonces faciles à réserver.' },
  { id: 'selfcheckin', label: 'Arrivée autonome', points: 8, levels: { ok: 'Arrivée autonome (boîte à clés, serrure à code ou gardien 24 h sur 24)', mid: 'Autonome seulement à certaines heures', ko: 'Clés remises en main propre uniquement' }, fix: 'Installer une boîte à clés ou une serrure à code : 79 % des annonces relevées à Casablanca le proposent, 85 % en 1re page.' },
  { id: 'response', label: 'Réactivité', points: 7, levels: { ok: 'Réponse en moins d’une heure', mid: 'En quelques heures', ko: 'Plus d’une journée' }, fix: 'Répondre en moins d’une heure, avec des messages préparés à l’avance.' },
  { id: 'reviews', label: 'Avis', points: 13, levels: { ok: 'Note 4,8 ou plus, 10 avis ou plus, aucune catégorie sous 4,7', mid: 'Note entre 4,5 et 4,8, moins de 10 avis, une catégorie sous 4,7, ou annonce « Nouveau » sans avis', ko: 'Note sous 4,5, aucun avis (hors annonce « Nouveau »), ou label « 10 % les moins appréciés »' }, fix: 'Obtenir des avis : ménage irréprochable, guide d’accueil, message après le départ pour demander un avis.' },
  { id: 'price', label: 'Prix comparé aux voisins', points: 12, levels: { ok: 'Proche du prix médian des annonces comparables du secteur', mid: 'Un peu trop haut ou trop bas', ko: 'Très éloigné du marché' }, fix: 'Se placer près du prix médian des annonces comparables du secteur, un peu en dessous pour remonter dans les résultats, puis ajuster selon la demande.' },
  { id: 'calendar', label: 'Calendrier et séjour minimum', points: 5, levels: { ok: 'Ouvert 6 mois, séjour minimum adapté', mid: 'Peu ouvert ou séjour minimum rigide', ko: 'Calendrier fermé ou séjour minimum trop long' }, fix: 'Ouvrir le calendrier sur 6 mois et adapter le séjour minimum (2 nuits, 1 nuit pour combler les trous).' },
  { id: 'cancellation', label: 'Conditions d’annulation', points: 3, levels: { ok: 'Flexibles ou modérées', mid: 'Modérées avec restrictions', ko: 'Strictes' }, fix: 'Passer à des conditions d’annulation modérées : elles rassurent et augmentent les réservations.' },
];

export type ListingAnswers = Partial<Record<string, Level>>;
const levelShare: Record<Level, number> = { ok: 1, mid: 0.5, ko: 0 };

/** Note sur 100 et corrections, de la plus importante à la moins importante. Seuls les critères renseignés comptent. */
export function scoreListing(answers: ListingAnswers) {
  const rated = listingCriteria.filter(item => answers[item.id]);
  const max = rated.reduce((sum, item) => sum + item.points, 0);
  const earned = rated.reduce((sum, item) => sum + item.points * levelShare[answers[item.id]!], 0);
  const fixes = rated
    .map(item => ({ id: item.id, label: item.label, fix: item.fix, gain: item.points * (1 - levelShare[answers[item.id]!]) }))
    .filter(item => item.gain > 0)
    .sort((a, b) => b.gain - a.gain);
  const score = max ? Math.round(earned / max * 100) : null;
  const verdict = score === null ? '' : score >= 80 ? 'Bonne annonce' : score >= 60 ? 'Annonce correcte, à améliorer' : 'Annonce à retravailler';
  return { score, rated: rated.length, total: listingCriteria.length, fixes, verdict };
}

// 2. Saisonnalité de Casablanca : revenu moyen, occupation et prix moyen par nuit, par mois,
// annonces actives d'octobre 2025 à septembre 2026 (AirROI, relevé le 17 décembre 2026).
export const MONTHS = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'] as const;
export const casablancaMonths = [
  { revenue: 9689, occupancy: 39.0, adr: 800 }, { revenue: 5927, occupancy: 30.0, adr: 697 }, { revenue: 7053, occupancy: 32.1, adr: 694 },
  { revenue: 7516, occupancy: 33.1, adr: 722 }, { revenue: 8362, occupancy: 34.8, adr: 730 }, { revenue: 9094, occupancy: 38.0, adr: 734 },
  { revenue: 12810, occupancy: 41.5, adr: 764 }, { revenue: 12499, occupancy: 47.3, adr: 775 }, { revenue: 9963, occupancy: 44.5, adr: 722 },
  { revenue: 8588, occupancy: 37.6, adr: 738 }, { revenue: 7718, occupancy: 35.4, adr: 737 }, { revenue: 10950, occupancy: 41.3, adr: 806 },
];
export const SEASONALITY_SOURCE = 'AirROI, annonces actives de Casablanca, oct. 2025 – sept. 2026';
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
const revenueMean = average(casablancaMonths.map(month => month.revenue));
const adrMean = average(casablancaMonths.map(month => month.adr));
const LOW_SEASON = new Set([1, 2, 3, 4, 9, 10]); // février à mai, octobre et novembre : basse saison selon AirROI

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
