/**
 * Local view types for the agent app.
 *
 * The generated schema leaves most sbg responses untyped (`Record<string, never>`) and
 * erases the enum fields on the rest, so — exactly as in the driver app — the boundary is
 * declared here once and `narrow()` in api.ts is the single sanctioned place the casts
 * happen. Field names mirror backend/src/modules/pudo/pudo.types.ts.
 */

import type { GiveBackReason } from '../../shared/giveBack';
import type { UnitHold } from '../../shared/tamper';
import type { RunCancelReason } from '../../shared/runCancel';

export type AgentStatus = 'DRAFT' | 'KYC_PENDING' | 'APPROVED_UNFUNDED' | 'ACTIVE' | 'LOCKED';
export type OpenState = 'open' | 'closed';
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

/** One bag's worth of work: the waiting parcels that share a NEXT HOP, and the open bag for it if any. */
export interface BagGroup {
  key: string; // the next hop — an MDP id, or a zone where the route runs direct
  label: string;
  via: 'direct' | 'hub';
  parcelIds: string[];
  openBagCode?: string;
}

/** How much floor room the shop has for outbound bags, and how much of it is taken right now. */
export interface BagStaging {
  capacity: number;
  used: number;
  free: number;
  /** 2026-11-06 — closed bags waiting for a driver, and the corner the shop said it keeps them in (0: none said). */
  closed?: { waiting: number; corner: number };
}

/** A bag already open on the shop's floor. */
export interface OpenBag {
  code: string;
  /** 2026-12-04 — the stop it goes to next, so a closed one opens on its tag. */
  destinationNodeId?: string;
  destinationLabel?: string;
  /** What is actually in it — a bag is filled across a working day, so re-opening one must restore it. */
  parcelIds: string[];
  parcels: number;
  fillPct: number;
  status: string;
  /** 2026-11-02 — closed, and held here for room at the hub it goes to: that hub's name. It goes on by itself. */
  waitsFor?: string;
  /** 2026-12-04 — closed, and five wrong check codes closed typing its number: a scan of its QR code opens it again. */
  typingClosed?: boolean;
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export interface DayHours {
  open: string; // "HH:MM"
  close: string; // "HH:MM" — at or before `open`: after midnight, on the day it opened (2026-12-17)
  /** 2026-12-17 — the periods after a break, in order (up to three a day in all: shared/shopHours.ts MOST_PERIODS). */
  more?: Array<{ open: string; close: string }>;
}
/** Weekly opening schedule. A missing/null day means closed that day. */
export type WeeklyHours = Partial<Record<Weekday, DayHours | null>>;

export interface AgentView {
  agentId: string;
  did: string;
  shopName: string;
  /** 2026-12-09 — the name it was known by, within 90 days of a rename (P3): customers see it beside the name, and find it by it. */
  formerly?: string;
  /** 2026-12-09 — from when it may take a new name again (once every 30 days); absent: now. */
  renameFrom?: string;
  /** 2026-12-09 — the name SeeBuyGet staff refused, and why: its next new name does not wait 30 days. */
  nameRefused?: { name: string; reason: string; at: string };
  zone: string;
  /** 2026-11-08 — the zone its pin lies in, on its country's map in force; absent where the country keeps none yet. */
  priceZone?: { code: string; name: string; group: string; groupName: string; version: number };
  /** 2026-11-09 — the hub whose counter this shop is ("Sort and hand out"): its parcels cross to the hub's floor by hand. */
  hubCounterOf?: string;
  /** 2026-11-09 — the GS1 location number SeeBuyGet gave this collection point, under its own prefix; absent until given. */
  gln?: string;
  /** The country the shop stands in (absent on a record written before sites had one — the home country). */
  country?: string;
  location?: { lat: number; lng: number };
  landmark?: string;
  openState: OpenState;
  /**
   * 2026-12-17 — whether its hours on its own clock say open now (absent where they cannot say). The public pages show it open only
   * where this and its switch agree; the home screen says it in one line when they do not (openHoursLine).
   */
  hoursSayOpen?: boolean;
  /**
   * 2026-12-24 — what it may say about today's closing time, and what it said (shared/OpenLonger.tsx): absent where nothing can
   * move — closed today or for now, its country turned this off, or every later time has passed.
   */
  longer?: { day: string; usual: string; until?: string; choices: Array<{ minutes: number; until: string }> };
  /** 2026-12-17 — the shop's own clock (an IANA zone, as the server reads its days on it): its closure days and year are read on it here. */
  clock?: string;
  pricePerParcel: number;
  status: AgentStatus;
  /** Why staff did not accept the papers last sent — shown to the shop, which sends them again. Gone once they are sent. */
  kycRejection?: { reason: string; at: string };
  openingHours?: WeeklyHours;
  shopfrontMediaId?: string; // the shop-front photo (owner-gated media)
  /** Floor room for outbound bags. Absent until the shop says — the plan's `staging.capacity` is the answer. */
  bagBays?: number;
  /** 2026-11-06 — closed bags it can keep waiting for a driver, in a corner. Absent until the shop says: none. */
  closedBagRoom?: number;
  /** Merged in by the controller alongside the record. NULL where we hold no money for this shop at all —
   *  a different fact from an empty float, and never to be shown as 0.00. */
  balance: number | null;
  /**
   * 2026-12-14 — its credit line, in the same money as the balance: the most it may scan on credit and what of it is left now.
   * NULL where the balance is; absent from a server that predates it. The owner's to read, as the balance is.
   */
  credit?: { limit: number; left: number } | null;
  /** The money the shop's float and its price per parcel are in: its company's. Merged in by the controller. */
  currency?: string;
  /** What one parcel costs this shop's float, in that money. */
  parcelPrice?: number;
  rating?: { count: number; average: number; isNew?: boolean } | null;
  /** Round 40 — the date its trading licence runs to, as staff recorded it. */
  licence?: { expiresAt: string; copyRef?: string };
  /** Round 40 — where that licence stands now. Merged in by the controller; absent from a server that predates it. */
  licenceStanding?: LicenceStanding;
  /** A renewed licence the shop sent, waiting for staff. */
  licenceRenewal?: { copyRef: string; expiresAt: string; sentAt: string };
  /** Why the last licence it sent was not accepted. */
  licenceRenewalRefusal?: { reason: string; at: string };
  /** 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3): since when and why — never by whom. No new parcel is taken in. */
  stoppedByStaff?: { reason: string; at: string };
  /**
   * 2026-12-09 (w2-shop) — who placed the shop: its own pin, or its address (a shop staff put on the network, until it drops its
   * own). Merged in by the server; absent from a server that predates it.
   */
  locatedBy?: 'pin' | 'address';
  /** 2026-12-20 — the town or city the shop said it is in (the figures count it there). */
  city?: string;
  /** 2026-12-20 — the town or city its pin is in, offered to confirm while it has said none. */
  cityFound?: string;
  /** 2026-12-09 (w6-hub round 2) — the address it typed: changed from Shop settings, placed again by the server's address search. */
  physicalAddress?: string;
  /** 2026-12-09 (w2-shop) — what it has still to set itself, in the order the home screen lists them (shop-set-up.ts on the server). */
  setUpLeft?: Array<'pin' | 'hours' | 'shelf'>;
  /**
   * The least its hours and its shelf are held to: 2026-12-15 (E6) — open at least `days` days a week, at least `dayHours` hours on each,
   * and `slots` shelf slots. A server that predates it said `hours` (an average over the days it opened).
   */
  setUpLeast?: { days?: number; dayHours?: number; hours?: number; slots: number };
  /** 2026-12-15 (E6) — the closures it planned: still to come, going on, and those over or called off within 90 days. */
  closures?: ShopClosureView[];
  /** 2026-12-16 (E11) — the closed days of closures the server already forgot, by calendar year: still counted for that year. */
  closureDaysTaken?: Record<string, number>;
}

/** 2026-12-15 (E6) — a closure the shop planned: whole days (its first and last, YYYY-MM-DD), and why, in its own words. */
export interface ShopClosureView {
  closureId: string;
  from: string;
  to: string;
  reason?: string;
  plannedAt: string;
  /** Planned fewer than 14 days before its first day: taken all the same, and SeeBuyGet staff told. */
  shortNotice?: boolean;
  changedAt?: string;
  /** Called off before it started: it closed nothing. */
  cancelledAt?: string;
  /** Called off during it: the shop opened again then. */
  endedAt?: string;
}

/**
 * Round 40 — WHERE THE SHOP'S TRADING LICENCE STANDS (shop-licence.ts on the server): in date, running out within thirty
 * days, lapsed and in its fourteen days' grace, or stopped — no new parcel starts here until the renewed one is recorded.
 */
export interface LicenceStanding {
  state: 'none' | 'ok' | 'due' | 'grace' | 'stopped';
  expiresAt?: string;
  daysLeft?: number;
  /** The first day no new parcel can start here. */
  stopsOn?: string;
  graceDaysLeft?: number;
  renewalSent: boolean;
}

/** One pickup-shelf slot: a colour column + numbered row (e.g. "Green-3"). A normal slot holds one parcel; a
 *  consolidation ("bundle") slot pools multiple small ones. */
export interface ShelfSlotView {
  label: string;
  color: string;
  row: number;
  col: number;
  occupiedBy?: string; // a normal slot's single parcel
  consolidation?: boolean; // a bundle slot
  items?: string[]; // a bundle slot's pooled parcels
  maxItems?: number; // a bundle slot's capacity
}

/** GET /agents/{did}/shelf — the whole slot grid + capacity + the live free-slot count. */
export interface ShelfGrid {
  grid: ShelfSlotView[];
  capacity: number;
  /** Free slots, less the places held for bookings (2026-11-05). */
  available: number;
  /** 2026-11-05 — PRE-DROP-OFF: places held for parcels booked to be handed in here. */
  held?: number;
  /** The bookings this counter is expecting, oldest first. */
  expected?: ExpectedDropOff[];
}

/** 2026-11-05 — a parcel booked to be handed in at this counter, holding a place on its shelf until heldUntil. */
export interface ExpectedDropOff {
  parcelId: string;
  from: 'store' | 'sender';
  /** The store's name; a sender is never named to the counter before they come. */
  name?: string;
  size: string;
  heldUntil: string;
  state: 'held' | 'lapsed';
  sameShop?: boolean;
  /** Where it goes next from here: the hub, or the shop it is collected at. */
  nextStop?: string;
  /** The driver who took on the parcels for that stop ahead (pre-drop-off, the driver side). */
  takenBy?: string;
}

/** GET /agents/{did}/can-transact — the 'no money, no scan' gate as readable state. */
export interface GateView {
  ok: boolean;
  canTransact?: boolean;
  /** 2026-12-27 — open for a parcel paid by phone or QR code here, whatever the balance is: only where that works. */
  paidOk?: boolean;
  code?: 'WALLET_INSUFFICIENT' | 'AGENT_LOCKED' | 'ID_HELD' | 'LICENCE_LAPSED' | 'COUNTRY_NOT_OPEN' | 'SHOP_STOPPED' | string;
  balance: number;
  shortfall?: number;
  /** The money the balance and the shortfall are in. */
  currency?: string;
  /**
   * 2026-12-09 (S12) — stopped (SHOP_STOPPED): the sentence a walk-up is refused with at this counter, in the reader's language —
   * one message in both places. `stoppedHub`: a hub's counter, stopped with its hub — the hub's name.
   */
  stopSaid?: string;
  stoppedHub?: string;
}

export type { OwnReceipt } from '../../lib/sbg/personas/receipts';

/**
 * A top-up the shop has asked for and is waiting on.
 *
 * It is a REQUEST, not a movement: `reference` is what the shopkeeper quotes when they pay, and the float
 * only changes when the payment provider confirms the payment. See `foundation/funding` on the server.
 */
export interface FundingView {
  fundingId: string;
  amount: number;
  currency: string;
  status: 'awaiting' | 'confirmed' | 'failed' | 'expired' | 'reversed';
  /** What the payer quotes. Short and unambiguous on purpose — it is read off one screen, typed into another. */
  reference: string;
  /** The provider's own words about how to pay. Shown verbatim so this screen cannot drift from the rail. */
  instructions: string;
  /** 2026-12-22 — the page to pay on, where the rail gives one (Mollie's iDEAL checkout): opened at once, and again from "Pay now". */
  link?: string;
  /**
   * WHETHER A PROMPT WENT TO A PHONE, or whether this payer pays the long way round.
   *
   * The two faces of the waiting screen turn on it. True and the shopkeeper is watching a handset for an
   * M-Pesa PIN request; false and they are reading a reference off this screen to type at a kiosk. A
   * screen that guessed wrong would leave somebody staring at a phone that is never going to ring.
   */
  pushed?: boolean;
  /** The provider's handle for that prompt — quoted to support when no prompt ever came. */
  railRef?: string;
  /** Why it will not be paid, in the provider's own words ("Request cancelled by user"). */
  failureReason?: string;
  /**
   * A payment against this request, being checked with M-Pesa before it is credited (2026-11-01) — said so a shop that
   * has paid is not told "waiting for your payment".
   */
  checking?: { amount: number; currency: string; providerRef: string; since: string };
  openedAt: string;
  confirmedAmount?: number;
  confirmedAt?: string;
}

export interface CorridorRow {
  corridorId: string;
  name: string;
  originZone: string;
  destZone: string;
  status: string;
}

export interface ParcelView {
  parcelId: string;
  size: ParcelSize;
  status: ParcelStatus;
  destZone: string;
  destAgentDid?: string;
  /** The shop it was taken in at (a store order's lookup carries it). */
  originAgentDid?: string;
  /** 2026-11-05 — taken in and collected at this one shop: handed over with a photo as well as the code. */
  sameShop?: boolean;
  senderMobile?: string;
  receiverMobile?: string;
  binSlot?: string;
  toteId?: string;
  items?: Array<{ name: string; qty: number }>;
  collectionCode?: string;
  /** ISO time the parcel was accepted — drives the 5-minute void window countdown. */
  acceptedAt?: string;
  /** ISO time it reached this shop's shelf and became collectable. */
  readyAt?: string;
  /**
   * Waiting to be collected for longer than it should be.
   *
   * DERIVED ON THE SERVER, where the threshold lives — a shopkeeper's screen and an operator's flag
   * disagreeing about what "overdue" means is the kind of thing nobody notices until two people are
   * arguing across a counter about whose number is right. Absent unless it is true.
   */
  overdue?: boolean;
  /** Round 35 — held under the tamper protocol: set apart here until SeeBuyGet operations releases it. */
  held?: UnitHold;
  /**
   * What the counter takes in cash as it hands the parcel over (2026-10-27): a person's goods turned round at a hub pay their
   * way back here — it comes off the float at the hand-over — and a parcel past its free days its holding fee, which the shop
   * keeps. Absent when nothing is owed; the same figures the person's own app shows them.
   */
  payAtCollection?: { amount: number; currency: string; /** 2026-12-18 — of it, the days its first parcel waited at another shop, and how many; and whether it comes back from a shop nobody collected it at. */ holding?: number; holdingDays?: number; fromShop?: true };
  /** 2026-11-19 — from abroad: the cash at release is our clearance fee and the last leg (parcels across a border, step 3). */
  crossedFrom?: string;
  holdingOwed?: number;
  holdingCurrency?: string;
  /** 2026-12-30 — sold in a chat: whether its seller has the money. Until then it is not handed over (sale.ts). Absent once its seller takes it back. */
  sale?: { orderId: string; paid: boolean };
}

/** A destination PUDO the counter can pick from the public directory (Map/Address intake picker). */
/** 2026-11-18 — a country this counter can send a parcel to: a route is on there from its own (step 2b). */
export interface AbroadRoute {
  to: string;
  name: string;
  /** 2026-11-23 — by air through a customs warehouse (declared here), or by road to another EU country (the goods word, step 3b). */
  by?: 'air' | 'road';
  departure?: string;
  arrival?: string;
}

export interface NetworkPoint {
  did: string;
  shopName: string;
  zone: string;
  /** The country the shop stands in: a walk-up goes to another only where a route across the border is on (step 2b). */
  country?: string;
  location?: { lat: number; lng: number };
  landmark?: string;
  openState: 'open' | 'closed';
  pricePerParcel: number;
  rating?: { count: number; average: number; isNew?: boolean } | null;
  freeSlots?: number;
}

/** F3 — a consolidation lot the shop owns: durable dry commodity accumulating toward a truckload, posting
 *  as one bulk freight when full or aged. */
export interface ConsignmentView {
  consignmentId: string;
  code: string;
  status: 'open' | 'posted';
  ownerDid: string;
  natureCode: string;
  pickupLabel: string;
  destLabel: string;
  targetKg: number;
  weightKg: number;
  deposits: Array<{ memberRef: string; weightKg: number; at: string }>;
  maxSpend?: number;
  /** 2026-11-09 — who receives it where it goes (the note's box 2). */
  consignee?: { name: string; address?: string };
  /** 2026-11-09 — why it was posted: full, waited long enough, or sent by the cooperative. */
  postedBecause?: 'full' | 'aged' | 'sent';
  openedAt: string;
  postedAt?: string;
  freightId?: string;
}

/** GET /sbg/geocode — a typed area/place resolved to a point (the Address intake mode). */
export interface GeocodeView {
  location: { lat: number; lng: number };
  confidence: 'exact' | 'approx' | 'fallback';
  matched?: string;
}

/** POST /sbg/size/classify — the derived tier + cargo class for measured dims (shown live at the counter). */
export interface ClassifyView {
  size: ParcelSize;
  cargoClass: string;
  dedicated: boolean;
}

/** PG4 — what the counter learns about a scanned sticker BEFORE confirming (GET parcels/:id/intake-preview). */
export interface IntakePreview {
  parcelId: string;
  kind: 'peer_send' | 'vendor_order' | 'walk_up';
  /** 2026-12-13 — its sender said in the Send app that nothing in it is on the list of goods we never carry. */
  senderSaidNothingForbidden?: boolean;
  status: ParcelStatus;
  intakeReady: boolean;
  size: ParcelSize;
  weightKg: number;
  fragile: boolean;
  destZone: string;
  destShopName?: string;
  /** The locked price the shop collects in cash — 0 for a prepaid store order, or a booking paid online. */
  cashDue: number;
  /** 2026-11-21 — a Send-app booking paid online when booked (the payments plan, 5b): nothing to take at the counter. */
  paidOnline?: boolean;
  /** 2026-11-13 — this counter's scale counts (site tools, T2): a weight typed here sets the price. */
  weighs?: boolean;
  /** Weighed here: the weight the cash due is at, and what was booked. */
  weighedKg?: number;
  bookedKg?: number;
  bookedCashDue?: number;
  /** The money it is counted in: the selling company's, stamped on the parcel. */
  currency?: string;
  /** P3 — whose promise, who answers, and this parcel's own cover. */
  terms?: TakeInTerms;
  /** 2026-12-26 — booked in the Send app with a carrier, where SeeBuyGet only matches: who, its price, and how it is paid. */
  carrier?: BookedCarrier;
  /** Round 13 — a store's parcel crossing a border: its commercial invoice travels in the pouch, and the shop looks first. */
  papers?: { copies: number; crossing: string };
}

/**
 * P3 — WHAT THE COUNTER SAYS OUT LOUD before goods are accepted. The server computes it from the same
 * presence its refusal uses, so the screen repeats it rather than working it out again.
 */
/**
 * 2026-12-18 — WHAT WAITING AT THE SHOP IT GOES TO COSTS, as the public quote gives it (the server's WaitingTerms): days free, a day's
 * fee after them, the most days counted, and whether a parcel nobody collects is offered back to its sender, who then pays the days.
 * Absent where a day costs nothing there.
 */
export interface WaitingTerms {
  freeDays: number;
  perDay: number;
  currency: string;
  maxDays: number;
  backToSender: boolean;
  senderPaysDays: boolean;
}

/** 2026-12-27 — paid at this counter without cash, to our own company (backend counter-pay.types.ts): by a code on this screen, or a prompt on the payer's phone. */
export interface CounterPayOffer {
  by: 'qr' | 'phone';
  currency: string;
  test?: true;
}
/** …and what for: a parcel with no booking, a booked one, one collected with something to pay, or a buyer's return. */
export type CounterPayFor = 'take_in' | 'booked' | 'collection' | 'buyer_return';

export interface TakeInTerms {
  promise: 'ours' | 'theirs' | 'none';
  jurisdiction: string;
  level: string;
  answeredBy?: string;
  coverLimit: number;
  coverBasis: 'declared' | 'free-limit' | 'no-stated-limit' | 'none';
  currency: string;
  cashAccepted: boolean;
  /** P4 — false where the promise is ours but this country cannot be paid out in: owed, not paid. */
  paidOut: boolean;
  /** 2026-11-20 — where the sender pays by phone first, before the label (a partner's country, 4b): to whom, how much. */
  /** …`qr` (2026-11-26): from a QR code on this screen, on a page that opens on the sender’s phone (the partner’s Mollie account). */
  payByPhone?: { to: string; price: number; currency: string; qr?: boolean };
  /** 2026-12-27 — where our own company sells and it can be paid without cash at this counter: how, and in which money. */
  counterPay?: CounterPayOffer;
  /** 2026-11-20 — where nobody holds money (P4-g): the carrier pays every hand itself, and SeeBuyGet shares out no pay. */
  carrierPays?: boolean;
  /** 2026-12-26 — the carriers with our permission this counter may take a parcel in for, each with its prices. Empty: none here yet. */
  carriers?: CarrierChoice[];
  /** 2026-12-26 — SeeBuyGet put taking in new parcels here on hold: said as that, not as a country that never opened. */
  onHold?: boolean;
}

/** 2026-12-26 — a carrier's price for each size. */
export type CarrierSizePrices = Record<'S' | 'M' | 'L' | 'HEAVY', number>;

/** 2026-12-26 — a carrier this counter may take a parcel in for (backend carrier.types.ts, CarrierChoice). */
export interface CarrierChoice {
  entityId: string;
  name: string;
  currency: string;
  /** To a shop at most `nearKm` away as the crow flies, and farther. */
  near: CarrierSizePrices;
  far: CarrierSizePrices;
  nearKm: number;
  /** What this shop earns for taking it in. */
  youEarn: number;
  /** Where a sender pays the carrier straight. Absent: cash here only. */
  payTo?: string;
  /** 2026-12-26 — its own payment code, drawn on this screen for the sender to scan, and the name the sender's app shows for it. */
  payCode?: string;
  payee?: string;
  /** Where it is paid was changed: cash only until this moment. */
  payPausedUntil?: string;
  /** What this shop holds of the carrier's cash now, less what the carrier owes it — and the most it may hold. */
  youHold: number;
  cashLimit?: number;
  /** Why no more of its cash may be taken here now. */
  /** …`country` (2026-12-27): its country takes no cash at the counter where the carrier can be paid itself. */
  cashStop?: 'country' | 'limit' | 'overdue';
}

/** 2026-12-26 — what a counter has to know of a carrier to take money for it. */
export type CarrierMoney = Pick<CarrierChoice, 'entityId' | 'name' | 'currency' | 'youEarn' | 'payTo' | 'payCode' | 'payee' | 'payPausedUntil' | 'youHold' | 'cashLimit' | 'cashStop'>;

/** 2026-12-26 — the carrier a sender booked in the Send app, at this counter: its price for the parcel, and whether it takes new ones now. */
export interface BookedCarrier extends CarrierMoney {
  price: number;
  sells: boolean;
}

/** 2026-11-20 — a walk-up's payment by phone, as the counter last heard of it (4b). */
export interface PhonePay {
  parcelId: string;
  paymentId: string;
  state: 'asked' | 'paid' | 'failed';
  why?: 'declined' | 'expired' | 'unreachable' | 'insufficient';
  phoneEnds: string;
  amount: number;
  currency: string;
  test: boolean;
  askedAt: string;
  /** 2026-11-26 — asked by a page the sender opens from a QR code: no phone was asked, and `phoneEnds` is empty. */
  byQr?: boolean;
  /** …the page, and its QR code, while it can still be paid. */
  link?: string;
  qrSvg?: string;
  /** 2026-12-27 — paid to our own company (counterPay.ts): what for; the reference to pay by where no prompt could be sent; and what went back. */
  for?: CounterPayFor;
  payRef?: string;
  payHow?: string;
  givenBack?: number;
  backState?: 'waiting' | 'sent' | 'owed';
  /** This phone reads it no longer by itself: it is asked again, and the server says how it stands. */
  quiet?: boolean;
}

export interface HandoverView {
  handed: string[];
  vehicle?: string;
  /** S25 completeness gate: every parcel that belonged on this bus, and any knowingly left behind. */
  expected?: string[];
  missed?: string[];
  shortShipped?: boolean;
  /** REP2 — the fleet driver who took the batch, so the shop can rate them for this leg (absent for a legacy driver). */
  driverDid?: string;
  /** Each parcel scanned and not taken, with why: the vehicle, the cargo — round 38, `custody_cap`, the rider's cap. */
  rejected?: Array<{ parcelId: string; reason: string; planned?: string }>;
}

export interface CollectView {
  parcel: ParcelView;
  binSlot?: string;
  /** 2026-12-14 — paid here as it is collected (its way back, or clearance and the last leg): taken before the hand-over. */
  payAtCollection?: { amount: number; currency: string; /** 2026-12-18 — of it, the days its first parcel waited at another shop, and how many; and whether it comes back from a shop nobody collected it at. */ holding?: number; holdingDays?: number; fromShop?: true };
  /** 2026-11-15 — the code was emailed to the buyer: check the name on their ID before handing it over (plan R3). */
  checkName?: string;
  /**
   * What the customer owes for the days this parcel sat past its free window — absent when nothing does.
   *
   * On the LOOKUP rather than the release, deliberately. A shopkeeper who discovers a charge after the
   * box has changed hands has to ask for money back, which is the one conversation across a counter that
   * nobody wins.
   */
  holdingOwed?: number;
  /** The money the charge is in: the parcel's own, as the price it is reckoned from. */
  currency?: string;
}

export interface ReceiveBagView {
  delivered: string[];
  /** The slot each parcel out of the bag was given — what the shop needs to put each one where its customer is sent. */
  shelved?: Array<{ parcelId: string; slot: string }>;
  /** REP2 — the driver who carried the bag here, so the receiving shop can rate the arrival. */
  driverDid?: string;
}

/** REP2 — a provider's public reputation profile (a driver or an agent): PII-free name + aggregate rating. */
export interface ReputationProfileView {
  did: string;
  kind: 'agent' | 'driver';
  name: string;
  zone?: string;
  rating: { average: number; count: number; isNew?: boolean };
  since?: string;
}

export interface Benchmark {
  count: number;
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
}

export interface RatePin {
  id: string;
  label: string;
  price: number;
  km?: number;
  location?: { lat: number; lng: number };
}

export interface RatesView {
  benchmark?: Benchmark;
  pins: RatePin[];
  radiusKm?: number;
  /** The money every price here is in — only shops in this shop's own money are set beside it. Absent: none are. */
  currency?: string;
}

/* ------------------------------------------------------------- registers (R4) -- */

/** One row of the shop's parcel-history register — the shop's OWN handling, no buyer PII, no collection code. */
export interface AgentParcelRow {
  parcelId: string;
  did?: string;
  status: ParcelStatus;
  role: 'origin' | 'dest'; // took it in (drop-off) vs handed it out (collection)
  originZone: string;
  destZone: string;
  size: ParcelSize;
  trackingKey?: string;
  createdAt: string;
  /** 2026-12-16 — a closed box dealt with under its country's rule: what was done (kept, charity, destroyed, sold). */
  dealtWith?: string;
  /** 2026-12-17 — on its vehicle still, kept aboard when the driver's shift ended (E13): why and when. Never the driver's own words. */
  leftAboard?: { why: string; at: string };
}

/** One row of the shop's earnings ledger. */
export interface AgentLedgerRow {
  id: string;
  type: 'TOP_UP' | 'FEE' | 'LABOR_PAYOUT' | 'REFUND' | string;
  sign: '+' | '-';
  amount: number;
  /** The money of the books the line was posted to. */
  currency?: string;
  reference: string;
  refType?: string;
  at: string;
}

/** The earnings register's running totals for the CURRENT filtered view, plus the always-current wallet balance. */
export interface LedgerSummary {
  in: number;
  out: number;
  net: number;
  count: number;
  balance: number;
  /** The one money every line in the view is in — the server refuses to add two. */
  currency?: string;
}

/* ------------------------------------ F3: space on a run that is already going -- */

/** A departure as a SHIPPER reads it: where it goes, what it costs, and what is left. */
export interface OfferRow {
  departureId: string;
  lineName: string;
  company: string;
  originZone: string;
  destZone: string;
  leavesAt: string;
  rate: { basis: string; amount: number; currency: string; minCharge?: number };
  /** What the carrier charges for being kept standing. Absent means it does not charge. */
  waiting?: { freeMin: number; perHour: number };
  /** How the shipper pays them — directly, and never through us. Absent means the fleet has not said. */
  settle?: { method: string; when: string };
  /** What kind of vehicle it is going on. Not the plate: that is the fleet's own business. */
  vehicleClass?: string;
  /** What the CARRIER insures, or plainly none. Never ours, and absent means they have not said. */
  cover?: { limit: number; policy?: string };
  /** What the vehicle can handle — so a shipper knows before typing whether their load can go on it. */
  handles?: string[];
  km?: number;
  note?: string;
  remainingKg: number;
  remainingM3?: number;
  /** How many are already aboard — a run nobody has taken and a nearly-full one are different offers. */
  booked: number;
}

/** What a load would cost on a run, before anything is taken. */
export interface OfferQuote {
  price: number;
  units: number;
  /** Which axis this load actually fills: a pallet of foam binds on space, steel on weight. */
  binds: 'weight' | 'space';
  currency: string;
  waiting?: { freeMin: number; perHour: number };
}

/* ------------------------------------------------------------- F3: what I booked --
   The read the shipper's side shipped without: a shop took space, saw a toast, and the booking left
   their world. No time, no company, no way to give it back, and no way to learn it had been called off. */

export interface MyBookingRow {
  bookingId: string;
  departureId: string;
  company: string;
  lineName: string;
  originZone: string;
  destZone: string;
  leavesAt: string;
  description: string;
  /** What the goods are, in the same vocabulary the counter uses. */
  nature: string;
  /** What the shipper said they are worth. Never verified, never a promise of ours. */
  declaredValue?: number;
  weightKg: number;
  volumeM3?: number;
  price: number;
  currency: string;
  cover?: { limit: number; policy?: string };
  /** The proof the carrier recorded at the door — the shipper is the party it exists for. */
  pod?: { receiverName: string; photoRef: string; remarks?: string; at: string };
  /** What they said went wrong, and what the carrier said back. Never decided by us. */
  claim?: { kind: string; description: string; photoRef?: string; amount?: number; raisedAt: string; answer?: 'accepted' | 'refused'; answerNote?: string; answeredAt?: string };
  /** Whether there is still something, and still time, to claim about. */
  claimable?: boolean;
  bookingStatus: 'booked' | 'delivered' | 'cancelled';
  /** WHO gave it back, and the carrier's reason. Absent on a booking given back before this was kept. */
  cancellation?: { by: 'shipper' | 'carrier'; reason?: GiveBackReason; note?: string; at: string };
  /** The RUN's state, which is a different fact: goods given back and goods stranded are not the same. */
  runStatus: 'open' | 'closed' | 'departed' | 'cancelled';
  cancelledReason?: string;
  /** Why the RUN was called off, coded — and how many other runs on the route are open, when that helps. */
  runCancellation?: { reason: RunCancelReason; note?: string; at: string; constraintId?: string };
  alternatives?: number;
  deliveredAt?: string;
  receivedBy?: string;
  waiting?: { freeMin: number; perHour: number };
  /** How they pay the carrier. Absent means the fleet has not said — never that we are handling it. */
  settle?: { method: string; when: string };
  /** Their own standing time only — never another shipper's on the same truck. */
  waits: Array<{ where: 'loading' | 'delivery'; arrivedAt: string; freeAt?: string; waitedMin: number; billableMin: number; amount: number; bearer: 'shipper' | 'consignee'; waivedReason?: string }>;
  cancellable: boolean;
  at: string;
  /** The public tracking link for these goods — the same page a load's link opens. Absent on bookings made before. */
  trackingKey?: string;
  trackingUrl?: string;
}
