import { afterEach, expect, it, vi } from 'vitest';
import { airroiEstimate, parseAirroi } from '@/server/airroi';

const band = (p25: number, p50: number, p75: number) => ({ avg: p50, p25, p50, p75, p90: p75 });
const sample = (extra = {}) => ({ currency: 'MAD', percentiles: { revenue: band(24000, 48000, 84000), average_daily_rate: band(450.4, 560.2, 700), occupancy: band(0.2, 0.34, 0.55) },
  comparable_listings: Array.from({ length: 25 }, (_, i) => ({ listing_info: { listing_id: i, listing_name: 'Secret' } })), ...extra });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it('keeps ranges in dirhams and no data about a single listing', () => {
  const result = parseAirroi(sample());
  expect(result).toEqual({ ok: true, estimate: { count: 25, night: { low: 450, median: 560, high: 700 }, occupancy: { low: 20, median: 34, high: 55 }, month: { low: 2000, median: 4000, high: 7000, average: 4000 } } });
  expect(JSON.stringify(result)).not.toContain('Secret');
});
it('refuses dollars, unordered figures and small samples', () => {
  expect(parseAirroi(sample({ currency: 'USD' }))).toMatchObject({ ok: false, reason: 'unreadable' });
  expect(parseAirroi(sample({ percentiles: { ...sample().percentiles, revenue: band(9, 5, 7) } }))).toMatchObject({ reason: 'unreadable' });
  expect(parseAirroi(sample({ comparable_listings: [1, 2] }))).toMatchObject({ reason: 'few' });
  expect(parseAirroi(null)).toMatchObject({ reason: 'unreadable' });
});
it('never calls AirROI without a key, and explains a refused key or a failure', async () => {
  const call = vi.fn(); vi.stubGlobal('fetch', call); vi.stubEnv('AIRROI_API_KEY', '');
  expect(await airroiEstimate('Maârif', 1)).toMatchObject({ reason: 'no-key' }); expect(call).not.toHaveBeenCalled();
  vi.stubEnv('AIRROI_API_KEY', 'test');
  call.mockResolvedValueOnce(new Response('', { status: 403 })); expect(await airroiEstimate('Maârif', 1)).toMatchObject({ reason: 'refused' });
  call.mockRejectedValueOnce(new Error('down')); expect(await airroiEstimate('Maârif', 1)).toMatchObject({ reason: 'offline' });
  call.mockResolvedValueOnce(Response.json(sample())); expect(await airroiEstimate('Maârif', 0)).toMatchObject({ ok: true });
  const [url, options] = call.mock.calls[2]; expect(String(url)).toContain('bedrooms=0'); expect(String(url)).not.toContain('test'); expect(options.headers['X-API-KEY']).toBe('test');
});
