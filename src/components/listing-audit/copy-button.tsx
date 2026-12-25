'use client';
import { useState } from 'react';
import styles from './report.module.css';

// Copie un titre ou une description dans le presse-papiers, puis affiche « Copié ».
export function CopyButton({ text, label = 'Copier', done = 'Copié ✓', className }: { text: string; label?: string; done?: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setCopied(false); }
  };
  return <button type="button" className={`${styles.copy} ${className ?? ''}`} onClick={copy} aria-live="polite">{copied ? done : label}</button>;
}
