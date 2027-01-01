import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { isPaid, LISTING_AUDIT_SOURCE } from '@/lib/listing-audit';
import { REMINDER_ACTION } from '@/lib/orders';
import { adminRoute, ApiError } from '@/server/admin-route';
import { readJson } from '@/server/security';

const schema = z.object({ action: z.enum(['contacted', 'reminded', 'refused', 'done', 'reopen', 'followup', 'archive', 'restore']) });
const labels = { refused: 'Virement non reçu', followup: 'Suivi à 30 jours proposé', archive: 'Commande classée', restore: 'Commande remise dans la liste' };

/** Une étape de la commande. Le paiement reçu garde sa propre route : il débloque le rapport. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(request, async user => {
    const { id } = await params;
    const input = schema.safeParse(await readJson(request, 1000).catch(() => null));
    if (!input.success) throw new ApiError(422, 'Invalid action');
    const { action } = input.data;
    const existing = await db.auditRequest.findUnique({ where: { id }, select: { source: true, status: true, activities: { select: { action: true } } } });
    if (!existing) throw new ApiError(404, 'Not found');
    if (existing.source !== LISTING_AUDIT_SOURCE) throw new ApiError(422, 'Not a listing audit');
    const paid = isPaid(existing.activities);
    if ((action === 'done' || action === 'followup' || action === 'reopen') && !paid) throw new ApiError(409, 'Not paid');
    if ((action === 'refused' || action === 'reminded') && paid) throw new ApiError(409, 'Already paid');
    const log = (text: string) => db.activityLog.create({ data: { requestId: id, userId: user.id, action: text } });
    const status = (next: 'IN_PROGRESS' | 'AUDIT_SENT') => existing.status === next ? [] : [db.auditRequest.update({ where: { id }, data: { status: next } }), log(`${existing.status} → ${next}`)];
    const track = (data: { declaredAt?: null; refusedAt?: Date; followUpAskedAt?: Date; archivedAt?: Date | null }) => db.listingOrder.upsert({ where: { requestId: id }, create: { requestId: id, ...data }, update: data });
    const now = new Date();
    if (action === 'contacted') { if (existing.status === 'NEW') await db.$transaction(status('IN_PROGRESS')); }
    else if (action === 'reminded') await log(REMINDER_ACTION);
    else if (action === 'done') await db.$transaction(status('AUDIT_SENT'));
    else if (action === 'reopen') await db.$transaction(status('IN_PROGRESS'));
    else if (action === 'refused') await db.$transaction([track({ declaredAt: null, refusedAt: now }), ...status('IN_PROGRESS'), log(labels.refused)]);
    else if (action === 'followup') await db.$transaction([track({ followUpAskedAt: now }), log(labels.followup)]);
    else await db.$transaction([track({ archivedAt: action === 'archive' ? now : null }), log(labels[action])]);
    return NextResponse.json({ ok: true });
  }, true);
}
