// PUDO Light domain (Compendium Ch 12–19). The emerging-market Tier 1/2 on-ramp. Reuses the GLOS
// backbone (DID, vault, wallet, ledger, events) but models its own light parcel/agent/corridor flow.

import type { PublicWay } from './parcel-way';
import type { HubDown, ToteRedirect } from './hub-down.types';
import type { ScaleStanding, SiteEquipment, SiteLimits, SiteTools } from './site-tools';
import { CargoClass, CargoNature, Equipment } from './cargo.types';
import type { OffPlanReason, OffPlanStep } from './route-plan.types';
import type { NowWithView } from './now-with.types';
import { FxRate } from '../../foundation/money/fx.service';
import { BorderCrossing, UnionPassage } from './country';
import type { RoadRouteCard, RoadRouteRef } from './border-routes.types';
import { UnitHold } from './tamper.types';
import { ApiHideProperty } from '@nestjs/swagger';
import type { FormerName, NameRefused } from './former-names';
import type { OpenLonger } from './open-longer';
import type { Said } from './notice-words/say';
import { SiteStop } from './site-stop';
import type { ShopClosure } from './shop-closure';
import type { LastLegVehicle } from './last-leg';
import type { PaidAtCounter } from './counter-pay.types';
import type { ParcelCarrier, ParcelCarrierBooked } from './carrier.types';
import type { ParcelSale } from './sale.types';

/** 2026-12-10 (w6-hub round 3) — an approved place's address change that staff have not looked at yet: the address before, and when. */
export class AddressChanged {
  /** The address it gave before; absent where it gave none. */
  from?: string;
  at: string;
  /** 2026-12-10 (w6-hub round 4) — when staff last asked it to drop its own pin, since this change; never who (its staff history). */
  pinAskedAt?: string;
  /** 2026-12-10 (w6-hub round 4) — when it dropped its own pin, since this change: asking again is refused. */
  pinnedAt?: string;
  /** 2026-12-13 — a hub's town changed too: its place is said with its town, before (`from`) and now. */
  withTown?: boolean;
}

/** A map pin. Named (not an inline literal) so it is one reusable schema in the contract. */
export class GeoPoint {
  lat: number;
  lng: number;
}

/** One line in an order — the buyer's cart as it travels to the merchant console. */
export class LineItem {
  name: string;
  qty: number;
}

/** Declared parcel dimensions (cm) that derive the size tier. */
export class Dimensions {
  l: number;
  w: number;
  h: number;
}

export type AgentStatus = 'DRAFT' | 'KYC_PENDING' | 'APPROVED_UNFUNDED' | 'ACTIVE' | 'LOCKED';
/** Business availability the agent controls (Risk #30 store closure), distinct from the lifecycle status. */
export type OpenState = 'open' | 'closed';

/** The agent-eligibility "filter" (Compendium 18.1). Hard requirements gate onboarding. */
export class AgentRequirements {
  androidVersion: number; // ≥ 10
  reliablePower: boolean;
  tradingLicence: string; // licence number/reference (must be present)
  /** The owner's declaration of a clean criminal record — asked only where the shop's country's law asks it (2026-12-15, E5). */
  criminalRecordClear?: boolean;
  canFloatCod?: boolean; // preferred, not required
}

export type Weekday = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';
export class DayHours {
  open: string; // "HH:MM"
  close: string; // "HH:MM"
}
/**
 * 2026-12-17 — A SHOP'S DAY (the common practice of Google Business Profile and OpenStreetMap's opening_hours): up to three periods,
 * a lunch break between them. `open`/`close` is its first period (as every shop's day was before, so hours kept then still read the
 * same); `more`, the periods after it, in order. A period that closes at or before it opens closes after midnight, and belongs to the
 * day it opened (Friday 18:00–02:00 is Friday's). An interface, not a class: a hub's and a site's days (DayHours) keep one period.
 */
export interface ShopDay {
  open: string;
  close: string;
  more?: Array<{ open: string; close: string }>;
}
/** Weekly opening schedule. A missing/null day means closed that day. */
export type WeeklyHours = Partial<Record<Weekday, ShopDay | null>>;

/** Shelf as a grid: columns are colour-coded, rows numbered (e.g. slot "Green-3"). */
export class ShelfConfig {
  rows: number;
  cols: number;
  consolidationSlots?: string[]; // labels the agent pooled for multiple small (S) parcels — letters/envelopes
}
export class ShelfSlot {
  label: string; // e.g. "Green-3"
  color: string; // column colour
  row: number;
  col: number;
  occupiedBy?: string; // a normal slot's single parcelId
  consolidation?: boolean; // a bundle slot: pools multiple small parcels
  items?: string[]; // a bundle slot's pooled parcelIds
  maxItems?: number; // a bundle slot's capacity
}

/** KYC documents collected to move DRAFT → KYC_PENDING (Compendium 18.5). */
export class KycDocuments {
  /** The owner's ID photo while it waits for staff; deleted at their decision (the owner, 2026-11-01: "People's ID photos only" — as a driver's since 2026-10-30). */
  idCopyRef?: string;
  /** When the ID photo was deleted, the papers having been checked. */
  idPhotoDeletedAt?: string;
  tradingLicenceRef: string;
  shopPhotoRefs: string[]; // at least one
  submittedAt: string;
}

export class Agent {
  agentId: string;
  did: string;
  vaultRef: string; // Golden Record PII (name, national ID, mobile) in the IdentityVault
  /** 2026-11-13 — the mobile's fingerprint (never the number): whether this account is on its country's test list. */
  phoneHash?: string;
  shopName: string;
  /**
   * 2026-12-09 — THE NAMES IT WAS KNOWN BY (P3; former-names.ts), the latest first, the last ten: a former name still finds the
   * shop for 90 days after it was left, and lists show it as "formerly …" beside the current name. Absent: never renamed.
   */
  formerNames?: FormerName[];
  /**
   * 2026-12-09 — THE NAME SEEBUYGET STAFF REFUSED (moderation; former-names.ts): which, why (the shop reads it), when — never who.
   * Its next rename does not wait 30 days, and may not be this name; let go once it renames.
   */
  nameRefused?: NameRefused;
  /**
   * THE NATIONAL ID IT REGISTERED WITH WENT TO SOMEBODY ELSE, by a decision of two members of staff
   * (id-dispute.service.ts). Nothing new is taken in at the counter until an ID of the shopkeeper's own is on
   * record; what is on the shelf is still collected.
   */
  idHold?: { reference: string; at: string };
  /**
   * 2026-12-09 — STOPPED BY SEEBUYGET STAFF (the owner's S3; site-stop.ts): no new parcel is taken in at its counter and no new
   * booking names it; its shelf is handed out and collected, its bags go out, and parcels booked before go on. Its status stays
   * ACTIVE. The shop reads why; who stopped it is kept in its staff history (AgentService.staffHistory), never here.
   */
  stoppedByStaff?: SiteStop;
  zone: string;
  /** The country this shop stands in (ISO-3166 alpha-2). It decides which sister contracts it, and a
   *  journey that leaves it crosses a border. Absent on every pre-slice record, which reads as this
   *  deployment's home country — read it through AgentService.countryOf, never off the field. */
  country?: string;
  /** The sister company this shop is contracted to — it buys the shop's handling and owes it the fee.
   *  A shop sits in exactly one country, so this is unambiguous. Absent on pre-entity records; read it
   *  through AgentService.entityIdOf(). */
  entityId?: string;
  location: GeoPoint; // map pin (provided, or geocoded from the address)
  /**
   * 2026-12-09 — WHO PLACED IT (w2-shop): `pin` once the shop dropped its own pin (at sign-up or from its Shop app); `address` where
   * it stands where its address placed it — a shop staff put on the network, until it drops its own. Absent reads as the address
   * (shop-set-up.ts locatedByOf): a record from before the field says nothing of who placed it. Never a stand-in position: an
   * address that finds no place is refused at the door (AgentService.register).
   */
  locatedBy?: 'pin' | 'address';
  /**
   * 2026-12-20 — THE TOWN OR CITY THE SHOP SAYS IT IS IN, confirmed on its own location sheet (the gazetteer's name where it knows the
   * place). The figures count the shop there. Absent: worked out from its pin (fact-days.ts cityAt), and offered to it to confirm.
   */
  city?: string;
  /**
   * 2026-12-09 (w6-hub) — WHERE ITS TYPED ADDRESS PLACES IT, found by the address search when it was registered (or, for a shop placed
   * from its address before this was kept, where it stood when it dropped its own pin). Kept beside its own pin so staff see how far
   * apart the two are (shop-set-up.ts pinFromAddressKm) — advice before approval, never a gate. Absent where no address found a place.
   */
  addressPlace?: GeoPoint;
  /**
   * 2026-12-09 (w6-hub round 2) — HOW PRECISE THAT PLACE IS, as the address search graded it (geocoder.ts addressFoundTo): `street`
   * where the street or the house was found, `town` where only a town or an area was — its middle. A pin is measured only against
   * a street (shop-set-up.ts pinFromAddressKm); absent reads as `town`.
   */
  addressFoundTo?: 'street' | 'town';
  /**
   * 2026-12-10 (w6-hub round 3) — AN APPROVED SHOP CHANGED ITS ADDRESS and no member of staff has looked yet: the address it gave
   * before, and when. Its country's staff who vet places are told (staff-notice.sources.ts 'address-changes'); the shop keeps working
   * — the change is re-checked by staff, never held (common practice: a verified business's change of address is reviewed after the
   * fact, the business not suspended for it). Gone once staff have looked; who looked is in its staff history only.
   */
  addressChanged?: AddressChanged;
  physicalAddress?: string; // typed physical address (optional if a pin is given)
  landmark: string; // no street addresses — landmark + GPS
  openState: OpenState; // agent-controlled open / temporarily-closed
  /** 2026-11-09 — when it said "Close for now": the time it was closed is given back to its shelf's buyers when it opens. */
  closedAt?: string;
  /**
   * 2026-11-09 — A HUB'S COUNTER (the owner: "Sort and hand out"): the hub whose counter this shop is, at its own address.
   * Its parcels cross to the hub's floor by hand, never in a bag; parcels for it are put on its shelf from the floor.
   */
  hubCounterOf?: string;
  /**
   * 2026-12-16 — ITS OWNER'S CRIMINAL RECORD, DECLARED AFTER IT WAS LET IN (E5): when its country's tick list turned the record on later,
   * its owner was asked for it once (`recordAskedAt`) and declared it (`recordDeclaredAt`; requirements.criminalRecordClear).
   * 2026-12-16 — and reminded once, 14 days after the ask (`recordRemindedAt`).
   */
  recordAskedAt?: string;
  recordRemindedAt?: string;
  recordDeclaredAt?: string;
  /** 2026-11-09 — its hub sorts only now: the counter stays closed until the hub chooses "Sort and hand out" again. */
  counterStopped?: boolean;
  openingHours: WeeklyHours; // per-day schedule (pickup window + ETA constraint)
  /**
   * 2026-12-15 — THE CLOSURES IT PLANNED (a holiday; the owner, E6; shop-closure.ts): each its first and last day, why in its own words
   * (read by SeeBuyGet's vetting staff only), and whether it was planned at short notice. Read through AgentService (closedAt, closures);
   * one over or called off is kept CLOSURE_KEPT_DAYS, then forgotten. Absent: it never planned one.
   */
  closures?: ShopClosure[];
  /**
   * 2026-12-24 — OPEN LONGER TODAY (open-longer.ts): the one day its closing time moved later, and until when. Counts for that day
   * only (hours.ts openSpans); absent or another day's: the week's hours.
   */
  openLonger?: OpenLonger;
  /**
   * 2026-12-16 (E11) — THE CLOSED DAYS OF THE CLOSURES ALREADY FORGOTTEN, by calendar year (YYYY → days): a year's limit of closed days
   * holds after a closure is deleted. Days only, never why; a year over is forgotten too (shop-closure.ts closuresForgotten).
   */
  closureDaysTaken?: Record<string, number>;
  /**
   * 2026-12-15 — ITS HOURS FELL BELOW A SHOP'S LEAST and it was told (E6: never closed by itself): the hours it was told about, so it
   * is told once for them, and again only for other hours still below. Gone once its hours meet the rule.
   */
  hoursShortToldFor?: string;
  shelf: ShelfConfig; // rows × cols → colour/number slot grid (replaces the m² cap)
  /**
   * How many outbound BAGS this shop has floor room to stage at once — the shelf's counterpart for the
   * other pile in the room. Undefined on every pre-slice record (and on a shop that has never said), which
   * reads as DEFAULT_BAG_BAYS: read it through AgentService.bagBaysOf, never off the field.
   */
  bagBays?: number;
  /**
   * 2026-11-06 — how many CLOSED bags this shop can keep waiting for a driver, in a corner (the owner: "open bags need space
   * to work around, but full bags can be kept in any empty corner, but that differs from shop to shop"). The shop says it;
   * absent reads as none (AgentService.closedBagRoomOf): every closed bag then stands where it was filled, as before.
   */
  closedBagRoom?: number;
  shopfrontMediaId?: string; // the shop-front photo shown on the My-shop dashboard (owner-gated media)
  pricePerParcel: number; // open-data handling fee the agent advertises (public — competition pressure)
  // S32c — load/unload equipment on hand at this site (MAN baseline + declared). A heavy dedicated-freight
  // job checks whether its origin/dest PUDOs can HANDLE the cargo (a pallet needs a forklift/pallet-jack);
  // a gap is flagged advisory (arrange equipment) — a small shop with only MAN cannot handle project cargo.
  equipment: Equipment[];
  deviceImei: string; // Golden Record device — agent binds to this tablet
  requirements: AgentRequirements;
  kyc?: KycDocuments;
  /** Why the last KYC decision went against them, and when. Cleared the moment they are approved.
   *  Present on a DRAFT shop = "we looked and said no", which is a different state from "never sent". */
  kycRejection?: { reason: string; at: string; by?: string };
  /**
   * Round 40 — THE DATE ITS TRADING LICENCE RUNS TO, noted by staff when they approved the shop and again at each renewal,
   * read off the licence in `copyRef`. Its number is `requirements.tradingLicence`. Absent on a shop approved before it was
   * asked, which stops nothing (shop-licence.ts).
   */
  licence?: { expiresAt: string; copyRef?: string; recordedBy?: string; recordedAt: string };
  /** A renewed licence the shop sent, waiting for staff to read it: the photograph, and the date the shop read off it. */
  licenceRenewal?: { copyRef: string; expiresAt: string; sentAt: string };
  /** Why the last licence the shop sent was not accepted — shown to the shop, which sends another. */
  licenceRenewalRefusal?: { reason: string; at: string; by?: string };
  /** 2026-11-13 — its tools: a scale, a label printer, CCTV (site-tools.ts); its handling equipment is `equipment`. */
  tools?: SiteTools;
  /** What the last onboarding nudge was ABOUT — the missing set it named, e.g. "id,licence,photos" or
   *  "rejected" or "unfunded". Said once per distinct gap: progress starts a new clock, and an ignored
   *  nudge is never repeated. Follows CredentialReminderService's stamp-against-the-state rule. */
  signupNudgedFor?: string;
  equipmentDepositPaid: boolean; // $50 refundable starter-kit deposit (18.3)
  status: AgentStatus;
  lastPingAt: string;
  createdAt: string;
}

/** 2026-12-09 (w6-hub) — a shop waiting on staff, as the vetting queue lists it: its record, and staff's word on its pin. */
export class KycQueueRow extends Agent {
  /** How far its own pin is from where its typed address places it, in km to one decimal (shop-set-up.ts pinFromAddressKm). */
  pinFromAddressKm?: number;
  /** 2026-12-15 — its country's law asks a shop's owner to declare a clean criminal record (E5): only then does the row say it. */
  recordAsked?: boolean;
}

/** 2026-12-10 (w6-hub round 3) — one approved shop or hub whose changed address staff have not looked at yet (GET sbg/address-changes). */
export class AddressChangeRow {
  kind: 'shop' | 'hub';
  /** A shop's DID, or a hub's id. */
  id: string;
  name: string;
  country: string;
  /** The address it gave when staff last looked; absent where it gave none. */
  from?: string;
  /** The address it gives now. */
  to?: string;
  at: string;
  locatedBy: 'pin' | 'address';
  location?: GeoPoint;
  addressPlace?: GeoPoint;
  addressFoundTo?: 'street' | 'town';
  /** How far its own pin is from where its new address places it, in km to one decimal. */
  pinFromAddressKm?: number;
  /** 2026-12-10 (w6-hub round 4) — when staff last asked it to drop its own pin since the change. */
  pinAskedAt?: string;
  /** 2026-12-10 (w6-hub round 4) — when it dropped its own pin since the change: there is nothing to ask. */
  pinnedAt?: string;
}

/**
 * The rates a price was struck at, stamped onto the thing that was priced.
 *
 * A named type rather than an inline shape, so the quote and the parcel carry the SAME record — the whole
 * value of keeping it is that what was promised and what was minted can be compared line for line.
 */
export class ParcelFx {
  base: string; // the currency everything was converted INTO
  rates: FxRate[]; // one per foreign currency on the route
  quotedAt: string;
  expiresAt: string; // how long the converted price was good for
  stale: boolean; // whether any rate behind it was already past its refresh window
  /**
   * How much of this price is the FX BUFFER — the difference between what the buyer was charged and what
   * the sisters will settle at (see FX_SPREAD_PCT).
   *
   * Carried as money rather than left as a rate to re-derive, because it is booked: at billing it is split
   * out of revenue into FX gain/loss, so a buffer that turns out to be systematically fat is a number
   * somebody has to answer for rather than quiet margin. Zero on a domestic price.
   */
  buffer: number;
}

/**
 * What travels with a parcel that leaves one customs territory for another.
 *
 * Built at mint from what the sender already declared, and REQUIRED: a crossing is a step with a
 * precondition now, not a line on a route. See customs.ts for the three limits this deliberately keeps —
 * we are not a broker, duty is the importer's, and the importer is referenced rather than named.
 */
export class CustomsDeclaration {
  crossings: BorderCrossing[]; // which borders, read off the route it was quoted on
  contents: string; // what a border officer reads: "Ankara shirt ×2, Kitenge scarf"
  itemCount: number;
  declaredValue: number; // what the GOODS are worth — never the shipping price
  currency: string;
  exporterId: string; // the store or person sending it
  importerRef?: string; // the receiver, by the hash we hold — a real filing needs a name and address
  incoterm: 'DAP'; // delivered at place (Incoterms 2020): the importer clears and settles duty, none of it through us
  /** DAP's named place: the shop the parcel is collected from. */
  namedPlace?: string;
  declaredAt: string;
}

export type ParcelSize = 'S' | 'M' | 'L' | 'HEAVY';
export type ParcelStatus = 'Created' | 'At_PUDO' | 'On_Bus' | 'At_MDP' | 'Ready_For_Pickup' | 'Unclaimed' | 'Delivered' | 'Disputed' | 'Voided' | 'Returned' | 'Lost';

/**
 * LOST: declared by network staff after a search, never by a clock (the user, 2026-10-18: "staff declare it"). A parcel
 * in the network's hands with no scan for `NOT_SEEN_H` opens a case; staff look for it, then declare it lost with where
 * they looked. The sender is told and holds a damage claim report; the network does not judge what it was worth
 * (rule-damage-is-reported-not-judged). Not a grave: a lost parcel that turns up is found again and carries on from the
 * step it was lost at.
 *
 * Which statuses a parcel can be lost FROM: the ones in which the network holds it. Not Created (nobody has handed it
 * over yet), not a finished one, not one under a reported problem.
 */
export const LOSABLE_STATUSES: ReadonlySet<ParcelStatus> = new Set<ParcelStatus>(['At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Unclaimed']);

/** A parcel declared lost: when, where they looked, and the step it carries on from when it is found. Nobody's name. */
export class ParcelLoss {
  declaredAt: string;
  /** Where staff looked, and what they found — the sender reads it, and it is the problem on the damage claim report. */
  reason: string;
  /** The status it held, restored when it is found: the next ordinary step then works as it would have. */
  fromStatus: ParcelStatus;
  /** Its last scan before it was declared lost. */
  lastSeenAt: string;
  foundAt?: string;
  /** Where it turned up and in whose hands, as staff were told. */
  foundNote?: string;
  /**
   * 2026-12-09 — `foundNote` as its phrase where the server wrote it (found in a bag, by its scan), so each reader is told it in
   * their language (lost-shown: foundNoteOf); `foundNote` stays its English. Words staff typed have none and show as written.
   * Never sent (the owner: "go ahead with the weaknesses", C2).
   */
  @ApiHideProperty() foundNoteSaid?: Said;
}

/**
 * The two states in which a parcel is sitting on a destination shelf waiting for its owner.
 *
 * 'Unclaimed' marks a change in TERMS, never in availability: the free window is over, the shop is now
 * being paid by the day, and somebody owes for that — but the box is still on the shelf and still
 * belongs to whoever holds the code. A status that blocked collection would build a system that punishes
 * the one person who eventually did the right thing and walked in on day ten.
 *
 * Exported as a set rather than spelled out at each of the dozen call sites that check for a collectable
 * parcel, because the failure mode of spelling it out is one release path that silently stops working
 * for exactly the parcels this feature exists for.
 */
export const COLLECTABLE_STATUSES: ReadonlySet<ParcelStatus> = new Set<ParcelStatus>(['Ready_For_Pickup', 'Unclaimed']);
export const isCollectable = (status: ParcelStatus): boolean => COLLECTABLE_STATUSES.has(status);

/**
 * What a receiver said when they were told their parcel's collection window had run out.
 *
 * Every one of these DOES something. A reason field that changes nothing is a survey, and this is not a
 * survey — it is the last chance to reach an outcome better than the default, which is a return nobody
 * wanted or an operator writing a box off.
 *
 * 'not-mine' is deliberately NOT a kind of abandonment. Somebody telling us they never ordered this is
 * the one answer after which disposing of it is the last thing we may do; it opens a case against the
 * store instead.
 */
export type ReceiverIntent = 'coming' | 'proxy' | 'relinquish' | 'not-mine';

/** A receiver's answer to the final notice, kept whole — the choice, when, and anything they typed. */
export interface ReceiverResponse {
  choice: ReceiverIntent;
  at: string;
  note?: string;
}

/**
 * Somebody the receiver named to collect on their behalf.
 *
 * This STRENGTHENS the release secret rather than bending it. The workaround it replaces is a receiver
 * reading their own code down the phone to a neighbour — invisible to us, unrecorded, and indistinguishable
 * afterwards from a stranger who guessed. A nomination mints a second code bound to a named person, and
 * the shop still never learns either of them.
 */
export interface CollectProxy {
  name: string;
  phoneHash?: string;
  code: string;
  nominatedAt: string;
}

/**
 * How a dispute ended.
 *
 * Three outcomes and no more, because these are the only three a claimant can be told without
 * weasling: we agree and here is the money, we agree in part and here is why, or we do not agree.
 * "Under review forever" is not an outcome, and it was the only one available before this existed.
 */
export type DisputeDecision = 'upheld' | 'partly_upheld' | 'rejected' | 'report_only';
/*
 * `report_only` is not a fourth thing staff may answer. It is what a reported problem ends in where the company that
 * carried the parcel has stated no cover and so pays nothing from its own books: nobody of ours has anything to
 * decide, and the case closes itself with the damage claim report (damage-report.types.ts). The user, 2026-10-12:
 * "I wonder whether that is our jurisdiction."
 */

/** Where the goods were when the problem was reported — and so where the parcel returns to when the
 *  case closes. A counter dispute is raised while the goods are still on the shop's shelf; a buyer
 *  dispute after they have been handed over. Resolving must not teleport a parcel between the two. */
export type DisputeOrigin = 'counter' | 'buyer';

/** One parcel on a bus's list: what the shop scans, and where on its shelf to find it. */
export class HandoverManifestParcel {
  parcelId: string;
  size: ParcelSize;
  destZone: string;
  binSlot?: string;
  fragile?: boolean;
  /** Left behind at an earlier handover: it is due on this one. */
  leftBehindBefore?: string;
}

/**
 * 2026-12-04 — WHO A BADGE IS, read at a counter with the pass it was shown (the owner: "go ahead with your suggestions"):
 * so whoever is at the counter sees who they hand to before they do.
 */
export class BadgeHolderView {
  badgeId: string;
  /** The driver's name, as their fleet keeps it; a bus driver's as staff's corridor list has it. */
  name: string;
  /** The plate of the vehicle of their shift. Absent for a bus driver on staff's corridor list. */
  plate?: string;
  /** Their badge picture, small, as a data URL: absent when their fleet added none. Never kept on a phone. */
  photo?: string;
  /** A bus driver on staff's corridor list, who has no app and so no picture. */
  corridor?: boolean;
  /**
   * 2026-12-06 — no badge photo to compare (the owner: "we can ask the number on the id document for dutch nationals"): the
   * counter may type the number on the driver's ID card or passport and is told only whether it is the number on record
   * (fleet/badges/check-id). Absent where a photo is shown, and for a bus driver on staff's list, who has no number here.
   */
  idCheck?: boolean;
  /** With `idCheck`: the country the driver works in, so the counter's screen says under the number where the BSN is kept out. */
  workCountry?: string;
}

/**
 * 2026-12-06 — the number on a driver's card, checked at a counter: whether it is the number on record, and nothing else. The
 * number itself is never kept, shown or said back.
 */
export class BadgeIdCheckView {
  matches: boolean;
}

/**
 * 2026-12-05 — the badge photo every counter shows now, for the driver themselves, their fleet's office and staff: small, as
 * a data URL, read as a counter reads it. Never kept on a phone.
 */
export class BadgePhotoShownView {
  /** Absent when counters show no photo of them: none was added, or it is gone. */
  photo?: string;
  /** When one of us compared it with the driver's ID: absent for a photo that came with their papers. */
  checkedAt?: string;
}

/** The bus's list, read after the driver's pass: what this shop must scan onto it. */
export class HandoverManifest {
  corridorId: string;
  /** Where this bus goes: every parcel listed is bound there. */
  destZone: string;
  driverDid?: string;
  parcels: HandoverManifestParcel[];
}

export class DisputeCase {
  /** Open until an operator decides. This is the field that makes `Disputed` a queue rather than a grave. */
  state: 'open' | 'resolved';
  origin: DisputeOrigin;
  /** The status the parcel held when the dispute was raised, restored when the case closes. Stored
   *  rather than inferred: a rejected counter dispute must leave the parcel collectable again, and
   *  guessing that from the origin would be one assumption away from stranding somebody's goods. */
  fromStatus: ParcelStatus;
  reason: string;
  /** Who reported it — an agent DID at a counter, a person DID from the app. */
  raisedBy: string;
  raisedAt: string;
  decision?: DisputeDecision;
  /** What was awarded, in the parcel's own currency. Zero on a rejection, and zero is a real answer
   *  that still gets recorded — a refusal a claimant can be shown beats a case that went quiet. */
  award?: number;
  /** The operator's reasoning. REQUIRED on every decision including a rejection: a person whose goods
   *  arrived broken is owed an explanation even when they are not owed money. */
  note?: string;
  /** Who decided, and when. */
  decidedBy?: string;
  decidedAt?: string;
  /** The money the award is in: the parcel's own where it names one, otherwise that of the company whose books
   *  carry the award. Stamped at the decision — a parcel taken in at a counter names no currency of its own, and
   *  the sender was once told "40.00  is owed to you". Absent on a rejection. */
  currency?: string;
  /** How the award was funded — what the provision covered, and what it cost beyond that. Stamped at
   *  the decision so a later top-up of the provision cannot rewrite what a claim actually cost. */
  funding?: { fromProvision: number; fromExpense: number };
  /** Where the money went: a store's float, or a payable settled off-platform for somebody who paid
   *  cash and has no account. Absent on a rejection. */
  paidTo?: { kind: 'vendor' | 'off_platform'; id: string };
}

/** How a dispute ended, as the two people on the parcel may read it. */
export interface DisputeOutcomeView {
  /** Where the problem was raised: from the receiver's own app, or by the shop at its counter. It decides whose
   *  report this is said to have been — a receiver is not told "your report" about one the shop made. */
  origin: DisputeOrigin;
  decision: DisputeDecision;
  /** The network's reason, written for the claimant. Required on every decision, a rejection included. */
  note: string;
  decidedAt: string;
  /** What was awarded, in `currency`. Absent on a rejection. */
  award?: number;
  currency?: string;
  /** Who the award goes to: the store that bought the shipment, or the sender who paid for it at a counter. */
  paidTo?: 'store' | 'sender';
}

/** Where a parcel came into being: a shop counter, a store's own premises, or somebody's hands. */
export type BirthplaceKind = 'counter' | 'store' | 'hand';

/**
 * A parcel's BIRTHPLACE — the place it came into being, which is not the same fact as the first node that
 * took custody of it.
 *
 * They coincide at a counter, which is why one field carried both for so long: `originAgentDid` meant
 * "where it was born" AND "which shop first held it". For a store they already differ (packed in a
 * warehouse, handed in at a shop), and for a store that is collected from directly they diverge entirely —
 * born at the dock, first held by a driver. Conflating them made the collection point look like a parcel
 * with no origin, which no parcel has ever been.
 */
export class Birthplace {
  kind: BirthplaceKind;
  /** Whose place it was: an agent DID, a vendorId, or the sender's own DID. */
  atId?: string;
  label: string; // what a human calls it — a shop name, a store name
  location?: GeoPoint; // known for a counter or a store; often unknown for a parcel born in someone's hands
  at: string;
}

/** Who can be holding a parcel. The network is never an owner — it is one of these holders, in turn. */
/** 'carrier' (2026-11-18): a route's carrier across a border — a forwarder or haulier, not one of our drivers (step 2c). */
/** 'customs' (2026-11-19): a parcel given up by its sender, handed to customs at its arrival warehouse to dispose of (D19). */
export type CustodyKind = 'sender' | 'shop' | 'driver' | 'hub' | 'receiver' | 'carrier' | 'customs';

/**
 * One stretch of TIME during which one party physically held the parcel. An open leg (no `to`) is who has
 * it right now.
 *
 * Recorded rather than inferred, because the question a damage claim asks is "who had it when", and a
 * status trail answers only "where was it". Ownership is a different question again and does not move: the
 * SENDER owns the shipment (they paid for it, they can void it, refunds return to them) and the RECEIVER
 * owns the goods (they inspect, they dispute, they hold a collection secret nobody else has). Custody is
 * the chain of hands in between, and it is the only one of the three that changes on every leg.
 */
/** A planned journey, as it was promised: the shops and hubs in order, and when it should be ready to collect. */
export interface JourneyPlan {
  hops: Array<{ type: 'pudo' | 'mdp' | 'dock'; id: string; label: string; zone: string }>;
  mdpRouted: boolean;
  pickupReadyAt: string;
  plannedAt: string;
  /**
   * 2026-11-06 — MOVEMENT UNIFICATION: which of the hops it last reached (0, where it was taken in). Every hand-over asks
   * the plan for its next stop from here. A plan made before plans were kept stop by stop has none, and is not asked.
   */
  at?: number;
  /** Sent another way on purpose, with the reason said: where it is heading until it arrives there. */
  heading?: { to: string; label: string; reason: OffPlanReason; note?: string };
  /** Every step it took that the plan did not say, oldest first (see OffPlanStep). */
  offPlan?: OffPlanStep[];
  /** 2026-11-06 — the expected time its people were last told it would be late by (RoutePlanService; told again only if it slips further). */
  lateTold?: string;
  /** The stops it was priced on, where they are not the ones it was planned on when it was taken in. */
  pricedVia?: string[];
  /** When it should be ready by the plan as made again. The promise (pickupReadyAt) is never moved. */
  expectedAt?: string;
  /**
   * 2026-11-06 — WHAT EACH STOP WAS PAID FOR IT, as it was paid (a hub's sort, a shop's shelving and release), and whether
   * the price went through that stop. The price never moves: a stop paid that was not priced is what another way cost, and
   * a priced stop never paid is what it did not. Kept from that day on; a parcel paid before it has none.
   */
  paid?: Array<{ type: 'pudo' | 'mdp'; id: string; label: string; amount: number; currency: string; priced: boolean; at: string }>;
}

export class CustodyLeg {
  holderId: string; // an agent DID, a driver DID, an MDP id, a vendorId, or the sender/receiver's own id
  holderKind: CustodyKind;
  from: string;
  to?: string;
  note?: string;
  /**
   * 2026-12-09 — the note as its phrase, so a reader is told it in their language (load-shown.ts legNoteOf); `note` stays its
   * English, word for word what the server wrote before — what the damage claim report keeps, fingerprinted. A hand-over written
   * before this has none. Never sent (the owner: "go ahead with the weaknesses", C2).
   */
  @ApiHideProperty() noteSaid?: Said;
  /** Round 23 — when SeeBuyGet heard of this hand-over, where later than `from`: it was done with no signal, dated by the phone. */
  receivedAt?: string;
}

/** Round 38 — where the caller stands under the custody cap; `capped` false when none applies to them now. */
export class CustodyCapView {
  capped: boolean;
  kind?: 'shop' | 'rider';
  holds?: number;
  cap?: number;
  completed?: number;
  liftedAfter?: number;
  /** Round 39 — a light courier whose ID nobody has seen yet: held at the starting number until somebody has. */
  idUnseen?: boolean;
}

/** A hub's papers, as a shop's: a copy of the responsible person's ID, the trading licence, a photograph of the premises. */
export class HubPapers {
  /** The responsible person's ID photo while it waits for staff; deleted at their decision (the owner, 2026-11-01: "People's ID photos only" — as a driver's since 2026-10-30). */
  idCopyRef?: string;
  /** When the ID photo was deleted, the papers having been checked. */
  idPhotoDeletedAt?: string;
  licenceRef: string;
  photoRefs: string[];
  submittedAt: string;
}

/** Why SeeBuyGet said no: the hub is shown it, and sends its papers again. */
export class HubRefusal {
  reason: string;
  at: string;
  by?: string;
}

/**
 * WHERE A HUB STANDS WITH SEEBUYGET (the ISO 28000 check: "hubs are not vetted at all"). A hub that signs itself up
 * starts at `draft`, sends its papers (`pending`), and is `approved` by a member of staff who has seen them — or sent
 * back to `draft`, with the reason. A hub staff register themselves is approved by that person at registration. Until
 * approved a hub does no floor work and is chosen for no zone. Absent: not vetted, the same as `draft`.
 */
export class HubVetting {
  state: 'draft' | 'pending' | 'approved';
  papers?: HubPapers;
  approvedAt?: string;
  approvedBy?: string;
  refusal?: HubRefusal;
}

/**
 * MDP hub (Compendium Ch 17 — Main Distribution Point). A regional sort centre, distinct from a PUDO
 * shop: parcels are NOT shelved here, they are sorted into tote bags by next destination. One MDP
 * covers one or more zones; it sits in the middle of every multi-hop journey (PUDO → MDP → … → PUDO).
 */
/** 2026-11-12 — fees a hub asked for above its country's ceiling (the owner's D3), waiting for staff. */
/** 2026-12-15 — a hub's receiving fee for one unit of each kind, asked above its country's ceiling (E3). A kind left out: not asked. */
export class HubReceivingFeesAsked {
  pallet?: number;
  carton?: number;
  cage?: number;
  sack?: number;
}

export class HubFeesAsked {
  pricePerParcel?: number;
  passOnFee?: number;
  /** 2026-12-15 — receiving fees per kind of unit asked above the ceiling (E3), waiting for staff with the rest. */
  receiving?: HubReceivingFeesAsked;
  at!: string;
}

/** 2026-11-12 — fees a hub asked for that staff did not approve: by whom and why. */
export class HubFeesRefused {
  /** Always on the record; never on the hub's own copy (hubShown, site-shown.ts) — who of staff did it is staff's alone. */
  by?: string;
  reason!: string;
  at!: string;
}

/** 2026-11-13 — a shop's or a hub's tools as it and staff read them: what it said, and what that lets it take. */
export interface SiteToolsView {
  equipment: SiteEquipment[];
  tools?: SiteTools;
  limits: SiteLimits;
  stamp: ScaleStanding;
  /** Its country stamps scales used for trade (Kenya): the stamp's date and certificate are asked. */
  stampCountry: boolean;
}

/**
 * 2026-11-13 — WHERE A PARCEL'S WEIGHT CAME FROM (the owner: "shop and hub tools", T2): weighed on a scale that counts (approved
 * for trade; in Kenya stamped and in date) — that weight set the price — or the sender's word, which a counter's guide does not
 * change. The weighed record keeps what was booked beside it.
 */
export interface ParcelWeighed {
  kg: number;
  at: string;
  /** The shop or hub whose scale it was. */
  by: string;
  siteName: string;
  /** What the sender had said, and what they were to pay, where the weighing changed the price at the counter. */
  bookedKg?: number;
  bookedCost?: number;
}

/** 2026-11-13 — a weight found later on a scale that counts, unlike what was said (weight-check.service.ts), and the sender's side. */
export interface ParcelWeightFound {
  kg: number;
  at: string;
  /** The hub whose scale it was, or (2026-12-13) the shop a store's order was handed in at. */
  by: string;
  siteName: string;
  /** What the sender said it weighed. */
  saidKg: number;
  answer?: { text: string; at: string };
}

export class Mdp {
  mdpId: string;
  /** Real GLOS DID (S2). The mdpId stays the domain key; the DID is what an actor token binds to. */
  did: string;
  name: string;
  /**
   * 2026-12-09 — THE NAMES IT WAS KNOWN BY, the latest first, the last ten (former-names.ts): found by for 90 days, shown
   * "formerly …" beside its name. Its counter shop follows its name (AgentService.counterFollowsHub).
   */
  formerNames?: FormerName[];
  /** 2026-12-09 — the name SeeBuyGet staff refused (moderation): which, why, when — never who. Its next rename does not wait. */
  nameRefused?: NameRefused;
  /** The country this hub stands in — same fact as a shop's, and it matters more here: a hub is where a
   *  cross-border journey changes hands, so the leg into it is the one that clears customs. Absent on
   *  pre-slice records; read it through MdpService.countryOf. */
  country?: string;
  /** The sister company this hub is contracted to — same reasoning as a shop's: a fixed site sits in
   *  one country. Absent on pre-entity records; read it through MdpService.entityIdOf(). */
  entityId?: string;
  zones: string[]; // the delivery zones this hub serves (last-mile reach)
  /**
   * 2026-12-13 — THE TOWN IT STANDS IN, part of its address as a site's is: said with its name on the way a sender and a receiver
   * read ("Rift Sorting Ltd · sorting hub, Nakuru"). Set at sign-up from the town it gave, changed with its address from the Hub
   * app — never from the zones it serves, which say where it delivers, not where it stands. Absent on earlier records: read it
   * through RoutingService.hubTown, which falls back to the first zone it gave.
   */
  town?: string;
  location: GeoPoint;
  /**
   * 2026-12-09 (w6-hub round 2) — WHO PLACED IT, as a shop's (Agent.locatedBy): `address` where a hub signed up with no map or no
   * position and stands where its typed address places it, until it drops its own pin from the Hub app — its approval waits for
   * that pin (MdpService.decidePapers). Absent reads as its own pin: every hub before this dropped one to register.
   */
  locatedBy?: 'pin' | 'address';
  /** Where its typed address places it, kept beside its own pin (as a shop's): staff see how far apart the two are. */
  addressPlace?: GeoPoint;
  /** How precise that place is: `street` or `town` only (geocoder.ts addressFoundTo). */
  addressFoundTo?: 'street' | 'town';
  /** 2026-12-10 (w6-hub round 3) — an approved hub changed its address and no member of staff has looked yet (as a shop's). */
  addressChanged?: AddressChanged;
  contactPhone?: string; // operator contact (control-tower escalation + GPS anchor)
  address?: string; // physical address (the map pin gives the coordinates)
  pricePerParcel: number; // open-data sort fee the hub advertises (public)
  createdAt: string;
  /** Where it stands with SeeBuyGet: read it through MdpService.isApproved, never the field alone. */
  vetting?: HubVetting;
  /**
   * 2026-12-15 — its owner declared a clean criminal record as it signed up (E5): asked, and kept, only where its country's law asks
   * it of a hub (country-checklist.ts criminalRecordAsked). Absent everywhere else: nobody is given the mark.
   */
  criminalRecordDeclared?: boolean;
  /** 2026-12-16 — its owner asked for that declaration after it was let in (the country turned the record on later), reminded once 14 days later, and when declared. */
  recordAskedAt?: string;
  recordRemindedAt?: string;
  recordDeclaredAt?: string;
  /**
   * 2026-11-02 — HOW MANY BAGS CAN STAND ON ITS FLOOR AT ONCE (the owner: "shouldn't a hub also declare its space?"): bags
   * waiting to be sorted, and bags being filled or waiting for a driver. Its owner's word, as its fee is (MdpService.setSpace).
   * Absent on a hub that has not said — which is never treated as full: read it through MdpService.spaceOf.
   */
  bagPlaces?: number;
  /** 2026-11-02 — how many parcels it sorts in a day, said with its bag places. Absent beside them. */
  sortPerDay?: number;
  /**
   * 2026-11-12 — the code of the hub-list row whose invitation it signed up through (the owner's D2): that row is joined, linked
   * to this hub — the system's, never staff's.
   */
  inviteCode?: string;
  /**
   * 2026-11-12 — what it is paid for a bag it receives on its seal and passes on unopened (Hubs on the Road, D5): its own word,
   * as its sort fee is. Absent: its country's list figure — read it through MdpService.passOnFeeOf.
   */
  passOnFee?: number;
  /**
   * 2026-11-12 — fees the hub asked for above its country's ceiling (the owner's D3: "above that needs staff approval"): kept, not
   * charged, until a member of staff approves them; its fees stay as they were meanwhile.
   */
  feeAsked?: HubFeesAsked;
  /** The last refusal of fees it asked for: by whom, why — shown to the hub. */
  feeRefused?: HubFeesRefused;
  /** 2026-11-13 — its contact number's fingerprint: whether the hub is on its country's test list. */
  phoneHash?: string;
  /** 2026-11-13 — its handling equipment (by hand always; a sack barrow, a pallet jack, a forklift, a ramp or dock) and its tools. */
  equipment?: Equipment[];
  tools?: SiteTools;
  /**
   * 2026-11-09 — "SORT AND HAND OUT" (the owner: "The hub decides that. Only Sort vs Sort and Hand Out"): its counter, a shop
   * at its own address worked in the Shop app; absent while it has only ever sorted. Stopped: it sorts only again.
   */
  counter?: { agentDid: string; openedAt: string; stoppedAt?: string };
  /** 2026-11-11 — DOWN, as the hub or staff said (ISO 28000 gap 12): nothing is sent to it until it is open again or `until` passes. */
  down?: HubDown;
  /**
   * 2026-12-09 — STOPPED BY SEEBUYGET STAFF (the owner's S3; site-stop.ts), which is not `down`: no new bag is sent to it and no
   * new booking goes through it; bags on its floor are sorted and go out, and bags already on their way to it are still brought.
   * It stays approved. The hub reads why; who stopped it is kept in its staff history (MdpService.staffHistory), never here.
   */
  stoppedByStaff?: SiteStop;
  /** When its owner last said them. */
  spaceSaidAt?: string;
  /**
   * 2026-12-08 — BAY NAMES (hub plan part 1): the place on its floor where the bags for each next stop stand, named by its
   * owner ("Bay 4"), by the next stop's id. Said in the sort answer and printed on a card at the bay; numbers and words, never
   * a colour. Absent: no bay named.
   */
  stopBays?: Record<string, string>;
  /** 2026-12-08 — hub plan part 3: how many doors it loads and unloads at, as its owner said. Absent: one. Two or more: a sort centre. */
  doors?: number;
  /**
   * 2026-12-08 — hub plan part 3: the bags it opens, in units (a standard bag holds 10). Absent: a standard bag. Within its
   * country's largest (EntityService.hubBagUnitsMaxFor); a bag keeps the size it was opened at.
   */
  bagUnits?: number;
  /**
   * 2026-12-08 — hub plan part 4 (D1, D4, D5): the checks its owner switched on below the level that requires them — each
   * parcel checked out of a received bag, and each sort confirmed by scanning the bag. A sort centre makes both whatever is
   * said here: never off above its level.
   */
  features?: { checkIn?: boolean; putToBag?: boolean };
  /**
   * 2026-12-08 — CUT-OFF TIMES (hub plan part 5, D9): by next stop's id, a weekday's time of day (HH:MM) on the hub's clock, by
   * which its bags for that stop leave, full or not. Set by its owner; required at a sort centre, optional below. Absent: none.
   */
  cutOffs?: Record<string, Partial<Record<'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat', string>>>;
  /**
   * 2026-12-10 — THE CLOCK ITS OWNER CHOSE (hub-clock.ts): where its country keeps several, one of that country's places' zones
   * (an IANA name, e.g. "Africa/Lubumbashi"), read before its pin. Absent: its country's one clock, or its pin's.
   */
  timeZone?: string;
  /**
   * 2026-12-10 — the owner's choice its owner was told is no longer one of its country's clocks: told once for that choice (a new
   * choice, or the same one valid again, forgets it). Never shown.
   */
  clockLostTold?: string;
  /**
   * 2026-12-10 — THE HOUR ITS WALL SCREENS TAKE A NEW VERSION (0–23, on the hub's clock), where its owner set one. Absent: by
   * themselves, in the quiet hour at night when the floor is still, or a later lull after a night that never was.
   */
  wallReloadHour?: number;
}

/** 2026-12-10 — one clock a hub's owner may choose (hub-clock.ts): its zone, and the time it is there now (HH:MM). */
export class HubClockChoice {
  zone: string;
  now: string;
}

/** 2026-12-08 — a weekday's cut-off for one next stop, HH:MM on the hub's clock (hub plan part 5). A day left out has none. */
export class HubCutOffDays {
  sun?: string;
  mon?: string;
  tue?: string;
  wed?: string;
  thu?: string;
  fri?: string;
  sat?: string;
}

/** 2026-12-08 — the next cut-off of a stop: its day on the hub's clock, the time as set, and the moment. */
export class HubCutOffNext {
  day: string;
  weekday: 'sun' | 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat';
  clock: string;
  at: string;
  /** Within the half hour before it: close the bags for this stop now. */
  soon?: boolean;
}

/** 2026-12-08 — one next stop of a hub with its cut-offs (hub plan part 5, D9). */
export class HubCutOffStop {
  nextStopId: string;
  label: string;
  kind: 'mdp' | 'pudo';
  bay?: string;
  days: HubCutOffDays;
  next?: HubCutOffNext;
  /** Its bags filling here now, and the parcels in them. */
  bags: number;
  parcels: number;
}

/** 2026-12-08 — a hub's cut-off times, by next stop (hub plan part 5, D9). */
export class HubCutOffsView {
  mdpId: string;
  /** The hub's clock, where its country keeps one; without one, cut-offs cannot be said. */
  zone?: string;
  zoneName?: string;
  /** 2026-12-10 — where the hub's clock comes from: its owner's choice, its country's one clock, or its pin. Absent with no clock. */
  clockFrom?: 'owner' | 'country' | 'pin';
  /** 2026-12-10 — the clocks its owner may choose from, where its country keeps several; absent where it keeps one. */
  clocks?: HubClockChoice[];
  /** A sort centre must have them (D9); below, they are its owner's choice. */
  required: boolean;
  /** Required and none set: said plainly on its Home screen. */
  missing: boolean;
  stops: HubCutOffStop[];
}

/** 2026-12-08 — one bag on a load-out list (hub plan part 5): its stop, how it was closed, its parcels. */
export class HubLoadOutBag {
  code: string;
  to?: string;
  closedWith?: 'seal' | 'photo';
  sealNumber?: string;
  parcels: string[];
}

/**
 * 2026-12-08 — A LOAD-OUT LIST (hub plan part 5): what one vehicle took from a hub — the vehicle, the driver, the bags with their
 * seals and parcels, and when — kept on the server, confirmed by the driver on their phone, printed at the hub.
 */
export class HubLoadOutView {
  loadOutId: string;
  mdpId: string;
  hubName: string;
  driverDid: string;
  driverName?: string;
  plate?: string;
  trailerPlate?: string;
  /** The vehicle's manifest for this shift (VehicleManifestService), which these bags are on. */
  manifestId?: string;
  bags: HubLoadOutBag[];
  parcels: number;
  at: string;
  /** Who at the hub finished it: one of its people by name, or the hub. */
  by: string;
  confirmedAt?: string;
}

export class HubLoadOutsView {
  mdpId: string;
  items: HubLoadOutView[];
  /**
   * 2026-12-08 — the vehicles being loaded here and not finished yet (a part 5 follow-up): kept on the server as each bag goes on,
   * so a phone that reloads, or another phone of the hub, finds the list and goes on with it.
   */
  loading: HubLoadingView[];
}

/** 2026-12-08 — one bag loaded onto a vehicle whose list is not finished yet: where it goes, how many parcels went with it. */
export class HubLoadingBag {
  code: string;
  to?: string;
  parcels: number;
}

/** 2026-12-08 — a vehicle being loaded at a hub, its list not finished yet: the driver, the vehicle, the bags so far, since when. */
export class HubLoadingView {
  driverDid: string;
  driverName?: string;
  plate?: string;
  bags: HubLoadingBag[];
  since: string;
}

/** 2026-12-08 — a driver's load-out lists of the last day, to confirm on their phone (hub plan part 5). */
export class DriverLoadOutsView {
  items: HubLoadOutView[];
}

/** 2026-12-13 — the shop's one answer to a hand-over its driver said was short, kept beside the driver's (both sides heard). */
export class CounterHandOverAnswer {
  at!: string;
  text!: string;
  /** Who at the counter answered, where a counter's person did. */
  by?: string;
}

/**
 * 2026-12-13 — THE SHEET OF A HAND-OVER AT THE COUNTER (CounterHandOverService): the loose parcels a shop handed to one driver,
 * and the driver's answer on their phone — all with them, or the ones that are not. A bus driver with no app is not asked.
 */
export class CounterHandOverView {
  manifestId!: string;
  agentDid!: string;
  shopName!: string;
  driverBadgeId!: string;
  /** A driver of ours, who is asked; absent for a bus driver on a corridor's list. */
  driverDid?: string;
  driverName?: string;
  parcels!: string[];
  at!: string;
  /** When the driver answered. */
  answeredAt?: string;
  /** The parcels the driver said are not with them; absent when they said all are. */
  missing?: string[];
  shopAnswer?: CounterHandOverAnswer;
}

export class CounterHandOversView {
  items!: CounterHandOverView[];
}

/**
 * 2026-12-08 — ONE ROW OF A HUB'S "NEEDS ATTENTION" LIST (hub plan part 6): what it is, since when, and the act that clears it.
 *  - held: a parcel or bag held under the tamper protocol — kept apart; SeeBuyGet operations release it (D12), act `apart`.
 *  - move: a move the server asked of the floor after a step kept with no signal — made, then `done`.
 *  - relabel: a parcel called off here that wears its old label — `print` the new one and put it over.
 *  - short / extra: listed in a checked-in bag and never scanned, or scanned and never listed — found when it is sorted here,
 *    else `seen` to by one of the hub's people.
 *  - late: over the hub's dwell limit (the Stuck_At_MDP rule) — `sort` it, or, in a bag already, `load` the bag.
 *  - driver: a closed bag no driver has come for (the Bags_Waiting rule) — on the Bags screen, `load` it when one comes.
 *  - room: a bag held for room (or the hours) of the hub it goes to — it goes on by itself, `wait`.
 *  - handover (2026-12-09, the owner's answer H5): a box called off here, going back to its store's door as a load, kept aside for
 *    that load's driver — `hand` it to them, their pass scanned, once a driver has taken the load; until then a driver acts first,
 *    `wait`, and the row says so.
 *  - abroad (2026-12-09, H5): a parcel set aside from the sort, going abroad from here with the route's carrier — `carrier`: handed
 *    to it under the carrier's reference.
 * Never a person's name: what, where and when only.
 */
export class HubAttentionRow {
  kind: 'held' | 'move' | 'relabel' | 'short' | 'extra' | 'late' | 'driver' | 'room' | 'handover' | 'abroad';
  act: 'apart' | 'done' | 'print' | 'seen' | 'sort' | 'load' | 'wait' | 'hand' | 'carrier';
  parcelId?: string;
  bag?: string;
  since: string;
  /** held: the hold, as kept on the unit. */
  held?: UnitHold;
  /** move: the move, its why in the reader's language. */
  move?: HubMoveView;
  /** relabel: the number on the old label. */
  oldId?: string;
  /** short / extra: the check-in, and the place that closed the bag. */
  checkInId?: string;
  fromPlace?: string;
  /** driver / room: where the bag goes, or the hub it waits for; when that hub opens, where it waits for the hours. abroad: the country it goes to, by its code (said in the reader's language where it is shown). */
  to?: string;
  opensAt?: string;
  /** handover: the code of the load that takes the box to its store's door. */
  load?: string;
  /** abroad: the route's carrier it is handed to. */
  carrier?: string;
}

/** 2026-12-08 — a hub's "Needs attention" list (hub plan part 6): for a standard hub and a sort centre; a small hub's is off. */
export class HubAttentionView {
  mdpId: string;
  level: 'thin' | 'standard' | 'sort_centre';
  /** The list is kept at this hub's level. */
  on: boolean;
  /** Every row, though the list carries at most a few hundred. */
  count: number;
  items: HubAttentionRow[];
  cut?: boolean;
}

/** 2026-12-08 — one next stop of a hub, and the bay its bags stand in (hub plan part 1). */
export class HubBayView {
  nextStopId: string;
  /** The next stop's name: a hub's or a shop's. */
  label: string;
  kind: 'mdp' | 'pudo';
  /** The bay its owner named for it; absent while none is. */
  bay?: string;
  /** Its bags on this hub's floor now. */
  bags: number;
}

/** 2026-12-08 — a hub's next stops — those it has bags for now, and those with a bay named — each with its bay. */
export class HubBaysView {
  mdpId: string;
  stops: HubBayView[];
}

/** 2026-12-08 — a next stop in a hub's kept sort table: a hub, a shop, or the hub's own counter (its shelf, by hand). */
export class HubSortStop {
  id: string;
  label: string;
  kind: 'mdp' | 'pudo' | 'counter';
  bay?: string;
}

/** 2026-12-08 — a bag filling on a hub's floor, in its kept sort table: where it goes, and how full it is in bag units. */
export class HubSortBag {
  code: string;
  toteId: string;
  /** The next stop it is for. */
  to: string;
  /** A whole bag for a hub further on: the far hub. Its parcels and a next-stop bag's never share. */
  through?: string;
  units: number;
  /** 2026-12-08 — hub plan part 3: what it holds where it is bigger than the table's `capacity` (a standard bag). */
  capacity?: number;
}

/**
 * 2026-12-08 — a parcel in a hub's kept sort table: on its floor, or in a bag coming in. Its next stop as a sort would find it
 * now; `aside` where a sort would not put it in a bag (held, set aside for a load, a new label, no next stop), so with no
 * signal it is set aside until the server can say. `inBag`: sorted already, into that bag.
 */
export class HubSortParcel {
  parcelId: string;
  units: number;
  to?: string;
  through?: string;
  aside?: boolean;
  inBag?: string;
}

/** 2026-12-08 — a bag on its way to a hub, in its kept sort table: received with no signal from what is said here. */
export class HubSortComing {
  code: string;
  toteId: string;
  closedWith?: 'seal' | 'photo';
  /** From another country: handed over by name, which waits for signal. */
  fromCountry?: string;
  /** A whole bag for a hub further on: not opened here. */
  passesOn?: boolean;
  parcels: string[];
}

/**
 * 2026-12-08 — A HUB'S SORT TABLE, KEPT ON ITS PHONE (hub plan part 2, D2: "the phone sorts from a kept sort table, the server
 * checks later and asks for a move"): its next stops with their bays, the bags filling for each, each parcel on its floor or
 * coming in with its next stop, and the bags coming in. Read with signal; the phone sorts and receives from it without.
 */
export class HubSortTable {
  mdpId: string;
  /** When it was read: a phone says how old the table it sorts from is. */
  at: string;
  /** A bag's room, in bag units. */
  capacity: number;
  stops: HubSortStop[];
  bags: HubSortBag[];
  parcels: HubSortParcel[];
  coming: HubSortComing[];
  /** More parcels than a table carries: those past it wait for signal. */
  cut?: boolean;
}

/** 2026-12-08 — what a move asks: a parcel from one bag to another, into a bag from aside, onto the counter's shelf, out and aside; a bag kept apart. */
export const HUB_MOVE_KINDS = ['move', 'put', 'shelf', 'out', 'held'] as const;
export type HubMoveKind = (typeof HUB_MOVE_KINDS)[number];

/**
 * 2026-12-08 — A MOVE THE SERVER ASKED OF A HUB'S FLOOR (hub plan part 2; D2): a parcel sorted or a bag received with no signal
 * went otherwise than the server put it. Kept per hub until one of its people says it is done, so every phone of the hub shows
 * it, and a bag one is owed into or out of is not loaded.
 */
export class HubMoveView {
  moveId: string;
  kind: HubMoveKind;
  parcelId?: string;
  /** The bag it went in with no signal, to take it out of. */
  from?: string;
  /** The bag the server put it in. */
  to?: string;
  bay?: string;
  /** Its place on the counter's shelf, as the shelf names it. */
  slot?: string;
  /** The bag kept apart, for a `held` one. */
  bag?: string;
  /** Why, in the reader's language, where the server would not sort it, or holds the bag. */
  why?: string;
  at: string;
}

export class HubMovesView {
  mdpId: string;
  items: HubMoveView[];
  /** More than a list carries: the rest show once these are done. */
  cut?: boolean;
}

/** 2026-12-08 — what a hub's level card reads (GET mdps/:id/level; hub plan part 3, D1: derived, never typed). hub-level.ts. */
export class HubLevelView {
  mdpId: string;
  level: 'thin' | 'standard' | 'sort_centre';
  /** What it was worked out from: parcels a day as the hub said them (absent: not said), its people (the owner counted), its doors. */
  sortPerDay?: number;
  people: number;
  /** 2026-12-08 — how many people it may add at this level, working or asked, beside its owner (hub plan part 7, D7). */
  peopleMost: number;
  doors: number;
  /** The hub's bag size, in units; a standard bag is 10. */
  bagUnits: number;
  /** The smallest and the largest bag the hub may use in its country. */
  bagUnitsMin: number;
  bagUnitsMax: number;
  /**
   * 2026-12-08 — hub plan part 4: each parcel checked out of a received bag (D4), and each sort confirmed by scanning the bag
   * (D5). `…Required`: its level makes it (a sort centre); else on where its owner switched it on.
   */
  checkIn: boolean;
  checkInRequired: boolean;
  putToBag: boolean;
  putToBagRequired: boolean;
}

/** 2026-12-08 — a bag being checked in at a hub, or checked in in the last day (hub plan part 4, D4; hub-check-in.service.ts). */
export class HubCheckInView {
  checkInId: string;
  code: string;
  sealNumber?: string;
  closedWith?: 'seal' | 'photo';
  /**
   * Where the bag was closed, and by whom: told of what was short or extra. 2026-12-08 — `fromName` is read by staff only: the hub
   * reads the place, never the person who closed the bag there (checkInShown; the staff-names sweep).
   */
  closedAt?: string;
  fromPlace?: string;
  fromName?: string;
  listed: string[];
  scanned: string[];
  extra: string[];
  openedAt: string;
  /** Who received the bag. Absent to the hub where SeeBuyGet staff did (`openedByStaff`): staff read the name. */
  openedBy?: string;
  openedByStaff?: boolean;
  /** Closed: when, by whom, what was listed and never scanned; `complete` where every parcel was there and nothing more. */
  checkedAt?: string;
  /** Absent to the hub where SeeBuyGet staff closed it, sorting its last parcel (`checkedByStaff`). */
  checkedBy?: string;
  checkedByStaff?: boolean;
  short?: string[];
  complete?: boolean;
}

export class HubCheckInsView {
  mdpId: string;
  open: HubCheckInView[];
  closed: HubCheckInView[];
}

/** What one scan out of a bag did: counted, recorded as not on its list, or scanned before. */
export class HubCheckInScanView {
  found: 'listed' | 'extra' | 'again';
  checkIn: HubCheckInView;
}

/** 2026-12-08 — a bag on its way to a hub (hub plan part 4): from where, how many parcels, and who carries it where one does. */
export class HubComingBag {
  code: string;
  /** Waiting for a driver, taken by one on the way to it, or aboard. */
  status: 'available' | 'claimed' | 'in_transit';
  parcels: number;
  fromPlace?: string;
  closedWith?: 'seal' | 'photo';
  closedAt?: string;
  /** The driver carrying it, by the name they go by, and the vehicle's plate, where one has it. */
  driver?: string;
  plate?: string;
  /** From another country: handed over by name. */
  fromCountry?: string;
  /** A whole bag for a hub further on: passed on here unopened. */
  passesOn?: boolean;
  /** 2026-12-17 — kept aboard its vehicle when its driver's shift ended (E13): why, and since when. */
  leftAboard?: HubComingLeftAboard;
}

/** 2026-12-17 — a bag on its way kept aboard overnight (E13): the driver's reason (or ended by staff, or for the driver), and when. */
export class HubComingLeftAboard {
  why: LeftAboardWhy;
  at: string;
}

export class HubComingView {
  mdpId: string;
  items: HubComingBag[];
  cut?: boolean;
}

/**
 * 2026-11-02 — A BAG HELD WHERE IT STANDS: the hub it goes to has no room on its floor for one more, and no other approved hub
 * for its areas has (the owner: "if there is none, they wait at the shop or hub they are at, and whoever is waiting is
 * told"). Not offered to drivers while it waits; it goes on by itself when room frees (MdpService.letWaitingGo).
 */
export class ToteWait {
  hubId: string;
  hubName: string;
  since: string;
  /**
   * 2026-12-08 — hub plan part 5: held not for room but because the hub would be closed when a driver got there — when it opens
   * next. Offered by itself once a driver would find it open.
   */
  opensAt?: string;
}

/**
 * 2026-11-02 — WHAT A HUB'S FLOOR HOLDS NOW, against what its owner said it holds: read on its start screen, by its people
 * and by staff, and asked by everything that sends a bag to it (MdpService.spaceOf).
 */
export class HubSpaceView {
  mdpId: string;
  name: string;
  /** Its owner has said how many bags it holds and how many parcels it sorts a day. Until then it is never full. */
  declared: boolean;
  bagPlaces?: number;
  sortPerDay?: number;
  saidAt?: string;
  /** Bags emptied here whose parcels are not all sorted yet. */
  inbound: number;
  /** Bags here being filled, waiting for a driver, or claimed by one who has not come. A flat empty bag takes no place. */
  outbound: number;
  /** The two together: what stands on the floor. */
  onFloor: number;
  /** Places left (never below none), where it said how many it has. */
  free?: number;
  /** Bags more than it has places for: dropped all the same — a driver is never turned away with bags in hand. */
  overBy?: number;
  /** Bags offered to drivers, claimed or on the road to it: they take a place when they come. */
  comingIn: number;
  /** Bags elsewhere held for room here. */
  waiting: number;
  /** Parcels sorted here since midnight on the hub's clock. */
  sortedToday: number;
  /** Today, on the hub's clock (YYYY-MM-DD). */
  day: string;
  /** As many bags on the floor as it has places. */
  floorFull: boolean;
  /** As many parcels sorted today as it sorts in a day. */
  dayFull: boolean;
  /** No room for one more bag to be sent to it: what stands here, and what is on its way, fill every place. */
  noRoom: boolean;
}

/**
 * free (in the pocket) → filling (linked to a destination, taking parcels) → available (full or aged
 * out → published for drivers to claim) → claimed (a driver took it, en route to pick up) →
 * in_transit (scanned onto the vehicle). The MDP empties it on arrival and it returns to free.
 */
export type ToteStatus = 'free' | 'filling' | 'available' | 'claimed' | 'in_transit';

/**
 * A tote bag: a reusable laminated QR (`toteId`) + a human-readable `code` (BAG-007) so the worker
 * eyeballs the right bag without rescanning. When filling it is linked to ONE next destination; a bus
 * driver scans the bag (not each parcel); the receiving MDP empties it and the tote returns to free.
 * Full (or 24 h-aged) totes are published to the dispatch marketplace for a passing driver to claim.
 */
export class Tote {
  toteId: string; // the laminated QR payload
  code: string; // human-readable bag code
  /**
   * 2026-11-09 — ITS GRAI (GS1 application identifier 8003), under SeeBuyGet's own prefix: the asset type kept for bags, its
   * code as the serial. Given once, when the prefix is on the server, and kept — it is printed on the bag's tag, so a later
   * change of prefix never changes it. Absent until given.
   */
  grai?: string;
  status: ToteStatus;
  locationId: string; // where the bag is now (mdpId | agentDid | bus:<badge>)
  destinationNodeId?: string; // next hop this bag is committed to (a PUDO did or an MDP id)
  destinationLabel?: string;
  /**
   * 2026-11-02 — THE HUB A BAG ADDRESSED TO A ZONE IS DRIVEN TO (a shop's or a dock's bag names its zone, not a hub): chosen
   * when it is offered to drivers, one with room on its floor (the owner: "new bags go to another approved hub that serves
   * the same zones"), and kept from then, so the offer, the pay and the driver's next stop name the same hub. Absent on a
   * bag addressed to a hub or a shop, and on one offered before this.
   */
  toHubId?: string;
  /**
   * 2026-11-05 — THE HUB A BAG WAS PACKED FOR, where room has since sent it on to another (MdpService.offerBag): its first
   * address. A shop's check of what belongs in its bag reads this as well as where it goes now, so a parcel planned for the
   * first hub is still the bag's to answer for. Absent on a bag never sent on.
   */
  packedFor?: string;
  /** 2026-11-02 — held where it stands for room at the hub it goes to; not offered to drivers meanwhile (ToteWait). */
  waitsForRoom?: ToteWait;
  /** 2026-11-12 — a WHOLE BAG (Hubs on the Road, step 5): the far hub it is for, passed on unopened by the hubs on the way. */
  throughTo?: string;
  throughToName?: string;
  /** 2026-11-11 — sent to another hub by the network because the one it went to was down: each time, kept. */
  redirects?: ToteRedirect[];
  /** 2026-11-06 — when, closed and taken by nobody for BAGS_WAITING_H, it was offered to drivers further away. Once. */
  offeredWideAt?: string;
  parcels: string[]; // parcelIds currently in the bag
  unitsUsed: number; // fill against the bag's capacity (capacityOf: capacityUnits, else BAG_CAPACITY_UNITS)
  /**
   * 2026-12-08 — hub plan part 3: how much this bag holds, in units, where it is bigger than a standard bag (10): a sort
   * centre's roll cage, opened at a hub whose owner set a bigger bag. Kept for the bag's life wherever it goes; it takes as many
   * of a vehicle's bag places as the standard bags it holds (hub-level.ts bagPlacesOf). Absent: a standard bag.
   */
  capacityUnits?: number;
  weightKg: number; // accumulated parcel weight (for vehicle capacity / dispatch matching)
  filledAt?: string; // when the first parcel went in (drives the 24 h max-wait publish)
  /** Round 23 — when SeeBuyGet heard of that first parcel going in, where later than `filledAt` (bagged with no signal). */
  filledReceivedAt?: string;
  availableAt?: string; // when it was published to the claim marketplace
  claimedBy?: string; // driverDid that claimed it OFF THE MARKETPLACE
  /**
   * The driver physically carrying it, however it got onto their vehicle.
   *
   * Distinct from claimedBy, which records a marketplace act: taking a load off the board. A shop
   * handing a bag across the counter is the ordinary way cargo reaches a vehicle and is not a claim at
   * all — so before this, that bag had no driver on it anywhere. Its only trace was locationId reading
   * 'bus:<badge>', a fact encoded in a string prefix that nothing queried.
   *
   * Two things were silently wrong because of it. A fleet manager's "cargo in motion" counted claimed
   * loads only, so a driver riding around with three bags handed to them showed as carrying nothing.
   * And the VEHICLE CAPACITY check counted the same way — so a physical limit, the number of bags a bike
   * can hold, could be exceeded without the count ever moving.
   */
  carriedBy?: string;
  /**
   * 2026-11-24 — the shop or hub a bag was loaded at, kept while it rides (its locationId names only the vehicle then): the
   * country it left, for the GPS watch of RO e-Transport and the vehicle's manifest.
   */
  loadedFrom?: string;
  /**
   * 2026-12-09 — THE ROAD ROUTE A BAG WAS CLAIMED ON, as it stood then: its two countries, its central hub and the fleet whose driver
   * claimed it (the owner: "settle them the same way", F2 — committed work goes on). While the claim stands the bag keeps that fleet:
   * staff switching the route off, or giving it to another fleet, leave this claim to be loaded and carried as taken. Gone with the
   * claim (dropped, passed on, emptied).
   */
  @ApiHideProperty()
  roadClaimedOn?: RoadRouteRef;
  /**
   * 2026-12-09 — when the claim was made: a bag claimed and never collected goes back on the board once BAG_CLAIM_NOSHOW_H have
   * passed (DispatchService.releaseNoShowBags), as a load reserved and never picked up does. Gone with the claim.
   */
  @ApiHideProperty()
  claimedAt?: string;
  /**
   * A SHOP bag, published by the shopkeeper's SEAL and by nothing else. A hub bag has no seal step, so the
   * dispatch sweep publishes it the moment it is full or aged; a shop bag that the sweep published behind
   * the counter would advertise a bag still open on the floor — and lock the shop out of the completeness
   * gate, which only accepts a filling bag. The sweep asks the shop to close it instead (see publishReady).
   * Undefined on a hub bag and on every pre-slice record, which is the correct default for both.
   */
  sealRequired?: boolean;
  /** Which nudge this shop has already had for this bag, so the sweep asks once per reason (full → aged). */
  sealPromptedFor?: 'full' | 'max_wait';
  /** When the shop closed it. The record that the completeness gate ran, distinct from being published. */
  sealedAt?: string;
  /**
   * Round 36 — how it is closed for the road: a coded seal ('seal') or photographed closed ('photo'). The seal's number
   * is never on the bag: it is in its closing (BagClosureService), read off the seal by whoever receives it.
   */
  closedWith?: 'seal' | 'photo';
  closureId?: string;
  /** Round 36 — held under the tamper protocol: not loaded, dropped or received until operations releases it. */
  held?: UnitHold;
  /** Round 23 — when SeeBuyGet heard of the seal, where later than `sealedAt`: closed with no signal, dated by the phone. */
  sealedReceivedAt?: string;
  /**
   * What carrying this bag is worth, LOCKED AT CLAIM — the tote analogue of a freight's `lockedPrice`.
   *
   * Locked rather than computed at delivery for the same reason freight locks: the driver agreed to a job
   * whose distance and contents were what they were at that moment. A parcel added after they claimed, or a
   * destination re-pointed by a re-sort, must not silently rewrite what they are owed either way.
   *
   * Absent on a bag nobody claimed through the marketplace (it can still be loaded), and on every record
   * written before this existed — both settle on the handling fee alone, and `basis` says which.
   */
  haul?: ToteHaul;
}

/** The road half of a bag's pay: what it was worth, and what that figure was computed from. */
export class ToteHaul {
  tripKm: number;
  ratePerKm: number; // the carrying vehicle's OWN advertised rate — the fuel-pump model, as everywhere else
  units: number; // the bag's fill in medium-equivalents, the same basis the buyers were charged on
  road: number; // tripKm × ratePerKm × units
  /**
   * How much the figure can be trusted:
   *  - 'measured'   — both ends resolved to real coordinates
   *  - 'unresolved' — the destination could not be placed, so the road is 0 and only handling is paid.
   *    Recorded rather than hidden: a driver being paid nothing for a real journey is a thing an operator
   *    must be able to SEE, not a silent rounding to zero.
   */
  basis: 'measured' | 'unresolved';
  lockedAt: string;
  /** 2026-11-11 — where the bag was claimed from (a shop, a hub, a dock): the trip's start, to measure an extra leg from. */
  fromId?: string;
  /**
   * The road already paid to somebody who carried the bag part of the way and then could not — a vehicle broken down
   * on the road, the bag taken over by another driver (the user, 2026-10-25: "Split by the road"). The road is paid
   * once: each of these was paid at the takeover, and whoever arrives with the bag is paid what is left.
   */
  parts?: ToteHaulPart[];
}

/** One stretch of a bag's road, paid to the driver who drove it before the bag was taken over from them. */
export class ToteHaulPart {
  driverDid: string;
  /** What it was paid: the road × the share of the trip this driver drove. */
  amount: number;
  /** How far the bag still had to go from where it was taken over — where the next stretch is measured from. */
  leftKm: number;
  at: string;
  breakdownId: string;
  /**
   * 'measured' — where the takeover happened was known, so the stretch driven is. 'unmeasured' — nobody's phone said
   * where: nothing is paid for the stretch, and that is kept here to be seen rather than rounded away.
   */
  basis: 'measured' | 'unmeasured';
}

export type ConsignmentStatus = 'open' | 'posted';

/** F3 — one member deposit into a consolidation lot. THIN attribution: `memberRef` is a free-text label
 *  (a farmer name / receipt number), NOT an on-platform identity — the cooperative reconciles member
 *  deposits and payout off-platform. */
export class ConsignmentDeposit {
  memberRef: string;
  weightKg: number;
  at: string;
}

/**
 * F3 — a consolidation CONSIGNMENT: the bulk analogue of a Tote (`consignment : bulk :: tote : parcels`). A
 * durable dry commodity (grain, dry food, cement) accumulates member deposits toward a truckload; when the
 * lot is FULL (>= targetKg) or AGED it posts itself to the dispatch marketplace as ONE bulk freight (via the
 * F1 registerFreight path). Perishables never consolidate — a cold-chain commodity books freight directly
 * (immediate/planned). Settlement is OFF-PLATFORM like an F2 counter freight: no shipper is billed on-platform
 * (the freight posts without a shipperDid → 'unpaid'); the cooperative pays the haul and splits it among
 * members off-platform, optionally capped by a cash budget (maxSpend).
 */
export class Consignment {
  consignmentId: string;
  code: string; // human-readable LOT-007
  status: ConsignmentStatus;
  ownerDid: string; // the cooperative / aggregating PUDO that owns the lot (owner-scoped)
  natureCode: CargoNature; // the commodity — must be durable (non-perishable); drives the vehicle capability
  pickupLabel: string; // where the lot is aggregated (the owner's site) — the freight's pickup
  pickupLocation: GeoPoint;
  destLabel: string; // where the truckload goes
  destLocation?: GeoPoint;
  targetKg: number; // a truckload target — the lot is full at/above this
  weightKg: number; // accumulated deposit weight
  deposits: ConsignmentDeposit[];
  maxSpend?: number; // optional cash budget cap for the eventual haul (→ the freight's maxSpend)
  /** 2026-11-03 — CMR box 9 of the load it becomes: a lot of dangerous goods carries their UN number, name and class. */
  dangerousGoods?: { unNumber: string; properShippingName: string; hazardClass: string; packingGroup?: string };
  /** 2026-11-09 — CMR box 2 of the load it becomes: who receives the lot where it goes (the owner: "the cooperative lots"). */
  consignee?: { name: string; address?: string };
  /** 2026-11-09 — why it was posted: full, waited long enough, or sent by its cooperative when it chose. */
  postedBecause?: 'full' | 'aged' | 'sent';
  openedAt: string;
  filledAt?: string; // when the FIRST deposit arrived — drives the aged-out publish (like a tote's filledAt); undefined until then
  postedAt?: string;
  freightId?: string; // the marketplace freight it became, once posted
}

/** The next hop the system computes for a parcel while sorting it at an MDP. */
export class NextHop {
  type: 'pudo' | 'mdp';
  id: string;
  label: string;
  zone: string;
}
export type PaymentMode = 'cash' | 'prepaid';
export type ParcelDirection = 'outbound' | 'inbound';

/**
 * What the e-commerce checkout charges the BUYER (collected by the store, becomes the vendor's income).
 * GLOS only reports it — the vendor always prepays the FULL shipment cost to the daughter company.
 *   full   → the buyer pays the whole shipment price at checkout.
 *   capped → the buyer pays up to `buyerContributionCap` (free at/above `freeOverSubtotal`); vendor absorbs the rest.
 */
export class ShippingPolicy {
  mode: 'full' | 'capped';
  freeOverSubtotal: number; // (capped) order value at/above which the buyer is charged nothing
  buyerContributionCap: number; // (capped) the most the buyer is charged at checkout
  // S34c — the most the vendor will pay to move ONE dedicated-freight (P4+) shipment: the all-in charge cap
  // dispatch enforces before a driver may claim a diverted order. Undefined = no cap (accept any market price).
  maxTransportSpend?: number;
  /**
   * The goods value above which this store wants an UNCOLLECTED parcel shipped back to it.
   *
   * A store's own arithmetic, pre-declared so nobody has to be asked while a shelf slot sits occupied:
   * what the goods are worth against what the return leg costs. Below it, getting the box back is worth
   * less than the journey and the store would rather not pay for it.
   *
   * Undefined = never offer, which is the safe default: a store that has said nothing has not agreed to
   * be billed for anything. Zero means "always offer", which is a different statement and a real one.
   *
   * NOTE what this is NOT. It does not let a store abandon anything — the buyer paid for the goods, so
   * they are the buyer's (see the parcel-trunk rule). This decides only whether the store is OFFERED the
   * chance to pay for its return.
   */
  recoverAboveValue?: number;
  /**
   * 2026-12-15 — WHO PAYS FOR A RETURN A BUYER ASKS FOR (the owner's design of 2026-09-06, decided "as per recommendation"): the
   * store, billed from its balance when the return is made at a shop; or the buyer, paying at that counter as any person pays for
   * a parcel they send. The store's own commercial choice. Absent: the store (the common default of a store that offers returns).
   */
  returnsPaidBy?: 'vendor' | 'buyer';
  /**
   * 2026-12-15 — HOW MANY DAYS AFTER COLLECTION A BUYER MAY ASK FOR A RETURN (buyer-return.service.ts). Absent: 14, the period of
   * the European right of withdrawal and the common practice of stores elsewhere. 0: this store takes no returns through
   * SeeBuyGet (a buyer is told so, and asks the store itself). Refunding the goods is the store's business, never ours.
   */
  returnWindowDays?: number;
  /**
   * THE STORE'S INSURER, where it names one. The user, 2026-10-12: a damage claim report goes "to an insurer of the
   * claimants choice, to the claimant themselves or one set by the vendor according to their shipping policy". Every
   * report on one of this store's orders is emailed to this address as a link. Absent: the store reads its reports in
   * its own app, and nothing is sent anywhere.
   */
  insurer?: { name: string; email: string };
}

/** A registered e-commerce vendor that wires its checkout into PUDO for click-and-collect. */
/**
 * A vendor's own dock, as a place the network COLLECTS FROM — and nothing else.
 *
 * A store that ships every day should not have to carry its parcels to a shop first. But being a PUDO is a
 * bundle, and outbound is the smallest part of it: a PUDO also takes custody of strangers' parcels, holds
 * release secrets, sits in the destination directory, earns a labour fee for taking a box in, and passes
 * eligibility written for a retail counter. A dock needs none of that and must be granted none of it.
 *
 * So this is deliberately NOT an agent: outbound only, never a destination, no shelf, no release, no
 * rating, and NO INTAKE FEE — nobody was paid to take in a box its own owner packed. What the vendor gains
 * is a saved trip and, having photographed their own goods at mint, their own evidence of their condition.
 * What they accept is that they are the only witness to what they declared.
 */
export class CollectionPoint {
  label: string; // what a driver reads on the offer: "Njiro warehouse, gate 2"
  zone: string; // the delivery zone the dock sits in — corridors are zone-keyed, so a journey needs one
  /** The country the dock stands in. Its own field rather than the store's, because a warehouse is not
   *  always in the country the company is registered in — and a route only cares where the GOODS are.
   *  Absent = the store's own country; read it through VendorService.dockCountryOf. */
  country?: string;
  location: GeoPoint; // the loading door, which is not always the storefront pin
  bays: number; // floor room for staged bags — the shop's bag bays, at a dock
  /** 2026-11-06 — closed bags it can keep waiting for a driver, in a corner, as a shop says (Agent.closedBagRoom). Absent: none. */
  closedRoom?: number;
  enabledAt: string;
  /** A business's own place it was made from (2026-10-29): which of its saved places drivers collect its parcels at. */
  siteId?: string;
  /**
   * 2026-12-04 — 'address' where that place was saved by its address: its point is the centre of a town or neighbourhood,
   * not the door, so a driver's phone is not measured from it (the review of 12-04: every driver with a sure reading was
   * refused as far at the door). Absent: a pin dropped on the door.
   */
  locationFrom?: 'pin' | 'address';
}

/** Where a key is allowed to be: in a page, or only on a server. See ApiKeyService. */
export type ApiKeyKind = 'publishable' | 'secret';
/** Which world it points at. Carried in the key itself, so a glance at a config file tells you. */
export type ApiKeyMode = 'test' | 'live';

/** A merchant's API key. The full secret exists only in the response that created it. */
export class ApiKey {
  keyId: string;
  vendorId: string;
  kind: ApiKeyKind;
  mode: ApiKeyMode;
  label?: string;
  /** The key itself — PUBLISHABLE ONLY, because it is public by construction and gets read back. */
  value?: string;
  /** SHA-256 of a secret key. See ApiKeyService for why a fast hash is the right one here. */
  hash?: string;
  hint: string; // last four characters — enough to tell two keys apart in a list
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
}

/** A key as its owner may see it: never a secret, not even to them. */
export class ApiKeyView {
  keyId: string;
  kind: ApiKeyKind;
  mode: ApiKeyMode;
  label?: string;
  hint: string;
  value?: string; // publishable only
  createdAt: string;
  lastUsedAt?: string;
  revokedAt?: string;
}

export class Vendor {
  vendorId: string;
  /** Real GLOS DID (S15). The vendorId stays the domain key; the DID is what an actor token binds to. */
  did: string;
  name: string;
  callbackUrl?: string; // GLOS pushes HMAC-signed status callbacks here
  /**
   * Whether the ready_for_pickup callback carries the buyer's collection code. It does by default, because today
   * that callback is how many buyers learn the code (through the store's own email or text). A store whose buyers
   * get it from the Send app switches this off, and the code then never leaves the network. The default is meant to
   * flip once that is the common case.
   */
  callbackCarriesCode?: boolean;
  /** 2026-11-15 — email the collection code to buyers whose order gives an email and a name (plan R3). Off unless chosen. */
  emailCodeToBuyers?: boolean;
  secret: string;
  /** When the signing secret was last rotated by the store. */
  secretRotatedAt?: string;
  location?: GeoPoint; // store map pin — origin-PUDO suggestions are ranked from here
  address?: string;
  /** Their own dock, if they have asked for one. Absent = they drop off at a PUDO like everyone else. */
  collection?: CollectionPoint;
  country: string; // which per-country daughter company settles this vendor
  /** That daughter company, by id. Absent on records written before entities existed — resolve it
   *  through VendorService.entityIdOf(), which derives it from the country the record already has. */
  entityId?: string;
  /**
   * Somebody to tell when a parcel is coming BACK.
   *
   * A store is a counterparty on the outbound leg and a RECEIVER on a return, and a receiver the network
   * cannot reach is a parcel that arrives at a shop with nobody expecting it. Taken from the operator's
   * phone at registration, where it is already asked for.
   */
  contactMobile?: string;
  /** Prepaid balance held with the daughter company ('no prepay, no label' gate). NULL where the store stands in
   *  a country we only match: having no till with us is a different fact from an empty one. */
  balance: number | null;
  shippingPolicy: ShippingPolicy;
  createdAt: string;
  /**
   * A BUSINESS'S PARCEL ACCOUNT (the user, 2026-10-29: business parcels "Billed to the business", paid from "A prepaid
   * balance" like a store's). The same till, the same billing and the same refunds as a store — but nobody signs in to
   * it: the business's own people send from the Business app, and its system from its company key. Absent: a store.
   */
  business?: { entityId: string; did: string };
  /** 2026-12-30 — somebody who sells in a chat and has no web shop (seller.service.ts): they sign in as themselves, with their phone and PIN. */
  seller?: { personDid: string; since: string };
}

/**
 * A buyer's checkout selection captured by the embedded PUDO-picker node (or a webhook, or manual entry):
 * the destination PUDO the buyer chose + the email for the collection code. It travels from the buyer's
 * checkout, across the auth boundary, into the merchant console where it pre-fills a shipment (no dropdown).
 */
export class CheckoutHandoff {
  id: string;
  vendorId: string;
  destAgentDid: string; // the PUDO the buyer picked at checkout
  buyerEmail: string;
  buyerMobile?: string;
  externalOrderId?: string;
  items?: LineItem[];
  subtotal?: number; // order value — drives the buyer/vendor split
  source: 'node' | 'webhook' | 'manual';
  consumed: boolean; // flipped once a shipment is minted from it
  parcelId?: string; // the shipment it became
  at: string;
}

/**
 * 2026-11-18 — A PARCEL BOOKED AT A COUNTER ON A ROUTE ACROSS A BORDER (the plan "Parcels across a border", step 2b): the route
 * as it stood when it was booked — where it leaves, where it arrives, who carries it, its price for this size — and what the
 * counter checked and wrote in front of the sender: the seal it put on it, the photo of the goods' invoice, who sends it and who
 * receives it, as the customs papers name them. Kept, so a route changed later does not change a parcel already on it.
 */
export class ParcelBorder {
  from: string;
  to: string;
  departure: { airport: string; mdpId: string; name: string };
  arrival: { airport: string; mdpId: string; name: string };
  carrier: { entityId: string; name: string };
  /** The route's price for its size, in `currency` — inside the parcel's price (D15). */
  routePrice: number;
  currency: string;
  seal: string;
  invoicePhotoRef: string;
  senderName: string;
  receiverName: string;
  /** The customs papers the counter prints for the pouch: what it holds, its value, who sends and who receives it. */
  papers: { svg: string };
  /** 2c — handed to the route's carrier at its departure hub, under the carrier's reference (its air waybill or consignment note). */
  handed?: { at: string; by: string; reference: string };
  /** 2c — received from the carrier at the arrival airport's customs warehouse: under customs control from then. */
  arrived?: { at: string; by: string };
  /** 2c — what customs decided there: released, or held with what it asks to be paid, in the arrival country's money, and its reference. */
  clearance?: {
    outcome: 'released' | 'held';
    at: string;
    by: string;
    /** 2026-12-12 — the clearing agent's company, where its agent recorded it (not the warehouse): what its record counts (part 8). */
    byEntityId?: string;
    amount?: number;
    currency?: string;
    reference?: string;
    /** 2026-11-19 — held: who the receiver pays it to (the clearing agent, by default — D17), and by when (BORDER_HOLD_DAYS). */
    payee?: string;
    payBy?: string;
    paidAt?: string;
    paidBy?: string;
    /** Not paid by `payBy`: its sender is asked what to do (step 3). */
    lapsedAt?: string;
    /** 2026-11-19 — what its sender chose (D19): someone else there takes it (once), or it is given up. */
    decision?: { choice: 'someone_else' | 'give_up'; at: string };
    /** Given up, and handed to customs at the warehouse to dispose of: no longer ours. */
    disposedAt?: string;
  };
  /**
   * 2026-11-19 — WHAT THE RECEIVER OWES US (step 3; D12, D18): our clearance fee and the last leg from the warehouse to their
   * shop, priced by the arrival country's company when customs decided, and paid at collection, at their shop.
   */
  due?: {
    fee: number;
    lastLeg: number;
    /** 2026-11-19 — someone else took it (D20): the warehouse days, and the extra handling, on top. */
    storage?: number;
    handling?: number;
    total: number;
    tax: number;
    provision: number;
    currency: string;
    sellerEntityId: string;
    at: string;
  };
}

/**
 * 2026-11-18 — UNDER CUSTOMS CONTROL (step 2c): received at the arrival warehouse, and neither released by customs nor held and
 * paid. Such a parcel leaves the warehouse by no path — the one check every movement already asks (ParcelService.refuseIfHeld).
 */
export function inCustoms(p: Pick<Parcel, 'border'>): boolean {
  const b = p.border;
  if (!b?.arrived || b.clearance?.disposedAt) return false;
  return !(b.clearance?.outcome === 'released' || (b.clearance?.outcome === 'held' && b.clearance.paidAt));
}

/** 2026-11-18 — set aside at a hub for the route abroad (step 2c): to hand to the route's carrier, or under customs control. */
export function abroadAsideAt(p: Pick<Parcel, 'border' | 'atMdpId' | 'status'>): 'carrier' | 'customs' | undefined {
  const b = p.border;
  if (!b || p.status !== 'At_MDP') return undefined;
  if (b.departure.mdpId === p.atMdpId && !b.handed) return 'carrier';
  return inCustoms(p) ? 'customs' : undefined;
}

/** 2026-11-21 — a booking paid online (the payments plan, 5a): which payment, how much, when, and whether it was test money. */
export class PaidOnline {
  paymentId: string;
  amount: number;
  currency: string;
  at: string;
  test: boolean;
  method: string;
}

export class PhygitalLabel {
  parcelId: string;
  qrPayload: string; // what the printed QR encodes
  svg: string; // a simple printable label
}

export class ParcelScan {
  at: string;
  status: ParcelStatus | 'CREATED';
  by: string; // agent or driver did/badge
  note?: string;
  /**
   * 2026-12-09 — the note as its phrase, so each reader is told it in their language (load-shown.ts scanNoteOf); `note` is its
   * English, word for word what the server wrote before. A step written before this has none and shows its note as written. Never
   * sent: every door that hands a step on says it (the owner: "go ahead with the weaknesses", C).
   */
  @ApiHideProperty() noteSaid?: Said;
  anchorTxId?: string;
  /** Round 23 — when SeeBuyGet heard of this step, where later than `at`: done with no signal, dated by the phone. */
  receivedAt?: string;
  /**
   * 2026-12-16 — THE END OF A CLOSED BOX (E8, closed-box.service.ts dispose): what staff recorded was done with it under its country's
   * rule — kept, charity, destroyed or sold. Its status stays `Voided`; every app says this step "Dealt with under the country's rule
   * (what was done)" in place of the status's word.
   */
  dealtWith?: 'kept' | 'charity' | 'destroyed' | 'sold';
  /**
   * 2026-12-17 — KEPT ABOARD WHEN ITS DRIVER'S SHIFT ENDED (E13, left-aboard.service.ts): why — the driver's one tap, or the shift
   * ended by staff or for the driver. Its status stays as it was (On_Bus); every app says this step "Kept aboard when the shift
   * ended", with the reason. The driver's own words for another reason are never here: staff read them on the case.
   */
  leftAboard?: LeftAboardWhy;
}

/** 2026-12-17 — why a bag stayed aboard when its driver's shift ended (E13): the driver's four, or ended by staff or for the driver. */
export const LEFT_ABOARD_REASONS = ['several_days', 'breakdown', 'closed', 'other'] as const;
export type LeftAboardReason = (typeof LEFT_ABOARD_REASONS)[number];
export type LeftAboardWhy = LeftAboardReason | 'staff' | 'system';

/**
 * The authenticated-twin projection a signed-in consumer sees for a parcel they are a party to (S21).
 * PII-free: no mobiles, no counterparty identity, no collection code — only the caller's own relation
 * to the parcel, its live status, and a status timeline. The receiver's collection token is a later
 * (S22) surface, not this one.
 */
/**
 * A parcel RUNNING LATE: the network holds it on its way — at the shop it was handed in at, on the road, at a hub — and
 * the time it was promised to be ready to collect is more than PARCEL_LATE_GRACE_H behind it. `where` is which of
 * the three, so whoever reads it is told where it is as well as that it is late.
 */
export interface RunningLate {
  promisedAt: string;
  lateHours: number;
  where: 'shop' | 'road' | 'hub';
}

export interface AbroadParcelView {
  to: string;
  stage: 'on_way' | 'customs' | 'held' | 'released' | 'given_up';
  /** 2026-11-19 — not paid in time: what its sender may choose now (D19); and what they chose. */
  choices?: Array<'someone_else' | 'give_up'>;
  decision?: 'someone_else' | 'give_up';
  held?: { amount: number; currency: string; reference: string; payee?: string; payBy?: string; lapsed?: boolean };
  due?: { amount: number; currency: string; paid: boolean };
}

/**
 * 2026-12-18 — WHAT WAITING AT THE SHOP COSTS, said before it runs (ParcelService.waitingTermsAt / waitingOf): the days free, a day's
 * rate after them and its money, the days the holding stops at (never more than the journey cost), whether goods nobody collects are
 * offered back to their sender, and whether the sender then pays the days too. On a parcel: when its free time ends, or what waiting has
 * cost so far and over how many days. Whoever collects it pays the days at the counter. Absent wherever a day costs nothing.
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

/** 2026-12-22 — what a sender paid for a parcel: how much (gross, the tax inside it), how, and when. */
export interface ConsumerPaid {
  amount: number;
  currency: string;
  /** `carrier`: 2026-12-26 — straight to the carrier that sold the trip, where we only match. */
  way: 'online' | 'phone' | 'counter' | 'carrier';
  at: string;
  tax?: number;
  taxLabel?: string;
  taxPct?: number;
  test?: boolean;
}

/** 2026-12-22 — one payment, for the Send app's list and its receipt: the parcel, its ends, and who it was paid to. */
export interface ConsumerPaymentRow extends ConsumerPaid {
  parcelId: string;
  trackingKey?: string;
  status: ParcelStatus;
  from?: string;
  to?: string;
  /** The company of ours it was paid to, as a receipt names it: its name, address and tax number where it has them. */
  seller?: { name: string; address?: string; taxNumber?: string; country?: string };
  refund?: ConsumerParcelView['refund'];
}

export interface ConsumerParcelView {
  /** 2026-12-29 — to its sender: it is at the shop and its receiver could not be told in the app. Where it is, to pass on. */
  tellReceiver?: { shop: string; address?: string };
  /** 2026-12-18 — what waiting at its shop costs, to its sender and its receiver alike (WaitingTerms). */
  waiting?: WaitingTerms;
  /** 2026-12-13 — its way, stop by stop (parcel-way.ts): the plan kept when it was taken in, or before that the route as planned now. */
  way?: PublicWay;
  /** 2026-11-21 — to its sender: paid online when booked (5a), and its label, to print at home or show at the shop. */
  paidOnline?: { at: string; amount: number; currency: string; test: boolean };
  /**
   * 2026-12-22 — to its sender, on every parcel and not only while booked (the money audit): what they paid, how, and when. Online
   * when booked; by phone or in cash at the counter when handed in. Absent: nothing paid by them (not yet, a store's, or the carrier's).
   */
  paid?: ConsumerPaid;
  /** 2026-12-22 — paid online, then called off before it was handed in: the money on its way back (asked) or about to be (waiting). */
  refund?: { state: 'asked' | 'waiting'; amount: number; currency: string; at: string };
  label?: string;
  parcelId: string;
  /** 2026-11-15 — who has it now, by name: a shop, a hub, or on the road a company and its kind of vehicle (plan R1). */
  nowWith?: NowWithView;
  /**
   * 2026-11-19 — A PARCEL ABROAD (parcels across a border, step 3): where it stands at customs, and what is paid and to whom —
   * held: what customs asks, its reference, who it is paid to and by when; then our clearance fee and the last leg, paid at the
   * shop. To its sender and its receiver alike.
   */
  abroad?: AbroadParcelView;
  /** 2026-11-06 — its pickup shop closed: the shops the driver with it can take it to, to choose from; and where it went. */
  shopChoice?: { closed: string; picks: Array<{ did: string; name: string; km: number }>; inBag: boolean; chosen?: string; settled?: { did: string; name: string } };
  did?: string; // DT — the shipment's stable GLOS identity (the digital twin), shown to its owner
  relation: 'sent' | 'received'; // the caller's side of this parcel
  /** 2026-11-13 — to the sender: a weight found later at a hub, unlike what they said, and their answer (site tools, T2). */
  weightFound?: ParcelWeightFound;
  direction: ParcelDirection;
  status: ParcelStatus;
  originZone: string;
  destZone: string;
  size: ParcelSize;
  fragile?: boolean;
  items?: LineItem[];
  trackingKey?: string; // the same shareable public key; handy for a quick-look link
  vendorOrder: boolean; // a vendor/e-commerce order vs a walk-up peer send
  sameShop?: boolean; // 2026-11-05 — handed in and collected at the one shop
  /** 2026-12-30 — sold in a chat: what its buyer pays its seller before it is handed over, and where that stands (sale.service.ts). */
  sale?: { total: number; currency: string; lookFirst: boolean; paid: boolean; waiting?: boolean; unwanted?: boolean };
  /** 2026-12-26 — where we only match: the carrier that sold this trip in its own name and answers for the parcel, to sender and receiver alike. */
  carriedBy?: string;
  /** 2026-11-06 — to its sender, while not dropped off yet: the shop it is booked at and the cash the counter takes for it. */
  dropOff?: { did: string; shopName: string; price: number; currency?: string; /** 2026-12-26 — booked with a carrier: whether it takes new parcels now, and may be paid straight. */ carrier?: { name: string; sells: boolean; straight: boolean } };
  createdAt: string;
  updatedAt: string; // last movement (for newest-first ordering)
  /** 2026-12-16 — a closed box's end: what was done under its country's rule (ParcelScan dealtWith), said in place of the status. */
  dealtWith?: ParcelScan['dealtWith'];
  /** 2026-12-17 — kept aboard its vehicle when the driver's shift ended, and still there (E13): why, and since when. */
  leftAboard?: { why: LeftAboardWhy; at: string };
  timeline: Array<{ at: string; status: ParcelStatus | 'CREATED'; note?: string; dealtWith?: ParcelScan['dealtWith']; leftAboard?: LeftAboardWhy }>;
  // S23 — the receiver's OWN evidence + reason (relation==='received' only; never shown to the sender).
  podPhotoRef?: string; // their delivered-state photo, if they took one
  disputePhotoRef?: string; // their dispute-evidence photo, if they disputed
  disputeReason?: string; // what they reported (free text — kept off the counterparty's view)
  /**
   * HOW A DISPUTE ENDED, for both people on the parcel: the receiver who reported it, and the sender who paid
   * for the shipment. The decision, the network's own reason for it, and — when something was awarded — how much
   * and to whom. Never the receiver's words or their photograph, which stay theirs.
   *
   * It was recorded and shown to nobody: once decided, the parcel went back to "delivered" and the person who had
   * reported broken goods could find no trace that anybody had answered.
   */
  disputeOutcome?: DisputeOutcomeView;
  /**
   * The damage claim report made when a problem was reported — receiver-only, because it holds what the receiver
   * wrote and photographed. Present for every reported problem, however it ended. Read it at
   * `GET parcels/:id/damage-report`.
   */
  damageReport?: { number: string };
  /** Declared lost by staff after a search — and, once it turned up, found again. Never who declared it. */
  lost?: { declaredAt: string; reason: string; foundAt?: string; foundNote?: string };
  /**
   * The in-app collection token (S22) — present ONLY on the single-parcel detail, only for the RECEIVER,
   * and only while the parcel is Ready_For_Pickup. The QR is what the PUDO scans; the code is the typed
   * fallback for a dead camera. This is the one place the handover secret is exposed — in the owner's
   * authenticated app, never on the public track and never in the list.
   */
  collectToken?: { code: string; qrPayload: string };
  /** Present while it is RUNNING LATE: past the time it was promised to be ready, and still on its way. */
  runningLate?: RunningLate;
  /**
   * There IS a code, and it is not shown until then: this account was moved to a new number without its PIN, and for
   * the day in which that can be undone nobody on it reads what a shop will ask for. In place of `collectToken`.
   */
  codeHeldUntil?: string;
  /** Closed by too many wrong codes at the counter: in place of `collectToken`, until a new one is taken (`POST identity/parcels/:id/new-code`). */
  codeClosed?: boolean;
  /** Receiver only: it was sent to a number this account has moved off. The sender does not know the new one. */
  sentToOldNumber?: boolean;
  /**
   * The closed-window facts, on the RECEIVER's twin only.
   *
   * A sender does not get these. They own the shipment, and it was delivered to the shelf they paid for;
   * whether the person at the other end has come for it, and what that is now costing, is between the
   * receiver and the network. On a peer send the sender is the receiver's only relay, but that argues for
   * telling them the parcel is waiting — which the status already does — not for showing them somebody
   * else's bill.
   */
  unclaimedAt?: string;
  /** What is owed for the shelf slot right now — the same figure the counter will ask for. */
  holdingOwed?: number;
  /**
   * The money `holdingOwed` is in — the holding shop's, as the counter says it (ParcelService.holdingOwed), so the
   * screen that told the receiver and the counter that asks them cannot disagree. Present with `holdingOwed`.
   */
  holdingCurrency?: string;
  /** How many extensions are gone, so the app can say whether the next one is free. */
  extensionsUsed?: number;
  /** What they already answered, so a screen does not ask a question they have answered. */
  receiverResponse?: ReceiverResponse;
  /** Who they named to collect, and the code to pass on. Their own nomination, so their own code — not shown while `codeHeldUntil`. */
  collectProxy?: { name: string; code?: string };
  /** They gave up their claim. The parcel is still on a shelf; this says they are no longer coming. */
  relinquishedAt?: string;
  /** 2026-12-14 — they did not answer before its holding stopped: SeeBuyGet staff now decide; it is still theirs until then. */
  noAnswerAt?: string;
  /**
   * A person's parcel turned round at a hub (2026-10-27): what the counter takes in cash as it is collected — the way back.
   * The receiver's — on such a parcel, its sender.
   */
  payAtCollection?: { amount: number; currency: string; /** 2026-12-18 — of it, the days its first parcel waited, and how many (dueShown). */ holding?: number; holdingDays?: number; fromShop?: true };
  /** Turned round at a hub: the parcel this one takes back to its sender — or, on that one and to its sender, the parcel
   *  taking it back. Its receiver reads only `wentBack`: it went back to its sender, and will not come. */
  returnOf?: string;
  returnParcelId?: string;
  wentBack?: boolean;
}

/** One stop's own fee as the parcel was sold, in its own money (Parcel.stopFees): what a hub is paid at its sort. */
/** 2026-11-06 — one move of a booking to another drop-off shop by its booker: from where, to where, by whom, and its price before and after. */
export class DropOffMove {
  at!: string;
  /** The shop it was booked at, and the one it moved to. */
  from!: string;
  to!: string;
  /** Who moved it: the store or business member by name, or the person who sent it. */
  by!: string;
  was!: number;
  now!: number;
  currency?: string;
}

export class ParcelStopFee {
  type: 'pudo' | 'mdp';
  id: string;
  fee: number;
  currency: string;
}

/**
 * 2026-12-15 — A HUB ON THE WAY AS THE PARCEL WAS SOLD (E4): its own fee for a whole bag it passes on unopened, in its own money,
 * and the parcel's share of it that is in the price. What the hub is paid when the parcel's bag passes it (MdpService.passOnPayOf).
 */
export class ParcelPassOnFee {
  id: string;
  perBag: number;
  share: number;
  currency: string;
}

/** 2026-11-08 — one line of a parcel's price on its country's price card (zone pricing, step 3). */
export class ParcelZonePriceLine {
  key: string;
  label: string;
  amount: number;
}

/**
 * WHAT A PARCEL'S PRICE WAS MADE OF ON ITS COUNTRY'S PRICE CARD, kept as it was sold (zone pricing, step 3): the card and
 * the zone map it was made with, the two zones, the band, the weight it counted as, and the card's price line by line —
 * before the two shops' own fees, our fee and the tax, which the parcel keeps beside it as before. A card changed later
 * never reprices it.
 */
export class ParcelZonePrice {
  cardVersion: number;
  zoneMapVersion: number;
  from: string;
  to: string;
  band: string;
  billableKg: number;
  amount: number;
  lines: ParcelZonePriceLine[];
  /** 2026-11-08 — what carrying it was planned to cost when it was sold (the weekly price-and-cost report). */
  plannedCost?: number;
}

/**
 * 2026-12-13 — WHY A SHOP REFUSED A BOOKED PARCEL AT ITS COUNTER (the counter reviewed by common practice: a refusal is recorded
 * with a photo, and its sender told why). The booking stays open: put right, it is handed in again, or its sender calls it off.
 */
export const COUNTER_REFUSAL_REASONS = ['forbidden_goods', 'poorly_packed', 'damaged', 'too_big', 'no_papers', 'label_unreadable', 'other'] as const;
export type CounterRefusalReason = (typeof COUNTER_REFUSAL_REASONS)[number];
export interface CounterRefusal {
  at: string;
  agentDid: string;
  reason: CounterRefusalReason;
  /** In a few words, the shop's own: required for "other". */
  note?: string;
  /** What the counter saw, photographed. */
  photoRef: string;
}

export class Parcel {
  parcelId: string; // pre-printed QR sticker id (the human handle; reusable across shipments)
  /** 2026-12-30 — sold in a chat (sale.service.ts): not handed over before its seller has the money. */
  sale?: ParcelSale;
  // DT — the shipment's stable GLOS identity: a real DID minted at creation (the digital twin's id, distinct
  // from the reusable sticker parcelId). Resolvable + ledger-anchored, so the twin is a first-class entity.
  did?: string;
  direction: ParcelDirection;
  size: ParcelSize;
  dimensionsCm?: Dimensions; // declared dims that derived the size tier
  weightKg: number; // implied by size tier (Heavy > 20 kg)
  /** 2026-11-13 — weighed on a scale that counts, or the sender's word (site-tools.ts, T2). Absent: a size's assumed weight. */
  weightSource?: 'weighed' | 'declared';
  weighed?: ParcelWeighed;
  /** 2026-11-13 — weighed later at a hub, unlike what was said: recorded, the sender told, their side beside it. */
  weightFound?: ParcelWeightFound;
  /** 2026-11-13 — made while its country was in test mode: counted in no report (T5). */
  test?: boolean;
  fragile?: boolean; // cannot ride a bike/motorcycle (no fragile on a two-wheeler)
  // S30 — cargo taxonomy. cargoClass (P0–P6) is DERIVED from weight+dims at create and drives the handling
  // lane (P4+ never enters the PUDO/MDP pipeline). natureCode is the commodity's primary nature (default
  // GEN), which the compatibility matrix reads to keep e.g. cement dust off fresh produce on one vehicle.
  cargoClass?: CargoClass;
  natureCode?: CargoNature;
  /**
   * The first PUDO to take custody — absent when there is none, which is a real case rather than missing
   * data: a store collected from its own dock hands the parcel straight to a driver. This is NOT where the
   * parcel came from; that is `birthplace`, which every parcel has. The two were one field until they had
   * to be told apart.
   */
  originAgentDid?: string;
  /**
   * READING B (inbound; the user, 2026-10-25: "Yes, A then B") — the hub the store hands this parcel in at, in bulk,
   * with others (hub-arrival.service.ts). Absent for every other parcel. Like a dock parcel it has no first PUDO; unlike
   * one it is not collected from the store: the store brings it, and the hub takes it in, scanned off what it came on.
   */
  handInMdpId?: string;
  originZone: string;
  destZone: string;
  destAgentDid?: string;
  /**
   * R1 — the sister company that collects for this shipment: the one in the PAYER's jurisdiction. A
   * vendor order is paid by the store, so it is the store's sister; a walk-up is paid at the counter,
   * so it is the origin shop's. Never the group, which is not a party to customer transactions.
   * Internal: it is an accounting fact, and appears on no consumer or public surface.
   */
  collectingEntityId?: string;
  /**
   * WHO ANSWERS FOR THESE GOODS — decided when they were taken in, and kept.
   *
   *   ours    a sister carries it: our cover, our claim, our money. The shop is OUR agent.
   *   theirs  no sister can, so a carrier prices it, is paid for it and answers for it, while we
   *           record custody and prove it. There is no collecting entity and no posting of ours.
   *
   * Stamped on the parcel rather than derived later, because a country’s standing can change while
   * goods are on a shelf, and the promise made at the counter is the promise that was made.
   */
  takeInPromise?: 'ours' | 'theirs';
  senderMobile: string;
  receiverMobile: string;
  // S21: pseudonymous join keys to the person identity (peppered sha256 of the mobile, never the number).
  // A signed-in consumer sees every parcel whose sender/receiver hash matches their verified phone —
  // retroactively (O4). Absent when the counterpart is not a person (e.g. a vendor sender).
  senderPhoneHash?: string;
  receiverPhoneHash?: string;
  // The ACCOUNT each side belongs to is deliberately NOT here. This record is handed back whole to the shop that
  // takes the parcel in; an account's id on it would tell a shop, for any number it types, whether that number has an
  // account. It is kept beside the parcels: ParcelService.receiverOf / senderOf (see addressed-to.ts).
  dropoffPhotoRef?: string; // mandatory for outbound drop-off (fraud defence)
  deliveredPhotoRef?: string;
  paymentMode: PaymentMode;
  status: ParcelStatus;
  corridorId?: string;
  committedNodeDid?: string; // first-mile node the parcel is committed to
  /** 2026-11-12 — how many hubs it passed in a whole bag, unopened (Hubs on the Road, step 5; the console's lanes). */
  passedWhole?: number;
  toteId?: string; // the tote bag currently carrying the parcel (transit / MDP sort)
  atMdpId?: string; // the MDP hub the parcel was dropped at (while At_MDP / awaiting sort)
  driverBadgeId?: string;
  /**
   * Release secret. The destination agent reads it aloud from their screen and the customer repeats
   * it back — it is never SMS'd, so it costs nothing and works with no signal. Because it is the
   * sole custody check, wrong attempts are counted and the code is burned at OTP_MAX_ATTEMPTS.
   */
  otp?: string;
  /**
   * Wrong-attempt counter for whichever release secret this parcel uses — the OTP above on a peer-send,
   * the collectionCode below on an inbound order. A parcel has exactly one live secret, so one budget
   * guards both paths; it is reset when the secret becomes live (arrive() / shelve()) and by a reissue.
   */
  otpAttempts?: number;
  /** Set when the release secret was burned by repeated wrong attempts; release needs an operator reissue. */
  otpLockedAt?: string;
  // --- inbound (e-commerce pickup-at-PUDO) ---
  vendorId?: string;
  externalOrderId?: string;
  buyerEmail?: string; // legacy order-notification channel; since S22 the collection token is delivered IN-APP
  /** 2026-11-27 — the language the buyer reads, where the store or the sender said it: their emails are written in it. */
  buyerLang?: string;
  // to the receiver's authenticated twin (never SMS'd/emailed as the secret) — see ConsumerParcelView.collectToken.
  // 2026-11-15 — …unless the store chose to email it (plan R3): then only with the buyer's name, which the counter checks.
  receiverName?: string;
  /** This order's own choice to email the code; the store's setting where it said nothing. */
  emailCode?: boolean;
  /** The code went to the buyer by email: from then the counter also checks the name on their ID. */
  codeEmailedAt?: string;
  /** 2026-11-16 — an email to the buyer about it came back: the store was told, once. */
  buyerMailBouncedAt?: string;
  // The buyer's QR collection token: shown in their app, scanned at the destination PUDO — the handover
  // secret, and the ONLY check standing between a stranger and this parcel. Never printed on the label
  // (it rode on the box until the parcel itself was handing out its own key), never in a public view.
  collectionCode?: string;
  trackingKey?: string; // PUBLIC track-and-trace token (safe to share — no PII, drives "track my parcel")
  binSlot?: string; // chaos-shelf slot at the destination PUDO
  items?: LineItem[];
  contentPhotoRef?: string; // photo of the contents at mint — the baseline a dispute is judged against
  label?: PhygitalLabel; // the generated label, persisted so the order detail can reprint it
  /** Round 29 — a store's parcel, paid, under the store's GS1 company prefix: its SSCC, printed on its label. */
  sscc?: string;
  // --- pricing + prepaid settlement (open-data quote; GLOS holds no fiat, bills the vendor full) ---
  subtotal?: number; // order value (drives the buyer-charge under a capped policy)
  routeMode?: 'flexible' | 'locked'; // flexible = any carrier @ ceiling (rebated); locked = cheapest route
  routeKm?: number; // total route distance (kept for the flexible delivery rebate calc)
  nodeFees?: number; // sum of per-parcel fees at each PUDO + MDP on the route
  transportCost?: number; // per-km transport at the chosen rate (ceiling or cheapest)
  platformFee?: number; // the daughter-co margin, in money
  /** The margin RATE this parcel was priced at, stamped at mint. The sister can turn its knob at any
   *  time; a parcel in transit must settle on the rate its price was quoted with, not on today's. */
  platformFeePct?: number;
  /**
   * The three layers that rate was made of, stamped at mint.
   *
   * `platformFeePct` alone says what was charged; this says WHY, and it is the only way to ask afterwards
   * whether a month was profitable because the market was good or because risk was priced into it. A
   * sister turning a knob tomorrow must not be able to rewrite the answer for shipments already sold —
   * the same durability rule the rate itself follows. Absent on records written before the layers existed,
   * whose whole rate was margin by definition.
   */
  rateStack?: { costOfRiskPct: number; profitOnRiskPct: number; marginPct: number };
  /**
   * EACH STOP'S OWN FEE, AS IT WAS SOLD — the fee each shop and hub on the route advertised when this parcel was bought,
   * in its own money. A hub is paid its own fee at its sort (the user, 2026-10-26: "Its own fee"), and the one it was
   * sold at is the one the store paid for: a fee raised or lowered afterwards changes what later parcels pay, not this.
   */
  stopFees?: ParcelStopFee[];
  /** 2026-12-15 — the hubs on the way that pass its bag on unopened, each at its own fee as it was sold (E4). Absent: none. */
  passOnFees?: ParcelPassOnFee[];
  /** 2026-11-08 — where its country's price card priced it: what that price was made of, as sold. */
  zonePrice?: ParcelZonePrice;
  /**
   * WHAT OF ITS OWN FEE THE RECEIVING SHOP WAS PAID AHEAD, AT SHELVING (the user, 2026-10-26: "shops are at minimum paid the
   * fee they set"): the part of what it was paid there beyond its company's shelving pay. Its release then pays only what
   * its company's release pay adds beyond that. Which shop, so another counter that releases it is paid its own way.
   */
  floorPaidAhead?: { did: string; amount: number };
  /**
   * 2026-11-05 — PRE-DROP-OFF: the shelf slot a parcel waits on at the shop that took it in, until it is bagged or handed on
   * (the owner: "the open bag for its next stop, or a shelf slot"). Not its collection slot (binSlot), which is the
   * destination's. Freed the moment it leaves the shop's hands.
   */
  originSlot?: string;
  /**
   * 2026-11-06 — where its booker moved it before it was handed in, and what each move did to its price (the owner: "moving
   * needs a re-price, but it's not automated by us so the user is aware of the implication"). Oldest first.
   */
  dropOffMoves?: DropOffMove[];
  /** 2026-11-05 — the bag already filling for where it goes next, named to the counter as it was taken in. */
  goesInBag?: { code: string; label: string };
  /** 2026-11-05 — what the shelving paid, kept so an undo of a parcel shelved at take-in (same-shop) can take it back. */
  shelvingLabour?: number;
  /** The SIZE FACTOR its transport was quoted at, stamped at mint for the same reason. A network constant
   *  today, but one that will be retuned — and the flexible rebate recomputes the real cost at delivery,
   *  so an unstamped factor would re-price parcels already sold. Absent on records written before this
   *  field existed; read it through ParcelService.transportFactorOf, which falls back to the constant. */
  transportFactor?: number;
  shipmentCost?: number; // what the vendor is billed prepaid — GROSS: nodeFees + transport + platform fee + tax
  /**
   * The tax inside `shipmentCost`, and the rate and name it was charged under — all three stamped at mint.
   *
   * Stamped for the same durability reason as the rate stack, and for a sharper one besides: a tax rate is
   * changed by a government, on a date, and every sale before that date was correctly taxed at the old
   * one. A ledger that recomputed tax from today's rate would restate history the authority itself does
   * not restate.
   *
   * ABSENT MEANS ZERO, not "look up the default" — unlike `platformFeePct`, whose absence means the
   * network rate. A shipment sold before any sister charged tax genuinely carried none, and reading a
   * current rate back onto it would invent a liability nobody ever collected.
   */
  taxPct?: number;
  taxLabel?: string;
  /**
   * What the shop was CHARGED for this parcel at its counter (before tax), and what it was PAID for taking it in — by
   * its own company's list on that day. Kept because both are taken back if the parcel is cancelled, and a list that
   * changed in between must not make what comes back differ from what went.
   */
  intakeCharge?: number;
  intakeLabour?: number;
  shipmentTax?: number;
  /**
   * The COST-OF-RISK slice of the platform fee on this shipment — money set aside against claims rather
   * than earned, stamped at mint like everything else about the price.
   *
   * Inside `platformFee`, never on top of it: the customer paid this the day the rate stack shipped, and
   * moving it from revenue to a provision changes no price. Stamped because a sister that turns its
   * cost-of-risk knob tomorrow must not change what was set aside for a shipment sold today — and
   * because a refund has to release exactly what a billing set aside.
   *
   * Absent means ZERO, the same reading as tax: a shipment sold before any of this carried no cover.
   */
  shipmentProvision?: number;
  /**
   * THE COVER on this shipment, stamped at mint.
   *
   * `coverLimit` is the ceiling an upheld damage award is checked against — the free limit the selling
   * sister carries, or the value the shipper declared, whichever is higher. Declaring less than the free
   * limit does not reduce cover: the floor is a floor, not a swap.
   *
   * `shipmentPremium` is what was charged for the part above the free limit, and like the cost-of-risk
   * slice it accrues to the claims provision rather than to revenue — money collected against a promise,
   * not earned for a service performed.
   *
   * Stamped, so a sister that changes its policy tomorrow cannot change what it promised on a shipment
   * sold today. Absent on every parcel from before this existed, which reads as NO cover — the honest
   * answer, because none was priced, promised or paid for.
   */
  declaredValue?: number;
  coverLimit?: number;
  shipmentPremium?: number;
  /** The money every figure above is in — the SELLING sister's, stamped at mint. Absent on records
   *  written before prices named their unit; read it through `parcelCurrency` (parcel.service.ts). */
  currency?: string;
  /** The paperwork this parcel crosses a border with. Absent on a domestic shipment, which needs none —
   *  and never absent on one that crosses, because the mint refuses to sell that shipment without it. */
  customs?: CustomsDeclaration;
  /** 2026-11-22 — it goes to another EU country, with no customs (BG-2): which two, and when its sender said it holds no
   *  alcohol, tobacco, medicines or weapons. Absent on a parcel staying in one country, and on one that is declared. */
  withinUnion?: UnionPassage & { saidNoneAt: string };
  /** 2026-11-23 — booked on a road route between two EU countries (step 3b): the route, its central hub and its fleet, as they stood. */
  roadRoute?: RoadRouteRef;
  /**
   * 2026-12-09 — the road route's price card as it was booked on (its price per size, its charges at the ends): what the parcel is
   * priced from again when weighed at its counter or moved within its sending country, whatever has become of the route since (F1).
   * Absent on a parcel booked before it was kept: then the route as it stands prices it, as before.
   */
  @ApiHideProperty()
  roadCard?: RoadRouteCard;
  /** Round 13 — the shop that took it in saw its commercial invoice in the pouch: when, and which shop. */
  papersSeen?: { at: string; by: string };
  /** The sister that SOLD this shipment: it collected the price and carries the cost of every leg, so a
   *  shop in another country that handles this parcel recharges its own sister's outlay to this one, at
   *  cost. Absent on records written before a parcel named its seller — then nobody recharges anybody,
   *  which is exactly right for a single-sister world. */
  sellerEntityId?: string;
  /** The exchange rates this parcel's price was struck at, when it needed any.
   *
   *  Kept for the same reason `platformFeePct` is: a price is a promise made at a moment, and the rate
   *  behind it moves. Without this, a cross-border parcel's cost is a number nobody can reconstruct or
   *  argue about, and the sister that collected it could not later prove what it owed the sister that
   *  performed the leg. Absent on every domestic parcel, because nothing was converted. */
  fx?: ParcelFx;
  ceilingCost?: number; // the worst-case (highest-rate) GROSS a flexible parcel reserves — money held, tax and all
  /** The tax inside that ceiling. Held here rather than re-derived, so the rebate can un-owe exactly the
   *  tax that was owed: dividing a gross figure back out to find its tax is a different sum from the one
   *  that produced it, and it lands a cent away often enough to matter in a liability account. */
  ceilingTax?: number;
  /** …and the cover inside that ceiling, for the same reason: the rebate has to release exactly the
   *  provision the ceiling set aside, and re-deriving it from a rate would land a cent away. */
  ceilingProvision?: number;
  actualCost?: number; // the real GROSS once the carrier is known (drives the flexible rebate)
  rebate?: number; // refunded to the vendor after delivery (ceiling − actual) on a flexible parcel
  actualPerKm?: number; // the delivering carrier's per-km rate (captured at handover, drives the rebate) — only a rate in the parcel's own money
  lockedPerKm?: number; // the cheapest carrier rate it was QUOTED at, in its own money: the rebate's rate where the carrier's is not known
  buyerCharge?: number; // what the checkout charged the buyer (REPORTED only — vendor's income)
  paidStatus?: 'unpaid' | 'ParcelPaid'; // prepaid gate — label issues only when ParcelPaid
  /** 2026-11-20 — taken in under the carrier's promise where nobody holds money (Matched; P4-g): the carrier pays everyone who handles it, and SeeBuyGet shares out no pay. Said on its label. */
  carrierPays?: boolean;
  /** 2026-12-26 — …and which carrier: the one with our permission that sold the trip, its price, and how its sender paid (carrier-permit.service.ts). */
  carrier?: ParcelCarrier;
  /** 2026-12-26 — booked in the Send app with a carrier, where we only match: its price as the sender was shown it. The sale is `carrier`, written as a shop takes it in. */
  carrierBooked?: ParcelCarrierBooked;
  /** 2026-11-20 — a walk-up paid by phone at the counter, into the partner's account through the payment hub (4b): which payment, how much, test money or not. */
  paidByPhone?: { paymentId: string; amount: number; currency: string; test: boolean; partnerEntityId: string };
  /**
   * 2026-12-27 — paid by phone or QR code at the counter that took it in, to our own company (counter-pay.service.ts): put on the shop's
   * balance and charged from it like cash, so nothing of it is in the till. `collectionPaid`: the same, for what was paid as it was collected.
   */
  paidAtCounter?: PaidAtCounter;
  collectionPaid?: PaidAtCounter;
  /** 2026-11-21 — a Send-app booking paid online when booked (the payments plan, 5a): by iDEAL through Mollie into our own company's account. Held as the sender's until it is handed in (5b). */
  paidOnline?: PaidOnline;
  /** 2026-12-13 — each time the shop it is booked at refused it at its counter before taking it in: why, and a photo. */
  counterRefusals?: CounterRefusal[];
  /** 2026-12-13 — the word that nothing in it is on the list of goods we never carry (forbidden-goods.ts): given by its sender in the Send app, or by the counter that asked them at a walk-up. */
  forbiddenWord?: { at: string; by: 'sender' | 'counter' };
  disputeReason?: string;
  disputePhotoRef?: string;
  // S23 — the buyer's own delivered-state proof + app-filed dispute, kept ALONGSIDE the agent's
  // counter dispute above (both retained for adjudication). Filed by the authenticated receiver.
  buyerPodPhotoRef?: string; // the receiver's photo of what they received (proof of state, happy path)
  buyerDisputePhotoRef?: string; // the receiver's photo of THE PROBLEM (dispute evidence, kept distinct)
  buyerDisputeReason?: string;
  buyerDisputedBy?: string; // the person DID that filed the dispute
  /**
   * The open or settled CASE behind a dispute — the thing `Disputed` never had.
   *
   * Until this existed, `Disputed` was a terminal status: a person reported that their goods arrived
   * broken, the parcel stopped there, and nothing in the system could ever say what happened next. Not
   * a missing feature so much as a missing ending — and the reason the cost-of-risk pricing layer had
   * to stay at zero, because a provision you can never draw down is an accumulating fiction.
   *
   * Absent on every parcel that has never been disputed, and on disputes filed before this existed —
   * those keep their `disputeReason` / `buyerDisputeReason` and read as open cases with no case file.
   */
  dispute?: DisputeCase;
  /** Declared lost by staff after a search (ParcelLoss above); kept once it is found, with when and where. */
  lost?: ParcelLoss;
  /** Round 35 — held under the tamper protocol: it changes hands with nobody until operations releases it. */
  held?: UnitHold;
  // S25 — handover completeness gate. Set when a waiting parcel was KNOWINGLY left behind at handover
  // (an acknowledged short-ship), so the control tower sees it immediately instead of waiting for the
  // 48 h stagnant window. Cleared the moment the parcel is finally loaded onto a bus.
  shortShippedAt?: string;
  shortShipReason?: string;
  acceptedAt: string;
  /**
   * When it became collectable — the moment it hit the destination shelf.
   *
   * Stamped rather than derived from the last scan, and the difference is not cosmetic: a wrong
   * collection code writes a `Ready_For_Pickup` scan of its own, so ageing off the scan list would reset
   * the uncollected clock every time somebody fumbled their code. The one event that matters here happens
   * once, so it is recorded once.
   *
   * Absent on records written before this existed; readers fall back to the scan list.
   */
  readyAt?: string;
  /**
   * 2026-12-16 — THE TIMES ITS SHOP WAS CLOSED THAT WERE GIVEN BACK to it already (ParcelService.giveClosedTimeBack): "Close for now"
   * said during a closure the shop planned gives each moment back once, never twice. Kept only on a parcel given time back; the
   * server's own bookkeeping, never sent to anybody.
   */
  @ApiHideProperty()
  closedGiven?: Array<{ from: string; to: string }>;
  /**
   * 2026-12-16 — THE CLOSURES OF ITS SHOP ITS RECEIVER WAS TOLD OF while it was on its way, due there while closed (ShopHoursService):
   * told once per closure, whether when the closure was planned or when its plan came to say a date inside it. The server's own
   * bookkeeping, never sent to anybody.
   */
  @ApiHideProperty()
  closureToldFor?: string[];
  /** When the receiver was reminded it was still waiting. Set once — see the dispatcher for why one
   *  reminder and not a series — and set even when there was nobody to tell, so somebody who signs up
   *  later is not greeted by a nudge about a parcel that has been sitting a fortnight. */
  uncollectedRemindedAt?: string;
  /** When the people on it were told it is running late (see runningLate). Once, and set even when there was nobody
   *  to tell, for the same reason as the reminder above. */
  lateToldAt?: string;
  /** The journey home, for a parcel nobody came for — or one its store called off at a hub. Present only on a 'Returned'
   *  one — the two read as one story rather than as an abandonment and an unexplained new shipment. */
  returnParcelId?: string;
  /**
   * CALLED OFF AT A HUB (the user, 2026-10-27: "Comes back, store pays"): on the parcel bringing a store's goods back to the
   * shop they were handed in at — the one called off, the hub it was turned round at, and when. The same box: its new label
   * goes over the old one at that hub.
   */
  returnOf?: { parcelId: string; atMdpId?: string; atAgentDid?: string; at: string };
  /**
   * 2026-12-15 — A RETURN A BUYER ASKED FOR (buyer-return.service.ts): on the parcel taking the goods back to their store, the
   * parcel they were collected as, and the request its store accepted. Born in the buyer's hands, handed in at a shop.
   */
  buyerReturnOf?: { parcelId: string; returnId: string };
  /** Called off at a hub and going to the store's own door as a load (2026-10-27: "As a load to its door"): that load. */
  returnLoad?: { freightId: string; code: string };
  /**
   * A business's parcel taken on from its shop to the business's own door (2026-10-29: "At the nearest shop"): the load that
   * does it. Set when the shop hands it to that load's driver; the parcel's part ends there, the load's begins.
   */
  doorLoad?: { freightId: string; code: string; atDoorAt?: string };
  /**
   * A PERSON'S PARCEL TURNED ROUND AT A HUB (the user, 2026-10-27: "Back to its shop, sender pays"): its way back is paid in
   * cash at the counter it comes back to, by its sender as they collect it — this parcel's price, charged to that shop's
   * float at the hand-over, as a take-in is. `paidAt` once it was.
   */
  payAtCollection?: {
    amount: number;
    currency: string;
    tax: number;
    provision: number;
    paidAt?: string;
    /**
     * 2026-12-18 — of `amount`, the days the first parcel waited on the shelf before its sender took it back (ReturnService.answerBySender,
     * where the country's rule leaves `senderPaysHolding` on): the network paid the shop that held it when the sender said yes, and
     * this is that money coming back, in the counter's cash. Absent where nothing of it is holding.
     */
    holding?: number;
    /** …and the count of days it stands for, for the receipt and the counter's line. */
    holdingDays?: number;
  };
  /**
   * HELD AT THE HUB WHILE ITS SENDER PAYS for a load to their own door (the user, 2026-10-27: "Mobile money first"): not
   * sorted on before `until` — if the payment has not come by then, it carries on to the shop as its label says. Who is
   * paying is kept beside the payment, never here.
   */
  doorHold?: { until: string };
  /**
   * When the free collection window ran out — the start of the holding-fee clock.
   *
   * Distinct from readyAt, and the distinction is the whole feature: readyAt is when the wait began,
   * this is when the wait stopped being free. An extension resets readyAt and CLEARS this, because a
   * receiver who bought more time is inside a free window again by definition.
   */
  unclaimedAt?: string;
  /** Holding already settled, so a part-paid parcel is not billed twice at the counter. */
  holdingSettled?: number;
  /**
   * 2026-12-22 — of `holdingSettled`, what the receiver paid in cash at the counter as it was handed over: the shop keeps it, so no
   * ledger row says so. In the money of the holding terms (the shop's own). What the shop's cash-up reads (shop-cash-up.ts).
   */
  holdingCash?: number;
  /**
   * 2026-12-22 — a cash walk-up with no route price: what the sender was asked, the shop's own price per parcel at take-in
   * (`Agent.pricePerParcel`, "You charge … per parcel"). The ledger's FEE row is the network's price (`intakeCharge`, tax and
   * all); the difference is the shop's own. What the shop's cash-up counts for it, taken in and given back (shop-cash-up.ts).
   */
  counterAsked?: number;
  /**
   * What a day of holding costs, fixed when the free time ended (the list of the company whose shop holds it, that
   * day). The days already owed are not re-priced by a later change to that list. Cleared with `unclaimedAt`.
   */
  holdingFeePerDay?: number;
  /** Extensions taken. The first is free (FREE_EXTENSIONS); counted so the second can be priced. */
  extensionsUsed?: number;
  /** What the receiver said when told the window had closed. Absent means silence — which is the
   *  common case and an outcome the whole flow has to reach correctly without. */
  receiverResponse?: ReceiverResponse;
  /** Somebody named to collect instead of the receiver. Their code releases the parcel; so does the
   *  receiver's own, because nominating a neighbour does not stop you collecting it yourself. */
  collectProxy?: CollectProxy;
  /**
   * When the RECEIVER gave up their claim to the goods.
   *
   * Only the receiver can set this: sender owns the shipment, receiver owns the goods, so the receiver
   * is the only party with anything to relinquish. It does not make the box disappear — there is a real
   * parcel in a real shop — and it is not 'Voided', which would say the shipment never happened when it
   * happened all the way. It moves the parcel into the disposal queue, and only once no store still has
   * a funded claim to bring it home.
   */
  relinquishedAt?: string;
  /**
   * 2026-12-14 — NOBODY ANSWERED (silence has an end): its holding reached its cap (NO_ANSWER_AFTER_DAYS) with no answer from
   * its receiver, so it went to the staff list "Awaiting disposal" as a given-up parcel does, marked "no answer" — never as
   * given up, which only the receiver can say. It is still theirs and still opens with their code. Cleared by more time.
   */
  noAnswerAt?: string;
  /**
   * 2026-12-15 — STAFF CLOSED IT ON "AWAITING DISPOSAL" (E8): when, by whom, and under what. With no rule for unclaimed goods
   * confirmed in its shop's country, nothing physical is closed — `kept`: the box stays on its shelf, its owner's, its code still
   * opens it, and it comes back on the list once the country's rule is known. Under a rule, the rule as it stood (kept on it,
   * so what the shop was told stays what it was told) and the parcel closed.
   */
  @ApiHideProperty() disposal?: {
    at: string;
    by: string;
    reason?: string;
    kept?: boolean;
    rule?: { keptDays: number; notice: string; after: string; shopDoes: string };
    /**
     * 2026-12-16 — THE CLOSED BOX GOES TO THE HUB (E8, `shopDoes: 'to_hub'`): the hub serving its shop's area when staff closed it.
     * Where the box is, is its custody chain — shop, then the driver the shop handed it to, then this hub (closed-box.service.ts).
     * Absent under `to_hub` where no hub served the area then: the shop keeps it aside, as under `keep`.
     */
    toHub?: { mdpId: string; hubName: string };
    /** …and what staff did with it at the end, under the rule as it stood (`after`): who and when. Custody ends there. */
    done?: { at: string; by: string; after: string; note?: string };
  };
  /** …and when the receiver was told, before that, that it was coming: once a window. Cleared by more time. */
  noAnswerWarnedAt?: string;
  handedToBusAt?: string;
  deliveredAt?: string;
  /**
   * 2026-12-20 — the kind of vehicle that carried its last leg, frozen the moment that leg ended: at its door, or dropped at the shop
   * or hub counter it is collected at (last-leg.ts). `unknown` where no vehicle was known then, `none` where no vehicle carried it.
   * Never rewritten. Read by the daily counts staff's figures are built from (fact-days.ts); never sent.
   */
  @ApiHideProperty() lastLegVehicle?: LastLegVehicle;
  /**
   * 2026-12-20 — holding days SeeBuyGet paid a shop and nobody pays back: nobody collected it (UnclaimedService.settleToShop), or its
   * sender took it back where their country leaves the days out of the price (ReturnService). In the holding shop's money. Never sent.
   */
  @ApiHideProperty() holdingByUs?: { amount: number; currency: string };
  /** Where it came into being. Absent on pre-slice records — read it through `birthplaceOf`. */
  birthplace?: Birthplace;
  /** Who has physically held it, in order. Absent on pre-slice records — read through `custodianOf`. */
  custody?: CustodyLeg[];
  /**
   * THE PROMISE, KEPT — the route it should take and when it should be ready to collect, as planned the moment it
   * entered custody at its first shop (JourneyPlanService). Frozen then and never rewritten, so it can be held
   * against what happened (`planVsActual`). The tracking page used to work its plan out again at every read, and a
   * promise worked out afresh every time is always on time. Absent where no route could be planned.
   */
  plan?: JourneyPlan;
  /** 2026-11-18 — booked at a counter on a route across a border (step 2b): the route as it stood, and the counter's checks. */
  border?: ParcelBorder;
  scans: ParcelScan[];
}

// 'OVERDRAFT' was removed with the trade-credit line — there is no way to create one any more. Any row
// on disk from before still renders (the type word falls back to the raw string), it just cannot recur.
// 2026-12-15 (E2) — `TAKE_OUT`: money a shop took out of its balance (minus), or a take-out put back into it (plus).
// 2026-12-27 — `COUNTER_PAID`: what a sender or receiver paid by phone or QR code at this counter, put on the shop's balance against the
// parcel's price (plus), or taken off it again as it was given back (minus). Never cash: the cash-up leaves such a parcel out.
export type LedgerType = 'TOP_UP' | 'TOP_UP_FEE' | 'FEE' | 'LABOR_PAYOUT' | 'DRIVER_PAYOUT' | 'DRIVER_CLAWBACK' | 'REFUND' | 'SETTLEMENT' | 'BILLING' | 'REBATE' | 'TAKE_OUT' | 'COUNTER_PAID';

export class PudoLedgerEntry {
  id: string;
  type: LedgerType;
  sign: '+' | '-';
  amount: number;
  /** What the amount IS. Optional only because rows written before this field existed have none — read
   *  it through agentLedgerCurrencyOf(), which defaults them, never straight off the record. */
  currency?: string;
  /** The journal entry this row projects. The BOOKS are the money; this row is how a shopkeeper reads
   *  it. Absent on rows written before the books existed, and on records that move no money of ours. */
  entryId?: string;
  /**
   * 2026-11-20 — owed by the partner of a Partnered country, not by a company of ours (the payments plan, 3a): its name, so the
   * hand knows who pays it. In the partner's money; on none of our books.
   */
  owedBy?: { entityId: string; name: string };
  did?: string; // agent (or driver) the entry applies to
  reference: string; // parcel id / manifest id / driver id / admin id / bank txn / mdp id / vendor id
  refType: 'parcel' | 'manifest' | 'driver' | 'admin' | 'bank' | 'mdp' | 'vendor';
  at: string;
}

/**
 * A return offered to the store that sold it, for a parcel nobody came for.
 *
 * The offer exists because three parties each hold one piece: the network knows the parcel is stranded,
 * the STORE knows whether the goods are worth the journey home, and the SHOP is the one with it on a
 * shelf. Nobody can answer alone, so the network computes, the store decides, and the shop hands it over.
 *
 * The price is held AT THE OFFER, not at acceptance. A store that says yes on Friday to a figure quoted on
 * Monday must be billed Monday's number — the same promise a held checkout quote makes, for the same
 * reason, and the reason `quoteId` is carried rather than re-derived.
 */
export type ReturnOfferStatus = 'offered' | 'accepted' | 'declined' | 'expired';

export class ReturnOffer {
  offerId: string;
  parcelId: string;
  /** The store asked; absent on an offer to a person who sent it (senderDid). */
  vendorId?: string;
  /** 2026-12-18 (L20) — the account of the person who sent it, asked instead of a store: they pay the way back at collection. */
  senderDid?: string;
  /** Where it is now — the shop holding it — and where it would go back to. */
  fromAgentDid: string;
  toAgentDid: string;
  /** What the goods are worth, and what the journey home costs. The store's arithmetic, shown not implied. */
  declaredValue: number;
  returnCost: number;
  /**
   * What the shop is owed for having held the slot since the window closed — recomputed on every read,
   * never stamped.
   *
   * The transport half is a held price a store is billed exactly what it was shown. This half is a
   * METER, and showing it as though it were fixed would be the one dishonest number on the screen. It
   * grows while they think about it, which is also the truest pressure this feature has: a store
   * watching the cost of deciding nothing go up is being told something real.
   */
  holdingCost?: number;
  /**
   * 2026-12-18 — the days `holdingCost` stands for (started days since the free time ended, at most HOLDING_FEE_MAX_DAYS) and what one
   * of them costs, in `currency` — so the offer says both before anybody says yes. `holdingCapped`: the days at that rate came to more
   * than the journey cost, and the holding stops at that. On an offer to a person, absent where their country leaves the days out.
   */
  holdingDays?: number;
  holdingPerDay?: number;
  holdingCapped?: boolean;
  currency: string;
  /** The held price this will be billed at. A store is billed the figure it was shown. */
  quoteId?: string;
  status: ReturnOfferStatus;
  offeredAt: string;
  expiresAt: string;
  decidedAt?: string;
  declineReason?: string;
  /** The return shipment, once it exists. */
  returnParcelId?: string;
}

export class Corridor {
  corridorId: string;
  name: string;
  originZone: string;
  destZone: string;
  /** 2026-12-30 — where each end was put on the map, for a line drawn since there were pins (line-zones.types.ts). */
  originPin?: GeoPoint;
  destPin?: GeoPoint;
  vehicleType: 'bus' | 'truck';
  schedule: string; // e.g. 'North-South Express, 08:00'
  /**
   * proposed  a fleet asked to run this line; nothing routes on it until the network publishes it
   * active    published — shops in the origin zone may take parcels in for it
   * blocked   closed by the network, and kept so that "closed" never reads as "never existed"
   */
  status: 'proposed' | 'active' | 'blocked';
  /** Absent for the network's own corridors. A fleet's line names the fleet that runs it — and only its
   *  own drivers may be put on it. */
  owner?: { kind: 'fleet'; managerDid: string; company: string };
  proposedBy?: string;
  proposedAt?: string;
  publishedBy?: string;
  publishedAt?: string;
  /** 2026-12-30 — an end put in another zone since: when, and who of staff did it (absent where its fleet did, while it waited). */
  endsChangedAt?: string;
  endsChangedBy?: string;
  /** Why the fleet wants it. Read by the operator deciding whether to publish. */
  note?: string;
}

/** 2026-12-13 — a bus driver's card given again: when, by whom on staff, and why. */
export class BusCardGiven {
  at!: string;
  by?: string;
  why!: string;
}

export class Driver {
  driverDid: string;
  badgeId: string;
  name: string;
  corridorId: string;
  vehicleType: 'bus' | 'truck';
  capacityKg: number;
  /**
   * 2026-12-13 — THE BUS DRIVER'S CARD (the counter reviewed by common practice, round C): a bus driver on staff's list has no app,
   * so staff print them a card with their badge, a six-digit code and a QR code. A counter is shown the card: scanned, or the
   * badge and its code typed. The badge alone is refused, as a fleet driver's is. Read only by staff, who print it.
   */
  cardCode?: string;
  /** What the card's QR code carries after the code, so a scan is told from a typed one (a counter that typed too many). */
  cardSecret?: string;
  /** The card's QR code: the badge and code, and the secret after them. */
  cardQr?: string;
  cardIssuedAt?: string;
  /** Each card given again: when, by whom on staff, and why (lost, seen by somebody else). */
  cardHistory?: BusCardGiven[];
}

/** The fields an address in a country has, for the form that asks them (2026-10-30): never anybody's address. */
export class AddressFormatField {
  /** building, street, number, addition, line, area, poBox, postcode, town or region */
  key: string;
  required: boolean;
}

export class AddressFormatView {
  country: string;
  /** The parts asked, in the order a form shows them. */
  fields: AddressFormatField[];
  postcodeExample?: string;
}
