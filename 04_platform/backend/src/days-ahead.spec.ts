import { daysAheadOf, moveDateAhead, TIMERS_LEFT_ALONE } from '../test/days-ahead';

/*
 * 2026-12-18 — THE TESTS WITH THE CLOCK MOVED FORWARD (test/days-ahead.ts, .github/workflows/clock-ahead.yml): Date alone is moved, and
 * runs on at the real pace; every timer is left as it is.
 */
describe('the unit tests, run with the clock moved forward', () => {
  afterEach(() => jest.useRealTimers());

  it('moves Date only: now and new Date() read the days ahead and run on; every timer is the real one', async () => {
    const realSetTimeout = setTimeout;
    const realSetInterval = setInterval;
    const realImmediate = setImmediate;
    const before = Date.now();
    moveDateAhead(jest, 400);
    const moved = Date.now();
    expect(moved - before).toBeGreaterThanOrEqual(400 * 86_400_000);
    expect(moved - before).toBeLessThan(400 * 86_400_000 + 60_000);
    expect(Math.abs(new Date().getTime() - moved)).toBeLessThan(1_000);
    // The timers are the ones the test started with, and a real wait takes as long as it says.
    expect(setTimeout).toBe(realSetTimeout);
    expect(setInterval).toBe(realSetInterval);
    expect(setImmediate).toBe(realImmediate);
    await new Promise((r) => setTimeout(r, 30));
    // Date runs on at the real pace (advanceTimers): never frozen at the moment it was moved.
    expect(Date.now()).toBeGreaterThan(moved);
    // A day written in a test is still that day.
    expect(new Date('2026-12-18T00:00:00.000Z').toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(TIMERS_LEFT_ALONE).toEqual(expect.arrayContaining(['setTimeout', 'setInterval', 'setImmediate', 'nextTick', 'queueMicrotask', 'hrtime', 'performance']));
  });

  it('reads the days asked for only as a whole number above nought; nothing else moves anything', () => {
    expect(daysAheadOf('400')).toBe(400);
    expect(daysAheadOf(' 7 ')).toBe(7);
    for (const raw of [undefined, '', '0', '-3', '1.5', 'soon']) expect(daysAheadOf(raw)).toBeUndefined();
  });
});
