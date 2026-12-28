// Secteurs et quartiers de Casablanca pour l'estimateur interne.
// Chaque ligne reprend une seule source, telle que publiée, avec sa période. L'indice compare le revenu moyen du secteur
// au revenu moyen de tout Casablanca dans la même source : il n'y a ni conversion de devises ni mélange de sources.
// AirROI (relevé le 17 décembre 2026) : revenus bruts des réservations par annonce active, avant ménage, frais de plateforme,
// gestion et taxes. Le marché « Casablanca » d'AirROI regroupe les annonces qui ne sont pas rattachées à un arrondissement
// séparé, dont la plupart des annonces du Maârif.
// Airbtics (compte gratuit, relevé le 17 décembre 2026, données jusqu'à octobre 2026) : revenu annuel typique en dollars,
// tel qu'affiché pour chaque quartier dont la page indique qu'il fait partie du marché Casablanca. Les autres quartiers
// ne sont pas visibles sans abonnement.

import { foldPlace, frenchPlace } from './casablanca-places';

export type AreaSource = { name: string; period: string; cityAnnualRevenue: number; cityAdr: number; currency: 'MAD' | 'USD'; revenueLabel: string; url: string };
export type CasablancaArea = {
  id: string; name: string; source: 'airroi' | 'airbtics';
  listings: number; annualRevenue: number; adr: number; occupancy: number;
  aliases: string[]; note?: string; period?: string;
  /** Prix par nuit publiés par AirROI pour ce secteur (quart bas, médiane, quart haut), quand notre relevé ne le couvre pas. */
  night?: { low: number; median: number; high: number };
};

export const areaSources: Record<CasablancaArea['source'], AreaSource> = {
  airroi: { name: 'AirROI', period: 'nov. 2025 – oct. 2026', cityAnnualRevenue: 63010, cityAdr: 754, currency: 'MAD', revenueLabel: 'Revenu moyen / an', url: 'https://www.airroi.com/airbnb-data/morocco/casablanca-settat/casablanca' },
  airbtics: { name: 'Airbtics', period: '12 mois jusqu’à oct. 2026', cityAnnualRevenue: 11500, cityAdr: 64, currency: 'USD', revenueLabel: 'Revenu typique / an', url: 'https://app.airbtics.com/airbnb-data/0/0/casablanca,%20maroc' },
};

// Airbtics : chiffres en dollars, tels qu'affichés (Casablanca entière : 11,5 k$, 48 %, 64 $, 4 725 annonces).
// Ces quartiers passent en premier pour la suggestion automatique, car ils sont plus précis que les arrondissements.
export const casablancaAreas: CasablancaArea[] = [
  { id: 'bourgogne', name: 'Bourgogne', source: 'airbtics', listings: 342, annualRevenue: 13100, adr: 66, occupancy: 53, aliases: ['bourgogne'] },
  { id: 'racine', name: 'Racine', source: 'airbtics', listings: 345, annualRevenue: 13000, adr: 74, occupancy: 47, aliases: ['racine'] },
  { id: 'gauthier', name: 'Gauthier', source: 'airbtics', listings: 192, annualRevenue: 11200, adr: 64, occupancy: 47, aliases: ['gauthier'] },
  { id: 'anfa-quartier', name: 'Anfa (quartier)', source: 'airbtics', listings: 156, annualRevenue: 11100, adr: 66, occupancy: 45, aliases: ['anfa', 'anfa superieur', 'anfa sup'] },
  { id: 'maarif', name: 'Maârif', source: 'airbtics', listings: 1971, annualRevenue: 10600, adr: 63, occupancy: 45, aliases: ['maarif', 'maârif'] },
// AirROI : revenu annuel moyen, prix moyen par nuit et occupation en MAD, tels qu'affichés.
  { id: 'bouskoura', name: 'Bouskoura', source: 'airroi', listings: 53, annualRevenue: 122481, adr: 1175, occupancy: 37, aliases: ['bouskoura', 'ville verte', 'golf city'], note: 'Beaucoup de villas : à comparer avec des annonces de même taille.' },
  { id: 'sidi-belyout', name: 'Sidi Belyout (Gauthier, centre-ville, ancienne médina)', source: 'airroi', listings: 358, annualRevenue: 74577, adr: 823, occupancy: 34, aliases: ['sidi belyout', 'gauthier', 'centre ville', 'centre-ville', 'ancienne medina'] },
  { id: 'dar-bouazza', name: 'Dar Bouazza', source: 'airroi', listings: 129, annualRevenue: 71367, adr: 1333, occupancy: 29, aliases: ['dar bouazza', 'tamaris'], note: 'Beaucoup de villas : à comparer avec des annonces de même taille.' },
  { id: 'anfa', name: 'Aïn Diab, Corniche', source: 'airroi', listings: 275, annualRevenue: 67052, adr: 836, occupancy: 32, aliases: ['anfa', 'ain diab', 'aïn diab', 'corniche'] },
  { id: 'casablanca', name: 'Reste de Casablanca', source: 'airroi', listings: 3446, annualRevenue: 63010, adr: 754, occupancy: 35, aliases: ['maarif', 'maârif'] },
  { id: 'hay-hassani', name: 'Hay Hassani', source: 'airroi', listings: 156, annualRevenue: 62869, adr: 786, occupancy: 33, aliases: ['hay hassani'] },
  { id: 'ain-chock', name: 'Aïn Chock', source: 'airroi', listings: 40, annualRevenue: 53846, adr: 723, occupancy: 33, aliases: ['ain chock', 'aïn chock'] },
  { id: 'mers-sultan', name: 'Mers Sultan', source: 'airroi', listings: 23, annualRevenue: 49944, adr: 558, occupancy: 36, aliases: ['mers sultan'], note: 'Petit échantillon (23 annonces).', night: { low: 415, median: 515, high: 665 } },
  { id: 'ain-harrouda', name: 'Aïn Harrouda', source: 'airroi', listings: 64, annualRevenue: 49422, adr: 666, occupancy: 37, aliases: ['ain harrouda', 'aïn harrouda'] },
  { id: 'roches-noires', name: 'Roches Noires', source: 'airroi', listings: 65, annualRevenue: 45174, adr: 520, occupancy: 35, aliases: ['roches noires', 'belvedere', 'belvédère', 'gare casa voyageurs', 'casa voyageurs'], night: { low: 400, median: 500, high: 630 } },
  { id: 'ain-sebaa', name: 'Aïn Sebaâ', source: 'airroi', listings: 19, annualRevenue: 32983, adr: 402, occupancy: 30, aliases: ['ain sebaa', 'aïn sebaâ'], period: 'mai 2025 – avr. 2026', note: 'Petit échantillon (19 annonces), période plus ancienne.' },
];

export const areaIndex = (area: CasablancaArea) => area.annualRevenue / areaSources[area.source].cityAnnualRevenue;
/** Prix moyen par nuit du secteur comparé à celui de Casablanca, dans la même source. */
export const areaAdrFactor = (area: CasablancaArea) => area.adr / areaSources[area.source].cityAdr;

// Taux pour mettre en dirhams les chiffres Airbtics affichés en dollars : celui d'Airbtics lui-même
// (Casablanca, octobre 2026 : 627 MAD par nuit sur sa page en dirhams, 64 $ sur sa page en dollars).
export const USD_TO_MAD = 9.8;
/** Prix moyen par nuit du secteur, toujours en MAD (les chiffres en dollars sont convertis et arrondis à 10 MAD). */
export const areaAdrMad = (area: CasablancaArea) => areaSources[area.source].currency === 'USD' ? Math.round(area.adr * USD_TO_MAD / 10) * 10 : area.adr;

const fold = foldPlace;

/** Secteur suggéré d'après l'adresse ou le quartier saisi. Seuls les noms connus sont reconnus : sinon, rien n'est choisi. */
export function suggestArea(address: string): CasablancaArea | null {
  const text = ` ${fold(frenchPlace(address))} `;
  return casablancaAreas.find(area => area.aliases.some(alias => text.includes(` ${fold(alias)} `))) ?? null;
}

const plainName = (area: CasablancaArea) => fold(area.name.replace(/\(.*\)/, ''));

/** Secteur dont le nom (ou un autre nom connu) correspond exactement au texte saisi, sans tenir compte des accents. */
export function areaFromName(value: string): CasablancaArea | null {
  const text = fold(frenchPlace(value));
  if (text.length < 2) return null;
  return casablancaAreas.find(area => fold(area.name) === text || plainName(area) === text || area.aliases.some(alias => fold(alias) === text)) ?? null;
}

/** Suggestions pendant la saisie : secteurs dont le nom ou un autre nom connu contient le texte. Tous si le texte est vide. */
export function searchAreas(query: string, limit = 8): CasablancaArea[] {
  const text = fold(query);
  if (!text) return casablancaAreas.slice(0, limit);
  const starts = (value: string) => value.startsWith(text) || value.includes(` ${text}`);
  const names = (area: CasablancaArea) => [fold(area.name), ...area.aliases.map(fold)];
  return [...casablancaAreas.filter(area => names(area).some(starts)), ...casablancaAreas.filter(area => !names(area).some(starts) && names(area).some(value => value.includes(text)))].slice(0, limit);
}
