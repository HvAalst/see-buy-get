// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { renderToString } from 'preact-render-to-string';
import { t } from './i18n';
import { onLaunch } from './launch';
import { cash } from './money';
import { CarrierPayBody, CarrierPayCard, dayShort, paidReady, toHandOver, type HandAccount, type MyCarrierAccounts, type SettlementRow } from './carrierPay';
import { pastLink, tap, withText } from './taps';

/*
 * 2026-12-26 — WHAT A CARRIER OWES YOU, WEEK BY WEEK (the owner: "the partner app should handle this"). Held to here: the hand reads
 * what it is owed for the weeks that are over and by when, what it holds of the carrier's cash, and whether a payment came is its own
 * word: "yes" in one tap, "no" with what happened. What it hands over goes with this week's cash too, at the figure on the screen, and a
 * figure that moved is read again. Nothing at all where no carrier owes this sign-in anything.
 */
const tt = t as never;
const sum = (over: Partial<HandAccount['due']> = {}) => ({ amount: 0, steps: 0, earned: 0, cash: 0, ...over });
const account = (over: Partial<HandAccount> = {}): HandAccount => ({ carrierEntityId: 'nile', carrierName: 'Nile Couriers', payeeId: 'did:shop', payeeKind: 'shop', name: 'Kampala Duka', currency: 'UGX', due: sum(), running: sum(), overdue: false, ...over });
const payment = (over: Partial<SettlementRow> = {}): SettlementRow => ({ settlementId: 'cs_1', carrierEntityId: 'nile', carrierName: 'Nile Couriers', payeeId: 'did:shop', payeeKind: 'shop', name: 'Kampala Duka', currency: 'UGX', amount: 600, from: 'carrier', steps: 3, earned: 600, cash: 0, firstDay: '2026-12-13', lastDay: '2026-12-19', way: 'phone', reference: 'MM-77', saidAt: '2026-12-21T09:00:00.000Z', state: 'said', ...over });
const nothing = { onYes: () => undefined, onNo: () => undefined, onHandOver: () => undefined, onAgain: () => undefined, onSteps: () => undefined };
const body = (a: HandAccount, history: SettlementRow[] = []) => renderToString(<CarrierPayBody a={a} history={history} acts={nothing} t={tt} />);
const money = (n: number) => cash(n, 'UGX');

describe('what stands between a carrier and a hand', () => {
  it('owed for the weeks that are over, by its day; past it, said late — and what this week adds is apart', () => {
    const html = body(account({ due: sum({ amount: 600, earned: 600, steps: 3 }), running: sum({ amount: 150, earned: 150, steps: 1 }), payBy: '2026-12-26' }));
    expect(html).toContain(t('partner.hand.owes', { carrier: 'Nile Couriers', amount: money(600) }));
    expect(html).toContain(t('partner.hand.by', { date: dayShort('2026-12-26') }));
    expect(html).toContain(t('partner.hand.running', { amount: money(150) }));
    expect(html).not.toContain(t('partner.hand.handOver', { amount: money(600) }));
    const late = body(account({ due: sum({ amount: 600 }), payBy: '2026-12-26', overdue: true }));
    expect(late).toContain(t('partner.hand.late', { date: dayShort('2026-12-26') }));
    expect(late).not.toContain(t('partner.hand.by', { date: dayShort('2026-12-26') }));
  });

  it('holding more of its cash than it earned: how much, by when, and what it earned against it', () => {
    const html = body(account({ due: sum({ amount: -1300, earned: 200, cash: 1500, steps: 1 }), payBy: '2026-12-26' }));
    expect(html).toContain(t('partner.hand.holds', { carrier: 'Nile Couriers', amount: money(1300) }));
    expect(html).toContain(t('partner.hand.handBy', { date: dayShort('2026-12-26') }));
    expect(html).toContain(t('partner.hand.less', { earned: money(200), cash: money(1500) }));
    expect(html).toContain(t('partner.hand.handOver', { amount: money(1300) }));
  });

  it('hands over all it holds, this week’s too; the closed weeks alone where this week earned more than it took', () => {
    expect(toHandOver({ due: sum({ amount: -1300 }), running: sum({ amount: -500 }) })).toEqual({ amount: 1800, all: true });
    expect(toHandOver({ due: sum(), running: sum({ amount: -500 }) })).toEqual({ amount: 500, all: true });
    expect(toHandOver({ due: sum({ amount: -300 }), running: sum({ amount: 400 }) })).toEqual({ amount: 300, all: false });
    expect(toHandOver({ due: sum({ amount: 600 }), running: sum({ amount: -500 }) })).toBeNull();
    expect(toHandOver({ due: sum(), running: sum() })).toBeNull();
  });

  it('cash needs no reference; a bank or a phone payment does', () => {
    expect([paidReady('cash', ''), paidReady('phone', '  '), paidReady('bank', ''), paidReady('phone', 'MM-1')]).toEqual([true, false, false, true]);
  });

  it('a payment the carrier says it made asks this hand; one the hand said it made waits for the carrier, or was denied by it', () => {
    const asked = body(account({ open: payment() }));
    expect(asked).toContain(t('partner.hand.saidPaid', { carrier: 'Nile Couriers', amount: money(600), date: dayShort('2026-12-21') }));
    expect(asked).toContain('MM-77');
    const waits = body(account({ open: payment({ from: 'hand' }) }));
    expect(waits).toContain(t('partner.hand.waits', { carrier: 'Nile Couriers', amount: money(600), date: dayShort('2026-12-21') }));
    expect(waits).not.toContain(t('partner.hand.yes'));
    const denied = body(account({ open: payment({ from: 'hand', state: 'not_received', note: 'No such number' }) }));
    expect(denied).toContain('No such number');
    expect(denied).toContain(t('partner.hand.again'));
  });

  it('2026-12-29 — owed something, and nowhere to send it: said, with the place to set it one tap away; nothing of it where only cash is held', async () => {
    const owes = account({ due: sum({ amount: 600, earned: 600, steps: 3 }) });
    const holds = account({ due: sum({ amount: -1300, cash: 1300 }) });
    const html = (a: HandAccount, needsNumber: boolean) => renderToString(<CarrierPayBody a={a} history={[]} needsNumber={needsNumber} acts={nothing} t={tt} />);
    expect(html(owes, true)).toContain(t('partner.needsNumber'));
    expect(html(owes, false)).not.toContain(t('partner.needsNumber'));
    // E14 — for a week that is over, the carrier's days to pay start only then, and the one who can start them reads it.
    const days = t('partner.needsNumber.days', { carrier: owes.carrierName });
    expect(html({ ...owes, waitsForNumber: true, payBy: undefined }, true)).toContain(days);
    expect(html(owes, true)).not.toContain(days);
    expect(html(holds, true)).not.toContain(t('partner.needsNumber'));
    const opened: string[] = [];
    const stop = onLaunch('settings', (page) => void opened.push(page as string));
    const el = document.body.appendChild(document.createElement('div'));
    act(() => render(<CarrierPayBody a={owes} history={[]} needsNumber acts={nothing} t={tt} />, el));
    await tap(withText(el, 'button', t('partner.needsNumber.set')));
    expect(opened).toEqual(['payout']);
    stop();
    render(null, el);
    el.remove();
  });

  it('the day is the day itself, in every time zone', () => {
    expect(dayShort('2026-12-26')).toBe(dayShort('2026-12-26T23:30:00.000Z'));
  });
});

/* ------------------------------------------------------------------------------ tapped -- */

let host: HTMLElement;
afterEach(() => {
  if (host) render(null, host);
  document.body.innerHTML = '';
});

type Call = { method: string; path: string; options: { params?: { path?: Record<string, string> }; body?: Record<string, unknown> } };
async function show(views: MyCarrierAccounts[], refuse?: (call: Call) => { code: string; message: string } | null) {
  const calls: Call[] = [];
  let reads = 0;
  const say = (method: string) => async (path: string, options: Call['options']) => {
    const call = { method, path, options };
    calls.push(call);
    if (method === 'GET') return path.endsWith('/accounts') ? { data: views[Math.min(reads++, views.length - 1)], error: null } : { data: { lines: [] }, error: null };
    const no = refuse?.(call);
    return no ? { data: undefined, error: { status: 400, ...no } } : { data: {}, error: null };
  };
  const sbg = { request: (fn: (c: unknown) => Promise<unknown>) => fn({ GET: say('GET'), POST: say('POST') }) };
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(<CarrierPayCard sbg={sbg as never} />, host));
  await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
  return { calls, posts: () => calls.filter((c) => c.method === 'POST') };
}
const button = (text: string) => withText(document.body, 'button', text) as HTMLButtonElement | undefined;
const type = async (id: string, value: string) => {
  const el = document.getElementById(id) as HTMLInputElement;
  await act(async () => {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
};

describe('answered and handed over', () => {
  it('nothing at all where no carrier owes this sign-in', async () => {
    await show([{ items: [], history: [] }]);
    expect(host.textContent).toBe('');
  });

  it('"yes" is one tap, and the card is read again', async () => {
    const { posts } = await show([
      { items: [account({ open: payment() })], history: [payment()] },
      { items: [account({ due: sum({ amount: 50 }) })], history: [payment({ state: 'received' })] },
    ]);
    await tap(button(t('partner.hand.yes')));
    expect(posts()).toEqual([expect.objectContaining({ path: '/v1/sbg/partner-owed/payments/{settlementId}/answer', options: { params: { path: { settlementId: 'cs_1' } }, body: { received: true } } })]);
    expect(button(t('partner.hand.yes'))).toBeUndefined();
    // 2026-12-27 — answered, it is one of the payments so far: behind their link.
    await tap(pastLink(host, t('partner.hand.payments')));
    expect(host.textContent).toContain(t('partner.hand.state.received'));
  });

  it('"no" asks what happened first, and sends it', async () => {
    const { posts } = await show([{ items: [account({ open: payment() })], history: [payment()] }]);
    await tap(button(t('partner.hand.no')));
    expect(posts()).toEqual([]);
    await type('carrier-no-note', 'The number is my old one');
    await tap(button(t('partner.hand.noSend')));
    expect(posts()[0].options.body).toEqual({ received: false, note: 'The number is my old one' });
  });

  it('hands over what the screen says, with this week’s cash, by phone money with its reference', async () => {
    const { posts } = await show([{ items: [account({ due: sum({ amount: -1300, earned: 200, cash: 1500 }), running: sum({ amount: -500, cash: 500 }) })], history: [] }]);
    await tap(button(t('partner.hand.handOver', { amount: money(1800) })));
    const send = () => button(t('partner.hand.overSend', { amount: money(1800) }))!;
    expect(send().disabled).toBe(true);
    await type('carrier-over-ref', ' MM-90 ');
    expect(send().disabled).toBe(false);
    await tap(send());
    expect(posts()[0]).toMatchObject({ path: '/v1/sbg/partner-owed/accounts/{carrierEntityId}/handed-over', options: { params: { path: { carrierEntityId: 'nile' } }, body: { way: 'phone', reference: 'MM-90', expected: 1800, all: true } } });
  });

  it('a figure that moved while the sheet was open: refused, and the new one is on the screen to send', async () => {
    const first = { items: [account({ due: sum({ amount: -1300, cash: 1300 }) })], history: [] };
    const moved = { items: [account({ due: sum({ amount: -1100, earned: 200, cash: 1300 }) })], history: [] };
    const refuse = vi.fn((c: Call) => ((c.options.body?.expected as number) === 1300 ? { code: 'PRICE_CHANGED', message: 'The amount changed.' } : null));
    const { posts } = await show([first, moved], refuse);
    await tap(button(t('partner.hand.handOver', { amount: money(1300) })));
    await type('carrier-over-ref', 'MM-91');
    await tap(button(t('partner.hand.overSend', { amount: money(1300) })));
    expect(button(t('partner.hand.overSend', { amount: money(1300) }))).toBeUndefined();
    await tap(button(t('partner.hand.overSend', { amount: money(1100) })));
    expect(posts().map((p) => p.options.body?.expected)).toEqual([1300, 1100]);
  });
});
