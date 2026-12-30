import type { Result } from '../../lib/sbg';
import { getLocale, t } from '../../shared/i18n';
import type { ExampleMove, Order, OrderDoors, OrderLink, OrderPrice, OrderShop, OrderState } from './order';

/*
 * 2026-12-30 — THE PAGE OF AN ORDER LINK AS AN EXAMPLE (/order/?example): for a seller who wants to see what their buyer sees. The same
 * screen on made-up data, kept in memory: it asks no server, no map and no phone for anything, and a page loaded again starts it over. What
 * others do in the story — the seller, the van, the shop — is done by one button; what the buyer does, by the page's own.
 */

/** The money and the towns of an example: a country's own, as a price is never said in another one's. `?example=NL` names one. */
const PLACES: Record<string, { currency: string; price: number; delivery: number; town: string; lat: number; lng: number; payTo: string }> = {
  KE: { currency: 'KES', price: 1500, delivery: 150, town: 'Nairobi', lat: -1.2864, lng: 36.8172, payTo: '0700 000 000' },
  ET: { currency: 'ETB', price: 1800, delivery: 120, town: 'Addis Ababa', lat: 9.0108, lng: 38.7613, payTo: '0900 000 000' },
  NL: { currency: 'EUR', price: 35, delivery: 4.95, town: 'Utrecht', lat: 52.0907, lng: 5.1214, payTo: '06 00 00 00 00' },
};
/** By the language where nobody named a country. */
const BY_LANGUAGE: Record<string, string> = { am: 'ET', nl: 'NL', bg: 'NL', fr: 'NL' };

const EXAMPLE = /[?&]example(?:=([A-Za-z]{0,2}))?(?:&|$)/;
/** The country of the example the address asks for, or null where it asks for none. */
export function exampleAsked(search: string): string | null {
  const m = EXAMPLE.exec(search);
  if (!m) return null;
  const named = (m[1] ?? '').toUpperCase();
  return PLACES[named] ? named : (BY_LANGUAGE[getLocale().slice(0, 2)] ?? 'KE');
}

const SELLER = 'Hana Fashion';
const SHOPS: ReadonlyArray<{ did: string; shopName: string; north: number; east: number }> = [
  { did: 'example-1', shopName: 'Amani Shop', north: 0.004, east: 0.003 },
  { did: 'example-2', shopName: 'Lulu Shop', north: -0.012, east: 0.011 },
  { did: 'example-3', shopName: 'Bella Shop', north: 0.021, east: -0.018 },
];
/** Open every day, so nobody meets a closed shop in an example. */
const WEEK: OrderShop['week'] = Array.from({ length: 7 }, () => [['08:00', '20:00']] as const);

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(ms).toISOString();
const ok = <T>(data: T): Promise<Result<T>> => Promise.resolve({ data, error: null, status: 200 });

export function exampleDoors(country: string): OrderDoors {
  const place = PLACES[country] ?? PLACES.KE!;
  const here = PLACES[country] ? country : 'KE';
  let order: Order | null = null;

  const total = place.price + place.delivery;
  const price: OrderPrice = { price: place.price, delivery: place.delivery, total, currency: place.currency, deliveryBy: 'buyer' };
  const link = (): OrderLink => ({
    state: 'open',
    seller: SELLER,
    what: t('order.example.what'),
    price: place.price,
    currency: place.currency,
    country: here,
    size: 'S',
    deliveryBy: 'buyer',
    lookFirst: true,
    until: iso(Date.now() + 30 * DAY),
    left: 3,
    photo: '/img/landing/order-example.svg',
    ...(order ? { mine: { ...order, what: t('order.example.what') } } : {}),
  });
  const pay = { payTo: place.payTo, payee: SELLER, code: `${globalThis.location?.origin ?? ''}/order/?example=${here}` };

  /** One step of the story: what holds in every state stays, and what belongs to the state is laid over it. */
  const to = (state: OrderState, more: Partial<Order> = {}): Order => {
    const { handInBy: _h, expectedAt: _e, pay: _p, ...kept } = order!;
    order = { ...kept, state, ...more };
    return order;
  };

  const next = (): ExampleMove | null => {
    switch (order?.state) {
      case 'placed':
        return 'on_way';
      case 'on_way':
        return 'at_shop';
      case 'at_shop':
        return order.shownAt ? null : 'shown';
      case 'said_paid':
        return 'paid';
      case 'paid':
        return 'done';
      case undefined:
        return null;
      default:
        return 'again';
    }
  };

  return {
    look: () => ok(link()),
    price: () => ok(price),
    sendCode: () => ok({ sent: true }),
    place: (_code, body) => {
      const now = Date.now();
      order = {
        orderId: 'example',
        state: 'placed',
        seller: SELLER,
        what: t('order.example.what'),
        ...price,
        lookFirst: true,
        name: body.name ?? '',
        at: iso(now),
        shopDid: body.shopDid ?? SHOPS[0]!.did,
        parcelId: 'EXAMPLE-1',
        handInBy: iso(now + 7 * DAY),
      };
      return ok({ session: 'example', order });
    },
    paid: (_code, _session, reference) => ok(to('said_paid', { saidPaidAt: order?.saidPaidAt ?? iso(Date.now()), pay, ...(reference ? { reference } : {}) })),
    unwanted: () => {
      const { code: _digits, readyAt: _r, keptUntil: _k, ...kept } = order!;
      order = kept as Order;
      return ok(order.state === 'placed' ? to('cancelled', { cancelledBy: 'buyer' }) : to('unwanted'));
    },
    shops: () => ok(SHOPS.map((s) => ({ did: s.did, shopName: s.shopName, zone: place.town, country: here, landmark: t('order.example.landmark'), location: { lat: place.lat + s.north, lng: place.lng + s.east }, openState: 'open' as const, openNow: true, takesNew: true, week: WEEK }))),
    // The middle of the town, whatever was typed: the page then shows how the nearest shop comes first.
    findPlace: () => Promise.resolve({ lat: place.lat, lng: place.lng }),
    whereAmI: () => Promise.resolve({ lat: place.lat, lng: place.lng }),
    example: {
      code: 'EXAMPLE234',
      otp: '123456',
      phone: `${place.payTo.slice(0, -1)}1`,
      ways: [],
      next,
      move: () => {
        const now = Date.now();
        switch (next()) {
          case 'on_way':
            to('on_way', { expectedAt: iso(now + DAY) });
            break;
          case 'at_shop':
            to('at_shop', { readyAt: iso(now), keptUntil: iso(now + 3 * DAY), code: '4821', pay });
            break;
          case 'shown':
            to('at_shop', { shownAt: iso(now), pay });
            break;
          case 'paid':
            to('paid', { paidAt: iso(now) });
            break;
          case 'done': {
            const { code: _digits, ...kept } = order!;
            order = kept as Order;
            to('done');
            break;
          }
          case 'again':
            order = null;
            break;
          case null:
            break;
        }
      },
    },
  };
}
