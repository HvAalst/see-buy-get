import { describe, expect, it } from 'vitest';
import type { RateView } from './exchangeRates';
import { askReady, daysThatFit, draftOf, figureReady, handWants, knownRate, lastDayOf, linesFor, linkFits, perBaseOf, rateStepToOpen, rateSteps, slipOf, worthOf } from './exchangeRateSteps';

/*
 * 2027-01-01 — AN EXCHANGE RATE SET BY HAND, STEP BY STEP (the owner: "Build the exchange rates first"). The traps found by walking it, each
 * held with the figures of that day: 1 US dollar was 129.94 KES, 162.03 ETB and 0.94269 EUR.
 */
const EURO = 0.94269;
const NOW = Date.parse('2027-01-01T02:00:00Z');
const daily = (currency: string, perBase: number, over: Partial<RateView> = {}): RateView => ({ currency, countries: ['KE'], paysIn: ['KE'], perBase, from: 'central_banks', day: '2026-12-31', at: '2027-01-01T00:00:00Z', old: false, daily: { perBase, day: '2026-12-31', from: 'central_banks' }, changes: [], ...over });
const hand = (over: Partial<NonNullable<RateView['hand']>> = {}) => ({ askedBy: 'Amina', approvedBy: 'Brian', at: '2027-01-01T00:00:00Z', reason: 'Our bank sells at this', ...over });

describe('the line a bank writes', () => {
  it('a bank in Europe writes what its own money is worth in dollars; one in Africa what a dollar and a euro are worth in its own', () => {
    expect(linesFor('EUR', EURO, EURO)).toEqual([{ one: 'EUR', in: 'USD' }, { one: 'USD', in: 'EUR' }]);
    expect(linesFor('GBP', 0.78588, EURO)).toEqual([{ one: 'GBP', in: 'USD' }, { one: 'USD', in: 'GBP' }, { one: 'EUR', in: 'GBP' }]);
    expect(linesFor('KES', 129.94, EURO)).toEqual([{ one: 'USD', in: 'KES' }, { one: 'EUR', in: 'KES' }]);
    // Without a rate for the euro, nothing can be turned round through it.
    expect(linesFor('KES', 129.94, undefined)).toEqual([{ one: 'USD', in: 'KES' }]);
    // No rate yet: it may be written either way.
    expect(linesFor('XAF', undefined, EURO)).toHaveLength(3);
  });

  it('each comes to how many of the currency one dollar buys', () => {
    expect(perBaseOf({ one: 'USD', in: 'KES' }, 130, 'KES', EURO)).toBe(130);
    expect(perBaseOf({ one: 'EUR', in: 'KES' }, 137.8, 'KES', EURO)).toBeCloseTo(129.903, 3);
    expect(perBaseOf({ one: 'EUR', in: 'USD' }, 1.0608, 'EUR', EURO)).toBeCloseTo(0.94268, 4);
    expect(perBaseOf({ one: 'EUR', in: 'KES' }, 137.8, 'KES', undefined)).toBeUndefined();
    expect(perBaseOf({ one: 'USD', in: 'KES' }, 0, 'KES', EURO)).toBeUndefined();
  });
});

describe('what is most likely wrong with a figure', () => {
  const kes = (is: number, line = { one: 'USD', in: 'KES' }) => slipOf(line, is, 'KES', 129.94, EURO);
  it('the euro’s line taken for the dollar’s, too near for the old form to say a word, and the other way round', () => {
    expect(kes(137.8)).toEqual({ kind: 'line', line: { one: 'EUR', in: 'KES' } });
    expect(kes(129.5, { one: 'EUR', in: 'KES' })).toEqual({ kind: 'line', line: { one: 'USD', in: 'KES' } });
  });
  it('the euro turned the wrong way round', () => {
    expect(slipOf({ one: 'USD', in: 'EUR' }, 1.0608, 'EUR', EURO, EURO)).toEqual({ kind: 'line', line: { one: 'EUR', in: 'USD' } });
    expect(slipOf({ one: 'EUR', in: 'USD' }, 0.9427, 'EUR', EURO, EURO)).toEqual({ kind: 'line', line: { one: 'USD', in: 'EUR' } });
  });
  it('a slipped comma, also where the figure itself is a good deal from the rate we know', () => {
    expect(kes(1299.4)).toEqual({ kind: 'comma', times: 10, above: true });
    expect(kes(14.5)).toEqual({ kind: 'comma', times: 10, above: false });
    expect(slipOf({ one: 'USD', in: 'MWK' }, 1.734, 'MWK', 1734.39, EURO)).toEqual({ kind: 'comma', times: 1000, above: false });
  });
  it('a long way off is said; near, or with nothing to hold it against, nothing is', () => {
    expect(kes(160)).toEqual({ kind: 'far' });
    expect([kes(130), kes(133.5), slipOf({ one: 'USD', in: 'KES' }, 5, 'KES', undefined, EURO), kes(0)]).toEqual([null, null, null, null]);
  });
  it('it is held against the daily rate; one set by hand only where there is no daily one', () => {
    expect(knownRate(daily('KES', 130))).toBe(130);
    expect(knownRate(daily('KES', 145, { from: 'hand', daily: { perBase: 130, day: '2026-12-31', from: 'central_banks' } }))).toBe(130);
    expect(knownRate(daily('KES', 145, { from: 'hand', daily: undefined }))).toBe(145);
  });
});

describe('what is filled in', () => {
  const line = { one: 'USD', in: 'KES' };
  it('a figure needs the place it was read; a link is a link or is left out', () => {
    expect(figureReady(draftOf(line, { text: '130' }))).toBe(false);
    expect(figureReady(draftOf(line, { text: '130', source: 'Central Bank of Kenya' }))).toBe(true);
    expect(figureReady(draftOf(line, { text: '130', source: 'Central Bank of Kenya', link: 'centralbank.go.ke' }))).toBe(false);
    expect([linkFits(''), linkFits('https://www.centralbank.go.ke/rates'), linkFits('http://x.ke'), linkFits('https://x')]).toEqual([true, true, false, false]);
  });
  it('until when is chosen, never presumed: a day not chosen yet is not “no last day”', () => {
    const d = draftOf(line, { text: '130', source: 'Central Bank of Kenya', reason: 'Our bank sells at this' });
    expect([lastDayOf(d, NOW), askReady(d, NOW)]).toEqual([null, false]);
    expect(lastDayOf({ howLong: 'week', day: '' }, NOW)).toBe('2027-01-08');
    expect(lastDayOf({ howLong: 'month', day: '' }, NOW)).toBe('2027-01-31');
    expect(lastDayOf({ howLong: 'open', day: '' }, NOW)).toBe('');
    expect(daysThatFit(NOW)).toEqual({ first: '2027-01-01', last: '2028-01-01' });
    expect(['', '2026-12-31', '2027-01-01', '2028-01-01', '2028-01-02'].map((day) => lastDayOf({ howLong: 'day', day }, NOW))).toEqual([null, null, '2027-01-01', '2028-01-01', null]);
    expect(askReady({ ...d, howLong: 'open' }, NOW)).toBe(true);
    expect(askReady({ ...d, howLong: 'open', reason: 'no' }, NOW)).toBe(false);
  });
});

describe('whose turn it is', () => {
  const at = (v: RateView, d: Parameters<typeof rateSteps>[1] = null) => [rateStepToOpen(v, d), ...rateSteps(v, d).map((s) => s.state)];
  const proposal = { perBase: 133, reason: 'Our bank sells at this', by: 'Amina', at: '2027-01-01T01:00:00Z', mine: false };
  it('the daily rate asks for nothing; without one, or held back, it begins', () => {
    expect(at(daily('KES', 130))).toEqual(['look', 'done', 'skip', 'skip', 'skip', 'skip']);
    expect(at(daily('KES', 130, { old: true }))).toEqual(['look', 'now', 'todo', 'todo', 'todo', 'todo']);
    expect(at({ currency: 'XAF', countries: [], paysIn: ['CM'], old: false, changes: [] })).toEqual(['look', 'now', 'todo', 'todo', 'todo', 'todo']);
  });
  it('begun, it goes on where it was left; asked for, it opens at the second person', () => {
    const line = { one: 'USD', in: 'KES' };
    expect(at(daily('KES', 130), draftOf(line, { text: '1' }))[0]).toBe('figure');
    expect(at(daily('KES', 130), draftOf(line, { text: '133', source: 'CBK' }))[0]).toBe('ask');
    expect(at(daily('KES', 130, { proposal }))).toEqual(['second', 'done', 'done', 'done', 'now', 'todo']);
    expect(at(daily('KES', 130, { proposal: { ...proposal, mine: true } }))[4]).toBe('waits');
  });
  it('set by hand, it opens at the way back; that is asked for only once its last day is over or the daily rate moved', () => {
    const v = (over = {}) => daily('KES', 145, { from: 'hand', daily: { perBase: 130, day: '2026-12-31', from: 'central_banks' }, apartPct: 11.5, hand: hand(over) });
    // Two of us agreed on a rate 11.5% off: nothing is wrong with it.
    expect([handWants(v()), at(v())]).toEqual([false, ['back', 'done', 'done', 'done', 'done', 'todo']]);
    expect([handWants(v({ drifted: true })), at(v({ drifted: true }))[5]]).toEqual([true, 'now']);
    expect(at(v({ over: true }))[5]).toBe('now');
  });
});

describe('what it is worth', () => {
  it('a hundred dollars, euros and one of our own in the currency, now and at the other rate', () => {
    expect(worthOf(daily('KES', 130), 145, EURO, [{ currency: 'KES', perBase: 130 }, { currency: 'ETB', perBase: 162.03 }])).toEqual([
      { of: 'USD', in: 'KES', now: 13000, then: 14500 },
      { of: 'EUR', in: 'KES', now: 13790.32, then: 15381.51 },
      { of: 'ETB', in: 'KES', now: 80.23, then: 89.49 },
    ]);
  });
  it('a strong currency is said the other way: what a hundred of it is in the others', () => {
    expect(worthOf(daily('EUR', EURO), undefined, EURO, [{ currency: 'KES', perBase: 129.94 }])).toEqual([
      { of: 'EUR', in: 'USD', now: 106.08, then: undefined },
      { of: 'EUR', in: 'KES', now: 13783.96, then: undefined },
    ]);
  });
});
