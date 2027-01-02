import { beforeEach, expect, it, vi } from 'vitest';
import { listingCriteria } from '@/lib/audit-tools';
import { buildAudit, listingAuditSchema } from '@/lib/listing-audit';

const mocks = vi.hoisted(() => ({ rateLimit: vi.fn(), store: vi.fn(), save: vi.fn(), evaluate: vi.fn(), read: vi.fn(), resolve: vi.fn(), emails: vi.fn(), alert: vi.fn() }));
vi.mock('@/server/rate-limit', () => ({ rateLimit: mocks.rateLimit, dailyAuditLimit: () => 60, AUDITS_PER_HOUR: 40, READS_PER_HOUR: 160 }));
vi.mock('@/server/ai-alert', () => ({ alertAiFailure: mocks.alert }));
vi.mock('@/server/listing-audit-service', () => ({ storeListingAudit: mocks.store, saveAudit: mocks.save, accessKey: () => 'k'.repeat(32), eligibleAudit: vi.fn(), saveFollowUp: vi.fn() }));
vi.mock('@/server/listing-evaluation', () => ({ evaluateListing: mocks.evaluate }));
vi.mock('@/server/listing-reader', () => ({ readListing: mocks.read, resolveRoomUrl: mocks.resolve }));
vi.mock('@/server/listing-audit-ai', () => ({ aiEnabled: () => true }));
vi.mock('@/server/emails', () => ({ deliverEmails: mocks.emails }));
vi.mock('@/server/audit-service', () => ({ SubmissionConflict: class extends Error {} }));
import { POST } from '@/app/api/listing-audit/route';

const input = { listingUrl: 'https://abnb.me/xYz', city: 'Casablanca', areaId: 'maarif', type: 'apartment', bedrooms: 1, locale: 'fr', submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d', honeypot: '' };
const audit = buildAudit(listingAuditSchema.parse(input), { summary: '', strengths: [], titles: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [], pricingAdvice: '', visibilityActions: [], criteria: listingCriteria.map(({ id }) => ({ id, level: id === 'title' ? 'ko' : 'ok', observation: '', fix: 'Correction secrète' })) }, 'test');
const post = () => POST(new Request('http://localhost/api/listing-audit', { method: 'POST', headers: { origin: 'http://localhost', 'content-type': 'application/json' }, body: JSON.stringify(input) }));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.rateLimit.mockResolvedValue(true);
  mocks.resolve.mockResolvedValue('https://www.airbnb.fr/rooms/555555');
  mocks.read.mockResolvedValue({ title: 'Lu sur Airbnb', description: '', rating: 4.9, reviews: 20 });
  mocks.store.mockResolvedValue({ request: { id: 'cmabc123456789', comments: '', phone: '' }, created: true });
  mocks.evaluate.mockResolvedValue(audit);
});

it('analyses a short link without a number, and sends neither the score nor the first fix', async () => {
  const response = await post();
  const text = await response.text();
  expect(response.status).toBe(201);
  expect(JSON.parse(text)).toMatchObject({ unlocked: false, preview: null, teaser: { fixes: 1 } });
  for (const secret of ['Correction secrète', '93', '"score"', 'verdict']) expect(text).not.toContain(secret);
  expect(mocks.store.mock.calls[0][0]).toMatchObject({ listingUrl: 'https://www.airbnb.fr/rooms/555555', title: 'Lu sur Airbnb' });
  expect(mocks.emails).not.toHaveBeenCalled();
});
it('stops at the daily limit before spending anything', async () => {
  mocks.rateLimit.mockImplementation(async (key: string) => key !== 'listing-audit-day');
  const response = await post();
  expect(response.status).toBe(429);
  expect(await response.json()).toEqual({ error: 'daily' });
  expect(mocks.store).not.toHaveBeenCalled();
  expect(mocks.evaluate).not.toHaveBeenCalled();
});
it('asks for a screenshot when the listing cannot be read', async () => {
  mocks.resolve.mockResolvedValue(null);
  const response = await post();
  expect(response.status).toBe(422);
  expect(await response.json()).toMatchObject({ read: 'failed', fields: { images: 'readFailed' } });
});
it('uses the map when the written neighbourhood is far from the listing', async () => {
  mocks.read.mockResolvedValue({ title: 'Vue mer', description: '', rating: 4.66, reviews: 115, position: { lat: 33.6044, lng: -7.65499 } });
  const send = (body: object) => POST(new Request('http://localhost/api/listing-audit', { method: 'POST', headers: { origin: 'http://localhost', 'content-type': 'application/json' }, body: JSON.stringify({ ...input, ...body }) }));
  await send({ areaId: 'anfa', areaOther: 'Corniche' });
  expect(mocks.evaluate.mock.calls[0][0]).toMatchObject({ areaId: '', areaOther: 'El Hank' });
  await send({ areaId: 'anfa', areaOther: '' });
  expect(mocks.store.mock.calls[1][0]).toMatchObject({ areaOther: 'El Hank' });
  await send({ areaId: '', areaOther: 'Résidence Yasmine' });
  expect(mocks.evaluate.mock.calls[2][0]).toMatchObject({ areaOther: 'Résidence Yasmine' });
  await send({ city: 'Meknès', areaId: '', areaOther: '' });
  expect(mocks.evaluate.mock.calls[3][0]).toMatchObject({ city: 'Meknès', areaOther: '' });
});

it('warns the team when the analysis fails, and still answers the visitor', async () => {
  mocks.evaluate.mockRejectedValue(new Error('api 400 credit'));
  const response = await post();
  expect(response.status).toBe(201);
  expect(await response.json()).toMatchObject({ ok: true, manual: true });
  expect(mocks.alert).toHaveBeenCalledWith('api 400 credit');
});
it('lets 40 visitors of one mobile network through in an hour, each reading the listing twice', async () => {
  await post();
  expect(mocks.rateLimit.mock.calls.find(([key]) => key.startsWith('listing-audit:'))?.slice(1)).toEqual([40, 3600]);
  expect(mocks.rateLimit.mock.calls.find(([key]) => key.startsWith('listing-read:'))![1]).toBeGreaterThanOrEqual(80);
});
