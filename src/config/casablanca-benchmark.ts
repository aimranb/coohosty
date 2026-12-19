/**
 * Repères tirés des annonces « Coup de cœur voyageurs » de Casablanca.
 * Relevé du 19 décembre 2026 : 15 annonces consultées une par une et 24 prix
 * (2 adultes, 15 au 17 janvier 2027). À refaire tous les 3 mois.
 */
export const casablancaBenchmark = {
  period: 'relevé de décembre 2026',
  sample: 15,
  photos: { min: 15, target1Bedroom: [20, 40] as const, targetLarge: 40, median: 37 },
  amenities: { min: 35, median: 50 },
  price1Bedroom: { median: 610, low: 500, high: 760, premium: 800 },
} as const;

/** Bloc ajouté aux données de marché pour les annonces de Casablanca. */
export function casablancaBenchmarkBrief(bedrooms: number) {
  const b = casablancaBenchmark;
  const lines = [
    `Repères des annonces gagnantes de Casablanca (${b.sample} annonces « Coup de cœur voyageurs », ${b.period}). Comparez l'annonce à ces repères et citez-les quand ils expliquent une correction :`,
    '- Titre : 14 sur 15 citent un atout visible sur les photos (terrasse ou balcon, vue, parking, piscine, clim, fibre) et 12 sur 15 un repère connu (Maârif, CFC, Casa Port, Aïn Diab, Corniche, Oasis, Belvédère). Séparateurs « | » ou « • » pour aligner 3 ou 4 atouts. Un mot de standing seul (Luxury, Chic, Cozy) ne suffit pas. Modèle : « [Type] [standing] | [Atout 1] & [Atout 2] | [Repère] ».',
    `- Photos : médiane ${b.photos.median}. Moins de ${b.photos.min} photos est à corriger ; visez ${b.photos.target1Bedroom[0]} à ${b.photos.target1Bedroom[1]} pour 1 chambre, ${b.photos.targetLarge} et plus pour 2 chambres ou un logement avec vue ou piscine. L'atout du titre doit être sur la photo de couverture.`,
    '- Description : les premières lignes donnent des faits, pas des adjectifs : surface en m², distance chiffrée à un repère (tram, gare, plage, CFC, Morocco Mall) et voyageur visé (affaires, couple, famille). Calme et sécurité (résidence sécurisée, immeuble neuf, sans vis-à-vis) reviennent souvent.',
    '- Arrivée autonome : 15 sur 15 (digicode, serrure connectée ou boîte à clés). Son absence est un défaut net à Casablanca.',
    '- Réservation instantanée : 14 sur 15. Conseillez de l\'activer.',
    `- Équipements : ${b.amenities.median} cochés en médiane. En dessous de ${b.amenities.min}, demandez de compléter la liste. Mettez en avant wifi rapide avec débit, espace de travail, parking gratuit, TV avec Netflix.`,
    '- Sécurité : la plupart n\'ont ni détecteur de fumée ni de monoxyde. En ajouter est une correction rapide qui distingue l\'annonce.',
    '- Badge « Coup de cœur voyageurs » : au moins 5 avis récents et une note d\'environ 4,9 ou plus, aussi par catégorie (arrivée, propreté, exactitude, communication, emplacement, rapport qualité-prix). Pour une annonce avec moins de 5 avis, c\'est l\'objectif prioritaire.',
  ];
  if (bedrooms <= 1) {
    const p = b.price1Bedroom;
    lines.push(`- Prix des gagnantes en 1 chambre : médiane ${p.median} MAD la nuit, moitié centrale ${p.low} à ${p.high} MAD. Au-dessus de ${p.premium} MAD, le prix doit être justifié par un atout visible (vue mer, piscine, Casa Port, Corniche). 16 sur 24 affichent une remise barrée de 9 à 29 % : proposez plutôt une remise affichée de 10 à 15 % qu'une baisse sèche.`);
  } else {
    lines.push('- Prix : les repères relevés concernent les 1 chambre ; pour ce logement, servez-vous des chiffres du marché ci-dessus.');
  }
  return lines.join('\n');
}
