// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { markOffline, markOnline, resetConnectivity } from '../../shared/connectivity';
import { settle } from '../../shared/hookHarness';
import { tap, withText } from '../../shared/taps';
import { saveDid } from './api';
import { SHOP, openShop, standInServer } from './hookHarness';
import { money } from './logic';
import { SALE_READ_FOR_MS, saleAloud, saleStep, type SaleAtCounter } from './sale';
import { ReleaseScreen } from './screens/ReleaseScreen';
import { slotParcelLine } from './screens/ShelfScreen';
import { useAgentApp } from './useAgentApp';

/*
 * 2026-12-30 — A PARCEL SOLD IN A CHAT, HANDED OUT (sale.ts). The counter's whole screen with the app's own hook behind it, tapped through
 * against a stand-in server that keeps the sale as the real one does: the digits, the look, the payment to the seller, the seller's word, and
 * only then the hand-over, through the door every parcel goes through.
 */
const WHO = { seller: 'Hana Fashion', buyer: 'Sara' };
const DIGITS = '4821';
const refusal = (code: string, detail: string, params?: Record<string, unknown>) => ({ error: { code, status: 400, title: code, detail, retryable: false, ...(params ? { params } : {}) } as never });

/** The server's side of one sale. */
function aSale(over: Partial<SaleAtCounter> = {}, parcelOver: Record<string, unknown> = {}) {
  const sale: SaleAtCounter = { orderId: 'so_1', parcelId: 'PUD-7', state: 'at_shop', seller: WHO.seller, buyer: WHO.buyer, what: 'Blue dress, size M', total: 1750, currency: 'KES', lookFirst: true, shown: false, pay: { payTo: '+254712000111' }, ...over };
  const parcel: Record<string, unknown> = { parcelId: 'PUD-7', size: 'S', status: 'Ready_For_Pickup', destZone: 'KE-NBO', ...parcelOver };
  const now = () => ({ ...sale });
  const server = standInServer(
    openShop({
      parcel: () => ({ data: { ...parcel, ...('sale' in parcelOver ? {} : { sale: { orderId: sale.orderId, paid: sale.state === 'paid' } }) } }),
      parcels: { data: [] },
      saleAt: () => ({ data: now() }),
      saleCode: ((_id: string, otp: string) => {
        if (otp !== DIGITS) return refusal('OTP_INVALID', 'Incorrect OTP');
        sale.shown = true;
        return { data: now() };
      }) as never,
      salePaid: () => {
        Object.assign(sale, { state: 'said_paid', saidPaidAt: new Date().toISOString(), notSeenAt: undefined, staffNo: undefined });
        return { data: now() };
      },
      saleUnwanted: () => {
        sale.state = 'unwanted';
        return { data: now() };
      },
      pickup: () => {
        if (sale.state !== 'paid') return refusal('INVALID_STATE', 'Not paid yet', { sale: sale.orderId });
        parcel.status = 'Delivered';
        return { data: {} };
      },
    }),
  );
  return { sale, server };
}

describe('a parcel sold in a chat, at the counter', () => {
  let host: HTMLElement;
  let app: ReturnType<typeof useAgentApp>;
  const words = () => document.body.textContent ?? '';
  const button = (text: string) => withText(document, 'button', text) as HTMLButtonElement | undefined;
  const type = async (id: string, value: string) => {
    const field = document.getElementById(id) as HTMLInputElement;
    await act(async () => {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  /** The pretend clock of the reading by itself moved on, and what it brought landed. */
  const pass = async (ms = 3_000) => {
    await act(async () => void vi.advanceTimersByTime(ms));
    await settle();
  };
  const press = async (text: string) => {
    await tap(button(text));
    await settle();
  };
  /** The shop opens the counter and finds the parcel by its label. */
  const open = async (server: ReturnType<typeof standInServer>) => {
    saveDid(SHOP);
    function App() {
      app = useAgentApp(server.make);
      return app.state.screen === 'release' ? <ReleaseScreen state={app.state} actions={app.actions} /> : null;
    }
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => render(<App />, host));
    await settle();
    await act(async () => app.actions.go('release'));
    await act(async () => void (await app.actions.findRelease('PUD-7')));
    await settle();
  };
  const confirm = () => button(t('agent.release.confirmHandover'));

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    vi.useRealTimers();
    resetConnectivity();
    localStorage.clear();
    sessionStorage.clear();
  });

  it('look first: digits, look, the buyer pays on their own page, the seller confirms, and it is handed over with the digits typed once', async () => {
    const { sale, server } = aSale();
    await open(server);
    // The digits first. What it costs and whom to pay is not said to somebody who may not be the buyer.
    expect(words()).toContain(t('agent.sale.title'));
    expect(words()).toContain('Blue dress, size M');
    expect(words()).toContain(t('agent.sale.who', WHO));
    expect(words()).not.toContain('+254712000111');
    expect(document.getElementById('otp')).toBeNull();
    expect(button(t('agent.sale.unwanted'))).toBeUndefined();
    expect(confirm()?.disabled).toBe(true);
    expect(words()).toContain(t('agent.sale.first'));
    expect(words()).toContain(t('agent.sale.noCode2'));

    expect(button(t('agent.sale.check'))?.disabled).toBe(true);
    await type('sale-otp', '1111');
    await press(t('agent.sale.check'));
    expect(server.called('saleCode')).toEqual([['PUD-7', '1111']]);
    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(words()).not.toContain('+254712000111');

    await type('sale-otp', DIGITS);
    await press(t('agent.sale.check'));
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(words()).toContain(t('agent.sale.look'));
    expect(words()).not.toContain(t('agent.sale.noLook'));
    expect(words()).toContain(t('agent.sale.pays', WHO));
    expect(words()).toContain(money(1750, 'KES'));
    expect(words()).toContain(t('agent.sale.notYou'));
    expect(document.querySelector('bdi[dir="ltr"]')?.textContent).toBe('+254712000111');
    expect(confirm()?.disabled).toBe(true);

    // The buyer presses "I have paid" on their own page: the screen goes on by itself, and no longer shows a number to pay on.
    Object.assign(sale, { state: 'said_paid', saidPaidAt: new Date().toISOString() });
    await pass();
    expect(words()).toContain(t('agent.sale.waiting', WHO));
    expect(words()).not.toContain('+254712000111');
    expect(button(t('agent.sale.unwanted'))).toBeUndefined();
    expect(words()).toContain(t('agent.sale.tooLate', WHO));
    expect(confirm()?.disabled).toBe(true);
    await tap(confirm());
    expect(server.called('pickup')).toEqual([]);

    sale.state = 'paid';
    await pass();
    expect(words()).toContain(t('agent.sale.paid'));
    expect((document.getElementById('otp') as HTMLInputElement).value).toBe(DIGITS);
    expect(document.getElementById('handover-photo')).toBeTruthy();
    expect(confirm()?.disabled).toBe(false);
    // The seller has answered: nothing is read any more.
    const reads = server.called('saleAt').length;
    await pass(30_000);
    expect(server.called('saleAt')).toHaveLength(reads);
    await press(t('agent.release.confirmHandover'));
    expect(server.called('pickup')).toEqual([['PUD-7', SHOP, DIGITS, undefined, undefined]]);
    expect(words()).toContain(t('agent.release.rateTitle'));
  });

  it('pay first: says so, and that it is not opened before; with a code to scan and the name their phone must show', async () => {
    const { server } = aSale({ lookFirst: false, shown: true, pay: { code: '00020101021229300012D156000000000510A93FO3230Q', payee: 'HANA BEKELE' } });
    await open(server);
    // Somebody typed the digits here already: not asked again.
    expect(document.getElementById('sale-otp')).toBeNull();
    expect(words()).toContain(t('agent.sale.noLook'));
    expect(words()).toContain(t('agent.sale.step.pay'));
    expect(words()).not.toContain(t('agent.sale.look'));
    expect(document.querySelector(`svg[aria-label="${t('agent.sale.payCodeLabel', WHO)}"]`)).toBeTruthy();
    expect(words()).toContain(t('agent.sale.payee', { name: 'HANA BEKELE' }));
  });

  it('no number to pay on: said, with who to ask', async () => {
    await open(aSale({ shown: true, pay: {} }).server);
    expect(words()).toContain(t('agent.sale.noNumber', WHO));
  });

  it('no internet on the buyer’s phone: the shop says it for them; the seller does not see it, is asked again, and our staff said no', async () => {
    const { sale, server } = aSale({ shown: true });
    await open(server);
    await press(t('agent.sale.saysPaid'));
    expect(server.called('salePaid')).toEqual([['PUD-7']]);
    expect(words()).toContain(t('agent.sale.waiting', WHO));

    Object.assign(sale, { state: 'not_seen', notSeenAt: new Date().toISOString() });
    await pass();
    expect(words()).toContain(t('agent.sale.notSeen', WHO));
    expect(words()).toContain('+254712000111');
    await press(t('agent.sale.askAgain', WHO));
    expect(server.called('salePaid')).toHaveLength(2);
    expect(words()).toContain(t('agent.sale.waiting', WHO));

    // Staff found nothing: why is said, and the buyer may pay once more, or leave it.
    Object.assign(sale, { state: 'at_shop', saidPaidAt: undefined, staffNo: 'The bank of the seller shows no payment' });
    await pass();
    expect(words()).toContain(t('agent.sale.staffNo'));
    expect(words()).toContain('The bank of the seller shows no payment');
    expect(button(t('agent.sale.saysPaid'))?.disabled).toBe(false);
    expect(button(t('agent.sale.unwanted'))).toBeTruthy();
  });

  it('digits typed by somebody else before: the hand-over itself still asks for them, at the end', async () => {
    const { sale, server } = aSale({ shown: true, state: 'said_paid' });
    await open(server);
    sale.state = 'paid';
    await pass();
    expect((document.getElementById('otp') as HTMLInputElement).value).toBe('');
    expect(confirm()?.disabled).toBe(true);
    await type('otp', DIGITS);
    expect(confirm()?.disabled).toBe(false);
  });

  it('not wanted: why from four reasons, then packed again and kept; nothing hands it out any more', async () => {
    const { server } = aSale({ shown: true });
    await open(server);
    await press(t('agent.sale.unwanted'));
    const reasons = [...document.querySelectorAll('[role="dialog"] [role="radio"]')].map((r) => r.textContent);
    expect(reasons).toEqual([t('agent.sale.why.notAsShown'), t('agent.sale.why.damaged'), t('agent.sale.why.wrongItem'), t('agent.sale.why.changedMind')]);
    expect(button(t('agent.sale.unwantedSure'))?.disabled).toBe(true);
    await press(t('agent.sale.why.wrongItem'));
    await press(t('agent.sale.unwantedSure'));
    expect(server.called('saleUnwanted')).toEqual([['PUD-7', 'wrong_item']]);
    expect(words()).toContain(t('agent.sale.packAgain'));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(confirm()).toBeUndefined();
    const reads = server.called('saleAt').length;
    await pass(30_000);
    expect(server.called('saleAt')).toHaveLength(reads);
    await press(t('agent.sale.next'));
    expect(app.state.release).toMatchObject({ parcel: null, otp: '' });
    expect(words()).not.toContain(t('agent.sale.packAgain'));
  });

  it('not wanted, and refused as the buyer said they paid a moment before: the server’s sentence in the slide-up', async () => {
    const { server } = aSale({ shown: true });
    server.answers.saleUnwanted = refusal('INVALID_STATE', 'You said that you paid. Talk to the seller first');
    await open(server);
    await press(t('agent.sale.unwanted'));
    await press(t('agent.sale.why.changedMind'));
    await press(t('agent.sale.unwantedSure'));
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('You said that you paid. Talk to the seller first');
    expect(document.querySelectorAll('[role="alert"]')).toHaveLength(1);
  });

  it('with no signal nothing can be pressed, and it says why; back again, it goes on by itself', async () => {
    const { sale, server } = aSale({ shown: true });
    await open(server);
    server.answers.saleAt = { error: { code: 'NETWORK', status: 0, title: '', detail: '', retryable: true } as never };
    await act(async () => markOffline());
    await settle();
    expect(words()).toContain(t('agent.sale.noSignal'));
    for (const name of ['agent.sale.saysPaid', 'agent.sale.unwanted'] as const) expect(button(t(name))?.disabled).toBe(true);
    await pass();
    // No signal is no news: the step stays as it was, and it is asked again.
    expect(app.state.release.sale?.state).toBe('at_shop');
    sale.state = 'said_paid';
    server.answers.saleAt = () => ({ data: { ...sale } });
    await act(async () => markOnline());
    await pass();
    expect(words()).not.toContain(t('agent.sale.noSignal'));
    expect(words()).toContain(t('agent.sale.waiting', WHO));
  });

  it('paid already when it is opened: the normal way, with one line; and nothing at all is asked of a parcel that was not sold in a chat', async () => {
    const paid = aSale({ state: 'paid' });
    await open(paid.server);
    expect(words()).toContain(t('agent.sale.paid'));
    expect(document.getElementById('otp')).toBeTruthy();
    expect(document.getElementById('sale-otp')).toBeNull();
    expect(paid.server.called('saleAt')).toEqual([]);
    await act(async () => render(null, host));
    document.body.innerHTML = '';

    const plain = aSale({}, { sale: undefined });
    await open(plain.server);
    expect(words()).toContain(t('agent.release.confirmHandover'));
    expect(words()).toContain(t('agent.release.noCode1'));
    expect(words()).not.toContain(t('agent.sale.paid'));
    await pass(9_000);
    expect(plain.server.called('saleAt')).toEqual([]);
  });

  it('the door refuses one this phone did not know was sold in a chat: its steps open, with the digits typed', async () => {
    const { server } = aSale({}, { sale: undefined });
    await open(server);
    await type('otp', DIGITS);
    await press(t('agent.release.confirmHandover'));
    expect(server.called('pickup')).toHaveLength(1);
    expect(words()).toContain(t('agent.sale.title'));
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect((document.getElementById('sale-otp') as HTMLInputElement).value).toBe(DIGITS);
    await press(t('agent.sale.check'));
    expect(words()).toContain(t('agent.sale.look'));
  });

  it('left standing, it is no longer read by itself, and looks again at a tap; gone another way, the parcel is read again, once', async () => {
    const { sale, server } = aSale({ shown: true });
    await open(server);
    expect(button(t('agent.sale.lookAgain'))).toBeUndefined();
    await pass(SALE_READ_FOR_MS + 6_000);
    const reads = server.called('saleAt').length;
    await pass(60_000);
    expect(server.called('saleAt')).toHaveLength(reads);
    // The seller took it back meanwhile: it is theirs to collect, and no sale any more.
    sale.state = 'back';
    server.answers.parcel = { data: { parcelId: 'PUD-7', size: 'S', status: 'Ready_For_Pickup', destZone: 'KE-NBO' } };
    const looked = server.called('parcel').length;
    await press(t('agent.sale.lookAgain'));
    expect(server.called('saleAt')).toHaveLength(reads + 1);
    expect(server.called('parcel')).toHaveLength(looked + 1);
    expect(words()).not.toContain(t('agent.sale.title'));
    expect(document.getElementById('otp')).toBeTruthy();
    await pass(9_000);
    expect(server.called('saleAt')).toHaveLength(reads + 1);
  });

  it('an answer asked for before an act says nothing after it', async () => {
    const { sale, server } = aSale({ shown: true });
    await open(server);
    let late: (v: unknown) => void = () => undefined;
    const old = { ...sale };
    server.answers.saleAt = () => new Promise((done) => (late = done as never)) as never;
    await pass();
    await press(t('agent.sale.saysPaid'));
    expect(words()).toContain(t('agent.sale.waiting', WHO));
    await act(async () => late({ data: old }));
    await settle();
    expect(words()).toContain(t('agent.sale.waiting', WHO));
  });
});

describe('what the shop reads of it elsewhere', () => {
  const sale = { orderId: 'so_1', parcelId: 'PUD-7', state: 'at_shop', seller: WHO.seller, buyer: WHO.buyer, what: 'Dress', total: 1750, currency: 'KES', lookFirst: true, shown: true } as SaleAtCounter;
  it('the place on the shelf says it is not paid, and nothing once it is', () => {
    expect(slotParcelLine({ sale: { orderId: 'so_1', paid: false } }, t)).toBe(t('agent.sale.short'));
    expect(slotParcelLine({ sale: { orderId: 'so_1', paid: true } }, t)).toBe('');
  });
  it('the digits come first, also where the buyer said before that they paid', () => {
    expect(saleStep({ ...sale, state: 'said_paid', shown: false })).toBe('code');
    expect(saleStep({ ...sale, state: 'unwanted', shown: false })).toBe('unwanted');
  });
  it('each step is read aloud', () => {
    expect(saleAloud(null, t)).toBe(t('agent.sale.loading'));
    expect(saleAloud({ ...sale, shown: false }, t)).toContain(t('agent.sale.aloudCode'));
    expect(saleAloud(sale, t)).toContain(money(1750, 'KES'));
    expect(saleAloud({ ...sale, state: 'said_paid' }, t)).toContain(t('agent.sale.waiting', WHO));
    expect(saleAloud({ ...sale, state: 'not_seen' }, t)).toContain(t('agent.sale.notSeen', WHO));
    expect(saleAloud({ ...sale, state: 'unwanted' }, t)).toContain(t('agent.sale.packAgain'));
  });
});
