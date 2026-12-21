/**
 * Repères du marché de Casablanca par taille de logement, avec leur source.
 * Les sources ne donnent pas les mêmes chiffres (occupation de 35 % chez AirROI, 47 % chez Airbtics) :
 * l'audit parle toujours d'une fourchette et cite sa source, jamais d'un chiffre unique.
 * Ce sont des estimations des sites de données, pas des réservations réelles. Relevé le 19 décembre 2026, à refaire tous les 3 mois.
 */
type SizeFigures = { listings: number; annualRevenue: number; adr: number; occupancy: number };

export const casablancaMarket = {
  airroi: {
    name: 'AirROI', period: 'nov. 2025 – oct. 2026', url: 'https://www.airroi.com/airbnb-data/morocco/casablanca-settat/casablanca',
    // Moyennes par annonce active, en MAD.
    city: { listings: 3446, annualRevenue: 63010, adr: 754, occupancy: 35 },
    byBedrooms: {
      0: { listings: 732, annualRevenue: 46800, adr: 636, occupancy: 34 },
      1: { listings: 1555, annualRevenue: 56100, adr: 665, occupancy: 35 },
      2: { listings: 777, annualRevenue: 79000, adr: 893, occupancy: 37 },
      3: { listings: 227, annualRevenue: 127000, adr: 1402, occupancy: 36 },
      4: { listings: 17, annualRevenue: 112000, adr: 1673, occupancy: 33 },
    } satisfies Record<0 | 1 | 2 | 3 | 4, SizeFigures>,
    // Répartition des annonces de Casablanca (page relevée le 21 décembre 2026) : occupation médiane, meilleur quart, meilleurs 10 %.
    occupancySpread: { median: 34, topQuarter: 57, topTenth: 76 },
  },
  airbtics: {
    name: 'Airbtics', period: 'sept. 2025 – sept. 2026', url: 'https://airbtics.com/top-airbnb-listings-in-casablanca-morocco/',
    // Médianes de toutes les annonces suivies, en MAD.
    city: { listings: 4481, annualRevenue: 109901, adr: 627, occupancy: 47 },
  },
} as const;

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
