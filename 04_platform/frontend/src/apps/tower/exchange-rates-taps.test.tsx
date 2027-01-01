// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { FAR_PCT, MARKET_CREDIT, changeLine, feedLines, moveLine, moveOf, rateShown, rateTyped, troubleLine, type RateList, type RateView } from './exchangeRates';
import { forgetBegunRates } from './screens/ExchangeRateSteps';
import { ExchangeRatesScreen } from './screens/ExchangeRatesScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-24 — THE LIST OF EXCHANGE RATES (ExchangeRatesScreen.tsx; the owner: "If exchange is automated then build it"). What waits on a
 * person stands first; a rate read and not used says why; and each row has one button, that says what waits there and opens it (2027-01-01;
 * what is done there is tapped through in exchange-rate-steps-taps.test.tsx). A notice opens its currency at what waits.
 */
const items = (): RateView[] => [
  { currency: 'ETB', countries: ['ET'], paysIn: ['ET'], perBase: 161.77, from: 'central_banks', day: '2026-12-23', at: '2026-12-24T06:00:00Z', old: false, changes: [] },
  { currency: 'EUR', countries: ['NL', 'BE'], paysIn: ['BE', 'DE', 'NL'], perBase: 0.95, from: 'hand', at: '2026-12-20T09:00:00Z', old: false, daily: { perBase: 0.934821, day: '2026-12-23', from: 'central_banks' }, apartPct: 1.6, hand: { askedBy: 'Saskia', approvedBy: 'Bram', at: '2026-12-20T09:00:00Z', reason: 'Our bank’s contract' }, changes: [{ at: '2026-12-20T09:00:00Z', kind: 'hand', by: 'Bram', askedBy: 'Saskia', from: 0.93, to: 0.95, reason: 'Our bank’s contract' }] },
  { currency: 'KES', countries: ['KE'], paysIn: ['KE'], perBase: 130.16, from: 'central_banks', day: '2026-12-22', at: '2026-12-23T06:00:00Z', old: false, held: { perBase: 13.02, day: '2026-12-23', from: 'central_banks', why: 'differs', other: 130.27, since: '2026-12-24T06:00:00Z' }, proposal: { perBase: 133, reason: 'The bank’s rate this week', by: 'Baraka Mwangi', at: '2026-12-24T07:00:00Z', mine: false, movePct: 2.2 }, changes: [] },
  { currency: 'ZMW', countries: [], paysIn: ['ZM'], old: false, changes: [] },
];
const listOf = (over: Partial<RateList> = {}): RateList => ({ base: 'USD', feed: { on: true, lastAt: '2026-12-24T06:00:00Z', silent: [] }, items: items(), ...over });

describe('the exchange rates, in the console', () => {
  let host: HTMLElement;
  let list: RateList;
  let answers: Record<string, unknown>;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    list = listOf();
    answers = {
      exchangeRates: async () => ({ data: list }),
      countryCatalogue: async () => ({ data: { items: [{ code: 'KE', name: 'Kenya', currency: 'KES' }, { code: 'NL', name: 'Netherlands', currency: 'EUR' }, { code: 'BE', name: 'Belgium', currency: 'EUR' }, { code: 'ET', name: 'Ethiopia', currency: 'ETB' }, { code: 'ZM', name: 'Zambia', currency: 'ZMW' }] } }),
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    forgetBegunRates();
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const mount = async (asked?: { currency: string; seq: number }, who: string | undefined = 'Amina Otieno') => {
    await act(async () => render(<ExchangeRatesScreen state={{ who: who ? { name: who } : null, picked: null } as unknown as TowerState} actions={actions} asked={asked} />, host));
    await settle();
  };
  const rowOf = (currency: string) => host.querySelector<HTMLElement>(`[data-rate="${currency}"]`)!;
  it('what waits on a person stands first; each says its rate, where it comes from and of which day, by the money’s own name', async () => {
    await mount();
    expect([...host.querySelectorAll('[data-rate]')].map((r) => r.getAttribute('data-rate'))).toEqual(['KES', 'ETB', 'EUR']);
    expect(rowOf('KES').textContent).toContain('KES — Kenyan Shilling');
    expect(rowOf('KES').textContent).toContain('130.16 KES');
    expect(rowOf('KES').textContent).toContain('Kenya');
    // Read and not used: the figure, what the second source says, and that the one in use stays.
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.heldDiffers', { rate: '13.02', other: '130.27' }));
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.tag.held'));
    expect(rowOf('ETB').textContent).toContain('From the central banks, Dec 23, 2026');
    // What a colleague asked for, and how far it lies.
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.above', { pct: '2.2' }));
    // By hand: who asked, who approved, why — and the daily one beside it.
    expect(rowOf('EUR').textContent).toContain('Saskia asked for it and Bram approved it');
    expect(rowOf('EUR').textContent).toContain(t('tower.fxrates.dayAbove', { rate: '0.934821', pct: '1.6' }));
    // A currency of no country of ours waits folded, opened by hand.
    expect(rowOf('ZMW')).toBeNull();
    await tap(withText(host, '.cons__panelt', t('tower.fxrates.others', { n: 1 }))!.closest('button'));
    expect(rowOf('ZMW').textContent).toContain(t('tower.fxrates.noRate'));
    // The second source asks to be named, with a link, wherever its rates are used.
    expect(host.querySelector<HTMLAnchorElement>(`a[href="${MARKET_CREDIT.href}"]`)?.textContent).toBe('Rates By Exchange Rate API');
  });

  it('each row has one button, that says what waits there', async () => {
    const said = (currency: string) => [...rowOf(currency).querySelectorAll('button')].map((b) => b.textContent);
    await mount();
    // Somebody else asked; set by hand and in order; the daily one.
    expect([said('KES'), said('EUR'), said('ETB')]).toEqual([[t('tower.fx.row.decide')], [t('tower.fxrates.daily')], [t('tower.fxrates.set')]]);
    await act(async () => render(null, host));
    list.items[2].proposal!.mine = true;
    list.items[1].hand!.drifted = true;
    await mount();
    // One's own waits for somebody else; and what the daily rate moved away from is looked at first.
    expect([...host.querySelectorAll('[data-rate]')].map((r) => r.getAttribute('data-rate'))).toEqual(['EUR', 'KES', 'ETB']);
    expect([said('KES'), said('EUR')]).toEqual([[t('tower.fx.row.see')], [t('tower.fx.row.look')]]);
    expect(rowOf('EUR').textContent).toContain(t('tower.fx.back.drifted'));
    await act(async () => render(null, host));
    list.items[2].proposal = undefined;
    await mount();
    expect(said('KES')).toEqual([t('tower.fx.row.look')]);
  });

  it('a button opens that currency’s steps; left, the list is there again', async () => {
    await mount();
    await tap(withText(rowOf('ETB'), 'button', t('tower.fxrates.set')));
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.fx.title', { currency: 'ETB' }));
    expect(host.querySelector('#fx-figure')).not.toBeNull();
    await tap(withText(host, 'button', t('tower.steps.leave')));
    expect(rowOf('ETB')).not.toBeNull();
  });

  it('a notice opens its currency at what waits; left again, its row is marked in words, also out of the fold', async () => {
    await mount({ currency: 'KES', seq: 1 });
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.fx.title', { currency: 'KES' }));
    expect(withText(host, 'button', t('tower.fxrates.approve'))).toBeTruthy();
    await tap(withText(host, 'button', t('tower.steps.leave')));
    expect(rowOf('KES').textContent).toContain(t('common.thisOne'));
    expect(rowOf('EUR').textContent).not.toContain(t('common.thisOne'));
    await act(async () => render(null, host));
    await mount({ currency: 'ZMW', seq: 2 });
    await tap(withText(host, 'button', t('tower.steps.leave')));
    expect(rowOf('ZMW').textContent).toContain(t('common.thisOne'));
  });

  it('the rules underneath: what is a number, how far is far, and what is said of a silent source, an old rate and each change', () => {
    expect(['130', '130,25', ' 0.935 ', '1e3', '-2', '0', '', '1,2,3', '12 3'].map(rateTyped)).toEqual([130, 130.25, 0.935, null, null, null, null, null, null]);
    // As a bank writes thousands; one comma alone is the decimals.
    expect(['1,734.39', '1.734,39', '1 734,39', '1 734', '4,334,920', '1,734', '1.734', '1,73.4', '1,734,39'].map(rateTyped)).toEqual([1734.39, 1734.39, 1734.39, 1734, 4334920, 1.734, 1.734, null, null]);
    expect([rateShown(4334.92), rateShown(0.934821), rateShown(130)]).toEqual(['4,334.92', '0.934821', '130']);
    expect([moveOf(143, 130), moveOf(130, 130), moveOf(5, undefined)]).toEqual([FAR_PCT, 0, undefined]);
    expect([moveLine(0, t), moveLine(undefined, t)]).toEqual([null, null]);
    expect(moveLine(-2.34, t)).toBe(t('tower.fxrates.below', { pct: '2.3' }));
    expect(feedLines({ on: false, silent: [] }, t)).toEqual({ line: t('tower.fxrates.notRead'), silent: null });
    expect(feedLines({ on: true, silent: [] }, t).line).toBe(t('tower.fxrates.readNotYet'));
    expect(feedLines({ on: true, lastAt: '2026-12-24T06:00:00Z', silent: ['market'] }, t).silent).toBe(t('tower.fxrates.silent.market'));
    expect(feedLines({ on: true, silent: ['central_banks'] }, t).silent).toBe(t('tower.fxrates.silent.centralBanks'));
    expect(feedLines({ on: true, silent: ['central_banks', 'market'] }, t).silent).toBe(t('tower.fxrates.silent.both'));
    const old: RateView = { currency: 'KES', countries: ['KE'], paysIn: ['KE'], perBase: 130, from: 'market', at: '2026-12-20T06:00:00Z', old: true, changes: [] };
    expect(troubleLine(old, t)).toContain('No source has confirmed it since');
    expect(troubleLine({ ...old, old: false }, t)).toBeNull();
    expect(troubleLine({ ...old, held: { perBase: 160, day: '2026-12-23', from: 'central_banks', why: 'unchecked', since: '' } }, t)).toBe(t('tower.fxrates.heldUnchecked', { rate: '160' }));
    const c = { at: '2026-12-20T09:00:00Z', by: 'Bram', askedBy: 'Saskia', to: 0.95, reason: 'Our bank’s contract' };
    expect(changeLine({ ...c, kind: 'hand', from: 0.93 }, t)).toContain('0.93 became 0.95, set by hand. Saskia asked and Bram approved: Our bank’s contract');
    expect(changeLine({ ...c, kind: 'hand' }, t)).toContain('set by hand at 0.95');
    expect(changeLine({ ...c, kind: 'daily', from: 0.95, to: 0.93 }, t)).toContain('0.95 became 0.93, the daily rate again, by Bram');
    expect(changeLine({ ...c, kind: 'declined' }, t)).toContain('Bram declined 0.95, asked for by Saskia');
    expect(changeLine({ ...c, kind: 'withdrawn' }, t)).toContain('Bram took back 0.95');
  });
});
