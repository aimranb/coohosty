import 'server-only';
import { comparisonText } from '@/lib/listing-market';
import { listingCriteria } from '@/lib/audit-tools';
import { criterionIds, launchPrice, marketContext, needsLaunchPrice, ownerSettings, priceSteps, startPricing, modelOutputSchema, platformOf, typeLabels, type ListingAuditData, type ModelOutput } from '@/lib/listing-audit';
import { casablancaBenchmarkBrief } from '@/config/casablanca-benchmark';
import { casablancaMarketBrief } from '@/config/casablanca-market';
import { casablancaStudyBrief } from '@/config/casablanca-study';
import { demandSignal } from '@/lib/listing-signals';
import { seasonsBrief } from '@/config/casablanca-seasons';
import { snapshotBrief, type ListingSnapshot } from '@/server/listing-reader';

export const auditModel = () => process.env.ANTHROPIC_MODEL?.trim() || 'claude-sonnet-5-5';
export const aiEnabled = () => Boolean(process.env.ANTHROPIC_API_KEY?.trim());

const str = (description?: string) => ({ type: 'string', ...(description ? { description } : {}) });
const list = (description: string) => ({ type: 'array', description, items: { type: 'string' } });
const outputSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    summary: str('Bilan en 2 ou 3 phrases simples, pour le propriétaire.'),
    strengths: list('Points forts réels de l’annonce, 2 à 4 éléments.'),
    criteria: { type: 'array', description: 'Un élément par critère, dans l’ordre donné.', items: { type: 'object', additionalProperties: false, properties: {
      id: { type: 'string', enum: criterionIds }, level: { type: 'string', enum: ['ok', 'mid', 'ko', 'unknown'] },
      observation: str('Ce que vous voyez, concrètement, en une phrase.'), fix: str('La correction précise à faire pour cette annonce, en une ou deux phrases. Vide si le niveau est ok.'),
    }, required: ['id', 'level', 'observation', 'fix'] } },
    titles: { type: 'array', description: '2 titres en français puis 2 en anglais pour toute l’année (season « annee »), puis 1 titre en français pour l’été (season « ete ») et 1 pour l’hiver (season « hiver »). 50 caractères maximum chacun.', items: { type: 'object', additionalProperties: false, properties: { lang: { type: 'string', enum: ['fr', 'en'] }, text: str(), season: { type: 'string', enum: ['annee', 'ete', 'hiver'] } }, required: ['lang', 'text', 'season'] } },
    descriptionFr: str('Nouvelle description en français, 600 à 1000 caractères.'),
    descriptionEn: str('La même description en anglais.'),
    photoPlan: list('Plan photo : ordre et contenu des photos à faire ou refaire, 5 à 8 éléments.'),
    amenitiesToAdd: list('Équipements à cocher ou à ajouter, seulement s’ils sont plausibles ou absents des captures.'),
    pricingAdvice: str('Conseil de prix en 2 à 4 phrases, appuyé sur les chiffres du marché fournis.'),
    visibilityActions: list('Actions pour remonter dans les résultats de recherche qui ne figurent pas déjà dans les corrections des critères, 3 à 4 éléments, sans promesse de classement.'),
    seasonalPlan: list('Calendrier de saison pour cette annonce, 4 à 6 éléments : été, hiver, Ramadan, été des MRE, et pour Casablanca les événements et salons utiles à son quartier. Chaque élément commence par la période et ses dates, puis donne les mots-clés à mettre dans le titre et la première phrase de la description, et le réglage de prix ou de séjour minimum.'),
  },
  required: ['summary', 'strengths', 'criteria', 'titles', 'descriptionFr', 'descriptionEn', 'photoPlan', 'amenitiesToAdd', 'pricingAdvice', 'visibilityActions', 'seasonalPlan'],
};

const SYSTEM = `Vous êtes l'auditeur d'annonces de COOHOSTY, conciergerie de location courte durée au Maroc.
Vous analysez une annonce Airbnb, Booking.com ou Vrbo à partir du texte et des captures d'écran fournis par son propriétaire, et, quand elles sont données, des informations lues sur la page publique de l'annonce avec ses premières photos.
Règles :
- Appuyez-vous uniquement sur ce qui est fourni. N'inventez aucun équipement, aucune vue, aucune distance, aucun avis.
- Pour la réservation instantanée, vérifiez les contraintes d’accès et de calendrier. Ne déduisez pas un niveau de risque du nombre d’avis ou du statut de l’hôte, et ne garantissez aucun gain de classement.
- Si un critère ne peut pas être jugé avec les captures et le texte, mettez le niveau « unknown » et dites ce qu'il faudrait voir.
- Dans les nouvelles descriptions, n'affirmez que ce qui est visible ou donné ; mettez « [à confirmer] » pour un détail probable mais non vérifié.
- Sur une galerie complète de 25 photos ou plus, évaluez la qualité sur les vues reçues. En dessous de 15 photos la quantité est insuffisante, entre 15 et 24 elle est intermédiaire. Évaluez la couverture séparément.
- La fourchette de revenus suppose le tarif de référence. Ne déduisez jamais un gain automatique d’un prix plus élevé. Distinguez frais voyageur et tarif de l’hôte. Utilisez les repères du même secteur ajustés à la taille en priorité. Comparez les villes et quartiers sans inventer de logements comparables.
- Distinguez la couverture de la galerie. Citez les numéros des photos réellement analysées, les pièces documentées, les doublons visibles et les angles à reprendre. Une pièce hors échantillon n’est pas forcément absente. Ne supposez jamais que la première photo reçue est la couverture si le numéro 1 manque.
- Les titres font 50 caractères au plus (limite d'Airbnb). Chaque titre français pour toute l'année cite un atout concret que l'annonce a vraiment ET le nom du quartier donné ou d'un repère connu et proche ; « Casa » ou « centre » seul ne suffit pas. Le premier est votre meilleur, et la correction du critère « title » propose exactement ce titre. Ne citez jamais un quartier ou un atout pris dans un exemple.
- Comparez les couchages déclarés sur Airbnb avec la description et les photos. S'ils se contredisent, dites-le dans le critère « description » et mettez « [à confirmer] » pour les lits dans les nouvelles descriptions.
- Si la note de propreté est sous 4,7 ou si les avis parlent de saleté, c'est la première chose à dire dans le bilan, et la correction du critère « reviews » porte sur le ménage. Ne conseillez alors jamais de vanter la propreté.
- Ne conseillez jamais un prix minimum au-dessus du prix actuel quand le prix doit monter par paliers.
- Les titres de saison reprennent les mots-clés de la saison qui correspondent vraiment à l'annonce (par exemple climatisation ou terrasse l'été, bureau ou chauffage l'hiver) : n'inventez pas un équipement absent, et ne citez la fibre que si l'annonce la cite. N'écrivez pas « Été : » ou « Hiver : » devant le titre, et n'indiquez pas le nombre de caractères.
- N'écrivez jamais « couples mariés » et ne triez jamais les voyageurs selon leur situation de famille, leur origine ou leur religion.
- Pour le prix, servez-vous des chiffres du marché donnés. Ne promettez jamais la première page ni un revenu garanti.
- Tous les montants sont en dirhams (MAD). N'écrivez jamais un montant en dollars ($, USD) ni en euros.
- Quand vous citez un chiffre du marché, donnez une fourchette et nommez sa source (AirROI, Airbtics ou le relevé COOHOSTY).
- Lisez la note de chaque catégorie (propreté, exactitude, arrivée, communication, emplacement, qualité-prix) si elle est visible, et repérez les badges « Coup de cœur voyageurs », « Superhôte » ou la mention « fait partie des 10 % les moins appréciés ».
- Arrivée autonome : cherchez « Arrivée autonome », « Boîte à clé sécurisée », « Serrure à digicode » ou « Clés remises par l'hôte » dans les équipements ou les règles.
- Ne conseillez jamais une hausse de plus de 12 % d'un coup. Si le prix actuel est bas, proposez les paliers donnés, à monter toutes les 2 semaines seulement si le calendrier continue de se remplir. Un prix bas avec un calendrier plein est un signe qu'on peut monter ; un calendrier vide demande d'abord de corriger l'annonce, pas de monter le prix.
- Ne parlez de prix de lancement que si les données l'indiquent (annonce avec peu d'avis).
- Quand un critère est « unknown », dites dans la correction quelle capture envoyer (par exemple : la galerie complète, le calendrier des 2 prochains mois, les conditions d'annulation).
- Allez droit au but : chaque correction dit quoi changer, où, et avec quel texte ou quel chiffre. Ne répétez pas la même correction dans plusieurs parties : visibilityActions ne reprend que des actions absentes des critères.
- Écrivez en français simple, en vouvoyant le propriétaire, sans jargon. Les phrases sont courtes et concrètes.
- Si les captures ne montrent pas une annonce de location, dites-le dans le bilan et mettez les critères en « unknown ».
- Quand des données lues sur la page publique sont fournies, elles sont exactes : servez-vous-en pour le nombre de photos, les équipements, la note, les notes par catégorie et les avis. Les captures servent alors seulement à compléter (prix, calendrier, réservation instantanée, annulation).
- Le propriétaire suit un guide de 6 captures, souvent dans cet ordre : première photo et titre, galerie de photos, liste des équipements (avec « Non inclus »), note et avis, prix et calendrier, règles et annulation. L'ordre peut varier : identifiez chaque capture par son contenu.`;

function criteriaGuide() {
  return listingCriteria.map(item => `- ${item.id} (${item.label}, ${item.points} points) : ok = ${item.levels.ok} ; mid = ${item.levels.mid} ; ko = ${item.levels.ko}`).join('\n');
}
const money = (value: number) => `${Math.round(value).toLocaleString('fr-FR')} MAD`;
export function marketBrief(data: ListingAuditData) {
  const market = marketContext(data);
  if (!market.scenarios) return `Ville : ${market.city}. Pas de données de marché fiables pour cette ville : donnez des conseils de prix qualitatifs, sans chiffre inventé.`;
  const lines = [`Ville : ${market.city}${market.areaName ? `, secteur ${market.areaName}` : ''}.`,
    `Revenu mensuel estimé pour ce type de logement : ${money(market.scenarios.low)} (prudent) à ${money(market.scenarios.high)} (haut de fourchette), référence ${money(market.scenarios.mid)}. Méthode : ${market.scenarios.method}`];
  if (market.comparison) lines.push(comparisonText(market.comparison));
  if (market.area) lines.push(`Secteur : ${market.area.listings} annonces actives, ${market.area.occupancy} % d'occupation, prix moyen ${market.area.adr} MAD par nuit (${market.area.source}, ${market.area.period}).`);
  else if (market.areaName) lines.push(`Quartier indiqué par le propriétaire : ${market.areaName}. Nous n'avons pas de données propres à ce quartier : les chiffres ci-dessous sont ceux de toute la ville. Dites-le simplement si vous parlez du marché local.`);
  if (market.pricing) {
    const start = startPricing(market.pricing, data.nightlyPrice, data.reviews);
    lines.push(start?.kind === 'steps' ? `Objectif de prix : ${market.pricing.base} MAD par nuit, à atteindre par paliers. À régler aujourd'hui : prix de base ${start.base} MAD, minimum ${start.min} MAD. Ne citez pas d'autre minimum.`
      : `Prix de base conseillé par nos données : ${market.pricing.base} MAD par nuit (plancher ${start?.min ?? market.pricing.min}, week-end ${start?.weekend ?? market.pricing.weekend}).`);
    const { cut, reference, kept } = market.pricing;
    if (cut) lines.push(`La note (${data.rating}/5, ${data.reviews} avis) est sous 4,7 : ce prix de base est déjà ${cut} % sous le repère du secteur (${reference} MAD). Dans pricingAdvice, citez ${market.pricing.base} MAD comme prix de base conseillé, pas ${reference} MAD, et dites de revenir vers ${reference} MAD par paliers de 12 % au plus quand la note remonte à 4,7.`);
    if (kept) lines.push('La note est sous 4,7, mais le calendrier se remplit bien : ne conseillez pas de baisser le prix.');
    const launch = launchPrice(market.pricing.launch, data.nightlyPrice);
    lines.push(!needsLaunchPrice(data.reviews) ? `L'annonce a déjà ${data.reviews} avis : ne proposez pas de prix de lancement.`
      : launch.keepCurrent ? `Annonce avec peu ou pas d'avis : le prix actuel (${launch.price} MAD) sert déjà de prix de lancement. Ne proposez pas de prix de lancement plus haut que le prix actuel ; gardez ${launch.price} MAD jusqu'aux 5 premiers avis.`
      : `Annonce avec peu ou pas d'avis : prix de lancement conseillé ${launch.price} MAD par nuit jusqu'aux 5 premiers avis.`);
    const steps = priceSteps(data.nightlyPrice, market.pricing.base);
    if (steps && data.nightlyPrice !== null) lines.push(`Paliers de prix prudents (12 % au plus chacun) : ${[data.nightlyPrice, ...steps].join(' → ')} MAD.`);
  }
  return lines.join('\n');
}

export function userPrompt(data: ListingAuditData, snapshot: ListingSnapshot | null = null, photosSent = 0, numbers?: number[]) {
  const platform = platformOf(data.listingUrl)?.name ?? 'inconnue';
  const compared = marketContext(data).comparison;
  const demand = demandSignal(data.bookedNights);
  return [`Plateforme : ${platform}. Lien : ${data.listingUrl}`,
    `Type : ${typeLabels[data.type]}, ${data.bedrooms} chambre(s).`,
    `Titre actuel : ${data.title || snapshot?.title || '(non fourni)'}`,
    ...(snapshot ? [] : [`Description actuelle : ${data.description || '(non fournie)'}`]),
    `Prix actuel par nuit : ${data.nightlyPrice ?? 'non fourni'} MAD. Note : ${data.rating ?? 'non fournie'}. Nombre d'avis : ${data.reviews ?? 'non fourni'}.`,
    data.images.length ? `${data.images.length} capture(s) d'écran du propriétaire jointe(s) ci-dessus${photosSent ? `, après les ${photosSent} photos de l'annonce` : ''}.` : 'Aucune capture d’écran envoyée par le propriétaire.', '',
    ...(snapshot ? [snapshotBrief(snapshot, photosSent, numbers), ''] : []),
    ...(ownerSettings(data).length ? ['Réglages indiqués par le propriétaire (exacts, à utiliser pour les critères instant, cancellation et calendar) :', ...ownerSettings(data).map(line => `- ${line}`), ''] : []),
    ...(demand ? [`Remplissage indiqué par le propriétaire : ${demand.nights} nuits réservées sur les 30 derniers jours (${demand.occupancy} %). ${demand.advice} Votre conseil de prix doit suivre ce constat.`, ''] : []),
    'Données de marché COOHOSTY :', marketBrief(data), '',
    ...(compared ? [casablancaMarketBrief(data.bedrooms), '', casablancaStudyBrief(data), '', casablancaBenchmarkBrief(), '']
      : data.city === 'Casablanca' ? ['Données insuffisantes pour ce type de logement ou cette taille. Ne donnez pas de prix chiffré.'] : []),
    seasonsBrief(data.city), '',
    'Critères à noter (un élément par critère, dans cet ordre) :', criteriaGuide(), '',
    'Rendez l’audit au format JSON demandé.'].join('\n');
}

export class AuditGenerationError extends Error {}

// La réflexion du modèle compte dans max_tokens : avec 16 000, un audit long était coupé avant la fin et la note était perdue.
const MAX_TOKENS = 32000;
// Le site s'arrête à 300 s : on garde une minute pour lire l'annonce avant et enregistrer la note après.
const TIME_LIMIT = 220_000;
const RETRY_LIMIT = 60_000;
const temporary = (status: number) => status === 429 || status >= 500;

/** Demande l'audit à Claude et vérifie la réponse. */
export async function generateAudit(data: ListingAuditData, listing: { snapshot: ListingSnapshot; photos: { mediaType: string; data: string; number?: number }[] } | null = null): Promise<ModelOutput> {
  const apiKey = process.env.ANTHROPIC_API_KEY?.trim();
  if (!apiKey) throw new AuditGenerationError('missing key');
  const started = Date.now();
  const signal = AbortSignal.timeout(TIME_LIMIT);
  const send = () => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST', signal,
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': process.env.ANTHROPIC_VERSION?.trim() || '2026-10-21' },
    body: JSON.stringify({
      model: auditModel(), max_tokens: MAX_TOKENS, system: SYSTEM,
      messages: [{ role: 'user', content: [
        ...[...(listing?.photos ?? []), ...data.images].map(image => ({ type: 'image', source: { type: 'base64', media_type: image.mediaType, data: image.data } })),
        { type: 'text', text: userPrompt(data, listing?.snapshot ?? null, listing?.photos.length ?? 0, listing?.photos.map((image, i) => image.number ?? i + 1)) },
      ] }],
      output_config: { effort: 'medium', format: { type: 'json_schema', schema: outputSchema } },
    }),
  });
  let response = await send();
  // Service surchargé : une seule nouvelle tentative, si le premier refus est arrivé vite.
  if (temporary(response.status) && Date.now() - started < RETRY_LIMIT) {
    await new Promise(resolve => setTimeout(resolve, 2000));
    response = await send();
  }
  if (!response.ok) {
    // Crédit épuisé : Claude répond 400 avec « credit balance is too low ». Seule cette cause est gardée, jamais le texte complet.
    const credit = response.status < 500 && /credit balance/i.test(await response.text().catch(() => ''));
    throw new AuditGenerationError(`api ${response.status}${credit ? ' credit' : ''}`);
  }
  const body = await response.json() as {
    model?: string; stop_reason?: string; content?: { type: string; text?: string }[];
    usage?: { input_tokens: number; output_tokens: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number };
  };
  // Garder uniquement les compteurs de facturation, jamais les données du propriétaire.
  if (body.usage) console.info('listing-audit.usage', {
    model: body.model ?? auditModel(), durationMs: Date.now() - started, stopReason: body.stop_reason ?? null,
    galleryPhotos: listing?.photos.length ?? 0, screenshots: data.images.length,
    inputTokens: body.usage.input_tokens, outputTokens: body.usage.output_tokens,
    cacheWriteTokens: body.usage.cache_creation_input_tokens ?? 0, cacheReadTokens: body.usage.cache_read_input_tokens ?? 0,
  });
  if (body.stop_reason === 'refusal' || body.stop_reason === 'max_tokens') throw new AuditGenerationError(body.stop_reason);
  const text = (body.content ?? []).filter(block => block.type === 'text').map(block => block.text ?? '').join('');
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new AuditGenerationError('json'); }
  const output = modelOutputSchema.safeParse(parsed);
  if (!output.success) throw new AuditGenerationError('schema');
  return output.data;
}
