// Application des commandes : les étapes, les messages et les notifications.
import { createECDH } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListingAudit } from '@/lib/listing-audit';
import { daysLeft, orderMessage, orderState, since } from '@/lib/orders';

const mocks = vi.hoisted(() => ({
  request: vi.fn(), order: { upsert: vi.fn(), createMany: vi.fn(), updateMany: vi.fn(), findMany: vi.fn() }, device: { findMany: vi.fn(), deleteMany: vi.fn(), upsert: vi.fn() }, requests: vi.fn(), deleteMany: vi.fn(), update: vi.fn(), activity: vi.fn(),
  send: vi.fn(), admin: vi.fn(), limit: vi.fn(), after: vi.fn(),
}));
vi.mock('@/lib/db', () => ({ db: { auditRequest: { findUnique: mocks.request, findMany: mocks.requests, deleteMany: mocks.deleteMany, update: mocks.update }, listingOrder: mocks.order, pushDevice: mocks.device, activityLog: { create: mocks.activity }, $transaction: async (steps: unknown[] | ((tx: unknown) => unknown)) => typeof steps === 'function' ? steps({ auditRequest: { findMany: mocks.requests, deleteMany: mocks.deleteMany } }) : Promise.all(steps) } }));
vi.mock('web-push', () => ({ default: { sendNotification: mocks.send } }));
vi.mock('@/server/auth', () => ({ currentAdmin: mocks.admin }));
vi.mock('@/server/rate-limit', () => ({ rateLimit: mocks.limit }));
vi.mock('next/server', async original => ({ ...await original<object>(), after: mocks.after }));
vi.stubEnv('AUTH_SECRET', 'test-only-secret-with-at-least-32-characters');
import { DELETE, POST as savePhone } from '@/app/api/admin/push/route';
import { POST as step } from '@/app/api/admin/orders/[id]/route';
import { POST as deleteRoute } from '@/app/api/admin/orders/delete/route';
import { POST as declare } from '@/app/api/listing-audit/declare/route';
import { accessKey } from '@/server/listing-audit-service';
import { listOrders, morningReminder, notifyLead } from '@/server/orders';
import { deviceSchema, pushKeys, sendPush } from '@/server/push';
import { whatsappNumber } from '@/lib/whatsapp-number';

const DAY = 86400000, now = new Date('2027-01-20T10:00:00Z'), ago = (days: number) => new Date(now.getTime() - days * DAY);
const audit = { score: 64, listing: { title: 'Bel appartement', url: 'https://www.airbnb.fr/rooms/1', city: 'Casablanca', areaName: 'Bourgogne' } } as unknown as ListingAudit;
const paid = (days: number) => [{ action: 'Paiement reçu · 490 MAD par virement', createdAt: ago(days) }];
const row = { declaredAt: null, refusedAt: null, followUpAskedAt: null, archivedAt: null };
const state = (input: Partial<Parameters<typeof orderState>[0]>) => orderState({ status: 'NEW', activities: [], order: null, audit, ...input }, now);
const post = (url: string, body: unknown, method = 'POST') => new Request(`http://localhost${url}`, { method, headers: { origin: 'http://localhost', 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0 (Linux; Android 15) Chrome/140' }, body: JSON.stringify(body) });

beforeEach(() => {
  for (const mock of [mocks.request, mocks.requests, mocks.deleteMany, mocks.update, mocks.activity, mocks.send, mocks.admin, mocks.limit, mocks.after, ...Object.values(mocks.order), ...Object.values(mocks.device)]) mock.mockReset();
  mocks.limit.mockResolvedValue(true); mocks.admin.mockResolvedValue({ id: 'admin', email: 'a@b.ma' }); mocks.order.findMany.mockResolvedValue([]);
  mocks.device.findMany.mockResolvedValue([{ id: 'd1', endpoint: 'https://fcm.googleapis.com/x', p256dh: 'p', auth: 'a' }]); mocks.send.mockResolvedValue({ statusCode: 201 });
});

describe('what is left to do', () => {
  it('follows an order from the first contact to the 30-day check', () => {
    expect(state({})).toBe('new');
    expect(state({ status: 'IN_PROGRESS' })).toBe('waiting');
    expect(state({ order: { ...row, declaredAt: ago(1) } })).toBe('check');
    expect(state({ status: 'IN_PROGRESS', activities: paid(2), order: { ...row, declaredAt: ago(3) } })).toBe('todo');
    expect(state({ status: 'AUDIT_SENT', activities: paid(20) })).toBe('done');
    expect(state({ status: 'AUDIT_SENT', activities: paid(31) })).toBe('followup');
    expect(state({ status: 'AUDIT_SENT', activities: paid(31), order: { ...row, followUpAskedAt: ago(0) } })).toBe('done');
    expect(state({ status: 'AUDIT_SENT', activities: paid(31), audit: { ...audit, followUp: audit } })).toBe('done');
    expect(state({ order: { ...row, archivedAt: ago(1) } })).toBe('archived');
  });
  it('counts the 7 days from the payment', () => {
    expect(daysLeft([], now)).toBeNull();
    expect([0, 5, 7, 9].map(days => daysLeft(paid(days), now))).toEqual([7, 2, 0, -2]);
    expect([since(ago(0), now), since(ago(0.5), now), since(ago(1), now), since(ago(5), now)]).toEqual(['à l’instant', 'il y a 12 h', 'il y a 1 jour', 'il y a 5 jours']);
  });
  it('writes each message in the language of the client', () => {
    const text = { name: 'Sara', number: 'AUD-1', link: 'https://x', score: 64, complete: true, refused: false };
    for (const locale of ['fr', 'en', 'ar']) for (const name of ['new', 'check', 'todo', 'done', 'followup'] as const) {
      const message = orderMessage(name, locale, text);
      expect(message).toContain('Sara'); expect(message).not.toMatch(/undefined|null|NaN/);
      expect(/[\u0600-\u06ff]/.test(message)).toBe(locale === 'ar');
    }
    expect(orderMessage('new', 'fr', { ...text, score: null })).not.toContain('/100');
    expect(orderMessage('waiting', 'fr', { ...text, refused: true })).toContain('pas encore reçu');
  });
});

describe('the client says the transfer is made', () => {
  const id = 'cmabc1234567890';
  const send = (key = accessKey(id)) => declare(post('/api/listing-audit/declare', { id, key }));
  beforeEach(() => { mocks.request.mockResolvedValue({ source: 'listing-audit', phone: '+212600000000', fullName: 'Sara', activities: [] }); mocks.order.updateMany.mockResolvedValue({ count: 1 }); });
  it('rings once, and never unlocks the report', async () => {
    expect((await send()).status).toBe(200);
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect(mocks.update).not.toHaveBeenCalled(); expect(mocks.activity).not.toHaveBeenCalled();
    mocks.order.updateMany.mockResolvedValue({ count: 0 });
    expect((await send()).status).toBe(200);
    expect(mocks.after).toHaveBeenCalledTimes(1);
  });
  it('refuses a wrong key, a visitor without a number and a paid order', async () => {
    expect((await send('0'.repeat(32))).status).toBe(404);
    mocks.request.mockResolvedValue({ source: 'listing-audit', phone: '', fullName: 'Sans contact', activities: [] });
    expect((await send()).status).toBe(404);
    mocks.request.mockResolvedValue({ source: 'listing-audit', phone: '+212', fullName: 'Sara', activities: paid(1) });
    expect((await send()).status).toBe(200);
    expect(mocks.order.createMany).not.toHaveBeenCalled(); expect(mocks.after).not.toHaveBeenCalled();
  });
});

describe('notifications', () => {
  it('derives a valid and stable key from the site secret', () => {
    const { publicKey, privateKey } = pushKeys();
    const curve = createECDH('prime256v1'); curve.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    expect(curve.getPublicKey().toString('base64url')).toBe(publicKey);
    expect(Buffer.from(publicKey, 'base64url')).toHaveLength(65);
    expect(pushKeys().publicKey).toBe(publicKey);
  });
  it('only accepts the notification services of real browsers', () => {
    const keys = { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) };
    for (const endpoint of ['https://fcm.googleapis.com/fcm/send/abc', 'https://web.push.apple.com/abc', 'https://updates.push.services.mozilla.com/wpush/v2/abc']) expect(deviceSchema.safeParse({ endpoint, keys }).success).toBe(true);
    for (const endpoint of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://evilfcm.googleapis.com.attacker.example/x', 'https://notfcm.googleapis.com.evil.com/', 'https://169.254.169.254/latest', 'https://fcm.googleapis.com:8443/x']) expect(deviceSchema.safeParse({ endpoint, keys }).success, endpoint).toBe(false);
  });
  it('tells who came, without the phone number, and forgets removed phones', async () => {
    mocks.request.mockResolvedValue({ source: 'listing-audit', fullName: 'Sara\nBen', phone: '+212612345678', comments: null });
    await notifyLead('cm1');
    const sent = mocks.send.mock.calls[0][1];
    expect(JSON.parse(sent)).toMatchObject({ title: 'Nouveau client : Sara Ben', url: '/admin/commandes#cm1' }); expect(sent).not.toContain('612345678');
    mocks.send.mockRejectedValue(Object.assign(new Error(), { statusCode: 410 }));
    expect(await sendPush({ title: 't', body: 'b', url: '/admin', tag: 't' })).toBe(0);
    expect(mocks.device.deleteMany).toHaveBeenCalledWith({ where: { id: 'd1' } });
  });
  it('never blocks a client when the database or the service fails', async () => {
    mocks.request.mockRejectedValue(new Error('down'));
    await expect(notifyLead('cm1')).resolves.toBeUndefined();
    mocks.device.findMany.mockRejectedValue(new Error('no table'));
    await expect(sendPush({ title: 't', body: 'b', url: '/admin', tag: 't' })).resolves.toBe(0);
  });
  it('sends a morning reminder only when something is waiting', async () => {
    mocks.requests.mockResolvedValue([]);
    expect(await morningReminder(now)).toBe(0); expect(mocks.limit).not.toHaveBeenCalled();
    mocks.requests.mockResolvedValue([{ id: 'cm1', fullName: 'Sara', phone: '+212', status: 'IN_PROGRESS', locale: 'fr', createdAt: ago(9), consentAt: ago(9), comments: null, activities: paid(6) }]);
    expect(await morningReminder(now)).toBe(1); expect(JSON.parse(mocks.send.mock.calls[0][1]).body).toBe('1 commande à finir vite.');
    mocks.limit.mockResolvedValue(false);
    expect(await morningReminder(now)).toBe(0);
  });
  it('keeps the list working before the new table exists', async () => {
    mocks.order.findMany.mockRejectedValue(new Error('no table'));
    mocks.requests.mockResolvedValue([{ id: 'cm1', fullName: 'Sara', phone: '+212', status: 'NEW', locale: 'fr', createdAt: now, consentAt: now, comments: null, activities: [] }]);
    const { orders, tracking } = await listOrders(now);
    expect(tracking).toBe(false); expect(orders[0].state).toBe('new');
  });
  it('opens only admin pages and keeps no client data on the phone', () => {
    const worker = readFileSync('public/admin-sw.js', 'utf8');
    expect(worker).toContain("startsWith('/admin')"); expect(worker).not.toMatch(/caches\.|addEventListener\('fetch'/);
    const manifest = JSON.parse(readFileSync('public/admin.webmanifest', 'utf8'));
    expect(manifest).toMatchObject({ start_url: '/admin/commandes', scope: '/admin', display: 'standalone' });
    for (const icon of manifest.icons) expect(readFileSync(`public${icon.src}`).length).toBeGreaterThan(1000);
  });
});

describe('admin steps', () => {
  const act = (action: string) => step(post('/api/admin/orders/cm1', { action }), { params: Promise.resolve({ id: 'cm1' }) });
  const existing = (status: string, activities: object[] = []) => mocks.request.mockResolvedValue({ source: 'listing-audit', status, activities });
  it('needs the administrator', async () => {
    mocks.admin.mockResolvedValue(null); existing('NEW');
    expect((await act('archive')).status).toBe(401);
    expect((await savePhone(post('/api/admin/push', {}))).status).toBe(401);
    expect((await DELETE(post('/api/admin/push', { id: 'd1' }, 'DELETE'))).status).toBe(401);
  });
  it('does not finish an unpaid order, nor refuse a paid one', async () => {
    existing('IN_PROGRESS');
    for (const action of ['done', 'followup', 'reopen']) expect((await act(action)).status).toBe(409);
    existing('IN_PROGRESS', paid(1));
    expect((await act('refused')).status).toBe(409);
    expect((await act('unknown')).status).toBe(422);
  });
  it('sends an unreceived transfer back to waiting', async () => {
    existing('NEW');
    expect((await act('refused')).status).toBe(200);
    expect(mocks.order.upsert.mock.calls[0][0].update).toMatchObject({ declaredAt: null, refusedAt: expect.any(Date) });
    expect(mocks.update).toHaveBeenCalledWith({ where: { id: 'cm1' }, data: { status: 'IN_PROGRESS' } });
  });
});

it('opens the right WhatsApp chat for every way of writing a number', () => {
  for (const phone of ['0612345678', '06 12 34 56 78', '612345678', '+212612345678', '+212 612-345678', '00212612345678', '212612345678', '+212 0612345678', '+212 (0)612345678']) expect(whatsappNumber(phone), phone).toBe('212612345678');
  expect(whatsappNumber('+33 6 12 34 56 78')).toBe('33612345678');
  expect(whatsappNumber('+1 202 555 0147')).toBe('12025550147');
  expect(whatsappNumber('0033612345678')).toBe('33612345678');
});

describe('deleting orders for good', () => {
  const remove = (body: unknown) => deleteRoute(post('/api/admin/orders/delete', body));
  const line = (id: string, activities: { action: string }[] = [], order: object | null = null) => ({ id, activities, order });
  it('keeps paid orders and transfers to check until they are archived', async () => {
    mocks.requests.mockResolvedValue([line('free'), line('paid', paid(1)), line('check', [], { ...row, declaredAt: ago(1) }), line('old', paid(1), { ...row, archivedAt: ago(0) })]);
    mocks.deleteMany.mockResolvedValue({ count: 2 });
    const response = await remove({ ids: ['free', 'paid', 'check', 'old', 'free'], confirm: 'SUPPRIMER' });
    expect(await response.json()).toEqual({ deleted: 2, kept: 2 });
    expect(mocks.deleteMany).toHaveBeenCalledWith({ where: { id: { in: ['free', 'old'] }, source: 'listing-audit' } });
  });
  it('needs a sign-in, the confirmation and a selection', async () => {
    expect((await remove({ ids: ['a'] })).status).toBe(422);
    expect((await remove({ ids: [], confirm: 'SUPPRIMER' })).status).toBe(422);
    mocks.admin.mockResolvedValue(null);
    expect((await remove({ ids: ['a'], confirm: 'SUPPRIMER' })).status).toBe(401);
    expect(mocks.deleteMany).not.toHaveBeenCalled();
  });
});
