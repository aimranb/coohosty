import { NextResponse } from 'next/server';
import { z } from 'zod';
import { casablancaAreas } from '@/config/casablanca-areas';
import { marketContext } from '@/lib/listing-audit';
import { adminRoute, ApiError } from '@/server/admin-route';
import { airroiEstimate } from '@/server/airroi';
import { rateLimit } from '@/server/rate-limit';
import { readJson } from '@/server/security';

const schema = z.object({ areaId: z.string().refine(id => casablancaAreas.some(area => area.id === id)), bedrooms: z.number().int().min(0).max(4) });

/** Test de connexion : les chiffres AirROI d'un secteur à côté de ceux de l'outil. Rien n'est changé dans les audits. */
export async function POST(request: Request) {
  return adminRoute(request, async () => {
    const input = schema.safeParse(await readJson(request, 1000).catch(() => null));
    if (!input.success) throw new ApiError(422, 'Invalid area');
    // Chaque appel est payant : 30 essais par jour au plus.
    if (!await rateLimit('airroi-test', 30, 86400)) return NextResponse.json({ ok: false, reason: 'limit' });
    const { areaId, bedrooms } = input.data, area = casablancaAreas.find(item => item.id === areaId)!;
    const market = marketContext({ city: 'Casablanca', cityOther: '', areaId, bedrooms, type: 'apartment' });
    const result = await airroiEstimate(areaId === 'casablanca' ? 'Centre' : area.name.replace(/\s*[(,].*$/, ''), bedrooms);
    return NextResponse.json({ ...result, tool: { night: market.comparison ? { low: market.comparison.low, median: market.comparison.base, high: market.comparison.high } : null, occupancy: market.rates?.typical ?? null, month: market.scenarios ? { low: Math.round(market.scenarios.low), median: Math.round(market.scenarios.mid) } : null } });
  }, true);
}
