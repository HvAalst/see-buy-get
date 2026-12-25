import { DOOR_CLOSED_DAYS_MAX, DOOR_DAYS_AHEAD, doorAtAttempt, doorClosedDaysFrom, doorKeeps, doorOpenNow, doorShutOn, doorWindowOn, earliestToday } from './receiving-door';

/*
 * 2026-12-25 — THE DOOR OF A RECEIVING PLACE (the owner: "fix the weaknesses as per common practice"; the weaknesses: no single
 * closed day for a public holiday, and a failed delivery that did not say whether the driver came inside the stated hours).
 * One place answers every question asked of a door, so the form, the plan, the board and the note never answer differently.
 *
 * The days: 25 December 2026 is a Friday; the 26th a Saturday; the 28th a Monday. The door's clock is Nairobi's, three hours
 * ahead of UTC.
 */
const OPEN = { open: '08:00', close: '17:00' };
const WEEK = { mon: OPEN, tue: OPEN, wed: OPEN, thu: OPEN, fri: OPEN, sat: null, sun: null };
const NAIROBI = 'Africa/Nairobi';
const at = (iso: string) => Date.parse(iso);
const FRIDAY_NOON = at('2026-12-25T09:00:00Z');
const FRIDAY_EARLY = at('2026-12-25T04:00:00Z');
const FRIDAY_EVENING = at('2026-12-25T15:00:00Z');
const SATURDAY_NOON = at('2026-12-26T09:00:00Z');

describe('the door of a receiving place', () => {
  it('says nothing where it keeps nothing: never guessed', () => {
    expect(doorKeeps(undefined)).toBe(false);
    expect(doorKeeps({})).toBe(false);
    expect(doorKeeps({ closedDays: [] })).toBe(false);
    expect(doorKeeps({ hours: WEEK })).toBe(true);
    expect(doorKeeps({ closedDays: ['2026-12-25'] })).toBe(true);
    expect(doorShutOn(undefined, '2026-12-25')).toBe(false);
    expect(doorShutOn({}, '2026-12-25')).toBe(false);
    expect(doorWindowOn(undefined, '2026-12-25')).toBeUndefined();
    expect(doorOpenNow(undefined, NAIROBI, FRIDAY_NOON)).toBeUndefined();
    expect(doorOpenNow({}, NAIROBI, FRIDAY_NOON)).toBeUndefined();
    expect(doorAtAttempt(undefined, NAIROBI, FRIDAY_NOON)).toBeUndefined();
    expect(doorAtAttempt({}, NAIROBI, FRIDAY_NOON)).toBeUndefined();
  });

  it('is shut on a day its week closes or leaves out — and on a single day it keeps closed, whatever the week says', () => {
    expect(doorShutOn({ hours: WEEK }, '2026-12-25')).toBe(false);
    expect(doorShutOn({ hours: WEEK }, '2026-12-26')).toBe(true);
    expect(doorShutOn({ hours: { mon: OPEN } }, '2026-12-25')).toBe(true);
    expect(doorShutOn({ hours: WEEK, closedDays: ['2026-12-25'] }, '2026-12-25')).toBe(true);
    expect(doorShutOn({ hours: WEEK, closedDays: ['2026-12-25'] }, '2026-12-28')).toBe(false);
    // Closed days and no week: that day is shut, every other day takes goods.
    expect(doorShutOn({ closedDays: ['2026-12-25'] }, '2026-12-25')).toBe(true);
    expect(doorShutOn({ closedDays: ['2026-12-25'] }, '2026-12-26')).toBe(false);
  });

  it('gives the window of a day in minutes after midnight; none on a closed day, nor on a day of any hour', () => {
    expect(doorWindowOn({ hours: WEEK }, '2026-12-25')).toEqual({ fromMin: 480, toMin: 1020 });
    expect(doorWindowOn({ hours: WEEK }, '2026-12-26')).toBeUndefined();
    expect(doorWindowOn({ hours: WEEK, closedDays: ['2026-12-25'] }, '2026-12-25')).toBeUndefined();
    expect(doorWindowOn({ closedDays: ['2026-12-25'] }, '2026-12-28')).toBeUndefined();
  });

  it('says open now and until when; closed, and when it opens next: later today or on which day', () => {
    expect(doorOpenNow({ hours: WEEK }, NAIROBI, FRIDAY_NOON)).toEqual({ open: true, until: '17:00' });
    expect(doorOpenNow({ hours: WEEK }, NAIROBI, FRIDAY_EARLY)).toEqual({ open: false, opensDay: 'fri', opensAt: '08:00', opensToday: true });
    expect(doorOpenNow({ hours: WEEK }, NAIROBI, FRIDAY_EVENING)).toEqual({ open: false, opensDay: 'mon', opensAt: '08:00', opensToday: false });
    expect(doorOpenNow({ hours: WEEK }, NAIROBI, SATURDAY_NOON)).toEqual({ open: false, opensDay: 'mon', opensAt: '08:00', opensToday: false });
  });

  it('is closed all of a single day it keeps closed, and that day is passed over when it says when it opens next', () => {
    // The Friday is closed: at noon the door is shut, and it opens on the Monday.
    expect(doorOpenNow({ hours: WEEK, closedDays: ['2026-12-25'] }, NAIROBI, FRIDAY_NOON)).toEqual({ open: false, opensDay: 'mon', opensAt: '08:00', opensToday: false });
    // Friday evening, and the Monday is closed: it opens on the Tuesday.
    expect(doorOpenNow({ hours: WEEK, closedDays: ['2026-12-28'] }, NAIROBI, FRIDAY_EVENING)).toEqual({ open: false, opensDay: 'tue', opensAt: '08:00', opensToday: false });
    // A closed day on another day changes nothing today.
    expect(doorOpenNow({ hours: WEEK, closedDays: ['2026-12-28'] }, NAIROBI, FRIDAY_NOON)).toEqual({ open: true, until: '17:00' });
  });

  it('with closed days and no week: open at any hour of another day, shut on its day until the next day begins', () => {
    expect(doorOpenNow({ closedDays: ['2026-12-25'] }, NAIROBI, at('2026-12-24T09:00:00Z'))).toEqual({ open: true });
    expect(doorOpenNow({ closedDays: ['2026-12-25'] }, NAIROBI, FRIDAY_NOON)).toEqual({ open: false, opensDay: 'sat', opensAt: '00:00', opensToday: false });
    expect(doorOpenNow({ closedDays: ['2026-12-25', '2026-12-26'] }, NAIROBI, FRIDAY_NOON)).toEqual({ open: false, opensDay: 'sun', opensAt: '00:00', opensToday: false });
  });

  it('reads the day on the door’s own clock, not the server’s', () => {
    // 22:30 UTC on Thursday the 24th is 01:30 on Friday the 25th in Nairobi: the closed Friday has begun there.
    expect(doorOpenNow({ closedDays: ['2026-12-25'] }, NAIROBI, at('2026-12-24T22:30:00Z'))).toMatchObject({ open: false });
    expect(doorOpenNow({ closedDays: ['2026-12-25'] }, 'UTC', at('2026-12-24T22:30:00Z'))).toEqual({ open: true });
  });

  it('says nothing of open or closed where no single clock can be told', () => {
    expect(doorOpenNow({ hours: WEEK }, undefined, FRIDAY_NOON)).toBeUndefined();
    expect(doorAtAttempt({ hours: WEEK }, undefined, FRIDAY_NOON)).toBeUndefined();
  });

  it('writes of an attempt whether the driver was there inside its hours, with that day’s hours', () => {
    expect(doorAtAttempt({ hours: WEEK }, NAIROBI, FRIDAY_NOON)).toEqual({ inside: true, from: '08:00', to: '17:00' });
    expect(doorAtAttempt({ hours: WEEK }, NAIROBI, FRIDAY_EARLY)).toEqual({ inside: false, from: '08:00', to: '17:00' });
    expect(doorAtAttempt({ hours: WEEK }, NAIROBI, FRIDAY_EVENING)).toEqual({ inside: false, from: '08:00', to: '17:00' });
    // A day the week closes, and a single closed day: outside, with no hours to quote.
    expect(doorAtAttempt({ hours: WEEK }, NAIROBI, SATURDAY_NOON)).toEqual({ inside: false });
    expect(doorAtAttempt({ hours: WEEK, closedDays: ['2026-12-25'] }, NAIROBI, FRIDAY_NOON)).toEqual({ inside: false });
    // Closed days and no week, on a day that is not one of them: inside, at any hour.
    expect(doorAtAttempt({ closedDays: ['2026-12-31'] }, NAIROBI, FRIDAY_NOON)).toEqual({ inside: true });
  });

  it('names the closed days still to come, in order; a driver reads the coming fortnight only', () => {
    const door = { closedDays: ['2027-01-01', '2026-12-20', '2026-12-25', '2027-03-01'] };
    expect(doorClosedDaysFrom(door, '2026-12-25')).toEqual(['2026-12-25', '2027-01-01', '2027-03-01']);
    expect(doorClosedDaysFrom(door, '2026-12-25', DOOR_DAYS_AHEAD)).toEqual(['2026-12-25', '2027-01-01']);
    // The last day of the fortnight is still read; the day after it is not.
    expect(doorClosedDaysFrom(door, '2026-12-18', DOOR_DAYS_AHEAD)).toEqual(['2026-12-20', '2026-12-25', '2027-01-01']);
    expect(doorClosedDaysFrom(door, '2026-12-17', DOOR_DAYS_AHEAD)).toEqual(['2026-12-20', '2026-12-25']);
    expect(doorClosedDaysFrom(undefined, '2026-12-25')).toEqual([]);
    expect(doorClosedDaysFrom({ hours: WEEK }, '2026-12-25')).toEqual([]);
    expect(DOOR_DAYS_AHEAD).toBe(14);
    expect(DOOR_CLOSED_DAYS_MAX).toBe(60);
  });

  it('takes the day before now, in UTC, as the earliest day that can still be today somewhere', () => {
    expect(earliestToday(at('2026-12-25T00:30:00Z'))).toBe('2026-12-24');
    expect(earliestToday(at('2026-12-25T23:30:00Z'))).toBe('2026-12-24');
  });
});
