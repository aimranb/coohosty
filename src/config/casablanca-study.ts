/**
 * Étude COOHOSTY des annonces Airbnb de Casablanca, relevé du 19 décembre 2026.
 * 96 logements entiers consultés un par un comme un voyageur (pas de scraping massif), dans 9 secteurs :
 * pour chaque secteur, les premières annonces de la 1re page de résultats et des annonces de la 4e page,
 * plus un lot de 2 chambres. Recherche : 2 nuits du 15 au 17 janvier 2027, 2 adultes (4 pour les 2 chambres).
 * Prix : prix total affiché au voyageur, frais compris, divisé par 2 nuits, converti à 10,9 MAD pour 1 €.
 * Secteur : attribué d'après la position GPS de l'annonce. Petits échantillons (7 à 14 annonces par secteur) :
 * ce sont des repères, pas des statistiques exactes. À refaire tous les 3 mois.
 * Repères par secteur : relevé du 21 décembre 2026, appartements entiers d'une chambre, 20 par secteur
 * (Casa Port : 23 annonces avec avis, sur une recherche élargie à la Marina et à l'ancienne médina),
 * recherches limitées à la carte de chaque secteur, chaque annonce ouverte une par une, secteur attribué
 * au centre le plus proche. Prix : moyenne de 2 nuits du 15 au 17 janvier 2027 (week-end) et de 2 nuits du 19 au 21 janvier 2027 (semaine), frais compris, 10,9 MAD pour 1 €.
 * Les deux périodes donnent presque le même prix (écart médian 0 %, 155 annonces trouvées aux deux dates).
 * Les repères de toute la ville (city, ranking) restent ceux du relevé du 19 décembre 2026, studios compris.
 */
import { foldPlace, frenchPlace } from './casablanca-places';

export type StudyZone = {
  name: string; n: number;
  night: { median: number; low: number; high: number };
  rating: number; reviews: number; photos: number; amenities: number;
  selfCheckIn: number; guestFavorite: number; superhost: number; parking?: number; outdoor: number;
  period?: string;
  /** Annonces ouvertes une par une pour les photos et les équipements, quand elles sont moins nombreuses que les prix relevés. */
  details?: number;
  /** Prix relevé pour les 2 chambres du secteur : il remplace l'écart moyen de la ville. */
  two?: { n: number; median: number; low: number; high: number };
  /** Nombre d'annonces par taille quand le relevé les mélange : dans ces secteurs, une chambre de plus ne change presque pas le prix. */
  mixed?: Partial<Record<1 | 2 | 3, number>>;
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
  // Repères par secteur : relevé du 21 décembre 2026 (voir l'en-tête), appartements entiers d'une chambre.
  zonesPeriod: 'relevé du 21 décembre 2026, 1 chambre, prix moyen week-end et semaine',
  zones: {
    maarif: { name: 'Maârif', n: 20, night: { median: 635, low: 564, high: 702 }, rating: 4.91, reviews: 28, photos: 26, amenities: 38, selfCheckIn: 80, guestFavorite: 50, superhost: 70, parking: 70, outdoor: 50 },
    racine: { name: 'Racine', n: 20, night: { median: 670, low: 582, high: 789 }, rating: 4.93, reviews: 30, photos: 30, amenities: 44, selfCheckIn: 90, guestFavorite: 40, superhost: 70, parking: 85, outdoor: 60 },
    gauthier: { name: 'Gauthier', n: 20, night: { median: 565, low: 514, high: 650 }, rating: 5, reviews: 3, photos: 19, amenities: 34, selfCheckIn: 85, guestFavorite: 30, superhost: 40, parking: 85, outdoor: 25 },
    bourgogne: { name: 'Bourgogne', n: 20, night: { median: 605, low: 531, high: 685 }, rating: 4.95, reviews: 40, photos: 25, amenities: 43, selfCheckIn: 90, guestFavorite: 70, superhost: 80, parking: 95, outdoor: 50 },
    cfc: { name: 'Casa Finance City (CFC, Anfa Park, Princesses)', n: 20, night: { median: 860, low: 718, high: 1026 }, rating: 4.91, reviews: 41, photos: 30, amenities: 45, selfCheckIn: 85, guestFavorite: 65, superhost: 75, parking: 100, outdoor: 60 },
    'ain-diab': { name: 'Aïn Diab, Corniche, Anfa Place', n: 20, night: { median: 1098, low: 958, high: 1301 }, rating: 4.83, reviews: 30, photos: 20, amenities: 36, selfCheckIn: 60, guestFavorite: 25, superhost: 25, parking: 100, outdoor: 55 },
    // El Hank : relevé du 28 décembre 2026, même méthode, 22 appartements d'une chambre entre Bourgogne et Anfa Place. Les annonces y disent
    // « Corniche », mais les prix y sont proches de Bourgogne et loin d'Aïn Diab. Vérifié avec 11 annonces de 2 chambres : 905 MAD, contre 880 calculés.
    'el-hank': { name: 'El Hank', n: 22, period: 'relevé du 28 décembre 2026, 1 chambre, prix moyen week-end et semaine', night: { median: 637, low: 545, high: 710 }, rating: 4.94, reviews: 22, photos: 24, amenities: 28, selfCheckIn: 77, guestFavorite: 27, superhost: 64, parking: 91, outdoor: 18 },
    // Val d'Anfa : relevé du 28 décembre 2026 (nuit), à moins de 550 m du centre du quartier et plus près de lui que des quartiers voisins.
    // Les annonces y disent souvent « Racine » ou « Bourgogne ». 8 annonces de 2 chambres : 710 MAD, contre 850 avec l'écart moyen de la ville.
    'val-d-anfa': { name: 'Val d’Anfa', n: 23, details: 12, period: 'relevé du 28 décembre 2026, 1 chambre, prix moyen week-end et semaine', night: { median: 615, low: 542, high: 688 }, two: { n: 8, median: 710, low: 684, high: 731 }, rating: 4.87, reviews: 37, photos: 26, amenities: 45, selfCheckIn: 83, guestFavorite: 42, superhost: 83, parking: 100, outdoor: 50 },
    // Relevé du 28 décembre 2026 (soir), mêmes dates : prix lus dans les résultats limités à la carte de chaque secteur (semaine et week-end),
    // photos et équipements lus sur 12 annonces par secteur. L'outil donnait à ces quartiers les prix de toute la ville : un 2 chambres
    // d'El Oulfa était annoncé à 760 MAD, contre 372 affichés.
    'cheikh-khalifa': { name: 'Cheikh Khalifa', n: 19, details: 12, period: 'relevé du 28 décembre 2026, 1 chambre, prix moyen week-end et semaine', night: { median: 558, low: 509, high: 628 }, rating: 4.92, reviews: 18, photos: 20, amenities: 32, selfCheckIn: 75, guestFavorite: 67, superhost: 75, parking: 83, outdoor: 42 },
    // CIL : 13 annonces d'une chambre ; 10 annonces de 2 chambres (843 MAD, contre 1 005 avec l'écart moyen de la ville).
    cil: { name: 'CIL', n: 13, details: 12, period: 'relevé du 28 décembre 2026, 1 chambre, prix moyen week-end et semaine', night: { median: 728, low: 693, high: 766 }, two: { n: 10, median: 843, low: 743, high: 1281 }, rating: 4.88, reviews: 5, photos: 20, amenities: 28, selfCheckIn: 58, guestFavorite: 8, superhost: 25, parking: 100, outdoor: 50 },
    '2-mars': { name: '2 Mars, Hermitage', n: 24, details: 12, period: 'relevé du 28 décembre 2026, 1 chambre, prix moyen week-end et semaine', night: { median: 508, low: 481, high: 535 }, rating: 4.94, reviews: 15, photos: 14, amenities: 30, selfCheckIn: 83, guestFavorite: 58, superhost: 83, parking: 92, outdoor: 25 },
    // El Oulfa et Sidi Maârouf : surtout des 2 chambres. Les 2 et 3 chambres n'y sont pas plus chères que les 1 chambre, donc pas d'écart de taille.
    'el-oulfa': { name: 'El Oulfa', n: 17, details: 12, mixed: { 1: 5, 2: 11, 3: 1 }, period: 'relevé du 28 décembre 2026, surtout 2 chambres, prix moyen week-end et semaine', night: { median: 372, low: 320, high: 384 }, rating: 4.79, reviews: 43, photos: 27, amenities: 31, selfCheckIn: 67, guestFavorite: 50, superhost: 42, parking: 100, outdoor: 17 },
    'sidi-maarouf': { name: 'Sidi Maârouf, Casanearshore', n: 23, details: 12, mixed: { 1: 5, 2: 17, 3: 1 }, period: 'relevé du 28 décembre 2026, surtout 2 chambres, prix moyen week-end et semaine', night: { median: 480, low: 408, high: 562 }, rating: 4.8, reviews: 24, photos: 16, amenities: 25, selfCheckIn: 33, guestFavorite: 17, superhost: 67, parking: 100, outdoor: 25 },
    oasis: { name: 'Oasis', n: 20, night: { median: 600, low: 536, high: 684 }, rating: 4.95, reviews: 36, photos: 24, amenities: 39, selfCheckIn: 80, guestFavorite: 55, superhost: 75, parking: 100, outdoor: 25 },
    // Casa Port : recherche élargie (Casa Port, Marina, ancienne médina), 30 annonces d'une chambre dont 23 avec des avis.
    // Repère calculé sur ces 23 annonces qui louent déjà (les 30 donnent 1 041 MAD).
    'casa-port': { name: 'Casa Port, ancienne médina', n: 23, period: 'relevé du 21 décembre 2026, zone élargie, 1 chambre avec avis, prix moyen week-end et semaine', night: { median: 1014, low: 793, high: 1090 }, rating: 4.88, reviews: 39, photos: 20, amenities: 45, selfCheckIn: 87, guestFavorite: 22, superhost: 43, parking: 87, outdoor: 57 },
    palmier: { name: 'Palmier', n: 20, night: { median: 598, low: 523, high: 619 }, rating: 5, reviews: 16, photos: 22, amenities: 30, selfCheckIn: 65, guestFavorite: 60, superhost: 60, parking: 95, outdoor: 25 },
    centre: { name: 'Centre-ville (Sidi Belyout, Mohammed V)', n: 20, night: { median: 589, low: 513, high: 743 }, rating: 4.88, reviews: 102, photos: 26, amenities: 43, selfCheckIn: 55, guestFavorite: 55, superhost: 45, parking: 80, outdoor: 40 },
  } satisfies Record<string, StudyZone>,
  // 2 chambres au Maârif : relevé du 23 décembre 2026, logements entiers, 2 nuits du 19 au 21 janvier 2027, 4 voyageurs,
  // prix total affiché frais compris. 13 annonces de la 1re page et 13 de la 4e page, quartiers voisins cités dans le titre exclus.
  // Remplace un premier lot de 7 annonces (650 MAD), trop petit : il contredisait la fourchette calculée.
  twoBedrooms: { n: 26, zone: 'Maârif', night: { median: 900, low: 750, high: 1080 }, page1Median: 760, page4Median: 1030, period: 'relevé du 23 décembre 2026' },
} as const;

export type StudyZoneId = keyof typeof casablancaStudy.zones;

// Quartier du formulaire (identifiant ou nom écrit) vers un secteur de l'étude.
const zoneAliases: Record<StudyZoneId, string[]> = {
  // « CFC Cheikh Khalifa » : l'hôpital est à 1,7 km de CFC et les prix y sont bien plus bas. Il passe donc avant CFC.
  'cheikh-khalifa': ['cheikh khalifa', 'cheick khalifa', 'sheikh khalifa'],
  'el-hank': ['el hank', 'al hank', 'hank'],
  'val-d-anfa': ['val d anfa', 'val anfa'],
  cil: ['cil'],
  '2-mars': ['2 mars', 'deux mars', 'hermitage'],
  'el-oulfa': ['el oulfa', 'oulfa'],
  'sidi-maarouf': ['sidi maarouf', 'casanearshore', 'casa nearshore', 'nearshore'],
  maarif: ['maarif', 'maârif', 'bd zerktouni', 'twin center'],
  racine: ['racine', 'massira', 'al massira'],
  gauthier: ['gauthier', 'waterloo'],
  bourgogne: ['bourgogne', 'mosquee hassan', 'mosquée hassan'],
  cfc: ['cfc', 'casa finance city', 'casablanca finance city', 'anfa park', 'princesses', 'les princesses'],
  'ain-diab': ['ain diab', 'aïn diab', 'corniche', 'anfa place'],
  oasis: ['oasis', 'beausejour', 'beauséjour'],
  'casa-port': ['casa port', 'casaport', 'marina', 'medina', 'médina', 'ancienne medina', 'ancienne médina'],
  palmier: ['palmier', 'ligue arabe', 'parc de la ligue arabe'],
  centre: ['centre ville', 'centre-ville', 'sidi belyout', 'mohammed v'],
};
const areaIdToZone: Record<string, StudyZoneId> = {
  // Le quartier Anfa n'est pas couvert par le relevé : le front de mer (Aïn Diab, 1 098 MAD) le surestimait nettement
  // (Airbtics : environ 650 MAD par nuit à Anfa). Il prend les repères de la ville, en « estimation indicative ».
  maarif: 'maarif', racine: 'racine', gauthier: 'gauthier', bourgogne: 'bourgogne', anfa: 'ain-diab',
  'sidi-belyout': 'centre',
};
const fold = foldPlace;

/** Secteur de l'étude pour un quartier choisi ou écrit, ou null si le quartier n'est pas couvert. */
export function studyZoneFor(areaId: string, areaOther = ''): StudyZoneId | null {
  if (areaIdToZone[areaId]) return areaIdToZone[areaId];
  const text = ` ${fold(frenchPlace(areaOther))} `;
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
    lines.push(`- Secteur ${z.name} (${z.n} annonces relevées, ${z.period ?? s.zonesPeriod}) : prix médian ${z.night.median} MAD la nuit frais compris (moitié centrale ${z.night.low} à ${z.night.high} MAD), note médiane ${String(z.rating).replace('.', ',')}, ${z.photos} photos et ${z.amenities} équipements en médiane, arrivée autonome ${z.selfCheckIn} %, Coup de cœur ${z.guestFavorite} %${z.parking === undefined ? '' : `, parking ${z.parking} %`}, balcon ou terrasse ${z.outdoor} %.`);
    if (input.nightlyPrice !== null && input.nightlyPrice > 0 && input.bedrooms === 1) {
      const gap = Math.round((input.nightlyPrice / zone.night.median - 1) * 100);
      lines.push(`- Le prix donné par le propriétaire (${input.nightlyPrice} MAD, sans doute hors frais voyageur) est à ${pct(gap)} du prix médian du secteur, qui inclut les frais. Comparez avec prudence et parlez d'une fourchette.`);
    }
  } else {
    lines.push('- Le quartier de l\'annonce n\'est pas dans les 17 secteurs de l\'étude : servez-vous des repères de toute la ville ci-dessus.');
  }
  if (input.bedrooms >= 2) lines.push(`- Pour ${input.bedrooms} chambres, l'étude a ${s.twoBedrooms.n} annonces de 2 chambres, toutes au ${s.twoBedrooms.zone} (${s.twoBedrooms.period}, frais compris) : prix médian ${s.twoBedrooms.night.median} MAD, moitié centrale ${s.twoBedrooms.night.low} à ${s.twoBedrooms.night.high} MAD, médiane de ${s.twoBedrooms.page1Median} MAD en 1re page et de ${s.twoBedrooms.page4Median} MAD en 4e page. ${zone && zoneNight(zone, Math.min(input.bedrooms, 4) as 2 | 3 | 4).sameSize >= 5 ? `Pour ce secteur, prix relevé des 2 chambres : ${Math.round(zoneNight(zone, 2).median)} MAD. Il prime sur le Maârif.` : 'Ailleurs, les repères par secteur ci-dessus valent surtout pour les studios et 1 chambre.'}`);
  return lines.join('\n');
}

// Rapport de prix entre tailles, d'après AirROI (prix moyen par nuit des logements entiers de Casablanca).
export const sizeRatio: Record<0 | 1 | 2 | 3 | 4, number> = { 0: 610 / 651, 1: 1, 2: 899 / 651, 3: 1340 / 651, 4: 1805 / 651 };

/** Prix du secteur pour une taille de logement : prix relevé s'il existe, sinon prix d'une chambre multiplié par l'écart moyen de la ville. */
export function zoneNight(zone: StudyZone, bedrooms: keyof typeof sizeRatio) {
  const scale = (night: { median: number; low: number; high: number }, ratio: number) => ({ median: night.median * ratio, low: night.low * ratio, high: night.high * ratio });
  if (zone.mixed) return { ...scale(zone.night, bedrooms > 3 ? sizeRatio[4] / sizeRatio[3] : 1), adjusted: bedrooms > 3 || bedrooms < 1, sameSize: zone.mixed[bedrooms as 1 | 2 | 3] ?? 0 };
  if (zone.two && bedrooms >= 2) return { ...scale(zone.two, sizeRatio[bedrooms] / sizeRatio[2]), adjusted: bedrooms > 2, sameSize: bedrooms === 2 ? zone.two.n : 0 };
  return { ...scale(zone.night, sizeRatio[bedrooms]), adjusted: bedrooms !== 1, sameSize: 0 };
}

/**
 * Prix de base conseillé à Casablanca : prix médian affiché par les annonces du même secteur dans l'étude
 * (surtout des studios et 1 chambre), adapté à la taille avec les écarts d'AirROI. Sans secteur connu : médiane de la ville.
 * La plupart des annonces de Casablanca utilisent la tarification simplifiée d'Airbnb : le prix affiché au voyageur
 * est donc proche du prix réglé par l'hôte.
 */
export function studyBasePrice(input: { areaId: string; areaOther?: string; bedrooms: number }) {
  const zoneId = studyZoneFor(input.areaId, input.areaOther);
  const key = Math.min(Math.max(Math.round(input.bedrooms), 0), 4) as 0 | 1 | 2 | 3 | 4;
  const median = zoneId ? zoneNight(casablancaStudy.zones[zoneId], key).median : casablancaStudy.city.night.median * sizeRatio[key];
  return { price: Math.round(median / 10) * 10, zone: zoneId ? casablancaStudy.zones[zoneId].name : null };
}
