import { dayStartOf, withRest } from './shift-breaks';
import { hoursOnShiftSince, weeklyRestUntil } from './shift-week';
import { shiftsToCsv } from './shift-export';
import { jobCurrencyOf } from './load-money';
import { driverJobRowOf, driverJobsSummaryOf } from './dispatch.service';
import type { Assignment, ShiftBreak } from './fleet.types';
import type { Freight } from './dispatch.types';

/**
 * 2026-12-23 — A NIGHT'S REST ON A SHIFT THAT STAYED OPEN starts a new working day (the owner: "the warning message didn't disappear while
 * the shift is open again"; shift-breaks.ts dayStartOf). The rule alone; test/rest-on-an-open-shift.e2e-spec.ts has it over the wire.
 */
const H = 3_600_000;
const T0 = Date.parse('2026-12-22T21:00:00.000Z');
const at = (h: number) => new Date(T0 + h * H).toISOString();
const brk = (from: number, to: number, more: Partial<ShiftBreak> = {}): ShiftBreak => ({ from: at(from), until: at(to), ...more });

describe('when the working day began on a shift', () => {
  it('is its start, whatever breaks were taken, until a rest is kept on it; then that rest’s end, the last of them', () => {
    expect(dayStartOf({ startedAt: at(0) })).toBe(at(0));
    expect(dayStartOf({ startedAt: at(0), breaks: [brk(4, 5, { endedAt: at(5) })] })).toBe(at(0));
    const one = withRest([], T0 + 10 * H, T0 + 20 * H, 'stood');
    expect(dayStartOf({ startedAt: at(0), breaks: one })).toBe(at(20));
    expect(dayStartOf({ startedAt: at(0), breaks: withRest(one, T0 + 30 * H, T0 + 40 * H, 'said') })).toBe(at(40));
  });

  it('a break inside the rest is part of it, and one that ran into it stops where it begins: no minute is counted twice', () => {
    const kept = withRest([brk(2, 2.5), brk(9.5, 10.5), brk(11, 11.5)], T0 + 10 * H, T0 + 20 * H, 'stood');
    expect(kept).toEqual([brk(2, 2.5), brk(9.5, 10.5, { endedAt: at(10) }), brk(10, 20, { endedAt: at(20), rest: 'stood' })]);
    // Fourteen hours on shift, less half an hour, half an hour and ten hours.
    expect(hoursOnShiftSince([{ startedAt: at(0), breaks: kept }], T0, T0 + 24 * H)).toBe(13);
    // Longer an hour on: the same rest, not a second one.
    expect(withRest(kept, T0 + 10 * H, T0 + 21 * H, 'stood').filter((b) => b.rest)).toEqual([brk(10, 21, { endedAt: at(21), rest: 'stood' })]);
  });

  it('counts towards the weekly rest as a gap between two shifts does', () => {
    const shift = (breaks: ShiftBreak[]) => [{ startedAt: at(0), endedAt: at(60), breaks }];
    const before = [{ startedAt: at(-20), endedAt: at(-10) }, { startedAt: at(-200), endedAt: at(-190) }, { startedAt: at(-160), endedAt: at(-30) }];
    expect(weeklyRestUntil([...before, ...shift([])], 45, T0 + 61 * H)).toBe(T0 + 105 * H);
    expect(weeklyRestUntil([...before, ...shift(withRest([], T0 + 5 * H, T0 + 51 * H, 'said'))], 45, T0 + 61 * H)).toBeUndefined();
  });

  it('is a row of its own in the downloads, said to be a rest and how it is known', () => {
    const shift = { assignmentId: 'a1', driverDid: 'd', vehicleId: 'v', status: 'ended', startedAt: at(0), endedAt: at(24), breaks: withRest([brk(2, 3)], T0 + 10 * H, T0 + 20 * H, 'stood') } as Assignment;
    const csv = shiftsToCsv({ shifts: [shift], plateOf: () => 'TEST-1' });
    expect(csv).toMatch(/Rest \(a new working day after it\),.*The vehicle stood still and no work was done/);
    expect(csv.match(/^"?Break/gm)).toHaveLength(1);
    expect(shiftsToCsv({ shifts: [{ ...shift, breaks: withRest([], T0 + 10 * H, T0 + 20 * H, 'said') }], plateOf: () => 'TEST-1' })).toContain('Said by the driver');
  });
});

describe('the money a job stands in (the owner’s phone: "7.00", and of what money was not said)', () => {
  const load = (more: Partial<Freight>) => ({ freightId: 'f', code: 'FRT-9', status: 'in_transit', lockedPrice: 7, pickupCountry: 'NL', ...more }) as Freight;
  it('where the shipper pays, the carriage price’s own; else what was frozen at the claim, and nothing where nothing was', () => {
    expect(jobCurrencyOf(load({ settlement: 'between_parties' }))).toBe('EUR');
    expect(jobCurrencyOf(load({ settlement: 'between_parties', postedCurrency: 'BGN' }))).toBe('BGN');
    expect(jobCurrencyOf(load({ settlement: 'between_parties', postedCurrency: 'BGN', lockedCurrency: 'KES' }))).toBe('BGN');
    expect(jobCurrencyOf(load({ lockedCurrency: 'KES' }))).toBe('KES');
    expect(jobCurrencyOf(load({}))).toBeUndefined();
    expect(driverJobRowOf(load({ settlement: 'between_parties' })).currency).toBe('EUR');
  });
  it('and their sum says it where it is one', () => {
    const eur = load({ settlement: 'between_parties' });
    expect(driverJobsSummaryOf([eur, eur])).toMatchObject({ earned: 14, currency: 'EUR' });
    expect(driverJobsSummaryOf([eur, load({ lockedCurrency: 'KES' })]).currency).toBeUndefined();
    expect(driverJobsSummaryOf([eur, load({})]).currency).toBeUndefined();
    expect(driverJobsSummaryOf([]).currency).toBeUndefined();
  });
});
