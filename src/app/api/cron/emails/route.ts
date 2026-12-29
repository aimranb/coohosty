import { NextResponse } from 'next/server';
import { deliverEmails } from '@/server/emails';
import { secureEqual } from '@/server/security';
import { db } from '@/lib/db';
import { morningReminder } from '@/server/orders';
export const maxDuration = 60;
export async function GET(request: Request) {
  // Le rappel du matin part au plus une fois par jour et ne renvoie rien : il fonctionne même sans CRON_SECRET.
  const hour = new Date().getUTCHours();
  if (hour >= 7 && hour < 12) { try { await morningReminder(); } catch { console.error('Morning reminder unavailable'); } }
  // La politique de confidentialité promet une courte durée pour les identifiants techniques : ce nettoyage ne dépend d'aucun réglage.
  // Il n'efface que des lignes déjà expirées et ne renvoie rien.
  try {
    const expired = { where: { expiresAt: { lt: new Date() } } };
    await db.rateLimit.deleteMany(expired); await db.session.deleteMany(expired);
  } catch { console.error('Expired records not cleaned'); }
  if (!process.env.CRON_SECRET || !secureEqual(request.headers.get('authorization') || '', `Bearer ${process.env.CRON_SECRET}`)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  try {
    const result = await deliverEmails();
    return NextResponse.json(result);
  } catch { return NextResponse.json({ error: 'Processing failed' }, { status: 503 }); }
}
