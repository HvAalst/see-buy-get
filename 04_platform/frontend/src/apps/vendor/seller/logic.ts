import type { MessageKey } from '../../../shared/i18n';
import type { IconName } from '../../../shared/ui/Icon';
import { ibanIn, withName } from '../../../shared/payTo';
import type { SaleLinkInput, SaleLinkView, SaleOrderView, SellerPayWay, SellerView } from './api';

/** 2026-12-30 — what the Store app works out for a seller, apart from the screens so that a test can ask it. */

export type SaleState = SaleOrderView['state'];
export type SaleSize = SaleLinkInput['size'];

/* ---------------------------------------------------------------------- the orders -- */

/** What an order asks of the seller now, or nothing: the money looked at, goods nobody took, goods to collect, a parcel to hand in. */
export type Asks = 'money' | 'choose' | 'collect' | 'handIn';
export function asksOf(o: Pick<SaleOrderView, 'state' | 'uncollected' | 'back'>): Asks | null {
  if (o.state === 'said_paid' || o.state === 'not_seen') return 'money';
  if (o.state === 'unwanted' || (o.state === 'at_shop' && o.uncollected)) return 'choose';
  if (o.state === 'back' && o.back?.code) return 'collect';
  if (o.state === 'placed') return 'handIn';
  return null;
}
const OVER: ReadonlySet<SaleState> = new Set<SaleState>(['done', 'back_done', 'cancelled', 'lost']);
export const isOver = (o: Pick<SaleOrderView, 'state'>): boolean => OVER.has(o.state);

const FIRST: Asks[] = ['money', 'choose', 'collect', 'handIn'];
/** The orders as a seller reads them: what waits for them (somebody's money first), what goes on by itself, what is over. */
export function sorted(orders: readonly SaleOrderView[]): { waiting: SaleOrderView[]; going: SaleOrderView[]; over: SaleOrderView[] } {
  const waiting = orders.filter((o) => asksOf(o)).sort((a, b) => FIRST.indexOf(asksOf(a)!) - FIRST.indexOf(asksOf(b)!));
  return { waiting, going: orders.filter((o) => !asksOf(o) && !isOver(o)), over: orders.filter(isOver) };
}

/** Every state has its word and its sign: never told by colour alone. */
export const STATE: Record<SaleState, { said: MessageKey; icon: IconName }> = {
  placed: { said: 'seller.state.placed', icon: 'box' },
  on_way: { said: 'seller.state.onWay', icon: 'truck' },
  at_shop: { said: 'seller.state.atShop', icon: 'home' },
  said_paid: { said: 'seller.state.saidPaid', icon: 'wallet' },
  not_seen: { said: 'seller.state.notSeen', icon: 'warning' },
  paid: { said: 'seller.state.paid', icon: 'check' },
  done: { said: 'seller.state.done', icon: 'check' },
  unwanted: { said: 'seller.state.unwanted', icon: 'repeat' },
  back: { said: 'seller.state.back', icon: 'repeat' },
  back_done: { said: 'seller.state.backDone', icon: 'check' },
  cancelled: { said: 'seller.state.cancelled', icon: 'close' },
  lost: { said: 'seller.state.lost', icon: 'warning' },
};
/** What the row says: what it asks of the seller, else where it stands. */
export function rowSaid(o: SaleOrderView): MessageKey {
  const asks = asksOf(o);
  if (asks === 'money') return o.state === 'not_seen' ? 'seller.asks.moneyAgain' : 'seller.asks.money';
  if (asks === 'choose') return o.uncollected ? 'seller.asks.uncollected' : 'seller.asks.choose';
  if (asks === 'collect') return 'seller.asks.collect';
  if (asks === 'handIn') return 'seller.asks.handIn';
  return STATE[o.state].said;
}

/* --------------------------------------------------------------------- a new link -- */

/** How long a link takes orders (the server's SALE_LINK_DAYS), and the most pieces on one (SALE_PIECES_MOST). */
export const LINK_DAYS = [3, 7, 14, 30] as const;
export const PIECES_MOST = 100;

export interface LinkDraft {
  photoRef: string;
  what: string;
  price: string;
  size: SaleSize | '';
  pieces: number;
  deliveryBy: SaleLinkInput['deliveryBy'];
  lookFirst: boolean;
  dropOffDid: string;
  days: number;
  /** On their page for everybody; or only for who gets the link: what was agreed with one buyer. */
  onPage: boolean;
  nothingForbidden: boolean;
}
export const blankDraft = (dropOffDid = ''): LinkDraft => ({ photoRef: '', what: '', price: '', size: '', pieces: 1, deliveryBy: 'buyer', lookFirst: true, dropOffDid, days: 7, onPage: true, nothingForbidden: false });

/**
 * A price as somebody types it: spaces, and a comma or a point. A mark followed by exactly three figures parts the thousands ("1,500"
 * and "1.500" are fifteen hundred); by one or two it parts the cents. Null where it is no price.
 */
export function priceOf(typed: string): number | null {
  let v = typed.trim().replace(/[\s'’]/g, '');
  if (!/^\d[\d.,]*$/.test(v)) return null;
  const marks = v.match(/[.,]/g) ?? [];
  const last = Math.max(v.lastIndexOf('.'), v.lastIndexOf(','));
  const after = last < 0 ? 0 : v.length - last - 1;
  const cents = after === 1 || after === 2;
  if (marks.length && !cents && after !== 3) return null;
  const whole = (cents ? v.slice(0, last) : v).replace(/[.,]/g, '');
  v = cents ? `${whole}.${v.slice(last + 1)}` : whole;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** What the first page still waits for, or null. */
export function goodsStop(d: LinkDraft, most?: number): MessageKey | null {
  if (!d.photoRef) return 'seller.new.need.photo';
  if (d.what.trim().length < 2) return 'seller.new.need.what';
  const price = priceOf(d.price);
  if (price == null) return 'seller.new.need.price';
  if (most && price > most) return 'seller.new.need.less';
  if (!d.size) return 'seller.new.need.size';
  return null;
}
/** What the second page still waits for, or null. */
export function wayStop(d: LinkDraft): MessageKey | null {
  if (!d.dropOffDid) return 'seller.new.need.shop';
  if (!d.nothingForbidden) return 'seller.new.need.forbidden';
  return null;
}

export function linkInput(d: LinkDraft): SaleLinkInput {
  return {
    what: d.what.trim(),
    photoRef: d.photoRef,
    price: priceOf(d.price)!,
    size: d.size as SaleSize,
    pieces: d.pieces,
    deliveryBy: d.deliveryBy,
    lookFirst: d.lookFirst,
    dropOffDid: d.dropOffDid,
    days: d.days as SaleLinkInput['days'],
    onPage: d.onPage,
    nothingForbidden: d.nothingForbidden,
  };
}

/** What a size is, in centimetres and kilos: the server's own bands (backend pudo.config.ts SIZE_LIMITS), held by a test. */
export const SIZES: ReadonlyArray<{ size: SaleSize; cm: [number, number, number]; kg: number; name: MessageKey; like: MessageKey }> = [
  { size: 'S', cm: [35, 25, 10], kg: 2, name: 'seller.size.s', like: 'seller.size.sLike' },
  { size: 'M', cm: [45, 35, 25], kg: 5, name: 'seller.size.m', like: 'seller.size.mLike' },
  { size: 'L', cm: [60, 50, 40], kg: 15, name: 'seller.size.l', like: 'seller.size.lLike' },
];

/* ----------------------------------------------------------------------- the store -- */

export const hasPayWay = (w: SellerPayWay | undefined): boolean => Boolean(w?.ends || w?.byCode);
/** The days after which the server deletes where a seller is paid, with nothing of theirs open (its SALE_KEPT_DAYS). */
export const PAY_KEPT_DAYS = 90;
/** What a seller still has to do before their links take orders, in the order it is asked. */
export function startsWith(me: SellerView, links: number): { id: boolean; pay: boolean; link: boolean; all: boolean } {
  const id = me.check.state === 'ok' || me.check.state === 'waiting';
  const pay = hasPayWay(me.payWay);
  const link = links > 0;
  return { id, pay, link, all: me.check.state === 'ok' && pay && link };
}

/**
 * What the one box and the name beside it give: an IBAN with the name on the account after it, else what was typed. `iban` says whether an IBAN
 * stands in it, and whether it is typed right; the server refuses a mistyped one in the same way.
 */
export function payToOf(typed: string, name: string): { payTo: string; iban?: 'ok' | 'wrong'; name: string } {
  const found = ibanIn(typed);
  if (!found) return { payTo: typed.trim(), name: '' };
  if (found === 'wrong') return { payTo: typed.trim(), iban: 'wrong', name: '' };
  const said = name || found.rest;
  return { payTo: withName(found.iban, said), iban: 'ok', name: said };
}

/** An address as it is said on a screen or a picture: `seebuyget.com/@name`, without what a browser puts before and behind it. */
export const addressSaid = (url: string): string => url.replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '');
/** The address on the picture for a status: somebody types it, so it is the short one. Their page where the thing stands on it, else its code. */
export function statusAddress(l: Pick<SaleLinkView, 'url' | 'onPage'>, me: Pick<SellerView, 'pageUrl'>): string {
  if (l.onPage && me.pageUrl) return addressSaid(me.pageUrl);
  const parts = addressSaid(l.url).split('/');
  return `${parts[0]}/order/${parts[parts.length - 1]}`;
}

/**
 * The change of where buyers pay, each only where it was given anew, and empty where it is taken off; null where nothing changes. What is kept
 * comes back as its last four alone, so a box left empty is no change: `off`, or a code of '', says that it goes.
 */
export function payChange(kept: SellerPayWay, f: { payTo: string; off?: boolean; code?: string }): { payTo?: string; code?: string } | null {
  const payTo = f.payTo.trim();
  const out = { ...(payTo ? { payTo } : f.off && kept.ends ? { payTo: '' } : {}), ...(f.code ? { code: f.code } : f.code === '' && kept.byCode ? { code: '' } : {}) };
  return Object.keys(out).length ? out : null;
}

export const phoneReady = (phone: string): boolean => phone.replace(/\D/g, '').length >= 9;
export const digitsReady = (code: string, length: number): boolean => new RegExp(`^\\d{${length}}$`).test(code);
