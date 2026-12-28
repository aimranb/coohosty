import 'server-only';
import type { Locale } from '@/config/site';
import { translateAudit } from './listing-audit-i18n';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { followUpDate } from '@/lib/listing-follow-up';
import { splitComments, AUDIT_MARKER } from '@/lib/listing-audit';
import { digest, privateDigest, secureEqual } from './security';
import { SubmissionConflict } from './audit-service';
import { completeAudit, contactSchema, isPaid, LISTING_AUDIT_SOURCE, NO_CONTACT, requestComments, type ListingAudit, type ListingAuditData, type ListingContact, type QuickAnswers } from '@/lib/listing-audit';
import en from '../../messages/en.json';

/** Clé secrète du lien envoyé au propriétaire pour voir son audit. */
export const accessKey = (id: string) => privateDigest(`listing-audit:${id}`).slice(0, 32);
export const validKey = (id: string, key: unknown) => typeof key === 'string' && key.length === 32 && secureEqual(key, accessKey(id));

const labels = () => ({ type: en.estimate.fields.type, bedrooms: en.estimate.fields.bedrooms, city: en.estimate.fields.city, address: en.estimate.fields.address });

export async function storeListingAudit(data: ListingAuditData) {
  const { turnstileToken: _token, images, ...stable } = data;
  void _token;
  const payloadHash = digest(JSON.stringify({ ...stable, images: images.map(image => digest(image.data)) }));
  const existing = await db.auditRequest.findUnique({ where: { submissionKey: data.submissionKey } });
  if (existing) { if (existing.payloadHash !== payloadHash) throw new SubmissionConflict(); return { request: existing, created: false }; }
  // Sans coordonnées, la demande ne garde que l'annonce : l'e-mail part quand le visiteur laisse son numéro.
  const contact = contactSchema.safeParse(data);
  try {
    const request = await db.auditRequest.create({ data: {
      submissionKey: data.submissionKey, payloadHash, source: LISTING_AUDIT_SOURCE,
      fullName: contact.success ? contact.data.fullName : NO_CONTACT, email: contact.success ? data.email : '', phone: contact.success ? contact.data.phone : '', country: 'Morocco', plan: 'AUDIT', locale: data.locale,
      authorization: 'unknown', objective: 'listing-audit', availability: 'unspecified', comments: requestComments(data, labels()), consent: contact.success,
      ...(contact.success ? { emails: { create: [{ kind: 'internal' }] } } : {}),
    } });
    return { request, created: true };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const request = await db.auditRequest.findUnique({ where: { submissionKey: data.submissionKey } });
      if (request?.payloadHash === payloadHash) return { request, created: false };
      throw new SubmissionConflict();
    }
    throw error;
  }
}

export async function saveAudit(id: string, data: ListingAuditData, audit: ListingAudit) {
  await db.auditRequest.update({ where: { id }, data: { comments: requestComments(data, labels(), audit) } });
}

/** Demande retrouvée avec la clé secrète du propriétaire, ou null. */
async function ownRequest(id: string, key: string) {
  if (id.length > 40 || !validKey(id, key)) return null;
  const record = await db.auditRequest.findUnique({ where: { id }, select: { source: true, comments: true, phone: true, activities: { select: { action: true } } } });
  return record?.source === LISTING_AUDIT_SOURCE ? record : null;
}

/** Une analyse dure au plus 5 minutes (limite du serveur) : au-delà, elle n'arrivera plus. */
export const RUNNING_MS = 330_000;
export async function findResult(id: string, key: string, now = Date.now()) {
  if (id.length > 40 || !validKey(id, key)) return null;
  const record = await db.auditRequest.findUnique({ where: { id }, select: { source: true, comments: true, phone: true, createdAt: true } });
  if (record?.source !== LISTING_AUDIT_SOURCE) return null;
  const { audit } = splitComments(record.comments);
  return { audit, unlocked: Boolean(record.phone), state: audit ? 'ready' as const : now - record.createdAt.getTime() < RUNNING_MS ? 'running' as const : 'failed' as const };
}

/** Enregistre le numéro WhatsApp laissé après la note. Une seule fois : un lien partagé ne permet pas de remplacer le numéro. */
export async function saveContact(id: string, key: string, contact: ListingContact) {
  const record = await ownRequest(id, key);
  if (!record) return null;
  const { audit } = splitComments(record.comments);
  if (record.phone) return { audit, created: false };
  const updated = await db.auditRequest.updateMany({ where: { id, phone: '' }, data: { fullName: contact.fullName, phone: contact.phone, consent: true, consentAt: new Date() } });
  if (updated.count) await db.emailOutbox.create({ data: { requestId: id, kind: 'internal' } });
  return { audit, created: updated.count === 1 };
}

/** Complète la note avec les réponses rapides. Le rapport payé ne change plus : le suivi à 30 jours sert à ça. */
export async function saveQuickAnswers(id: string, key: string, answers: QuickAnswers) {
  const record = await ownRequest(id, key);
  if (!record?.comments || isPaid(record.activities)) return null;
  const { audit, text } = splitComments(record.comments);
  if (!audit) return null;
  // Les réponses ajoutent quelques phrases : elles sont traduites aussi si l'audit est en arabe ou en anglais.
  const completed = await translateAudit(completeAudit(audit, answers), (audit.i18n?.locale ?? 'fr') as Locale);
  const updated = await db.auditRequest.updateMany({ where: { id, comments: record.comments }, data: { comments: text + AUDIT_MARKER + JSON.stringify(completed) } });
  return updated.count === 1 ? { audit: completed, unlocked: Boolean(record.phone) } : null;
}

export async function eligibleAudit(id: string, key: string) {
  if (!validKey(id, key)) return null;
  const record = await db.auditRequest.findUnique({
    where: { id },
    select: { source: true, comments: true, fullName: true, phone: true, activities: { select: { action: true, createdAt: true } } },
  });
  if (!record || record.source !== LISTING_AUDIT_SOURCE || !record.comments) return null;
  const due = followUpDate(record.activities);
  const { audit, text } = splitComments(record.comments);
  if (!due || due.getTime() > Date.now() || !audit || audit.provisional || audit.followUp) return null;
  return { id, comments: record.comments, text, audit, fullName: record.fullName, phone: record.phone };
}

export async function saveFollowUp(parent: NonNullable<Awaited<ReturnType<typeof eligibleAudit>>>, followUp: ListingAudit) {
  // Comparer l’ancienne valeur protège le rapport original contre deux validations simultanées.
  const updated = await db.auditRequest.updateMany({
    where: { id: parent.id, comments: parent.comments, source: LISTING_AUDIT_SOURCE },
    data: { comments: parent.text + AUDIT_MARKER + JSON.stringify({ ...parent.audit, followUp }) },
  });
  return updated.count === 1;
}
