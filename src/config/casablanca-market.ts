/**
 * Repères du marché de Casablanca par taille de logement, avec leur source.
 * Les sources ne donnent pas les mêmes chiffres (occupation de 35 % chez AirROI, 47 % chez Airbtics) :
 * l'audit parle toujours d'une fourchette et cite sa source, jamais d'un chiffre unique.
 * Ce sont des estimations des sites de données, pas des réservations réelles. Relevé le 19 décembre 2026, à refaire tous les 3 mois.
 */
type SizeFigures = { listings: number; annualRevenue: number; adr: number; occupancy: number };

export const casablancaMarket = {
  airroi: {
    name: 'AirROI', period: 'déc. 2025 – nov. 2026', url: 'https://www.airroi.com/airbnb-data/morocco/casablanca-settat/casablanca',
    // Moyennes par annonce active, en MAD.
    // Page relevée le 26 décembre 2026 (mise à jour du 30 novembre) : AirROI y regroupe désormais plusieurs arrondissements.
    city: { listings: 4458, annualRevenue: 64245, adr: 736, occupancy: 35 },
    byBedrooms: {
      0: { listings: 888, annualRevenue: 48300, adr: 610, occupancy: 35 },
      1: { listings: 2073, annualRevenue: 57100, adr: 651, occupancy: 35 },
      2: { listings: 1004, annualRevenue: 83700, adr: 899, occupancy: 37 },
      3: { listings: 270, annualRevenue: 121000, adr: 1340, occupancy: 36 },
      4: { listings: 25, annualRevenue: 129000, adr: 1805, occupancy: 29 },
    } satisfies Record<0 | 1 | 2 | 3 | 4, SizeFigures>,
    // Prix par nuit de toutes les annonces (quart bas, médiane, quart haut), même page.
    night: { low: 505, median: 625, high: 825 },
    // Répartition des annonces de Casablanca (page relevée le 26 décembre 2026) : occupation médiane, meilleur quart, meilleurs 10 %.
    occupancySpread: { median: 34, topQuarter: 57, topTenth: 76 },
  },
  airbtics: {
    name: 'Airbtics', period: 'sept. 2025 – sept. 2026', url: 'https://airbtics.com/top-airbnb-listings-in-casablanca-morocco/',
    // Médianes de toutes les annonces suivies, en MAD.
    city: { listings: 4481, annualRevenue: 109901, adr: 627, occupancy: 47 },
  },
} as const;

/**
 * Part de l'année où une annonce moyenne est ouverte à la réservation, déduite des chiffres AirROI :
 * revenu moyen ÷ (prix moyen × occupation × 365). Sans elle, « prix × occupation × 30 nuits » dépasse le revenu moyen réel.
 */
export const OPEN_SHARE = 64245 / (736 * 0.353 * 365);
export const OPEN_MONTHS = Math.round(OPEN_SHARE * 12);

const SMALL_SAMPLE = 50;
const mad = (value: number) => `${(Math.round(value / 10) * 10).toLocaleString('fr-FR')} MAD`;
const sizeLabel = (key: number) => key === 0 ? 'studios' : key >= 4 ? 'logements de 4 chambres et plus' : `logements de ${key} chambre${key > 1 ? 's' : ''}`;

/** Bloc des repères de marché par taille, ajouté aux données envoyées à Claude pour une annonce de Casablanca. */
export function casablancaMarketBrief(bedrooms: number) {
  const key = Math.min(Math.max(Math.round(bedrooms), 0), 4) as 0 | 1 | 2 | 3 | 4;
  const { airroi, airbtics } = casablancaMarket;
  const size = airroi.byBedrooms[key];
  return [
    'Repères du marché de Casablanca. Les sources ne donnent pas les mêmes chiffres : quand vous en citez un, donnez une fourchette et nommez la source, jamais un chiffre unique présenté comme certain.',
    `- ${sizeLabel(key)[0].toUpperCase()}${sizeLabel(key).slice(1)} (${airroi.name}, ${airroi.period}, ${size.listings} annonces${size.listings < SMALL_SAMPLE ? ', petit échantillon' : ''}) : ${size.adr} MAD la nuit et ${size.occupancy} % d'occupation en moyenne, soit environ ${mad(size.annualRevenue / 12)} de revenu par mois.`,
    `- Toute la ville : ${airroi.city.occupancy} % d'occupation et ${airroi.city.adr} MAD la nuit en moyenne selon ${airroi.name} ; ${airbtics.city.occupancy} % d'occupation et ${airbtics.city.adr} MAD la nuit en médiane selon ${airbtics.name} (${airbtics.city.listings} annonces suivies, ${airbtics.period}). Le bas de la fourchette correspond au marché moyen, le haut aux annonces actives et bien tenues.`,
    '- Ces chiffres sont des estimations des sites de données, pas des réservations réelles : ne les présentez jamais comme un revenu garanti.',
  ].join('\n');
}
