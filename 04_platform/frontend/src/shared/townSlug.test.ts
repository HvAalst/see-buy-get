import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { atTownAddress, countryAddress, townSlug, townSlugOf } from './townSlug';

/*
 * 2026-12-17 — A TOWN'S ADDRESS IS THE SERVER'S (the coordinator: "hold the backend's town-address function and shared/townSlug.ts
 * equal by a test"). The front page's price names its towns by the server's address for them, and the Send app finds a town's
 * shops by working that address out from each shop's town: were the two to differ, the carried town would quietly match
 * nothing. The samples (townSlug.samples.json) are checked here and, on the server's own function, by backend
 * src/modules/pudo/town-slug.spec.ts — as the dial codes are held to the server's catalogue (shared/phone/dial.test.tsx).
 */
describe('a town’s address', () => {
  const samples = (JSON.parse(readFileSync('src/shared/townSlug.samples.json', 'utf8')) as { samples: Array<[string, string]> }).samples;

  it('is the server’s for every sample: accents, apostrophes, spaces, hyphens, wide letters and Amharic names', () => {
    expect(samples.length).toBeGreaterThanOrEqual(20);
    expect(samples.some(([name]) => /[ሀ-፿]/.test(name))).toBe(true);
    for (const [name, address] of samples) expect([name, townSlug(name)]).toEqual([name, address]);
  });

  it('the server checks the same samples, from this same file', () => {
    const spec = readFileSync('../backend/src/modules/pudo/town-slug.spec.ts', 'utf8');
    expect(spec).toContain("'frontend/src/shared/townSlug.samples.json'");
    expect(spec).toMatch(/import \{[^}]*\bNetworkPulseService\b[^}]*\btownAddresses\b[^}]*\btownSlug\b[^}]*\} from '\.\/network-pulse\.service';/);
    expect(spec).toContain('file.border.addresses');
  });

  /* 2026-12-17 — border towns: the server gives Busia in Kenya `busia-ke` and Busia in Uganda `busia-ug` (townAddresses). */
  it('a shop stands at its town’s plain address or its country’s; a border town’s finds only its own country’s shops', () => {
    const { shops, addresses } = (JSON.parse(readFileSync('src/shared/townSlug.samples.json', 'utf8')) as { border: { shops: Array<[string, string]>; addresses: string[] } }).border;
    expect(addresses).toContain('busia-ke');
    expect(addresses).toContain('busia-ug');
    // Every address the server gives a shop is one the apps find it at.
    shops.forEach(([zone, country], i) => expect([zone, country, atTownAddress({ zone, country }, addresses[i])]).toEqual([zone, country, true]));
    expect(countryAddress('busia', 'UG')).toBe('busia-ug');
    expect(atTownAddress({ zone: 'Busia', country: 'KE' }, 'busia-ug')).toBe(false);
    expect(atTownAddress({ zone: 'Busia', country: 'UG' }, 'busia-ke')).toBe(false);
    expect(atTownAddress({ zone: 'Busia', country: 'KE' }, 'busia')).toBe(true);
    expect(atTownAddress({ zone: 'Busia' }, 'busia-ke')).toBe(false);
    expect(atTownAddress({ zone: '— ! —', country: 'KE' }, '-ke')).toBe(false);
    expect(atTownAddress({ zone: 'Busia', country: 'KE' }, '')).toBe(false);
    // A carried border address is a town's own address, as the Send app reads it.
    expect(townSlugOf('busia-ke')).toBe('busia-ke');
  });

  it('in the town’s own script, as an address carries it: percent-encoded or not, and only a town’s own address', () => {
    expect(townSlug('አዲስ አበባ')).toBe('አዲስ-አበባ');
    expect(townSlugOf(encodeURIComponent('አዲስ-አበባ'))).toBe('አዲስ-አበባ');
    expect(townSlugOf('አዲስ-አበባ')).toBe('አዲስ-አበባ');
    expect(townSlugOf('nairobi')).toBe('nairobi');
    // Not an address of its own: capitals, a space, two hyphens, a broken escape, nothing at all.
    for (const bad of ['Nairobi', 'dar%20es%20salaam', 'a--b', '%E1%8A', '', '-']) expect([bad, townSlugOf(bad)]).toEqual([bad, undefined]);
  });
});
