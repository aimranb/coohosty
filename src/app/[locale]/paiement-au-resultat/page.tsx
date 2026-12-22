import Link from 'next/link';
import { ArrowRight, Check, ChevronDown, Minus } from 'lucide-react';
import { setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { PerformanceCalculator } from '@/components/performance-offer/calculator';
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon';
import { isLocale, locales, site } from '@/config/site';
import { performanceOfferContent } from '@/content/performance-offer';
import { formatMad, formatNumber } from '@/lib/format-mad';
import { exampleMonths, performanceOfferPath, performanceShare, referenceRevenue } from '@/lib/performance-offer';
import styles from '@/components/performance-offer/performance-offer.module.css';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const { metaTitle: title, metaDescription: description } = performanceOfferContent[locale];
  const url = (language: string) => `${site.url}/${language}${performanceOfferPath}`;
  return { title, description,
    alternates: { canonical: url(locale), languages: { ...Object.fromEntries(locales.map(language => [language, url(language)])), 'x-default': url(site.seo.defaultLocale) } },
    openGraph: { title, description, url: url(locale), siteName: site.brand, type: 'website' as const, images: [{ url: site.seo.socialImage, width: 1200, height: 630, alt: site.brand }] } };
}

export default async function PerformanceOfferPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  setRequestLocale(locale);
  const copy = performanceOfferContent[locale];
  const whatsapp = `${site.whatsapp}?text=${encodeURIComponent(copy.message)}`;
  const months = exampleMonths.map(month => ({ ...month, reference: referenceRevenue(month) }));
  const sum = (key: 'reference' | 'actual') => months.reduce((total, month) => total + month[key], 0);
  const totals = { reference: sum('reference'), actual: sum('actual') };
  const share = performanceShare(totals.reference, totals.actual);
  const number = (value: number, digits = 0) => formatNumber(value, locale, digits);
  // The amounts keep their left-to-right order inside the Arabic sentence.
  const result = copy.result.split(/(\{\w+\})/).map((part, i) => {
    const key = part.slice(1, -1);
    return key === 'added' || key === 'fee' || key === 'kept' ? <strong key={i} dir="ltr">{formatMad(share[key], locale)}</strong> : part;
  });
  const cta = <a className={styles.cta} href={whatsapp} target="_blank" rel="noopener noreferrer"><WhatsAppIcon width={20} height={20}/>{copy.cta}</a>;
  return <main id="main-content" className={styles.page}>
    <div className={styles.hero}>
      <div>
        <p className={styles.kicker}>{copy.kicker}</p>
        <h1>{copy.title}</h1>
        <p className={styles.intro}>{copy.intro}</p>
        <div className={styles.actions}>{cta}<Link href={`/${locale}/audit-annonce`}>{copy.score}<ArrowRight size={17} aria-hidden="true"/></Link></div>
        <p className={styles.note}>{copy.places}</p>
      </div>
      <PerformanceCalculator locale={locale} copy={{ calcTitle: copy.calcTitle, reference: copy.reference, after: copy.after, added: copy.added, share: copy.share, kept: copy.kept, calcNote: copy.calcNote, nothing: copy.nothing }}/>
    </div>

    <section className={styles.how}><h2>{copy.howTitle}</h2>
      <ol>{copy.steps.map((step, i) => <li key={step.title}><span aria-hidden="true">{i + 1}</span><h3>{step.title}</h3><p>{step.body}</p></li>)}</ol>
    </section>

    <section className={styles.base}>
      <div><h2>{copy.baseTitle}</h2><p>{copy.baseIntro}</p>
        {copy.rules.map(rule => <div key={rule.title}><h3>{rule.title}</h3><p>{rule.body}</p></div>)}
      </div>
      <div><h3 id="example-title">{copy.tableTitle}</h3>
        <div className={styles.scroll} role="region" aria-labelledby="example-title" tabIndex={0}><table>
          <thead><tr>{[copy.month, copy.before, copy.nights, copy.market, copy.ref, copy.real].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
          <tbody>{months.map((month, i) => <tr key={i}><th scope="row">{i + 1}</th><td>{number(month.previousRevenue)}</td><td><bdi dir="ltr">{month.previousNights} → {month.nights}</bdi></td><td><bdi dir="ltr">× {number(month.market, 2)}</bdi></td><td>{number(month.reference)}</td><td>{number(month.actual)}</td></tr>)}</tbody>
          <tfoot><tr><th scope="row" colSpan={4}>{copy.total}</th><td>{number(totals.reference)}</td><td>{number(totals.actual)}</td></tr></tfoot>
        </table></div>
        <p className={styles.result}>{result}</p>
        <p className={styles.note}>{copy.tableNote}</p>
      </div>
    </section>

    <section className={styles.fit}><h2>{copy.fitTitle}</h2>
      <div>{([['yes', Check], ['no', Minus]] as const).map(([kind, Icon]) => <div key={kind} data-kind={kind}><h3>{kind === 'yes' ? copy.yesTitle : copy.noTitle}</h3>
        <ul>{copy[kind].map(item => <li key={item}><Icon size={18} aria-hidden="true"/>{item}</li>)}</ul></div>)}</div>
    </section>

    <section className={styles.faq}><h2>{copy.faqTitle}</h2>
      {copy.faq.map(item => <details key={item.title}><summary>{item.title}<ChevronDown size={19} aria-hidden="true"/></summary><p>{item.body}</p></details>)}
    </section>
    <div className={styles.close}>{cta}</div>
  </main>;
}
