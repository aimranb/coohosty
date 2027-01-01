import 'server-only';
import { site } from '@/config/site';
import { db } from '@/lib/db';
import { isComplete, isPaid, LISTING_AUDIT_PRICE, LISTING_AUDIT_SOURCE, orderNumber, splitComments } from '@/lib/listing-audit';
import { daysLeft, orderMessage, orderState, paidAt, reminderDue, reminderMessage, type OrderRow } from '@/lib/orders';
import { accessKey, validKey } from './listing-audit-service';
import { sendPush } from './push';
import { rateLimit } from './rate-limit';

const oneLine = (value: string, max = 40) => { const text = value.replace(/\s+/g, ' ').trim(); return text.length > max ? `${text.slice(0, max - 1)}…` : text; };

/** Suivi des commandes. Tant que la table n'existe pas (migration en attente), la liste s'affiche sans lui. */
async function orderRows() {
  try { return new Map((await db.listingOrder.findMany()).map(row => [row.requestId, row as OrderRow])); }
  catch { console.error('Order tracking table unavailable'); return null; }
}

export async function listOrders(now = new Date()) {
  const [requests, rows] = await Promise.all([
    db.auditRequest.findMany({
      where: { source: LISTING_AUDIT_SOURCE, NOT: { phone: '' } }, orderBy: { createdAt: 'desc' }, take: 300,
      select: { id: true, fullName: true, phone: true, status: true, locale: true, createdAt: true, consentAt: true, comments: true, activities: { select: { action: true, createdAt: true } } },
    }), orderRows(),
  ]);
  const orders = requests.map(({ comments, ...request }) => {
    const { audit } = splitComments(comments), order = rows?.get(request.id) ?? null;
    const state = orderState({ status: request.status, activities: request.activities, order, audit }, now);
    const number = orderNumber(request.id), link = `${site.url}/${request.locale}/audit-annonce/${request.id}?k=${accessKey(request.id)}`;
    const score = audit?.score ?? null;
    const text = { name: request.fullName, number, link, score, complete: isComplete(audit), refused: Boolean(order?.refusedAt) };
    const reminder = reminderDue(state, request.activities, request.consentAt ?? request.createdAt, now);
    return {
      reminder, reminderText: reminder ? reminderMessage(reminder, request.locale, { name: request.fullName, link, score, fix: audit?.fixes?.[0]?.label ?? '' }) : '',
      watch: isPaid(request.activities) ? audit?.watch ?? null : null,
      id: request.id, name: request.fullName, phone: request.phone, number, link, state, score, refused: Boolean(order?.refusedAt) && state === 'waiting',
      title: audit?.listing.title ?? '', url: audit?.listing.url ?? '', place: [audit?.listing.areaName, audit?.listing.city].filter(Boolean).join(', '),
      since: (state === 'check' && order?.declaredAt) || (state === 'todo' && paidAt(request.activities)) || request.consentAt || request.createdAt,
      daysLeft: state === 'todo' ? daysLeft(request.activities, now) : null, ready: isComplete(audit),
      message: orderMessage(state, request.locale, text), doneMessage: orderMessage('done', request.locale, text),
    };
  });
  return { orders, tracking: rows !== null };
}
export type OrderCardData = Awaited<ReturnType<typeof listOrders>>['orders'][number];

/** Prévient les téléphones de l'équipe. Le numéro du client reste dans l'administration, pas sur l'écran verrouillé. */
export async function notifyLead(id: string) {
  try {
    const request = await db.auditRequest.findUnique({ where: { id }, select: { fullName: true, phone: true, source: true, comments: true } });
    if (!request || (request.source === LISTING_AUDIT_SOURCE && !request.phone)) return;
    const name = oneLine(request.fullName);
    if (request.source !== LISTING_AUDIT_SOURCE) { await sendPush({ title: `Nouvelle demande : ${name}`, body: 'Formulaire du site. Touchez pour la lire.', url: `/admin/requests/${id}`, tag: `lead-${id}` }); return; }
    const { audit } = splitComments(request.comments);
    const place = [audit?.listing.areaName, audit?.listing.city].filter(Boolean).join(', ');
    await sendPush({ title: `Nouveau client : ${name}`, body: `${[audit?.score === null || !audit ? '' : `Note ${audit.score}/100`, place].filter(Boolean).join(' · ')}${audit ? '. ' : ''}Écrivez-lui sur WhatsApp.`, url: `/admin/commandes#${id}`, tag: `lead-${id}` });
  } catch (error) { console.error('Lead notification unavailable', error instanceof Error ? error.name : 'Error'); }
}

/**
 * Quelqu'un vient de voir sa note, sans laisser de numéro. Même étiquette que « Nouveau client » : s'il laisse son numéro ensuite,
 * la notification est remplacée au lieu de s'ajouter. 30 alertes par jour au plus, pour qu'une publicité ne fasse pas sonner le téléphone sans arrêt.
 */
export async function notifyAnalysis(id: string, audit: { score: number | null; listing: { type: string; areaName: string | null; city: string } } | null) {
  try {
    if (!audit || !await rateLimit('analysis-alert', 30, 86400)) return;
    const { listing, score } = audit;
    await sendPush({ title: 'Quelqu’un teste son annonce', body: `${[listing.type, listing.areaName || listing.city, score === null ? '' : `note ${score}/100`].filter(Boolean).join(' · ')}. Pas encore de numéro.`, url: '/admin/commandes', tag: `lead-${id}` });
  } catch (error) { console.error('Analysis notification unavailable', error instanceof Error ? error.name : 'Error'); }
}

/** « J'ai fait le virement » : le client le dit, l'équipe vérifie dans sa banque. Rien n'est débloqué ici. */
export async function declarePayment(id: string, key: string) {
  if (id.length > 40 || !validKey(id, key)) return null;
  const request = await db.auditRequest.findUnique({ where: { id }, select: { source: true, phone: true, fullName: true, activities: { select: { action: true } } } });
  if (!request || request.source !== LISTING_AUDIT_SOURCE || !request.phone) return null;
  if (isPaid(request.activities)) return { created: false };
  // Deux appuis en même temps : la ligne est créée une seule fois et un seul appel prévient l'équipe.
  await db.listingOrder.createMany({ data: [{ requestId: id }], skipDuplicates: true });
  const updated = await db.listingOrder.updateMany({ where: { requestId: id, declaredAt: null }, data: { declaredAt: new Date(), refusedAt: null, archivedAt: null } });
  return { created: updated.count === 1, name: oneLine(request.fullName) };
}
export const notifyPayment = (id: string, name: string) => sendPush({ title: `Virement à vérifier : ${name}`, body: `${orderNumber(id)} · ${LISTING_AUDIT_PRICE} MAD. Regardez votre banque, puis confirmez.`, url: `/admin/commandes#${id}`, tag: `payment-${id}` });

/** Notes demandées et numéros laissés depuis 24 h. Null si la base ne répond pas : le rappel part quand même. */
async function lastDay(now: Date) {
  const where = { source: LISTING_AUDIT_SOURCE, createdAt: { gte: new Date(now.getTime() - 86400000) } };
  try { const [tests, leads] = await Promise.all([db.auditRequest.count({ where }), db.auditRequest.count({ where: { ...where, NOT: { phone: '' } } })]); return { tests, leads }; }
  catch { return null; }
}

/** Rappel du matin, une fois par jour au plus : ce qu'il reste à faire, puis le résultat des dernières 24 heures. */
export async function morningReminder(now = new Date()) {
  const { orders } = await listOrders(now);
  const count = (test: (order: (typeof orders)[number]) => boolean) => orders.filter(test).length;
  const check = count(order => order.state === 'check'), late = count(order => order.state === 'todo' && (order.daysLeft ?? 9) <= 2), follow = count(order => order.state === 'followup');
  const fresh = count(order => order.state === 'new'), remind = count(order => order.reminder !== null), alerts = count(order => Boolean(order.watch?.alert));
  const parts = [check && `${check} virement${check > 1 ? 's' : ''} à vérifier`, late && `${late} commande${late > 1 ? 's' : ''} à finir vite`, follow && `${follow} suivi${follow > 1 ? 's' : ''} à 30 jours`,
    fresh && `${fresh} client${fresh > 1 ? 's' : ''} à contacter`, remind && `${remind} relance${remind > 1 ? 's' : ''}`, alerts && `${alerts} annonce${alerts > 1 ? 's' : ''} à surveiller`].filter(Boolean);
  const day = await lastDay(now);
  const result = day?.tests ? `Hier : ${day.tests} note${day.tests > 1 ? 's' : ''} demandée${day.tests > 1 ? 's' : ''}, ${day.leads || 'aucun'} numéro${day.leads > 1 ? 's' : ''}.` : '';
  if ((!parts.length && !result) || !await rateLimit('orders-morning-reminder', 1, 86400)) return 0;
  return sendPush({ title: parts.length ? 'À faire aujourd’hui' : 'Coohosty Score', body: [parts.length ? `${parts.join(', ')}.` : '', result].filter(Boolean).join(' '), url: '/admin/commandes', tag: 'morning' });
}

/** Tout ce qui peut être supprimé : les notes sans numéro aussi, qui n'apparaissent pas dans les commandes. */
export async function listRemovable() {
  const requests = await db.auditRequest.findMany({
    where: { source: LISTING_AUDIT_SOURCE }, orderBy: { createdAt: 'desc' }, take: 300,
    select: { id: true, fullName: true, phone: true, createdAt: true, comments: true, activities: { select: { action: true } }, order: { select: { archivedAt: true, declaredAt: true } } },
  });
  return requests.map(({ comments, ...request }) => ({
    id: request.id, number: orderNumber(request.id), name: request.phone ? request.fullName : '', createdAt: request.createdAt,
    title: splitComments(comments).audit?.listing.title ?? '', locked: isLocked(request),
  }));
}
export type RemovableOrder = Awaited<ReturnType<typeof listRemovable>>[number];
/** Une commande payée, ou un virement à vérifier, doit d'abord être classée : on ne l'efface pas par erreur. */
const isLocked = (request: { activities: { action: string }[]; order: { archivedAt: Date | null; declaredAt: Date | null } | null }) =>
  !request.order?.archivedAt && (isPaid(request.activities) || Boolean(request.order?.declaredAt));

/** Suppression définitive : la demande, son rapport, son historique et son suivi. */
export async function deleteOrders(ids: string[]) {
  return db.$transaction(async tx => {
    const found = await tx.auditRequest.findMany({ where: { id: { in: ids }, source: LISTING_AUDIT_SOURCE }, select: { id: true, activities: { select: { action: true } }, order: { select: { archivedAt: true, declaredAt: true } } } });
    const free = found.filter(request => !isLocked(request)).map(request => request.id);
    const { count } = await tx.auditRequest.deleteMany({ where: { id: { in: free }, source: LISTING_AUDIT_SOURCE } });
    return { deleted: count, kept: found.length - free.length };
  });
}
