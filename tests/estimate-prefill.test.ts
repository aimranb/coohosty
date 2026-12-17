import { describe, expect, it } from 'vitest';
import { ESTIMATE_PREFIX, estimateActivity, matchCity, prefillFromRequest } from '@/lib/estimate-prefill';

const base = { id: 'cmabc1234567', fullName: 'Samir', phone: '+212600000000' };

describe('estimate from a request', () => {
  it('reads the answers of the short estimate form from the request comment', () => {
    const comments = ['Property type: Villa', 'Bedrooms: 3', 'City in Morocco: Meknes', 'Neighbourhood: Hamria', 'Channel: WhatsApp'].join('\n');
    expect(prefillFromRequest({ ...base, comments, property: null })).toEqual({
      requestId: base.id, owner: 'Samir', phone: '+212600000000', cityLabel: 'Meknes', city: 'Meknès', address: 'Hamria', type: 'Villa', bedrooms: 3,
    });
  });
  it('prefers the property record of the full audit form', () => {
    const result = prefillFromRequest({ ...base, comments: null, property: { city: 'Casablanca', neighborhood: 'Maarif', type: 'apartment', bedrooms: 2 } });
    expect(result).toMatchObject({ city: 'Casablanca', address: 'Maarif', type: 'Appartement', bedrooms: 2 });
  });
  it('keeps the owner’s city but flags it when the estimator has no market average for it', () => {
    const result = prefillFromRequest({ ...base, comments: 'City in Morocco: Marrakech\nBedrooms: 9', property: null });
    expect(result).toMatchObject({ cityLabel: 'Marrakech', city: null, bedrooms: 6, type: 'Appartement' });
  });
  it('matches city spellings without accents and ignores lookalike words', () => {
    expect(matchCity('fes')).toBe('Fès');
    expect(matchCity('Casa')).toBe('Casablanca');
    expect(matchCity('Ifrane centre')).toBe('Ifrane');
    expect(matchCity('Profession libérale')).toBeNull();
  });
  it('writes a readable history line that the request page can find again', () => {
    const line = estimateActivity({ low: 4325, mid: 5767, high: 6920, keeps: 3675, commission: 20, source: 'comparables', plan: 'COHOST' });
    expect(line.startsWith(ESTIMATE_PREFIX)).toBe(true);
    expect(line).toBe('Estimation · 4 325 MAD à 6 920 MAD par mois (moyen 5 767 MAD) · source : annonces comparables · le propriétaire garde environ 3 675 MAD avec 20 % de commission · offre conseillée : COHOST');
  });
});
