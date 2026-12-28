import 'server-only';

import type { Position } from '@/config/casablanca-places';

// Lecture de la page publique d'une annonce Airbnb, à partir du lien que le propriétaire colle dans le formulaire.
// Une seule page, celle de son annonce, lue comme un voyageur la verrait. Si Airbnb refuse ou si la page change de
// format, la lecture renvoie null et le formulaire demande les captures d'écran à la place.

export type ListingSnapshot = {
  title: string;
  description: string;
  overview: string[];
  highlights: string[];
  photos: number;
  photoUrls: string[];
  photoNumbers?: number[];
  photoRooms: string[];
  amenities: string[];
  missing: string[];
  rating: number | null;
  reviews: number | null;
  categories: { label: string; value: number }[];
  reviewThemes: { label: string; count: number; summary: string }[];
  guestFavorite: boolean;
  superhost: boolean;
  newListing: boolean;
  responseRate: string;
  responseTime: string;
  rules: string[];
  safety: string[];
  capacity: number | null;
  // Position publiée par Airbnb (à quelques centaines de mètres près), absente si la page ne la donne pas.
  position?: Position;
  // Couchages déclarés pièce par pièce : « Chambre 1 : 2 lits doubles » (absent si la page ne les donne pas).
  beds?: string[];
};

const MAX_HTML = 4_000_000;
const MAX_PHOTO_BYTES = 600_000;
const MAX_PHOTOS = 10;

// Conserver le début du carrousel, puis une vue de chaque nouvelle pièce.
// Compléter avec des vues réparties dans le reste de la galerie.
export function gallerySample(images: { url: string; room: string }[]) {
  const chosen = new Set<number>();
  const seen = new Set<string>();
  const rooms = new Set<string>();
  function pick(i: number) {
    const image = images[i];
    if (!image || chosen.size >= MAX_PHOTOS) return;
    const key = image.url.split('?')[0];
    if (seen.has(key)) return;
    seen.add(key);
    chosen.add(i);
    if (image.room) rooms.add(image.room);
  }
  for (let i = 0; i < 4; i++) pick(i);
  images.forEach(({ room }, i) => { if (room && !rooms.has(room)) pick(i); });
  const gaps = MAX_PHOTOS - chosen.size;
  for (let i = 1; i <= gaps; i++) pick(Math.round(3 + (images.length - 4) * i / gaps));
  images.forEach((_, i) => pick(i));
  return [...chosen].sort((a, b) => a - b);
}

/** Lien canonique d'une annonce Airbnb (https://www.airbnb.fr/rooms/<id>), ou null si ce n'est pas une annonce Airbnb. */
export function airbnbRoomUrl(url: string) {
  try {
    const parsed = new URL(url);
    if (!/(^|\.)airbnb\.[a-z.]{2,8}$/.test(parsed.hostname.toLowerCase())) return null;
    const id = parsed.pathname.match(/\/rooms\/(?:plus\/)?(\d{3,25})(?:\/|$)/)?.[1];
    return id ? `https://www.airbnb.fr/rooms/${id}` : null;
  } catch { return null; }
}

const AIRBNB_HOST = /(^|\.)(airbnb\.[a-z.]{2,8}|abnb\.me)$/;
const roomIn = (text: string) => text.match(/\/rooms\/(?:plus\/)?(\d{3,25})(?!\d)/)?.[1] ?? text.match(/%2Frooms%2F(?:plus%2F)?(\d{3,25})(?!\d)/i)?.[1];
/**
 * Retrouve l'annonce derrière un lien court partagé depuis l'application (abnb.me/…, airbnb.fr/l/…, /slink/…, /h/…).
 * Chaque redirection est vérifiée : seules les adresses d'Airbnb sont suivies. Null si l'annonce n'est pas retrouvée.
 */
export async function resolveRoomUrl(url: string): Promise<string | null> {
  const direct = airbnbRoomUrl(url);
  if (direct) return direct;
  const found = (id?: string) => id ? `https://www.airbnb.fr/rooms/${id}` : null;
  try {
    let next = new URL(url);
    for (let hop = 0; hop < 6; hop++) {
      next.protocol = 'https:';
      if (!AIRBNB_HOST.test(next.hostname.toLowerCase()) || next.port) return null;
      const response = await fetch(next, { headers: HEADERS, redirect: 'manual', signal: AbortSignal.timeout(8_000), cache: 'no-store' });
      const location = response.headers.get('location');
      if (location) {
        await response.body?.cancel();
        const id = roomIn(location);
        if (id) return found(id);
        next = new URL(location, next);
        continue;
      }
      if (!response.ok) return null;
      // Page intermédiaire : l'adresse officielle de l'annonce est dans l'en-tête de la page.
      const html = (await readCapped(response, MAX_HTML))?.toString('utf8') ?? '';
      const tags = html.match(/<(?:link|meta)\b[^>]*>/gi)?.filter(tag => /canonical|og:url|al:(?:ios|android|web):url|refresh/i.test(tag)) ?? [];
      return found(tags.map(roomIn).find(Boolean) ?? html.match(/airbnb:\/\/rooms\/(\d{3,25})/)?.[1]);
    }
  } catch { /* lien expiré ou Airbnb injoignable */ }
  return null;
}

/** Photo de couverture en taille moyenne, seulement si elle vient du serveur d'images d'Airbnb. */
export function coverUrl(url: string | undefined) {
  try {
    const parsed = new URL(url ?? '');
    return parsed.protocol === 'https:' && /(^|\.)muscache\.com$/.test(parsed.hostname) ? `${parsed.origin}${parsed.pathname}?im_w=720` : null;
  } catch { return null; }
}

/** Ce que le propriétaire n'a plus à saisir : chambres et type lus dans le résumé et le titre de l'annonce. */
export function listingBasics(snapshot: Pick<ListingSnapshot, 'overview' | 'title'>) {
  const rooms = snapshot.overview.map(item => item.match(/(\d+)\s*(?:chambres?|bedrooms?)\b/i)?.[1]).find(Boolean);
  const text = snapshot.title.toLowerCase();
  // Airbnb affiche « 1 chambre » pour beaucoup de studios : le titre de l'hôte décide.
  const studio = !rooms ? /\bstudio\b|ستوديو|استوديو/.test(text) || snapshot.overview.some(item => /studio/i.test(item)) : Number(rooms) <= 1 && /\bstudio\b|ستوديو|استوديو/.test(text);
  const type = studio ? 'studio' as const : /\bvilla\b/.test(text) ? 'villa' as const : /\briad\b/.test(text) ? 'riad' as const : 'apartment' as const;
  return { type, bedrooms: studio ? 0 : rooms ? Math.min(6, Number(rooms)) : null };
}

type Json = Record<string, unknown>;
const obj = (value: unknown): Json | null => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : null);
const arr = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const str = (value: unknown) => (typeof value === 'string' ? value : '');
const at = (value: unknown, ...path: string[]) => path.reduce<unknown>((current, key) => obj(current)?.[key], value);
const ugc = (value: unknown) => str(at(value, 'localizedString')) || str(at(value, 'source'));

// Texte écrit par l'hôte. Airbnb traduit le titre et la description pour chaque visiteur : on note l'original, pas la traduction.
const written = (value: unknown) => str(at(value, 'source')) || str(at(value, 'localizedString'));

const CATEGORY_LABELS: Record<string, string> = { CLEANLINESS: 'Propreté', ACCURACY: 'Exactitude', CHECKIN: 'Arrivée', COMMUNICATION: 'Communication', LOCATION: 'Emplacement', VALUE: 'Qualité-prix' };
const ROOM_LABELS: Record<string, string> = { Living_room: 'séjour', Bedroom: 'chambre', Kitchen: 'cuisine', Full_bathroom: 'salle de bain', Half_bathroom: 'toilettes', Dining_room: 'salle à manger', 'Balcony/Deck/Porch': 'balcon ou terrasse', Patio: 'patio', Exterior: 'extérieur', Pool: 'piscine', Laundry_room: 'buanderie', Garden: 'jardin', Gym: 'salle de sport', Workspace: 'espace de travail' };

/** Texte simple à partir du HTML de la description Airbnb. */
export function plainText(html: string) {
  return html.replace(/<br\s*\/?>/gi, '\n').replace(/<\/?(p|div|li)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function findListingNode(root: unknown): Json | null {
  const seen = new Set<unknown>();
  const stack: unknown[] = [root];
  while (stack.length) {
    const current = stack.pop();
    if (!current || typeof current !== 'object' || seen.has(current)) continue;
    seen.add(current);
    const node = obj(current);
    if (node && obj(node.pdpPresentation)) return node;
    for (const value of Array.isArray(current) ? current : Object.values(current)) if (value && typeof value === 'object') stack.push(value);
  }
  return null;
}

/** Lit les informations utiles de la page d'une annonce Airbnb. Renvoie null si la page n'a pas le format attendu. */
export function parseListingPage(html: string): ListingSnapshot | null {
  const raw = html.match(/<script[^>]*id="data-deferred-state-0"[^>]*>([\s\S]*?)<\/script>/)?.[1];
  if (!raw) return null;
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return null; }
  const node = findListingNode(data);
  const pdp = obj(node?.pdpPresentation);
  if (!node || !pdp) return null;
  const title = written(at(pdp, 'title', 'content'));
  if (!title) return null;

  const edges = arr(at(pdp, 'heroMedia', 'edges'));
  const images = edges.map(edge => obj(at(edge, 'node', 'image'))).filter((image): image is Json => Boolean(image && str(image.uri)));
  const sample = gallerySample(images.map(image => ({ url: str(image.uri), room: str(at(arr(image.tags)[0], 'name')) })));
  const rooms = new Map<string, number>();
  for (const image of images) for (const tag of arr(image.tags).slice(0, 1)) { const name = ROOM_LABELS[str(at(tag, 'name'))]; if (name) rooms.set(name, (rooms.get(name) ?? 0) + 1); }

  const amenities: string[] = []; const missing: string[] = [];
  for (const group of arr(at(pdp, 'amenities', 'seeAllAmenitiesGroups'))) for (const item of arr(at(group, 'amenities'))) {
    const name = str(at(item, 'title')).trim();
    if (name) (at(item, 'available') === false ? missing : amenities).push(name);
  }

  const stats = at(node, 'listingRatingStats') ?? at(pdp, 'quality', 'listingRatingStats');
  const average = Number(at(stats, 'overallRatingStats', 'ratingAverage'));
  const count = Number(str(at(stats, 'overallRatingStats', 'ratingCount')) || at(stats, 'overallRatingStats', 'ratingCount'));
  const categories = arr(at(node, 'listingRatingStats', 'categoryRatingStats'))
    .map(item => ({ label: CATEGORY_LABELS[str(at(item, 'categoryTypeA'))] ?? '', value: Number(at(item, 'value', 'ratingAverage')) }))
    .filter(item => item.label && Number.isFinite(item.value) && item.value > 0);
  if (!categories.length) for (const item of arr(at(pdp, 'quality', 'categoryRatings'))) {
    const value = Number(str(at(item, 'localizedRating')).replace(',', '.'));
    const label = CATEGORY_LABELS[str(at(item, 'categoryType'))] ?? str(at(item, 'label'));
    if (label && Number.isFinite(value) && value > 0) categories.push({ label, value });
  }
  const groups = (value: unknown) => arr(at(value, 'groupItems')).flatMap(group => arr(at(group, 'items')).map(item => str(at(item, 'title')).trim()).filter(Boolean));

  const coordinate = [at(node, 'location', 'coordinate'), at(pdp, 'location')].map(value => ({ lat: Number(at(value, 'latitude') ?? NaN), lng: Number(at(value, 'longitude') ?? NaN) }))
    .find(value => Number.isFinite(value.lat) && Number.isFinite(value.lng) && Math.abs(value.lat) <= 90 && Math.abs(value.lng) <= 180 && (value.lat || value.lng));

  return {
    title,
    description: plainText(written(at(pdp, 'descriptions', 'longDescriptionHtml'))).slice(0, 6000),
    overview: arr(at(pdp, 'overview', 'items')).map(str).filter(Boolean),
    highlights: arr(pdp.highlights).map(item => ugc(at(item, 'headline', 'ugcContent')) || str(at(item, 'headline', 'localizedContent'))).filter(Boolean),
    photos: images.length,
    photoUrls: sample.map(index => str(images[index].uri)),
    photoNumbers: sample.map(index => index + 1),
    photoRooms: [...rooms].sort((a, b) => b[1] - a[1]).map(([name, total]) => `${name} (${total})`),
    amenities, missing,
    rating: Number.isFinite(average) && average > 0 ? average : null,
    reviews: Number.isFinite(count) && count >= 0 ? count : null,
    categories,
    reviewThemes: arr(at(pdp, 'quality', 'reviewTags')).map(item => ({ label: str(at(item, 'localizedName')), count: Number(at(item, 'count')) || 0, summary: ugc(at(item, 'summary')) })).filter(item => item.label),
    guestFavorite: at(pdp, 'quality', 'isGuestFavorite') === true,
    superhost: at(pdp, 'hostInfo', 'passportData', 'isSuperhost') === true,
    newListing: node.isNewListing === true || at(pdp, 'quality', 'isNewListing') === true,
    responseRate: str(at(pdp, 'hostInfo', 'responseRateText')),
    responseTime: str(at(pdp, 'hostInfo', 'responseTimeText')),
    rules: groups(pdp.rules), safety: groups(pdp.safetyAndProperty),
    beds: arr(at(pdp, 'sleepingArrangements', 'stops')).map(stop => ({ room: str(at(stop, 'name')), text: arr(at(stop, 'description', 'descriptions')).map(item => str(at(item, 'text'))).filter(Boolean).join(', ') })).filter(item => item.text).map(item => `${item.room || 'Pièce'} : ${item.text}`),
    ...(coordinate ? { position: coordinate } : {}),
    capacity: Number.isFinite(Number(pdp.personCapacity ?? node.personCapacity)) ? Number(pdp.personCapacity ?? node.personCapacity) : null,
  };
}

const HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml', 'accept-language': 'fr-FR,fr;q=0.9,en;q=0.8',
};

async function readCapped(response: Response, limit: number) {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = []; let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** Lit l'annonce Airbnb du propriétaire. Renvoie null si ce n'est pas une annonce Airbnb ou si la page n'a pas pu être lue. */
export async function readListing(url: string): Promise<ListingSnapshot | null> {
  const room = airbnbRoomUrl(url);
  if (!room) return null;
  try {
    const response = await fetch(room, { headers: HEADERS, redirect: 'follow', signal: AbortSignal.timeout(12_000), cache: 'no-store' });
    if (!response.ok || !/(^|\.)airbnb\.[a-z.]{2,8}$/.test(new URL(response.url || room).hostname)) return null;
    const body = await readCapped(response, MAX_HTML);
    return body ? parseListingPage(body.toString('utf8')) : null;
  } catch { return null; }
}

/** Télécharge les premières photos de l'annonce (la couverture d'abord) pour que Claude les voie. Les photos illisibles sont ignorées. */
export async function listingPhotos(urls: string[], numbers?: number[]) {
  const photos = await Promise.all(urls.slice(0, MAX_PHOTOS).map(async (url, index) => {
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' || !/(^|\.)muscache\.com$/.test(parsed.hostname)) return null;
      parsed.search = '?im_w=720';
      const response = await fetch(parsed, { redirect: 'error', headers: { 'user-agent': HEADERS['user-agent'], accept: 'image/jpeg,image/*' }, signal: AbortSignal.timeout(8_000) });
      const type = response.headers.get('content-type')?.split(';')[0].trim();
      if (!response.ok || (type !== 'image/jpeg' && type !== 'image/png' && type !== 'image/webp')) return null;
      const body = await readCapped(response, MAX_PHOTO_BYTES);
      return body ? { mediaType: type, data: body.toString('base64'), ...(numbers ? { number: numbers[index] } : {}) } as const : null;
    } catch { return null; }
  }));
  return photos.filter((photo): photo is NonNullable<typeof photo> => photo !== null);
}

const list = (items: string[], empty = 'non indiqué') => (items.length ? items.join(', ') : empty);
/** Résumé de l'annonce lue, pour la consigne envoyée à Claude. */
export function snapshotBrief(snapshot: ListingSnapshot, photosSent: number, numbers = snapshot.photoNumbers?.slice(0, photosSent) ?? []) {
  const attached = photosSent === 0 ? ' Aucune photo de galerie reçue.' : numbers.every((v,i) => v === i + 1)
    ? ` Les ${photosSent} premières photos (la 1re est la couverture) sont jointes ci-dessus.`
    : ` Photos jointes dans l’ordre : n° ${numbers.join(', ')}. ${numbers.includes(1) ? 'La n° 1 est la couverture.' : 'Couverture non reçue.'}`;
  return ['Données lues sur la page publique de l’annonce (fiables, à utiliser en priorité sur les captures) :',
    `- Titre : ${snapshot.title} (${snapshot.title.length} caractères)`,
    `- Résumé : ${list(snapshot.overview)}${snapshot.capacity ? `, ${snapshot.capacity} voyageurs au plus` : ''}`,
    `- Photos : ${snapshot.photos} au total. Pièces repérées par Airbnb : ${list(snapshot.photoRooms)}.${attached}`,
    ...(snapshot.beds?.length ? [`- Couchages déclarés sur Airbnb : ${snapshot.beds.join(' ; ')}`] : []),
    `- Équipements cochés (${snapshot.amenities.length}) : ${list(snapshot.amenities)}`,
    `- Équipements indiqués comme non inclus : ${list(snapshot.missing, 'aucun')}`,
    `- Note : ${snapshot.rating ?? 'aucune'} sur ${snapshot.reviews ?? 0} avis.${snapshot.newListing ? ' Annonce marquée « Nouveau ».' : ''} Notes par catégorie : ${list(snapshot.categories.map(item => `${item.label} ${item.value.toFixed(2).replace('.', ',')}`), 'non visibles')}`,
    `- Badges : ${[snapshot.guestFavorite && 'Coup de cœur voyageurs', snapshot.superhost && 'Superhôte'].filter(Boolean).join(', ') || 'aucun'}`,
    `- Ce que disent les avis (résumé d’Airbnb) : ${list(snapshot.reviewThemes.map(item => `${item.label} (${item.count} mentions)${item.summary ? ` : ${item.summary}` : ''}`), 'non disponible')}`,
    `- Points mis en avant par Airbnb : ${list(snapshot.highlights)}`,
    `- Hôte : ${list([snapshot.responseRate, snapshot.responseTime].filter(Boolean))}`,
    `- Règles : ${list(snapshot.rules)}. Sécurité : ${list(snapshot.safety)}`,
    '- Non lisibles sur la page publique : réservation instantanée, prix, calendrier et séjour minimum, conditions d’annulation. Servez-vous des réglages et du prix indiqués par le propriétaire ; sans eux ni capture, mettez ces critères en « unknown ».',
    `- Description actuelle :\n${snapshot.description || '(vide)'}`].join('\n');
}
