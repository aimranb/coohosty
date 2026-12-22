export const performanceOfferPath = '/paiement-au-resultat';
export const performanceOfferModified = '2026-12-22';
export const PERFORMANCE_FEE_RATE = 0.3;

/** Our share is a part of the added revenue only: no increase, no invoice. */
export function performanceShare(reference: number, actual: number) {
  const added = Math.max(0, actual - reference);
  const fee = Math.round(added * PERFORMANCE_FEE_RATE);
  return { added, fee, kept: added - fee };
}

type ReferenceMonth = { previousRevenue: number; previousNights: number; nights: number; market: number };

/** Same month one year earlier, for the nights open now, moved by the city's market. */
export function referenceRevenue({ previousRevenue, previousNights, nights, market }: ReferenceMonth) {
  return previousNights > 0 ? Math.round(previousRevenue / previousNights * nights * market) : 0;
}

/** Invented figures, the same as in the contract's annex. */
export const exampleMonths = [
  { previousRevenue: 4000, previousNights: 28, nights: 28, market: 1, actual: 6500 },
  { previousRevenue: 5000, previousNights: 31, nights: 31, market: 1.1, actual: 8500 },
  { previousRevenue: 5000, previousNights: 30, nights: 24, market: 1, actual: 7500 },
];
