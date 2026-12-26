import { randomUUID } from 'node:crypto';
import { describe, it, expect, afterAll } from 'vitest';
import { db } from '@/lib/db';
import { auditSchema } from '@/validations/audit';
import { storeAudit } from '@/server/audit-service';
import { accessKey } from '@/server/listing-audit-service';
import { declarePayment, deleteOrders, listOrders } from '@/server/orders';
import { validAudit } from './fixtures';
// Opt in only with a dedicated disposable PostgreSQL database.
describe.skipIf(process.env.RUN_DATABASE_TESTS !== '1')('PostgreSQL submission integration', () => {
  const submissionKey = randomUUID();
  afterAll(async () => { await db.auditRequest.deleteMany({ where: { submissionKey } }); await db.$disconnect(); });
  it('persists every section, queues both emails and prevents duplicates', async () => {
    const data = auditSchema.parse({ ...validAudit, submissionKey, comments: 'Integration fixture', isRental: true, listingUrl: 'https://example.com/listing', platforms: ['airbnb'], nightlyRate: 900, occupancy: 60, rating: 9.2, management: 'self', locale: 'ar' });
    const [first, second] = await Promise.all([storeAudit(data), storeAudit(data)]);
    expect(first.id).toBe(second.id);
    const request = await db.auditRequest.findUniqueOrThrow({ where: { id: first.id }, include: { property: { include: { photos: true } }, emails: true } });
    expect(request.locale).toBe('ar'); expect(request.consent).toBe(true); expect(request.comments).toBe('Integration fixture'); expect(request.status).toBe('NEW');
    expect(request.property?.city).toBe('Marrakech'); expect(request.property?.platforms).toEqual(['airbnb']); expect(request.property?.nightlyRate).toBe(900); expect(request.property?.occupancy).toBe(60); expect(request.property?.rating).toBe(9.2);
    expect(request.emails.map(email => email.kind).sort()).toEqual(['customer', 'internal']);
    await expect(storeAudit({ ...data, fullName: 'A different owner' })).rejects.toThrow();
  });
  it('records a declared transfer once and removes the tracking with the request', async () => {
    const key = randomUUID();
    const { id } = await db.auditRequest.create({ data: { submissionKey: key, payloadHash: 'x', source: 'listing-audit', fullName: 'Sara', phone: '+212600000000', email: '', country: 'Morocco', plan: 'AUDIT', locale: 'fr', authorization: 'unknown', objective: 'listing-audit', availability: 'unspecified', consent: true } });
    try {
      const results = await Promise.all([declarePayment(id, accessKey(id)), declarePayment(id, accessKey(id))]);
      expect(results.filter(result => result?.created)).toHaveLength(1);
      expect((await listOrders()).orders.find(order => order.id === id)?.state).toBe('check');
      expect(await declarePayment(id, '0'.repeat(32))).toBeNull();
    } finally { await db.auditRequest.delete({ where: { id } }); }
    expect(await db.listingOrder.findUnique({ where: { requestId: id } })).toBeNull();
  });
  it('deletes a chosen order with everything attached and protects an unarchived one', async () => {
    const make = () => db.auditRequest.create({ data: { submissionKey: randomUUID(), payloadHash: 'x', source: 'listing-audit', fullName: 'TEST', phone: '+212600000000', email: '', country: 'Morocco', plan: 'AUDIT', locale: 'fr', authorization: 'unknown', objective: 'listing-audit', availability: 'unspecified', consent: true } });
    const [test, client] = await Promise.all([make(), make()]);
    try {
      await declarePayment(client.id, accessKey(client.id));
      expect(await deleteOrders([test.id, client.id])).toEqual({ deleted: 1, kept: 1 });
      expect(await db.auditRequest.findUnique({ where: { id: test.id } })).toBeNull();
      await db.listingOrder.update({ where: { requestId: client.id }, data: { archivedAt: new Date() } });
      expect(await deleteOrders([client.id])).toEqual({ deleted: 1, kept: 0 });
      expect(await db.listingOrder.findUnique({ where: { requestId: client.id } })).toBeNull();
    } finally { await db.auditRequest.deleteMany({ where: { id: { in: [test.id, client.id] } } }); }
  });
});
