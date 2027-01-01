import type { Progress } from '@/lib/listing-progress';
import 'server-only';
import { db } from '@/lib/db';
import { listingCriteria } from '@/lib/audit-tools';
import { arrivalSignal, bedConflict, cleaningIssue, descriptionSignal, responseSignal, titleSignal, untickedAmenities, untickedText, type Signal } from '@/lib/listing-signals';
import { buildAudit, marketContext, ownerLevels, priceFixText, priceGrade, type ListingAuditData, type ModelOutput } from '@/lib/listing-audit';
import { airbnbRoomUrl, coverUrl, listingPhotos, type ListingSnapshot } from './listing-reader';
import { auditModel, generateAudit } from './listing-audit-ai';
import { digest } from './security';

type Grade = ModelOutput['criteria'][number];
type Grades = Record<string, Grade['level']>;
type Gallery = Awaited<ReturnType<typeof listingPhotos>>;

export function observedGrades(data: ListingAuditData, snapshot: ListingSnapshot | null, gallery: Gallery) {
  const facts = new Map<string, Pick<Grade, 'level' | 'observation' | 'urgent'> & { fix?: string; measured?: number }>();
  function set(id: string, level: Grade['level'], observation: string, extra: { fix?: string; measured?: number; urgent?: true } = {}) {
    facts.set(id, { level, observation, ...extra });
  }
  const signal = (id: string, value: Signal | null) => { if (value) facts.set(id, value); };
  if (!data.images.length) {
    for (const id of ['instant', 'calendar', 'cancellation', 'price']) set(id, 'unknown', 'Réglage non renseigné.');
    if (!gallery.some(p => p.number === 1)) set('cover', 'unknown', 'Photo de couverture non reçue.');
  }
  for (const [id, value] of Object.entries(ownerLevels(data))) if (value) facts.set(id, value);
  const price = priceGrade({ ...data, reviews: data.reviews ?? snapshot?.reviews ?? null }, marketContext(data).comparison);
  if (price) {
    facts.set('price', price);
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
    // Trois avis au moins : une seule remarque sur une annonce toute neuve ne suffit pas pour tout faire passer après.
    const cleaning = snapshot && reviews >= 3 ? cleaningIssue(snapshot.categories, snapshot.reviewThemes) : null;
    set('reviews', cleaning && level === 'ok' ? 'mid' : level, fresh ? 'Nouvelle annonce, encore sans avis.' : [`${reviews} avis`, rating && `${rating}/5`, weakest && `${weakest.label} ${weakest.value}/5`, warning && 'Alerte de classement', cleaning?.value && weakest?.label !== 'Propreté' && `Propreté ${cleaning.value}/5`, cleaning?.summary && `Résumé d’Airbnb : « ${cleaning.summary} »`].filter(Boolean).join(' · '),
      { ...(cleaning ? { urgent: true as const } : {}), fix: fresh ? 'Obtenez vite les 3 à 5 premiers avis : ménage irréprochable, arrivée simple, message après le départ pour demander un avis. La mise en avant des nouvelles annonces ne dure pas.' : undefined, measured: fresh ? 0.5 : warning || !reviews ? 0 : Math.min(1, Math.max(0, ((rating ?? 0) - 4.4) / 0.5)) * (0.6 + 0.4 * Math.min(1, reviews / 10)) });
  }
  if (snapshot) {
    const n = snapshot.photos;
    if (n && (n < 25 || !gallery.length)) set('photos', n < 15 ? 'ko' : n < 25 ? 'mid' : 'unknown', `${n} photos publiées, ${gallery.length} vues analysées. La couverture est évaluée séparément.`, { measured: n / 25 * 0.9 });
    const amenities = new Set(snapshot.amenities);
    if (amenities.size) {
      const unticked = untickedAmenities(`${data.title || snapshot.title} ${data.description || snapshot.description}`, snapshot.amenities);
      const smoke = snapshot.missing.some(a => /fumée|smoke alarm/i.test(a));
      set('amenities', amenities.size < 25 ? 'ko' : amenities.size < 35 || smoke ? 'mid' : 'ok',
        `${amenities.size} équipements cochés.${smoke ? ' Détecteur de fumée indiqué absent.' : ''}${unticked.length ? ` Cités dans votre texte mais non cochés : ${unticked.join(', ').toLowerCase()}.` : ''}`, { measured: Math.min(1, amenities.size / 35) - (smoke ? 0.15 : 0) });
    }
    signal('selfcheckin', arrivalSignal([...snapshot.amenities, ...snapshot.rules, ...snapshot.highlights], snapshot.missing));
    signal('response', responseSignal(snapshot.responseTime, snapshot.responseRate));
  }
  // Titre et description : lus par le site, toujours notés de la même façon. Claude garde le jugement des images.
  signal('title', titleSignal(data.title || snapshot?.title || '', data.city, data.areaOther || marketContext(data).areaName || ''));
  const description = data.description || snapshot?.description || '';
  if (description || snapshot) {
    const signalled = descriptionSignal(description);
    const conflict = bedConflict(description, snapshot?.beds ?? []);
    // Un voyageur qui ne trouve pas les lits annoncés laisse un mauvais avis : la description ne peut pas être « bonne ».
    if (conflict) facts.set('description', { ...signalled, level: signalled.level === 'ko' ? 'ko' : 'mid', measured: Math.min(signalled.measured ?? 0.5, 0.6),
      observation: `Couchages contradictoires : la description annonce ${conflict.announced} ${conflict.name}, la page Airbnb en déclare ${conflict.listed || 'aucun'} (${snapshot!.beds!.join(' ; ')}). ${signalled.observation}`,
      fix: 'Vérifiez les lits de chaque chambre, puis mettez le même nombre dans la description et dans la section « Où vous dormirez ». Complétez ensuite avec la surface et les distances à pied.' });
    else facts.set('description', signalled);
  }
  return facts;
}

// Même contenu, même barème. Les réglages déclarés sont appliqués séparément.
// Les coordonnées, les photos et le texte généré ne sont jamais mis en cache.
export function evidenceKey(data: ListingAuditData, snapshot: ListingSnapshot | null, gallery: Gallery) {
  return digest(JSON.stringify([
    'score-4', airbnbRoomUrl(data.listingUrl) ?? data.listingUrl, data.city, data.cityOther, data.areaId,
    data.areaOther, data.city === 'Casablanca' ? null : data.nightlyPrice, data.type, data.bedrooms, data.title, data.description, data.rating, data.reviews,
    snapshot && { ...snapshot, position: undefined, photoUrls: snapshot.photoUrls.map(url => url.split('?')[0]) },
    gallery.map(p => [p.number, digest(p.data)]), data.images.map(image => digest(image.data)),
  ]));
}

/**
 * Textes prêts à publier : le propriétaire les copie tels quels.
 * La fibre n'est citée que si l'annonce la cite, et aucun texte ne trie les voyageurs selon leur situation de couple.
 */
export function publishable(output: ModelOutput, listing: string): ModelOutput {
  const fibre = /\b(?:fibre|fiber)\b/i.test(listing);
  const clean = (text: string) => {
    let value = text.replace(/\bcouples mari[ée]s\b/gi, 'couples').replace(/\bcouple mari[ée]\b/gi, 'couple').replace(/\bmarried (couples?)\b/gi, '$1');
    if (!fibre) value = value.replace(/\bwi-?fi (?:par |en )?(?:la )?(?:fibre|fiber)(?: optique)?\b/gi, 'Wifi').replace(/\b(?:fibre|fiber)(?: optique|[- ]optic)?(?: wi-?fi)?\b(?! ?\[)/gi, 'Wifi');
    return value;
  };
  return { ...output, titles: output.titles.map(item => ({ ...item, text: clean(item.text) })), descriptionFr: clean(output.descriptionFr), descriptionEn: clean(output.descriptionEn),
    // Claude compte mal les lettres : le rapport affiche déjà le vrai nombre à côté du titre.
    criteria: output.criteria.map(item => item.id === 'title' ? { ...item, fix: clean(item.fix).replace(/\s*\(\s*\d+\s*caractères[^)]*\)/gi, '') } : item) };
}

const CLEANING_FIX = 'Commencez par le ménage : une liste à cocher par pièce, une photo de chaque pièce avant l’arrivée, des draps sans tache et la poubelle vidée. Répondez aux avis concernés en disant ce que vous avez changé.';

export async function stableOutput(data: ListingAuditData, snapshot: ListingSnapshot | null, gallery: Gallery, output: ModelOutput) {
  output = publishable(output, [data.title, data.description, snapshot?.title, snapshot?.description, ...(snapshot?.amenities ?? [])].join(' '));
  const facts = observedGrades(data, snapshot, gallery);
  const raw = new Map(output.criteria.map(item => [item.id, item]));
  const levels: Grades = {};
  for (const { id } of listingCriteria) {
    const item = raw.get(id);
    // Un critère oublié par le modèle devient « non visible » : l'audit complet n'est pas perdu pour autant.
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
    // Le conseil écrit pour cette annonce vaut mieux qu'une phrase générale, même si Claude a hésité entre deux niveaux.
    const written = model && model.level !== 'ok' && model.level !== 'unknown' ? model.fix.trim() : '';
    const cleaningFix = fact?.urgent ? (/m[ée]nage|propre|nettoy|drap/i.test(written) ? written : CLEANING_FIX) : '';
    const priceFix = item.id === 'price' && limit && data.nightlyPrice && level !== 'ok' ? priceFixText(data.nightlyPrice, limit) : '';
    const fallback = level === 'unknown' ? 'Non visible' : item.levels[level];
    return {
      id: item.id, level, ...(fact?.urgent ? { urgent: true as const } : {}), ...(fact?.measured === undefined ? {} : { measured: Math.min(1, Math.max(0, fact.measured)) }),
      observation: fact?.observation || (same && model?.observation) || fallback,
      fix: level === 'ok' || level === 'unknown' ? '' : priceFix || cleaningFix || fact?.fix || written || item.fix,
    };
  });
  return { ...output, criteria };
}

function listingFacts(snapshot: ListingSnapshot) {
  const cover = snapshot.photoNumbers?.[0] === 1 ? coverUrl(snapshot.photoUrls[0]) : null;
  return { cover, photos: snapshot.photos, amenities: new Set(snapshot.amenities).size, newListing: snapshot.newListing };
}

export async function evaluateListing(data: ListingAuditData, snapshot: ListingSnapshot | null, notify?: Progress) {
  notify?.('photos');
  const gallery = snapshot ? await listingPhotos(snapshot.photoUrls, snapshot.photoNumbers) : [];
  // Photos, marché et recommandations font partie de la même requête au modèle.
  notify?.('analysis');
  const output = await generateAudit(data, snapshot ? { snapshot, photos: gallery } : null);
  notify?.('report');
  // Cohérence entre le texte et les cases cochées : vérifiée par le site, en tête de la liste.
  const unticked = snapshot ? untickedAmenities(`${data.title || snapshot.title} ${data.description || snapshot.description}`, snapshot.amenities) : [];
  output.amenitiesToAdd = [...unticked.map(untickedText), ...output.amenitiesToAdd.filter(item => !unticked.some(name => item.toLowerCase().includes(name.toLowerCase())))];
  const graded = await stableOutput(data, snapshot, gallery, output);
  const audit = buildAudit(data, graded, auditModel());
  if (snapshot) {
    audit.photosChecked = gallery.length;
    audit.facts = listingFacts(snapshot);
  }
  return audit;
}

/** En dessous, la note provisoire reposerait sur trop peu d'éléments : la demande reste traitée à la main. */
export const MIN_PROVISIONAL_CRITERIA = 5;

/**
 * Note provisoire quand Claude ne répond pas : seulement les critères que le site lit lui-même, sans appel payant.
 * Les textes (titres, description, plan photo) restent vides : l'équipe termine l'audit à la main.
 */
export function provisionalAudit(data: ListingAuditData, snapshot: ListingSnapshot | null) {
  const facts = observedGrades(data, snapshot, []);
  const criteria = listingCriteria.map(item => {
    const fact = facts.get(item.id);
    const level = fact?.level ?? 'unknown';
    return {
      id: item.id, level, ...(fact?.urgent ? { urgent: true as const } : {}), ...(fact?.measured === undefined ? {} : { measured: Math.min(1, Math.max(0, fact.measured)) }),
      observation: fact?.observation || 'À vérifier par notre équipe.',
      fix: level === 'ok' || level === 'unknown' ? '' : fact?.urgent ? CLEANING_FIX : fact?.fix || item.fix,
    };
  });
  if (criteria.filter(item => item.level !== 'unknown').length < MIN_PROVISIONAL_CRITERIA) return null;
  const audit = buildAudit(data, {
    summary: '', strengths: [], criteria, titles: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [],
    pricingAdvice: '', visibilityActions: [], seasonalPlan: [],
  }, 'site');
  return audit.score === null ? null : { ...audit, ...(snapshot ? { facts: listingFacts(snapshot) } : {}), provisional: true as const };
}
