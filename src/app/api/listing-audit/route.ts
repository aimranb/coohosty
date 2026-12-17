import { NextResponse } from 'next/server';
import { rateLimit } from '@/server/rate-limit';
import { readJson, requestIp, sameOrigin } from '@/server/security';
import { verifyTurnstile } from '@/server/turnstile';
import { deliverEmails } from '@/server/emails';
import { SubmissionConflict } from '@/server/audit-service';
import { accessKey, saveAudit, storeListingAudit } from '@/server/listing-audit-service';
import { aiEnabled, auditModel, generateAudit } from '@/server/listing-audit-ai';
import { auditPreview, buildAudit, listingAuditSchema, orderNumber, splitComments, LISTING_AUDIT_PRICE } from '@/lib/listing-audit';

export const runtime = 'nodejs';
export const maxDuration = 300;

// Les captures sont envoyées compressées par le navigateur : la limite de Vercel est de 4,5 Mo par requête.
const BODY_LIMIT = 4_300_000;

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    let raw: unknown;
    try { raw = await readJson(request, BODY_LIMIT); } catch { return NextResponse.json({ error: 'invalid' }, { status: 400 }); }
    const parsed = listingAuditSchema.safeParse(raw);
    if (!parsed.success) return NextResponse.json({ error: 'validation', fields: Object.fromEntries(parsed.error.issues.map(issue => [String(issue.path[0]), issue.message])) }, { status: 422 });
    const data = parsed.data;
    // La limite passe avant l'appel à Claude : chaque audit coûte des crédits.
    if (!await rateLimit(`listing-audit:${requestIp(request)}`, 3, 3600)) return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': '3600' } });
    if (!await verifyTurnstile(data.turnstileToken)) return NextResponse.json({ error: 'verification' }, { status: 400 });
    const { request: saved, created } = await storeListingAudit(data);
    const order = { id: saved.id, key: accessKey(saved.id), number: orderNumber(saved.id), amount: LISTING_AUDIT_PRICE };
    const previous = splitComments(saved.comments).audit;
    if (previous) return NextResponse.json({ ok: true, order, preview: auditPreview(previous) }, { status: 200 });
    if (created) { try { await deliverEmails(saved.id); } catch { console.error('Listing audit notification remains in the email outbox'); } }
    if (!aiEnabled()) return NextResponse.json({ ok: true, order, preview: null, manual: true }, { status: 201 });
    try {
      const audit = buildAudit(data, await generateAudit(data), auditModel());
      await saveAudit(saved.id, data, audit);
      return NextResponse.json({ ok: true, order, preview: auditPreview(audit) }, { status: 201 });
    } catch (error) {
      // La demande reste enregistrée : l'audit sera fait à la main depuis l'admin.
      console.error('Listing audit generation failed', error instanceof Error ? error.message : 'Error');
      return NextResponse.json({ ok: true, order, preview: null, manual: true }, { status: 201 });
    }
  } catch (error) {
    if (error instanceof SubmissionConflict) return NextResponse.json({ error: 'conflict' }, { status: 409 });
    console.error('Listing audit unavailable', error instanceof Error ? error.name : 'Error');
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
