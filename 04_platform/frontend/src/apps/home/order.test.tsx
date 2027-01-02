// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { Result, SbgError } from '../../lib/sbg';
import { t, type MessageKey } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import {
  KEPT_DAYS,
  POLL_COUNTER_MS,
  POLL_MS,
  REMIND_MIN,
  REPORT_WHY,
  SESSION_DAYS,
  STAFF_MIN,
  UNWANTED_WHY,
  canSayNo,
  dropOrder,
  heldDraft,
  heldOrder,
  keepDraft,
  keepOrder,
  keepSeen,
  liveDoors,
  maySeePay,
  nearestFirst,
  codeInAddress,
  codeSaid,
  orderCode,
  orderPath,
  paidForNothing,
  pollMs,
  sessionOver,
  shopsNamed,
  shopsOf,
  unreachable,
  type Order,
  type OrderDoors,
  type OrderLink,
  type OrderShop,
  type OrderState,
} from './order';
import { exampleAsked } from './orderExample';
import './english';
import { OrderScreen } from './screens/OrderScreen';
import { townPrice } from './townPrice';

/*
 * 2026-12-30 — THE BUYER'S PAGE OF AN ORDER LINK, tapped through as a buyer does: the link from the chat, the shop, the price, the code to their
 * number, the order; then the counter, step by step, to the parcel in their hands. And what a phone in a shop meets: no connection, a page
 * thrown away, a price that changed, a number confirmed too long ago.
 */
const CODE = 'ABCDEFGHJK';
const DAY = 86_400_000;
const LINK: OrderLink = { state: 'open', seller: 'Hana Fashion', what: 'Blue dress', price: 1500, currency: 'KES', country: 'KE', size: 'S', deliveryBy: 'buyer', lookFirst: true, until: '2099-01-01T00:00:00.000Z', left: 2 };
const SHOPS: OrderShop[] = [
  { did: 'far', shopName: 'Zawadi Shop', zone: 'Mombasa', country: 'KE', landmark: 'At the ferry', location: { lat: -4.04, lng: 39.67 }, openState: 'open' },
  { did: 'near', shopName: 'Amani Shop', zone: 'Nairobi', country: 'KE', landmark: 'By the market', location: { lat: -1.29, lng: 36.82 }, openState: 'open' },
  { did: 'resting', shopName: 'Closed Shop', zone: 'Nairobi', country: 'KE', openState: 'closed' },
  { did: 'full', shopName: 'Full Shop', zone: 'Nairobi', country: 'KE', openState: 'open', takesNew: false },
  { did: 'abroad', shopName: 'Kampala Shop', zone: 'Kampala', country: 'UG', openState: 'open' },
];
const ORDER: Order = { orderId: 'SO-1', state: 'placed', seller: 'Hana Fashion', what: 'Blue dress', price: 1500, delivery: 150, deliveryBy: 'buyer', total: 1650, currency: 'KES', lookFirst: true, name: 'Sara', at: '2026-12-30T10:00:00.000Z', shopDid: 'near', parcelId: 'PUDO-1', handInBy: '2027-01-06T10:00:00.000Z' };
const AT_SHOP: Partial<Order> = { state: 'at_shop', code: '4821', readyAt: new Date().toISOString(), keptUntil: new Date(Date.now() + 3 * DAY).toISOString(), pay: { payTo: '0700 111 222', payee: 'Hana Tesfaye', code: 'PAYCODE' } };

const ok = <T,>(data: T): Result<T> => ({ data, error: null, status: 200 });
const no = (error: Partial<SbgError>): Result<never> => ({ data: null, error: { code: 'VALIDATION_FAILED', status: 400, title: '', detail: 'No.', retryable: false, ...error } as SbgError, status: error.status ?? 400 });
const OFFLINE = no({ code: 'OFFLINE', status: 0, detail: '' });

/** The server as a small thing in memory: what it answers can be set for one door, and what it was asked is kept. */
class Fake {
  link: OrderLink = { ...LINK };
  mine: Order | undefined;
  asked: Array<[string, ...unknown[]]> = [];
  answers: Partial<Record<keyof OrderDoors, Array<Result<never>>>> = {};
  private answer<T>(what: keyof OrderDoors, args: unknown[], good: () => T): Promise<Result<T>> {
    this.asked.push([what, ...args]);
    const set = this.answers[what]?.shift();
    return Promise.resolve(set ?? ok(good()));
  }
  doors: OrderDoors = {
    look: (code, session, photo) => this.answer('look', [code, session, photo], () => ({ ...this.link, ...(photo ? { photo: 'data:image/png;base64,AA==' } : {}), ...(session === 'ses' && this.mine ? { mine: this.mine } : {}) })),
    price: (code, shopDid) => this.answer('price', [code, shopDid], () => ({ price: 1500, delivery: 150, total: 1650, currency: 'KES', deliveryBy: this.link.deliveryBy })),
    sendCode: (code, phone, via) => this.answer('sendCode', [code, phone, via], () => ({ sent: true })),
    place: (code, body) => this.answer('place', [code, body], () => ({ session: 'ses', order: (this.mine ??= { ...ORDER, name: body.name!, shopDid: body.shopDid! }) })),
    paid: (code, session, reference) => this.answer('paid', [code, session, reference], () => this.move({ state: 'said_paid', saidPaidAt: new Date().toISOString(), ...(reference ? { reference } : {}) })),
    unwanted: (code, session, why) => this.answer('unwanted', [code, session, why], () => this.move(this.mine!.state === 'placed' ? { state: 'cancelled', cancelledBy: 'buyer' } : { state: 'unwanted' })),
    newDigits: (code, session) => this.answer('newDigits', [code, session], () => this.move({ code: '7093', codeClosed: undefined })),
    shops: (code) => this.answer('shops', [code], () => SHOPS),
    findPlace: (typed) => Promise.resolve(typed === 'Nyali' ? { lat: -4.03, lng: 39.7 } : null),
    whereAmI: () => Promise.resolve({ lat: -4.05, lng: 39.66 }),
    report: (body) => this.answer('report', [body], () => ({ got: true })),
  };
  move(more: Partial<Order>): Order {
    return (this.mine = { ...this.mine!, ...more });
  }
  last(what: string) {
    return [...this.asked].reverse().find((a) => a[0] === what);
  }
}

let host: HTMLElement;
let fake: Fake;
const settle = () => act(async () => void (await new Promise((done) => setTimeout(done, 0))));
const open = async (doors: OrderDoors | null = fake.doors, address = '/order/ABCDE-FGHJK') => {
  history.replaceState(null, '', address);
  await act(async () => render(<OrderScreen doors={doors ?? undefined} />, host));
  await settle();
  await settle();
};
const close = () => act(async () => render(null, host));
/** The page asked again by itself: here because it is looked at again. */
const lookedAt = async () => {
  await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
  await settle();
};
const text = (from: Element = host) => (from.textContent ?? '').replace(/\s+/g, ' ');
const title = () => text(host.querySelector('h1')!).trim();
const button = (words: string, root: ParentNode = document.body) => withText(root, 'button', words) as HTMLButtonElement | undefined;
const say = (key: MessageKey, vars?: Record<string, string | number>) => t(key, vars);
const seller = { seller: 'Hana Fashion' };
const SUM = townPrice(1650, 'KES');
/** As text() reads it: a no-break space is a space. */
const SAID_SUM = SUM.replace(/\s+/g, ' ');
const write = async (el: Element | null, words: string) =>
  act(async () => {
    (el as HTMLInputElement).value = words;
    el!.dispatchEvent(new Event('input', { bubbles: true }));
  });
const submit = async (el: Element | null) => {
  await act(async () => void el!.closest('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await settle();
  await settle();
};
const inside = async (more: Partial<Order>) => {
  fake.mine = { ...ORDER, ...more };
  keepOrder(CODE, 'ses', SHOPS[1]);
  await open();
};
/** Fills in the shop, the name and the number, and has the code sent. */
const toTheCode = async () => {
  await open();
  await tap(host.querySelectorAll('.ord__shop')[1]);
  await write(host.querySelector('#ord-name'), 'Sara');
  await write(host.querySelector('#ord-phone'), '+254700111333');
  await submit(host.querySelector('#ord-phone'));
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.scrollTo = () => undefined;
  vi.stubGlobal('fetch', async () => new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } }));
  fake = new Fake();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await close();
  host.remove();
  history.replaceState(null, '', '/');
  vi.unstubAllGlobals();
});

describe('what the address, the server’s answers and this browser hold', () => {
  it('a code is read from the whole link, from a message around it, and from the letters alone', () => {
    const links = ['https://seebuyget.com/order/ABCDE-FGHJK', 'https://seebuyget.com/@hana-fashion/ABCDE-FGHJK', 'https://seebuyget.com/sw/@hana-fashion/abcde-fghjk?x=1', 'Order here: https://seebuyget.com/order/ABCDE-FGHJK thanks', 'https://seebuyget.com/order/#ABCDE-FGHJK', ' abcde fghjk '];
    expect(links.map(orderCode)).toEqual(links.map(() => CODE));
    expect([orderCode('ABC'), orderCode('https://seebuyget.com/order/'), orderCode('https://seebuyget.com/@hana-fashion'), orderCode(null)]).toEqual([null, null, null, null]);
    expect([codeSaid(CODE), orderPath(CODE), orderPath(CODE, 'hana-fashion')]).toEqual(['ABCDE-FGHJK', '/order/ABCDE-FGHJK', '/@hana-fashion/ABCDE-FGHJK']);
    const at = (address: string) => codeInAddress(new URL(address, 'https://seebuyget.com'));
    expect([at('/order/ABCDE-FGHJK'), at('/nl/order/ABCDE-FGHJK/'), at('/@hana-fashion/ABCDE-FGHJK'), at('/order/#ABCDE-FGHJK'), at('/order/'), at('/@hana-fashion')]).toEqual([CODE, CODE, CODE, CODE, null, null]);
  });
  it('the figures it says are the server’s own', () => {
    const types = readFileSync('../backend/src/modules/pudo/sale.types.ts', 'utf8');
    for (const line of [`SALE_KEPT_DAYS = ${KEPT_DAYS};`, `SALE_SESSION_DAYS = ${SESSION_DAYS};`, `SALE_REMIND_MIN = ${REMIND_MIN};`, `SALE_STAFF_MIN = ${STAFF_MIN};`]) expect(types).toContain(line);
    expect(/SALE_UNWANTED_WHY = \[([^\]]*)\]/.exec(types)![1]!.match(/\w+/g)).toEqual([...UNWANTED_WHY]);
    expect(/SALE_REPORT_WHY = \[([^\]]*)\]/.exec(types)![1]!.match(/\w+/g)).toEqual([...REPORT_WHY]);
  });
  it('only a shop of the seller’s country that takes parcels; the nearest first, one without a pin last', () => {
    const open = shopsOf(SHOPS, 'KE');
    expect(open.map((s) => s.did)).toEqual(['far', 'near']);
    expect(nearestFirst(open, { lat: -1.28, lng: 36.8 }).map((s) => s.did)).toEqual(['near', 'far']);
    expect(nearestFirst([...open, { ...SHOPS[2]!, did: 'nopin' }], { lat: -4, lng: 39.6 }).map((s) => s.did)).toEqual(['far', 'near', 'nopin']);
    expect(nearestFirst(open, null).map((s) => s.zone)).toEqual(['Mombasa', 'Nairobi']);
    expect([shopsNamed(open, 'market').map((s) => s.did), shopsNamed(open, 'z'), shopsNamed(open, 'nowhere')]).toEqual([['near'], [], []]);
  });
  it('it asks often at the counter, seldom on the way, and never for what is over or while a form is filled in', () => {
    const at = (state: OrderState) => pollMs({ ...LINK, mine: { ...ORDER, state } });
    expect((['at_shop', 'said_paid', 'not_seen', 'paid'] as const).map(at)).toEqual([POLL_COUNTER_MS, POLL_COUNTER_MS, POLL_COUNTER_MS, POLL_COUNTER_MS]);
    expect((['placed', 'on_way', 'done', 'cancelled', 'unwanted', 'back', 'back_done', 'lost'] as const).map(at)).toEqual([POLL_MS, POLL_MS, null, null, null, null, null, null]);
    expect([pollMs(LINK), pollMs({ ...LINK, state: 'waiting' }), pollMs({ ...LINK, state: 'busy' }), pollMs({ ...LINK, state: 'full' })]).toEqual([null, POLL_MS, POLL_MS, null]);
  });
  it('what may be said no to, when whom to pay shows, and who paid for nothing', () => {
    const o = (more: Partial<Order>) => ({ ...ORDER, ...more });
    expect([canSayNo(o({})), canSayNo(o({ state: 'at_shop' })), canSayNo(o({ state: 'on_way' })), canSayNo(o({ state: 'said_paid' }))]).toEqual(['cancel', 'leave', null, null]);
    expect([maySeePay(o({ state: 'at_shop' }), false), maySeePay(o({ state: 'at_shop' }), true), maySeePay(o({ state: 'at_shop', shownAt: 'x' }), false), maySeePay(o({ state: 'at_shop', lookFirst: false }), false), maySeePay(o({ state: 'not_seen' }), false)]).toEqual([false, true, true, true, true]);
    expect([paidForNothing(o({ state: 'cancelled', paidAt: 'x' })), paidForNothing(o({ state: 'lost', saidPaidAt: 'x' })), paidForNothing(o({ state: 'cancelled' })), paidForNothing(o({ state: 'done', paidAt: 'x' }))]).toEqual([true, true, false, false]);
  });
  it('a refusal that asks for the number again, and one that is only no connection', () => {
    expect([sessionOver(no({ params: { reason: 'session' } }).error!), sessionOver(no({}).error!)]).toEqual([true, false]);
    expect([unreachable(OFFLINE.error!), unreachable(no({ status: 503 }).error!), unreachable(no({ status: 429 }).error!), unreachable(no({ status: 404 }).error!)]).toEqual([true, true, true, false]);
  });
  it('an order is kept for its thirty days, never with whom to pay or the picture; and what was typed until the code is old', () => {
    const now = Date.parse('2026-12-30T10:00:00Z');
    keepOrder(CODE, 'ses', SHOPS[1], now);
    keepSeen(CODE, { ...LINK, photo: 'data:x', mine: { ...ORDER, ...AT_SHOP } }, now);
    expect(heldOrder(CODE, now + 29 * DAY)).toMatchObject({ session: 'ses', shop: { did: 'near' }, seen: { link: { mine: { state: 'at_shop', code: '4821' } } } });
    expect(localStorage.getItem('sbg.order')).not.toMatch(/0700 111 222|PAYCODE|data:x/);
    expect(heldOrder(CODE, now + 31 * DAY)).toBeUndefined();
    dropOrder(CODE, now);
    expect(localStorage.getItem('sbg.order')).toBeNull();
    // Nobody ordered with this link here: nothing of it is kept.
    keepSeen(CODE, LINK, now);
    expect(localStorage.getItem('sbg.order')).toBeNull();
    keepDraft(CODE, { name: 'Sara', phone: '+254700111333', sentAt: now });
    expect([heldDraft(CODE, now + 60_000), heldDraft(CODE, now + 11 * 60_000)]).toEqual([{ name: 'Sara', phone: '+254700111333', sentAt: now }, { name: 'Sara', phone: '+254700111333' }]);
  });
  it('the live doors send the code in the body of a request, never in an address', async () => {
    const sent: Array<[string, string]> = [];
    vi.stubGlobal('fetch', async (url: string, init?: { body?: string }) => {
      sent.push([String(url), init?.body ?? '']);
      return new Response('{}', { status: 200, headers: { 'content-type': 'application/json' } });
    });
    await liveDoors.look(CODE, 'ses', true);
    await liveDoors.price(CODE, 'near');
    await liveDoors.sendCode(CODE, '+254700111333', 'sms');
    await liveDoors.place(CODE, { phone: '+254700111333', otp: '123456' });
    await liveDoors.paid(CODE, 'ses', 'QX1');
    await liveDoors.unwanted(CODE, 'ses', 'damaged');
    expect(sent.map(([url]) => /order-links\/(\w+)$/.exec(url)?.[1])).toEqual(['look', 'price', 'code', 'place', 'paid', 'unwanted']);
    expect(sent.every(([url, body]) => !url.includes(CODE) && body.includes(CODE))).toBe(true);
    expect(JSON.parse(sent[0]![1])).toEqual({ code: CODE, session: 'ses', photo: true });
  });
});

describe('a whole order', () => {
  it('the link says what, who, how much and how it goes; the shop, the price and one code make the order', async () => {
    await open();
    expect(title()).toBe('Blue dress');
    for (const words of [say('order.soldBy', seller), 'KES 1,500', say('order.how.look'), say('order.how.never'), say('order.shop.title')]) expect(text()).toContain(words);
    // The words first, the photo after them.
    expect(fake.asked.slice(0, 3).filter((a) => a[0] === 'look').map((a) => a[3])).toEqual([undefined, true]);
    expect(host.querySelector('.ord__photo')!.getAttribute('alt')).toBe(say('order.photoOf', { what: 'Blue dress' }));
    // Nothing is asked for that cannot be answered yet.
    expect(button(say('home.join.phone.cta'))!.disabled).toBe(true);
    expect(text()).toContain(say('order.you.needShop'));

    // The shop: nearest first once the phone said where it is; one tap.
    await tap(button(say('order.shop.here')));
    expect([...host.querySelectorAll('.ord__shop b')].map((b) => b.textContent)).toEqual(['Zawadi Shop', 'Amani Shop']);
    expect(text(host.querySelector('.ord__shop')!)).toMatch(/km away/);
    await tap(host.querySelectorAll('.ord__shop')[1]);
    await settle();
    expect(text()).toContain('By the market, Nairobi');
    expect(host.querySelectorAll('.ord__shop')).toHaveLength(0);
    expect(text(host.querySelector('.ord__total')!)).toContain(SAID_SUM);
    expect(text()).toContain(say('order.price.when', seller));

    // Who they are, and the code.
    await write(host.querySelector('#ord-name'), 'Sara');
    await write(host.querySelector('#ord-phone'), '+254700111333');
    await submit(host.querySelector('#ord-phone'));
    expect(fake.last('sendCode')).toEqual(['sendCode', CODE, '+254700111333', 'sms']);
    expect(text()).toContain('+254700111333');
    const order = () => button(say('order.you.order', { sum: SUM }))!;
    expect(order().disabled).toBe(true);
    await write(host.querySelector('#ord-otp'), '123456');
    await submit(host.querySelector('#ord-otp'));
    expect(fake.last('place')).toEqual(['place', CODE, { phone: '+254700111333', otp: '123456', name: 'Sara', shopDid: 'near', total: 1650 }]);
    expect(title()).toBe(say('order.at.placed'));
    expect(heldOrder(CODE)?.session).toBe('ses');
    expect(heldDraft(CODE)).toEqual({});
  });

  it('from the seller’s hands to theirs: on its way, at the shop, the digits, the look, the money, the parcel', async () => {
    await inside({});
    expect(text()).toContain(say('order.at.placedNote', seller));
    fake.move({ state: 'on_way', expectedAt: '2027-01-02T12:00:00.000Z' });
    await lookedAt();
    expect(title()).toBe(say('order.at.on_way'));
    expect(text()).toContain(say('order.at.on_wayNote', seller));
    expect(button(say('order.no'))).toBeUndefined();

    fake.move(AT_SHOP);
    await lookedAt();
    expect(title()).toBe(say('order.at.at_shop'));
    expect(text(host.querySelector('.codecard__code')!)).toBe('4821');
    expect(text(host.querySelector('.ord__card')!)).toContain('Amani Shop');
    expect(host.querySelector('.openmaps')!.getAttribute('href')).toContain('-1.29');
    // Whom to pay waits for the look.
    expect(text()).toContain(say('order.step.payAfter'));
    expect(text()).not.toContain('0700 111 222');

    // The counter typed the digits: it is them.
    fake.move({ shownAt: new Date().toISOString() });
    await lookedAt();
    expect(text()).toContain('0700 111 222');
    expect(text()).toContain('Hana Tesfaye');
    expect(text()).toContain(say('order.pay.payeeNot', seller));
    expect(host.querySelector('.qr__svg')).toBeTruthy();
    expect([...host.querySelectorAll('.ord__step--done .ord__done')].map((d) => d.textContent)).toEqual([say('order.step.done'), say('order.step.done')]);

    await write(host.querySelector('#ord-ref'), 'QX12');
    await tap(button(say('order.paid.say', { sum: SUM })));
    await submit(host.querySelector('#ord-ref'));
    expect(fake.last('paid')).toEqual(['paid', CODE, 'ses', 'QX12']);
    expect(title()).toBe(say('order.at.said_paid', seller));
    expect(text()).toContain(say('order.at.said_paidNoteMany', { ...seller, remind: 10, staff: 30 }));
    expect(text()).toContain(say('order.paid.number', { reference: 'QX12' }));
    expect(text()).toContain(say('order.paid.wantBack', seller));
    expect(button(say('order.no'))).toBeUndefined();

    fake.move({ state: 'not_seen', notSeenAt: new Date().toISOString() });
    await lookedAt();
    expect(title()).toBe(say('order.at.not_seen', seller));
    expect(text()).toContain('0700 111 222');
    expect(button(say('order.paid.say', { sum: SUM }))).toBeTruthy();

    fake.move({ state: 'paid', paidAt: new Date().toISOString(), pay: undefined });
    await lookedAt();
    expect(title()).toBe(say('order.at.paid', seller));
    expect(text()).toContain(say('order.at.paidNote'));
    fake.move({ state: 'done', code: undefined });
    await lookedAt();
    expect(title()).toBe(say('order.at.done'));
    expect(text()).toContain(say('order.facts.paid'));
    expect(text()).toContain('PUDO-1');
  });

  it('a seller who wants to be paid first: said before the order, and at the shop whom to pay shows at once', async () => {
    fake.link = { ...LINK, lookFirst: false, deliveryBy: 'seller' };
    await open();
    expect(text()).toContain(say('order.how.firstNote', seller));
    await tap(host.querySelectorAll('.ord__shop')[1]);
    expect(text()).toContain(say('order.price.sellerPays', seller));
    await close();
    await inside({ ...AT_SHOP, lookFirst: false });
    expect(text()).toContain('0700 111 222');
    expect(text()).not.toContain(say('order.step.look'));
  });

  it('they looked, and the counter did not type the digits: one tap shows whom to pay', async () => {
    await inside(AT_SHOP);
    await tap(button(say('order.step.payShow')));
    expect(text()).toContain('0700 111 222');
  });
});

describe('what goes otherwise', () => {
  it('a link that takes no order says why in a sentence, and has no form; whoever ordered with it still gets in', async () => {
    for (const state of ['waiting', 'full', 'over', 'off'] as const) {
      fake.link = { ...LINK, state };
      await open();
      expect(text()).toContain(say(`order.link.${state}`));
      expect(text()).toContain(say(`order.link.${state}Note`, seller));
      expect([host.querySelector('form'), host.querySelector('.ord__shop')]).toEqual([null, null]);
      expect(button(say('order.again.link'))).toBeTruthy();
      await close();
    }
  });

  it('no link, or one that is none of ours: the box to paste one in, with the reason', async () => {
    await open(fake.doors, '/order/');
    expect(text()).toContain(say('order.lede'));
    fake.answers.look = [no({ code: 'NOT_FOUND', status: 404, detail: 'We do not know this link.' })];
    await write(host.querySelector('#ord-link'), 'Buy here https://seebuyget.com/order/ABCDE-FGHJK');
    await submit(host.querySelector('#ord-link'));
    expect(text(host.querySelector('[role="alert"]')!)).toContain('We do not know this link.');
    expect(location.pathname).toBe('/order/ABCDE-FGHJK');
    await submit(host.querySelector('#ord-link'));
    expect(title()).toBe('Blue dress');
  });

  it('no connection at the start: said, and tried again; at the counter the page stays as it stood, with the digits', async () => {
    fake.answers.look = [OFFLINE];
    await open();
    expect(title()).toBe(say('order.away'));
    await tap(button(say('common.retry')));
    expect(title()).toBe('Blue dress');
    await close();

    await inside(AT_SHOP);
    fake.answers.look = [OFFLINE];
    await lookedAt();
    expect(text(host.querySelector('.codecard__code')!)).toBe('4821');
    expect(text()).toContain(say('order.stale', { time: '|' }).split('|')[0]!.trim());
    await lookedAt();
    expect(text()).not.toContain(say('order.stale', { time: '|' }).split('|')[0]!.trim());
    await close();

    // Opened again without internet: how it stood is on the phone, and whom to pay is not.
    fake.answers.look = [OFFLINE];
    fake.answers.shops = [OFFLINE];
    await open();
    expect(text(host.querySelector('.codecard__code')!)).toBe('4821');
    expect(text(host.querySelector('.ord__card')!)).toContain('Amani Shop');
    expect(text()).not.toContain('0700 111 222');
  });

  it('the shops do not come through: said, with a way to try again', async () => {
    fake.answers.shops = [OFFLINE];
    await open();
    expect(text()).toContain(say('order.shop.failed'));
    await tap(button(say('common.retry')));
    expect(host.querySelectorAll('.ord__shop')).toHaveLength(2);
  });

  it('a shop found by its name, by a place, or not at all', async () => {
    await open();
    await write(host.querySelector('#ord-place'), 'market');
    await submit(host.querySelector('#ord-place'));
    expect([...host.querySelectorAll('.ord__shop b')].map((b) => b.textContent)).toEqual(['Amani Shop']);
    await write(host.querySelector('#ord-place'), 'Nyali');
    await submit(host.querySelector('#ord-place'));
    expect([...host.querySelectorAll('.ord__shop b')].map((b) => b.textContent)).toEqual(['Zawadi Shop', 'Amani Shop']);
    await write(host.querySelector('#ord-place'), 'Atlantis');
    await submit(host.querySelector('#ord-place'));
    expect(text()).toContain(say('order.shop.notFound'));
    expect(host.querySelectorAll('.ord__shop')).toHaveLength(2);
  });

  it('the price changed: the new one is said, and the same code orders at it', async () => {
    await toTheCode();
    await write(host.querySelector('#ord-otp'), '123456');
    fake.answers.place = [no({ code: 'PRICE_CHANGED', status: 409, params: { newTotal: 1650 } as never })];
    await submit(host.querySelector('#ord-otp'));
    expect(text()).toContain(say('order.price.changed', { sum: SAID_SUM }));
    expect((host.querySelector('#ord-otp') as HTMLInputElement).value).toBe('123456');
    await submit(host.querySelector('#ord-otp'));
    expect(title()).toBe(say('order.at.placed'));
  });

  it('wrong digits are typed again; a shop that takes none any more is chosen again, with the same code', async () => {
    await toTheCode();
    await write(host.querySelector('#ord-otp'), '000000');
    fake.answers.place = [no({ code: 'OTP_INVALID', detail: 'This code is wrong.' })];
    await submit(host.querySelector('#ord-otp'));
    expect(text(host.querySelector('[role="alert"]')!)).not.toBe('');
    expect((host.querySelector('#ord-otp') as HTMLInputElement).value).toBe('');
    await write(host.querySelector('#ord-otp'), '123456');
    fake.answers.place = [no({ code: 'NOT_FOUND', status: 404, detail: 'This shop takes no parcels now.', params: { field: 'shopDid' } as never })];
    await submit(host.querySelector('#ord-otp'));
    expect(text()).toContain(say('order.shop.title'));
    await tap(host.querySelectorAll('.ord__shop')[0]);
    await submit(host.querySelector('#ord-otp'));
    expect(fake.last('place')![2]).toMatchObject({ otp: '123456', shopDid: 'far' });
    expect(title()).toBe(say('order.at.placed'));
  });

  it('a phone that throws the page away while the text is read gives back what was typed, and asks for the code', async () => {
    await toTheCode();
    await close();
    await open();
    await settle();
    expect(host.querySelector('#ord-otp')).toBeTruthy();
    expect(text()).toContain('By the market, Nairobi');
    await write(host.querySelector('#ord-otp'), '123456');
    await submit(host.querySelector('#ord-otp'));
    expect(fake.last('place')![2]).toMatchObject({ name: 'Sara', phone: '+254700111333', shopDid: 'near' });
  });

  it('on another phone the number and its code open the order; one with no open order is told so', async () => {
    fake.mine = { ...ORDER };
    await open();
    await tap(button(say('order.again.link')));
    await write(host.querySelector('#ord-phone'), '+254700111333');
    await submit(host.querySelector('#ord-phone'));
    await write(host.querySelector('#ord-otp'), '123456');
    fake.answers.place = [no({ code: 'FIELD_REQUIRED', params: { field: 'name' } as never })];
    await submit(host.querySelector('#ord-otp'));
    expect(text()).toContain(say('order.again.none'));
    await submit(host.querySelector('#ord-otp'));
    expect(fake.last('place')).toEqual(['place', CODE, { phone: '+254700111333', otp: '123456' }]);
    expect(title()).toBe(say('order.at.placed'));
  });

  it('confirmed too long ago: the number is asked again, on opening and in the middle of an act', async () => {
    keepOrder(CODE, 'old', SHOPS[1]);
    await open();
    expect(text()).toContain(say('order.again.over'));
    expect(heldOrder(CODE)).toBeUndefined();
    await close();
    await inside({ ...AT_SHOP, shownAt: 'x' });
    fake.answers.paid = [no({ code: 'FORBIDDEN', status: 403, params: { reason: 'session' } as never })];
    await submit(host.querySelector('#ord-ref'));
    expect(text()).toContain(say('order.again.over'));
  });

  it('I do not want it: before it is handed in the order ends; at the shop it stays there, with why', async () => {
    await inside({});
    await tap(button(say('order.no')));
    expect(text(document.body)).toContain(say('order.no.cancelNote', seller));
    await tap(button(say('order.no.cancel')));
    expect(fake.last('unwanted')).toEqual(['unwanted', CODE, 'ses', undefined]);
    expect(title()).toBe(say('order.at.cancelled'));
    expect(text()).toContain(say('order.at.cancelled.buyer'));
    // The link still takes orders: one tap back to it.
    await tap(button(say('order.new')));
    expect(title()).toBe('Blue dress');
    await close();

    fake = new Fake();
    await inside(AT_SHOP);
    await tap(button(say('order.no')));
    expect(button(say('order.no.leave'))!.disabled).toBe(true);
    await tap(button(say('order.no.damaged')));
    await tap(button(say('order.no.leave')));
    expect(fake.last('unwanted')).toEqual(['unwanted', CODE, 'ses', 'damaged']);
    expect(title()).toBe(say('order.at.unwanted'));
  });

  it('the ends, each in its own words; and paid without a parcel, where to ask the money back', async () => {
    const ends: Array<[Partial<Order>, MessageKey, MessageKey]> = [
      [{ state: 'cancelled', cancelledBy: 'seller' }, 'order.at.cancelled', 'order.at.cancelled.seller'],
      [{ state: 'cancelled', cancelledBy: 'time' }, 'order.at.cancelled', 'order.at.cancelled.time'],
      [{ state: 'lost' }, 'order.at.lost', 'order.at.lostNote'],
      [{ state: 'back' }, 'order.at.back', 'order.at.backNote'],
      [{ state: 'back_done' }, 'order.at.back_done', 'order.at.back_doneNote'],
    ];
    for (const [more, head, note] of ends) {
      await inside(more);
      expect(title()).toBe(say(head, seller));
      expect(text()).toContain(say(note, seller));
      expect(text()).not.toContain(say('order.paidBack'));
      await close();
    }
    await inside({ state: 'cancelled', cancelledBy: 'seller', paidAt: '2026-12-30T12:00:00.000Z' });
    expect(text()).toContain(say('order.paidBackNote', seller));
    expect(host.querySelector('a[href="/help/contact/?topic=money"]')).toBeTruthy();
    expect(button(say('order.new'))).toBeUndefined();
  });

  it('our staff looked and the money did not arrive: why, and what to do before paying again', async () => {
    await inside({ ...AT_SHOP, shownAt: 'x', staffNo: 'The number in the message is another one.' });
    expect(text()).toContain(say('order.staffNo'));
    expect(text()).toContain('The number in the message is another one.');
    expect(text()).toContain(say('order.staffNoNote'));
  });

  it('a seller without a number, one who just changed it, and digits that were locked', async () => {
    await inside({ ...AT_SHOP, shownAt: 'x', pay: {} });
    expect(text()).toContain(say('order.pay.none', seller));
    await close();
    await inside({ ...AT_SHOP, shownAt: 'x', code: undefined, codeClosed: true, pay: { pausedUntil: '2027-01-01T10:00:00.000Z' } });
    expect(text()).toContain(say('order.pay.wait', { ...seller, time: '|' }).split('|')[0]!.trim());
    expect(text()).toContain(say('order.step.locked'));
  });

  it('2027-01-02 — digits that were closed: new ones with one tap on this page, and a refusal stands where it was pressed', async () => {
    await inside({ ...AT_SHOP, code: undefined, codeClosed: true });
    expect(text()).not.toContain('4821');
    fake.answers.newDigits = [no({ code: 'INVALID_STATE', detail: 'Not now.' })];
    await tap(button(say('order.step.newDigits'))!);
    await settle();
    expect(text()).toContain('Not now.');
    await tap(button(say('order.step.newDigits'))!);
    await settle();
    expect(fake.last('newDigits')).toEqual(['newDigits', CODE, 'ses']);
    expect(text()).toContain('7093');
    expect(button(say('order.step.newDigits'))).toBeUndefined();
  });

  it('it never says that we hold or give back money', () => {
    const words = readFileSync('src/shared/i18n/catalogs/en.order.ts', 'utf8').replace(/\/\*\*[\s\S]*?\*\//, '');
    expect(words).not.toMatch(/escrow|deposit|guarantee|protected|safe payment|refund|please|!'/i);
  });
});

/*
 * 2026-12-31 — THE PHOTO CHECK AND THE BUYER LIMIT, as a buyer meets them: something wrong is told in a few taps with no name asked, and that not coming
 * for an order has an end is said before it is placed, while they can still come, and once their number is held back.
 */
describe('something is wrong with it', () => {
  const sheet = () => document.querySelector('[role="dialog"]') as HTMLElement;
  const chip = (key: MessageKey) => [...sheet().querySelectorAll('[role="radio"]')].find((b) => b.textContent?.trim() === say(key));

  it('is told with why alone; what they saw and an address only where they want', async () => {
    await open();
    await tap(button(say('order.report.link'), host));
    expect(text(sheet())).toContain('Blue dress');
    expect(text(sheet())).toContain(say('order.report.note'));
    expect(button(say('order.report.send'), sheet())!.disabled).toBe(true);
    await tap(chip('order.report.fake'));
    await submit(sheet().querySelector('#report-words'));
    expect(fake.last('report')).toEqual(['report', { code: CODE, why: 'fake' }]);
    expect(text(sheet())).toContain(say('order.report.doneNote'));
    await tap(button(say('common.close'), sheet().querySelector('[data-report-done]')!));
    expect(sheet()).toBeNull();
  });

  it('half an address is said at once and not sent; a whole one is answered by email; a refusal keeps what was written', async () => {
    fake.answers.report = [no({ code: 'RATE_LIMITED', status: 429, detail: 'Try again in a while.' })];
    await open();
    await tap(button(say('order.report.link'), host));
    await tap(chip('order.report.other'));
    await write(sheet().querySelector('#report-words'), ' The label is not right ');
    await write(sheet().querySelector('#report-email'), 'sara@');
    expect(text(sheet())).toContain(say('order.report.badEmail'));
    expect(button(say('order.report.send'), sheet())!.disabled).toBe(true);
    await write(sheet().querySelector('#report-email'), 'sara@example.com');
    await submit(sheet().querySelector('#report-words'));
    expect(sheet().querySelector('[role="alert"]')).not.toBeNull();
    expect((sheet().querySelector('#report-words') as HTMLTextAreaElement).value).toContain('The label');
    await submit(sheet().querySelector('#report-words'));
    expect(fake.last('report')).toEqual(['report', { code: CODE, why: 'other', words: 'The label is not right', email: 'sara@example.com' }]);
    expect(text(sheet())).toContain(say('order.report.doneMail'));
  });

  it('is not asked of what we took down, nor in the example', async () => {
    fake.link = { ...LINK, state: 'off' };
    await open();
    expect(button(say('order.report.link'), host)).toBeUndefined();
    await close();
    await open(null, '/order/?example=KE');
    expect(title()).toBeTruthy();
    expect(button(say('order.report.link'), host)).toBeUndefined();
  });
});

describe('a buyer who does not come', () => {
  const LIMIT = { open: 3, missed: 2, days: 90 };
  const HELD = '2027-03-31T10:00:00.000Z';

  it('the limit is said before the order, with its figures; a country that asks nothing of the kind says nothing', async () => {
    fake.link = { ...LINK, limit: LIMIT };
    await open();
    expect(text(host.querySelector('[data-limit]')!)).toContain(say('order.limit.note', LIMIT));
    await close();
    fake.link = { ...LINK };
    await open();
    expect(host.querySelector('[data-limit]')).toBeNull();
  });

  it('a number that is held back reads why, and has a way to write to us', async () => {
    fake.link = { ...LINK, limit: LIMIT };
    fake.answers.place = [no({ code: 'FORBIDDEN', status: 403, detail: 'You did not come for 2 parcels.', params: { paused: HELD, parcelId: 'PUDO-1' } })];
    await toTheCode();
    await write(host.querySelector('#ord-otp'), '123456');
    await submit(host.querySelector('#ord-otp'));
    expect(text(host.querySelector('[role="alert"]')!)).toContain('You did not come for 2 parcels.');
    expect(host.querySelector('[role="alert"] a')!.getAttribute('href')).toBe('/help/contact/?topic=parcel');
    expect(host.querySelector('[data-limit]')).toBeNull();
  });

  it('at the shop: coming is what counts, said before they come and before they leave it from home; not once they looked', async () => {
    fake.link = { ...LINK, limit: LIMIT };
    await inside(AT_SHOP);
    const come = say('order.limit.come', { missed: 2, days: 90 });
    const leave = say('order.limit.leave', { missed: 2, days: 90 });
    expect(text()).toContain(come);
    await tap(button(say('order.no'), host));
    expect(text(document.querySelector('[role="dialog"]')!)).toContain(leave);
    await close();
    await inside({ ...AT_SHOP, shownAt: new Date().toISOString() });
    expect(text()).not.toContain(come);
    await tap(button(say('order.no'), host));
    expect(text(document.querySelector('[role="dialog"]')!)).not.toContain(leave);
  });

  it('nobody came: said on the order while they still can; and until when the number is held back, with the way to us', async () => {
    fake.link = { ...LINK, limit: LIMIT };
    await inside({ ...AT_SHOP, missed: true });
    expect(text()).toContain(say('order.limit.missed'));
    expect(text()).toContain(say('order.limit.still'));
    expect(text()).not.toContain(say('order.limit.come', { missed: 2, days: 90 }));
    await close();
    await inside({ state: 'back_done', missed: true, pausedUntil: HELD });
    expect(text()).toContain(say('order.limit.pausedNote', { missed: 2 }));
    expect(text()).not.toContain(say('order.limit.still'));
    expect(host.querySelector('.ord__said a')!.getAttribute('href')).toBe('/help/contact/?topic=parcel');
  });
});

describe('the example', () => {
  it('is asked for by the address, in the money of the country it names', () => {
    expect([exampleAsked('?example'), exampleAsked('?example=NL'), exampleAsked('?x=1&example=et'), exampleAsked('?example=ZZ'), exampleAsked('?examples'), exampleAsked('')]).toEqual(['KE', 'NL', 'ET', 'KE', null, null]);
  });

  it('is the same page, from the link to the parcel, moved on by a button; and it asks nobody anything', async () => {
    const asked = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', asked);
    await open(null, '/order/?example=NL');
    expect(text(host.querySelector('.ord__example')!)).toContain(say('order.example.title'));
    expect(text()).toContain(say('order.example.note'));
    expect(title()).toBe(say('order.example.what'));
    await tap(host.querySelector('.ord__shop'));
    await settle();
    await write(host.querySelector('#ord-name'), 'Sara');
    await submit(host.querySelector('#ord-phone'));
    expect((host.querySelector('#ord-otp') as HTMLInputElement).value).toBe('123456');
    await submit(host.querySelector('#ord-otp'));
    expect(title()).toBe(say('order.at.placed'));
    const next = async (key: MessageKey) => {
      await tap(button(say(key)));
      await settle();
    };
    await next('order.example.on_way');
    expect(title()).toBe(say('order.at.on_way'));
    await next('order.example.at_shop');
    expect(title()).toBe(say('order.at.at_shop'));
    await next('order.example.shown');
    expect(text(host.querySelector('.ord__example')!)).toContain(say('order.example.you'));
    await submit(host.querySelector('#ord-ref'));
    await next('order.example.paid');
    expect(title()).toBe(say('order.at.paid', seller));
    await next('order.example.done');
    expect(title()).toBe(say('order.at.done'));
    await next('order.example.again');
    expect(title()).toBe(say('order.example.what'));
    expect(asked).not.toHaveBeenCalled();
    expect([localStorage.getItem('sbg.order'), sessionStorage.length]).toEqual([null, 0]);
  });

  it('shows its shops on a drawing of its own, and no map is fetched', async () => {
    const asked = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', asked);
    await open(null, '/order/?example');
    await tap(button(say('order.shop.map')));
    expect(host.querySelectorAll('.pmap__pin')).toHaveLength(3);
    await tap(host.querySelector('.pmap__pin'));
    expect(text()).toContain(say('order.shop.yours'));
    expect(asked).not.toHaveBeenCalled();
  });
});
