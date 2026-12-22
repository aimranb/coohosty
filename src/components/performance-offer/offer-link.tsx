import Link from 'next/link';
import type { Locale } from '@/config/site';
import { performanceOfferContent } from '@/content/performance-offer';
import { performanceOfferPath } from '@/lib/performance-offer';
import styles from './offer-link.module.css';

export function PerformanceOfferLink({ locale }: { locale: Locale }) {
  const copy = performanceOfferContent[locale];
  return <Link className={styles.link} href={`/${locale}${performanceOfferPath}`}><strong>{copy.link}</strong><span>{copy.linkHint}</span></Link>;
}
