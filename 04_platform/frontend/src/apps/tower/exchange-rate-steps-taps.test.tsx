// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { RateList, RateProposal, RateView } from './exchangeRates';
import { CountryRateSteps, forgetBegunRates } from './screens/ExchangeRateSteps';
import { ExchangeRatesScreen } from './screens/ExchangeRatesScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2027-01-01 — AN EXCHANGE RATE SET BY HAND, TAPPED THROUGH (ExchangeRateSteps.tsx; the owner: "Build the exchange rates first"). A small
 * server that keeps two rates, and two of us: each act is seen in what comes back to the other. Held here is what walking it found: the
 * euro's line taken for the dollar's; a figure the second person could check nowhere; what it does to a price not said; no last day, and not
 * said so; a rate approved that was not the one looked at; and a second person nobody could be.
 */
const AMINA = 'Amina Otieno';
const BRIAN = 'Brian Kamau';
const EURO = 0.94269;
const BANK = 'Central Bank of Kenya, 31 December';
const LINK = 'https://www.centralbank.go.ke/rates';

describe('an exchange rate by hand, step by step', () => {
  let host: HTMLElement;
  let me: string;
  let calls: Array<[string, ...unknown[]]>;
  let kes: RateView;
  let proposal: (Omit<RateProposal, 'mine'> & { mine?: boolean }) | null;
  let staff: string[];
  let refuse: Record<string, string>;
  let actions: TowerActions;

  const no = (detail: string) => ({ error: { code: 'INVALID_STATE', status: 409, detail, message: detail } });
  const shown = (): RateView => ({ ...kes, seconds: staff.filter((s) => s !== me), proposal: proposal ? ({ ...proposal, mine: proposal.by === me } as RateProposal) : undefined });
  const list = (): RateList => ({
    base: 'USD',
    euro: EURO,
    feed: { on: true, lastAt: '2027-01-01T01:15:00Z', silent: [] },
    items: [shown(), { currency: 'ETB', countries: ['ET'], paysIn: ['ET'], perBase: 162.03, from: 'central_banks', day: '2026-12-31', at: '2027-01-01T01:15:00Z', old: false, changes: [] }, { currency: 'XAF', countries: [], paysIn: ['CM', 'TD'], old: false, changes: [], seconds: staff.filter((s) => s !== me) }],
  });

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    me = AMINA;
    calls = [];
    proposal = null;
    staff = [AMINA, BRIAN];
    refuse = {};
    kes = { currency: 'KES', countries: ['KE'], paysIn: ['KE'], perBase: 129.94, from: 'central_banks', day: '2026-12-31', at: '2027-01-01T01:15:00Z', old: false, daily: { perBase: 129.94, day: '2026-12-31', from: 'central_banks' }, changes: [] };
    const does = (name: string, change: (body: never) => void) => async (currency: string, body: unknown) => {
      calls.push([name, currency, body]);
      if (refuse[name]) return no(refuse[name]);
      change(body as never);
      return { data: shown() };
    };
    const api: Record<string, unknown> = {
      exchangeRates: async () => ({ data: list() }),
      askExchangeRate: does('ask', (b: { quoted: { one: string; is: number; in: string }; source?: string; link?: string; until?: string; reason: string; by: string }) => {
        const perBase = b.quoted.one === 'EUR' ? b.quoted.is * EURO : b.quoted.is;
        proposal = { perBase, quoted: b.quoted, source: b.source, link: b.link, until: b.until, reason: b.reason, by: b.by, at: '2027-01-01T02:00:00Z', movePct: Math.round((perBase / kes.perBase! - 1) * 1000) / 10 };
      }),
      approveExchangeRate: does('approve', () => {
        kes = { ...kes, perBase: proposal!.perBase, from: 'hand', apartPct: proposal!.movePct, hand: { askedBy: proposal!.by, approvedBy: me, at: '2027-01-01T02:05:00Z', reason: proposal!.reason, until: proposal!.until } };
        proposal = null;
      }),
      declineExchangeRate: does('decline', () => void (proposal = null)),
      dailyExchangeRate: does('daily', () => void (kes = { ...kes, perBase: kes.daily!.perBase, from: 'central_banks', hand: undefined, apartPct: undefined })),
    };
    const client = { api: new Proxy({}, { get: (_o, k) => api[k as string] ?? (() => new Promise(() => undefined)) }) };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    forgetBegunRates();
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });

  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const state = () => ({ who: { name: me }, picked: null }) as unknown as TowerState;
  /** The page as somebody else opens it, from the notice they have. */
  const as = async (who: string, currency = 'KES') => {
    await act(async () => render(null, host));
    me = who;
    await act(async () => render(<ExchangeRatesScreen state={state()} actions={actions} asked={{ currency, seq: 1 }} />, host));
    await settle();
  };
  const said = () => host.querySelector('.twr-steps__body')!.textContent ?? '';
  const button = (words: string) => withText(host, 'button', words) as HTMLButtonElement | undefined;
  const choose = (words: string) => tap([...host.querySelectorAll('[role="radio"]')].find((r) => r.textContent?.includes(words)) as HTMLElement);
  const press = async (words: string) => {
    await tap(button(words)!);
    await settle();
  };
  const type = async (id: string, value: string) => {
    const el = host.querySelector<HTMLInputElement>(`#${id}`)!;
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const figure = async (is: string) => {
    await press(t('tower.fxrates.set'));
    await type('fx-figure', is);
    await type('fx-source', BANK);
    await type('fx-link', LINK);
  };
  const ask = async (is = '145') => {
    await figure(is);
    await press(t('common.next'));
    await type('fx-why', 'Our bank sells at this rate this week');
    await choose(t('tower.fx.long.week'));
  };

  it('in order, it says so, with what a hundred of one money is in another; nothing has to be done', async () => {
    await as(AMINA);
    expect(said()).toContain(t('tower.fx.fine'));
    expect(said()).toContain('KES');
    expect(said()).toContain('12,994.00');
    expect(said()).toContain('Kenya');
  });

  it('the euro’s line copied for the dollar’s is asked about, and put right in one press', async () => {
    await as(AMINA);
    await figure('137,80');
    expect(said()).toContain(t('tower.fx.slip.line', { one: 'EUR', in: 'KES' }));
    await press(t('tower.fx.slip.yes'));
    expect(said()).not.toContain(t('tower.fx.slip.yes'));
    expect(said()).toContain(t('tower.fx.comes', { rate: '129.903', currency: 'KES' }));
    // A slipped comma is another thing, and said as one.
    await type('fx-figure', '13,78');
    expect(said()).toContain(t('tower.fx.slip.less', { n: 10 }));
  });

  it('it does not go on without the place it was read, nor is it asked for without an until when', async () => {
    await as(AMINA);
    await press(t('tower.fxrates.set'));
    await type('fx-figure', '145');
    expect(button(t('common.next'))!.disabled).toBe(true);
    await type('fx-source', BANK);
    expect(button(t('common.next'))!.disabled).toBe(false);
    await press(t('common.next'));
    await type('fx-why', 'Our bank sells at this rate this week');
    expect(button(t('tower.fxrates.ask'))!.disabled).toBe(true);
    await choose(t('tower.fx.long.open'));
    expect(button(t('tower.fxrates.ask'))!.disabled).toBe(false);
    expect(said()).toContain(t('tower.fx.b.open'));
    await press(t('tower.fxrates.ask'));
    expect(calls).toEqual([['ask', 'KES', { quoted: { one: 'USD', is: 145, in: 'KES' }, source: BANK, reason: 'Our bank sells at this rate this week', by: AMINA }]]);
  });

  it('asked by one, read where it stands and approved by another, and given back to the daily rate', async () => {
    await as(AMINA);
    await ask();
    // What it does, for whom, from when, who is told and whether it can be undone: said before it is pressed.
    expect(said()).toContain(t('tower.fx.b.what', { rate: '145', currency: 'KES' }));
    expect(said()).toContain(t('tower.fx.b.told', { names: BRIAN }));
    await press(t('tower.fxrates.ask'));
    expect(calls[0]).toEqual(['ask', 'KES', expect.objectContaining({ quoted: { one: 'USD', is: 145, in: 'KES' }, source: BANK, link: LINK, until: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10) })]);
    expect(said()).toContain(t('tower.fx.second.mine'));
    expect(button(t('tower.fxrates.approve'))).toBeUndefined();

    await as(BRIAN);
    expect(said()).toContain(BANK);
    expect(host.querySelector<HTMLAnchorElement>(`a[href="${LINK}"]`)?.rel).toContain('noopener');
    expect(said()).toContain('14,500.00');
    expect(button(t('tower.fxrates.approve'))!.disabled).toBe(true);
    await act(async () => void host.querySelector<HTMLInputElement>('#fx-read')!.click());
    await press(t('tower.fxrates.approve'));
    // The one that was looked at, and no other.
    expect(calls[1]).toEqual(['approve', 'KES', { askedAt: '2027-01-01T02:00:00Z', by: BRIAN }]);
    expect(said()).toContain(t('tower.fx.approved'));

    await as(AMINA);
    expect(said()).toContain(t('tower.fxrates.daily'));
    await press(t('tower.fxrates.daily'));
    expect(calls[2]).toEqual(['daily', 'KES', { by: AMINA }]);
    expect(said()).toContain(t('tower.fx.backed'));
  });

  it('declined with the reason its asker reads; taken back by whoever asked', async () => {
    await as(AMINA);
    await ask();
    await press(t('tower.fxrates.ask'));
    await as(BRIAN);
    await press(t('tower.fxrates.decline'));
    const go = () => [...host.querySelectorAll<HTMLButtonElement>('button.cbtn--primary')].find((b) => b.textContent === t('tower.fxrates.decline'))!;
    expect([go().disabled, button(t('tower.fxrates.approve'))!.disabled]).toEqual([true, true]);
    expect(said()).toContain(t('tower.fx.why.reads', { by: AMINA }));
    await type('fx-whynot', 'The bank writes 130');
    await tap(go());
    await settle();
    expect(calls[1]).toEqual(['decline', 'KES', { reason: 'The bank writes 130', by: BRIAN }]);
    expect(said()).toContain(t('tower.fx.declined', { by: AMINA }));

    await as(AMINA);
    await ask('133');
    await press(t('tower.fxrates.ask'));
    await press(t('tower.fxrates.takeBack'));
    await type('fx-whynot', 'I read the wrong day');
    await press(t('tower.fxrates.takeBack'));
    expect(calls[3]).toEqual(['decline', 'KES', { reason: 'I read the wrong day', by: AMINA }]);
    expect(said()).toContain(t('tower.fx.tookBack'));
  });

  it('a refusal is said above the step, and what was typed stays; somebody who can be the second is missed before it is asked', async () => {
    refuse.ask = 'A rate for KES already waits for a second person';
    staff = [AMINA];
    await as(AMINA);
    await ask();
    expect(said()).toContain(t('tower.pm.nobody'));
    await press(t('tower.fxrates.ask'));
    expect(host.querySelector('.cerr[role="alert"]')?.textContent).toContain('already waits');
    expect(host.querySelector<HTMLInputElement>('#fx-why')!.value).toBe('Our bank sells at this rate this week');
  });

  it('begun and left, it goes on where it was', async () => {
    await as(AMINA);
    await figure('145');
    await press(t('tower.steps.leave'));
    await press(t('tower.zp.goOn'));
    expect(said()).toContain(BANK);
    // Another of us at the same screen begins with nothing of theirs.
    await as(BRIAN);
    expect(said()).toContain(t('tower.fx.fine'));
  });

  it('a figure read and not used is taken over in one press, with where it stands', async () => {
    kes = { ...kes, held: { perBase: 150, day: '2027-01-01', from: 'central_banks', why: 'differs', other: 130.1, since: '2027-01-01T01:15:00Z' } };
    await as(AMINA);
    const use = [...host.querySelectorAll<HTMLButtonElement>('button')].filter((b) => b.textContent === t('tower.fx.use'));
    expect(use).toHaveLength(2);
    await tap(use[1]);
    expect(host.querySelector<HTMLInputElement>('#fx-figure')!.value).toBe('130.1');
    expect(host.querySelector<HTMLInputElement>('#fx-source')!.value).toBe(t('tower.fx.src.market'));
  });

  it('a country being opened that has no rate asks for it in the same steps, and is gone back to', async () => {
    const onLeave = vi.fn();
    await act(async () => render(<CountryRateSteps state={state()} actions={actions} currency="XAF" onLeave={onLeave} />, host));
    await settle();
    expect(said()).toContain(t('tower.fx.none', { currency: 'XAF' }));
    await press(t('tower.steps.leave'));
    expect(onLeave).toHaveBeenCalledOnce();
    await act(async () => render(null, host));
    // Money of a country somebody else keeps: said, in place of an empty page.
    await act(async () => render(<CountryRateSteps state={state()} actions={actions} currency="ZMW" onLeave={onLeave} />, host));
    await settle();
    expect(host.textContent).toContain(t('tower.fx.notYours'));
  });
});
