import { bagsAtCutOff, COLLECT_MIN, CUT_OFF_LATE_MIN, cutOffAct, cutOffOn, minutesToReach, nextCutOff, nextOpening, openAt, shutOnArrival, weekdayOf } from './hub-out-on-time';
import type { SiteWeek } from './fleet-site.types';

/*
 * 2026-12-08 — OUT ON TIME (hub plan part 5; the owner, D9: "a"). Held to here: a cut-off is read on the hub's own clock, by the
 * weekday it is THERE (a week runs Sunday to Saturday); the hub is told once in the half hour before it; at it the bags close —
 * once, and not hours after a cut-off the server slept through; a bag that leaves only on a coded seal is told, never closed; a
 * hub that will be closed when the driver gets there holds the bag until it would be open, and one that keeps no hours never does.
 */
const NAIROBI = 'Africa/Nairobi'; // UTC+3 all year
const AMSTERDAM = 'Europe/Amsterdam'; // UTC+1 in December
const utc = (iso: string) => Date.parse(iso);

describe('a cut-off on the hub’s own clock', () => {
  it('reads the weekday from the day there, Sunday first', () => {
    expect(weekdayOf('2026-12-06')).toBe('sun');
    expect(weekdayOf('2026-12-08')).toBe('tue');
    expect(weekdayOf('2026-12-12')).toBe('sat');
  });

  it('is the time the hub set, on its own clock: 16:00 in Nairobi and in Amsterdam are two moments', () => {
    expect(cutOffOn({ tue: '16:00' }, NAIROBI, '2026-12-08')?.at).toBe(utc('2026-12-08T13:00:00Z'));
    expect(cutOffOn({ tue: '16:00' }, AMSTERDAM, '2026-12-08')?.at).toBe(utc('2026-12-08T15:00:00Z'));
    // A day with none set has none.
    expect(cutOffOn({ tue: '16:00' }, NAIROBI, '2026-12-09')).toBeUndefined();
  });

  it('acts by the weekday at the hub, not in UTC: late on Tuesday in UTC is early Wednesday in Nairobi', () => {
    // 22:40 UTC on Tuesday is 01:40 on Wednesday in Nairobi: Wednesday's 02:00 is twenty minutes off.
    const now = utc('2026-12-08T22:40:00Z');
    expect(cutOffAct({ wed: '02:00' }, NAIROBI, now, undefined)).toMatchObject({ act: 'tell', day: '2026-12-09', weekday: 'wed', clock: '02:00' });
    expect(cutOffAct({ tue: '02:00' }, NAIROBI, now, undefined)).toBeUndefined();
  });

  it('tells once in the half hour before it, closes once at it, and nothing before that or long after', () => {
    const week = { tue: '16:00' };
    const at = utc('2026-12-08T13:00:00Z');
    expect(cutOffAct(week, NAIROBI, at - 31 * 60_000, undefined)).toBeUndefined();
    expect(cutOffAct(week, NAIROBI, at - 30 * 60_000, undefined)?.act).toBe('tell');
    expect(cutOffAct(week, NAIROBI, at - 5 * 60_000, { told: true })).toBeUndefined();
    expect(cutOffAct(week, NAIROBI, at, { told: true })?.act).toBe('close');
    expect(cutOffAct(week, NAIROBI, at + 60_000, { told: true, closed: true })).toBeUndefined();
    // Never told (the sweep first ran after it): closed all the same.
    expect(cutOffAct(week, NAIROBI, at + 60_000, undefined)?.act).toBe('close');
    // Slept through by more than the late limit: let go for the day.
    expect(cutOffAct(week, NAIROBI, at + (CUT_OFF_LATE_MIN + 1) * 60_000, undefined)).toBeUndefined();
  });

  it('says the next one, a later day where today’s has passed', () => {
    const week = { tue: '16:00', thu: '09:00' };
    expect(nextCutOff(week, NAIROBI, utc('2026-12-08T10:00:00Z'))).toMatchObject({ day: '2026-12-08', clock: '16:00' });
    expect(nextCutOff(week, NAIROBI, utc('2026-12-08T14:00:00Z'))).toMatchObject({ day: '2026-12-10', weekday: 'thu', clock: '09:00' });
    expect(nextCutOff({}, NAIROBI, utc('2026-12-08T14:00:00Z'))).toBeUndefined();
  });

  it('closes the bags filling for the stop, full or not — never an empty one, and never one that leaves only on a coded seal', () => {
    const bags = [
      { code: 'B-1', parcels: ['P1'] },
      { code: 'B-2', parcels: [] },
      { code: 'B-3', parcels: ['P3', 'P4'] },
    ];
    const { close, tell } = bagsAtCutOff(bags, (b) => b.code === 'B-3');
    expect(close.map((b) => b.code)).toEqual(['B-1']);
    expect(tell.map((b) => b.code)).toEqual(['B-3']);
  });
});

describe('opening hours used', () => {
  const hours = { open: '08:00', close: '17:00' };
  const week: SiteWeek = { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours };

  it('is open from its opening until its closing, on its clock', () => {
    expect(openAt(week, NAIROBI, utc('2026-12-08T05:00:00Z'))).toBe(true); // Tue 08:00
    expect(openAt(week, NAIROBI, utc('2026-12-08T14:00:00Z'))).toBe(false); // Tue 17:00
    expect(openAt(week, NAIROBI, utc('2026-12-12T07:00:00Z'))).toBe(false); // Saturday
  });

  it('holds a bag for a hub closed when the driver would get there, until it opens; never one open then', () => {
    // Tuesday 18:00 in Nairobi: open again Wednesday 08:00.
    expect(shutOnArrival(week, NAIROBI, utc('2026-12-08T15:00:00Z'))).toEqual({ opensAt: utc('2026-12-09T05:00:00Z') });
    expect(shutOnArrival(week, NAIROBI, utc('2026-12-08T07:00:00Z'))).toBeUndefined();
    // Saturday: Monday 08:00.
    expect(nextOpening(week, NAIROBI, utc('2026-12-12T07:00:00Z'))).toBe(utc('2026-12-14T05:00:00Z'));
  });

  it('never holds for a hub that keeps no hours, or whose clock cannot be said', () => {
    expect(shutOnArrival(undefined, NAIROBI, utc('2026-12-08T15:00:00Z'))).toBeUndefined();
    expect(shutOnArrival({}, NAIROBI, utc('2026-12-08T15:00:00Z'))).toBeUndefined();
    expect(shutOnArrival(week, undefined, utc('2026-12-08T15:00:00Z'))).toBeUndefined();
  });

  it('counts the time to take a bag on, then the road', () => {
    expect(minutesToReach(undefined, { lat: -1.25, lng: 36.9 })).toBe(COLLECT_MIN);
    expect(minutesToReach({ lat: -1.25, lng: 36.9 }, { lat: -1.25, lng: 36.9 })).toBe(COLLECT_MIN);
    // About 0.27 degrees east at the equator is some 30 km in a line, some 40 km on the road: an hour at 40 km/h.
    const far = minutesToReach({ lat: 0, lng: 36.6 }, { lat: 0, lng: 36.866 });
    expect(far).toBeGreaterThan(COLLECT_MIN + 50);
    expect(far).toBeLessThan(COLLECT_MIN + 70);
  });
});
