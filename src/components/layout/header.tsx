'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Menu, X, Phone, Globe } from 'lucide-react';
import { Logo } from '@/components/ui/logo';
import { locales, site, type Locale } from '@/config/site';
import { cohostingCities } from '@/config/cohosting-cities';
export function Header({ locale }: { locale: Locale }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const homePath = cohostingCities.some(city => pathname.endsWith(city.path)) ? pathname : `/${locale}`;
  const blogLabel = { fr: 'Blog', en: 'Blog', ar: 'المدونة' }[locale];
  const scorePath = `/${locale}/audit-annonce`;
  const scoreLabel = { fr: 'Coohosty Score', en: 'Coohosty Score', ar: 'تقييم Coohosty' }[locale];
  const [open, setOpen] = useState(false);
  const [compact, setCompact] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 30);
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setOpen(false); toggle.current?.focus(); }
      if (event.key === 'Tab') {
        const links = menu.current?.querySelectorAll<HTMLAnchorElement>('a');
        if (!links?.length) return;
        const first = links[0], last = links[links.length - 1];
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); toggle.current?.focus(); }
        else if (event.shiftKey && document.activeElement === toggle.current) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === toggle.current) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return <header className={`site-header ${compact ? 'compact' : ''}`}><div className="header-inner"><Logo href={homePath} /><nav aria-label={t('menu')} className="desktop-nav">{site.navigation.map(id => <Link key={id} href={`${homePath}#${id}`}>{t(id)}</Link>)}<Link href={scorePath} aria-current={pathname.startsWith(scorePath) ? 'page' : undefined}>{scoreLabel}</Link><Link href={`/${locale}/blog`} aria-current={pathname.startsWith(`/${locale}/blog`) ? 'page' : undefined}>{blogLabel}</Link></nav><div className="header-actions"><Globe className="navbar-language-icon" size={20} aria-hidden="true"/><select className="language-select" aria-label={t('language')} value={locale} onChange={event => { document.cookie = `coohosty-locale=${event.target.value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`; window.location.href = pathname.replace(/^\/(fr|en|ar)/, `/${event.target.value}`) + window.location.search + window.location.hash; }}>{locales.map(language => <option key={language} value={language}>{language.toUpperCase()}</option>)}</select><a className="call-link" href={`tel:${site.tel}`} aria-label={t('call')}><Phone size={16}/></a>{!pathname.endsWith('/audit-annonce') && <Link href={`${homePath}#estimate`} className="button header-button">{t('audit')}<ArrowUpRight size={15}/></Link>}<button ref={toggle} type="button" className="mobile-toggle" aria-expanded={open} aria-controls="mobile-menu" aria-label={t('menu')} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button></div></div>{open && <nav ref={menu} id="mobile-menu" className="mobile-menu" aria-label={t('menu')}>{site.navigation.map(id => <Link key={id} href={`${homePath}#${id}`} onClick={() => setOpen(false)}>{t(id)}<ArrowUpRight size={18}/></Link>)}<Link href={scorePath} onClick={() => setOpen(false)}>{scoreLabel}<ArrowUpRight size={18}/></Link><Link href={`/${locale}/blog`} onClick={() => setOpen(false)}>{blogLabel}<ArrowUpRight size={18}/></Link><a href={`tel:${site.tel}`}>{site.phone}</a></nav>}</header>;
}
