import { NextResponse } from 'next/server';
import { z } from 'zod';
import { auditResult, quickAnswersSchema } from '@/lib/listing-audit';
import { saveQuickAnswers } from '@/server/listing-audit-service';
import { rateLimit } from '@/server/rate-limit';
import { readJson, requestIp, sameOrigin } from '@/server/security';

export const runtime = 'nodejs';

/** Réponses rapides pendant l'analyse ou après la note : la note est recalculée par le site, sans appel à Claude. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    const raw = await readJson(request).catch(() => null);
    const order = z.object({ id: z.string().max(40), key: z.string().length(32) }).safeParse(raw);
    const answers = quickAnswersSchema.safeParse(raw);
    if (!order.success || !answers.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
    if (!await rateLimit(`listing-complete:${requestIp(request)}`, 60, 3600)) return NextResponse.json({ error: 'rate' }, { status: 429 });
    const saved = await saveQuickAnswers(order.data.id, order.data.key, answers.data);
    if (!saved) return NextResponse.json({ error: 'invalid' }, { status: 409 });
    return NextResponse.json({ ok: true, ...auditResult(saved.audit, saved.unlocked) });
  } catch (error) {
    console.error('Listing answers unavailable', error instanceof Error ? error.name : 'Error');
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
