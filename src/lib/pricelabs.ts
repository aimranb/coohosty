import { numberLocale } from './number-locale';
import type { Locale } from '@/config/site';
import type { pricingPlan } from './audit-tools';
import type { startPricing } from './listing-audit';
import { reportCopy } from './report-copy';

/**
 * Réglages PriceLabs conseillés dans le rapport. Ils reprennent les chiffres de la section prix (même prix de base,
 * même plancher, même maximum) pour que le rapport reste cohérent. Quand le prix doit monter par paliers, ce sont les réglages
 * d'aujourd'hui (start) : un client qui les recopie ne doit jamais voir son prix bondir en une journée. Les noms des réglages sont ceux de PriceLabs
 * (help.pricelabs.co, « Pricing customizations ») : par défaut, PriceLabs baisse le prix jusqu'à -30 % sur les
 * 15 derniers jours et ajoute ses propres écarts selon le jour de la semaine.
 * Relevé COOHOSTY du 21 décembre 2026 à Casablanca : même prix médian en semaine et le week-end (écart médian 0 %).
 */
export type PriceLabsSetting = { setting: string; value: string; why: string };

export function priceLabsSettings({ pricing, city, start, locale = 'fr' }: {
  pricing: ReturnType<typeof pricingPlan>; city: string; start: ReturnType<typeof startPricing>; locale?: Locale;
}): PriceLabsSetting[] {
  const c = reportCopy(locale), t = c.pl;
  const money = (value: number) => c.money(Math.round(value).toLocaleString(numberLocale(locale)));
  const casablanca = city === 'Casablanca';
  const now = start ?? pricing;
  const rows: PriceLabsSetting[] = [
    { setting: t.base, value: money(now.base), why: start?.kind === 'launch' ? t.baseLaunch(money(pricing.base)) : start ? t.baseSteps(money(pricing.base)) : casablanca ? t.baseCasa : t.baseCity },
    { setting: t.min, value: money(now.min), why: start?.kind === 'steps' ? t.minStart : t.minWhy },
    { setting: t.max, value: money(now.max), why: t.maxWhy },
    { setting: t.last, value: t.lastValue, why: start ? t.lastStart : t.lastWhy },
    { setting: t.days, value: t.daysValue, why: (casablanca ? t.daysCasa : t.daysCity)(money(now.weekend)) },
    { setting: t.orphan, value: t.orphanValue, why: t.orphanWhy },
    { setting: t.stay, value: t.stayValue, why: t.stayWhy },
    { setting: t.occupancy, value: t.occupancyValue, why: t.occupancyWhy },
    { setting: t.far, value: t.farValue, why: t.farWhy },
    { setting: t.discount, value: t.discountValue, why: t.discountWhy },
  ];
  if (casablanca) rows.push({ setting: t.dates, value: t.datesValue, why: t.datesWhy });
  return rows;
}
