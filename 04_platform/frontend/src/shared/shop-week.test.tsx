// @vitest-environment happy-dom
import { render } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { t } from './i18n';
import { clockNamed, clockTime, closureDaysSaid, closuresWithin, dayOn, daySaid, spanSaid, weekRows, WEEK_DAYS, type ShopWeekCard } from './shopWeek';
import { ShopWeek } from './ui/ShopWeek';
import { ShopDetailSheet } from './ui/ShopDetailSheet';

/*
 * 2026-12-17 — A SHOP'S WHOLE WEEK, AS THE PUBLIC READS IT (the owner: "Fix the opening hours"): Sunday to Saturday, each day its
 * hours or "Closed", today marked in words on the shop's own clock, its clock named to a reader on another, and the closures it
 * planned within a fortnight by their dates.
 */
// Thursday 17 December 2026, 12:00 on Nairobi's clock.
const NOW = Date.parse('2026-12-17T09:00:00Z');
const NAIROBI = 'Africa/Nairobi';
const DAY: [string, string] = ['08:00', '18:00'];
const LUNCH: Array<[string, string]> = [['08:00', '12:00'], ['13:00', '18:00']];
const card = (over: Partial<ShopWeekCard> = {}): ShopWeekCard => ({
  week: [[], [DAY], LUNCH, [DAY], [DAY], [DAY], [['09:00', '13:00']]],
  clock: NAIROBI,
  ...over,
});

describe('a shop’s week, said', () => {
  it('runs Sunday to Saturday, each day named by the browser in the reader’s language', () => {
    expect(WEEK_DAYS).toEqual(['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
    expect(weekRows(card(), NOW, 'en-GB').map((r) => r.name)).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
    expect(weekRows(card(), NOW, 'nl')[0].name).toBe('zondag');
  });

  it('says each day’s hours as the locale writes a time, two spans for a lunch break, and nothing for a closed day', () => {
    const rows = weekRows(card(), NOW, 'en-GB');
    expect(rows[0].hours).toBeNull();
    expect(rows[1].hours).toBe('08:00–18:00');
    expect(rows[2].hours).toBe('08:00–12:00, 13:00–18:00');
    expect(spanSaid(DAY, 'nl')).toBe('08:00–18:00');
    expect(spanSaid(DAY, 'en-US')).toMatch(/^8:00\sAM\s–\s6:00\sPM$/);
    expect(clockTime('17:30', 'en-GB')).toBe('17:30');
    expect(clockTime('17:30', 'en-US')).toMatch(/^5:30\sPM$/);
    expect(clockTime('late', 'en-GB')).toBe('late');
    expect(daySaid([], 'en-GB')).toBeNull();
  });

  it('marks today on the shop’s clock, never the reader’s: past midnight in Nairobi it is already Friday', () => {
    expect(weekRows(card(), NOW, 'en-GB').filter((r) => r.today).map((r) => r.day)).toEqual(['thu']);
    // 22:30 UTC on Thursday is 01:30 on Friday in Nairobi.
    const late = Date.parse('2026-12-17T22:30:00Z');
    expect(dayOn(NAIROBI, late)).toEqual({ ymd: '2026-12-18', index: 5 });
    expect(weekRows(card(), late, 'en-GB').filter((r) => r.today).map((r) => r.day)).toEqual(['fri']);
    // No clock can be said: UTC, as the server reads the hours then.
    expect(weekRows(card({ clock: undefined }), late, 'en-GB').filter((r) => r.today).map((r) => r.day)).toEqual(['thu']);
    // Built for search engines, read on another day: no today at all.
    expect(weekRows(card(), null, 'en-GB').some((r) => r.today)).toBe(false);
  });

  it('says the closures within a fortnight by their dates, and a day of the coming week inside one in its row', () => {
    const closedDays = [{ from: '2026-12-19', to: '2026-12-19' }, { from: '2026-12-25', to: '2026-12-26' }, { from: '2027-01-20', to: '2027-01-22' }, { from: '2026-12-01', to: '2026-12-02' }];
    expect(closuresWithin(closedDays, NAIROBI, NOW)).toEqual([{ from: '2026-12-19', to: '2026-12-19' }, { from: '2026-12-25', to: '2026-12-26' }]);
    expect(closureDaysSaid({ from: '2026-12-24', to: '2026-12-26' }, 'en-GB')).toMatch(/^24\s?–\s?26 December$/);
    expect(closureDaysSaid({ from: '2026-12-24', to: '2026-12-24' }, 'en-GB')).toBe('24 December');
    const rows = weekRows(card({ closedDays }), NOW, 'en-GB');
    // This Saturday is the 19th: closed. Next week's Friday the 25th is not this week's row.
    expect(rows.map((r) => r.closedOn ?? null)).toEqual([null, null, null, null, null, null, '2026-12-19']);
  });

  it('names the shop’s clock only to a reader on another clock; to all where the reader’s cannot be known', () => {
    expect(clockNamed(NAIROBI, 'en-GB', NOW, 'Europe/Amsterdam')).toBe('East Africa Time');
    expect(clockNamed(NAIROBI, 'nl', NOW, 'Europe/Amsterdam')).toBe('Oost-Afrikaanse tijd');
    expect(clockNamed(NAIROBI, 'en-GB', NOW, NAIROBI)).toBeNull();
    // Addis Ababa keeps Nairobi's time: the same clock to its reader.
    expect(clockNamed(NAIROBI, 'en-GB', NOW, 'Africa/Addis_Ababa')).toBeNull();
    expect(clockNamed(NAIROBI, 'en-GB', NOW, undefined)).toBe('East Africa Time');
    expect(clockNamed(undefined, 'en-GB', NOW, 'Europe/Amsterdam')).toBeNull();
  });
});

describe('a shop’s week, drawn', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const draw = async (c: ShopWeekCard, reader = 'Europe/Amsterdam', fold = false) => {
    await act(async () => render(<ShopWeek card={c} now={NOW} reader={reader} fold={fold} />, host));
    return [...host.querySelectorAll<HTMLElement>('[role="listitem"]')];
  };

  it('seven rows Sunday first, today said in words and marked as the date, a closed day, two spans, the clock and a closure', async () => {
    const rows = await draw(card({ closedDays: [{ from: '2026-12-25', to: '2026-12-26' }] }));
    expect(rows.map((r) => r.querySelector('span')!.textContent)).toEqual(['Sunday', 'Monday', 'Tuesday', 'Wednesday', `Thursday · ${t('shopWeek.today')}`, 'Friday', 'Saturday']);
    expect(rows[4].getAttribute('aria-current')).toBe('date');
    expect(rows.filter((r) => r.getAttribute('aria-current')).length).toBe(1);
    expect(rows[0].querySelector('b')!.textContent).toBe(t('shopWeek.closed'));
    expect(rows[2].querySelector('b')!.textContent).toBe(daySaid(LUNCH, undefined));
    expect(host.textContent).toContain(t('shopWeek.clock', { clock: 'East Africa Time' }));
    expect(host.textContent).toContain(t('shopWeek.closedDays', { days: closureDaysSaid({ from: '2026-12-25', to: '2026-12-26' }, undefined) }));
  });

  it('a day of this week inside a planned closure says its date in place of its hours', async () => {
    const rows = await draw(card({ closedDays: [{ from: '2026-12-19', to: '2026-12-20' }] }));
    expect(rows[6].querySelector('b')!.textContent).toBe(t('shopWeek.closedOn', { date: closureDaysSaid({ from: '2026-12-19', to: '2026-12-19' }, undefined) }));
    // Sunday the 20th too; the closure is said below by its dates.
    expect(host.textContent).toContain(t('shopWeek.closedDays', { days: closureDaysSaid({ from: '2026-12-19', to: '2026-12-20' }, undefined) }));
  });

  it('says nothing of a shop that set no hours and planned no closure; the clock not named to a reader on it', async () => {
    expect(await draw({ clock: NAIROBI })).toEqual([]);
    expect(host.textContent).toBe('');
    // A closure far off is not said beside the week either.
    await draw({ closedDays: [{ from: '2027-02-01', to: '2027-02-02' }] });
    expect(host.textContent).toBe('');
    await draw(card(), NAIROBI);
    expect(host.textContent).not.toContain(t('shopWeek.clock', { clock: 'East Africa Time' }));
  });

  it('folds under "Opening hours" where many shops are listed', async () => {
    await draw(card(), NAIROBI, true);
    expect(host.querySelector('details summary')!.textContent).toBe(t('shopWeek.title'));
    expect(host.querySelectorAll('details [role="listitem"]').length).toBe(7);
  });

  it('as the build draws it, for search engines: the week and its clock, and no today', () => {
    const html = renderToString(<ShopWeek card={card()} />);
    expect(html).toContain('Thursday');
    expect(html).not.toContain(t('shopWeek.today'));
    expect(html).toContain(t('shopWeek.clock', { clock: 'East Africa Time' }));
  });

  it('sits in the Send app’s shop sheet, under its facts', async () => {
    await act(async () => render(<ShopDetailSheet open title="Duka" lines={['A fact']} extra={<ShopWeek card={card()} now={NOW} reader={NAIROBI} />} onClose={() => undefined} />, host));
    const text = document.body.textContent ?? '';
    expect(text).toContain('A fact');
    expect(text).toContain(`Thursday · ${t('shopWeek.today')}`);
  });
});
