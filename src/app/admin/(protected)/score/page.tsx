import Link from 'next/link';
import { db } from '@/lib/db';
import { requireAdmin } from '@/server/auth';
import { dailyAuditLimit } from '@/server/rate-limit';
import { paymentDetails } from '@/server/payment';
import { isComplete, isPaid, LISTING_AUDIT_SOURCE, splitComments } from '@/lib/listing-audit';
import { checkedListings, MIN_LISTINGS, scoreCheck } from '@/lib/score-check';

const DAYS = 30;
const verdicts = {
  wait: '', yes: 'La note suit bien les réservations : les annonces mieux notées louent plus.',
  weak: 'La note suit un peu les réservations. Ajoutez des annonces avant de changer les points.',
  no: 'La note ne suit pas les réservations. Revoyez le poids des critères avec le tableau ci-dessous avant de promettre un résultat.',
};
const one = (value: number) => value.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

/** Suivi du Coohosty Score : combien de tests, de numéros et de paiements, et si la note correspond à la réalité. */
export default async function ScorePage() {
  await requireAdmin();
  const now = new Date();
  const since = new Date(now.getTime() - DAYS * 86400000), today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const requests = await db.auditRequest.findMany({
    where: { source: LISTING_AUDIT_SOURCE }, orderBy: { createdAt: 'desc' }, take: 1000,
    select: { id: true, createdAt: true, phone: true, comments: true, activities: { select: { action: true } } },
  });
  const recent = requests.filter(request => request.createdAt >= since);
  const limit = dailyAuditLimit(), used = requests.filter(request => request.createdAt >= today).length;
  const contacts = recent.filter(request => request.phone).length, paid = recent.filter(request => isPaid(request.activities)).length;
  const listings = checkedListings(requests.flatMap(request => { const { audit } = splitComments(request.comments); return isComplete(audit) ? [audit] : []; }));
  const check = scoreCheck(listings);
  return <><div className="admin-heading"><div><h1>Coohosty Score</h1><p>{DAYS} derniers jours</p></div></div>
    <div className="stats-grid">{[{ label: 'Notes données', value: recent.length }, { label: 'Numéros laissés', value: contacts }, { label: 'Audits payés', value: paid }, { label: 'Notes aujourd’hui', value: `${used} / ${limit}` }].map(stat => <div className="stat-card" key={stat.label}><span>{stat.label}</span><strong>{stat.value}</strong></div>)}</div>
    {!paymentDetails() && <section className="admin-panel"><h2>Votre RIB manque</h2><p style={{ fontSize: 14 }}>Les clients doivent vous le demander sur WhatsApp. Dans Vercel, ouvrez Settings, puis Environment Variables, ajoutez PAYMENT_RIB, PAYMENT_BENEFICIARY et PAYMENT_BANK, puis relancez le déploiement.</p></section>}
    <section className="admin-panel"><h2>La note correspond-elle à la réalité ?</h2>
      {check.verdict === 'wait'
        ? <p style={{ fontSize: 14 }}>{listings.length} annonce{listings.length > 1 ? 's' : ''} sur {MIN_LISTINGS}. Testez des annonces dont vous connaissez les réservations et remplissez « Nuits réservées sur les 30 derniers jours ». À partir de {MIN_LISTINGS} annonces, cette page dit si la note suit la réalité.</p>
        : <p style={{ fontSize: 14 }}><strong>{verdicts[check.verdict]}</strong> Lien entre note et nuits réservées : {check.correlation === null ? 'non mesurable' : one(check.correlation)} (1 = parfait, 0 = aucun), sur {listings.length} annonces. C’est un petit échantillon : la saison et le prix comptent aussi.</p>}
      {listings.length > 0 && <div className="table-scroll" style={{ marginTop: 14 }}><table><thead><tr>{['Note', 'Annonces', 'Nuits réservées en moyenne'].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>{check.groups.map(group => <tr key={group.label}><td>{group.label}</td><td>{group.count}</td><td>{group.nights === null ? '—' : one(group.nights)}</td></tr>)}</tbody></table></div>}
      {check.criteria.length > 0 && <div className="table-scroll" style={{ marginTop: 20 }}><table><thead><tr>{['Critère', 'Écart de nuits (bon ou non)', 'Annonces bonnes / autres'].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
        <tbody>{check.criteria.map(item => <tr key={item.id}><td>{item.label}</td><td>{item.gap > 0 ? '+' : ''}{one(item.gap)}</td><td>{item.good} / {item.poor}</td></tr>)}</tbody></table></div>}
      {listings.length > 0 && <details style={{ marginTop: 16, fontSize: 14 }}><summary style={{ cursor: 'pointer' }}>Voir les annonces utilisées</summary><ul>{listings.slice(0, 50).map(item => <li key={item.url}>{item.score}/100 · {item.nights} nuits · <a href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a></li>)}</ul></details>}
    </section>
    <p style={{ fontSize: 14 }}><Link href="/admin/requests">Voir les demandes avec un numéro →</Link></p>
  </>;
}
