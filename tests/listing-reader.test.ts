import { afterEach, describe, expect, it, vi } from 'vitest';
import { airbnbRoomUrl, listingPhotos, parseListingPage, plainText, readListing, snapshotBrief } from '@/server/listing-reader';
import { userPrompt } from '@/server/listing-audit-ai';
import { listingAuditSchema } from '@/lib/listing-audit';

// Même forme que la page d'une vraie annonce Airbnb (relevée en décembre 2026), raccourcie.
const ugc = (text: string) => ({ localizedString: text, source: text });
const node = {
  __typename: 'DemandStayListing', personCapacity: 2, isNewListing: false,
  listingRatingStats: { overallRatingStats: { ratingCount: '61', ratingAverage: 4.79 }, categoryRatingStats: [
    { categoryTypeA: 'CHECKIN', value: { ratingAverage: 4.75 } }, { categoryTypeA: 'CLEANLINESS', value: { ratingAverage: 4.89 } }] },
  pdpPresentation: {
    title: { content: ugc('Luxe et Confort à Gauthier apt Belle Vue #61') },
    descriptions: { longDescriptionHtml: ugc('Appartement neuf à Gauthier<br /><br /><b>Le logement</b><br />Balcon avec vue &amp; parking.') },
    overview: { items: ['2 voyageurs', '1 chambre', '1 lit', '1,5 salles de bain'] },
    highlights: [{ headline: { ugcContent: ugc('Près de la Villa des Arts') } }, { headline: { localizedContent: 'Hôte : Hinde' } }],
    heroMedia: { edges: Array.from({ length: 82 }, (_, index) => ({ node: { image: { uri: `https://a0.muscache.com/im/pictures/hosting/${index}.jpeg`, tags: [{ name: index % 3 ? 'Bedroom' : 'Living_room' }] } } })) },
    amenities: { seeAllAmenitiesGroups: [
      { title: 'Services', amenities: [{ title: 'Arrivée autonome', available: true }, { title: 'Serrure connectée', available: true }] },
      { title: 'Parking', amenities: [{ title: 'Stationnement gratuit sur place', available: true }] },
      { title: 'Non inclus', amenities: [{ title: 'Détecteur de fumée', available: false }] }] },
    quality: { isGuestFavorite: false, reviewTags: [{ localizedName: 'Arrivée', count: 9, summary: ugc('Quelques arrivées compliquées.') }] },
    hostInfo: { responseRateText: 'Taux de réponse : 99 %', responseTimeText: "Répond dans l'heure", passportData: { isSuperhost: false } },
    rules: { groupItems: [{ items: [{ title: 'Pas d’animaux' }] }] },
    safetyAndProperty: { groupItems: [{ items: [{ title: 'Aucune indication de la présence d’un détecteur de fumée' }] }] },
  },
};
const page = (state: unknown) => `<html><head><script id="data-deferred-state-0" type="application/json">${JSON.stringify(state)}</script></head></html>`;
const html = page({ niobeClientData: [['StaysPdpSections', { data: { node } }]] });

afterEach(() => { vi.unstubAllGlobals(); });

describe('listing reader', () => {
  it('only reads Airbnb room links, through one canonical address', () => {
    expect(airbnbRoomUrl('https://fr.airbnb.ma/rooms/1506501235400973226?adults=2&check_in=2027-01-13')).toBe('https://www.airbnb.fr/rooms/1506501235400973226');
    expect(airbnbRoomUrl('https://www.airbnb.com/rooms/plus/12345')).toBe('https://www.airbnb.fr/rooms/12345');
    expect(airbnbRoomUrl('https://www.airbnb.fr/s/Casablanca/homes')).toBeNull();
    expect(airbnbRoomUrl('https://airbnb.com.evil.example/rooms/12345')).toBeNull();
    expect(airbnbRoomUrl('https://www.booking.com/hotel/ma/x.html')).toBeNull();
  });
  it('reads the title, photos, amenities, ratings, reviews and rules', () => {
    const snapshot = parseListingPage(html)!;
    expect(snapshot.title).toBe('Luxe et Confort à Gauthier apt Belle Vue #61');
    expect(snapshot.description).toBe('Appartement neuf à Gauthier\n\nLe logement\nBalcon avec vue & parking.');
    expect([snapshot.photos, snapshot.photoUrls.length, snapshot.photoRooms[0]]).toEqual([82, 10, 'chambre (54)']);
    expect(snapshot.amenities).toEqual(['Arrivée autonome', 'Serrure connectée', 'Stationnement gratuit sur place']);
    expect(snapshot.missing).toEqual(['Détecteur de fumée']);
    expect([snapshot.rating, snapshot.reviews, snapshot.capacity]).toEqual([4.79, 61, 2]);
    expect(snapshot.categories).toEqual([{ label: 'Arrivée', value: 4.75 }, { label: 'Propreté', value: 4.89 }]);
    expect(snapshot.highlights).toEqual(['Près de la Villa des Arts', 'Hôte : Hinde']);
    expect([snapshot.responseRate, snapshot.superhost, snapshot.guestFavorite]).toEqual(['Taux de réponse : 99 %', false, false]);
    expect(snapshot.reviewThemes[0]).toEqual({ label: 'Arrivée', count: 9, summary: 'Quelques arrivées compliquées.' });
  });
  it('reads the position published by Airbnb, and does without it', () => {
    expect(parseListingPage(html)!.position).toBeUndefined();
    const located = (extra: object, pdp: object = {}) => parseListingPage(page({ data: { node: { ...node, ...extra, pdpPresentation: { ...node.pdpPresentation, ...pdp } } } }))!.position;
    expect(located({ location: { coordinate: { latitude: 33.6044, longitude: -7.65499 } } })).toEqual({ lat: 33.6044, lng: -7.65499 });
    expect(located({}, { location: { latitude: 33.5, longitude: -7.6 } })).toEqual({ lat: 33.5, lng: -7.6 });
    expect(located({ location: { coordinate: { latitude: null, longitude: null } } })).toBeUndefined();
  });
  it('gives up on pages it does not understand', () => {
    expect(parseListingPage('<html>Accès refusé</html>')).toBeNull();
    expect(parseListingPage(page({ niobeClientData: [] }))).toBeNull();
    expect(parseListingPage('<script id="data-deferred-state-0">{not json</script>')).toBeNull();
    expect(plainText('A<br/>B &amp; C<p>D</p>')).toBe('A\nB & C\nD');
  });
  it('tells Claude what was read and what the page cannot show', () => {
    const snapshot = parseListingPage(html)!;
    const brief = snapshotBrief(snapshot, 4);
    for (const text of ['Photos : 82 au total', 'Équipements cochés (3)', 'non inclus : Détecteur de fumée', 'Arrivée 4,75', 'Les 4 premières photos', 'réservation instantanée, prix, calendrier']) expect(brief).toContain(text);
    const data = listingAuditSchema.parse({ listingUrl: 'https://www.airbnb.fr/rooms/1506501235400973226', city: 'Casablanca', areaId: 'gauthier', type: 'apartment', bedrooms: '1', fullName: 'Samir', phone: '+212600000000', consent: true, locale: 'fr', submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d', honeypot: '' });
    const prompt = userPrompt(data, snapshot, 4);
    expect(prompt).toContain('Titre actuel : Luxe et Confort');
    expect(prompt).toContain('Aucune capture d’écran');
    expect(prompt).not.toContain('Description actuelle : (non fournie)');
  });
  it('fetches only the Airbnb page, and returns null when Airbnb refuses', async () => {
    const fetchMock = vi.fn(async () => new Response(html, { status: 200, headers: { 'content-type': 'text/html' } }));
    vi.stubGlobal('fetch', fetchMock);
    expect((await readListing('https://www.airbnb.com/rooms/1506501235400973226?adults=2'))?.photos).toBe(82);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe('https://www.airbnb.fr/rooms/1506501235400973226');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('blocked', { status: 403 })));
    expect(await readListing('https://www.airbnb.fr/rooms/1506501235400973226')).toBeNull();
    expect(await readListing('https://www.booking.com/hotel/ma/x.html')).toBeNull();
  });
  it('downloads the first photos from Airbnb’s image server only', async () => {
    const fetchMock = vi.fn(async () => new Response(new Uint8Array([255, 216, 255, 1]), { status: 200, headers: { 'content-type': 'image/jpeg' } }));
    vi.stubGlobal('fetch', fetchMock);
    const photos = await listingPhotos(['https://a0.muscache.com/im/pictures/a.jpeg', 'https://evil.example/b.jpeg', 'http://a0.muscache.com/c.jpeg']);
    expect(photos).toEqual([{ mediaType: 'image/jpeg', data: Buffer.from([255, 216, 255, 1]).toString('base64') }]);
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe('https://a0.muscache.com/im/pictures/a.jpeg?im_w=720');
  });
});
