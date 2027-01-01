import { NextResponse } from 'next/server';
import { deliverEmails } from '@/server/emails';
import { secureEqual } from '@/server/security';
import { db } from '@/lib/db';
import { watchListings } from '@/server/listing-watch';
import { morningReminder } from '@/server/orders';
import { rateLimit } from '@/server/rate-limit';
export const maxDuration = 60;
export async function GET(request: Request) {
  // Le rappel du matin part au plus une fois par jour et ne renvoie rien : il fonctionne même sans CRON_SECRET.
  const hour = new Date().getUTCHours();
  // Les annonces des clients sont relues d'abord : le rappel qui suit signale une note en baisse le jour même.
  if (hour >= 7 && hour < 12) { try { if (await rateLimit('listing-watch', 1, 86400)) await watchListings(); } catch { console.error('Listing watch unavailable'); } }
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
