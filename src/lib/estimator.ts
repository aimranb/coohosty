// Calculs de l'estimateur interne COOHOSTY (espace admin).
// Repli sans PriceLabs : statistiques publiques AirROI, annonces Airbnb actives de déc. 2025 à nov. 2026.
// Casablanca : revenu annuel médian par nombre de chambres. Autres villes : revenu mensuel médian toutes tailles,
// adapté à la taille avec les écarts observés à Casablanca (1 ch. = 0,77 × 2 ch. ; 3 ch. = 1,62 × 2 ch.).

export const estimatorCities = ['Casablanca', 'Meknès', 'Fès', 'Ifrane'] as const;
export type EstimatorCity = typeof estimatorCities[number];

type CityBaseline = { byBedrooms?: Record<1 | 2 | 3, number>; median?: number; topQuartile?: number; adr?: number; occupancy?: number; commission: number };
export const cityBaselines: Record<EstimatorCity, CityBaseline> = {
  Casablanca: { byBedrooms: { 1: 53300 / 12, 2: 69200 / 12, 3: 112000 / 12 }, commission: 20 },
  'Meknès': { median: 4170, topQuartile: 7880, adr: 590, occupancy: 29, commission: 20 },
  'Fès': { median: 5320, topQuartile: 10800, adr: 755, occupancy: 31, commission: 15 },
  Ifrane: { median: 4300, topQuartile: 9230, adr: 860, occupancy: 26, commission: 15 },
};
const sizeFactor = (bedrooms: number) => (bedrooms <= 1 ? 0.77 : bedrooms === 2 ? 1 : 1.62);
// Écart moyen constaté à Casablanca entre logements gérés par une conciergerie et logements gérés par leur propriétaire (AirROI).
export const managedUplift = 1.2;

export type Comparable = { name: string; nightly: number; occupancy: number };
export type Scenarios = { low: number; mid: number; high: number; source: 'pricelabs' | 'comparables' | 'market'; method: string };

export function marketScenarios(city: EstimatorCity, bedrooms: number, adjustmentPercent: number): Scenarios {
  const base = cityBaselines[city];
  const factor = 1 + adjustmentPercent / 100;
  const sign = adjustmentPercent > 0 ? '+' : '';
  const mid = base.byBedrooms ? base.byBedrooms[Math.min(Math.max(bedrooms, 1), 3) as 1 | 2 | 3] * factor : (base.median ?? 0) * sizeFactor(bedrooms) * factor;
  const method = base.byBedrooms
    ? `Revenu médian des annonces de même taille à Casablanca (AirROI, déc. 2025 – nov. 2026), ajusté de ${sign}${adjustmentPercent} %.`
    : `Revenu médian à ${city} (AirROI, déc. 2025 – nov. 2026 : ${base.adr} MAD par nuit, ${base.occupancy} % d’occupation), adapté à la taille et ajusté de ${sign}${adjustmentPercent} %.`;
  return { low: mid * 0.75, mid, high: mid * managedUplift, source: 'market', method };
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
