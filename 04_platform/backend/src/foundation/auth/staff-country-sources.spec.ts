import { STAFF_AREAS } from './staff-areas.table';
import { COUNTRY_SOURCES, RECORD_KINDS, countrySourceOf, kindsInUse, type ListRule } from './staff-country-sources';
import { StaffCountryInterceptor } from './staff-country.interceptor';
import { StaffCountryRegistry } from './staff-country.registry';

/**
 * 2026-11-01 — EVERY STAFF DOOR SAYS WHERE ITS RECORD'S COUNTRY COMES FROM (the owner: "everything needs to be separated
 * by country"). As who-is-calling refuses a route that says nobody, this refuses a staff door that says no country: a
 * door added without one would show a Kenya colleague the Netherlands' records without anybody deciding it should.
 */
describe('every staff door says which country its record is in', () => {
  const staffDoors = Object.entries(STAFF_AREAS)
    .filter(([, area]) => area !== 'none')
    .map(([key]) => key);

  it('reads the staff doors at all (a guard that read nothing would pass on nothing)', () => {
    expect(staffDoors.length).toBeGreaterThan(600);
  });

  it('declares a source for every one', () => {
    const missing = staffDoors.filter((key) => !countrySourceOf(key));
    expect(missing).toEqual([]);
  });

  it('names, for a record or a country in the path, a parameter the path really has', () => {
    const wrong: string[] = [];
    for (const key of staffDoors) {
      const source = countrySourceOf(key)!;
      const param = 'record' in source ? source.param : 'country' in source && source.country === 'param' ? source.name : undefined;
      if (param && !key.split(' ')[1].split('/').includes(`:${param}`)) wrong.push(`${key} → :${param}`);
    }
    expect(wrong).toEqual([]);
  });

  it('declares nothing for a door that does not exist, or that is not a staff door', () => {
    const stray = Object.keys(COUNTRY_SOURCES).filter((key) => !STAFF_AREAS[key] || STAFF_AREAS[key] === 'none');
    expect(stray).toEqual([]);
  });

  it('uses only record kinds that have a name', () => {
    for (const kind of kindsInUse()) expect(RECORD_KINDS).toContain(kind);
  });

  // 2026-12-09 — staff's orders on a fleet, its vehicles and a company's people (w2-fleet): each declared by name, at the
  // record it is about — a vehicle where its fleet or its courier is, a fleet where it is, a company where it is.
  it('declares staff’s orders on a vehicle, a fleet and a company at the record they are about', () => {
    const at = (key: string) => COUNTRY_SOURCES[key];
    for (const key of ['POST sbg/vehicles/:id/out-of-service', 'POST sbg/vehicles/:id/back-in-service', 'GET sbg/vehicles/:id/staff-history']) {
      expect({ key, source: at(key) }).toEqual({ key, source: { record: 'vehicle', param: 'id' } });
    }
    for (const key of ['GET sbg/fleet/managers/:did/vehicles', 'POST sbg/fleet/managers/:did/code/rotate']) {
      expect({ key, source: at(key) }).toEqual({ key, source: { record: 'fleet', param: 'did' } });
    }
    for (const key of ['GET sbg/entities/:entityId/admins/taken-away', 'GET sbg/entities/:entityId/partner-members']) {
      expect({ key, source: at(key) }).toEqual({ key, source: { record: 'entity', param: 'entityId' } });
    }
  });

  // 2026-12-09 — a closed fleet's money held, and its final settlement by hand: the list by each fleet's country, each act at the
  // fleet it pays — staff of another country are answered as if the fleet did not exist.
  it('declares the closed fleets with money held by country, and a final settlement at its fleet', () => {
    expect(COUNTRY_SOURCES['GET sbg/closed-fleets/held']).toEqual({ list: [{ at: 'items', row: { field: 'country' } }] });
    for (const key of ['POST sbg/closed-fleets/:did/final-settlement', 'POST sbg/closed-fleets/:did/final-settlement/approve', 'POST sbg/closed-fleets/:did/final-settlement/decline']) {
      expect({ key, source: COUNTRY_SOURCES[key] }).toEqual({ key, source: { record: 'fleet', param: 'did' } });
    }
  });

  // 2026-12-06 — an answer that holds several lists keeps each to the reader's countries: the badge photo answer's photos
  // waiting, photos a driver said are not them, and ID numbers typed at counters that were not the driver's. A list left out
  // of the declaration would show a Zambia colleague Malawi's drivers. (The fifth of "fix as recommended": and the shops and
  // hubs where they were not the driver's for five or more drivers in a day, each in its own country. "Fix all as recommended",
  // the first: and the drivers staff stopped.)
  it('keeps each list in the badge photo answer to the reader’s countries', () => {
    const registry = new StaffCountryRegistry();
    registry.register('driver', (did) => (did.endsWith('-zm') ? ['ZM'] : ['MW']));
    const source = countrySourceOf('GET sbg/fleet/drivers/badge-photos');
    if (!source || !('list' in source)) throw new Error('the badge photo answer declares no list');
    const interceptor = new StaffCountryInterceptor(registry) as unknown as { keep(body: unknown, rules: readonly ListRule[], scope: readonly string[]): unknown };
    const rows = [{ did: 'did:glos:amos-zm' }, { did: 'did:glos:kondwani-mw' }];
    const counters = [
      { did: 'did:glos:shop-lusaka', country: 'ZM', drivers: 5 },
      { did: 'did:glos:hub-blantyre', country: 'MW', drivers: 6 },
    ];
    expect(interceptor.keep({ items: rows, disputed: rows, idMisses: rows, idMissCounters: counters, stopped: rows }, source.list, ['ZM'])).toEqual({
      items: [rows[0]],
      disputed: [rows[0]],
      idMisses: [rows[0]],
      idMissCounters: [counters[0]],
      stopped: [rows[0]],
    });
  });

  // 2026-12-07 — shops and hubs found by part of their name (the owner: "Still many weaknesses, fix them as well", W1): each
  // where it is, as on the list it left. Left out, a Zambia colleague would find Malawi's shops and read their history's count.
  it('keeps the shops and hubs found by their name to the reader’s countries', () => {
    const source = countrySourceOf('GET sbg/fleet/counters/find');
    if (!source || !('list' in source)) throw new Error('the find declares no list');
    const interceptor = new StaffCountryInterceptor(new StaffCountryRegistry()) as unknown as { keep(body: unknown, rules: readonly ListRule[], scope: readonly string[]): unknown };
    const found = [
      { did: 'did:glos:shop-lusaka', name: 'Lusaka Corner', kind: 'shop', country: 'ZM', steps: 2, lastAt: '2026-12-06T12:00:00.000Z', waiting: false },
      { did: 'did:glos:hub-blantyre', name: 'Blantyre Sort Hub', kind: 'hub', country: 'MW', steps: 0, waiting: false },
    ];
    expect(interceptor.keep({ items: found }, source.list, ['ZM'])).toEqual({ items: [found[0]] });
    expect(interceptor.keep({ items: found }, source.list, ['KE'])).toEqual({ items: [] });
  });
});
