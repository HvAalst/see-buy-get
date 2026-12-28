import { findersAnswer, placesWithAgents, type FinderParts } from './agent-finder';
import { CLEARANCE_LINES, clearancePlace, clearancePlaces, foldPlace, placeIdOf, placesKept, placesMeant, wordsMean, worksAt } from './clearance-places';
import { COUNTRY_LINES } from '../../foundation/countries/catalogue.data';

/*
 * 2026-12-28 — THE PLACES A CLEARING AGENT IS LOOKED FOR AT. A place picked on the map has a number, and the trader's and the agent's
 * are the same one; words still mean what they meant.
 */
describe('the list of places where goods are cleared', () => {
  const all = clearancePlaces();

  it('every line is a place of its own: a kind, a name, one country or the two of a border, and a point on the earth', () => {
    expect(all).toHaveLength(CLEARANCE_LINES.length);
    expect(new Set(all.map((p) => p.placeId)).size).toBe(all.length);
    const known = new Set(COUNTRY_LINES.trim().split('\n').map((l) => l.trim().slice(0, 2)));
    const odd = all.filter((p) => !p.name || p.name.includes(';') || !p.countries.length || p.countries.length > 2 || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180 || (p.kind === 'border') !== (p.countries.length === 2));
    expect(odd).toEqual([]);
    expect([...new Set(all.flatMap((p) => p.countries))].filter((c) => !known.has(c))).toEqual([]);
  });

  it('holds the places our first countries clear at', () => {
    for (const id of ['port-ke-mombasa', 'airport-ke-jomo-kenyatta-international-airport', 'border-ke-ug-malaba', 'border-ke-et-moyale', 'border-ke-tz-namanga', 'port-dj-djibouti', 'airport-nl-amsterdam-airport-schiphol', 'port-nl-rotterdam', 'port-bg-varna'])
      expect([id, clearancePlace(id)?.placeId]).toEqual([id, id]);
  });

  it('makes a number from the kind, the countries and the name, without marks on the letters', () => {
    expect(placeIdOf('port', ['AL'], 'Durrës')).toBe('port-al-durres');
    expect(placeIdOf('border', ['KE', 'TZ'], 'Taveta – Holili')).toBe('border-ke-tz-taveta-holili');
    expect(foldPlace('  Vlissingen–Oost ')).toBe('vlissingen oost');
  });
});

describe('what somebody’s own words mean', () => {
  it('the name, the name among other words, one of the two names of a border post, and an airport’s code on its own', () => {
    expect(wordsMean('Mombasa', 'port-ke-mombasa')).toBe(true);
    expect(wordsMean('port of mombasa', 'port-ke-mombasa')).toBe(true);
    expect(wordsMean('Holili', 'border-ke-tz-taveta-holili')).toBe(true);
    expect(wordsMean('MBA', 'airport-ke-moi-international-airport')).toBe(true);
    expect(wordsMean('Nairobi', 'airport-ke-jomo-kenyatta-international-airport')).toBe(true);
  });

  it('never a piece of a word, and never a word every port has', () => {
    expect(wordsMean('Momb', 'port-ke-mombasa')).toBe(false);
    for (const words of ['airport', 'International Airport', 'any port', 'sea freight', '']) expect([words, placesMeant(words)]).toEqual([words, []]);
  });

  it('where an agent works is what it picked, what it wrote, and where it was seen — a picked place’s name is not read as words again', () => {
    expect([...worksAt({ placeIds: ['port-ke-mombasa'], places: ['Mombasa'] })]).toEqual(['port-ke-mombasa']);
    expect([...worksAt({ places: ['Mombasa'] })]).toEqual(expect.arrayContaining(['port-ke-mombasa', 'airport-ke-moi-international-airport']));
    expect([...worksAt(undefined, ['Djibouti'])]).toContain('port-dj-djibouti');
  });

  it('an offer keeps the picked ones by number and names every place, the picked first, an unknown number let go', () => {
    expect(placesKept({ placeIds: ['port-ke-mombasa', 'port-ke-mombasa', 'port-xx-nowhere'], places: [' Kilindini yard ', 'Mombasa'] })).toEqual({ places: ['Mombasa', 'Kilindini yard'], placeIds: ['port-ke-mombasa'] });
    expect(placesKept({ places: ['Bole', 'Bole'] })).toEqual({ places: ['Bole'] });
  });
});

describe('who is found at a place', () => {
  const agent = (entityId: string, country: string, at: string[]) => ({ entityId, name: entityId, country, appointed: 0, cleared: 0, thin: true, at });
  const agents = [agent('amani', 'KE', ['port-ke-mombasa']), agent('bole', 'ET', ['border-ke-et-moyale']), agent('hidden', 'KE', ['port-ke-mombasa']), agent('unchecked', 'KE', ['port-ke-mombasa'])];
  const parts: FinderParts = {
    imports: {
      findAgents: ((q: { placeId?: string; country?: string }) => agents.filter((a) => (!q.placeId || a.at.includes(q.placeId)) && (!q.country || a.country === q.country))) as never,
      placesOfAgent: (id: string) => new Set(agents.find((a) => a.entityId === id)!.at),
    },
    directory: { tookItselfOff: (id: string) => id === 'hidden' },
    licences: { listedPublicly: (id: string) => id !== 'unchecked' },
    conduct: { kept: () => true },
  };
  const ids = (rows?: Array<{ entityId: string }>) => rows?.map((r) => r.entityId);

  it('only who may be found, and the place asked about is said back', () => {
    const a = findersAnswer(parts, { placeId: 'port-ke-mombasa' });
    expect(ids(a.rows)).toEqual(['amani']);
    expect(a.place?.name).toBe('Mombasa');
    expect(a.elsewhere).toBeUndefined();
  });

  it('where nobody works there: who is of its country or works at another place in it, apart from the list', () => {
    const a = findersAnswer(parts, { placeId: 'port-ke-malindi' });
    expect(a.rows).toEqual([]);
    expect(ids(a.elsewhere)).toEqual(['amani', 'bole']);
  });

  it('words with no country beside them say nothing about where else to look', () => {
    const none: FinderParts = { ...parts, imports: { ...parts.imports, findAgents: ((q: { place?: string; country?: string }) => (q.place ? [] : agents.filter((a) => !q.country || a.country === q.country))) as never } };
    expect(findersAnswer(none, { place: 'Kipsigak' })).toEqual({ rows: [] });
    expect(ids(findersAnswer(none, { place: 'Kipsigak', country: 'KE' }).elsewhere)).toEqual(['amani']);
  });

  it('counts, beside each place, only those who may be found there', () => {
    expect(placesWithAgents(parts)).toEqual([
      { placeId: 'border-ke-et-moyale', agents: 1, jobs: 0 },
      { placeId: 'port-ke-mombasa', agents: 1, jobs: 0 },
    ]);
    // 2026-12-28 — and the clearing work that is open, at a place where nobody works too.
    expect(placesWithAgents(parts, new Map([['port-ke-mombasa', 2], ['port-dj-djibouti', 1]]))).toEqual([
      { placeId: 'border-ke-et-moyale', agents: 1, jobs: 0 },
      { placeId: 'port-dj-djibouti', agents: 0, jobs: 1 },
      { placeId: 'port-ke-mombasa', agents: 1, jobs: 2 },
    ]);
  });
});
