import { describe, expect, it } from 'vitest';
import { t } from './i18n';
import '../apps/fleet/english';
import { countryNamer, endsBody, findZones, heldSaid, lookFirst, markMeans, offeredZones, zoneMarks, zoneSaid, type LineZones } from './lineZones';

/* 2026-12-30 — where a line starts and ends, taken from our own shops and hubs: the words of a zone are never made up here. */
const KE = { lat: -1.28, lng: 36.82 };
const NK = { lat: -0.3, lng: 36.07 };
const AMS = { lat: 52.37, lng: 4.9 };
const LIST: LineZones = {
  zones: [
    { zone: '1012', country: 'NL', near: 'Amsterdam', centre: AMS, shops: 1, hubs: 0 },
    { zone: 'Nairobi CBD', country: 'KE', centre: KE, shops: 9, hubs: 2 },
    { zone: 'Nakuru Town', country: 'KE', centre: NK, shops: 4, hubs: 1 },
  ],
  places: [
    { kind: 'shop', name: 'Mama Njeri', zone: 'Nakuru Town', location: { lat: -0.301, lng: 36.071 } },
    { kind: 'hub', name: 'Rift Hub', zone: 'Nakuru Town', location: { lat: -0.35, lng: 36.02 } },
    { kind: 'shop', name: 'Dam Winkel', zone: '1012', location: AMS },
  ],
};
const names = (q: string, countries: string[] = []) => findZones(LIST, q, { countryName: countryNamer('en'), countries }).map((f) => (f.by ? `${f.zone.zone} (${f.by})` : f.zone.zone));

describe('a zone, found by letters', () => {
  it('by its own name in any case and with any marks, by its town, by a shop or a hub in it, and by its country', () => {
    expect(names('nakuru')).toEqual(['Nakuru Town']);
    expect(names('NAKÚRU town')).toEqual(['Nakuru Town']);
    expect(names('amsterdam')).toEqual(['1012']);
    expect(names('njeri')).toEqual(['Nakuru Town (Mama Njeri)']);
    expect(names('rift')).toEqual(['Nakuru Town (Rift Hub)']);
    expect(names('kenya')).toEqual(['Nairobi CBD', 'Nakuru Town']);
  });

  it('is never invented: letters nobody of ours carries find nothing', () => {
    expect(names('Mombasa')).toEqual([]);
    expect(names('  ')).toEqual([]);
  });
});

describe('the zones offered beside the map', () => {
  it('one’s own country first, then where most of ours are, without the other end', () => {
    expect(offeredZones(LIST.zones, ['NL']).map((z) => z.zone)).toEqual(['1012', 'Nairobi CBD', 'Nakuru Town']);
    expect(offeredZones(LIST.zones, ['KE'], ['Nairobi CBD']).map((z) => z.zone)).toEqual(['Nakuru Town', '1012']);
    expect(offeredZones(LIST.zones, [], [], 1)).toHaveLength(1);
  });
});

describe('the marks on the map', () => {
  const far = { south: -2, west: 35, north: 0.5, east: 38, width: 400, height: 500 };
  const near = { south: -0.4, west: 36, north: -0.2, east: 36.2, width: 400, height: 500 };

  it('one a zone from afar, and each shop and hub closer in', () => {
    expect(zoneMarks(LIST, far, null).map((m) => m.label).sort()).toEqual(['Nairobi CBD', 'Nakuru Town']);
    expect(zoneMarks(LIST, near, null).map((m) => [m.label, m.icon]).sort()).toEqual([['Mama Njeri', 'home'], ['Rift Hub', 'box']]);
  });

  it('each says the zone exactly as its shops wrote it, with where its pin goes', () => {
    expect(markMeans(LIST, 'zone:Nakuru Town')).toEqual({ zone: LIST.zones[2], pin: NK });
    expect(markMeans(LIST, 'place:1')).toEqual({ zone: LIST.zones[2], pin: { lat: -0.35, lng: 36.02 } });
    expect(markMeans(LIST, 'place:99')).toBeNull();
    expect(markMeans(LIST, 'zone:Nowhere')).toBeNull();
  });
});

describe('where the map looks as it opens', () => {
  it('at what is chosen, else at one’s own country, else nowhere yet: then it asks the phone', () => {
    expect(lookFirst(LIST, { zone: 'x', pin: AMS }, ['KE'])?.point).toEqual(AMS);
    expect(lookFirst(LIST, { zone: 'Nakuru Town' }, [])?.point).toEqual(NK);
    expect(lookFirst(LIST, null, ['NL'])?.point).toEqual(AMS);
    expect(lookFirst(LIST, null, ['ET'])).toBeUndefined();
  });
});

describe('how it is said and sent', () => {
  it('a code with its town, and how many of ours are there', () => {
    expect(zoneSaid(LIST.zones[0])).toBe('1012 · Amsterdam');
    expect(heldSaid(t, LIST.zones[2])).toBe('4 shops · 1 hub');
    expect(heldSaid(t, { shops: 0, hubs: 0 })).toBe('');
  });

  it('only the end that changed', () => {
    expect(endsBody('origin', { zone: 'Nakuru Town', pin: NK })).toEqual({ originZone: 'Nakuru Town', originPin: NK });
    expect(endsBody('dest', { zone: 'Nakuru Town' })).toEqual({ destZone: 'Nakuru Town' });
  });
});
