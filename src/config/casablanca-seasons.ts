/**
 * Saisons et périodes spéciales qui changent la demande au Maroc et à Casablanca, pour adapter le titre,
 * les mots-clés de la description et le prix selon la période. Relevé du 19 décembre 2026.
 * Les dates de Ramadan et des Aïds dépendent de l'observation du croissant (ministère des Habous) et les
 * dates des événements changent chaque année : à revérifier au début de chaque année.
 */
export type SeasonalPeriod = { name: string; dates: string; guests: string; keywords: string[]; advice: string; casablancaOnly?: boolean };

export const seasons: SeasonalPeriod[] = [
  {
    name: 'Été', dates: 'juin à septembre',
    guests: 'familles, Marocains résidant à l’étranger en vacances, touristes de plage',
    keywords: ['climatisation', 'plage', 'Corniche', 'terrasse', 'piscine', 'parking', 'famille'],
    advice: 'Mettre la climatisation, l’extérieur (terrasse, balcon, piscine) et la distance à la plage dans le titre et la première phrase. Photo de couverture lumineuse.',
  },
  {
    name: 'Hiver', dates: 'novembre à mars',
    guests: 'voyageurs d’affaires, salons et séminaires, télétravail, séjours longs',
    keywords: ['fibre', 'espace de travail', 'chauffage', 'calme', 'tram', 'gare', 'séjour long'],
    advice: 'Mettre la fibre, le bureau, le chauffage et la proximité du tram, de la gare ou du quartier d’affaires dans le titre et la première phrase. Proposer une remise à la semaine et au mois.',
  },
];

export const specialPeriods: SeasonalPeriod[] = [
  {
    name: 'Ramadan 2027', dates: 'vers le 8 février au 9 mars 2027 (date officielle annoncée par le ministère des Habous)',
    guests: 'familles en visite, Marocains résidant à l’étranger, voyageurs d’affaires qui restent plus longtemps',
    keywords: ['cuisine équipée', 'famille', 'arrivée autonome', 'calme', 'proche des commerces'],
    advice: 'Mettre en avant la cuisine complète (repas du ftour), l’arrivée autonome tard le soir et les commerces proches. Garder un prix stable, pas de hausse.',
  },
  {
    name: 'Aïd al-Fitr 2027', dates: 'vers le 9 ou 10 mars 2027',
    guests: 'familles en visite',
    keywords: ['famille', 'grand logement', 'parking'],
    advice: 'Demande en hausse sur quelques jours : séjour minimum de 2 nuits et prix +10 % au plus.',
  },
  {
    name: 'Été des Marocains résidant à l’étranger (opération Marhaba)', dates: 'de début juin à mi-septembre (du 10 juin au 15 septembre en 2026)',
    guests: 'familles de la diaspora, souvent en voiture, pour 1 à 4 semaines',
    keywords: ['famille', 'parking', 'climatisation', 'lave-linge', 'séjour long', 'MRE'],
    advice: 'Mettre le parking, le nombre de couchages, le lave-linge et la climatisation en avant. Annonce aussi en anglais, en espagnol ou en italien si possible. Remise à la semaine.',
  },
  {
    name: 'Jazzablanca', dates: 'début juillet, à Anfa Park (du 2 au 11 juillet en 2026)', casablancaOnly: true,
    guests: 'festivaliers, touristes',
    keywords: ['Anfa Park', 'Jazzablanca', 'CFC', 'Anfa'],
    advice: 'Pour Anfa, CFC, Maârif, Racine et Aïn Diab : citer la distance à Anfa Park pendant le festival. Prix +10 % au plus, séjour minimum de 2 nuits.',
  },
  {
    name: 'Salons de la Foire internationale de Casablanca (OFEC, face à la mosquée Hassan II)', dates: 'toute l’année, surtout mars-avril, juin et septembre à novembre (ex. Solaire Expo du 16 au 18 mars 2027, Pack Expo du 9 au 12 juin 2027)', casablancaOnly: true,
    guests: 'exposants et visiteurs professionnels',
    keywords: ['Foire internationale', 'OFEC', 'Hassan II', 'fibre', 'espace de travail', 'réservation instantanée'],
    advice: 'Pour Bourgogne, Casa Port, médina et centre : citer « à X minutes de la Foire internationale » pendant les grands salons, activer la réservation instantanée et la facture.',
  },
];

/** Bloc des saisons et périodes spéciales ajouté aux données envoyées à Claude. */
export function seasonsBrief(city: string) {
  const periods = specialPeriods.filter(period => !period.casablancaOnly || city === 'Casablanca');
  const line = (period: SeasonalPeriod) => `- ${period.name} (${period.dates}) : ${period.guests}. Mots-clés : ${period.keywords.join(', ')}. ${period.advice}`;
  return [
    'Saisons et périodes spéciales. Les mots-clés du titre et de la première phrase de la description doivent changer avec la saison : l’été n’est pas l’hiver. Servez-vous-en pour les titres de saison et le calendrier de saison :',
    ...seasons.map(line),
    ...periods.map(line),
  ].join('\n');
}

/**
 * Périodes datées, pour les prix nuit par nuit du rapport. Première et dernière nuit comprises.
 * Seules les périodes dont les dates sont connues y figurent ; celles qui dépendent du croissant portent « approx ».
 * Les hausses restent celles des conseils ci-dessus (10 % au plus). À compléter quand de nouvelles dates sont annoncées.
 */
export type DatedPeriod = { id: 'ramadan' | 'eid' | 'fair'; from: string; to: string; percent: number; minStay?: number; approx?: true; areas?: string[]; casablancaOnly?: true };
export const datedPeriods: DatedPeriod[] = [
  { id: 'ramadan', from: '2027-02-08', to: '2027-03-08', percent: 0, approx: true },
  { id: 'eid', from: '2027-03-09', to: '2027-03-12', percent: 10, minStay: 2, approx: true },
  // Solaire Expo, du 16 au 18 mars 2027, à la Foire internationale : seulement les quartiers à côté.
  { id: 'fair', from: '2027-03-15', to: '2027-03-17', percent: 10, minStay: 2, areas: ['bourgogne', 'sidi-belyout'], casablancaOnly: true },
];
