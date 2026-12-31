import { t } from '../../../shared/i18n';
export { wordsFirst } from '../../../shared/learn/practice-words';
import type { PracticeAnswer, PracticeCall, PracticeLesson } from '../../../shared/learn/practice-boot';
import { DRAWING, PALETTE } from '../../../shared/palette';
import { EXAMPLE_PAGE, EXAMPLE_SELLER, exampleLinkPath } from '../../../shared/exampleSeller';
import { frontDoorUrl } from '../../../shared/frontDoor';
import { exampleAt, examplePlace, practiceCountry, practiceCurrency } from '../../../shared/learn/practice-examples';
import { ibanIn } from '../../../shared/payTo';
import { qrMatrix, qrPath } from '../../../shared/qr';
import type { SaleLinkInput, SaleLinkView, SaleOrderView, SellerView } from '../seller/api';
import type { NetworkPoint } from '../types';

/**
 * 2026-12-30 — THE EXAMPLE WORLD OF "YOUR FIRST SALE": what SeeBuyGet's server would have said, for an example seller. It answers the real
 * Store app (shared/learn/practice-boot.ts puts it in the server's place), so each answer has the shape the server's own has. Nothing here
 * is kept beyond the page, and nothing is sent or paid anywhere: not the photos either, which stay in this page.
 *
 * It starts as a new seller does, with nothing set. Once a link is made a few days have gone by: their ID is checked, somebody ordered
 * with that link, one buyer says they paid, one parcel stands at a shop, and one buyer did not want theirs.
 */

/** The first figure an example price is made of, in each money: a small parcel to a shop nearby is some twenty of them. */
const UNIT: Record<string, number> = { KES: 10, ETB: 10, UGX: 300, TZS: 250, RWF: 100, EUR: 0.25, BGN: 0.5, RON: 1 };
const round2 = (n: number): number => Math.round(n * 100) / 100;

export const SHOP_NEAR = 'did:practice:shop-near';
export const SHOP_MARKET = 'did:practice:shop-market';
export const SHOP_FAR = 'did:practice:shop-far';
export const NEW_ORDER = 'SO-EXAMPLE1';
export const PAID_ORDER = 'SO-EXAMPLE2';
export const THERE_ORDER = 'SO-EXAMPLE3';
export const UNWANTED_ORDER = 'SO-EXAMPLE4';
const PRICES_WAY_HOME = 22;

/** A number to be paid on that is nobody's, for the reader to type. */
export const EXAMPLE_NUMBER = '000 111 222';

const refuse = (status: number, code: string, detail: string): PracticeAnswer => ({ refuse: { status, code, detail } });

/**
 * The goods of the example orders, drawn: large enough to be known in a small square, on a quiet ground, with the word that says it is an
 * example. The dashed edge is the mark every example in the apps has.
 */
const DRAWN: Record<string, string> = {
  'practice-dress': 'M132 46h14l14 16 14-16h14l10 34-18 14 34 92H106l34-92-18-14z',
  'practice-shoes': 'M76 100c10 20 30 24 42 22l44 34c12 8 40 8 82 8v22H76zM76 186h168v10H76z',
  'practice-bag': 'M98 100h124l14 92H84zM126 100c0-54 68-54 68 0h-10c0-40-48-40-48 0z',
};
function goodsSvg(id: string, what: string, example: string): string {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240" width="640" height="480" role="img" aria-label="${esc(what)}"><rect width="320" height="240" fill="${DRAWING.ground}"/><rect x="4" y="4" width="312" height="232" fill="none" stroke="${PALETTE.tx3}" stroke-width="2" stroke-dasharray="10 7"/><path d="${DRAWN[id] ?? DRAWN['practice-bag']}" fill="${PALETTE.navy}"/><text x="160" y="224" fill="${PALETTE.tx}" font-family="sans-serif" font-size="16" text-anchor="middle">${esc(example)}</text></svg>`;
}

function codeSvg(text: string): string {
  const m = qrMatrix(text);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${m.length + 4} ${m.length + 4}" role="img" aria-label="${text}"><path d="${qrPath(m)}" fill="#000"/></svg>`;
}

export function sellerWorld(asked: URLSearchParams): PracticeLesson['answer'] {
  const country = practiceCountry(asked);
  const currency = practiceCurrency(asked);
  const u = UNIT[currency] ?? UNIT.KES;
  const opened = Date.now();
  const at = (days: number, minutes = 0) => exampleAt(days * 1440 + minutes, opened);
  const most = round2(1500 * u);

  /** The reader's own photos, for as long as the page is open: shown back to them where the app shows the goods. */
  const photos = new Map<string, Blob>();
  let payWay: SellerView['payWay'] = {};
  /** What the reader typed, as the server keeps it: read back as its last four (backend seller-account.ts). Any PIN is right here. */
  let paid: { payTo?: string; code?: string } = {};
  let check: SellerView['check'] = { state: 'none' };
  let name = EXAMPLE_SELLER;
  let dropOffDid: string | undefined;
  let gone = false;
  let links: SaleLinkView[] = [];
  let orders: SaleOrderView[] = [];

  const shops = (): NetworkPoint[] => {
    const shop = (did: string, shopName: string, landmark: string, east: number, north: number): NetworkPoint => ({ did, shopName, zone: `${country}-EXAMPLE`, country, location: examplePlace(country, east, north), landmark, openState: 'open', takesNew: true, pricePerParcel: round2(3 * u), currency, rating: null });
    return [
      shop(SHOP_NEAR, t('seller.practice.world.shopNear'), t('seller.practice.world.byBus'), 0.6, 0.4),
      shop(SHOP_MARKET, t('seller.practice.world.shopMarket'), t('seller.practice.world.byMarket'), -1.5, 1.1),
      shop(SHOP_FAR, t('seller.practice.world.shopFar'), t('seller.practice.world.bySchool'), 4.8, -3.2),
    ];
  };

  const isOpen = (o: SaleOrderView) => !['done', 'back_done', 'cancelled', 'lost'].includes(o.state);
  /** The front door as a buyer types it: the example pages stand there, and open (learn/practice-boot.ts). */
  const door = new URL(frontDoorUrl(), globalThis.location?.href ?? 'https://seebuyget.com/').href;
  const me = (): SellerView => ({ vendorId: 'ven_practice', name, ...(check.state === 'ok' ? { handle: EXAMPLE_PAGE, pageUrl: `${door}@${EXAMPLE_PAGE}?example=${country}` } : {}), country, currency, on: true, check, payWay, most, open: orders.filter(isOpen).length, openMost: 5, wentWell: gone ? 2 : 0, ...(dropOffDid ? { dropOffDid } : {}) });

  const linkOf = (id: string, item: 1 | 2 | 3, what: string, photoRef: string, price: number, left: number, days: number, open = true): SaleLinkView => ({
    linkId: id,
    code: id,
    url: `${door}${exampleLinkPath(country, item)}`,
    onPage: true,
    ours: 'shown',
    what,
    photoRef,
    price: round2(price),
    currency,
    size: 'M',
    pieces: 5,
    left,
    deliveryBy: 'buyer',
    lookFirst: true,
    dropOffDid: SHOP_NEAR,
    at: at(-days),
    until: at(7 - days),
    open,
  });
  const orderOf = (orderId: string, link: SaleLinkView, buyer: string, tail: string, state: SaleOrderView['state'], days: number, more: Partial<SaleOrderView> = {}): SaleOrderView => {
    const delivery = round2(26 * u);
    return {
      orderId,
      linkId: link.linkId,
      state,
      what: link.what,
      photoRef: link.photoRef,
      size: link.size,
      price: link.price,
      delivery,
      deliveryBy: link.deliveryBy,
      total: round2(link.price + (link.deliveryBy === 'buyer' ? delivery : 0)),
      currency,
      lookFirst: link.lookFirst,
      buyer,
      tail,
      at: at(-days),
      dropOffDid: link.dropOffDid,
      collectDid: SHOP_FAR,
      parcelId: orderId.replace('SO-', 'SBG-'),
      ...more,
    };
  };

  /** A few days later: the reader's own link has its first order, and three earlier ones stand where a seller meets them. */
  const goBy = (mine: SaleLinkView) => {
    gone = true;
    check = { state: 'ok', at: at(0, -90) };
    const dress = linkOf('expdress', 1, t('seller.practice.world.dress'), 'practice-dress', 150 * u, 2, 5);
    const shoes = linkOf('expshoes', 2, t('seller.practice.world.shoes'), 'practice-shoes', 210 * u, 4, 4);
    const bag = linkOf('expbag', 3, t('seller.practice.world.bag'), 'practice-bag', 180 * u, 3, 6);
    links = [{ ...mine, left: Math.max(0, mine.pieces - 1) }, dress, shoes, bag];
    orders = [
      orderOf(NEW_ORDER, mine, t('seller.practice.world.buyerA'), '118', 'placed', 0, { handIn: codeSvg(NEW_ORDER), handInBy: at(3), at: at(0, -25) }),
      orderOf(PAID_ORDER, dress, t('seller.practice.world.buyerB'), '204', 'said_paid', 3, { saidPaidAt: at(0, -4), reference: 'EX-7731' }),
      orderOf(THERE_ORDER, shoes, t('seller.practice.world.buyerC'), '377', 'at_shop', 2),
      orderOf(UNWANTED_ORDER, bag, t('seller.practice.world.buyerD'), '559', 'unwanted', 4, { unwantedWhy: 'changed_mind', homePrice: round2(PRICES_WAY_HOME * u), homeCurrency: currency }),
      orderOf('SO-EXAMPLE5', dress, t('seller.practice.world.buyerE'), '640', 'done', 5, { paidAt: at(-3), paidBy: 'seller', endedAt: at(-3) }),
    ];
  };

  const change = (id: string, from: readonly SaleOrderView['state'][], to: (o: SaleOrderView) => SaleOrderView): PracticeAnswer => {
    const o = orders.find((x) => x.orderId === id);
    if (!o || !from.includes(o.state)) return refuse(409, 'INVALID_STATE', t('learn.practice.notPart'));
    const next = to(o);
    orders = orders.map((x) => (x.orderId === id ? next : x));
    return { status: 201, data: next };
  };

  const picture = (id: string): PracticeAnswer => {
    const own = photos.get(id);
    // The reader's own photo, as they chose it: from this page, never sent.
    if (own) return { photo: own };
    const what = id === 'practice-dress' ? t('seller.practice.world.dress') : id === 'practice-shoes' ? t('seller.practice.world.shoes') : t('seller.practice.world.bag');
    return { raw: { type: 'image/svg+xml', body: goodsSvg(id, what, t('seller.practice.world.example')) } };
  };

  return (call: PracticeCall) => {
    const { method } = call;
    const path = decodeURIComponent(call.path);
    const body = (call.body ?? {}) as Record<string, unknown>;
    // The live view is not opened in a round: nothing would come down it.
    if (path === '/v1/sbg/live') return refuse(403, 'FORBIDDEN', '');
    if (method === 'GET') {
      if (path === '/v1/sbg/seller/me') return { data: me() };
      if (path === '/v1/sbg/seller/me/sales') return { data: { links, orders } };
      if (path === '/v1/sbg/network/points' || path === '/v1/sbg/network/points/mine') return { data: shops() };
      if (path === '/v1/sbg/visitor') return { data: { country } };
      if (path === '/v1/sbg/geocode') return { data: { location: examplePlace(country), confidence: 'approx', matched: call.query.get('q') ?? '' } };
      if (path === '/v1/sbg/notifications/inbox') return { data: { items: [], unread: 0, total: 0 } };
      const photo = /^\/v1\/sbg\/media\/([^/]+)/.exec(path);
      if (photo) return picture(photo[1]);
      return null;
    }
    if (path === '/v1/sbg/media' && method === 'POST') {
      const mediaId = `practice-photo-${photos.size + 1}`;
      const data = String(body.dataUrl ?? '');
      const [, base64] = data.split('data:image/jpeg;base64,');
      if (base64) photos.set(mediaId, new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/jpeg' }));
      return { status: 201, data: { mediaId } };
    }
    if (path === '/v1/sbg/seller/me/pay-way' && method === 'PUT') {
      const payTo = body.payTo === undefined ? paid.payTo : String(body.payTo).trim() || undefined;
      const code = body.code === undefined ? paid.code : String(body.code).trim() || undefined;
      paid = { payTo, code };
      const iban = ibanIn(payTo ?? '');
      const plain = iban && iban !== 'wrong' ? iban.iban : (payTo ?? '').replace(/\D/g, '') || (payTo ?? '');
      payWay = { ...(payTo ? { ends: plain.slice(-4) } : {}), ...(code ? { byCode: true } : {}), setAt: at(0), asksPin: true };
      return { data: me() };
    }
    if (path === '/v1/sbg/seller/me/id-photo' && method === 'POST') {
      check = { state: 'waiting', at: at(0) };
      name = String(body.name ?? name);
      return { status: 201, data: me() };
    }
    if (path === '/v1/sbg/seller/me/links' && method === 'POST') {
      const f = body as unknown as SaleLinkInput;
      dropOffDid = f.dropOffDid;
      const made: SaleLinkView = { ...linkOf(`mine${links.length + 1}`, 1, f.what, f.photoRef, f.price, f.pieces ?? 1, 0), size: f.size, pieces: f.pieces ?? 1, deliveryBy: f.deliveryBy ?? 'buyer', lookFirst: f.lookFirst ?? true, onPage: f.onPage ?? true, ours: (f.onPage ?? true) ? 'waits' : undefined, dropOffDid: f.dropOffDid, until: at(f.days ?? 7) };
      if (gone) links = [made, ...links];
      else goBy(made);
      return { status: 201, data: made };
    }
    const close = /^\/v1\/sbg\/seller\/me\/links\/([^/]+)\/close$/.exec(path);
    if (close && method === 'POST') {
      const l = links.find((x) => x.linkId === close[1]);
      if (!l) return refuse(404, 'NOT_FOUND', '');
      const over = { ...l, open: false };
      links = links.map((x) => (x.linkId === l.linkId ? over : x));
      return { status: 201, data: over };
    }
    const page = /^\/v1\/sbg\/seller\/me\/links\/([^/]+)\/page$/.exec(path);
    if (page && method === 'POST') {
      const l = links.find((x) => x.linkId === page[1]);
      if (!l) return refuse(404, 'NOT_FOUND', '');
      const put: SaleLinkView = { ...l, onPage: body.onPage === true, ours: body.onPage === true ? 'waits' : undefined };
      links = links.map((x) => (x.linkId === l.linkId ? put : x));
      return { status: 201, data: put };
    }
    const order = /^\/v1\/sbg\/seller\/me\/orders\/([^/]+)\/(money|cancel|back)$/.exec(path);
    if (order && method === 'POST') {
      const [, id, act] = order;
      if (act === 'money') return change(id, ['said_paid', 'not_seen'], (o) => (body.here ? { ...o, state: 'paid', paidAt: at(0), paidBy: 'seller' } : { ...o, state: 'not_seen', notSeenAt: at(0) }));
      if (act === 'cancel') return change(id, ['placed'], (o) => ({ ...o, state: 'cancelled', cancelledBy: 'seller', endedAt: at(0), handIn: undefined, handInBy: undefined }));
      const home = body.way === 'home';
      return change(id, ['unwanted'], (o) => ({ ...o, state: 'back', back: home ? { way: 'home', parcelId: 'SBG-EXAMPLE9', status: 'Created', shopDid: o.dropOffDid } : { way: 'here', parcelId: o.parcelId, status: 'At_PUDO', shopDid: o.collectDid, code: '4821' } }));
    }
    return null;
  };
}

/** The Store app's rounds, by name. */
export function storeLesson(_lesson: string, asked: URLSearchParams): PracticeLesson {
  return { answer: sellerWorld(asked), notPart: () => t('learn.practice.notPart') };
}
