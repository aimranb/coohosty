import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { AuditOrder } from '@/components/listing-audit/listing-audit-form';
import { casablancaStudy, casablancaStudyBrief } from '@/config/casablanca-study';
import { listingCriteria } from '@/lib/audit-tools';
import { auditPreview, buildAudit, listingAuditSchema, projectedScore, REVIEW_LIMIT, type ModelOutput } from '@/lib/listing-audit';
import { commonScores } from '@/lib/listing-follow-up';
import { comparableRange } from '@/lib/listing-market';
import ar from '../messages/ar.json';
import en from '../messages/en.json';
import fr from '../messages/fr.json';

const build = (rating: number | '', reviews: number, level: 'ok' | 'ko' = 'ko', others: 'ok' | 'ko' = 'ok') => buildAudit(listingAuditSchema.parse({
  listingUrl: 'https://www.airbnb.fr/rooms/12345678', title: 'Appartement', city: 'Casablanca', areaId: 'maarif', type: 'apartment', bedrooms: 2, nightlyPrice: 850, rating, reviews,
  fullName: 'Test interne', phone: '+212600000000', consent: true, honeypot: '', locale: 'fr', submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d',
}), {
  summary: '', strengths: [], titles: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [], pricingAdvice: '', visibilityActions: [],
  criteria: listingCriteria.map(({ id }) => ({ id, level: id === 'reviews' ? level : id === 'title' ? 'ko' : others, observation: 'Vu', fix: 'À faire' })),
} as unknown as ModelOutput, 'test');

describe('note plafonnée par les avis', () => {
  it('never calls a home with bad reviews a correct listing', () => {
    const audit = build(4.33, 33);
    expect(audit).toMatchObject({ score: REVIEW_LIMIT, verdict: 'Annonce à retravailler', reviewLimit: true });
    expect(auditPreview(audit)).toMatchObject({ level: 'poor', reviewLimit: true, reach: REVIEW_LIMIT });
  });
  it('goes up again only once the reviews are fixed', () => {
    const audit = build(4.33, 33);
    expect(projectedScore(audit, ['title'])).toBe(REVIEW_LIMIT);
    expect(projectedScore(audit, ['title', 'reviews'])).toBe(100);
  });
  it('spares good reviews, new listings and one unlucky review', () => {
    expect(build(4.9, 33, 'ok')).not.toHaveProperty('reviewLimit');
    expect(build('', 0)).not.toHaveProperty('reviewLimit');
    expect(build(4, 2).score).toBeGreaterThan(REVIEW_LIMIT);
  });
  it('keeps a score that is already lower', () => {
    expect(build(4.33, 33, 'ko', 'ko').score).toBe(0);
  });
  it('compares both dates with the same rule, even for an older audit', () => {
    const { reviewLimit: _limit, ...older } = build(4.33, 33);
    void _limit;
    expect(commonScores(older, build(4.33, 33))).toMatchObject({ before: REVIEW_LIMIT, after: REVIEW_LIMIT });
  });
  it('explains the limit in the three languages', () => {
    for (const [locale, messages] of [['fr', fr], ['en', en], ['ar', ar]] as const) {
      const html = renderToStaticMarkup(<NextIntlClientProvider locale={locale} timeZone="Africa/Casablanca" messages={{ listingAudit: messages.listingAudit }}>
        <AuditOrder locale={locale} payment={null} result={{ order: { id: 'a', key: 'k', number: 'AUD-ABC123', amount: 490 }, preview: auditPreview(build(4.33, 33)) }}/></NextIntlClientProvider>);
      expect(html).toContain(messages.listingAudit.reviewLimit.replace('{limit}', String(REVIEW_LIMIT)));
    }
  });
});

it('gives the model the same two-bedroom price as the calculated range', () => {
  const { night } = casablancaStudy.twoBedrooms;
  const range = comparableRange({ areaId: 'maarif', bedrooms: 2 })!;
  expect(range.base).toBeGreaterThanOrEqual(night.low);
  expect(range.base).toBeLessThanOrEqual(night.high);
  const brief = casablancaStudyBrief({ areaId: 'maarif', bedrooms: 2, nightlyPrice: 560 });
  expect(brief).toContain(`prix médian ${night.median} MAD`);
  expect(brief).not.toContain('650 MAD,');
});
