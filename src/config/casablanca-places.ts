/**
 * Quartiers de Casablanca avec leur position et leur nom arabe, pour deux usages :
 * 1. trouver le quartier à partir de la position publiée sur la page Airbnb (l'annonce dit souvent « Corniche » à El Hank) ;
 * 2. reconnaître un quartier écrit en arabe ou avec une autre orthographe.
 * Positions et noms arabes : Wikidata (licence CC0), relevés le 28 décembre 2026 ; quelques points d'appui sont des stations de tram,
 * des gares ou des centres commerciaux de la même source. Un quartier sans point sert seulement à reconnaître son nom.
 * Airbnb décale la position de quelques centaines de mètres : le quartier trouvé est proposé au propriétaire, qui peut le changer.
 */
export type CasablancaPlace = { name: string; ar: string; points: readonly (readonly [number, number])[]; /** Portée en km (1,2 par défaut). */ reach?: number; words?: string[]; /** Nom trop large pour situer un logement : la position décide. */ vague?: true };

export const casablancaPlaces: CasablancaPlace[] = [
  { name: 'Maârif', ar: 'المعاريف', points: [[33.58362, -7.6367]], words: ['maarif', 'معاريف', 'توين سنتر'] },
  { name: 'Maârif Extension', ar: 'المعاريف الجديد', points: [[33.57968, -7.64208]], words: ['maarif extension', 'المعاريف امتداد', 'معاريف اكستنسيون'] },
  { name: 'Racine', ar: 'راسين', points: [[33.58961, -7.64072]], words: ['racine'] },
  { name: 'Gauthier', ar: 'غوتييه', points: [[33.59014, -7.63011]], words: ['gauthier', 'غوتيي', 'كوتيي', 'گوتيي', 'جوتييه', 'كوتييه'] },
  { name: 'Bourgogne', ar: 'بوركون', points: [[33.59868, -7.64194]], words: ['bourgogne', 'بورغون', 'بوركونيا', 'بورجون'] },
  { name: 'El Hank', ar: 'العنق', points: [[33.60458, -7.65096]], words: ['el hank', 'al hank', 'hank', 'لعنق', 'منارة العنق'] },
  { name: 'Mosquée Hassan II', ar: 'مسجد الحسن الثاني', points: [[33.60734, -7.63256], [33.60453, -7.63241]], words: ['mosquee hassan', 'mosque hassan', 'hassan ii', 'hassan 2', 'الحسن الثاني'] },
  { name: 'Aïn Diab, Corniche', ar: 'عين الدياب، الكورنيش', points: [[33.58138, -7.68451], [33.58742, -7.68085], [33.59806, -7.66694], [33.5965, -7.66475]], words: ['ain diab', 'corniche', 'anfa place', 'عين الدياب', 'عين دياب', 'عين الذياب', 'عين ذياب', 'عين الذئاب', 'الكورنيش', 'كورنيش', 'انفا بلاس'] },
  { name: 'Val d’Anfa', ar: 'فال أنفا', points: [[33.59507, -7.65451]], words: ['val d anfa', 'val anfa'] },
  { name: 'Anfa Supérieur', ar: 'أنفا العليا', points: [[33.58885, -7.66399]], words: ['anfa superieur', 'anfa sup'] },
  { name: 'Anfa (quartier)', ar: 'أنفا', points: [], words: ['anfa', 'انفا'], vague: true },
  { name: 'Casa Finance City (CFC)', ar: 'القطب المالي', points: [[33.56355, -7.661], [33.56328, -7.65687], [33.5623, -7.66087]], words: ['cfc', 'casa finance city', 'casablanca finance city', 'finance city', 'anfa park', 'القطب المالي', 'كازا فينانس سيتي', 'انفا بارك'] },
  { name: 'Les Princesses', ar: 'الأميرات', points: [[33.57698, -7.64807]], words: ['princesses', 'لي برانسيس'] },
  { name: 'Beauséjour', ar: 'بوسيجور', points: [[33.56843, -7.64932]], words: ['beausejour'] },
  { name: 'CIL', ar: 'سيل', points: [[33.57248, -7.65758], [33.5706, -7.6528]], words: ['cil', 'السيال', 'السيل'] },
  { name: 'Berger', ar: 'بيرجي', points: [[33.57272, -7.64365]], words: ['berger'] },
  { name: 'Val Fleuri', ar: 'فال فلوري', points: [[33.57489, -7.63703]], words: ['val fleuri', 'فال فلوريه'] },
  { name: 'Derb Ghallef', ar: 'درب غلف', points: [[33.57007, -7.63165]], words: ['derb ghallef', 'derb ghalef'] },
  { name: 'Palmier', ar: 'بالميي', points: [[33.57984, -7.62487]], words: ['palmier', 'palmiers', 'ligue arabe', 'بالمييه', 'النخيل', 'حديقة الجامعة العربية'] },
  { name: 'Quartier des Hôpitaux', ar: 'حي المستشفيات', points: [[33.57381, -7.62445]], words: ['quartier des hopitaux', 'hopitaux'] },
  { name: 'Oasis', ar: 'الوازيس', points: [[33.55453, -7.63151], [33.55, -7.63333]], words: ['oasis', 'لوازيس', 'الواحة'] },
  { name: 'Casa Port', ar: 'الدار البيضاء الميناء', points: [[33.59918, -7.61188]], words: ['casa port', 'casaport', 'كازا بور', 'الميناء'] },
  { name: 'Marina', ar: 'مارينا', points: [[33.60684, -7.6206]], words: ['marina', 'casablanca marina', 'المارينا'] },
  { name: 'Ancienne médina', ar: 'المدينة القديمة', points: [], words: ['ancienne medina', 'old medina', 'medina'] },
  { name: 'Centre-ville', ar: 'وسط المدينة', points: [[33.59486, -7.61856], [33.59457, -7.61266], [33.58963, -7.61999]], words: ['centre ville', 'centre-ville', 'sidi belyout', 'mohammed v', 'downtown', 'سيدي بليوط', 'سنتر فيل'] },
  { name: 'Mers Sultan', ar: 'مرس السلطان', points: [[33.58766, -7.61589]], words: ['mers sultan'] },
  { name: 'Habous', ar: 'الأحباس', points: [[33.5774, -7.6064]], words: ['habous', 'الحبوس', 'لحبوس'] },
  { name: '2 Mars', ar: '2 مارس', points: [[33.56914, -7.6127]], words: ['2 mars', 'deux mars'] },
  { name: 'L’Hermitage', ar: 'الأرميتاج', points: [[33.56922, -7.61791]], words: ['hermitage', 'ارميتاج'] },
  { name: 'Belvédère', ar: 'بلفيدير', points: [[33.5904, -7.6007]], words: ['belvedere', 'بلفدير', 'gare casa voyageurs', 'casa voyageurs', 'كازا فوياجور'] },
  { name: 'Roches Noires', ar: 'الصخور السوداء', points: [[33.60016, -7.58299]], words: ['roches noires'] },
  { name: 'Hay Mohammadi', ar: 'الحي المحمدي', points: [[33.58995, -7.56546]], words: ['hay mohammadi'] },
  { name: 'Aïn Sebaâ', ar: 'عين السبع', points: [[33.6086, -7.52444]], reach: 2.5, words: ['ain sebaa'] },
  { name: 'Sidi Bernoussi', ar: 'سيدي البرنوصي', points: [[33.61013, -7.50985]], reach: 2, words: ['sidi bernoussi', 'bernoussi', 'البرنوصي'] },
  { name: 'Sidi Moumen', ar: 'سيدي مومن', points: [[33.58697, -7.50155]], reach: 2, words: ['sidi moumen'] },
  { name: 'Hay Hassani', ar: 'الحي الحسني', points: [[33.57656, -7.67293]], words: ['hay hassani'] },
  { name: 'El Oulfa', ar: 'الألفة', points: [[33.55441, -7.67988], [33.5495, -7.696], [33.5443, -7.6864]], reach: 1.6, words: ['el oulfa', 'oulfa', 'الولفة', 'لولفة', 'الالفة'] },
  // Groupe d'annonces autour de l'hôpital ; leurs titres disent souvent « CFC ».
  { name: 'Cheikh Khalifa', ar: 'الشيخ خليفة', points: [[33.55, -7.6745]], words: ['cheikh khalifa', 'cheick khalifa', 'sheikh khalifa', 'شيخ خليفة', 'مستشفى الشيخ خليفة'] },
  { name: 'Lissasfa', ar: 'ليساسفة', points: [[33.53505, -7.67004]], reach: 1.6, words: ['lissasfa'] },
  { name: 'Sidi Maârouf', ar: 'سيدي معروف', points: [[33.51667, -7.65], [33.5175, -7.65839], [33.527, -7.6485]], reach: 2, words: ['sidi maarouf', 'casanearshore', 'casa nearshore', 'كازا نيرشور'] },
  { name: 'Californie', ar: 'كاليفورنيا', points: [], words: ['californie', 'كليفورنيا'] },
  { name: 'Polo', ar: 'بولو', points: [], words: ['polo'] },
  { name: 'Aïn Chock', ar: 'عين الشق', points: [[33.53715, -7.60978]], reach: 1.6, words: ['ain chock'] },
  { name: 'Dar Bouazza', ar: 'دار بوعزة', points: [[33.52, -7.815], [33.535, -7.83]], reach: 5, words: ['dar bouazza', 'tamaris', 'طماريس'] },
  { name: 'Bouskoura', ar: 'بوسكورة', points: [[33.449, -7.649]], reach: 6, words: ['bouskoura', 'ville verte', 'golf city', 'المدينة الخضراء'] },
  { name: 'Aïn Harrouda', ar: 'عين حرودة', points: [[33.637, -7.448]], reach: 3, words: ['ain harrouda'] },
];

/** Même forme pour toutes les façons d'écrire : accents, tirets, voyelles arabes, « ة », « أ »… */
export const foldPlace = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f\u0640\u064b-\u0655\u0670]/g, '').toLowerCase()
  .replace(/[\u0622\u0623\u0625\u0671]/g, 'ا').replace(/\u0629/g, 'ه').replace(/\u0649/g, 'ي').replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x660))
  .replace(/[-'’،,.]/g, ' ').replace(/\s+/g, ' ').trim();

const ARABIC = /[\u0600-\u06ff]/;
const spellings = casablancaPlaces.flatMap(place => [place.ar, ...(place.words ?? [])].map(word => ({ place, word: foldPlace(word) }))).sort((a, b) => b.word.length - a.word.length);

/** Quartier écrit en toutes lettres dans un texte, en arabe ou en français. Le nom le plus long gagne (« Maârif Extension » avant « Maârif »). */
export function placeFromText(value: string): CasablancaPlace | null {
  const text = ` ${foldPlace(value)} `;
  if (text.trim().length < 2) return null;
  // En arabe, « و », « ب » ou « ل » se collent au mot : « بالمعاريف ».
  return spellings.find(({ word }) => text.includes(` ${word} `) || (ARABIC.test(word) && word.length > 4 && [' ب', ' ف', ' و', ' ل'].some(prefix => text.includes(`${prefix}${word} `))))?.place ?? null;
}

/** Texte arabe remplacé par le nom français du quartier ; les autres textes ne changent pas. */
export function frenchPlace(value: string) {
  return ARABIC.test(value) ? placeFromText(value)?.name ?? value : value;
}
/** Nom du quartier dans la langue du site. Un nom de secteur plus long (« Aïn Diab, Corniche, Anfa Place ») prend le nom arabe du quartier reconnu. */
export function placeLabel(name: string, locale: string) {
  if (locale !== 'ar') return name;
  return cityLabels[name] ?? casablancaPlaces.find(place => foldPlace(place.name) === foldPlace(name))?.ar ?? placeFromText(name)?.ar ?? name;
}
const cityLabels: Record<string, string> = { Casablanca: 'الدار البيضاء', 'Meknès': 'مكناس', 'Fès': 'فاس', Ifrane: 'إفران' };

/** Suggestions pendant la saisie, en français ou en arabe. Les premières de la liste si le texte est vide. */
export function searchPlaces(query: string, limit = 8): CasablancaPlace[] {
  const text = foldPlace(query);
  if (!text) return casablancaPlaces.filter(place => !place.vague).slice(0, limit);
  const names = (place: CasablancaPlace) => [place.name, place.ar, ...(place.words ?? [])].map(foldPlace);
  const starts = (place: CasablancaPlace) => names(place).some(name => name.startsWith(text) || name.includes(` ${text}`));
  return [...casablancaPlaces.filter(starts), ...casablancaPlaces.filter(place => !starts(place) && names(place).some(name => name.includes(text)))].slice(0, limit);
}

export type Position = { lat: number; lng: number };
export function distanceKm(a: Position, b: Position) {
  const rad = Math.PI / 180, x = (b.lng - a.lng) * rad * Math.cos((a.lat + b.lat) / 2 * rad), y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6371;
}
const placeDistance = (place: CasablancaPlace, position: Position) => Math.min(...place.points.map(([lat, lng]) => distanceKm(position, { lat, lng })), Infinity);

/** Quartier le plus proche de la position publiée par Airbnb, ou null si aucun n'est assez près. */
export function placeAt(position: Position): CasablancaPlace | null {
  let best: { place: CasablancaPlace; distance: number } | null = null;
  for (const place of casablancaPlaces) {
    const distance = placeDistance(place, position);
    if (distance <= (place.reach ?? 1.2) && (!best || distance < best.distance)) best = { place, distance };
  }
  return best?.place ?? null;
}

/**
 * Le propriétaire connaît son quartier, et la position d'Airbnb est décalée : son choix reste, sauf s'il est nettement plus loin que
 * le quartier trouvé (« Corniche » pour un logement d'El Hank) ou trop large (« Anfa »). Null si rien n'est à corriger.
 */
export const MARGIN_KM = 0.5;
export function correctedPlace(written: string, position: Position | null | undefined): CasablancaPlace | null {
  const real = position ? placeAt(position) : null;
  if (!position || !real) return null;
  const chosen = placeFromText(written);
  if (!chosen) return written.trim() ? null : real;
  if (chosen === real) return null;
  if (chosen.vague) return real;
  const distance = placeDistance(chosen, position);
  return Number.isFinite(distance) && distance > placeDistance(real, position) + Math.max(MARGIN_KM, (chosen.reach ?? 0) - 1) ? real : null;
}

// Villes proposées dans le formulaire, puis les autres villes les plus courantes (nom écrit dans « Autre ville »).
const cities = [
  { city: 'Casablanca', at: [33.575, -7.62], reach: 19 }, { city: 'Meknès', at: [33.8935, -5.5473], reach: 14 }, { city: 'Fès', at: [34.0331, -5.0003], reach: 14 }, { city: 'Ifrane', at: [33.5228, -5.1106], reach: 10 },
  { other: 'Mohammedia', at: [33.6866, -7.383], reach: 9 }, { other: 'Marrakech', at: [31.6295, -7.9811], reach: 30 }, { other: 'Rabat', at: [34.0008, -6.8416], reach: 14 }, { other: 'Tanger', at: [35.7595, -5.834], reach: 18 },
  { other: 'Agadir', at: [30.4278, -9.5981], reach: 18 }, { other: 'Essaouira', at: [31.5085, -9.7595], reach: 15 }, { other: 'El Jadida', at: [33.2316, -8.5007], reach: 14 }, { other: 'Tétouan', at: [35.5785, -5.3684], reach: 10 },
  { other: 'Chefchaouen', at: [35.1688, -5.2636], reach: 10 }, { other: 'Kénitra', at: [34.261, -6.5802], reach: 12 }, { other: 'Ouarzazate', at: [30.9335, -6.937], reach: 15 },
] as const;
/** Ville du logement : le formulaire proposait toujours Casablanca, même pour une annonce de Marrakech. */
export function cityAt(position: Position): { city: 'Casablanca' | 'Meknès' | 'Fès' | 'Ifrane' | 'other'; cityOther: string } | null {
  const near = cities.map(item => ({ item, distance: distanceKm(position, { lat: item.at[0], lng: item.at[1] }) })).filter(({ item, distance }) => distance <= item.reach).sort((a, b) => a.distance - b.distance)[0]?.item;
  if (near) return 'city' in near ? { city: near.city, cityOther: '' } : { city: 'other', cityOther: near.other };
  const place = placeAt(position);
  return place ? { city: 'Casablanca', cityOther: '' } : { city: 'other', cityOther: '' };
}
