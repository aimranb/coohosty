// D'où vient le visiteur : utm_source, utm_campaign et utm_content du lien de la publicité, gardés le temps de la visite.
const KEY = 'coohosty-origin';
const clean = (value: string | null) => (value ?? '').replace(/[^\p{L}\p{N} ._-]/gu, '').trim().slice(0, 60);

/** « facebook / score-video-1 / accroche-a », ou une chaîne vide si le lien ne porte aucune information. */
export function originFrom(search: string) {
  const params = new URLSearchParams(search);
  const source = clean(params.get('utm_source')) || (params.has('fbclid') ? 'facebook ou instagram' : params.has('ttclid') ? 'tiktok' : '');
  return [source, clean(params.get('utm_campaign')), clean(params.get('utm_content'))].filter(Boolean).join(' / ');
}
export function rememberOrigin() {
  const origin = originFrom(window.location.search);
  if (origin) try { sessionStorage.setItem(KEY, origin); } catch { /* stockage bloqué : l'origine reste inconnue */ }
}
export function savedOrigin() {
  try { return sessionStorage.getItem(KEY) ?? ''; } catch { return ''; }
}
