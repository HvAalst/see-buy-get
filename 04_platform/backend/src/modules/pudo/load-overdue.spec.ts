import { ASK_AFTER_MIN, ASK_AFTER_WORD_MIN, BACK_AFTER_WORD_MIN, LATE_SHOWN_AFTER_MIN, REST_MIN, STAFF_AFTER_H, TELL_AFTER_ASK_MIN, forStaff, lateView, overdueAt, overdueSteps, untilOf, type FreightOverdue } from './load-overdue';

/**
 * A LOAD THAT SHOULD HAVE ARRIVED (the owner, 2026-12-23: "the delivery is running 24 hours for a trip of 25 minutes"). Its driver is
 * asked, then whoever sent it is told — each once, held to the drive until the driver gives a time of their own.
 */
describe('a load that should have arrived', () => {
  const MIN = 60_000;
  const picked = Date.parse('2026-12-22T09:00:00Z');
  /** A trip of 25 minutes. */
  const drive = picked + 25 * MIN;
  const f = (overdue?: FreightOverdue) => ({ pickedUpAt: new Date(picked).toISOString(), ...(overdue ? { overdue } : {}) });
  const at = (min: number) => drive + min * MIN;

  it('asks its driver an hour after it was to arrive, and tells whoever sent it two hours after that — each once', () => {
    let kept: FreightOverdue | undefined;
    const steps = (now: number) => {
      const due = overdueSteps(kept, overdueAt(f(kept), drive, now), now);
      if (due) kept = due.keep;
      return due?.steps;
    };
    expect(steps(at(ASK_AFTER_MIN - 1))).toBeUndefined();
    expect(steps(at(ASK_AFTER_MIN))).toEqual(['ask']);
    expect(steps(at(ASK_AFTER_MIN + 10))).toBeUndefined();
    expect(steps(at(ASK_AFTER_MIN + TELL_AFTER_ASK_MIN - 1))).toBeUndefined();
    expect(steps(at(ASK_AFTER_MIN + TELL_AFTER_ASK_MIN))).toEqual(['tell']);
    expect(steps(at(24 * 60))).toBeUndefined();
    expect(kept).toMatchObject({ expectedAt: new Date(drive).toISOString(), askedAt: new Date(at(ASK_AFTER_MIN)).toISOString() });
  });

  it('a day gone with nobody looking — the sweep was not running, or the load is older than this: its driver is asked, and still has two hours', () => {
    const now = at(24 * 60);
    const due = overdueSteps(undefined, overdueAt(f(), drive, now), now)!;
    expect(due.steps).toEqual(['ask']);
    const later = (min: number) => overdueSteps(due.keep, overdueAt(f(due.keep), drive, now + min * MIN), now + min * MIN)?.steps;
    expect(later(TELL_AFTER_ASK_MIN - 1)).toBeUndefined();
    expect(later(TELL_AFTER_ASK_MIN)).toEqual(['tell']);
  });

  // 2026-12-29 — it was a day, for a trip of 25 minutes too: whoever sent it knew hours before anybody could call the driver.
  it('is a case for staff from the moment whoever sent it is told — not before, and not once the driver gave another time', () => {
    const told: FreightOverdue = { expectedAt: new Date(drive).toISOString(), askedAt: new Date(at(ASK_AFTER_MIN)).toISOString(), toldAt: new Date(at(ASK_AFTER_MIN + TELL_AFTER_ASK_MIN)).toISOString() };
    const asked: FreightOverdue = { expectedAt: told.expectedAt, askedAt: told.askedAt };
    const three = at(ASK_AFTER_MIN + TELL_AFTER_ASK_MIN);
    expect(forStaff(undefined, overdueAt(f(), drive, three))).toBe(false);
    expect(forStaff(asked, overdueAt(f(asked), drive, three))).toBe(false);
    expect(forStaff(told, overdueAt(f(told), drive, three))).toBe(true);
    // Held to another arrival since (a border, a break): the steps are due again, and staff wait for them.
    expect(forStaff(told, overdueAt(f(told), drive + 90 * MIN, three))).toBe(false);
    // The driver said when it comes: nobody's case until that time has gone, and the two steps after it.
    const until = three + 60 * MIN;
    const word: FreightOverdue = { expectedAt: new Date(until).toISOString(), said: { when: 'hour', at: new Date(three).toISOString(), until: new Date(until).toISOString() } };
    expect(forStaff(word, overdueAt(f(word), drive, until + 60 * MIN))).toBe(false);
    // A day gone, whatever was kept: the sweep may not have run.
    expect(forStaff(undefined, overdueAt(f(), drive, at(STAFF_AFTER_H * 60)))).toBe(true);
  });

  it('comes back to staff two and a half hours after the time a driver gave, as the console says (tower.reach.howHint)', () => {
    expect(BACK_AFTER_WORD_MIN).toBe(150);
  });

  it('a longer trip is asked about later: a quarter of it, and a night’s rest for each nine hours of driving', () => {
    const four = picked + 8 * 60 * MIN;
    expect(overdueAt(f(), four, four).askAfterMin).toBe(120);
    const twelve = picked + 12 * 60 * MIN;
    expect(overdueAt(f(), twelve, twelve).askAfterMin).toBe(180 + REST_MIN);
  });

  it('the driver’s word is the new time: held to that, asked again half an hour after it, and the ladder starts anew', () => {
    const saidAt = at(90);
    const until = untilOf('hour', saidAt);
    expect(until).toBe(saidAt + 60 * MIN);
    const kept: FreightOverdue = { expectedAt: new Date(until).toISOString(), said: { when: 'hour', at: new Date(saidAt).toISOString(), until: new Date(until).toISOString() } };
    const o = (now: number) => overdueAt(f(kept), drive, now);
    expect(o(saidAt).lateMin).toBe(-60);
    expect(overdueSteps(kept, o(until + (ASK_AFTER_WORD_MIN - 1) * MIN), until + (ASK_AFTER_WORD_MIN - 1) * MIN)).toBeUndefined();
    const again = overdueSteps(kept, o(until + ASK_AFTER_WORD_MIN * MIN), until + ASK_AFTER_WORD_MIN * MIN)!;
    expect(again.steps).toEqual(['ask']);
    // What the driver said is kept: a second question does not wipe the first answer.
    expect(again.keep.said).toEqual(kept.said);
  });

  it('“later today” and “tomorrow” are eight in the evening where it is going, on that place’s own clock', () => {
    // 10:00 in Amsterdam (09:00 UTC in December): 20:00 there is 19:00 UTC.
    const morning = Date.parse('2026-12-22T09:00:00Z');
    expect(new Date(untilOf('today', morning, 'NL')).toISOString()).toBe('2026-12-22T19:00:00.000Z');
    expect(new Date(untilOf('tomorrow', morning, 'NL')).toISOString()).toBe('2026-12-23T19:00:00.000Z');
    // Kampala is three hours ahead of UTC: 20:00 there is 17:00 UTC.
    expect(new Date(untilOf('today', morning, 'UG')).toISOString()).toBe('2026-12-22T17:00:00.000Z');
    // Said at half past eight in the evening: before the day is out, never a time already gone.
    const evening = Date.parse('2026-12-22T19:30:00Z');
    expect(new Date(untilOf('today', evening, 'NL')).toISOString()).toBe('2026-12-22T22:59:00.000Z');
  });

  it('the load says so to both its sides: late from a quarter of an hour, asked while the driver has not said, and their word', () => {
    expect(lateView(f(), overdueAt(f(), drive, at(LATE_SHOWN_AFTER_MIN - 1)))).toBeUndefined();
    expect(lateView(f(), overdueAt(f(), drive, at(LATE_SHOWN_AFTER_MIN)))).toEqual({ expectedAt: new Date(drive).toISOString(), late: true });
    const asked = f({ expectedAt: new Date(drive).toISOString(), askedAt: new Date(at(60)).toISOString() });
    expect(lateView(asked, overdueAt(asked, drive, at(70)))).toMatchObject({ late: true, asked: true });
    // On its way to a time the driver gave: not late, and what they said is there to read.
    const until = new Date(at(200)).toISOString();
    const word = f({ expectedAt: until, said: { when: 'hour', at: new Date(at(140)).toISOString(), until } });
    expect(lateView(word, overdueAt(word, drive, at(150)))).toEqual({ expectedAt: until, late: false, said: { when: 'hour', at: new Date(at(140)).toISOString() } });
  });
});
