import { numberLocale } from './number-locale';
import type { Locale } from '@/config/site';
import type { PersonalPricing, startPricing } from './listing-audit';
import { demandSignal } from './listing-signals';
import { feePrices, type FeePrices } from '@/config/airbnb-fees';
import { reportCopy } from './report-copy';

/**
 * Réglages PriceLabs conseillés dans le rapport. Ils reprennent les chiffres de la section prix (même prix de base,
 * même plancher, même maximum) pour que le rapport reste cohérent. Quand le prix doit monter par paliers, ce sont les réglages
 * d'aujourd'hui (start) : un client qui les recopie ne doit jamais voir son prix bondir en une journée. Les noms des réglages sont ceux de PriceLabs
 * (help.pricelabs.co, « Pricing customizations ») : par défaut, PriceLabs baisse le prix jusqu'à -30 % sur les
 * 15 derniers jours et ajoute ses propres écarts selon le jour de la semaine.
 * Dernière minute, nuits isolées, séjour minimum et remises suivent les nuits réservées des 30 derniers jours : plus souples quand le
 * calendrier est vide, plus fermes quand il est plein. Ce sont des règles prudentes de départ, pas des résultats mesurés.
 * Relevé COOHOSTY du 21 décembre 2026 à Casablanca : même prix médian en semaine et le week-end (écart médian 0 %).
 */
export type PriceLabsSetting = { setting: string; value: string; why: string; fees?: Omit<FeePrices, 'enterSplit'> & { enterSplit: number | null } };
export const fromCurrentPrice = (pricing: PersonalPricing, start: ReturnType<typeof startPricing>) => Boolean(start && start.base !== pricing.launch);

export function priceLabsSettings({ pricing, city, start, bookedNights = null, airbnb = true, locale = 'fr' }: {
  pricing: PersonalPricing; city: string; start: ReturnType<typeof startPricing>; bookedNights?: number | null; airbnb?: boolean; locale?: Locale;
}): PriceLabsSetting[] {
  const c = reportCopy(locale), t = c.pl;
  const money = (value: number) => c.money(Math.round(value).toLocaleString(numberLocale(locale)));
  const casablanca = city === 'Casablanca';
  const now = start ?? pricing;
  const kind = demandSignal(bookedNights)?.kind;
  const own = kind === 'low' || kind === 'high' ? t.byDemand[kind] : null;
  // Un prix qui part du prix actuel est déjà celui que l'hôte saisit : pas d'autre prix à saisir avec les frais partagés.
  const current = fromCurrentPrice(pricing, start);
  const price = (value: number) => { const fees = feePrices(value); return { value: money(value), ...(airbnb ? { fees: current ? { ...fees, enterSplit: null } : fees } : {}) }; };
  const rows: PriceLabsSetting[] = [
    { setting: t.base, ...price(now.base), why: start?.kind === 'launch' ? t.baseLaunch(money(pricing.base)) : start ? t.baseSteps(money(pricing.base)) : pricing.cut && pricing.reference ? t.baseCut(pricing.cut, money(pricing.reference)) : casablanca ? t.baseCasa : t.baseCity },
    { setting: t.min, ...price(now.min), why: start?.kind === 'steps' ? t.minStart : t.minWhy },
    { setting: t.max, ...price(now.max), why: t.maxWhy },
    // Un prix de départ déjà bas ne prend pas en plus la forte baisse de dernière minute.
    { setting: t.last, value: own && !(start && kind === 'low') ? own.last : t.lastValue, why: own && !(start && kind === 'low') ? own.lastWhy : start ? t.lastStart : t.lastWhy },
    { setting: t.days, value: t.daysValue, why: (casablanca ? t.daysCasa : t.daysCity)(money(now.weekend)) },
    { setting: t.orphan, value: own?.orphan ?? t.orphanValue, why: t.orphanWhy },
    { setting: t.stay, value: own?.stay ?? t.stayValue, why: own?.stayWhy ?? t.stayWhy },
    { setting: t.occupancy, value: t.occupancyValue, why: t.occupancyWhy },
    { setting: t.far, value: t.farValue, why: t.farWhy },
    { setting: t.discount, value: own?.discount ?? t.discountValue, why: own?.discountWhy ?? t.discountWhy },
  ];
  if (casablanca) rows.push({ setting: t.dates, value: t.datesValue, why: t.datesWhy });
  return rows;
}
/** Phrase qui dit sur quel remplissage reposent les réglages. */
export function priceLabsIntro(bookedNights: number | null | undefined, locale: Locale = 'fr') {
  const t = reportCopy(locale).pl.intro, demand = demandSignal(bookedNights);
  return demand ? t[demand.kind](demand.nights) : t.unknown;
}
