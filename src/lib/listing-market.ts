import { casablancaStudy, studyZoneFor, sizeRatio, zoneNight, type StudyZone } from '@/config/casablanca-study';
import { casablancaMarket, OPEN_MONTHS, OPEN_SHARE } from '@/config/casablanca-market';
import { areaAdrFactor, areaFromName, casablancaAreas } from '@/config/casablanca-areas';
import { cityBaselines, type EstimatorCity, type Scenarios } from './estimator';

type Profile = { areaId: string; areaOther?: string; bedrooms: number; type?: string };
const round10 = (n: number) => Math.round(n / 10) * 10;

/**
 * Prix d'un secteur que notre relevé ne couvre pas et où AirROI voit des prix plus bas que la ville : sans cela, Belvédère,
 * Mers Sultan ou Aïn Sebaâ prenaient le prix du centre et un revenu trop haut. Un secteur plus cher garde les repères de la ville,
 * car ses chiffres mélangent des villas (Bouskoura, Dar Bouazza).
 */
function publishedNight(profile: Profile) {
  const area = casablancaAreas.find(item => item.id === profile.areaId) ?? areaFromName(profile.areaOther ?? '');
  if (!area || area.source !== 'airroi') return null;
  const factor = areaAdrFactor(area), city = casablancaMarket.airroi.night;
  const night = area.night ?? (factor < 0.9 ? { low: city.low * factor, median: city.median * factor, high: city.high * factor } : null);
  return night && night.median < casablancaStudy.city.night.median ? { area, night } : null;
}

export function comparableRange(profile: Profile) {
  if (profile.type === 'villa' || profile.type === 'riad' || profile.bedrooms > 4) return null;
  const zone = studyZoneFor(profile.areaId, profile.areaOther);
  const sample: StudyZone | null = zone ? casablancaStudy.zones[zone] : null;
  const published = sample ? null : publishedNight(profile);
  const nights = sample?.night ?? published?.night ?? casablancaStudy.city.night;
  const size = profile.bedrooms as keyof typeof sizeRatio;
  const sizeData = casablancaMarket.airroi.byBedrooms[size];
  const own = sample ? zoneNight(sample, size) : null, ratio = own ? 1 : sizeRatio[size];
  const range = own ?? nights;
  return {
    name: sample?.name ?? published?.area.name ?? 'Casablanca', count: sample?.n ?? published?.area.listings ?? casablancaStudy.listings,
    // Secteurs du relevé du 21 décembre 2026 : appartements d'une chambre ; sinon, ancien relevé (studios et 1 chambre).
    period: sample ? (sample.period ?? casablancaStudy.zonesPeriod) : published ? `toutes tailles, AirROI, ${published.area.period ?? 'nov. 2025 – oct. 2026'}` : `surtout studios et une chambre, ${casablancaStudy.dates}`, local: Boolean(sample), published: Boolean(published), bedrooms: size,
    low: round10(range.low * ratio), base: round10(range.median * ratio), high: round10(range.high * ratio),
    // Annonces de la même taille dans ce secteur, et annonces ouvertes pour compter photos et équipements.
    sameSizeCount: own?.sameSize || undefined, details: sample?.details ?? sample?.n,
    photos: sample?.photos ?? casablancaStudy.city.photos.median,
    amenities: sample?.amenities ?? casablancaStudy.city.amenities.median,
    sizeCount: sizeData.listings, sizeRate: sizeData.occupancy, adjusted: own ? own.adjusted : size !== 1,
  };
}

export type Comparison = NonNullable<ReturnType<typeof comparableRange>>;

// The survey groups studios and one-bedroom apartments. Never use the citywide
// inventory or the mixed neighbourhood total as an exact-match count.
export function marketConfidence(c?: Pick<Comparison, 'local' | 'bedrooms' | 'count'> & { sameSizeCount?: number } | null) {
  if (!c?.local || !c.count) return 'indicative';
  if (c.sameSizeCount && c.sameSizeCount >= 30 && c.sameSizeCount <= c.count) return 'high';
  return c.bedrooms <= 1 || (c.sameSizeCount ?? 0) >= 5 ? 'moderate' : 'indicative';
}

export function comparisonText(c: Comparison) {
  const size = c.bedrooms === 0 ? 'studio' : c.bedrooms + (c.bedrooms === 1 ? ' chambre' : ' chambres');
  return [
    `${c.name} · ${c.count} annonces, ${c.period}${c.period.includes('AirROI') ? '' : ', frais voyageurs inclus'}.`,
    `Fourchette centrale ${c.adjusted ? `ajustée selon la taille (AirROI), pour ${size},` : 'observée'} de ${c.low} à ${c.high} MAD. ${c.local ? 'Médianes du groupe' : 'Médianes de la ville (relevé COOHOSTY)'} : ${c.photos} photos et ${c.amenities} équipements.`,
    `À Casablanca, AirROI indique ${c.sizeRate} % d’occupation pour la catégorie ${size} (${c.sizeCount} annonces, ${casablancaMarket.airroi.period}).`,
    !c.local || (c.bedrooms >= 2 && (c.sameSizeCount ?? 0) < 5) ? 'Repère indicatif, échantillon local de même taille insuffisant.' : 'Petit échantillon, comparez les prix à frais et dates équivalents.',
  ].join(' ');
}

// Les bornes proviennent des observations disponibles. Le taux cible commercial
// n'entre jamais dans les projections de l'annonce.
export function listingScenarios(city: EstimatorCity, base: number, comparison: Comparison | null, areaRate?: number, publishedYear?: number) {
  const cityRate = cityBaselines[city].occupancy!;
  const sizeRate = comparison?.sizeRate ?? cityRate;
  const typical = areaRate ?? sizeRate;
  const rates = [cityRate, sizeRate, typical];
  if (city === 'Casablanca' && areaRate === undefined) rates.push(casablancaMarket.airbtics.city.occupancy);
  const lowRate = Math.min(...rates), highRate = Math.max(...rates);
  const month = (rate: number) => base * 30.4 * rate / 100;
  // Le scénario prudent ne dépasse jamais le revenu moyen que la source publie pour ce secteur, ramené à la taille du logement.
  const { byBedrooms, city: all } = casablancaMarket.airroi;
  const average = publishedYear && comparison ? publishedYear / 12 * byBedrooms[comparison.bedrooms].annualRevenue / all.annualRevenue : Infinity;
  const open = month(lowRate) * (city === 'Casablanca' ? OPEN_SHARE : 1), capped = city === 'Casablanca' && average < open;
  const scenarios: Scenarios = {
    low: capped ? average : open, mid: month(typical), high: month(highRate), source: 'market',
    method: `Tarif de référence de ${base} MAD × 30,4 nuits × occupation de ${lowRate} à ${highRate} %. Scénario de référence à ${typical} % (${areaRate === undefined ? 'ville' : 'secteur'}). ${city === 'Casablanca' ? `La référence suppose un calendrier ouvert tout le mois ; le scénario prudent, ${capped ? 'le revenu moyen publié pour ce secteur (AirROI), ajusté à la taille' : `une annonce ouverte environ ${OPEN_MONTHS} mois sur 12 (moyenne déduite des chiffres AirROI)`}. ` : ''}Hypothèses de marché sans garantie de revenu.`,
  };
  return { scenarios, rates: { low: lowRate, typical, high: highRate } };
}
