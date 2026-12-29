// Choix du visiteur pour les cookies publicitaires (Meta, TikTok). Loi 09-08, délibération CNDP D-939-2025 : accord avant le premier
// dépôt, refus aussi simple que l'accord, choix gardé six mois au plus. Sans accord, aucun code publicitaire n'est chargé.
const KEY = 'coohosty-cookies', EVENT = 'coohosty-cookies-change', SIX_MONTHS = 180 * 86_400_000;
export type Consent = 'yes' | 'no' | 'unknown';

let memory: Consent = 'unknown', open = false;

export function readConsent(now = Date.now()): Consent {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as { choice?: unknown; at?: unknown } | null;
    if (saved && (saved.choice === 'yes' || saved.choice === 'no') && typeof saved.at === 'number' && now - saved.at < SIX_MONTHS && saved.at <= now) return saved.choice;
    return saved ? 'unknown' : memory;
  } catch { return memory; }
}
export function saveConsent(choice: 'yes' | 'no') {
  const before = readConsent();
  memory = choice; open = false;
  try { localStorage.setItem(KEY, JSON.stringify({ choice, at: Date.now() })); } catch { /* stockage bloqué : le choix vaut pour cette visite */ }
  window.dispatchEvent(new Event(EVENT));
  if (before === 'yes' && choice === 'no') forgetAds();
}
/** « Gérer les cookies » dans le bas de page : le choix peut être changé à tout moment. */
export function reopenConsent() { open = true; window.dispatchEvent(new Event(EVENT)); }
export const bannerOpen = () => open || readConsent() === 'unknown';
export function onConsentChange(listener: () => void) {
  window.addEventListener(EVENT, listener); window.addEventListener('storage', listener);
  return () => { window.removeEventListener(EVENT, listener); window.removeEventListener('storage', listener); };
}
/** Accord retiré : les cookies publicitaires du site sont effacés et la page repart sans eux. */
function forgetAds() {
  const root = window.location.hostname.replace(/^www\./, '');
  for (const name of ['_fbp', '_fbc', '_ttp', '_tt_enable_cookie']) for (const domain of ['', `; domain=.${root}`]) document.cookie = `${name}=; Max-Age=0; path=/${domain}`;
  window.location.reload();
}
