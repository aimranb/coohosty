/**
 * Étude COOHOSTY des annonces Airbnb de Casablanca, relevé du 19 décembre 2026.
 * 96 logements entiers consultés un par un comme un voyageur (pas de scraping massif), dans 9 secteurs :
 * pour chaque secteur, les premières annonces de la 1re page de résultats et des annonces de la 4e page,
 * plus un lot de 2 chambres. Recherche : 2 nuits du 15 au 17 janvier 2027, 2 adultes (4 pour les 2 chambres).
 * Prix : prix total affiché au voyageur, frais compris, divisé par 2 nuits, converti à 10,9 MAD pour 1 €.
 * Secteur : attribué d'après la position GPS de l'annonce. Petits échantillons (7 à 14 annonces par secteur) :
 * ce sont des repères, pas des statistiques exactes. À refaire tous les 3 mois.
 * Palmier : relevé complémentaire du 20 décembre 2026, mêmes dates et même méthode, recherche centrée sur Palmier
 * et le Maârif (24 annonces d'une chambre, 1re et 4e page). Le parking n'était pas lisible dans ce relevé.
 */
export type StudyZone = {
  name: string; n: number;
  night: { median: number; low: number; high: number };
  rating: number; reviews: number; photos: number; amenities: number;
  selfCheckIn: number; guestFavorite: number; superhost: number; parking?: number; outdoor: number;
  period?: string;
};

export const casablancaStudy = {
  period: 'relevé du 19 décembre 2026', listings: 96, dates: '2 nuits mi-janvier 2027',
  city: {
    night: { median: 550, low: 490, high: 640 },
    rating: { median: 4.92, p25: 4.83, p10: 4.76, under48: 18 },
    lowestCategory: { median: 4.8, p10: 4.6 },
    reviews: { median: 32, p25: 10, p75: 82 },
    photos: { median: 22, p25: 15, p75: 33, p90: 48 },
    amenities: { median: 39, p25: 32, p75: 47 },
    selfCheckIn: 79, guestFavorite: 50, superhost: 65, parking: 91, workspace: 67, smokeDetector: 39, coDetector: 26, outdoor: 38,
    titleLandmark: 66, titleAsset: 56,
  },
  // Position dans les résultats : prix comparé à la médiane du même secteur.
  ranking: {
    page1: { priceVsArea: -3, selfCheckIn: 85, guestFavorite: 48, photos: 21 },
    top3: { priceVsArea: -8, selfCheckIn: 81 },
    page4: { priceVsArea: 11, selfCheckIn: 71, guestFavorite: 52, photos: 26 },
  },
  zones: {
    maarif: { name: 'Maârif', n: 9, night: { median: 470, low: 450, high: 500 }, rating: 4.92, reviews: 15, photos: 20, amenities: 32, selfCheckIn: 100, guestFavorite: 67, superhost: 56, parking: 100, outdoor: 22 },
    racine: { name: 'Racine', n: 9, night: { median: 590, low: 500, high: 640 }, rating: 4.92, reviews: 10, photos: 15, amenities: 38, selfCheckIn: 56, guestFavorite: 22, superhost: 67, parking: 56, outdoor: 56 },
    gauthier: { name: 'Gauthier', n: 12, night: { median: 570, low: 510, high: 670 }, rating: 4.95, reviews: 25, photos: 20, amenities: 35, selfCheckIn: 75, guestFavorite: 33, superhost: 33, parking: 100, outdoor: 33 },
    bourgogne: { name: 'Bourgogne', n: 14, night: { median: 520, low: 450, high: 590 }, rating: 4.93, reviews: 32, photos: 27, amenities: 36, selfCheckIn: 79, guestFavorite: 64, superhost: 86, parking: 86, outdoor: 29 },
    cfc: { name: 'Casa Finance City (CFC, Anfa Park, Princesses)', n: 14, night: { median: 610, low: 510, high: 690 }, rating: 4.93, reviews: 30, photos: 26, amenities: 45, selfCheckIn: 93, guestFavorite: 57, superhost: 71, parking: 93, outdoor: 36 },
    'ain-diab': { name: 'Aïn Diab, Corniche, Anfa Place', n: 7, night: { median: 840, low: 820, high: 1060 }, rating: 4.89, reviews: 63, photos: 19, amenities: 41, selfCheckIn: 71, guestFavorite: 29, superhost: 100, parking: 100, outdoor: 57 },
    oasis: { name: 'Oasis', n: 10, night: { median: 530, low: 500, high: 620 }, rating: 4.9, reviews: 30, photos: 21, amenities: 44, selfCheckIn: 90, guestFavorite: 30, superhost: 60, parking: 100, outdoor: 60 },
    'casa-port': { name: 'Casa Port, ancienne médina', n: 11, night: { median: 540, low: 510, high: 620 }, rating: 4.85, reviews: 171, photos: 29, amenities: 42, selfCheckIn: 64, guestFavorite: 64, superhost: 55, parking: 91, outdoor: 18 },
    palmier: { name: 'Palmier', n: 24, period: 'relevé du 20 décembre 2026', night: { median: 613, low: 523, high: 643 }, rating: 4.98, reviews: 13, photos: 21, amenities: 35, selfCheckIn: 67, guestFavorite: 50, superhost: 62, outdoor: 25 },
    centre: { name: 'Centre-ville (Sidi Belyout, Mohammed V)', n: 10, night: { median: 520, low: 450, high: 590 }, rating: 4.99, reviews: 40, photos: 31, amenities: 40, selfCheckIn: 80, guestFavorite: 70, superhost: 60, parking: 90, outdoor: 40 },
  } satisfies Record<string, StudyZone>,
  twoBedrooms: { n: 7, nightMedian: 650, photosMedian: 46 },
} as const;

export type StudyZoneId = keyof typeof casablancaStudy.zones;

// Quartier du formulaire (identifiant ou nom écrit) vers un secteur de l'étude.
const zoneAliases: Record<StudyZoneId, string[]> = {
  maarif: ['maarif', 'maârif', 'bd zerktouni', 'twin center'],
  racine: ['racine', 'massira', 'al massira'],
  gauthier: ['gauthier', 'waterloo'],
  bourgogne: ['bourgogne', 'mosquee hassan', 'mosquée hassan'],
  cfc: ['cfc', 'casa finance city', 'casablanca finance city', 'anfa park', 'princesses', 'les princesses'],
  'ain-diab': ['ain diab', 'aïn diab', 'corniche', 'anfa', 'anfa place', 'anfa (quartier)'],
  oasis: ['oasis', 'beausejour', 'beauséjour'],
  'casa-port': ['casa port', 'casaport', 'medina', 'médina', 'ancienne medina', 'ancienne médina'],
  palmier: ['palmier', 'ligue arabe', 'parc de la ligue arabe'],
  centre: ['centre ville', 'centre-ville', 'sidi belyout', 'mohammed v', 'mers sultan'],
};
const areaIdToZone: Record<string, StudyZoneId> = {
  maarif: 'maarif', racine: 'racine', gauthier: 'gauthier', bourgogne: 'bourgogne', 'anfa-quartier': 'ain-diab', anfa: 'ain-diab',
  'sidi-belyout': 'centre', 'mers-sultan': 'centre',
};
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-']/g, ' ').replace(/\s+/g, ' ').trim();

/** Secteur de l'étude pour un quartier choisi ou écrit, ou null si le quartier n'est pas couvert. */
export function studyZoneFor(areaId: string, areaOther = ''): StudyZoneId | null {
  if (areaIdToZone[areaId]) return areaIdToZone[areaId];
  const text = ` ${fold(areaOther)} `;
  if (!text.trim()) return null;
  for (const [zone, aliases] of Object.entries(zoneAliases) as [StudyZoneId, string[]][]) {
    if (aliases.some(alias => text.includes(` ${fold(alias)} `))) return zone;
  }
  return null;
}

const pct = (value: number) => `${value > 0 ? '+' : ''}${value} %`;

/** Bloc de l'étude ajouté aux données envoyées à Claude pour une annonce de Casablanca. */
export function casablancaStudyBrief(input: { areaId: string; areaOther?: string; bedrooms: number; nightlyPrice: number | null }) {
  const s = casablancaStudy, c = s.city, r = s.ranking;
  const zoneId = studyZoneFor(input.areaId, input.areaOther);
  const zone = zoneId ? s.zones[zoneId] : null;
  const lines = [
    `Étude COOHOSTY des annonces de Casablanca (${s.listings} logements entiers, ${s.period}, prix affichés au voyageur pour ${s.dates}, frais compris). Servez-vous-en pour comparer l'annonce à ses vraies concurrentes et citez ces repères dans les corrections :`,
    `- Le niveau est très élevé : note médiane ${String(c.rating.median).replace('.', ',')}, seulement ${c.rating.under48} % des annonces sont sous 4,8. La plus basse note par catégorie est de ${String(c.lowestCategory.median).replace('.', ',')} en médiane : une catégorie sous 4,7 (souvent l'emplacement, la propreté ou l'arrivée) est un point faible à corriger.`,
    `- ${c.guestFavorite} % ont le badge « Coup de cœur voyageurs » et ${c.superhost} % sont Superhôtes. Si une capture montre « fait partie des 10 % les moins appréciés », c'est le défaut le plus grave de l'annonce : le critère des avis est « ko ».`,
    `- Arrivée autonome : ${c.selfCheckIn} % des annonces, ${r.page1.selfCheckIn} % en 1re page contre ${r.page4.selfCheckIn} % en 4e page. Clés remises en main propre = correction prioritaire.`,
    `- Prix et classement : les annonces de 1re page sont en moyenne ${pct(r.page1.priceVsArea)} par rapport au prix médian de leur secteur, les 3 premières ${pct(r.top3.priceVsArea)}, celles de 4e page ${pct(r.page4.priceVsArea)}. Un prix un peu sous la médiane du secteur aide à remonter ; au-dessus, il faut un atout visible (vue mer, terrasse, piscine, salle de sport).`,
    `- Photos : médiane ${c.photos.median}, moitié centrale ${c.photos.p25} à ${c.photos.p75}. Moins de ${c.photos.p25} photos place l'annonce dans le quart le plus faible. Équipements : médiane ${c.amenities.median} (moitié centrale ${c.amenities.p25} à ${c.amenities.p75}).`,
    `- Parking : ${c.parking} % le proposent, c'est presque un minimum. Espace de travail : ${c.workspace} %. Détecteur de fumée : ${c.smokeDetector} %, de monoxyde : ${c.coDetector} % : en ajouter distingue l'annonce.`,
    `- Titres : ${c.titleLandmark} % citent un repère connu (quartier, CFC, Corniche, Hassan II, tram, gare) et ${c.titleAsset} % un atout (parking, terrasse, vue, fibre, salle de sport, arrivée autonome).`,
  ];
  if (zone) {
    const z: StudyZone = zone;
    lines.push(`- Secteur ${z.name} (${z.n} annonces relevées${z.period ? `, ${z.period}` : ''}, petit échantillon) : prix médian ${z.night.median} MAD la nuit frais compris (moitié centrale ${z.night.low} à ${z.night.high} MAD), note médiane ${String(z.rating).replace('.', ',')}, ${z.photos} photos et ${z.amenities} équipements en médiane, arrivée autonome ${z.selfCheckIn} %, Coup de cœur ${z.guestFavorite} %${z.parking === undefined ? '' : `, parking ${z.parking} %`}, balcon ou terrasse ${z.outdoor} %.`);
    if (input.nightlyPrice !== null && input.nightlyPrice > 0 && input.bedrooms === 1) {
      const gap = Math.round((input.nightlyPrice / zone.night.median - 1) * 100);
      lines.push(`- Le prix donné par le propriétaire (${input.nightlyPrice} MAD, sans doute hors frais voyageur) est à ${pct(gap)} du prix médian du secteur, qui inclut les frais. Comparez avec prudence et parlez d'une fourchette.`);
    }
  } else {
    lines.push('- Le quartier de l\'annonce n\'est pas dans les 10 secteurs de l\'étude : servez-vous des repères de toute la ville ci-dessus.');
  }
  if (input.bedrooms >= 2) lines.push(`- Pour ${input.bedrooms} chambres, l'étude n'a que ${s.twoBedrooms.n} annonces de 2 chambres (prix médian ${s.twoBedrooms.nightMedian} MAD, ${s.twoBedrooms.photosMedian} photos) : les repères par secteur ci-dessus valent surtout pour les studios et 1 chambre.`);
  return lines.join('\n');
}

// Rapport de prix entre tailles, d'après AirROI (prix moyen par nuit des logements entiers de Casablanca).
export const sizeRatio: Record<0 | 1 | 2 | 3 | 4, number> = { 0: 636 / 665, 1: 1, 2: 893 / 665, 3: 1402 / 665, 4: 1673 / 665 };

/**
 * Prix de base conseillé à Casablanca : prix médian affiché par les annonces du même secteur dans l'étude
 * (surtout des studios et 1 chambre), adapté à la taille avec les écarts d'AirROI. Sans secteur connu : médiane de la ville.
 * La plupart des annonces de Casablanca utilisent la tarification simplifiée d'Airbnb : le prix affiché au voyageur
 * est donc proche du prix réglé par l'hôte.
 */
export function studyBasePrice(input: { areaId: string; areaOther?: string; bedrooms: number }) {
  const zoneId = studyZoneFor(input.areaId, input.areaOther);
  const median = zoneId ? casablancaStudy.zones[zoneId].night.median : casablancaStudy.city.night.median;
  const key = Math.min(Math.max(Math.round(input.bedrooms), 0), 4) as 0 | 1 | 2 | 3 | 4;
  return { price: Math.round(median * sizeRatio[key] / 10) * 10, zone: zoneId ? casablancaStudy.zones[zoneId].name : null };
}
