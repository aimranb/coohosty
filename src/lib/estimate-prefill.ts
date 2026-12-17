// Relie une demande reçue sur le site à l'estimateur interne (espace admin).
import en from '../../messages/en.json';
import { estimatorCities, type EstimatorCity } from './estimator';

export type RequestPrefill = {
  requestId: string; owner: string; phone: string;
  cityLabel: string; city: EstimatorCity | null; address: string; type: string; bedrooms: number;
};
type RequestSource = {
  id: string; fullName: string; phone: string; comments: string | null;
  property: { city: string; neighborhood: string; type: string; bedrooms: number } | null;
};

const TYPES: Record<string, string> = { apartment: 'Appartement', studio: 'Studio', villa: 'Villa', riad: 'Riad ou maison', guestHouse: 'Riad ou maison' };
const fold = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Ville de l'estimateur correspondant à la ville saisie par le propriétaire, ou null si elle n'a pas de moyenne de marché. */
export function matchCity(value: string): EstimatorCity | null {
  const folded = fold(value);
  if (folded === 'casa') return 'Casablanca';
  return estimatorCities.find(city => new RegExp(`(^|[^a-z])${fold(city)}([^a-z]|$)`).test(folded)) ?? null;
}

// Les demandes du formulaire d'estimation n'ont pas de fiche « bien » : leurs réponses sont dans le commentaire, une par ligne.
function commentValue(comments: string, label: string) {
  const line = comments.split('\n').find(row => row.startsWith(`${label}: `));
  return line ? line.slice(label.length + 2).trim() : '';
}

export function prefillFromRequest(request: RequestSource): RequestPrefill {
  const fields = en.estimate.fields, options = en.estimate.options as Record<string, string>;
  const comments = request.comments ?? '';
  const property = request.property;
  const cityLabel = property?.city ?? commentValue(comments, fields.city);
  const address = property?.neighborhood ?? commentValue(comments, fields.address);
  const typeLabel = commentValue(comments, fields.type);
  const typeKey = property?.type ?? Object.keys(options).find(key => options[key] === typeLabel) ?? 'apartment';
  const rawBedrooms = property?.bedrooms ?? Number.parseInt(commentValue(comments, fields.bedrooms), 10);
  const bedrooms = Number.isFinite(rawBedrooms) ? Math.min(Math.max(Math.round(rawBedrooms), 0), 6) : 2;
  return {
    requestId: request.id, owner: request.fullName, phone: request.phone,
    cityLabel, city: matchCity(cityLabel), address, type: TYPES[typeKey] ?? 'Appartement', bedrooms,
  };
}

export const ESTIMATE_PREFIX = 'Estimation · ';
const SOURCES = { pricelabs: 'PriceLabs', comparables: 'annonces comparables', market: 'moyenne du marché' } as const;
export type SavedEstimate = { low: number; mid: number; high: number; keeps: number; commission: number; source: keyof typeof SOURCES; plan: 'COHOST' | 'OPTIMIZE' | 'AUDIT' };
const mad = (value: number) => `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value)).replace(/\s/g, ' ')} MAD`;

/** Ligne enregistrée dans l'historique de la demande. */
export function estimateActivity(estimate: SavedEstimate) {
  return `${ESTIMATE_PREFIX}${mad(estimate.low)} à ${mad(estimate.high)} par mois (moyen ${mad(estimate.mid)}) · source : ${SOURCES[estimate.source]} · le propriétaire garde environ ${mad(estimate.keeps)} avec ${estimate.commission} % de commission · offre conseillée : ${estimate.plan}`;
}
