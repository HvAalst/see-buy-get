/**
 * 2026-12-18 — THE TESTS RUN WITH THE CLOCK MOVED FORWARD (a jest setup file: package.json `jest.setupFiles`).
 *
 * A test that wrote a fixed day and let the code read today's clock passed for weeks, then failed the day today passed the day it wrote
 * (buyer-return.service.spec.ts, 2026-12-18). The common practice against such time bombs: now and then run the tests with the clock
 * moved forward, so a test that only holds near the day it was written fails on that run, long before the calendar gets there. The
 * scheduled workflow `.github/workflows/clock-ahead.yml` does it every week, 400 days ahead.
 *
 * With `SBG_TEST_DAYS_AHEAD` set to a number of days, ONLY Date is moved: Date.now() and `new Date()` read that many days ahead and go on
 * running at the real pace. Every timer is left as it is (setTimeout, setInterval, setImmediate, nextTick, queueMicrotask, hrtime,
 * performance), so nothing waits differently. Without it, nothing changes. A test that fakes timers itself takes over as before.
 */

/** Every timer the fake clock would otherwise take over: none of them is touched. */
export const TIMERS_LEFT_ALONE = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'requestAnimationFrame',
  'cancelAnimationFrame',
  'requestIdleCallback',
  'cancelIdleCallback',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
] as const;

/** The jest object, as far as this needs it. */
type FakeClock = Pick<typeof jest, 'useFakeTimers'>;

/** Moves Date `days` ahead of the real clock, running on at the real pace; nothing else. */
export function moveDateAhead(clock: FakeClock, days: number): void {
  clock.useFakeTimers({ now: Date.now() + days * 86_400_000, advanceTimers: true, doNotFake: [...TIMERS_LEFT_ALONE] } as Parameters<FakeClock['useFakeTimers']>[0]);
}

/** The days asked for, or nothing: a whole number, positive. */
export function daysAheadOf(raw: string | undefined): number | undefined {
  const n = Number((raw ?? '').trim());
  return raw && Number.isInteger(n) && n > 0 ? n : undefined;
}

const days = daysAheadOf(process.env.SBG_TEST_DAYS_AHEAD);
if (days) moveDateAhead(jest, days);
