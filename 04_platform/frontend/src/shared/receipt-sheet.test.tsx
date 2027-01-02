// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import '../apps/agent/english';
import '../apps/vendor/english';
import { TopUpSheet as ShopTopUp } from '../apps/agent/screens/HomeScreen';
import { TopUpSheet as StoreTopUp } from '../apps/vendor/screens/OrdersScreen';
import type { OwnReceipt, ReceiptPayer } from '../lib/sbg/personas/receipts';
import { t } from './i18n';
import { cash } from './money';
import { ReceiptRows, ReceiptSheet, type ReceiptSheetProps } from './ReceiptSheet';
import { tap, withText } from './taps';

vi.mock('./media', async (real) => ({ ...(await real<typeof import('./media')>()), downscaleImage: vi.fn(async () => ({ dataUrl: 'data:image/jpeg;base64,eA==', thumbDataUrl: 'data:image/jpeg;base64,eA==', contentType: 'image/jpeg' })) }));

/*
 * 2027-01-01 — SOMEBODY FINDS THEIR OWN PAYMENT (ReceiptSheet.tsx; the owner: "build the receipt number in the Shop app"; 2027-01-02: "Can the
 * agent send a screenshot? … then build the same for the Store app"). Held here, for the shop and the store alike: the way to it stands where they
 * wait for their money, every answer has a way on, a refusal keeps what was typed, a number typed wrong comes off, and a picture goes with the
 * number where one of us looks, and nowhere else.
 */
const AT = '2027-01-01T08:00:00.000Z';
const own = (over: Partial<OwnReceipt> = {}): OwnReceipt => ({ receipt: 'QX1ABCDEFG', at: AT, state: 'notYet', ...over });
const SHOP: ReceiptPayer = { kind: 'agent', id: 'did:amani' };
const STORE: ReceiptPayer = { kind: 'vendor', id: 'ven_hana' };

describe('somebody finds their own payment', () => {
  let host: HTMLElement;
  let sent: Array<{ method: string; path: string; body?: Record<string, unknown> }>;
  /** What the server says to a number, to one taken off or shown, and to an upload; or its refusal. */
  let says: OwnReceipt | { refuse: string };
  let after: OwnReceipt[];
  let receipts: OwnReceipt[];
  const onClose = vi.fn();
  const onArrived = vi.fn();
  const answer = (path: string): unknown => (path === '/v1/sbg/media' ? { mediaId: 'med_9' } : path.endsWith('/receipts') ? says : after);
  const call = (method: string) => async (path: string, init: { body?: Record<string, unknown> }) => {
    sent.push({ method, path, ...(init?.body ? { body: init.body } : {}) });
    const data = method === 'GET' ? new Blob(['x']) : answer(path);
    return data && typeof data === 'object' && 'refuse' in data ? { data: null, error: { code: 'VALIDATION_FAILED', status: 400, detail: data.refuse, message: data.refuse } } : { data, error: null };
  };
  const sbg = { request: (fn: (c: unknown) => unknown) => fn({ GET: call('GET'), POST: call('POST') }) } as unknown as ReceiptSheetProps['sbg'];

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    sent = [];
    receipts = [];
    after = [];
    says = own();
    onClose.mockClear();
    onArrived.mockClear();
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const text = () => document.body.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(document.body, 'button', t(key)) as HTMLButtonElement | undefined;
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const draw = async (payer: ReceiptPayer = SHOP, more: Partial<ReceiptSheetProps> = {}) => {
    const again = (): Promise<void> =>
      act(async () =>
        render(
          <ReceiptSheet
            open
            onClose={onClose}
            sbg={sbg}
            payer={payer}
            currency="KES"
            receipts={receipts}
            onReceipts={(now) => {
              receipts = now;
              void again();
            }}
            onArrived={onArrived}
            {...more}
          />,
          host,
        ),
      );
    await again();
    await settle();
  };
  const type = async (id: string, value: string) => {
    const el = document.getElementById(id) as HTMLInputElement;
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const press = async (b: Element | null | undefined) => {
    await tap(b!);
    await settle();
  };
  const look = async () => {
    await type('receipt-no', ' qx1 abcdefg ');
    await press(button('myPayment.title'));
  };

  it.each([
    [SHOP, '/v1/sbg/agents/{did}/receipts', 'myPayment.here'],
    [STORE, '/v1/sbg/vendors/{id}/receipts', 'myPayment.here.balance'],
  ] as const)('found: it is in, and nothing is left to do (%o)', async (payer, path, here) => {
    // With the top-up fee off it: what stands in the wallet is said first, and what was paid beside it.
    says = own({ state: 'here', found: true, amount: 1500, fee: 20, currency: 'KES' });
    await draw(payer);
    await look();
    expect(text()).toContain(t(here, { amount: cash(1480, 'KES') }));
    expect(text()).toContain(t('myPayment.here.fee', { amount: cash(1500, 'KES'), fee: cash(20, 'KES') }));
    await act(async () => render(null, host));
    sent = [];
    says = own({ state: 'here', found: true, amount: 2000, currency: 'KES' });
    await draw(payer);
    expect(text()).toContain(t('myPayment.hint'));
    await type('receipt-no', 'QX1');
    expect(button('myPayment.title')!.disabled).toBe(true);
    await look();
    expect(sent).toEqual([{ method: 'POST', path, body: { receipt: 'qx1 abcdefg' } }]);
    expect(text()).toContain(t(here, { amount: cash(2000, 'KES') }));
    expect(onArrived).toHaveBeenCalled();
    expect(document.getElementById('receipt-no')).toBeNull();
    await press(button('common.done'));
    expect(onClose).toHaveBeenCalled();
  });

  it('not arrived: we keep looking, and a number typed wrong comes off', async () => {
    await draw();
    await look();
    expect(text()).toContain(t('myPayment.notYet.body'));
    await press(button('myPayment.forget'));
    expect(sent[sent.length - 1]).toEqual({ method: 'POST', path: '/v1/sbg/agents/{did}/receipts/forget', body: { receipt: 'QX1ABCDEFG' } });
    expect(text()).not.toContain(t('myPayment.notYet.body'));
  });

  it('one of us looks first: said, with a picture to add and nothing else to press', async () => {
    receipts = [own({ state: 'looks', amount: 20000, currency: 'KES' })];
    await draw(STORE);
    expect(text()).toContain(t('myPayment.looks.balance'));
    expect(button('myPayment.forget')).toBeUndefined();
    expect(button('myPayment.picture.add')).toBeDefined();
  });

  it('into another account, sent back or not confirmed: a way to write to us with the number in it', async () => {
    receipts = [own({ state: 'other' }), own({ state: 'back', receipt: 'QX2' }), own({ state: 'refused', receipt: 'QX3' })];
    await draw(STORE);
    const links = [...document.querySelectorAll('a[href*="help/contact"]')].map((a) => decodeURIComponent(a.getAttribute('href') ?? ''));
    expect(links.map((l) => l.includes('from=vendor') && receipts.some((r) => l.includes(r.receipt)))).toEqual([true, true, true]);
    // A picture where somebody does look, and not where it is settled.
    expect(document.querySelectorAll('.photo')).toHaveLength(1);
  });

  it('refused: why stands there, and what was typed stays', async () => {
    says = { refuse: 'That is the reference you pay with.' };
    await draw();
    await look();
    expect(text()).toContain('That is the reference you pay with.');
    expect((document.getElementById('receipt-no') as HTMLInputElement).value).toBe(' qx1 abcdefg ');
  });

  it('a picture goes with the number: chosen from the phone first, put beside it in one, large with a tap, and off again', async () => {
    receipts = [own()];
    after = [own({ picture: 'med_9' })];
    await draw(STORE);
    // The button opens the pictures on the phone, where a screenshot is; the camera stands under it.
    const first = document.querySelector('input[id$="-earlier"]') as HTMLInputElement;
    const click = vi.spyOn(first, 'click').mockImplementation(() => undefined);
    await press(button('myPayment.picture.add'));
    expect(click).toHaveBeenCalled();
    expect(button('photo.takeInstead')).toBeDefined();
    Object.defineProperty(first, 'files', { value: [new File(['x'], 'shot.png', { type: 'image/png' })], configurable: true });
    await act(async () => void first.dispatchEvent(new Event('change', { bubbles: true })));
    await settle();
    expect(sent.map((s) => s.path)).toEqual(['/v1/sbg/media', '/v1/sbg/vendors/{id}/receipts/picture', '/v1/sbg/media/{id}']);
    expect(sent[0].body).toMatchObject({ kind: 'payment_picture' });
    expect(sent[1].body).toEqual({ receipt: 'QX1ABCDEFG', photoRef: 'med_9' });
    expect(text()).toContain(t('myPayment.notYet.shown'));
    const shot = document.querySelector('.rcpt__shot')!;
    await press(shot);
    expect(shot.getAttribute('aria-expanded')).toBe('true');
    after = [own()];
    await press(button('myPayment.picture.off'));
    expect(sent[sent.length - 1]).toEqual({ method: 'POST', path: '/v1/sbg/vendors/{id}/receipts/picture', body: { receipt: 'QX1ABCDEFG' } });
    expect(text()).toContain(t('myPayment.notYet.body.balance'));
  });

  it('we looked, and it did not reach us: what to do, and a new picture has us look again. To another number: no picture changes that', async () => {
    receipts = [own({ state: 'notFound', why: 'notThere' })];
    await draw();
    expect(text()).toContain(t('myPayment.notFound.body'));
    expect(text()).toContain(t('myPayment.picture.again'));
    receipts = [own({ state: 'notFound', why: 'elsewhere' })];
    await draw();
    expect(text()).toContain(t('myPayment.elsewhere.body'));
    expect(document.querySelector('.photo')).toBeNull();
    expect(document.querySelector('a[href*="help/contact"]')).not.toBeNull();
    receipts = [own({ state: 'notFound', why: 'elsewhere', picture: 'med_9' })];
    await draw();
    expect(document.querySelector('.rcpt__shot')).not.toBeNull();
    expect(text()).not.toContain(t('myPayment.picture.again'));
  });

  it('a store without an address gives it first, as where it asks to pay', async () => {
    const keep = vi.fn(async () => true);
    await draw(STORE, { address: { label: 'Your address', hint: 'For the invoice.', keep } });
    await type('receipt-no', 'QX1ABCDEFG');
    expect(button('myPayment.title')!.disabled).toBe(true);
    await type('receipt-address', ' Biashara Street 4 ');
    await press(button('myPayment.title'));
    expect(keep).toHaveBeenCalledWith('Biashara Street 4');
    expect(sent).toHaveLength(1);
  });

  it('the numbers they typed stand where they look for their money, each with what became of it', async () => {
    const open = vi.fn();
    const list = [own(), own({ receipt: 'QX2', picture: 'med_1' }), own({ receipt: 'QX3', state: 'notFound', why: 'notThere' })];
    await act(async () => render(<ReceiptRows receipts={list} kind="vendor" onOpen={open} />, host));
    for (const key of ['myPayment.row.notYet', 'myPayment.row.shown', 'myPayment.row.notFound'] as const) expect(text()).toContain(t(key));
    await press(host.querySelector('button'));
    expect(open).toHaveBeenCalled();
  });

  it.each([
    ['the Shop app', ShopTopUp, { agent: { currency: 'KES' } }],
    ['the Store app', StoreTopUp, { vendor: { currency: 'KES' }, topUpNeedsAddress: false }],
  ] as const)('the way to it stands in “Top up” of %s, before and while they wait, where a phone pays and not where a payment page does', async (_app, TopUp, who) => {
    const onReceipt = vi.fn();
    const One = TopUp as unknown as typeof ShopTopUp;
    const sheet = async (over: object) => {
      await act(async () => render(null, host));
      const state = { ...who, funding: null, topUpTerms: null, topUpNeedsPhone: true, busy: null, refreshing: false, receipts, ...over } as never;
      await act(async () => render(<One open onClose={onClose} onReceipt={onReceipt} state={state} actions={{ topUp: vi.fn(), refresh: vi.fn() } as never} />, host));
      return button('myPayment.link');
    };
    expect(await sheet({ topUpNeedsPhone: false })).toBeUndefined();
    await tap((await sheet({}))!);
    await tap((await sheet({ funding: { fundingId: 'fnd_1', amount: 2000, currency: 'KES', status: 'awaiting', reference: 'KTR4Q' } }))!);
    expect(onReceipt).toHaveBeenCalledTimes(2);
  });
});
