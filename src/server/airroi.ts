import 'server-only';
import { z } from 'zod';

/**
 * AirROI, estimation d'un logement par secteur et par taille. On ne garde que des fourchettes et un nombre d'annonces :
 * leurs conditions interdisent de montrer les données d'une annonce précise et limitent la conservation à 30 jours.
 * Clé facultative : sans elle, ou en cas de panne, l'outil garde ses repères vérifiés à la main.
 */
const range = z.object({ avg: z.number().finite().nonnegative(), p25: z.number().finite().nonnegative(), p50: z.number().finite().nonnegative(), p75: z.number().finite().nonnegative() });
const answer = z.object({
  currency: z.string(),
  percentiles: z.object({ revenue: range, average_daily_rate: range, occupancy: range }),
  comparable_listings: z.array(z.unknown()),
});
export type AirroiEstimate = {
  count: number;
  night: { low: number; median: number; high: number };
  occupancy: { low: number; median: number; high: number };
  month: { low: number; median: number; high: number; average: number };
};
export type AirroiResult = { ok: true; estimate: AirroiEstimate } | { ok: false; reason: 'no-key' | 'refused' | 'few' | 'unreadable' | 'offline' };

export const airroiConfigured = () => Boolean(process.env.AIRROI_API_KEY?.trim());

export function parseAirroi(raw: unknown): AirroiResult {
  const parsed = answer.safeParse(raw);
  // Seulement des dirhams : un montant en dollars recopié tel quel fausserait tout le rapport.
  if (!parsed.success || parsed.data.currency.toUpperCase() !== 'MAD') return { ok: false, reason: 'unreadable' };
  const { percentiles: { revenue, average_daily_rate: rate, occupancy }, comparable_listings: homes } = parsed.data;
  if ([revenue, rate, occupancy].some(item => item.p25 > item.p50 || item.p50 > item.p75) || occupancy.p75 > 1) return { ok: false, reason: 'unreadable' };
  if (homes.length < 10) return { ok: false, reason: 'few' };
  const pick = (item: z.infer<typeof range>, change: (value: number) => number) => ({ low: change(item.p25), median: change(item.p50), high: change(item.p75) });
  const month = (value: number) => Math.round(value / 12);
  return { ok: true, estimate: { count: homes.length, night: pick(rate, Math.round), occupancy: pick(occupancy, value => Math.round(value * 100)), month: { ...pick(revenue, month), average: month(revenue.avg) } } };
}

/** Un appel payant (0,10 à 0,20 $). La réponse est gardée 25 jours : le même secteur et la même taille ne sont pas payés deux fois. */
export async function airroiEstimate(area: string, bedrooms: number): Promise<AirroiResult> {
  const key = process.env.AIRROI_API_KEY?.trim();
  if (!key) return { ok: false, reason: 'no-key' };
  const url = new URL('https://api.airroi.com/calculator/estimate');
  url.search = new URLSearchParams({ address: `${area}, Casablanca, Morocco`, radius: '1', room_type: 'entire_home', bedrooms: String(bedrooms), baths: String(Math.max(1, bedrooms - 1)), guests: String(Math.max(2, bedrooms * 2)), currency: 'native' }).toString();
  try {
    const response = await fetch(url, { headers: { 'X-API-KEY': key }, next: { revalidate: 25 * 86400 }, signal: AbortSignal.timeout(12000) });
    if (response.status === 403) return { ok: false, reason: 'refused' };
    if (!response.ok) return { ok: false, reason: 'offline' };
    return parseAirroi(await response.json());
  } catch { return { ok: false, reason: 'offline' }; }
}
