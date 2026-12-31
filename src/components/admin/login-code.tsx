'use client';
import { useEffect, useState } from 'react';
import { LoaderCircle, Smartphone } from 'lucide-react';
import styles from './orders.module.css';

/** Sur l'appareil déjà connecté : affiche un code pour ouvrir l'application sur un téléphone, sans mot de passe. */
export function LoginCode() {
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [code, setCode] = useState(''), [minutes, setMinutes] = useState(5);
  useEffect(() => {
    if (!code) return;
    const timer = setTimeout(() => { setCode(''); setError('Ce code a expiré. Demandez-en un nouveau.'); }, minutes * 60 * 1000);
    return () => clearTimeout(timer);
  }, [code, minutes]);
  async function create() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/admin/login-code', { method: 'POST' });
      if (!response.ok) throw new Error();
      const data = await response.json() as { code: string; minutes: number };
      setMinutes(data.minutes); setCode(data.code);
    } catch { setError('Impossible de créer le code. Rechargez la page, puis réessayez.'); } finally { setBusy(false); }
  }
  return <details className={styles.setup} data-quiet><summary><Smartphone size={17} aria-hidden="true"/>Connecter un téléphone</summary>
    <ol className={styles.codeSteps}><li>Sur l’iPhone, ouvrez <strong>coohosty.com/admin</strong> dans Safari.</li><li>Partager, « Sur l’écran d’accueil », « Ajouter ».</li><li>Ouvrez COOHOSTY avec la nouvelle icône et choisissez « Se connecter avec un code ».</li></ol>
    {code && <><p className={styles.code} role="status" aria-label={`Code : ${code.split('').join(' ')}`}>{code.slice(0, 4)} {code.slice(4)}</p><p className={styles.setupMessage}>Valable {minutes} minutes, une seule fois. Ne le donnez à personne : il ouvre votre administration.</p></>}
    <div className={styles.actions}><button type="button" className={code ? styles.quiet : styles.primary} onClick={create} disabled={busy}>{busy && <LoaderCircle className="spinner" size={17}/>}{code ? 'Nouveau code' : 'Afficher un code'}</button></div>
    {error && <p className={styles.setupMessage} role="alert">{error}</p>}
  </details>;
}
