import type { pricingPlan } from './audit-tools';

/**
 * Réglages PriceLabs conseillés dans le rapport. Ils reprennent les chiffres de la section prix (même prix de base,
 * même plancher, même maximum) pour que le rapport reste cohérent. Les noms des réglages sont ceux de PriceLabs
 * (help.pricelabs.co, « Pricing customizations ») : par défaut, PriceLabs baisse le prix jusqu'à -30 % sur les
 * 15 derniers jours et ajoute ses propres écarts selon le jour de la semaine.
 * Relevé COOHOSTY du 21 décembre 2026 à Casablanca : même prix médian en semaine et le week-end (écart médian 0 %).
 */
export type PriceLabsSetting = { setting: string; value: string; why: string };

const money = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} MAD`;

export function priceLabsSettings(input: {
  pricing: ReturnType<typeof pricingPlan>;
  city: string;
  launch: { price: number } | null;
}): PriceLabsSetting[] {
  const { pricing, city, launch } = input;
  const casablanca = city === 'Casablanca';
  const rows: PriceLabsSetting[] = [
    { setting: 'Prix de base (Base Price)', value: money(launch ? launch.price : pricing.base),
      why: launch
        ? `Prix de lancement jusqu’aux 5 premiers avis, puis ${money(pricing.base)}, le prix de base conseillé.`
        : casablanca ? 'Prix médian des annonces comparables de votre secteur, frais compris.' : 'Prix moyen des logements comparables de la ville.' },
    { setting: 'Prix minimum (Minimum Price)', value: money(pricing.min),
      why: 'PriceLabs ne descend jamais en dessous, même pour une réservation de dernière minute.' },
    { setting: 'Prix maximum (Maximum Price)', value: money(pricing.max),
      why: 'Protège des prix trop hauts les jours de forte demande (salons, fêtes, été).' },
    { setting: 'Dernière minute (Last Minute Prices)', value: '% progressif : -15 % sur les 10 derniers jours',
      why: 'Plus doux que le réglage par défaut (-30 % sur 15 jours) : votre prix minimum est déjà 25 % sous le prix de base.' },
    { setting: 'Jours de la semaine (Day of Week)', value: 'Aucun ajustement en plus au départ',
      why: casablanca
        ? `PriceLabs applique déjà ses propres écarts. Notre relevé de 198 annonces montre le même prix en semaine et le week-end. Si vos vendredis et samedis partent en premier, montez-les jusqu’à ${money(pricing.weekend)} au plus.`
        : `PriceLabs applique déjà ses propres écarts. Si vos vendredis et samedis partent en premier, montez-les jusqu’à ${money(pricing.weekend)} au plus.` },
    { setting: 'Nuits isolées (Orphan Day Prices)', value: '-10 %, séjour minimum de 1 nuit sur ces dates',
      why: 'Remplit une nuit seule coincée entre deux réservations, qui resterait vide sinon.' },
    { setting: 'Séjour minimum', value: '2 nuits',
      why: 'Limite le nombre de ménages par nuit louée. Laissez PriceLabs le baisser à 1 nuit pour les nuits isolées.' },
    { setting: 'Taux d’occupation (Occupancy Based Adjustments)', value: 'Profil par défaut',
      why: 'Baisse un peu le prix si votre calendrier se remplit moins vite que le marché, et le monte s’il se remplit plus vite.' },
    { setting: 'Dates lointaines (Far Out Prices)', value: 'Réglage par défaut',
      why: 'Évite de vendre trop tôt et trop bas les dates éloignées.' },
    { setting: 'Remises à la semaine et au mois', value: '-10 % dès 7 nuits, -20 % dès 28 nuits',
      why: 'Attire les séjours longs (télétravail, missions, familles en été), qui réduisent les ménages et les nuits vides.' },
  ];
  if (casablanca) rows.push({ setting: 'Dates spéciales (Date Specific Overrides)', value: 'Ramadan 2027 : pas de hausse. Aïd al-Fitr et grands salons : +10 % au plus, 2 nuits minimum',
    why: 'Les dates de Ramadan et de l’Aïd dépendent du croissant lunaire : vérifiez-les début février.' });
  return rows;
}
