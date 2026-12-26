import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { db } from '@/lib/db';
import { requireAdmin } from '@/server/auth';
import { requestSections } from '@/lib/request-data';
import { StatusForm } from '@/components/admin/status-form';
import { RetryEmails } from '@/components/admin/retry-emails';
import { ESTIMATE_PREFIX } from '@/lib/estimate-prefill';
import { isComplete, isPaid, orderNumber, splitComments, LISTING_AUDIT_PRICE, LISTING_AUDIT_SOURCE } from '@/lib/listing-audit';
import { accessKey } from '@/server/listing-audit-service';
import { PaymentButton } from '@/components/admin/payment-button';
import { CopyLink } from '@/components/admin/copy-link';
import { ListingAuditReport } from '@/components/listing-audit/report';
import { site } from '@/config/site';
import fr from '../../../../../../messages/fr.json';
import { whatsappNumber } from '@/lib/whatsapp-number';
const outline = { background: 'white', color: '#15120f', borderColor: '#ded6ca' };
export default async function RequestDetails({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin(); const { id } = await params;
  const request = await db.auditRequest.findUnique({ where: { id }, include: { property: { include: { photos: true } }, activities: { include: { user: { select: { email: true } } }, orderBy: { createdAt: 'desc' } }, emails: true } });
  if (!request) notFound();
  const t = fr.admin;
  const estimates = request.activities.filter(activity => activity.action.startsWith(ESTIMATE_PREFIX));
  const history = request.activities.filter(activity => !activity.action.startsWith(ESTIMATE_PREFIX));
  const listing = request.source === LISTING_AUDIT_SOURCE ? (() => {
    const { audit } = splitComments(request.comments);
    const paid = isPaid(request.activities);
    const number = orderNumber(id);
    const link = `${site.url}/${request.locale}/audit-annonce/${id}?k=${accessKey(id)}`;
    const complete = isComplete(audit);
    const message = paid && !complete ? `Bonjour ${request.fullName}, nous avons bien reçu votre paiement (${number}). Notre équipe termine votre audit et vous l’envoie ici sous 24 heures.` : paid ? `Bonjour ${request.fullName}, votre audit COOHOSTY (${number}) est prêt : ${link}` : `Bonjour ${request.fullName}, merci pour votre demande d’audit (${number}). ${complete ? 'Votre note est prête.' : audit ? 'Votre note provisoire est prête et notre équipe termine l’analyse.' : 'Notre équipe prépare votre audit.'} Pour recevoir l’audit complet, le montant est de ${LISTING_AUDIT_PRICE} MAD par virement : ${link}`;
    return <section className="admin-panel" id="audit-annonce"><h2>Audit d’annonce · {number}</h2>
      <p style={{ fontSize: 13, marginBottom: 14 }}>{paid ? complete ? 'Paiement reçu : l’audit complet est visible par le propriétaire.' : 'Paiement reçu.' : `En attente du virement de ${LISTING_AUDIT_PRICE} MAD. Vérifiez votre compte, puis cliquez sur « Paiement reçu ».`}{complete ? ` Note : ${audit.score ?? '—'}/100 · ${audit.fixes.length} corrections.` : `${audit ? ` Note provisoire : ${audit.score ?? '—'}/100.` : ''} L’audit automatique n’a pas pu être préparé : terminez-le à la main et envoyez-le sur WhatsApp.`}</p>
      <div className="detail-actions">{!paid && <PaymentButton id={id}/>}<CopyLink url={link}/><a className="button button-outline" style={outline} href={`https://wa.me/${whatsappNumber(request.phone)}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">Envoyer le lien sur WhatsApp</a><a className="button button-outline" style={outline} href={link} target="_blank" rel="noopener noreferrer">Voir la page du propriétaire</a></div>
      {audit?.followUp && <details><summary>Suivi gratuit à 30 jours · {audit.score ?? '—'} → {audit.followUp.score ?? '—'}/100</summary>
        <ListingAuditReport audit={audit.followUp} order={number}/>
      </details>}
      {audit && !complete && <details open><summary style={{ cursor: 'pointer', fontSize: 13 }}>Ce que le site a déjà vérifié</summary><ul style={{ marginTop: 12, paddingInlineStart: 18, fontSize: 13 }}>{audit.criteria.map(item => <li key={item.id}><strong>{item.label} :</strong> {item.observation}</li>)}</ul></details>}
      {complete && <details><summary style={{ cursor: 'pointer', fontSize: 13 }}>Lire l’audit complet</summary><div style={{ marginTop: 16 }}><ListingAuditReport audit={audit} order={number}/></div></details>}
    </section>;
  })() : null;
  return <><div className="admin-heading"><div><Link href="/admin/requests">← {t.back}</Link><h1 style={{ marginTop: 15 }}>{request.fullName}</h1><p>{request.property?.city} · {request.createdAt.toLocaleString('fr-MA')}</p></div><span className={`status-badge status-${request.status}`}>{t[`status${request.status}`]}</span></div><div className="detail-actions"><Link className="button" href={`/admin/estimateur?demande=${id}`}>Estimer ce bien</Link><a className="button button-outline" href={`tel:${request.phone.replace(/[^+\d]/g, '')}`}>{t.call}</a><a className="button button-outline" href={`https://wa.me/${whatsappNumber(request.phone)}`} target="_blank" rel="noopener noreferrer">{t.whatsapp}</a><a className="button button-outline" href={`mailto:${request.email}`}>{t.mail}</a><a className="button button-outline" href={`/api/admin/export?id=${id}`}>{t.export} ↓</a><a className="button" href={`/api/admin/requests/${id}/pdf`}>{t.pdf} ↓</a></div><div className="admin-panel"><StatusForm id={id} status={request.status}/></div>{listing}<section className="admin-panel" id="estimations"><h2>Estimations</h2>{estimates.length ? estimates.map(estimate => <p key={estimate.id} style={{ fontSize: 12, marginBottom: 10 }}>{estimate.createdAt.toLocaleString('fr-MA')} · {estimate.action.slice(ESTIMATE_PREFIX.length)}</p>) : <p style={{ fontSize: 12 }}>Aucune estimation enregistrée. Cliquez sur « Estimer ce bien », puis sur « Enregistrer dans la demande ».</p>}</section><div className="detail-grid">{requestSections(request).map(section => <section className="admin-panel" key={section.title}><h2>{section.title}</h2><dl className="detail-list">{section.rows.map(row => <div key={row.label} style={{ display: 'contents' }}><dt>{row.label}</dt><dd>{row.value}</dd></div>)}</dl></section>)}</div><section className="admin-panel" id="photos"><h2>{t.photos}</h2>{request.property?.photos.length ? <div className="admin-photo-grid">{request.property.photos.map((photo, i) => <a key={photo.id} href={`/api/admin/photos/${photo.id}`} target="_blank" rel="noopener noreferrer"><Image src={`/api/admin/photos/${photo.id}`} width={300} height={200} alt={`${t.photos} ${i + 1}`} unoptimized/></a>)}</div> : <p>{t.noPhotos}</p>}</section><section className="admin-panel"><h2>{t.emails}</h2>{request.emails.map(email => <p key={email.id} style={{ fontSize: 12, marginBottom: 10 }}>{email.kind} · {email.sentAt ? `${t.emailSent} ${email.sentAt.toLocaleString('fr-MA')}` : t.emailPending} · {email.attempts} {t.attempts}</p>)}{request.emails.some(email => !email.sentAt) && <RetryEmails id={id}/>}</section><section className="admin-panel"><h2>{t.activity}</h2>{history.map(activity => <p key={activity.id} style={{ fontSize: 12 }}>{activity.createdAt.toLocaleString('fr-MA')} · {activity.user.email} · {activity.action}</p>)}</section></>;
}
