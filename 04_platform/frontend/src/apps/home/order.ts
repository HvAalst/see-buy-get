import { publicRequest, type Result, type SbgError } from '../../lib/sbg';
import type { components } from '../../lib/sbg/schema';
import type { AppWay, CodeWay } from '../../shared/account/CodeWays';
import { haversineKm, type GeoPoint } from '../../shared/geo';
import type { WeekSpans } from '../../shared/shopWeek';
import { currentPosition } from '../../shared/position';
import { geocode, homeConfig } from './api';

/*
 * 2026-12-30 — THE PAGE OF AN ORDER LINK, WITHOUT ITS SCREEN (backend order-link.controller.ts, sale.service.ts). Somebody buys in a chat: the
 * seller's link opens on their phone, with no app and no account. The link's code stands in the address, under the seller's own page where they
 * have one (/@hana-fashion/ABCDE-FGHJK), or under /order/: so the chat it is pasted in can show what it is (backend order-card.ts). It opens
 * nobody's order: that takes the buyer's own number. A link of before 2026-12-30 has it after a #, and opens still.
 *
 * WHAT THIS BROWSER KEEPS: under `sbg.order`, that the number was confirmed for this link (thirty days, the server's own), the shop chosen and
 * how the order stood when it was last read, so a page opened at a counter without internet still says where it stands and the four digits.
 * Never whom to pay: that is asked of the server each time, as it may have changed. And until the window is closed, under `sbg.order.draft.*`,
 * what was typed and not ordered yet: a phone that throws the page away while the text message is read gives it back.
 */
type S = components['schemas'];
export type OrderLink = S['OrderLinkView'];
export type Order = S['BuyerOrderView'];
export type OrderState = Order['state'];
/** 2026-12-31 — how many orders a number may have open, and what not coming for one does; absent where the country asks nothing of the kind. */
export type BuyerLimit = S['BuyerLimit'];
export type ReportBody = S['SaleReportDto'];
export type ReportWhy = ReportBody['why'];
export const REPORT_WHY = ['forbidden', 'fake', 'indecent', 'scam', 'other'] as const satisfies readonly ReportWhy[];
/** Tells us that something for sale is not right: the photo and the name go to one of us. */
export type ReportDoor = (body: ReportBody) => Promise<Result<S['SaleReported']>>;
export type OrderPrice = S['OrderPriceView'];
export type OrderPlaced = S['OrderPlaced'];
export type UnwantedWhy = NonNullable<S['OrderUnwantedDto']['why']>;

export const ORDER_PATH = '/order/';
/** The server's own numbers (sale.types.ts SALE_KEPT_DAYS, SALE_SESSION_DAYS, SALE_REMIND_MIN, SALE_STAFF_MIN), as the page says them; order.test.tsx compares. */
export const KEPT_DAYS = 90;
export const SESSION_DAYS = 30;
export const REMIND_MIN = 10;
export const STAFF_MIN = 30;
export const UNWANTED_WHY: readonly UnwantedWhy[] = ['not_as_shown', 'damaged', 'wrong_item', 'changed_mind'];

const LENGTH = 10;

/** A link inside a message: its code after /order/ or after a seller's page, with or without the # of before. */
const IN_LINK = /\/(?:order|@[A-Za-z0-9-]+)\/#?([A-Za-z0-9]{5}-?[A-Za-z0-9]{5})(?![A-Za-z0-9])/;

/** The code of a link as somebody pastes or types it — the whole message of the chat too — or null when it is none. */
export function orderCode(raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim();
  const linked = IN_LINK.exec(text)?.[1];
  if (linked) return linked.toUpperCase().replace('-', '');
  const at = text.lastIndexOf('#');
  const given = at < 0 ? text : text.slice(at + 1).trim().split(/[\s/?&]/)[0]!;
  const code = given.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return code.length === LENGTH ? code : null;
}
/** As it is written and read out: ABCDE-FGHJK. */
export const codeSaid = (code: string): string => `${code.slice(0, 5)}-${code.slice(5)}`;
/** The address of a link: under the seller's page where they have one. */
export const orderPath = (code: string, page?: string): string => `${page ? `/@${page}/` : ORDER_PATH}${codeSaid(code)}`;
/** The code in the address of this page: in its path, or after its # where the link is of before 2026-12-30. */
export const codeInAddress = (at: Pick<Location, 'pathname' | 'hash'>): string | null => (at.hash.length > 1 ? orderCode(at.hash) : null) ?? IN_LINK.exec(at.pathname)?.[1]?.toUpperCase().replace('-', '') ?? null;
/** The picture of a link, small, for a seller's page. */
export const linkPhoto = (code: string): string => `${homeConfig().baseUrl}/v1/sbg/order-links/${encodeURIComponent(code)}/photo?size=small`;

/* ------------------------------------------------------------------------------------------------ what this browser keeps -- */

const KEY = 'sbg.order';
const DAY = 86_400_000;

/** How it stood when it was last read: the link without its picture, and the order without whom to pay. */
export interface Seen {
  link: OrderLink;
  at: string;
}
interface Held {
  session?: string;
  at: string;
  shop?: OrderShop;
  seen?: Seen;
}
type AllHeld = Record<string, Held>;

function all(now: number): AllHeld {
  try {
    const kept = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') as AllHeld;
    return Object.fromEntries(Object.entries(kept).filter(([, h]) => h && Date.parse(h.at) > now - SESSION_DAYS * DAY));
  } catch {
    return {};
  }
}
function write(kept: AllHeld): void {
  try {
    if (Object.keys(kept).length) globalThis.localStorage?.setItem(KEY, JSON.stringify(kept));
    else globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* storage blocked or full: the number is asked for again the next time */
  }
}
export const heldOrder = (code: string, now = Date.now()): Held | undefined => all(now)[code];
/** The number was confirmed: from now this browser is inside, for the days the server keeps it so. */
export function keepOrder(code: string, session: string, shop?: OrderShop | null, now = Date.now()): void {
  write({ ...all(now), [code]: { session, at: new Date(now).toISOString(), ...(shop ? { shop } : {}) } });
}
/** What the server just said, for the next time it cannot be reached. Nothing is kept of a link nobody ordered with here. */
export function keepSeen(code: string, link: OrderLink, now = Date.now()): void {
  const kept = all(now);
  const held = kept[code];
  if (!held?.session || !link.mine) return;
  const { photo: _photo, mine, ...rest } = link;
  const { pay: _pay, ...order } = mine;
  write({ ...kept, [code]: { ...held, seen: { link: { ...rest, mine: order }, at: new Date(now).toISOString() } } });
}
export function dropOrder(code: string, now = Date.now()): void {
  const { [code]: _gone, ...rest } = all(now);
  write(rest);
}

/** What was typed and not ordered yet; `sentAt` once a code was sent to the number. */
export interface OrderDraft {
  shopDid?: string;
  name?: string;
  phone?: string;
  via?: CodeWay;
  sentAt?: number;
}
const draftKey = (code: string) => `${KEY}.draft.${code}`;
/** A code works for ten minutes: after that the page asks for the number again. */
const CODE_MS = 10 * 60_000;
export function heldDraft(code: string, now = Date.now()): OrderDraft {
  try {
    const d = (JSON.parse(globalThis.sessionStorage?.getItem(draftKey(code)) ?? 'null') ?? {}) as OrderDraft;
    const { sentAt, ...rest } = d;
    return sentAt && now - sentAt < CODE_MS ? d : rest;
  } catch {
    return {};
  }
}
export function keepDraft(code: string, d: OrderDraft | null): void {
  try {
    if (d) globalThis.sessionStorage?.setItem(draftKey(code), JSON.stringify(d));
    else globalThis.sessionStorage?.removeItem(draftKey(code));
  } catch {
    /* storage blocked: it stays on screen */
  }
}

/* --------------------------------------------------------------------------------------------------------- the shops -- */

/** A shop on the public map (GET network/points), as this page reads it. */
export interface OrderShop {
  did: string;
  shopName: string;
  zone: string;
  country?: string;
  landmark?: string;
  location?: GeoPoint;
  openState: 'open' | 'closed';
  openNow?: boolean;
  takesNew?: boolean;
  week?: WeekSpans;
  clock?: string;
  closures?: Array<{ from: string; to: string }>;
}
export type ShopNear = OrderShop & { km?: number };

/** The shops a parcel of this country may go to now: the server refuses every other. */
export const shopsOf = (shops: readonly OrderShop[], country: string): OrderShop[] => shops.filter((s) => s.country === country && s.openState === 'open' && s.takesNew !== false);

/** The nearest first; one without a pin after those with one; and by town and name where nobody said where they are. */
export function nearestFirst(shops: readonly OrderShop[], near: GeoPoint | null): ShopNear[] {
  const byName = (a: OrderShop, b: OrderShop) => a.zone.localeCompare(b.zone) || a.shopName.localeCompare(b.shopName);
  if (!near) return [...shops].sort(byName);
  return shops
    .map((s) => (s.location ? { ...s, km: haversineKm(near, s.location) } : s))
    .sort((a: ShopNear, b: ShopNear) => (a.km ?? Number.POSITIVE_INFINITY) - (b.km ?? Number.POSITIVE_INFINITY) || byName(a, b));
}
/** The shops whose name, area or landmark holds what was typed. */
export function shopsNamed(shops: readonly OrderShop[], typed: string): OrderShop[] {
  const q = typed.trim().toLowerCase();
  return q.length < 2 ? [] : shops.filter((s) => `${s.shopName} ${s.zone} ${s.landmark ?? ''}`.toLowerCase().includes(q));
}
/** The shop as the order itself says it: no hours, and never "open now". */
export function shopTold(o: Order): OrderShop | null {
  const { shop } = o;
  if (!shop) return null;
  const { lat, lng, ...rest } = shop;
  return { did: o.shopDid, openState: 'open', ...rest, ...(lat !== undefined && lng !== undefined ? { location: { lat, lng } } : {}) };
}
export const shopWhere = (s: OrderShop): string => [s.landmark, s.zone].filter(Boolean).join(', ');

/* --------------------------------------------------------------------------------------------------- where it stands -- */

/** At the counter, or about to be: what is read here changes while somebody stands there. */
const AT_COUNTER: readonly OrderState[] = ['at_shop', 'said_paid', 'not_seen', 'paid'];
const OVER: readonly OrderState[] = ['done', 'back_done', 'cancelled', 'lost'];
export const atCounter = (s: OrderState): boolean => AT_COUNTER.includes(s);
export const isOver = (s: OrderState): boolean => OVER.includes(s);

export const POLL_COUNTER_MS = 5_000;
export const POLL_MS = 60_000;
/** How often the page asks again by itself: every five seconds at the counter, once a minute while it waits, and never for what is over. */
export function pollMs(link: OrderLink): number | null {
  const s = link.mine?.state;
  if (!s) return link.state === 'waiting' || link.state === 'busy' ? POLL_MS : null;
  if (atCounter(s)) return POLL_COUNTER_MS;
  return s === 'placed' || s === 'on_way' ? POLL_MS : null;
}

/** What "I do not want it" does now: the order ends, or the parcel stays at the counter. On its way, or once paid, it is not asked. */
export const canSayNo = (o: Order): 'cancel' | 'leave' | null => (o.state === 'placed' ? 'cancel' : o.state === 'at_shop' ? 'leave' : null);
/** They paid, or said so, and get no parcel: the money is with the seller, and they ask it back there. */
export const paidForNothing = (o: Order): boolean => (o.state === 'cancelled' || o.state === 'lost') && Boolean(o.paidAt ?? o.saidPaidAt);
/** Where they look first, whom to pay shows once the counter knows it is them; or when they say themselves that they looked. */
export const maySeePay = (o: Order, looked: boolean): boolean => !o.lookFirst || looked || Boolean(o.shownAt) || o.state !== 'at_shop';

const reason = (e: SbgError, name: string): string | undefined => {
  const v = (e.params as Record<string, unknown> | undefined)?.[name];
  return typeof v === 'string' ? v : undefined;
};
/** The number was confirmed too long ago, or on this link for another order: it is asked again. */
export const sessionOver = (e: SbgError): boolean => reason(e, 'reason') === 'session';
/** Nobody said no: the server could not be reached, or was too busy. What is on the screen stays. */
export const unreachable = (e: SbgError): boolean => e.status === 0 || e.status >= 500 || e.status === 429;
export const refusedField = (e: SbgError): string | undefined => reason(e, 'field');
/** 2026-12-31 — this number takes no orders for now, as they did not come for the ones before: until when. */
export const pausedUntil = (e: SbgError): string | undefined => reason(e, 'paused');

/* --------------------------------------------------------------------------------------------------- the server's doors -- */

export interface OrderCodeSent {
  sent: boolean;
  /** Where no text goes out (a server for trying): the code itself. */
  code?: string;
  via?: string;
}
export interface PlaceBody {
  phone: string;
  otp: string;
  name?: string;
  shopDid?: string;
  total?: number;
}

/**
 * Everything the page asks of anybody, in one object: the example (orderExample.ts) and the tests bring their own, and the screen never
 * knows which it has.
 */
export interface OrderDoors {
  look(code: string, session: string | undefined, photo?: boolean): Promise<Result<OrderLink>>;
  price(code: string, shopDid: string): Promise<Result<OrderPrice>>;
  sendCode(code: string, phone: string, via?: CodeWay): Promise<Result<OrderCodeSent>>;
  place(code: string, body: PlaceBody): Promise<Result<OrderPlaced>>;
  paid(code: string, session: string, reference?: string): Promise<Result<Order>>;
  unwanted(code: string, session: string, why?: UnwantedWhy): Promise<Result<Order>>;
  /** Too many wrong digits at the counter closed theirs: new ones. */
  newDigits(code: string, session: string): Promise<Result<Order>>;
  shops(code: string): Promise<Result<OrderShop[]>>;
  findPlace(typed: string, country: string): Promise<GeoPoint | null>;
  whereAmI(): Promise<GeoPoint | null>;
  /** Not in the example: nobody looks at what is made up. */
  report?: ReportDoor;
  /** The example's own: the story, moved on by a button. */
  example?: OrderExample;
}
/** The next thing that happens in the example, and doing it. */
export interface OrderExample {
  code: string;
  otp: string;
  phone: string;
  /** No app is offered for the code: nobody is asked. */
  ways: AppWay[];
  next(): ExampleMove | null;
  move(): void;
}
export type ExampleMove = 'on_way' | 'at_shop' | 'shown' | 'paid' | 'done' | 'again';

const post = <T>(what: string, body: unknown): Promise<Result<T>> => publicRequest<T>(homeConfig(), `/v1/sbg/order-links/${what}`, { body });

export const reportThing: ReportDoor = (body) => post('report', body);

export const liveDoors: OrderDoors = {
  look: (code, session, photo) => post<OrderLink>('look', { code, ...(session ? { session } : {}), ...(photo ? { photo: true } : {}) }),
  price: (code, shopDid) => post<OrderPrice>('price', { code, shopDid }),
  sendCode: (code, phone, via) => post<OrderCodeSent>('code', { code, phone, ...(via ? { via } : {}) }),
  place: (code, body) => post<OrderPlaced>('place', { code, ...body }),
  paid: (code, session, reference) => post<Order>('paid', { code, session, ...(reference ? { reference } : {}) }),
  unwanted: (code, session, why) => post<Order>('unwanted', { code, session, ...(why ? { why } : {}) }),
  newDigits: (code, session) => post<Order>('new-code', { code, session }),
  report: reportThing,
  // By the link, not from the public map: that has no shop of a country that is open to testers only (2026-12-31).
  shops: (code) => post<OrderShop[]>('shops', { code }),
  findPlace: async (typed, country) => {
    const r = await geocode(typed, [country]);
    // A guess at the middle of the country is no place of theirs.
    return r.data && r.data.confidence !== 'fallback' ? r.data.location : null;
  },
  whereAmI: () => currentPosition(),
};
