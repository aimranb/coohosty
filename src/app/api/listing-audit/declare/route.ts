import { after, NextResponse } from 'next/server';
import { z } from 'zod';
import { declarePayment, notifyPayment } from '@/server/orders';
import { rateLimit } from '@/server/rate-limit';
import { readJson, requestIp, sameOrigin } from '@/server/security';

export const runtime = 'nodejs';
export const maxDuration = 30;

/** Le client a appuyé sur « J'ai fait le virement » : la commande passe dans « Virements à vérifier ». */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    const order = z.object({ id: z.string().max(40), key: z.string().length(32) }).safeParse(await readJson(request, 1000).catch(() => null));
    if (!order.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
    if (!await rateLimit(`listing-declare:${requestIp(request)}`, 20, 3600)) return NextResponse.json({ error: 'rate' }, { status: 429 });
    const saved = await declarePayment(order.data.id, order.data.key);
    if (!saved) return NextResponse.json({ error: 'invalid' }, { status: 404 });
    if (saved.created && saved.name) { const { name } = saved; after(() => notifyPayment(order.data.id, name)); }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('Payment declaration unavailable', error instanceof Error ? error.name : 'Error');
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
