import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import { WORK_KINDS } from './work-days.types';
import { actsOfLoad, actsOfParcel, busyOf, clockReader, daysBetween, mergedMonth, numbersOf, numbersPeriod, periodBefore, recapYear, rollWork, sameMonth, standingsOf, workDayOfLoad, workDaysOfParcel, workFrom, workKey, type WorkMonth } from './work-days';
import { clockAt } from './fleet-clock';
import { keptSince, monthBack, WorkDaysService } from './work-days.service';
import type { AgentService } from './agent.service';
import type { DispatchService } from './dispatch.service';
import type { Freight } from './dispatch.types';
import type { DriverService } from './driver.service';
import type { FleetManagerService } from './fleet-manager.service';
import type { ParcelService } from './parcel.service';
import type { CustodyKind, Parcel } from './pudo.types';

/*
 * 2026-12-27 — EACH ONE'S OWN WORK, COUNTED (analytics.html, slice 1): what the chain of custody and a delivered load show, on time against
 * a promise made before the work began, on the party's own clock, worked out again without ever adding twice, and read by its owner alone.
 */

const DRIVER = 'did:driver:amos';
const A = 'did:shop:a';
const B = 'did:shop:b';
type Leg = [CustodyKind, string, string, string?];
const parcel = (legs: Leg[], over: Partial<Parcel> = {}): Parcel =>
  ({ parcelId: 'P', destAgentDid: B, acceptedAt: legs[0]?.[2], custody: legs.map(([holderKind, holderId, from, to]) => ({ holderKind, holderId, from, ...(to ? { to } : {}) })), scans: [], ...over }) as unknown as Parcel;
const promise = (pickupReadyAt: string) => ({ plan: { hops: [], mdpRouted: false, pickupReadyAt, plannedAt: '' } }) as Partial<Parcel>;
const THROUGH: Leg[] = [
  ['sender', 's', '2026-12-01T06:00:00.000Z', '2026-12-01T07:00:00.000Z'],
  ['shop', A, '2026-12-01T07:00:00.000Z', '2026-12-01T09:00:00.000Z'],
  ['driver', DRIVER, '2026-12-01T09:00:00.000Z', '2026-12-01T11:00:00.000Z'],
  ['shop', B, '2026-12-01T11:00:00.000Z', '2026-12-02T11:00:00.000Z'],
  ['receiver', 'r', '2026-12-02T11:00:00.000Z', '2026-12-02T11:00:00.000Z'],
];
const load = (over: Partial<Freight> = {}): Freight => ({ freightId: 'F', status: 'delivered', deliveredAt: '2026-12-01T12:00:00.000Z', carriage: { driverDid: DRIVER }, ...over }) as unknown as Freight;
const only = (p: Parcel, id: string) => actsOfParcel(p).filter((a) => a.id === id).map((a) => a.add);

describe('what a parcel’s hand-overs show', () => {
  it('a driver handed it on; the first shop took it in, the last received it and handed it out after a day on its shelf', () => {
    const p = parcel(THROUGH, promise('2026-12-01T12:00:00.000Z'));
    expect(only(p, DRIVER)).toEqual([{ parcels: 1, timed: 1, onTime: 1 }]);
    expect(only(p, A)).toEqual([{ takenIn: 1 }]);
    expect(only(p, B)).toEqual([{ arrived: 1 }, { handedOut: 1, waitedMin: 1440 }]);
  });

  it('late against the time promised when it was taken in is counted late', () => {
    expect(only(parcel(THROUGH, promise('2026-12-01T10:00:00.000Z')), DRIVER)).toEqual([{ parcels: 1, timed: 1 }]);
  });

  it('a driver given a parcel that was late already is not measured on it', () => {
    expect(only(parcel(THROUGH, promise('2026-12-01T08:59:00.000Z')), DRIVER)).toEqual([{ parcels: 1 }]);
  });

  it('nor on a leg that only brought it to a hub: the promise is for the whole way', () => {
    const p = parcel([THROUGH[0], THROUGH[1], ['driver', DRIVER, '2026-12-01T09:00:00.000Z', '2026-12-01T11:00:00.000Z'], ['hub', 'Hub', '2026-12-01T11:00:00.000Z']], promise('2026-12-01T12:00:00.000Z'));
    expect(only(p, DRIVER)).toEqual([{ parcels: 1 }]);
  });

  it('taken over by another driver on the road is no delivery of the first; still in the hands of one is none yet', () => {
    const over = parcel([['shop', A, '2026-12-01T07:00:00.000Z', '2026-12-01T09:00:00.000Z'], ['driver', DRIVER, '2026-12-01T09:00:00.000Z', '2026-12-01T10:00:00.000Z'], ['driver', 'did:driver:b', '2026-12-01T10:00:00.000Z']]);
    expect(actsOfParcel(over).filter((a) => a.kind === 'driver')).toEqual([]);
  });

  it('taken to its door on a load it is counted as that load, never twice', () => {
    const p = parcel([['shop', B, '2026-12-01T07:00:00.000Z', '2026-12-01T09:00:00.000Z'], ['driver', DRIVER, '2026-12-01T09:00:00.000Z', '2026-12-01T12:00:00.000Z'], ['receiver', 'r', '2026-12-01T12:00:00.000Z']], { doorLoad: { freightId: 'F', code: 'C' } });
    expect(only(p, DRIVER)).toEqual([]);
  });

  it('a walk-up is born at the counter and taken in there; a parcel going back is born on a shelf and nobody brought it', () => {
    const at = '2026-12-01T07:00:00.000Z';
    const born = { birthplace: { kind: 'counter', atId: A, label: 'A', at } } as Partial<Parcel>;
    expect(only(parcel([['shop', A, at]], born), A)).toEqual([{ takenIn: 1 }]);
    expect(only(parcel([['shop', A, '2026-12-20T07:00:00.000Z']], born), A)).toEqual([]);
  });

  it('a test parcel, and a test load, count nowhere', () => {
    expect(actsOfParcel(parcel(THROUGH, { test: true }))).toEqual([]);
    expect(workDaysOfParcel(parcel(THROUGH, { test: true }))).toBeUndefined();
    expect(actsOfLoad(load({ test: true }))).toEqual([]);
    expect(workDayOfLoad(load({ test: true }))).toBeUndefined();
  });
});

describe('what a hub and a store read of the same parcel', () => {
  const HUB = 'Westlands hub';
  const viaHub: Leg[] = [
    ['sender', 'V1', '2026-12-01T06:00:00.000Z', '2026-12-01T10:00:00.000Z'],
    ['shop', A, '2026-12-01T10:00:00.000Z', '2026-12-01T12:00:00.000Z'],
    ['driver', DRIVER, '2026-12-01T12:00:00.000Z', '2026-12-01T13:00:00.000Z'],
    ['hub', HUB, '2026-12-01T13:00:00.000Z', '2026-12-01T19:00:00.000Z'],
    ['driver', DRIVER, '2026-12-01T19:00:00.000Z', '2026-12-02T09:00:00.000Z'],
    ['shop', B, '2026-12-02T09:00:00.000Z', '2026-12-02T19:00:00.000Z'],
    ['receiver', 'r', '2026-12-02T19:00:00.000Z'],
  ];
  const store = (over: Partial<Parcel> = {}) => actsOfParcel(parcel(viaHub, { vendorId: 'V1', ...promise('2026-12-02T12:00:00.000Z'), ...over })).filter((a) => a.kind === 'store').map((a) => a.add);

  it('a hub: in, and on after six hours, which is within its limit; after thirteen it is not', () => {
    expect(only(parcel(viaHub), HUB)).toEqual([{ arrived: 1 }, { sentOn: 1, waitedMin: 360, soon: 1 }]);
    const slow = viaHub.map((l) => [...l] as Leg);
    slow[3][3] = slow[4][2] = '2026-12-02T02:00:00.000Z';
    expect(only(parcel(slow), HUB)[1]).toEqual({ sentOn: 1, waitedMin: 780 });
  });

  it('one turned round at the hub was brought in by nobody', () => {
    expect(only(parcel([['hub', HUB, '2026-12-01T13:00:00.000Z', '2026-12-01T19:00:00.000Z'], ['driver', DRIVER, '2026-12-01T19:00:00.000Z']]), HUB)).toEqual([{ sentOn: 1, waitedMin: 360, soon: 1 }]);
  });

  it('a store: handed in the day it was sold, there before its time, collected after ten hours', () => {
    expect(store()).toEqual([{ handedIn: 1, soon: 1 }, { timed: 1, onTime: 1 }, { collected: 1, waitedMin: 600 }]);
  });

  it('there after its time is late; come back to the store it is no sale collected', () => {
    expect(store(promise('2026-12-02T08:00:00.000Z'))[1]).toEqual({ timed: 1 });
    const back = parcel(viaHub.slice(0, 6), { vendorId: 'V1', status: 'Returned', scans: [{ status: 'Returned', at: '2026-12-09T09:00:00.000Z', by: B }] } as unknown as Partial<Parcel>);
    expect(actsOfParcel(back).filter((a) => a.kind === 'store').map((a) => [a.add, a.at])).toEqual([[{ handedIn: 1, soon: 1 }, Date.parse('2026-12-01T10:00:00Z')], [{ back: 1 }, Date.parse('2026-12-09T09:00:00Z')]]);
    expect(workDaysOfParcel(back)).toContain('2026-12-09');
  });

  it('a buyer’s return, and an order still on its packing table, are nothing a store handed in', () => {
    expect(store({ buyerReturnOf: { parcelId: 'P0', returnId: 'R' } })).toEqual([]);
    expect(store({ returnOf: { parcelId: 'P0', at: '' } })).toEqual([]);
    expect(actsOfParcel(parcel([viaHub[0]], { vendorId: 'V1' }))).toEqual([]);
  });
});

describe('where one stands', () => {
  const rows = (values: number[], town = 'Nairobi') => values.map((value, i) => ({ id: `${town}${i}`, country: 'KE', town, value }));
  it('by how many of the others do better, in quarters', () => {
    const s = standingsOf('onTime', rows([1, 0.98, 0.95, 0.94, 0.93, 0.9, 0.85, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3]));
    expect([0, 2, 3, 5, 6, 8, 9, 12].map((i) => s.get(`Nairobi${i}`)?.quarter)).toEqual([1, 1, 2, 2, 3, 3, 4, 4]);
    expect(s.get('Nairobi0')).toEqual({ measure: 'onTime', quarter: 1, among: 13, town: 'Nairobi', country: 'KE', middle: 0.85 });
  });
  it('equals stand alike: where all did the same, nobody is told that others do better', () => {
    expect([...standingsOf('rating', rows(Array.from({ length: 10 }, () => 5))).values()].map((x) => x.quarter)).toEqual(Array.from({ length: 10 }, () => 1));
  });
  it('fewer than ten in the town: among the country; fewer there too: nowhere', () => {
    const s = standingsOf('onTime', [...rows([0.9, 0.8, 0.7], 'Nakuru'), ...rows([1, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1], 'Mombasa')]);
    expect(s.get('Nakuru0')).toMatchObject({ among: 10, quarter: 1, country: 'KE' });
    expect(s.get('Nakuru0')).not.toHaveProperty('town');
    expect(standingsOf('onTime', rows([1, 0.9, 0.8])).size).toBe(0);
  });
});

describe('what a delivered load shows', () => {
  const add = (over: Partial<Freight>) => actsOfLoad(load(over))[0]?.add;
  const timing = (t: object) => ({ deliveryTiming: { timeZone: 'Africa/Nairobi', day: '2026-12-01', at: '15:00', ...t } }) as Partial<Freight>;
  it('no day or hour was asked for: nothing to be on time against', () => expect(add({})).toEqual({ loads: 1, visited: 1, firstVisit: 1 }));
  it('inside what was asked for, or early, is on time', () => {
    expect(add(timing({}))).toMatchObject({ timed: 1, onTime: 1 });
    expect(add(timing({ earlyMin: 20 }))).toMatchObject({ onTime: 1 });
    expect(add(timing({ otherDay: 'early' }))).toMatchObject({ onTime: 1 });
  });
  it('after its hours, or on a later day, is not', () => {
    expect(add(timing({ lateMin: 5 }))).not.toHaveProperty('onTime');
    expect(add(timing({ otherDay: 'late' }))).not.toHaveProperty('onTime');
  });
  it('nobody there before is a second visit; refused at the door is its receiver’s choice', () => {
    expect(add({ deliveryAttempts: [{ outcome: 'absent', at: '' }] } as Partial<Freight>)).not.toHaveProperty('firstVisit');
    expect(add({ deliveryAttempts: [{ outcome: 'refused', at: '' }] } as Partial<Freight>)).toHaveProperty('firstVisit', 1);
  });
  it('not delivered: nothing', () => expect(actsOfLoad(load({ status: 'in_transit' }))).toEqual([]));
});

describe('on each one’s own clock', () => {
  it('half past ten at night in UTC is the next day in Nairobi, at half past one', () => {
    const m = rollWork([{ kind: 'driver', id: DRIVER, at: Date.parse('2026-12-31T22:30:00Z'), busy: 1, add: { parcels: 1 } }], '2026-12-01', () => 'Africa/Nairobi');
    expect(m.get(workKey('driver', DRIVER, '2027-01'))?.days).toEqual({ '01': { parcels: 1, h: { '1': 1 } } });
  });

  it('reads as the fleet’s clock does, through a change of the clocks too', () => {
    const read = clockReader();
    for (const zone of ['Europe/Amsterdam', 'Africa/Nairobi', 'Asia/Kolkata', 'UTC']) {
      for (let at = Date.parse('2026-10-24T20:10:00Z'); at < Date.parse('2026-10-26T04:00:00Z'); at += 1_700_000) {
        const c = clockAt(at, zone);
        expect([zone, at, read(at, zone)]).toEqual([zone, at, { day: c.day, hour: Math.floor(c.minutes / 60) }]);
      }
    }
  });
});

describe('worked out again, never added twice', () => {
  const kept: WorkMonth = { kind: 'driver', id: DRIVER, month: '2026-12', days: { '01': { parcels: 5 }, '20': { parcels: 9 } } };
  it('the days before the window stay as they were; those in it are the new ones, or gone', () => {
    const built: WorkMonth = { ...kept, days: { '21': { parcels: 2 } } };
    expect(mergedMonth(kept, built, '2026-12-20')?.days).toEqual({ '01': { parcels: 5 }, '21': { parcels: 2 } });
    expect(mergedMonth(kept, undefined, '2026-12-20')?.days).toEqual({ '01': { parcels: 5 } });
  });
  it('the same work in another order is the same month', () => {
    expect(sameMonth({ ...kept, days: { '01': { parcels: 1, loads: 2, h: { '9': 1, '10': 1 } } } }, { ...kept, days: { '01': { h: { '10': 1, '9': 1 }, loads: 2, parcels: 1 } } })).toBe(true);
    expect(sameMonth(kept, undefined)).toBe(false);
  });
});

describe('the period, and the one before it', () => {
  it('a week runs Sunday to Saturday', () => expect(numbersPeriod('week', '2026-12-30', '2026-12-30')).toEqual({ kind: 'week', from: '2026-12-27', to: '2027-01-02' }));
  it('a week read on its Tuesday is held against Sunday to Tuesday; one that is over against a whole one', () => {
    const p = numbersPeriod('week', undefined, '2026-12-29')!;
    expect(periodBefore(p, '2026-12-29')).toMatchObject({ from: '2026-12-20', to: '2026-12-22' });
    expect(periodBefore(p, '2027-01-05')).toMatchObject({ from: '2026-12-20', to: '2026-12-26' });
  });
  it('the 31st of a month is held against the whole of a shorter one', () => {
    expect(periodBefore(numbersPeriod('month', undefined, '2027-03-30')!, '2027-03-30')).toMatchObject({ from: '2027-02-01', to: '2027-02-28' });
  });
  it('what is no period is none', () => {
    expect(numbersPeriod('decade', undefined, '2026-12-29')).toBeNull();
    expect(numbersPeriod('week', '2026-02-30', '2026-12-29')).toBeNull();
  });
});

describe('what the party reads', () => {
  const month: WorkMonth = { kind: 'driver', id: DRIVER, month: '2026-12', days: { '20': { parcels: 4, h: { '9': 4 } }, '21': { parcels: 2, loads: 1, timed: 3, onTime: 2, h: { '9': 3 } }, '27': { parcels: 6, h: { '16': 6 } }, '28': { parcels: 1, h: { '16': 1 } } } };
  const of = (m: string) => (m === '2026-12' ? month : undefined);
  const read = (today: string, kept = '2026-11-01', kind = 'week') => numbersOf('driver', numbersPeriod(kind, undefined, today)!, today, 'Africa/Nairobi', of, kept);

  it('this week so far, against as much of the last one', () => {
    const n = read('2026-12-28');
    expect(n).toMatchObject({ total: 7, before: { total: 7, known: true, from: '2026-12-20', to: '2026-12-21' }, period: { running: true } });
    expect(n.bars).toEqual([{ at: '2026-12-27', count: 6 }, { at: '2026-12-28', count: 1 }]);
  });
  it('before they were counted there is nothing to compare with, and no noughts are drawn', () => {
    const n = read('2026-12-28', '2026-12-28');
    expect(n.before.known).toBe(false);
    expect(n.bars).toEqual([{ at: '2026-12-28', count: 1 }]);
  });
  it('a year is drawn by month', () => expect(read('2026-12-28', '2026-11-01', 'year').bars).toEqual([{ at: '2026-11', count: 0 }, { at: '2026-12', count: 14 }]));
  it('busy: nothing is said of fewer than twenty; from twenty on, the busiest, and the quietest of the days they work', () => {
    const days = daysBetween(of, '2026-12-01', '2026-12-31');
    expect(busyOf('driver', days, '', '')).toMatchObject({ total: 14, enough: false });
    expect(busyOf('driver', days, '', '')).not.toHaveProperty('topDay');
    const more = [...days, { day: '2026-12-13', work: { parcels: 10, h: { '16': 10 } } }];
    expect(busyOf('driver', more, '', '')).toMatchObject({ enough: true, topDay: 0, topHour: 16, quietDay: 1 });
  });
});

describe('a year looked back on (slice 6)', () => {
  const months: Record<string, WorkMonth> = {
    '2026-03': { kind: 'driver', id: 'd', month: '2026-03', days: { '06': { parcels: 9, h: { '16': 7, '9': 2 } }, '13': { parcels: 9, h: { '16': 9 } } } },
    '2026-08': { kind: 'driver', id: 'd', month: '2026-08', days: { '02': { parcels: 4, h: { '10': 4 } } } },
  } as never;
  const of = (month: string) => months[month];
  const read = (today: string, kind = 'year', at = '2026-12-31') => numbersOf('driver', numbersPeriod(kind, at, today)!, today, 'Africa/Nairobi', of, '2026-01-01');

  it('its busiest date, the first of two alike, its busiest month, weekday and hour — over the whole year, not eight weeks of it', () => {
    expect(read('2026-12-27').year).toEqual({ year: 2026, topDate: { at: '2026-03-06', count: 9 }, topMonth: { at: '2026-03', count: 18 }, topDay: 5, topHour: 16 });
    expect(read('2026-12-27').busy.enough).toBe(false);
  });
  it('only a year has it, and only one with twenty pieces of work in it', () => {
    expect(read('2026-12-27', 'month', '2026-03-10').year).toBeUndefined();
    const few = numbersOf('driver', numbersPeriod('year', '2026-12-31', '2026-12-31')!, '2026-12-31', 'UTC', (m) => (m === '2026-03' ? months[m] : undefined), '2026-01-01');
    expect(few.year).toBeUndefined();
    expect(few.recapOf).toBeUndefined();
  });
  it('offered in December, and in January and February for the year that is over; on every read, so a row asks nothing more', () => {
    expect(['2026-11-30', '2026-12-01', '2027-01-15', '2027-02-28', '2027-03-01', '2027-12-01'].map((day) => recapYear('driver', day, of))).toEqual([undefined, 2026, 2026, 2026, undefined, undefined]);
    expect(read('2027-01-15', 'week', '2027-01-15').recapOf).toBe(2026);
  });
});

describe('a fleet and its drivers', () => {
  const NOW = Date.parse('2026-12-02T15:00:00Z');
  const FLEET = 'did:fleet:one';
  const OTHER = 'did:driver:beth';
  const legs = (driver: string): Leg[] => THROUGH.map((l) => (l[0] === 'driver' ? [l[0], driver, l[2], l[3]] : l) as Leg);
  /** Amos joined this fleet at noon on the first; what he did that morning was for somebody else. */
  const make = (parcels: Parcel[], loads: Freight[] = [], spellFrom = '2026-01-01T00:00:00Z') => {
    const known = [
      { did: DRIVER, displayName: 'Amos', managerDid: FLEET, createdAt: '2026-01-01T00:00:00Z' },
      { did: OTHER, displayName: 'Abel', managerDid: FLEET, createdAt: '2026-01-01T00:00:00Z' },
    ];
    return new WorkDaysService(
      { list: () => parcels, workedOn: () => parcels } as unknown as ParcelService,
      { deliveredOn: () => loads } as unknown as DispatchService,
      {
        find: (did: string) => known.find((d) => d.did === did),
        list: (f: { managerDid?: string } = {}) => known.filter((d) => !f.managerDid || d.managerDid === f.managerDid),
        homeCountryOf: () => 'KE',
        countryOfOffice: () => 'KE',
        noteFleets: () => undefined,
        fleetAt: (did: string, at: number) => (did === OTHER || at >= Date.parse(spellFrom) ? FLEET : 'did:fleet:before'),
      } as unknown as DriverService,
      { find: (did: string) => ({ did }), list: () => [], clockOf: () => 'Africa/Nairobi', countryOf: () => 'KE' } as unknown as AgentService,
      { zoneOf: () => 'Africa/Nairobi', get: () => ({ companyName: 'Kilima Haulage', createdAt: '2026-01-01T00:00:00Z' }), list: () => [{ did: FLEET }] } as unknown as FleetManagerService,
    );
  };
  afterEach(() => useCountryRuleBook(undefined));

  it('its sum, and each driver by name and not by how they did', () => {
    const s = make([parcel(legs(DRIVER), promise('2026-12-01T12:00:00.000Z')), parcel(legs(OTHER))], [load()]);
    s.sweep(NOW);
    const v = s.numbers('fleet', FLEET, {}, NOW);
    expect(v).toMatchObject({ total: 3, parts: { parcels: 2, loads: 1, timed: 1, onTime: 1 } });
    expect(v.crew?.map((c) => [c.name, c.total])).toEqual([['Abel', 1], ['Amos', 2]]);
  });

  it('what a driver did before they joined is not this office’s to read, and still the driver’s own', () => {
    const s = make([parcel(legs(DRIVER))], [load()], '2026-12-01T11:30:00.000Z');
    s.sweep(NOW);
    expect(s.numbers('fleet', FLEET, {}, NOW)).toMatchObject({ total: 1, parts: { loads: 1 } });
    expect(s.numbers('driver', DRIVER, {}, NOW).total).toBe(2);
    expect(s.numbers('fleet', 'did:fleet:before', {}, NOW).total).toBe(1);
  });

  it('a driver is told which office reads it; where the country turned it off nobody does, and the office reads its sum', () => {
    const s = make([parcel(legs(DRIVER))]);
    s.sweep(NOW);
    expect(s.numbers('driver', DRIVER, {}, NOW).seenBy).toBe('Kilima Haulage');
    useCountryRuleBook(ruleBookOf({ KE: { fleet_numbers: { on: false } } }));
    expect(s.numbers('driver', DRIVER, {}, NOW)).not.toHaveProperty('seenBy');
    expect(s.numbers('fleet', FLEET, {}, NOW)).not.toHaveProperty('crew');
    expect(s.numbers('fleet', FLEET, {}, NOW).total).toBe(1);
  });

  it('a driver who closes their account leaves every office’s list; a fleet that closes takes its list with it', () => {
    const s = make([parcel(legs(DRIVER)), parcel(legs(OTHER))]);
    s.sweep(NOW);
    s.forget(DRIVER, NOW);
    expect(s.numbers('fleet', FLEET, {}, NOW).crew?.map((c) => [c.name, c.total])).toEqual([['Abel', 1], ['Amos', 0]]);
    s.forget(FLEET, NOW);
    expect(s.numbers('fleet', FLEET, {}, NOW).crew?.map((c) => c.total)).toEqual([0, 0]);
    expect(s.numbers('fleet', FLEET, {}, NOW).total).toBe(0);
  });
});

describe('where a driver stands, worked out from the records', () => {
  const NOW = Date.parse('2026-12-02T15:00:00Z');
  const dids = Array.from({ length: 12 }, (_, i) => `did:driver:${i}`);
  const make = () => {
    // Each brought twenty parcels with a promise to shop B; driver n was late with n of them.
    const parcels = dids.flatMap((did, n) => Array.from({ length: 20 }, (_, k) => parcel(THROUGH.map((l) => (l[0] === 'driver' ? [l[0], did, l[2], l[3]] : l) as Leg), promise(k < n ? '2026-12-01T10:00:00.000Z' : '2026-12-01T12:00:00.000Z'))));
    return new WorkDaysService(
      { list: () => parcels, workedOn: () => parcels } as unknown as ParcelService,
      { deliveredOn: () => [] } as unknown as DispatchService,
      { find: (did: string) => ({ did, createdAt: '2026-01-01T00:00:00Z' }), list: () => dids.map((did) => ({ did })), homeCountryOf: () => 'KE' } as unknown as DriverService,
      { find: (did: string) => ({ did, city: 'Nairobi' }), list: () => [], clockOf: () => 'Africa/Nairobi', countryOf: () => 'KE' } as unknown as AgentService,
    );
  };
  afterEach(() => useCountryRuleBook(undefined));

  it('in the town they bring most to, and never in a country that turned it off', () => {
    const s = make();
    s.sweep(NOW);
    expect(s.numbers('driver', dids[0], {}, NOW).standing).toEqual({ measure: 'onTime', quarter: 1, among: 12, town: 'Nairobi', country: 'KE', middle: 0.725 });
    expect(s.numbers('driver', dids[11], {}, NOW).standing?.quarter).toBe(4);
    useCountryRuleBook(ruleBookOf({ KE: { town_standing: { on: false } } }));
    expect(s.numbers('driver', dids[0], {}, NOW)).not.toHaveProperty('standing');
  });
});

describe('kept, and read by its owner alone', () => {
  const NOW = Date.parse('2026-12-02T15:00:00Z');
  const make = (parcels: Parcel[], loads: Freight[] = [], joined = '2026-01-01T00:00:00Z') =>
    new WorkDaysService(
      { list: () => parcels, workedOn: (days: string[]) => parcels.filter((p) => workDaysOfParcel(p)?.some((d) => days.includes(d))) } as unknown as ParcelService,
      { deliveredOn: (days: string[]) => loads.filter((f) => days.includes(workDayOfLoad(f) ?? '')) } as unknown as DispatchService,
      { find: (did: string) => (did === DRIVER ? { did, createdAt: joined } : undefined), list: () => [{ did: DRIVER }], homeCountryOf: () => 'KE' } as unknown as DriverService,
      { find: (did: string) => ({ did, createdAt: joined }), list: () => [{ did: A }, { did: B }], clockOf: () => 'Africa/Nairobi', countryOf: () => 'KE' } as unknown as AgentService,
    );

  it('counted twice it is written once, and says the same', () => {
    const s = make([parcel(THROUGH, promise('2026-12-01T12:00:00.000Z'))], [load()]);
    expect(s.sweep(NOW)).toBe(3);
    expect(s.sweep(NOW + 3_600_000)).toBe(0);
    expect(s.sweep(NOW + 3_600_000, true)).toBe(0);
    expect(s.numbers('driver', DRIVER, {}, NOW)).toMatchObject({ total: 2, timeZone: 'Africa/Nairobi', parts: { parcels: 1, loads: 1, timed: 1, onTime: 1 } });
    expect(s.numbers('shop', B, {}, NOW)).toMatchObject({ total: 1, parts: { arrived: 1, handedOut: 1, waitedMin: 1440 } });
  });

  it('a hand-over taken back is taken out of the count', () => {
    const p = parcel(THROUGH);
    const s = make([p]);
    s.sweep(NOW);
    p.custody = p.custody!.slice(0, 2);
    delete p.custody[1].to;
    s.sweep(NOW, true);
    expect(s.numbers('driver', DRIVER, {}, NOW).total).toBe(0);
    expect(s.numbers('shop', A, {}, NOW).total).toBe(1);
  });

  it('a week not begun, and what is no period, are refused', () => {
    const s = make([]);
    expect(() => s.numbers('driver', DRIVER, { at: '2027-06-01' }, NOW)).toThrow();
    expect(() => s.numbers('driver', DRIVER, { period: 'decade' }, NOW)).toThrow();
  });

  it('an account closed takes its counts with it, and leaves everybody else’s', () => {
    const s = make([parcel(THROUGH)]);
    s.sweep(NOW);
    s.forget(DRIVER, NOW);
    expect(s.numbers('driver', DRIVER, {}, NOW).total).toBe(0);
    expect(s.numbers('shop', A, {}, NOW).total).toBe(1);
  });

  it('kept thirteen months beside the one running, then deleted', () => {
    expect(keptSince('2026-12-27')).toBe('2025-11-01');
    expect(monthBack('2026-01', 1)).toBe('2025-12');
    expect(monthBack('2026-12', -1)).toBe('2027-01');
    const s = make([parcel(THROUGH)]);
    s.sweep(NOW);
    const months = (s as unknown as { months: Map<string, WorkMonth> }).months;
    expect(months.has(workKey('driver', DRIVER, '2026-12'))).toBe(true);
    const later = make([]);
    (later as unknown as { months: unknown }).months = months;
    later.sweep(Date.parse('2028-01-31T12:00:00Z'));
    expect(months.has(workKey('driver', DRIVER, '2026-12'))).toBe(true);
    later.sweep(Date.parse('2028-02-01T12:00:00Z'), true);
    expect(months.has(workKey('driver', DRIVER, '2026-12'))).toBe(false);
  });

  it('the window never reaches records that may have left memory', () => {
    expect(workFrom(NOW, true) > new Date(NOW - 59 * 86_400_000).toISOString().slice(0, 10)).toBe(true);
    expect(workFrom(NOW, false)).toBe('2026-12-01');
    expect(WORK_KINDS).toEqual(['driver', 'shop', 'hub', 'store', 'fleet']);
  });
});
