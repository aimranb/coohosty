import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { adminRoute, ApiError } from '@/server/admin-route';
import { isPaid, LISTING_AUDIT_PRICE, LISTING_AUDIT_SOURCE, PAYMENT_PREFIX } from '@/lib/listing-audit';

// « Paiement reçu » : débloque l'audit complet pour le propriétaire.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(request, async user => {
    const { id } = await params;
    const existing = await db.auditRequest.findUnique({ where: { id }, select: { source: true, status: true, activities: { select: { action: true } } } });
    if (!existing) throw new ApiError(404, 'Not found');
    if (existing.source !== LISTING_AUDIT_SOURCE) throw new ApiError(422, 'Not a listing audit');
    if (isPaid(existing.activities)) return NextResponse.json({ ok: true, already: true });
    await db.$transaction([
      db.activityLog.create({ data: { requestId: id, userId: user.id, action: `${PAYMENT_PREFIX} · ${LISTING_AUDIT_PRICE} MAD par virement` } }),
      ...(existing.status === 'NEW' ? [db.auditRequest.update({ where: { id }, data: { status: 'IN_PROGRESS' } })] : []),
    ]);
    return NextResponse.json({ ok: true }, { status: 201 });
  }, true);
}
