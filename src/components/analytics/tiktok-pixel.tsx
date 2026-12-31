'use client';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';

/** Identifiant du pixel TikTok, ajouté dans Vercel (NEXT_PUBLIC_TIKTOK_PIXEL_ID). Sans lui, rien n'est chargé. */
export const tiktokPixelId = process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID?.trim() ?? '';
const valid = (id: string) => /^[A-Z0-9]{12,40}$/i.test(id);

type Ttq = { page: () => void; track: (event: string, params?: Record<string, unknown>) => void };
declare global { interface Window { ttq?: Ttq } }

export type AdEvent = 'Lead' | 'ViewContent' | 'CompleteRegistration' | 'Contact';

/** Mêmes événements que Meta : Lead (lien d'annonce envoyé), ViewContent (note vue), CompleteRegistration (numéro laissé), Contact (clic WhatsApp). Aucune donnée personnelle. */
export function trackTikTok(event: AdEvent, params?: Record<string, unknown>) {
  if (typeof window !== 'undefined' && typeof window.ttq?.track === 'function') window.ttq.track(event, params);
}

export function TikTokPixel({ id = tiktokPixelId }: { id?: string }) {
  const pathname = usePathname();
  const firstView = useRef(true);
  // Le code TikTok compte la première page ; les changements de page suivants sont comptés ici.
  useEffect(() => {
    if (firstView.current) { firstView.current = false; return; }
    window.ttq?.page?.();
  }, [pathname]);
  if (!valid(id)) return null;
  return <Script id="tiktok-pixel" strategy="afterInteractive">{`!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.instance=function(t){for(var e=ttq._i[t]||[],n=0;n<ttq.methods.length;n++)ttq.setAndDefer(e,ttq.methods[n]);return e};ttq.load=function(e,n){var r="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{};ttq._i[e]=[];ttq._i[e]._u=r;ttq._t=ttq._t||{};ttq._t[e]=+new Date;ttq._o=ttq._o||{};ttq._o[e]=n||{};var o=d.createElement("script");o.type="text/javascript";o.async=!0;o.src=r+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${id}');ttq.page()}(window,document,'ttq');`}</Script>;
}
