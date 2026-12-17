import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminRoute, ApiError } from '@/server/admin-route';
import { fetchRevenueBenchmark, revenueBenchmarkConfigured } from '@/server/revenue-benchmark';
import { readJson } from '@/server/security';
import { estimatorCities } from '@/lib/estimator';

const text = (max: number) => z.string().trim().min(1).max(max).refine(value => !/[\u0000-\u001f\u007f]/.test(value));
const schema = z.object({ city: z.enum(estimatorCities), address: text(300), bedrooms: z.number().int().min(0).max(10) });

export async function POST(request: Request) {
  return adminRoute(request, async () => {
    let body: unknown;
    try { body = await readJson(request, 4000); } catch { throw new ApiError(400, 'Invalid request'); }
    const parsed = schema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, 'Invalid request');
    if (!revenueBenchmarkConfigured()) return NextResponse.json({ configured: false, benchmark: null });
    const location = { address: parsed.data.address, city: parsed.data.city, bedrooms: String(parsed.data.bedrooms) };
    // Dirhams d'abord ; si PriceLabs ne les accepte pas, euros (convertis dans l'outil avec un taux modifiable).
    const benchmark = await fetchRevenueBenchmark(location, 'MAD') ?? await fetchRevenueBenchmark(location, 'EUR');
    return NextResponse.json({ configured: true, benchmark });
  }, true);
}
