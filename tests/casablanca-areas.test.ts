import { describe, expect, it } from 'vitest';
import { areaIndex, areaSources, casablancaAreas, suggestArea } from '@/config/casablanca-areas';
import { marketScenarios } from '@/lib/estimator';

describe('Casablanca areas', () => {
  it('ranks the areas of each source from the highest to the lowest revenue, each with its source', () => {
    for (const source of ['airroi', 'airbtics'] as const) {
      const revenues = casablancaAreas.filter(area => area.source === source).map(area => area.annualRevenue);
      expect(revenues).toEqual([...revenues].sort((a, b) => b - a));
    }
    for (const area of casablancaAreas) expect(areaSources[area.source]).toBeDefined();
    expect(new Set(casablancaAreas.map(area => area.id)).size).toBe(casablancaAreas.length);
  });
  it('compares each area with the whole city inside the same source', () => {
    const casablanca = casablancaAreas.find(area => area.id === 'casablanca')!;
    expect(areaIndex(casablanca)).toBe(1);
    expect(areaIndex(casablancaAreas.find(area => area.id === 'sidi-belyout')!)).toBeCloseTo(74577 / 63010);
    expect(areaIndex(casablancaAreas.find(area => area.id === 'racine')!)).toBeCloseTo(13000 / 11500);
  });
  it('suggests an area only for known names', () => {
    expect(suggestArea('Gauthier')?.id).toBe('gauthier');
    expect(suggestArea('Centre-ville')?.id).toBe('sidi-belyout');
    expect(suggestArea('Aïn Diab')?.id).toBe('anfa');
    expect(suggestArea('Maârif')?.id).toBe('maarif');
    expect(suggestArea('Hay Mohammadi')).toBeNull();
    expect(suggestArea('Anfaville')).toBeNull();
  });
  it('applies the area index to the median of the same size and says so in the method', () => {
    const area = casablancaAreas.find(item => item.id === 'anfa')!;
    const result = marketScenarios('Casablanca', 2, 0, { name: area.name, index: areaIndex(area), source: 'AirROI', period: 'nov. 2025 – oct. 2026' });
    expect(result.mid).toBeCloseTo((54700 / 12) * (67052 / 63010));
    expect(result.method).toContain('indice du secteur Aïn Diab, Corniche (1,06');
    expect(marketScenarios('Meknès', 2, 0, { name: 'x', index: 2, source: 'AirROI', period: 'p' }).mid).toBe(marketScenarios('Meknès', 2, 0).mid);
  });
});
