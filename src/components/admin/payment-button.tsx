'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

// Confirme le virement reçu : l'audit complet s'affiche alors sur la page du propriétaire.
export function PaymentButton({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  async function confirm() {
    if (!window.confirm('Confirmer que le virement de 490 MAD est bien arrivé sur votre compte ?')) return;
    setBusy(true); setMessage('');
    try {
      const response = await fetch(`/api/admin/requests/${id}/payment`, { method: 'POST' });
      if (!response.ok) throw new Error();
      router.refresh();
    } catch { setMessage('Impossible d’enregistrer le paiement. Réessayez.'); } finally { setBusy(false); }
  }
  return <><button className="button" type="button" onClick={confirm} disabled={busy}>{busy ? 'Enregistrement…' : 'Paiement reçu'}</button>{message && <p role="alert" style={{ fontSize: 12 }}>{message}</p>}</>;
}
