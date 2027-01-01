// Relecture hebdomadaire des annonces payées, relances et alerte quand quelqu'un teste son annonce.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ListingAudit } from '@/lib/listing-audit';
import { compareListing, missedListing, watchDue, type WatchedPage } from '@/lib/listing-watch';
import { REMINDER_ACTION, reminderDue, reminderMessage } from '@/lib/orders';

const mocks = vi.hoisted(() => ({ find: vi.fn(), update: vi.fn(), count: vi.fn(), read: vi.fn(), push: vi.fn(), limit: vi.fn(), orders: vi.fn() }));
vi.mock('@/lib/db', () => ({ db: { auditRequest: { findMany: mocks.find, updateMany: mocks.update, count: mocks.count }, listingOrder: { findMany: mocks.orders } } }));
vi.mock('@/server/listing-reader', async original => ({ ...await original<object>(), readListing: mocks.read }));
vi.mock('@/server/push', () => ({ sendPush: mocks.push }));
vi.mock('@/server/rate-limit', () => ({ rateLimit: mocks.limit }));
vi.stubEnv('AUTH_SECRET', 'test-only-secret-with-at-least-32-characters');
import { AUDIT_MARKER, splitComments } from '@/lib/listing-audit';
import { watchListings } from '@/server/listing-watch';
import { morningReminder, notifyAnalysis } from '@/server/orders';

const DAY = 86400000, now = new Date('2027-01-20T08:00:00Z'), ago = (days: number) => new Date(now.getTime() - days * DAY);
const criteria = [['title', 'Titre'], ['description', 'Description'], ['photos', 'Photos'], ['amenities', 'Équipements cochés'], ['cover', 'Première photo']].map(([id, label]) => ({ id, label, points: 5, level: 'ko' as const, observation: '', fix: 'x' }));
const audit = { version: 1, score: 50, listing: { url: 'https://www.airbnb.fr/rooms/123456', title: 'Bel appartement', city: 'Casablanca', areaName: 'Maârif', type: 'Appartement', rating: 4.6, reviews: 20 }, facts: { cover: null, photos: 12, amenities: 20, newListing: false }, criteria, fixes: criteria.map(({ id, label }) => ({ id, label, fix: 'x', gain: 5 })) } as unknown as ListingAudit;
const page = (extra: Partial<WatchedPage> = {}): WatchedPage => ({ title: 'Bel appartement', description: 'Court', photos: 12, amenities: Array.from({ length: 20 }, (_, i) => `a${i}`), rules: [], highlights: [], missing: [], rating: 4.6, reviews: 20, ...extra });

beforeEach(() => { for (const mock of Object.values(mocks)) mock.mockReset(); mocks.limit.mockResolvedValue(true); mocks.update.mockResolvedValue({ count: 1 }); mocks.push.mockResolvedValue(1); mocks.orders.mockResolvedValue([]); mocks.count.mockResolvedValue(0); });

describe('weekly check of a paid listing', () => {
  it('says what is fixed, what is left, and never judges the photos it did not see', () => {
    const same = compareListing(audit, page(), now);
    expect(same).toMatchObject({ done: [], news: [], left: ['Titre', 'Description', 'Photos', 'Équipements cochés'] }); expect(same.alert).toBeUndefined();
    const better = compareListing(audit, page({ title: 'Balcon ensoleillé au Maârif', photos: 27, rating: 4.71, reviews: 23 }), now);
    expect(better.done).toEqual(['Titre', 'Photos']); expect(better.left).toEqual(['Description', 'Équipements cochés']);
    expect(better.news).toEqual(['Titre changé : « Balcon ensoleillé au Maârif »', 'Photos : 12 → 27', 'Note : 4,6 → 4,71', '3 nouveaux avis']);
  });
  it('warns when the rating falls, and only after two unreadable weeks', () => {
    expect(compareListing(audit, page({ rating: 4.5, reviews: 21 }), now)).toMatchObject({ alert: expect.stringContaining('4,6 → 4,5'), news: ['Note : 4,6 → 4,5', '1 nouvel avis'] });
    expect(compareListing(audit, page({ rating: 4.55 }), now).alert).toBeUndefined();
    const first = missedListing(undefined, now); expect(first.alert).toBeUndefined(); expect(missedListing(first, now).alert).toContain('introuvable');
  });
  it('reads each listing once a week for 60 days', () => {
    const seen = (days: number) => ({ checkedAt: ago(days).toISOString(), done: [], left: [], news: [] });
    expect([watchDue(null, undefined, now), watchDue(ago(3), undefined, now), watchDue(ago(7), undefined, now), watchDue(ago(20), seen(3), now), watchDue(ago(20), seen(7), now), watchDue(ago(61), seen(9), now)]).toEqual([false, false, true, false, true, false]);
  });
  it('saves the result without touching the report, 4 listings a day at most', async () => {
    const row = (id: string, extra = {}) => ({ id, comments: `texte${AUDIT_MARKER}${JSON.stringify(audit)}`, activities: [{ action: 'Paiement reçu · 490 MAD', createdAt: ago(10) }], order: null, ...extra });
    mocks.find.mockResolvedValue([row('a'), row('b', { order: { archivedAt: now } }), row('c', { activities: [] }), ...['d', 'e', 'f', 'g'].map(id => row(id))]);
    mocks.read.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error('down')).mockResolvedValue(page({ photos: 30 }));
    expect(await watchListings(now)).toBe(3); expect(mocks.read).toHaveBeenCalledTimes(4);
    const saved = splitComments(mocks.update.mock.calls[1][0].data.comments);
    expect(saved.text).toBe('texte'); expect(saved.audit).toEqual({ ...audit, watch: expect.objectContaining({ done: ['Photos'] }) });
    expect(mocks.update.mock.calls[1][0].where.comments).toContain('Bel appartement');
  });
});

describe('two polite reminders', () => {
  const contact = (days: number) => ({ action: 'NEW → IN_PROGRESS', createdAt: ago(days) }), sent = (days: number) => ({ action: REMINDER_ACTION, createdAt: ago(days) });
  it('waits 3 days, then 7 days, then stops', () => {
    const due = (activities: { action: string; createdAt: Date }[], created = 20) => reminderDue('waiting', activities, ago(created), now);
    expect([due([]), due([contact(2)]), due([contact(3)]), due([contact(12), sent(6)]), due([contact(12), sent(7)]), due([contact(19), sent(15), sent(8)]), due([contact(5)], 31)]).toEqual([null, null, 1, null, 2, null, null]);
    for (const state of ['new', 'todo', 'done', 'archived', 'check'] as const) expect(reminderDue(state, [contact(5)], ago(6), now)).toBeNull();
  });
  it('writes in the language of the client and says when it is the last one', () => {
    for (const locale of ['fr', 'en', 'ar']) for (const step of [1, 2] as const) {
      const text = reminderMessage(step, locale, { name: 'Sara', link: 'https://x', score: 64, fix: 'Photos' });
      expect(text).toContain('Sara'); expect(text).toContain('https://x'); expect(text).not.toMatch(/undefined|null|\\n/);
      if (step === 2) expect(text).toContain('490');
    }
    expect(reminderMessage(2, 'fr', { name: 'A', link: 'l', score: null, fix: '' })).toContain('dernier message');
  });
});

describe('notifications', () => {
  it('announces a test without a number, with no link to the person', async () => {
    await notifyAnalysis('id1', audit);
    expect(mocks.push).toHaveBeenCalledWith(expect.objectContaining({ title: 'Quelqu’un teste son annonce', body: 'Appartement · Maârif · note 50/100. Pas encore de numéro.', tag: 'lead-id1' }));
    mocks.limit.mockResolvedValue(false); await notifyAnalysis('id2', audit); expect(mocks.push).toHaveBeenCalledTimes(1);
  });
  it('sums up the last 24 hours in the morning, and stays silent when nothing happened', async () => {
    mocks.find.mockResolvedValue([]);
    expect(await morningReminder(now)).toBe(0); expect(mocks.push).not.toHaveBeenCalled();
    mocks.count.mockResolvedValueOnce(6).mockResolvedValueOnce(2);
    await morningReminder(now);
    expect(mocks.push).toHaveBeenCalledWith(expect.objectContaining({ title: 'Coohosty Score', body: 'Hier : 6 notes demandées, 2 numéros.' }));
  });
});
