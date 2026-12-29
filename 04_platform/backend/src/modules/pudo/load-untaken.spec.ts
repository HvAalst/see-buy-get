import type { Freight } from './dispatch.types';
import { raisesOf, roundedUp, untakenClock, untakenStep, UNTAKEN_AGAIN_H, UNTAKEN_BEFORE_PICKUP_H, UNTAKEN_DUE_H, UNTAKEN_LEAST_H, UNTAKEN_NO_DAY_H } from './load-untaken';

/**
 * A LOAD NO DRIVER TAKES (2026-12-29, the owner: "Build all three"). Whoever sent it is told twice, each once: while something can still be
 * done, and when its hour has come. Changed, it is another offer, and its clock starts anew.
 */
describe('a load that no driver takes', () => {
  const H = 3_600_000;
  const posted = Date.parse('2026-12-20T09:00:00Z');
  const iso = (ms: number) => new Date(ms).toISOString();
  const load = (over: Partial<Freight> = {}) => ({ status: 'available', createdAt: iso(posted), allowEarlyClaim: true, ...over }) as Freight;
  /** What is said at each hour after it was posted, keeping what was said as the load does. */
  const said = (f: Freight, hours: number[]) =>
    hours.flatMap((h) => {
      const due = untakenStep(f, posted + h * H);
      if (due) f.untaken = due.keep;
      return due ? [`${h}:${due.step}`] : [];
    });

  it('with no day named: after a day, and again after three', () => {
    expect(said(load(), [1, UNTAKEN_NO_DAY_H - 1, UNTAKEN_NO_DAY_H, 30, UNTAKEN_AGAIN_H - 1, UNTAKEN_AGAIN_H, 100, 500])).toEqual([`${UNTAKEN_NO_DAY_H}:first`, `${UNTAKEN_AGAIN_H}:again`]);
  });

  it('with a day: a day before it is to be picked up, and when that hour has come', () => {
    const f = load({ status: 'scheduled', scheduledPickupAt: iso(posted + 100 * H) });
    expect(said(f, [10, 100 - UNTAKEN_BEFORE_PICKUP_H - 1, 100 - UNTAKEN_BEFORE_PICKUP_H, 90, 100, 101, 200])).toEqual([`${100 - UNTAKEN_BEFORE_PICKUP_H}:first`, '100:again']);
  });

  it('posted shortly before its hour: drivers see it first for two hours, and the two are never said at once', () => {
    const f = load({ status: 'scheduled', scheduledPickupAt: iso(posted + 3 * H) });
    expect(said(f, [0, 1, UNTAKEN_LEAST_H, 3, 4, 5])).toEqual([`${UNTAKEN_LEAST_H}:first`, '4:again']);
  });

  it('one no driver may take before its day is not called untaken before drivers could take it', () => {
    const f = load({ status: 'scheduled', allowEarlyClaim: false, scheduledPickupAt: iso(posted + 50 * H) });
    expect(said(f, [26, 49, 51, 50 + UNTAKEN_DUE_H, 60, 74, 80])).toEqual([`${50 + UNTAKEN_DUE_H}:first`, '74:again']);
  });

  it('found late, after a stop of the server: said once, in the words of that moment', () => {
    expect(said(load(), [400, 401])).toEqual(['400:again']);
  });

  it('offered again, or handed back by its driver: another offer, told of anew', () => {
    const f = load();
    expect(said(f, [24])).toEqual(['24:first']);
    f.untaken = { offeredAt: iso(posted + 30 * H) };
    expect(said(f, [31, 53, 54, 102])).toEqual(['54:first', '102:again']);
    const back = load({ handBacks: [{ at: iso(posted + 20 * H) }] as never });
    expect(said(back, [24, 43, 44])).toEqual(['44:first']);
    // Told before it was handed back: that was about another offer.
    const twice = load({ untaken: { toldAt: iso(posted + 24 * H) }, handBacks: [{ at: iso(posted + 40 * H) }] as never });
    expect(said(twice, [60, 64])).toEqual(['64:first']);
  });

  it('is not a matter of drivers where one has it, or none may take it', () => {
    const since = (over: Partial<Freight>) => untakenClock(load(over));
    expect(since({})).toBeDefined();
    for (const status of ['ordered', 'claimed', 'in_transit', 'delivered', 'cancelled'] as const) expect(since({ status })).toBeUndefined();
    for (const over of [{ contract: {} }, { returnOf: {} }, { waitsForRail: {} }, { waitsForRelease: {} }, { payHold: {} }, { held: {} }]) expect(since(over as never)).toBeUndefined();
  });

  it('names two figures a person would say, always above what it pays', () => {
    expect([4_510, 4_500, 49.5, 101, 7].map(roundedUp)).toEqual([4_600, 4_500, 50, 110, 7]);
    expect(raisesOf(4_500)).toEqual([5_000, 5_700]);
    expect(raisesOf(100)).toEqual([110, 130]);
    expect(raisesOf(1)).toEqual([2, 3]);
    expect(raisesOf(undefined)).toEqual([]);
    for (const most of [0.5, 3, 9.99, 85, 999, 12_345, 1_000_000]) {
      const [one, two] = raisesOf(most);
      expect(one).toBeGreaterThan(most);
      expect(two).toBeGreaterThan(one);
    }
  });
});
