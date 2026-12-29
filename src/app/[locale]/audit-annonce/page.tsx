import { NextIntlClientProvider } from 'next-intl';
import { getMessages, getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { isLocale, locales, site } from '@/config/site';
import { ListingAuditForm } from '@/components/listing-audit/listing-audit-form';
import { paymentDetails } from '@/server/payment';
import styles from '@/components/listing-audit/listing-audit.module.css';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = await getTranslations({ locale, namespace: 'listingAudit' });
  return { title: t('metaTitle'), description: t('metaDescription'), alternates: { canonical: `${site.url}/${locale}/audit-annonce`, languages: { ...Object.fromEntries(locales.map(language => [language, `${site.url}/${language}/audit-annonce`])), 'x-default': `${site.url}/${site.seo.defaultLocale}/audit-annonce` } } };
}

export default async function ListingAuditPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const messages = await getMessages();
  return <main id="main-content" className={styles.landingPage}>
    <NextIntlClientProvider locale={locale} messages={{ listingAudit: messages.listingAudit }}>
      <ListingAuditForm locale={locale} payment={paymentDetails()}/>
    </NextIntlClientProvider>
  </main>;
}
