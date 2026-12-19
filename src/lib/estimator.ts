// Calculs de l'estimateur interne COOHOSTY (espace admin).
// Repli sans PriceLabs : statistiques publiques AirROI.
// Casablanca : revenu annuel médian des logements entiers par nombre de chambres, nov. 2025 – oct. 2026 (relevé le 17 déc. 2026).
// Autres villes : revenu mensuel médian toutes tailles, adapté à la taille avec les écarts observés à Casablanca.

export const estimatorCities = ['Casablanca', 'Meknès', 'Fès', 'Ifrane'] as const;
export type EstimatorCity = typeof estimatorCities[number];

type CityBaseline = { byBedrooms?: Record<0 | 1 | 2 | 3 | 4, number>; median?: number; topQuartile?: number; adr?: number; occupancy?: number; commission: number };
export const cityBaselines: Record<EstimatorCity, CityBaseline> = {
  Casablanca: { byBedrooms: { 0: 32700 / 12, 1: 44000 / 12, 2: 54700 / 12, 3: 86500 / 12, 4: 93300 / 12 }, adr: 754, occupancy: 35, commission: 20 },
  'Meknès': { median: 4170, topQuartile: 7880, adr: 590, occupancy: 29, commission: 20 },
  'Fès': { median: 5320, topQuartile: 10800, adr: 755, occupancy: 31, commission: 15 },
  Ifrane: { median: 4300, topQuartile: 9230, adr: 860, occupancy: 26, commission: 15 },
};
const casablancaMedians = cityBaselines.Casablanca.byBedrooms!;
const bedroomKey = (bedrooms: number) => Math.min(Math.max(Math.round(bedrooms), 0), 4) as 0 | 1 | 2 | 3 | 4;
const sizeFactor = (bedrooms: number) => casablancaMedians[bedroomKey(bedrooms)] / casablancaMedians[2];
// Écart moyen constaté à Casablanca entre logements gérés par une conciergerie et logements gérés par leur propriétaire (AirROI).
export const managedUplift = 1.2;

export type Comparable = { name: string; nightly: number; occupancy: number };
export type Scenarios = { low: number; mid: number; high: number; source: 'pricelabs' | 'comparables' | 'market'; method: string };

export type AreaAdjustment = { name: string; index: number; source: string; period: string };
const decimal = (value: number) => value.toFixed(2).replace('.', ',');

export function marketScenarios(city: EstimatorCity, bedrooms: number, adjustmentPercent: number, area?: AreaAdjustment | null): Scenarios {
  const base = cityBaselines[city];
  const factor = 1 + adjustmentPercent / 100;
  const sign = adjustmentPercent > 0 ? '+' : '';
  const areaFactor = base.byBedrooms && area ? area.index : 1;
  const mid = base.byBedrooms ? base.byBedrooms[bedroomKey(bedrooms)] * areaFactor * factor : (base.median ?? 0) * sizeFactor(bedrooms) * factor;
  const sizeLabel = bedrooms <= 0 ? 'des studios' : bedrooms >= 4 ? 'des logements de 4 chambres et plus' : `des logements de ${bedrooms} chambre${bedrooms > 1 ? 's' : ''}`;
  const areaText = base.byBedrooms && area ? `, multiplié par l’indice du secteur ${area.name} (${decimal(area.index)} : revenu moyen du secteur ÷ revenu moyen de Casablanca, ${area.source}, ${area.period})` : '';
  const method = base.byBedrooms
    ? `Revenu médian ${sizeLabel} entiers à Casablanca (AirROI, nov. 2025 – oct. 2026)${areaText}, ajusté de ${sign}${adjustmentPercent} %.`
    : `Revenu médian à ${city} (AirROI, déc. 2025 – nov. 2026 : ${base.adr} MAD par nuit, ${base.occupancy} % d’occupation), adapté à la taille et ajusté de ${sign}${adjustmentPercent} %.`;
  return { low: mid * 0.75, mid, high: mid * managedUplift, source: 'market', method };
}

// Occupation visée pour une annonce bien gérée : un objectif de COOHOSTY, pas une moyenne mesurée.
export const MANAGED_OCCUPANCY = 60;
const NIGHTS_PER_MONTH = 30.4;

/**
 * Revenus mensuels à partir du prix par nuit et du taux de remplissage :
 * prudent = occupation moyenne de la ville, typique = occupation du quartier (ou entre les deux),
 * bien gérée = objectif de 60 %.
 */
export function occupancyScenarios(input: { city: EstimatorCity; nightly: number; adjustmentPercent?: number; area?: { name: string; occupancy: number; source: string; period: string } | null }): Scenarios {
  const cityOccupancy = cityBaselines[input.city].occupancy ?? 35;
  const typical = input.area ? input.area.occupancy : Math.round((cityOccupancy + MANAGED_OCCUPANCY) / 2);
  const nightly = input.nightly * (1 + (input.adjustmentPercent ?? 0) / 100);
  const month = (occupancy: number) => nightly * occupancy / 100 * NIGHTS_PER_MONTH;
  const low = month(cityOccupancy), mid = Math.max(low, month(typical)), high = Math.max(mid, month(MANAGED_OCCUPANCY));
  const typicalText = input.area ? `${typical} % (occupation du secteur ${input.area.name}, ${input.area.source}, ${input.area.period})` : `${typical} % (entre la moyenne de la ville et l’objectif)`;
  return {
    low, mid, high, source: 'market',
    method: `Prix de ${Math.round(nightly)} MAD par nuit × taux d’occupation × 30 nuits. Prudent : ${cityOccupancy} % (moyenne de ${input.city}, AirROI). Typique : ${typicalText}. Bien gérée : ${MANAGED_OCCUPANCY} %, l’objectif COOHOSTY pour une annonce bien gérée (pas une moyenne mesurée).`,
  };
}

export function comparableScenarios(comparables: Comparable[], adjustmentPercent: number): Scenarios | null {
  const valid = comparables.filter(item => item.nightly > 0 && item.occupancy > 0 && item.occupancy <= 100);
  if (valid.length < 3) return null;
  const nightly = valid.reduce((sum, item) => sum + item.nightly, 0) / valid.length;
  const occupancy = valid.reduce((sum, item) => sum + item.occupancy, 0) / valid.length;
  const mid = nightly * (occupancy / 100) * 30.4 * (1 + adjustmentPercent / 100);
  return { low: mid * 0.75, mid, high: mid * managedUplift, source: 'comparables', method: `${valid.length} annonces comparables relevées : ${Math.round(nightly)} MAD par nuit et ${Math.round(occupancy)} % d’occupation en moyenne.` };
}

export function pricelabsScenarios(benchmark: { lower: number; upper: number; listings: number }, rate: number): Scenarios {
  const low = benchmark.lower * rate, high = benchmark.upper * rate;
  return { low, mid: (low + high) / 2, high, source: 'pricelabs', method: `PriceLabs : ${benchmark.listings} annonces comparables de même taille autour de l’adresse, revenus annuels du 25e au 75e percentile divisés par 12.` };
}

export function ownerKeeps(monthlyRevenue: number, airbnbFeePercent: number, commissionPercent: number, monthlyCharges: number) {
  const fee = monthlyRevenue * airbnbFeePercent / 100;
  const payout = monthlyRevenue - fee;
  const commission = payout * commissionPercent / 100;
  return { fee, payout, commission, charges: monthlyCharges, keeps: payout - commission - monthlyCharges };
}
