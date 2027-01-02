import { withProgress } from '@/lib/listing-progress';
import { z } from 'zod';
import { originalProperty } from '@/lib/listing-follow-up';
import { NextResponse } from 'next/server';
import { AUDITS_PER_HOUR, dailyAuditLimit, rateLimit, READS_PER_HOUR } from '@/server/rate-limit';
import { readJson, requestIp, sameOrigin } from '@/server/security';
import { verifyTurnstile } from '@/server/turnstile';
import { deliverEmails } from '@/server/emails';
import { notifyAnalysis, notifyLead } from '@/server/orders';
import { SubmissionConflict } from '@/server/audit-service';
import { eligibleAudit, saveFollowUp, accessKey, saveAudit, storeListingAudit } from '@/server/listing-audit-service';
import { alertAiFailure } from '@/server/ai-alert';
import { aiEnabled } from '@/server/listing-audit-ai';
import { translateAudit } from '@/server/listing-audit-i18n';
import { evaluateListing, provisionalAudit } from '@/server/listing-evaluation';
import { areaFromName, casablancaAreas } from '@/config/casablanca-areas';
import { correctedPlace } from '@/config/casablanca-places';
import { readListing, resolveRoomUrl, type ListingSnapshot } from '@/server/listing-reader';
import { auditResult, listingAuditSchema, notListing, orderNumber, readableLink, splitComments, LISTING_AUDIT_PRICE, type ListingAuditData } from '@/lib/listing-audit';

export const runtime = 'nodejs';
export const maxDuration = 300;

// Les captures sont envoyées compressées par le navigateur : la limite de Vercel est de 4,5 Mo par requête.
const BODY_LIMIT = 4_300_000;

const areaName = (id: string) => casablancaAreas.find(area => area.id === id)?.name ?? '';

/** Calcule et enregistre la note provisoire. Un échec ici ne doit jamais faire perdre la demande. */
async function savedProvisional(id: string, data: ListingAuditData, snapshot: ListingSnapshot | null, unlocked: boolean) {
  try {
    const provisional = provisionalAudit(data, snapshot);
    if (!provisional) return { preview: null, teaser: null };
    const audit = await translateAudit(provisional, data.locale);
    await saveAudit(id, data, audit);
    return auditResult(audit, unlocked);
  } catch (error) {
    console.error('Provisional score unavailable', error instanceof Error ? error.name : 'Error');
    return { preview: null, teaser: null };
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    let raw: unknown;
    try { raw = await readJson(request, BODY_LIMIT); } catch { return NextResponse.json({ error: 'invalid' }, { status: 400 }); }
    const follow = z.object({ followUp: z.object({ id: z.string().max(40), key: z.string().length(32) }).optional() }).safeParse(raw);
    if (!follow.success) return NextResponse.json({ error: 'invalid' }, { status: 400 });
    const ref = follow.data.followUp;
    const parent = ref ? await eligibleAudit(ref.id, ref.key) : null;
    if (ref && !parent) return NextResponse.json({ error: 'followUp' }, { status: 409 });
    const parsed = listingAuditSchema.safeParse(parent ? { ...(raw as object), ...originalProperty(parent.audit), fullName: parent.fullName, phone: parent.phone, consent: true } : raw);
    if (!parsed.success) return NextResponse.json({ error: 'validation', fields: Object.fromEntries(parsed.error.issues.map(issue => [String(issue.path[0]), issue.message])) }, { status: 422 });
    let data = parsed.data;
    // Une page de recherche Airbnb n'est pas une annonce. Un ancien suivi garde son lien d'origine.
    if (!parent && notListing(data.listingUrl)) return NextResponse.json({ error: 'validation', fields: { listingUrl: 'notListing' } }, { status: 422 });
    // Lien Airbnb : le site lit la page publique de l'annonce. Si la lecture échoue et qu'il manque le titre ou les
    // captures, on les demande au propriétaire (avant la vérification anti-robot, pour qu'il puisse renvoyer le formulaire).
    let snapshot: ListingSnapshot | null = null;
    if (readableLink(data.listingUrl) && await rateLimit(`listing-read:${requestIp(request)}`, READS_PER_HOUR, 3600)) {
      const room = await resolveRoomUrl(data.listingUrl);
      if (room) { data = { ...data, listingUrl: room }; snapshot = await readListing(room); }
    }
    if (!snapshot && (data.images.length === 0 || data.title.length < 3)) {
      return NextResponse.json({ error: 'validation', read: 'failed', fields: { ...(data.title.length < 3 ? { title: 'required' } : {}), ...(data.images.length === 0 ? { images: 'readFailed' } : {}) } }, { status: 422 });
    }
    if (snapshot) data = { ...data, title: data.title || snapshot.title.slice(0, 200), description: data.description || snapshot.description.slice(0, 8000), rating: data.rating ?? snapshot.rating, reviews: data.reviews ?? snapshot.reviews };
    // Quartier écrit loin de la position publiée par Airbnb : la position décide, sinon le prix et le revenu sont faux.
    // Un suivi garde le quartier du premier rapport, pour comparer les deux dates avec les mêmes repères.
    if (snapshot && !parent && data.city === 'Casablanca') {
      const place = correctedPlace(data.areaOther || areaName(data.areaId), snapshot.position);
      if (place) data = { ...data, areaId: areaFromName(place.name)?.id ?? '', areaOther: place.name };
    }
    // Les limites passent avant l'appel à Claude : chaque audit coûte des crédits. Sur un réseau mobile, beaucoup de
    // visiteurs partagent la même adresse : la limite par connexion reste large, celle du jour protège le budget.
    if (!await rateLimit(`listing-audit:${requestIp(request)}`, AUDITS_PER_HOUR, 3600)) return NextResponse.json({ error: 'rate' }, { status: 429, headers: { 'Retry-After': '3600' } });
    if (!await verifyTurnstile(data.turnstileToken)) return NextResponse.json({ error: 'verification' }, { status: 400 });
    if (parent) {
      if (!aiEnabled()) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
      return await withProgress(request, async notify => {
        const audit = await translateAudit(await evaluateListing(data, snapshot, notify), data.locale);
        if (audit.score === null) return NextResponse.json({ error: 'unavailable' }, { status: 503 });
        if (!await saveFollowUp(parent, audit)) return NextResponse.json({ error: 'followUp' }, { status: 409 });
        return NextResponse.json({ ok: true });
      });
    }
    if (!await rateLimit('listing-audit-day', dailyAuditLimit(), 86400)) return NextResponse.json({ error: 'daily' }, { status: 429, headers: { 'Retry-After': '86400' } });
    const { request: saved, created } = await storeListingAudit(data);
    const order = { id: saved.id, key: accessKey(saved.id), number: orderNumber(saved.id), amount: LISTING_AUDIT_PRICE };
    const unlocked = Boolean(saved.phone);
    const previous = splitComments(saved.comments).audit;
    if (previous && !previous.provisional) return NextResponse.json({ ok: true, order, unlocked, ...auditResult(previous, unlocked) }, { status: 200 });
    if (created && unlocked) { await notifyLead(saved.id); try { await deliverEmails(saved.id); } catch { console.error('Listing audit notification remains in the email outbox'); } }
    if (!aiEnabled()) await alertAiFailure('missing key');
    if (!aiEnabled()) return NextResponse.json({ ok: true, order, unlocked, ...await savedProvisional(saved.id, data, snapshot, unlocked), manual: true }, { status: 201 });
    return await withProgress(request, async notify => {
      try {
        const audit = await translateAudit(await evaluateListing(data, snapshot, notify), data.locale);
        await saveAudit(saved.id, data, audit);
        if (!unlocked) await notifyAnalysis(saved.id, audit);
        return NextResponse.json({ ok: true, order, unlocked, ...auditResult(audit, unlocked) }, { status: 201 });
      } catch (error) {
        // La demande reste enregistrée : l'audit sera terminé à la main, avec une note provisoire si le site a pu lire l'annonce.
        const reason = error instanceof Error ? error.message : 'Error';
        console.error('Listing audit generation failed', reason);
        await alertAiFailure(reason);
        return NextResponse.json({ ok: true, order, unlocked, ...await savedProvisional(saved.id, data, snapshot, unlocked), manual: true }, { status: 201 });
      }
    }, order);
  } catch (error) {
    if (error instanceof SubmissionConflict) return NextResponse.json({ error: 'conflict' }, { status: 409 });
    console.error('Listing audit unavailable', error instanceof Error ? error.name : 'Error');
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
