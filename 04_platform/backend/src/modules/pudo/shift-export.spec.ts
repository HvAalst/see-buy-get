import { readFileSync } from 'fs';
import { join } from 'path';
import { FleetService } from './fleet.service';
import type { Assignment } from './fleet.types';
import { LeftAboardService } from './left-aboard.service';
import { sayWhyFor } from '../../foundation/http/problem.filter';
import { NOTICE_EN, NOTICE_TRANSLATIONS } from './notice-words/catalog';
import { ENDED_BY_WORDS, FLEET_SHIFT_COLUMN_PHRASES, FLEET_SHIFT_COLUMNS, SHIFT_COLUMN_PHRASES, SHIFT_COLUMNS, shiftPeriod } from './shift-export';
import { SHIFT_KEPT_MONTHS, ShiftKeepingService, shiftKeptUntil } from './shift-keeping.service';
import type { Tote } from './pudo.types';

/**
 * 2026-12-18 — A DRIVER'S SHIFTS, DOWNLOADED BY THE DRIVER AND THEIR FLEET OFFICE; SEEBUYGET'S COPY DELETED 12 MONTHS AFTER (the owner:
 * "1 to 4 it is"; shift-export.ts, shift-keeping.service.ts).
 */
const MIN = 60_000;
const H = 60 * MIN;
const DAY = 24 * H;
const OFFICE = 'did:glos:fleet-kilima';
const OTHER = 'did:glos:fleet-other';
const AMOS = 'did:glos:driver-amos';
const BETTY = 'did:glos:driver-betty';
/** The file read back as a spreadsheet reads it (RFC 4180: a quoted cell may hold a comma, a quote doubled). */
function csvRows(csv: string): string[][] {
  return csv.split('\r\n').map((line) => {
    const cells: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < line.length; i += 1) {
      const c = line[i];
      if (quoted && c === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (c === '"') quoted = !quoted;
      else if (c === ',' && !quoted) {
        cells.push(cell);
        cell = '';
      } else cell += c;
    }
    cells.push(cell);
    return cells;
  });
}

function world() {
  const drivers = new Map<string, { did: string; displayName: string; managerDid?: string; badgeId?: string; status: string }>([
    [AMOS, { did: AMOS, displayName: 'Amos', managerDid: OFFICE, badgeId: 'B-AMOS', status: 'ACTIVE' }],
    [BETTY, { did: BETTY, displayName: 'Betty', managerDid: OFFICE, badgeId: 'B-BETTY', status: 'ACTIVE' }],
  ]);
  const vehicles = new Map<string, { vehicleId: string; plate: string; vehicleClass: string; managerDid?: string; status: string }>([
    ['veh_1', { vehicleId: 'veh_1', plate: 'KDA 123X', vehicleClass: 'truck', managerDid: OFFICE, status: 'ACTIVE' }],
    ['veh_2', { vehicleId: 'veh_2', plate: 'KDB 999Y', vehicleClass: 'truck', managerDid: OTHER, status: 'ACTIVE' }],
    // A plate a spreadsheet would read as a formula: it must stay text.
    ['veh_f', { vehicleId: 'veh_f', plate: '=HYPERLINK("x")', vehicleClass: 'truck', managerDid: OFFICE, status: 'ACTIVE' }],
  ]);
  const driverSvc = {
    get: (did: string) => {
      const d = drivers.get(did);
      if (!d) throw new Error('no driver');
      return d;
    },
    find: (did: string) => drivers.get(did),
    byBadge: (badge: string) => [...drivers.values()].find((d) => d.badgeId === badge),
    list: (f: { managerDid?: string } = {}) => [...drivers.values()].filter((d) => !f.managerDid || d.managerDid === f.managerDid),
    canOperate: () => true,
    clearedFor: () => true,
    setAssignedVehicle: () => undefined,
    countryOfWork: () => 'KE',
    countryOfOffice: () => 'KE',
  };
  const vehicleSvc = {
    get: (id: string) => {
      const v = vehicles.get(id);
      if (!v) throw new Error('no vehicle');
      return v;
    },
    vehicleOrNone: (id: string) => vehicles.get(id),
    isUsable: () => true,
    list: (f: { managerDid?: string } = {}) => [...vehicles.values()].filter((v) => !f.managerDid || v.managerDid === f.managerDid),
  };
  const events = { publish: async () => undefined, subscribe: () => undefined };
  const fleet = new FleetService(driverSvc as never, vehicleSvc as never, {} as never, events as never);
  const store = (fleet as unknown as { assignments: Map<string, Assignment> }).assignments;
  const put = (a: Partial<Assignment> & { assignmentId: string; driverDid: string; startedAt: string }): Assignment => {
    const shift = { vehicleId: 'veh_1', status: 'ended', ...a } as Assignment;
    store.set(shift.assignmentId, shift);
    return shift;
  };
  return { fleet, drivers, vehicles, put, store, driverSvc };
}

describe('the shifts as a spreadsheet file', () => {
  const T0 = Date.parse('2026-12-01T06:00:00.000Z');
  const iso = (ms: number) => new Date(ms).toISOString();

  it('the driver’s own: every shift with its breaks, how it ended, the vehicle and why bags stayed aboard — a formula cell made harmless', () => {
    const { fleet, put } = world();
    put({
      assignmentId: 'asg_a',
      driverDid: AMOS,
      fleetDid: OFFICE,
      startedAt: iso(T0),
      endedAt: iso(T0 + 9 * H),
      endedBy: 'driver',
      // One break as planned, one ended early by the driver.
      breaks: [
        { from: iso(T0 + 2 * H), until: iso(T0 + 2 * H + 30 * MIN) },
        { from: iso(T0 + 5 * H), until: iso(T0 + 5 * H + 45 * MIN), endedAt: iso(T0 + 5 * H + 20 * MIN) },
      ],
      leftAboard: { why: 'breakdown', bags: 2 },
    });
    put({ assignmentId: 'asg_b', driverDid: AMOS, fleetDid: OFFICE, vehicleId: 'veh_f', startedAt: iso(T0 + DAY), endedAt: iso(T0 + DAY + 3 * H), endedBy: 'idle', endedIdle: iso(T0 + DAY + 5 * H) });
    put({ assignmentId: 'asg_betty', driverDid: BETTY, fleetDid: OFFICE, startedAt: iso(T0), endedAt: iso(T0 + H), endedBy: 'driver' });
    const rows = csvRows(fleet.shiftsCsvOfDriver(AMOS, T0 + 3 * DAY));
    expect(rows[0]).toEqual([...SHIFT_COLUMNS]);
    expect(rows.slice(1).map((r) => [r[0], r[1]])).toEqual([
      ['Shift', 'asg_a'],
      ['Break', 'asg_a'],
      ['Break', 'asg_a'],
      ['Shift', 'asg_b'],
    ]);
    // Nine hours on shift, fifty minutes of it on breaks (30 + 20 of a planned 45); ended by them; two bags kept aboard for a breakdown.
    expect(rows[1]).toEqual(['Shift', 'asg_a', iso(T0), iso(T0 + 9 * H), 'By the driver', '9', '0.83', 'KDA 123X', '2', 'A breakdown']);
    expect(rows[2]).toEqual(['Break', 'asg_a', iso(T0 + 2 * H), iso(T0 + 2 * H + 30 * MIN), 'As planned', '', '0.5', 'KDA 123X', '', '']);
    expect(rows[3].slice(0, 5)).toEqual(['Break', 'asg_a', iso(T0 + 5 * H), iso(T0 + 5 * H + 20 * MIN), `Ended early by the driver (planned until ${iso(T0 + 5 * H + 45 * MIN)})`]);
    expect(rows[3][6]).toBe('0.33');
    // Ended by SeeBuyGet at the last sign of work; its plate begins with "=": kept as text with an apostrophe before it.
    const csv = fleet.shiftsCsvOfDriver(AMOS, T0 + 3 * DAY);
    expect(csv).toContain(ENDED_BY_WORDS.idle);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csvRows(csv)[4][7]).toBe(`'=HYPERLINK("x")`);
    // Nobody else's shift.
    expect(csv).not.toContain('asg_betty');
  });

  it('every way a shift ends is said, and one ended before it was kept says so', () => {
    const { fleet, put } = world();
    const kinds = Object.keys(ENDED_BY_WORDS) as Array<keyof typeof ENDED_BY_WORDS>;
    kinds.forEach((by, i) => put({ assignmentId: `asg_${by}`, driverDid: AMOS, startedAt: iso(T0 + i * DAY), endedAt: iso(T0 + i * DAY + H), endedBy: by }));
    put({ assignmentId: 'asg_old', driverDid: AMOS, startedAt: iso(T0 - DAY), endedAt: iso(T0 - DAY + H) });
    put({ assignmentId: 'asg_now', driverDid: AMOS, startedAt: iso(T0 + 20 * DAY), status: 'active' });
    const rows = csvRows(fleet.shiftsCsvOfDriver(AMOS, T0 + 20 * DAY + 2 * H)).slice(1);
    const how = (id: string) => rows.find((r) => r[1] === id)?.[4];
    for (const by of kinds) expect([by, how(`asg_${by}`)]).toEqual([by, ENDED_BY_WORDS[by]]);
    expect(how('asg_old')).toBe('Not recorded');
    expect(how('asg_now')).toBe('On shift now');
    expect(rows.find((r) => r[1] === 'asg_now')?.[3]).toBe('');
  });

  it('in the language the app asks in: a Swahili file has Swahili column names and phrases, its times ISO, its columns in one order, a formula cell still harmless', () => {
    const { fleet, put, drivers } = world();
    put({
      assignmentId: 'asg_a',
      driverDid: AMOS,
      fleetDid: OFFICE,
      startedAt: iso(T0),
      endedAt: iso(T0 + 9 * H),
      endedBy: 'driver',
      breaks: [
        { from: iso(T0 + 2 * H), until: iso(T0 + 2 * H + 30 * MIN) },
        { from: iso(T0 + 5 * H), until: iso(T0 + 5 * H + 45 * MIN), endedAt: iso(T0 + 5 * H + 20 * MIN) },
      ],
      leftAboard: { why: 'breakdown', bags: 2 },
    });
    put({ assignmentId: 'asg_b', driverDid: AMOS, fleetDid: OFFICE, vehicleId: 'veh_f', startedAt: iso(T0 + DAY), endedAt: iso(T0 + DAY + 3 * H), endedBy: 'idle' });
    const sw = sayWhyFor({ headers: { 'x-sbg-lang': 'sw' } });
    const csv = fleet.shiftsCsvOfDriver(AMOS, T0 + 3 * DAY, sw);
    const rows = csvRows(csv);
    expect(rows[0]).toEqual(['Mstari', 'Zamu', 'Kuanzia', 'Hadi', 'Jinsi ilivyoisha', 'Saa za zamu', 'Saa za mapumziko', 'Gari', 'Mifuko iliyobaki garini', 'Kwa nini mifuko ilibaki garini']);
    expect(rows[1]).toEqual(['Zamu', 'asg_a', iso(T0), iso(T0 + 9 * H), 'Na dereva', '9', '0.83', 'KDA 123X', '2', 'Gari kuharibika']);
    expect(rows[2]).toEqual(['Mapumziko', 'asg_a', iso(T0 + 2 * H), iso(T0 + 2 * H + 30 * MIN), 'Kama ilivyopangwa', '', '0.5', 'KDA 123X', '', '']);
    expect(rows[3][4]).toBe(`Ilimalizwa mapema na dereva (ilipangwa hadi ${iso(T0 + 5 * H + 45 * MIN)})`);
    expect(rows[4][4]).toBe('Na SeeBuyGet, kwenye dalili ya mwisho ya kazi');
    // A plate a spreadsheet would read as a formula stays text, in Swahili as in English.
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(rows[4][7]).toBe(`'=HYPERLINK("x")`);
    // The office's file in Swahili: the driver's name third, a name that would be a formula made harmless.
    drivers.get(AMOS)!.displayName = '+Amos';
    const office = csvRows(fleet.shiftsCsvOfFleet(OFFICE, '2026-11-25', '2026-12-05', T0 + 3 * DAY, sw));
    expect(office[0][2]).toBe('Dereva');
    expect(office[1].slice(0, 3)).toEqual(['Zamu', 'asg_a', `'+Amos`]);
    // Asked in no language: English, word for word.
    expect(csvRows(fleet.shiftsCsvOfDriver(AMOS, T0 + 3 * DAY))[0]).toEqual([...SHIFT_COLUMNS]);
  });

  it('every language has every column, in the one order, none left in English', () => {
    for (const lang of ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const) {
      const say = sayWhyFor({ headers: { 'x-sbg-lang': lang } });
      for (const [phrases, english] of [
        [SHIFT_COLUMN_PHRASES, SHIFT_COLUMNS],
        [FLEET_SHIFT_COLUMN_PHRASES, FLEET_SHIFT_COLUMNS],
      ] as const) {
        const { fleet } = world();
        const header = csvRows(phrases === SHIFT_COLUMN_PHRASES ? fleet.shiftsCsvOfDriver(AMOS, Date.now(), say) : fleet.shiftsCsvOfFleet(OFFICE, undefined, undefined, Date.now(), say))[0];
        expect(header).toEqual(phrases.map((k) => NOTICE_TRANSLATIONS[lang][k]));
        header.forEach((cell, i) => expect([lang, cell]).not.toEqual([lang, english[i]]));
      }
      for (const key of Object.keys(NOTICE_EN).filter((k) => k.startsWith('shiftFile.')) as Array<keyof typeof NOTICE_EN>) {
        expect([lang, key, NOTICE_TRANSLATIONS[lang][key]]).not.toEqual([lang, key, NOTICE_EN[key]]);
      }
    }
  });

  it('the office’s: its drivers’ shifts driven for it, with their names, for the days it picked — never a shift with another office', () => {
    const { fleet, put, drivers } = world();
    put({ assignmentId: 'asg_1', driverDid: AMOS, fleetDid: OFFICE, startedAt: iso(T0), endedAt: iso(T0 + H), endedBy: 'driver' });
    put({ assignmentId: 'asg_2', driverDid: BETTY, fleetDid: OFFICE, startedAt: iso(T0 + DAY), endedAt: iso(T0 + DAY + H), endedBy: 'office' });
    // Amos drove for another office before: on its vehicle, with it kept on the shift, and on one before that was kept.
    put({ assignmentId: 'asg_with_other', driverDid: AMOS, fleetDid: OTHER, vehicleId: 'veh_2', startedAt: iso(T0 - 5 * DAY), endedAt: iso(T0 - 5 * DAY + H) });
    put({ assignmentId: 'asg_old_other', driverDid: AMOS, vehicleId: 'veh_2', startedAt: iso(T0 - 6 * DAY), endedAt: iso(T0 - 6 * DAY + H) });
    // One before the fleet was kept on shifts, on the office's own vehicle: the office's.
    put({ assignmentId: 'asg_old_own', driverDid: AMOS, vehicleId: 'veh_1', startedAt: iso(T0 - DAY), endedAt: iso(T0 - DAY + H) });
    // A vehicle since sold to the other office: a shift driven on it for this one stays this one's.
    put({ assignmentId: 'asg_sold_on', driverDid: AMOS, fleetDid: OFFICE, vehicleId: 'veh_2', startedAt: iso(T0 + 2 * DAY), endedAt: iso(T0 + 2 * DAY + H) });
    // Betty has since left for the other office: her shifts driven for this one stay this one's.
    drivers.get(BETTY)!.managerDid = OTHER;
    const rows = csvRows(fleet.shiftsCsvOfFleet(OFFICE, '2026-11-25', '2026-12-05', T0 + 3 * DAY));
    expect(rows[0]).toEqual([...FLEET_SHIFT_COLUMNS]);
    expect(rows.slice(1).map((r) => [r[1], r[2]])).toEqual([
      ['asg_old_own', 'Amos'],
      ['asg_1', 'Amos'],
      ['asg_2', 'Betty'],
      ['asg_sold_on', 'Amos'],
    ]);
    // The other office reads its own, and not these.
    const theirs = fleet.shiftsCsvOfFleet(OTHER, '2026-11-01', '2026-12-31', T0);
    expect(theirs).toContain('asg_with_other');
    expect(theirs).toContain('asg_old_other');
    expect(theirs).not.toContain('asg_1');
    expect(theirs).not.toContain('asg_sold_on');
    // The days: only shifts that started within them.
    expect(fleet.shiftsCsvOfFleet(OFFICE, '2026-12-02', '2026-12-02', T0)).not.toContain('asg_1');
  });

  it('the last month where the office picked no days; wrong days refused in words before anything is read', () => {
    const now = Date.parse('2026-12-18T09:00:00.000Z');
    expect(shiftPeriod(undefined, undefined, now)).toEqual({ from: '2026-11-18', to: '2026-12-18' });
    expect(shiftPeriod('2026-12-10', '2026-12-01', now)).toBeUndefined();
    const { fleet } = world();
    expect(() => fleet.shiftsCsvOfFleet(OFFICE, '18-12-2026', undefined, now)).toThrow('A day is YYYY-MM-DD');
    expect(() => fleet.shiftsCsvOfFleet(OFFICE, '2026-12-10', '2026-12-01', now)).toThrow('The last day comes on or after the first');
  });

  it('how it ended is kept by the door that ended it: the driver, a lapsed paper, the office, staff', () => {
    const { fleet } = world();
    fleet.couple(AMOS, 'veh_1');
    expect(fleet.activeForDriver(AMOS)?.fleetDid).toBe(OFFICE);
    expect(fleet.endSession(AMOS, undefined, 'papers').endedBy).toBe('papers');
    const src = readFileSync(join(__dirname, 'pudo.controller.ts'), 'utf8');
    expect(src).toContain("const shift = this.fleet.endSession(did, staffEnds ? undefined : dto?.observedAt, staffEnds ? 'staff' : 'driver');");
    expect(src).toContain("const shift = this.fleet.endSession(did, undefined, 'staffStop');");
    expect(src).toContain("return this.fleet.uncouple(did, undefined, undefined, actor?.role === 'operator' ? 'staff' : actor?.did === did ? 'driver' : 'office');");
    expect(readFileSync(join(__dirname, 'papers-watch.service.ts'), 'utf8')).toContain("this.fleet.endSession(driverDid, undefined, 'papers');");
    expect(readFileSync(join(__dirname, 'fleet-move.service.ts'), 'utf8').match(/'leftFleet'\)/g)).toHaveLength(2);
  });
});

describe('our copy deleted 12 months after a shift ended, unless something about it is open', () => {
  const NOW = Date.parse('2027-12-18T02:00:00.000Z');
  const iso = (ms: number) => new Date(ms).toISOString();
  const endedAgo = (ms: number) => ({ startedAt: iso(NOW - ms - 8 * H), endedAt: iso(NOW - ms) });
  const YEAR_MS = NOW - Date.UTC(2026, 11, 18, 2);

  function keeping(over: { parcels?: unknown[]; claims?: unknown[]; inHands?: string[]; aboard?: string[] } = {}) {
    const w = world();
    const forgotten: string[] = [];
    const parcels = { list: () => over.parcels ?? [], inHandsOf: (ids: string[]) => ids.some((id) => (over.inHands ?? []).includes(id)) };
    const dispatch = { openFreightClaims: () => over.claims ?? [], claimsFor: () => [] };
    const leftAboard = { stillAboardOn: (id: string) => (over.aboard ?? []).includes(id), forgetShift: (id: string) => forgotten.push(id) };
    const keep = new ShiftKeepingService(w.fleet, w.driverSvc as never, parcels as never, dispatch as never, leftAboard as never);
    return { ...w, keep, forgotten };
  }

  it('twelve months, by the calendar, as one named figure', () => {
    expect(SHIFT_KEPT_MONTHS).toBe(12);
    expect(iso(shiftKeptUntil('2026-12-18T02:00:00.000Z'))).toBe('2027-12-18T02:00:00.000Z');
    expect(shiftKeptUntil('2026-12-18T02:00:00.000Z') - Date.parse('2026-12-18T02:00:00.000Z')).toBe(YEAR_MS);
  });

  it('deleted at 12 months and a day, kept at 12 months less a day — with what was kept beside it; a running shift never', () => {
    const { keep, fleet, put, store, forgotten } = keeping();
    put({ assignmentId: 'asg_gone', driverDid: AMOS, ...endedAgo(YEAR_MS + DAY) });
    put({ assignmentId: 'asg_kept', driverDid: AMOS, ...endedAgo(YEAR_MS - DAY) });
    put({ assignmentId: 'asg_run', driverDid: BETTY, startedAt: iso(NOW - 400 * DAY), status: 'active' });
    const told = (fleet as unknown as { hoursTold: Map<string, unknown> }).hoursTold;
    told.set('asg_gone', { over: iso(NOW - 400 * DAY) });
    expect(keep.sweep(NOW)).toEqual({ deleted: ['asg_gone'], kept: [] });
    expect(store.has('asg_gone')).toBe(false);
    expect(told.has('asg_gone')).toBe(false);
    expect(forgotten).toEqual(['asg_gone']);
    expect(store.has('asg_kept')).toBe(true);
    expect(store.has('asg_run')).toBe(true);
    // A day later the second goes too.
    expect(keep.sweep(NOW + 2 * DAY).deleted).toEqual(['asg_kept']);
  });

  it('kept while a damage report about what its driver carried then is open, and deleted on the next pass once it is decided', () => {
    const shift = endedAgo(YEAR_MS + 10 * DAY);
    const parcel = {
      parcelId: 'P-1',
      status: 'Disputed',
      dispute: { state: 'open', raisedAt: iso(NOW - 300 * DAY) },
      // Scanned onto the driver by their pass during the shift.
      custody: [{ holderId: 'B-AMOS', holderKind: 'driver', from: iso(Date.parse(shift.startedAt) + H), to: iso(Date.parse(shift.startedAt) + 3 * H) }],
    };
    const { keep, put, store } = keeping({ parcels: [parcel] });
    put({ assignmentId: 'asg_held', driverDid: AMOS, ...shift });
    // Another of the driver's shifts, the day before: nothing of it is in question.
    put({ assignmentId: 'asg_free', driverDid: AMOS, ...endedAgo(YEAR_MS + 11 * DAY) });
    expect(keep.sweep(NOW)).toEqual({ deleted: ['asg_free'], kept: ['asg_held'] });
    parcel.dispute.state = 'resolved';
    expect(keep.sweep(NOW + DAY)).toEqual({ deleted: ['asg_held'], kept: [] });
    expect(store.size).toBe(0);
  });

  it('kept while a load it carried has its claim open, a parcel lost then is not found, or a bag kept aboard as it ended is aboard still', () => {
    const shift = endedAgo(YEAR_MS + 10 * DAY);
    const during = iso(Date.parse(shift.startedAt) + H);
    const lost = { parcelId: 'P-2', status: 'Lost', lost: { declaredAt: iso(NOW - 30 * DAY) }, custody: [{ holderId: BETTY, holderKind: 'driver', from: during }] };
    const { keep, put } = keeping({ parcels: [lost], claims: [{ claimedBy: AMOS, claimedAt: during, deliveredAt: shift.endedAt }], aboard: ['asg_c'] });
    put({ assignmentId: 'asg_a', driverDid: AMOS, ...shift });
    put({ assignmentId: 'asg_b', driverDid: BETTY, ...shift });
    put({ assignmentId: 'asg_c', driverDid: 'did:glos:driver-carol', ...shift });
    expect(keep.sweep(NOW).kept.sort()).toEqual(['asg_a', 'asg_b', 'asg_c']);
  });

  it('the driver’s last shift kept while anything is in their hands; their older ones go', () => {
    const { keep, put } = keeping({ inHands: [AMOS] });
    put({ assignmentId: 'asg_older', driverDid: AMOS, ...endedAgo(YEAR_MS + 20 * DAY) });
    put({ assignmentId: 'asg_last', driverDid: AMOS, ...endedAgo(YEAR_MS + 2 * DAY) });
    expect(keep.sweep(NOW)).toEqual({ deleted: ['asg_older'], kept: ['asg_last'] });
  });

  it('the rest after a working day and the fleet office’s overview read on with old shifts gone', () => {
    const { keep, fleet, put } = keeping();
    put({ assignmentId: 'asg_old', driverDid: AMOS, ...endedAgo(YEAR_MS + DAY) });
    put({ assignmentId: 'asg_yday', driverDid: AMOS, startedAt: iso(NOW - 14 * H), endedAt: iso(NOW - 4 * H) });
    put({ assignmentId: 'asg_today', driverDid: BETTY, startedAt: iso(NOW - H), status: 'active' });
    keep.sweep(NOW);
    expect(fleet.restHoursSince(AMOS, NOW)).toBe(4);
    const o = fleet.overview(OFFICE, NOW);
    expect(o.sessions.active).toBe(1);
    expect(o.sessions.todayHours).toBe(1);
  });

  it('once a night, from one o’clock UTC', () => {
    const { keep, put, store } = keeping();
    put({ assignmentId: 'asg_gone', driverDid: AMOS, ...endedAgo(YEAR_MS + DAY) });
    const night = Date.parse('2027-12-18T00:30:00.000Z');
    expect(keep.nightly(night)).toBe(0);
    expect(store.has('asg_gone')).toBe(true);
    expect(keep.nightly(night + H)).toBe(1);
    put({ assignmentId: 'asg_gone_2', driverDid: AMOS, ...endedAgo(YEAR_MS + DAY) });
    expect(keep.nightly(night + 2 * H)).toBe(0);
    expect(keep.nightly(night + DAY + H)).toBe(1);
  });

  it('never money: the sweep reads no earnings, payouts or books, and deletes only what is kept by the shift', () => {
    const src = readFileSync(join(__dirname, 'shift-keeping.service.ts'), 'utf8');
    const imports = src.split('\n').filter((l) => l.startsWith('import'));
    expect(imports.join('\n')).not.toMatch(/books|payout|wallet|ledger|earning/i);
    const fleetSrc = readFileSync(join(__dirname, 'fleet.service.ts'), 'utf8');
    const forget = fleetSrc.slice(fleetSrc.indexOf('  forgetShift(assignmentId: string): boolean {'), fleetSrc.indexOf('  /** Every shift started in a vehicle'));
    expect(forget.match(/this\.\w+\.delete\(assignmentId\)/g)).toEqual([
      'this.assignments.delete(assignmentId)',
      'this.hoursTold.delete(assignmentId)',
      'this.handoverCodes.delete(assignmentId)',
      'this.replacedCodes.delete(assignmentId)',
      'this.wrongCodes.delete(assignmentId)',
      'this.passSecrets.delete(assignmentId)',
    ]);
  });
});

describe('bags kept aboard, on the shift and when it goes', () => {
  const DRIVER = 'did:glos:driver-amos';
  const ENDED = '2026-12-17T16:00:00.000Z';
  const bag = (over: Partial<Tote> = {}): Tote =>
    ({ toteId: `tote_${over.code ?? 'BAG-A1'}`, code: 'BAG-A1', status: 'in_transit', carriedBy: DRIVER, locationId: 'bus:B-1', destinationNodeId: 'mdp_x', parcels: ['P-1'], unitsUsed: 1, weightKg: 1, ...over }) as Tote;

  it('why and how many on the shift itself; the bag still aboard holds it; once moved on its record goes with the shift', () => {
    let bags = [bag(), bag({ code: 'BAG-B2' })];
    const noted: unknown[] = [];
    const service = new LeftAboardService(
      { heldBy: () => bags, byIdMaybe: (id: string) => bags.find((t) => t.toteId === id) } as never,
      { noteLeftAboard: () => 1, get: (id: string) => ({ parcelId: id }) } as never,
      { get: () => ({ endedAt: ENDED }), noteLeftAboard: (id: string, left: unknown) => noted.push([id, left]) } as never,
      { find: () => ({ did: DRIVER, displayName: 'Amos' }), byBadge: () => undefined } as never,
      { find: () => undefined, countryOf: () => 'KE' } as never,
      { find: () => undefined, countryOf: () => 'KE', registerLeftAboard: () => undefined } as never,
    );
    service.record(DRIVER, { assignmentId: 'asg_1', endedAt: ENDED }, { why: 'other', words: 'Flat tyre, no spare' });
    // Why and how many — never the driver's own words, which staff alone read.
    expect(noted).toEqual([['asg_1', { why: 'other', bags: 2 }]]);
    expect(service.stillAboardOn('asg_1')).toBe(true);
    // One bag handed on: the other holds the shift still.
    bags = [bags[1]];
    expect(service.stillAboardOn('asg_1')).toBe(true);
    service.forgetShift('asg_1');
    const kept = (service as unknown as { kept: Map<string, unknown> }).kept;
    expect([...kept.keys()]).toEqual(['tote_BAG-B2']);
    bags = [];
    expect(service.stillAboardOn('asg_1')).toBe(false);
    service.forgetShift('asg_1');
    expect(kept.size).toBe(0);
    expect(service.patternOf(DRIVER, Date.parse(ENDED)).shifts).toBe(0);
  });
});
