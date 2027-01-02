import { placeLabel } from '@/config/casablanca-places';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { AuditProgress } from '@/components/listing-audit/audit-landing';
import { ListingAuditReport } from '@/components/listing-audit/report';
import { ListingAuditForm } from '@/components/listing-audit/listing-audit-form';
import { AuditOrder } from '@/components/listing-audit/listing-result';
import { auditPreview, auditResult, buildAudit, listingAuditSchema } from '@/lib/listing-audit';
import { listingCriteria } from '@/lib/audit-tools';
import fr from '../messages/fr.json';
import en from '../messages/en.json';
import ar from '../messages/ar.json';

const data = listingAuditSchema.parse({
  listingUrl: 'https://www.airbnb.com/rooms/1', title: 'Bel appartement', city: 'Casablanca', areaId: 'maarif', type: 'apartment', bedrooms: '2',
  images: [{ mediaType: 'image/jpeg', data: 'A'.repeat(200) }], fullName: 'Samir', phone: '+212600000000', consent: true, locale: 'fr',
  submissionKey: '0f7b3a5e-2a6c-4c55-9a51-3a3f2a4b6c7d', honeypot: '',
});
const audit = buildAudit(data, {
  summary: 'Bilan court.', strengths: ['Quartier central'],
  criteria: listingCriteria.map(item => ({ id: item.id, level: item.id === 'title' ? 'ko' : 'ok', observation: 'Observation', fix: item.id === 'title' ? 'Mettre le quartier dans le titre.' : '' })),
  titles: [{ lang: 'fr', text: 'Titre FR' }, { lang: 'en', text: 'Title EN' }, { lang: 'fr', text: 'Titre été', season: 'ete' }, { lang: 'fr', text: 'Titre hiver', season: 'hiver' }], descriptionFr: 'Texte FR', descriptionEn: 'Text EN', seasonalPlan: ['Ramadan 2027 : cuisine équipée'],
  photoPlan: ['Séjour'], amenitiesToAdd: [], pricingAdvice: 'Conseil prix.', visibilityActions: ['Action'],
}, 'test');
const wrap = (node: React.ReactNode) => renderToStaticMarkup(<NextIntlClientProvider locale="fr" timeZone="Africa/Casablanca" messages={{ listingAudit: fr.listingAudit }}>{node}</NextIntlClientProvider>);

describe('listing audit pages', () => {
  it('renders the full report with fixes, texts, prices and income', () => {
    const html = renderToStaticMarkup(<ListingAuditReport audit={audit} order="AUD-ABC123"/>);
    for (const text of ['Commande <bdi>AUD-ABC123</bdi>', 'Mettre le quartier dans le titre.', 'Titre FR', 'Texte FR', 'Prix de base', 'Revenus possibles', 'Juillet', 'déduits de votre première commission', 'jusqu’à +', 'Potentiel estimé', 'Été', 'Hiver', 'Meilleur quart', 'Aujourd’hui', 'wa.me/', 'Selon la saison', 'Ramadan 2027 : cuisine équipée']) expect(html).toContain(text);
    const old = { ...audit, fixes: audit.fixes.map(item => ({ id: item.id, label: item.label, fix: item.fix, gain: item.gain })) };
    expect(renderToStaticMarkup(<ListingAuditReport audit={old} order="AUD-OLD"/>)).not.toContain('Potentiel estimé');
  });
  it.each([['fr', fr], ['en', en], ['ar', ar]] as const)('starts with just the link and an interactive example in %s', (locale, messages) => {
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale={locale} messages={{ listingAudit: messages.listingAudit }} timeZone="Africa/Casablanca" onError={error => { throw error; }}>
        <ListingAuditForm locale={locale} payment={null}/>
      </NextIntlClientProvider>
    );
    const copy = messages.listingAudit.landing;
    for (const text of [copy.start, copy.title, copy.faq, copy.credit, copy.follow, '0 MAD', '490 MAD', 'id="la-url"', 'id="audit-example"', 'id="audit-offer"']) expect(html).toContain(text);
    // Démo tournée le 2 janvier 2027 sur le parcours actuel : français et anglais. Elle n'est téléchargée qu'au clic.
    expect(html.includes(`/videos/guide-coohosty-score-${locale}-v3.mp4`)).toBe(locale !== 'ar');
    if (locale !== 'ar') expect(html).toContain('preload="none"');
    expect(html).toContain(copy.applied);
    for (const field of ['la-phone', 'la-name', 'la-area', 'la-images']) expect(html).not.toContain('id="' + field + '"');
    expect(html.match(/<tbody>[\s\S]*?<\/tbody>/)?.[0].match(/<tr>/g)).toHaveLength(9);
  });

  it('shows simultaneous analyses without completing the report early', () => {
    const html = wrap(<AuditProgress stage="analysis"/>);
    expect(html.match(/data-state="done"/g)).toHaveLength(2);
    expect(html.match(/data-state="active"/g)).toHaveLength(2);
    expect(html.match(/data-state="waiting"/g)).toHaveLength(1);
  });
  it('shows the score, hides the detail and gives the bank details', () => {
    const html = wrap(<AuditOrder locale="fr" result={{ order: { id: 'abc', key: 'k', number: 'AUD-ABC123', amount: 490 }, preview: auditPreview(audit) }} payment={{ beneficiary: 'Aimrane', bank: 'Banque', rib: '000 111 222' }}/>);
    for (const text of ['1 correction trouvée', fr.listingAudit.flow.service, 'Mettre le quartier dans le titre.', 'AUD-ABC123', '490 MAD', '000 111 222', '/fr/audit-annonce/abc?k=k']) expect(html).toContain(text);
    expect(html).not.toContain('Texte FR');
  });
  it.each([['fr', fr], ['en', en], ['ar', ar]] as const)('asks for the name and WhatsApp before the score in %s', (locale, messages) => {
    const open = { ...audit, facts: { cover: 'https://a0.muscache.com/im/x.jpg?im_w=720', photos: 9, amenities: 20, newListing: false },
      criteria: audit.criteria.map(item => item.id === 'cover' ? { ...item, level: 'ko' as const, observation: 'Photo sombre.' } : ['instant', 'price'].includes(item.id) ? { ...item, level: 'unknown' as const } : item) };
    const show = (unlocked: boolean) => renderToStaticMarkup(
      <NextIntlClientProvider locale={locale} timeZone="Africa/Casablanca" messages={{ listingAudit: messages.listingAudit }} onError={error => { throw error; }}>
        <AuditOrder locale={locale} result={{ order: { id: 'abc', key: 'k', number: 'AUD-ABC123', amount: 490 }, ...auditResult(open, unlocked), unlocked }} payment={{ beneficiary: 'Aimrane', bank: '', rib: '000 111 222' }}/>
      </NextIntlClientProvider>);
    const html = show(true), locked = show(false);
    const copy = messages.listingAudit.flow;
    for (const text of ['id="la-name"', 'id="la-phone"', copy.gateReady, copy.gateTitle, copy.gateText, copy.gateSubmit]) expect(locked).toContain(text);
    for (const hidden of ['--score', messages.listingAudit.verdicts.good, messages.listingAudit.verdicts.fair, messages.listingAudit.verdicts.poor, 'Photo sombre.', 'Mettre le quartier dans le titre.', '000 111 222', copy.askTitle, 'listingAudit.']) expect(locked).not.toContain(hidden);
    for (const text of ['--score', 'Mettre le quartier dans le titre.', '000 111 222', 'Photo sombre.', 'a0.muscache.com', copy.cover_ko, copy.askTitle, copy.ask_instantBook, 'id="la-quick-price"', '<b>9</b>', '<b>26</b>']) expect(html).toContain(text);
    for (const hidden of ['id="la-phone"', copy.gateTitle, copy.ask_cancellation, 'listingAudit.']) expect(html).not.toContain(hidden);
  });
  it.each([
    ['fr', fr, 'Motif du virement'],
    ['en', en, 'Transfer reference'],
    ['ar', ar, 'سبب التحويل'],
  ] as const)('keeps the transfer reference separate from the market range in %s', (locale, messages, label) => {
    const preview = auditPreview(audit);
    const html = renderToStaticMarkup(
      <NextIntlClientProvider locale={locale} timeZone="Africa/Casablanca" messages={{ listingAudit: messages.listingAudit }}
        onError={error => { throw error; }}>
        <AuditOrder locale={locale} result={{ order: { id: 'abc', key: 'k', number: 'AUD-XYZ123', amount: 490 }, preview }}
          payment={{ beneficiary: 'Test', bank: 'Bank', rib: '000 111 222' }}/>
      </NextIntlClientProvider>
    );
    expect(html).toContain(placeLabel(preview.comparison!.name, locale));
    expect(html).toContain(messages.listingAudit.landing.indicative);
    expect(html).toContain(label + '</span><strong>AUD-XYZ123</strong>');
    expect(html).not.toContain('listingAudit.');
  });

  it('shows price steps and hides the launch price for a listing with reviews', () => {
    const reviewed = buildAudit({ ...data, nightlyPrice: 400, reviews: 29 }, {
      summary: 'Bilan.', strengths: [], criteria: listingCriteria.map(item => ({ id: item.id, level: 'ok', observation: '', fix: '' })),
      titles: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [], pricingAdvice: 'Prix.', visibilityActions: [],
    }, 'test');
    const html = renderToStaticMarkup(<ListingAuditReport audit={reviewed} order="AUD-X"/>);
    expect(html).toContain('Palier 1');
    expect(html).not.toContain('Prix de lancement');
    expect(renderToStaticMarkup(<ListingAuditReport audit={audit} order="AUD-X"/>)).toContain('Prix de lancement');
  });
  it('shows copy buttons, highlights what to confirm and rates each section', () => {
    const withMarks = buildAudit(data, {
      summary: 'Bilan.', strengths: [], criteria: listingCriteria.map(item => ({ id: item.id, level: item.id === 'description' ? 'mid' : 'ok', observation: '', fix: '' })),
      titles: [{ lang: 'fr', text: 'Titre FR' }], descriptionFr: 'Lit [à confirmer] confortable.', descriptionEn: 'Bed [to confirm].', photoPlan: ['Séjour', 'Cuisine'], amenitiesToAdd: [], pricingAdvice: 'Prix.', visibilityActions: [],
    }, 'test');
    const html = renderToStaticMarkup(<ListingAuditReport audit={withMarks} order="AUD-X" actions={<button type="button">PDF</button>}/>);
    for (const text of ['Copier', 'Copier la description', '<mark>[à confirmer]</mark>', '3<small>/6</small>', 'Couverture', '>PDF<']) expect(html).toContain(text);
  });
});
