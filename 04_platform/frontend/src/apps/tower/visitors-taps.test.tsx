// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { VisitorsScreen } from './screens/VisitorsScreen';
import type { VisitRead, VisitsView } from './visits';
import type { TowerActions } from './useTowerApp';

/*
 * 2026-12-28 — VISITORS, TAPPED THROUGH (VisitorsScreen.tsx): off everywhere, it says how to switch it on and claims nothing; on, from a visit to a
 * sign-up with the range the true share lies in, what was tapped first and how many of those signed up, and one country picked out of them all.
 */
const none = { from: [], landed: [], first: [], as: [], device: [], lang: [] };
const kenya: VisitRead = {
  opened: 1000, tapped: 700, began: 60, finished: 30, known: 140,
  before: { opened: 800, finished: 16 },
  from: [{ name: 'direct', opened: 600, tapped: 400, finished: 18 }, { name: 'poster', opened: 40, finished: 12, booked: 10 }, { name: 'again', finished: 11 }],
  landed: [{ name: 'front', opened: 900, finished: 25 }, { name: 'send', opened: 50, finished: 20, booked: 15 }, { name: 'shop', opened: 30 }],
  first: [{ name: 'send', tapped: 300, began: 40, finished: 21 }, { name: 'signin', tapped: 90 }, { name: 'again', finished: 11 }],
  as: [{ name: 'sender', began: 40, finished: 21, booked: 12 }, { name: 'driver', began: 14 }],
  device: [{ name: 'android', opened: 930, finished: 28 }],
  lang: [{ name: 'sw', opened: 500, finished: 15 }],
};
const view = (over: Partial<VisitsView>): VisitsView => ({ since: '2026-11-29', days: 30, least: 10, countingIn: ['KE'], items: [{ country: 'KE', ...kenya }], ...over });

describe('visitors, under Money and figures', () => {
  let host: HTMLElement;
  let asked: number[];
  let answer: unknown;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    asked = [];
    const client = { api: { useVisits: async (days: number) => (asked.push(days), answer) } };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const mount = async (data: VisitsView) => {
    answer = { data };
    await act(async () => render(<VisitorsScreen actions={actions} />, host));
    await settle();
  };
  const at = (css: string) => host.querySelector(css)!;
  const said = (css: string) => at(css)?.textContent ?? '';
  const pick = async (label: string, option: string) => {
    await tap([...host.querySelectorAll('[data-visits-pick] button')].find((b) => b.closest('label, div')!.textContent!.includes(label))!);
    await settle();
    await tap([...document.querySelectorAll('[role="dialog"] button, [role="option"]')].reverse().find((b) => b.textContent!.includes(option))!);
    await settle();
  };

  it('off everywhere: says which two pages to publish and where the switch is, and shows no numbers', async () => {
    await mount(view({ countingIn: [], items: [] }));
    expect(said('[data-stops-off]')).toContain(t('tower.checklist.item.visit_counts'));
    expect(said('[data-stops-off]')).toContain('Cookies');
    expect(at('[data-visits-pick]')).toBeNull();
    expect(at('[data-visits-funnel]')).toBeNull();
    expect(host.textContent).not.toContain(t('tower.visits.none'));
  });

  it('says how many came how far, the share that signed up with its range, and what it does not count', async () => {
    await mount(view({}));
    expect(asked).toEqual([30]);
    expect(['opened', 'tapped', 'began', 'finished', 'booked'].map((s) => said(`[data-stage="${s}"]`).replace(/\s/g, ' '))).toEqual([
      expect.stringContaining('1,000'), expect.stringContaining('700 · 70%'), expect.stringContaining('60 · 6%'), expect.stringContaining('30 · 3%'), expect.stringContaining(t('tower.figures.small', { n: 10 })),
    ]);
    expect(said('[data-visits-rate]')).toBe(t('tower.visits.rate', { rate: '3%' }));
    const all = said('[data-visits-funnel]');
    expect(all).toContain(t('tower.visits.range', { low: '2.1%', high: '4.3%' }));
    expect(all).toContain(t('tower.visits.before', { rate: '2%' }));
    expect(all).toContain(t('tower.visits.compare'));
    expect(all).toContain(t('tower.visits.left', { n: '300' }));
    expect(all).toContain(t('tower.visits.known', { n: '140' }));
  });

  it('says what was tapped first and how many of those signed up, and by every other cut', async () => {
    await mount(view({}));
    const part = (cut: string, name: string) => said(`[data-visits-cut="${cut}"] [data-part="${name}"]`);
    expect(part('first', 'send')).toContain(t('tower.visits.tap.send'));
    expect(part('first', 'send')).toContain('300');
    expect(part('first', 'send')).toContain('21 · 7%');
    expect(part('first', 'signin')).toContain(t('tower.figures.small', { n: 10 }));
    expect(part('as', 'sender')).toContain('12 · 30%');
    // Only somebody who sends books: of a driver the column says nothing, not "fewer than ten".
    expect(at('[data-visits-cut="as"] [data-part="driver"]').lastElementChild!.textContent!.replace(t('tower.visits.as.booked'), '')).toBe('');
    expect(part('from', 'direct')).toContain('18 · 3%');
    // The poster's two codes: the pages they open have names, and of the Send page how many booked is what counts.
    expect(part('landed', 'send')).toContain(t('tower.visits.landed.send'));
    expect(part('landed', 'send')).toContain('15 · 30%');
    expect(part('landed', 'shop')).toContain(t('tower.visits.landed.shop'));
    expect(part('from', 'poster')).toContain('10 · 25%');
    expect(said('[data-visits-cut="landed"]')).toContain(t('tower.visits.landed.hint'));
    expect(said('[data-visits-cut="first"]')).not.toContain(t('tower.visits.as.booked'));
    // What is not known any more has a sign-up counted, and neither a number of visits nor a share.
    expect(part('from', 'again')).toContain(t('tower.visits.notKnown'));
    expect(part('from', 'again')).toContain('11');
    expect(part('from', 'again')).not.toContain('%');
    expect(said('[data-visits-cut="first"]')).toContain(t('tower.visits.again', { again: t('tower.visits.notKnown') }));
    expect(said('[data-visits-cut="from"]')).toContain('seebuyget.com/?via=poster');
    expect(part('device', 'android')).toContain(t('tower.stops.device.android'));
    expect(part('lang', 'sw')).toContain('500');
    // One country counted: nothing to pick, and no list of countries.
    expect(at('[data-visits-cut="country"]')).toBeNull();
  });

  it('all countries together first, then the one picked; the days picked are asked for', async () => {
    const few: VisitRead = { opened: 200, ...none };
    await mount(view({ countingIn: ['KE', 'NL', 'BG'], total: { ...kenya, opened: 1200 }, items: [{ country: 'KE', ...kenya }, { country: 'NL', ...few }] }));
    expect(said('[data-stage="opened"]')).toContain('1,200');
    expect(said('[data-visits-cut="country"] [data-part="NL"]')).toContain('200');
    await pick(t('tower.visits.pickCountry'), 'Netherlands');
    expect(said('[data-stage="opened"]')).toContain('200');
    // Too few sign-ups for a share: said as less than ten in two hundred.
    expect(said('[data-visits-rate]')).toBe(t('tower.visits.few', { least: 10, most: '5%' }));
    expect(said('[data-visits-cut="as"]')).toContain(t('tower.visits.as.none'));
    expect(at('[data-visits-cut="country"]')).toBeNull();
    await pick(t('tower.visits.pickCountry'), 'Bulgaria');
    expect(host.textContent).toContain(t('tower.visits.none'));
    await pick(t('tower.stops.period'), t('tower.stops.days', { n: 7 }));
    expect(asked).toEqual([30, 7]);
  });

  it('under ten visits says only that; a refusal is said', async () => {
    await mount(view({ items: [{ country: 'KE', ...none }] }));
    expect(said('[data-visits-rate]')).toBe(t('tower.visits.tooFew', { least: 10 }));
    answer = { error: { code: 'NOT_YOUR_WORK', status: 403, title: '', detail: '', retryable: false } };
    await act(async () => render(null, host));
    await act(async () => render(<VisitorsScreen actions={actions} />, host));
    await settle();
    expect(at('[role="alert"]')).not.toBeNull();
    expect(at('[data-visits-funnel]')).toBeNull();
  });
});
