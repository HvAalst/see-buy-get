import type { AbroadView } from './abroad';
import type { SenderReturnOffer } from './screens/ReturnOfferCard';
import type { ArrivalView, CrossingView, PassageView } from '../../shared/passages';
import type { NowWith } from '../../shared/nowWith';
import type { PackingView } from '../../shared/packageLines';
import type { ChargedBy } from '../../shared/sizePrice';
import type { WeekSpans } from '../../shared/shopWeek';

/**
 * Local view types for the Send app. All four surfaces this app touches are @Public
 * (S13): the network directory, the two quote endpoints and track-and-trace. Field names
 * mirror pudo.controller.ts (networkPoints), routing.service.ts (ShipmentQuote) and
 * parcel.service.ts (track).
 */

export type ParcelSize = 'S' | 'M' | 'L' | 'HEAVY';

export type ParcelStatus =
  | 'Created'
  | 'At_PUDO'
  | 'On_Bus'
  | 'At_MDP'
  | 'Ready_For_Pickup'
  // The free window has run out. STILL COLLECTABLE — this changes the terms, never the door.
  | 'Unclaimed'
  | 'Delivered'
  | 'Disputed'
  | 'Voided'
  // Uncollected and on its way back to whoever sent it (the return is a parcel of its own).
  | 'Returned'
  // Declared lost by SeeBuyGet's staff after a search; it can be found again and carry on.
  | 'Lost';

/** One row of the public network directory — the sanitized slice a sender may see. */
export interface NetworkPoint {
  did: string;
  shopName: string;
  /** 2026-12-09 — the name it was known by, within 90 days of a rename (P3): shown "formerly …" beside the name, and found by. */
  formerly?: string;
  zone: string;
  /** ISO-3166 alpha-2 — where an address typed to find the nearest shops is looked for. */
  country?: string;
  location?: { lat: number; lng: number };
  landmark?: string;
  /** Its own switch ("close for now"): what it is offered by. Not its hours — a sender at 21:00 picks tomorrow's drop-off shop. */
  openState: 'open' | 'closed';
  /** 2026-12-17 — its hours, only said: open now by the one rule (its switch, its planned days and its hours on its own clock agree). */
  openNow?: boolean;
  /** 2026-12-17 — where its switch is on but it is closed now: when it opens next, on its own clock (`today`, or the weekday). */
  opensAt?: { day: 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat'; at: string; today: boolean };
  /** False: no new parcel can name this shop. It still hands out what it holds, so it is on the map — and is not offered here. */
  takesNew?: boolean;
  pricePerParcel: number;
  /** The money its price is in: its company's. */
  currency?: string;
  // REP1 — the PII-free public reputation: the aggregate + a cold-start flag (a mean of one review is noise,
  // so below the backend's floor `isNew` is true and the UI shows "New" instead of a headline average).
  rating?: { count: number; average: number; isNew?: boolean } | null;
  freeSlots?: number;
  since?: string; // REP1 — "serving since" (the shop's onboarding date; a public trust signal, not PII)
  /** 2026-11-13 — what its tools let it take: its heaviest parcel; a scale whose weight sets the price; it prints labels. */
  maxParcelKg?: number;
  weighs?: boolean;
  printsLabels?: boolean;
  /** 2026-12-15 (E6) — the days it planned to be closed, still to come or going on: whole days, never why. */
  closures?: Array<{ from: string; to: string }>;
  /** 2026-12-17 — its whole week, Sunday first, each day its spans on its own clock; only where it set hours (shared/shopWeek.ts). */
  week?: WeekSpans;
  /** 2026-12-17 — the clock its hours are on (an IANA zone), where one can be said. */
  clock?: string;
}

export interface QuoteHop {
  type: 'pudo' | 'mdp';
  id: string;
  label: string;
}

export interface QuoteLegPrice {
  transport: number;
  base: number;
  /** The network's own price, NET of tax. Not what a person pays — see `gross`. */
  total: number;
  /** The tax on it. Zero wherever the selling sister has not been told to charge any, which is the
   *  default; a zero line is never rendered. */
  tax: number;
  /** What the sender actually hands over. `total + tax`, to the cent. */
  gross: number;
}

/**
 * 2026-12-18 — WHAT WAITING AT THE SHOP COSTS, said before it runs (the server's WaitingTerms): the days free, a day's rate after them and
 * its money, the most days counted (never more than the delivery cost), whether a parcel nobody collects is offered back to its sender,
 * and whether that sender then pays the days too. On a parcel: when its free time ends, or what waiting has cost so far, over how many
 * days. Absent wherever a day costs nothing — then nothing is said about cost.
 */
export interface WaitingTerms {
  freeDays: number;
  perDay: number;
  currency: string;
  maxDays: number;
  backToSender: boolean;
  senderPaysDays: boolean;
  freeUntil?: string;
  owed?: number;
  days?: number;
}

/**
 * 2026-12-26 — WHERE WE ONLY MATCH: the carriers with our permission that sell this very trip in their own name, each with its price, the
 * lowest first (GET /sbg/quote/carriers). `straight`: the sender may pay it straight, as well as in cash at the shop.
 */
export interface CarrierOffer {
  entityId: string;
  name: string;
  price: number;
  currency: string;
  straight: boolean;
}
export interface CarrierQuoteView {
  country: string;
  size: ParcelSize;
  near: boolean;
  carriers: CarrierOffer[];
}

export interface QuoteView {
  /** 2026-12-18 — what waiting at the shop it goes to costs. */
  waiting?: WaitingTerms;
  /** The money the price is in: the selling company's. */
  currency?: string;
  /** 2026-11-23 — to another EU country on its road route (step 3b): no customs, and the sender's word on what it holds. */
  withinUnion?: { union: 'EU'; fromCountry: string; toCountry: string };
  hops: QuoteHop[];
  /** Whether the transport was priced on the box the sender MEASURED or on the tier it was declared as.
   *  Absent from a quote taken before this existed, which reads as the tier — the honest answer for it. */
  factorBasis?: 'measured' | 'band';
  /** Measured: whether its size or its weight set the price, and what it counts as in kg (2026-10-27). */
  chargedBy?: ChargedBy;
  nodes: Array<{ type: string; id: string; label: string; fee: number }>;
  legs: Array<{ from: string; to: string; km: number }>;
  totalKm: number;
  nodeFees: number;
  size: ParcelSize;
  /**
   * The per-km rates the road was priced from (2026-10-25): only vehicles that can carry this parcel, in the quote's
   * money. `from` says whose — the carriers near the asker, every carrier that can, or (none can yet) the country's
   * own road rate — `carriers` how many, and `nearWanted` that "near me" was asked and nobody near can carry it yet.
   * Absent `from` on a quote from before this, which reads as nothing to say.
   */
  perKm: { min: number; max: number; from?: 'near' | 'carriers' | 'company'; carriers?: number; nearWanted?: true };
  /** 2026-11-08 — priced from the country's price card: its two zones and their band, whoever carries it (zone pricing). */
  zone?: { version: number; fromName: string; toName: string; bandName: string };
  platformFeePct: number;
  /** The tax the selling sister charges, and the authority it collects under. The one part of a price
   *  breakdown that is nobody's secret — unlike the platform's three rate layers, which never leave the
   *  server at all. `ratePct` is 0 wherever no sister has been told to charge. */
  tax?: { ratePct: number; label: string; registration?: string };
  /** What the selling sister covers if it breaks this, and what it charges to cover more. Public for a
   *  reason: nobody can decide whether to declare a value without knowing what is already covered. */
  insurance?: { premiumPct: number; freeLimit: number };
  /** Any carrier takes it — priced at the top of the per-km market. */
  flexible: QuoteLegPrice;
  /** Waits for the cheapest carrier — priced at the bottom of the market. */
  locked: QuoteLegPrice;
}

export interface TrackStep {
  status: string;
  at: string;
  note?: string;
}

/**
 * FP6 — a LOAD behind a tracking key. Every consignment note has carried this link as a QR since FP2; until
 * now the page answered "no parcel" to it. The key names one thing: a freight answers with kind 'freight',
 * a parcel with none (the shape below, unchanged).
 */
export interface FreightTrackView extends PackingView {
  kind: 'freight';
  ref: string;
  status: 'scheduled' | 'available' | 'ordered' | 'claimed' | 'in_transit' | 'delivered' | 'refused' | 'cancelled';
  description: string;
  weightKg: number;
  pickupLabel: string;
  destLabel: string;
  destLocation?: { lat: number; lng: number };
  scheduledPickupAt?: string;
  carrier?: { name: string; driverName?: string; plate?: string; vehicleClass?: string };
  steps: TrackStep[];
  attempts?: Array<{ outcome: 'absent' | 'refused' | 'unreachable'; at: string }>;
  receiverName?: string;
  cancelled?: { at: string; by: 'sender' | 'network' | 'carrier' };
  /** Refused at the door (the user, 2026-10-27): when, and once decided, the load the goods went on — or that they were given up. */
  refused?: { at: string; choice?: 'back' | 'elsewhere' | 'give_up'; returnCode?: string; part?: { packages: number; of: number } };
  /** One load of an order its carrier brings in several — and all of them, each with where it has got to. */
  partOf?: { rootCode: string; no: number; of: number; orderKg: number };
  loads?: Array<{ no: number; code: string; weightKg: number; status: FreightTrackView['status'] }>;
  /** This load was put back together with the rest of its order: it is not coming on its own. */
  rejoined?: boolean;
  /** The day it was ordered for, while it is still to come — and, once it is on the road, about when its carrier's plan has it at the door. */
  expectedOn?: string;
  expectedAbout?: string;
  /** It is late on its carrier's own clock: the day it was expected has gone, or the hour above has passed. */
  late?: 'hour' | 'day';
  /** `run` — space booked on a carrier's scheduled run, which leaves at `scheduledPickupAt`. Absent: a load off the board. */
  on?: 'board' | 'run';
  /** Round 14 — what its driver said on the road: at a border post, cleared it, at a hub. Never who, never where the phone was. */
  /** Held on the way by an authority, as its driver said: since when — never by whom. */
  heldOnTheWay?: { since: string };
  passages?: PassageView[];
  /** Round 14 — across a border, on the road: where it has got to, the allowance and on what, when it is expected. */
  crossing?: CrossingView;
  /** Round 26 — in one country, on the road: when it is expected, and at what pace. Absent where the carrier's plan says the hour. */
  arrival?: ArrivalView;
  /** Round 15 — the seal numbers, to look at the door; and whether each is still on. */
  seals?: Array<{ number: string; state: 'on' | 'replaced' | 'broken' }>;
}

export type AnyTrackView = TrackView | FreightTrackView;

export function isFreightTrack(v: AnyTrackView): v is FreightTrackView {
  return (v as FreightTrackView).kind === 'freight';
}

/** 2026-12-13 — a stop on a parcel's way, as the server says it (parcel-way.ts). A store's own dispatch comes with no name. */
export interface WayStop {
  label: string;
  kind: 'shop' | 'hub' | 'dock';
  state: 'passed' | 'here' | 'next' | 'later';
  /** A hub's town, said with its name (the owner, 2026-12-13: "Hubs by name and town"). */
  town?: string;
}

/** 2026-12-13 — a parcel's way, stop by stop: kept when it was taken in, or before that the route as planned now. */
export interface PublicWay {
  stops: WayStop[];
  kept: boolean;
  /** On the road now, to the stop marked next. */
  moving: boolean;
  /** Sent another way on purpose: where it is going now. */
  headingTo?: string;
}

/** 2026-12-16 — what was done with a closed box at its end, under its country's rule (the server's ParcelScan dealtWith). */
export type DealtWith = 'kept' | 'charity' | 'destroyed' | 'sold';

/** 2026-12-17 — why a parcel's bag stayed aboard its vehicle when the driver's shift ended (E13; the server's LeftAboardWhy). */
export type LeftAboardWhy = 'several_days' | 'breakdown' | 'closed' | 'other' | 'staff' | 'system';

export interface TrackView {
  kind?: 'parcel';
  /** 2026-12-18 — what waiting at its shop costs. */
  waiting?: WaitingTerms;
  /** 2026-12-13 — its way, stop by stop. */
  way?: PublicWay;
  ref: string;
  status: ParcelStatus;
  size: ParcelSize;
  destination: string;
  destZone: string;
  steps: TrackStep[];
  binSlot?: string;
  /** The collect card (rev 5): where the shop is, in words and as a pin. */
  destinationLandmark?: string;
  destinationLocation?: { lat: number; lng: number };
  /** Present while it is running late: past the time it was promised to be ready, and still on its way. */
  runningLate?: RunningLate;
  /** 2026-11-05 — the store it came from, with its id for the store's public record. A peer send has none. */
  store?: { vendorId: string; name: string };
  /** 2026-11-05 — handed in and collected at the one shop: no bus, no hub. */
  sameShop?: boolean;
  /** 2026-12-26 — where we only match: the carrier that sold this trip in its own name and answers for the parcel. */
  carriedBy?: string;
  /** 2026-12-16 — a closed box dealt with under its country's rule: what was done, said in place of "Cancelled". */
  dealtWith?: DealtWith;
  /** 2026-12-17 (round 5) — kept aboard its vehicle when the driver's shift ended, and still there: why and since when (never the driver's words). */
  leftAboard?: { why: LeftAboardWhy; at: string };
}

/** A parcel running late — the server's one rule, behind the notice, this page and the list alike. */
export interface RunningLate {
  promisedAt: string;
  lateHours: number;
  /** Where it is: still at the shop it was handed in at, on the road, or at a sorting hub. */
  where: 'shop' | 'road' | 'hub';
}

/* ------------------------------------------------- booking (PG3) -- */

/** The derived tier + cargo class for typed dims + weight (POST /size/classify, @Public). */
export interface ClassifyView {
  size: ParcelSize;
  cargoClass: string;
  /** True = too big for the parcel network — a person's send is refused (dedicated freight is vendor-only for now). */
  dedicated: boolean;
}

/** The locked price a mint returns — what the sender pays in cash at the drop-off shop. */
export interface MintPrice {
  routeMode: 'locked' | 'flexible';
  /** The money every figure here is in: the parcel's. */
  currency?: string;
  /** The GROSS — the cash handed over at the drop-off shop, tax included. */
  total: number;
  transport?: number;
  nodeFees?: number;
  platformFee?: number;
  km?: number;
  ceiling?: number;
  /** The tax inside `total`, and what the authority calls it. Absent or zero where none was charged. */
  tax?: number;
  taxLabel?: string;
}

/** POST /identity/parcels — the sender's authenticated twin + their drop-off credential + the locked price. */
export interface MintResult {
  parcel: ConsumerParcelView;
  /** 2026-11-20 — the code to show at the shop, not a label: the shop prints the label once it is paid there (P4-e). */
  code: { parcelId: string; qrPayload: string; svg: string };
  price: MintPrice;
  journey?: { hops: string[]; mdpRouted: boolean; pickupReadyAt: string };
}

/* ------------------------------------------------- identity (S20/S21) -- */

/** The person-facing roles a consumer may hold (mirrors backend PersonRole / lib/sbg). */
export type PersonRole = 'consumer' | 'driver' | 'agent' | 'mdp' | 'fleet_manager' | 'vendor';

export interface RoleLinkView {
  role: PersonRole;
  entityDid: string;
  status: 'active' | 'pending' | 'suspended';
}

/** The bearer an enroll/login returns (shape of the backend AccessToken). */
export interface AccessTokenView {
  access_token: string;
  token_type?: string;
  expires_in?: number;
}

/** The signed-in person + roles (GET /identity/me, and the enroll/login envelope minus the token). */
export interface PersonView {
  personId: string;
  roles: RoleLinkView[];
  hasPin: boolean;
  createdAt: string;
  /** Self profile (S29) — the person's own display name (revealed from the vault) + avatar mediaId.
   *  Self-view only: these are never present on any counterparty projection. */
  displayName?: string;
  avatarMediaId?: string;
  /** When the PIN was last changed. */
  pinChangedAt?: string;
}

/** enroll/login response = a PersonView + isNew + the actor token to seed. */
export interface AuthResult extends PersonView {
  isNew?: boolean;
  token: AccessTokenView;
}

/** The role-switch response — a NEW actor token for the target role, bound to its entity. */
export interface SwitchResult {
  role: PersonRole;
  entityDid: string;
  token: AccessTokenView;
}

/** One authenticated parcel twin the consumer is a party to (PII-free; mirrors backend ConsumerParcelView). */
/** 2026-11-06 — what dropping a booked parcel off at another shop would do: the new cash price beside the old — or why not. */
export interface MoveView {
  parcelId: string;
  from: { did: string; shopName: string };
  to: { did: string; shopName: string };
  was: number;
  now: number;
  difference: number;
  currency?: string;
  pays: 'balance' | 'counter';
  canMove: boolean;
  why?: string;
}

/** 2026-11-21 — a booking paid online when booked (the payments plan, 5a): whether it can be, and the latest payment. */
export interface BookingPayView {
  offered: boolean;
  why?: 'not_booking' | 'paid' | 'handed_in' | 'not_here' | 'not_eur' | 'no_account';
  amount?: number;
  currency?: string;
  testmode?: boolean;
  status?: 'open' | 'pending' | 'authorized' | 'paid' | 'canceled' | 'expired' | 'failed';
  checkoutUrl?: string;
  paidAt?: string;
}

/** 2026-12-22 — what a sender paid for a parcel: how much (the tax inside it), how, and when (mirrors backend ConsumerPaid). */
export interface ConsumerPaid {
  amount: number;
  currency: string;
  way: 'online' | 'phone' | 'counter' | 'carrier';
  at: string;
  tax?: number;
  taxLabel?: string;
  taxPct?: number;
  test?: boolean;
}

/** 2026-12-22 — paid online, then called off: the money on its way back (asked) or to be asked again (waiting). */
export interface ConsumerRefund { state: 'asked' | 'waiting'; amount: number; currency: string; at: string }

/** 2026-12-22 — one payment in the Send app's list, and its receipt (mirrors backend ConsumerPaymentRow). */
export interface PaymentRow extends ConsumerPaid {
  parcelId: string;
  trackingKey?: string;
  status: ParcelStatus;
  from?: string;
  to?: string;
  seller?: { name: string; address?: string; taxNumber?: string; country?: string };
  refund?: ConsumerRefund;
}

export interface ConsumerParcelView {
  /** 2026-12-22 — to its sender, on every parcel: what they paid, how and when. Absent: nothing paid by them. */
  paid?: ConsumerPaid;
  /** 2026-12-22 — paid online, then called off before it was handed in: the money going back. */
  refund?: ConsumerRefund;
  /** 2026-12-18 — what waiting at its shop costs, to its sender and its receiver alike. */
  waiting?: WaitingTerms;
  /** 2026-12-13 — its way, stop by stop, as on its tracking page. */
  way?: PublicWay;
  /** 2026-11-21 — to its sender: paid online when booked (5a), and its label to print at home, until it is handed in. */
  paidOnline?: { at: string; amount: number; currency: string; test: boolean };
  label?: string;
  /** 2026-11-13 — to the sender: a weight a hub found, unlike what they said, and their side (site tools, T2). */
  weightFound?: import('../../shared/WeightFoundCard').WeightFound;
  parcelId: string;
  did?: string; // DT — the shipment's stable GLOS identity (the digital twin)
  relation: 'sent' | 'received';
  /** 2026-12-29 — to its sender: it is at the shop and its receiver could not be told in the app. Where it is, to pass on. */
  tellReceiver?: { shop: string; address?: string };
  direction: 'inbound' | 'outbound';
  status: ParcelStatus;
  originZone: string;
  destZone: string;
  size: ParcelSize;
  fragile?: boolean;
  items?: Array<{ name: string; qty: number }>;
  trackingKey?: string;
  vendorOrder: boolean;
  /** 2026-12-30 — sold in a chat: what its buyer pays its seller at the counter, and where that stands (screens/SaleLine.tsx). */
  sale?: { total: number; currency: string; lookFirst: boolean; paid: boolean; waiting?: boolean; unwanted?: boolean };
  /** 2026-11-05 — handed in and collected at the one shop: no bus, no hub. */
  sameShop?: boolean;
  /** 2026-12-26 — where we only match: the carrier that sold this trip in its own name and answers for the parcel. */
  carriedBy?: string;
  /** 2026-11-06 — to its sender, while not dropped off yet: the shop it is booked at and the cash the counter takes. */
  dropOff?: { did: string; shopName: string; price: number; currency?: string; /** 2026-12-26 — booked with a carrier: whether it takes new parcels now, and may be paid straight. */ carrier?: { name: string; sells: boolean; straight: boolean } };
  /** 2026-11-05 — a store's order, to its receiver: the store, and whether this order was rated already. */
  store?: { vendorId: string; name: string; rated: boolean };
  createdAt: string;
  updatedAt: string;
  timeline: Array<{ at: string; status: ParcelStatus | 'CREATED'; note?: string; dealtWith?: DealtWith }>;
  /** 2026-12-16 — a closed box dealt with under its country's rule: what was done, said in place of "Cancelled". */
  dealtWith?: DealtWith;
  /** 2026-12-17 — on its vehicle still, kept aboard when the driver's shift ended (E13): why and when. Never the driver's own words. */
  leftAboard?: { why: LeftAboardWhy; at: string };
  /** Present while it is running late (see RunningLate). */
  runningLate?: RunningLate;
  /** The in-app collection token (S22) — only on the single-parcel detail, for the receiver, when ready. */
  collectToken?: { code: string; qrPayload: string };
  /** There is a code and it is not shown until then: the account was moved to a new number without its PIN. */
  codeHeldUntil?: string;
  /** Closed by too many wrong codes at the counter: in place of `collectToken`, until a new one is taken. */
  codeClosed?: boolean;
  /** It was sent to a number this account has moved off. The sender does not know the new one. */
  sentToOldNumber?: boolean;
  /** S23: the receiver's own photos + reason (present only on their own — received — view). */
  podPhotoRef?: string;
  disputePhotoRef?: string;
  disputeReason?: string;
  /**
   * How a reported problem ENDED — on the receiver's view and the sender's: the decision, the network's own
   * reason, and when something was awarded, how much and to whom. Absent while it is open, or there was none.
   */
  disputeOutcome?: DisputeOutcome;
  /** The damage claim report made when a problem was reported. The receiver's only: it holds what they wrote and photographed. */
  damageReport?: { number: string };
  /** Declared lost by staff after a search, in their words — and, once it turned up, found again. */
  lost?: { declaredAt: string; reason: string; foundAt?: string; foundNote?: string };
  /** The closed-window facts — RECEIVER ONLY. A sender owns the shipment, not the goods, so whether the
   *  person at the other end has come and what that is costing them is not the sender's business. */
  unclaimedAt?: string;
  holdingOwed?: number;
  /** The money `holdingOwed` is in — the same the counter asks for it in. */
  holdingCurrency?: string;
  extensionsUsed?: number;
  receiverResponse?: { choice: 'coming' | 'proxy' | 'relinquish' | 'not-mine'; at: string; note?: string };
  /** 2026-11-06 — its pickup shop closed: the shops the driver with it can take it to, to choose from; and where it went. */
  shopChoice?: { closed: string; picks: Array<{ did: string; name: string; formerly?: string; km: number }>; inBag: boolean; chosen?: string; settled?: { did: string; name: string } };
  collectProxy?: { name: string; code?: string };
  relinquishedAt?: string;
  /** 2026-12-14 — nobody answered before its holding stopped: SeeBuyGet staff decide now; it is still theirs until they do. */
  noAnswerAt?: string;
  /**
   * Withdrawn at a hub (the user, 2026-10-27: "Back to its shop, sender pays"): on the parcel taking the goods back to their
   * sender, the one it takes back and what they pay in cash at the counter as they collect it; on the one withdrawn, the
   * parcel taking it back.
   */
  returnOf?: string;
  returnParcelId?: string;
  /** The receiver's side of one turned round: it went back to its sender, and will not come. */
  wentBack?: boolean;
  /** Their goods coming to their own door, paid first by mobile money (2026-10-27): where that stands. */
  door?: DoorView;
  /** 2026-11-15 — who has it now, by name (plan R1). */
  nowWith?: NowWith;
  /** 2026-12-18 — of it, the days its first parcel waited before its sender took it back, and how many. */
  payAtCollection?: { amount: number; currency: string; holding?: number; holdingDays?: number };
  /** 2026-12-18 (L20) — nobody collected it: the offer to bring it back to the person who sent it, where there is one. */
  returnOffer?: SenderReturnOffer;
  /** 2026-11-19 — a parcel abroad: where it stands at customs, what is paid and to whom (parcels across a border, step 3). */
  abroad?: AbroadView;
}

/** S32d — a diverted dedicated-freight job the buyer is a party to (the freight analogue of a parcel twin).
 *  Shown in a "Dedicated freight" section of "my parcels" so an order too big for the network stays visible. */
export interface FreightShipmentView {
  freightId: string;
  code: string; // human FRT-NNN reference
  status: 'available' | 'claimed' | 'in_transit' | 'delivered' | 'cancelled';
  cargoClass: string;
  destLabel: string;
  weightKg: number;
  trackingKey?: string;
  externalOrderId?: string;
  equipmentGaps: Array<'origin' | 'dest'>;
  createdAt: string;
  timeline: Array<{ status: string; at: string }>;
  /** 2026-11-15 — to its receiver: the code to give the driver, and who has it now (plan R1, R2). */
  deliveryCode?: string;
  nowWith?: NowWith;
}

export interface MyParcels {
  sent: ConsumerParcelView[];
  received: ConsumerParcelView[];
  freights: FreightShipmentView[];
}

/* ------------------------------------------------- invites (S24) -- */

export interface InviteView {
  inviteId: string;
  token: string;
  channels?: string[];
  joined: number; // distinct people who joined through this link
  createdAt: string;
}

export interface InviteSummary {
  invites: InviteView[]; // the person's one reusable link (or empty)
  joined: number; // total joins it drove
}

/** How a dispute ended, as the two people on the parcel read it. */
export interface DisputeOutcome {
  /** Where it was raised: from the receiver's own app, or by the shop at its counter. */
  origin: 'buyer' | 'counter';
  /** `report_only`: nobody of ours decided anything — the problem was recorded and a damage claim report was made. */
  decision: 'upheld' | 'partly_upheld' | 'rejected' | 'report_only';
  note: string;
  decidedAt: string;
  award?: number;
  currency?: string;
  /** Who the award goes to: the store that sold the shipment, or the sender who paid for it at a counter. */
  paidTo?: 'store' | 'sender';
}

/**
 * An address or a place, found (GET /v1/sbg/geocode). A house is `exact`; a street, a suburb or a town is `approx`, its
 * middle. What nothing finds is an error (NOT_FOUND), never a stand-in point.
 */
/** A load to their own door, paid first by mobile money (2026-10-27: "Mobile money first"), as the server says it stands. */
export interface DoorView {
  state: 'awaiting' | 'posted' | 'taken' | 'delivered' | 'lapsed' | 'to_shop' | 'reversed';
  label: string;
  maxSpend: number;
  currency: string;
  phoneMasked: string;
  until?: string;
  instructions?: string;
  pushed?: boolean;
  reference?: string;
  paid?: number;
  loadCode?: string;
  billed?: number;
  owedBack?: number;
  canSendToShop?: boolean;
  /** No driver yet and no raise being paid: the most may be raised by a second payment (2026-10-27). */
  canRaise?: boolean;
  /** Their latest raise of the most: being paid (by when, what M-Pesa asked), paid, not paid in time, or taken back. */
  raise?: { to: number; amount: number; state: 'awaiting' | 'paid' | 'lapsed' | 'reversed'; until?: string; instructions?: string; pushed?: boolean; reference?: string; why?: string };
  shopName?: string;
  shopParcelId?: string;
  /** 2026-11-15 — delivered: its load, the driver's pay held until, whether a problem can still be reported, what was decided. */
  freightId?: string;
  heldUntil?: string;
  canReport?: boolean;
  reported?: boolean;
  holdWords?: string;
}

/** What bringing it to their door would be: the most to allow suggested — or why not. */
export interface DoorPreview {
  outcome: 'door' | 'no';
  suggestedMax?: number;
  currency?: string;
  atHub?: string;
  maxKm?: number;
  why?: string;
}

export interface PlaceFound {
  location: { lat: number; lng: number };
  confidence: 'exact' | 'approx' | 'fallback';
  matched?: string;
}
