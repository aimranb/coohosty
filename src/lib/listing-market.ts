import { casablancaStudy, studyZoneFor, sizeRatio, type StudyZone } from '@/config/casablanca-study';
import { casablancaMarket } from '@/config/casablanca-market';
import { cityBaselines, type EstimatorCity, type Scenarios } from './estimator';

type Profile = { areaId: string; areaOther?: string; bedrooms: number; type?: string };
const round10 = (n: number) => Math.round(n / 10) * 10;

export function comparableRange(profile: Profile) {
  if (profile.type === 'villa' || profile.type === 'riad' || profile.bedrooms > 4) return null;
  const zone = studyZoneFor(profile.areaId, profile.areaOther);
  const sample: StudyZone | null = zone ? casablancaStudy.zones[zone] : null;
  const nights = sample?.night ?? casablancaStudy.city.night;
  const size = profile.bedrooms as keyof typeof sizeRatio;
  const sizeData = casablancaMarket.airroi.byBedrooms[size];
  const ratio = sizeRatio[size];
  return {
    name: sample?.name ?? 'Casablanca', count: sample?.n ?? casablancaStudy.listings,
    // Secteurs du relevé du 21 décembre 2026 : appartements d'une chambre ; sinon, ancien relevé (studios et 1 chambre).
    period: sample ? (sample.period ?? casablancaStudy.zonesPeriod) : `surtout studios et une chambre, ${casablancaStudy.dates}`, local: Boolean(sample), bedrooms: size,
    low: round10(nights.low * ratio), base: round10(nights.median * ratio), high: round10(nights.high * ratio),
    photos: sample?.photos ?? casablancaStudy.city.photos.median,
    amenities: sample?.amenities ?? casablancaStudy.city.amenities.median,
    sizeCount: sizeData.listings, sizeRate: sizeData.occupancy, adjusted: size !== 1,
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
    `${c.name} · ${c.count} annonces, ${c.period}, frais voyageurs inclus.`,
    `Fourchette centrale ${c.adjusted ? `ajustée selon la taille (AirROI), pour ${size},` : 'observée'} de ${c.low} à ${c.high} MAD. Médianes du groupe : ${c.photos} photos et ${c.amenities} équipements.`,
    `À Casablanca, AirROI indique ${c.sizeRate} % d’occupation pour la catégorie ${size} (${c.sizeCount} annonces, nov. 2025 à oct. 2026).`,
    !c.local || c.bedrooms >= 2 ? 'Repère indicatif, échantillon local de même taille insuffisant.' : 'Petit échantillon, comparez les prix à frais et dates équivalents.',
  ].join(' ');
}

// Les bornes proviennent des observations disponibles. Le taux cible commercial
// n'entre jamais dans les projections de l'annonce.
export function listingScenarios(city: EstimatorCity, base: number, comparison: Comparison | null, areaRate?: number) {
  const cityRate = cityBaselines[city].occupancy!;
  const sizeRate = comparison?.sizeRate ?? cityRate;
  const typical = areaRate ?? sizeRate;
  const rates = [cityRate, sizeRate, typical];
  if (city === 'Casablanca' && areaRate === undefined) rates.push(casablancaMarket.airbtics.city.occupancy);
  const lowRate = Math.min(...rates), highRate = Math.max(...rates);
  const month = (rate: number) => base * 30.4 * rate / 100;
  const scenarios: Scenarios = {
    low: month(lowRate), mid: month(typical), high: month(highRate), source: 'market',
    method: `Tarif de référence de ${base} MAD × 30,4 nuits × occupation de ${lowRate} à ${highRate} %. Scénario de référence à ${typical} % (${areaRate === undefined ? 'ville' : 'secteur'}). Hypothèses de marché sans garantie de revenu.`,
  };
  return { scenarios, rates: { low: lowRate, typical, high: highRate } };
}
