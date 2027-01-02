import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { originFrom } from '@/lib/ad-origin';
import { listingCriteria } from '@/lib/audit-tools';
import { auditPreview, auditResult, buildAudit, cleanListingUrl, completeAudit, contactSchema, listingAuditSchema, notListing, quickAnswersSchema, readableLink, requestComments, requestOrigin, shareLink, type ModelOutput } from '@/lib/listing-audit';
import { checkedListings, rankCorrelation, scoreCheck } from '@/lib/score-check';
import { coverUrl, listingBasics, resolveRoomUrl } from '@/server/listing-reader';
import en from '../messages/en.json';

const base = {
  listingUrl: 'https://www.airbnb.fr/rooms/123456', title: 'Bel appartement', city: 'Casablanca', areaId: 'maarif', type: 'apartment', bedrooms: '1',
  images: [], locale: 'fr', submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d', honeypot: '',
};
const output = (levels: Record<string, 'ok' | 'mid' | 'ko' | 'unknown'>): ModelOutput => ({
  summary: '', strengths: [], titles: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [], pricingAdvice: '', visibilityActions: [],
  criteria: listingCriteria.map(({ id }) => ({ id, level: levels[id] ?? 'ok', observation: 'Vu', fix: 'À faire' })),
});
const answers = (value: object) => quickAnswersSchema.parse(value);
const hidden = { instant: 'unknown', selfcheckin: 'unknown', calendar: 'unknown', cancellation: 'unknown', price: 'unknown' } as const;

describe('links shared from a phone', () => {
  it('keeps the link from a shared sentence and adds https', () => {
    expect(cleanListingUrl('Regarde ce logement : https://www.airbnb.fr/l/AbC12?s=1.')).toBe('https://www.airbnb.fr/l/AbC12?s=1');
    expect(cleanListingUrl(' airbnb.com/rooms/123456 ')).toBe('https://airbnb.com/rooms/123456');
    expect(cleanListingUrl('www.airbnb.co.uk/h/mon-appart')).toBe('https://www.airbnb.co.uk/h/mon-appart');
    expect(cleanListingUrl('bonjour')).toBe('bonjour');
  });
  it('turns a link from the host pages into the public listing', () => {
    for (const path of ['hosting/listings/editor/1234567/details/photo-tour', 'hosting/listings/1234567', 'manage-your-space/1234567/details', 'multicalendar/1234567']) {
      expect(cleanListingUrl(`https://www.airbnb.com/${path}?x=1`)).toBe('https://www.airbnb.com/rooms/1234567');
    }
    expect(cleanListingUrl('https://evil.example/hosting/listings/1234567')).toBe('https://evil.example/hosting/listings/1234567');
  });
  it('spots an Airbnb page that is not a listing, never another platform', () => {
    for (const url of ['https://www.airbnb.fr/s/Casablanca/homes', 'https://www.airbnb.com/', 'https://www.airbnb.com/hosting/reservations']) expect(notListing(url)).toBe(true);
    for (const url of ['https://www.airbnb.fr/rooms/123456', 'https://abnb.me/xYz', 'https://www.booking.com/hotel/ma/x.html', 'bonjour']) expect(notListing(url)).toBe(false);
  });
  it('accepts short Airbnb links without screenshots, not search pages or look-alikes', () => {
    for (const url of ['https://abnb.me/xYz', 'https://www.airbnb.fr/l/AbC', 'https://www.airbnb.com/slink/AbC', 'https://www.airbnb.com/h/mon-appart']) {
      expect(shareLink(url)).toBe(true);
      expect(listingAuditSchema.safeParse({ ...base, title: '', listingUrl: url }).success).toBe(true);
    }
    for (const url of ['https://www.airbnb.fr/s/Casablanca/homes', 'https://abnb.me.evil.example/x', 'https://notabnb.me/x', 'https://abnb.me/']) expect(readableLink(url)).toBe(false);
    expect(shareLink('https://www.airbnb.fr/rooms/123456')).toBe(false);
  });
});

describe('finding the listing behind a short link', () => {
  const fetchMock = vi.fn();
  beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); });
  afterEach(() => vi.unstubAllGlobals());
  const redirect = (location: string) => new Response(null, { status: 302, headers: { location } });
  it('follows Airbnb redirects to the room', async () => {
    fetchMock.mockResolvedValueOnce(redirect('https://www.airbnb.com/l/AbC')).mockResolvedValueOnce(redirect('/rooms/987654?source=share'));
    await expect(resolveRoomUrl('https://abnb.me/xYz')).resolves.toBe('https://www.airbnb.fr/rooms/987654');
    expect(fetchMock.mock.calls.every(call => call[1].redirect === 'manual')).toBe(true);
  });
  it('reads the official address of an intermediate page', async () => {
    fetchMock.mockResolvedValueOnce(new Response('<a href="/rooms/111111"></a><link rel="canonical" href="https://www.airbnb.com/rooms/555555"/>'));
    await expect(resolveRoomUrl('https://www.airbnb.com/h/mon-appart')).resolves.toBe('https://www.airbnb.fr/rooms/555555');
  });
  it('never leaves Airbnb and gives up quietly', async () => {
    fetchMock.mockResolvedValueOnce(redirect('http://169.254.169.254/latest'));
    await expect(resolveRoomUrl('https://abnb.me/xYz')).resolves.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    fetchMock.mockImplementation(async () => redirect('https://abnb.me/loop'));
    await expect(resolveRoomUrl('https://abnb.me/xYz')).resolves.toBeNull();
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(resolveRoomUrl('https://abnb.me/xYz')).resolves.toBeNull();
    await expect(resolveRoomUrl('https://example.com/rooms/1234')).resolves.toBeNull();
  });
  it('reads a direct link without any request', async () => {
    await expect(resolveRoomUrl('https://fr.airbnb.com/rooms/123456?x=1')).resolves.toBe('https://www.airbnb.fr/rooms/123456');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

it('reads the size of the home from the listing', () => {
  expect(listingBasics({ title: 'Villa vue mer', overview: ['8 voyageurs', '4 chambres', '5 lits'] })).toEqual({ type: 'villa', bedrooms: 4 });
  expect(listingBasics({ title: 'Cosy Maarif', overview: ['2 voyageurs', 'Studio', '1 lit'] })).toEqual({ type: 'studio', bedrooms: 0 });
  expect(listingBasics({ title: 'Studio Casa Port', overview: ['2 voyageurs', '1 chambre', '1 lit'] })).toEqual({ type: 'studio', bedrooms: 0 });
  expect(listingBasics({ title: 'Studio + chambre', overview: ['4 voyageurs', '2 chambres'] })).toEqual({ type: 'apartment', bedrooms: 2 });
  expect(listingBasics({ title: 'Appart', overview: [] })).toEqual({ type: 'apartment', bedrooms: null });
  expect(coverUrl('https://a0.muscache.com/im/pictures/x.jpg?aki_policy=large')).toBe('https://a0.muscache.com/im/pictures/x.jpg?im_w=720');
  expect(coverUrl('https://example.com/x.jpg')).toBeNull();
});

describe('analysis first, then the number, then the score', () => {
  const data = listingAuditSchema.parse(base);
  const audit = buildAudit(data, output({ ...hidden, title: 'ko' }), 'test');
  it('analyses without a name or a number, and keeps the score until they are left', () => {
    expect(data).toMatchObject({ fullName: '', phone: '', consent: false });
    expect(contactSchema.safeParse({ fullName: 'A', phone: '12', consent: false }).error?.issues.map(issue => issue.path[0])).toEqual(['fullName', 'phone', 'consent']);
    expect(contactSchema.safeParse({ fullName: 'Samir', phone: '+212 600 000 000', consent: true }).success).toBe(true);
    expect(auditResult(audit, false)).toEqual({ preview: null, teaser: { fixes: audit.fixes.length, photos: audit.photosChecked ?? 0 } });
    expect(auditResult(audit, true)).toMatchObject({ teaser: null, preview: { score: audit.score, topFix: { label: 'Titre', fix: 'À faire' } } });
  });
  it.each(['0612345678', '06 12 34 56 78', '+212 612-345678', '+2120612345678', '00212 612 345 678', '+33 6 12 34 56 78', '+34 612 345 678', '0522 12 34 56', '+1 (415) 555-0132'])('accepts the real number %s', phone => {
    expect(contactSchema.safeParse({ fullName: 'Samir', phone, consent: true }).success).toBe(true);
  });
  it.each(['00000000', '0600000000', '12345', '06 12 34 56', '061234567890', '+212 12 34 56 78', '+212 6123456', 'abcdefghij'])('refuses the false number %s', phone => {
    expect(contactSchema.safeParse({ fullName: 'Samir', phone, consent: true }).error?.issues[0]).toMatchObject({ path: ['phone'], message: 'phone' });
  });
  it('completes the 5 hidden criteria from quick answers', () => {
    expect(auditPreview(audit).coverage).toEqual({ rated: 7, total: 12 });
    expect(auditPreview(audit).ask).toEqual(['instant', 'selfcheckin', 'calendar', 'cancellation', 'price', 'nights']);
    const full = completeAudit(audit, answers({ instantBook: 'no', selfCheckin: 'yes', calendarMonths: '6', minNights: '2', cancellation: 'flexible', nightlyPrice: '620', bookedNights: '12' }));
    expect(auditPreview(full)).toMatchObject({ coverage: { rated: 12, total: 12 }, ask: [] });
    expect(Object.fromEntries(full.criteria.map(item => [item.id, item.level]))).toMatchObject({ instant: 'ko', selfcheckin: 'ok', calendar: 'ok', cancellation: 'ok', price: 'ok' });
    expect(full.score).toBe(85); // 100 points, titre (7) et réservation instantanée (8) perdus
    expect(full.fixes.map(item => item.id)).toEqual(['instant', 'title']);
    expect(full.listing.nightlyPrice).toBe(620);
    expect(audit.criteria.find(item => item.id === 'instant')?.level).toBe('unknown');
  });
  it('never replaces what the site has read', () => {
    const read = buildAudit(data, output({ selfcheckin: 'ok', instant: 'unknown' }), 'test');
    const full = completeAudit(read, answers({ selfCheckin: 'no', instantBook: 'yes' }));
    expect(full.criteria.find(item => item.id === 'selfcheckin')?.level).toBe('ok');
    expect(full.score).toBe(100);
  });
});

describe('knowing which ad works', () => {
  it('keeps a clean origin with the request', () => {
    expect(originFrom('?utm_source=facebook&utm_campaign=score&utm_content=video-1')).toBe('facebook / score / video-1');
    expect(originFrom('?fbclid=abc')).toBe('facebook ou instagram');
    expect(originFrom('?utm_source=<b>x</b>\n')).toBe('bxb');
    expect(originFrom('')).toBe('');
    const data = listingAuditSchema.parse({ ...base, origin: 'facebook / score / video-1' });
    expect(requestOrigin(requestComments(data, en.estimate.fields))).toBe('facebook / score / video-1');
    expect(requestOrigin(requestComments(listingAuditSchema.parse(base), en.estimate.fields))).toBe('');
  });
});

describe('checking the score against real bookings', () => {
  const audits = (pairs: [number, number][]) => pairs.map(([score, nights], index) => {
    const audit = buildAudit(listingAuditSchema.parse({ ...base, listingUrl: `https://www.airbnb.fr/rooms/${1000 + index}`, bookedNights: nights }), output({ title: score < 70 ? 'ko' : 'ok' }), 'test');
    return { ...audit, score };
  });
  it('waits for 10 listings, then says if the score follows reality', () => {
    const rising = Array.from({ length: 10 }, (_, i): [number, number] => [50 + i * 5, 5 + i * 2]);
    expect(scoreCheck(checkedListings(audits(rising.slice(0, 9)))).verdict).toBe('wait');
    const good = scoreCheck(checkedListings(audits(rising)));
    expect(good).toMatchObject({ verdict: 'yes', correlation: 1 });
    expect(good.groups.map(group => group.count)).toEqual([2, 4, 4]);
    expect(good.criteria[0]).toMatchObject({ id: 'title', good: 6, poor: 4, gap: 10 });
    expect(scoreCheck(checkedListings(audits(rising.map(([score], i) => [score, 23 - i * 2])))).verdict).toBe('no');
  });
  it('counts each listing once and ignores missing nights', () => {
    const [one] = audits([[70, 10]]);
    expect(checkedListings([one, one, { ...one, listing: { ...one.listing, url: 'x', bookedNights: null } }])).toHaveLength(1);
    expect(rankCorrelation([1, 1, 1], [1, 2, 3])).toBeNull();
  });
});
