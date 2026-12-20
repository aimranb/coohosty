import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextIntlClientProvider } from 'next-intl';
import { ListingAuditReport } from '@/components/listing-audit/report';
import { AuditOrder, ListingAuditForm } from '@/components/listing-audit/listing-audit-form';
import { auditPreview, buildAudit, listingAuditSchema } from '@/lib/listing-audit';
import { listingCriteria } from '@/lib/audit-tools';
import fr from '../messages/fr.json';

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
const wrap = (node: React.ReactNode) => renderToStaticMarkup(<NextIntlClientProvider locale="fr" messages={{ listingAudit: fr.listingAudit }}>{node}</NextIntlClientProvider>);

describe('listing audit pages', () => {
  it('renders the full report with fixes, texts, prices and income', () => {
    const html = renderToStaticMarkup(<ListingAuditReport audit={audit} order="AUD-ABC123"/>);
    for (const text of ['Commande AUD-ABC123', 'Mettre le quartier dans le titre.', 'Titre FR', 'Texte FR', 'Prix de base', 'Revenus possibles', 'Juillet', 'déduits de votre première commission', 'Potentiel indicatif : +', 'Potentiel total indicatif', 'Été · 9 / 50', 'Hiver · 11 / 50', 'Selon la saison', 'Ramadan 2027 : cuisine équipée']) expect(html).toContain(text);
    const old = { ...audit, fixes: audit.fixes.map(item => ({ id: item.id, label: item.label, fix: item.fix, gain: item.gain })) };
    expect(renderToStaticMarkup(<ListingAuditReport audit={old} order="AUD-OLD"/>)).not.toContain('Potentiel indicatif');
  });
  it('renders the form', () => {
    const html = wrap(<ListingAuditForm locale="fr" payment={null}/>);
    for (const text of ['Lien de l’annonce', 'Ajouter des captures d’écran', 'Voir ma note gratuite', 'Ex. : Maârif, Gauthier, Californie', 'Tapez votre quartier', 'Plus de détails (facultatif)', 'Facultatif pour Airbnb', 'Les équipements', 'Les règles et l’annulation']) expect(html).toContain(text);
  });
  it('shows the score, hides the detail and gives the bank details', () => {
    const html = wrap(<AuditOrder locale="fr" result={{ order: { id: 'abc', key: 'k', number: 'AUD-ABC123', amount: 490 }, preview: auditPreview(audit) }} payment={{ beneficiary: 'Aimrane', bank: 'Banque', rib: '000 111 222' }}/>);
    for (const text of ['1 correction trouvée', 'Mettre le quartier dans le titre.', 'AUD-ABC123', '490 MAD', '000 111 222', '/fr/audit-annonce/abc?k=k']) expect(html).toContain(text);
    expect(html).not.toContain('Texte FR');
  });
  it('shows price steps and hides the launch price for a listing with reviews', () => {
    const reviewed = buildAudit({ ...data, nightlyPrice: 400, reviews: 29 }, {
      summary: 'Bilan.', strengths: [], criteria: listingCriteria.map(item => ({ id: item.id, level: 'ok', observation: '', fix: '' })),
      titles: [], descriptionFr: '', descriptionEn: '', photoPlan: [], amenitiesToAdd: [], pricingAdvice: 'Prix.', visibilityActions: [],
    }, 'test');
    const html = renderToStaticMarkup(<ListingAuditReport audit={reviewed} order="AUD-X"/>);
    expect(html).toContain('Montée conseillée par paliers');
    expect(html).not.toContain('Prix de lancement');
    expect(renderToStaticMarkup(<ListingAuditReport audit={audit} order="AUD-X"/>)).toContain('Prix de lancement');
  });
  it('shows copy buttons, highlights what to confirm and rates each section', () => {
    const withMarks = buildAudit(data, {
      summary: 'Bilan.', strengths: [], criteria: listingCriteria.map(item => ({ id: item.id, level: item.id === 'description' ? 'mid' : 'ok', observation: '', fix: '' })),
      titles: [{ lang: 'fr', text: 'Titre FR' }], descriptionFr: 'Lit [à confirmer] confortable.', descriptionEn: 'Bed [to confirm].', photoPlan: ['Séjour', 'Cuisine'], amenitiesToAdd: [], pricingAdvice: 'Prix.', visibilityActions: [],
    }, 'test');
    const html = renderToStaticMarkup(<ListingAuditReport audit={withMarks} order="AUD-X" actions={<button type="button">PDF</button>}/>);
    for (const text of ['Copier', 'Copier la description', '<mark>[à confirmer]</mark>', 'Description actuelle : 3/6', 'COUVERTURE', '>PDF<']) expect(html).toContain(text);
  });
});
