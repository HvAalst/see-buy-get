// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { FAR_PCT, MARKET_CREDIT, changeLine, feedLines, moveLine, moveOf, rateShown, rateTyped, troubleLine, type RateList, type RateView } from './exchangeRates';
import { ExchangeRatesScreen } from './screens/ExchangeRatesScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-24 — EXCHANGE RATES, TAPPED THROUGH (ExchangeRatesScreen.tsx; the owner: "If exchange is automated then build it"). What waits on
 * a person stands first; a rate read and not used says why; one asked for by a colleague is approved here and one's own is not; one by hand
 * is asked for with a reason, said how far it lies from the one in use as it is typed; and a notice opens its currency, marked in words.
 */
const items = (): RateView[] => [
  { currency: 'ETB', countries: ['ET'], perBase: 161.77, from: 'central_banks', day: '2026-12-23', at: '2026-12-24T06:00:00Z', old: false, changes: [] },
  { currency: 'EUR', countries: ['NL', 'BE'], perBase: 0.95, from: 'hand', at: '2026-12-20T09:00:00Z', old: false, daily: { perBase: 0.934821, day: '2026-12-23', from: 'central_banks' }, apartPct: 1.6, hand: { askedBy: 'Saskia', approvedBy: 'Bram', at: '2026-12-20T09:00:00Z', reason: 'Our bank’s contract' }, changes: [{ at: '2026-12-20T09:00:00Z', kind: 'hand', by: 'Bram', askedBy: 'Saskia', from: 0.93, to: 0.95, reason: 'Our bank’s contract' }] },
  { currency: 'KES', countries: ['KE'], perBase: 130.16, from: 'central_banks', day: '2026-12-22', at: '2026-12-23T06:00:00Z', old: false, held: { perBase: 13.02, day: '2026-12-23', from: 'central_banks', why: 'differs', other: 130.27, since: '2026-12-24T06:00:00Z' }, proposal: { perBase: 133, reason: 'The bank’s rate this week', by: 'Baraka Mwangi', at: '2026-12-24T07:00:00Z', mine: false, movePct: 2.2 }, changes: [] },
  { currency: 'ZMW', countries: [], old: false, changes: [] },
];
const listOf = (over: Partial<RateList> = {}): RateList => ({ base: 'USD', feed: { on: true, lastAt: '2026-12-24T06:00:00Z', silent: [] }, items: items(), ...over });

describe('the exchange rates, in the console', () => {
  let host: HTMLElement;
  let calls: Array<[string, ...unknown[]]>;
  let list: RateList;
  let answers: Record<string, unknown>;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    calls = [];
    list = listOf();
    const act_ = (name: string, change: (v: RateView, body: never) => RateView) => async (currency: string, body: unknown) => {
      calls.push([name, currency, body]);
      return { data: change(list.items.find((v) => v.currency === currency)!, body as never) };
    };
    answers = {
      exchangeRates: async () => ({ data: list }),
      countryCatalogue: async () => ({ data: { items: [{ code: 'KE', name: 'Kenya', currency: 'KES' }, { code: 'NL', name: 'Netherlands', currency: 'EUR' }, { code: 'BE', name: 'Belgium', currency: 'EUR' }, { code: 'ET', name: 'Ethiopia', currency: 'ETB' }, { code: 'ZM', name: 'Zambia', currency: 'ZMW' }] } }),
      approveExchangeRate: act_('approve', (v) => ({ ...v, perBase: 133, from: 'hand', held: undefined, proposal: undefined, hand: { askedBy: 'Baraka Mwangi', approvedBy: 'Amina Otieno', at: '2026-12-24T08:00:00Z', reason: 'The bank’s rate this week' } })),
      declineExchangeRate: act_('decline', (v) => ({ ...v, proposal: undefined })),
      dailyExchangeRate: act_('daily', (v) => ({ ...v, perBase: v.daily!.perBase, from: 'central_banks', day: v.daily!.day, hand: undefined, apartPct: undefined })),
      askExchangeRate: act_('ask', (v, body: { perBase: number; reason: string }) => ({ ...v, proposal: { ...body, by: 'Amina Otieno', at: '2026-12-24T08:00:00Z', mine: true } })),
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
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
  const sheet = () => document.body.querySelector<HTMLElement>('.sheet')!;
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('what waits on a person stands first; each says its rate, where it comes from and of which day, by the money’s own name', async () => {
    await mount();
    expect([...host.querySelectorAll('[data-rate]')].map((r) => r.getAttribute('data-rate'))).toEqual(['KES', 'ETB', 'EUR']);
    expect(rowOf('KES').textContent).toContain('KES — Kenyan Shilling');
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.line', { rate: '130.16', currency: 'KES' }));
    expect(rowOf('KES').textContent).toContain('Kenya');
    // Read and not used: the figure, what the second source says, and that the one in use stays.
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.heldDiffers', { rate: '13.02', other: '130.27' }));
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.tag.held'));
    expect(rowOf('ETB').textContent).toContain('From the central banks, Dec 23, 2026');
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

  it('a colleague’s rate is approved in one tap, and the row stands as the server answers; declined, it says why', async () => {
    await mount();
    await tap(withText(rowOf('KES'), 'button', t('tower.fxrates.approve')));
    await settle();
    expect(calls).toEqual([['approve', 'KES', { by: 'Amina Otieno' }]]);
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.line', { rate: '133', currency: 'KES' }));
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.tag.hand'));
    expect(withText(rowOf('KES'), 'button', t('tower.fxrates.approve'))).toBeUndefined();
  });

  it('declining asks why first', async () => {
    await mount();
    await tap(withText(rowOf('KES'), 'button', t('tower.fxrates.decline')));
    const go = () => withText(sheet(), 'button.cbtn--primary', t('tower.fxrates.decline')) as HTMLButtonElement;
    expect(go().disabled).toBe(true);
    await typeInto(sheet().querySelector('input')!, 'Far from the market');
    await tap(go());
    await settle();
    expect(calls).toEqual([['decline', 'KES', { reason: 'Far from the market', by: 'Amina Otieno' }]]);
  });

  it('one’s own is never approved by oneself: said, and taken back instead', async () => {
    list.items[2].proposal!.mine = true;
    await mount();
    expect(withText(rowOf('KES'), 'button', t('tower.fxrates.approve'))).toBeUndefined();
    expect(rowOf('KES').textContent).toContain(t('tower.fxrates.mineWaits'));
    await tap(withText(rowOf('KES'), 'button', t('tower.fxrates.takeBack')));
    expect(sheet().textContent).toContain(t('tower.fxrates.takeBackTitle', { currency: 'KES' }));
  });

  it('by hand: the number is read with a comma or a point, how far it lies is said as it is typed, and it waits for a second person', async () => {
    await mount();
    await tap(withText(rowOf('ETB'), 'button', t('tower.fxrates.set')));
    const [rate, why] = [...sheet().querySelectorAll('input')];
    const send = () => withText(sheet(), 'button', t('tower.fxrates.ask')) as HTMLButtonElement;
    await typeInto(rate, '1.300,5');
    expect(sheet().textContent).toContain(t('tower.fxrates.f.notNumber'));
    await typeInto(rate, '16,2');
    expect(sheet().textContent).toContain(t('tower.fxrates.f.far'));
    expect(sheet().textContent).toContain(t('tower.fxrates.below', { pct: '90' }));
    await typeInto(rate, '165');
    expect(sheet().textContent).toContain(t('tower.fxrates.above', { pct: '2' }));
    expect(sheet().textContent).not.toContain(t('tower.fxrates.f.far'));
    expect(send().disabled).toBe(true);
    await typeInto(why, 'Our bank’s contract');
    await tap(send());
    await settle();
    expect(calls).toEqual([['ask', 'ETB', { perBase: 165, reason: 'Our bank’s contract', by: 'Amina Otieno' }]]);
    expect(document.body.querySelector('.sheet')).toBeNull();
    expect(rowOf('ETB').textContent).toContain(t('tower.fxrates.mineWaits'));
  });

  it('a refusal of the form is said in the form, which stays as it was filled in', async () => {
    answers.askExchangeRate = async () => ({ error: { code: 'INVALID_STATE', status: 409, message: 'A rate for ETB already waits for a second person', detail: 'A rate for ETB already waits for a second person' } });
    await mount();
    await tap(withText(rowOf('ETB'), 'button', t('tower.fxrates.set')));
    const [rate, why] = [...sheet().querySelectorAll('input')];
    await typeInto(rate, '165');
    await typeInto(why, 'Our bank’s contract');
    await tap(withText(sheet(), 'button', t('tower.fxrates.ask')));
    await settle();
    expect(sheet().querySelector('[role="alert"]')?.textContent).toBeTruthy();
    expect((sheet().querySelector('input') as HTMLInputElement).value).toBe('165');
  });

  it('back to the daily rate in one tap, offered only where the rate was set by hand', async () => {
    await mount();
    expect(withText(rowOf('ETB'), 'button', t('tower.fxrates.daily'))).toBeUndefined();
    await tap(withText(rowOf('EUR'), 'button', t('tower.fxrates.daily')));
    await settle();
    expect(calls).toEqual([['daily', 'EUR', { by: 'Amina Otieno' }]]);
    expect(rowOf('EUR').textContent).toContain(t('tower.fxrates.tag.daily'));
  });

  it('a notice opens its currency: marked in words and brought to, also out of the fold', async () => {
    await mount({ currency: 'KES', seq: 1 });
    expect(rowOf('KES').textContent).toContain(t('common.thisOne'));
    expect(document.activeElement).toBe(rowOf('KES'));
    expect(rowOf('EUR').textContent).not.toContain(t('common.thisOne'));
    await act(async () => render(null, host));
    await mount({ currency: 'ZMW', seq: 2 });
    expect(rowOf('ZMW').textContent).toContain(t('common.thisOne'));
  });

  it('the rules underneath: what is a number, how far is far, and what is said of a silent source, an old rate and each change', () => {
    expect(['130', '130,25', ' 0.935 ', '1e3', '-2', '0', '', '1,2,3', '12 3'].map(rateTyped)).toEqual([130, 130.25, 0.935, null, null, null, null, null, null]);
    expect([rateShown(4334.92), rateShown(0.934821), rateShown(130)]).toEqual(['4,334.92', '0.934821', '130']);
    expect([moveOf(143, 130), moveOf(130, 130), moveOf(5, undefined)]).toEqual([FAR_PCT, 0, undefined]);
    expect([moveLine(0, t), moveLine(undefined, t)]).toEqual([null, null]);
    expect(moveLine(-2.34, t)).toBe(t('tower.fxrates.below', { pct: '2.3' }));
    expect(feedLines({ on: false, silent: [] }, t)).toEqual({ line: t('tower.fxrates.notRead'), silent: null });
    expect(feedLines({ on: true, silent: [] }, t).line).toBe(t('tower.fxrates.readNotYet'));
    expect(feedLines({ on: true, lastAt: '2026-12-24T06:00:00Z', silent: ['market'] }, t).silent).toBe(t('tower.fxrates.silent.market'));
    expect(feedLines({ on: true, silent: ['central_banks'] }, t).silent).toBe(t('tower.fxrates.silent.centralBanks'));
    expect(feedLines({ on: true, silent: ['central_banks', 'market'] }, t).silent).toBe(t('tower.fxrates.silent.both'));
    const old: RateView = { currency: 'KES', countries: ['KE'], perBase: 130, from: 'market', at: '2026-12-20T06:00:00Z', old: true, changes: [] };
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
