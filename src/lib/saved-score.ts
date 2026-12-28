// Dernier résultat gardé sur l'appareil du propriétaire : s'il quitte la page, il le retrouve sans refaire (ni payer) une analyse.
// Rien d'autre que le lien privé de l'audit, le titre et la note ; effacé après 30 jours ou quand il le demande.
const KEY = 'coohosty-score';
const DAYS = 30;
export type SavedScore = { id: string; key: string; title: string; score: number | null; at: number };

export function parseSaved(raw: string | null, now = Date.now()): SavedScore | null {
  try {
    const value = JSON.parse(raw ?? '') as SavedScore;
    const valid = /^[a-z0-9]{8,40}$/i.test(value.id) && /^[a-z0-9]{32}$/i.test(value.key) && typeof value.title === 'string' && (value.score === null || Number.isFinite(value.score));
    return valid && now - value.at < DAYS * 86400000 && value.at <= now + 60000 ? value : null;
  } catch { return null; }
}
// La même chaîne donne le même objet : React relit le stockage à chaque affichage.
let last: { raw: string | null; value: SavedScore | null } = { raw: null, value: null };
const listeners = new Set<() => void>();
export function savedScore(): SavedScore | null {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { /* stockage bloqué : pas de reprise */ }
  if (raw !== last.raw) last = { raw, value: parseSaved(raw) };
  return last.value;
}
export function subscribeSaved(change: () => void) { listeners.add(change); return () => { listeners.delete(change); }; }
export function saveScore(value: Omit<SavedScore, 'at'> | null) {
  try { if (value) localStorage.setItem(KEY, JSON.stringify({ ...value, title: value.title.slice(0, 120), at: Date.now() })); else localStorage.removeItem(KEY); } catch { /* sans importance */ }
  listeners.forEach(change => change());
}
/** Met la note à jour, seulement si c'est le résultat gardé sur cet appareil. */
export function updateSaved(id: string, score: number | null) {
  const saved = savedScore();
  if (saved?.id === id && saved.score !== score) saveScore({ id, key: saved.key, title: saved.title, score });
}
