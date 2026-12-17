import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isLocale, site } from '@/config/site';
import { db } from '@/lib/db';
import { isPaid, orderNumber, splitComments, LISTING_AUDIT_PRICE, LISTING_AUDIT_SOURCE } from '@/lib/listing-audit';
import { validKey } from '@/server/listing-audit-service';
import { paymentDetails } from '@/server/payment';
import { ListingAuditReport } from '@/components/listing-audit/report';
import { OrderCard } from '@/components/listing-audit/listing-audit-form';
import { PrintButton } from '@/components/listing-audit/print-button';
import styles from '@/components/listing-audit/listing-audit.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { robots: { index: false, follow: false } };

export default async function ListingAuditResult({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ k?: string }> }) {
  const { locale, id } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('listingAudit');
  const { k } = await searchParams;
  const request = id.length <= 40 && validKey(id, k) ? await db.auditRequest.findUnique({ where: { id }, select: { source: true, comments: true, activities: { select: { action: true } } } }) : null;
  if (!request || request.source !== LISTING_AUDIT_SOURCE) return <main id="main-content" className={styles.page}><section className={styles.card}><h1 style={{ fontSize: 28 }}>{t('title')}</h1><p className={styles.help}>{t('notFoundText')}</p><a className="button" href={`/${locale}/audit-annonce`}>{t('newAudit')}</a></section></main>;
  const number = orderNumber(id);
  const { audit } = splitComments(request.comments);
  const paid = isPaid(request.activities);
  const messages = await getMessages();
  if (paid && audit) return <main id="main-content" className={styles.page}><div className={`${styles.buttons} ${styles.noPrint}`} style={{ marginBottom: 16, marginTop: 0 }}><PrintButton label={t('print')} title={`Audit COOHOSTY ${number}`}/></div><ListingAuditReport audit={audit} order={number}/></main>;
  const whatsapp = `${site.whatsapp}?text=${encodeURIComponent(t('whatsappMessage', { amount: LISTING_AUDIT_PRICE, order: number }))}`;
  return <main id="main-content" className={styles.page}>
    <section className={styles.card}><h1 style={{ fontSize: 28 }}>{paid ? t('manualTitle') : t('waitingTitle')}</h1><p className={styles.help} style={{ marginBottom: 0 }}>{paid ? t('preparingText') : t('waitingText')}</p></section>
    {!paid && <NextIntlClientProvider locale={locale} messages={{ listingAudit: messages.listingAudit }}><OrderCard order={{ number, amount: LISTING_AUDIT_PRICE }} payment={paymentDetails()} whatsapp={whatsapp}/></NextIntlClientProvider>}
  </main>;
}
