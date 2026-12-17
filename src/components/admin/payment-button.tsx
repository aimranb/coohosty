'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

const outline = { background: 'white', color: '#15120f', borderColor: '#ded6ca' };

// Confirme le virement reçu, en deux clics : l'audit complet s'affiche alors sur la page du propriétaire.
export function PaymentButton({ id }: { id: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  async function confirm() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/admin/requests/${id}/payment`, { method: 'POST' });
      if (!response.ok) throw new Error();
      setAsking(false);
      router.refresh();
    } catch { setMessage('Impossible d’enregistrer le paiement. Réessayez.'); } finally { setBusy(false); }
  }
  if (!asking) return <button className="button" type="button" onClick={() => setAsking(true)}>Paiement reçu</button>;
  return <span style={{ display: 'inline-flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
    <span style={{ fontSize: 12 }}>Le virement de 490 MAD est bien arrivé ?</span>
    <button className="button" type="button" onClick={confirm} disabled={busy}>{busy ? 'Enregistrement…' : 'Oui, débloquer l’audit'}</button>
    <button className="button button-outline" style={outline} type="button" onClick={() => setAsking(false)} disabled={busy}>Annuler</button>
    {message && <span role="alert" style={{ fontSize: 12 }}>{message}</span>}
  </span>;
}
