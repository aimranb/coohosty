import type { Progress } from '@/lib/listing-progress';
import 'server-only';
import { db } from '@/lib/db';
import { listingCriteria } from '@/lib/audit-tools';
import { buildAudit, marketContext, ownerLevels, type ListingAuditData, type ModelOutput } from '@/lib/listing-audit';
import { airbnbRoomUrl, listingPhotos, type ListingSnapshot } from './listing-reader';
import { auditModel, generateAudit } from './listing-audit-ai';
import { digest } from './security';

type Grade = ModelOutput['criteria'][number];
type Grades = Record<string, Grade['level']>;
type Gallery = Awaited<ReturnType<typeof listingPhotos>>;

export function observedGrades(data: ListingAuditData, snapshot: ListingSnapshot | null, gallery: Gallery) {
  const facts = new Map<string, Pick<Grade, 'level' | 'observation'> & { fix?: string }>();
  function set(id: string, level: Grade['level'], observation: string, fix?: string) {
    facts.set(id, fix ? { level, observation, fix } : { level, observation });
  }
  if (!data.images.length) {
    for (const id of ['instant', 'calendar', 'cancellation', 'price']) set(id, 'unknown', 'Réglage non renseigné.');
    if (!gallery.some(p => p.number === 1)) set('cover', 'unknown', 'Photo de couverture non reçue.');
  }
  for (const [id, value] of Object.entries(ownerLevels(data))) if (value) facts.set(id, value);
  const c = marketContext(data).comparison;
  if (data.nightlyPrice !== null && c?.local && data.bedrooms <= 1) {
    const price = data.nightlyPrice;
    const inside = price >= c.low && price <= c.high;
    // Une largeur interquartile au-delà de la fourchette indique un grand écart.
    const distance = Math.max(c.low - price, price - c.high);
    set('price', inside ? 'ok' : distance > c.high - c.low ? 'ko' : 'mid',
      `${price} MAD indiqués. Fourchette de ${c.low} à ${c.high} MAD à ${c.name}, frais inclus. Vérifiez les dates et les frais.`);
  } else if (data.nightlyPrice !== null && c && data.city === 'Casablanca') {
    // Repère indicatif (taille ajustée ou secteur hors étude) : jamais « ko », un écart reste « à vérifier ».
    const price = data.nightlyPrice;
    set('price', price >= c.low && price <= c.high ? 'ok' : 'mid',
      `${price} MAD indiqués. Repère indicatif de ${c.low} à ${c.high} MAD (${c.name}, ajusté selon la taille), frais inclus. Vérifiez les dates et les frais.`);
  } else if (data.nightlyPrice && data.city !== 'other' && data.city !== 'Casablanca') {
    facts.delete('price'); // Comparaison qualitative hors de l’étude locale.
  }
  const rating = snapshot?.rating ?? data.rating;
  const reviews = snapshot?.reviews ?? data.reviews;
  if (reviews !== null && (reviews === 0 || rating !== null) && (!data.images.length || snapshot)) {
    const weakest = snapshot?.categories.slice().sort((a,b) => a.value - b.value)[0];
    const warning = snapshot?.highlights.some(item => /10\s*%.*moins appréci|bottom 10/i.test(item));
    // Une annonce marquée « Nouveau » sans avis n'est pas pénalisée : Airbnb la met souvent en avant au début
    // (relevé du 20 décembre 2026 : 3 des 4 premières annonces de la 1re page étaient nouvelles, sans avis).
    const fresh = !reviews && !warning && snapshot?.newListing === true;
    const level = fresh ? 'mid' : warning || !reviews || (rating ?? 0) < 4.5 ? 'ko' :
      reviews < 10 || (rating ?? 0) < 4.8 || (weakest && weakest.value < 4.7) ? 'mid' : 'ok';
    set('reviews', level, fresh ? 'Nouvelle annonce, encore sans avis.' : [`${reviews} avis`, rating && `${rating}/5`, weakest && `${weakest.label} ${weakest.value}/5`, warning && 'Alerte de classement'].filter(Boolean).join(' · '),
      fresh ? 'Obtenez vite les 3 à 5 premiers avis : ménage irréprochable, arrivée simple, message après le départ pour demander un avis. La mise en avant des nouvelles annonces ne dure pas.' : undefined);
  }
  if (snapshot) {
    const n = snapshot.photos;
    if (n && (n < 25 || !gallery.length)) set('photos', n < 15 ? 'ko' : n < 25 ? 'mid' : 'unknown', `${n} photos publiées, ${gallery.length} vues analysées. La couverture est évaluée séparément.`);
    const amenities = new Set(snapshot.amenities);
    if (amenities.size) {
      const smoke = snapshot.missing.some(a => /fumée|smoke alarm/i.test(a));
      set('amenities', amenities.size < 25 ? 'ko' : amenities.size < 35 || smoke ? 'mid' : 'ok',
        `${amenities.size} équipements cochés.${smoke ? ' Détecteur de fumée indiqué absent.' : ''}`);
    }
    if (snapshot.amenities.some(a => /^(arrivée autonome|self check-in)$/i.test(a))) set('selfcheckin', 'ok', 'Arrivée autonome indiquée.');
    else if (snapshot.missing.some(a => /^arrivée autonome$/i.test(a))) set('selfcheckin', 'ko', 'Arrivée autonome indiquée indisponible.');
  }
  return facts;
}

// Même contenu, même barème. Les réglages déclarés sont appliqués séparément.
// Les coordonnées, les photos et le texte généré ne sont jamais mis en cache.
export function evidenceKey(data: ListingAuditData, snapshot: ListingSnapshot | null, gallery: Gallery) {
  return digest(JSON.stringify([
    'score-2', airbnbRoomUrl(data.listingUrl) ?? data.listingUrl, data.city, data.cityOther, data.areaId,
    data.areaOther, data.city === 'Casablanca' ? null : data.nightlyPrice, data.type, data.bedrooms, data.title, data.description, data.rating, data.reviews,
    snapshot && { ...snapshot, photoUrls: snapshot.photoUrls.map(url => url.split('?')[0]) },
    gallery.map(p => [p.number, digest(p.data)]), data.images.map(image => digest(image.data)),
  ]));
}

export async function stableOutput(data: ListingAuditData, snapshot: ListingSnapshot | null, gallery: Gallery, output: ModelOutput) {
  const facts = observedGrades(data, snapshot, gallery);
  const raw = new Map(output.criteria.map(item => [item.id, item]));
  const levels: Grades = {};
  for (const { id } of listingCriteria) {
    const item = raw.get(id);
    if (!item && !facts.has(id)) throw new Error('Incomplete audit');
    if (item && !facts.has(id)) levels[id] = item.level;
  }
  const fingerprint = evidenceKey(data, snapshot, gallery);
  // Si la table n'existe pas encore (migration en attente), l'audit continue sans mémoire des niveaux.
  let previous: Grades = levels;
  try {
    const row = await db.listingGrade.upsert({
      where: { fingerprint }, create: { fingerprint, levels: JSON.stringify(levels) },
      update: { fingerprint }, select: { levels: true },
    });
    previous = JSON.parse(row.levels);
  } catch {
    console.error('Listing grades unavailable, using this assessment only');
  }
  const limit = marketContext(data).comparison;
  const criteria = listingCriteria.map(item => {
    const fact = facts.get(item.id);
    const model = raw.get(item.id);
    const level = fact?.level ?? previous[item.id] ?? levels[item.id] ?? 'unknown';
    const same = model?.level === level;
    const priceFix = item.id === 'price' && limit && data.nightlyPrice && level !== 'ok'
      ? (data.nightlyPrice > limit.high
        ? `Vérifiez les frais et les dates puis testez un prix entre ${limit.low} et ${limit.high} MAD, autour de ${limit.base} MAD. Suivez les réservations avant un nouvel ajustement.`
        : `Vérifiez les frais et la demande. Si le calendrier se remplit, rapprochez-vous de ${limit.low} MAD par paliers de 12 % maximum.`)
      : '';
    const fallback = level === 'unknown' ? 'Non visible' : item.levels[level];
    return {
      id: item.id, level,
      observation: fact?.observation || (same && model?.observation) || fallback,
      fix: level === 'ok' || level === 'unknown' ? '' : priceFix || fact?.fix || (same && model?.fix) || item.fix,
    };
  });
  return { ...output, criteria };
}

export async function evaluateListing(data: ListingAuditData, snapshot: ListingSnapshot | null, notify?: Progress) {
  notify?.('photos');
  const gallery = snapshot ? await listingPhotos(snapshot.photoUrls, snapshot.photoNumbers) : [];
  // Photos, marché et recommandations font partie de la même requête au modèle.
  notify?.('analysis');
  const output = await generateAudit(data, snapshot ? { snapshot, photos: gallery } : null);
  notify?.('report');
  const graded = await stableOutput(data, snapshot, gallery, output);
  const audit = buildAudit(data, graded, auditModel());
  if (snapshot) audit.photosChecked = gallery.length;
  return audit;
}
