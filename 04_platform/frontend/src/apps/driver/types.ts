import type { BorderAdviceView } from './border';
import type { LoadWorkView } from '../../shared/loadWork';
import type { PackingView } from '../../shared/packageLines';
import type { LabelCodes } from '../../shared/packageScan';
import type { Marking } from '../../shared/LoadLabels';
import type { PassageForDriver } from './passage';
import type { SealToFind } from '../../shared/seals';
import type { UnitHold } from '../../shared/tamper';
import type { PaidDirectView } from '../../shared/paidDirect';
/**
 * Local view types for the driver app.
 *
 * Six of the responses this app depends on are `Record<string, never>` in the generated
 * `schema.d.ts` (session, claims, suggest-work, pricing/near, mdps, agents, totes/load) —
 * the backend returns them untyped, so `Result<T>` gives no field safety at all. The enum
 * fields on the ones that ARE typed (`status`, `vehicleClass`, `kind`) are erased the same
 * way. So the boundary is declared here, once, and everything downstream is honestly typed.
 *
 * `narrow()` in api.ts is the single sanctioned place these casts happen.
 */

export type DriverStatus = 'DRAFT' | 'KYC_PENDING' | 'ACTIVE' | 'SUSPENDED';

export interface DriverRecord {
  driverId: string;
  did: string;
  displayName: string;
  badgeId?: string;
  status: DriverStatus;
  assignedVehicleId?: string;
  /** 2026-12-30 — when they first signed in to this app, and first started a shift: what a new driver is shown stops there. */
  appStart?: { signedInAt?: string; shiftAt?: string };
  homeZone?: string;
  licence?: { classes?: string[]; number?: string; expiresAt?: string; /** 2026-11-13 — what it covers for towing. */ towing?: string[] };
  // REP4 — the driver's own rating, and whether SeeBuyGet staff paused their new loads because of it (2026-12-27: never the
  // number alone), so the app can say WHY no load is offered.
  rating?: { average: number; count: number; isNew?: boolean } | null;
  freightPaused?: boolean;
  /** 2026-12-27 — a look at their low rating that runs: open (and whether they may still say something), or loads paused until when. */
  ratingReview?: { state: 'open' | 'paused'; until?: string; answerBy?: string; mayAnswer: boolean; mayObject: boolean };
  /** FP4 — the licence's state today, and why no shift can start (the server's words) when it has lapsed. */
  papers?: Array<{ kind: 'insurance' | 'inspection' | 'licence'; state: 'ok' | 'due' | 'lapsed' | 'none'; expiresAt?: string; daysLeft?: number }>;
  offRoad?: string[];
  /** COMING (2026-10-25): the name of the country they — or their fleet — signed up in before SeeBuyGet opened there. */
  notOpenIn?: string;
  /** 2026-12-05 — the country they work in (their fleet's, else their own): what a photo of their ID is asked under. */
  workCountry?: string;
  /**
   * 2026-12-17 (round 6, E13) — their shifts of the last `days` days that ended with bags aboard, by reason: the count their fleet
   * office and SeeBuyGet staff read beside them (myLeftAboardLine). Absent where there were none.
   */
  leftAboard?: { days: number; shifts: number; reasons: Partial<Record<string, number>> };
  /** Present when a fleet employs them — whose office records their licence. Absent: they ride on their own. */
  managerDid?: string;
  /** Riding for themselves: where they are as the carrier on their notes — an address, or a pin of their station. */
  carrierPlace?: { address?: string; station?: { lat: number; lng: number; label?: string }; at: string };
  /** Riding for themselves: their own insurance cover — a policy sent and waiting, refused, or read and on record. */
  cover?: { policy?: string; expiresAt?: string; copyRef?: string; covers?: string; limit?: number; currency?: string; recordedAt?: string; sent?: { copyRef: string; expiresAt: string; reference?: string; sentAt: string }; refused?: { reason: string; at: string; by?: string } };
  /** The fleet's name, when a fleet employs them — what the account menu says they drive for. */
  fleetName?: string;
  /**
   * A fleet took them off and nobody has taken them on: they are between fleets, and cannot start a shift until a
   * fleet offers them a place. Who, when, and the reason the fleet gave.
   */
  /**
   * `own`: they left by themselves. `closed` (2026-12-09): the fleet's account closed, which released them. The other three are the
   * fleet's words, from when its office took them off.
   */
  removedFrom?: { fleetDid: string; companyName: string; reason: 'left' | 'ended' | 'other' | 'own' | 'closed'; note?: string; at: string };
  /** Light is a bicycle or a motorcycle: cleared with no check, and so able to ride for themselves at once. */
  registry?: 'light' | 'heavy';
  /** FP4 — a renewed licence they sent, not yet checked. Its date is their reading and switches nothing on. */
  licenceRenewal?: { copyRef: string; expiresAt: string; number?: string; sentAt: string };
  /** Why the last card they sent was not accepted, so they can send a better one. */
  licenceRenewalRefusal?: { reason: string; at: string };
  /** Round 39 — a light courier's photo of their ID: sent, and when a member of staff saw it. */
  idCheck?: { photoRef: string; sentAt: string; seenAt?: string };
  /** Round 39 — why the last photo of their ID was not accepted, so they can send a better one. */
  idCheckRefusal?: { reason: string; at: string };
  /** 2026-12-05 — the badge photo counters show: when it was added, and when SeeBuyGet compared it with their ID. */
  portrait?: {
    photoRef: string;
    addedAt: string;
    checkedAt?: string;
    /** Put back by SeeBuyGet after they said it is not them, with why: "This is not me" no longer takes it off. */
    upheld?: { reason: string; at: string };
  };
  /** 2026-12-05 — a new badge photo waiting to be compared with their ID: sent by themselves, or by their fleet's office. */
  portraitSent?: { sentAt: string; sentBy: 'office' | 'driver'; senderName?: string };
  /** 2026-12-05 — why the last badge photo sent was not accepted, so a courier can send a better one. */
  portraitRefusal?: { reason: string; at: string };
  /** 2026-12-05 — the photo they said is not them: off every counter while SeeBuyGet looks at it. */
  portraitDisputed?: { photoRef: string; addedAt: string; saidAt: string };
  /** 2026-12-05 — SeeBuyGet took their badge photo off every counter, and why. */
  portraitTakenOff?: { reason: string; at: string };
  /**
   * 2026-12-06 — SeeBuyGet staff stopped them from driving, and why (the owner: "fix all as recommended", the first): no shift
   * starts and no counter hands them anything until staff let them drive again. Who of staff did it is never sent here.
   */
  stoppedByStaff?: { reason: string; at: string; /** 2027-01-01 — they bring what is aboard first: a shift starts for that alone, and ends by itself. */ bringsFirst?: boolean };
  /**
   * 2026-12-07 — the national ID on their registration went to somebody else: they finish what they carry and start nothing new
   * until the number of their own ID card is on record (the server refuses every new load and shift in its own words).
   */
  idHold?: { reference: string; at: string };
  /**
   * 2026-12-07 — the fleet they drive for is stopped by SeeBuyGet staff (W5): they still start shifts, deliver what they carry and
   * collect what they claimed before; nothing new is taken. Only the company is sent here: staff's words go to the fleet office.
   */
  fleetStopped?: { company: string };
  /**
   * 2026-12-09 — or it has closed its account, is not approved yet, has paused its account, or a paper it must hold ran out (F3):
   * the same rule as a stop — shifts still start, what they carry and claimed before is theirs to finish, nothing new is taken.
   * Only the company and which of the four are sent.
   */
  fleetBlocked?: { company: string; why: FleetBlock };
}

/** 2026-12-09 — why a driver's fleet takes nothing new, besides a stop by SeeBuyGet staff (F3). */
export type FleetBlock = 'closed' | 'notApproved' | 'paused' | 'lapsed';

/** R5 — one row of the driver jobs + earnings register (a claimed freight haul). No buyer identity. */
export interface DriverJobRow {
  freightId: string;
  code: string;
  description: string;
  destLabel: string;
  status: 'available' | 'claimed' | 'in_transit' | 'delivered' | string;
  cargoClass: string;
  weightKg: number;
  earning?: number;
  /** The money `earning` is in, frozen when the price was locked. Absent on a haul locked before it was kept: that one
   *  is read in the money the session names. */
  currency?: string;
  paid: boolean;
  /** B2 — the shipper pays the carrier for this haul directly; nothing is owed by SeeBuyGet. */
  direct?: boolean;
  /** …and the driver, or their fleet's office, said it was paid, at this time (2026-10-27). */
  paidDirectAt?: string;
  /** …or, delivered, said NOT paid yet, at this time (absent once said paid). */
  notPaidDirectAt?: string;
  /** …and the shipper's answer that it paid: its reference, and when. */
  shipperAnswer?: { at: string; reference: string };
  /** FP8 — what an upheld claim took back from that pay. The earning above is what was agreed; net is the difference. */
  clawback?: number;
  claimedAt?: string;
  deliveredAt?: string;
  createdAt: string;
}

/** R5 — the earnings register's running totals for the current filtered view. */
export interface DriverJobsSummary {
  earned: number;
  /** BOOKED, not paid. Set when a load is delivered and the network accrues what it owes — it has never
   *  meant money reached anybody, and since settlement shipped that difference is real. */
  paid: number;
  unpaid: number;
  delivered: number;
  count: number;
  /** 2026-12-23 — the one money every job in it is in; absent where they differ or it is not said. */
  currency?: string;
  /**
   * What has actually LEFT, and who it goes to.
   *
   * A separate question from the numbers above, kept separate on the screen too: merging them is how "we
   * owe you this" came to be displayed as "you have been paid". `paidToMe` is false for a fleet driver,
   * whose earnings are real and theirs to read but whose payment is their employer's to receive.
   *
   * `standing` is where they stand TODAY: on their `own`, in a `fleet`, or in `none` — taken off a fleet or
   * left, and nobody's courier. The figures are only ever what reached this driver themselves, never a
   * fleet's. `payeeDid` is absent for somebody in no fleet: nobody is being paid for work done now.
   * Absent altogether on an older backend, as `standing` is on one a little newer.
   */
  settlement?: { payeeDid?: string; paidToMe: boolean; standing?: 'own' | 'fleet' | 'none'; settled: number; inFlight: number; currency?: string };
}

export interface VehicleView {
  vehicleId: string;
  qr: string;
  plate: string;
  vehicleClass: string;
  truckSubtype?: string;
  capacityKg: number;
  /** 2026-11-12 — its load space in m³, where its fleet or driver said it (the owner: "1000 liter volume"). */
  volumeM3?: number;
  /** 2026-11-13 — the loading equipment it carries ('MAN', by hand, among them). */
  equipment?: string[];
  /** 2026-11-13 — what it may tow, from its registration, and its rate a km while towing (trailer plan D3, D5). */
  towLimits?: { brakedKg: number; unbrakedKg: number; grossKg?: number };
  pricePerKmWithTrailer?: number;
  /** Whose it is: a fleet's (its own record) or a driver's own. */
  managerDid?: string;
  ownerDriverDid?: string;
  pricePerKm: number;
  maxParcelKg: number;
  allowsFragile: boolean;
  coldChain: boolean;
  carriesBulk: boolean;
  verified: boolean;
  status: string;
  /** 2026-12-09 — taken out of service by SeeBuyGet staff's order (w2-fleet 1): why and since when; who is never sent. */
  outOfService?: { reason: string; at: string };
}

/** GET /sbg/geocode — a typed place resolved to a point, with how sure the gazetteer is of it. */
export interface GeocodeResult {
  location: { lat: number; lng: number };
  confidence: 'exact' | 'approx' | 'fallback';
  matched?: string;
}

/** A vehicle this driver has driven before — the morning "which one today?" list. */
export interface RecentVehicleView {
  vehicleId: string;
  plate: string;
  vehicleClass: string;
  truckSubtype?: string;
  capacityKg: number;
  verified: boolean;
  /** Someone else is on shift with it right now. Shown and blocked, never hidden. */
  busy: boolean;
  /** FP4 — the papers that have lapsed, in words. Non-empty: listed, marked, and refused at the coupling. */
  offRoad?: string[];
  /** The dashboard sticker, present only for a vehicle no fleet owns — see RecentVehicle on the server. */
  qr?: string;
  /** 2026-11-03 — what it runs on; absent where it was registered before it was asked. */
  energy?: string;
  /** 2026-11-03 — the courier's own: theirs to say what it runs on. */
  own?: true;
  /** 2026-11-12/13 — its load space (m³) and loading equipment (by hand left out), as its owner says. */
  volumeM3?: number;
  equipment?: string[];
  /** 2026-11-13 — what it may tow, from its registration. */
  towLimits?: { brakedKg: number; unbrakedKg: number; grossKg?: number };
  /** 2026-12-09 — taken out of service by SeeBuyGet staff's order (w2-fleet 1): why and since when; refused at the coupling. */
  outOfService?: { reason: string; at: string };
}

/**
 * The road the driver said this shift is running. It is what "a load near you" is matched against: without
 * it the network can only see how NEAR a driver is, and pings one heading north about a bag going south.
 */
export interface DeclaredLegView {
  kind?: 'leg';
  fromLabel: string;
  from: { lat: number; lng: number };
  toLabel: string;
  to: { lat: number; lng: number };
  declaredAt: string;
  /** Who decided this road. 'derived' means WE worked it out from a load the driver took — which the screen
   *  has to say out loud, because presenting our inference as their decision is a lie about who chose. */
  source?: 'declared' | 'derived';
  /** 2026-12-22 — when the end was reached: by the server from the positions sent, or by this phone (arrival.ts). */
  arrivedAt?: string;
}

export interface AssignmentView {
  assignmentId: string;
  vehicleId: string;
  corridorId?: string;
  /** A road or a patch — whichever this driver declared for the shift. */
  work?: DeclaredLegView | { kind: 'area'; radiusKm: number; declaredAt: string };
  /** New offers are held until this instant. Absent = taking work. */
  snoozedUntil?: string;
  /** The driver has switched off the road we work out from the loads they take. One decision, held for
   *  the shift — so turning it off is a switch rather than an argument with the next claim. */
  derivedLegOff?: boolean;
  /** 2026-11-13 — a trailer hitched for this shift (trailer plan D2). */
  trailer?: import('../../shared/trailers').HitchedTrailer;
  startedAt: string;
  /** 2026-12-26 — the trip on Google Maps they gave their office to follow, for this shift. */
  tripLink?: { url: string; at: string };
}

export interface SessionView {
  active: boolean;
  /** 2026-11-13 — the helpers who work with this driver on a job (unusual loads). Absent: they work alone. */
  helpers?: number;
  /** 2026-12-03 — "Loads near me" as they set it, kept on the account: how far, and the least a load must pay. Absent: never set. */
  near?: { radiusKm: number; minEarn?: number };
  /** The money everything priced for this driver is in — board, offers, their loads, earnings: that of the company
   *  that pays them. Absent where no company of ours does (their price is then what they agree). Write money with
   *  `cash(…, session.currency)`. */
  currency?: string;
  /**
   * FP8 — the shift clock: hours on duty, the limit, whether it is passed (`near`: in its last hour), and the rest
   * owed after a working day (`restOwed`: this shift is one already, so ending it now owes the rest). Off duty and resting: `restUntil` is when the next shift can start, and
   * `tellWhenRested` that they asked to be told at that moment.
   */
  hours?: {
    onDuty: number;
    limit: number;
    over: boolean;
    near?: boolean;
    restOwed?: boolean;
    restHours: number;
    restUntil?: string;
    tellWhenRested?: boolean;
    /** 2026-12-18 — the rest running is the weekly one: `restHours` is its length. */
    restWeekly?: boolean;
    /** 2026-12-18 — the week, where the country counts one: hours on shift since Sunday, its limit, past it, its last hour. */
    week?: { hours: number; limit: number; over: boolean; near?: boolean };
    /** 2026-12-23 — nothing was seen of them between these two times on this shift, as long as a rest: did they rest? (answerRest) */
    restAsk?: { from: string; to: string };
  };
  /**
   * 2026-12-18 — the break (shift-breaks.ts): the one running (`from`, `until`), or — to the driver's own sign-in — that one is due: how
   * long on shift since the last (breaks not counted), since when, and whether that was a break's end or the shift's start.
   */
  break?: { from?: string; until?: string; due?: { workedMin: number; since: string; afterBreak: boolean } };
  /**
   * 2026-12-18 (L97) — the rule of the driver's country for bags kept aboard overnight, where it is not the default (allowed, not asked
   * where): `allowed` false — the shift does not end with bags aboard; `askWhereKept` — "End your shift?" asks where they are kept.
   */
  bagsOvernight?: { allowed: boolean; askWhereKept: boolean };
  /** What a counter scans to hand this driver parcels: their badge and this shift's code. Sent to the driver's own
   *  sign-in only, and only on shift — see `badgeToShow`. */
  handoverPass?: string;
  /** 2026-12-03 — what the pass's QR code carries: the pass and this shift's secret (`<pass>:<secret>`). */
  handoverQr?: string;
  /** Round 11 — their fleet's own system is told where they are while on this shift, at most this often. Absent otherwise. */
  positionsToFleetSystem?: { fleetName: string; everyMin: number };
  /** 2026-12-26 — their office sees where they are while this shift runs (the fleet's live map). Absent where it does not. */
  officeSees?: boolean;
  /** Round 16 — their fleet's office is told if the vehicle stands in one place longer than this, away from any reason to. Absent when the fleet has it off. */
  standstillWatchMin?: number;
  /** Round 17 — their fleet's office is told if this phone says nothing on a shift longer than this. Absent when the fleet has it off. */
  silentWatchMin?: number;
  assignment?: AssignmentView;
  vehicle?: VehicleView;
  /**
   * WHY today was quiet, split by the two causes a driver can act on.
   *
   * Silence has three explanations needing three different answers — there was no work, your own floor
   * stopped it, or shippers would not pay what you charge — and two of those the network knew all along
   * and never said. The counts travel with the settings on purpose: a control that silences a phone
   * without saying so is how somebody hears nothing for a week and blames us.
   *
   * `rateLooksHigh` is the network's own thickness test, not a judgement: one load refused on price says
   * nothing. `rateIsYours` is false for a fleet driver, whose vehicle — and so whose rate — is the
   * manager's. Absent on an older backend.
   */
  quiet?: {
    floor?: number;
    belowFloor: number;
    overBudget: number;
    ratePerKm?: number;
    rateIsYours: boolean;
    rateLooksHigh: boolean;
  };
}

export type ClaimKind = 'tote' | 'freight';

/** S33 — one confirmable safety-checklist line (mirrors the backend heavy-cargo SafetyItem). */
export interface SafetyItem {
  key: string;
  label: string;
}

/** S34 — the transparent price breakdown behind a freight offer/claim (B + D·R·M). */
export interface PriceBreakdown {
  baseFee: number;
  distanceKm: number;
  /** FB0a — the two halves of distanceKm. Absent on a price locked before the split existed; show nothing
   *  rather than deriving one, since any derivation would invent the figure the driver is judging the job on. */
  deadheadKm?: number;
  loadedKm?: number;
  ratePerKm: number;
  multiplier: number;
  effectiveRate: number;
  total: number;
}

export interface Claimable extends PackingView {
  kind: ClaimKind;
  /** 2026-11-06 — a bag on board going to a shop: which, and whether it is closed (find another for it). */
  destShop?: { did: string; name: string; closed: boolean };
  /** …once its buyers were asked: the shops picked, where most chose (else the first pick), how many answered. */
  shopChoice?: { picks: Array<{ did: string; name: string; formerly?: string; km: number }>; leading: { did: string; name: string; chose: number }; answered: number; of: number; shut?: boolean; settled?: { did: string; name: string } };
  /** Freight crossing a border whose shipper has not signed its commercial invoice: not to be taken over yet. */
  invoiceMissing?: boolean;
  /** 2026-11-01 — handed in at (acceptance) or collected from (collection) an airline's cargo terminal, under this waybill. */
  airTerminal?: { side: 'acceptance' | 'collection'; awb: string; airline: string; handler: string; pieces: number };
  /** 2026-11-01 — a truck run as a flight, in words: carried under road law, the waybill a reference only. */
  truckFlight?: string;
  /** 2026-11-23 — Romania's UIT or Bulgaria's UTN to show at a check, or why none is needed; whether one ran out. */
  fiscalCodes?: import('../../shared/fiscal-codes').FiscalCard[];
  fiscalCompliance?: import('../../shared/fiscal-codes').FiscalCompliance;
  /** 2026-12-09 — S7: not to be taken over until the sender gives its word on the codes; said before the driver drives there. */
  fiscalWordAwaited?: boolean;
  /** Round 38 — the commercial invoice is this driver's to show at the border: across one, from pickup on. */
  invoiceToShow?: boolean;
  /** 2026-11-11 — a bag sent to another hub because the one it went to is down; the extra leg paid where it was on board. */
  redirected?: { fromName: string; toName: string; paidExtra: boolean; extraKm?: number };
  /** 2026-11-12 — a whole bag for a far hub: this leg to its next stop, where it is passed on unopened. */
  throughTo?: string;
  /** 2026-11-10 — between Kenya and Ethiopia: what the border manifest lacks before pickup, and from pickup on that it is to show. */
  borderManifest?: { missing: Array<{ key: string; who: 'shipper' | 'carrier'; words: string }>; toShow: boolean };
  /** 2026-12-12 — a road load across a border released by customs, as its clearing agent recorded it: the number, where, when, the agent's company. */
  borderRelease?: { reference: string; place?: string; at: string; agent: string };
  /** Round 38 — a seal its pickup country's company requires, not written yet: why, in words. Not to be taken over yet. */
  sealMissing?: string;
  /** Round 40 — its container or closed body is looked over at seven points, each photographed, before it is taken over. */
  inspection?: { kind: 'container' | 'closed'; points: string[] };
  /** Round 14 — on the road: what the driver may say of it (at a border post, cleared it, at a hub). */
  passage?: PassageForDriver;
  /** Round 15 — the seals to read off the door: what each is, never its number; a fingerprint to check a reading on the phone. */
  seals?: SealToFind[];
  /** Round 35 — held under the tamper protocol: not taken over or handed over until operations releases it. */
  held?: UnitHold;
  /** Round 35 — tampering reported at the receiver's door: once released, the seals may be said not as the note says. */
  doorReported?: boolean;
  /** Refused at the door, the sender not yet decided: until when the driver keeps the goods (the user, 2026-10-27). */
  refusedUntil?: string;
  /** A part refused at the handover, the load delivered: how many packages the driver keeps until then (2026-10-27). */
  refusedPart?: number;
  /** A store's parcel to collect at a hub's counter, which hands it over by the driver's pass (2026-10-27). */
  collectAtHub?: { parcelId: string; hubName: string; handed: boolean };
  /** A match (2026-10-27): the shipper pays the driver directly, at the price agreed here — SeeBuyGet pays nothing for it. */
  paidByShipper?: boolean;
  /** …and how many of this shipper's loads drivers said were not paid, still unpaid a week later (2026-10-27). Absent: none. */
  shipperUnpaid?: number;
  /** …and on how many of its loads said not paid the shipper answers that it paid, with a reference: disputed, not unpaid. */
  shipperDisputed?: number;
  /** …and the driver, or their fleet's office, said it was paid: when and how much. */
  paidDirect?: PaidDirectView;
  /** A return: refused goods carried on as this new load — the load they were refused on. */
  returnOf?: { freightId: string; code: string };
  /** Round 37 — a bag, to the driver holding it: how it was closed (never the number), what a reading is checked against, read yet. */
  bagSeal?: { closedWith: 'seal' | 'photo'; taken: boolean };
  /** Held by the police, customs or another authority on the road, as this driver said: until they say it was let go. */
  heldByAuthority?: HeldByAuthorityView;
  /** Round 39 — the desks to ring if it is held: the pickup country's company's, and the destination's when it is another. */
  desks?: DeskNumber[];
  /** 2026-12-23 — whoever sent it can be written to; and that it should have arrived, with what this driver said of it. */
  canMessage?: boolean;
  late?: LoadLateView;
  ref: string; // the API id used for pickup/load/deliver
  code?: string; // S32b — the human reference to show (TOTE-042 / FRT-007); ref for freight is an opaque id
  /** 2026-12-04 — a bag's GRAI, the barcode under its tag's QR code: a reading of it is this bag only when it is the whole of it. */
  grai?: string;
  pickupLocation?: { lat: number; lng: number };
  pickupLabel: string;
  /** A bag taken at a hub: whether it is open now, and how to reach somebody there (the user, 2026-10-26). */
  pickupHub?: HubReachView;
  destLabel: string;
  /** A bag going to a hub: the same, for the door it is driven to. */
  destHub?: HubReachView;
  /** 2026-12-25 — a load going to a business's receiving point that keeps receiving hours: those hours, and whether it is open now. */
  destDoor?: DoorAtStop;
  weightKg: number;
  /** D9 — how many packages the note says (`packages`), and of what: what the receiver counts against at the door. */
  packaging?: string;
  fragile?: boolean;
  bulk?: boolean;
  status?: string; // S32b — freight status (claimed | in_transit | …) drives the pickup/deliver control
  lockedPrice?: number; // S34 — the driver's agreed earning on a claimed freight (locked at claim)
  currency?: string; // 2026-12-23 — the money `lockedPrice` is in: the load's own where its shipper pays, else the driver's
  priceBreakdown?: PriceBreakdown; // S34 — the breakdown behind lockedPrice
  cargoClass?: string; // S33 — P4/P5/P6 (heavy badge)
  natureCode?: string; // S33 — the commodity nature (GEN…HUM)
  loadChecklist?: SafetyItem[]; // S33 — the load-safety items to confirm at pickup
  unloadChecklist?: SafetyItem[]; // S33 — the unload items to confirm at delivery
  tempBand?: { minC: number; maxC: number }; // S33b — the safe band to keep (present ⇒ cold-chain, show the log control)
  lastTempC?: number; // S33b — the last logged reading
  tempBreached?: boolean; // S33b — the chain has been broken
  /** FP5 — put on this driver by their fleet office, so the app can say it was the office's call, and whose. */
  assignedBy?: { name?: string; at: string };
  /** FP7 — the sender's instructions for the door, with a contact to dial. Only the driver holding the load has them. */
  instructions?: InstructionsView;
  /** 2026-11-13 — what it takes to move it: each end, what the driver brings, the handling marks (unusual loads). */
  work?: LoadWorkView;
  /** 2026-11-13 — delivered only with the code the sender gave whoever receives it (a load paid first). */
  deliveryCodeNeeded?: boolean;
  /** 2026-11-15 — the code was emailed to the receiver: check they are this person (plan R2). */
  checkName?: string;
  /** 2026-12-22 — each package carries our label with the load's code: give each to the receiver named on it. */
  labelled?: boolean;
  /** 2026-12-24 — how its packages are told apart: our label, the receiver's name on each, or the sender's own labels. */
  marking?: Marking;
  /** …and where it is our label, what each reads as: scanned at the pickup and at the door, with no signal too (packageScan.ts). */
  labels?: LabelCodes;
  /** …the packing list its sender attached. */
  ownPackingList?: { at: string; pdf: boolean };
  /** 2026-12-22 — who it is for, by the name the sender gave. */
  forName?: string;
}

/**
 * FB1 — what kind of "no" a board row carries. The screen groups and colours by this, never by the message.
 *
 * 'unknown' is not a refusal: it is the system saying it could not check something (bridge clearances, axle
 * limits — no data exists) rather than pretending it did. A row whose only marks are 'unknown' is still
 * takeable, because deciding otherwise would be the platform overruling the operator who drives the road.
 */
import type { InstructionsView } from '../../shared/instructions';
import type { HubOpenNow, HubReachView, HubWeek } from '../../shared/hubReach';

/**
 * 2026-12-25 — the door a load is brought to, as its receiver said: when goods are received there, the single days in the next two
 * weeks it takes nothing whatever its week says, and whether it is open now on its own clock. A door may keep closed days and no week.
 */
export interface DoorAtStop {
  receivingHours?: HubWeek;
  closedDays?: string[];
  openNow?: HubOpenNow;
}
import type { DeskNumber, HeldByAuthorityView } from '../../shared/heldByAuthority';
import type { LoadLateView } from '../../shared/LoadContact';

/** 2026-12-23 — when a load that should have arrived comes, in one tap (backend load-overdue.ts, STILL_COMING). */
export const STILL_COMING = ['hour', 'today', 'tomorrow'] as const;
export type StillComing = (typeof STILL_COMING)[number];
export type { BlockerKind, BoardBlocker } from '../../shared/board';
import type { BoardBlocker } from '../../shared/board';

/** FB1 — one load on the open board: the market's facts, this vehicle's price, and every reason why not. */
export interface BoardRow extends PackingView {
  /** 2026-12-25 — the door it goes to keeps receiving hours: known before the load is taken. */
  destDoor?: DoorAtStop;
  freightId: string;
  /** 2026-12-23 — the load's own money: the price named for it and the poster's answer are in it. Its `price` is in the driver's. */
  currency?: string;
  /**
   * 2026-11-26 — paid upfront in euros, and the pay would go straight into the carrier's own Mollie account once connected — it is
   * not: `connect` (the courier connects its own, before naming a price) or `office` (its fleet's office does).
   */
  mollieFirst?: 'connect' | 'office';
  /** 2026-11-13 — this driver's own open price, and the poster's price back where it gave one (unusual loads, U4). */
  mine?: { proposalId: string; price: number; counter?: { price: number; note?: string }; awaitingPayment?: string; counterTaken?: boolean };
  /** 2026-11-13 — what it takes to move it: each end, what the driver brings, the extra work, the handling marks. */
  work?: LoadWorkView;
  /** A match (2026-10-27): the shipper pays the driver directly, at the price agreed here — SeeBuyGet pays nothing for it. */
  paidByShipper?: boolean;
  /** …and how many of this shipper's loads drivers said were not paid, still unpaid a week later (2026-10-27). Absent: none. */
  shipperUnpaid?: number;
  /** …and on how many of its loads said not paid the shipper answers that it paid, with a reference: disputed, not unpaid. */
  shipperDisputed?: number;
  code: string;
  description: string;
  pickupLabel: string;
  pickupLocation?: { lat: number; lng: number };
  destLabel: string;
  weightKg: number;
  cargoClass?: string;
  natureCode?: string;
  dimensionsCm?: number[];
  indivisible?: boolean;
  /** Y2 — the container this load IS, where the load is a box rather than goods in one. */
  containerNo?: string;
  /** Y2 — an empty box going back to its depot: real work, no cargo, and it says so before you arrive. */
  emptyRun?: boolean;
  bodyDerived?: { body: string; basis: 'measured' | 'weight-only' };
  bodyHint?: string;
  commitMode: 'instant' | 'negotiate';
  scheduledPickupAt?: string;
  deadheadKm: number;
  loadedKm: number;
  totalKm: number;
  price?: PriceBreakdown;
  /** Earnings per TOTAL km, empty run included. Null when there is no vehicle to price against. */
  earningsPerKm?: number | null;
  canTake: boolean;
  blockers: BoardBlocker[];
}

export interface ClaimsView {
  remainingCapacityKg: number;
  /** Bag spaces left in the hold — the capacity kilos cannot express (a bus's boot, not its scales). */
  remainingTotes?: number;
  claims: Claimable[];
  /** 2026-11-06 — the parcels handed to this driver loose over a counter, each with its shop (closed or not). */
  loose?: LooseParcel[];
}

/** A parcel handed to the driver loose: the shop it goes to, closed or not, and — its buyer asked — where it goes. */
export interface LooseParcel {
  parcelId: string;
  destShop?: { did: string; name: string; closed: boolean };
  shopChoice?: Claimable['shopChoice'];
}

export interface Benchmark {
  count: number;
  median: number;
  p25: number;
  p75: number;
  min: number;
  max: number;
}

export interface RatesView {
  benchmark?: Benchmark;
  /** The money every figure in `benchmark` is in — the money this driver is paid in. Absent where no company of
   *  ours pays them, and then the benchmark is of nobody. */
  currency?: string;
  pins: unknown[];
}

export interface OfferView {
  offerId: string;
  /** A match (2026-10-27): the shipper pays the driver directly, at the price agreed here — SeeBuyGet pays nothing for it. */
  paidByShipper?: boolean;
  /** …and how many of this shipper's loads drivers said were not paid, still unpaid a week later (2026-10-27). Absent: none. */
  shipperUnpaid?: number;
  /** …and on how many of its loads said not paid the shipper answers that it paid, with a reference: disputed, not unpaid. */
  shipperDisputed?: number;
  kind: ClaimKind;
  ref: string;
  pickupLabel: string;
  pickupLocation?: { lat: number; lng: number };
  destLabel: string;
  /** Where it is going, as a place. A bag used to carry only a name here, so a driver could be navigated to
   *  the pickup and then left to work out the rest. Absent when the destination cannot be resolved. */
  destLocation?: { lat: number; lng: number };
  weightKg: number;
  detourKm: number;
  minutesAway: number;
  /** What the job costs in MINUTES — extra time to go and collect it, and the extra that carrying it then
   *  costs on top. The unit a driver actually spends, and the only one they can explain to a vehicle full
   *  of passengers. `deliverMin` is absent when the destination could not be placed. */
  collectMin?: number;
  deliverMin?: number;
  /** Server-composed sentence — already plain language, show it verbatim. */
  message: string;
  /** S34 — the freight offer's price + transparent breakdown (absent on a bag offer, which has no B + D·R·M). */
  price?: PriceBreakdown;
  /** What this job pays, all in — for BOTH kinds. Freight: the same as `price.total`. A bag: the handling
   *  fee plus the road. Read this for the headline figure; `price` is only the freight breakdown behind it. */
  earn?: number;
  /** BAGS ONLY — what that earning is made of, and what separates a bag worth a whole slot in the hold
   *  from one worth a fifth of it. */
  parcels?: number;
  fillPct?: number;
  /** CA6 — for a load that crosses a border: where to cross, what to carry, the limit. */
  border?: BorderAdviceView;
  createdAt: string;
  expiresAt: string;
  status: string;
}

/**
 * F3 — a load that is COMING but cannot be taken yet: a consolidation lot still filling at a co-op.
 *
 * Advisory only. It carries no offerId and no ref, on purpose: there is nothing to claim, and the shape
 * says so rather than relying on the screen to remember. A driver reads it to plan a return leg.
 */
export interface ExpectedLoadView {
  kind: 'consignment';
  code: string;
  natureCode: string;
  pickupLabel: string;
  pickupLocation?: { lat: number; lng: number };
  destLabel: string;
  weightKg: number;
  targetKg: number;
  fillPct: number;
  detourKm: number;
  minutesAway: number;
  /** The LATEST it goes to the marketplace — sooner if it fills first. */
  readyBy: string;
}

/** 2026-11-05 — parcels coming in at a shop on this road, for one next stop (pre-drop-off): to take on ahead. */
export interface AheadView {
  agentDid: string;
  shopName: string;
  /** 2026-12-09 — the name it was known by, within 90 days of a rename (P3): shown "formerly …" beside the name, and found by. */
  formerly?: string;
  hopKey: string;
  hopLabel: string;
  parcels: number;
  kg: number;
  /** Booked to be handed in, not at the counter yet. */
  booked: number;
  detourKm: number;
  minutesAway: number;
  /** Another driver took these on. */
  takenBy?: { driverDid: string; name: string };
  /** This driver took them on: promised (room held), or the bag given to them. */
  mine?: { promiseId: string; state: string };
}

export interface SuggestView {
  remainingCapacityKg: number;
  /** Bag spaces left in the hold, alongside the kilos. */
  remainingTotes?: number;
  offers: OfferView[];
  /** F3 — lots filling along this route: nothing to claim, everything to plan around. */
  expected?: ExpectedLoadView[];
  /** 2026-11-05 — parcels coming in at shops along this road, to take on ahead. */
  ahead?: AheadView[];
  /** REP4 — whether this driver's new loads are paused right now, so the pause note stays in sync with the offers. */
  freightPaused?: boolean;
}

export interface LoadBagView {
  moved: string[];
}

/** The road last said, kept on the phone per driver: "repeat my route" asks nobody for it. */
export interface SavedRoute {
  from: { lat: number; lng: number };
  to: { lat: number; lng: number };
  fromLabel: string;
  toLabel: string;
  /** 2026-12-03 — the saved route it was gone on from: repeated, it is gone on again — from where the phone is now. */
  tripId?: string;
}

/**
 * One thing drivers have reported on the road — the crowd-sourced constraint map, as a screen sees it.
 *
 * Mirrors the backend's ConstraintView exactly, identities and all: there are none. Who reported a bridge
 * never crosses the wire, so a screen can only ever show how MANY agree, never who.
 */
export interface RoadConstraint {
  constraintId: string;
  kind: string;
  at: { lat: number; lng: number };
  /** Metres for a height, kilograms for a limit. Absent where the kind has nothing to measure. */
  value?: number;
  note?: string;
  status: 'active' | 'disputed' | 'cleared';
  reportedAt: string;
  confirmations: number;
  refutations: number;
  /**
   * What each side actually said, in order, with no identities — and what they photographed.
   *
   * The counts above say how many; this says what. It was already on the wire and the driver's app simply
   * did not declare it, which is the quiet half of this defect class: nothing errors, the screen just
   * shows a number where there is a photograph of the bridge.
   */
  accounts?: RoadAccount[];
}

/** One driver's account of a hazard. No author, ever: see the server's ConstraintAccountView. */
export interface RoadAccount {
  at: string;
  stance: 'there' | 'gone';
  note?: string;
  /** A media id. Fetchable by any signed-in driver now that the photo has been posted to the map. */
  photoRef?: string;
}

/* ------------------------------------------------------------ F3: the run --
   A scheduled departure the fleet has rostered this driver onto, and the clock at each gate. */

/** One stop's clock, as the driver recorded it. Both times are the SERVER's — see the persona. */
export interface WaitingRecordView {
  where: 'loading' | 'delivery';
  arrivedAt: string;
  /** Absent while the driver is still standing there. */
  freeAt?: string;
  waitedMin: number;
  /** Minutes past the free window — the only ones that cost anything. */
  billableMin: number;
  amount: number;
  /** Who it lands on: the shipper at the collection gate, the consignee at delivery. */
  bearer: 'shipper' | 'consignee';
  waivedReason?: string;
}

export interface DepartureBookingView {
  bookingId: string;
  description: string;
  weightKg: number;
  volumeM3?: number;
  /** `delivered` is the ending: the goods came off the truck and the driver said so. */
  status: 'booked' | 'delivered' | 'cancelled';
  /** What the goods are — it decides which load-safety items the checklist asks for. */
  nature?: string;
  /** The server’s OWN lists, in the server’s own words. Never a second list made on the phone. */
  checklists?: { load: SafetyItem[]; unload: SafetyItem[] };
  loadSafety?: { confirmed: string[]; securementPhotoRef?: string; at: string };
  deliveredAt?: string;
  receivedBy?: string;
  waiting: WaitingRecordView[];
}

export interface DepartureView {
  departureId: string;
  lineName: string;
  company: string;
  originZone: string;
  destZone: string;
  leavesAt: string;
  status: 'open' | 'closed' | 'departed' | 'cancelled';
  /** What the fleet charges for being kept waiting. Absent means it does not charge. */
  waiting?: { freeMin: number; perHour: number };
  rate: { basis: string; amount: number; currency: string; minCharge?: number };
  bookings: DepartureBookingView[];
}

/**
 * What riding for themselves would take, for a driver who is in no fleet: whether the app offers it, and the
 * server's sentence when it does not; what they are cleared to ride; and where a courier can register, with the
 * company of ours that would contract them there (none where the network only matches).
 */
export interface RideAloneTerms {
  offered: boolean;
  why?: string;
  classes: string[];
  countries: Array<{ jurisdiction: string; companyName?: string }>;
  /** Anything heavier than a motorcycle on their licence: an ask, with their ID and licence, that staff decide. */
  check?: boolean;
  /** An ask already with staff, and what it asked for. */
  waiting?: { country: string; vehicleClass: string; plate: string; askedAt: string };
  /** Why the last ask was refused, in staff's words. */
  refused?: { reason: string; at: string };
  /** A truck's possible bodies, when a truck is among what they may ride. */
  bodies?: Array<{ id: string; label: string }>;
}
