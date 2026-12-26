'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LoaderCircle, Trash2 } from 'lucide-react';
import styles from './orders.module.css';

export type RemovableRow = { id: string; number: string; name: string; title: string; date: string; locked: boolean };

/** Ménage : choisir des commandes et les supprimer pour toujours, en deux temps. */
export function DeleteOrders({ rows }: { rows: RemovableRow[] }) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]), [ask, setAsk] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const free = rows.filter(row => !row.locked), chosen = free.filter(row => picked.includes(row.id));
  const plural = chosen.length > 1 ? 's' : '';
  const toggle = (id: string) => { setAsk(false); setMessage(''); setPicked(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id]); };
  async function remove() {
    if (busy || !chosen.length) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/admin/orders/delete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: chosen.map(row => row.id), confirm: 'SUPPRIMER' }) });
      if (!response.ok) throw new Error();
      const { deleted } = await response.json() as { deleted: number };
      setPicked([]); setAsk(false); setMessage(`${deleted} commande${deleted > 1 ? 's' : ''} supprimée${deleted > 1 ? 's' : ''}.`); router.refresh();
    } catch { setMessage('Rien n’a été supprimé. Vérifiez la connexion, puis réessayez.'); } finally { setBusy(false); }
  }
  return <details className={styles.section}>
    <summary>Supprimer des commandes<span>{rows.length}</span></summary>
    <p className={styles.help}>Cochez les tests ou les commandes à effacer. Une commande payée doit d’abord être classée.</p>
    {free.length > 0 && <button type="button" className={styles.pickAll} disabled={busy} onClick={() => { setAsk(false); setPicked(chosen.length === free.length ? [] : free.map(row => row.id)); }}>{chosen.length === free.length ? 'Tout décocher' : 'Tout cocher'}</button>}
    <ul className={styles.removable}>{rows.map(row => <li key={row.id} data-locked={row.locked || undefined}><label>
      <input type="checkbox" checked={!row.locked && picked.includes(row.id)} disabled={row.locked || busy} onChange={() => toggle(row.id)}/>
      <span><strong>{row.name || 'Note sans numéro'}</strong><small>{[row.number, row.date, row.title, row.locked ? 'à classer d’abord' : ''].filter(Boolean).join(' · ')}</small></span>
    </label><Link href={`/admin/requests/${row.id}`}>Voir le rapport</Link></li>)}</ul>
    <div className={styles.actions}>
      {ask ? <><p className={styles.question}>Supprimer {chosen.length} commande{plural} pour toujours ? Le rapport, le numéro et l’historique seront effacés. Le lien du client ne marchera plus. On ne peut pas revenir en arrière.</p>
        <button type="button" className={styles.danger} onClick={remove} disabled={busy}>{busy ? <LoaderCircle className="spinner" size={17}/> : <Trash2 size={17}/>}Oui, supprimer pour toujours</button>
        <button type="button" className={styles.quiet} onClick={() => setAsk(false)} disabled={busy}>Annuler</button></>
        : <button type="button" className={styles.quiet} onClick={() => setAsk(true)} disabled={!chosen.length}><Trash2 size={17}/>{chosen.length ? `Supprimer ${chosen.length} commande${plural}` : 'Supprimer'}</button>}
      {message && <p className={styles.result} role="status">{message}</p>}
    </div>
  </details>;
}
