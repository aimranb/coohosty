import { describe, expect, it } from 'vitest';
import { areaFromName, suggestArea } from '@/config/casablanca-areas';
import { casablancaPlaces, cityAt, correctedPlace, placeAt, placeFromText, placeLabel } from '@/config/casablanca-places';
import { studyZoneFor } from '@/config/casablanca-study';
import { comparableRange } from '@/lib/listing-market';

// Position publiée par Airbnb pour des annonces relevées le 28 décembre 2026.
const elHank = { lat: 33.6044, lng: -7.65499 };

describe('neighbourhood from the position published by Airbnb', () => {
  it('finds the right place', () => {
    for (const [lat, lng, name] of [[33.6044, -7.65499, 'El Hank'], [33.6042, -7.6564, 'El Hank'], [33.598, -7.6669, 'Aïn Diab, Corniche'], [33.5836, -7.6367, 'Maârif'], [33.55449, -7.67988, 'El Oulfa'], [33.5638, -7.6612, 'Casa Finance City (CFC)'], [33.5988, -7.6121, 'Casa Port']] as const) expect(placeAt({ lat, lng })?.name).toBe(name);
    expect(placeAt({ lat: 33.62, lng: -7.8 })).toBeNull();
    expect(placeAt({ lat: 31.63, lng: -7.98 })).toBeNull();
  });
  it('corrects « Corniche » at El Hank, and keeps the owner’s word near a border', () => {
    expect(correctedPlace('Corniche', elHank)?.name).toBe('El Hank');
    expect(correctedPlace('Aïn Diab, Corniche', { lat: 33.6042, lng: -7.6564 })?.name).toBe('El Hank');
    expect(correctedPlace('Anfa', elHank)?.name).toBe('El Hank');
    expect(correctedPlace('El Hank', elHank)).toBeNull();
    expect(correctedPlace('Bourgogne', { lat: 33.6022, lng: -7.647 })).toBeNull();
    expect(correctedPlace('Corniche', { lat: 33.589, lng: -7.681 })).toBeNull();
    expect(correctedPlace('Résidence Yasmine', elHank)).toBeNull();
    expect(correctedPlace('Corniche', null)).toBeNull();
  });
  it('uses local prices at El Hank, checked against 2-bedroom listings (median 905 MAD)', () => {
    const two = comparableRange({ areaId: '', areaOther: 'El Hank', bedrooms: 2, type: 'apartment' })!;
    expect(two.local).toBe(true);
    expect(Math.abs(two.base / 905 - 1)).toBeLessThan(0.05);
    expect(comparableRange({ areaId: 'anfa', bedrooms: 2, type: 'apartment' })!.base).toBeGreaterThan(1400);
  });
  it('finds the city too', () => {
    expect(cityAt(elHank)).toEqual({ city: 'Casablanca', cityOther: '' });
    expect(cityAt({ lat: 33.52, lng: -7.82 })?.city).toBe('Casablanca');
    expect(cityAt({ lat: 33.895, lng: -5.55 })?.city).toBe('Meknès');
    expect(cityAt({ lat: 31.63, lng: -7.99 })).toEqual({ city: 'other', cityOther: 'Marrakech' });
    expect(cityAt({ lat: 33.69, lng: -7.39 })).toEqual({ city: 'other', cityOther: 'Mohammedia' });
    expect(cityAt({ lat: 23.7, lng: -15.9 })).toEqual({ city: 'other', cityOther: '' });
  });
});

describe('neighbourhood written in Arabic', () => {
  it('gives the same prices as in French', () => {
    for (const [arabic, french] of [['عين الدياب', 'Aïn Diab'], ['عين الذئاب', 'Aïn Diab'], ['الكورنيش', 'Corniche'], ['المعاريف', 'Maârif'], ['معاريف', 'Maârif'], ['بوركون', 'Bourgogne'], ['غوتييه', 'Gauthier'], ['راسين', 'Racine'], ['الوازيس', 'Oasis'], ['العنق', 'El Hank'], ['مارينا', 'Marina'], ['وسط المدينة', 'Centre-ville'], ['المدينة القديمة', 'Ancienne médina'], ['بلفيدير', 'Belvédère'], ['عين السبع', 'Aïn Sebaâ'], ['دار بوعزة', 'Dar Bouazza']]) {
      expect(placeFromText(arabic), arabic).not.toBeNull();
      const zone = (text: string) => { const id = areaFromName(text)?.id ?? ''; return [id, studyZoneFor(id, text)]; };
      expect(zone(arabic), arabic).toEqual(zone(french));
      expect(zone(arabic).some(Boolean), arabic).toBe(true);
    }
    expect(studyZoneFor('', 'شقة بالمعاريف قرب الترام')).toBe('maarif');
    expect(studyZoneFor('', 'Marina')).toBe('casa-port');
    expect(studyZoneFor('', 'حي غير معروف')).toBeNull();
    expect(suggestArea('Anfaville')).toBeNull();
  });
  it('knows every place under its own names, in both languages', () => {
    for (const place of casablancaPlaces) {
      expect(placeFromText(place.name)?.name, place.name).toBe(place.name);
      expect(placeFromText(place.ar)?.name, place.ar).toBe(place.name);
      expect(placeLabel(place.name, 'ar')).toBe(place.ar);
      for (const [lat, lng] of place.points) expect(placeAt({ lat, lng })?.name, place.name).toBe(place.name);
    }
    expect(placeLabel('Maârif', 'fr')).toBe('Maârif');
  });
});
