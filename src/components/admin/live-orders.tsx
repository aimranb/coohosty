'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Garde la liste à jour : au retour sur l'application, à chaque notification et toutes les minutes. */
export function LiveOrders() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') router.refresh(); };
    const received = (event: MessageEvent) => { if (event.data === 'orders-changed') refresh(); };
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    navigator.serviceWorker?.addEventListener('message', received);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh); navigator.serviceWorker?.removeEventListener('message', received); };
  }, [router]);
  return null;
}
