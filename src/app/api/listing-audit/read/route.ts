import { NextResponse } from 'next/server';
import { z } from 'zod';
import { areaFromName, suggestArea } from '@/config/casablanca-areas';
import { cityAt, placeAt } from '@/config/casablanca-places';
import { cleanListingUrl, readableLink } from '@/lib/listing-audit';
import { arrivalSignal } from '@/lib/listing-signals';
import { coverUrl, listingBasics, readListing, resolveRoomUrl } from '@/server/listing-reader';
import { rateLimit, READS_PER_HOUR } from '@/server/rate-limit';
import { readJson, requestIp, sameOrigin } from '@/server/security';

export const runtime = 'nodejs';
export const maxDuration = 45;

/** Lit l'annonce dès que le lien est collé, pour la montrer au propriétaire et lui éviter des questions. Aucun appel à Claude. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  try {
    const body = z.object({ listingUrl: z.string().max(3000) }).safeParse(await readJson(request).catch(() => null));
    const url = body.success ? cleanListingUrl(body.data.listingUrl) : '';
    if (!readableLink(url)) return NextResponse.json({ error: 'invalid' }, { status: 400 });
    if (!await rateLimit(`listing-read:${requestIp(request)}`, READS_PER_HOUR, 3600)) return NextResponse.json({ error: 'rate' }, { status: 429 });
    const room = await resolveRoomUrl(url);
    const snapshot = room ? await readListing(room) : null;
    if (!room || !snapshot) return NextResponse.json({ error: 'read' }, { status: 422 });
    // La position publiée par Airbnb situe la ville et le quartier. Sans elle, le quartier est proposé seulement quand le titre
    // le nomme sans ambiguïté (« Anfa » désigne plusieurs secteurs).
    const place = snapshot.position ? placeAt(snapshot.position) : null;
    const named = snapshot.position ? null : suggestArea(snapshot.title.replace(/[|·•,–—/()]/g, ' '));
    const area = place ? { id: areaFromName(place.name)?.id ?? '', name: place.name, located: true }
      : named && ['maarif', 'racine', 'gauthier', 'bourgogne'].includes(named.id) ? { id: named.id, name: named.name, located: false } : null;
    return NextResponse.json({ url: room, listing: { title: snapshot.title, cover: coverUrl(snapshot.photoUrls[0]), photos: snapshot.photos, rating: snapshot.rating, reviews: snapshot.reviews, area, city: snapshot.position ? cityAt(snapshot.position) : null, position: snapshot.position ?? null,
      // Arrivée autonome déjà lisible sur la page : on ne pose pas la question au propriétaire.
      arrival: arrivalSignal([...snapshot.amenities, ...snapshot.rules, ...snapshot.highlights], snapshot.missing) !== null, ...listingBasics(snapshot) } });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
