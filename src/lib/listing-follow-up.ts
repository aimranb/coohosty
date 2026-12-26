import { estimatorCities } from './estimator';
import { hasReviewLimit, limitScore, PAYMENT_PREFIX, type ListingAudit, typeLabels, type ListingAuditData } from './listing-audit';
import { scoreListing, type Level } from './audit-tools';

export function followUpDate(activities: { action: string; createdAt: Date }[]) {
  const paid = activities.filter(item => item.action.startsWith(PAYMENT_PREFIX)).map(item => item.createdAt.getTime());
  return paid.length ? new Date(Math.min(...paid) + 30 * 86400000) : null;
}

// Les rapports créés avant l'ajout du suivi contiennent les libellés uniquement.
export function originalProperty(audit: ListingAudit) {
  const { listing, settings } = audit;
  const city = settings?.city ?? estimatorCities.find(name => name === listing.city) ?? 'other';
  const type = settings?.type ?? (Object.keys(typeLabels) as ListingAuditData['type'][]).find(t => typeLabels[t] === listing.type) ?? 'apartment';
  return {
    listingUrl: listing.url, city, cityOther: city === 'other' ? listing.city : '', type, bedrooms: String(listing.bedrooms),
    areaId: settings?.areaId ?? '', areaOther: settings?.areaOther || listing.areaName || '',
  };
}

export function commonScores(before: ListingAudit, after: ListingAudit) {
  const common = before.criteria.filter(a => a.level !== 'unknown' && after.criteria.some(b => b.id === a.id && b.level !== 'unknown'));
  function score(audit: ListingAudit) {
    const entries = audit.criteria.filter(c => common.some(a => a.id === c.id));
    const { score: value } = scoreListing(Object.fromEntries(entries.map(c => [c.id, c.level as Level])), Object.fromEntries(entries.map(c => [c.id, c.measured])));
    // Même règle pour les deux dates, y compris pour un audit créé avant le plafond.
    return limitScore(value, hasReviewLimit(entries.find(c => c.id === 'reviews')?.level, audit.listing.reviews));
  }
  return { count: common.length, before: score(before), after: score(after) };
}
