// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { clientError } from '../../lib/sbg/errors';
import type { NumbersApi, NumbersView } from '../../lib/sbg/personas/numbers';
import '../i18n/base';
import { addEnglish, t } from '../i18n';
import { enNumbers } from '../i18n/catalogs/en.numbers';
import { tap } from '../taps';
import { againstBefore, barsOf, hourBars, madeOf, ofThem, periodName, stepFrom, waitSaid, weekdayName, wellLines } from './numbers';
import { NumbersBody, YourNumbersRow } from './YourNumbers';

/*
 * 2026-12-27 — YOUR NUMBERS (analytics.html, slice 1). Held to here: a small count is never said as a percentage, a period is compared only
 * with one that was counted, a month fits a phone by its weeks, the busiest hour is not named too early, and whoever the server refuses
 * sees no row at all.
 */
addEnglish(enNumbers);
const hours = (over: Record<number, number>) => Array.from({ length: 24 }, (_, h) => over[h] ?? 0);
const view = (over: Partial<NumbersView> = {}): NumbersView => ({
  kind: 'driver',
  period: { kind: 'week', from: '2026-12-20', to: '2026-12-26', running: false },
  before: { from: '2026-12-13', to: '2026-12-19', total: 34, known: true },
  timeZone: 'Africa/Nairobi',
  total: 42,
  parts: { parcels: 40, loads: 2, timed: 30, onTime: 27, visited: 2, firstVisit: 1 },
  bars: ['20', '21', '22', '23', '24', '25', '26'].map((d, i) => ({ at: `2026-12-${d}`, count: i * 2 })),
  busy: { from: '2026-11-01', to: '2026-12-26', total: 300, enough: true, weekdays: [0, 40, 30, 50, 60, 80, 40], hours: hours({ 9: 100, 16: 200 }), topDay: 5, topHour: 16, quietDay: 2 },
  keptFrom: '2026-10-01',
  ...over,
});
const answer = (v: NumbersView) => ({ data: v, error: null, status: 200 }) as never;

describe('what is said of them', () => {
  it('a share only from ten on; under that, how many of how many', () => {
    expect(ofThem(3, 4, t)).toBe('3 of 4');
    expect(ofThem(27, 30, t)).toBe('27 of 30 (90%)');
  });
  it('against the period before: more, fewer, as many — and nothing where it was not counted', () => {
    expect(againstBefore(view(), t)).toMatch(/^8 more than /);
    expect(againstBefore(view({ total: 30 }), t)).toMatch(/^4 fewer than /);
    expect(againstBefore(view({ total: 34 }), t)).toMatch(/^As many as /);
    expect(againstBefore(view({ before: { from: '2026-12-13', to: '2026-12-19', total: 0, known: false } }), t)).toBeUndefined();
  });
  it('how well it went: a line only where there is something behind it, and no average of too few ratings', () => {
    expect(wellLines(view(), t).map((l) => l.value)).toEqual(['27 of 30 (90%)', '1 of 2']);
    expect(wellLines(view({ parts: { parcels: 4 } }), t)).toEqual([]);
    expect(wellLines(view({ parts: {}, rating: { average: 1, count: 1, isNew: true } }), t)).toEqual([]);
    expect(wellLines(view({ parts: {}, rating: { average: 4.64, count: 23, isNew: false } }), t)[0].value).toBe('4.6 out of 5, from 23 ratings');
  });
  it('a shop reads what it took in and handed out, and how long a parcel waits', () => {
    const shop = view({ kind: 'shop', parts: { takenIn: 10, handedOut: 4, arrived: 7, waitedMin: 4 * 1700 } });
    expect(madeOf(shop, t)).toBe('10 taken in, 4 handed out');
    expect(wellLines(shop, t)[0].value).toBe('28 hours');
    expect([waitSaid(20, t), waitSaid(60, t), waitSaid(4320, t)]).toEqual(['Under an hour', '1 hour', '3 days']);
  });
});

describe('what is drawn', () => {
  it('a month by its weeks, Sunday to Saturday, never thirty-one bars', () => {
    const days = Array.from({ length: 31 }, (_, i) => ({ at: `2026-12-${String(i + 1).padStart(2, '0')}`, count: 1 }));
    const bars = barsOf(view({ period: { kind: 'month', from: '2026-12-01', to: '2026-12-31', running: false }, bars: days }));
    expect(bars.map((b) => b.count)).toEqual([5, 7, 7, 7, 5]);
  });
  it('a year by month, and the hours from the first worked to the last', () => {
    expect(barsOf(view({ period: { kind: 'year', from: '2026-01-01', to: '2026-12-31', running: true }, bars: [{ at: '2026-11', count: 3 }, { at: '2026-12', count: 9 }] })).map((b) => b.count)).toEqual([3, 9]);
    expect(hourBars(view()).map((b) => [b.label, b.count])).toEqual([['09:00 – 12:00', 100], ['12:00 – 15:00', 0], ['15:00 – 18:00', 200]]);
    expect(hourBars(view({ busy: { ...view().busy, hours: hours({}) } }))).toEqual([]);
  });
  it('the days by their names, and the step to the period before or after', () => {
    expect([weekdayName(0), weekdayName(6)]).toEqual(['Sunday', 'Saturday']);
    expect([stepFrom(view().period, -1), stepFrom(view().period, 1)]).toEqual(['2026-12-19', '2026-12-27']);
    expect(periodName({ kind: 'year', from: '2026-01-01', to: '2026-12-31', running: true })).toBe('2026');
  });
});

describe('on the phone', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.body.appendChild(document.createElement('div'));
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const show = async (api: NumbersApi, body = false, kind: 'driver' | 'shop' = 'driver') => {
    await act(async () => render(body ? <NumbersBody api={api} kind={kind} /> : <YourNumbersRow api={api} kind={kind} />, host));
    await act(async () => undefined);
  };
  const button = (word: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(word) || b.getAttribute('aria-label') === word) as HTMLButtonElement;

  it('the row says this week, and opens the rest', async () => {
    await show({ read: vi.fn(async () => answer(view())) } as never);
    expect(host.textContent).toContain('This week: 42 handed over');
    await act(async () => tap(button('Your numbers')));
    await act(async () => undefined);
    const said = document.body.textContent ?? '';
    expect(said).toContain('40 parcels and 2 loads');
    expect(said).toContain('Friday');
    expect(said).toContain('16:00 – 17:00');
    expect(said).toContain('Only you see these numbers.');
  });

  it('a person the server refuses sees no row; one with no signal still does', async () => {
    await show({ read: async () => ({ data: null, error: { code: 'FORBIDDEN' }, status: 403 }) } as never);
    expect(host.textContent).toBe('');
    await act(async () => render(null, host));
    await show({ read: async () => ({ data: null, error: clientError('NETWORK', 'down'), status: 0 }) } as never);
    expect(host.textContent).toContain('What you did, and when you are busiest');
  });

  it('month and year are asked for; the arrow asks for the one before, never past the first day counted nor into the future', async () => {
    const read = vi.fn(async () => answer(view({ period: { ...view().period, running: true } })));
    await show({ read } as never, true);
    expect(button('Later').disabled).toBe(true);
    await act(async () => tap(button('Earlier')));
    expect(read).toHaveBeenLastCalledWith('week', '2026-12-19');
    await act(async () => tap(button('Month')));
    expect(read).toHaveBeenLastCalledWith('month', undefined);
    await act(async () => render(null, host));
    await show({ read: async () => answer(view({ keptFrom: '2026-12-22' })) } as never, true);
    expect(button('Earlier').disabled).toBe(true);
    expect(host.textContent).toContain('Counted since');
  });

  it('too little work to name a busiest day: how far it is, and no day named', async () => {
    await show({ read: async () => answer(view({ busy: { ...view().busy, enough: false, total: 12, topDay: undefined, topHour: undefined, quietDay: undefined } })) } as never, true);
    expect(host.textContent).toContain('There are 12 so far.');
    expect(host.textContent).not.toContain('Busiest day');
  });

  it('each bar carries its number in words, so its length and colour say nothing alone', async () => {
    await show({ read: async () => answer(view()) } as never, true);
    const rows = [...host.querySelectorAll('.nums__bar')];
    expect(rows.length).toBeGreaterThan(7);
    for (const r of rows) expect(r.querySelector('.nums__count')?.textContent).toMatch(/^\d+$/);
  });
});
