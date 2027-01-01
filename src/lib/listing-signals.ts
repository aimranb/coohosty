// Critères qui se lisent dans le texte de l'annonce, sans jugement : même texte, même niveau, et une observation vérifiable.
import type { Level } from './audit-tools';

const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’'_]/g, ' ');
export type Signal = { level: Level; observation: string; measured?: number };

// Quartiers et repères que les voyageurs cherchent. « Casablanca » seul ne situe pas le logement.
const PLACES = /\b(maarif|cfc|finance city|casa ?port|casa ?voyageurs|ain ?diab|corniche|oasis|belvedere|gauthier|racine|bourgogne|palmier|anfa|princesses|marina|medina|mosquee?|mosque|hassan ii|morocco mall|twin center|centre[- ]ville|centre (?:de |of )?casa(?:blanca)?|casa(?:blanca)? cent(?:er|re|ral)|central casa(?:blanca)?|city cent(?:er|re)|murdoch|el oulfa|oulfa|downtown|val fleuri|cil|californie|sidi maarouf|bouskoura|dar bouazza|hay hassani|roches noires|ain sebaa|mers sultan|2 mars|habous|zerktouni|ligue arabe|arab league|triangle d or|tram(?:way)?|tgv|gare|station|aeroport|airport|plage|beach)\b/;
const ASSETS = /\b(terrasses?|terraces?|balcon|balcony|rooftop|patio|jardin|garden|vue|views?|parking|garage|piscine|pool|clim(?:atisation|atise)?|air ?con(?:ditioning)?|ac|fibre|fiber|wi-?fi|gym|salle de sport|fitness|jacuzzi|cinema|netflix|bureau|workspace|self check-?in|arrivee autonome|24h?\/?24|ascenseur|cheminee|fireplace|ensoleille|sunny)\b/;

const quote = (value: string) => `« ${value.trim()} »`;
/** Titre : un atout concret et un repère connu. Pour les villes hors Casablanca, les repères ne sont pas connus : null. */
export function titleSignal(title: string, city: string, area = ''): Signal | null {
  if (city !== 'Casablanca' || title.trim().length < 3) return null;
  const text = fold(title);
  // Le quartier indiqué par le propriétaire compte aussi, même s'il n'est pas dans la liste.
  const own = fold(area).trim();
  const place = text.match(PLACES)?.[0] ?? (own.length >= 4 && text.includes(own) ? own : undefined), asset = text.match(ASSETS)?.[0];
  if (place && asset) return { level: 'ok', observation: `Le titre cite un repère (${quote(place)}) et un atout (${quote(asset)}).` };
  if (place) return { level: 'mid', observation: `Le titre cite un repère (${quote(place)}) mais aucun atout concret.` };
  if (asset) return { level: 'mid', observation: `Le titre cite un atout (${quote(asset)}) mais aucun quartier ni repère.` };
  return { level: 'ko', observation: 'Le titre ne cite ni atout concret, ni quartier, ni repère.' };
}

/** Description : longueur et faits utiles pour choisir (surface, distance, voyageur visé). */
export function descriptionSignal(description: string): Signal {
  const text = fold(description).replace(/\s+/g, ' ').trim();
  const facts = [
    { name: 'la surface', found: /\d+ ?(m2|m²|sqm|sq m|metres? carres?|square met)/.test(text) },
    { name: 'une distance', found: /\d+ ?-?(min\b|mn\b|minutes?|metres?|meters?|m\b|km\b)/.test(text.replace(/\d+ ?(m2|m²|sqm|sq m|metres? carres?|square met\w*)/g, '')) },
    { name: 'le voyageur visé', found: /\b(couples?|famil(?:le|les|y|ies)|affaires|business|teletravail|remote work|digital nomads?|solo)\b/.test(text) },
  ];
  const found = facts.filter(item => item.found), missing = facts.filter(item => !item.found);
  const measured = Math.min(1, text.length / 400) * 0.4 + found.length / 3 * 0.6;
  if (text.length < 120) return { level: 'ko', measured, observation: text ? `Description très courte (${text.length} caractères).` : 'Aucune description.' };
  const level: Level = text.length >= 400 && found.length >= 2 ? 'ok' : 'mid';
  const list = missing.map(item => item.name).join(', ');
  return { level, measured, observation: `${text.length} caractères.${missing.length ? ` Il manque ${list}.` : ' Surface, distance et voyageur visé sont indiqués.'}` };
}

// Couchages : « deux lits simples », « 2 double beds »… Le nombre le plus élevé annoncé pour chaque type de lit.
const NUMBERS: Record<string, number> = { un: 1, une: 1, one: 1, a: 1, deux: 2, two: 2, trois: 3, three: 3, quatre: 4, four: 4 };
const BEDS = [
  { id: 'single', name: ['lit simple', 'lits simples'], words: /simples?|une place|single|twin/ },
  { id: 'double', name: ['lit double', 'lits doubles'], words: /doubles?|deux places|queen(?:[- ]size)?|king(?:[- ]size)?/ },
] as const;
function bedCount(text: string, words: RegExp) {
  const number = '(\\d+|un|une|one|a|deux|two|trois|three|quatre|four)';
  const found = [...text.matchAll(new RegExp(`\\b${number} (?:grands? |large )?(?:lits? (?:${words.source})|(?:${words.source}) beds?)(?![a-z])`, 'g'))];
  return found.map(match => Number(match[1]) || NUMBERS[match[1]] || 0);
}
/** Vrai conflit seulement : la description annonce plus de lits d'un type que la page Airbnb. Null si rien à signaler. */
export function bedConflict(description: string, beds: string[]) {
  if (!beds.length) return null;
  const text = fold(description).replace(/\s+/g, ' '), page = fold(beds.join(' ; '));
  for (const bed of BEDS) {
    const announced = Math.max(0, ...bedCount(text, bed.words));
    const listed = bedCount(page, bed.words).reduce((sum, value) => sum + value, 0);
    if (announced > listed) return { announced, listed, name: bed.name[announced > 1 ? 1 : 0] };
  }
  return null;
}

/** La propreté passe avant tout le reste quand la note est basse ou que les avis parlent de saleté. */
export function cleaningIssue(categories: { label: string; value: number }[], themes: { label: string; summary: string }[]) {
  const value = categories.find(item => /propret|clean/i.test(item.label))?.value ?? null;
  const summary = themes.find(item => /propret|clean/i.test(item.label))?.summary ?? '';
  const bad = /\b(sales?|salete|malpropre|dirty|unclean|taches?|moisi|poussiere|odeurs?|cheveux)\b|non nettoy|mal nettoy|pas (?:ete )?(?:propre|nettoy)|not (?:been )?clean/.test(fold(summary));
  return (value !== null && value < 4.7) || bad ? { value, summary: bad ? summary : '' } : null;
}

/** Délai de réponse affiché par Airbnb, en français ou en anglais. */
export function responseSignal(time: string, rate = ''): Signal | null {
  const text = fold(time);
  if (!text.trim()) return null;
  const level: Level | null = /dans l heure|moins d une heure|within an hour/.test(text) ? 'ok' : /quelques heures|few hours/.test(text) ? 'mid' : /jour|journee|day/.test(text) ? 'ko' : null;
  return level && { level, observation: [time, rate].filter(Boolean).join(' · ') + '.' };
}

/** Arrivée autonome lue dans les équipements, les règles et les points forts. */
export function arrivalSignal(present: string[], missing: string[]): Signal | null {
  const auto = present.find(item => /arrivee autonome|self check-?in|boite a cles?|serrure (?:a|connect|numer)|digicode|smart ?lock|lockbox|keypad|gardien 24/.test(fold(item)));
  if (auto) return { level: 'ok', observation: `Indiqué dans l’annonce : ${auto}.` };
  if (missing.some(item => /^arrivee autonome$|^self check-?in$/.test(fold(item).trim()))) return { level: 'ko', observation: 'Arrivée autonome indiquée indisponible.' };
  return null;
}

/**
 * Lecture du remplissage déclaré par le propriétaire (nuits réservées sur 30 jours).
 * Seuils : quartiles des annonces de Casablanca selon AirROI (médiane 34 %, meilleur quart à partir de 57 %).
 */
export type DemandSignal = { nights: number; occupancy: number; kind: 'low' | 'average' | 'high'; advice: string };
export function demandSignal(nights: number | null | undefined): DemandSignal | null {
  if (nights === null || nights === undefined) return null;
  const occupancy = Math.min(100, Math.round(nights / 30 * 100));
  if (occupancy >= 57) return { nights, occupancy, kind: 'high', advice: 'Votre calendrier se remplit mieux que la plupart des annonces : testez une hausse de 5 à 12 % sur les prochaines dates libres et gardez-la si les réservations continuent.' };
  if (occupancy < 34) return { nights, occupancy, kind: 'low', advice: 'Votre calendrier se remplit moins que l’annonce médiane : corrigez d’abord l’annonce. Ne montez pas le prix avant de voir les réservations revenir.' };
  return { nights, occupancy, kind: 'average', advice: 'Votre remplissage est dans la moyenne : gardez votre prix pendant les corrections, puis ajustez-le par petits paliers.' };
}

// Équipements que le texte promet. Un voyageur filtre sur les cases cochées : un équipement cité mais non coché ne sort pas dans ses résultats.
const PROMISED: { name: string; text: RegExp; amenity: RegExp }[] = [
  { name: 'Parking', text: /(?:parking|garage|place de stationnement)/, amenity: /parking|garage|stationnement/ },
  { name: 'Climatisation', text: /(?:climatisations?|climatisee?s?|air[- ]?condition(?:ing|ed))/, amenity: /climatis|air ?condition|\bac\b/ },
  { name: 'Lave-linge', text: /(?:lave[- ]linge|machine a laver|washing machine|washer)/, amenity: /lave[- ]linge|machine a laver|washer|washing machine/ },
  { name: 'Ascenseur', text: /(?:ascenseur|elevator)/, amenity: /ascenseur|elevator/ },
  { name: 'Balcon ou terrasse', text: /(?:balcons?|terrasses?|balcony|terrace|patio)/, amenity: /balcon|terrasse|balcony|terrace|patio/ },
  { name: 'Espace de travail', text: /(?:espace de travail|coin bureau|workspace|work space)/, amenity: /espace de travail|workspace|bureau/ },
  { name: 'Chauffage', text: /(?:chauffage|heating)/, amenity: /chauffage|heating/ },
  { name: 'Wifi', text: /(?:wi-?fi|fibre optique)/, amenity: /wi-?fi|internet/ },
  { name: 'Télévision', text: /(?:smart ?tv|television|televiseur|netflix)/, amenity: /\btv\b|televis/ },
];
const NEGATED = /(?:\b(?:pas|sans|aucune?|ni|no|not|without)(?: (?:de|d|the|a|any|un|une))?|n y a pas(?: de| d)?) $/;
/** Équipements cités dans le titre ou la description, mais absents des cases cochées. Vide si la liste n'a pas pu être lue. */
export function untickedAmenities(text: string, amenities: string[]) {
  if (amenities.length < 5) return [];
  const words = fold(text).replace(/\s+/g, ' '), ticked = amenities.map(item => fold(item));
  return PROMISED.filter(({ text: pattern, amenity }) => {
    if (ticked.some(item => amenity.test(item))) return false;
    return [...words.matchAll(new RegExp(`(?<![a-z])${pattern.source}(?![a-z])`, 'g'))].some(match => !NEGATED.test(words.slice(Math.max(0, match.index - 24), match.index)));
  }).map(item => item.name);
}
export const untickedText = (name: string) => `${name} : votre texte en parle, mais ce n’est pas coché dans les équipements. Cochez-le si le logement l’a vraiment, sinon retirez-le du texte.`;
