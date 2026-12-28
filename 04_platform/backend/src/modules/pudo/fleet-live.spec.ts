import 'reflect-metadata';
import { GlosError } from '../../foundation/http/glos-error';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import { FleetLiveController } from './fleet-live.controller';
import { FleetLiveService, LOOKING_MS } from './fleet-live.service';
import { FleetService } from './fleet.service';
import type { Assignment } from './fleet.types';
import { placeShown, shiftFor, takenWhen, TRACKER_LEADS_MS, tripLinkOf } from './live-place';
import { TelemetryService } from './telemetry.service';

/*
 * 2026-12-26 — A FLEET'S LIVE MAP (the owner: "a screen where the vehicle/driver is at realtime when they have connections"): the newest
 * place of each vehicle on a shift, for its own office alone; why one is quiet; the trip a driver shares from Google Maps.
 */
const NOW = Date.parse('2026-12-26T09:00:00.000Z');
const ago = (s: number) => new Date(NOW - s * 1000).toISOString();
const THIKA = { lat: -1.0333, lng: 37.0693 };
const RUIRU = { lat: -1.1466, lng: 36.9634 };
const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
  } catch (e) {
    return (e as GlosError).code ?? (e as Error).message;
  }
  return undefined;
};
let n = 0;

/** Two fleets and a courier for themselves, each with a driver on a shift. */
function world() {
  const tag = `${(n += 1)}-${Math.random()}`;
  const [one, two] = [`did:fleet:one:${tag}`, `did:fleet:two:${tag}`];
  const people: Record<string, { managerDid?: string; displayName: string; jurisdiction?: string }> = {
    [`did:amos:${tag}`]: { managerDid: one, displayName: 'Amos' },
    [`did:njeri:${tag}`]: { managerDid: one, displayName: 'Njeri' },
    [`did:other:${tag}`]: { managerDid: two, displayName: 'Baraka' },
    [`did:self:${tag}`]: { displayName: 'Wairimu' },
  };
  const [amos, njeri, other, self] = Object.keys(people);
  const plates: Record<string, string> = { [amos]: 'KDB 200B', [njeri]: 'KDA 100A', [other]: 'KDC 300C', [self]: 'KDD 400D' };
  const vehicleOf = (did: string) => `veh:${did}`;
  const drivers = {
    get: (did: string) => {
      if (!people[did]) throw new Error('no such driver');
      return people[did];
    },
    list: () => Object.entries(people).map(([did, p]) => ({ did, status: 'ACTIVE', ...p })),
    countryOfOffice: () => 'KE',
    countryOfWork: () => 'KE',
    setAssignedVehicle: () => undefined,
  };
  const vehicles = { get: (id: string) => ({ vehicleId: id, plate: plates[id.slice(4)], vehicleClass: 'van' }), list: ({ managerDid }: { managerDid?: string }) => Object.keys(people).filter((d) => people[d].managerDid === managerDid).map((d) => ({ vehicleId: vehicleOf(d), plate: plates[d], vehicleClass: 'van', status: 'ACTIVE' })) };
  const moved: string[] = [];
  const events = { publish: async (_t: string, p: { driverDid: string; location?: unknown }) => void (p.location ? moved.push(p.driverDid) : undefined), subscribe: () => undefined };
  const fleet = new FleetService(drivers as never, vehicles as never, {} as never, events as never);
  const shifts = (fleet as unknown as { assignments: { set: (k: string, a: Assignment) => void } }).assignments;
  for (const did of Object.keys(people)) shifts.set(`as:${did}`, { assignmentId: `as:${did}`, driverDid: did, vehicleId: vehicleOf(did), status: 'active', startedAt: ago(3600) } as Assignment);
  const told: string[] = [];
  const live = new FleetLiveService(fleet, drivers as never, vehicles as never, { toFleet: (did: string) => told.push(did) } as never);
  const row = (did: string, now = NOW) => live.mapOf(people[did].managerDid!, now).vehicles.find((v) => v.driverDid === did)!;
  return { one, two, amos, njeri, other, self, fleet, live, told, moved, row };
}

afterEach(() => useCountryRuleBook(undefined));

describe('what an office reads', () => {
  it('its own drivers on a shift, each where the phone last was, with the speed and the way it goes — and no other fleet’s', () => {
    const w = world();
    w.fleet.reportLocation(w.amos, { ...THIKA, extra: 1 } as never, { speedKmh: 61.6, heading: 95.2, accuracyM: 7.9, at: ago(12) }, NOW);
    const map = w.live.mapOf(w.one, NOW);
    expect(map.now).toBe('2026-12-26T09:00:00.000Z');
    expect(map.vehicles.map((v) => [v.plate, v.driverName])).toEqual([['KDA 100A', 'Njeri'], ['KDB 200B', 'Amos']]);
    expect(map.vehicles[1]).toMatchObject({ location: THIKA, at: ago(12), from: 'app', speedKmh: 62, heading: 95, accuracyM: 8, app: { state: 'open', at: ago(0) } });
    // Never heard on this shift: a row, and no place made up for it.
    expect(map.vehicles[0].location).toBeUndefined();
    expect(map.vehicles[0].at).toBeUndefined();
  });

  it('a shift ended is off it at once, and what was said on it goes with it', () => {
    const w = world();
    w.fleet.reportLocation(w.amos, THIKA, {}, NOW);
    w.live.shareTrip(w.amos, 'https://maps.app.goo.gl/AbC123', NOW);
    w.live.trackerSaw(w.amos, RUIRU, {}, NOW);
    const ended = w.fleet.uncouple(w.amos);
    expect(w.live.mapOf(w.one, NOW).vehicles.map((v) => v.driverDid)).toEqual([w.njeri]);
    // 2026-12-28 — the last place too: it is often their home, and the shift is kept a year.
    expect([ended.tripLink, ended.tracker, ended.app, ended.lastFix, ended.location]).toEqual([undefined, undefined, undefined, undefined, undefined]);
  });

  it('is told each time a vehicle moves or goes quiet, and nobody else is', () => {
    const w = world();
    w.live.appSays(w.amos, 'away', NOW);
    w.live.trackerSaw(w.amos, RUIRU, {}, NOW);
    w.live.shareTrip(w.amos, 'https://maps.app.goo.gl/AbC123', NOW);
    expect(new Set(w.told)).toEqual(new Set([w.one]));
    expect(w.told).toHaveLength(3);
  });
});

describe('a reading', () => {
  it('that comes late never takes the vehicle back, and one from a clock running ahead is now', () => {
    const w = world();
    w.fleet.reportLocation(w.amos, THIKA, { at: ago(5), speedKmh: 40 }, NOW);
    w.fleet.reportLocation(w.amos, RUIRU, { at: ago(300), speedKmh: 90 }, NOW);
    expect(w.row(w.amos)).toMatchObject({ location: THIKA, at: ago(5), speedKmh: 40 });
    expect(w.moved).toHaveLength(1);
    // The speed of one reading is never left standing beside the next.
    w.fleet.reportLocation(w.amos, RUIRU, { at: new Date(NOW + 3_600_000).toISOString() }, NOW);
    expect(w.row(w.amos)).toMatchObject({ location: RUIRU, at: ago(0) });
    expect(w.row(w.amos).speedKmh).toBeUndefined();
    expect([takenWhen(undefined, NOW), takenWhen('yesterday', NOW)]).toEqual([ago(0), ago(0)]);
  });

  it('says why a vehicle is quiet: the app put away, or refused the phone’s location; a new place says it is open again', () => {
    const w = world();
    w.live.appSays(w.amos, 'no_location', NOW - 5000);
    expect(w.row(w.amos).app).toEqual({ state: 'no_location', at: ago(5) });
    w.live.appSays(w.amos, 'away', NOW - 2000);
    expect(w.row(w.amos).app).toEqual({ state: 'away', at: ago(2) });
    w.fleet.reportLocation(w.amos, THIKA, {}, NOW);
    expect(w.row(w.amos).app).toEqual({ state: 'open', at: ago(0) });
  });
});

describe('the vehicle’s own GPS tracker', () => {
  it('leads while it is heard, and the phone again once it is silent; the driver’s own place is left as the phone gave it', () => {
    const w = world();
    w.fleet.reportLocation(w.amos, THIKA, { at: ago(1) }, NOW);
    expect(w.live.trackerSaw(w.amos, RUIRU, { at: ago(60), speedKmh: 80 }, NOW)).toBe(true);
    expect(w.row(w.amos)).toMatchObject({ location: RUIRU, from: 'tracker', speedKmh: 80 });
    // What counts their rest and finds loads near them reads the phone, not a tracker that runs all night.
    expect(w.fleet.activeForDriver(w.amos)).toMatchObject({ location: THIKA, lastLocatedAt: ago(1) });
    expect(w.moved).toHaveLength(1);
    const later = NOW + TRACKER_LEADS_MS;
    expect(w.row(w.amos, later)).toMatchObject({ location: THIKA, from: 'app' });
    expect(placeShown({ location: THIKA, lastLocatedAt: ago(900), tracker: { location: RUIRU, at: ago(600) } } as never, NOW)).toMatchObject({ from: 'tracker' });
    // An older one, or one from before the shift, is not where it is now.
    expect(w.live.trackerSaw(w.amos, THIKA, { at: ago(90) }, NOW)).toBe(false);
    expect(w.live.trackerSaw(w.njeri, THIKA, { at: ago(7200) }, NOW)).toBe(false);
  });

  it('comes in at the fleet’s own door, by plate, whether or not the run is watched for Romania: the newest of what it sends', () => {
    const w = world();
    const dispatch = { loadsOnVehicle: () => [], bagsWith: () => [] };
    const vehicles = { list: () => [{ vehicleId: `veh:${w.amos}`, plate: 'KDB 200B', managerDid: w.one }] };
    const watch = new TelemetryService(dispatch as never, w.fleet, vehicles as never, { publish: async () => undefined } as never, undefined, w.live);
    const sent = watch.pushPings(w.one, { plate: 'kdb200b', pings: [{ ...RUIRU, recordedAt: ago(10), speedKmh: 55, heading: 180 }, { ...THIKA, recordedAt: ago(40) }] }, NOW);
    expect(sent).toEqual({ kept: 0, onMap: true });
    expect(w.row(w.amos)).toMatchObject({ location: RUIRU, at: ago(10), from: 'tracker', speedKmh: 55, heading: 180 });
  });
});

describe('an office looking', () => {
  it('has its own drivers’ phones report faster, for as long as it looks', () => {
    const w = world();
    expect(w.live.lookedAt(w.amos, NOW)).toBe(false);
    w.live.mapOf(w.one, NOW);
    expect([w.live.lookedAt(w.amos, NOW + LOOKING_MS), w.live.lookedAt(w.other, NOW), w.live.lookedAt(w.self, NOW)]).toEqual([true, false, false]);
    expect(w.live.lookedAt(w.amos, NOW + LOOKING_MS + 1)).toBe(false);
  });

  it('is its own office: another fleet’s, staff and a driver are refused', () => {
    const w = world();
    const door = new FleetLiveController(w.live);
    const as = (role: string, did: string) => ({ active: true, role, did, tenant: did }) as never;
    expect(door.read(w.one, as('fleet_manager', w.one)).vehicles).toHaveLength(2);
    expect(codeOf(() => door.read(w.one, as('fleet_manager', w.two)))).toBe('FORBIDDEN');
    expect(codeOf(() => door.read(w.one, as('operator', w.one)))).toBe('FORBIDDEN');
    expect(codeOf(() => door.read(w.one, as('driver', w.one)))).toBe('FORBIDDEN');
  });

  it('is shown nothing where its country says so — and no phone there reports faster, and no trip is shared', () => {
    const w = world();
    w.fleet.reportLocation(w.amos, THIKA, {}, NOW);
    useCountryRuleBook(ruleBookOf({ KE: { live_map: { on: false } } }));
    expect(w.live.mapOf(w.one, NOW)).toEqual({ now: ago(0), off: true, vehicles: [] });
    expect(w.live.lookedAt(w.amos, NOW)).toBe(false);
    expect(w.live.trackerSaw(w.amos, RUIRU, {}, NOW)).toBe(false);
    expect(codeOf(() => w.live.shareTrip(w.amos, 'https://maps.app.goo.gl/AbC123', NOW))).toBe('INVALID_STATE');
  });
});

describe('a shift, as somebody else reads it', () => {
  const place = { location: THIKA, lastLocatedAt: ago(5), lastFix: { speedKmh: 40 } };
  const shared = { app: { state: 'open', at: ago(5) }, tracker: { location: RUIRU, at: ago(9) }, tripLink: { url: 'https://maps.app.goo.gl/AbC123', at: ago(60) } };
  const shift = { assignmentId: 'a', driverDid: 'd', ...place, ...shared };

  it('whole to the driver and their office; to our staff without what the driver shared with their office; with no place where the country says so', () => {
    expect(shiftFor(shift, 'all')).toEqual(shift);
    expect(shiftFor(shift, 'staff')).toEqual({ assignmentId: 'a', driverDid: 'd', ...place });
    expect(shiftFor(shift, 'hidden')).toEqual({ assignmentId: 'a', driverDid: 'd' });
    // Taken out of what is answered, never out of the record.
    expect(shift.tripLink.url).toBe('https://maps.app.goo.gl/AbC123');
  });
});

describe('a trip shared from Google Maps', () => {
  it('is the driver’s to give and to take back, for this shift, and their office reads the link', () => {
    const w = world();
    const door = new FleetLiveController(w.live);
    const as = (role: string, did: string) => ({ active: true, role, did, tenant: w.one }) as never;
    expect(door.share(w.amos, { url: ' https://maps.app.goo.gl/AbC123?g_st=ac ' }, as('driver', w.amos)).trip?.url).toBe('https://maps.app.goo.gl/AbC123?g_st=ac');
    expect(w.row(w.amos).trip).toMatchObject({ url: 'https://maps.app.goo.gl/AbC123?g_st=ac' });
    expect(codeOf(() => door.share(w.amos, { url: 'https://maps.app.goo.gl/AbC123' }, as('driver', w.njeri)))).toBe('FORBIDDEN');
    expect(codeOf(() => door.share(w.amos, {}, as('operator', w.amos)))).toBe('FORBIDDEN');
    expect(door.share(w.amos, {}, as('driver', w.amos))).toEqual({});
    expect(w.row(w.amos).trip).toBeUndefined();
  });

  it('is a map link of Google’s over https and nothing else; with no office, or no shift, there is nobody to share it with', () => {
    const w = world();
    expect(tripLinkOf('https://www.google.co.ke/maps/dir/?api=1')).toBe('https://www.google.co.ke/maps/dir/?api=1');
    expect(tripLinkOf('https://goo.gl/maps/xyz')).toBe('https://goo.gl/maps/xyz');
    for (const bad of ['http://maps.app.goo.gl/AbC', 'https://maps.app.goo.gl.evil.example/AbC', 'https://user:x@maps.app.goo.gl/AbC', 'https://goo.gl/abc', 'javascript:alert(1)', 'maps.app.goo.gl/AbC', `https://maps.app.goo.gl/${'a'.repeat(600)}`]) expect(tripLinkOf(bad)).toBeUndefined();
    expect(codeOf(() => w.live.shareTrip(w.amos, 'https://example.com/trip', NOW))).toBe('VALIDATION_FAILED');
    expect(codeOf(() => w.live.shareTrip(w.self, 'https://maps.app.goo.gl/AbC123', NOW))).toBe('INVALID_STATE');
    w.fleet.uncouple(w.amos);
    expect(codeOf(() => w.live.shareTrip(w.amos, 'https://maps.app.goo.gl/AbC123', NOW))).toBe('NOT_COUPLED');
  });
});
