import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { listingCriteria } from '@/lib/audit-tools';
import { buildAudit, listingAuditSchema, requestComments } from '@/lib/listing-audit';

const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock('@/lib/db', () => ({ db: { auditRequest: { findMany } } }));
vi.mock('@/server/auth', () => ({ requireAdmin: async () => ({ id: 'admin' }) }));
import ScorePage from '@/app/admin/(protected)/score/page';

afterEach(() => vi.unstubAllEnvs());
const row = (index: number, origin: string, phone: string, paid = false) => {
  const data = listingAuditSchema.parse({
    listingUrl: `https://www.airbnb.fr/rooms/${1000 + index}`, title: `Annonce ${index}`, city: 'Casablanca', areaId: 'maarif', type: 'apartment', bedrooms: 1,
    bookedNights: 10 + index, origin, locale: 'fr', submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d', honeypot: '',
  });
  const audit = buildAudit(data, { summary: '', strengths: [], titles: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [], pricingAdvice: '', visibilityActions: [], criteria: listingCriteria.map(({ id }) => ({ id, level: 'ok', observation: '', fix: '' })) }, 'test');
  return { id: String(index), createdAt: new Date(), phone, comments: requestComments(data, { type: 'Type', bedrooms: 'Bedrooms', city: 'City', address: 'Address' }, audit), activities: paid ? [{ action: 'Paiement reçu · 490 MAD' }] : [] };
};

it('shows which ad brings clients, the daily limit and what is missing', async () => {
  vi.stubEnv('PAYMENT_RIB', ''); vi.stubEnv('LISTING_AUDIT_DAILY_LIMIT', '40');
  findMany.mockResolvedValue([row(1, 'facebook / score / video-1', '+212600000000', true), row(2, 'facebook / score / video-1', ''), row(3, '', '')]);
  const html = renderToStaticMarkup(await ScorePage());
  for (const text of ['3 / 40', '<td>facebook / score / video-1</td><td>2</td><td>1</td><td>1</td>', '<td>Direct ou inconnu</td><td>1</td><td>0</td><td>0</td>', 'Votre RIB manque', '3 annonces sur 10']) expect(html).toContain(text);
});
it('reads old and empty requests without failing', async () => {
  findMany.mockResolvedValue([{ id: 'x', createdAt: new Date(), phone: '+212', comments: null, activities: [] }]);
  expect(renderToStaticMarkup(await ScorePage())).toContain('Direct ou inconnu');
  findMany.mockResolvedValue([]);
  expect(renderToStaticMarkup(await ScorePage())).toContain('Aucun test pour le moment');
});
