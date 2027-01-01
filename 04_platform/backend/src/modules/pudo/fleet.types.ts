// Fleet domain types (Compendium Ch 19). Drivers and Vehicles are SEPARATE entities, each with its
// own ID, joined by a flexible, re-assignable coupling (an Assignment) — a driver may run a bike on
// the MDP→PUDO feeder today and a van tomorrow, and a vehicle may change hands between drivers.

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { TruckSubtype, VEHICLE_CLASSES, VEHICLE_ENERGIES, VehicleClass, VehicleEnergy } from './fleet.config';
import type { TowingKind, TrailerSpec } from './trailer-rules';
import { Equipment } from './cargo.types';
import type { CarrierPaperKind, PaperKind } from './papers';
import { GeoPoint, type LeftAboardWhy } from './pudo.types';

/**
 * 2026-12-07 — SUSPENDED is a closed account only (FleetManagerService.forgetOwner): its office cannot sign in. Staff stop a fleet
 * from taking new work with `stoppedByStaff`, its status staying ACTIVE so its office still signs in and reads why.
 */
export type FleetManagerStatus = 'DRAFT' | 'KYC_PENDING' | 'APPROVED' | 'ACTIVE' | 'SUSPENDED';

/**
 * 2026-12-09 — why a fleet's drivers take on nothing new (F3): its account closed, not approved (yet), stopped by SeeBuyGet staff,
 * paused by its owner, or a paper its company enforces lapsed. FleetManagerService.workBlockOf.
 */
export type FleetWorkBlock = 'closed' | 'notApproved' | 'stopped' | 'paused' | 'lapsed';

/** 2026-12-09 — a fleet as another company reads it: its public card (F6, fleet-shown.ts fleetCard). */
export interface FleetCard {
  did: string;
  companyName: string;
  tradingName?: string;
  /** Its country, as a two-letter code. */
  country?: string;
  /** The kinds of vehicle it runs (bike, motorbike, car, van, truck…), each once. */
  vehicleKinds: string[];
}

/**
 * 2026-12-07 — A FLEET STOPPED BY SEEBUYGET STAFF (the owner: "Still many weaknesses, fix them as well", W5): it takes on nothing
 * new — no run declared, no space sold, no new order or partner's order, no line proposed, and nothing new for its drivers — and
 * finishes what it took on before. Its office reads why. Who stopped it is staff's alone: kept beside the fleet in its staff
 * history (FleetManagerService.staffHistory), never here, where the office's own view would carry it.
 */
export class FleetStop {
  reason: string;
  at: string;
}

/** The stop as staff read it on the list of fleets: when, why, and who did it, from the staff history. */
export class FleetStopShown extends FleetStop {
  by?: string;
}

/**
 * One step in a fleet's staff history: stopped, or let work again — when, by whom, and why. Only staff read it. 2026-12-09 — and
 * its sign-in code replaced by staff (`codeRotated`, w2-fleet 2): who and why, the new code never. 2026-12-09 — and a closed fleet's
 * final settlement, by hand (ClosedFleetSettlementService): approved (`finalSettlement` — `by` approved it, `proposedBy` proposed it,
 * `reason` is the proposer's why, with the amount and its payout), or declined (`finalSettlementDeclined` — by whom and why).
 */
export class FleetStaffStep {
  act: 'stopped' | 'workAgain' | 'codeRotated' | 'finalSettlement' | 'finalSettlementDeclined';
  at: string;
  by?: string;
  reason: string;
  proposedBy?: string;
  amount?: number;
  currency?: string;
  payoutId?: string;
}

/**
 * 2026-12-09 — ONE VEHICLE TAKEN OUT OF SERVICE BY SEEBUYGET STAFF (w2-fleet 1; common practice: a regulator's or a platform's
 * out-of-service order on one vehicle, with why, and a return to service that says why too). It replaced a bare "ground" that took
 * no reason, named nobody, told nobody, had no way back and was not even kept. The vehicle starts no shift, is planned for no day,
 * is put on no new run, and its driver on a shift in it is offered nothing new; what is already aboard is delivered. Its fleet and
 * its driver read why and since when — never who: that is kept beside the vehicle in its staff history (VehicleService.staffHistory).
 */
export class VehicleOutOfService {
  reason: string;
  at: string;
}

/** The order as staff read it: when, why, and who made it, from the staff history. */
export class VehicleOutOfServiceShown extends VehicleOutOfService {
  by?: string;
}

/** 2026-12-09 — one of a fleet's vehicles as staff read it, to take it out of service or put it back (w2-fleet 1). */
export class StaffVehicleRow {
  @ApiProperty() vehicleId: string;
  @ApiProperty() plate: string;
  @ApiProperty() vehicleClass: string;
  @ApiProperty() status: string;
  /** The driver on a shift in it now, by their shop-floor name. */
  @ApiPropertyOptional() onShiftWith?: string;
  @ApiPropertyOptional({ type: () => VehicleOutOfServiceShown }) outOfService?: VehicleOutOfServiceShown;
}

/** One step in a vehicle's staff history: out of service, or back in service — when, by whom, and why. Only staff read it. */
export class VehicleStaffStep {
  act: 'outOfService' | 'backInService';
  at: string;
  by?: string;
  reason: string;
}

/**
 * 2026-12-09 — what a fleet's code replaced by SeeBuyGet staff publishes for its office to be told (w2-fleet 2): why, when, and the
 * office of its country (contact-card.service.ts officeOf) — never who of staff, never the code.
 */
export interface FleetCodeRotatedTold {
  did: string;
  company: string;
  reason: string;
  at: string;
  office?: import('../../foundation/mail/mail.staff').MailOffice;
}

/** The fleet-manager eligibility filter (Ch 19) — hard requirements gate onboarding a fleet operator. */
export class FleetManagerRequirements {
  businessRegistrationNo: string; // registered company / business number
  transportOperatorLicence: string; // the regulated transport-operator / PSV licence
  taxId: string; // tax identification number
  declaredFleetSize?: number; // how many vehicles they intend to run
}

/**
 * THE OPERATOR'S OWN PAPERS, on the same clock as a lorry's.
 *
 * Until these existed the transport-operator licence was a STRING with no date: collected at
 * registration, read once by a human at KYC, and then unfalsifiable by time. A vehicle came off the road
 * for a lapsed inspection while the company running it could have lost its licence unnoticed.
 *
 * The dates are recorded whatever a sister has decided, because a date nobody asked for is a date nobody
 * can act on later — what the knob governs is the CONSEQUENCE, never whether we look.
 */
export class CarrierPapers {
  /** When the transport-operator licence runs out. Its NUMBER stays on `requirements`, where it always was. */
  licenceExpiresAt?: string;
  /**
   * WHAT EACH DATE WAS READ FROM: the document the fleet sent, once staff recorded a date off it. Absent
   * means the date was typed on somebody's word — and never the OLD document left beside a NEW date.
   */
  licenceCopyRef?: string;
  /** Goods-in-transit / carrier liability cover: the policy and its expiry. */
  insurancePolicy?: string;
  insuranceExpiresAt?: string;
  insuranceCopyRef?: string;
  /** What the cover is for, and what it pays up to per load — read off the policy by staff (2026-10-28). */
  insuranceCovers?: 'goods_in_transit' | 'carrier_liability' | 'both';
  insuranceLimit?: number;
  insuranceCurrency?: string;
  /**
   * Who typed these dates and when — the same provenance a driver's licence carries, and for the same
   * reason: a screen must be able to say whether a date was read off a document or taken on somebody's word.
   */
  recordedBy?: string;
  recordedAt?: string;
  /**
   * A RENEWED DOCUMENT THE FLEET SENT, waiting for somebody here to read it — one per paper.
   *
   * The date on it is the FLEET'S reading and switches nothing on: the paper on record changes only when a
   * member of staff types the date they read off the same image. Same rule as a courier's renewed licence.
   */
  sent?: Partial<Record<CarrierPaperKind, SentCarrierPaper>>;
  /** Why the last document sent for a paper was not accepted — shown to the fleet so it knows what to send. */
  refused?: Partial<Record<CarrierPaperKind, CarrierPaperRefusal>>;
}

export class SentCarrierPaper {
  /** The uploaded image, adopted to this fleet at the moment it was sent. */
  copyRef: string;
  /**
   * Who owns the image in the media store. Kept because deleting an unaccepted image (a refusal, or a
   * newer send replacing it) is owner-scoped — without it staff could refuse a document and leave it on disk.
   */
  ownerDid: string;
  /** The expiry the fleet read off it. Their word, shown beside staff's field and never typed into it. */
  expiresAt: string;
  /** The licence or policy number, as they read it. */
  reference?: string;
  sentAt: string;
  /** The person in the fleet office who sent it, for the record. */
  sentBy?: string;
}

export class CarrierPaperRefusal {
  reason: string;
  at: string;
  by?: string;
}

/** KYC documents collected to move a manager DRAFT → KYC_PENDING. */
export class FleetManagerKyc {
  businessRegCertRef: string;
  operatorLicenceRef: string;
  /** The owner's ID photo while it waits for staff; deleted at their decision (the owner, 2026-11-01: "People's ID photos only" — as a driver's since 2026-10-30). */
  ownerIdRef?: string;
  /** When the owner's ID photo was deleted, the papers having been checked. */
  ownerIdDeletedAt?: string;
  proofOfAddressRef: string;
  submittedAt: string;
  /** The member of staff who put them on record, by name. Somebody ELSE approves them. */
  enteredBy?: string;
}

/** Why a fleet's papers were sent back, for whoever puts them on record again. */
export class FleetKycRejection {
  reason: string;
  at: string;
  by?: string;
}

/** One fleet as the staff who set fleets up read it: where it stands, and what is next. */
export class FleetSetupRow {
  did: string;
  companyName: string;
  tradingName?: string;
  status: FleetManagerStatus;
  jurisdiction?: string;
  contactPhone: string;
  /** 2026-12-23 — signed up with an email address: no code went to this number. Staff call it before they rely on it. */
  contactPhoneAsTold?: true;
  depotAddress?: string;
  requirements: FleetManagerRequirements;
  createdAt: string;
  /** Its papers, once on record — and whether THIS reader put them there, in which case somebody else approves. */
  papers?: FleetManagerKyc & { enteredByMe: boolean };
  /** Why its papers were last sent back. Gone once they are on record again. */
  refused?: FleetKycRejection;
  /** The code its office signs in with, once it is active: staff pass it on. */
  loginCode?: string;
  /** It signed itself up on the front page: its papers are its own to send, and to send again if they come back. */
  signedUpAt?: string;
  /** 2026-12-07 — stopped by SeeBuyGet staff: when, why, and who did it (staff read this list only). */
  stopped?: FleetStopShown;
  /** 2026-12-09 — when its code was last replaced (w2-fleet 2): from then on staff are not sent the code, which is the fleet's alone. */
  codeRotatedAt?: string;
  /** 2026-12-29 — the businesses whose link it signed up with, while it is being set up: they wait for it to work. */
  invitedBy?: string[];
}

/**
 * A FLEET'S SIGN-UP AS ITS OWN PERSON READS IT — the front page, after the PIN. Where it stands and, sent back, why;
 * nothing else of the record (its code, its papers, the owner's details) travels here.
 */
export class FleetSignupView {
  did: string;
  companyName: string;
  status: FleetManagerStatus;
  createdAt: string;
  /** When its papers were sent, while they are with SeeBuyGet. */
  papersSentAt?: string;
  /** Why its papers came back: the fleet sends them again. */
  refused?: { reason: string; at: string };
  /** 2026-12-25 — while its papers are still to come: the day the sign-up is removed unless they do (FleetPapersDueService). */
  papersBy?: string;
  /** 2026-12-30 — its country and that country's money: what the examples are in while it waits (the Fleet app's practice round). */
  country?: string;
  currency?: string;
}

export class FleetManager {
  managerId: string;
  did: string;
  vaultRef: string; // Golden Record PII (owner name, national ID, contact) in the vault
  companyName: string;
  /**
   * Country of incorporation — which sister company contracts and pays this fleet, and in what
   * currency. A fleet is paid as a SUPPLIER, one invoice in one currency; how it then pays its own
   * drivers, in which countries, under whose employment law, is entirely the fleet's business.
   */
  jurisdiction?: string;
  /** That sister, by id. Absent on records written before entities existed — read it through
   *  FleetManagerService.entityIdOf(), which resolves from the jurisdiction. */
  entityId?: string;
  tradingName?: string;
  contactPhone: string;
  /** 2026-12-23 — no code went to it: whoever holds this number is not this fleet's manager for holding it (managerLookup). */
  contactPhoneAsTold?: true;
  contactEmail?: string;
  depotAddress?: string; // physical depot/office (pin and/or address)
  location: GeoPoint;
  requirements: FleetManagerRequirements;
  kyc?: FleetManagerKyc;
  kycRejection?: FleetKycRejection;
  /** The operator's own papers and their expiry dates — recorded always, enforced only where a sister says so. */
  papers?: CarrierPapers;
  bondPaid: boolean; // refundable operating bond (activation gate)
  loginCode?: string; // issued on activation — the manager signs into the fleet console with it
  /** When the fleet last rotated its code. */
  codeRotatedAt?: string;
  /**
   * 2026-12-09 — when one of its managers first signed in to the Fleet app (the coordinator's gap 1). Until then a code replaced by
   * staff cannot be read in the app, so it is handed to the fleet's first manager by text, or by email (pudo.controller).
   */
  officeSignedInAt?: string;
  /**
   * 2026-12-09 — WHO SET `contactEmail` (the coordinator's must-fix): the fleet itself, on the front page's sign-up, or a member of
   * staff registering it from the console. A sign-in code is emailed only to an address the fleet's own people set — never to one staff
   * could have typed. Absent on a record written before it was kept, which counts as staff's: closed, never open.
   */
  contactEmailSetBy?: 'fleet' | 'staff';
  /**
   * The time zone the office keeps, where it has said so. Most fleets never do: a fleet in a country with one time
   * zone is on that zone's clock without anybody typing it. Read it through FleetManagerService.clockOf().
   */
  timeZone?: string;
  /**
   * The hour its office starts the day at ("09:00"), on its own clock: the start time of the plan it last accepted.
   * Nobody types it apart from that. Absent until its first plan. Read it through FleetManagerService.dayStartOf().
   */
  dayStart?: string;
  status: FleetManagerStatus;
  createdAt: string;
  /** 2026-12-09 — when its owner closed its account (SUSPENDED): the console's list of closed fleets with money held says since when. */
  closedAt?: string;
  /**
   * WHEN IT SIGNED ITSELF UP on the front page (the user, 2026-10-23: "a clear sign up form that can be checked by sbg
   * staff"). Absent for a fleet staff registered. Such a fleet sent its own papers, so any one member of staff may
   * approve them, and a refusal goes back to the fleet, which sends them again.
   */
  signedUpAt?: string;
  /**
   * 2026-12-07 — STOPPED BY SEEBUYGET STAFF (W5): when and why, never who. Its status stays ACTIVE: the office signs in and reads
   * why. Read through FleetManagerService.isStopped / stopOf; anybody outside the fleet and staff is never shown it.
   */
  stoppedByStaff?: FleetStop;
}

/**
 * A FLEET'S OWN CLOCK, as its office is shown it. `source` says where it comes from: `country` its country keeps one
 * time zone · `office` the office chose it · `none` its country keeps several and nobody has chosen — "today" is then
 * the day in UTC, and nothing that needs a clock (was it delivered in its window, is it running late) can be said.
 */
export class FleetClockView {
  @ApiPropertyOptional() timeZone?: string;
  /** The zone as somebody names it: East Africa Time. */
  @ApiPropertyOptional() name?: string;
  /** The time and the day on that clock, at the moment this was asked. */
  @ApiPropertyOptional() now?: string;
  @ApiPropertyOptional() today?: string;
  @ApiProperty({ enum: ['country', 'office', 'none'] }) source: 'country' | 'office' | 'none';
  /** The clocks the fleet's country keeps: the ones an office chooses among. One, where there is nothing to choose. */
  @ApiProperty({ type: () => [FleetClockChoice] }) choices: FleetClockChoice[];
}

/** A clock an office may keep, as it is offered: the zone, what people call it, and what time it is there now. */
export class FleetClockChoice {
  timeZone: string;
  name: string;
  now: string;
}

/** FP4 — one paper's state today, DERIVED at read time from its expiry date (see papers.ts); never stored. */
export class PaperStatusView {
  /** READ from papers.ts rather than restated here — a second copy of an enum is a second thing to forget. */
  kind!: PaperKind;
  state!: 'ok' | 'due' | 'lapsed' | 'none';
  expiresAt?: string;
  /** Whole days until it lapses — negative once it has. Absent without a date. */
  daysLeft?: number;
  reference?: string;
}

export type VehicleStatus = 'ACTIVE' | 'GROUNDED' | 'RETIRED';
export type VehicleOwnerType = 'driver_owned' | 'fleet_owned' | 'third_party';

/** Registration documents — a PRIORITY signal (verified vehicles are preferred for dispatch). */
export class VehicleDocuments {
  registrationPhotoRef?: string; // photo of the registration papers
  factoryId?: string; // VIN / chassis / factory number
  insuranceRef?: string;
  /** FP4 — a passed insurance expiry takes the vehicle OFF THE ROAD (see papers.ts); no date recorded switches nothing off. */
  insuranceExpiresAt?: string;
  /** FP4 — the roadworthiness / inspection certificate, enforced the same way. */
  inspectionRef?: string;
  inspectionExpiresAt?: string;
  /** 2026-11-10 — for a border manifest (Kenya–Ethiopia): where it is registered (two letters), its trailer's plate, its COMESA Yellow Card. */
  registrationCountry?: string;
  trailerPlate?: string;
  yellowCardNumber?: string;
  yellowCardExpiresAt?: string;
  /** 2026-11-11 — Kenya: KRA's licence for a vehicle carrying goods under customs control — C28 for transit goods, C40 for others. */
  customsLicenceKind?: 'C28' | 'C40';
  customsLicenceNumber?: string;
  customsLicenceExpiresAt?: string;
}

/** 2026-11-21 — a plate a vehicle carried before it was corrected: until when, and who corrected it (its fleet or its driver). */
export class PlateWas {
  plate: string;
  until: string;
  by: string;
  role: 'fleet' | 'driver';
}

export class Vehicle {
  vehicleId: string;
  managerDid?: string; // the fleet manager that owns this vehicle (undefined = unmanaged/legacy)
  qr: string; // the dashboard QR sticker the driver scans to start a shift
  plate: string;
  vehicleClass: VehicleClass;
  truckSubtype?: TruckSubtype; // only for class 'truck'
  /** 2026-11-03 — what it runs on, as its owner said (fleet.config VEHICLE_ENERGIES). Absent: registered before it was asked. */
  @ApiPropertyOptional({ enum: VEHICLE_ENERGIES }) energy?: VehicleEnergy;
  capacityKg: number; // system-computed (light) or operator-declared within class bounds (heavy)
  /**
   * HOW HIGH THE LOADING DECK STANDS, in metres — the other half of a bridge check.
   *
   * Declared by the fleet, because only they can measure it, and absent on every vehicle registered
   * before this existed. Dispatch has carried a comment since the crowd-sourced hazard map shipped
   * explaining why it passed no height to the map at all: "a 4.0 m load is 5.2 m on a flatbed and 4.4 m
   * on a lowboy", and no vehicle knew its deck. This is that number.
   *
   * ABSENT MEANS UNKNOWN AND STAYS UNKNOWN. A missing deck does not fall back to a class average: the
   * whole hazard map exists to refuse a plausible guess where a real answer is needed, and averaging a
   * deck would clear a load under a bridge on the strength of arithmetic about other people's trucks.
   */
  deckM?: number;
  /**
   * 2026-11-01 — THE LOAD SPACE, in cubic metres: declared by the fleet, which measured it. Light, bulky cargo (flowers to an
   * airport) fills a body before it weighs it down. ABSENT MEANS UNKNOWN AND STAYS UNKNOWN, as the deck does: the board then
   * says the load's volume and that the space is not on record — it never guesses one from the class.
   */
  volumeM3?: number;
  /**
   * 2026-11-13 — HOW LONG THE LOAD SPACE IS, in metres (unusual loads, U3: "a long item is matched to a load space long enough,
   * where it is known"). Absent means unknown: a long item is not refused on a guess.
   */
  loadLengthM?: number;
  /**
   * 2026-11-12 — who last set its weight or load space, and when (the owner: "the driver should be able to adjust the weight
   * and volume"): its fleet, the driver who owns it or drives it, or staff. Absent: as it was registered. 2026-12-08 — `name` is
   * always on the record; anybody but staff reads it only where its fleet or a driver said it (vehicleShown, fleet-shown.ts), and
   * the side, so a screen says "SeeBuyGet staff" in its reader's language.
   */
  loadSpaceSetBy?: { name?: string; role: 'fleet' | 'driver' | 'staff'; at: string };
  /**
   * 2026-11-13 — WHAT IT MAY TOW (trailer-rules.ts, plan D3), from its registration: braked and unbraked, and its own maximum weight
   * where the country's rule counts the two together. Absent: it tows nothing until said.
   */
  towLimits?: { brakedKg: number; unbrakedKg: number; grossKg?: number; setBy?: { name?: string; role: 'fleet' | 'driver' | 'staff'; at: string } };
  /** 2026-11-13 — its rate a km while towing (D5), where its owner set one; otherwise its own rate. */
  pricePerKmWithTrailer?: number;
  /**
   * 2026-12-18 — THE DAY IT WAS LAST USED (YYYY-MM-DD, UTC): the day its last shift ended. The vehicle's own, with no word of who drove it;
   * kept when its shifts are deleted 12 months after they ended, so "when did this vehicle last go out" still has an answer.
   */
  lastUsedOn?: string;
  /** 2026-11-13 — on the copy a shift reads while a trailer is hitched (FleetService.vehicleForDriver): never stored. */
  towing?: HitchedTrailer;
  /** 2026-11-13 — who last said what loading equipment it carries, and when (PATCH vehicles/:id/equipment). The name as loadSpaceSetBy's. */
  equipmentSetBy?: { name?: string; role: 'fleet' | 'driver' | 'staff'; at: string };
  /**
   * 2026-11-21 — THE PLATES IT WAS KNOWN BY BEFORE (the owner: "can't edit the car details when I made a mistake in the number
   * plate"): each one it carried, until when, and who corrected it — its fleet or the driver who owns it. Oldest first. Absent:
   * never corrected. Records written under an old plate keep the plate they were written with.
   */
  plateHistory?: PlateWas[];
  /**
   * How many BAGS the hold takes — the constraint kilos cannot express (a tote of letters weighs nothing, so
   * by weight a bus fits a hundred while its boot holds a dozen). Absent on vehicles registered before this
   * existed: read it through DispatchService.toteCapacityOf, never off the field.
   */
  toteCapacity?: number;
  pricePerKm: number; // open-data transport rate set by the driver/fleet manager (public, locked to the vehicle)
  // S34 — the dynamic-pricing profile. baseFee is the flag-down (deadhead + loading) fee; pricePerKm above is
  // R_base; [minMultiplier, maxMultiplier] is the corridor the market engine may flex the per-km rate within.
  // The driver/fleet always owns the absolute floor + ceiling — the engine never prices outside these bounds.
  baseFee: number;
  minMultiplier: number;
  maxMultiplier: number;
  maxParcelKg: number; // largest single parcel (from the class spec)
  allowsFragile: boolean;
  coldChain: boolean; // temperature-controlled body
  carriesBulk: boolean; // loose dry-bulk capable (trucks)
  liquid: boolean; // tanker
  hazmat: boolean; // dangerous-goods capable
  oversized: boolean; // abnormal / project cargo
  // S32 — load/unload equipment this vehicle carries (MAN…STR). Subtype-implied baseline (a crane truck
  // self-loads) plus whatever the fleet manager declares (a tail-lift, a pallet jack). A heavy cargo class
  // (P3+) requires at least one qualifying piece; dispatch only offers a dedicated freight to a vehicle that
  // has the equipment the load needs. Always includes 'MAN'.
  equipment: Equipment[];
  ownerType: VehicleOwnerType;
  ownerName: string;
  /**
   * WHOSE OWN VEHICLE THIS IS when no fleet owns it — the courier who registered it at signup, and the only
   * driver who may start a shift on it. Absent on a fleet's vehicle (`managerDid` says whose) and on vehicles
   * registered before this existed.
   */
  ownerDriverDid?: string;
  documents: VehicleDocuments;
  // S26 — the owner's photos of the actual vehicle body + any coupled trailer (mediaIds in the
  // 'vehicle-asset' retention bin: user-managed while the vehicle is registered).
  vehiclePhotoRefs?: string[];
  trailerPhotoRefs?: string[];
  verified: boolean; // full registration + doc photo + factory ID present → dispatch priority
  status: VehicleStatus;
  /** 2026-12-09 — taken out of service by SeeBuyGet staff (w2-fleet 1): why and since when. The status stays as it was. */
  outOfService?: VehicleOutOfService;
  /** FP4 — DERIVED on the owner's read, never stored: each paper's state today. */
  papers?: PaperStatusView[];
  /** DERIVED: every reason it cannot start a shift, in words — its papers, then its upkeep. Empty: it can. */
  offRoad?: string[];
  /** DERIVED on the owner's read, never stored: the reasons besides its papers — in the workshop, a defect, a service overdue. */
  upkeep?: string[];
  /** DERIVED on the owner's read: what to know that does not keep it off the road — a service due soon. */
  notes?: string[];
  createdAt: string;
}

export type DriverStatus = 'DRAFT' | 'KYC_PENDING' | 'ACTIVE' | 'SUSPENDED';
export type DriverRegistry = 'light' | 'heavy';

/** 2026-11-10 — a driver's passport, for a load across the Moyale border: recorded by their fleet office or the network, as a licence is. */
export class DriverPassport {
  /** The name as printed on it. */
  name: string;
  number: string;
  /** The country that issued it: two letters. */
  country: string;
  expiresAt: string;
  recordedAt: string;
  by?: string;
  /**
   * 2026-12-07 — whose side recorded it: the driver's own fleet office, or SeeBuyGet staff. The name is shown to the driver
   * and their office only when it is the office's own; with no mark, it is not (driver-shown.ts).
   */
  byRole?: 'office' | 'staff';
}

/** Driver licence (required + verified for heavy registry; bikes need none). */
export class DriverLicence {
  number: string;
  classes: VehicleClass[]; // vehicle classes the driver is cleared to operate
  /** 2026-11-13 — what it covers for towing (trailer-rules.ts): B with code 96, BE, E — as on the card. */
  towing?: TowingKind[];
  expiresAt?: string; // heavy registry: enforced (expired ⇒ cannot operate)
  /**
   * The photograph the date on record was READ FROM, when somebody recorded it from one. Absent means the
   * date was typed on somebody's word — the registration form, or an operator who saw the card in person
   * — and a screen must say so rather than show an older licence as if it carried this date.
   */
  copyRef?: string;
  /** Who recorded the current date, and when. Absent on dates recorded before this was kept. */
  recordedBy?: string;
  /**
   * 2026-12-07 — whose side recorded the current date: the driver's own fleet office, or SeeBuyGet staff. Written together
   * with `recordedBy`, every time. The name is shown to the driver and their office only when it is the office's own; with no
   * mark, it is not (driver-shown.ts).
   */
  recordedByRole?: 'office' | 'staff';
  recordedAt?: string;
}

/**
 * A RENEWED LICENCE THE COURIER SENT, waiting for the network to check it.
 *
 * A courier without a fleet has no office to show the new card to, and the network's staff were asked to
 * record a renewal they had no way to see. This is how the card reaches them: a photograph from the
 * driver app, and the date the courier read off it. The date here is the COURIER'S reading and switches
 * nothing on — the licence on record changes only when a member of staff types the date they read off
 * the same photograph.
 */
export class LicenceRenewal {
  copyRef: string;
  expiresAt: string;
  number?: string;
  sentAt: string;
}

/**
 * A DRIVER'S PAPERS: the two photographs while they wait for staff, and once decided, only what was checked. The
 * photographs are deleted at the decision (the owner, 2026-10-30); `photosDeletedAt` says when, so a screen says "seen
 * and deleted" rather than looking for a picture that is gone.
 */
export class DriverKyc {
  idCopyRef?: string;
  licenceCopyRef?: string;
  submittedAt: string;
  /** Who of staff looked, and when: the papers were approved. */
  checkedAt?: string;
  checkedBy?: string;
  photosDeletedAt?: string;
}

/**
 * The driver's face, and why it is NOT part of KYC.
 *
 * It is the BADGE PORTRAIT — the picture a shopkeeper sees beside a badge id when somebody they have
 * never met asks for a bag. That is a product reason, and it happens to give an operator something to
 * check the two documents against.
 *
 * Deliberately not a gate. A manager onboarding a driver in a yard at dusk with a cracked camera must
 * still be able to finish; blocking on a portrait would trade a real driver for a nicer record. The two
 * DOCUMENTS are the gate, because without them an approval means nothing at all.
 */
export class DriverPortrait {
  photoRef: string;
  addedAt: string;
  /** 2026-12-05 — a photo sent after the papers: who of staff compared it with the driver's ID, and when. */
  checkedAt?: string;
  checkedBy?: string;
  /**
   * 2026-12-05 — the driver said this photo is not them and staff put it back, with the reason the driver and their office
   * were shown: "This is not me" no longer takes this one off (DriverService.putBackBadgePhoto).
   */
  upheld?: { reason: string; at: string; by?: string };
}

/**
 * 2026-12-05 — "THIS IS NOT ME" (the owner: "build in the order as recommended", the fourth of the five): the badge photo the
 * driver said is not them. Off every counter from the moment they said it — counters see their name and plate only — and kept,
 * for staff to look at, until staff take it off for good (deleted) or put it back.
 */
export class BadgePhotoDisputed {
  photoRef: string;
  addedAt: string;
  checkedAt?: string;
  checkedBy?: string;
  /** When the driver said it is not them. */
  saidAt: string;
}

/**
 * 2026-12-05 — A BADGE PHOTO SENT AFTER THE PAPERS (the owner: "Improve as recommended"): by the office of the fleet the
 * driver drives for, or by a courier in no fleet for themselves. Counters go on showing the portrait on record until a
 * member of staff has compared this face with the photo of the driver's ID sent with it, and read on that ID the number the
 * driver signed up with: otherwise somebody lent a badge could put their own face on it. Both photos are deleted at the
 * decision, either way (the owner, 2026-10-30), and a second send replaces the first.
 */
export class BadgePhotoSent {
  photoRef: string;
  /** The photo of the driver's ID it is compared with: the papers' photos are deleted once checked, so it comes along. */
  idPhotoRef: string;
  sentAt: string;
  /** Who sent it: the fleet's office, or the courier themselves. */
  sentBy: 'office' | 'driver';
  /** The account that sent it: the owner of both photos, and the one told the answer. */
  senderDid: string;
  /** The office's name, as staff read it on the row. */
  senderName?: string;
}

/**
 * 2026-12-06 — WHAT CAN HAPPEN TO A DRIVER'S BADGE PHOTO, as its history says it (the owner: "fixthe recommended weaknesses",
 * the fifth of the five): the face sent with the papers at sign-up, a new photo sent, accepted or sent back, "This is not me",
 * taken off or put back, a renewed card's number read by one member of staff and recorded by a second, and a number looked up
 * to call the driver or their office about it. 2026-12-06 (the owner: "fix 3 and 4", the third) — and numbers typed at
 * counters that were not the driver's, counted until the driver and their office were told (`idMisses`), and looked into by
 * staff (`idMissesSeen`).
 */
export type BadgePhotoAct = 'withPapers' | 'sent' | 'accepted' | 'sentBack' | 'notMe' | 'takenOff' | 'putBack' | 'renewedRead' | 'renewedRecorded' | 'called' | 'idMisses' | 'idMissesSeen' | 'newCode' | 'stopped' | 'driveAgain';

/**
 * 2026-12-06 — STOPPED BY SEEBUYGET STAFF (the owner: "fix all as recommended", the first): no counter hands the driver anything
 * and no shift starts until staff let them drive again. The reason is shown to the driver and their office. Who stopped them is
 * staff's alone, so it is kept in the badge photo history and never here, where the driver's own view would carry it. Their badge
 * photo and papers may still be sent: those are how a stop is cleared up.
 */
export class DriverStop {
  reason: string;
  at: string;
  /**
   * 2027-01-01 — THEY BRING WHAT IS ABOARD FIRST (the stop desk, stop-desk.types.ts): nothing new is given to them, and their shift stays
   * open, or may be started, until the last thing aboard is handed in. Gone once nothing is aboard. Absent: the shift ended with the stop.
   */
  @ApiPropertyOptional() bringsFirst?: boolean;
}

/** 2027-01-01 — what a stop publishes for the driver and their office to be told (NotificationDispatcher): never who of staff. */
export interface DriverStopTold {
  did: string;
  name: string;
  reason: string;
  managerDid?: string;
  /** They bring what is aboard first; else somebody else fetches it. */
  bringsFirst?: boolean;
  /** How many things are aboard as they are stopped: bags, loads, and parcels without a bag (one for each shop they go to). */
  aboard?: number;
  /** Loads the driver had not fetched yet, theirs by their office's hand: the office gives them to another driver. */
  officeLoads?: number;
}

/**
 * 2026-12-06 — WHERE A NUMBER THAT WAS NOT THE DRIVER'S WAS TYPED (the owner: "fix 3 and 4", the third): the shop's or hub's
 * counter, by its name, or SeeBuyGet staff. Never the number typed, and never who at the counter typed it.
 */
export class IdMissPlace {
  /** When it was typed. Absent in a history step, which says the places of the day once each. */
  at?: string;
  /** The shop's or hub's name. */
  name?: string;
  /** Typed by SeeBuyGet staff in the console. */
  staff?: boolean;
}

/** 2026-12-06 — a new badge code staff gave while numbers that were not the driver's waited: when, and by whom. */
export class IdMissNewCode {
  at: string;
  by?: string;
}

/**
 * 2026-12-06 — NUMBERS TYPED AT COUNTERS THAT WERE NOT THE DRIVER'S, WAITING ON STAFF: the misses of the day the driver and
 * their office were told of, and any after it, until a member of staff has looked into them. Never a number.
 */
export class IdMissCase {
  /** How many, since the first of the day they were first told of. */
  count: number;
  since: string;
  /** When the driver and their office were last told: a later day's third miss tells them, and staff, again. */
  toldAt: string;
  /** Where, the latest kept. */
  places: IdMissPlace[];
  /**
   * 2026-12-06 — staff gave the driver's badge a new code while this waited (the owner: "fix as recommended", the third):
   * when, and by whom, so nobody gives it another unknowing. Kept when a later day is told; gone when somebody looks into it.
   */
  newCode?: IdMissNewCode;
}

/**
 * 2026-12-06 — A SHOP OR HUB WHERE NUMBERS TYPED WERE NOT THE DRIVER'S, FOR MANY DIFFERENT DRIVERS IN A DAY, WAITING ON STAFF
 * (the owner: "fix as recommended", the fifth): the counter by its name, and how many drivers. Never a number, never a
 * driver, and never who at the counter typed it.
 */
export class IdMissCounterCase {
  /** The shop's or hub's name, as it was when last counted. */
  name?: string;
  kind?: 'shop' | 'hub';
  /** Where the shop or hub is: staff of that country are told. */
  country?: string;
  /** How many different drivers, since the first of the day staff were first told of. */
  drivers: number;
  since: string;
  /** When staff were last told: a later day's fifth driver tells them again. */
  toldAt: string;
  /**
   * 2026-12-06 — of the day staff were last told of (the owner: "fix all as recommended", the third): how many of the drivers
   * checked there a number was not theirs for, kept up to date through that day. None on what was told before it was counted.
   */
  share?: IdMissCounterShare;
  /** What staff found before at this counter, newest first: when, by whom, and what they wrote. */
  before?: IdMissCounterStep[];
}

/** 2026-12-06 — of one day at a shop or hub: the drivers an ID number typed there was not theirs for, of all checked there. */
export class IdMissCounterShare {
  /** The different drivers an ID number typed there was not theirs for. */
  missed: number;
  /** The different drivers an ID number was typed for there, theirs or not: `missed` among them. */
  checked: number;
}

/**
 * 2026-12-06 — one step of a counter's: staff were told, one of them looked into it, or (the owner: "fix all as recommended",
 * the second) one of them was handed its number to call it. Staff's alone; never a number.
 */
export class IdMissCounterStep {
  act: 'told' | 'seen' | 'called';
  at: string;
  /** How many different drivers: of that day, for `told`; of what was looked into, for `seen`; of what waited, for `called`. */
  drivers: number;
  /** 2026-12-06 — of `told`: the different drivers an ID number was typed for there that day, theirs or not. */
  checked?: number;
  /** Of `seen`: who looked into it, and what they wrote. Of `called`: who asked for the number. */
  by?: string;
  reason?: string;
  /** Of `called`: whose number it was, the shop's or the hub's. */
  reach?: 'shop' | 'hub';
}

/**
 * 2026-12-07 — A SHOP OR HUB FOUND BY PART OF ITS NAME (the owner: "Still many weaknesses, fix them as well", W1): on Badge
 * photos, so its history can be read after it left the list of shops and hubs where ID numbers typed were not the drivers'.
 * What is kept with it in counts and a date only: never a step's words, who did it, a number, a phone or a driver.
 */
export class CounterFoundRow {
  /** The shop's or hub's DID: the key its counter steps are kept under. */
  did: string;
  /** Its name now. */
  name: string;
  /** 2026-12-09 — a shop's name before its rename, within 90 days of it (P3; former-names.ts): found by, and shown beside. */
  formerly?: string;
  kind: 'shop' | 'hub';
  /** Where it is (countryOf): staff of that country find it. */
  country: string;
  /** How many steps are kept with it about the ID numbers typed there: its latest 20 at most. */
  steps: number;
  /** When the latest step was written; none when nothing is kept. */
  lastAt?: string;
  /** Whether it waits on the list of shops and hubs now. */
  waiting: boolean;
}

/**
 * 2026-12-06 — ONE STEP IN A DRIVER'S BADGE PHOTO HISTORY (DriverService.badgePhotoHistory): what was done, when, by whom and
 * why, for staff alone. Written as it happens and never changed; never a number and never a photo; deleted with the account.
 */
export class BadgePhotoStep {
  act: BadgePhotoAct;
  at: string;
  /** Whose side did it: staff, the fleet's office, or the driver themselves. Absent for the face sent with the papers. */
  who?: 'staff' | 'office' | 'driver';
  /** Who did it, by name: a member of staff, or the office. Absent for the driver themselves. */
  by?: string;
  /**
   * The reason staff wrote: the driver and their office were shown it for a photo sent back, taken off or put back; of
   * `idMissesSeen` and `newCode` it is staff's alone.
   */
  reason?: string;
  /** Of `takenOff`: the driver had said the photo is not them. */
  disputed?: boolean;
  /** Of `called`: whose number was looked up, the driver's own or their office's. */
  reach?: 'driver' | 'office';
  /** Of `idMisses`: how many numbers that day were not the driver's; of `idMissesSeen`: how many staff looked into. */
  count?: number;
  /** Of `idMisses`: the counters where they were typed, once each (never the numbers). */
  where?: IdMissPlace[];
}

/**
 * `left`, `ended` and `other` are the FLEET's words, said when its office takes a driver off. `own` is nobody's
 * word but the driver's: they left by themselves, from their own sign-in, and no office can write it for them. 2026-12-09 —
 * `closed` is nobody's word either: the fleet's owner closed its account, and the affiliation ended with it (common practice: when
 * the company account closes, its drivers are free of it). Released at once, or once nothing of the fleet's is left in their hands.
 */
export type FleetRemovalReason = 'left' | 'ended' | 'other' | 'own' | 'closed';

/** This driver is off a fleet — which, when and why, kept so the driver can read it and the next fleet starts clean. */
export class FleetRemoval {
  fleetDid: string;
  companyName: string;
  reason: FleetRemovalReason;
  /** The fleet's own words — required when the reason is `other`, shown to the driver. */
  note?: string;
  at: string;
  /** Who did it, for the fleet's own record and staff: never in the driver's own view (driver-shown.ts). */
  by?: string;
}

/** What a driver in no fleet asked for when they asked to ride for themselves on something heavy. See FleetDriver.courierAsk. */
export class CourierAsk {
  /** Where they legally reside: it decides the company of ours that would contract them. */
  country: string;
  @ApiProperty({ enum: VEHICLE_CLASSES }) vehicleClass: VehicleClass;
  plate: string;
  /** A truck's body, which a truck is registered with. */
  @ApiPropertyOptional() truckSubtype?: TruckSubtype;
  /** 2026-11-03 — what it runs on; the vehicle is registered with it when the ask is approved. Absent on asks made before. */
  @ApiPropertyOptional({ enum: VEHICLE_ENERGIES }) energy?: VehicleEnergy;
  /** Their own photographs, sent with the ask: the ID card and the driving licence staff read. */
  idCopyRef: string;
  licenceCopyRef: string;
  askedAt: string;
}

/**
 * A DRIVER RIDING FOR THEMSELVES, AND THEIR OWN COVER (the user, 2026-10-28: "owner drivers should be able to show cover as
 * well. Someone willing to invest in it should be rewarded for it"). The policy they SENT, waiting to be read; and the cover
 * as staff read it off that policy — what for, up to how much a load, until when. Only what was read off a sent policy counts.
 */
export class DriverCover {
  @ApiPropertyOptional() policy?: string;
  @ApiPropertyOptional() expiresAt?: string;
  /** The policy the cover on record was read from. Absent: nothing on record counts as proof. */
  @ApiPropertyOptional() copyRef?: string;
  @ApiPropertyOptional() covers?: 'goods_in_transit' | 'carrier_liability' | 'both';
  @ApiPropertyOptional() limit?: number;
  @ApiPropertyOptional() currency?: string;
  @ApiPropertyOptional() recordedBy?: string;
  @ApiPropertyOptional() recordedAt?: string;
  /** The policy they sent and nobody has read yet. Its date is their own reading, and switches nothing on. */
  @ApiPropertyOptional() sent?: { copyRef: string; expiresAt: string; reference?: string; sentAt: string };
  /** Why the last policy they sent was not accepted, in staff's words. */
  @ApiPropertyOptional() refused?: { reason: string; at: string; by?: string };
}

/** A carrier's address, or the pin of the station it works from — one or both. */
export class CarrierPlace {
  @ApiPropertyOptional() address?: string;
  @ApiPropertyOptional() station?: { lat: number; lng: number; label?: string };
  at: string;
}

export class FleetDriver {
  driverId: string;
  did: string;
  /** Their face, for the badge — see DriverPortrait. Absent is ordinary, never a blocker. */
  portrait?: DriverPortrait;
  /** 2026-12-05 — a new badge photo waiting for staff to compare it with their ID: counters show `portrait` until then. */
  @ApiPropertyOptional({ type: () => BadgePhotoSent }) portraitSent?: BadgePhotoSent;
  /** Why the last badge photo sent was not accepted, in staff's words: shown to whoever sent it; cleared by the next send. */
  portraitRefusal?: { reason: string; at: string; by?: string };
  /** 2026-12-05 — the photo the driver said is not them: off every counter (`portrait` is gone) until staff decide. */
  @ApiPropertyOptional({ type: () => BadgePhotoDisputed }) portraitDisputed?: BadgePhotoDisputed;
  /** 2026-12-05 — staff took the badge photo off, with the reason the driver and their office are shown; cleared by the next send. */
  portraitTakenOff?: { reason: string; at: string; by?: string };
  managerDid?: string; // the fleet manager that employs this driver (undefined = independent courier — unless removedFrom says otherwise)
  /**
   * A FLEET TOOK THIS DRIVER OFF and nobody has offered them a place since. They are NOT an independent courier
   * — the network never contracted them as one — so they cannot start a shift, take a load or have a public page
   * until a fleet offers them a place and they take it. Cleared the moment they join one.
   */
  removedFrom?: FleetRemoval;
  /** 2026-12-30 — the first time they signed in to the Driver app, and the first shift they started: how far a new driver is, for their office. */
  appStart?: { signedInAt?: string; shiftAt?: string };
  /**
   * IN NO FLEET, AND ASKING TO RIDE FOR THEMSELVES on a van, a truck or anything heavier than a motorcycle — which a
   * courier does only once network staff have read their ID and licence and checked their record. Waits in the queue
   * staff already have (Joining the network) until decided; cleared then, or the moment they take a fleet’s place.
   */
  @ApiPropertyOptional({ type: () => CourierAsk }) courierAsk?: CourierAsk;
  /** Why the last ask to ride for themselves was refused, in staff’s words. Shown to them; cleared when they ask again. */
  courierAskRefusal?: { reason: string; at: string; by?: string };
  /**
   * Round 39 — A LIGHT COURIER'S ID, SEEN (the user: "Ride at once, smaller cap"). A bicycle or motorcycle rider in no fleet
   * rides at once, under the custody cap's starting number until a photo of their ID has been seen by network staff;
   * then the cap grows as anybody's does. The photo they sent, and when it was seen and by whom.
   */
  idCheck?: { photoRef?: string; sentAt: string; seenAt?: string; seenBy?: string; photoDeletedAt?: string };
  /** Why the last photo of their ID was not accepted, in staff's words. Shown to them; cleared when they send another. */
  idCheckRefusal?: { reason: string; at: string; by?: string };
  /**
   * THE NATIONAL ID THEY REGISTERED WITH WENT TO SOMEBODY ELSE, by a decision of two members of staff
   * (id-dispute.service.ts). They finish what they carry and start nothing new until an ID of their own is on
   * record — which they put there themselves, from Settings. `reference` is theirs to quote to staff.
   */
  idHold?: { reference: string; at: string };
  /** 2026-12-06 — staff stopped this driver: see DriverStop. Cleared only by staff letting them drive again. */
  @ApiPropertyOptional({ type: () => DriverStop }) stoppedByStaff?: DriverStop;
  /**
   * Legal residence — and ONLY for an independent courier, who the network contracts with directly.
   * A fleet-attached driver has none, deliberately: the network pays their fleet, not them, so asking
   * where they live would be collecting data for a payment we never make. We move parcels; we do not
   * do payroll or employment. Read through DriverService.settlingEntityIdOf(), which sends a fleet
   * driver's answer to their fleet.
   */
  jurisdiction?: string;
  /** The sister that contracts this courier directly. Absent for a fleet-attached driver. */
  entityId?: string;
  /**
   * WHERE THIS CARRIER IS (the user, 2026-10-28: "Drivers should give one if there is one. Otherwise a pin of their legal
   * station"): the carrier's address on its consignment notes (CMR Art. 6(1)(c)) — its business address, or else a pin of
   * the station it works from. Only for a driver riding for themselves, who IS the carrier: a fleet's driver has the
   * fleet's depot, and asking where a fleet driver lives would be data for a payment we never make.
   */
  @ApiPropertyOptional({ type: () => CarrierPlace }) carrierPlace?: CarrierPlace;
  /** Riding for themselves: their own insurance cover, sent and read by staff (2026-10-28). A fleet's driver has the fleet's. */
  @ApiPropertyOptional({ type: () => DriverCover }) cover?: DriverCover;
  vaultRef: string; // Golden Record PII (name, national ID, mobile) in the vault — never in the core
  /** 2026-11-13 — the mobile's fingerprint (never the number): whether this driver is on their country's test list. */
  phoneHash?: string;
  displayName: string; // non-PII shop-floor label (e.g. "Driver J.")
  badgeId?: string; // scannable handover badge — issued on activation
  registry: DriverRegistry; // light (bike/motorcycle) | heavy (everything else)
  licence: DriverLicence;
  /** 2026-11-10 — their passport, for a load across the Moyale border (border-manifest). */
  passport?: DriverPassport;
  /** A renewed licence sent for checking — see LicenceRenewal. Cleared when it is recorded or refused. */
  licenceRenewal?: LicenceRenewal;
  /** Why the last renewal they sent was not accepted. Shown to them; cleared when they send another. */
  licenceRenewalRefusal?: { reason: string; at: string; by?: string; /** 2026-12-07 — whose side refused it; the name is shown outside staff only when 'office'. */ byRole?: 'office' | 'staff' };
  kyc?: DriverKyc;
  /** Why the last vetting decision went against them, and when. Cleared on approval. Present on a DRAFT
   *  driver = "we looked and said no", which is a different state from "never sent anything". */
  kycRejection?: { reason: string; at: string; by?: string };
  criminalRecordClear: boolean;
  /**
   * 2026-12-16 — who checked their record after they were let in (the country turned it on later), and when: a member of staff (a
   * courier riding for themselves), or their fleet office (E12) — whose side is kept with the name, so a staff name never reaches the
   * driver or their office (driverShown).
   */
  recordCheckedBy?: { by?: string; at: string; byRole?: 'office' | 'staff' };
  /**
   * 2026-12-16 — their record check missing since the country turned it on (RecordDeclarationService): for a fleet's driver, when their
   * office was asked on its bell (`recordAskedAt`) and reminded once 14 days later (`recordRemindedAt`); for a courier riding for
   * themselves, since when it is on vetting staff's list. Gone once it is checked.
   */
  recordAskedAt?: string;
  recordRemindedAt?: string;
  /**
   * 2026-12-17 (round 5, V1) — a fleet's driver only: when their office was told on its bell that SeeBuyGet staff were told their check
   * is overdue (once per driver per escalation). Gone once it is checked.
   */
  recordEscalatedAt?: string;
  homeZone?: string;
  status: DriverStatus;
  /**
   * Do not interrupt this driver for work paying less than this, all in.
   *
   * It lives on the DRIVER, not on the coupling, unlike the snooze and the derived-leg switch beside it.
   * Those two are moods held for a shift — a puncture, a favour taken this morning — and it is right that
   * ending the shift ends them. A fee floor is not a mood: it is the driver's cost base, and fuel does not
   * get cheaper because yesterday finished. Asking for it again every morning would make it the thing it
   * replaced — a number typed into a search box that dies on the next reload.
   *
   * The price of standing is that it can starve somebody silently, which is exactly what the snooze warns
   * about. That is paid for by COUNTING what it suppresses and showing them (see DispatchService's floor
   * report): a setting you can watch working is a setting you can undo.
   *
   * Absent, or zero, means no floor. Bounded by MAX_NUDGE_MIN_EARN.
   */
  nudgeMinEarn?: number;
  /**
   * 2026-11-13 — WHO WORKS WITH THEM (unusual loads, U1: "a driver's profile says which of these they can bring"): the helpers
   * who come along on a job, 0 to 2. A load whose end leaves people to bring is offered only to a driver who brings them.
   * Absent: they work alone.
   */
  helpers?: number;
  /**
   * 2026-12-03 — "LOADS NEAR ME" AS THE DRIVER SET IT: how far it looks, and the least a load must pay to be shown. Kept on
   * the account, as their floor is: it lived on one phone, and a new phone — or the same phone after a sign-out — asked
   * for it again. Absent: 5 km, every load. Read back with their session.
   */
  near?: NearSetting;
  assignedVehicleId?: string; // convenience mirror of the active coupling
  createdAt: string;
  lastSeenAt: string;
  /** FP4 — DERIVED on read: the licence's state today; non-empty offRoad means no shift can start. */
  papers?: PaperStatusView[];
  offRoad?: string[];
}

export type AssignmentStatus = 'active' | 'ended';

/**
 * Where this driver is actually going — the leg they declared when they started the shift.
 *
 * A corridor is the network's line-haul plan; this is the driver's own answer, in their own places: a bus
 * runs a fixed route, a truck driver knows they are going to Addis and back. It is what makes "a load near
 * you" mean something — without it the network can only match on proximity, and pings a driver heading north
 * about a bag going south. Both ends are named AND pinned, because the places on these roads have names but
 * no addresses.
 */
export class DeclaredLeg {
  kind: 'leg';
  fromLabel: string;
  from: GeoPoint;
  toLabel: string;
  to: GeoPoint;
  declaredAt: string;
  /**
   * Who decided this road — the driver, or us.
   *
   * Taking a load IS a statement about where you are going: the pickup and the drop are both known the
   * moment a bag is claimed, and until now the network threw that away and went on matching a driver
   * against nothing. `derived` is that inference, and it is marked because the app must be able to say so
   * out loud and offer to switch it off. An inference presented as a declaration is a lie about who chose.
   *
   * Absent on every leg declared before this existed, which reads correctly: a driver said it.
   */
  source?: 'declared' | 'derived';
  /**
   * 2026-12-22 — WHEN THE DRIVER REACHED ITS END (the owner, driving: "when I reached the destination of my route, the app didn't give
   * any response"): set by the server the first time a position reported on the shift is within LEG_ARRIVED_KM of `to`. The driver
   * app then asks what next (route done, the way back, end the shift); the fleet office reads "Arrived at …". Absent until then.
   */
  arrivedAt?: string;
}

/**
 * The other shape a working day has: a PATCH, not a road.
 *
 * A bike or a bajaj does not run a corridor — it works a market district and comes back. Made to declare a
 * leg, such a rider would name the same place twice, and the detour maths would count the trip out AND back,
 * so a load two streets away would read as further off than it is. Declaring nothing is no better: it drops
 * them back to being pinged about everything within reach, including loads a bus should take.
 *
 * The patch travels WITH them: it is a radius around wherever they are now, not a circle pinned where they
 * declared it — which is what "near me" means to someone drifting across a city all day.
 */
/** How far "Loads near me" looks (1 to MAX_WORK_RADIUS_KM) and, where set, the least a load must pay to be shown. */
export class NearSetting {
  radiusKm: number;
  minEarn?: number;
}

export class DeclaredArea {
  kind: 'area';
  radiusKm: number;
  declaredAt: string;
}

/** How a driver has said they take work: along a road, or within a radius of themselves. */
export type DeclaredWork = DeclaredLeg | DeclaredArea;

/** 2026-11-13 — a trailer hitched to the vehicle of a shift (plan D2): a kept one, or one hired for the day. */
export interface HitchedTrailer extends TrailerSpec {
  /** The kept trailer; absent on a day's hire. */
  trailerId?: string;
  hired?: true;
  /** What it carries: its maximum less its own weight. */
  payloadKg: number;
  /** The country's top speed with a trailer (D4), where it has one. */
  maxKmh?: number;
  hitchedAt: string;
}

/** 2026-12-18 — one break within a shift (shift-breaks.ts): begun at `from`, planned to `until`, ended early by the driver at `endedAt`. */
export interface ShiftBreak {
  from: string;
  until: string;
  endedAt?: string;
  /**
   * 2026-12-23 — not a break but THE REST AFTER A WORKING DAY, taken while the shift stayed open (a load aboard overnight): a new working
   * day began at its end (shift-breaks.ts dayStartOf). `stood`: the vehicle stood still for all of it and nothing was done; `said`: the
   * driver said so, asked by their app.
   */
  rest?: 'stood' | 'said';
}

/**
 * 2026-12-18 — HOW A SHIFT ENDED, kept on it (the owner: "1 to 4 it is"; shift-export.ts says each in words): by the driver, by their
 * fleet office, by SeeBuyGet staff standing in, by staff stopping the driver, by SeeBuyGet as a paper of theirs ran out, by SeeBuyGet at
 * the last sign of work (a shift left running), or as the driver left their fleet (or it closed). Absent on a shift ended before this.
 */
export type ShiftEndedBy = 'driver' | 'office' | 'staff' | 'staffStop' | 'papers' | 'idle' | 'leftFleet';

/** 2026-12-18 — bags kept aboard as a shift ended (left-aboard.service.ts): why, and how many. Kept with the shift, deleted with it. */
export interface ShiftLeftAboard {
  why: LeftAboardWhy;
  bags: number;
}

/** The flexible coupling: which driver is operating which vehicle (and on which corridor) right now. */
/** 2026-12-26 — what a reading says beside the place (fleet-live.service.ts): how fast, which way, how sure, and when it was taken. */
export interface FixSaid {
  speedKmh?: number;
  /** Degrees from north, the way the vehicle is going; absent standing still. */
  heading?: number;
  accuracyM?: number;
  /** When the reading was taken, where that is not now. */
  at?: string;
}

/** 2026-12-26 — a place its vehicle's own GPS tracker gave (POST sbg/api/fleet/telematics/pings), beside what the driver's phone gives. */
export interface TrackerFix extends FixSaid {
  location: GeoPoint;
  at: string;
}

/**
 * 2026-12-26 — THE DRIVER APP ON THE PHONE, as it last said: in front (`open`), put away or another app over it (`away` — a web app
 * gets no position then), or refused the phone's location (`no_location`).
 */
export const DRIVER_APP_STATES = ['open', 'away', 'no_location'] as const;
export type DriverAppState = (typeof DRIVER_APP_STATES)[number];

export class Assignment {
  assignmentId: string;
  driverDid: string;
  vehicleId: string;
  /**
   * 2026-12-18 — the fleet the driver drove for on this shift, as it started (their fleet then): whose download it is in. Absent for a
   * courier for themselves, and on shifts started before this (read from the vehicle's owner then: a fleet's vehicle is for its drivers).
   */
  fleetDid?: string;
  /** 2026-12-18 — how it ended (ShiftEndedBy). */
  endedBy?: ShiftEndedBy;
  /** 2026-12-18 — bags kept aboard as it ended: why, and how many. */
  leftAboard?: ShiftLeftAboard;
  corridorId?: string; // optional line-haul corridor this coupling serves
  /** How this driver takes work today: a road, or a radius around themselves. Absent until they say — and
   *  then matching falls back to plain proximity, as it did before anyone could declare anything. */
  work?: DeclaredWork;
  /**
   * 2026-12-22 — the end of the last road the driver said was done on this shift (FleetService.legDone): where and when they got
   * there. The fleet office reads "Arrived at …" while no new road is said. Absent until a road is done.
   */
  lastArrival?: { label: string; at: string };
  /**
   * New offers are SNOOZED until this instant (absent = taking work).
   *
   * A rider needs this far more than a line-haul driver does: lunch, a fare of their own, a puncture, the
   * last hour of a long day. It stops NEW work only — everything already claimed is still theirs to carry,
   * hand over and deliver, because snoozing offers is not going off shift. It lives on the coupling, so
   * ending the shift ends it: nobody discovers tomorrow morning that they are still snoozed.
   */
  snoozedUntil?: string;
  /**
   * 2026-12-18 — THE BREAKS TAKEN ON THIS SHIFT (the owner: "build 1 to 5"; shift-breaks.ts), oldest first: when each began, its planned
   * end, and — ended early by the driver — when it really ended. A break is free time: nothing new is offered and nothing rings while
   * it runs (`snoozedUntil` is its planned end), what is aboard stays with the driver. Read by the driver and their fleet office,
   * never by a sender or a receiver. Ends with the shift, as the snooze does.
   */
  breaks?: ShiftBreak[];
  /**
   * 2026-12-23 — A SILENCE AS LONG AS A REST that nothing seen proves was one (the phone was put away here and heard again elsewhere, or
   * gives no position): the driver is asked whether they rested then (FleetService.askRest / answerRest). Gone once answered.
   */
  restAsk?: { from: string; to: string };
  /** 2026-12-23 — when they last answered that question: their app in their hand, so at work, whichever the answer. */
  restAnsweredAt?: string;
  /**
   * 2026-12-18 — ENDED FOR THE DRIVER, past its limit with nothing aboard and no sign of work for FORGOTTEN_SHIFT_IDLE_MIN (shift-breaks.ts):
   * when SeeBuyGet ended it. `endedAt` is the last sign of work, which the rest owed is counted from.
   */
  endedIdle?: string;
  /**
   * The driver has switched OFF the road we worked out from the load they took.
   *
   * One decision, honoured for the rest of the shift. Without it, turning it off would clear a road that
   * the very next claim puts straight back — which is not a switch, it is an argument. Like the snooze
   * beside it, it lives on the coupling, so ending the shift ends it.
   */
  derivedLegOff?: boolean;
  status: AssignmentStatus;
  startedAt: string;
  endedAt?: string;
  /** Round 24 — when SeeBuyGet heard the shift had ended, where later than `endedAt`: ended with no signal, dated by the phone. */
  endReceivedAt?: string;
  location?: GeoPoint; // last reported GPS position (live fleet map)
  /** 2026-11-13 — a trailer hitched for this shift (plan D2): ends with the shift, as the snooze does. */
  trailer?: HitchedTrailer;
  lastLocatedAt?: string;
  /** 2026-12-26 — what that reading said beside the place. Replaced with each one, gone when the shift ends. */
  lastFix?: Omit<FixSaid, 'at'>;
  /** 2026-12-26 — the vehicle's own GPS tracker, its newest place: the fleet's map reads it, and nothing that counts the driver's hours. */
  tracker?: TrackerFix;
  /** 2026-12-26 — what the Driver app last said of itself, and when: why a vehicle is quiet, on the office's map. */
  app?: { state: DriverAppState; at: string };
  /** 2026-12-26 — the link to this trip on Google Maps, handed to the office by the driver ("Share trip progress"). Ends with the shift. */
  tripLink?: { url: string; at: string };
}

/** What the handover/bag-load flow needs once a badge is scanned. */
export class ResolvedBadge {
  driverDid: string;
  badgeId: string;
  vehicle: Vehicle;
  corridorId?: string;
  vehicleType: 'bus' | 'truck';
  capacityKg: number;
  maxParcelKg: number;
  allowsFragile: boolean;
}
