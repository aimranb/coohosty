import { beforeEach, describe, expect, it, vi } from 'vitest';
import { globSync, readFileSync } from 'node:fs';

const mocks = vi.hoisted(() => ({ rateLimit: vi.fn(), push: vi.fn(), email: vi.fn() }));
vi.mock('@/server/rate-limit', () => ({ rateLimit: mocks.rateLimit }));
vi.mock('@/server/push', () => ({ sendPush: mocks.push }));
vi.mock('resend', () => ({ Resend: class { emails = { send: mocks.email }; } }));
import sitemap from '@/app/sitemap';
import { listingAuditSchema } from '@/lib/listing-audit';
import { aiFailure, alertAiFailure } from '@/server/ai-alert';
import { generateAudit } from '@/server/listing-audit-ai';
import { isPrivatePage } from '@/components/analytics/ad-consent';
import { readConsent, saveConsent } from '@/lib/consent';
import fr from '../messages/fr.json'; import en from '../messages/en.json'; import ar from '../messages/ar.json';

beforeEach(() => { vi.resetAllMocks(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); mocks.rateLimit.mockResolvedValue(true); mocks.push.mockResolvedValue(1); mocks.email.mockResolvedValue({}); });

describe('alert when the analysis is down', () => {
  it('names the cause in plain words', () => {
    expect(aiFailure('api 400 credit')).toContain('Crédit Claude épuisé');
    expect(aiFailure('api 401')).toContain('Clé Claude');
    expect(aiFailure('missing key')).toContain('Clé Claude');
    expect(aiFailure('api 529')).toContain('surchargé');
  });
  it('recognises an empty balance from the answer of Claude', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'test');
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, { status: 400 })));
    const data = listingAuditSchema.parse({ listingUrl: 'https://www.airbnb.fr/rooms/40638150', city: 'Casablanca', areaId: 'maarif', type: 'apartment', bedrooms: 1, locale: 'fr', submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d', honeypot: '' });
    await expect(generateAudit(data)).rejects.toThrow('api 400 credit');
  });
  it('sends one phone alert per hour, or an email when no phone is registered', async () => {
    await alertAiFailure('api 400 credit');
    expect(mocks.push).toHaveBeenCalledTimes(1); expect(mocks.email).not.toHaveBeenCalled();
    mocks.rateLimit.mockResolvedValue(false); await alertAiFailure('api 400 credit');
    expect(mocks.push).toHaveBeenCalledTimes(1);
    mocks.rateLimit.mockResolvedValue(true); mocks.push.mockResolvedValue(0); vi.stubEnv('RESEND_API_KEY', 'x'); vi.stubEnv('EMAIL_FROM', 'a@b.c'); await alertAiFailure('api 400 credit');
    expect(mocks.email).toHaveBeenCalledTimes(1);
    mocks.rateLimit.mockRejectedValue(new Error('down')); await expect(alertAiFailure('x')).resolves.toBeUndefined();
  });
});

describe('advertising cookies need consent', () => {
  it('asks again after six months, and when storage is empty or damaged', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (key: string) => store.get(key) ?? null, setItem: (key: string, value: string) => store.set(key, value) });
    vi.stubGlobal('window', { dispatchEvent: vi.fn() });
    expect(readConsent()).toBe('unknown');
    saveConsent('no'); expect(readConsent()).toBe('no');
    saveConsent('yes'); expect(readConsent()).toBe('yes');
    expect(readConsent(Date.now() + 181 * 86_400_000)).toBe('unknown');
    store.set('coohosty-cookies', '{"choice":"maybe"}'); expect(readConsent()).toBe('unknown');
  });
  it('loads the ad codes only from the consent component', () => {
    const layout = readFileSync('src/app/[locale]/layout.tsx', 'utf8');
    expect(layout).toContain('<AdConsent'); expect(layout).not.toMatch(/MetaPixel|TikTokPixel/);
    expect(readFileSync('src/components/analytics/ad-consent.tsx', 'utf8')).toContain("consent === 'yes' && !isPrivatePage(pathname) && <><MetaPixel/>");
    expect(readFileSync('src/components/analytics/meta-pixel.tsx', 'utf8')).not.toContain('noscript');
    expect(readFileSync('src/components/analytics/meta-pixel.tsx', 'utf8')).toMatch(/'1201158839276033'[\s\S]*'autoConfig',false/);
    expect(['/fr/audit-annonce/cmy123', '/ar/audit-annonce', '/fr'].map(isPrivatePage)).toEqual([true, false, false]);
  });
});

it('sends a Lead to the ad pixels only from Coohosty Score', () => {
  const senders = globSync('src/**/*.tsx').filter(file => /trackAdEvent\('Lead'/.test(readFileSync(file, 'utf8')));
  expect(senders.map(file => file.replaceAll('\\', '/'))).toEqual(['src/components/listing-audit/listing-audit-form.tsx']);
  const form = readFileSync('src/components/listing-audit/listing-audit-form.tsx', 'utf8');
  // Après la vérification du lien, avant sa lecture, et une seule fois.
  expect(form).toMatch(/notListing\(url\.data\)[\s\S]*!leadSent\.current[\s\S]*trackAdEvent\('Lead'[\s\S]*await readLink/);
  expect(readFileSync('src/components/listing-audit/listing-result.tsx', 'utf8')).toContain("trackAdEvent('CompleteRegistration'");
});

it('publishes finished legal texts in the three languages', () => {
  for (const messages of [fr, en, ar]) {
    const text = JSON.stringify([messages.legal, messages.privacy]);
    expect(text).not.toMatch(/avant le lancement|before (commercial )?launch|قبل الإطلاق|seront compl|will be completed/i);
    for (const name of ['Anthropic', 'Vercel', 'Meta', 'CNDP', '09-08']) expect(text).toContain(name);
    expect(Object.keys(messages.consent)).toEqual(Object.keys(fr.consent));
  }
});
it('shows the audit page to Google in the three languages', () => {
  const entries = sitemap().filter(entry => entry.url.endsWith('/audit-annonce'));
  expect(entries).toHaveLength(3);
  expect(Object.keys(entries[0].alternates!.languages!)).toEqual(expect.arrayContaining(['fr', 'en', 'ar']));
});
