/**
 * Règles d'écriture tirées de 15 annonces « Coup de cœur voyageurs » de Casablanca lues une par une le 19 décembre 2026.
 * Les comptages ont été refaits le 22 décembre 2026 (11 titres sur 15 citent un atout, et non 14 ; 13 un repère, et non 12).
 * Les prix, photos et équipements viennent uniquement du relevé par secteur (casablanca-study.ts), plus grand et plus récent :
 * deux séries de repères différentes donnaient des conseils contradictoires.
 */
export const casablancaBenchmark = { period: 'relevé de décembre 2026', sample: 15, titleAsset: 11, titleLandmark: 13 } as const;

export function casablancaBenchmarkBrief() {
  const b = casablancaBenchmark;
  return [
    `Règles d'écriture observées dans ${b.sample} annonces « Coup de cœur voyageurs » de Casablanca (${b.period}) :`,
    `- Titre : ${b.titleAsset} sur ${b.sample} citent un atout concret (terrasse ou balcon, vue, parking, piscine, clim, fibre) et ${b.titleLandmark} sur ${b.sample} un repère connu (Maârif, CFC, Casa Port, Aïn Diab, Corniche, Oasis, Belvédère). Un mot de standing seul (Luxury, Chic, Cozy) ne suffit pas. Modèle : « [Type] [standing] | [Atout 1] & [Atout 2] | [Repère] ». L'atout du titre doit se voir dans les premières photos.`,
    '- Description : les premières lignes donnent des faits, pas des adjectifs : surface en m², distance chiffrée à un repère et voyageur visé.',
    "- Ces annonces sont toutes bien notées : ces points sont des habitudes communes, pas la preuve qu'ils font monter les réservations. Ne le présentez jamais comme une cause certaine.",
  ].join('\n');
}
