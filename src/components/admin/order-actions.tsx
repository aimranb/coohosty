'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Check, LoaderCircle } from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/whatsapp-icon';
import type { OrderState } from '@/lib/orders';
import styles from './orders.module.css';
import { whatsappNumber } from '@/lib/whatsapp-number';

type Action = 'contacted' | 'reminded' | 'refused' | 'done' | 'reopen' | 'followup' | 'archive' | 'restore';
type Ask = 'paid' | 'refused' | 'done' | null;

export function OrderActions({ id, state, phone, message, doneMessage, reminder = null, reminderText = '' }: { id: string; state: OrderState; phone: string; message: string; doneMessage: string; reminder?: 1 | 2 | null; reminderText?: string }) {
  const router = useRouter();
  const [ask, setAsk] = useState<Ask>(null), [busy, setBusy] = useState(false), [failed, setFailed] = useState(false);
  async function run(action: Action | 'paid') {
    if (busy) return;
    setBusy(true); setFailed(false);
    try {
      const response = await (action === 'paid' ? fetch(`/api/admin/requests/${id}/payment`, { method: 'POST' })
        : fetch(`/api/admin/orders/${id}`, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action }) }));
      if (!response.ok) throw new Error();
      setAsk(null); router.refresh();
    } catch { setFailed(true); } finally { setBusy(false); }
  }
  const whatsapp = (label: string, text: string, action?: Action, quiet = false) => <a className={quiet ? styles.quiet : styles.whatsapp} href={`https://wa.me/${whatsappNumber(phone)}?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" onClick={() => { if (action) void run(action); }}><WhatsAppIcon width={17} height={17}/>{label}</a>;
  const button = (label: string, onClick: () => void, style = styles.quiet) => <button type="button" className={style} onClick={onClick} disabled={busy}>{label}</button>;
  const cancel = button('Annuler', () => setAsk(null));

  let content: React.ReactNode;
  if (ask === 'paid') content = <><p className={styles.question}>Vous voyez bien les 490 MAD dans l’application de votre banque ? Une capture du client ne suffit pas. Le rapport complet s’ouvrira pour lui.</p>
    <button type="button" className={styles.primary} onClick={() => run('paid')} disabled={busy}>{busy ? <LoaderCircle className="spinner" size={17}/> : <Check size={17}/>}Oui, l’argent est arrivé</button>{cancel}</>;
  else if (ask === 'refused') content = <><p className={styles.question}>La commande retourne dans « En attente de paiement ». Vous pourrez demander le reçu sur WhatsApp.</p>{button('Oui, rien reçu', () => run('refused'), styles.primary)}{cancel}</>;
  else if (ask === 'done') content = <><p className={styles.question}>Toutes les corrections sont faites sur l’annonce ?</p>{whatsapp('Terminer et prévenir le client', doneMessage, 'done')}{button('Terminer sans message', () => run('done'))}{cancel}</>;
  else if (state === 'check') content = <>{button('Paiement reçu', () => setAsk('paid'), styles.primary)}{button('Pas reçu', () => setAsk('refused'))}{whatsapp('Demander le reçu', message, undefined, true)}</>;
  else if (reminder) content = <>{whatsapp(reminder === 1 ? 'Envoyer la relance' : 'Envoyer la dernière relance', reminderText, 'reminded')}{button('Paiement reçu', () => setAsk('paid'))}{button('Déjà relancé', () => run('reminded'))}{button('Classer', () => run('archive'))}</>;
  else if (state === 'new' || state === 'waiting') content = <>{whatsapp('Écrire sur WhatsApp', message, state === 'new' ? 'contacted' : undefined)}{button('Paiement reçu', () => setAsk('paid'))}{button('Classer', () => run('archive'))}</>;
  else if (state === 'todo') content = <>{button('Corrections finies', () => setAsk('done'), styles.primary)}{whatsapp('Écrire au client', message, undefined, true)}{button('Classer', () => run('archive'))}</>;
  else if (state === 'followup') content = <>{whatsapp('Proposer le suivi gratuit', message, 'followup')}{button('Déjà proposé', () => run('followup'))}</>;
  else if (state === 'archived') content = button('Remettre dans la liste', () => run('restore'));
  else content = <>{whatsapp('Écrire au client', message, undefined, true)}{button('Rouvrir', () => run('reopen'))}{button('Classer', () => run('archive'))}</>;
  return <div className={styles.actions}>{content}{failed && <p className={styles.failed} role="alert">Action non enregistrée. Vérifiez la connexion, puis réessayez.</p>}</div>;
}
