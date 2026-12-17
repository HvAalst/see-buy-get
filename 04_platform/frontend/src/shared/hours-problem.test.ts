import { describe, expect, it } from 'vitest';
import { closesNextDay, closureAskSaid, closureLastDay, closuresAhead, closureStanding, dayHoursOf, fullDaysOf, hoursProblems, periodsOfDay, todayYmd, type HoursAsk } from './shopHours';

/*
 * 2026-12-17 — A LUNCH BREAK AND HOURS PAST MIDNIGHT (the coordinator, by the common practice of Google Business Profile and
 * OpenStreetMap's opening_hours): up to three periods a day; a close after midnight belongs to the day it opened. The Shop app marks a
 * row by the rules the server refuses hours by (backend hours.ts hoursAsSet): the two cannot share a file, so they share these cases —
 * the same names and the same answers as backend shop-hours.spec.ts ("a shop’s periods"), which says the server's phrase for each.
 */
const open = (o: string, c: string) => ({ open: o, close: c });
const ASK: Record<string, HoursAsk> = {
  'refuse.agent.hoursNotAWeek': 'form',
  'refuse.agent.hoursTooMany': 'many',
  'refuse.agent.hoursSameTime': 'same',
  'refuse.agent.hoursOverlap': 'overlap',
};
const CASES: Array<[string, Record<string, unknown>, string | null]> = [
  ['one period', { mon: open('08:00', '17:00') }, null],
  ['a lunch break', { mon: { ...open('08:00', '12:00'), more: [open('13:00', '17:00')] } }, null],
  ['three periods', { mon: { ...open('07:00', '10:00'), more: [open('11:00', '14:00'), open('15:00', '19:00')] } }, null],
  ['periods out of order', { mon: { ...open('13:00', '17:00'), more: [open('08:00', '12:00')] } }, null],
  ['periods that touch', { mon: { ...open('08:00', '12:00'), more: [open('12:00', '17:00')] } }, null],
  ['past midnight', { fri: open('18:00', '02:00') }, null],
  ['until midnight', { fri: open('18:00', '00:00') }, null],
  ['past midnight, the next day opening after', { fri: open('18:00', '02:00'), sat: open('02:00', '06:00') }, null],
  ['all day', { mon: open('00:00', '23:59') }, null],
  ['closes when it opens', { mon: open('08:00', '08:00') }, 'refuse.agent.hoursSameTime'],
  ['four periods', { mon: { ...open('06:00', '07:00'), more: [open('08:00', '09:00'), open('10:00', '11:00'), open('12:00', '13:00')] } }, 'refuse.agent.hoursTooMany'],
  ['periods that overlap', { mon: { ...open('08:00', '13:00'), more: [open('12:00', '17:00')] } }, 'refuse.agent.hoursOverlap'],
  ['past midnight before a later period', { mon: { ...open('20:00', '02:00'), more: [open('22:00', '23:00')] } }, 'refuse.agent.hoursOverlap'],
  ['past midnight into the next day’s hours', { fri: open('18:00', '03:00'), sat: open('02:00', '06:00') }, 'refuse.agent.hoursOverlap'],
  ['past midnight on Saturday into Sunday’s', { sat: open('20:00', '01:00'), sun: open('00:30', '05:00') }, 'refuse.agent.hoursOverlap'],
  ['not a time', { mon: open('8:00', '17:00') }, 'refuse.agent.hoursNotAWeek'],
  ['a later period not a time', { mon: { ...open('08:00', '12:00'), more: [{ open: '13:00' }] } }, 'refuse.agent.hoursNotAWeek'],
];

describe('a day’s hours, marked before they are sent: the server’s cases', () => {
  it.each(CASES)('%s', (_name, week, key) => {
    const asks = Object.values(hoursProblems(week as never));
    if (key === null) expect(asks).toEqual([]);
    else expect(asks).toEqual([ASK[key]]);
  });

  it('marks the day that is wrong: past midnight into the next day marks the next day, as the server names it', () => {
    expect(hoursProblems({ fri: open('18:00', '03:00'), sat: open('02:00', '06:00') })).toEqual({ sat: 'overlap' });
    expect(hoursProblems({ sat: open('20:00', '01:00'), sun: open('00:30', '05:00') })).toEqual({ sun: 'overlap' });
    // An empty time box (a cleared input) is not a time.
    expect(hoursProblems({ tue: open('', '17:00') })).toEqual({ tue: 'form' });
  });
});

describe('a day’s periods counted and said', () => {
  it('counts its periods together toward the least, past midnight to its close; hours kept before read as they did', () => {
    expect(dayHoursOf({ ...open('08:00', '12:00'), more: [open('13:00', '17:00')] })).toBe(8);
    expect(dayHoursOf(open('18:00', '02:00'))).toBe(8);
    expect(dayHoursOf(open('08:00', '16:00'))).toBe(8);
    expect(dayHoursOf(open('08:00', '08:00'))).toBe(0);
    const day = { ...open('08:00', '12:00'), more: [open('13:00', '17:00')] };
    expect(fullDaysOf({ mon: day, tue: day, wed: day, thu: day, fri: open('18:00', '02:00') })).toBe(5);
    expect(periodsOfDay({ ...open('13:00', '17:00'), more: [open('08:00', '12:00')] }).map((p) => p.open)).toEqual(['08:00', '13:00']);
  });

  it('says a period that closes after midnight in words: only one closing before it opens', () => {
    expect(closesNextDay(open('18:00', '02:00'))).toBe(true);
    expect(closesNextDay(open('18:00', '00:00'))).toBe(true);
    expect(closesNextDay(open('08:00', '18:00'))).toBe(false);
    expect(closesNextDay(open('', '18:00'))).toBe(false);
  });
});

/*
 * 2026-12-17 — A CLOSURE'S DAYS ON THE SHOP'S OWN CLOCK, as the server reads them (shop-closure.ts): from midnight there, not midnight
 * in UTC. 21:30 on the 23rd in UTC is 00:30 on the 24th in Nairobi.
 */
describe('a closure’s days on the shop’s clock', () => {
  const nairobi = 'Africa/Nairobi';
  const late = Date.parse('2026-12-23T21:30:00Z');
  const c = { from: '2026-12-24', to: '2026-12-24' };

  it('today is the shop’s day: a closure from the 24th is going on at 00:30 there, still to come in UTC', () => {
    expect(todayYmd(late, nairobi)).toBe('2026-12-24');
    expect(todayYmd(late)).toBe('2026-12-23');
    expect(closureStanding(c, late, nairobi)).toBe('now');
    expect(closureStanding(c, late)).toBe('coming');
    // 00:30 on the 25th there (21:30 UTC on the 24th): over there, still going on in UTC.
    const next = Date.parse('2026-12-24T21:30:00Z');
    expect(closureStanding(c, next, nairobi)).toBe('over');
    expect(closureStanding(c, next)).toBe('now');
    expect(closuresAhead([c], next, nairobi)).toEqual([]);
  });

  it('called off during it: its last day is the last day on the shop’s clock it was closed', () => {
    // Called off at 23:00 on the 25th in Nairobi (20:00 UTC): its last day is the 25th on either clock.
    const ended = { from: '2026-12-24', to: '2026-12-28', endedAt: '2026-12-25T20:00:00Z' };
    expect(closureLastDay(ended, nairobi)).toBe('2026-12-25');
    expect(closureLastDay(ended)).toBe('2026-12-25');
    // Called off at 01:00 on the 26th in Nairobi (22:00 UTC on the 25th): closed for an hour of the 26th there.
    const late = { ...ended, endedAt: '2026-12-25T22:00:00Z' };
    expect(closureLastDay(late, nairobi)).toBe('2026-12-26');
    expect(closureLastDay(late)).toBe('2026-12-25');
  });

  it('a first day in the past is the shop’s past: at 00:30 on the 24th there, the 23rd is past', () => {
    expect(closureAskSaid({ from: '2026-12-23', to: '2026-12-23' }, late, undefined, nairobi)).toEqual({ ask: 'past' });
    expect(closureAskSaid({ from: '2026-12-23', to: '2026-12-23' }, late)).toBeNull();
  });
});
