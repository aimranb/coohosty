'use client';
import Script from 'next/script';
import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { trackTikTok } from './tiktok-pixel';

/** Meta (Facebook) Pixel ID. Can be replaced with the NEXT_PUBLIC_META_PIXEL_ID environment variable. */
export const metaPixelId = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() || '1201158839276033';

type Fbq = (command: 'init' | 'track', event: string, params?: Record<string, unknown>) => void;
declare global { interface Window { fbq?: Fbq } }

/** Sends a standard event (Lead, Contact…) to Meta and TikTok, for each pixel that is loaded. */
export function trackAdEvent(event: 'Lead' | 'Contact' | 'ViewContent', params?: Record<string, unknown>) {
  if (typeof window !== 'undefined' && typeof window.fbq === 'function') window.fbq('track', event, params);
  trackTikTok(event, params);
}

export function MetaPixel() {
  const pathname = usePathname();
  const firstView = useRef(true);
  // The inline script sends the first PageView; later client-side navigations are sent here.
  useEffect(() => {
    if (firstView.current) { firstView.current = false; return; }
    if (typeof window.fbq === 'function') window.fbq('track', 'PageView');
  }, [pathname]);
  // Any WhatsApp link click counts as a Contact for ad optimisation.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href*="wa.me"], a[href*="whatsapp.com"]');
      if (link) trackAdEvent('Contact', { method: 'whatsapp' });
    };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, []);
  if (!/^\d+$/.test(metaPixelId)) return null;
  // autoConfig false : seuls les quatre événements annoncés dans la page Confidentialité partent, pas les clics ni les champs relevés par Meta.
  return <Script id="meta-pixel" strategy="afterInteractive">{`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('set','autoConfig',false,'${metaPixelId}');fbq('init','${metaPixelId}');fbq('track','PageView');`}</Script>;
}
