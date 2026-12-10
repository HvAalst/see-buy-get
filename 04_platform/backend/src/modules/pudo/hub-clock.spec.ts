import { readFileSync } from 'fs';
import { join } from 'path';
import { CLEARLY_NEARER, hubClockOf, kmBetween } from './hub-clock';
import { ZONE_PLACES } from './hub-clock.points';

/*
 * 2026-12-10 — A HUB'S CLOCK FROM ITS PIN, where its country keeps more than one (hub-clock.ts). One clock: that one, pin or none.
 * Several: the zone whose own place lies clearly nearest the pin; between two clocks, or with no pin, none — never a guess. And every
 * hub path reads its clock that one way (the board, its cut-offs, its arrivals, its contact card, its day).
 */
const NOW = Date.parse('2026-12-10T09:00:00.000Z');

describe("a hub's clock", () => {
  it('a country with one clock: that clock, wherever the pin, and with none', () => {
    expect(hubClockOf('KE', { lat: -1.03, lng: 37.07 }, NOW)).toBe('Africa/Nairobi');
    expect(hubClockOf('KE', undefined, NOW)).toBe('Africa/Nairobi');
    expect(hubClockOf('NL', { lat: 52.37, lng: 4.9 }, NOW)).toBe('Europe/Amsterdam');
  });

  it('the Congo: Kinshasa’s clock in the west, Lubumbashi’s in the east; Kisangani, between the two, none', () => {
    expect(hubClockOf('CD', { lat: -4.32, lng: 15.31 }, NOW)).toBe('Africa/Kinshasa');
    expect(hubClockOf('CD', { lat: 0.05, lng: 18.26 }, NOW)).toBe('Africa/Kinshasa'); // Mbandaka
    expect(hubClockOf('CD', { lat: -1.68, lng: 29.22 }, NOW)).toBe('Africa/Lubumbashi'); // Goma
    expect(hubClockOf('CD', { lat: -11.66, lng: 27.48 }, NOW)).toBe('Africa/Lubumbashi');
    expect(hubClockOf('CD', { lat: 0.52, lng: 25.19 }, NOW)).toBeUndefined(); // Kisangani: not clearly nearer either
  });

  it('Spain: the mainland and Ceuta keep one clock, the Canary Islands another', () => {
    expect(hubClockOf('ES', { lat: 40.42, lng: -3.7 }, NOW)).toBe('Europe/Madrid');
    // Ceuta keeps its own zone's name: the same clock as Madrid's.
    expect(hubClockOf('ES', { lat: 35.89, lng: -5.32 }, NOW)).toBe('Africa/Ceuta');
    expect(hubClockOf('ES', { lat: 28.12, lng: -15.43 }, NOW)).toBe('Atlantic/Canary');
  });

  it('several clocks and no pin, a pin at 0,0, or a pin that is not one: none', () => {
    expect(hubClockOf('CD', undefined, NOW)).toBeUndefined();
    expect(hubClockOf('CD', { lat: 0, lng: 0 }, NOW)).toBeUndefined();
    expect(hubClockOf('CD', { lat: Number.NaN, lng: 20 }, NOW)).toBeUndefined();
    expect(hubClockOf('ZZ', { lat: -1, lng: 37 }, NOW)).toBeUndefined();
  });

  it('“clearly nearer” is three quarters of the distance, measured on the earth', () => {
    expect(CLEARLY_NEARER).toBe(0.75);
    expect(Math.round(kmBetween({ lat: -4.32, lng: 15.31 }, { lat: -11.66, lng: 27.48 }))).toBeGreaterThan(1500);
    expect(ZONE_PLACES.CD.map(([z]) => z)).toEqual(['Africa/Kinshasa', 'Africa/Lubumbashi']);
  });

  it('every hub path reads its clock the one way: none counts its country’s clocks by itself', () => {
    for (const file of ['mdp.service.ts', 'hub-arrival.service.ts', 'hub-contact.service.ts']) {
      const src = readFileSync(join(__dirname, file), 'utf8');
      expect({ file, countsCountryClocks: /clocksOfCountry\(/.test(src) }).toEqual({ file, countsCountryClocks: false });
    }
    expect(readFileSync(join(__dirname, 'mdp.service.ts'), 'utf8')).toMatch(/return hubClockOf\(this\.countryOf\(mdp\), mdp\.location, now\);/);
  });
});
