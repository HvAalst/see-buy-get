/**
 * 2026-12-18 — THE TESTS RUN WITH THE CLOCK MOVED FORWARD (a jest setup file: package.json `jest.setupFiles`; since 2026-12-27 also of the
 * end-to-end tests, jest-e2e.json, and of the apps' tests, frontend/src/test-setup.ts).
 *
 * A test that wrote a fixed day and let the code read today's clock passed for weeks, then failed the day today passed the day it wrote
 * (buyer-return.service.spec.ts, 2026-12-18). The common practice against such time bombs: now and then run the tests with the clock
 * moved forward, so a test that only holds near the day it was written fails on that run, long before the calendar gets there. The
 * scheduled workflow `.github/workflows/clock-ahead.yml` does it every week, 400 days ahead.
 *
 * With `SBG_TEST_DAYS_AHEAD` set to a number of days, ONLY Date is moved: Date.now(), `new Date()` and `Date()` read that many days ahead
 * of the real clock. Every timer is left as it is. Without it, nothing changes. A test that fakes timers itself takes over as before.
 *
 * 2026-12-27 — Date itself, not jest's fake timers: theirs moves on by an interval, so it stood still while a test waited without
 * letting go (one-writer.spec.ts), that wait never ended, and no weekly run had ever finished.
 */

/** Puts a Date in `scope` that reads `days` ahead of its real one. Gives back what puts the real one back. */
export function moveDateAhead(days: number, scope: { Date: DateConstructor } = globalThis): () => void {
  const Real = scope.Date;
  const now = (): number => Real.now() + days * 86_400_000;
  function Ahead(...args: unknown[]): unknown {
    if (!new.target) return new Real(now()).toString();
    const self = new.target as unknown;
    return Reflect.construct(Real, args.length ? args : [now()], self === Ahead ? Real : (self as DateConstructor));
  }
  // The same prototype: a day made before the clock moved is a Date after it, and the other way round.
  Object.defineProperty(Ahead, 'prototype', { value: Real.prototype });
  Object.defineProperty(Ahead, 'name', { value: 'Date' });
  scope.Date = Object.assign(Ahead, { now, parse: Real.parse, UTC: Real.UTC }) as unknown as DateConstructor;
  return () => {
    scope.Date = Real;
  };
}

/** The days asked for, or nothing: a whole number, positive. */
export function daysAheadOf(raw: string | undefined): number | undefined {
  const n = Number((raw ?? '').trim());
  return raw && Number.isInteger(n) && n > 0 ? n : undefined;
}

const days = daysAheadOf(process.env.SBG_TEST_DAYS_AHEAD);
if (days) moveDateAhead(days);
