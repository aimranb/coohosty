import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { isLocale } from '@/config/site';
import { localizedMetadata } from '@/lib/metadata';
import { homeStructuredData } from '@/lib/structured-data';
import { Hero } from '@/components/sections/hero';
import { Destinations } from '@/components/sections/destinations';
import { Plans } from '@/components/sections/plans';
import { MoneyFlow } from '@/components/sections/money-flow';
import { Faq } from '@/components/sections/faq';
import { HowItWorks } from '@/components/sections/how-it-works';
import { LandingIntro } from '@/components/sections/landing-intro';
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return localizedMetadata(locale);
}
export default async function MarketingPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations('revenue');
  const structuredData = homeStructuredData(locale);
  return <main id="main-content" className="public-home"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, '\\u003c') }}/>{/* 1. Comprendre */}<LandingIntro locale={locale}/>{/* 2. Comment ça marche */}<HowItWorks locale={locale}/>{/* 3. Faire confiance */}<MoneyFlow locale={locale}/><Plans locale={locale}/><Destinations/>{/* 4. Agir */}<Hero withIntro={false}/><Faq/><p className="brand-disclaimer container">{t('disclaimer')}</p></main>;
}
