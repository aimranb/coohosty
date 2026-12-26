'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, BellRing, LoaderCircle, Smartphone } from 'lucide-react';
import styles from './orders.module.css';

type InstallEvent = Event & { prompt: () => Promise<void> };
type Status = 'loading' | 'off' | 'on' | 'denied' | 'iphone' | 'unsupported';
const bytes = (key: string) => Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
const same = (left: ArrayBuffer | null, right: Uint8Array) => { if (!left) return false; const view = new Uint8Array(left); return view.length === right.length && view.every((value, index) => value === right[index]); };
const save = (subscription: PushSubscription, test: boolean) => fetch('/api/admin/push', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ subscription: subscription.toJSON(), test }) });

/** Installation sur le téléphone et notifications, avec une seule étape visible à la fois. */
export function PhoneSetup({ publicKey, devices }: { publicKey: string; devices: { id: string; label: string; endpoint: string }[] }) {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('loading'), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [install, setInstall] = useState<InstallEvent | null>(null), [endpoint, setEndpoint] = useState('');

  const subscribe = useCallback(async (test: boolean) => {
    const registration = await navigator.serviceWorker.ready, key = bytes(publicKey);
    let subscription = await registration.pushManager.getSubscription();
    // Clé changée côté site : l'ancien abonnement ne recevrait plus rien.
    if (subscription && !same(subscription.options.applicationServerKey, key)) { await subscription.unsubscribe(); subscription = null; }
    subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    const response = await save(subscription, test);
    if (!response.ok) throw new Error();
    setEndpoint(subscription.endpoint);
    return (await response.json() as { sent: number }).sent;
  }, [publicKey]);

  useEffect(() => {
    const keep = (event: Event) => { event.preventDefault(); setInstall(event as InstallEvent); };
    window.addEventListener('beforeinstallprompt', keep);
    let active = true;
    const show = (value: Status) => { if (active) setStatus(value); };
    (async () => {
      const installed = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
      const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      if (apple && !installed) return show('iphone');
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return show('unsupported');
      try {
        await navigator.serviceWorker.register('/admin-sw.js', { scope: '/admin', updateViaCache: 'none' });
        if (Notification.permission === 'denied') return show('denied');
        const registration = await navigator.serviceWorker.ready;
        const current = Notification.permission === 'granted' ? await registration.pushManager.getSubscription() : null;
        if (!current) return show('off');
        await subscribe(false); show('on');
      } catch { show('off'); }
    })();
    return () => { active = false; window.removeEventListener('beforeinstallprompt', keep); };
  }, [subscribe]);

  async function enable() {
    setBusy(true); setMessage('');
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'denied') { setStatus('denied'); return; }
      if (permission !== 'granted') return;
      const sent = await subscribe(true);
      setStatus('on'); router.refresh();
      setMessage(sent ? 'Une notification de test vient de partir.' : 'Activé, mais le test n’est pas parti. Appuyez sur « Envoyer un test ».');
    } catch { setMessage('Impossible d’activer les notifications. Vérifiez la connexion, puis réessayez.'); } finally { setBusy(false); }
  }
  async function test() {
    setBusy(true); setMessage('');
    try { setMessage(await subscribe(true) ? 'Test envoyé. Il arrive en quelques secondes.' : 'Le test n’est pas parti. Désactivez puis réactivez les notifications.'); }
    catch { setMessage('Le test n’est pas parti. Vérifiez la connexion.'); } finally { setBusy(false); }
  }
  async function remove(device: { id: string; endpoint: string }) {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/push', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: device.id }) });
      if (!response.ok) throw new Error();
      if (device.endpoint === endpoint) { await (await (await navigator.serviceWorker.ready).pushManager.getSubscription())?.unsubscribe(); setEndpoint(''); setStatus('off'); }
      router.refresh();
    } catch { setMessage('Impossible de retirer cet appareil. Réessayez.'); } finally { setBusy(false); }
  }

  if (status === 'loading') return <div className={styles.setup} data-quiet aria-busy="true"><p>Vérification des notifications…</p></div>;
  const installButton = install && <button type="button" className={styles.quiet} onClick={async () => { await install.prompt(); setInstall(null); }}><Smartphone size={17}/>Installer l’application</button>;
  const note = message && <p className={styles.setupMessage} role="status">{message}</p>;
  if (status === 'on') return <details className={styles.setup} data-quiet><summary><BellRing size={17} aria-hidden="true"/>Notifications activées sur cet appareil</summary>
    <ul className={styles.devices}>{devices.map(device => <li key={device.id}><span>{device.label}{device.endpoint === endpoint ? ' (cet appareil)' : ''}</span><button type="button" onClick={() => remove(device)} disabled={busy}>Retirer</button></li>)}</ul>
    <div className={styles.actions}><button type="button" className={styles.quiet} onClick={test} disabled={busy}>Envoyer un test</button>{installButton}</div>{note}
  </details>;
  if (status === 'iphone') return <div className={styles.setup}><h2><Smartphone size={18} aria-hidden="true"/>Installez l’application sur votre iPhone</h2>
    <ol><li>Dans Safari, appuyez sur le bouton Partager.</li><li>Choisissez « Sur l’écran d’accueil », puis « Ajouter ».</li><li>Ouvrez COOHOSTY avec la nouvelle icône et activez les notifications.</li></ol></div>;
  if (status === 'denied') return <div className={styles.setup}><h2><Bell size={18} aria-hidden="true"/>Les notifications sont bloquées</h2><p>Autorisez-les pour coohosty.com dans les réglages de votre navigateur ou de l’application, puis rouvrez cette page.</p></div>;
  if (status === 'unsupported') return <div className={styles.setup}><h2><Bell size={18} aria-hidden="true"/>Pas de notifications sur ce navigateur</h2><p>Ouvrez cette page avec Chrome sur Android, ou avec Safari sur iPhone.</p></div>;
  return <div className={styles.setup}><h2><Bell size={18} aria-hidden="true"/>Soyez prévenu pour chaque client</h2><p>Cet appareil vous prévient quand un client laisse son numéro ou dit avoir payé.</p>
    <div className={styles.actions}><button type="button" className={styles.primary} onClick={enable} disabled={busy}>{busy && <LoaderCircle className="spinner" size={17}/>}Activer les notifications</button>{installButton}</div>{note}</div>;
}
