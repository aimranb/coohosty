import { after, NextResponse } from 'next/server';
import { z } from 'zod';
import { auditPreview, contactSchema } from '@/lib/listing-audit';
import { deliverEmails } from '@/server/emails';
import { saveContact } from '@/server/listing-audit-service';
import { notifyLead } from '@/server/orders';
import { rateLimit } from '@/server/rate-limit';
import { readJson, requestIp, sameOrigin } from '@/server/security';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** Coordonnées laissées une fois l'analyse prête : affiche la note et la première correction, et prévient COOHOSTY sur son téléphone et par e-mail. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    const raw = await readJson(request).catch(() => null);
    const order = z.object({ id: z.string().max(40), key: z.string().length(32) }).safeParse(raw);
    if (!order.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
    const contact = contactSchema.safeParse(raw);
    if (!contact.success) return NextResponse.json({ error: 'validation', fields: Object.fromEntries(contact.error.issues.map(issue => [String(issue.path[0]), issue.message])) }, { status: 422 });
    if (!await rateLimit(`listing-contact:${requestIp(request)}`, 60, 3600)) return NextResponse.json({ error: 'rate' }, { status: 429 });
    const { id, key } = order.data;
    const saved = await saveContact(id, key, contact.data);
    if (!saved) return NextResponse.json({ error: 'invalid' }, { status: 404 });
    if (saved.created) after(async () => { await notifyLead(id); try { await deliverEmails(id); } catch { console.error('Listing audit notification remains in the email outbox'); } });
    return NextResponse.json({ ok: true, preview: saved.audit ? auditPreview(saved.audit) : null });
  } catch (error) {
    console.error('Listing contact unavailable', error instanceof Error ? error.name : 'Error');
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
