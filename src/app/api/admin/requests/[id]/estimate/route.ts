import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { adminRoute, ApiError } from '@/server/admin-route';
import { readJson } from '@/server/security';
import { estimateActivity } from '@/lib/estimate-prefill';

const amount = z.number().finite().min(0).max(10_000_000);
const schema = z.object({
  low: amount, mid: amount, high: amount, keeps: z.number().finite().min(-10_000_000).max(10_000_000),
  commission: z.number().finite().min(0).max(50),
  source: z.enum(['pricelabs', 'comparables', 'market']), plan: z.enum(['COHOST', 'OPTIMIZE', 'AUDIT']),
});

// Enregistre l'estimation faite dans l'estimateur dans l'historique de la demande.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return adminRoute(request, async user => {
    const { id } = await params;
    let raw: unknown; try { raw = await readJson(request, 2000); } catch { throw new ApiError(400, 'Invalid input'); }
    const input = schema.safeParse(raw);
    if (!input.success) throw new ApiError(422, 'Invalid estimate');
    const existing = await db.auditRequest.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new ApiError(404, 'Not found');
    await db.activityLog.create({ data: { requestId: id, userId: user.id, action: estimateActivity(input.data) } });
    return NextResponse.json({ ok: true }, { status: 201 });
  }, true);
}
