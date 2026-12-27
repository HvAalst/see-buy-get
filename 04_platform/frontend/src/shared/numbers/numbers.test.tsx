// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { clientError } from '../../lib/sbg/errors';
import type { NumbersApi, NumbersOf, NumbersView } from '../../lib/sbg/personas/numbers';
import '../i18n/base';
import { addEnglish, t } from '../i18n';
import { enNumbers } from '../i18n/catalogs/en.numbers';
import { tap } from '../taps';
import { againstBefore, barsOf, crewGone, crewLines, hourBars, madeOf, ofThem, periodName, standingLines, recapSays, recapWell, stepFrom, waitSaid, weekdayName, wellLines, whoSees, yearLines } from './numbers';
import { drawRecap, linesOf } from './recapPicture';
import { NumbersBody, YourNumbersRow } from './YourNumbers';
import { YearBody } from './YourYear';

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

describe('a hub, a store and a fleet (slice 2)', () => {
  it('a hub reads what came in and went on, how much of it soon, and how long a parcel stands there', () => {
    const hub = view({ kind: 'hub', within: 12, parts: { arrived: 60, sentOn: 50, soon: 45, waitedMin: 50 * 300 } });
    expect(madeOf(hub, t)).toBe('60 arrived, 50 sent on');
    expect(wellLines(hub, t).map((l) => [l.label, l.value])).toEqual([['Sent on within 12 hours', '45 of 50 (90%)'], ['Average wait at your hub', '5 hours']]);
  });
  it('a store reads how soon it hands in, what was there on time, what was collected and what came back; its total is one thing', () => {
    const store = view({ kind: 'store', within: 24, parts: { handedIn: 40, soon: 38, timed: 30, onTime: 27, collected: 36, back: 4, waitedMin: 36 * 1440 } });
    expect(madeOf(store, t)).toBeUndefined();
    expect(wellLines(store, t).map((l) => l.value)).toEqual(['38 of 40 (95%)', '27 of 30 (90%)', '36 of 40 (90%)', '24 hours']);
    expect(wellLines(store, t)[1].note).toContain('not your part');
  });
  it('a fleet reads its drivers by name, and what those who left did is said apart', () => {
    const crew = [
      { did: 'd1', name: 'Amos', total: 20, parts: { parcels: 20, timed: 12, onTime: 11 }, rating: { average: 4.6, count: 23, isNew: false } },
      { did: 'd2', name: 'Zawadi', total: 4, parts: { parcels: 4 }, rating: { average: 5, count: 1, isNew: true } },
    ];
    expect(crewLines(crew[0], t)).toEqual(['20 handed over', 'On time: 11 of 12 (92%)', '4.6 out of 5, from 23 ratings']);
    expect(crewLines(crew[1], t)).toEqual(['4 handed over']);
    expect([crewGone(view({ kind: 'fleet', total: 30, crew })), crewGone(view({ kind: 'fleet', total: 24, crew })), crewGone(view({ kind: 'fleet', total: 5 }))]).toEqual([6, 0, 5]);
  });
  it('where one stands: how many of the others do better, in quarters, among how many and where', () => {
    const s = standingLines({ measure: 'onTime', quarter: 1, among: 14, town: 'Nairobi', country: 'KE', middle: 0.88 }, t);
    expect(s.says).toBe('Fewer than a quarter of the others are on time more often than you.');
    expect(s.middle).toBe('Half of them all are on time for 88% of their work or more.');
    expect(s.basis).toBe('Nairobi: 14 compared. From the last eight weeks.');
    const shop = standingLines({ measure: 'rating', quarter: 4, among: 11, country: 'KE', middle: 4.52 }, t);
    expect(shop.says).toBe('Three quarters or more of the others have a higher rating than you.');
    expect([shop.middle, shop.basis]).toEqual(['Half of them all have 4.5 out of 5 or more.', 'Kenya: 11 compared.']);
  });
  it('who sees them is said as it is: a driver in a fleet reads that its office does too', () => {
    expect(whoSees(view(), t)).toMatch(/^Only you see/);
    expect(whoSees(view({ seenBy: 'Kilima Transport' }), t)).toContain('The office of Kilima Transport also sees what you do for it, and your rating.');
    expect(whoSees(view({ kind: 'hub' }), t)).toContain('its supervisors');
    expect(whoSees(view({ kind: 'store' }), t)).toMatch(/^Only you see/);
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

const YEAR = { year: 2026, topDate: { at: '2026-03-06', count: 24 }, topMonth: { at: '2026-03', count: 180 }, topDay: 5, topHour: 16 };
const yearView = (over: Partial<NumbersView> = {}) =>
  view({ period: { kind: 'year', from: '2026-01-01', to: '2026-12-31', running: true }, total: 1234, year: YEAR, recapOf: 2026, bars: [{ at: '2026-03', count: 180 }], keptFrom: '2025-12-01', ...over });

describe('a year looked back on (slice 6)', () => {
  it('when it was busiest: its month and date with how many, its day of the week, its hour', () => {
    expect(yearLines(YEAR, t).map((l) => l.value)).toEqual(['March (180)', expect.stringMatching(/6.*\(24\)|\(24\)/), 'Friday', '16:00 – 17:00']);
  });
  it('the picture says what was done, how well and when — and no name, town or money; how well only where its owner leaves it on', () => {
    const says = recapSays(yearView({ seenBy: 'Kilima Haulage', standing: { measure: 'onTime', quarter: 1, among: 12, town: 'Nakuru', country: 'KE', middle: 0.9 } }), true, t);
    expect(says).toMatchObject({ year: '2026', what: 'parcels and loads I handed over' });
    expect(says.facts.map((f) => f.label)).toEqual(['on time', 'my busiest day of the week', 'my busiest date']);
    expect(JSON.stringify(says)).not.toMatch(/Kilima|Nakuru|KE/);
    expect(recapSays(yearView(), false, t).facts.map((f) => f.label)).toEqual(['my busiest day of the week', 'my busiest date']);
  });
  it('a share of fewer than ten, and a rating too new, are not on it', () => {
    expect(recapWell(yearView({ parts: { timed: 9, onTime: 9 } }), t)).toBeUndefined();
    expect(recapWell(yearView({ kind: 'shop', parts: {}, rating: { average: 5, count: 1, isNew: true } }), t)).toBeUndefined();
    expect(recapWell(yearView({ kind: 'shop', parts: {}, rating: { average: 4.64, count: 23, isNew: false } }), t)).toEqual({ value: '4.6', label: 'out of 5, from my customers' });
    expect(recapWell(yearView({ kind: 'hub', within: 12, parts: { sentOn: 50, soon: 40 } }), t)).toEqual({ value: '80%', label: 'sent on within 12 hours' });
  });
  it('drawn: every word of it, from the right for Arabic, and none cut: a line too long is set smaller', () => {
    vi.stubGlobal('Path2D', class {});
    const drawn: Array<{ words: string; x: number; size: number }> = [];
    const ctx = {
      font: '',
      measureText: (s: string) => ({ width: (s.length * Number(/(\d+)px/.exec(ctx.font)?.[1] ?? 0)) / 2 }),
      fillText: (words: string, x: number) => drawn.push({ words, x, size: Number(/(\d+)px/.exec(ctx.font)![1]) }),
      fillRect: () => undefined, fill: () => undefined, save: () => undefined, restore: () => undefined, translate: () => undefined, scale: () => undefined,
    };
    const says = recapSays(yearView(), true, t);
    drawRecap(ctx as never, says, true);
    vi.unstubAllGlobals();
    const words = drawn.map((d) => d.words).join(' ');
    for (const w of [says.year, says.total, ...says.what.split(' '), ...says.facts.flatMap((f) => [f.value, f.label])]) expect(words).toContain(w);
    expect(drawn.find((d) => d.words === says.total)!.x).toBe(990);
    for (const d of drawn) expect((d.words.length * d.size) / 2).toBeLessThanOrEqual(900);
    expect(linesOf('a b c d', 3, (s) => s.length)).toEqual(['a b', 'c d']);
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
  const show = async (api: NumbersApi, body = false, kind: NumbersOf = 'driver') => {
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

  it('a year to look back on is a row of its own, only when the server says there is one; its picture is made before the tap and goes nowhere by itself', async () => {
    const read = vi.fn(async (period?: string) => answer(period === 'year' ? yearView() : view({ recapOf: 2026 })));
    await show({ read } as never);
    expect(host.textContent).toContain('Look back on 2026');
    expect(read).toHaveBeenCalledTimes(1);
    await act(async () => tap(button('Your year on SeeBuyGet')));
    await act(async () => undefined);
    expect(read).toHaveBeenLastCalledWith('year', '2026-12-31');
    expect(document.body.textContent).toContain('2026 is still running');
    await act(async () => render(null, host));
    await show({ read: vi.fn(async () => answer(view())) } as never);
    expect(host.textContent).not.toContain('Look back');

    const make = vi.fn(async () => new Blob(['x'], { type: 'image/png' }));
    const share = vi.fn(async () => undefined);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { canShare: () => true, share }));
    await act(async () => render(<YearBody api={{ read } as never} kind="driver" year={2026} make={make as never} />, host));
    await act(async () => undefined);
    await act(async () => undefined);
    expect(make).toHaveBeenCalledTimes(1);
    expect(share).not.toHaveBeenCalled();
    await act(async () => (host.querySelector('input[type="checkbox"]') as HTMLInputElement).click());
    await act(async () => undefined);
    expect((make.mock.calls as unknown[][])[make.mock.calls.length - 1][1]).toMatchObject({ facts: [{ label: 'my busiest day of the week' }, { label: 'my busiest date' }] });
    await act(async () => tap(button('Share this picture')));
    await act(async () => undefined);
    const files = (share.mock.calls as unknown as Array<[{ files: File[] }]>)[0][0].files;
    expect([files[0].name, files[0].type]).toEqual(['seebuyget-2026.png', 'image/png']);
    vi.unstubAllGlobals();
  });
  it('a phone that cannot draw says so, and the numbers stand', async () => {
    await act(async () => render(<YearBody api={{ read: async () => answer(yearView()) } as never} kind="driver" year={2026} make={async () => null} />, host));
    await act(async () => undefined);
    await act(async () => undefined);
    expect(host.textContent).toContain('This phone cannot make the picture.');
    expect(host.textContent).toContain('1234');
    expect(button('Share this picture')).toBeUndefined();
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

  it('a fleet’s drivers stand by name; where the country turned that off, the total stands alone; and one’s own standing is one card', async () => {
    const crew = [{ did: 'd1', name: 'Amos', total: 40, parts: { parcels: 40 } }];
    await show({ read: async () => answer(view({ kind: 'fleet', crew })) } as never, true, 'fleet');
    expect(host.querySelector('.nums__mate')?.textContent).toBe('Amos40 handed over');
    expect(host.textContent).toContain('Drivers who are no longer with you handed over 2.');
    await act(async () => render(null, host));
    await show({ read: async () => answer(view({ kind: 'fleet' })) } as never, true, 'fleet');
    expect(host.textContent).not.toContain('Your drivers');
    expect(host.textContent).toContain('Handed over by your drivers');
    await act(async () => render(null, host));
    await show({ read: async () => answer(view({ standing: { measure: 'onTime', quarter: 2, among: 12, country: 'KE', middle: 0.8 } })) } as never, true);
    expect(host.textContent).toContain('Where you stand');
    expect(host.textContent).toContain('Only you see this.');
  });

  it('each bar carries its number in words, so its length and colour say nothing alone', async () => {
    await show({ read: async () => answer(view()) } as never, true);
    const rows = [...host.querySelectorAll('.nums__bar')];
    expect(rows.length).toBeGreaterThan(7);
    for (const r of rows) expect(r.querySelector('.nums__count')?.textContent).toMatch(/^\d+$/);
  });
});
