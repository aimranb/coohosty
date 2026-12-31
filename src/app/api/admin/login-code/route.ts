import { NextResponse } from 'next/server';
import { adminRoute } from '@/server/admin-route';
import { CODE_MINUTES, createLoginCode } from '@/server/login-code';

/** Donne un code court à un administrateur connecté, pour ouvrir l'application sur son téléphone. */
export async function POST(request: Request) {
  return adminRoute(request, async user => NextResponse.json({ code: await createLoginCode(user.id), minutes: CODE_MINUTES }, { headers: { 'Cache-Control': 'no-store' } }), true);
}
