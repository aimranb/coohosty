'use client';
import { useState } from 'react';

export function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return <button className="button button-outline" style={{ background: 'white', color: '#15120f', borderColor: '#ded6ca' }} type="button" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { window.prompt('Lien du propriétaire', url); } }}>{copied ? 'Lien copié' : 'Copier le lien du propriétaire'}</button>;
}
