import { daysAheadOf, moveDateAhead } from '../test/days-ahead';

/*
 * 2026-12-18 — THE TESTS WITH THE CLOCK MOVED FORWARD (test/days-ahead.ts, .github/workflows/clock-ahead.yml): Date alone is moved, and
 * runs on at the real pace; every timer is left as it is.
 */
describe('the unit tests, run with the clock moved forward', () => {
  let back: (() => void) | undefined;
  afterEach(() => {
    back?.();
    back = undefined;
  });

  it('moves Date only: now, new Date() and Date() read the days ahead; every timer is the real one', () => {
    const real = { setTimeout, setInterval, setImmediate };
    const before = Date.now();
    back = moveDateAhead(400);
    const moved = Date.now();
    expect(moved - before).toBeGreaterThanOrEqual(400 * 86_400_000);
    expect(moved - before).toBeLessThan(400 * 86_400_000 + 60_000);
    expect(Math.abs(new Date().getTime() - moved)).toBeLessThan(1_000);
    expect(Math.abs(Date.parse(Date()) - moved)).toBeLessThan(2_000);
    expect({ setTimeout, setInterval, setImmediate }).toEqual(real);
  });

  it('runs on while a test waits without letting go: such a wait ends (2026-12-27: it never did, and no weekly run ever finished)', () => {
    back = moveDateAhead(400);
    const until = Date.now() + 15;
    let turns = 0;
    while (Date.now() < until && turns < 1e9) turns += 1;
    expect(Date.now()).toBeGreaterThanOrEqual(until);
  });

  it('is a Date in every other way: a day written is that day, one made before is still one, and the real clock comes back', () => {
    const made = new Date(0);
    const Real = Date;
    back = moveDateAhead(400);
    expect(new Date('2026-12-18T00:00:00.000Z').toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(new Date(2026, 0, 2).getDate()).toBe(2);
    expect(Date.UTC(2026, 0, 1)).toBe(Real.UTC(2026, 0, 1));
    expect(made instanceof Date).toBe(true);
    expect(new Date() instanceof Real).toBe(true);
    class Day extends Date {}
    expect(new Day() instanceof Day).toBe(true);
    // A test that sets the clock itself still does, and gives it back.
    const spy = jest.spyOn(Date, 'now').mockReturnValue(5);
    expect(Date.now()).toBe(5);
    spy.mockRestore();
    expect(Date.now()).toBeGreaterThan(Real.now());
    back();
    expect(Date).toBe(Real);
  });

  it('reads the days asked for only as a whole number above nought; nothing else moves anything', () => {
    expect(daysAheadOf('400')).toBe(400);
    expect(daysAheadOf(' 7 ')).toBe(7);
    for (const raw of [undefined, '', '0', '-3', '1.5', 'soon']) expect(daysAheadOf(raw)).toBeUndefined();
  });
});
