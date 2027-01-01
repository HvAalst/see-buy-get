// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { openShop, runShopApp, SHOP, standInServer } from './hookHarness';
import { EMPTY_ACCEPT, money } from './logic';
import { AcceptScreen } from './screens/AcceptScreen';
import { HomeScreen } from './screens/HomeScreen';
import type { AgentActions, AgentState } from './useAgentApp';
import type { IntakePreview, TakeInTerms } from './types';

/*
 * 2026-12-27 — THE COUNTER'S SCREENS WHERE IT IS PAID BY PHONE OR QR CODE (the owner: "Build these 4"). Held to here: the take-in says what is
 * to be paid — not cash to collect — and its button waits for it; "Collect the cash" comes back where cash is chosen; with the balance
 * too low for cash the take-in opens all the same, saying for what; and the day's top-up opens with the day's own amount in it.
 */
const TERMS: TakeInTerms = { promise: 'ours', jurisdiction: 'NL', level: 'full', coverLimit: 500, coverBasis: 'declared', currency: 'EUR', cashAccepted: true, paidOut: true, counterPay: { by: 'qr', currency: 'EUR' } };
const base = async (over: Partial<AgentState> = {}): Promise<AgentState> => {
  const app = await runShopApp(standInServer(openShop({ me: { data: { did: SHOP, displayName: 'Hoek', status: 'active', country: 'NL', currency: 'EUR', balance: 2, pricePerParcel: 5 } } })));
  const state = app.state;
  await app.stop();
  return { ...state, ...over } as AgentState;
};
const acted: Array<[string, unknown[]]> = [];
/** The home screen's card for notices reads an inbox as it opens: an empty one. */
const notifications = { inbox: async () => ({ data: { items: [], unread: 0 }, error: null, status: 200 }) };
const actions = (given: Record<string, unknown> = {}, over: Record<string, unknown> = { notifications, ...given }) =>
  new Proxy(over, { get: (o, k: string) => (k in o ? o[k] : (...a: unknown[]) => (acted.push([k, a]), Promise.resolve({ data: null, error: null }))) }) as unknown as AgentActions;
let host: HTMLElement;
const draw = async (node: Parameters<typeof render>[0]) => {
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(node, host));
};
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
  localStorage.clear();
  sessionStorage.clear();
  acted.length = 0;
});
const EUR6 = money(6, 'EUR');
const button = (words: string) => withText(document.body, 'button', words) as HTMLButtonElement | undefined;

describe('the take-in', () => {
  const walkUp = (over: Partial<AgentState> = {}) =>
    base({ takeInTerms: TERMS, takeInTermsState: 'ready', acceptPrice: { gross: 6, currency: 'EUR' }, accept: { ...EMPTY_ACCEPT, parcelId: 'PUD-AB12CD', senderMobile: '+31600000001' }, ...over });

  it('a parcel with no booking: what is to be paid, asked once the rest is there — and nothing says to collect cash', async () => {
    await draw(<AcceptScreen state={await walkUp()} actions={actions()} />);
    expect(host.textContent).toContain(t('agent.counterPay.title'));
    expect(host.textContent).toContain(t('agent.counterPay.priceSaid'));
    expect(host.textContent).not.toContain(t('agent.accept.collectCash'));
    // Not measured, no shop to go to: the payment waits, why is said, and the button names no amount yet.
    expect(button(t('agent.accept.pay.askQr'))!.disabled).toBe(true);
    const cash = withText(host, 'button, label', t('agent.counterPay.cash'));
    await tap(cash?.querySelector('input') ?? cash);
    expect(acted.find(([k]) => k === 'payInCash')?.[1]).toEqual([expect.objectContaining({ for: 'take_in', ref: 'PUD-AB12CD', amount: 6 }), true]);
  });

  it('cash chosen: the cash to collect, as it was', async () => {
    await draw(<AcceptScreen state={await walkUp({ payCashFor: 'take_in|PUD-AB12CD' })} actions={actions()} />);
    expect(host.textContent).toContain(t('agent.accept.collectCash'));
    expect(host.textContent).toContain(t('agent.counterPay.cashNote'));
  });

  const preview = { parcelId: 'PUD-AB12CD', kind: 'peer_send', status: 'Created', intakeReady: true, cashDue: 6, currency: 'EUR', size: 'S', weightKg: 1, fragile: false, destZone: 'Z', destShopName: 'Mama', weighs: false, terms: TERMS } as unknown as IntakePreview;
  it('a booked one: paid first, the button waits; in cash its button says so', async () => {
    const booked = (over: Partial<AgentState>) => walkUp({ preMint: preview, preMintState: 'ready', intakePhotoRef: 'photo_1', ...over });
    await draw(<AcceptScreen state={await booked({})} actions={actions()} />);
    expect(button(t('agent.accept.collectAndTakeIn', { amount: EUR6 }))).toBeUndefined();
    expect(button(t('agent.accept.takeIn'))!.disabled).toBe(true);
    expect(host.textContent).toContain(t('agent.counterPay.first'));
    expect(button(t('agent.counterPay.askQr', { amount: EUR6 }))!.disabled).toBe(false);
    await act(async () => render(null, host));
    await draw(<AcceptScreen state={await booked({ payCashFor: 'booked|PUD-AB12CD' })} actions={actions()} />);
    expect(button(t('agent.accept.collectAndTakeIn', { amount: EUR6 }))!.disabled).toBe(false);
  });

  it('taken in on it: said as paid, with no cash to take', async () => {
    await draw(<AcceptScreen state={await walkUp({ accept: { ...EMPTY_ACCEPT }, acceptedLabel: { parcelId: 'PUD-AB12CD', paidHere: { amount: 6, currency: 'EUR' } } })} actions={actions()} />);
    expect(document.body.textContent).toContain(t('agent.counterPay.done', { amount: EUR6 }));
    expect(document.body.textContent).not.toContain(t('agent.accept.walkInCash', { amount: EUR6 }));
  });
});

describe('home', () => {
  it('a balance too low for cash: the take-in opens for what is paid by phone or QR code, and says so; else it waits for the top-up', async () => {
    const low = { ok: false, code: 'WALLET_INSUFFICIENT', balance: 2, shortfall: 4 };
    await draw(<HomeScreen state={await base({ gate: { ...low, paidOk: true } as never })} actions={actions()} />);
    const row = [...host.querySelectorAll<HTMLButtonElement>('button.row')].find((r) => r.textContent?.includes(t('agent.counterPay.homeSub')));
    expect(row?.disabled).toBe(false);
    await tap(row);
    expect(acted.filter(([k]) => k === 'go').map(([, a]) => a)).toEqual([['accept']]);
    await act(async () => render(null, host));
    await draw(<HomeScreen state={await base({ gate: low as never })} actions={actions()} />);
    expect(host.textContent).not.toContain(t('agent.counterPay.homeSub'));
    expect([...host.querySelectorAll<HTMLButtonElement>('button.row')].some((r) => r.disabled && r.textContent?.includes(t('agent.home.topUpFirst')))).toBe(true);
  });

  it('stopped by staff: open for what was booked here before, and the wallet is not what it waits for (2027-01-01)', async () => {
    const tile = () => [...host.querySelectorAll<HTMLButtonElement>('button.row')].find((r) => r.textContent?.includes(t('agent.accept.title')));
    await draw(<HomeScreen state={await base({ gate: { ok: false, code: 'SHOP_STOPPED', balance: 900 } as never })} actions={actions()} />);
    expect(tile()?.disabled).toBe(false);
    expect(tile()?.textContent).toContain(t('agent.home.bookedOnly'));
    for (const code of ['ID_HELD', 'LICENCE_LAPSED']) {
      await act(async () => render(null, host));
      await draw(<HomeScreen state={await base({ gate: { ok: false, code, balance: 900 } as never })} actions={actions()} />);
      expect({ code, shut: tile()?.disabled, said: tile()?.textContent?.includes(t('agent.home.shutNow')), topUp: tile()?.textContent?.includes(t('agent.home.topUpFirst')) }).toEqual({ code, shut: true, said: true, topUp: false });
    }
  });

  it('from the cash-up to the top-up in one tap, with the day’s own amount in it', async () => {
    const day = { day: '2026-12-27', today: '2026-12-27', clock: 'Europe/Amsterdam', currency: 'EUR', onlyYours: false, taken: 12, givenBack: 0, extraDays: 0, inTill: 12, count: 2, people: [], lines: [], topUp: { left: 9.25, toppedUp: 0, amount: 9.25 } };
    const cashUp = vi.fn(async () => ({ data: day, error: null, status: 200 }));
    await draw(<HomeScreen state={await base({ topUpNeedsPhone: false } as never)} actions={actions({ cashUp })} />);
    await tap([...host.querySelectorAll('button')].find((b) => b.textContent?.includes(t('agent.cashUp.row'))));
    await tap(button(t('agent.cashUp.topUpNow', { amount: money(9.25, 'EUR') })));
    expect((document.getElementById('topup') as HTMLInputElement).value).toBe('9.25');
  });
});
