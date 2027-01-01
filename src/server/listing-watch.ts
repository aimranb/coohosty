import 'server-only';
import { db } from '@/lib/db';
import { AUDIT_MARKER, isComplete, LISTING_AUDIT_SOURCE, PAYMENT_PREFIX, readableLink, splitComments } from '@/lib/listing-audit';
import { compareListing, missedListing, WATCH_FOR, watchDue } from '@/lib/listing-watch';
import { paidAt } from '@/lib/orders';
import { readListing } from './listing-reader';

/** La tâche du matin dispose d'une minute, envoi des e-mails compris : peu d'annonces par jour, la plus ancienne d'abord. */
const PER_DAY = 4, TIME_LIMIT = 25_000;

/** Relit les annonces des clients qui ont payé. Une annonce illisible ou une panne ne bloque jamais les suivantes. */
export async function watchListings(now = new Date()) {
  const started = Date.now();
  const requests = await db.auditRequest.findMany({
    where: { source: LISTING_AUDIT_SOURCE, activities: { some: { action: { startsWith: PAYMENT_PREFIX }, createdAt: { gte: new Date(now.getTime() - WATCH_FOR) } } } },
    take: 200, select: { id: true, comments: true, activities: { select: { action: true, createdAt: true } }, order: { select: { archivedAt: true } } },
  });
  const due = requests.flatMap(request => {
    const { audit, text } = splitComments(request.comments);
    if (request.order?.archivedAt || !request.comments || !isComplete(audit) || !readableLink(audit.listing.url) || !watchDue(paidAt(request.activities), audit.watch, now)) return [];
    return [{ id: request.id, comments: request.comments, text, audit }];
  }).sort((a, b) => (Date.parse(a.audit.watch?.checkedAt ?? '') || 0) - (Date.parse(b.audit.watch?.checkedAt ?? '') || 0)).slice(0, PER_DAY);
  let checked = 0;
  for (const { id, comments, text, audit } of due) {
    if (Date.now() - started > TIME_LIMIT) break;
    try {
      const page = await readListing(audit.listing.url);
      // Après le deuxième test, c'est lui qui sert de point de départ.
      const watch = page ? compareListing(audit.followUp ?? audit, page, now) : missedListing(audit.watch, now);
      // Comparer l'ancienne valeur : un deuxième test enregistré au même moment n'est jamais écrasé.
      const saved = await db.auditRequest.updateMany({ where: { id, comments }, data: { comments: text + AUDIT_MARKER + JSON.stringify({ ...audit, watch }) } });
      checked += saved.count;
    } catch (error) { console.error('Listing watch skipped', error instanceof Error ? error.name : 'Error'); }
  }
  return checked;
}
