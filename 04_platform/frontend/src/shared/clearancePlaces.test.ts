import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { findPlaces, foldPlace, lookAt, nearestPlaces, placeIdOf, placesShown, readPlaces } from './clearancePlaces';

/*
 * 2026-12-28 — THE PLACES WHERE GOODS ARE CLEARED, searched and drawn on the phone itself. Read here from the server's own list, so
 * that what the app makes of a line is what the server knows it by.
 */
const lines = readFileSync('../backend/src/modules/pudo/clearance-places.data.ts', 'utf8')
  .split(/\r?\n/)
  .filter((l) => /^[PABI]\|/.test(l));
const all = readPlaces(lines);
const names = (q: string, limit = 3) => findPlaces(all, q, { limit, countryName: (c) => ({ KE: 'Kenya', UG: 'Uganda', DJ: 'Djibouti' })[c] ?? c }).map((p) => p.name);

describe('reading the list', () => {
  it('reads every line, each with a number of its own, made as the server makes it (clearance-places.spec.ts)', () => {
    expect(all).toHaveLength(lines.length);
    expect(new Set(all.map((p) => p.placeId)).size).toBe(all.length);
    const ids = new Set(all.map((p) => p.placeId));
    for (const id of ['port-ke-mombasa', 'airport-ke-jomo-kenyatta-international-airport', 'border-ke-ug-malaba', 'border-ke-et-moyale', 'port-dj-djibouti']) expect([id, ids.has(id)]).toEqual([id, true]);
    expect(placeIdOf('port', ['AL'], 'Durrës')).toBe('port-al-durres');
    expect(foldPlace('  Vlissingen–Oost ')).toBe('vlissingen oost');
  });

  it('lets a line it cannot read go, and reads the others', () => {
    expect(readPlaces(['X|KE|A moon base|1|2', 'P|KE|Mombasa|x|y', 'P|KE|Mombasa|-4.05|39.62']).map((p) => p.name)).toEqual(['Mombasa']);
  });
});

describe('a few letters', () => {
  it('the port of that name first, then what else goes by it', () => {
    expect(names('mombasa')).toEqual(['Mombasa', 'Moi International Airport']);
    expect(names('momb', 1)).toEqual(['Mombasa']);
    expect(names('holili')).toEqual(['Taveta – Holili']);
    expect(names('NBO')).toEqual(['Jomo Kenyatta International Airport']);
  });

  it('a country’s name gives that country’s places; nothing typed gives nothing', () => {
    expect(findPlaces(all, 'Uganda', { limit: 50, countryName: (c) => (c === 'UG' ? 'Uganda' : c) }).every((p) => p.countries.includes('UG'))).toBe(true);
    expect(names('  ')).toEqual([]);
    expect(names('qqqq')).toEqual([]);
  });
});

describe('on the map', () => {
  const KENYA = { south: -5, west: 33, north: 5, east: 43, width: 380, height: 380 };

  it('draws only what is in view, no two over each other, and more of them closer in', () => {
    const far = placesShown(all, KENYA);
    expect(far.length).toBeGreaterThan(3);
    expect(far.every((p) => p.point.lat > -5 && p.point.lat < 5 && p.point.lng > 33 && p.point.lng < 43)).toBe(true);
    const coast = placesShown(all, { ...KENYA, south: -4.8, west: 38.9, north: -3, east: 40.7 }).map((p) => p.name);
    expect(coast).toEqual(expect.arrayContaining(['Mombasa', 'Malindi', 'Lunga Lunga – Horohoro']));
  });

  it('what was picked is always drawn, and a place where agents work before one where nobody does', () => {
    const one = { ...KENYA, width: 100, height: 20 };
    expect(placesShown(all, one)).toHaveLength(1);
    expect(placesShown(all, one, { active: new Set(['border-ke-et-moyale']) }).map((p) => p.placeId)).toEqual(['border-ke-et-moyale']);
    expect(placesShown(all, one, { picked: new Set(['inland-ke-naivasha-inland-container-depot']) }).map((p) => p.placeId)).toContain('inland-ke-naivasha-inland-container-depot');
  });

  it('the nearest to a tap, with how far; and where to look to see them all', () => {
    const near = nearestPlaces(all, { lat: -4.05, lng: 39.6 }, 2);
    expect(near.map((n) => n.place.name).sort()).toEqual(['Moi International Airport', 'Mombasa']);
    expect(near[0].km).toBeLessThan(5);
    expect(lookAt([])).toBeUndefined();
    const at = lookAt(all.filter((p) => p.countries.includes('KE')))!;
    expect([Math.abs(at.point.lat) < 3, at.point.lng > 34 && at.point.lng < 41, at.zoom >= 4 && at.zoom <= 6]).toEqual([true, true, true]);
  });
});
