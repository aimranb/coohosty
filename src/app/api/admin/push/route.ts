import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { adminRoute, ApiError } from '@/server/admin-route';
import { deviceLabel, deviceSchema, sendPush } from '@/server/push';
import { readJson } from '@/server/security';

const body = (request: Request) => readJson(request, 4000).catch(() => null);

/** Active les notifications sur ce téléphone, puis en envoie une pour vérifier. */
export async function POST(request: Request) {
  return adminRoute(request, async user => {
    const input = z.object({ subscription: deviceSchema, test: z.boolean().default(false) }).safeParse(await body(request));
    if (!input.success) throw new ApiError(422, 'Invalid device');
    const { endpoint, keys } = input.data.subscription;
    const label = deviceLabel(request.headers.get('user-agent') ?? '');
    const device = await db.pushDevice.upsert({ where: { endpoint }, create: { endpoint, ...keys, label, userId: user.id }, update: { ...keys, label, userId: user.id } });
    const sent = input.data.test ? await sendPush({ title: 'Notifications activées', body: 'Vous serez prévenu ici pour chaque nouveau client et chaque virement.', url: '/admin/commandes', tag: 'test' }, device.id) : 0;
    return NextResponse.json({ ok: true, id: device.id, sent });
  }, true);
}

/** Retire un téléphone : perdu, changé, ou notifications coupées. */
export async function DELETE(request: Request) {
  return adminRoute(request, async () => {
    const input = z.union([z.object({ id: z.string().max(40) }), z.object({ endpoint: z.string().max(1000) })]).safeParse(await body(request));
    if (!input.success) throw new ApiError(422, 'Invalid device');
    await db.pushDevice.deleteMany({ where: input.data });
    return NextResponse.json({ ok: true });
  }, true);
}
