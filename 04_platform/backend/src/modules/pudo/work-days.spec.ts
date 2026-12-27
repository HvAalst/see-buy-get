import { WORK_KINDS } from './work-days.types';
import { actsOfLoad, actsOfParcel, busyOf, clockReader, daysBetween, mergedMonth, numbersOf, numbersPeriod, periodBefore, rollWork, sameMonth, workDayOfLoad, workDaysOfParcel, workFrom, workKey, type WorkMonth } from './work-days';
import { clockAt } from './fleet-clock';
import { keptSince, monthBack, WorkDaysService } from './work-days.service';
import type { AgentService } from './agent.service';
import type { DispatchService } from './dispatch.service';
import type { Freight } from './dispatch.types';
import type { DriverService } from './driver.service';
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

describe('kept, and read by its owner alone', () => {
  const NOW = Date.parse('2026-12-02T15:00:00Z');
  const make = (parcels: Parcel[], loads: Freight[] = [], joined = '2026-01-01T00:00:00Z') =>
    new WorkDaysService(
      { list: () => parcels, workedOn: (days: string[]) => parcels.filter((p) => workDaysOfParcel(p)?.some((d) => days.includes(d))) } as unknown as ParcelService,
      { deliveredOn: (days: string[]) => loads.filter((f) => days.includes(workDayOfLoad(f) ?? '')) } as unknown as DispatchService,
      { find: (did: string) => (did === DRIVER ? { did, createdAt: joined } : undefined), list: () => [{ did: DRIVER }], homeCountryOf: () => 'KE' } as unknown as DriverService,
      { find: (did: string) => ({ did, createdAt: joined }), list: () => [{ did: A }, { did: B }], clockOf: () => 'Africa/Nairobi' } as unknown as AgentService,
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
    expect(WORK_KINDS).toEqual(['driver', 'shop']);
  });
});
