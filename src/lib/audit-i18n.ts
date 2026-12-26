// Traduction des textes propres à une annonce. L'audit est toujours écrit et enregistré en français (l'admin le relit tel
// quel) ; la traduction est gardée à côté, phrase par phrase, pour le propriétaire qui a choisi l'arabe ou l'anglais.
import { comparisonText } from './listing-market';
import { demandSignal } from './listing-signals';
import type { ListingAudit } from './listing-audit';

/** Toutes les phrases à traduire, sans doublon. Les titres et les descriptions à publier restent en français et en anglais. */
export function auditTexts(audit: ListingAudit): string[] {
  const { ai, market } = audit;
  const demand = demandSignal(audit.listing.bookedNights);
  return [...new Set([
    ai.summary, ...ai.strengths, ...audit.criteria.map(item => item.observation), ...audit.fixes.map(item => item.fix),
    ...ai.photoPlan, ...ai.amenitiesToAdd, ai.pricingAdvice, ...ai.visibilityActions, ...(ai.seasonalPlan ?? []),
    ...(demand ? [demand.advice] : []), ...(market.comparison ? [comparisonText(market.comparison)] : []), ...(market.scenarios ? [market.scenarios.method] : []),
  ].map(text => text.trim()).filter(Boolean))];
}

/** Traducteur de l'audit : la phrase traduite si elle existe dans cette langue, sinon la phrase française. */
export function auditTranslator(audit: Pick<ListingAudit, 'i18n'>, locale: string) {
  const texts = locale !== 'fr' && audit.i18n?.locale === locale ? audit.i18n.texts : {};
  // En arabe, un titre en lettres latines est isolé : sinon « 2 chambres | Parking » s'affiche dans le désordre.
  const isolate = (text: string) => locale === 'ar' ? text.replace(/«\s*([^»]*[A-Za-z][^»]*?)\s*»/g, '«\u2066$1\u2069»') : text;
  // La consigne « [à confirmer] » reste parfois en français dans la traduction.
  const confirm = (text: string) => locale === 'fr' ? text : text.replace(/\[(?:à|a) confirmer\]/gi, locale === 'ar' ? '[للتأكيد]' : '[to confirm]');
  return (text: string) => Object.hasOwn(texts, text.trim()) ? isolate(confirm(texts[text.trim()])) : text;
}
