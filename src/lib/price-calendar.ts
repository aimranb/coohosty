// Prix nuit par nuit et prix minimum selon les coûts : les deux choses qu'un outil comme PriceLabs calcule chaque jour.
// Tout se calcule sur la page, à partir des prix du rapport : aucun appel externe, aucun coût, rien d'envoyé au site.
import { datedPeriods, type DatedPeriod } from '@/config/casablanca-seasons';
import { airbnbFees } from '@/config/airbnb-fees';
import type { PersonalPricing, startPricing } from './listing-audit';
import { demandSignal } from './listing-signals';

const DAY = 86400000;
const round10 = (value: number) => Math.round(value / 10) * 10;
const ceil10 = (value: number) => Math.ceil(value / 10 - 1e-9) * 10;
/** Date du jour au Maroc, « 2027-01-31 ». */
export const moroccoDay = (now: Date) => now.toLocaleDateString('en-CA', { timeZone: 'Africa/Casablanca' });
const addDays = (day: string, count: number) => new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY).toISOString().slice(0, 10);

/** Baisse de dernière minute : les mêmes chiffres que les réglages PriceLabs du rapport (voir pricelabs.ts). */
export type LastMinute = { percent: number; days: number };
export function lastMinute(kind: 'low' | 'average' | 'high' | undefined, starting: boolean): LastMinute {
  // Un prix de départ déjà bas ne prend pas en plus la forte baisse.
  if (kind === 'low' && !starting) return { percent: 20, days: 14 };
  if (kind === 'high') return { percent: 5, days: 5 };
  return { percent: 15, days: 10 };
}
/** La baisse progressive en 3 marches au plus : peu de lignes à saisir à la main dans le calendrier. */
export function lastMinuteCut({ percent, days }: LastMinute, ahead: number) {
  if (ahead < 0 || ahead >= days) return 0;
  const blocks = percent >= 10 ? 3 : 1;
  return percent * (blocks - Math.floor(ahead * blocks / days)) / blocks;
}

export type PriceStage = { base: number; min: number; max: number; seasonal: boolean };
/**
 * Réglages de chaque étape : prix de lancement, paliers, puis prix conseillé. Les saisons ne comptent qu'au prix conseillé :
 * avant, le prix part du prix actuel, et une baisse de saison le ferait redescendre sous ce que l'hôte vend déjà.
 */
export function priceStages(pricing: PersonalPricing, start: ReturnType<typeof startPricing>, steps: number[] | null, current: number | null): PriceStage[] {
  const final: PriceStage = { base: pricing.base, min: pricing.min, max: pricing.max, seasonal: true };
  if (!start) return [final];
  if (start.kind === 'launch' || !steps?.length || current === null) return [{ base: start.base, min: start.min, max: start.max, seasonal: false }];
  return steps.map((base, index) => index === steps.length - 1 && base === pricing.base ? final
    : { base, min: Math.min(pricing.min, index ? steps[index - 1] : current), max: Math.min(pricing.max, round10(base * 1.25)), seasonal: false });
}

export type NightReason = 'soon' | 'season' | 'base' | DatedPeriod['id'];
export type PriceRow = { from: string; to: string; nights: number; price: number; reason: NightReason; cut: number; raise: number; minStay: number | null; approx: boolean; atMin: boolean };
/** Prix à mettre aujourd'hui sur les prochaines nuits libres, regroupées quand le prix et la raison sont les mêmes. */
export function priceCalendar({ stage, monthFactor, casablanca, areaId = '', bookedNights = null, today, days = 60 }: {
  stage: PriceStage; monthFactor: number[] | null; casablanca: boolean; areaId?: string; bookedNights?: number | null; today: string; days?: number;
}): PriceRow[] {
  const discount = lastMinute(demandSignal(bookedNights)?.kind, !stage.seasonal);
  const rows: PriceRow[] = [];
  for (let ahead = 0; ahead < days; ahead++) {
    const night = addDays(today, ahead), month = Number(night.slice(5, 7)) - 1;
    const period = datedPeriods.find(item => night >= item.from && night <= item.to && (!item.casablancaOnly || casablanca) && (!item.areas || item.areas.includes(areaId)));
    const cut = lastMinuteCut(discount, ahead), raise = period?.percent ?? 0;
    const factor = stage.seasonal && monthFactor ? monthFactor[month] : 1;
    // Une nuit encore libre dans quelques jours se vend avec la baisse, même pendant une fête : pas les deux à la fois.
    // Sans ajustement, le prix est celui du palier, au dirham près : le même partout dans le rapport.
    const change = factor * (cut ? 1 - cut / 100 : 1 + raise / 100), wanted = change === 1 ? stage.base : round10(stage.base * change);
    const price = Math.min(stage.max, Math.max(stage.min, wanted));
    const reason: NightReason = cut ? 'soon' : period?.id ?? (factor === 1 ? 'base' : 'season');
    const minStay = cut ? null : period?.minStay ?? null, last = rows.at(-1);
    if (last && last.price === price && last.reason === reason && last.cut === cut && last.minStay === minStay) { last.to = night; last.nights++; continue; }
    rows.push({ from: night, to: night, nights: 1, price, reason, cut, raise: cut ? 0 : raise, minStay, approx: !cut && Boolean(period?.approx), atMin: wanted < stage.min });
  }
  return rows;
}

export type Costs = { cleaning: number; stay: number; fixed: number; nights: number };
/**
 * Prix sous lequel la nuit perd de l'argent, frais de plateforme compris. « empty » ne couvre que le ménage : c'est la limite pour
 * vendre une nuit qui resterait vide. « full » couvre aussi les charges du mois. « needed » : nuits à louer au prix de base pour tout payer.
 */
export function costFloor({ cleaning, stay, fixed, nights }: Costs, base: number) {
  if (![cleaning, stay, fixed, nights].every(Number.isFinite) || cleaning < 0 || fixed < 0 || stay < 1 || nights < 1 || nights > 31) return null;
  const keep = 1 - airbnbFees.single / 100, perNight = cleaning / stay, margin = base * keep - perNight;
  return {
    empty: ceil10(perNight / keep), full: ceil10((perNight + fixed / nights) / keep),
    needed: margin <= 0 ? null : Math.ceil(fixed / margin - 1e-9),
  };
}
export function costVerdict(floor: NonNullable<ReturnType<typeof costFloor>>, prices: { base: number; min: number }) {
  if (floor.full <= prices.min) return 'covered' as const;
  if (floor.full <= prices.base) return 'raise' as const;
  return floor.needed !== null && floor.needed <= 30 ? 'nights' as const : 'loss' as const;
}
