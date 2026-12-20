import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isLocale, site } from '@/config/site';
import { ListingAuditForm } from '@/components/listing-audit/listing-audit-form';
import { paymentDetails } from '@/server/payment';
import styles from '@/components/listing-audit/listing-audit.module.css';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getTranslations({ locale, namespace: 'listingAudit' });
  return { title: t('metaTitle'), description: t('metaDescription'), alternates: { canonical: `${site.url}/${locale}/audit-annonce` } };
}

export default async function ListingAuditPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('listingAudit');
  const messages = await getMessages();
  return <main id="main-content" className={styles.page}>
    <header className={styles.hero}>
      <p className={styles.brand}><strong>{t('brand')}</strong><span>{t('tagline')}</span></p>
      <h1>{t('title')}</h1>
      <p>{t('intro')}</p>
      <details className={styles.more}><summary>{t('seeSteps')}</summary>
      <ol className={styles.steps}>{(['1', '2', '3', '4'] as const).map(step => <li key={step}><span className={styles.stepNumber}>{step}</span><strong>{t(`step${step}`)}</strong>{t(`step${step}Text`)}</li>)}</ol>
      <div className={styles.offer}>
        <div><strong>{t('freeTitle')}</strong><p>{t('freeItems')}</p></div>
        <div className={styles.offerPaid}><strong>{t('paidTitle')}</strong><p>{t('includes')}</p></div>
      </div>
      </details>
    </header>
    <NextIntlClientProvider locale={locale} messages={{ listingAudit: messages.listingAudit }}>
      <ListingAuditForm locale={locale} payment={paymentDetails()}/>
    </NextIntlClientProvider>
  </main>;
}
