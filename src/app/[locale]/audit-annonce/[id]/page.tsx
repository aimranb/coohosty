import { NextIntlClientProvider } from 'next-intl';
import { getNow, getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isLocale, site } from '@/config/site';
import { db } from '@/lib/db';
import { auditResult, currentRevenue, isComplete, isPaid, orderNumber, splitComments, LISTING_AUDIT_PRICE, LISTING_AUDIT_SOURCE } from '@/lib/listing-audit';
import { RUNNING_MS, validKey } from '@/server/listing-audit-service';
import { paymentDetails } from '@/server/payment';
import { ListingAuditReport } from '@/components/listing-audit/report';
import { commonScores, originalProperty, followUpDate } from '@/lib/listing-follow-up';
import { ListingAuditForm } from '@/components/listing-audit/listing-audit-form';
import { AuditOrder, OrderCard } from '@/components/listing-audit/listing-result';
import { AutoRefresh } from '@/components/listing-audit/resume-score';
import { PrintButton } from '@/components/listing-audit/print-button';
import styles from '@/components/listing-audit/listing-audit.module.css';

// La base peut mettre un instant à se réveiller : une seule nouvelle tentative évite une page d'erreur au client.
async function findRequest(id: string) {
  const read = () => db.auditRequest.findUnique({ where: { id }, select: { source: true, comments: true, phone: true, createdAt: true, activities: { select: { action: true, createdAt: true } } } });
  try { return await read(); } catch { await new Promise(resolve => setTimeout(resolve, 900)); return read(); }
}

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

export default async function ListingAuditResult({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ k?: string }> }) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('listingAudit');
  const { k } = await searchParams;
  const request = id.length <= 40 && validKey(id, k) ? await findRequest(id) : null;
  if (!request || request.source !== LISTING_AUDIT_SOURCE) return <main id="main-content" className={styles.page}><section className={styles.card}><h1 style={{ fontSize: 28 }}>{t('title')}</h1><p className={styles.help}>{t('notFoundText')}</p><a className="button" href={`/${locale}/audit-annonce`}>{t('newAudit')}</a></section></main>;
  const number = orderNumber(id);
  const { audit } = splitComments(request.comments);
  const paid = isPaid(request.activities);
  const messages = await getMessages();
  if (paid && isComplete(audit) && typeof k === 'string') {
    const now = await getNow();
    const due = followUpDate(request.activities)!;
    const date = (value: Date | string) => new Date(value).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Casablanca' });
    const second = audit.followUp;
    const common = second && commonScores(audit, second);
    const earnedBefore = currentRevenue(audit.listing), earnedAfter = second ? currentRevenue(second.listing) : null;
    const initial = {
      ...audit.settings, ...originalProperty(audit), nightlyPrice: String(audit.listing.nightlyPrice ?? ''),
    };
    return <main id="main-content" className={`${styles.page} ${styles.reportPage}`}>
      <section className={`${styles.card} ${second ? '' : styles.noPrint}`}>
        <h2>{t('followTitle')}</h2>
        {second && common ? <>
          <p>{t('compare', { first: date(audit.createdAt), last: date(second.createdAt), before: audit.score ?? '—', after: second.score ?? '—' })}</p>
          {common.count > 0 && <p>{t('common', { count: common.count, before: common.before!, after: common.after! })}</p>}
          {earnedBefore !== null && earnedAfter !== null && <p>{t('actual', { before: earnedBefore.toLocaleString('fr-FR'), after: earnedAfter.toLocaleString('fr-FR') })}</p>}
          <details className={`${styles.more} ${styles.noPrint}`}><summary>{t('originalAudit')}</summary>
            <ListingAuditReport audit={audit} order={number} locale={locale} now={now}/>
          </details>
        </> : due.getTime() > now.getTime() ? <p>{t('followDate', { date: date(due) })}</p> :
          <details className={styles.more}><summary>{t('followSubmit')}</summary>
            <p className={styles.help}>{t('followNote')}</p>
            <NextIntlClientProvider locale={locale} messages={{ listingAudit: messages.listingAudit }}>
              <ListingAuditForm locale={locale} payment={null} followUp={{ id, key: k, initial }}/>
            </NextIntlClientProvider>
          </details>}
      </section>
      <ListingAuditReport audit={second ?? audit} order={number} locale={locale} now={now} actions={<PrintButton label={t('print')} title={`Audit COOHOSTY ${number}`}/>}/>
    </main>;
  }
  // Avant le paiement, le lien privé rouvre le résultat gratuit : note, première correction et commande, ou la demande de numéro.
  if (!paid && audit && typeof k === 'string') {
    const unlocked = Boolean(request.phone);
    return <main id="main-content" className={styles.page}><NextIntlClientProvider locale={locale} messages={{ listingAudit: messages.listingAudit }}>
      <AuditOrder locale={locale} result={{ order: { id, key: k, number, amount: LISTING_AUDIT_PRICE }, ...auditResult(audit, unlocked), unlocked }} payment={paymentDetails()}/>
    </NextIntlClientProvider></main>;
  }
  // Lien rouvert pendant l'analyse : la page attend le résultat au lieu de demander un paiement.
  if (!paid && !audit && (await getNow()).getTime() - request.createdAt.getTime() < RUNNING_MS) return <main id="main-content" className={styles.page}>
    <section className={styles.card} role="status"><h1 style={{ fontSize: 28 }}>{t('flow.runningTitle')}</h1><p className={styles.help} style={{ marginBottom: 0 }}>{t('flow.runningText')}</p></section><AutoRefresh/>
  </main>;
  const whatsapp = `${site.whatsapp}?text=${encodeURIComponent(t('whatsappMessage', { amount: LISTING_AUDIT_PRICE, order: number }))}`;
  return <main id="main-content" className={styles.page}>
    <section className={styles.card}><h1 style={{ fontSize: 28 }}>{paid ? t('manualTitle') : t('waitingTitle')}</h1><p className={styles.help} style={{ marginBottom: 0 }}>{paid ? t('preparingText') : isComplete(audit) ? t('waitingText') : t('waitingManual')}</p></section>
    {!paid && <NextIntlClientProvider locale={locale} messages={{ listingAudit: messages.listingAudit }}><OrderCard order={{ number, amount: LISTING_AUDIT_PRICE, ...(typeof k === 'string' ? { id, key: k } : {}) }} payment={paymentDetails()} whatsapp={whatsapp}/></NextIntlClientProvider>}
  </main>;
}
