import type { Result, SbgClient } from '../../lib/sbg';
import { readerLocale, type MessageKey, type Translate } from '../../shared/i18n';
import { euPassage } from '../../shared/eu';
import { defaultReaderLanguage } from '../../shared/readerLanguage';

/**
 * A BUSINESS'S PARCELS (backend business-parcel.service.ts; the user, 2026-10-29: "Billed to the business"; "A prepaid
 * balance"). A business opens a parcel account — a balance with our company in its country, topped up by M-Pesa or bank —
 * and sends parcels from a shop to a shop, each paid from the balance when it is sent: no balance, no label. The receiver
 * collects with the code the business passes on; nobody texts them.
 */

export interface ParcelAccount {
  /** 2026-11-15 — the collection code emailed to receivers given an email and a name (plan R3). */
  emailCode?: boolean;
  open: boolean;
  canOpen: boolean;
  whyNot?: string;
  balance?: number | null;
  company?: { name: string; currency: string };
  /** `link` (2026-12-22): the page to pay on, where the rail gives one (Mollie's iDEAL checkout). */
  waiting?: { reference: string; amount: number; currency: string; openedAt: string; pushed?: boolean; instructions?: string; link?: string };
  terms?: { freeAbove?: number; amount?: number };
  sent: number;
  unpaid: number;
  moving: number;
  /** Where drivers collect its parcels: one of its own places (2026-10-29). */
  collection?: ParcelCollection;
  /** 2026-11-12 — its own rate, agreed with our company (the owner's D3): read here, never changed here. */
  /** 2026-12-23 — its own address is wanted before it pays money in: its invoices must carry it. */
  addressNeeded?: boolean;
  rate?: { kind: 'card' | 'discount'; steps?: number[]; prices?: number[]; perExtraKg?: number; discountPct?: number; since: string; idle: boolean };
}

/** 2026-11-12 — the business's own rate in a sentence: its contract card's price for each weight, or its discount. */
export function rateLine(rate: NonNullable<ParcelAccount['rate']>, company: string, currency: string, t: Translate): string {
  const line =
    rate.kind === 'card'
      ? t('business.parcels.rateCard' as MessageKey, { company, prices: (rate.steps ?? []).map((kg, i) => `${kg} kg ${money(rate.prices?.[i] ?? 0, currency)}`).join(' · ') })
      : t('business.parcels.rateDiscount' as MessageKey, { company, pct: Math.round((rate.discountPct ?? 0) * 1000) / 10 });
  return rate.idle ? `${line} ${t('business.parcels.rateIdle' as MessageKey)}` : line;
}

export interface ParcelCollection {
  siteId?: string;
  label: string;
  zone: string;
  bays: number;
  /** 2026-11-06 — closed bags it keeps in a corner, waiting for drivers (0: none said). */
  closedRoom: number;
  since: string;
}

/** The day's bagging at its own place. */
export interface DockView {
  collection: ParcelCollection;
  /** 2026-11-06 — by the stop they go to next: a hub, or the shop a direct route runs to. A bag for it is opened with its key. */
  groups: Array<{ key: string; label: string; parcels: BusinessParcel[]; openBagCode?: string }>;
  /** 2026-12-03 — check: the check code under its tag's QR code. 2026-12-04 — typingClosed: five wrong check codes closed
   *  typing its number, until its QR code is scanned. Its QR code is asked for when it is shown: it changes every 30 seconds. */
  bags: Array<{ code: string; destination?: string; parcelIds: string[]; fillPct: number; status: string; check?: string; typingClosed?: boolean }>;
  capacity: number;
  used: number;
  /** 2026-11-06 — the bags it may open now; closed bags waiting, and the corner it keeps them in. */
  free: number;
  closedWaiting: number;
  corner: number;
  /** 2026-11-06 — the hubs its parcels could be sent through instead, nearest first. */
  ways?: Array<{ id: string; label: string; km: number }>;
}

/** The form's way of saying "collected from its own place" where a shop would be chosen. */
export const OWN_PLACE = 'own';

/** The form's way of saying "delivered to one of its own places" where the receiving shop would be chosen. */
export const TO_PLACE = 'place:';

/** A parcel's last leg to its own place (2026-10-29), as the business reads it. */
export interface ParcelDoor {
  label: string;
  via: string;
  maxSpend: number;
  currency: string;
  state: 'waiting' | 'short' | 'posted' | 'handed' | 'delivered' | 'collected';
  loadCode?: string;
  loadStatus?: string;
  driverName?: string;
  receivedBy?: string;
}

export interface ParcelEnd {
  did: string;
  name: string;
  zone: string;
}

export interface BusinessParcel {
  parcelId: string;
  status: string;
  paid: boolean;
  reference?: string;
  receiver: string;
  from?: ParcelEnd;
  /** Collected by a driver from its own place. */
  fromOwnPlace?: boolean;
  to: ParcelEnd;
  /** Delivered to its own place: the last leg from the shop. */
  toOwnPlace?: ParcelDoor;
  size: string;
  cost?: number;
  currency: string;
  collectionCode?: string;
  trackingKey?: string;
  sentBy?: string;
  createdAt: string;
  returnParcelId?: string;
  /** 2026-12-17 — a closed box dealt with under its country's rule: what was done (the server's BusinessParcelRow.dealtWith). */
  dealtWith?: string;
}

export interface BusinessParcelDetail extends BusinessParcel {
  weightKg?: number;
  fragile?: boolean;
  routeMode?: string;
  platformFee?: number;
  tax?: number;
  taxLabel?: string;
  declaredValue?: number;
  coverLimit?: number;
  steps: Array<{ at: string; status: string; note?: string; dealtWith?: string }>;
}

export interface ParcelSent {
  parcel: BusinessParcelDetail;
  paid: boolean;
  balance?: number | null;
}

export interface ParcelBookLine {
  id: string;
  type: string;
  sign: '+' | '-';
  amount: number;
  currency: string;
  parcelId?: string;
  note?: string;
  at: string;
}

/** 2026-11-06 — what handing a parcel in at another shop would do: the new price beside the old, the balance after — or why not. */
export interface ParcelMove {
  parcelId: string;
  from: { did: string; shopName: string };
  to: { did: string; shopName: string };
  was: number;
  now: number;
  difference: number;
  currency?: string;
  balance?: number;
  balanceAfter?: number;
  canMove: boolean;
  why?: string;
}

/** The shops a parcel could be handed in at instead: open, taking parcels, with room, not the one it is booked at. */
export function moveShopChoices(shops: readonly NetworkShop[], from: string | undefined): NetworkShop[] {
  return shops.filter((s) => s.did !== from && s.openState !== 'closed' && s.takesNew !== false && s.freeSlots !== 0).sort((a, b) => a.shopName.localeCompare(b.shopName));
}

/** What moving it would do, in the business's words (2026-11-06; the owner: "so the user is aware of the implication"). */
export function moveLine(m: ParcelMove, t: Translate): string {
  if (!m.canMove) return m.why ?? '';
  const vars = { shop: m.to.shopName, now: money(m.now, m.currency), was: money(m.was, m.currency), diff: money(Math.abs(m.difference), m.currency), after: m.balanceAfter != null ? money(m.balanceAfter, m.currency) : '' };
  return t(m.difference > 0 ? 'business.parcels.moveDearer' : m.difference < 0 ? 'business.parcels.moveCheaper' : 'business.parcels.moveSame', vars);
}

export interface ParcelCallOff {
  parcelId: string;
  outcome: 'refund' | 'bring_back' | 'pick' | 'to_door' | 'no';
  amount?: number;
  currency?: string;
  backTo?: string;
  why?: string;
  done?: boolean;
  /** pick: its own place, which it can come back to. */
  door?: string;
  /** to_door: the most we suggest allowing a driver. */
  suggestedMax?: number;
  loadCode?: string;
}

/** A shop on the network, as anybody may see it. */
export interface NetworkShop {
  did: string;
  shopName: string;
  zone: string;
  country?: string;
  openState?: string;
  takesNew?: boolean;
  /** Free places on its shelf, less the places held for parcels booked to be handed in there (2026-11-05, pre-drop-off). */
  freeSlots?: number;
}

/** What a journey costs, as the public quote says it: the flexible route holds the most, the locked one the cheapest. */
export interface ParcelQuote {
  flexible: { gross: number };
  locked: { gross: number };
  currency: string;
  crossesBorder?: boolean;
  totalKm?: number;
}

export interface SendParcel {
  originPudoDid?: string;
  fromOwnPlace?: boolean;
  destPudoDid?: string;
  toOwnPlace?: { siteId: string; maxSpend: number };
  receiverMobile: string;
  receiverEmail?: string;
  receiverName?: string;
  dimensionsCm: { l: number; w: number; h: number };
  weightKg: number;
  contentPhotoRef: string;
  fragile?: boolean;
  reference?: string;
  routeMode?: 'flexible' | 'locked';
  expectedTotal?: number;
  /** 2026-11-23 — to another EU country on its road route (step 3b). */
  noGoodsWithOwnRules?: boolean;
}

/** 2026-12-22 — the monthly invoices of a parcel account (shared/MonthlyInvoices.tsx reads them). */
export type MonthlyInvoices = import('../../shared/MonthlyInvoices').MonthlyInvoiceList;

export interface ParcelsApi {
  account: () => Promise<Result<ParcelAccount>>;
  open: () => Promise<Result<ParcelAccount>>;
  topUp: (amount: number, phone?: string) => Promise<Result<ParcelAccount>>;
  list: (q?: { q?: string; status?: string; offset?: number; limit?: number }) => Promise<Result<{ items: BusinessParcel[]; total: number }>>;
  detail: (parcelId: string) => Promise<Result<BusinessParcelDetail>>;
  send: (body: SendParcel) => Promise<Result<ParcelSent>>;
  pay: (parcelId: string) => Promise<Result<ParcelSent>>;
  label: (parcelId: string) => Promise<Result<{ parcelId: string; svg: string; qrPayload: string }>>;
  book: (q?: { q?: string; limit?: number; offset?: number; type?: string }) => Promise<Result<{ items: ParcelBookLine[]; total: number; balance?: number | null }>>;
  /** 2026-12-22 — the account's monthly invoices, one as its page, and a month's statement as a page. */
  invoices: () => Promise<Result<MonthlyInvoices>>;
  invoicePage: (invoiceId: string) => Promise<Result<string>>;
  statementPage: (month?: string) => Promise<Result<string>>;
  callOffPreview: (parcelId: string, backTo?: 'door') => Promise<Result<ParcelCallOff>>;
  movePreview: (parcelId: string, to: string) => Promise<Result<ParcelMove>>;
  move: (parcelId: string, to: string, expectedTotal: number) => Promise<Result<{ parcelId: string; moved: true; now: number; currency?: string }>>;
  callOff: (parcelId: string, reason?: string, choice?: { backTo?: 'door'; maxSpend?: number }) => Promise<Result<ParcelCallOff>>;
  /** What it costs from a shop or from its own place (`own`), before anything is sent. */
  price: (origin: string, dest: string, size: { l: number; w: number; h: number; kg: number }, fragile: boolean) => Promise<Result<{ flexible: number; locked: number; currency: string; crossesBorder: boolean; withinUnion?: { fromCountry: string; toCountry: string }; door?: { via: string; viaDid: string; suggestedMax: number }; priceList?: { from: string; to: string; band: string } }>>;
  postDoor: (parcelId: string) => Promise<Result<BusinessParcelDetail>>;
  raiseDoor: (parcelId: string, maxSpend: number) => Promise<Result<BusinessParcelDetail>>;
  collectFrom: (siteId: string, bays?: number, closedRoom?: number) => Promise<Result<ParcelAccount>>;
  /** 2026-11-06 — its room for bags at its own place, said again; the place stays. */
  collectRoom: (bays: number, closedRoom: number) => Promise<Result<ParcelAccount>>;
  emailCode: (on: boolean) => Promise<Result<ParcelAccount>>;
  stopCollecting: () => Promise<Result<ParcelAccount>>;
  dock: () => Promise<Result<DockView>>;
  openBag: (destZone: string) => Promise<Result<DockView>>;
  fillBag: (code: string, parcelId: string) => Promise<Result<DockView>>;
  /** 2026-11-06 — its waiting parcels sent through another hub than their plans', the reason said. */
  anotherWay: (parcelIds: string[], toHubId: string, reason: 'no_transport' | 'hub_full' | 'faster' | 'other', note?: string) => Promise<Result<DockView>>;
  sealBag: (code: string, closure: { seal?: string; photoRef: string }) => Promise<Result<DockView>>;
  /** 2026-12-04 — a bag at its own place, its tag for the screen: the QR code changes every 30 seconds (shared/ui/LiveBagTag.tsx). */
  bagSticker: (code: string) => Promise<Result<{ code: string; qr: string; check: string; changesAt: string; typingClosed: boolean }>>;
  shops: () => Promise<Result<NetworkShop[]>>;
  quote: (originDid: string, destDid: string, size: { l: number; w: number; h: number; kg: number }, fragile: boolean) => Promise<Result<ParcelQuote>>;
  /** A photograph of what is inside, kept with us as the business's own. */
  upload: (dataUrl: string, thumbDataUrl?: string) => Promise<Result<{ mediaId: string }>>;
}

export function parcelsApi(sbg: SbgClient): ParcelsApi {
  const call = <T>(fn: Parameters<SbgClient['request']>[0]) => sbg.request(fn) as unknown as Promise<Result<T>>;
  const id = (parcelId: string) => encodeURIComponent(parcelId);
  return {
    account: () => call((c) => c.GET('/v1/sbg/business/me/parcels/account' as never, {} as never) as never),
    open: () => call((c) => c.POST('/v1/sbg/business/me/parcels/account' as never, {} as never) as never),
    topUp: (amount, phone) => call((c) => c.POST('/v1/sbg/business/me/parcels/top-up' as never, { body: { amount, ...(phone?.trim() ? { phone: phone.trim() } : {}) } } as never) as never),
    list: (q = {}) =>
      call((c) =>
        c.GET('/v1/sbg/business/me/parcels' as never, { params: { query: { ...(q.q?.trim() ? { q: q.q.trim() } : {}), ...(q.status ? { status: q.status } : {}), limit: String(q.limit ?? 200), offset: String(q.offset ?? 0) } } } as never) as never,
      ),
    detail: (parcelId) => call((c) => c.GET(`/v1/sbg/business/me/parcels/${id(parcelId)}` as never, {} as never) as never),
    send: (body) => call((c) => c.POST('/v1/sbg/business/me/parcels' as never, { body } as never) as never),
    pay: (parcelId) => call((c) => c.POST(`/v1/sbg/business/me/parcels/${id(parcelId)}/pay` as never, {} as never) as never),
    label: (parcelId) => call((c) => c.GET(`/v1/sbg/business/me/parcels/${id(parcelId)}/label` as never, {} as never) as never),
    book: (q: { q?: string; limit?: number; offset?: number; type?: string } = {}) =>
      call((c) => c.GET('/v1/sbg/business/me/parcels/book' as never, { params: { query: { ...(q.q?.trim() ? { q: q.q.trim() } : {}), ...(q.type ? { type: q.type } : {}), limit: String(q.limit ?? 20), offset: String(q.offset ?? 0) } } } as never) as never),
    invoices: () => call((c) => c.GET('/v1/sbg/business/me/parcels/invoices' as never, {} as never) as never),
    invoicePage: (invoiceId) => call((c) => c.GET(`/v1/sbg/business/me/parcels/invoices/${encodeURIComponent(invoiceId)}/invoice.html` as never, { parseAs: 'text' } as never) as never),
    statementPage: (month) => call((c) => c.GET('/v1/sbg/business/me/parcels/statement.html' as never, { params: { query: month ? { month } : {} }, parseAs: 'text' } as never) as never),
    movePreview: (parcelId, to) => call((c) => c.GET(`/v1/sbg/business/me/parcels/${id(parcelId)}/move` as never, { params: { query: { to } } } as never) as never),
    move: (parcelId, to, expectedTotal) => call((c) => c.POST(`/v1/sbg/business/me/parcels/${id(parcelId)}/move` as never, { body: { to, expectedTotal } } as never) as never),
    callOffPreview: (parcelId, backTo) => call((c) => c.GET(`/v1/sbg/business/me/parcels/${id(parcelId)}/call-off` as never, { params: { query: backTo ? { backTo } : {} } } as never) as never),
    callOff: (parcelId, reason, choice = {}) =>
      call((c) => c.POST(`/v1/sbg/business/me/parcels/${id(parcelId)}/call-off` as never, { body: { ...(reason?.trim() ? { reason: reason.trim() } : {}), ...(choice.backTo ? { backTo: choice.backTo } : {}), ...(choice.maxSpend != null ? { maxSpend: choice.maxSpend } : {}) } } as never) as never),
    price: (origin, dest, s, fragile) =>
      call((c) => c.GET('/v1/sbg/business/me/parcels/price' as never, { params: { query: { origin, ...(dest.startsWith(TO_PLACE) ? { toPlace: dest.slice(TO_PLACE.length) } : { dest }), l: String(s.l), w: String(s.w), h: String(s.h), kg: String(s.kg), ...(fragile ? { fragile: 'true' } : {}) } } } as never) as never),
    postDoor: (parcelId) => call((c) => c.POST(`/v1/sbg/business/me/parcels/${id(parcelId)}/door/post` as never, {} as never) as never),
    raiseDoor: (parcelId, maxSpend) => call((c) => c.POST(`/v1/sbg/business/me/parcels/${id(parcelId)}/door/raise` as never, { body: { maxSpend } } as never) as never),
    emailCode: (on) => call((c) => c.POST('/v1/sbg/business/me/parcels/email-code' as never, { body: { on } } as never) as never),
    collectRoom: (bays, closedRoom) => call((c) => c.POST('/v1/sbg/business/me/parcels/collect-room' as never, { body: { bays, closedRoom } } as never) as never),
    collectFrom: (siteId, bays, closedRoom) => call((c) => c.POST('/v1/sbg/business/me/parcels/collect-from' as never, { body: { siteId, ...(bays ? { bays } : {}), ...(closedRoom !== undefined ? { closedRoom } : {}) } } as never) as never),
    stopCollecting: () => call((c) => c.DELETE('/v1/sbg/business/me/parcels/collect-from' as never, {} as never) as never),
    dock: () => call((c) => c.GET('/v1/sbg/business/me/parcels/dock' as never, {} as never) as never),
    openBag: (destZone) => call((c) => c.POST('/v1/sbg/business/me/parcels/dock/bags' as never, { body: { destZone } } as never) as never),
    fillBag: (code, parcelId) => call((c) => c.POST(`/v1/sbg/business/me/parcels/dock/bags/${encodeURIComponent(code)}/parcels` as never, { body: { parcelId } } as never) as never),
    anotherWay: (parcelIds, toHubId, reason, note) => call((c) => c.POST('/v1/sbg/business/me/parcels/dock/another-way' as never, { body: { parcelIds, toHubId, offPlanReason: reason, ...(note ? { offPlanNote: note } : {}) } } as never) as never),
    sealBag: (code, closure) => call((c) => c.POST(`/v1/sbg/business/me/parcels/dock/bags/${encodeURIComponent(code)}/seal` as never, { body: { closure } } as never) as never),
    bagSticker: (code) => call((c) => c.GET(`/v1/sbg/business/me/parcels/dock/bags/${encodeURIComponent(code)}/sticker` as never, {} as never) as never),
    // 2026-11-13 — TEST MODE: the account's own view of the map — a tester sees the shops of a country being tested.
    shops: () => call((c) => c.GET('/v1/sbg/network/points/mine' as never, {} as never) as never),
    upload: (dataUrl, thumbDataUrl) => call((c) => c.POST('/v1/sbg/media' as never, { body: { kind: 'content', dataUrl, ...(thumbDataUrl ? { thumbDataUrl } : {}) } } as never) as never),
    quote: (originDid, destDid, s, fragile) =>
      call((c) =>
        c.GET('/v1/sbg/quote' as never, { params: { query: { origin: originDid, dest: destDid, l: String(s.l), w: String(s.w), h: String(s.h), kg: String(s.kg), ...(fragile ? { fragile: 'true' } : {}) } } } as never) as never,
      ),
  };
}

/* ------------------------------------------------------------------ the form -- */

export interface ParcelForm {
  originDid: string;
  destDid: string;
  receiver: string;
  l: string;
  w: string;
  h: string;
  kg: string;
  fragile: boolean;
  reference: string;
  photoRef: string;
  /** Delivered to its own place: the most it pays a driver for the last leg. */
  most: string;
  /** 2026-11-15 — the receiver's email and name, for the emailed code (plan R3). */
  receiverEmail: string;
  /** 2026-11-27 — the language they read; empty: the sender's own. */
  receiverLanguage?: string;
  receiverName: string;
  /** 2026-11-23 — to another EU country on its road route: the business's word on what it holds (step 3b). */
  noGoodsWithOwnRules: boolean;
}

export const EMPTY_PARCEL: ParcelForm = { originDid: '', destDid: '', receiver: '', l: '', w: '', h: '', kg: '', fragile: false, reference: '', photoRef: '', most: '', receiverEmail: '', receiverName: '', noGoodsWithOwnRules: false };

const positive = (s: string) => {
  const n = Number(s.replace(',', '.'));
  return Number.isFinite(n) && n > 0 ? n : null;
};

/** The measurements as numbers, once all four are there. */
export function parcelSize(f: ParcelForm): { l: number; w: number; h: number; kg: number } | null {
  const [l, w, h, kg] = [positive(f.l), positive(f.w), positive(f.h), positive(f.kg)];
  return l && w && h && kg ? { l, w, h, kg } : null;
}

/** What is still missing before it can be priced — in the order the form asks for it. */
export function parcelPriceGaps(f: ParcelForm, t: Translate): string[] {
  const gaps: string[] = [];
  if (!f.originDid) gaps.push(t('business.parcels.gap.from'));
  if (!f.destDid) gaps.push(t('business.parcels.gap.to'));
  // The one shop at both ends is a same-shop parcel now (2026-11-05), not a gap.
  if (!parcelSize(f)) gaps.push(t('business.parcels.gap.size'));
  return gaps;
}

/** What is still missing before it can be sent. */
export function parcelSendGaps(f: ParcelForm, t: Translate): string[] {
  const gaps = parcelPriceGaps(f, t);
  if (f.receiver.replace(/\D/g, '').length < 9) gaps.push(t('business.parcels.gap.receiver'));
  if (!f.photoRef) gaps.push(t('business.parcels.gap.photo'));
  if (f.destDid.startsWith(TO_PLACE) && !(Number(f.most.replace(',', '.')) > 0)) gaps.push(t('business.parcels.gap.most'));
  return gaps;
}

/** The body the server is sent, from a complete form and the price shown. */
export function sendBody(f: ParcelForm, expectedTotal: number | undefined, withinUnion = false): SendParcel | null {
  const s = parcelSize(f);
  if (!s || !f.originDid || !f.destDid || !f.photoRef) return null;
  return {
    // Collected from its own place, or handed in at a shop.
    ...(f.originDid === OWN_PLACE ? { fromOwnPlace: true } : { originPudoDid: f.originDid }),
    // Delivered to one of its own places, at most what it allows a driver for the last leg — or collected at a shop.
    ...(f.destDid.startsWith(TO_PLACE) ? { toOwnPlace: { siteId: f.destDid.slice(TO_PLACE.length), maxSpend: Number(f.most.replace(',', '.')) } } : { destPudoDid: f.destDid }),
    receiverMobile: f.receiver.trim(),
    ...(f.receiverEmail.trim() ? { receiverEmail: f.receiverEmail.trim(), receiverLanguage: f.receiverLanguage || defaultReaderLanguage() } : {}),
    ...(f.receiverName.trim() ? { receiverName: f.receiverName.trim() } : {}),
    dimensionsCm: { l: s.l, w: s.w, h: s.h },
    weightKg: s.kg,
    contentPhotoRef: f.photoRef,
    ...(f.fragile ? { fragile: true } : {}),
    ...(f.reference.trim() ? { reference: f.reference.trim() } : {}),
    routeMode: 'flexible',
    ...(expectedTotal != null ? { expectedTotal } : {}),
    // 2026-11-23 — to another EU country on its road route: its word, asked there and sent only there (step 3b).
    ...(withinUnion ? { noGoodsWithOwnRules: f.noGoodsWithOwnRules } : {}),
  };
}

/** The shops a parcel can be handed in at or collected from: open to new parcels, in the business's own country. 2026-11-23 — and, to
 *  be collected at, in another EU country too (`abroad`): a road route between the two is asked when it is priced (step 3b). */
export function shopChoices(shops: NetworkShop[], country: string, abroad = false): NetworkShop[] {
  return shops.filter((s) => s.takesNew !== false && (!s.country || s.country === country || (abroad && euPassage(country, s.country) !== null))).sort((a, b) => a.shopName.localeCompare(b.shopName));
}

/* ---------------------------------------------------------------- the list -- */

export type ParcelStage = 'unpaid' | 'to_hand_in' | 'at_your_place' | 'door_short' | 'door_driver' | 'door_taken' | 'coming_to_you' | 'at_your_door' | 'on_its_way' | 'to_collect' | 'collected' | 'called_off' | 'problem';

/** Where a parcel stands, in the words its sender reads. */
export function parcelStage(p: Pick<BusinessParcel, 'status' | 'paid' | 'fromOwnPlace' | 'toOwnPlace'>): ParcelStage {
  // Its last leg to its own place, once at the shop: the door's own words.
  const door = p.toOwnPlace?.state;
  if (door === 'short') return 'door_short';
  if (door === 'posted') return p.toOwnPlace?.loadStatus === 'claimed' ? 'door_taken' : 'door_driver';
  if (door === 'handed') return 'coming_to_you';
  if (door === 'delivered') return 'at_your_door';
  if (p.status === 'Voided' || p.status === 'Returned') return 'called_off';
  if (p.status === 'Disputed' || p.status === 'Lost') return 'problem';
  if (!p.paid) return 'unpaid';
  // Collected from its own place: it waits there for its bag and a driver, not for a trip to a shop.
  if (p.status === 'Created') return p.fromOwnPlace ? 'at_your_place' : 'to_hand_in';
  if (p.status === 'Ready_For_Pickup' || p.status === 'Unclaimed') return 'to_collect';
  if (p.status === 'Delivered') return 'collected';
  return 'on_its_way';
}

export const STAGE_WORD: Record<ParcelStage, MessageKey> = {
  unpaid: 'business.parcels.stage.unpaid',
  to_hand_in: 'business.parcels.stage.toHandIn',
  at_your_place: 'business.parcels.stage.atYourPlace',
  door_short: 'business.parcels.stage.doorShort',
  door_driver: 'business.parcels.stage.doorDriver',
  door_taken: 'business.parcels.stage.doorTaken',
  coming_to_you: 'business.parcels.stage.comingToYou',
  at_your_door: 'business.parcels.stage.atYourDoor',
  on_its_way: 'business.parcels.stage.onItsWay',
  to_collect: 'business.parcels.stage.toCollect',
  collected: 'business.parcels.stage.collected',
  called_off: 'business.parcels.stage.calledOff',
  problem: 'business.parcels.stage.problem',
};

export const STAGE_TONE: Record<ParcelStage, 'ok' | 'warn' | 'info' | 'quiet'> = {
  unpaid: 'warn',
  to_hand_in: 'info',
  at_your_place: 'info',
  door_short: 'warn',
  door_driver: 'info',
  door_taken: 'info',
  coming_to_you: 'info',
  at_your_door: 'ok',
  on_its_way: 'info',
  to_collect: 'info',
  collected: 'ok',
  called_off: 'quiet',
  problem: 'warn',
};

const DEALT_AFTER: Record<string, MessageKey> = {
  kept: 'business.parcels.step.after.kept',
  charity: 'business.parcels.step.after.charity',
  destroyed: 'business.parcels.step.after.destroyed',
  sold: 'business.parcels.step.after.sold',
};

/**
 * 2026-12-16 — a step said in full: a closed box dealt with under its country's rule says what was done ("Dealt with under the
 * country's rule (given to charity)"), never "Called off"; every other step is its word.
 */
export function stepSaid(step: { status: string; dealtWith?: string }, t: Translate): string {
  const after = dealtAfter(step);
  if (after) return t('business.parcels.step.dealtWith', { after: t(after) });
  return t(stepWord(step.status));
}

/** What was done with a closed box under its country's rule, in words — only for an ended parcel, and only a value the rule has. */
function dealtAfter(p: { status: string; dealtWith?: string }): MessageKey | undefined {
  return p.status === 'Voided' && p.dealtWith && Object.prototype.hasOwnProperty.call(DEALT_AFTER, p.dealtWith) ? DEALT_AFTER[p.dealtWith] : undefined;
}

/**
 * 2026-12-17 (q4 1) — THE ROW'S TAG, in the list and on the opened parcel: where it stands (STAGE_WORD), except a closed box dealt
 * with under its country's rule, which says what was done ("Dealt with: given to charity") from the same server field its steps
 * read (`dealtWith`), never "Called off". Its tone stays the quiet one of an ended parcel: the words carry it, not a colour.
 */
export function stageTag(p: Pick<BusinessParcel, 'status' | 'paid' | 'fromOwnPlace' | 'toOwnPlace' | 'dealtWith'>, t: Translate): { tone: 'ok' | 'warn' | 'info' | 'quiet'; words: string } {
  const stage = parcelStage(p);
  const after = dealtAfter(p);
  if (after) return { tone: STAGE_TONE[stage], words: t('business.parcels.stage.dealtWith', { after: t(after) }) };
  return { tone: STAGE_TONE[stage], words: t(STAGE_WORD[stage]) };
}

/** A step of a parcel's journey, in the sender's words. */
export function stepWord(status: string): MessageKey {
  switch (status) {
    case 'CREATED':
      return 'business.parcels.step.made';
    case 'At_PUDO':
      return 'business.parcels.step.handedIn';
    case 'On_Bus':
      return 'business.parcels.step.onTheRoad';
    case 'At_MDP':
      return 'business.parcels.step.atHub';
    case 'Ready_For_Pickup':
      return 'business.parcels.step.ready';
    case 'Unclaimed':
      return 'business.parcels.step.unclaimed';
    case 'Delivered':
      return 'business.parcels.step.collected';
    case 'Voided':
      return 'business.parcels.step.calledOff';
    case 'Returned':
      return 'business.parcels.step.comingBack';
    case 'Disputed':
      return 'business.parcels.step.problem';
    case 'Lost':
      return 'business.parcels.step.lost';
    default:
      return 'business.parcels.step.other';
  }
}

/** A sum of money as the list says it. */
export function money(amount: number | null | undefined, currency: string | undefined): string {
  if (amount == null) return '—';
  return `${amount.toLocaleString(readerLocale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${currency ? ` ${currency}` : ''}`;
}

/** A line of the book, by what it was. */
export function bookWord(type: string): MessageKey {
  switch (type) {
    case 'TOP_UP':
      return 'business.parcels.book.topUp';
    case 'TOP_UP_FEE':
      return 'business.parcels.book.topUpFee';
    case 'BILLING':
      return 'business.parcels.book.billing';
    case 'REBATE':
      return 'business.parcels.book.rebate';
    case 'CLAIM':
      return 'business.parcels.book.claim';
    default:
      return 'business.parcels.book.other';
  }
}
