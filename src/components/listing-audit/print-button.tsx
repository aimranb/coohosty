'use client';
import { Download } from 'lucide-react';

// Le navigateur enregistre la page en PDF ; le titre devient le nom du fichier.
export function PrintButton({ label, title }: { label: string; title: string }) {
  return <button type="button" className="button" onClick={() => { const previous = document.title; document.title = title; window.print(); document.title = previous; }}><Download size={15}/>{label}</button>;
}
