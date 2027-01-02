import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auditResult } from '@/lib/listing-audit';
import { findResult } from '@/server/listing-audit-service';
import { rateLimit } from '@/server/rate-limit';
import { readJson, requestIp, sameOrigin } from '@/server/security';

export const runtime = 'nodejs';

/** Résultat d'une analyse déjà lancée : le téléphone s'est mis en veille ou la connexion a coupé. Aucun appel à Claude. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    const order = z.object({ id: z.string().max(40), key: z.string().length(32) }).safeParse(await readJson(request).catch(() => null));
    if (!order.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
    if (!await rateLimit(`listing-result:${requestIp(request)}`, 400, 3600)) return NextResponse.json({ error: 'rate' }, { status: 429 });
    const found = await findResult(order.data.id, order.data.key);
    if (!found) return NextResponse.json({ error: 'invalid' }, { status: 404 });
    return NextResponse.json({ state: found.state, unlocked: found.unlocked, ...(found.audit ? auditResult(found.audit, found.unlocked) : { preview: null, teaser: null }) });
  } catch (error) {
    console.error('Listing result unavailable', error instanceof Error ? error.name : 'Error');
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
