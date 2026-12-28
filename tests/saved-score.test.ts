import { beforeEach, expect, it, vi } from 'vitest';
import { waitingQuestions } from '@/components/listing-audit/waiting-questions';
import { auditResponse, progressFormat, withProgress } from '@/lib/listing-progress';
import { parseSaved, savedScore, saveScore, updateSaved } from '@/lib/saved-score';

const id = 'cmabc123456789', key = 'a'.repeat(32);
beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (name: string) => store.get(name) ?? null, setItem: (name: string, value: string) => store.set(name, value), removeItem: (name: string) => store.delete(name) });
});

it('keeps the last result on the device, updates it and forgets it on request', () => {
  saveScore({ id, key, title: 'Vue mer', score: null });
  updateSaved('another-order', 10);
  expect(savedScore()).toMatchObject({ id, score: null });
  updateSaved(id, 66);
  expect(savedScore()).toMatchObject({ id, title: 'Vue mer', score: 66 });
  expect(savedScore()).toBe(savedScore());
  saveScore(null);
  expect(savedScore()).toBeNull();
});
it('ignores an old, broken or strange value', () => {
  const value = { id, key, title: 't', score: 50, at: 1000 };
  expect(parseSaved(JSON.stringify(value), 2000)).toEqual(value);
  expect(parseSaved(JSON.stringify(value), 1000 + 31 * 86400000)).toBeNull();
  expect(parseSaved(JSON.stringify({ ...value, id: '../admin' }), 2000)).toBeNull();
  for (const raw of [null, '', '{', '[]', 'null']) expect(parseSaved(raw)).toBeNull();
});
it('works when the browser blocks storage', () => {
  vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); }, removeItem: () => {} });
  expect(() => saveScore({ id, key, title: '', score: 1 })).not.toThrow();
  expect(savedScore()).toBeNull();
});
it('sends the order before the analysis, so a cut connection can be recovered', async () => {
  const order = { id, key, number: 'AUD-1', amount: 490 }, seen: unknown[] = [];
  const stream = await withProgress(new Request('https://example.org', { headers: { accept: progressFormat } }), async notify => { notify('analysis'); return Response.json({ ok: true }); }, order);
  await auditResponse(stream, stage => seen.push(stage), next => seen.push(next));
  expect(seen).toEqual([order, 'analysis']);
});
it('asks only what is still unknown', () => {
  expect(waitingQuestions({ arrival: true, nightlyPrice: '700', bookedNights: '12', priced: true })).toEqual(['instantBook', 'minNights', 'calendarMonths', 'cancellation']);
  expect(waitingQuestions({ arrival: false, nightlyPrice: '', bookedNights: '', priced: true })).toEqual(['instantBook', 'selfCheckin', 'minNights', 'calendarMonths', 'cancellation', 'nightlyPrice', 'bookedNights']);
  expect(waitingQuestions({ arrival: true, nightlyPrice: '', bookedNights: '', priced: false })).not.toContain('nightlyPrice');
});
