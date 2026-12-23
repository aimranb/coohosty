import 'server-only';
import { Prisma } from '@prisma/client';
import { db } from '@/lib/db';
import { followUpDate } from '@/lib/listing-follow-up';
import { splitComments, AUDIT_MARKER } from '@/lib/listing-audit';
import { digest, privateDigest, secureEqual } from './security';
import { SubmissionConflict } from './audit-service';
import { LISTING_AUDIT_SOURCE, requestComments, type ListingAudit, type ListingAuditData } from '@/lib/listing-audit';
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
  try {
    const request = await db.auditRequest.create({ data: {
      submissionKey: data.submissionKey, payloadHash, source: LISTING_AUDIT_SOURCE,
      fullName: data.fullName, email: data.email, phone: data.phone, country: 'Morocco', plan: 'AUDIT', locale: data.locale,
      authorization: 'unknown', objective: 'listing-audit', availability: 'unspecified', comments: requestComments(data, labels()), consent: data.consent,
      emails: { create: [{ kind: 'internal' }] },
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
