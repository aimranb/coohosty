import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminRoute, ApiError } from '@/server/admin-route';
import { deleteOrders } from '@/server/orders';
import { readJson } from '@/server/security';

const schema = z.object({ ids: z.array(z.string().min(1).max(40)).min(1).max(300), confirm: z.literal('SUPPRIMER') });

/** Suppression définitive des commandes choisies. Les commandes payées non classées sont gardées. */
export async function POST(request: Request) {
  return adminRoute(request, async () => {
    const input = schema.safeParse(await readJson(request, 20_000).catch(() => null));
    if (!input.success) throw new ApiError(422, 'Invalid selection');
    return NextResponse.json(await deleteOrders([...new Set(input.data.ids)]));
  }, true);
}
