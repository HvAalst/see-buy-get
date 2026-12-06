import { GlosError } from '../../foundation/http/glos-error';
import { ID_MISS_COUNTER_TOLD_AT, IdMissCounters } from './id-miss-counters';

/**
 * 2026-12-06 — NUMBERS TYPED AT A SHOP OR HUB THAT WERE NOT THE DRIVER'S, COUNTED FOR THE COUNTER TOO (the owner: "fix as
 * recommended", the fifth): the fifth different driver of a counter's day tells staff its name and how many drivers, until
 * one of them has looked into it. Never a number, never which drivers.
 */
describe('numbers typed at a shop or hub that were not the driver’s, counted for the counter', () => {
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;
  const t0 = Date.parse('2026-12-06T08:00:00.000Z');
  const iso = (ms: number) => new Date(ms).toISOString();
  const SHOP = { did: 'did:glos:shop-mawe', name: 'Mawe Shop', kind: 'shop' as const, country: 'KE' };
  const HUB = { did: 'did:glos:hub-thika', name: 'Thika Hub', kind: 'hub' as const, country: 'KE' };
  const refusal = (fn: () => unknown): GlosError => {
    try {
      fn();
    } catch (e) {
      return e as GlosError;
    }
    throw new Error('not refused');
  };
  let counters: IdMissCounters;
  beforeEach(() => {
    counters = new IdMissCounters(DAY, HOUR);
  });
  const missFor = (place: typeof SHOP | typeof HUB, drivers: string[], from: number) => drivers.forEach((d, i) => counters.missed(place, `did:glos:${d}`, from + i * MINUTE));

  it('tells staff at the fifth different driver of a day: the counter’s name, which it is, where, and how many — never a driver', () => {
    expect(ID_MISS_COUNTER_TOLD_AT).toBe(5);
    missFor(SHOP, ['d0', 'd1', 'd2', 'd3'], t0);
    // The same driver again is not another driver.
    counters.missed(SHOP, 'did:glos:d0', t0 + 10 * MINUTE);
    expect(counters.cases()).toEqual([]);
    counters.missed(SHOP, 'did:glos:d4', t0 + 20 * MINUTE);
    expect(counters.cases()).toEqual([{ did: SHOP.did, name: 'Mawe Shop', kind: 'shop', country: 'KE', drivers: 5, since: iso(t0), toldAt: iso(t0 + 20 * MINUTE) }]);
    expect(JSON.stringify(counters.cases())).not.toMatch(/did:glos:d\d/);
    // More drivers that day add to what waits, each once; staff are not told again that day.
    counters.missed(SHOP, 'did:glos:d5', t0 + 30 * MINUTE);
    counters.missed(SHOP, 'did:glos:d5', t0 + 31 * MINUTE);
    expect(counters.cases()[0]).toMatchObject({ drivers: 6, toldAt: iso(t0 + 20 * MINUTE) });
    // Another counter's are its own.
    missFor(HUB, ['d0', 'd1', 'd2', 'd3'], t0);
    expect(counters.cases().map((c) => c.did)).toEqual([SHOP.did]);
    expect(counters.stepsOf(SHOP.did)).toEqual([{ act: 'told', at: iso(t0 + 20 * MINUTE), drivers: 5 }]);
  });

  it('counts a day from its first: five drivers over more than a day tell nobody, and a day that ran out is let go', () => {
    missFor(SHOP, ['d0', 'd1', 'd2', 'd3'], t0);
    counters.missed(SHOP, 'did:glos:d4', t0 + DAY);
    expect(counters.cases()).toEqual([]);
    // A new day began at that fifth: three more drivers make four, and nobody is told.
    missFor(SHOP, ['d5', 'd6', 'd7'], t0 + DAY + MINUTE);
    expect(counters.cases()).toEqual([]);
    counters.letGoOfOldDays(t0 + 2 * DAY);
    counters.missed(SHOP, 'did:glos:d8', t0 + 2 * DAY + MINUTE);
    expect(counters.cases()).toEqual([]);
  });

  it('takes a slip of the finger back — the right number for that driver at that counter within the hour — while staff were not told', () => {
    missFor(SHOP, ['d0', 'd1', 'd2', 'd3'], t0);
    // At another counter, or for another driver: nothing taken back.
    counters.matched(HUB.did, 'did:glos:d3', t0 + 30 * MINUTE);
    counters.matched(SHOP.did, 'did:glos:d9', t0 + 30 * MINUTE);
    // At the same counter, for that driver, within the hour: taken back.
    counters.matched(SHOP.did, 'did:glos:d3', t0 + 30 * MINUTE);
    counters.missed(SHOP, 'did:glos:d4', t0 + 31 * MINUTE);
    expect(counters.cases()).toEqual([]);
    // Older than the hour: kept.
    counters.matched(SHOP.did, 'did:glos:d0', t0 + 2 * HOUR);
    counters.missed(SHOP, 'did:glos:d5', t0 + 2 * HOUR + MINUTE);
    expect(counters.cases()[0]).toMatchObject({ drivers: 5 });
    // Once staff were told, nothing is taken back.
    counters.matched(SHOP.did, 'did:glos:d5', t0 + 2 * HOUR + 2 * MINUTE);
    expect(counters.cases()[0]).toMatchObject({ drivers: 5 });
  });

  it('a later day tells staff again while nobody has looked: each driver counted once, from the first day', () => {
    missFor(SHOP, ['d0', 'd1', 'd2', 'd3', 'd4'], t0);
    const day2 = t0 + DAY + HOUR;
    missFor(SHOP, ['d0', 'd1', 'd2', 'd7', 'd8'], day2);
    expect(counters.cases()[0]).toMatchObject({ drivers: 7, since: iso(t0), toldAt: iso(day2 + 4 * MINUTE) });
    expect(counters.stepsOf(SHOP.did).map((s) => [s.act, s.drivers])).toEqual([
      ['told', 5],
      ['told', 5],
    ]);
  });

  it('is taken off the list only with what was found — trimmed — and counting starts again; what was found shows when it comes back', () => {
    missFor(SHOP, ['d0', 'd1', 'd2', 'd3', 'd4'], t0);
    expect(refusal(() => counters.seen(SHOP.did, '   ', 'Amina', t0 + HOUR))).toMatchObject({ code: 'REASON_REQUIRED' });
    expect(refusal(() => counters.seen(HUB.did, 'Spoke to them', 'Amina', t0 + HOUR))).toMatchObject({ code: 'INVALID_STATE' });
    expect(counters.cases()).toHaveLength(1);
    counters.seen(SHOP.did, '  A new clerk typed the number on the wrong line; shown how.  ', 'Amina', t0 + HOUR);
    expect(counters.cases()).toEqual([]);
    expect(refusal(() => counters.seen(SHOP.did, 'Again', 'Amina', t0 + HOUR))).toMatchObject({ code: 'INVALID_STATE' });
    // From nothing: the same day's next four tell nobody, the fifth does — with what was found before.
    missFor(SHOP, ['d5', 'd6', 'd7', 'd8'], t0 + HOUR + MINUTE);
    expect(counters.cases()).toEqual([]);
    counters.missed(SHOP, 'did:glos:d9', t0 + 2 * HOUR);
    expect(counters.cases()[0]).toMatchObject({ drivers: 5, since: iso(t0 + HOUR + MINUTE), before: [{ act: 'seen', at: iso(t0 + HOUR), drivers: 5, by: 'Amina', reason: 'A new clerk typed the number on the wrong line; shown how.' }] });
    expect(counters.stepsOf(SHOP.did).map((s) => s.act)).toEqual(['told', 'seen', 'told']);
  });

  it('hands out its number only while it waits: each look a step kept with the counter, by who asked, never the number', () => {
    // 2026-12-06 — "Call the shop" or "Call the hub" on the console's list (the owner: "fix all as recommended", the second).
    expect(counters.waiting(SHOP.did)).toBe(false);
    expect(refusal(() => counters.called(SHOP.did, 'shop', 'Amina', t0))).toMatchObject({ code: 'INVALID_STATE' });
    missFor(SHOP, ['d0', 'd1', 'd2', 'd3', 'd4'], t0);
    expect(counters.waiting(SHOP.did)).toBe(true);
    expect(counters.waiting(HUB.did)).toBe(false);
    counters.called(SHOP.did, 'shop', 'Amina', t0 + HOUR);
    expect(counters.stepsOf(SHOP.did)[0]).toEqual({ act: 'called', at: iso(t0 + HOUR), drivers: 5, by: 'Amina', reach: 'shop' });
    // A call is not looking into it: it stays on the list, and only what was found stands under the row.
    expect(counters.cases()).toHaveLength(1);
    expect(counters.cases()[0]).not.toHaveProperty('before');
    counters.seen(SHOP.did, 'Spoke to the owner: the clerk read the wrong line.', 'Amina', t0 + 2 * HOUR);
    expect(counters.waiting(SHOP.did)).toBe(false);
    expect(refusal(() => counters.called(SHOP.did, 'shop', 'Juma', t0 + 3 * HOUR))).toMatchObject({ code: 'INVALID_STATE' });
    expect(counters.stepsOf(SHOP.did).map((s) => s.act)).toEqual(['seen', 'called', 'told']);
  });

  it('a driver who closed their account is no longer named in what is kept, and what was counted stays', () => {
    missFor(SHOP, ['d0', 'd1', 'd2', 'd3', 'd4'], t0);
    counters.missed(HUB, 'did:glos:d0', t0);
    counters.forgetDriver('did:glos:d0');
    const kept = counters as unknown as { days: Map<string, unknown>; open: Map<string, unknown> };
    expect(JSON.stringify([...kept.days.values(), ...kept.open.values()])).not.toContain('did:glos:d0');
    expect(counters.cases()[0]).toMatchObject({ drivers: 5 });
    // Somebody nobody can name is still one driver: a later miss for another driver adds one.
    counters.missed(SHOP, 'did:glos:d6', t0 + HOUR);
    expect(counters.cases()[0]).toMatchObject({ drivers: 6 });
  });
});
