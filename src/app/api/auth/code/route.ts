import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createSession } from '@/server/auth';
import { redeemLoginCode } from '@/server/login-code';
import { rateLimit } from '@/server/rate-limit';
import { readJson, requestIp, sameOrigin } from '@/server/security';

const schema = z.object({ code: z.string().max(20).transform(value => value.replace(/\D/g, '')).pipe(z.string().length(8)) });

/** Connexion d'un téléphone avec le code affiché sur un appareil déjà connecté. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  try {
    // Par connexion, puis pour tout le site : 8 chiffres valables 5 minutes ne peuvent pas être devinés.
    if (!await rateLimit(`login-code-ip:${requestIp(request)}`, 10, 900) || !await rateLimit('login-code', 200, 900)) return NextResponse.json({ error: 'Too many attempts. Try again later.' }, { status: 429 });
    const input = schema.safeParse(await readJson(request, 200));
    const userId = input.success ? await redeemLoginCode(input.data.code) : null;
    if (!userId) return NextResponse.json({ error: 'Invalid or expired code.' }, { status: 401 });
    await createSession(userId, true);
    return NextResponse.json({ ok: true });
  } catch (error) { console.error('Admin code sign-in unavailable', error instanceof Error ? error.name : 'Error'); return NextResponse.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503 }); }
}
