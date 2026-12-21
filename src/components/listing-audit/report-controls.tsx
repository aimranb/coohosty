'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import styles from './report.module.css';

/** Case à cocher d'une correction. L'état reste dans le navigateur du propriétaire, sans envoi au site. */
export function DoneCheck({ storageKey, label }: { storageKey: string; label: string }) {
  const box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    try { if (box.current) box.current.checked = localStorage.getItem(storageKey) === '1'; } catch { /* stockage indisponible : la case marche quand même */ }
  }, [storageKey]);
  const save = () => { try { localStorage.setItem(storageKey, box.current?.checked ? '1' : '0'); } catch { /* idem */ } };
  return <input ref={box} type="checkbox" className={styles.check} aria-label={`Marquer comme fait : ${label}`} onChange={save}/>;
}

/** Onglets simples. À l'impression, tous les contenus s'affichent. */
export function Tabs({ name, items }: { name: string; items: { id: string; label: string; content: ReactNode }[] }) {
  const [current, setCurrent] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const move = (event: React.KeyboardEvent, index: number) => {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = (index + step + items.length) % items.length;
    setCurrent(next); tabs.current[next]?.focus();
  };
  return <div>
    <div role="tablist" aria-label={name} className={styles.tabs}>{items.map((item, index) =>
      <button key={item.id} ref={node => { tabs.current[index] = node; }} type="button" role="tab" id={`${item.id}-tab`} aria-controls={item.id} aria-selected={index === current} tabIndex={index === current ? 0 : -1} onClick={() => setCurrent(index)} onKeyDown={event => move(event, index)}>{item.label}</button>)}</div>
    {items.map((item, index) => <div key={item.id} role="tabpanel" id={item.id} aria-labelledby={`${item.id}-tab`} data-hidden={index !== current || undefined} className={styles.panel}>{item.content}</div>)}
  </div>;
}
