import type { Locale } from '@/config/site';

/** Thousands are spaced as on the audit pages (4 500), except in English (4,500). */
export const formatNumber = (value: number, locale: Locale, digits = 0) =>
  new Intl.NumberFormat(locale === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value);
export const formatMad = (value: number, locale: Locale) => `${formatNumber(value, locale)} MAD`;
