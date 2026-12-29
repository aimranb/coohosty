import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';

const mocks = vi.hoisted(() => ({ readListing: vi.fn(), saveAudit: vi.fn(), store: vi.fn() }));
vi.mock('@/server/ai-alert', () => ({ alertAiFailure: vi.fn() }));
vi.mock('@/server/rate-limit', () => ({ rateLimit: async () => true, dailyAuditLimit: () => 100, AUDITS_PER_HOUR: 40, READS_PER_HOUR: 160 }));
vi.mock('@/server/turnstile', () => ({ verifyTurnstile: async () => true }));
vi.mock('@/server/emails', () => ({ deliverEmails: async () => undefined }));
vi.mock('@/server/listing-reader', async original => ({ ...await original<object>(), readListing: mocks.readListing, listingPhotos: async () => [] }));
vi.mock('@/server/listing-audit-service', async original => ({ ...await original<object>(), accessKey: () => 'k'.repeat(32), saveAudit: mocks.saveAudit, storeListingAudit: mocks.store }));

import { POST } from '@/app/api/listing-audit/route';
import { AuditOrder } from '@/components/listing-audit/listing-result';
import { auditPreview, isComplete, listingAuditSchema, requestComments, splitComments } from '@/lib/listing-audit';
import { generateAudit } from '@/server/listing-audit-ai';
import { provisionalAudit } from '@/server/listing-evaluation';
import { parseListingPage } from '@/server/listing-reader';
import ar from '../messages/ar.json';
import en from '../messages/en.json';
import fr from '../messages/fr.json';

const raw = {
  listingUrl: 'https://www.airbnb.fr/rooms/12345678', city: 'Casablanca', areaId: 'maarif', type: 'apartment', bedrooms: 1, nightlyPrice: 600,
  fullName: 'Test interne', phone: '+212600000000', consent: true, honeypot: '', locale: 'fr', submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d',
};
const data = listingAuditSchema.parse(raw);
const page = parseListingPage('<script id="data-deferred-state-0">{"pdpPresentation":{"title":{"content":{"localizedString":"Appartement Maârif"}}}}</script>')!;
const snapshot = { ...page, photos: 22, rating: 4.86, reviews: 22, amenities: Array.from({ length: 30 }, (_, i) => `Équipement ${i}`), responseTime: 'Répond dans l’heure' };
const labels = { type: 'Type', bedrooms: 'Chambres', city: 'Ville', address: 'Quartier' };
const send = () => POST(new Request('https://www.coohosty.com/api/listing-audit', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://www.coohosty.com', host: 'www.coohosty.com' }, body: JSON.stringify(raw) }));

beforeEach(() => {
  vi.stubEnv('ANTHROPIC_API_KEY', 'test-key');
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://www.coohosty.com');
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  mocks.readListing.mockResolvedValue(snapshot);
  mocks.store.mockResolvedValue({ request: { id: 'clxxxxxxxxabc123', comments: 'texte' }, created: false });
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.restoreAllMocks(); vi.useRealTimers(); mocks.saveAudit.mockReset(); });

describe('note provisoire', () => {
  it('scores only what the site reads itself and leaves the images to the team', () => {
    const audit = provisionalAudit(data, snapshot)!;
    expect(audit.provisional).toBe(true);
    expect(audit.score).toBeGreaterThan(0);
    const level = Object.fromEntries(audit.criteria.map(item => [item.id, item.level]));
    expect(level).toMatchObject({ photos: 'mid', reviews: 'ok', price: 'ok', response: 'ok', title: 'mid', cover: 'unknown', instant: 'unknown', calendar: 'unknown' });
    expect(auditPreview(audit)).toMatchObject({ provisional: true, score: audit.score });
  });
  it('still scores a city without market data', () => {
    const audit = provisionalAudit({ ...data, city: 'other', cityOther: 'Tiznit', areaId: '' }, snapshot)!;
    expect(audit.score).toBeGreaterThan(0);
    expect(audit.criteria.find(item => item.id === 'price')?.level).toBe('unknown');
  });
  it('gives no score when too little is visible', () => {
    expect(provisionalAudit({ ...data, title: 'Studio', nightlyPrice: null }, null)).toBeNull();
  });
  it('never opens a provisional score as a complete audit', () => {
    const stored = splitComments(requestComments(data, labels, provisionalAudit(data, snapshot))).audit;
    expect(stored?.provisional).toBe(true);
    expect(isComplete(stored)).toBe(false);
    expect(isComplete(null)).toBe(false);
  });
  it('tells the owner in the three languages that the score is provisional', () => {
    const preview = auditPreview(provisionalAudit(data, snapshot)!);
    for (const [locale, messages] of [['fr', fr], ['en', en], ['ar', ar]] as const) {
      const html = renderToStaticMarkup(<NextIntlClientProvider locale={locale} timeZone="Africa/Casablanca" messages={{ listingAudit: messages.listingAudit }}>
        <AuditOrder locale={locale} payment={null} result={{ order: { id: 'a', key: 'k', number: 'AUD-ABC123', amount: 490 }, preview, manual: true }}/></NextIntlClientProvider>);
      expect(html).toContain(messages.listingAudit.provisionalTitle);
      expect(html).toContain(messages.listingAudit.provisionalText);
      expect(html).toContain(`--score:${preview.score}`);
    }
  });
});

describe('route', () => {
  it('returns and stores a provisional score when the model answer is cut', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ stop_reason: 'max_tokens', content: [{ type: 'thinking' }] })));
    const response = await send();
    const body = await response.json();
    expect(response.status).toBe(201);
    expect(body).toMatchObject({ ok: true, manual: true, preview: { provisional: true } });
    expect(body.preview.score).toBeGreaterThan(0);
    expect(mocks.saveAudit).toHaveBeenCalledWith('clxxxxxxxxabc123', expect.anything(), expect.objectContaining({ provisional: true }));
  });
  it('keeps the request when even the provisional score cannot be saved', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 402 })));
    mocks.saveAudit.mockRejectedValue(new Error('db'));
    const response = await send();
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ ok: true, manual: true, preview: null });
  });
});

describe('appel au modèle', () => {
  it('leaves room for the answer', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('', { status: 400 }));
    vi.stubGlobal('fetch', fetchMock);
    await expect(generateAudit(data)).rejects.toThrow('api 400');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.max_tokens).toBe(32000);
    expect(body.output_config.effort).toBe('medium');
    expect(body.output_config.format.type).toBe('json_schema');
  });
  it('tries once more when the service is overloaded', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(async () => new Response('', { status: 529 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = expect(generateAudit(data)).rejects.toThrow('api 529');
    await vi.runAllTimersAsync();
    await result;
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
