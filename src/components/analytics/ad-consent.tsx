'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { bannerOpen, onConsentChange, readConsent, reopenConsent, saveConsent } from '@/lib/consent';
import { MetaPixel, metaPixelId } from './meta-pixel';
import { TikTokPixel, tiktokPixelId } from './tiktok-pixel';
import styles from './ad-consent.module.css';

const names = [/^\d+$/.test(metaPixelId) && 'Meta', tiktokPixelId && 'TikTok'].filter(Boolean).join(', ');

/** L'adresse d'un rapport contient la clé privée du client : aucun code publicitaire n'y est chargé, sinon Meta la recevrait. */
export const isPrivatePage = (pathname: string) => /\/audit-annonce\/[^/]+/.test(pathname);

/** Les codes publicitaires ne sont chargés qu'après l'accord du visiteur. */
export function AdConsent({ locale }: { locale: string }) {
  const t = useTranslations('consent');
  const pathname = usePathname();
  const consent = useSyncExternalStore(onConsentChange, readConsent, () => 'unknown' as const);
  const open = useSyncExternalStore(onConsentChange, bannerOpen, () => false);
  if (!names) return null;
  return <>
    {consent === 'yes' && !isPrivatePage(pathname) && <><MetaPixel/><TikTokPixel/></>}
    {open && <section className={styles.banner} aria-label={t('title')}>
      <p>{t('text', { names })} <Link href={`/${locale}/privacy#advertising`}>{t('more')}</Link></p>
      <div><button type="button" onClick={() => saveConsent('no')}>{t('refuse')}</button><button type="button" onClick={() => saveConsent('yes')}>{t('accept')}</button></div>
    </section>}
  </>;
}
export function CookieChoice({ label }: { label: string }) {
  return names ? <button type="button" className={styles.reopen} onClick={reopenConsent}>{label}</button> : null;
}
