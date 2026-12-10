import type { Locale } from '@/config/site';

export const cohostingCities = [
  { id: 'casablanca', name: 'Casablanca', names: { fr: 'Casablanca', en: 'Casablanca', ar: 'الدار البيضاء' }, image: '/images/optimized/casablanca-original-0aadd1a16f.webp', path: '/services/conciergerie-casablanca', areas: ['Maârif', 'Gauthier', 'Racine', 'Aïn Diab'] },
  { id: 'meknes', name: 'Meknès', names: { fr: 'Meknès', en: 'Meknes', ar: 'مكناس' }, image: '/images/optimized/meknes-original-e07149895e.webp', path: '/services/conciergerie-meknes', areas: ['Hamria', 'Ville Nouvelle', 'Médina', 'Marjane'] },
  { id: 'fes', name: 'Fès', names: { fr: 'Fès', en: 'Fez', ar: 'فاس' }, image: '/images/optimized/fes-original-ef44f01428.webp', path: '/services/conciergerie-fes', areas: ['Ville Nouvelle', 'Agdal', 'Médina', 'Route d’Imouzzer'] },
  { id: 'rabat', name: 'Rabat', names: { fr: 'Rabat', en: 'Rabat', ar: 'الرباط' }, image: '/images/optimized/rabat-original-8eff31fa96.webp', path: '/services/conciergerie-rabat', areas: ['Agdal', 'Hassan', 'Souissi', 'Hay Riad'] },
  { id: 'marrakech', name: 'Marrakech', names: { fr: 'Marrakech', en: 'Marrakech', ar: 'مراكش' }, image: '/images/optimized/hero-interior-warm-98ad1d0a55.webp', path: '/services/conciergerie-marrakech', areas: ['Guéliz', 'Hivernage', 'Médina', 'Palmeraie'] },
  { id: 'tanger', name: 'Tanger', names: { fr: 'Tanger', en: 'Tangier', ar: 'طنجة' }, image: '/images/optimized/tanger-original-2a22a7ac35.webp', path: '/services/conciergerie-tanger', areas: ['Malabata', 'Iberia', 'Centre-ville', 'Marshan'] },
] as const;
export type CityMarket = typeof cohostingCities[number]['id'];
export type CohostingCity = typeof cohostingCities[number];
/** Cities where our own team handles cleaning, keys and check-in. Other cities get digital management. */
export const onSiteMarkets: readonly CityMarket[] = ['casablanca', 'meknes'];
export const commissionRates = { onSite: 0.2, digital: 0.15 } as const;
export function isOnSiteMarket(market: CityMarket) { return onSiteMarkets.includes(market); }
export function cityCommissionRate(market: CityMarket) { return isOnSiteMarket(market) ? commissionRates.onSite : commissionRates.digital; }
export const cityPageModified = '2026-10-13';
export function isCityMarket(value: unknown): value is CityMarket { return cohostingCities.some(city => city.id === value); }
export function getCohostingCity(market: CityMarket) { return cohostingCities.find(city => city.id === market)!; }
export function cityName(market: CityMarket, locale: Locale) { return getCohostingCity(market).names[locale]; }
