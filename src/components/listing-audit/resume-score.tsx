'use client';
import { useEffect, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { ArrowRight, X } from 'lucide-react';
import type { Locale } from '@/config/site';
import { savedScore, saveScore, subscribeSaved } from '@/lib/saved-score';
import ui from './audit-landing.module.css';

/** « Reprendre mon résultat », seulement sur l'appareil qui a fait l'analyse. */
export function ResumeScore({ locale }: { locale: Locale }) {
  const t = useTranslations('listingAudit.flow');
  const saved = useSyncExternalStore(subscribeSaved, savedScore, () => null);
  if (!saved) return null;
  return <div className={ui.resume}>
    <a href={`/${locale}/audit-annonce/${saved.id}?k=${saved.key}`}>
      <b dir="ltr">{saved.score ?? '…'}</b>
      <span><strong>{t('resume')}</strong><small dir="auto">{saved.title || t('resumeUntitled')}</small></span><ArrowRight size={20} aria-hidden="true"/>
    </a>
    <button type="button" aria-label={t('resumeForget')} title={t('resumeForget')} onClick={() => saveScore(null)}><X size={16}/></button>
  </div>;
}

/** Page privée ouverte pendant l'analyse : elle se met à jour toute seule. */
export function AutoRefresh() {
  const router = useRouter();
  useEffect(() => { const timer = setInterval(() => router.refresh(), 5000); return () => clearInterval(timer); }, [router]);
  return null;
}
