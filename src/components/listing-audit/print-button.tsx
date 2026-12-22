'use client';
import { useEffect } from 'react';
import { Download } from 'lucide-react';

// Le navigateur enregistre la page en PDF ; le titre devient le nom du fichier.
// Les parties repliées s'ouvrent pour l'impression, puis reprennent leur état.
export function PrintButton({ label, title }: { label: string; title: string }) {
  useEffect(() => {
    let opened: HTMLDetailsElement[] = [];
    const before = () => { opened = [...document.querySelectorAll<HTMLDetailsElement>('article details:not([open])')]; opened.forEach(item => { item.open = true; }); };
    const after = () => { opened.forEach(item => { item.open = false; }); opened = []; };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => { window.removeEventListener('beforeprint', before); window.removeEventListener('afterprint', after); };
  }, []);
  return <button type="button" className="button" onClick={() => { const previous = document.title; document.title = title; window.print(); document.title = previous; }}><Download size={15}/>{label}</button>;
}
