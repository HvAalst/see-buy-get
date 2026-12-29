// Dispatch marketplace types (Compendium Ch 19 — opportunistic line-haul). A driver declares a route
// A→B; the platform offers full/aged totes (and bulk freight) that sit near that route, sized to the
// remaining capacity of the driver's coupled vehicle. The driver claims, ignores, or lets it lapse.

import { FreightTruckFlight } from './air-terminal.types';
import { FISCAL_EXEMPTIONS, type FiscalExemption } from './fiscal-codes';
import { ClientRef } from './business-client.types';
import { FreightRailGate } from './rail-leg.types';
import { FreightReleaseGate } from './air-release.types';
import type { FreightLiveAnimals } from './live-animals.types';
import { ContractRef } from './carriage-contract.types';
import { PlannedOn } from './fleet-plan.types';
import { OrderHandOn } from './fleet-partner.types';
import { BorderAdvice } from './border-rules.types';
import { HandoverPosition } from './handover-position';
import { LoadArrival, LoadCrossing, LoadPassageForDriver, LoadPassageView } from './load-passage.types';
import { LoadSealView, SEAL_STATES, SealToFind, type SealState } from './load-seal.types';
import { UnitHold } from './tamper.types';
import { HubAtStop, HubOpenNow } from './hub-contact.types';
import { SiteWeek } from './fleet-site.types';
import { HeldByAuthority, HeldOnTheWay } from './load-detention.types';
import { FreightOverdue, LoadLate } from './load-overdue';
import { FreightUntaken, UntakenLoad } from './load-untaken';
import { LoadPhoto } from './load-photos';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { GeoPoint } from './pudo.types';
import { CARGO_CLASS_CODES, CARGO_NATURES, CargoClass, CargoNature, EQUIPMENT, Equipment, VEHICLE_CAPABILITIES, VehicleCapability } from './cargo.types';
import { LoadWork, LoadWorkView } from './load-work.types';
import { HeldPay } from './pay-hold.types';
import { NowWithView } from './now-with.types';
import { TRUCK_SUBTYPES, TruckSubtype, VEHICLE_CLASSES, VehicleClass } from './fleet.config';
import { PACKAGING, type Packaging } from './packaging';
import { MARKINGS, PackageLine, PackageLineBrief, type Marking } from './packing';
import { OwnPackingList, OwnPackingListView } from './own-packing-list';
import { LabelCodes, LoadScans } from './package-scan';

/**
 * FB0b — how much the body derivation actually had to work with. Carried alongside the answer because the
 * whole point of the market series is that someone invests real money on it, and "we measured this load" and
 * "we guessed from its weight because nobody measured it" are not the same claim.
 */
export type BodyBasis =
  | 'measured' // dimensions AND weight were recorded — the derivation saw the load
  | 'weight-only'; // no dimensions on the record (a freight registered before FB0b, or a loose bulk load)

/** The body a load canonically needs, and the strength of the claim. Derived in freight-body.ts. */
export class DerivedBody {
  @ApiProperty({ enum: TRUCK_SUBTYPES })
  body: TruckSubtype;
  @ApiProperty({ enum: ['measured', 'weight-only'] })
  basis: BodyBasis;
}
import { SafetyItem, TempBand, TempReading } from './heavy-cargo';

/** The transparent price breakdown shown on an offer card — every term the driver can see and trust. */
export class PriceBreakdown {
  baseFee: number; // B — the flag-down / loading fee
  distanceKm: number; // D — deadhead + haul. The BILLED distance; the price is computed on this and only this.
  /**
   * FB0a — the two halves of D, kept apart instead of summed away.
   *
   * They add up to distanceKm and change no money: the price has always been charged on the total, and still
   * is. What was missing is the question an operator with a fixed asset actually asks — "how far do I run
   * EMPTY to earn this?" — which a single collapsed number cannot answer. Loaded km is also the only honest
   * denominator for a market series: an empty kilometre is cost, not work done.
   *
   * OPTIONAL because a breakdown is DURABLE — it is locked onto a freight at claim and outlives this slice.
   * A price locked before FB0a has no split, and there is no way to recover one from the total (any division
   * would be invention). Read them through `distanceSplit()`, which returns null rather than guessing.
   */
  deadheadKm?: number; // the empty run: where the vehicle is now → the pickup
  loadedKm?: number; // the paid run: pickup → dropoff
  ratePerKm: number; // R_base
  multiplier: number; // M — already clamped to the driver's bounds
  effectiveRate: number; // R_base × M
  total: number; // B + D × effectiveRate — the driver's earning (the offer price)
  /** 2026-12-23 — set only where these sums are NOT in the load's money: the driver's own, there being no rate between the two. */
  @ApiPropertyOptional() currency?: string;
}

/** 2026-12-23 — what SeeBuyGet pays a load's driver in another money than the load's, and the exchange rate it was changed at. */
export class DriverPay {
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  /** One of the load's money buys this much of `currency`: the market rate at the claim. */
  @ApiProperty() rate: number;
  /** When that rate was taken, and who said it. */
  @ApiProperty() rateAt: string;
  @ApiProperty() rateSource: string;
}

export class RoutePlan {
  from: GeoPoint;
  to: GeoPoint;
  departAt?: string;
}

export type ClaimableKind = 'tote' | 'freight';
// 'scheduled' — booked for a FUTURE pickup date; held out of the driver marketplace until due, then
// promoted to 'available' (the freight analogue of a tote that isn't full/aged yet).
/**
 * `ordered` — P1: an order placed under a standing contract with ONE fleet. It is that fleet's to plan and put on a
 * truck, and on no market: a status rather than a flag, so that every board, offer, nudge and market series — which
 * all read `available` — leaves it out without having to be told, including the ones written after this.
 */
/**
 * ONE LOAD OF AN ORDER THAT COMES IN SEVERAL.
 *
 * The user, 2026-10-06, on an order heavier than the largest truck: the office splits it, and the shipper is told.
 * The order is not replaced by something else: it BECOMES its first load, and a load is made for each of the rest.
 * Every load is an order in its own right — planned, put on a truck, signed for and tracked on its own — and each
 * carries this, so that anybody looking at one load sees the order it is part of and how many there are.
 */
export class LoadOf {
  /** The order as it was placed: the id and code of its first load. */
  rootId: string;
  rootCode: string;
  /** This load, and how many there are. */
  no: number;
  of: number;
  /** What the whole order weighs. */
  orderKg: number;
  /** When it was split, and by whom in the carrier's office. */
  at: string;
  by: string;
}

/**
 * THE CARRIER'S PLAN HAS THIS ORDER OUTSIDE THE WINDOW ITS SHIPPER ASKED FOR — as the shipper is shown it. About when
 * the plan has it at the door, the window as the plan read it, and by how much it misses: after it closes, or before
 * it opens (a day that leaves the truck no room to wait). A plan's time is an estimate, and the day can be planned
 * again; what is here is what the plan the carrier last accepted says.
 */
export class OutsideWindow {
  day: string;
  arrive: string;
  @ApiPropertyOptional() window?: string;
  @ApiPropertyOptional() lateMin?: number;
  @ApiPropertyOptional() earlyMin?: number;
}

/** About when the carrier's accepted plan has an order at the door, as its shipper is shown it. An estimate. */
export class PlannedAbout {
  day: string;
  arrive: string;
  /** The window the plan was made to, as it read it. */
  @ApiPropertyOptional() window?: string;
}

/**
 * WHY A PLAN LEFT AN ORDER OUT, as its shipper is told it — the carrier's own reasons, without the carrier's own
 * business: `room` the vehicles going out are full or the day is too short (a truck with no driver, or the carrier's own
 * site it is collected at closed that day, is the same thing to a shipper) · `closed` the shipper's own loading place
 * is closed that day by the hours it keeps · `fit` no vehicle going out can carry it as ordered · `heavy` heavier than the largest vehicle carries ·
 * `place` where it goes has no point on the map · `door` (2026-12-25) the place it goes to takes no goods that day, by the receiving
 * hours its receiver keeps.
 */
export const PLAN_LEFT_WHYS = ['room', 'fit', 'heavy', 'place', 'closed', 'door'] as const;
export type PlanLeftWhy = (typeof PLAN_LEFT_WHYS)[number];
export function shipperWhy(reason: string): PlanLeftWhy {
  if (reason === 'no_pin') return 'place';
  if (reason === 'too_heavy') return 'heavy';
  if (reason === 'no_truck_can_carry') return 'fit';
  if (reason === 'dock_closed') return 'closed';
  if (reason === 'door_closed') return 'door';
  return 'room';
}

/** The carrier's accepted plan for its day leaves this order on no vehicle — as its shipper is shown it. */
export class LeftOutOfPlan {
  day: string;
  @ApiProperty({ enum: PLAN_LEFT_WHYS }) why: PlanLeftWhy;
}

/**
 * WHERE A HANDOVER FELL AGAINST WHAT WAS ASKED — read at the handover, on the carrier's own clock, and KEPT: a
 * delivery's time is a fact of that day, and must not move when the fleet changes its clock or the shipper rewords
 * its window afterwards. Absent where the carrier had no clock that day: nothing was read, and nothing is claimed.
 */
export class DeliveryTiming {
  /** The carrier's time zone it was read on. */
  timeZone: string;
  /** The day and the time of the handover, on that clock. */
  day: string;
  at: string;
  /** Handed over on another day than it was ordered for: before it, or after it. */
  @ApiPropertyOptional({ enum: ['early', 'late'] }) otherDay?: 'early' | 'late';
  /** The window asked for, as it read at the handover. Absent: none was asked for, or it was not written as hours. */
  @ApiPropertyOptional() window?: string;
  /** Minutes after the window closed, or before it opened. Neither, with a window and on its day: inside it. */
  @ApiPropertyOptional() lateMin?: number;
  @ApiPropertyOptional() earlyMin?: number;
}

/**
 * WHAT IS WRONG WITH AN ORDER'S TIMING, from the least to the worst: `unplanned` — its day has begun and it is on no
 * vehicle (in no accepted plan, on no driver) · `hour` — the hour its plan had it at the door has passed · `day` — the
 * day it was ordered for has gone.
 */
export const RUNNING_LATE = ['unplanned', 'hour', 'day'] as const;
export type RunningLate = (typeof RUNNING_LATE)[number];
/** The two of them a tracking page says: that it is on no vehicle yet is between the shipper and the carrier. */
export const TRACK_LATE = ['hour', 'day'] as const;
export type TrackLate = (typeof TRACK_LATE)[number];

/** A load as the tracking page lists it beside the others of its order. */
export class TrackLoad {
  no: number;
  code: string;
  weightKg: number;
  @ApiProperty({ enum: ['scheduled', 'available', 'ordered', 'claimed', 'in_transit', 'delivered', 'refused', 'cancelled'] }) status: 'scheduled' | 'available' | 'ordered' | 'claimed' | 'in_transit' | 'delivered' | 'refused' | 'cancelled';
}

/** What splitting an order, or putting it back together, answers with: its loads as they now stand. */
export class OrderLoad {
  freightId: string;
  code: string;
  weightKg: number;
  no: number;
  of: number;
}
export class OrderLoads {
  @ApiProperty({ type: [OrderLoad] }) loads: OrderLoad[];
}

/** `refused`: refused at the door, and closed once the sender decided — or the deadline did (FreightRefusal). Terminal. */
export const FREIGHT_STATUSES = ['scheduled', 'available', 'ordered', 'claimed', 'in_transit', 'delivered', 'refused', 'cancelled'] as const;
export type FreightStatus = (typeof FREIGHT_STATUSES)[number];

/** FP3b — a delivery the driver could not make: they were there, the goods were not handed over, and why. */
// 2026-11-15 — and `no_code`: the receiver does not have the delivery code (the code sent again, the sender asked to say it arrived).
export const DELIVERY_FAILURES = ['absent', 'refused', 'unreachable', 'no_code'] as const;
export type DeliveryFailure = (typeof DELIVERY_FAILURES)[number];
/**
 * 2026-12-25 — AT THE DOOR OF A RECEIVING PLACE, AT AN ATTEMPT: whether the driver was there inside the hours the place keeps for
 * receiving goods, and that day's hours on its own clock — written at that moment, so a later change of hours cannot rewrite it.
 * It is the fact behind who pays for goods that came back.
 */
export class DeliveryAttemptDoor {
  inside!: boolean;
  /** That day's hours (HH:MM). Absent: a day it keeps closed, or a day it takes goods at any hour. */
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() to?: string;
}

export class FreightDeliveryAttempt {
  @ApiProperty({ enum: DELIVERY_FAILURES })
  outcome: DeliveryFailure;
  note?: string;
  at: string;
  by?: string;
  /** 2026-11-10 — where the driver's phone was at the door, and how far from the place of delivery. */
  @ApiPropertyOptional({ type: HandoverPosition }) position?: HandoverPosition;
  /** 2026-12-25 — inside or outside the receiving hours the place keeps. Absent where it keeps none, or its clock cannot be said. */
  @ApiPropertyOptional({ type: DeliveryAttemptDoor }) door?: DeliveryAttemptDoor;
}

/**
 * REFUSED AT THE DOOR (the user, 2026-10-27). The sender decides what happens to the goods and pays the way — as CMR has
 * it, the carrier follows the sender's instructions and is paid for them: back to where they were picked up, to another
 * place the sender names, or given up. The driver holding them carries them, as a NEW load with its own note and custody;
 * the load they were refused on closes as refused, with the reason. With no answer in 48 hours they go back to where they
 * were picked up, at the sender's cost — and the sender is told before. Given up, the receiver may keep them if it will;
 * otherwise the carrier disposes of them, any cost of that the sender's, and nothing more is kept.
 */
export const REFUSAL_CHOICES = ['back', 'elsewhere', 'give_up'] as const;
export type RefusalChoice = (typeof REFUSAL_CHOICES)[number];
/** How long a sender has to decide; and how long before the end of that it is told what happens with no answer. */
export const REFUSAL_DECIDE_H = 48;
export const REFUSAL_REMIND_H = 12;

/**
 * A SHIPPER BILLED FROM WHAT IT PAID FIRST (2026-10-27): a person whose load to their own door was paid by mobile money
 * before it was posted. Registered at boot by the service that holds those payments (PersonDoorService), as the funding
 * payers are: dispatch bills and gives back through it, and knows nothing of the money behind it.
 */
export interface PrepaidShipper {
  /** Whether this load was paid for first, so is billed through here. */
  owns(f: Freight): boolean;
  /** 2026-11-15 — after delivery, the protocol gave the carriage price back: given back to the person, the bill reversed. */
  refundCarriage?(f: Freight, charged: { gross: number; tax: number; provision: number }, why: string): void;
  /** …and who paid for it. */
  payerOf?(f: Freight): string | undefined;
  /** Bill the driver's price, gross, out of what was paid first. True where it covered it. */
  bill(f: Freight, bill: { gross: number; tax: number; provision: number }): boolean;
  /** Give back exactly what was billed: the load went back on the board, or was withdrawn. */
  giveBack(f: Freight, charged: { gross: number; tax: number; provision: number }, why: string): void;
  /** 2026-11-25 (route plan part 9b, step 2) — the driver's pay was just owed, to this payee: it may be paid from what was paid first. */
  roadPaid?(f: Freight, payee: { payeeDid: string; entityId: string }, amount: number): void;
  /**
   * 2026-11-26 — asked of an OPEN load, before anybody paid: would this driver's pay go straight to its own Mollie account? Not
   * yet — `connect` (the courier connects its own) or `office` (the fleet it drives for does). Nothing where it would, or where
   * it never could.
   */
  mollieFirst?(f: Freight, driverDid: string): 'connect' | 'office' | undefined;
}

/** One load, by its id and its code: a return and the load its goods were refused on point at each other. */
export class FreightLink {
  freightId: string;
  code: string;
}

/**
 * A STORE'S PARCEL CALLED OFF AT A HUB, GOING BACK TO THE STORE'S OWN DOOR (the user, 2026-10-27: "As a load to its door"):
 * the load that carries it — the parcel, the hub it waits at, and when the hub handed it to the driver who took the load,
 * by their pass. Until then the driver cannot take the load over: the box is the hub's to hand on.
 */
export class FreightBringsBack {
  parcelId: string;
  atMdpId: string;
  hubName: string;
  @ApiPropertyOptional() handedAt?: string;
  /** Who at the hub handed it over. */
  @ApiPropertyOptional() handedBy?: string;
  /** When the store was told no driver had taken it yet (DOOR_LOAD_REMIND_H after it was posted). Once. */
  @ApiPropertyOptional() remindedAt?: string;
}

/**
 * A BUSINESS'S PARCEL GOING ON TO ITS OWN DOOR (the user, 2026-10-29: "At the nearest shop"): the shop it waits at, and
 * whether the shop has handed it to the driver who took this load — by their pass, to nobody else.
 */
export class FreightDeliversParcel {
  parcelId: string;
  atShopDid: string;
  shopName: string;
  @ApiPropertyOptional() handedAt?: string;
  /** Who at the shop handed it over. */
  @ApiPropertyOptional() handedBy?: string;
}

/** The same, as its driver reads it: where to collect the box, and whether the hub has handed it over yet. */
export class FreightCollectAtHub {
  parcelId: string;
  hubName: string;
  handed: boolean;
}

/** What the sender decided — or, with no answer in time, what the deadline did: back to where they were picked up. */
export class FreightRefusalDecision {
  @ApiProperty({ enum: REFUSAL_CHOICES }) choice: RefusalChoice;
  at: string;
  /** The sender's account. Absent where the deadline decided. */
  @ApiPropertyOptional() by?: string;
  /** Nobody answered within the 48 hours. */
  @ApiPropertyOptional() byDeadline?: boolean;
  /** Where the goods go. Absent where they were given up. */
  @ApiPropertyOptional() destLabel?: string;
  @ApiPropertyOptional({ type: GeoPoint }) destLocation?: GeoPoint;
  /** The new load they travel on. */
  @ApiPropertyOptional({ type: FreightLink }) returnLeg?: FreightLink;
}

/** A PART refused at the handover (2026-10-27): how many packages, of how many the note counts. The rest was delivered. */
export class FreightRefusalPart {
  packages: number;
  of: number;
}

/** On the tracking page: refused at the door, and — once decided — the load the goods went back on, or that they were given up. */
export class FreightTrackRefused {
  at: string;
  @ApiPropertyOptional({ enum: REFUSAL_CHOICES }) choice?: RefusalChoice;
  @ApiPropertyOptional() returnCode?: string;
  /** Only a part was refused: the rest was delivered. */
  @ApiPropertyOptional({ type: FreightRefusalPart }) part?: FreightRefusalPart;
}

export class FreightRefusal {
  /** When the driver wrote it down at the door, and the receiver's reason as the driver wrote it. */
  at: string;
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() note?: string;
  /** By when the sender decides. After it the goods go back to where they were picked up, at the sender's cost. */
  decideBy: string;
  /** When the sender was told what happens with no answer. */
  @ApiPropertyOptional() remindedAt?: string;
  @ApiPropertyOptional({ type: FreightRefusalDecision }) decision?: FreightRefusalDecision;
  /** Only a part was refused, at the handover: the load was delivered, and these packages stay with the driver. */
  @ApiPropertyOptional({ type: FreightRefusalPart }) part?: FreightRefusalPart;
}

/** The answer to the sender's decision: the load as it closed, and what was decided. */
export class RefusalDecidedView {
  freightId: string;
  code: string;
  @ApiProperty({ enum: FREIGHT_STATUSES }) status: FreightStatus;
  @ApiProperty({ type: FreightRefusal }) refusal: FreightRefusal;
}

/**
 * FP7 — the sender's instructions: CMR box 13. Free text for the door ("call Joseph on arrival", "gate on the
 * north side"), plus the two things something else has to ACT on and so are fields of their own: a contact the
 * driver can dial, and a delivery window the office can dispatch against. The phone is a field so it can be
 * redacted from the public tracking page — free text cannot be.
 */
export class FreightInstructions {
  text?: string;
  contactName?: string;
  contactPhone?: string;
  deliveryWindow?: string;
  at: string;
  by?: string;
}

/**
 * 2026-12-22 — OUR LABEL ON EACH PACKAGE, as the sender chose (the owner: "a load only has a CMR, but if it travels as a small
 * package … and the driver gets confused which parcel he has to give to whom, the sender may want to include a label as well").
 * Who switched it on, and when. The sender's to change until the goods are taken over; then it is what the note says.
 */
export class FreightLabelled {
  at: string;
  by: string;
}

/**
 * 2026-12-24 — …OR ANOTHER WAY OF TELLING THE PACKAGES APART (the owner: "Common is to write the receiver name on the packages or more
 * advanced that companies put their packing list or even a label per pallet"): the receiver's name written on each, or the sender's own
 * labels. Said to the driver and on the note as our label is; one of the three, or none.
 */
export class FreightMarked {
  @ApiProperty({ enum: ['name', 'own'] }) how: 'name' | 'own';
  at: string;
  by: string;
}

/** The sender's answer to the carrier's reservations at taking over (CMR Art. 8(2)). */
export class ReservationAnswer {
  agreed: boolean;
  @ApiPropertyOptional() note?: string;
  /**
   * The name of who answered. Always kept; 2026-12-08 — left out of the sender's copy where SeeBuyGet staff answered for it
   * (load-shown.ts): `byStaff` says so instead, and the Business app says "SeeBuyGet staff".
   */
  @ApiPropertyOptional() by?: string;
  /** SeeBuyGet staff answered for the sender (from the sign-in that did it, never a typed field). */
  @ApiPropertyOptional() byStaff?: boolean;
  at: string;
}

/** An amount and its money, as the sender declared it. */
export class FreightAmount {
  amount: number;
  currency: string;
}

/**
 * 2026-12-22 — CMR box 1 for a PERSON's load (Art. 6(1)(b)): the sender's name and address as they confirmed them for this load,
 * from their own Settings or changed for it. A business, a shop or a store is named from its own record instead.
 */
export class FreightSender {
  name: string;
  @ApiPropertyOptional() address?: string;
}

/** CMR box 2 (Art. 6(1)(e)) — who receives the goods, as the sender named them: the consignee of the note. */
export class FreightConsignee {
  name: string;
  @ApiPropertyOptional() address?: string;
}

/**
 * CMR box 9 (Art. 6(1)(f)) — DANGEROUS GOODS BY THEIR GENERALLY RECOGNISED DESCRIPTION: the UN number, the proper shipping
 * name, the class and the packing group, as the sender declares them. The sender's own declaration, never ours: SeeBuyGet
 * classifies nothing.
 */
export class FreightDangerous {
  /** UN and four digits: UN1263 for paint. */
  unNumber: string;
  properShippingName: string;
  hazardClass: string;
  @ApiPropertyOptional() packingGroup?: string;
}

/** FP7 — a "subsequent instruction" (CMR practice): given while the goods are on the road, appended never overwritten. */
export class FreightInstructionAmendment {
  text: string;
  at: string;
  by?: string;
}

/** FP7 — the instructions as the driver, the sender and the office read them. */
export class FreightInstructionsView {
  text?: string;
  contactName?: string;
  contactPhone?: string;
  deliveryWindow?: string;
  at?: string;
  @ApiPropertyOptional({ type: [FreightInstructionAmendment] }) amendments?: Array<Pick<FreightInstructionAmendment, 'text' | 'at'>>;
}

/** FP3b — what the sender says went wrong with a delivered load. */
// 2026-11-15 — and `wrong`: not what was sent, as a driver notes it at the door (the hold's protocol, H2).
export const FREIGHT_CLAIM_KINDS = ['damaged', 'short', 'not_received', 'wrong'] as const;
export type FreightClaimKind = (typeof FREIGHT_CLAIM_KINDS)[number];
export const FREIGHT_CLAIM_DECISIONS = ['upheld', 'partly_upheld', 'rejected'] as const;
/**
 * `report_only` is not a fourth thing staff may answer. It is what a claim ends in where the company that billed
 * the load has stated no cover — or nobody of ours billed it at all — and so nothing of ours pays: nobody of the
 * network decides it, and the consignment note, frozen with the claim on it, is the damage claim report. The user,
 * 2026-10-13: "the rule holds for freight too."
 */
export type FreightClaimDecision = (typeof FREIGHT_CLAIM_DECISIONS)[number] | 'report_only';

/**
 * FP3b — the claim against a delivered load. The freight analogue of the parcel's DisputeCase, with one
 * difference that matters: a freight has no declared cover, so an award can only come from the provision the
 * sender's charge carried — and where nobody was billed through the network there is nothing to award from,
 * only a decision with a reason.
 */
export class FreightClaim {
  state: 'open' | 'resolved';
  @ApiProperty({ enum: FREIGHT_CLAIM_KINDS })
  kind: FreightClaimKind;
  description: string;
  photoRef?: string;
  raisedBy: string;
  raisedAt: string;
  @ApiPropertyOptional({ enum: FREIGHT_CLAIM_DECISIONS })
  decision?: FreightClaimDecision;
  award?: number;
  note?: string;
  /** Who of staff decided it: staff's alone — never in the sender's copy of its load (load-shown.ts postedRowShown). */
  decidedBy?: string;
  decidedAt?: string;
  funding?: { fromProvision: number; fromExpense: number };
  paidTo?: { kind: 'vendor' | 'between_parties'; id?: string };
  /** As a party reads it: whether the sender's side or the business the load was sent to made it. Not kept: derived. */
  @ApiPropertyOptional({ enum: ['sender', 'receiver'] }) by?: 'sender' | 'receiver';
}

/**
 * D9 (assessment.html; the user, 2026-10-25: "Yes, A then B") — WHAT THE RECEIVER FOUND AT THE HANDOVER that is not as
 * the note says. The delivery is accepted, and what was not right is written on the same note, beside the receiver's
 * name, at the moment of the signature — as the CMR has the consignee's reservations at delivery (art. 30). Counted in
 * packages, the handling units the note counts (D5), never item lines:
 *   short   — fewer packages came than the note says
 *   over    — more came than the note says
 *   damaged — came damaged; with a photograph, always
 *   wrong   — came, and are not the goods the note describes
 *   refused — came, and the receiver would not take them (the user, 2026-10-27: "Refusal rules, for the part"): the rest is
 *             delivered and signed for, these stay with the driver, and the sender decides what happens to them as for goods
 *             refused whole — within 48 hours, carried on by the same driver as a new load. Only against the note's own count.
 * The receiver's own words go where they always went: the remarks beside the name.
 */
export const RECEIVING_EXCEPTIONS = ['short', 'over', 'damaged', 'wrong', 'refused'] as const;
export type ReceivingExceptionKind = (typeof RECEIVING_EXCEPTIONS)[number];

export class ReceivingException {
  @ApiProperty({ enum: RECEIVING_EXCEPTIONS }) kind: ReceivingExceptionKind;
  /** How many packages. */
  count: number;
  /** Photographs of it, taken at the door: at least one of damaged goods. */
  @ApiPropertyOptional({ type: [String] }) photoRefs?: string[];
}

/** The same, as a party to the load reads it: how many photographs are on the note, never their references. */
export class ReceivingExceptionView {
  @ApiProperty({ enum: RECEIVING_EXCEPTIONS }) kind: ReceivingExceptionKind;
  count: number;
  photos: number;
}

/**
 * FP3 — proof of delivery, box 24 of the consignment note: who took the goods in, the driver's photo of them as put down,
 * what the receiver said about them — and (D9) what the receiver found not as the note says. Without it "delivered" is
 * only the driver's word.
 */
export class ProofOfDelivery {
  receiverName: string;
  @ApiPropertyOptional() photoRef?: string;
  @ApiPropertyOptional() remarks?: string;
  at: string;
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional({ type: [ReceivingException] }) exceptions?: ReceivingException[];
  /** 2026-11-10 — where the driver's phone was when the goods were handed over, and how far from the place of delivery. */
  @ApiPropertyOptional({ type: HandoverPosition }) position?: HandoverPosition;
}

/** A bulk/dedicated freight job (sugar/cement, or a P4+ order diverted out of the PUDO network) — trucks
 *  only, never via MDP. Same marketplace as totes. */
/**
 * A RELOAD: the goods moved to another of the carrier's vehicles after the one carrying them broke down. Written on the
 * consignment note — box 18, the carrier's observations — and kept nowhere else (the user, 2026-10-16: "can be written
 * on the consignment note only"). Before the goods were taken over it is only a change of the truck coming for them,
 * and the note says nothing of it.
 */
export class FreightReload {
  at: string;
  /** The goods were aboard (taken over) when they moved; otherwise the truck coming to collect them changed. */
  aboard: boolean;
  fromPlate: string;
  toVehicleId: string;
  toPlate: string;
  toVehicleClass: string;
  toDriverName: string;
  /** The breakdown it followed. */
  breakdownId: string;
  /** The two drivers at the vehicle together, proven by the code of the one handing over — or the carrier's office's word. */
  @ApiProperty({ enum: ['pass', 'office'] }) proof: 'pass' | 'office';
  /** Who recorded it: the driver who took the goods over, or the office. */
  by: string;
  @ApiPropertyOptional({ type: GeoPoint }) location?: GeoPoint;
}

/** The trail: a load taken over or delivered, anchored in the chain as it was kept. */
export class CustodyAnchor {
  @ApiProperty({ enum: ['picked_up', 'delivered'] }) step!: 'picked_up' | 'delivered';
  txId!: string;
}

/** Round 40 — one point of the 7-point inspection at pickup, and the photograph of it. */
export class InspectedPoint {
  @ApiProperty({ enum: ['front_wall', 'left_side', 'right_side', 'floor', 'roof', 'doors', 'undercarriage'] }) point!: string;
  photoRef!: string;
}

/** Round 40 — the 7-point inspection of a container or closed body, done at pickup of a load that crosses a border. */
export class LoadInspection {
  @ApiProperty({ enum: ['container', 'closed'] }) kind!: 'container' | 'closed';
  @ApiProperty({ type: [InspectedPoint] }) points!: InspectedPoint[];
  at!: string;
  by?: string;
}

/** The business goods are addressed to, at which of its receiving points — as it was when the load was posted. */
export class InboundReceiver {
  entityId: string;
  siteId: string;
  /** The business's name, and the place's: what the supplier was shown, and what goes on the note. */
  name: string;
  siteName: string;
  /** 2026-11-09 — the business's GLN and its place's, as they were when the load was posted: on the note and the labels. */
  gln?: string;
  siteGln?: string;
}

/**
 * A LOAD SETTLED BETWEEN THE PARTIES, PAID (the user, 2026-10-27: "Driver ticks 'paid'"): the carrier says the shipper paid it the
 * price agreed here, and when. Their word, on the record for both sides; no money moved through SeeBuyGet.
 */
export class PaidDirect {
  at: string;
  /** The price agreed here: what the carrier says it was paid. */
  amount: number;
  @ApiPropertyOptional() currency?: string;
  /**
   * Who said so: the driver it was on, or the office of the fleet that carried it — or Mollie, which confirmed the payment
   * itself (2026-11-19, the payments plan, part 2): not anybody's word.
   */
  @ApiProperty({ enum: ['driver', 'office', 'mollie'] }) by: 'driver' | 'office' | 'mollie';
  /** Mollie's own id for the payment (tr_…), where Mollie confirmed it. */
  @ApiPropertyOptional() reference?: string;
}

/** Delivered, and the carrier says the shipper has NOT paid the price agreed yet: when, and who said so (2026-10-27). */
export class NotPaidDirect {
  at: string;
  @ApiProperty({ enum: ['driver', 'office'] }) by: 'driver' | 'office';
}

/**
 * BOTH SIDES HEARD (the user, 2026-10-27: "build the shipper answer as a fair principle"): a driver said NOT paid, and the
 * shipper answers that it paid — with a reference that can be checked, and when. Its word beside the driver's; we judge neither.
 */
export class PaidDirectAnswer {
  at: string;
  /** An M-Pesa code, a bank reference, or when and to whom cash was handed. */
  reference: string;
  /** Who in the shipper answered, where its people share one account. */
  @ApiPropertyOptional() byName?: string;
}

/** 2026-11-01 — a load's end at an airline's cargo terminal: which side, the waybill, the airline, the handler, the pieces. */
export class FreightAirTerminal {
  @ApiProperty({ enum: ['acceptance', 'collection'] }) side: 'acceptance' | 'collection';
  @ApiProperty() awb: string;
  @ApiProperty() airline: string;
  @ApiProperty() handler: string;
  @ApiProperty() pieces: number;
  /** Collection: the days the law gives to complain to the airline about damage, where a convention sets them. */
  @ApiPropertyOptional() complainDays?: number;
}

/** 2026-11-22 — a load to another EU country, with no customs (BG-2): which two, and when its poster said it holds no alcohol,
 *  tobacco, medicines or weapons. */
export class FreightWithinUnion {
  @ApiProperty({ enum: ['EU'] }) union: 'EU';
  @ApiProperty() fromCountry: string;
  @ApiProperty() toCountry: string;
  @ApiProperty() saidNoneAt: string;
}

/** 2026-11-23 — a code Romania or Bulgaria follows goods by (fiscal-codes.ts), or its sender's word, with why, that none is needed. */
export class FreightFiscalCode {
  @ApiProperty({ enum: ['RO', 'BG'] }) country: 'RO' | 'BG';
  @ApiProperty({ enum: ['UIT', 'UTN'] }) kind: 'UIT' | 'UTN';
  @ApiPropertyOptional() code?: string;
  /** Romania: the day the transport was declared to start; Bulgaria: the day the UTN was issued. */
  @ApiPropertyOptional() from?: string;
  /** The last calendar day the code may be used, in that country's time. */
  @ApiPropertyOptional() validThrough?: string;
  @ApiPropertyOptional({ enum: FISCAL_EXEMPTIONS }) exempt?: FiscalExemption;
  @ApiProperty() saidAt: string;
  @ApiPropertyOptional() saidBy?: string;
}

/** 2026-11-24 — the sender's certification that its codes, or its reasons for none, are accurate (CMR art. 7 and 11). */
export class FreightFiscalIndemnity {
  @ApiProperty() at: string;
  @ApiPropertyOptional() by?: string;
}

/** 2026-11-30 — a national rule that was not enforced when this load was accepted: which, how, and when (national-rules.ts). */
export class FreightRuleMark {
  @ApiProperty() rule: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: ['warn', 'hold'] }) state: 'warn' | 'hold';
  @ApiProperty() at: string;
}

/** …as a driver or the sender reads it: the code, its last day and the moment it stops, or why none is needed; its state now. */
export class FiscalCodeCard {
  @ApiProperty({ enum: ['RO', 'BG'] }) country: 'RO' | 'BG';
  @ApiProperty({ enum: ['UIT', 'UTN'] }) kind: 'UIT' | 'UTN';
  @ApiPropertyOptional() code?: string;
  @ApiPropertyOptional() validThrough?: string;
  /** 2026-11-24 — the last millisecond of its last day, in its country's time. */
  @ApiPropertyOptional() expiresAt?: string;
  /** 2026-11-24 — still good, running out within 24 hours, or run out. */
  @ApiPropertyOptional({ enum: ['valid', 'expiring_soon', 'expired'] }) status?: 'valid' | 'expiring_soon' | 'expired';
  @ApiPropertyOptional({ enum: FISCAL_EXEMPTIONS }) exempt?: FiscalExemption;
}

export class Freight {
  freightId: string;
  code: string; // human-readable reference
  description: string;
  pickupLocation: GeoPoint;
  pickupLabel: string;
  destLabel: string;
  destLocation?: GeoPoint;
  weightKg: number;
  // FB0b — the load's own measured facts, KEPT this time. Dimensions were accepted at registration, used to
  // classify the cargo, and then dropped on the floor, which is why "does this fit a flatbed rather than a box
  // body" has never been answerable. Optional because loose bulk genuinely has no dimensions, and because a
  // freight registered before FB0b has none — such a load derives its body from weight alone and SAYS SO
  // (DerivedBody.basis), rather than being quietly counted as measured.
  // The explicit @ApiPropertyOptional is load-bearing: @nestjs/swagger cannot read a fixed-length TUPLE type
  // and reports it as a false circular dependency on this very property (the same failure mode as an inline
  // Array<{}> response prop — see the S33b/DT notes). Describing it as a 3-number array fixes the emitter and
  // documents the length the type already enforces.
  @ApiPropertyOptional({ type: [Number], minItems: 3, maxItems: 3, description: 'Length, width, height in cm (orientation-free)' })
  dimensionsCm?: [number, number, number];
  /**
   * HOW TALL THE LOAD STANDS ON A DECK, in metres — the half the bridge map never had.
   *
   * `dimensionsCm` cannot answer this: it is orientation-free by design, so nothing can tell which of the
   * three numbers is the height. Dispatch has carried a comment since the hazard map shipped explaining
   * why it passed NO height at all — "a 4.0 m load is 5.2 m on a flatbed and 4.4 m on a lowboy" — and
   * this is one of the two numbers that comment was waiting for. The other is the vehicle's deck.
   *
   * Absent means unknown, and unknown stays HEIGHT_UNKNOWN against a low bridge rather than becoming a
   * pass. A 40ft high-cube sets it from the container catalogue; an open top sets it from the declared
   * cargo height, because the box's own figure is the floor the cargo sits on.
   */
  @ApiPropertyOptional()
  heightM?: number;
  /** Can the load be split into two smaller ones? The single most decision-changing fact about anything
   *  oversize: a divisible 30 t is two ordinary trips, an indivisible 30 t is a low-loader and a permit. */
  indivisible?: boolean;
  /** The minter's own body pick. ADVISORY — shown, compared and counted, NEVER used to filter (user, 2026-08-30).
   *  A shop clerk booking a walk-up cannot reliably tell a skeletal from a flatbed, and a binding wrong pick
   *  would invisibly exclude the one operator who could have taken the load. Where it disagrees with the
   *  derived body, that disagreement is itself a market signal worth reporting. */
  @ApiPropertyOptional({ enum: TRUCK_SUBTYPES })
  bodyHint?: TruckSubtype;
  /** Bodies the SHIPPER rules out — theft risk, an insurer's wording, a customer's requirement. A PREFERENCE,
   *  and typed as one: the board says "the shipper ruled out open bodies", never dressing it up as physics. */
  @ApiPropertyOptional({ enum: TRUCK_SUBTYPES, isArray: true })
  excludedBodies?: TruckSubtype[];
  /** FB0b — the body this load canonically needs, STAMPED at registration (and the basis it was derived on).
   *  Frozen rather than computed on read for the same reason a price is frozen at claim: "kilometres of
   *  flatbed offered in 2026" must not change when someone tunes a threshold in 2027. Absent on a pre-FB0b
   *  freight, which is derived live and reports itself as weight-only. */
  bodyDerived?: DerivedBody;
  fragile: boolean;
  /**
   * FB5 — how the goods are PRESENTED for handling, which is what decides the body and the kit.
   *
   * Recorded per consignment rather than inferred from the commodity, because the same commodity is handled
   * completely differently from place to place (user, 2026-08-30): sugar is poured into a food-grade bulk
   * trailer in Holland and stacked in sacks on a flatbed in Kenya. A rule keyed on "is it sugar" gets one of
   * those two wrong wherever it is deployed.
   */
  @ApiPropertyOptional({ enum: PACKAGING })
  packaging?: Packaging;
  /**
   * How many packages the load is (CMR box 7), when the shipper said. Each gets a label; under a shipper's GS1 company
   * prefix, each also gets an SSCC (shipper-codes.service.ts). Absent: not stated.
   */
  packages?: number;
  /** 2026-12-24 — what the packages are, a line for each kind and weight (packing.ts): their count and weight are the load's. */
  @ApiPropertyOptional({ type: [PackageLine] }) packageLines?: PackageLine[];
  /** 2026-12-24 — the packing list its sender already had, attached to it (own-packing-list.ts): until the goods are taken over. */
  @ApiPropertyOptional({ type: OwnPackingList }) ownPackingList?: OwnPackingList;
  /** 2026-12-24 — the labels the driver scanned as the goods changed hands (package-scan.ts). */
  @ApiPropertyOptional({ type: LoadScans }) scans?: LoadScans;
  /** …and what they were before its carrier split the order into several loads: which load has which is not known. Restored when put back together. */
  @ApiPropertyOptional() unsplit?: { packages?: number; packageLines?: PackageLine[] };
  /**
   * DERIVED from packaging (`loose`), and kept because vehicle matching is written against it.
   *
   * It used to be the stored truth and it meant two opposite things — "loose, it tips or augers" in the body
   * derivation, "sugar/cement bags" in the vehicle spec. It now has exactly one meaning, the loose one, which
   * is what `Vehicle.carriesBulk` and the board's NO_BULK_BODY blocker already assumed.
   */
  bulk: boolean;
  // S32 — the freight's cargo model, so it matches vehicles like a tote does: class (drives required
  // equipment), primary nature (drives required vehicle capability), and the resolved requirements a
  // claiming vehicle must satisfy. `shipperDid` links the originator (a vendor whose P4+ order was diverted).
  // These three enums predate FB0c and were emitting into the contract as bare, typeless objects: a string
  // UNION has no runtime type for the emitter to read, so every generated client saw `cargoClass: object`.
  // Named here (with status and paidStatus below) because the board is about to be built against this
  // contract, and a screen cannot switch on a field whose values the types do not know.
  @ApiProperty({ enum: CARGO_CLASS_CODES })
  cargoClass: CargoClass;
  @ApiProperty({ enum: CARGO_NATURES })
  natureCode: CargoNature;
  requiredCapabilities: VehicleCapability[];
  requiredEquipment: Equipment[];
  /** S32c — the ends whose SITE cannot handle this cargo (no qualifying load/unload equipment on hand). An
   *  ADVISORY flag ("arrange a forklift at the destination"), not a block — a Local Admin resolves it. Empty
   *  when both ends are equipped (or their equipment is unknown, e.g. a bulletin freight with only geo labels). */
  equipmentGaps: Array<'origin' | 'dest'>;
  shipperDid?: string;
  /**
   * WHICH COMPANY SOLD THIS LOAD, where its shipper has none of its own to say so: a person paying first for a load to their
   * own door (2026-10-27) — the company of the country its hub is in. Its fee, its tax and its cover price the load.
   */
  @ApiPropertyOptional() sellerEntityId?: string;
  /** CA6 — the country at each end, where it is known (a shop's), so the rules of crossing can be asked. */
  @ApiPropertyOptional() pickupCountry?: string;
  @ApiPropertyOptional() destCountry?: string;
  @ApiPropertyOptional({ type: FreightWithinUnion }) withinUnion?: FreightWithinUnion;
  /** 2026-11-23 — taken over or delivered in Romania or Bulgaria: its UIT or UTN, or its sender's word that none is needed. */
  @ApiPropertyOptional({ type: [FreightFiscalCode] }) fiscalCodes?: FreightFiscalCode[];
  /** …and the ones a new code replaced, kept. */
  @ApiPropertyOptional({ type: [FreightFiscalCode] }) fiscalCodesBefore?: FreightFiscalCode[];
  /** 2026-11-24 — the sender's certification of them, and which codes' end its people were already told of. */
  @ApiPropertyOptional({ type: FreightFiscalIndemnity }) fiscalIndemnity?: FreightFiscalIndemnity;
  /** 2026-12-09 — S7: made by staff, who give no sender's word: it waits for the sender's own before it is taken over. */
  @ApiPropertyOptional() fiscalWordAwaited?: boolean;
  /** 2026-12-22 — the sender put our label on each package (FreightLabelled): named on the note, told to the driver. */
  @ApiPropertyOptional({ type: FreightLabelled }) labelled?: FreightLabelled;
  /** 2026-12-24 — …or its packages are told apart another way: the receiver's name on each, or the sender's own labels. */
  @ApiPropertyOptional({ type: FreightMarked }) marked?: FreightMarked;
  @ApiPropertyOptional({ type: [String] }) fiscalTold?: string[];
  /** 2026-11-30 — the national rules that were set aside when it was accepted: kept, and printed on its note. */
  @ApiPropertyOptional({ type: [FreightRuleMark] }) ruleMarks?: FreightRuleMark[];
  /**
   * FP2 — WHO took the goods over and IN WHAT, fixed at pickup for the consignment note. Read live it would follow
   * the driver's later shifts; a note must name the vehicle that carried this load.
   */
  @ApiPropertyOptional() carriage?: { vehicleId: string; plate: string; vehicleClass: string; driverDid: string; managerDid?: string; at: string };
  /**
   * Moved to other vehicles of the carrier after a breakdown, oldest first: what the consignment note writes in box 18.
   * The vehicle the goods are in now is the last one moved to while aboard; the one they were taken over in stays on
   * `carriage`, as the note's carrier box says.
   */
  @ApiPropertyOptional({ type: () => [FreightReload] }) reloads?: FreightReload[];
  /** FP3 — proof of delivery: box 24 of the consignment note (ProofOfDelivery). */
  @ApiPropertyOptional({ type: ProofOfDelivery }) proofOfDelivery?: ProofOfDelivery;
  /** FP3 — the carrier's reservations about the goods as handed over at taking over (box 18): a torn sack, a
   *  short count, a wet pallet. Written by the driver at pickup, before the goods are theirs to answer for. */
  /**
   * Box 18 — what the carrier saw at taking over, in the driver's words; and the sender's answer (CMR Art. 8(2): a
   * reservation binds the sender only where it expressly agrees). One answer, from the sender's own sign-in.
   */
  @ApiPropertyOptional() reservations?: { note: string; at: string; by?: string; answer?: ReservationAnswer };
  /** FP3 — withdrawn by the sender (or the network) before the goods were taken over. Terminal; the record stays. */
  @ApiPropertyOptional() cancelledAt?: string;
  @ApiPropertyOptional() cancellation?: { by: string; role: 'shipper' | 'operator'; reason: string; at: string; refunded?: number };
  /** FP3b — every time the driver stood at the door and could not hand over. The load stays in transit. */
  @ApiPropertyOptional({ type: [FreightDeliveryAttempt] }) deliveryAttempts?: FreightDeliveryAttempt[];
  /** Refused at the door: the sender decides, and the load closes as refused once they have — or the deadline has. */
  @ApiPropertyOptional({ type: FreightRefusal }) refusal?: FreightRefusal;
  /** A RETURN: refused goods carried on as a new load by the driver who held them — the load they were refused on. */
  @ApiPropertyOptional({ type: FreightLink }) returnOf?: FreightLink;
  /** A store's parcel called off at a hub, going back to the store's own door as this load (2026-10-27). */
  @ApiPropertyOptional({ type: FreightBringsBack }) bringsBack?: FreightBringsBack;
  /** A business's parcel, from the shop it waits at to the business's own door (2026-10-29). */
  @ApiPropertyOptional({ type: FreightDeliversParcel }) deliversParcel?: FreightDeliversParcel;
  /**
   * The shipper's own temperature range for the goods (2026-10-29, by air: roses are not fish), in °C. Readings are judged
   * against it; absent, a cold-chain load keeps the network's 2–8 °C.
   */
  @ApiPropertyOptional() tempRange?: { minC: number; maxC: number };
  /** Secured air cargo (2026-10-29): who secured it — the regulated agent or known consignor. It travels sealed. */
  @ApiPropertyOptional() securedBy?: string;
  /**
   * 2026-11-01 — WHERE ROAD MEETS AIR: this load hands goods in at an airline's cargo terminal (`acceptance`, an export)
   * or collects them there (`collection`, an import), under this air waybill. Acceptance asks the handler's receipt;
   * collection asks the pieces counted against the waybill — what the shed hands over is what the road answers for.
   */
  @ApiPropertyOptional({ type: () => FreightAirTerminal }) airTerminal?: FreightAirTerminal;
  /**
   * 2026-11-01 — BUILT UP ON AIRLINE PALLETS OR CONTAINERS (ULDs): how many. They ride only on a truck with a roller floor
   * (equipment ROL), which rolls them on at the forwarder's shed and off at the terminal's dock — never broken down.
   */
  @ApiPropertyOptional() airPallets?: number;
  /** 2026-11-01 — the space the load takes, in cubic metres: held against a vehicle's load space where the fleet declared one. */
  @ApiPropertyOptional() volumeM3?: number;
  /** 2026-11-01 — a truck run as a flight: carried as a road load under road law, the waybill and flight a reference only. */
  @ApiPropertyOptional({ type: () => FreightTruckFlight }) truckFlight?: FreightTruckFlight;
  /** The packages the driver counted as they took the goods over (CMR Art. 8(1)(a)): against the waybill's at a cargo terminal, else the note's. */
  @ApiPropertyOptional() countedAtPickup?: number;
  /** 2026-11-01 — at acceptance at a cargo terminal: the handler's receipt for the goods, as it gave it. */
  @ApiPropertyOptional() terminalReceipt?: string;
  /** FP3b — the sender's claim against the delivered goods, and how it ended. One per load. */
  @ApiPropertyOptional({ type: FreightClaim }) claim?: FreightClaim;
  // S34c — the shipper's budget: the most they will pay (the all-in shipperCharge = earning + platform fee) for
  // this haul. Dispatch will not OFFER or let a driver CLAIM the job above it — the load waits for a cheaper
  // vehicle or a cooler market. The driver owns their [min,max] corridor; the shipper owns this ceiling. Undefined
  // = no cap (the pre-S34c behaviour). Set from the diverting vendor's shipping policy.
  maxSpend?: number;
  // S32d — the buyer whose order was diverted keeps sight of it: a phone-HASH join to their identity (so it
  // shows in "my shipments") — never the cleartext number, since the raw Freight is returned to drivers /
  // operators (listFreight, pickup/deliver) — plus a public tracking key, the order ref, and per-transition
  // timestamps → a timeline. Absent for a bulletin freight (no buyer).
  // The ACCOUNT that buyer is, once one is certain, is NOT here: this record goes whole to every driver who lists the
  // board. It is kept beside the loads — DispatchService.buyerOf (see addressed-to.ts).
  buyerPhoneHash?: string;
  trackingKey?: string;
  externalOrderId?: string;
  /**
   * Y2 — THE BOX THIS LEG IS CARRYING, where the load is a container rather than goods in one.
   *
   * Kept on the leg as well as on the box because the board reads it: a haulier deciding whether to take
   * a run wants to know it is a box going home, and a driver wants to know before they arrive.
   */
  containerNo?: string;
  /**
   * TRUE WHERE THERE IS NOTHING IN IT — an empty container being repositioned.
   *
   * Said out loud rather than inferred from a small weight, and never dressed up as freight: an empty run
   * is real work with no cargo to bill, and a board that quietly published it as a load would be lying to
   * the driver who takes it. The weight is the box's own tare, which is painted on its door.
   */
  emptyRun?: boolean;
  /**
   * UNDER BOND — the goods are in the country and have not entered it.
   *
   * A container discharged at a coastal port and cleared inland travels the first leg before any customs
   * entry is made: no duty has been paid, and the movement runs under a transporter's transit licence
   * with a bond standing behind what would be owed if the box never arrived. It is a different job from
   * the delivery that follows release, and only a carrier licensed for it may take it.
   *
   * `bondCountry` is where that licence has to be held, which is the country the leg runs inside.
   */
  bonded?: boolean;
  bondCountry?: string;
  /** CMR box 2 — the consignee the sender named (the user, 2026-10-28, on the CMR check). */
  @ApiPropertyOptional({ type: FreightConsignee }) consignee?: FreightConsignee;
  /** 2026-12-22 — CMR box 1 for a person's load: who sends it, and from where, as they confirmed it (FreightSender). */
  @ApiPropertyOptional({ type: FreightSender }) senderParty?: FreightSender;
  /** CMR box 9 — dangerous goods, as the sender declared them. */
  @ApiPropertyOptional({ type: FreightDangerous }) dangerousGoods?: FreightDangerous;
  /** CMR box 13 — the sender's instructions for customs and other formalities (Art. 6(1)(j)). */
  @ApiPropertyOptional() customsInstructions?: string;
  /** The sender asks for a carrier whose insurance cover SeeBuyGet checked (2026-10-28): nobody else may take it. */
  @ApiPropertyOptional() coverRequired?: boolean;
  /** The box is still on its way by rail (2026-10-29): nobody takes this until the railway said it is there, or the importer said to go anyway. */
  @ApiPropertyOptional({ type: FreightRailGate }) waitsForRail?: FreightRailGate;
  /** Air cargo not yet released at the airport (2026-10-29): nobody takes this until it is, or the importer said to go anyway. */
  @ApiPropertyOptional({ type: FreightReleaseGate }) waitsForRelease?: FreightReleaseGate;
  /** Live animals on the load (2026-10-30): a vehicle made for them, and the driver's own checks at pickup. */
  @ApiPropertyOptional() liveAnimals?: FreightLiveAnimals;
  /** CMR Art. 6(2)(d) — the value of the goods, and a special interest in delivery, as the sender declared them. */
  @ApiPropertyOptional({ type: FreightAmount }) declaredValue?: FreightAmount;
  @ApiPropertyOptional({ type: FreightAmount }) specialInterest?: FreightAmount;
  /** CMR Art. 6(2)(a) — the sender does not allow the goods to be moved onto another vehicle. */
  @ApiPropertyOptional() noTranshipment?: boolean;
  claimedAt?: string;
  pickedUpAt?: string;
  deliveredAt?: string;
  /**
   * Round 22 — a pickup or a delivery done with no signal is dated by the driver's phone, within limits (observed-at.ts:
   * never in the future, never more than a week back, never before the step before it); when it reached SeeBuyGet is
   * kept here beside it, wherever the two differ — so a phone with a wrong clock can be seen.
   */
  pickupReceivedAt?: string;
  /** The trail: taken over and delivered, each anchored in the chain as it was kept (custodyAnchorOf). */
  @ApiPropertyOptional({ type: [CustodyAnchor] }) custodyAnchors?: CustodyAnchor[];
  deliveryReceivedAt?: string;
  // S34 — the price is LOCKED at claim (the claiming vehicle's profile × the market multiplier at that
  // moment), so a later surge or a driver profile edit never changes what was agreed. paidStatus tracks the
  // shipper charge at claim ('billed' paid | 'billing_failed' known shipper short of prepaid funds, a debt to
  // collect | 'unpaid' bulletin freight settled off-platform); driverPaid tracks the driver payout at delivery.
  lockedPrice?: number;
  /** The money the driver is paid `lockedPrice` in, frozen with it at the claim: that of the company paying the carrier
   *  then — or, where the shipper pays the driver, the load's own (load-money.ts moneyToLock, 2026-12-23). A carrier can
   *  move to a fleet in another country, and a price read in today's money would change its meaning after the fact.
   *  Read through lockedCurrencyOf, and the note's box 20 through carriageCurrencyOf. */
  lockedCurrency?: string;
  /**
   * 2026-12-23 — WHAT THE DRIVER IS PAID, where SeeBuyGet pays them in another money than the load's: fixed at the claim, with the
   * exchange rate it was changed at (load-money.ts priceToLock). Absent where the two are one money, or the shipper pays the driver:
   * then `lockedPrice` is what they are paid. Read through driverPayOf.
   */
  @ApiPropertyOptional({ type: DriverPay }) driverPay?: DriverPay;
  priceBreakdown?: PriceBreakdown;
  /** FB0c — where lockedPrice came from. 'computed' (or absent, for anything locked before FB0c) means it IS
   *  priceBreakdown.total. 'negotiated' means two parties agreed a number, so lockedPrice is authoritative and
   *  may differ from the breakdown — which is kept anyway, because its distances are real and are what the
   *  market series reads. Every money path already reads lockedPrice; nothing bills off the breakdown. */
  @ApiPropertyOptional({ enum: ['computed', 'negotiated'] })
  priceOrigin?: 'computed' | 'negotiated';
  lockedAt?: string;
  @ApiPropertyOptional({ enum: ['unpaid', 'billed', 'billing_failed'] })
  paidStatus?: 'unpaid' | 'billed' | 'billing_failed';
  /**
   * What the SHIPPER was actually charged, stamped at the moment of charging.
   *
   * `lockedPrice` is the driver's earning; this is the other side — the driver's earning plus the platform's
   * take plus tax. It is stamped rather than recomputed because a release has to reverse what was charged,
   * and both of the rates behind it (the sister's fee stack, its tax) are knobs somebody may turn between
   * the claim and the no-show. Recomputing on the way out is how a rebate stops matching its own charge and
   * leaves a residue in the books that nothing explains.
   *
   * Absent on a freight nobody was billed for — the bulletin load settled off-platform, which is most of them.
   */
  billed?: {
    net: number;
    tax: number;
    gross: number;
    feePct: number;
    taxPct: number;
    provision: number;
    /** What the billing company stated it pays from its own books on a claim, stamped at billing. Absent or zero: nothing. */
    coverLimit?: number;
  };
  driverPaid?: boolean;
  /**
   * B2 — WHO SETTLES THIS HAUL, stamped when it is posted and never re-derived.
   *
   * `between_parties`: the shipper pays the carrier directly, or through its own payment network, and nothing is
   * accrued for the carrier on any of our books at delivery. Every load a customer's business posts is this (the
   * user, 2026-10-04: "we don't handle their payments at all"). Absent: the network's older rule — a carrier we
   * contract with is owed their earning on delivery whoever the shipper was.
   */
  @ApiPropertyOptional({ enum: ['between_parties'] }) settlement?: 'between_parties';
  /** Settled between the parties, and the carrier says it was paid: when, how much (the price agreed here), and who said so. */
  @ApiPropertyOptional({ type: PaidDirect }) paidDirect?: PaidDirect;
  /** …or, delivered, that it was NOT paid yet. Said paid later, paid is what stands. */
  @ApiPropertyOptional({ type: NotPaidDirect }) notPaidDirect?: NotPaidDirect;
  /** …and the shipper's answer: it paid, with a reference. Both stand side by side until the carrier says it was paid. */
  @ApiPropertyOptional({ type: PaidDirectAnswer }) paidDirectAnswer?: PaidDirectAnswer;
  /** When its carrier was asked whether it was paid, PAID_DIRECT_ASK_H after delivery — once. */
  @ApiPropertyOptional() paidDirectAskedAt?: string;
  /** Which person in a business posted it — the business's DID is shared by everybody in it. */
  @ApiPropertyOptional() postedByName?: string;
  /** B4 — the client an expeditor sent this for, as their agent. The client is the SENDER on the note. A copy, not a link. */
  @ApiPropertyOptional({ type: ClientRef }) onBehalfOf?: ClientRef;
  /**
   * P1 — the standing contract this order was placed under: which fleet must carry it, for whom. A copy, stamped when
   * it was ordered, so the papers never change if either side renames itself or the contract later ends.
   */
  @ApiPropertyOptional({ type: ContractRef }) contract?: ContractRef;
  /** P1 — the calendar day a contract order must ARRIVE. What the fleet plans against, and what makes it late. */
  @ApiPropertyOptional() deliverOn?: string;
  /**
   * P1b — the SHIPPER's own number for this order (a webshop's order number). Kept apart from `externalOrderId`, which
   * names a shop order or a consignment and makes the consignee "the buyer of order …, collecting at a shop". Under one
   * contract a number is used once: it is what makes uploading the same sheet twice harmless.
   */
  @ApiPropertyOptional() orderRef?: string;
  /**
   * INBOUND, READING A (assessment.html D1–D14; the user, 2026-10-25: "Yes, A then B"): the business these goods are
   * for, at one of its receiving points — named by the code that business gave its supplier, and so seen by it among
   * what is coming in. The receiver sees the logistics half of the load, never its price (D2, D7).
   */
  @ApiPropertyOptional({ type: () => InboundReceiver }) receiver?: InboundReceiver;
  /** The receiver's own number for the order: a reference both sides understand (D2). Said only with a receiver. */
  @ApiPropertyOptional() receiverRef?: string;
  /**
   * P3 — the truck and trip this order is on in the plan its fleet accepted for its day. A plan, not a fact about the
   * goods: it goes on a driver only when the office sends that trip out. Rewritten when the day is planned again.
   */
  @ApiPropertyOptional({ type: PlannedOn }) planned?: PlannedOn;
  /**
   * P4 — what became of an order its fleet could not carry itself: offered to its partners, taken by one, or released
   * to the open board. Absent: the fleet it was ordered from carries it.
   */
  @ApiPropertyOptional({ type: OrderHandOn }) handOn?: OrderHandOn;
  /** P4 — each time a partner that had taken it gave it back before collecting: who, why, when. */
  @ApiPropertyOptional() handedBack?: Array<{ fleetName: string; reason: string; at: string; toFleetDid?: string }>;
  /** One load of an order that comes in several. Absent: the order is in one load. */
  @ApiPropertyOptional({ type: LoadOf }) partOf?: LoadOf;
  /** A load that was put back together with the rest of its order: the id of the order. It is in no list from then on. */
  @ApiPropertyOptional() rejoinedInto?: string;
  /**
   * What its shipper was last told about the plan missing the window it asked for, and when. Kept so that accepting a
   * day's plan again says nothing new unless there is something new; gone once the shipper has been told it is inside.
   */
  @ApiPropertyOptional() windowTold?: { lateMin?: number; earlyMin?: number; at: string };
  /**
   * The accepted plan for its day leaves it on no vehicle: for which day, why as its shipper is told it, and when that
   * was said. Kept so that accepting the day again says nothing new unless there is something new; gone when a plan
   * has it on a vehicle, and when the order is split into loads (the plan was about the order as it was).
   */
  @ApiPropertyOptional() planLeft?: { day: string; why: PlanLeftWhy; at: string };
  /** 2026-12-25 — its shipper was told the place it goes to takes no goods on this day: said once for a day. */
  @ApiPropertyOptional() doorTold?: { day: string; at: string };
  /** Read at the handover and kept: when it was delivered on its carrier's clock, against the day and window asked for. */
  @ApiPropertyOptional({ type: DeliveryTiming }) deliveryTiming?: DeliveryTiming;
  /** What its shipper was last told about it running late, so that it is said once for the hour and once for the day. */
  @ApiPropertyOptional() lateTold?: { what: RunningLate; at: string };
  /** 2026-12-23 — a load off the board that should have arrived: when its driver was asked, its sender told, and what the driver said (load-overdue.ts). */
  @ApiPropertyOptional({ type: FreightOverdue }) overdue?: FreightOverdue;
  /** 2026-12-29 — a load no driver takes: since when it is offered as it is, and when whoever sent it was told (load-untaken.ts). */
  @ApiPropertyOptional({ type: FreightUntaken }) untaken?: FreightUntaken;
  /**
   * WHO the network owed for this haul, and on whose books — fixed when it was accrued at delivery. A claim
   * upheld weeks later takes the money back from this same party: never from whichever fleet the driver has
   * moved to since, which carried nothing and was paid nothing for it. Absent where nothing was accrued.
   */
  @ApiPropertyOptional() driverPayee?: { payeeDid: string; entityId: string };
  // S33 — the heavy-cargo safety gate. loadSafety is stamped at pickup (the confirmed checklist keys + the
  // securement photo mediaId); unloadReport at delivery. Absent until the driver passes each gate.
  /** 2026-11-10 — `position`: where the driver's phone was when the goods were taken over, and how far from the pickup. */
  loadSafety?: { confirmed: string[]; securementPhotoRef: string; at: string; by?: string; position?: HandoverPosition };
  // Round 40 — the 7-point inspection at pickup of a container or closed body leaving for a border: each point with its photograph.
  @ApiPropertyOptional({ type: LoadInspection }) inspection?: LoadInspection;
  unloadReport?: { confirmed: string[]; at: string; by?: string };
  // S33b — cold-chain temperature monitoring. A reading log (each stamped with its own breach verdict) + a
  // STICKY tempBreached flag: once the chain is broken the cargo is suspect even if the temperature recovers.
  // Only meaningful for a temperature-controlled cargo (tempBand(natureCode) != null).
  tempReadings?: TempReading[];
  tempBreached?: boolean;
  /** Round 35 — held under the tamper protocol: pickup and delivery refuse until operations releases it. */
  held?: UnitHold;
  // A future pickup date (canonical UTC ISO). Set → the load is booked for later. Pickup is gated to on/after
  // this time regardless of when it is claimed.
  scheduledPickupAt?: string;
  // F1 — the SHIPPER's choice for a scheduled load: true (default) → drivers can RESERVE it ahead of its date
  // (it shows in the marketplace + pings now, so a scarce truck can commit early); false → it stays hidden
  // until due. Ignored for a ship-now load.
  allowEarlyClaim?: boolean;
  /** FB0c — how this load may be taken. 'instant' (the default, and what every pre-FB0c load is read as) means
   *  a fit driver claims it at the computed price. 'negotiate' means the minter wants to agree a price first:
   *  drivers PROPOSE, the poster accepts one, and only that acceptance claims the load. */
  @ApiPropertyOptional({ enum: ['instant', 'negotiate'] })
  commitMode?: FreightCommitMode;
  /** FB0c — who posted the load, and therefore who negotiates for it. Distinct from shipperDid, which is who
   *  PAYS: a counter booking deliberately has no shipperDid (the customer's cash settles off-platform) yet
   *  still has a shop that must be able to answer a proposal. Absent for a bulletin freight → operators only. */
  postedByDid?: string;
  /**
   * THE MONEY ITS POSTER SET THE BUDGET IN — its poster’s company’s (a shop’s, a store’s, a business’s, a fleet’s), stamped
   * when it is posted and never re-derived. The budget, the prices offered on it, the one agreed and any refund or award
   * its poster is told of are in it. The carrier’s side has its own (`lockedCurrency`, frozen at the claim). Absent where
   * no company of ours settles its poster, or nobody posted it: then its figures are the bare ones that were typed.
   */
  @ApiPropertyOptional() postedCurrency?: string;
  @ApiProperty({ enum: FREIGHT_STATUSES })
  status: FreightStatus;
  claimedBy?: string;
  /**
   * THE CARRIER OF RECORD — the party the network contracted with when the job was taken: the driver's fleet,
   * or the driver themselves when they drive for nobody. Fixed at the claim, like the price and the body.
   *
   * Only the driver used to be recorded, so "whose job was this" was answered from the driver's fleet TODAY.
   * The day a driver can move to another fleet that answer changes under every haul they ever did: the old
   * fleet's earnings statement — the list its payday is reconciled against — loses them, and the new fleet
   * reads a competitor's customers and prices. A history keyed to the present is not a history.
   * Absent on a load claimed before it was recorded, which is read from the driver as it always was.
   */
  @ApiPropertyOptional() carrierDid?: string;
  /** FP5 — when the load was put on the driver by their fleet office rather than claimed by them. Who, and when. */
  @ApiPropertyOptional() assignedBy?: { managerDid: string; name?: string; at: string };
  /** FP6 — the shipper's rating of the carrier after delivery: stars, the tags, and when. One per load, last wins. */
  @ApiPropertyOptional() rating?: { stars: number; issues: string[]; at: string; by: string };
  /** FP8 — every time a driver gave this load back before pickup: who, why, when. The load went back on the market. */
  /**
   * CL1 — the trade term the two parties agreed, and the place it names. Recorded, never inferred: it is a
   * term of THEIR sale contract, and guessing it would be guessing who owns a loss.
   *
   * It changes exactly one thing in this system, and that thing is money: who may claim when the goods are
   * damaged in transit. See riskBearerOf in foundation/incoterms/catalogue.
   */
  @ApiPropertyOptional() incoterm?: string;
  @ApiPropertyOptional() namedPlace?: string;
  /** Each hand-back names the driver and the carrier they gave it back for (absent on one recorded before that was kept). */
  @ApiPropertyOptional() handBacks?: Array<{ driverDid: string; carrierDid?: string; reason: string; at: string }>;
  /** FP8 — what the carrier bore of an upheld claim, taken back from what they were paid for the haul. */
  @ApiPropertyOptional() clawback?: { amount: number; at: string; note: string };
  /** FP7 — CMR box 13, as given at posting (or edited before the goods were taken over). */
  @ApiPropertyOptional({ type: FreightInstructions }) instructions?: FreightInstructions;
  /** FP7 — subsequent instructions, given while the goods are on the road. Appended, never overwritten. */
  @ApiPropertyOptional({ type: [FreightInstructionAmendment] }) instructionAmendments?: FreightInstructionAmendment[];
  /**
   * FB4a — what actually CARRIED it, stamped at claim. The mirror of `bodyDerived`: that one records the body
   * the load needed, this one the body that turned up.
   *
   * Frozen for exactly the reason the derived body and the price are frozen. Only `claimedBy` was ever
   * recorded, so "kilometres moved by container chassis in 2026" could only be answered by looking up what
   * that driver is coupled to TODAY — and a driver who sells a flatbed and buys a box van would silently
   * rewrite every haul they have ever done. A market series that changes retroactively is not a series.
   *
   * Absent on a load claimed before FB4a, and on one whose claimer had no truck subtype (a van or a bus).
   * Such a haul is counted as UNKNOWN in the analytics, never attributed to a body by inference.
   */
  carriedBy?: CarriedBody;
  createdAt: string;
  /** 2026-11-13 — posted while its country was in test mode: counted in no report (T5). */
  @ApiPropertyOptional() test?: boolean;
  /** 2026-11-13 — what it takes to move it, as its poster said (unusual loads, U1–U3; load-work.ts). Frozen with the load. */
  @ApiPropertyOptional({ type: LoadWork }) work?: LoadWork;
  /** 2026-11-13 — a person's load paid first to a company of ours and held until delivery (unusual loads, part 3b). */
  @ApiPropertyOptional() escrow?: boolean;
  /** …its delivery code: the person hands it on; the driver gives it at the door. Only the person is shown it. */
  @ApiPropertyOptional() deliveryCode?: string;
  @ApiPropertyOptional() deliveryCodeTries?: number;
  /** …the person said it arrived: delivered without the code (their receiver lost it). */
  @ApiPropertyOptional() posterConfirmedAt?: string;
  /** 2026-11-15 — who said it arrived, having confirmed they spoke to the receiver themselves. */
  @ApiPropertyOptional() posterConfirmedBy?: string;
  /** …a price accepted and being paid: no other price is taken until it is paid or the time runs out. */
  @ApiPropertyOptional() payHold?: { proposalId: string; until: string };
  /** …and delivered with the code (not after the sender said it arrived). */
  @ApiPropertyOptional() deliveredWithCode?: boolean;
  /** 2026-11-15 — who receives it, where the poster named them (plan R2): given the code in the Send app, or by email. */
  @ApiPropertyOptional() receiverEmail?: string;
  /** 2026-11-27 — the language the receiver reads, as the sender chose it: the emails to them are written in it. */
  @ApiPropertyOptional() receiverLang?: string;
  @ApiPropertyOptional() receiverName?: string;
  /** …the code went by email: the driver also checks the receiver's name before handing it over. */
  @ApiPropertyOptional() codeEmailedAt?: string;
  /** 2026-11-16 — …and that email came back: the poster is told, gives the code on themselves, or names another address. */
  @ApiPropertyOptional() codeMailBouncedAt?: string;
  /** 2026-11-15 — the poster named who receives it: a delivery code once a driver has it, where the receiver can be given it (the owner: "yes"). */
  @ApiPropertyOptional() codeForReceiver?: boolean;
  /** …booked at a shop's counter, where the number on it is the walk-in sender's: the code reaches the receiver by email only. */
  @ApiPropertyOptional() codeByEmailOnly?: boolean;
  /** 2026-11-15 — paid first by a person: the driver's pay held 24 hours after delivery, and what became of it (pay-hold.types.ts). */
  @ApiPropertyOptional({ type: HeldPay }) heldPay?: HeldPay;
}

/** FB4a — the vehicle that took a load, as much of it as the market series needs. */
/**
 * P1 — ONE ORDER IN A FLEET'S QUEUE, as the office plans from it: what, from where to where, for which day, and how
 * far it has got. Read by the fleet that must carry it, and nobody else.
 */
export class FleetOrderRow {
  freightId: string;
  code: string;
  @ApiProperty({ type: ContractRef }) contract: ContractRef;
  /** The shipper's own order number, where it gave one. */
  @ApiPropertyOptional() orderRef?: string;
  /** Whether this fleet's office uploaded it (and so may withdraw it) rather than the shipper ordering it. */
  uploaded: boolean;
  /** One load of an order that comes in several. */
  @ApiPropertyOptional({ type: LoadOf }) partOf?: LoadOf;
  /** Goods that are one piece: they cannot go in several loads. */
  @ApiPropertyOptional() indivisible?: boolean;
  /** P3 — where the accepted plan for its day puts it. */
  @ApiPropertyOptional({ type: PlannedOn }) planned?: PlannedOn;
  /** Delivered: when, on this fleet's own clock, and where that fell against the day and the window asked for. */
  @ApiPropertyOptional({ type: DeliveryTiming }) deliveryTiming?: DeliveryTiming;
  /**
   * P4 — how the fleet reading this stands to the order: `own` it was ordered from this fleet (whoever carries it now)
   * · `offered` a partner is offering it to this fleet · `partner` this fleet took it from a partner and carries it.
   */
  @ApiProperty({ enum: ['own', 'offered', 'partner', 'passed'] }) role: 'own' | 'offered' | 'partner' | 'passed';
  /** P4 — offered to partners, with a partner, or on the open board. */
  @ApiPropertyOptional({ type: OrderHandOn }) handOn?: OrderHandOn;
  /** P4 — the fleet that handed it on, where that is not the fleet reading this. */
  @ApiPropertyOptional() fromFleetName?: string;
  /** P4 — the last partner that gave it back, and why. */
  @ApiPropertyOptional() handedBack?: { fleetName: string; reason: string; at: string };
  /** The day it must arrive. */
  deliverOn: string;
  @ApiPropertyOptional() deliveryWindow?: string;
  /**
   * 2026-12-10 — its window is read on the carrier's own clock: the country it goes to keeps more than one clock, and no pin at the
   * drop point says which (hub-clock.ts). Absent where the door's own clock is known, or the words are no window.
   */
  @ApiPropertyOptional() windowOnCarrierClock?: boolean;
  description: string;
  weightKg: number;
  @ApiPropertyOptional() packages?: number;
  @ApiPropertyOptional({ type: [PackageLineBrief] }) packageLines?: PackageLineBrief[];
  @ApiPropertyOptional() loadingMetres?: number;
  @ApiProperty({ enum: PACKAGING }) packaging: Packaging;
  pickupLabel: string;
  pickupLocation: GeoPoint;
  destLabel: string;
  @ApiPropertyOptional() destLocation?: GeoPoint;
  @ApiProperty({ enum: FREIGHT_STATUSES }) status: FreightStatus;
  /** Who in the shipper's business ordered it, and the client an expeditor ordered it for. */
  @ApiPropertyOptional() postedByName?: string;
  @ApiPropertyOptional({ type: ClientRef }) onBehalfOf?: ClientRef;
  /** On a truck: who drives it and which vehicle. */
  @ApiPropertyOptional() driverName?: string;
  @ApiPropertyOptional() plate?: string;
  createdAt: string;
  @ApiPropertyOptional() claimedAt?: string;
  @ApiPropertyOptional() pickedUpAt?: string;
  @ApiPropertyOptional() deliveredAt?: string;
  @ApiPropertyOptional() receiverName?: string;
  @ApiPropertyOptional() cancelledAt?: string;
  /** Its delivery day is over and it has not arrived. Computed on the server's clock, never typed. */
  late: boolean;
  trackingKey: string;
  trackingUrl: string;
}

export class FleetOrderList {
  @ApiProperty({ type: [FleetOrderRow] }) items: FleetOrderRow[];
  total: number;
}

export class CarriedBody {
  @ApiProperty({ enum: VEHICLE_CLASSES })
  vehicleClass: VehicleClass;
  /** The truck body. Absent for a vehicle class that has no subtype — a van is a van. */
  @ApiPropertyOptional({ enum: TRUCK_SUBTYPES })
  truckSubtype?: TruckSubtype;
}

/* ------------------------------------------------------ FB1: the open board -- */

/**
 * FB1 — what KIND of "no" this is. The board shows every load and marks the ones an operator cannot take,
 * so each reason has to say what sort of obstacle it is; an untyped board is a grey wall.
 *
 * 'unknown' is not a refusal. It is the system declining to pretend it checked something it cannot check —
 * bridge clearances and axle limits, which no data exists for. Absence of a report is not clearance.
 */
export const BLOCKER_KINDS = ['legal', 'physical', 'resolvable', 'preference', 'unknown'] as const;
export type BlockerKind = (typeof BLOCKER_KINDS)[number];

export class BoardBlocker {
  @ApiProperty({ enum: BLOCKER_KINDS })
  kind: BlockerKind;
  /** Stable machine code — a screen switches on this, never on the message. */
  code: string;
  /**
   * The English sentence. The board's routes say it in the language the app asks in: a blocker built with its phrase (blockerOf,
   * freight-board.ts) carries it as a non-enumerable property, read by blockerSaidOf — never in the JSON. The machine API gets this English.
   */
  message: string;
}

/**
 * 2026-11-13 — THE POSTER'S PRICE BACK (unusual loads, U4: "the poster accepts, counters or waits for another offer"): what they
 * would pay instead, in the same terms as the driver's (the driver's earning), with a word if they gave one. The driver takes it
 * — and that commits the load at it — or names another price.
 */
export class ProposalCounter {
  price: number;
  @ApiPropertyOptional() note?: string;
  at: string;
  @ApiPropertyOptional() by?: string;
}

/** 2026-11-13 — this driver's own open price on a load, and the poster's price back, on the board (unusual loads, U4). */
export class BoardMine {
  proposalId: string;
  price: number;
  @ApiPropertyOptional({ type: ProposalCounter }) counter?: ProposalCounter;
  /** 2026-11-13 — accepted, and the sender is paying: until when (a load paid first, part 3b). */
  @ApiPropertyOptional() awaitingPayment?: string;
  /** …or the driver took the sender's price back, and it is theirs to pay. */
  @ApiPropertyOptional() counterTaken?: boolean;
}

/**
 * 2026-12-25 — THE DOOR A LOAD IS BROUGHT TO, where its receiver said when goods are received there: its hours day by day, the
 * single days still to come on which it takes nothing, and whether it is open now on the door's own clock. Read from the
 * receiving point as it is now, never from the load.
 */
export class DoorAtStop {
  /** Absent where it keeps no week: any hour of a day it does not keep closed. */
  @ApiPropertyOptional({ type: SiteWeek }) receivingHours?: SiteWeek;
  /** The days it keeps closed, from today on (YYYY-MM-DD), the nearest first. */
  @ApiPropertyOptional({ type: [String] }) closedDays?: string[];
  /** Absent where the door's clock cannot be told: a country of several clocks, and no pin at the door that says which. */
  @ApiPropertyOptional({ type: HubOpenNow }) openNow?: HubOpenNow;
}

/** FB1 — one load as the board shows it: the market's facts, this driver's price, and every reason why not. */
export class BoardRow {
  freightId: string;
  /**
   * 2026-12-23 — THE LOAD'S OWN MONEY: a price named for it, and the poster's answer, are in this, whatever money the driver is paid in.
   * Its `price` (from the driver's own rates) is not: that is in the driver's. Absent where the load says none.
   */
  @ApiPropertyOptional() currency?: string;
  /**
   * 2026-11-26 — A LOAD PAID UPFRONT IN EUROS, whose pay would go straight into the carrier's own Mollie account once connected —
   * and it is not: `connect`, the courier connects its own before naming a price (Mollie routes only to an account connected
   * before the sender pays); `office`, its fleet's office does. Absent where it would be routed, or never could be.
   */
  @ApiPropertyOptional({ enum: ['connect', 'office'] }) mollieFirst?: 'connect' | 'office';
  /**
   * A MATCH (the user, 2026-10-27): the shipper pays the driver directly, at the price agreed here — SeeBuyGet holds no
   * money for this load and pays nothing for it. Said before a driver takes it. Absent where SeeBuyGet pays.
   */
  @ApiPropertyOptional() paidByShipper?: boolean;
  /** …and how many of this shipper's loads drivers said were NOT paid, still unpaid a week later (2026-10-27). Absent: none. */
  @ApiPropertyOptional() shipperUnpaid?: number;
  /** …and on how many of its loads said not paid the shipper answered that it paid, with a reference: disputed, not unpaid. */
  @ApiPropertyOptional() shipperDisputed?: number;
  code: string;
  description: string;
  pickupLabel: string;
  pickupLocation: GeoPoint;
  destLabel: string;
  destLocation?: GeoPoint;
  /** 2026-12-25 — it goes to a business's receiving point that keeps receiving hours: those hours, and whether it is open now — known before it is taken. */
  @ApiPropertyOptional({ type: DoorAtStop }) destDoor?: DoorAtStop;
  weightKg: number;
  /** 2026-12-24 — how many packages, of what kinds and sizes, and the loading floor they take side by side, in metres. */
  @ApiPropertyOptional() packages?: number;
  @ApiPropertyOptional({ type: [PackageLineBrief] }) packageLines?: PackageLineBrief[];
  @ApiPropertyOptional() loadingMetres?: number;
  @ApiProperty({ enum: CARGO_CLASS_CODES })
  cargoClass: CargoClass;
  @ApiProperty({ enum: CARGO_NATURES })
  natureCode: CargoNature;
  @ApiPropertyOptional({ type: [Number], minItems: 3, maxItems: 3 })
  dimensionsCm?: [number, number, number];
  indivisible?: boolean;
  /** What body the load needs, and how strong that claim is (measured, or guessed from weight alone). */
  bodyDerived?: DerivedBody;
  @ApiPropertyOptional({ enum: TRUCK_SUBTYPES })
  bodyHint?: TruckSubtype;
  @ApiProperty({ enum: ['instant', 'negotiate'] })
  commitMode: FreightCommitMode;
  /** 2026-11-13 — what it takes to move it: each end, what the driver brings, the extra work, the handling marks. */
  @ApiPropertyOptional({ type: LoadWorkView }) work?: LoadWorkView;
  /** 2026-11-13 — this driver's own open price on it, and the poster's price back where they gave one. */
  @ApiPropertyOptional({ type: BoardMine }) mine?: BoardMine;
  scheduledPickupAt?: string;
  /** The empty run to reach it, the paid run, and their sum — the numbers the whole decision turns on. */
  deadheadKm: number;
  loadedKm: number;
  totalKm: number;
  /** Indicative, priced against THIS driver's vehicle. Absent when they are not coupled to one. */
  price?: PriceBreakdown;
  /** Earnings per TOTAL kilometre, empty run included — the board's sort key. Null when it cannot be computed
   *  (no vehicle, or a zero-distance job): an unsortable row is shown as unsortable, never floated to the top. */
  earningsPerKm?: number | null;
  /** True when nothing but an 'unknown' stands in the way. */
  canTake: boolean;
  blockers: BoardBlocker[];
  /** FP7 — the sender's delivery window, the one instruction a dispatcher decides against. Never the contact. */
  deliveryWindow?: string;
  /** Y2 — the container this leg carries, where the load IS a box. */
  containerNo?: string;
  /** Y2 — an empty box going home. Real work, no cargo, and it says so on the board rather than reading
   *  like freight with a suspiciously small weight. */
  emptyRun?: boolean;
  /** BL1 — uncleared goods, carried under a transit licence. Said on the board, because a driver who
   *  cannot take it is entitled to know that before tapping it, and one who can should see the job. */
  bonded?: boolean;
  bondCountry?: string;
  /** The sender asks for a carrier with checked insurance cover: said on the board to every driver. */
  @ApiPropertyOptional() coverRequired?: boolean;
}

/**
 * The board's response, NAMED rather than returned as an inline `{ items, total }`.
 *
 * An anonymous response object emits into the contract as an untyped blob: BoardRow and BoardBlocker never
 * appear at all, and the generated client hands a screen `unknown` for every row. Same family as the
 * inline-Array<{}> false-circular already on record — if a shape crosses the wire, it needs a name.
 */
export class FreightBoardResponse {
  @ApiProperty({ type: [BoardRow] })
  items: BoardRow[];
  total: number;
}

/**
 * FB3b — one load as the PUBLIC market shows it, to a caller with no account and no vehicle.
 *
 * A deliberately different shape from BoardRow, not a filtered one. The two answer different questions:
 * BoardRow answers "can I take this", which needs a vehicle to judge against; this answers "what work
 * exists here, and what would I need to do it" — which is the question someone deciding whether to buy a
 * truck, or move to a city, is actually asking.
 *
 * What is MISSING is the design. No code, no description, no shop name and no exact pin: the public list
 * is a standing, anonymous, searchable inventory of valuable goods with pickup dates against them, and an
 * address on it serves nobody who is deciding where to invest. A town and a distance say everything the
 * market question needs. Everything about the WORK stays — weight, body, distances, money — because that
 * is the half we are here to publish.
 */
export class MarketRow {
  /** Coarse: the nearest town we know, not the pickup's own label. Absent where nothing is near enough
   *  to name honestly — a distance with no name beats a name that implies precision we do not have. */
  area?: string;
  /** Likewise for the far end: what corridor this load runs, in towns. */
  destArea?: string;
  /** Rounded to ~0.05° (≈5 km) so the market can be mapped without a load being met at its gate. */
  pickupAbout: GeoPoint;
  weightKg: number;
  @ApiProperty({ enum: CARGO_CLASS_CODES })
  cargoClass: CargoClass;
  @ApiProperty({ enum: CARGO_NATURES })
  natureCode: CargoNature;
  indivisible?: boolean;
  /** The body this load needs and how strong that claim is. THE field the whole page exists for: it is what
   *  turns "there is work here" into "there is work here for a flatbed". */
  bodyDerived?: DerivedBody;
  /** Kit a vehicle must have to load and unload it — the other half of the investment question. */
  @ApiPropertyOptional({ enum: EQUIPMENT, isArray: true })
  requiredEquipment?: Equipment[];
  @ApiPropertyOptional({ enum: VEHICLE_CAPABILITIES, isArray: true })
  requiredCapabilities?: VehicleCapability[];
  /** From the point the caller asked about — their question, not ours. */
  deadheadKm: number;
  loadedKm: number;
  totalKm: number;
  scheduledPickupAt?: string;
  /** INDICATIVE ONLY, and named so. Computed at the rates of the company of the country the load is picked up in,
   *  because an anonymous caller has no vehicle whose rate card we could price against. What an actual operator
   *  earns is their own rate on their own corridor — this is the market's shape, not an offer. Absent where no
   *  company of ours is in that country: there is no money such a figure could be in. */
  indicativeTotal?: number;
  /** Indicative earnings per TOTAL kilometre, empty run included. Null when it cannot be computed. */
  indicativePerKm?: number | null;
  /** The money both figures are in — that company's own. Present with them. */
  currency?: string;
}

/**
 * FB4 — one truck body's two lines in the market series: what shippers asked for, against what moved.
 *
 * `body` is a truck subtype, or the literal 'unknown' for kilometres we decline to attribute — a load whose
 * body was never derived, or a haul whose carrier was never recorded. A bucket named 'unknown' is a true
 * statement about our records; spreading those kilometres across the real bodies would be a false one.
 */
export class BodySeries {
  @ApiProperty({ enum: [...TRUCK_SUBTYPES, 'unknown'] })
  body: TruckSubtype | 'unknown';
  /** Loads POSTED in the window whose derived body is this one. */
  offeredLoads: number;
  /** Their LOADED kilometres — pickup → dropoff. Work asked for; empty running is never in here. */
  offeredKm: number;
  /** How many of those had a MEASURED body rather than one guessed from weight. The rest still count; they
   *  are a softer claim, and a reader investing against this is entitled to know the difference. */
  offeredMeasured: number;
  /** Loads CLAIMED in the window and carried by a vehicle of this body. */
  movedLoads: number;
  /** Their loaded kilometres. THE number — "km of containers moved". */
  movedKm: number;
  /** The empty run to reach that work. Beside movedKm, never inside it: a market whose fleet turns 40% of its
   *  wheels empty is a different investment from one that does not, and only a separate figure says so. */
  deadheadKm: number;
}

/** Totals across every body, so the headline does not have to be assembled from the table. */
export class MarketSeriesTotals {
  offeredLoads: number;
  offeredKm: number;
  movedLoads: number;
  movedKm: number;
  deadheadKm: number;
  /** Loads posted in the window that NOTHING ever claimed — demand the fleet did not meet. The gap between
   *  this and the moved figures is the sentence somebody deciding what to buy is actually paying for. */
  unmetLoads: number;
  unmetKm: number;
  /** CL3 — posted in the window and then WITHDRAWN by the shipper. Counted here and excluded from unmet,
   *  because a load nobody was asked to carry is not demand the fleet failed to meet. */
  cancelledLoads: number;
  /**
   * CL3 — posted in the window, still standing, and claimed by somebody at some point.
   *
   * The ONLY figure that completes the posted population: `offeredLoads` = metLoads + unmetLoads +
   * cancelledLoads, exactly, always. `movedLoads` cannot do that job and must not be read as if it could —
   * it counts loads CLAIMED in the window whenever they were posted, so it answers a different question over
   * a different population. Both are real (see `buildSeries`), but only this one partitions what was asked
   * for, and a screen that shows moved beside unmet and withdrawn invites a reader to add three numbers that
   * come to more than the total above them.
   */
  metLoads: number;
}

/**
 * CL3 — ONE DAY of the market: what was asked for, and what the fleet took.
 *
 * The windowed totals answer "how big was the market"; only a day-by-day line answers "is it turning". A
 * fleet withdrawing capacity does not change what shippers post — it changes how much of it gets taken, and
 * that separation is only visible with the two counts side by side, per day.
 */
export class MarketDay {
  /** The day these counts fell in, YYYY-MM-DD in UTC. */
  day: string;
  /** Loads POSTED on this day. */
  postedLoads: number;
  /** Loads CLAIMED on this day — not necessarily the same loads. */
  claimedLoads: number;
  postedKm: number;
  claimedKm: number;
}

/**
 * CL3 — HOW LONG THE MARKET IS TAKING TO ANSWER, this window against the one before it.
 *
 * The clearest early sign of scarcity that needs nobody to report anything: when trucks get scarce, loads
 * still get posted and still get taken, but they wait longer first. Measured on loads CLAIMED in the window
 * (a load still sitting open has no time-to-claim yet, and treating its age as one would understate the
 * wait exactly when it is growing).
 */
export class TimeToClaim {
  /** Median hours from posting to claim. Null when nothing was claimed in the window. */
  medianHours: number | null;
  loads: number;
  /** The same figure for the window of equal length immediately before this one. */
  priorMedianHours: number | null;
  priorLoads: number;
  /** True only when BOTH windows have a median, BOTH are above the thin threshold, and it has lengthened
   *  materially. A claim this strong is never made on a guess. */
  stretching: boolean;
  /** Either window is too small to carry the claim. The figures are still shown; the flag says how far to
   *  trust them. */
  thin: boolean;
}

/**
 * CL3 — WHAT NEGOTIATED LOADS ACTUALLY CLEARED AT, against what the rate stack said.
 *
 * Only negotiated loads can answer this, and that is not a limitation but the whole point: a load taken at
 * the computed price IS the rate stack, so including those would drag every ratio towards 1 and hide the
 * signal. Where two parties agreed a number instead, the gap between what was agreed and what the stack
 * would have charged is the market telling you what a truck was worth that day.
 */
export class PriceVsStack {
  /** Loads with a negotiated price AND a computed one to compare it against. */
  loads: number;
  /** Median agreed ÷ computed. Above 1 means shippers paid over the stack to get a truck. */
  medianRatio: number | null;
  thin: boolean;
}

/**
 * CL3 — ONE LANE, town to town, this window against the one before.
 *
 * A lane is named from the two ends by the same gazetteer the public market uses to coarsen a pickup, so a
 * lane here reads the same as an area there. An end we cannot name honestly is 'unknown' rather than
 * snapped to the nearest big town — the never-infer rule, applied to places instead of bodies.
 */
export class LaneSeries {
  /** "Nairobi → Mombasa". Either end may be 'unknown'. */
  lane: string;
  from: string;
  to: string;
  /**
   * Where the two ends are, so a lane can be drawn and a radius can be measured.
   *
   * ABSENT WHERE THE END IS 'unknown' — a load more than 60 km from anywhere the gazetteer knows has no
   * honest place name and therefore no honest dot, and a lane with one is still a real lane. The reader
   * must keep it in the list and say it cannot be placed, never drop it for being unplottable.
   *
   * These are the gazetteer's CENTROIDS, not the loads' own coordinates. Two different lanes inside one
   * neighbourhood share a dot, which is the coarsening working rather than the map failing.
   */
  @ApiPropertyOptional()
  fromPoint?: GeoPoint;
  @ApiPropertyOptional()
  toPoint?: GeoPoint;
  postedLoads: number;
  claimedLoads: number;
  priorPostedLoads: number;
  /** Posting fell materially against the window before, and both windows are above the thin threshold. */
  quiet: boolean;
  thin: boolean;
}

/**
 * ONE CARRIER ON ONE LANE — who took the load, what they moved there, and where their page is.
 *
 * A FLEET OR AN OWNER-DRIVER, because those are the two kinds of party the network contracts with and
 * therefore the two kinds that hold a handle. A driver employed by a fleet is never named here: the load
 * was taken from their fleet, and the fleet's page speaks for it.
 */
export class LaneCarrier {
  name: string;
  @ApiProperty({ enum: ['fleet', 'driver'] })
  kind: 'fleet' | 'driver';
  /** Their page at /@handle. Absent only where the directory has not issued one yet. */
  @ApiPropertyOptional()
  handle?: string;
  /** Loads on this lane claimed by them inside the window. */
  loads: number;
}

/** Who carried on one lane in one window. Alphabetical, never ranked; the basis says what it counted. */
export class LaneCarriers {
  lane: string;
  from: string;
  to: string;
  /** Every load on this lane that was CLAIMED in the window — the sum the rows below are drawn from. */
  claimedLoads: number;
  @ApiProperty({ type: [LaneCarrier] })
  carriers: LaneCarrier[];
  /**
   * Loads whose claim stamped no carriage at all — no fleet and no driver.
   *
   * It should be zero. It is carried anyway so the rows above always add up to `claimedLoads`, which is
   * how anybody would notice if it stopped being zero.
   */
  unattributedLoads: number;
  /** One sentence naming what was counted, shown verbatim. A list with no basis reads as a ranking. */
  basis: string;
}

/** FB4 — the market series. The response of the analytics endpoint, and the moat. */
export class MarketSeries {
  /** The window these figures cover, echoed as ISO instants. A kilometre count means nothing without the
   *  period it accrued over, and "yearly km" is a rate a reader has to be able to check for themselves. */
  from: string;
  to: string;
  @ApiProperty({ type: [BodySeries] })
  bodies: BodySeries[];
  totals: MarketSeriesTotals;
  /* ---- CL3: scarcity, all of it derived from timestamps the loads already carry ---- */
  /** One row per day in the window, oldest first. */
  @ApiProperty({ type: [MarketDay] })
  days: MarketDay[];
  timeToClaim: TimeToClaim;
  priceVsStack: PriceVsStack;
  /** Busiest lane first. */
  @ApiProperty({ type: [LaneSeries] })
  lanes: LaneSeries[];
}

/** The public market's response. Named for the same reason FreightBoardResponse is. */
export class MarketResponse {
  @ApiProperty({ type: [MarketRow] })
  items: MarketRow[];
  total: number;
  /** Said in the payload, not just in the docs: every price here is the rate of the company of the country the load
   *  is picked up in, applied to this load, so a client cannot render these numbers as an offer without stepping over
   *  the word. */
  basis: 'indicative-country-rates';
}

/** FB0c — how a load is taken: at the computed price, or at one agreed first. */
export type FreightCommitMode = 'instant' | 'negotiate';

export type ProposalStatus =
  | 'open' // awaiting the poster's answer
  | 'accepted' // the poster took it — this proposal claimed the load
  | 'declined' // the poster said no to this one specifically
  | 'withdrawn' // the driver pulled it
  | 'superseded'; // another proposal on the same load was accepted

/**
 * FB0c — a driver's offer to carry a load for a stated price.
 *
 * The counterpart of a claim, for loads the minter marked 'negotiate'. A proposal binds nobody: it is an
 * offer to treat, and the load stays available to everyone (including to instant-claim, if it is not a
 * negotiate load) until a poster accepts one.
 */
export class FreightProposal {
  proposalId: string;
  freightId: string;
  driverDid: string;
  /** The DRIVER's earning they are asking for — the same quantity as lockedPrice, not the shipper's charge. */
  price: number;
  /** The driver's case for the number, in their own words ("I'm empty-running past your gate on Thursday"). */
  note?: string;
  /** The two legs AS AT the proposal, from the position the driver proposed from. Carried so the accepted
   *  haul records a real deadhead/loaded split rather than one invented at acceptance time. */
  deadheadKm: number;
  loadedKm: number;
  @ApiProperty({ enum: ['open', 'accepted', 'declined', 'withdrawn', 'superseded'] })
  status: ProposalStatus;
  createdAt: string;
  decidedAt?: string;
  /** 2026-11-13 — the poster's price back, while the driver decides (unusual loads, U4). */
  @ApiPropertyOptional({ type: ProposalCounter }) counter?: ProposalCounter;
  /** The price it was accepted at, where that was the poster's price back and not the driver's. */
  @ApiPropertyOptional() agreedPrice?: number;
  /** 2026-11-13 — the driver took the poster's price back on a load paid first: it is the person's to pay now. */
  @ApiPropertyOptional() counterTaken?: string;
  /** …and what the person pays for it, all in (a load paid first). */
  @ApiPropertyOptional() charge?: number;
}


/** Named for the same reason as FreightBoardResponse — an inline `{ items }` puts nothing in the contract. */
export class FreightProposalsResponse {
  @ApiProperty({ type: [FreightProposal] })
  items: FreightProposal[];
}

/**
 * Round 25 — a cold chain broken on the road, as the shipper reads it: the reading that broke the band, the band, when it
 * was read — and, where the driver read it with no signal, when it reached SeeBuyGet, so nobody takes it for now.
 */
export class ColdChainBreachView {
  celsius: number;
  at: string;
  minC: number;
  maxC: number;
  @ApiPropertyOptional() receivedAt?: string;
}

/** 2026-11-03 — a load kept cold, as its sender reads it: the range it is kept in, and whether that is the sender's own (else the usual 2–8 °C). */
export class KeptBetweenView {
  minC: number;
  maxC: number;
  own: boolean;
}

/**
 * FB2b — one of MY posted loads, as the shop that posted it sees it.
 *
 * A projection, not the raw Freight: the poster needs to decide, not to inspect. It deliberately carries no
 * buyerPhoneHash, no trackingKey and no claimedBy — a screen that only answers prices has no business
 * holding the identifiers that join a load to a person.
 */
/** 2026-11-16 — a receiver's code email that came back: the address it went to, and when it came back. */
export class CodeMailBounced {
  to: string;
  at: string;
}

export class PostedFreightRow {
  freightId: string;
  code: string;
  /** 2026-11-23 — its UIT or UTN, or the word that none is needed: whether one ran out, for the sender to give a new one. */
  @ApiPropertyOptional({ type: [FiscalCodeCard] }) fiscalCodes?: FiscalCodeCard[];
  @ApiPropertyOptional({ enum: ['declared_with_codes', 'exempt_declared_by_sender'] }) fiscalCompliance?: 'declared_with_codes' | 'exempt_declared_by_sender';
  /** 2026-12-09 — S7: its codes wait for the sender's own word, given in one tap, before a driver may take it over. */
  @ApiPropertyOptional() fiscalWordAwaited?: boolean;
  /** Round 35 — held under the tamper protocol: what was found, where, since when. */
  @ApiPropertyOptional({ type: UnitHold }) held?: UnitHold;
  /** One load of an order its carrier split into several. */
  @ApiPropertyOptional({ type: LoadOf }) partOf?: LoadOf;
  /** The carrier's accepted plan has it outside the window asked for. Absent when it is inside it, or not planned. */
  @ApiPropertyOptional({ type: OutsideWindow }) outsideWindow?: OutsideWindow;
  /** About when the carrier's accepted plan has it at the door, while it is still on its way. Absent: not planned. */
  @ApiPropertyOptional({ type: PlannedAbout }) plannedAbout?: PlannedAbout;
  /** The carrier's accepted plan for its day leaves it on no vehicle. Gone once a plan has it on one. */
  @ApiPropertyOptional({ type: LeftOutOfPlan }) leftOut?: LeftOutOfPlan;
  /** Not delivered, and wrong on its carrier's own clock: on no vehicle on its day, its planned hour passed, or its whole day. */
  @ApiPropertyOptional({ enum: RUNNING_LATE }) runningLate?: RunningLate;
  /** Delivered: when, on the carrier's clock, and where that fell against the day and the window asked for. */
  @ApiPropertyOptional({ type: DeliveryTiming }) deliveryTiming?: DeliveryTiming;
  description: string;
  destLabel: string;
  weightKg: number;
  @ApiProperty({ enum: FREIGHT_STATUSES })
  status: FreightStatus;
  @ApiProperty({ enum: ['instant', 'negotiate'] })
  commitMode: FreightCommitMode;
  /** 2026-11-15 — the poster said it arrived: the driver may deliver without the code. */
  @ApiPropertyOptional() arrivedSaid?: boolean;
  /** 2026-11-15 — the driver's pay held after delivery: until when, whether a problem can still be reported, and what the protocol decided (H1–H3). */
  @ApiPropertyOptional() heldUntil?: string;
  @ApiPropertyOptional() canReport?: boolean;
  @ApiPropertyOptional() reported?: boolean;
  @ApiPropertyOptional() holdWords?: string;
  /** 2026-11-13 — a load the person pays SeeBuyGet for first, held until delivery; its delivery code; a price being paid. */
  @ApiPropertyOptional() escrow?: boolean;
  /** 2026-11-24 — whether paying for it asks the person's phone number: the payment hub's way for its country says (part 9). */
  @ApiPropertyOptional() payNeedsPhone?: boolean;
  @ApiPropertyOptional() deliveryCode?: string;
  /** 2026-11-16 — the email with that code to the receiver came back: to where, and when. The poster names another address. */
  @ApiPropertyOptional({ type: CodeMailBounced }) codeMailBounced?: CodeMailBounced;
  @ApiPropertyOptional() awaitingPayment?: string;
  /** The money the budget, the prices offered and the one agreed are in: the poster’s company’s (Freight.postedCurrency). */
  @ApiPropertyOptional() currency?: string;
  /** The cash cap the customer agreed — what a price is judged against. */
  maxSpend?: number;
  scheduledPickupAt?: string;
  createdAt: string;
  /** How many prices are waiting for an answer. The whole reason this row is on a screen. */
  openProposals: number;
  /** 2026-12-29 — no driver took it and its day is near, or it has stood there too long: what whoever sent it can change in one tap. */
  @ApiPropertyOptional({ type: UntakenLoad }) untaken?: UntakenLoad;
  /** B4 — the client an expeditor sent this for, as their agent. The client is the SENDER on the note. A copy, not a link. */
  @ApiPropertyOptional({ type: ClientRef }) onBehalfOf?: ClientRef;
  /** P1 — ordered under a standing contract: with which fleet, and the day it must arrive. */
  @ApiPropertyOptional({ type: ContractRef }) contract?: ContractRef;
  @ApiPropertyOptional() deliverOn?: string;
  @ApiPropertyOptional() orderRef?: string;
  /** Set once the load is taken, so the poster sees the outcome without a second call. */
  agreedPrice?: number;
  /** FP3 — the journey's stamps, so the list can say "on the road since", "delivered to", "cancelled". */
  pickedUpAt?: string;
  deliveredAt?: string;
  /** FP3 — who signed for the goods (box 24), once delivered. */
  receiverName?: string;
  /** D9 — what the receiver found not as the note says, at the handover: on the note beside their name. */
  @ApiPropertyOptional({ type: [ReceivingExceptionView] }) exceptions?: ReceivingExceptionView[];
  cancelledAt?: string;
  /** Its consignment note's id in the archive, once a copy is kept there (from taking over on): what its links hang on. */
  @ApiPropertyOptional() noteId?: string;
  /** FP3 — true while the sender may still withdraw the load: before the goods are taken over. */
  canCancel: boolean;
  /** FP3b — the door the driver stood at and could not hand over at, most recent last. */
  @ApiPropertyOptional({ type: [FreightDeliveryAttempt] }) attempts?: FreightDeliveryAttempt[];
  /** Refused at the door: by when the sender decides, and what was decided. */
  @ApiPropertyOptional({ type: FreightRefusal }) refusal?: FreightRefusal;
  /** Refused, on the road, nothing decided yet: the sender may decide now. */
  @ApiPropertyOptional() canDecideRefusal?: boolean;
  /** Where it was picked up — where "back" takes the goods. */
  @ApiPropertyOptional() pickupLabel?: string;
  /** A return: the load its goods were refused on. */
  @ApiPropertyOptional({ type: FreightLink }) returnOf?: FreightLink;
  /** A store's own parcel called off at a hub, brought to its door as this load; and the most it allows, which it may raise. */
  @ApiPropertyOptional({ type: FreightBringsBack }) bringsBack?: FreightBringsBack;
  /** FP3b — the sender's claim, as far as it has got. */
  @ApiPropertyOptional({ type: FreightClaim }) claim?: FreightClaim;
  /** FP6 — the shareable key behind the tracking link, and the link itself, so the shipper can hand it on. */
  trackingKey?: string;
  trackingUrl?: string;
  /** FP6 — who is carrying it, once taken: the driver's display name and the plate. No phone, no fleet internals. */
  @ApiPropertyOptional() carrier?: { driverName?: string; plate?: string; vehicleClass?: string };
  /** 2026-11-15 — who has it now: the company carrying it and its kind of vehicle; taken but not yet picked up, said so (plan R1). */
  @ApiPropertyOptional({ type: NowWithView }) nowWith?: NowWithView;
  /** FP6 — the shipper's rating, once given. */
  @ApiPropertyOptional() rating?: { stars: number; issues: string[]; at: string };
  /** FP6 — true while the shipper may rate: delivered, within the rating window. Re-rating is allowed (last wins). */
  canRate: boolean;
  /** FP8 — the times a driver handed this load back before pickup, most recent last. Reason and time only. */
  /** CL1 — the agreed term, the place it names, and who it puts the loss on. */
  @ApiPropertyOptional() incoterm?: string;
  @ApiPropertyOptional() namedPlace?: string;
  @ApiPropertyOptional({ enum: ['sender', 'receiver'] }) claimant?: 'sender' | 'receiver';
  @ApiPropertyOptional() handBacks?: Array<{ reason: string; at: string }>;
  /** FP7 — the sender's own instructions, and whether they can still be rewritten (before pickup) or only added to. */
  @ApiPropertyOptional({ type: FreightInstructionsView }) instructions?: FreightInstructionsView;
  /** 2026-11-13 — what it takes to move it: each end, what the driver brings, the extra work, the handling marks. */
  @ApiPropertyOptional({ type: LoadWorkView }) work?: LoadWorkView;
  @ApiProperty({ enum: ['edit', 'amend', 'none'] })
  instructionsMode: 'edit' | 'amend' | 'none';
  /** 2026-12-22 — our label on each package, as the sender chose; and whether it may still change (until the goods are taken over). */
  @ApiPropertyOptional() labelled?: boolean;
  @ApiPropertyOptional() labelsOpen?: boolean;
  /** 2026-12-24 — how its packages are told apart: our label, the receiver's name on each, or the sender's own labels. Absent: not said. */
  @ApiPropertyOptional({ enum: MARKINGS }) marking?: Marking;
  /** Who receives it, where the load names them: the name its packages may carry. Absent, there is no name to write. */
  @ApiPropertyOptional() receiverNamed?: string;
  /** …and what the packages are: how many, a line for each kind, and the loading floor they take. */
  @ApiPropertyOptional() packages?: number;
  @ApiPropertyOptional({ type: [PackageLine] }) packageLines?: PackageLine[];
  @ApiPropertyOptional() loadingMetres?: number;
  /** 2026-12-24 — its sender's own packing list, attached; and the labels its driver scanned at the pickup and at the delivery. */
  @ApiPropertyOptional({ type: OwnPackingListView }) ownPackingList?: OwnPackingListView;
  @ApiPropertyOptional({ type: LoadScans }) scans?: LoadScans;
  @ApiPropertyOptional() countedAtPickup?: number;
  /** The carrier's reservations at taking over, and the sender's answer once given (CMR Art. 8(2)). */
  @ApiPropertyOptional() reservations?: { note: string; at: string; answer?: ReservationAnswer };
  /** 2026-12-23 — the photographs its note names, opened through the load (GET dispatch/freight/:id/photos/:mediaId): the sender sees them, not only that they exist. */
  @ApiPropertyOptional({ type: [LoadPhoto] }) photos?: LoadPhoto[];
  /** 2026-12-23 — whoever sent it may write to the driver who has it: from when it is taken until seven days after delivery. */
  @ApiPropertyOptional() canMessage?: boolean;
  /** 2026-12-23 — past the time it was to arrive, or what its driver said of when it comes (load-overdue.ts). */
  @ApiPropertyOptional({ type: LoadLate }) late?: LoadLate;
  /** FP3b — true while the sender may still claim: delivered, no claim yet, within the claim window. */
  canClaim: boolean;
  /** Held by the police, customs or another authority on the road, as its driver said: who and where, since when. */
  @ApiPropertyOptional({ type: HeldByAuthority }) heldByAuthority?: HeldByAuthority;
  /** Round 14 — what the driver said on the road: at a border post, cleared it, at a hub. In order; no driver, no position. */
  @ApiPropertyOptional({ type: [LoadPassageView] }) passages?: LoadPassageView[];
  /** Round 14 — a load that crosses a border: where it has got to, the wait it is promised, and when it is expected. */
  @ApiPropertyOptional({ type: LoadCrossing }) crossing?: LoadCrossing;
  /** Round 15 — its seals: as written, found on the door at pickup, replaced by customs at a post, found broken, at delivery. */
  @ApiPropertyOptional({ type: [LoadSealView] }) seals?: LoadSealView[];
  /** Round 25 — its cold chain broken on the road: the reading that broke it, and when. Absent on a load that never broke it. */
  @ApiPropertyOptional({ type: ColdChainBreachView }) coldChainBroken?: ColdChainBreachView;
  /** 2026-11-03 — kept cold: the range it is kept in, the sender's own or the usual 2–8 °C. Absent on goods not carried cold. */
  @ApiPropertyOptional({ type: KeptBetweenView }) keptBetween?: KeptBetweenView;
  /** Round 26 — in one country, on the road: when it is expected, and the pace that rests on. Absent where its carrier's plan has the hour. */
  @ApiPropertyOptional({ type: LoadArrival }) arrival?: LoadArrival;
  /** A match: the poster pays the driver directly, at the price agreed here — SeeBuyGet holds no money for it. */
  @ApiPropertyOptional() paysDriverDirect?: boolean;
  /** …and the driver, or their fleet's office, says it was paid: when and how much. Their word, not ours. */
  @ApiPropertyOptional({ type: PaidDirect }) paidDirect?: PaidDirect;
  /** …or, delivered, says it was NOT paid yet (absent once said paid). */
  @ApiPropertyOptional({ type: NotPaidDirect }) notPaidDirect?: NotPaidDirect;
  /** …and the shipper's answer that it paid, with its reference (absent once said paid). */
  @ApiPropertyOptional({ type: PaidDirectAnswer }) paidDirectAnswer?: PaidDirectAnswer;
  /** Said not paid, not yet answered: the shipper may answer that it paid. */
  @ApiPropertyOptional() canAnswerNotPaid?: boolean;
}

/** FP3b — what the sender gets back for opening a claim. */
export class FreightClaimResponse {
  freightId: string;
  code: string;
  @ApiProperty({ type: FreightClaim })
  claim: FreightClaim;
}

/** FP3b — one open freight claim as the operator's queue reports it. */
export class FreightClaimQueueRow {
  freightId: string;
  code: string;
  description: string;
  destLabel: string;
  @ApiProperty({ enum: FREIGHT_CLAIM_KINDS })
  kind: FreightClaimKind;
  reason: string;
  raisedAt: string;
  raisedBy: string;
  senderName: string;
  carrierName?: string;
  /** What the sender paid for carriage through the network, if anything — a figure, never a cap. */
  carriage?: number;
  /** FP8 — what the network paid the carrier for the haul (accrued at delivery); an upheld award is taken back up to this. */
  @ApiPropertyOptional() carrierPaid?: number;
  /** CL1 — the agreed trade term, and who it puts a loss in transit on. Absent where no term was recorded. */
  @ApiPropertyOptional() incoterm?: string;
  @ApiPropertyOptional({ enum: ['sender', 'receiver'] }) claimant?: 'sender' | 'receiver';
  /** CL1 — why that party has standing, in the words the console shows beside the decision. */
  @ApiPropertyOptional() standingWhy?: string;
  currency?: string;
  /** Whether a sister billed this load and so holds a provision to award from. False = decide with a reason only. */
  coverable: boolean;
  awardCap: number;
  @ApiProperty({ enum: ['sanity-bound', 'none'] })
  /** `free-limit`: the billing company has stated cover, up to `awardCap`. `none`: nothing of ours pays — nothing can be awarded. */
  capBasis: 'free-limit' | 'none';
  evidence: string[];
  attempts: number;
  receiverName?: string;
}

/** FP3 — what a sender gets back for withdrawing a load: never the freight record (it carries the buyer's hash). */
export class FreightCancelledResponse {
  freightId: string;
  code: string;
  @ApiProperty({ enum: FREIGHT_STATUSES })
  status: FreightStatus;
  cancelledAt: string;
  /** The charge handed back to a billed sender, when there was one. */
  refunded?: number;
}

export class PostedFreightResponse {
  @ApiProperty({ type: [PostedFreightRow] })
  items: PostedFreightRow[];
  /** 2026-11-29 — how many there are in all (with words searched for: how many match), whatever page `items` is. */
  @ApiPropertyOptional() total?: number;
  /** How many more are in the archive (done for 60 days), not among these: asked for with `older=1`. */
  @ApiPropertyOptional() older?: number;
}

/** The buyer-facing, PII-free projection of a diverted freight job — the freight analogue of a
 *  ConsumerParcelView, shown in the buyer's "my shipments" so a diverted order never disappears. */
export class FreightShipmentView {
  /** 2026-11-15 — to its receiver: the delivery code to give the driver, while it is on its way; who has it now (R1, R2). */
  @ApiPropertyOptional() deliveryCode?: string;
  @ApiPropertyOptional({ type: NowWithView }) nowWith?: NowWithView;
  freightId!: string;
  code!: string; // human FRT-NNN reference
  status!: FreightStatus;
  cargoClass!: string;
  destLabel!: string;
  weightKg!: number;
  trackingKey?: string;
  externalOrderId?: string;
  equipmentGaps!: Array<'origin' | 'dest'>;
  createdAt!: string;
  /** When the load is booked to be picked up (ISO) — set for a scheduled/planned freight, absent for ship-now. */
  scheduledPickupAt?: string;
  timeline!: Array<{ status: FreightStatus; at: string }>;
  /** S33b — for a cold-chain order, whether its temperature chain was broken in transit (a PII-free boolean:
   *  the buyer sees "temperature maintained" vs a "temperature alert", never the raw readings). */
  tempBreached?: boolean;
}

/** A unit a driver can claim, normalised across totes and freight. */
/**
 * Round 37 — A BAG TAKEN ON ITS SEAL: what the driver who holds it is told of how it was closed. Never the number: they
 * read it off the seal. 2026-12-03 — and no check of it either (it was sent for the app to check a reading against with no
 * signal): a short number could be tried against it until it fit, by anybody shown the card. The server reads it, and three
 * wrong in a row hold the bag (BagClosureService, SEAL_WRONG_TO_HOLD).
 */
export class BagSealForDriver {
  @ApiProperty({ enum: ['seal', 'photo'] }) closedWith!: 'seal' | 'photo';
  /** This driver has read it and photographed it already. */
  taken!: boolean;
}

/** Round 39 — one country's operations desk, as its company wrote it on its own card: the number a held driver rings. */
export class DeskNumber {
  /** ISO-3166 — the country this desk answers for. */
  @ApiProperty() country!: string;
  /** The company of ours in that country. */
  @ApiProperty() company!: string;
  @ApiProperty() phone!: string;
}

/** 2026-12-12 — the release by customs as the driver's card says it. */
export class ClaimBorderRelease {
  @ApiProperty() reference: string;
  @ApiPropertyOptional() place?: string;
  @ApiProperty() at: string;
  @ApiProperty() agent: string;
}

export class Claimable {
  kind: ClaimableKind;
  /** 2026-12-24 — how its packages are told apart, as the sender said (MARKINGS); `labelled` stays true for our label. */
  @ApiPropertyOptional({ enum: MARKINGS }) marking?: Marking;
  /** …what they are, a line for each kind — whole once the load is this driver's — and the loading floor they take side by side. */
  @ApiPropertyOptional({ type: [PackageLine] }) packageLines?: PackageLine[];
  @ApiPropertyOptional() loadingMetres?: number;
  /** …and how many this driver counted as they took the goods over. */
  @ApiPropertyOptional() countedAtPickup?: number;
  /** 2026-12-24 — our labels, to scan as the goods change hands; and the packing list its sender attached. While it is this driver's. */
  @ApiPropertyOptional({ type: LabelCodes }) labels?: LabelCodes;
  @ApiPropertyOptional({ type: OwnPackingListView }) ownPackingList?: OwnPackingListView;
  /** 2026-12-22 — each package carries our label with the load's code: give each to the receiver named on it. */
  @ApiPropertyOptional() labelled?: boolean;
  /** 2026-12-22 — who it is for, by the name the sender gave: said once the load is this driver's. */
  @ApiPropertyOptional() forName?: string;
  /** 2026-11-13 — delivered only with the code the sender gave whoever receives it (a load paid first, part 3b). */
  @ApiPropertyOptional() deliveryCodeNeeded?: boolean;
  /** 2026-11-15 — the code was emailed to the receiver: check they are this person before handing it over (plan R2). */
  @ApiPropertyOptional() checkName?: string;
  /**
   * A MATCH (the user, 2026-10-27): the shipper pays the driver directly, at the price agreed here — SeeBuyGet holds no
   * money for this load and pays nothing for it. Said before a driver takes it. Absent where SeeBuyGet pays.
   */
  @ApiPropertyOptional() paidByShipper?: boolean;
  /** …and how many of this shipper's loads drivers said were NOT paid, still unpaid a week later (2026-10-27). Absent: none. */
  @ApiPropertyOptional() shipperUnpaid?: number;
  /** …and on how many of its loads said not paid the shipper answered that it paid, with a reference: disputed, not unpaid. */
  @ApiPropertyOptional() shipperDisputed?: number;
  /** …and the driver, or their fleet's office, said it was paid: when and how much. Until then the driver may say so. */
  @ApiPropertyOptional({ type: PaidDirect }) paidDirect?: PaidDirect;
  /** Freight crossing a border whose shipper has not yet signed its commercial invoice: it cannot be taken over yet. */
  invoiceMissing?: boolean;
  /** Round 38 — the load's commercial invoice is this driver's to show at the border: across one, from pickup on. */
  invoiceToShow?: boolean;
  /** 2026-11-10 — between Kenya and Ethiopia: what its border manifest still lacks before pickup (in words), and from pickup on that it is the driver's to show. */
  borderManifest?: { missing: Array<{ key: string; who: 'shipper' | 'carrier'; words: string }>; toShow: boolean };
  /** 2026-12-12 — a road load across a border: customs released it, as its clearing agent recorded it (part 7's W3). Its number, where, when, and the agent's company — never who of its people. */
  @ApiPropertyOptional({ type: ClaimBorderRelease }) borderRelease?: ClaimBorderRelease;
  /** 2026-11-11 — a bag sent to another hub because the one it went to is down; the extra leg paid where it was on board. */
  redirected?: { fromName: string; toName: string; paidExtra: boolean; extraKm?: number };
  /** 2026-11-12 — a whole bag for a far hub: carried this leg to its next stop, passed on unopened there (step 5). */
  throughTo?: string;
  /** Round 38 — a seal the pickup country's company requires on this load, and none written: why, in words. Not to be taken over yet. */
  sealMissing?: string;
  /** Round 40 — this load's container or closed body is inspected at seven points, each photographed, before it is taken over. */
  inspection?: { kind: 'container' | 'closed'; points: string[] };
  /** 2026-11-01 — handed in at, or collected from, an airline's cargo terminal: what the gate asks for there. */
  airTerminal?: { side: 'acceptance' | 'collection'; awb: string; airline: string; handler: string; pieces: number };
  /** 2026-11-01 — a truck run as a flight, in words: carried under road law, the waybill a reference only. */
  truckFlight?: string;
  /** 2026-11-23 — Romania's UIT or Bulgaria's UTN to show at a check, or why none is needed (fiscal-codes.ts). */
  @ApiPropertyOptional({ type: [FiscalCodeCard] }) fiscalCodes?: FiscalCodeCard[];
  /** 2026-11-24 — codes only, or with any reason for none the sender gave. */
  @ApiPropertyOptional({ enum: ['declared_with_codes', 'exempt_declared_by_sender'] }) fiscalCompliance?: 'declared_with_codes' | 'exempt_declared_by_sender';
  /** 2026-12-09 — S7: not to be taken over until its sender gives its word on the codes: said on the card before the driver drives there. */
  @ApiPropertyOptional() fiscalWordAwaited?: boolean;
  /** 2026-11-01 — the space the load takes, in cubic metres. */
  volumeM3?: number;
  /** Round 39 — the operations desks a driver held at a checkpoint rings: the pickup country's company's, and the destination's when it is another. */
  @ApiPropertyOptional({ type: [DeskNumber] }) desks?: DeskNumber[];
  /** Round 14 — a load on the road: what the driver needs to say it is at a border, has cleared it, or is at a hub. */
  @ApiPropertyOptional({ type: LoadPassageForDriver }) passage?: LoadPassageForDriver;
  /** Round 15 — the seals to read off the door at pickup (and look at with the receiver): what each is, never its number. */
  @ApiPropertyOptional({ type: [SealToFind] }) seals?: SealToFind[];
  /** Round 37 — a bag, to the driver holding it: how it was closed, and whether they have read its seal. */
  @ApiPropertyOptional({ type: BagSealForDriver }) bagSeal?: BagSealForDriver;
  /** 2026-12-04 — a bag's GS1 returnable-asset code (GRAI), as on its barcode: the app tells its own barcode from another's. */
  @ApiPropertyOptional() grai?: string;
  /** Round 35 — held under the tamper protocol: it does not change hands until operations releases it. */
  @ApiPropertyOptional({ type: UnitHold }) held?: UnitHold;
  /** Round 35 — tampering was reported at the receiver's door: the seals may be said not as the note says once released. */
  @ApiPropertyOptional() doorReported?: boolean;
  /** Refused at the door, and the sender not yet decided: until when the driver keeps the goods (the user, 2026-10-27). */
  @ApiPropertyOptional() refusedUntil?: string;
  /** A part refused at the handover: how many packages the driver keeps until then. The load itself was delivered. */
  @ApiPropertyOptional() refusedPart?: number;
  /** A return: refused goods carried on as this new load — the load they were refused on. */
  @ApiPropertyOptional({ type: FreightLink }) returnOf?: FreightLink;
  /** A store's parcel to collect at a hub's counter, which hands it over by the driver's pass (2026-10-27). */
  @ApiPropertyOptional({ type: FreightCollectAtHub }) collectAtHub?: FreightCollectAtHub;
  /** Held by the police, customs or another authority on the road, as its driver said: until they say it was let go. */
  @ApiPropertyOptional({ type: HeldByAuthority }) heldByAuthority?: HeldByAuthority;
  /** 2026-12-23 — whoever sent it reads our messages: its driver may write to them from the load. */
  @ApiPropertyOptional() canMessage?: boolean;
  /** 2026-12-23 — past the time it was to arrive: its driver says, in one tap, whether it is delivered or when it comes. */
  @ApiPropertyOptional({ type: LoadLate }) late?: LoadLate;
  ref: string; // toteCode | freightId — the API identifier the pickup/load/deliver calls use
  /** S32b — the human-readable reference to SHOW a driver (TOTE-042 / FRT-007). For a tote this equals ref;
   *  for freight ref is the opaque frt_… id, so the readable FRT-NNN code must ride separately. */
  code?: string;
  pickupLocation: GeoPoint;
  pickupLabel: string;
  /** A bag taken at a hub: whether it is open now, and how to reach somebody there. */
  @ApiPropertyOptional({ type: HubAtStop }) pickupHub?: HubAtStop;
  destLabel: string;
  /** A bag going to a hub: the same, for the door it is driven to. */
  @ApiPropertyOptional({ type: HubAtStop }) destHub?: HubAtStop;
  /** 2026-12-25 — a load going to a business's receiving point that keeps receiving hours: those hours, and whether it is open now. */
  @ApiPropertyOptional({ type: DoorAtStop }) destDoor?: DoorAtStop;
  /**
   * The haul destination as a PLACE, so pricing and routing can work the pickup→dropoff leg.
   *
   * Freight has always set it. A bag now does too: it addresses itself to a node or to a zone, and both
   * resolve — a zone to the hub that serves it, which is genuinely where such a bag is driven. Still
   * absent where neither resolves, because a coordinate here becomes a distance and a direction, and a
   * guessed one would be worse than none.
   */
  destLocation?: GeoPoint;
  weightKg: number;
  /** D9 — how many packages the note says, and of what: what the receiver counts against at the door. Absent: not stated. */
  @ApiPropertyOptional() packages?: number;
  @ApiPropertyOptional({ enum: PACKAGING }) packaging?: Packaging;
  fragile: boolean;
  bulk: boolean;
  /** S32b — the underlying tote/freight status (available | claimed | in_transit | …). Lets the driver app
   *  decide the next action on a claimed load: a claimed freight needs PICK-UP, an in-transit one needs DELIVER. */
  status?: string;
  /** FP5 — put on this driver by their fleet office (by whom, when), so the app can say it was not their choice. */
  @ApiPropertyOptional() assignedBy?: { name?: string; at: string };
  /** FP7 — the sender's instructions for the door, with a contact to dial. Only the driver holding the load reads them. */
  @ApiPropertyOptional({ type: FreightInstructionsView }) instructions?: FreightInstructionsView;
  /** 2026-11-13 — what it takes to move it: each end, what the driver brings, the extra work, the handling marks. */
  @ApiPropertyOptional({ type: LoadWorkView }) work?: LoadWorkView;
  /** F1 — a booked-for-later freight's pickup date, so the driver's offer reads "reserve now, pick up on <date>". */
  scheduledPickupAt?: string;
  /** CA6 — the country at each end of a freight, where it is known. */
  pickupCountry?: string;
  destCountry?: string;
  /** BL1 — uncleared goods, and the country whose transit licence carrying them needs. */
  bonded?: boolean;
  bondCountry?: string;
  /**
   * BAGS ONLY — how many parcels are inside, and how full it is against a bag's capacity.
   *
   * What the pay is made OF. A bag now earns for the road AND for what it carries, so a driver shown only a
   * figure has to take it on trust; these two are the reason it is that figure. The fill is also the only
   * way to tell a bag worth a whole slot from one worth a fifth of it, which is the decision when the hold
   * has two spaces left and the day is not over.
   */
  parcels?: number;
  fillPct?: number;
  /** S31 — vehicle capabilities this load's cargo requires (a tote's perishable/hazardous parcels →
   *  cold chain / hazmat). A vehicle lacking any is not offered the load. */
  requiredCapabilities?: VehicleCapability[];
  /** S32 — load/unload equipment this load requires (a heavy-class freight → a forklift/tail-lift/crane).
   *  A vehicle whose equipment manifest lacks any is not offered the load. */
  requiredEquipment?: Equipment[];
  /** S34 — once a freight is claimed its price is locked; a claimed load carries the driver's agreed earning
   *  (and its breakdown) so "my loads" always shows what the job pays. Undefined for a tote / an unclaimed load. */
  lockedPrice?: number;
  /** 2026-12-23 — the money `lockedPrice` is in for this driver: the load's own where its shipper pays them, else what SeeBuyGet pays them in. */
  currency?: string;
  priceBreakdown?: PriceBreakdown;
  /** S34c — the shipper's spend cap for this freight (the all-in charge), so suggest can skip a load whose price
   *  at this vehicle's rate would blow the shipper's budget. Undefined for a tote / an uncapped freight. */
  maxSpend?: number;
  /** S33 — the cargo model the driver app needs to render the right safety checklist + a heavy badge. */
  cargoClass?: CargoClass;
  natureCode?: CargoNature;
  /** S33 — the exact load-safety + unload checklist items THIS freight must pass. Single source of truth: the
   *  driver ticks these and sends the keys back; the backend re-derives and enforces the same set. Freight only. */
  loadChecklist?: SafetyItem[];
  unloadChecklist?: SafetyItem[];
  /** S33b — cold-chain monitoring surfaced to the driver: the safe band to keep (null = not temperature-
   *  controlled → no log control), the last logged reading, and whether the chain has been breached. */
  tempBand?: TempBand;
  lastTempC?: number;
  tempBreached?: boolean;
  /** 2026-11-06 — a bag on board going to a shop: which, and whether it is closed (point 6: find another for it). */
  destShop?: { did: string; name: string; closed: boolean };
  /** …and, once its buyers were asked, the shops picked, where most chose, how many answered. */
  shopChoice?: { picks: Array<{ did: string; name: string; km: number }>; leading: { did: string; name: string; chose: number }; answered: number; of: number; shut?: boolean; settled?: { did: string; name: string } };
}

export type OfferStatus = 'pending' | 'claimed' | 'ignored' | 'expired';

/** A suggestion pushed to a driver: "≈N min from <place>, a shipment is ready — claim it?" */
export class Offer {
  offerId: string;
  /**
   * A MATCH (the user, 2026-10-27): the shipper pays the driver directly, at the price agreed here — SeeBuyGet holds no
   * money for this load and pays nothing for it. Said before a driver takes it. Absent where SeeBuyGet pays.
   */
  @ApiPropertyOptional() paidByShipper?: boolean;
  /** …and how many of this shipper's loads drivers said were NOT paid, still unpaid a week later (2026-10-27). Absent: none. */
  @ApiPropertyOptional() shipperUnpaid?: number;
  /** …and on how many of its loads said not paid the shipper answered that it paid, with a reference: disputed, not unpaid. */
  @ApiPropertyOptional() shipperDisputed?: number;
  driverDid: string;
  kind: ClaimableKind;
  ref: string;
  pickupLabel: string;
  pickupLocation: GeoPoint;
  destLabel: string;
  /** Where the load is going, as a place — so a driver can see and navigate the whole leg rather than only
   *  the trip to the pickup. Absent when the destination cannot be resolved to a coordinate. */
  destLocation?: GeoPoint;
  weightKg: number;
  detourKm: number;
  /** CA6 — for a load that crosses a border: where it may cross, when, what to carry, and the limits. */
  @ApiPropertyOptional({ type: BorderAdvice }) border?: BorderAdvice;
  minutesAway: number;
  /**
   * WHAT THIS JOB COSTS THE DRIVER, IN MINUTES — the two figures a decision at the wheel is actually made
   * on, and the pair `detourKm` could never give.
   *
   * `collectMin` is the extra time to go and get it. `deliverMin` is the extra time that CARRYING it then
   * costs, on top of that — because a pickup next door whose destination is an hour the wrong way is not a
   * small job, and a kilometre figure computed over the pickup alone said it was.
   *
   * Time rather than distance because that is the unit a driver spends and the only one they can explain
   * to anybody else: a bus driver cannot justify eight kilometres to a bus full of passengers, but "this
   * costs you six minutes" is a sentence everybody in the vehicle understands.
   *
   * Both are measured against the road the driver DECLARED, so they are genuinely extra. With no declared
   * road there is nothing to be extra to, and they report the plain travel time instead — which is the
   * honest reading: when you have no plan, all of it is extra.
   *
   * `deliverMin` is absent when the destination cannot be placed. Never guessed: a made-up minute is worse
   * than a missing one, because this is the number somebody agrees to.
   */
  collectMin?: number;
  deliverMin?: number;
  message: string;
  /** S34 — the priced offer: the driver's earning + the transparent B + D·R·M breakdown. FREIGHT ONLY —
   *  a bag has no B + D·R·M, so read `earn` for the figure that covers both kinds. */
  price?: PriceBreakdown;
  /**
   * WHAT THIS JOB PAYS, all in — the one number the driver is agreeing to, for either kind of load.
   *
   * Freight: the same figure as `price.total`. A bag: the handling fee plus the road it will travel.
   *
   * It exists because a bag's pay stopped being a constant. Every surface used to hard-code the flat
   * loading fee, which was true then and became a LIE the moment distance and contents entered the
   * arithmetic — understating a real job on the very screen where somebody says yes to it. Indicative
   * here, against this driver's current vehicle; locked at claim, exactly as a freight's price is.
   */
  earn?: number;
  /** BAGS ONLY — what the earning is made of: how many parcels are inside, and how full the bag is. See
   *  Claimable.parcels for why a figure without them is a figure taken on trust. */
  parcels?: number;
  fillPct?: number;
  createdAt: string;
  expiresAt: string;
  status: OfferStatus;
}

/* ------------------------------------------------------ FP6: the public tracking view of a load -- */

/** Round 15 — a seal as the tracking page shows it: its number and whether it is still on. Nothing about who or why. */
export class TrackSeal {
  number: string;
  @ApiProperty({ enum: SEAL_STATES }) state: SealState;
}

/** One rung of a load's journey, as the public tracking page draws it. */
export class FreightTrackStep {
  @ApiProperty({ enum: FREIGHT_STATUSES })
  status: FreightStatus;
  at: string;
}

/**
 * FP6 — a load as the holder of its tracking link sees it: the journey, the carrier as they would meet
 * them at the door, and nothing that identifies a person beyond that. No phone hash, no note text, no
 * money, no proposals — the KEY is the credential, and a key can be forwarded.
 */
export class FreightTrackView {
  @ApiProperty({ enum: ['freight'] })
  kind: 'freight';
  /** The human reference (FRT-018). */
  ref: string;
  @ApiProperty({ enum: FREIGHT_STATUSES })
  status: FreightStatus;
  description: string;
  weightKg: number;
  /** 2026-12-24 — how many packages, and of what: what whoever waits for it counts at the door. */
  @ApiPropertyOptional() packages?: number;
  @ApiPropertyOptional({ type: [PackageLineBrief] }) packageLines?: PackageLineBrief[];
  pickupLabel: string;
  destLabel: string;
  destLocation?: GeoPoint;
  scheduledPickupAt?: string;
  /** Who is carrying it, once taken — the company, the driver's display name, the vehicle. */
  @ApiPropertyOptional() carrier?: { name: string; driverName?: string; plate?: string; vehicleClass?: string };
  @ApiProperty({ type: [FreightTrackStep] })
  steps: FreightTrackStep[];
  /** The doors the driver stood at and could not hand over at, most recent last. Outcome and time only. */
  @ApiPropertyOptional({ type: [FreightDeliveryAttempt] }) attempts?: Array<Pick<FreightDeliveryAttempt, 'outcome' | 'at'>>;
  /** Who took the goods in, once delivered — the name the driver recorded, as it stands on the consignment note. */
  receiverName?: string;
  /** Withdrawn: when, and by the sender, the network or — on a run — the carrier. Never the reason: that is between the parties. */
  @ApiPropertyOptional() cancelled?: { at: string; by: 'sender' | 'network' | 'carrier' };
  /** Refused at the door: when, and once decided what became of the goods. Never the receiver's reason: between the parties. */
  @ApiPropertyOptional({ type: FreightTrackRefused }) refused?: FreightTrackRefused;
  /** This is one load of an order that comes in several — and all of them, each with where it has got to. */
  @ApiPropertyOptional({ type: LoadOf }) partOf?: LoadOf;
  @ApiPropertyOptional({ type: [TrackLoad] }) loads?: TrackLoad[];
  /** This load was put back together with the rest of its order: it is not coming on its own. */
  @ApiPropertyOptional() rejoined?: boolean;
  /**
   * WHEN, for whoever is waiting at the door. The user, 2026-10-06: "Day always, time once on its way."
   * `expectedOn` — the day an order was placed for, from the moment it is ordered until it is delivered or withdrawn.
   * `expectedAbout` — about when its carrier's plan has it at the door, and only once the goods are on the road:
   * until then the day can be planned again, and this page is read by anybody holding the link, who is told nothing
   * when it changes. Gone again after a door nobody answered — the plan's hour has passed.
   */
  @ApiPropertyOptional() expectedOn?: string;
  @ApiPropertyOptional() expectedAbout?: string;
  /**
   * It is late, on its carrier's own clock: `day` the day it was expected has gone · `hour` it is on the road and
   * the hour above has passed. Without this the page went on saying "expected" of a day that was over.
   */
  @ApiPropertyOptional({ enum: TRACK_LATE }) late?: TrackLate;
  /**
   * Where the goods travel: `board` a load a carrier took off the open board (absent means this) · `run` space
   * booked on a carrier's scheduled run, which leaves at `scheduledPickupAt` whether or not anybody else is aboard.
   */
  @ApiPropertyOptional({ enum: ['board', 'run'] }) on?: 'board' | 'run';
  /** Held on the way by an authority, as its driver said: since when — never by whom, on a page anybody with the link reads. */
  @ApiPropertyOptional({ type: HeldOnTheWay }) heldOnTheWay?: HeldOnTheWay;
  /** Round 14 — what its driver said on the road: at a border post, cleared it, at a hub. No driver, no position. */
  @ApiPropertyOptional({ type: [LoadPassageView] }) passages?: LoadPassageView[];
  /** Round 14 — crossing a border: where it has got to, the wait it is promised and what that rests on, when it is expected. */
  @ApiPropertyOptional({ type: LoadCrossing }) crossing?: LoadCrossing;
  /** Round 26 — in one country, on the road: when it is expected, and the pace that rests on. Absent where `expectedAbout` says the hour. */
  @ApiPropertyOptional({ type: LoadArrival }) arrival?: LoadArrival;
  /** Round 15 — the seal numbers, so whoever receives it can look at the door; and whether each is on, replaced or broken. */
  @ApiPropertyOptional({ type: [TrackSeal] }) seals?: TrackSeal[];
}
