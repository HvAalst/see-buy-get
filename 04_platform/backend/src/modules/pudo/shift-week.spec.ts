import { hoursOnShiftSince, WEEK_REST_SHORT_MIN, weeklyRestEnd, weeklyRestUntil, weekStartOf } from './shift-week';

/*
 * 2026-12-18 — A DRIVER'S WEEK (shift-week.ts), where a country counts one: Sunday to Saturday on the country's own clock, the time on
 * shift in it with breaks not counted, and an unbroken weekly rest in the 7 days before a shift starts.
 */
describe('a driver’s week', () => {
  const H = 3_600_000;
  const at = (iso: string) => Date.parse(iso);

  it('begins on Sunday at 00:00 on the country’s own clock — the same Sunday all week, a new one from Sunday', () => {
    // Nairobi: three hours ahead of UTC. Its Sunday 13 December began at 21:00 UTC on Saturday the 12th.
    for (const now of ['2026-12-12T21:00:00Z', '2026-12-16T09:00:00Z', '2026-12-19T20:59:00Z']) expect(new Date(weekStartOf(at(now), 'Africa/Nairobi')).toISOString()).toBe('2026-12-12T21:00:00.000Z');
    // A minute later it is Sunday the 20th there: a new week.
    expect(new Date(weekStartOf(at('2026-12-19T21:00:00Z'), 'Africa/Nairobi')).toISOString()).toBe('2026-12-19T21:00:00.000Z');
    // A minute before its Sunday began, it was still last week (Saturday the 12th there).
    expect(new Date(weekStartOf(at('2026-12-12T20:59:00Z'), 'Africa/Nairobi')).toISOString()).toBe('2026-12-05T21:00:00.000Z');
    // Amsterdam in summer time and in winter: its own midnight each time.
    expect(new Date(weekStartOf(at('2026-07-01T12:00:00Z'), 'Europe/Amsterdam')).toISOString()).toBe('2026-06-27T22:00:00.000Z');
    expect(new Date(weekStartOf(at('2026-12-16T12:00:00Z'), 'Europe/Amsterdam')).toISOString()).toBe('2026-12-12T23:00:00.000Z');
    // UTC: a Sunday is a Sunday.
    expect(new Date(weekStartOf(at('2026-12-20T00:00:00Z'), 'UTC')).toISOString()).toBe('2026-12-20T00:00:00.000Z');
  });

  it('counts a shift over Saturday midnight in each week for its own part, and no minute of a break', () => {
    const start = weekStartOf(at('2026-12-16T09:00:00Z'), 'Africa/Nairobi');
    const overMidnight = { startedAt: '2026-12-12T15:00:00Z', endedAt: '2026-12-12T23:00:00Z' };
    // 21:00 UTC is midnight in Nairobi: two hours of it this week, six the week before.
    expect(hoursOnShiftSince([overMidnight], start, at('2026-12-16T09:00:00Z'))).toBe(2);
    expect(hoursOnShiftSince([overMidnight], weekStartOf(at('2026-12-12T12:00:00Z'), 'Africa/Nairobi'), start)).toBe(6);
    // A break: not counted; a break across the week's start counted only for its part inside.
    const withBreaks = { startedAt: '2026-12-12T20:00:00Z', endedAt: '2026-12-13T04:00:00Z', breaks: [{ from: '2026-12-12T20:30:00Z', until: '2026-12-12T21:30:00Z' }, { from: '2026-12-13T01:00:00Z', until: '2026-12-13T02:00:00Z', endedAt: '2026-12-13T01:15:00Z' }] };
    // 21:00–04:00 is 7 h, less 30 min of the first break and the 15 min the second ran.
    expect(hoursOnShiftSince([withBreaks], start, at('2026-12-16T09:00:00Z'))).toBe(6.25);
    // A shift still running counts to now.
    expect(hoursOnShiftSince([{ startedAt: '2026-12-16T05:00:00Z' }], start, at('2026-12-16T09:00:00Z'))).toBe(4);
  });

  it('asks an unbroken weekly rest in the 7 days before a start; the gap still running counts; the earliest start when there is none', () => {
    const now = at('2026-12-18T12:00:00Z');
    // Ten-hour days, fourteen hours between them, for nine days: no gap of 24 hours in the last 7.
    const days = Array.from({ length: 9 }, (_, i) => ({ startedAt: new Date(now - 20 * H - i * 24 * H).toISOString(), endedAt: new Date(now - 10 * H - i * 24 * H).toISOString() }));
    expect(weeklyRestUntil(days, 24, now)).toBe(now - 10 * H + 24 * H);
    expect(weeklyRestEnd(days, 24, now)).toBe(now - 10 * H + 24 * H);
    // Once the gap since the last shift reaches 24 hours they may start; the moment it ended stays known.
    expect(weeklyRestUntil(days, 24, now + 14 * H)).toBeUndefined();
    expect(weeklyRestEnd(days, 24, now + 15 * H)).toBe(now + 14 * H);
    // A day off three days ago is the weekly rest: they may start now, and nothing was owed.
    const dayOff = days.filter((_, i) => i !== 3);
    expect(weeklyRestUntil(dayOff, 24, now)).toBeUndefined();
    expect(weeklyRestEnd(dayOff, 24, now)).toBeUndefined();
    // …but a rest that ended more than 7 days ago does not count.
    const longAgo = days.filter((_, i) => i !== 8);
    expect(weeklyRestUntil(longAgo, 24, now)).toBe(now - 10 * H + 24 * H);
    // A coupling of a few minutes in the middle of a rest breaks nothing.
    const blip = { startedAt: new Date(now - 90 * H).toISOString(), endedAt: new Date(now - 90 * H + (WEEK_REST_SHORT_MIN - 1) * 60_000).toISOString() };
    expect(weeklyRestUntil([...dayOff, blip], 24, now)).toBeUndefined();
    // A driver new to the road: nothing before their first shift is work.
    expect(weeklyRestUntil(days.slice(0, 3), 24, now)).toBeUndefined();
    expect(weeklyRestUntil([], 24, now)).toBeUndefined();
    // A shift running is not a start.
    expect(weeklyRestUntil([...days, { startedAt: new Date(now - H).toISOString() }], 24, now)).toBeUndefined();
  });
});
