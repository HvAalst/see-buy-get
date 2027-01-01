import type { PlannedOn } from './fleet-plan.types';
import { workDayOfLoad } from './work-days';
import { DEFAULT_DAY_START } from './fleet-plan.types';
import { FleetManagerService } from './fleet-manager.service';
import { isKnownCurrency } from '../../foundation/countries/catalogue';
import { clockAt, minutesOf, minutesOnClock, momentAt, utcDay, zonesOfCountry } from './fleet-clock';
import { hubClockChoices, hubClockOf } from './hub-clock';
import { windowOf, windowWords, type DayWindow } from './delivery-window';
import type { ContractRef } from './carriage-contract.types';
import type { ClientRef } from './business-client.types';
import { PresenceService } from '../../foundation/presence/presence.service';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { NotificationService } from './notification.service';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { PersonService } from './person.service';
import { isFor, readerOf, waitsAt, type Addressed, type Reader } from './addressed-to';
import { TransitAuthorityService, transitRefusal } from './transit-authority.service';
import { BorderRuleService } from './border-rules.service';
import type { BorderRouteService } from './border-route.service';
import type { RoadRouteRef } from './border-routes.types';
import { ROAD_ROUTES } from './road-routes.token';
import { unionBetween } from '../../foundation/countries/customs-union';
import type { BorderAdvice, BorderRefusal } from './border-rules.types';
import { mobilisationForCarrier, type HandBack, type Mobilisation } from './mobilisation';
import { GlosError } from '../../foundation/http/glos-error';
import { incotermEntry, riskBearerOf } from '../../foundation/incoterms/catalogue';
import { randomBytes } from 'crypto';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap, allOrNothing, reachesIntoArchive } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { MdpService } from './mdp.service';
import { ToteService } from './tote.service';
import { GeoPoint, Tote, ToteHaul } from './pudo.types';
import { haversineKm } from './geo';
import { type HandoverPositionDto, positionAnchor, positionAtAct } from './handover-position';
import { DriverService, idUnseen } from './driver.service';
import { FleetService, type PassTypedAt } from './fleet.service';
import { CargoService } from './cargo.service';
import { CargoNature, Equipment, VehicleCapability } from './cargo.types';
import type { UnionPassage } from './country';
import { VendorService } from './vendor.service';
import { RouteConstraintService } from './route-constraint.service';
import { RatingService, type DriverIssue } from './rating.service';
import { appUrl } from '../../foundation/mail/mail.templates';
import { WalletGateService } from './wallet-gate.service';
import { clampMultiplier, computeFreightPrice, computeToteHaul, distanceSplit, earningsPerKm, freightMultiplier, shipperCharge, type PriceBreakdown } from './pricing';
import { canonicalBody, bodyOf, excludedByShipper } from './freight-body';
import { blockerOf, blockersFor, takeable } from './freight-board';
import { nearestPlace } from './geo-gazetteer';
import { isPackaging, selfLoading, type Packaging } from './packaging';
import { packingView, withPacking, type Marking, type PackageLine } from './packing';
import { ownPackingListOf } from './own-packing-list';
import { canScan, labelCodesOf, notThere, numbersSaid, readScanned } from './package-scan';
import { ShipperCodesService } from './shipper-codes.service';
import { buildSeries, carriersOn } from './market-series';
import { TruckSubtype } from './fleet.config';
import { COLD_CHAIN_BAND, coldClash, coldClashSaid, freightBand, isTempBreach, loadSafetyItems, missingKeys, requiredLoadKeys, requiredUnloadKeys, unloadSafetyItems, type TempBand } from './heavy-cargo';
import { MediaService } from './media.service';
import { MarketPulseStore } from './market-pulse.store';
import { DEFAULT_MAX_MULTIPLIER, DEFAULT_MIN_MULTIPLIER, toteCapacityOf, VEHICLE_SPEC } from './fleet.config';
import { bagPlacesOf } from './hub-level';
import { Router, ROUTER } from './router';
import { groupOf, laneDrive, lanesOf, tripKmh, type LaneDrive, type LaneTrip } from './lane-times';
import { handedAt, whenSeen } from './observed-at';
import { BAG_CLAIM_NOSHOW_H, coverFor, DEFAULT_PACKAGING, MARKET_SUPPLY_STALE_MIN, DEFAULT_PRICE_PER_KM, DOOR_GUIDE_DEADHEAD_KM, PAID_DIRECT_ASK_H, UNPAID_SHOWN_AFTER_D, DEFAULT_WORK_RADIUS_KM, DISPATCH_MAX_DETOUR_KM, DISPATCH_MAX_PICKUP_MIN, FREIGHT_NOSHOW_GRACE_H, MARKET_MIN_DEMAND, MAX_WORK_RADIUS_KM, NETWORK_JURISDICTION, NUDGE_RADIUS_KM, OFFER_TTL_MIN, PLATFORM_FEE_PCT, taxOn, TOTE_MAX_WAIT_H, VEHICLE_SPEED_KMH } from './pudo.config';
import { FxService } from '../../foundation/money/fx.service';
import { carriageCurrencyOf, driverPayOf, inDriverMoney, inLoadMoney, jobCurrencyOf, lockedCurrencyOf, moneyToLock, ownMoneyOf, priceToLock, requireRate } from './load-money';
import { EntityService } from '../../foundation/entity/entity.service';
import { hashPhone } from '../../foundation/identity/phone';
import { Vehicle } from './fleet.types';
import { bringsOf, cannotDoSaid, cleanWork, extrasOf, marksOf, workViewOf } from './load-work';
import { HOLD_DECIDE_HOURS, HOLD_HELP_PATH, HOLD_HOURS, HOLD_OUTCOMES, HOLD_REMIND_HOURS, STEP_WORDS, readProtocol, type HeldPay, type HoldDecision, type HoldOutcome, type ProtocolReading } from './pay-hold.types';
import type { HoldQueueRow } from './pay-hold-queue.types';
import { at as atShown, countryName, day as dayShown, dayOfMoment, money as moneyShown, wholeLangOf, noticeOf, number as numberShown, said, sayEnglish, type Said, type SayValue } from './notice-words/say';
import { inEnglish, refused, whyOf, type SayWhy } from './notice-words/refuse';
import { codeSaid } from './notice-words/codes';
import { declarationRefusalSaid } from './security-declaration.service';
import type { NoticeKey } from './notice-words/catalog';
import type { NowWithView } from './now-with.types';
import { BorderManifestService, type ManifestCarrier, type ManifestFacts } from './border-manifest.service';
import { VehicleService } from './vehicle.service';
import { RECEIVING_EXCEPTIONS, REFUSAL_CHOICES, REFUSAL_DECIDE_H, REFUSAL_REMIND_H, type FreightLink, type PrepaidShipper, type ReceivingException, type ReceivingExceptionKind, type RefusalChoice } from './dispatch.types';
import { exceptionViewsOf } from './receiving';
import { BoardRow, Claimable, ClaimableKind, DeskNumber, DeliveryTiming, DoorAtStop, FleetOrderRow, Freight, FreightAirTerminal, FreightCommitMode, FreightProposal, FreightShipmentView, FreightStatus, LeftOutOfPlan, MarketRow, MarketSeries, Offer, OutsideWindow, PlannedAbout, PostedFreightRow, RoutePlan, RunningLate, shipperWhy, DeliveryFailure, FreightClaimKind, FreightClaimDecision, FreightClaimQueueRow, DELIVERY_FAILURES, FREIGHT_CLAIM_KINDS, FREIGHT_CLAIM_DECISIONS , FreightReload, ColdChainBreachView, InboundReceiver } from './dispatch.types';
import { paginate, textMatch, toCsv, withinDates, type Page } from './query';
import { carrierReadsInvoice, CommercialInvoiceService, crossesBorder } from './commercial-invoice.service';
import { inspectionAsked, INSPECTION_POINTS, requireInspection, type CarryingBody, type InspectionInput } from './seven-point';
import { ParcelService } from './parcel.service';
import { LoadPassageService, viewOf as passageView } from './load-passage.service';
import type { LoadArrival, LoadCrossing, LoadPassageView, PassageKind, PassageRecorded } from './load-passage.types';
import { LoadSealService } from './load-seal.service';
import { ContactCardService } from './contact-card.service';
import { HubContactService } from './hub-contact.service';
import { SiteService } from './site.service';
import { DOOR_DAYS_AHEAD, doorAtAttempt, doorClosedDaysFrom, doorKeeps, doorOpenNow, doorShutOn, doorWindowOn, earliestToday, type DoorKept } from './receiving-door';
import { SecurityDeclarationService } from './security-declaration.service';
import { BagClosureService } from './bag-closure.service';
import type { HeldByAuthority } from './load-detention.types';
import { forStaff, lateView, overdueAt, overdueSteps, untilOf, type LoadLate, type Overdue, type StillComing, type StillComingSaid } from './load-overdue';
import { PUT_OFF_DAYS, raisesOf, untakenClock, untakenStep, type OfferAgainDto, type OfferedAgain, type UntakenLoad } from './load-untaken';
import { loadPhotosOf } from './load-photos';
import { chatWithCarrierOpen } from './conversation.types';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import type { LoadSeal, LoadSealView, SealBreakCause, SealsAtDelivery } from './load-seal.types';
import { FINDING_WORDS, whereSaid, type TamperStage, type UnitHold } from './tamper.types';
import { buildOfferResponse, type OfferResponse } from './offer-response';
import { railRefusal, railRefusalSaid, type FreightRailGate } from './rail-leg.types';
import { releaseRefusal, releaseRefusalSaid, type FreightReleaseGate } from './air-release.types';
import { animalVehicleRefusal, animalVehicleRefusalSaid, type FreightLiveAnimals } from './live-animals.types';
import { palletVehicleRefusal, palletVehicleRefusalSaid, truckFlightOf, truckFlightWords, volumeRefusal, volumeRefusalSaid } from './air-terminal.types';
import { loadRuleMarks } from './load-rule-marks';
import { handOf, type FloorHand } from './hub-floor-shown';
import { postedRowShown, type LoadReader } from './load-shown';
import { expiresAtOf, fiscalCardOf, fiscalCodesDue, fiscalCodesFor, fiscalComplianceOf, fiscalIndemnityFor, fiscalKey, fiscalNoteLines, fiscalPickupRefusalSaid, fiscalWordPending, type FiscalCode, type FiscalCodesInput, type FiscalIndemnity } from './fiscal-codes';

/**
 * FB0c — how a load may be taken, defaulted ON READ.
 *
 * Every freight registered before FB0c has no commitMode, and there is exactly one safe reading of that:
 * 'instant', which is how those loads have always behaved. Defaulting the other way would freeze the whole
 * existing marketplace behind a negotiation nobody was asked to have.
 */
export function commitModeOf(f: { commitMode?: FreightCommitMode }): FreightCommitMode {
  return f.commitMode === 'negotiate' ? 'negotiate' : 'instant';
}

/** Distances the board shows are read by a person, not settled against — one decimal is the honest precision
 *  for a road estimate, and it keeps deadhead + loaded === total instead of drifting by a rounding crumb. */
/** A vehicle's kind said in the reader's language (as classSaid of the dispatcher does; this file does not read the dispatcher). */
function vehicleKindSaid(c: string): SayValue {
  return ['bike', 'motorcycle', 'tuktuk', 'car', 'van', 'bus', 'truck'].includes(c) ? said(`vehicle.class.${c}` as NoticeKey) : c;
}

/** What a package count is called, said in the reader's language: "short", "damaged"… as the word it was. */
function exceptionKindSaid(kind: string): SayValue {
  return ['refused', 'over', 'short', 'damaged', 'wrong'].includes(kind) ? said(`refuse.dispatch.exceptionKind.${kind}` as NoticeKey) : kind;
}

/** What a tamper finding is, said in the reader's language: its phrase where it is one of ours, else its English words. */
function findingSaid(finding: keyof typeof FINDING_WORDS): SayValue {
  return FINDING_WORDS[finding] ? said(`refuse.dispatch.finding.${finding}` as NoticeKey) : String(finding);
}

function round1(km: number): number {
  return Number.isFinite(km) ? Math.round(km * 10) / 10 : 0;
}

/**
 * FB3b — the rate card the PUBLIC market is priced on.
 *
 * Every price a driver sees is computed against their own vehicle's baseFee, per-km rate and multiplier
 * corridor. A caller with no account has no such card, and the choice is between showing no money at all
 * and showing the rates of the company of the load's country. Those win, but only because they are LABELLED:
 * the response carries `basis: 'indicative-country-rates'`, and the page says it in words.
 *
 * Deliberately not a per-body rate table. The system holds no evidence that a flatbed's cost per kilometre
 * differs from a box body's, and inventing one would put a fabricated number under a page whose entire
 * purpose is to be the honest source somebody invests against.
 */
const REFERENCE_PROFILE = {
  min: DEFAULT_MIN_MULTIPLIER,
  max: DEFAULT_MAX_MULTIPLIER,
};
// The MONEY in it is no longer the network's: one set of figures for every country was in no country's money. A load
// is priced at the rates of the company of the country it is picked up in — its list's freightPerKm and
// freightBaseFee, in its money (the user, 2026-10-25: "each countries rate") — and where no company of ours is,
// there is no money a figure could be in, so there is none. The corridor around the rate is not money, and stays.

/** Round a pin to ~0.05° (≈5 km) — enough to map the market, not enough to meet a load at its gate. */
function coarsePoint(p: GeoPoint): GeoPoint {
  const snap = (n: number) => Math.round(n / 0.05) * 0.05;
  return { lat: Number(snap(p.lat).toFixed(3)), lng: Number(snap(p.lng).toFixed(3)) };
}

/* --------------------- driver jobs + earnings register (R5) — a driver's freight hauls -------------- */

/** A driver's "jobs" are the dedicated-freight hauls they CLAIMED (Freight.claimedBy === driverDid); each
 *  carries the driver's agreed earning (lockedPrice, locked at claim) and whether it has been paid out.
 *  Totes are excluded — they are unpriced to the driver (they settle on the parcel model). */
/** FP3b — how long after delivery a sender may still claim (the CMR's seven days for non-apparent damage). */
export const FREIGHT_CLAIM_WINDOW_DAYS = 7;
/** FP6 — how long after delivery the shipper may still rate the carrier. Longer than the claim window: a verdict is not a dispute. */
export const FREIGHT_RATING_WINDOW_DAYS = 30;

/** FP7 — the box-13 record from what the sender typed: nothing, when every field is blank. */
function instructionsOf(input: { text?: string; contactName?: string; contactPhone?: string; deliveryWindow?: string }, by: string | undefined, now: number): { instructions: Freight['instructions'] } | undefined {
  const text = input.text?.trim();
  const contactName = input.contactName?.trim();
  const contactPhone = input.contactPhone?.trim();
  const deliveryWindow = input.deliveryWindow?.trim();
  if (!text && !contactName && !contactPhone && !deliveryWindow) return undefined;
  return { instructions: { ...(text ? { text } : {}), ...(contactName ? { contactName } : {}), ...(contactPhone ? { contactPhone } : {}), ...(deliveryWindow ? { deliveryWindow } : {}), at: new Date(now).toISOString(), ...(by ? { by } : {}) } };
}

/** FP7 — the instructions as read: the box, plus every subsequent instruction with its time. Nothing when there are none. */
/** Dangerous goods as the sender declared them, written the one way: "UN1263", the class and group as given. */
function dangerousOf(d: { unNumber: string; properShippingName: string; hazardClass: string; packingGroup?: string }): { unNumber: string; properShippingName: string; hazardClass: string; packingGroup?: string } {
  const digits = /(\d{4})/.exec(d.unNumber)?.[1];
  if (!digits) throw refused('VALIDATION_FAILED', said('refuse.dispatch.aUnNumberIsUn'), { field: 'dangerousGoods.unNumber' });
  const name = d.properShippingName?.trim();
  const klass = d.hazardClass?.trim();
  if (!name) throw refused('FIELD_REQUIRED', said('refuse.dispatch.giveTheDangerousGoodsProper'), { field: 'dangerousGoods.properShippingName' });
  if (!klass) throw refused('FIELD_REQUIRED', said('refuse.dispatch.giveTheDangerousGoodsClass'), { field: 'dangerousGoods.hazardClass' });
  return { unNumber: `UN${digits}`, properShippingName: name.slice(0, 200), hazardClass: klass.slice(0, 8), ...(d.packingGroup ? { packingGroup: d.packingGroup } : {}) };
}

function instructionsViewOf(f: Freight): { text?: string; contactName?: string; contactPhone?: string; deliveryWindow?: string; at?: string; amendments?: Array<{ text: string; at: string }> } | undefined {
  if (!f.instructions && !f.instructionAmendments?.length) return undefined;
  const i = f.instructions;
  return {
    ...(i?.text ? { text: i.text } : {}),
    ...(i?.contactName ? { contactName: i.contactName } : {}),
    ...(i?.contactPhone ? { contactPhone: i.contactPhone } : {}),
    ...(i?.deliveryWindow ? { deliveryWindow: i.deliveryWindow } : {}),
    ...(i?.at ? { at: i.at } : {}),
    ...(f.instructionAmendments?.length ? { amendments: f.instructionAmendments.map((a) => ({ text: a.text, at: a.at })) } : {}),
  };
}

/** FP6 — the public tracking link for a key: the Send app's track page, which now answers loads as well as parcels. */
function trackingUrlOf(trackingKey: string): string {
  return `${appUrl('send')}?track=${encodeURIComponent(trackingKey)}`;
}

export interface DriverJobsQuery {
  q?: string; // job code / description / destination / tracking / order ref
  status?: FreightStatus;
  paid?: 'paid' | 'unpaid'; // the driver payout for this job
  from?: string; // ISO or YYYY-MM-DD (inclusive)
  to?: string;
  sort?: 'newest' | 'oldest' | 'earn_desc' | 'earn_asc';
  limit?: number | string;
  offset?: number | string;
}

export interface DriverJobRow {
  freightId: string;
  code: string;
  description: string;
  destLabel: string;
  status: FreightStatus;
  cargoClass: string;
  weightKg: number;
  earning?: number; // lockedPrice — the driver's agreed pay for the haul
  /** The money `earning` is in, frozen at the claim. Absent on a haul locked before it was kept. */
  currency?: string;
  paid: boolean; // driverPaid
  /** B2 — the shipper pays the carrier for this one directly; nothing is owed by us, now or later. */
  direct?: boolean;
  /** …and the driver, or their fleet's office, said it was paid, at this time (2026-10-27). */
  paidDirectAt?: string;
  /** …or, delivered, said it was NOT paid yet, at this time (absent once said paid). */
  notPaidDirectAt?: string;
  /** …and the shipper's answer that it paid: its reference, and when (absent once said paid). */
  shipperAnswer?: { at: string; reference: string };
  /** FP8 — what an upheld claim took back from that pay. */
  clawback?: number;
  claimedAt?: string;
  deliveredAt?: string;
  createdAt: string;
}

/** The date a job is filed under in the register — when the driver CLAIMED it (falls back to creation). */
function jobDate(f: Freight): string {
  return f.claimedAt ?? f.createdAt;
}

export function driverJobRowOf(f: Freight): DriverJobRow {
  return { freightId: f.freightId, code: f.code, description: f.description, destLabel: f.destLabel, status: f.status, cargoClass: f.cargoClass, weightKg: f.weightKg, earning: f.status === 'cancelled' ? undefined : driverPayOf(f), ...(jobCurrencyOf(f) ? { currency: jobCurrencyOf(f) } : {}), paid: Boolean(f.driverPaid), ...(f.settlement === 'between_parties' ? { direct: true } : {}), ...(f.paidDirect ? { paidDirectAt: f.paidDirect.at } : {}), ...(f.notPaidDirect && !f.paidDirect ? { notPaidDirectAt: f.notPaidDirect.at } : {}), ...(f.paidDirectAnswer && !f.paidDirect ? { shipperAnswer: { at: f.paidDirectAnswer.at, reference: f.paidDirectAnswer.reference } } : {}), ...(f.clawback ? { clawback: f.clawback.amount } : {}), claimedAt: f.claimedAt, deliveredAt: f.deliveredAt, createdAt: f.createdAt };
}

export interface DriverJobsSummary {
  earned: number; // sum of the agreed earning over the set
  paid: number; // of that, what has been paid out
  unpaid: number; // earned - paid - direct (still owed by us)
  /** B2 — earned on hauls the shipper pays the carrier for directly: earned, and never owed by us. */
  direct: number;
  delivered: number; // jobs completed
  count: number;
  /** 2026-12-23 — the one money every job in it is in (load-money.ts jobCurrencyOf); absent where they differ or it is not said. */
  currency?: string;
}

export function driverJobsSummaryOf(rows: Freight[]): DriverJobsSummary {
  let earned = 0;
  let paid = 0;
  let direct = 0;
  let delivered = 0;
  for (const f of rows) {
    const e = f.status === 'cancelled' ? 0 : (driverPayOf(f) ?? 0) - (f.clawback?.amount ?? 0); // FP3 — a withdrawn load pays nothing; FP8 — an upheld claim takes back
    earned += e;
    if (f.driverPaid) paid += e;
    else if (f.settlement === 'between_parties') direct += e;
    if (f.status === 'delivered') delivered += 1;
  }
  earned = Math.round(earned * 100) / 100;
  paid = Math.round(paid * 100) / 100;
  direct = Math.round(direct * 100) / 100;
  const monies = new Set(rows.map((f) => jobCurrencyOf(f)));
  const [money] = monies;
  return { earned, paid, unpaid: Math.round((earned - paid - direct) * 100) / 100, direct, delivered, count: rows.length, ...(monies.size === 1 && money ? { currency: money } : {}) };
}

function driverJobSort(sort?: DriverJobsQuery['sort']): (a: Freight, b: Freight) => number {
  switch (sort) {
    case 'oldest':
      return (a, b) => jobDate(a).localeCompare(jobDate(b));
    case 'earn_desc':
      return (a, b) => (driverPayOf(b) ?? 0) - (driverPayOf(a) ?? 0);
    case 'earn_asc':
      return (a, b) => (driverPayOf(a) ?? 0) - (driverPayOf(b) ?? 0);
    default:
      return (a, b) => jobDate(b).localeCompare(jobDate(a)); // newest first
  }
}

/** Filter + search + sort a driver's freight jobs (PURE — restricts to THIS driver's claimed hauls). */
export function filterDriverJobs(rows: Freight[], driverDid: string, q: DriverJobsQuery): Freight[] {
  return filterJobsFor(rows, (f) => f.claimedBy === driverDid, q);
}

/* ---------------------------------------------------- FP1 — the FLEET's register: every driver's hauls ---- */

export interface FleetJobsQuery extends DriverJobsQuery {
  /** One of the fleet's drivers, or every one. */
  driver?: string;
}

export interface FleetJobRow extends DriverJobRow {
  driverDid: string;
  driverName: string;
}

export interface FleetEarningsSummary extends DriverJobsSummary {
  /** Who earned what, most first — the question a manager asks on payday. */
  byDriver: Array<{ driverDid: string; driverName: string; earned: number; delivered: number; count: number }>;
  /** Filed by the month the job was claimed, newest first. */
  byMonth: Array<{ month: string; earned: number; delivered: number; count: number }>;
}

/**
 * The fleet's own register over its drivers' hauls. A fleet is paid as ONE supplier for all of them, so the
 * register is one list with the driver as a column — and the summary cuts it by driver and by month, which are
 * the two ways a fleet owner reads it: who earned it, and what the month came to.
 */
/** `isTheFleets` answers whether a haul was taken for the fleet — see DispatchService.carrierOf. */
export function filterFleetJobs(rows: Freight[], isTheFleets: (f: Freight) => boolean, q: FleetJobsQuery): Freight[] {
  return filterJobsFor(rows, (f) => Boolean(f.claimedBy) && isTheFleets(f) && (!q.driver || f.claimedBy === q.driver), q);
}

export function fleetJobRowOf(f: Freight, nameOf: (did: string) => string): FleetJobRow {
  return { ...driverJobRowOf(f), driverDid: f.claimedBy ?? '', driverName: nameOf(f.claimedBy ?? '') };
}

export function fleetEarningsSummaryOf(rows: Freight[], nameOf: (did: string) => string): FleetEarningsSummary {
  const base = driverJobsSummaryOf(rows);
  const drivers = new Map<string, { driverDid: string; driverName: string; earned: number; delivered: number; count: number }>();
  const months = new Map<string, { month: string; earned: number; delivered: number; count: number }>();
  for (const f of rows) {
    const did = f.claimedBy ?? '';
    const d = drivers.get(did) ?? { driverDid: did, driverName: nameOf(did), earned: 0, delivered: 0, count: 0 };
    const month = jobDate(f).slice(0, 7);
    const m = months.get(month) ?? { month, earned: 0, delivered: 0, count: 0 };
    const e = f.status === 'cancelled' ? 0 : (driverPayOf(f) ?? 0) - (f.clawback?.amount ?? 0); // FP3 — a withdrawn load pays nothing; FP8 — an upheld claim takes back
    d.earned += e;
    m.earned += e;
    d.count += 1;
    m.count += 1;
    if (f.status === 'delivered') {
      d.delivered += 1;
      m.delivered += 1;
    }
    drivers.set(did, d);
    months.set(month, m);
  }
  const r2 = (n: number) => Math.round(n * 100) / 100;
  return {
    ...base,
    byDriver: [...drivers.values()].map((d) => ({ ...d, earned: r2(d.earned) })).sort((a, b) => b.earned - a.earned),
    byMonth: [...months.values()].map((m) => ({ ...m, earned: r2(m.earned) })).sort((a, b) => b.month.localeCompare(a.month)),
  };
}

/** Where a load in motion goes next: collected there, or delivered there. A place, never the road to it. */
export interface NextStop {
  what: 'pickup' | 'drop';
  label: string;
  location: { lat: number; lng: number };
}

/**
 * 2026-12-22 — WHO A LOAD IS FOR, BY THE NAME ITS SENDER GAVE: on the note (box 2), on each package's label, and on the driver's own
 * card once the load is theirs. Never for a store's order: its buyer stays "the buyer of order …", as before.
 */
export function namedReceiverOf(f: Pick<Freight, 'consignee' | 'receiverName' | 'externalOrderId'>): string | undefined {
  return f.consignee?.name ?? (f.externalOrderId ? undefined : f.receiverName);
}

/** 2026-12-24 — how a load's packages are told apart, as its sender said: our label, the receiver's name on each, or the sender's own labels. */
export function markingOf(f: Pick<Freight, 'labelled' | 'marked'>): Marking | undefined {
  return f.labelled ? 'labels' : f.marked?.how;
}

/** 2026-12-22 — whether a load's labels may still change: until its goods are taken over (FreightLabelled). */
export function labelsOpen(f: Pick<Freight, 'status'>): boolean {
  return f.status === 'scheduled' || f.status === 'available' || f.status === 'ordered' || f.status === 'claimed';
}

export { lockedCurrencyOf };

/** The register's "paid" column: by us, by the shipper (and when the carrier said it was), or not yet. */
function paidWord(f: Freight): string {
  if (f.driverPaid) return 'yes';
  if (f.settlement !== 'between_parties') return 'no';
  if (f.paidDirect) return `by the shipper, confirmed ${f.paidDirect.at.slice(0, 10)}`;
  if (!f.notPaidDirect) return 'by the shipper';
  const answer = f.paidDirectAnswer ? `; the shipper says it paid (${f.paidDirectAnswer.reference})` : '';
  return `by the shipper, NOT paid as of ${f.notPaidDirect.at.slice(0, 10)}${answer}`;
}

export function fleetJobsToCsv(rows: Freight[], nameOf: (did: string) => string): string {
  return toCsv(
    ['Driver', 'Job', 'Description', 'Destination', 'Status', 'Class', 'Weight kg', 'Earning', 'Currency', 'Booked', 'Claimed', 'Delivered'],
    rows.map((f) => [nameOf(f.claimedBy ?? ''), f.code, f.description, f.destLabel, f.status, f.cargoClass, f.weightKg, driverPayOf(f) ?? '', f.lockedPrice == null ? '' : lockedCurrencyOf(f), paidWord(f), f.claimedAt ?? '', f.deliveredAt ?? '']),
  );
}

/** The register's one filter, for whichever set of hauls a caller may see. */
function filterJobsFor(rows: Freight[], mine: (f: Freight) => boolean, q: DriverJobsQuery): Freight[] {
  let out = rows.filter(mine);
  if (q.status) out = out.filter((f) => f.status === q.status);
  if (q.paid) out = out.filter((f) => (q.paid === 'paid' ? f.driverPaid === true : !f.driverPaid && f.settlement !== 'between_parties'));
  if (q.from || q.to) out = out.filter((f) => withinDates(jobDate(f), q.from, q.to));
  if (q.q) out = out.filter((f) => textMatch([f.code, f.description, f.destLabel, f.trackingKey, f.externalOrderId], q.q));
  return [...out].sort(driverJobSort(q.sort));
}

export function driverJobsToCsv(rows: Freight[]): string {
  return toCsv(
    ['Job', 'Description', 'Destination', 'Status', 'Class', 'Weight kg', 'Earning', 'Currency', 'Paid', 'Claimed', 'Delivered'],
    rows.map((f) => [f.code, f.description, f.destLabel, f.status, f.cargoClass, f.weightKg, driverPayOf(f) ?? '', f.lockedPrice == null ? '' : lockedCurrencyOf(f), paidWord(f), f.claimedAt ?? '', f.deliveredAt ?? '']),
  );
}

/**
 * DispatchService — the opportunistic line-haul marketplace (Compendium Ch 19). PUDO agents (and
 * MDPs) bag parcels into totes bound for a destination; a full tote — or one that has waited the max
 * 24 h — is PUBLISHED for claim. A driver declares a route A→B and the platform suggests the loads
 * sitting on the way ("≈5 min from <place>, a shipment is ready — claim it?"), sized to the REMAINING
 * capacity of the driver's coupled vehicle (whose total load the fleet manager set). The driver
 * claims, ignores, or simply doesn't answer — in which case the offer auto-ignores when it lapses.
 */
/** Written on a freight claim that closed itself with the report. Never shown as somebody's reasoning: nobody reasoned. */
export const FREIGHT_REPORT_ONLY_NOTE = 'No company of the network decides a claim on this load or pays one. The consignment note, frozen with the claim on it, is the damage claim report.';

/** What the tamper protocol (tamper.service.ts) answers for a load's own acts. */
export interface TamperHooks {
  sealBroken(f: Freight, driverDid: string, seal: LoadSeal, now: number): void;
  reportedAt(freightId: string, stage: TamperStage): boolean;
  noteLines(freightId: string): string[];
}

/** What is anchored of a load changing hands, worked out from the load as kept: a field changed later no longer matches. */
/** 2026-11-10 — a border or hub step, as the manifest prints it. */
function passageWords(p: { kind: string; post?: string; hub?: string }): string {
  if (p.kind === 'at_border') return `At the border post${p.post ? `: ${p.post}` : ''}`;
  if (p.kind === 'cleared_border') return `Cleared the border${p.post ? ` at ${p.post}` : ''}`;
  if (p.kind === 'at_hub') return `At hub${p.hub ? ` ${p.hub}` : ''}`;
  return p.kind;
}

export function custodyAnchorOf(f: Freight, step: 'picked_up' | 'delivered'): Record<string, unknown> {
  // 2026-11-10 — the phone's position goes into the same anchor as the photo: the two are one record of one moment.
  const pos = positionAnchor(step === 'picked_up' ? f.loadSafety?.position : f.proofOfDelivery?.position);
  return step === 'picked_up'
    ? { f: f.freightId, st: step, at: f.pickedUpAt, by: f.loadSafety?.by, photo: f.loadSafety?.securementPhotoRef, ...(f.inspection ? { insp: f.inspection.points.map((p) => p.photoRef) } : {}), ...(pos !== undefined ? { pos } : {}) }
    : { f: f.freightId, st: step, at: f.deliveredAt, by: f.proofOfDelivery?.by, receiver: f.proofOfDelivery?.receiverName, photo: f.proofOfDelivery?.photoRef, ...(pos !== undefined ? { pos } : {}) };
}

/** A load held by an authority (load-detention.service.ts), as dispatch reads it. */
export interface DetentionHooks {
  current(freightId: string): HeldByAuthority | undefined;
}

/** Vehicles with nothing to lock or seal: secured air cargo never rides them (2026-10-29). */
const UNLOCKED_CLASSES: string[] = ['bike', 'motorcycle', 'tuktuk'];

/**
 * The range a load's readings are judged against: the shipper's own, else its cargo's (2–8 °C for cold-chain goods).
 * 2026-11-03 — said once, in heavy-cargo.ts, so the consignment note and the labels print the range the readings are held to.
 */
const bandOf: (f: Pick<Freight, 'natureCode' | 'tempRange'>) => { minC: number; maxC: number } | null = freightBand;

/**
 * 2026-11-29 — WHEN A LOAD IS DONE, for the archive (05_engineering/scaling_plan.md, step 3): delivered or withdrawn, and
 * nothing about it still open. Never one with a problem ever reported on it, a refusal, a hold, pay held or taken back,
 * a billing that failed, or a payment between the parties said not to have come — those stay where every reader has them.
 */
export function freightDoneAt(f: Freight): number | undefined {
  if (f.status !== 'delivered' && f.status !== 'cancelled') return undefined;
  if (f.claim || f.refusal || f.held || f.clawback) return undefined;
  if (f.heldPay && !f.heldPay.releasedAt && !f.heldPay.decision) return undefined;
  if (f.notPaidDirect && !f.paidDirect) return undefined;
  if (f.paidStatus === 'billing_failed') return undefined;
  const at = Date.parse(f.deliveredAt ?? f.cancelledAt ?? f.createdAt);
  return Number.isFinite(at) ? at : undefined;
}

@Injectable()
export class DispatchService {
  // Durable: a freight job is a real transport obligation (a diverted P4+ order is a paid commitment),
  // so — unlike the ephemeral offer bulletin — it must survive a restart.
  private readonly freights = new PersistentMap<string, Freight>('pudo-freights');
  // 2026-11-29 — a driver's loads by index (05_engineering/scaling_plan.md, step 1).
  private readonly freightsOfClaimer = this.freights.indexBy('claimedBy', (f) => f.claimedBy);
  // 2026-11-29 — the other ways a load is asked for, each kept beside the map — and what the archive files a load under.
  private readonly freightsOfPoster = this.freights.indexBy('poster', (f) => [f.postedByDid, f.shipperDid]);
  private readonly freightsOfCode = this.freights.indexBy('code', (f) => f.code);
  private readonly freightsOfTrackingKey = this.freights.indexBy('trackingKey', (f) => f.trackingKey);
  private readonly freightsOfBuyer = this.freights.indexBy('buyer', (f) => f.buyerPhoneHash);
  private readonly freightsOfRoot = this.freights.indexBy('root', (f) => f.partOf?.rootId);
  private readonly freightsOfOrderRef = this.freights.indexBy('orderRef', (f) => (f.contract && f.orderRef ? `${f.contract.contractId}:${f.orderRef.toLowerCase()}` : undefined));
  private readonly freightsOfVehicle = this.freights.indexBy('vehicle', (f) => vehicleNow(f)?.vehicleId);
  private readonly freightsOfCarriage = this.freights.indexBy('carriage', (f) => f.carriage?.vehicleId);
  /**
   * Every fleet a load was taken for, given back by, ordered from or handed on to. Who a driver drives for can change
   * without the load being written, so this one is read for the ARCHIVED loads only (carriedFor): what is not archived is
   * gone through as before.
   */
  private readonly freightsOfCarrier = this.freights.indexBy('carrier', (f) => [
    f.carrierDid ?? (f.claimedBy ? this.carrierDidOf(f.claimedBy) : undefined),
    ...(f.handBacks ?? []).map((h) => h.carrierDid ?? this.carrierDidOf(h.driverDid)),
    f.contract?.fleetDid,
    f.handOn?.partner?.fleetDid,
    f.handOn?.via?.fleetDid,
  ]);
  // 2026-12-27 — the loads delivered on a day (work-days.ts): what the count of each driver's work reads.
  private readonly freightsDeliveredOn = this.freights.indexBy('workDay', (f) => workDayOfLoad(f));
  /** 2026-11-29 — a load done for 60 days is archived: in the database, out of memory (freightDoneAt). */
  private readonly archiving = this.freights.archiveWhen(freightDoneAt);
  /** How many of each shipper's matched loads are said unpaid after a week — read at most once a minute (unpaidByShipper). */
  private unpaid?: { at: number; counts: Map<string, { unpaid: number; disputed: number }> };

  /**
   * Loads paid for first by a person, billed and given back through what they paid (registerPrepaid, 2026-10-27) — the door
   * (PersonDoorService) and, 2026-11-13, a load a person posted (PersonLoadPayService). Each answers for the loads it owns.
   */
  private readonly prepaids: PrepaidShipper[] = [];
  private get prepaid(): PrepaidShipper | undefined {
    if (!this.prepaids.length) return undefined;
    const ownerOf = (f: Freight) => this.prepaids.find((p) => p.owns(f));
    return {
      owns: (f) => Boolean(ownerOf(f)),
      bill: (f, bill) => ownerOf(f)?.bill(f, bill) ?? false,
      giveBack: (f, charged, why) => ownerOf(f)?.giveBack(f, charged, why),
      refundCarriage: (f, charged, why) => ownerOf(f)?.refundCarriage?.(f, charged, why),
      payerOf: (f) => ownerOf(f)?.payerOf?.(f),
      roadPaid: (f, payee, amount) => ownerOf(f)?.roadPaid?.(f, payee, amount),
      // 2026-11-26 — asked of an open load nobody has paid for yet: whichever answers.
      mollieFirst: (f, driverDid) => this.prepaids.map((p) => p.mollieFirst?.(f, driverDid)).find(Boolean),
    };
  }
  /**
   * WHICH ACCOUNT A DIVERTED ORDER'S BUYER IS — kept here, beside the loads, never on one: a load goes whole to every
   * driver who lists the board, and an account's id on it would follow one person across every number they ever gave a
   * store. Keyed by freight id.
   */
  private readonly buyerAccounts = new PersistentMap<string, string>('pudo-freight-buyer-accounts');
  private readonly offers = new Map<string, Offer>();
  // FB0c — durable like the freight it negotiates over, and for the same reason: a price a driver named is a
  // commercial position the shipper is weighing, not a bulletin entry that may quietly vanish on a restart.
  private readonly proposals = new PersistentMap<string, FreightProposal>('pudo-freight-proposals');
  /** Live "decline this one offer" capabilities (see mintDeclineToken). In-memory like the offers they answer. */
  private readonly declineTokens = new Map<string, { offerId: string; expiresAt: number }>();
  /** WHY it was quiet today, split by cause: their own floor, and their own rate. Same-day and in memory —
   *  a restart losing it is correct for a figure whose whole meaning is "since this morning". */
  private readonly quietToday = new Map<string, { day: string; belowFloor: number; overBudget: number }>();
  private freightSeq = 0;

  constructor(
    private readonly totes: ToteService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly fleet: FleetService,
    private readonly events: EventBus,
    private readonly cargo: CargoService,
    private readonly vendors: VendorService,
    private readonly gate: WalletGateService,
    private readonly market: MarketPulseStore,
    private readonly media: MediaService,
    private readonly ratings: RatingService,
    private readonly constraints: RouteConstraintService,
    // For the driver's own standing "do not wake me below this". Read HERE rather than passed in, because
    // the caller is a GPS fix and there is no request to carry it — which is exactly why this path had no
    // floor at all until now.
    private readonly drivers: DriverService,
    // For the selling sister's rate on a dedicated haul — the lane where a specialised vehicle is bought
    // and where profit-on-risk is actually earned.
    private readonly entities: EntityService,
    @Inject(ROUTER) private readonly router: Router,
    // CA6 — the rules of crossing a border. Optional so the many specs that build dispatch by hand keep working;
    // the app always provides it, and app.boot.spec is what would catch it missing.
    @Optional() private readonly borders?: BorderRuleService,
    // BL1 — who may move uncleared goods. Optional for the same reason as borders above: the specs that
    // build dispatch by hand keep working, and app.boot.spec is what catches it missing from the module.
    @Optional() private readonly transit?: TransitAuthorityService,
    // The fleets' own clocks: which day it is for a fleet, and what time a delivery was made on it. Optional for the
    // same reason as the two above; without it a fleet's day is the day in UTC, as it always was.
    @Optional() private readonly managers?: FleetManagerService,
    // The accounts, to know whose a buyer's number certainly is. Optional for the same reason; without it an order
    // belongs to no account and is found by its number alone, as it always was.
    @Optional() private readonly persons?: PersonService,
    // A load crossing a border is not taken over without the shipper's commercial invoice. Optional so the specs that
    // build this by hand keep compiling; without it nothing is asked of the papers, as before.
    @Optional() private readonly invoices?: CommercialInvoiceService,
    // Round 14 — a load at a border or a hub, said by its driver. Optional so the specs that build this by hand keep
    // compiling; without it nothing is said between pickup and delivery, as before.
    @Optional() private readonly passages?: LoadPassageService,
    // Round 15 — the seals on a load. Optional for the same reason; without it a load carries none, as before.
    @Optional() private readonly seals?: LoadSealService,
    // Round 37 — how a bag was closed, for the driver holding it. Optional for the same reason; without it a bag says nothing.
    @Optional() private readonly bagClosures?: BagClosureService,
    // The trail (the ISO 28000 check): a load taken over and delivered, anchored in the chain. Optional for the specs.
    @Optional() private readonly ledger?: LedgerService,
    // Round 38 — the custody cap: a load taken over by a new independent rider counts against it. Optional for the specs.
    @Optional() private readonly parcels?: ParcelService,
    // Round 39 — each country's desk number, from its company's own card. Optional for the specs; without it a load names none.
    @Optional() private readonly contacts?: ContactCardService,
    // Round 39 — the security declarations: no load is taken on without one in force. Optional for the specs.
    @Optional() private readonly declarations?: SecurityDeclarationService,
    // A hub at a bag's stop: whether it is open now and how to reach it (the user, 2026-10-26). Optional for the specs.
    @Optional() private readonly hubContacts?: HubContactService,
    // 2026-11-10 — between Kenya and Ethiopia, the border manifest at Moyale. Optional for the specs; without it nothing is asked.
    @Optional() private readonly manifests?: BorderManifestService,
    // The vehicle a load was taken over on, for its manifest. Optional for the specs.
    @Optional() private readonly vehicleBook?: VehicleService,
    // 2026-11-13 — test mode: a load posted where a country is being tested is marked a test. Optional for the specs.
    @Optional() private readonly presence?: PresenceService,
    // 2026-11-13 — a driver told the poster answered their price with one of its own (unusual loads, U4). Optional for the specs.
    @Optional() private readonly notifications?: NotificationService,
    // 2026-11-23 — the road routes between EU countries (step 3c): who alone carries a bag across one.
    // 2026-11-23 — the road routes, looked up when first needed and never at construction (see road-routes.token.ts).
    @Optional() private readonly moduleRef?: ModuleRef,
    // 2026-12-23 — the exchange rate between a load's money and its driver's. Optional for the specs; without it a load in another
    // money than its driver's is refused rather than read as theirs.
    @Optional() private readonly fx?: FxService,
    // 2026-12-24 — the shipper's own barcode on each package, for the driver's phone to know a label by. Optional for the specs.
    @Optional() private readonly shipperCodes?: ShipperCodesService,
    // 2026-12-25 — a business's receiving points: the hours a door receives goods. Optional for the specs; without it no door says any.
    @Optional() private readonly places?: SiteService,
  ) {
    // The manifest reads a load's carrier, seals and steps from here; it never reaches back into dispatch.
    this.manifests?.useFacts((freightId) => {
      const f = this.freights.get(freightId);
      return f ? { freight: f, facts: this.manifestFacts(f) } : undefined;
    });
    this.freightSeq = this.freights.size + this.freights.archivedSize; // continue the human FRT-NNN sequence after a restart — the archived loads counted too
    // An account moving off a number takes the orders addressed to that number with it.
    this.persons?.onNumberLeft((personDid, fromHash) => this.keepWith(personDid, fromHash));
    // The hub weighs a bag against what is aboard: the kilos left, when the driver has a vehicle to leave them on.
    this.mdps.registerRoom((did) => (this.fleet.vehicleForDriver(did) ? this.remainingCapacity(did) : undefined));
    // 2026-12-08 — a hub's "Coming in" names the driver carrying a bag by the name they go by (hub plan part 4).
    this.mdps.registerDriverNames((did) => {
      try {
        return this.drivers.get(did).displayName;
      } catch {
        return undefined;
      }
    });
    // …and a bag of chilled parcels against the cold loads aboard (2026-11-03): one body keeps one temperature.
    // 2026-11-23 — …and whether a bag on a road route may go in this driver's vehicle at all (step 3c).
    this.mdps.registerCold((did, bagCode) => this.roadRefusalSaid(did, { kind: 'tote', ref: bagCode }) ?? this.coldRefusalSaid(did, 'tote', bagCode));
    // …and a counter weighs its parcels against what is aboard the same way (2026-11-05), not against an empty vehicle.
    this.parcels?.registerRoom((did) => (this.fleet.vehicleForDriver(did) ? this.remainingCapacity(did) : undefined));
    // Round 38 — what a rider carries and has delivered, for the custody cap: each load counts as one.
    this.parcels?.registerRiderLoads((did) => {
      let carrying = 0;
      let delivered = 0;
      for (const f of this.freightsOfClaimer.of(did)) {
        if (f.claimedBy !== did) continue;
        if (f.status === 'in_transit') carrying += 1;
        if (f.status === 'delivered') delivered += 1;
      }
      delivered += this.freightsOfClaimer.archivedFold('delivered', did, (old) => old.filter((f) => f.status === 'delivered').length);
      return { carrying, delivered };
    });
  }

  /** An account is moving off a number: every order still addressed to that number and to no account is theirs. */
  keepWith(personDid: string, fromHash: string): number {
    let kept = 0;
    for (const f of this.freightsOfBuyer.all(fromHash)) {
      if (!waitsAt(this.buyerOf(f), fromHash)) continue;
      this.buyerAccounts.set(f.freightId, personDid);
      kept += 1;
    }
    return kept;
  }

  /** The number a diverted order's buyer gave, and the account that buyer is once one is certain. See addressed-to.ts. */
  buyerOf(f: Freight): Addressed {
    return { hash: f.buyerPhoneHash, owner: this.buyerAccounts.get(f.freightId) };
  }

  /** The day it is for a fleet, on its own clock — and in UTC for a fleet that has none, or where nobody can be asked. */
  fleetDay(fleetDid: string | undefined, now: number = Date.now()): string {
    return this.managers ? this.managers.todayOf(fleetDid, now) : utcDay(now);
  }

  // --- publishing ---

  /**
   * Promote filling totes that are full or have waited ≥ 24 h to 'available' (claimable).
   *
   * A SHOP bag is never promoted here. It is a physical bag on a counter, open until a human shuts it, and
   * publishing it behind the shopkeeper would advertise a bag a driver cannot take — and lock the shop out
   * of the completeness gate, which only accepts a bag that is still filling. So the sweep ASKS instead:
   * one nudge when it fills, one more when it has waited out the clock, and the parcels are never stranded
   * quietly because someone forgot to close a bag.
   */
  publishReady(now: number = Date.now()): string[] {
    const published: string[] = [];
    for (const t of this.totes.list({ status: 'filling' })) {
      const aged = t.filledAt ? now - new Date(t.filledAt).getTime() >= TOTE_MAX_WAIT_H * 3_600_000 : false;
      if (!t.parcels.length) continue;
      const full = this.totes.isFull(t);
      if (!full && !aged) continue;
      if (t.sealRequired) {
        this.promptSeal(t, aged ? 'max_wait' : 'full');
        continue;
      }
      this.totes.markAvailable(t.code);
      // 2026-11-02 — offered where the hub it goes to has room; held where it stands, its holder told, where none has.
      if (this.mdps.offerBag(t.code, full ? 'full' : 'max_wait', now)) published.push(t.code);
    }
    this.releaseNoShowBags(now);
    // …and the bags held for room are not asked here: this runs on every driver's read of the board, and the bags held go on
    // at the act on their hub's floor, or at the minute's sweep (HubCutOffSweeper; the owner's answer H1, 2026-12-09).
    return published;
  }

  /**
   * 2026-12-09 — A BAG CLAIMED AND NEVER COLLECTED GOES BACK ON THE BOARD (common practice: a load reserved and not picked up is
   * released, as a scheduled load's no-show is in publishReadyFreight): once BAG_CLAIM_NOSHOW_H have passed since its claim and it is
   * still not on a vehicle, the claim is dropped — its price, and the road route it was claimed on (roadClaimedOn), go with it, so the
   * next claim is priced and routed as things stand then — and it is offered again. A claim made before the claim's time was kept is
   * left alone: nothing says how long it has stood. Its driver and their office are told, once (claimLapsed). Asked on every read
   * of the board and on the minute's sweep (HubCutOffSweeper). Returns the bags released.
   */
  releaseNoShowBags(now: number = Date.now()): string[] {
    const released: string[] = [];
    // Claimed only: a bag on a vehicle is in transit, carried — never a no-show.
    for (const t of this.totes.list({ status: 'claimed' })) {
      const at = t.claimedAt ? Date.parse(t.claimedAt) : NaN;
      if (!Number.isFinite(at) || now < at + BAG_CLAIM_NOSHOW_H * 3_600_000) continue;
      const lapsed = { by: t.claimedBy, at: t.claimedAt! };
      this.totes.unclaim(t.code);
      this.mdps.offerBag(t.code, 'no_show', now);
      this.claimLapsed('bag', t.code, lapsed.by, lapsed.at, BAG_CLAIM_NOSHOW_H);
      released.push(t.code);
    }
    return released;
  }

  /**
   * 2027-01-01 — WHAT A STOPPED DRIVER CLAIMED AND HAS NOT FETCHED GOES BACK ON THE BOARD AT ONCE (the stop desk; common practice: a
   * reservation nobody will come for is released, not left to run out — until today a bag stood with them for BAG_CLAIM_NOSHOW_H hours).
   * Every bag, and every load they took for themselves. A load their office gave them, or that is their fleet's by contract, stays the
   * fleet's: its office gives it to another driver, and is told how many wait for that. What is on the vehicle is not touched here.
   */
  releaseClaimsOf(driverDid: string, now: number = Date.now()): { bags: string[]; loads: string[]; officeLoads: string[] } {
    const out = { bags: [] as string[], loads: [] as string[], officeLoads: [] as string[] };
    for (const t of [...this.bagsHeldBy(driverDid)]) {
      if (t.status !== 'claimed') continue;
      this.totes.unclaim(t.code);
      this.mdps.offerBag(t.code, 'driver_stopped', now);
      out.bags.push(t.code);
    }
    const inFleet = Boolean(this.drivers.find(driverDid)?.managerDid);
    for (const f of [...this.freightsOfClaimer.of(driverDid)]) {
      if (f.claimedBy !== driverDid || f.status !== 'claimed' || f.pickedUpAt) continue;
      if (inFleet || f.assignedBy || f.contract) {
        out.officeLoads.push(f.code);
        continue;
      }
      this.giveBackBill(f, 'load released: its driver was stopped by staff');
      this.putBack(f, now);
      f.untaken = { offeredAt: new Date(now).toISOString() }; // drivers get their time again before its sender is told that nobody took it
      this.freights.set(f.freightId, f);
      void this.events
        .publish(GlosEvent.Pudo.FreightPosted, { freightId: f.freightId, code: f.code, pickupLocation: f.pickupLocation, destLabel: f.destLabel, weightKg: f.weightKg, cargoClass: f.cargoClass }, { source: 'pudo' })
        .catch(() => undefined);
      out.loads.push(f.code);
    }
    return out;
  }

  /** Loads on this driver's vehicle now: taken over and not delivered. Never the ones still to be fetched (loadsAboard counts both). */
  loadsCarriedBy(driverDid: string): Freight[] {
    return this.freightsOfClaimer.of(driverDid).filter((f) => f.claimedBy === driverDid && f.status === 'in_transit');
  }

  /** Loads this driver claimed and has not fetched. */
  loadsToFetchBy(driverDid: string): Freight[] {
    return this.freightsOfClaimer.of(driverDid).filter((f) => f.claimedBy === driverDid && f.status === 'claimed' && !f.pickedUpAt);
  }

  /** A load nobody holds any more, as if it was never claimed: waiting for its day where it was booked for later, else for anybody. */
  private putBack(f: Freight, now: number): void {
    f.status = f.scheduledPickupAt && new Date(f.scheduledPickupAt).getTime() > now ? 'scheduled' : 'available';
    for (const k of ['claimedBy', 'carrierDid', 'claimedAt', 'lockedPrice', 'lockedCurrency', 'driverPay', 'priceBreakdown', 'priceOrigin', 'lockedAt', 'paidStatus', 'billed', 'assignedBy', 'carriedBy', 'driverPaid'] as const) delete (f as unknown as Record<string, unknown>)[k];
  }

  /**
   * 2026-12-09 — A CLAIM THAT LAPSED IS SAID (common practice: a reservation released is told to whoever held it): the driver who
   * claimed it, and their fleet's office, are told in the bell that it went back on the board. One notice per lapse — its claim's
   * moment is in the tag. Nobody's name but the driver's, and to their own office only.
   */
  private claimLapsed(what: 'bag' | 'load', code: string, driverDid: string | undefined, claimedAt: string, hours: number, freightId?: string): void {
    if (!driverDid) return;
    const driver = this.drivers.find(driverDid);
    void this.events
      .publish(
        GlosEvent.Pudo.ClaimLapsed,
        { what, code, driverDid, ...(driver ? { driverName: driver.displayName } : {}), ...(driver?.managerDid ? { managerDid: driver.managerDid } : {}), claimedAt, hours, ...(freightId ? { freightId } : {}) },
        { source: 'pudo' },
      )
      .catch(() => undefined);
  }

  /**
   * Ask a shop to close a bag that is ready to go. Once per reason and never backwards: a bag that filled
   * (one nudge) and then waited out the clock earns a second, sharper one — but a sweep running every few
   * minutes must not nag a counter every few minutes.
   */
  private promptSeal(tote: Tote, reason: 'full' | 'max_wait'): void {
    if (tote.sealPromptedFor === reason || (reason === 'full' && tote.sealPromptedFor === 'max_wait')) return;
    this.totes.noteSealPrompt(tote.code, reason);
    void this.events
      .publish(
        GlosEvent.Pudo.ToteNeedsSeal,
        { code: tote.code, agentDid: tote.locationId, reason, destination: tote.destinationLabel, parcels: tote.parcels.length },
        { source: 'pudo' },
      )
      .catch(() => undefined);
  }

  /** Agent manually publishes a not-yet-full tote early. */
  release(code: string): { code: string; status: string; waitsForRoom?: Tote['waitsForRoom'] } {
    // A shop bag has its own early-publish, and it is the seal: closing the bag runs the completeness gate
    // and publishes in one act. Releasing it from here would put a bag on the marketplace with parcels for
    // it still sitting on the shelf, unrecorded — the exact hole the gate exists to close.
    const bag = this.totes.requireByCode(code);
    if (bag.sealRequired) throw refused('INVALID_STATE', said('refuse.dispatch.bagIsAShopBag', { code }));
    const t = this.totes.markAvailable(code);
    // 2026-11-02 — offered where the hub it goes to has room; held where it stands, its holder told, where none has.
    this.mdps.offerBag(t.code, 'manual');
    return { code: t.code, status: t.status, ...(t.waitsForRoom ? { waitsForRoom: t.waitsForRoom } : {}) };
  }

  registerFreight(input: { description: string; pickupLocation: { lat: number; lng: number }; pickupLabel: string; destLabel: string; destLocation?: { lat: number; lng: number }; weightKg: number; fragile?: boolean; bulk?: boolean; packaging?: Packaging; packages?: number; packageLines?: PackageLine[]; natureCode?: CargoNature; dimensionsCm?: [number, number, number]; heightM?: number; indivisible?: boolean; bodyHint?: TruckSubtype; excludedBodies?: TruckSubtype[]; commitMode?: FreightCommitMode; postedByDid?: string; postedByName?: string; onBehalfOf?: ClientRef; shipperDid?: string; originEquipment?: Equipment[]; destEquipment?: Equipment[]; buyerMobile?: string; receiverEmail?: string; receiverLanguage?: string; receiverName?: string; codeForReceiver?: boolean; codeByEmailOnly?: boolean; externalOrderId?: string; maxSpend?: number; scheduledPickupAt?: string; allowEarlyClaim?: boolean; pickupCountry?: string; destCountry?: string; instructions?: string; contactName?: string; contactPhone?: string; deliveryWindow?: string; incoterm?: string; namedPlace?: string; containerNo?: string; emptyRun?: boolean; bonded?: boolean; bondCountry?: string; contract?: ContractRef; deliverOn?: string; orderRef?: string; receiver?: InboundReceiver; receiverRef?: string; coverRequired?: boolean; declaredValue?: { amount: number; currency: string }; specialInterest?: { amount: number; currency: string }; noTranshipment?: boolean; consignee?: { name: string; address?: string }; senderParty?: { name: string; address?: string }; dangerousGoods?: { unNumber: string; properShippingName: string; hazardClass: string; packingGroup?: string }; customsInstructions?: string; returnOf?: FreightLink; betweenParties?: boolean; bringsBack?: { parcelId: string; atMdpId: string; hubName: string }; deliversParcel?: { parcelId: string; atShopDid: string; shopName: string }; tempRange?: { minC: number; maxC: number }; securedBy?: string; liveAnimals?: FreightLiveAnimals; sellerEntityId?: string; airTerminal?: FreightAirTerminal; airPallets?: number; truckFlight?: { awb?: string; flight?: string; airline?: string }; volumeM3?: number; work?: unknown; escrow?: boolean; withinUnion?: UnionPassage & { saidNoneAt: string }; fiscalCodes?: FiscalCode[]; fiscalIndemnity?: FiscalIndemnity; fiscalWordAwaited?: true }, now: number = Date.now(), checkOnly = false): Freight {
    // 2026-11-13 — what it takes to move it, checked before anything is worked out (unusual loads, U1–U3).
    const work = cleanWork(input.work);
    // 2026-12-24 — a line for each kind of package: the load's count, weight, space and biggest measurements are the lines' (packing.ts).
    const packed = withPacking(input);
    input = { ...packed.load, ...(packed.figures?.dimensionsCm ? { dimensionsCm: packed.figures.dimensionsCm } : {}) };
    // How many packages: a whole number, or not said at all — never a fraction of a box.
    if (input.packages != null && (!Number.isInteger(input.packages) || input.packages < 1)) throw refused('INVALID_INPUT', said('refuse.dispatch.theNumberOfPackagesIs'));
    // `checkOnly` — a test key's post (round 12): every check runs, the load is worked out, and nothing is kept,
    // numbered or announced.
    if (!checkOnly) this.freightSeq += 1;
    // A future pickup date parks the load for later; a past/absent date ships now. A supplied-but-unparseable
    // date is a CALLER ERROR — fail closed (never silently ship-now what was meant to be scheduled). Store the
    // canonical UTC instant so the later due-comparison is unambiguous.
    let scheduledPickupAt: string | undefined;
    if (input.scheduledPickupAt != null) {
      const t = new Date(input.scheduledPickupAt).getTime();
      if (Number.isNaN(t)) throw refused('INVALID_INPUT', said('refuse.dispatch.scheduledpickupatIsNotAValid'));
      if (t > now) scheduledPickupAt = new Date(t).toISOString();
    }
    const scheduled = scheduledPickupAt != null;
    // P1 — an order under a standing contract is that fleet's, on no market, for a day it must arrive by.
    const contract = input.contract;
    if (contract && !input.deliverOn) throw refused('FIELD_REQUIRED', said('refuse.dispatch.anOrderUnderAContract'), { field: 'deliverOn' });
    // A value declared (CMR Art. 6(2)(d)) is in a money some country uses, or it is not declared at all.
    for (const [field, v] of [['declaredValue', input.declaredValue], ['specialInterest', input.specialInterest]] as const) {
      if (v && (!(v.amount > 0) || !isKnownCurrency(v.currency))) throw refused('VALIDATION_FAILED', said('refuse.dispatch.aDeclaredAmountIsAbove'), { field });
    }
    // Cover asked of an order under a contract: the fleet it goes to must have it, or the order would wait for nobody.
    if (contract && input.coverRequired && !this.managers?.coverOf(contract.fleetDid, now)) {
      throw refused('FORBIDDEN', said('refuse.dispatch.hasNoInsuranceCoverSeebuyget', { fleetName: contract.fleetName }), { field: 'coverRequired' });
    }
    // The shipper's early-claim choice (default: allow — a scarce truck can commit ahead of the date).
    const allowEarlyClaim = input.allowEarlyClaim ?? true;
    // S32: give the freight a cargo model so it matches vehicles like a tote does — class (from weight+dims)
    // drives the required equipment, the primary nature drives the required vehicle capability.
    const natureCode: CargoNature = input.natureCode ?? 'GEN';
    const cargoClass = this.cargo.classify({ kg: input.weightKg, dimsCm: input.dimensionsCm });
    // FB5 — how the load is PACKED, which decides both the body and whether anything has to lift it. Falls
    // back to the DEPLOYMENT's default rather than a hard-coded one: the ordinary way to send a tonne of
    // sugar is loose in Rotterdam and in sacks in Nakuru, and neither is "the" default for the network.
    const packaging = isPackaging(input.packaging) ? input.packaging : DEFAULT_PACKAGING;
    // `bulk` now means exactly one thing — loose — which is what the vehicle flag and the board's
    // NO_BULK_BODY blocker have always assumed. It is derived, never asked for.
    const bulk = selfLoading(packaging);
    // THE FIX THAT IS NOT ABOUT ANALYTICS: only loose goods load and discharge themselves. Bagged cement was
    // reporting that it needed NO handling equipment — the "you would need a forklift" signal going silent on
    // eighteen tonnes of sacks, which is the load that needs it most.
    // 2026-11-13 — where the poster said what it takes to move it, that decides (unusual loads, U1: "only a gap limits"): the
    // weight class no longer guesses equipment for it — the gaps at its two ends are asked of the driver instead (workRefusal).
    const requiredEquipment = selfLoading(packaging) || work ? [] : this.cargo.requiredEquipment(cargoClass);
    const requiredCapabilities = this.cargo.requiredCapabilities([natureCode]);
    // FB0b — conclude which BODY this load needs, and stamp the conclusion. Derived from the load's own facts,
    // never from the minter's hint: the hint is advisory by decision, and a market series built on a shop
    // clerk's guess at "skeletal vs flatbed" would not be worth selling.
    const bodyDerived = canonicalBody({ requiredCapabilities, packaging, natureCode, weightKg: input.weightKg, dimensionsCm: input.dimensionsCm, indivisible: input.indivisible });
    // S32c: flag ends whose site cannot HANDLE this cargo — a site needs at least one qualifying piece of the
    // required equipment (any-of). Only checked when the site's manifest is known (a diverted order → its
    // PUDOs); a bulletin freight with only geo labels leaves both ends unknown → no gap flagged.
    const siteHandles = (have?: Equipment[]) => requiredEquipment.length === 0 || (have != null && requiredEquipment.some((eq) => have.includes(eq)));
    const equipmentGaps: Array<'origin' | 'dest'> = [];
    if (input.originEquipment != null && !siteHandles(input.originEquipment)) equipmentGaps.push('origin');
    if (input.destEquipment != null && !siteHandles(input.destEquipment)) equipmentGaps.push('dest');
    // The account the buyer's number is certainly for today, so the order stays theirs if the number moves on.
    const buyerAccount = input.buyerMobile ? this.persons?.settledAt(hashPhone(input.buyerMobile), now)?.personDid : undefined;
    // 2026-11-13 — TEST MODE (T5): a load from or to a country being tested is a test, counted in no report.
    const testLoad = [input.pickupCountry, input.destCountry].some((c) => c && this.presence?.testing(c));
    const freight: Freight = {
      freightId: `frt_${randomBytes(5).toString('hex')}`,
      ...(testLoad ? { test: true as const } : {}),
      code: checkOnly ? 'FRT-TEST' : `FRT-${String(this.freightSeq).padStart(3, '0')}`,
      description: input.description,
      pickupLocation: input.pickupLocation,
      pickupLabel: input.pickupLabel,
      destLabel: input.destLabel,
      destLocation: input.destLocation,
      weightKg: input.weightKg,
      // FB0b — KEEP the measurements. They were already being taken (cargo.classify above reads them); they
      // were simply never stored, so every downstream question about what body the load needs had to guess.
      dimensionsCm: input.dimensionsCm,
      // How tall it stands on a deck. Stored only when somebody actually knows — see the field's comment:
      // absent stays HEIGHT_UNKNOWN against a low bridge, which is the truth and not a pass.
      ...(input.heightM != null && input.heightM > 0 ? { heightM: Math.round(input.heightM * 100) / 100 } : {}),
      indivisible: input.indivisible,
      // ADVISORY only — never consulted by matching. Stored so the board can show what the shipper expects and
      // the analytics can report where shippers ask for a different body than the cargo actually needs.
      bodyHint: input.bodyHint,
      excludedBodies: input.excludedBodies?.length ? input.excludedBodies : undefined,
      bodyDerived,
      // FB0c — 'negotiate' means the minter wants to agree a price before anyone commits. Stored only when it
      // is actually chosen: absent reads as 'instant', which is how every load has always behaved.
      // P1 — never on an order under a contract: its price is the contract's, and a negotiable load cannot be assigned.
      // 2026-11-13 — U4: a load with any extra work is always negotiated — the driver names one price for the whole job.
      commitMode: (input.commitMode === 'negotiate' || (work != null && extrasOf(work).length > 0)) && !contract ? 'negotiate' : undefined,
      // Who NEGOTIATES for the load — not necessarily who pays. A counter booking has no shipperDid at all
      // (the customer's cash settles off-platform) and still needs a shop that can answer a proposal.
      postedByDid: input.postedByDid,
      ...(work ? { work } : {}),
      ...(input.escrow ? { escrow: true } : {}),
      // …and the money it set its budget in, frozen with it: a load re-read in another money later would be a different load.
      // 2026-11-13 — a person paying the driver directly (unusual loads, U5): the money of the country it is picked up in.
      ...(this.postedCurrencyFor(input) ? { postedCurrency: this.postedCurrencyFor(input) } : {}),
      ...(input.postedByName?.trim() ? { postedByName: input.postedByName.trim().slice(0, 80) } : {}),
      ...(input.onBehalfOf ? { onBehalfOf: input.onBehalfOf } : {}),
      // B2 — a customer's business settles with the carrier itself: stamped here, once, from who posted it, so
      // every path a business posts through (its own form, an import's road leg, a box going home) is covered
      // and delivery never has to work out afterwards whose money it was.
      // …and a job a hub posts for its own carriers' way home: it pays the carrier itself (the user, 2026-10-27).
      // WHO PAYS (the user, 2026-10-27: "anybody who posts loads will pay unless we match, then they settle the money among
      // themselves, nevertheless, the price is negotiated on sbg"): a load is billed through us only where a store that settles
      // with us ships it. Every other load is a MATCH — the price agreed here, the money passed between the two of them — and
      // the network pays no driver for a load nobody paid it for. A driver posting their own has the note, the labels and the
      // times, never a payout ("the network will not pay from their own pocket").
      ...(this.entities.byDid(input.postedByDid)?.kind === 'business' || contract || input.betweenParties || !this.billedThroughUs(input) ? { settlement: 'between_parties' as const } : {}),
      // P1 — and a contract order is settled under the contract, between the two of them, whoever placed it.
      ...(contract ? { contract, deliverOn: input.deliverOn } : {}),
      ...(contract && input.orderRef?.trim() ? { orderRef: input.orderRef.trim().slice(0, 60) } : {}),
      // Inbound, reading A: the business it is for, at one of its receiving points, and its own number for the order.
      ...(input.receiver ? { receiver: { ...input.receiver } } : {}),
      ...(input.receiver && input.receiverRef?.trim() ? { receiverRef: input.receiverRef.trim().slice(0, 60) } : {}),
      fragile: input.fragile ?? false,
      bulk,
      packaging,
      ...(input.packages ? { packages: input.packages } : {}),
      ...(input.packageLines?.length ? { packageLines: input.packageLines } : {}),
      cargoClass,
      natureCode,
      requiredCapabilities,
      // Handling equipment is for DISCRETE/palletised cargo (a forklift/pallet-jack/crane). Loose BULK
      // (cement in a tipper, grain in a hopper) self-loads via silo/tipping, so it needs no handling gear —
      // its constraint is `carriesBulk` (checked in vehicleCanCarry), not a forklift.
      requiredEquipment,
      equipmentGaps,
      shipperDid: input.shipperDid,
      ...(input.sellerEntityId ? { sellerEntityId: input.sellerEntityId } : {}),
      // CA6 — the country at each end, where it is known (a shop's), so the rules of crossing can be asked.
      ...(input.pickupCountry ? { pickupCountry: input.pickupCountry.toUpperCase() } : {}),
      ...(input.destCountry ? { destCountry: input.destCountry.toUpperCase() } : {}),
      // 2026-11-22 — to another EU country: the poster's word on what it holds, as the door asked it (BG-2).
      ...(input.withinUnion ? { withinUnion: { ...input.withinUnion } } : {}),
      ...(input.fiscalCodes?.length ? { fiscalCodes: input.fiscalCodes.map((c) => ({ ...c })) } : {}),
      ...(input.fiscalIndemnity ? { fiscalIndemnity: { ...input.fiscalIndemnity } } : {}),
      // 2026-12-09 — S7: made by staff, its codes wait for the sender's own word.
      ...(input.fiscalWordAwaited && input.fiscalCodes?.length && !input.fiscalIndemnity ? { fiscalWordAwaited: true } : {}),
      // 2026-11-30 — a code's rule that staff had set aside when this load was accepted: marked on it (national-rules.ts).
      ...(loadRuleMarks(input.pickupCountry, input.destCountry, now).length ? { ruleMarks: loadRuleMarks(input.pickupCountry, input.destCountry, now) } : {}),
      // S32d — keep the buyer joined to their diverted order by phone HASH only (never the cleartext number:
      // the raw Freight goes to drivers/operators). Plus a public tracking key + the order ref. Only when a
      // buyer is known (a diverted order; not a bulletin freight).
      buyerPhoneHash: input.buyerMobile ? hashPhone(input.buyerMobile) || undefined : undefined,
      // 2026-11-15 — who receives it, where named (plan R2): their code reaches them in the Send app, or by this email.
      ...(input.receiverEmail?.trim() ? { receiverEmail: input.receiverEmail.trim().toLowerCase() } : {}),
      // 2026-11-27 — and the language they read, where the sender chose it: the emails to them are written in it.
      ...(input.receiverEmail?.trim() && wholeLangOf(input.receiverLanguage) ? { receiverLang: wholeLangOf(input.receiverLanguage) } : {}),
      ...(input.receiverName?.trim() ? { receiverName: input.receiverName.trim().slice(0, 80) } : {}),
      ...(input.codeForReceiver ? { codeForReceiver: true } : {}),
      ...(input.codeByEmailOnly ? { codeByEmailOnly: true } : {}),
      // CL1 — the agreed term, canonicalised. An unknown code is dropped rather than stored: the caller was
      // already refused at the door, and a term nobody recognises must never end up deciding who may claim.
      ...(incotermEntry(input.incoterm) ? { incoterm: incotermEntry(input.incoterm)!.code } : {}),
      ...(input.namedPlace?.trim() ? { namedPlace: input.namedPlace.trim().slice(0, 120) } : {}),
      trackingKey: `T-${randomBytes(5).toString('hex').toUpperCase()}`,
      externalOrderId: input.externalOrderId,
      // Y2 — a box going home is a load whose subject is the CONTAINER, and an empty one says so.
      ...(input.containerNo ? { containerNo: input.containerNo } : {}),
      ...(input.emptyRun ? { emptyRun: true } : {}),
      // Refused goods carried on as a new load (the user, 2026-10-27): the load they were refused on.
      ...(input.returnOf ? { returnOf: { freightId: input.returnOf.freightId, code: input.returnOf.code } } : {}),
      // A store's parcel called off at a hub, going to the store's own door as this load (2026-10-27).
      ...(input.bringsBack ? { bringsBack: { parcelId: input.bringsBack.parcelId, atMdpId: input.bringsBack.atMdpId, hubName: input.bringsBack.hubName } } : {}),
      // A business's parcel going on from the shop it waits at to its own door (2026-10-29).
      ...(input.deliversParcel ? { deliversParcel: { parcelId: input.deliversParcel.parcelId, atShopDid: input.deliversParcel.atShopDid, shopName: input.deliversParcel.shopName } } : {}),
      // By air (2026-10-29): the shipper's own range, and who secured the cargo — it travels sealed.
      ...(input.tempRange && input.tempRange.minC < input.tempRange.maxC ? { tempRange: { minC: input.tempRange.minC, maxC: input.tempRange.maxC } } : {}),
      ...(input.securedBy?.trim() ? { securedBy: input.securedBy.trim().slice(0, 120) } : {}),
      ...(input.airTerminal ? { airTerminal: { ...input.airTerminal } } : {}),
      ...(input.airPallets && input.airPallets > 0 ? { airPallets: Math.round(input.airPallets) } : {}),
      // A truck run as a flight (2026-11-01): checked, and carried as a road load — the waybill a reference only.
      ...(input.truckFlight ? { truckFlight: truckFlightOf(input.truckFlight) } : {}),
      // The space it takes, where the sender says it — held against a vehicle's load space where the fleet declared one.
      ...(input.volumeM3 != null && input.volumeM3 > 0 && input.volumeM3 <= 150 ? { volumeM3: Math.round(input.volumeM3 * 100) / 100 } : {}),
      // Live animals (2026-10-30): what they are and how many, as the road needs them.
      ...(input.liveAnimals ? { liveAnimals: { kind: input.liveAnimals.kind, species: input.liveAnimals.species, count: input.liveAnimals.count } } : {}),
      // BL1 — uncleared goods. The country defaults to the leg's own, because a bond is held where the
      // wheels turn; it is stated separately only so a caller cannot quietly mean a different one.
      ...(input.bonded ? { bonded: true, bondCountry: (input.bondCountry ?? input.pickupCountry ?? '').toUpperCase() } : {}),
      // The CMR check (2026-10-28): the consignee the sender named, its dangerous goods as it declared them, and its
      // instructions for customs — boxes 2, 9 and 13, which nothing on a posted load asked for until then.
      ...(input.senderParty?.name?.trim() ? { senderParty: { name: input.senderParty.name.trim().slice(0, 80), ...(input.senderParty.address?.trim() ? { address: input.senderParty.address.trim().slice(0, 600) } : {}) } } : {}),
      ...(input.consignee?.name?.trim() ? { consignee: { name: input.consignee.name.trim().slice(0, 120), ...(input.consignee.address?.trim() ? { address: input.consignee.address.trim().slice(0, 300) } : {}) } } : {}),
      ...(input.dangerousGoods ? { dangerousGoods: dangerousOf(input.dangerousGoods) } : {}),
      ...(input.customsInstructions?.trim() ? { customsInstructions: input.customsInstructions.trim().slice(0, 500) } : {}),
      ...(input.coverRequired ? { coverRequired: true } : {}),
      ...(input.declaredValue ? { declaredValue: { amount: Math.round(input.declaredValue.amount * 100) / 100, currency: input.declaredValue.currency.trim().toUpperCase() } } : {}),
      ...(input.specialInterest ? { specialInterest: { amount: Math.round(input.specialInterest.amount * 100) / 100, currency: input.specialInterest.currency.trim().toUpperCase() } } : {}),
      ...(input.noTranshipment ? { noTranshipment: true } : {}),
      // FP7 — box 13 at posting, when the poster said anything.
      ...(instructionsOf({ text: input.instructions, contactName: input.contactName, contactPhone: input.contactPhone, deliveryWindow: input.deliveryWindow }, input.postedByDid, now) ?? {}),
      // S34c — a positive, finite cap only; a zero/negative/NaN budget is treated as "no cap" (never a load
      // nobody can ever afford to move) so a bad value can't silently strand a diverted order.
      maxSpend: input.maxSpend != null && Number.isFinite(input.maxSpend) && input.maxSpend > 0 ? Math.round(input.maxSpend * 100) / 100 : undefined,
      // A scheduled load is booked for later; if allowEarlyClaim it is still reservable now (see availableLoads).
      scheduledPickupAt,
      allowEarlyClaim,
      status: contract ? 'ordered' : scheduled ? 'scheduled' : 'available',
      createdAt: new Date().toISOString(),
    };
    if (checkOnly) return freight;
    this.freights.set(freight.freightId, freight);
    if (buyerAccount) this.buyerAccounts.set(freight.freightId, buyerAccount);
    // Ping nearby drivers NOW for a ship-now load OR an early-claimable scheduled one (so a scarce truck can
    // commit ahead of the date). A no-early-claim scheduled load stays silent until due (publishReadyFreight).
    // A contract order pings nobody: it is not for whoever is nearby.
    // …nor a return of refused goods: they are aboard the vehicle of the driver who carries them on.
    if (!contract && !input.returnOf && (!scheduled || allowEarlyClaim)) {
      void this.events
        .publish(GlosEvent.Pudo.FreightPosted, { freightId: freight.freightId, code: freight.code, pickupLocation: freight.pickupLocation, destLabel: freight.destLabel, weightKg: freight.weightKg, cargoClass: freight.cargoClass }, { source: 'pudo' })
        .catch(() => undefined);
    }
    // It is for the fleet the contract names, and for its own system: an order came in.
    if (contract) void this.events.publish(GlosEvent.Pudo.OrderPlaced, { freightId: freight.freightId, code: freight.code, fleetDid: contract.fleetDid }, { source: 'pudo' }).catch(() => undefined);
    // Inbound, reading A: it is coming in to the business it is addressed to, whether or not anybody is pinged now.
    if (freight.receiver) void this.events.publish(GlosEvent.Pudo.InboundAddressed, { freightId: freight.freightId, entityId: freight.receiver.entityId }, { source: 'pudo' }).catch(() => undefined);
    return freight;
  }

  /**
   * The scheduled-freight maintenance pass — the freight analogue of publishReady() for totes. Called lazily
   * from suggest() (a driver requesting work always sees the current picture) and safe to call anywhere:
   *  1. PROMOTE a scheduled load whose pickup date has arrived to 'available'. A no-early-claim load pings
   *     drivers now (its first ping); an early-claimable one already pinged at booking, so it flips silently.
   *  2. RELEASE a no-show: an EARLY-claimed scheduled load not picked up by its date + grace goes back to the
   *     marketplace (rebating the shipper if billed), so an early reservation can never strand a shipment.
   * Returns the freightIds promoted.
   */
  publishReadyFreight(now: number = Date.now()): string[] {
    const activated: string[] = [];
    const ping = (f: Freight) =>
      void this.events
        .publish(GlosEvent.Pudo.FreightPosted, { freightId: f.freightId, code: f.code, pickupLocation: f.pickupLocation, destLabel: f.destLabel, weightKg: f.weightKg, cargoClass: f.cargoClass }, { source: 'pudo' })
        .catch(() => undefined);
    for (const f of this.freights.values()) {
      if (!f.scheduledPickupAt) continue;
      const due = new Date(f.scheduledPickupAt).getTime();
      if (f.status === 'scheduled' && due <= now) {
        // Its date arrived while still unclaimed → it becomes a normal available load.
        f.status = 'available';
        this.freights.set(f.freightId, f);
        activated.push(f.freightId);
        if (!f.allowEarlyClaim) ping(f); // an early-claim load already pinged at booking — don't double-notify
      } else if (
        (f.status === 'claimed' || f.status === 'scheduled') &&
        f.claimedBy &&
        !f.pickedUpAt &&
        // The grace window runs from the LATER of the pickup date and the claim instant — never from the fixed
        // date alone. A load claimed AFTER its date (a late reservation, or a load re-claimed after an earlier
        // release) gets a full fresh grace from its claim, so it can't be re-released before the driver can pick
        // up — the thrash that anchoring purely to a now-past `due` would cause.
        now > Math.max(due, f.claimedAt ? new Date(f.claimedAt).getTime() : due) + FREIGHT_NOSHOW_GRACE_H * 3_600_000
      ) {
        // A no-show: reserved ahead, but not picked up by the pickup date + grace → free it + undo the charge.
        // Reverses exactly what was charged, off the stamp — the rates behind that figure are knobs, and a no-show can be
        // days after the claim. A load billed before the stamp existed falls back to recomputing (giveBackBill).
        this.giveBackBill(f, 'freight no-show release');
        // 2026-12-09 — said to the driver who claimed it and their office, as a bag's lapse is (claimLapsed).
        const lapsed = { by: f.claimedBy, at: (f.claimedAt ?? f.scheduledPickupAt) as string };
        f.status = 'available';
        f.scheduledPickupAt = undefined; // its date has passed — it's now a plain ship-now load: no stale gate, no 'scheduled' timeline, and this loop skips it forever after (so it can never no-show-release twice)
        f.claimedBy = undefined;
        f.carrierDid = undefined; // nobody carried it: it goes back on the board belonging to no carrier
        // FB4a — and the body that never actually carried it. A released no-show must leave no trace in the
        // moved series: it was offered and not taken, which is precisely the gap the series exists to show.
        f.carriedBy = undefined;
        f.claimedAt = undefined;
        f.lockedPrice = undefined;
        f.lockedCurrency = undefined;
        f.driverPay = undefined;
        f.priceBreakdown = undefined;
        f.lockedAt = undefined;
        f.paidStatus = undefined;
        f.driverPaid = undefined;
        f.untaken = { offeredAt: new Date(now).toISOString() }; // drivers get their time again before its sender is told that nobody took it
        this.freights.set(f.freightId, f);
        ping(f); // back on the market — re-notify nearby drivers
        this.claimLapsed('load', f.code, lapsed.by, lapsed.at, FREIGHT_NOSHOW_GRACE_H, f.freightId);
      }
    }
    return activated;
  }

  /**
   * Every diverted freight somebody is the buyer of — the "my shipments" freight section. Theirs by the account once
   * the order belongs to one, by the number it was addressed to until then (addressed-to.ts).
   */
  freightsFor(reader: Reader | string): FreightShipmentView[] {
    const who = readerOf(reader);
    if (!who.phoneHash) return [];
    return this.addressedTo(who)
      .filter((f) => isFor(this.buyerOf(f), who))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      // 2026-11-15 — to its receiver: the code to give the driver while it is on its way, and who has it now (R1, R2).
      .map((f) => ({ ...DispatchService.toShipmentView(f), ...(f.deliveryCode && (f.status === 'claimed' || f.status === 'in_transit') ? { deliveryCode: f.deliveryCode } : {}), ...this.nowWithOf(f) }));
  }

  /** The loads that may be this reader's, the archived ones too: those addressed to the number, and those the account owns. */
  private addressedTo(who: Reader): Freight[] {
    const found = new Map<string, Freight>();
    for (const f of this.freightsOfBuyer.all(who.phoneHash)) found.set(f.freightId, f);
    if (who.personDid) {
      for (const [freightId, owner] of this.buyerAccounts.entries()) {
        if (owner !== who.personDid || found.has(freightId)) continue;
        const f = this.freights.get(freightId);
        if (f) found.set(freightId, f);
      }
    }
    return [...found.values()];
  }

  /** Every load, with the archived ones when the period asked about reaches back to them (a report over a period). */
  private freightsSince(sinceMs: number): Freight[] {
    const live = [...this.freights.values()];
    return reachesIntoArchive(sinceMs) ? [...this.freights.archivedCopies(), ...live] : live;
  }

  /** Every load that can be a carrier's, for what reads its whole record: its archived loads, and all that are not archived. */
  private carriedFor(carrierDid: string): Freight[] {
    return [...this.freightsOfCarrier.archived(carrierDid), ...this.freights.values()];
  }

  /** The buyer-facing, PII-free projection of a freight job + its status timeline (built from the stamped
   *  transition times). Never carries the buyer's number, the shipper, or the pickup coordinates. */
  static toShipmentView(f: Freight): FreightShipmentView {
    // A scheduled load's first milestone is 'scheduled' (booked for a future date), not 'available'.
    const timeline: Array<{ status: Freight['status']; at: string }> = [{ status: f.scheduledPickupAt ? 'scheduled' : 'available', at: f.createdAt }];
    if (f.claimedAt) timeline.push({ status: 'claimed', at: f.claimedAt });
    if (f.pickedUpAt) timeline.push({ status: 'in_transit', at: f.pickedUpAt });
    if (f.deliveredAt) timeline.push({ status: 'delivered', at: f.deliveredAt });
    if (f.cancelledAt) timeline.push({ status: 'cancelled', at: f.cancelledAt });
    return {
      freightId: f.freightId,
      code: f.code,
      status: f.status,
      cargoClass: f.cargoClass,
      destLabel: f.destLabel,
      weightKg: f.weightKg,
      trackingKey: f.trackingKey,
      externalOrderId: f.externalOrderId,
      equipmentGaps: f.equipmentGaps,
      createdAt: f.createdAt,
      scheduledPickupAt: f.scheduledPickupAt,
      timeline,
      tempBreached: f.tempBreached, // S33b — the only temp fact a buyer sees (a boolean; never the readings)
    };
  }

  // --- matching ---

  /** Suggest the loads sitting along a driver's A→B route, within remaining vehicle capacity. `minEarn` is the
   *  driver's own floor: hide freight paying less than this (their surge-threshold filter). */
  /**
   * 2026-11-12 — HOW MANY LOADS ARE ON A ROAD NOW (a saved trip's bell — the owner: "much like an alarm"): the loads a driver
   * would be offered there, counted for a vehicle where one is known — never offered, nothing held or written.
   */
  countAlong(route: { from: { lat: number; lng: number }; to: { lat: number; lng: number } }, vehicle?: Vehicle): number {
    return this.availableLoads().filter(
      (load) => this.router.detourKm(route.from, load.pickupLocation, route.to) <= DISPATCH_MAX_DETOUR_KM && this.minutes(route.from, load.pickupLocation) <= DISPATCH_MAX_PICKUP_MIN && (!vehicle || this.vehicleCanCarry(vehicle, load, vehicle.capacityKg)),
    ).length;
  }

  /**
   * 2026-12-18 — HOW MANY OFFERS WAIT FOR A DRIVER WHOSE BREAK IS OVER (shift-breaks.ts; said in "Your break is over"): the loads they would be
   * offered now — along the road they said, else within the patch they said, or the usual one, around where their phone last placed them —
   * counted, never offered: nothing is held or written. None while they take nothing new, nor where nothing says where they are or go.
   */
  waitingAfterBreak(driverDid: string, now: number = Date.now()): number {
    const shift = this.fleet.activeForDriver(driverDid);
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!shift || !vehicle || this.fleet.overHours(driverDid, now) || !this.fleet.acceptingWork(driverDid, now)) return 0;
    const remaining = this.remainingCapacity(driverDid);
    const remainingTotes = this.remainingTotes(driverDid);
    const takeable = this.availableLoads(now).filter((load) => this.vehicleCanCarry(vehicle, load, remaining, remainingTotes) && !this.roadRefusal(driverDid, load));
    const work = shift.work;
    const here = shift.location;
    if (work?.kind === 'leg') {
      const from = here ?? work.from;
      return takeable.filter((load) => this.router.detourKm(from, load.pickupLocation, work.to) <= DISPATCH_MAX_DETOUR_KM && this.minutes(from, load.pickupLocation) <= DISPATCH_MAX_PICKUP_MIN).length;
    }
    if (!here) return 0;
    const radius = work?.kind === 'area' ? work.radiusKm : DEFAULT_WORK_RADIUS_KM;
    return takeable.filter((load) => this.router.roadKm(here, load.pickupLocation) <= radius).length;
  }

  suggest(driverDid: string, route: RoutePlan, now: number = Date.now(), minEarn?: number): Offer[] {
    if (this.fleet.overHours(driverDid, now)) return []; // FP8 — nothing is offered to a driver who may not take it
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle) throw refused('NOT_COUPLED', said('refuse.dispatch.coupleTheDriverToA'));
    if (!this.fleet.acceptingWork(driverDid, now)) return []; // snoozed: the screen says so, and says how to undo it
    this.publishReady(now);
    this.publishReadyFreight(now); // any scheduled freight that has come due joins the marketplace now
    const remaining = this.remainingCapacity(driverDid);
    const remainingTotes = this.remainingTotes(driverDid); // bag spaces, the constraint kilos cannot express
    const profile = this.pricingProfile(vehicle); // S34 — fixed for this driver+vehicle across all offers here
    const floor = minEarn != null && Number.isFinite(minEarn) && minEarn > 0 ? minEarn : undefined;

    // REP4 — a driver whose NEW loads a member of staff paused for their rating (2026-12-27: never the number alone,
    // rating-review.service.ts) is offered none. Bags and parcels go on: they are what earns them ratings again.
    const freightBarred = Boolean(this.ratings.loadsPaused(driverDid, now));

    const matches = this.availableLoads(now)
      .filter((load) => !(freightBarred && load.kind === 'freight'))
      .map((load) => ({ load, detour: this.router.detourKm(route.from, load.pickupLocation, route.to), minutesAway: this.minutes(route.from, load.pickupLocation) }))
      .filter(({ load, detour, minutesAway }) => detour <= DISPATCH_MAX_DETOUR_KM && minutesAway <= DISPATCH_MAX_PICKUP_MIN && this.vehicleCanCarry(vehicle, load, remaining, remainingTotes) && !this.roadRefusal(driverDid, load) && this.borderRefusals(vehicle, driverDid, load).length === 0 && !this.bondRefusal(driverDid, load) && !this.coverRefusalFor(driverDid, load, now) && !this.railRefusalFor(load) && !this.securedRefusalFor(driverDid, load, vehicle) && !this.coldRefusal(driverDid, load.kind, load.ref))
      .sort((a, b) => a.detour - b.detour || a.minutesAway - b.minutesAway);

    const out: Offer[] = [];
    for (const { load, detour, minutesAway } of matches) {
      // S34 — freight offers carry a transparent price: P = B + D·R_base·M, D = deadhead (driver→pickup) +
      // haul (pickup→dropoff), M the market multiplier flexed within THIS vehicle's own [min,max] corridor. The
      // price shown here is indicative; it is LOCKED (recomputed against the vehicle at that instant) on claim.
      const price = load.kind === 'freight'
        ? computeFreightPrice({
            baseFee: profile.baseFee,
            ratePerKm: profile.ratePerKm,
            deadheadKm: this.router.roadKm(route.from, load.pickupLocation),
            tripKm: load.destLocation ? this.router.roadKm(load.pickupLocation, load.destLocation) : 0,
            // S34b — the market multiplier for the PICKUP's zone (supply/demand + admin surge), clamped to the corridor.
            multiplier: freightMultiplier(new Date(now), { min: profile.min, max: profile.max }, this.market.factorFor(load.pickupLocation, now)),
          })
        : undefined;
      // S34c — two gates BEFORE reusing/creating an offer, computed against the CURRENT price so a load that no
      // longer qualifies is dropped even if a stale offer exists: (1) the shipper's budget — don't offer a freight
      // whose all-in charge would exceed what the shipper agreed to pay (a cheaper vehicle may still get it);
      // (2) the driver's own minimum-earning filter. Both apply to freight only (totes settle on a different model).
      if (price && load.kind === 'freight') {
        if (this.budgetSays(driverDid, price.total, load) !== 'fits') continue;
        if (floor != null && price.total < floor) continue;
      }
      out.push(this.makeOffer(driverDid, load, { detour, minutesAway, price, ratePerKm: profile.ratePerKm, time: this.timeCost(vehicle, route, load), now }));
    }
    return out;
  }

  /**
   * Mint (or re-use) the one live offer for this driver + load. One live offer per pair: re-asking a driver
   * about a load they are already looking at is how a helpful app becomes a nuisance, and it would also let
   * two offers for the same bag disagree about the price.
   */
  /**
   * Nothing is offered to a driver who has snoozed new work.
   *
   * Checked at the one place every offer is born, so the route search, the near-me search and the moving
   * pop-up all go quiet together — three surfaces cannot drift apart if they share the gate. What is NOT
   * touched: anything already claimed. Snoozing offers is not going off shift, and a driver holding a bag
   * must still be able to hand it over, load it and deliver it.
   */
  private makeOffer(
    driverDid: string,
    load: Claimable,
    ctx: { detour: number; minutesAway: number; price?: PriceBreakdown; ratePerKm: number; time?: { collectMin: number; deliverMin?: number }; now: number; ttlMin?: number },
  ): Offer {
    const { detour, minutesAway, price, now } = ctx;
    const earn = this.expectedEarn(driverDid, load, price, ctx.ratePerKm);
    const existing = [...this.offers.values()].find((o) => o.driverDid === driverDid && o.ref === load.ref && o.status === 'pending' && new Date(o.expiresAt).getTime() > now);
    if (existing) return existing;
    const offer: Offer = {
      offerId: `ofr_${randomBytes(6).toString('hex')}`,
      driverDid,
      kind: load.kind,
      ref: load.ref,
      ...(load.paidByShipper ? { paidByShipper: true } : {}),
      ...(load.shipperUnpaid ? { shipperUnpaid: load.shipperUnpaid } : {}),
      ...(load.shipperDisputed ? { shipperDisputed: load.shipperDisputed } : {}),
      pickupLabel: load.pickupLabel,
      pickupLocation: load.pickupLocation,
      destLabel: load.destLabel,
      destLocation: load.destLocation,
      collectMin: ctx.time?.collectMin,
      deliverMin: ctx.time?.deliverMin,
      weightKg: load.weightKg,
      detourKm: detour,
      minutesAway,
      ...(this.borderAdviceFor(load) ? { border: this.borderAdviceFor(load) } : {}),
      message: `≈${minutesAway} min from ${load.pickupLabel}: a ${load.weightKg} kg shipment to ${load.destLabel} is ready. Claim it?`,
      price,
      earn,
      parcels: load.parcels,
      fillPct: load.fillPct,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + (ctx.ttlMin ?? OFFER_TTL_MIN) * 60_000).toISOString(),
      status: 'pending',
    };
    this.offers.set(offer.offerId, offer);
    return offer;
  }

  /**
   * The ONE load worth interrupting this driver for, right where they are — or null.
   *
   * The route list answers "what is on the road I named"; this answers "what am I about to drive past". It
   * is the same fitness question (heading, kilos, bag spaces, capability, budget, the freight bar) asked
   * against a live position instead of a planned trip, and it returns a single load on purpose: a driver at
   * speed can hold one question in their head, not a list. Minting the offer here is what makes the pop-up
   * actionable — the price is fixed at the moment they are asked, and the tap has something to open.
   */
  /** How far out to look when interrupting: a patch rider's own radius, else the tight driving-nudge one. */
  private nudgeRadiusFor(driverDid: string): number {
    const work = this.fleet.workFor(driverDid);
    return work?.kind === 'area' ? work.radiusKm : NUDGE_RADIUS_KM;
  }

  /**
   * Find work around a point rather than along a road — the bike/bajaj half of the marketplace.
   *
   * Same fitness rules as everything else (kilos, bag spaces, capability, budget, the freight bar); only the
   * geometry differs. There is no destination and no detour, because for a rider there is no "on the way":
   * there is only how far they must ride to fetch it, which is what `detourKm` carries here.
   */
  suggestNearby(driverDid: string, from: GeoPoint, radiusKm: number, now: number = Date.now(), minEarn?: number): Offer[] {
    if (this.fleet.overHours(driverDid, now)) return []; // FP8
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle) throw refused('NOT_COUPLED', said('refuse.dispatch.coupleTheDriverToA'));
    if (!this.fleet.acceptingWork(driverDid, now)) return [];
    this.publishReady(now);
    this.publishReadyFreight(now);
    const remaining = this.remainingCapacity(driverDid);
    const remainingTotes = this.remainingTotes(driverDid);
    const profile = this.pricingProfile(vehicle);
    const floor = minEarn != null && Number.isFinite(minEarn) && minEarn > 0 ? minEarn : undefined;
    const freightBarred = Boolean(this.ratings.loadsPaused(driverDid, now));
    const radius = Math.min(Math.max(radiusKm || DEFAULT_WORK_RADIUS_KM, 1), MAX_WORK_RADIUS_KM);

    const out: Offer[] = [];
    const matches = this.availableLoads(now)
      .filter((load) => !(freightBarred && load.kind === 'freight'))
      .filter((load) => this.vehicleCanCarry(vehicle, load, remaining, remainingTotes) && !this.roadRefusal(driverDid, load) && !this.coverRefusalFor(driverDid, load, now) && !this.railRefusalFor(load) && !this.securedRefusalFor(driverDid, load, vehicle) && !this.coldRefusal(driverDid, load.kind, load.ref))
      .map((load) => ({ load, km: this.router.roadKm(from, load.pickupLocation) }))
      .filter(({ km }) => km <= radius)
      .sort((a, b) => a.km - b.km);

    for (const { load, km } of matches) {
      const price = load.kind === 'freight'
        ? computeFreightPrice({
            baseFee: profile.baseFee,
            ratePerKm: profile.ratePerKm,
            deadheadKm: km,
            tripKm: load.destLocation ? this.router.roadKm(load.pickupLocation, load.destLocation) : 0,
            multiplier: freightMultiplier(new Date(now), { min: profile.min, max: profile.max }, this.market.factorFor(load.pickupLocation, now)),
          })
        : undefined;
      if (price && load.kind === 'freight') {
        if (this.budgetSays(driverDid, price.total, load) !== 'fits') continue;
        if (floor != null && price.total < floor) continue;
      }
      // No declared road here — this is the "near me" search, where there is no "on the way" to be extra to.
      out.push(this.makeOffer(driverDid, load, { detour: Math.round(km * 10) / 10, minutesAway: this.minutes(from, load.pickupLocation), price, ratePerKm: profile.ratePerKm, time: this.timeCost(vehicle, { from }, load), now }));
    }
    return out;
  }

  /**
   * The ONE load worth interrupting this driver for, or nothing.
   *
   * Two rules here that the list views do not have, because this is the only surface that speaks first.
   *
   * THE DRIVER'S OWN FLOOR (item 10). A minimum used to exist only as a box typed into a search, sent as a
   * query parameter — so this path, which is triggered by a GPS fix and has no request behind it, had
   * nowhere to read one from and applied none. A driver could set a floor, watch the list obey it, and
   * still be woken at the wheel for a job beneath it. The floor now lives on the driver and is read here.
   *
   * NEAREST THAT PASSES, not "the nearest, if it passes". This used to take the closest load and then
   * return null when it failed the shipper's budget — so a driver heard silence while a load two streets
   * further on was perfectly takeable. Every rejection now steps to the next candidate instead of ending
   * the search, which is what "the best one" was always supposed to mean.
   */
  offerNear(driverDid: string, point: GeoPoint, now: number = Date.now()): Offer | null {
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle) return null;
    // 2026-12-07 — FP8 here too: the one offer that wakes a driver was the one still made past the shift limit.
    if (this.fleet.overHours(driverDid, now)) return null;
    if (!this.fleet.acceptingWork(driverDid, now)) return null; // a snooze must silence the phone above all
    const remaining = this.remainingCapacity(driverDid);
    const remainingTotes = this.remainingTotes(driverDid);
    const profile = this.pricingProfile(vehicle);
    const freightBarred = Boolean(this.ratings.loadsPaused(driverDid, now));
    const floor = this.nudgeFloorFor(driverDid);

    const candidates = this.availableLoads(now)
      .filter((load) => !(freightBarred && load.kind === 'freight'))
      .filter((load) => this.vehicleCanCarry(vehicle, load, remaining, remainingTotes) && !this.roadRefusal(driverDid, load) && !this.coverRefusalFor(driverDid, load, now) && !this.railRefusalFor(load) && !this.securedRefusalFor(driverDid, load, vehicle) && !this.coldRefusal(driverDid, load.kind, load.ref))
      .map((load) => ({ load, km: this.router.roadKm(point, load.pickupLocation) }))
      // A rider who declared a patch is asking to hear about their whole patch; anyone else gets the tighter
      // interrupt-someone-driving radius. Either way the declaration below decides whether it is really theirs.
      .filter(({ load, km }) => km <= this.nudgeRadiusFor(driverDid) && this.worksNear(driverDid, load.pickupLocation))
      .sort((a, b) => a.km - b.km);

    // NOT `belowFloor` — that name is taken by the RATING floor helper imported above, and shadowing it
    // here would silently disarm the freight bar two lines up.
    let underMin = 0;
    let overBudget = 0;
    for (const { load, km } of candidates) {
      const price = load.kind === 'freight'
        ? computeFreightPrice({
            baseFee: profile.baseFee,
            ratePerKm: profile.ratePerKm,
            deadheadKm: km,
            tripKm: load.destLocation ? this.router.roadKm(load.pickupLocation, load.destLocation) : 0,
            multiplier: freightMultiplier(new Date(now), { min: profile.min, max: profile.max }, this.market.factorFor(load.pickupLocation, now)),
          })
        : undefined;
      // The shipper's budget still binds — an interruption offering a price nobody will pay is worse than
      // silence. Counted, though: priced above what shippers will pay is the OTHER way a phone goes quiet,
      // and a driver who cannot tell it apart from "no work about" has no idea which lever to reach for.
      const budget = price && load.kind === 'freight' ? this.budgetSays(driverDid, price.total, load) : 'fits';
      if (budget === 'over') overBudget += 1;
      if (budget !== 'fits') continue;

      if (floor != null) {
        // The ALL-IN figure, for BOTH kinds. The old filter compared a freight price and let every bag
        // through, which was defensible only while a bag paid a flat handling fee; since a bag started
        // earning for the road as well it has had a real number, and a driver who said "not below 200"
        // meant it about bags too. This is the same function the lock screen prints and the claim locks.
        const earn = this.expectedEarn(driverDid, load, price, profile.ratePerKm);
        // An earn we cannot state cannot be promised to clear a floor, and the lock screen would fall back
        // to the bare handling fee — which is under any real floor anyway. Silence is the honest answer.
        if (earn == null || earn < floor) {
          underMin += 1;
          continue;
        }
      }

      this.recordQuiet(driverDid, underMin, overBudget, now);
      return this.makeOffer(driverDid, load, { detour: Math.round(km * 10) / 10, minutesAway: this.minutes(point, load.pickupLocation), price, ratePerKm: profile.ratePerKm, time: this.timeCost(vehicle, { from: point }, load), now });
    }
    this.recordQuiet(driverDid, underMin, overBudget, now);
    return null;
  }

  /**
   * 2026-11-06 — ONE CLOSED BAG, OFFERED TO ONE DRIVER FURTHER AWAY (the owner: "go ahead"): a bag no driver near it has
   * taken in BAGS_WAITING_H, offered to a working driver wherever they are now — priced as any bag (its road, at their own
   * rate), and only where everything that guards an offer lets them take it: a vehicle that carries it with room aboard,
   * the same refusals as every offer, not snoozed, and above the floor they set for being woken. Null where not.
   */
  offerBagTo(driverDid: string, code: string, now: number = Date.now(), opts: { ttlMin?: number } = {}): Offer | null {
    const ok = this.bagOfferable(driverDid, code, now);
    if (!ok) return null;
    const { load, vehicle, at, profile } = ok;
    const km = this.router.roadKm(at, load.pickupLocation);
    return this.makeOffer(driverDid, load, { detour: Math.round(km * 10) / 10, minutesAway: this.minutes(at, load.pickupLocation), ratePerKm: profile.ratePerKm, time: this.timeCost(vehicle, { from: at }, load), now, ...(opts.ttlMin ? { ttlMin: opts.ttlMin } : {}) });
  }

  /** An offer by its id, as it stands — or nothing. */
  offerById(offerId: string): Offer | undefined {
    return this.offers.get(offerId);
  }

  /** 2026-11-06 — told when a driver says "Not now" to an offer (BagOfferService passes a staff offer on at once). */
  private declined?: (offer: Offer) => void;

  registerDeclined(fn: (offer: Offer) => void): void {
    this.declined = fn;
  }

  /**
   * 2026-11-06 — WHO COULD TAKE THIS BAG NOW, for staff choosing one (a Bags_Waiting case; the owner: "go ahead"): the
   * working drivers with a position from the last MARKET_SUPPLY_STALE_MIN, within their hours, whom an offer of it would
   * reach (bagOfferable) — nearest first, fifteen at most.
   */
  driversForBag(code: string, now: number = Date.now()): Array<{ driverDid: string; name: string; km: number; vehicleClass?: string }> {
    const staleMs = MARKET_SUPPLY_STALE_MIN * 60_000;
    const out: Array<{ driverDid: string; name: string; km: number; vehicleClass?: string }> = [];
    for (const a of this.fleet.list({ status: 'active' })) {
      if (!a.location || !a.lastLocatedAt || now - Date.parse(a.lastLocatedAt) > staleMs) continue;
      const ok = this.bagOfferable(a.driverDid, code, now);
      if (!ok) continue;
      let name = a.driverDid;
      try {
        name = this.drivers.get(a.driverDid).displayName ?? name;
      } catch {
        // a driver the register no longer has: named by their id
      }
      out.push({ driverDid: a.driverDid, name, km: Math.round(this.router.roadKm(ok.at, ok.load.pickupLocation) * 10) / 10, ...(ok.vehicle.vehicleClass ? { vehicleClass: ok.vehicle.vehicleClass } : {}) });
    }
    return out.sort((x, y) => x.km - y.km).slice(0, 15);
  }

  /**
   * Whether an offer of this bag would reach this driver now, and what it is priced on: a bag still offered to everybody,
   * a vehicle that carries it with room aboard, the same refusals as every offer, not snoozed, within their hours, a
   * position to say how far it is, and above the floor they set for being woken.
   */
  private bagOfferable(driverDid: string, code: string, now: number): { load: Claimable; vehicle: NonNullable<ReturnType<FleetService['vehicleForDriver']>>; at: GeoPoint; profile: ReturnType<DispatchService['pricingProfile']> } | null {
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle || !this.fleet.acceptingWork(driverDid, now) || this.fleet.overHours(driverDid, now)) return null;
    const load = this.availableLoads(now).find((l) => l.kind === 'tote' && l.ref === code);
    if (!load) return null;
    if (!this.vehicleCanCarry(vehicle, load, this.remainingCapacity(driverDid), this.remainingTotes(driverDid))) return null;
    if (this.roadRefusal(driverDid, load) || this.coverRefusalFor(driverDid, load, now) || this.railRefusalFor(load) || this.securedRefusalFor(driverDid, load, vehicle) || this.coldRefusal(driverDid, load.kind, load.ref)) return null;
    const at = this.fleet.activeForDriver(driverDid)?.location;
    if (!at) return null;
    const profile = this.pricingProfile(vehicle);
    const floor = this.nudgeFloorFor(driverDid);
    if (floor != null) {
      const earn = this.expectedEarn(driverDid, load, undefined, profile.ratePerKm);
      if (earn == null || earn < floor) return null;
    }
    return { load, vehicle, at, profile };
  }

  /** The driver's standing "do not wake me below this", or undefined. Unknown driver → no floor: a missing
   *  record must not silence a phone, and every other guard here already fails open the same way. */
  private nudgeFloorFor(driverDid: string): number | undefined {
    try {
      const floor = this.drivers.get(driverDid).nudgeMinEarn;
      return floor != null && Number.isFinite(floor) && floor > 0 ? floor : undefined;
    } catch {
      return undefined;
    }
  }

  /**
   * Why the phone was quiet today, split by the two causes a driver can actually do something about.
   *
   * Silence has three explanations and they need completely different answers: there was no work, your own
   * floor stopped it, or shippers would not pay what you charge. A driver who cannot tell them apart
   * reaches for the wrong lever, or for none — and the second and third are both things the network knows
   * and was simply never saying.
   *
   * WHAT THIS DELIBERATELY IS NOT. It reports the driver's OWN reach, never what anybody else charges. An
   * average rate pushed at independent operators is price signalling however kindly it is worded, and
   * warning only the expensive ones is not neutral either — it is the network leaning on prices in its own
   * favour. Reach has no such asymmetry: a competitively-priced driver simply has nothing here to read, and
   * nobody is ever told what to charge. (The same rule the merchant scorecard is committed to: publish only
   * what we measured, identically.)
   *
   * These are ABSOLUTE counts, never a fraction. The search stops at the first load worth offering, so the
   * ones behind it were never classified — "6 of 14" would be a denominator we did not actually count.
   *
   * In memory and same-day: a restart loses it, which is right for a figure that means "since this morning"
   * and on which no money depends.
   */
  quietReport(driverDid: string, now: number = Date.now()): {
    floor?: number;
    belowFloor: number;
    overBudget: number;
    ratePerKm?: number;
    rateIsYours: boolean;
    rateLooksHigh: boolean;
  } {
    const today = new Date(now).toISOString().slice(0, 10);
    const held = this.quietToday.get(driverDid);
    const fresh = held && held.day === today ? held : { day: today, belowFloor: 0, overBudget: 0 };
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    // A fleet-attached driver does not own the lever: the vehicle is the manager's and so is its rate.
    // Telling them their price is costing them work would be telling somebody about a control they cannot
    // reach — that belongs on the manager's console, not here.
    let rateIsYours = false;
    try {
      rateIsYours = this.drivers.get(driverDid).managerDid == null;
    } catch {
      rateIsYours = false;
    }
    return {
      floor: this.nudgeFloorFor(driverDid),
      belowFloor: fresh.belowFloor,
      overBudget: fresh.overBudget,
      ratePerKm: vehicle?.pricePerKm,
      rateIsYours,
      // One load refused on price says nothing at all, and a warning built on it is noise that teaches a
      // driver to ignore the real ones. The same threshold the market pulse uses before it will call a
      // cell busy or quiet — a number is only worth acting on once there is enough of it.
      rateLooksHigh: fresh.overBudget >= MARKET_MIN_DEMAND,
    };
  }

  /**
   * The RATE half of the same picture, for whoever owns the rate.
   *
   * A fleet driver cannot act on this — `pricePerKm` is on the vehicle and the vehicle is the manager's —
   * so `quietReport` withholds it from them and it surfaces here instead, on the manager's own list.
   *
   * WHAT IT DELIBERATELY LEAVES OUT: the driver's earnings floor, and what it suppressed. That is the
   * driver's own decision about their own time, and handing it to the person who schedules them turns a
   * setting into something to be talked out of. The manager gets the lever that is theirs and nothing else.
   */
  rateReachFor(driverDid: string, now: number = Date.now()): { overBudget: number; ratePerKm?: number; rateLooksHigh: boolean } {
    const full = this.quietReport(driverDid, now);
    return { overBudget: full.overBudget, ratePerKm: full.ratePerKm, rateLooksHigh: full.rateLooksHigh };
  }

  private recordQuiet(driverDid: string, underMin: number, overBudget: number, now: number): void {
    if (underMin === 0 && overBudget === 0) return;
    const today = new Date(now).toISOString().slice(0, 10);
    const held = this.quietToday.get(driverDid);
    const base = held && held.day === today ? held : { day: today, belowFloor: 0, overBudget: 0 };
    this.quietToday.set(driverDid, { day: today, belowFloor: base.belowFloor + underMin, overBudget: base.overBudget + overBudget });
  }

  /* --- declining from the lock screen --- */

  /**
   * A one-shot capability to decline ONE offer, and nothing else.
   *
   * "Not now" has to work from the notification itself — a driver who must open an app to say no will simply
   * not say it, and the load sits reserved-in-spirit while someone else could have taken it. But the service
   * worker that handles that tap has no session, and giving it the driver's token would hand a background
   * script the driver's whole identity to solve a one-word problem.
   *
   * So the push carries a capability instead: unguessable, bound to a single offer, single-use, and dead when
   * the offer lapses. Leaked, it can decline one load the driver was declining anyway.
   */
  mintDeclineToken(offerId: string, now: number = Date.now()): string {
    const token = randomBytes(24).toString('hex');
    // As long as the offer itself waits (2026-11-06: a staff offer waits longer than a suggestion).
    const offer = this.offers.get(offerId);
    this.declineTokens.set(token, { offerId, expiresAt: offer ? Date.parse(offer.expiresAt) : now + OFFER_TTL_MIN * 60_000 });
    return token;
  }

  /** Redeem a decline capability. Burned on use, and refused once it (or its offer) has lapsed. */
  declineByToken(token: string, now: number = Date.now()): Offer {
    const held = this.declineTokens.get(token);
    if (!held) throw refused('NOT_FOUND', said('refuse.dispatch.thatLinkHasAlreadyBeen'));
    this.declineTokens.delete(token); // one shot, whatever happens next
    if (held.expiresAt <= now) throw refused('WINDOW_EXPIRED', said('refuse.dispatch.thatOfferHasAlreadyLapsed'));
    return this.ignore(held.offerId);
  }

  /** Driver accepts an offer → reserves the load (and its weight) for this driver. */
  claim(offerId: string, now: number = Date.now()): Offer {
    const offer = this.requireOffer(offerId);
    if (offer.status === 'expired' || new Date(offer.expiresAt).getTime() <= now) { offer.status = 'expired'; throw refused('WINDOW_EXPIRED', said('refuse.dispatch.offerHasLapsedAutoIgnored')); }
    if (offer.status !== 'pending') throw refused('INVALID_STATE', said('refuse.dispatch.offerIs', { status: codeSaid('offer', offer.status) }));
    // 2026-12-07 — kept off the road since the offer was made (an ID hold, a staff stop, a lapsed paper): nothing new is taken.
    this.fleet.assertTakesNew(offer.driverDid, 'driver', now);
    const vehicle = this.fleet.vehicleForDriver(offer.driverDid);
    if (!vehicle) throw refused('NOT_COUPLED', said('refuse.dispatch.driverIsNoLongerCoupled'));
    // 2026-12-07 — FP8 for a bag as for a load (lockFreightToDriver asks it of freight): over the shift limit, no bag is reserved.
    if (offer.kind === 'tote' && this.fleet.overHours(offer.driverDid, now)) {
      // 2026-12-18 — the shift's limit or the week's, whichever stopped it, said as such.
      throw refused('HOURS_EXCEEDED', this.fleet.overHoursSaid(offer.driverDid, now));
    }
    if (offer.weightKg > this.remainingCapacity(offer.driverDid)) throw refused('CAPACITY_EXCEEDED', said('refuse.dispatch.notEnoughRemainingCapacityFor'));
    // …and room in the hold for one more BAG. Kilos are not the binding constraint on a line-haul: a driver
    // claiming from a coffee table could reserve twenty bags of letters against a weight limit they never
    // reach, and arrive at a bus whose boot holds twelve.
    if (offer.kind === 'tote') {
      const at = this.totes.byCodeMaybe(offer.ref)?.locationId;
      if (at && this.atHubDown(at)) throw refused('INVALID_STATE', said('refuse.dispatch.hubIsDown', { hub: this.mdps.find(at)?.name ?? 'Its hub' }));
      // 2026-12-16 — the shop it stands at closed since the offer was made (E6): not reserved; offered again once it opens.
      if (at && this.atShopClosed(at, now)) throw refused('INVALID_STATE', said('refuse.dispatch.shopClosedNow', { shop: this.agents.find(at)?.shopName ?? at }));
    }
    // 2026-11-23 — a bag for another EU country: only the road route fleet's drivers carry it (step 3c), asked again here.
    if (offer.kind === 'tote') {
      const road = this.roadRefusalSaid(offer.driverDid, { kind: 'tote', ref: offer.ref });
      if (road) throw refused('FORBIDDEN', road);
    }
    if (offer.kind === 'tote' && this.remainingTotes(offer.driverDid) < 1) {
      throw refused('CAPACITY_EXCEEDED', said('refuse.dispatch.yourVehicleCarriesAllBags', { vehicleClass: vehicleKindSaid(vehicle.vehicleClass), capacity: this.toteCapacityOf(vehicle) }));
    }
    // 2026-12-08 — a big bag (hub plan part 3) needs the places of the standard bags it holds.
    if (offer.kind === 'tote' && this.remainingTotes(offer.driverDid) < this.bagPlacesFor(offer.ref)) {
      throw refused('CAPACITY_EXCEEDED', said('refuse.dispatch.bigBagNeedsPlaces', { code: offer.ref, places: this.bagPlacesFor(offer.ref), free: this.remainingTotes(offer.driverDid) }));
    }
    // S31/S32: re-check the load's required capabilities AND equipment against the driver's CURRENT vehicle —
    // coupling is re-assignable, so what held when the offer was made (suggest → vehicleCanCarry) may not hold
    // now. Without this, a driver could re-couple to an unsuitable vehicle and RESERVE the load (markClaimed)
    // only to dead-end at load time, stranding it 'claimed' for everyone else.
    const need = this.loadRequirements(offer.kind, offer.ref);
    if (
      need.capabilities.some((cap) => !vehicle[cap]) ||
      !DispatchService.hasEquipmentFor(vehicle, need.equipment) ||
      (need.bulk && !vehicle.carriesBulk) ||
      (need.fragile && !vehicle.allowsFragile)
    ) {
      throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.dispatch.yourCurrentVehicleLacksA'));
    }
    if (offer.kind === 'freight') {
      const cannot = this.workRefusalSaid(offer.driverDid, this.requireFreight(offer.ref), vehicle);
      if (cannot) throw refused('VEHICLE_MISSING_CAPABILITY', cannot);
    }
    // 2026-11-03 — a bag or a load kept cold, beside a cold load already aboard at a temperature it cannot share.
    const cold = this.coldRefusalSaid(offer.driverDid, offer.kind, offer.ref);
    if (cold) throw refused('CARGO_INCOMPATIBLE', cold);
    this.requireBorderAllows(vehicle, offer.driverDid, offer.kind, offer.ref);
    // Round 39 — a bag claimed is a bag reserved: new work, so not without the declaration of whoever answers for the driver.
    this.declarations?.assertMayCarry(offer.driverDid, now);

    if (offer.kind === 'tote') {
      // 2026-12-09 — with the road route it crosses as it stands now, kept with the claim (F2).
      this.totes.markClaimed(offer.ref, offer.driverDid, this.roadKeptFor(offer.ref));
      // A bag's road is priced HERE, exactly as a freight's is below, and for the same reason: the driver
      // agreed to the job whose distance and contents were what they were at this moment.
      this.lockToteHaul(offer.ref, vehicle);
    } else {
      const f = this.requireFreight(offer.ref);
      // FB0c — a load the minter posted for negotiation cannot be taken over the counter. The whole point of
      // marking it is that the price is not settled, so an instant claim would take it at a number nobody
      // agreed to. Refused BEFORE any mutation, and the driver is told what to do instead.
      if (commitModeOf(f) === 'negotiate') {
        throw refused('NEGOTIATION_REQUIRED', said('refuse.dispatch.thisLoadIsPostedFor'));
      }
      // FB0a — carry the offer's deadhead/loaded SPLIT into the lock, not just its sum. This breakdown is the
      // durable one (it is stamped onto the freight and is what any later market series reads), so re-deriving
      // it as "deadheadKm = the whole distance, tripKm = 0" would persist a load whose every kilometre looks
      // like empty running. The total is identical either way — only the labelling was wrong. An offer minted
      // before FB0a has no split; it falls back to the old shape and prices to the same total.
      const offerSplit = distanceSplit(offer.price);
      this.lockFreightToDriver(
        f,
        offer.driverDid,
        vehicle,
        {
          deadheadKm: offerSplit ? offerSplit.deadheadKm : offer.price?.distanceKm ?? 0,
          loadedKm: offerSplit ? offerSplit.loadedKm : 0,
        },
        undefined,
        now,
      );
    }

    offer.status = 'claimed';
    // TAKING A LOAD IS SAYING WHERE YOU ARE GOING. Both ends are known at this instant — the pickup, and
    // now the drop — and until this the network threw that away and went on matching a driver who had just
    // committed to a road against nothing at all. It never overrides what a driver said themselves, and it
    // is marked as ours so the app can say so and offer to switch it off; the whole of that restraint lives
    // in deriveLegFromLoad.
    if (offer.destLocation) {
      this.fleet.deriveLegFromLoad(offer.driverDid, {
        fromLabel: offer.pickupLabel,
        from: offer.pickupLocation,
        toLabel: offer.destLabel,
        to: offer.destLocation,
      });
    }
    // Retire the competing offers for the same load.
    for (const o of this.offers.values()) if (o.ref === offer.ref && o.offerId !== offer.offerId && o.status === 'pending') o.status = 'ignored';
    void this.events.publish(GlosEvent.Pudo.LoadClaimed, { offerId, driverDid: offer.driverDid, kind: offer.kind, ref: offer.ref, weightKg: offer.weightKg }, { source: 'pudo' }).catch(() => undefined);
    return offer;
  }

  /**
   * 2026-12-27 — why this driver takes no new load for now: a member of staff paused them for their rating (rating-review.service.ts), and
   * until when. To the driver as "you", to their office by name; whoever posted the load hears only that the driver cannot now.
   */
  private loadsPausedSaid(driverDid: string, to: 'driver' | 'office' | 'poster', now: number): Said | undefined {
    const paused = this.ratings.loadsPaused(driverDid, now);
    if (!paused) return undefined;
    if (to === 'poster') return said('refuse.fleet.driverCannotLoadNow');
    const date = dayOfMoment(paused.until);
    return to === 'office' ? said('refuse.dispatch.loadsPausedFor', { name: this.drivers.find(driverDid)?.displayName ?? '', date }) : said('refuse.dispatch.loadsPaused', { date });
  }

  private assertLoadsOpen(driverDid: string, to: 'driver' | 'office' | 'poster', now: number): void {
    const why = this.loadsPausedSaid(driverDid, to, now);
    if (why) throw refused(to === 'poster' ? 'DRIVER_OFF_ROAD' : 'REPUTATION_BELOW_FLOOR', why);
  }

  /**
   * Commit a freight to a driver: gate it, price it, stamp it, settle the shipper.
   *
   * The ONE place a freight becomes claimed, shared by the instant claim and by accepting a proposal. They
   * must not drift: every gate the counter path applies — status, loads paused by staff, the shipper's budget —
   * has to apply just as hard when a poster accepts a price, and the S31 mirror-at-claim lesson is exactly
   * that a second route to the same mutation grows its own holes if it is written twice.
   *
   * `agreedPrice` set (FB0c) means the number was NEGOTIATED, so it becomes the locked price and the computed
   * breakdown is kept only for its terms and its real distances.
   */
  private lockFreightToDriver(f: Freight, driverDid: string, vehicle: Vehicle, legs: { deadheadKm: number; loadedKm: number }, agreedPrice: number | undefined, now: number, office?: string): Freight {
    // P1 — an order under a contract goes on a truck by ONE hand: the office of the fleet it was ordered from. A claim,
    // an offer or an accepted price are other doors onto this same lock, and none of them carries an office.
    if (f.status === 'ordered') {
      if (!office || this.carrierOfOrder(f) !== office) throw refused('FORBIDDEN', said('refuse.dispatch.thisIsAnOrderUnder'));
    } else if (!(f.status === 'available' || (f.status === 'scheduled' && f.allowEarlyClaim))) {
      // Claimable when live ('available') OR when it's a scheduled load the shipper opened to early reservation.
      throw refused('INVALID_STATE', said('refuse.dispatch.freightIs', { status: codeSaid('freight', f.status) }));
    }
    // REP4 — no new load for a driver whose loads staff paused for their rating (also a stale offer, taken after the decision).
    // The office hears the driver's name; why was told it with the decision.
    this.assertLoadsOpen(driverDid, office ? 'office' : 'driver', now);
    // FP8 — over the shift limit: what is aboard is delivered, nothing new is taken. The board marks it, the offers
    // stop, and this — the one commit — refuses it, so an office cannot put a load on a driver the board would not.
    if (this.fleet.overHours(driverDid, now)) {
      // 2026-12-18 — the shift's limit or the week's, whichever stopped it, said as such.
      throw refused('HOURS_EXCEEDED', this.fleet.overHoursSaid(driverDid, now));
    }
    // 2026-12-07 — and a driver kept off the road takes on nothing new, by whichever door: the office hears the driver's name and
    // why (it was told of each already); a poster accepting a price, only that the driver cannot now. The doors a driver uses
    // themselves ask it first, in their own words. An order placed with the fleet before staff stopped it is the fleet's to
    // deliver still (W5): only a reason that keeps the driver off the road refuses it.
    this.fleet.assertTakesNew(driverDid, office ? 'office' : 'counter', now, f.status === 'ordered');
    // Round 39 — no load is taken on without the security declaration of whoever answers for the driver: their fleet's,
    // or their own when they ride for themselves. Every door onto a load comes through here.
    this.declarations?.assertMayCarry(driverDid, now);
    // The cover the sender asked for (2026-10-28): whoever answers for the driver must hold it, checked and running.
    const cover = this.coverRefusalSaid(driverDid, f, now);
    if (cover) throw refused('FORBIDDEN', cover);
    // Where road meets rail (2026-10-29): no truck is sent for a box the railway has not said is there.
    const rail = railRefusalSaid(f);
    if (rail) throw refused('INVALID_STATE', rail);
    // Air cargo still in the handler's shed (2026-10-29): no truck is sent for what customs or an agency has not released.
    const release = releaseRefusalSaid(f);
    if (release) throw refused('INVALID_STATE', release);
    // Secured air cargo (2026-10-29): only a driver whose ID was seen takes it — its security is kept by who holds it.
    const secured = this.securedRefusalSaid(driverDid, f, vehicle);
    if (secured) throw refused('FORBIDDEN', secured);
    // Live animals (2026-10-30): only on a vehicle made for them.
    const animals = animalVehicleRefusalSaid(f.liveAnimals, vehicle);
    if (animals) throw refused('FORBIDDEN', animals);
    // Built-up airline pallets (2026-11-01): only on a truck with a roller floor.
    const pallets = palletVehicleRefusalSaid(f.airPallets, vehicle);
    if (pallets) throw refused('FORBIDDEN', pallets);
    // 2026-11-03 — kept cold, beside a cold load already on this truck at a temperature the two cannot share. Every door
    // onto a load comes through here: a claim, an accepted price, an office's assignment, the day's plan.
    const cold = this.coldRefusalSaid(driverDid, 'freight', f.freightId);
    if (cold) throw refused('CARGO_INCOMPATIBLE', cold);
    // A load bigger than the vehicle's declared load space (2026-11-01): it does not fit, whatever it weighs.
    const tooBig = volumeRefusalSaid(f.volumeM3, vehicle);
    if (tooBig) throw refused('CAPACITY_EXCEEDED', tooBig);
    // FB2c — the shipper's own exclusion now BINDS, deliberately only from the moment the board can explain
    // it. Enforcing it while no screen could show it would have dropped qualifying drivers with no reason
    // given, which is the invisible exclusion the whole board exists to remove; enforcing it here, where the
    // board has already marked the row "the shipper has ruled out your body type", is just honouring what the
    // driver was told. The mirror-at-claim rule (S31): what filters a load must also refuse it.
    if (vehicle.truckSubtype && excludedByShipper(vehicle.truckSubtype, f.excludedBodies)) {
      throw refused('BODY_EXCLUDED', said('refuse.dispatch.theShipperHasRuledOut'));
    }
    // S34 — compute the price to LOCK. The market can surge afterwards and the driver can edit their profile,
    // but what is agreed at this instant never changes. Recompute against THIS vehicle's current profile
    // (defaults resolved for a legacy vehicle) and the multiplier now, over the two legs.
    const profile = this.pricingProfile(vehicle);
    const breakdown = computeFreightPrice({
      baseFee: profile.baseFee,
      ratePerKm: profile.ratePerKm,
      deadheadKm: legs.deadheadKm,
      tripKm: legs.loadedKm,
      // S34b — lock against the market at the pickup's zone AT THIS INSTANT (a rule set since the offer, or a
      // shifted pulse, is honoured here); the corridor clamp still guarantees the driver's floor and ceiling.
      multiplier: freightMultiplier(new Date(now), { min: profile.min, max: profile.max }, this.market.factorFor(f.pickupLocation, now)),
    });
    // 2026-12-23 — in the load's own money, and in the driver's where SeeBuyGet pays them in another (load-money.ts): refused
    // here, before anything changes, where there is no rate between the two.
    const paidIn = this.drivers.rateCurrencyForDriver(driverDid);
    const fixed = priceToLock(f, breakdown, agreedPrice, paidIn, this.fx);
    const earning = fixed.price;
    // S34c — the shipper's budget gate, checked BEFORE any mutation so a refused claim leaves the freight
    // untouched and available. suggest() already skips over-budget offers; this re-check catches a driver who
    // re-coupled to a pricier vehicle (or a surge) after the offer was made (the S31 mirror-at-claim lesson).
    // FB0c — it binds a NEGOTIATED price just as hard: agreeing above the budget would commit a haul nobody
    // has the money for. The proposal stays open, so the shipper can raise the cap and accept it then.
    if (f.maxSpend != null && this.shipperBill(earning, f).gross > f.maxSpend) {
      throw refused('BUDGET_EXCEEDED', said('refuse.dispatch.thisLoadSPriceNow'));
    }
    f.status = 'claimed';
    f.claimedBy = driverDid;
    // And for WHOM — the fleet, or the driver themselves — frozen for the same reason as the body below: a
    // driver who moves fleets must take none of this fleet's history with them. See Freight.carrierDid.
    f.carrierDid = this.carrierDidOf(driverDid);
    // FB4a — and WHAT took it, frozen here for the same reason the price is. Only the driver was recorded, so
    // "km moved by container chassis" could only be answered from what that driver is coupled to today: sell
    // the flatbed, buy a box van, and every haul you ever did silently changes body. A series that rewrites
    // its own history is not a series, and this one is meant to be invested against.
    f.carriedBy = { vehicleClass: vehicle.vehicleClass, truckSubtype: vehicle.truckSubtype as TruckSubtype | undefined };
    f.claimedAt = new Date(now).toISOString(); // stamp the injected clock — the no-show deadline is anchored to this
    f.priceBreakdown = fixed.breakdown;
    f.lockedPrice = earning;
    const lockedIn = moneyToLock(f, paidIn);
    if (lockedIn) f.lockedCurrency = lockedIn;
    else delete f.lockedCurrency;
    if (fixed.pay) f.driverPay = fixed.pay;
    else delete f.driverPay;
    f.priceOrigin = agreedPrice == null ? 'computed' : 'negotiated';
    f.lockedAt = f.claimedAt;
    f.driverPaid = false;
    // Settle the shipper: a diverted vendor order (shipperDid = the vendor) is billed its earning + the
    // platform fee from its prepaid balance. THREE distinct states, so an uncollected debt is never silent:
    //  - 'billed'         a known shipper whose prepaid balance covered the charge;
    //  - 'billing_failed' a known shipper whose balance fell SHORT — a real debt for a Local Admin to collect;
    //  - 'unpaid'         a bulletin freight with no shipper, or a store no sister of ours settles (it stands in a
    //                     country we only match) — settled off-platform between shipper and carrier.
    // The driver is still paid on delivery in every case — labour done is owed regardless of shipper collection.
    this.settleShipper(f, earning);
    // Its shipper was told it is on no vehicle. It is on one now, and that is said.
    this.tellOnDriver(f);
    this.freights.set(f.freightId, f);
    // 2026-11-15 — it names who receives it (the owner: "yes"): on a vehicle now, so a delivery code — where the receiver
    // can be given it, which NotificationDispatcher reads. A load paid first has its code from the payment.
    if (f.codeForReceiver && !f.escrow && !f.deliveryCode) {
      void this.events.publish(GlosEvent.Pudo.ReceiverCodeWanted, { freightId: f.freightId }, { source: 'pudo' }).catch(() => undefined);
    }
    return f;
  }

  /* ------------------------------------------------------------ FB1: the open board -- */

  /**
   * The whole market, from where the operator is standing — with every load they cannot take MARKED, not removed.
   *
   * This is the other relationship to the market. Being offered work suits an opportunistic rider, where the
   * platform's curation is a favour; SHOPPING for work suits a fixed asset with fixed costs, where the whole
   * skill is repositioning — taking the marginal load because it puts you where the good one is. A push model
   * cannot serve the second, because relevance is exactly what the operator is trying to decide for themselves.
   *
   * So none of the filters that shape suggest()/offerNear() apply here:
   *  - NO 15 km clamp. That number is right for an interruption and wrong for browsing, which is not an
   *    interruption. The radius here is the OPERATOR's, and omitting it means the whole market.
   *  - NO detour or minutes-away cap, no minEarn filter, no maxSpend filter. Those decide whether to bother
   *    someone; here the operator is already looking, and every one of them becomes a marked row instead.
   *  - Negotiate loads are IN. They are deliberately kept out of the push offers precisely so they can live here.
   *
   * A claimed load is genuinely gone and is not shown: "show everything" means every load in the market, not
   * every load that ever existed.
   */
  board(input: { driverDid?: string; from: GeoPoint; radiusKm?: number; to?: 'driver' | 'office' }, now: number = Date.now()): BoardRow[] {
    this.publishReady(now);
    this.publishReadyFreight(now);
    const vehicle = input.driverDid ? this.fleet.vehicleForDriver(input.driverDid) ?? null : null;
    const profile = vehicle ? this.pricingProfile(vehicle) : null;
    const remainingKg = input.driverDid ? this.remainingCapacity(input.driverDid) : 0;
    const loadsPaused = input.driverDid ? this.loadsPausedSaid(input.driverDid, input.to ?? 'driver', now) : undefined; // REP4 — the take's own words
    const overHours = input.driverDid ? this.fleet.overHours(input.driverDid, now) : false; // FP8
    // 2026-12-07 — kept off the road: every row says why in the take's own words — to the driver, or their office by name.
    const offRoad = input.driverDid && !this.fleet.takesNew(input.driverDid, now) ? this.fleet.notTakingSaid(input.driverDid, input.to ?? 'driver', now) : undefined;
    // Round 39 — the take refuses a load without the declaration of whoever answers for this driver: the board says so too.
    // 2026-11-29 — as a phrase where the refusal has one (the board says it in the driver's language), else its English as before.
    let declaration: string | Said | undefined = input.driverDid ? this.declarations?.carryRefusal(input.driverDid, now) : undefined;
    if (declaration && input.driverDid) {
      try {
        this.declarations?.assertMayCarry(input.driverDid, now);
      } catch (e) {
        if (e instanceof GlosError) {
          const s = declarationRefusalSaid(e);
          if (s && sayEnglish(s) === declaration) declaration = s;
        }
      }
    }
    // A radius is the operator narrowing the market. Absent, or non-positive, means they have not narrowed it.
    const radius = input.radiusKm != null && Number.isFinite(input.radiusKm) && input.radiusKm > 0 ? input.radiusKm : undefined;

    const rows: BoardRow[] = [];
    // 2026-11-13 — this driver's open prices, by load: said on the card, with the poster's price back (unusual loads, U4).
    const mineBy = new Map<string, FreightProposal>();
    if (input.driverDid) for (const p of this.proposals.values()) if (p.driverDid === input.driverDid && p.status === 'open') mineBy.set(p.freightId, p);
    for (const f of this.freights.values()) {
      if (!(f.status === 'available' || (f.status === 'scheduled' && f.allowEarlyClaim))) continue;
      const deadheadKm = round1(this.router.roadKm(input.from, f.pickupLocation));
      if (radius != null && deadheadKm > radius) continue;
      const loadedKm = round1(f.destLocation ? this.router.roadKm(f.pickupLocation, f.destLocation) : 0);

      // Priced against THIS operator's vehicle — the same B + D·R·M the offer would carry, so what the board
      // shows and what a claim locks cannot disagree. Without a vehicle there is no rate to price on, and a
      // fabricated one would be the single most misleading number on the screen.
      const price = profile
        ? computeFreightPrice({
            baseFee: profile.baseFee,
            ratePerKm: profile.ratePerKm,
            deadheadKm,
            tripKm: loadedKm,
            multiplier: freightMultiplier(new Date(now), { min: profile.min, max: profile.max }, this.market.factorFor(f.pickupLocation, now)),
          })
        : undefined;
      // The driver's own figure, in the money of the budget it is held against (2026-12-23).
      const paidIn = price && input.driverDid ? this.drivers.rateCurrencyForDriver(input.driverDid) : undefined;
      const priced = price ? inLoadMoney(f, price.total, paidIn, this.fx) : undefined;
      const ownMoney = ownMoneyOf(f);
      // …and where there is no rate between the two, what the take would answer — save a price named and paid between the two of them.
      const noRate = price && priced == null && !(f.settlement === 'between_parties' && commitModeOf(f) === 'negotiate') ? said('refuse.dispatch.noRateForThisLoad', { load: ownMoney!, driver: paidIn! }) : undefined;
      const blockers = blockersFor(
        {
          weightKg: f.weightKg,
          fragile: f.fragile,
          bulk: f.bulk,
          requiredCapabilities: f.requiredCapabilities ?? [],
          requiredEquipment: f.requiredEquipment ?? [],
          excludedBodies: f.excludedBodies,
          maxSpend: f.maxSpend,
          derivedBody: bodyOf(f).body,
          indivisible: f.indivisible,
        },
        vehicle,
        // Gross, like the gate it mirrors: the board marks a load as over the shipper's budget, and it must
        // mark exactly the loads the claim would refuse. Two different figures against one cap is how a
        // board tells an operator a load is takeable and the claim then says it is not.
        {
          remainingKg,
          loadsPaused,
          overHours,
          offRoad,
          declaration,
          // 2026-11-29 — each as its phrase (the English is the same), so the board says it in the driver's language.
          cover: input.driverDid ? this.coverRefusalSaid(input.driverDid, f, now) : undefined,
          rail: railRefusalSaid(f),
          release: releaseRefusalSaid(f),
          secured: input.driverDid ? this.securedRefusalSaid(input.driverDid, f, vehicle) : undefined,
          // 2026-11-03 — kept cold at a temperature the cold loads aboard cannot share: the take's own words.
          cold: input.driverDid ? this.coldRefusalSaid(input.driverDid, 'freight', f.freightId) : undefined,
          animals: animalVehicleRefusalSaid(f.liveAnimals, vehicle),
          pallets: palletVehicleRefusalSaid(f.airPallets, vehicle),
          // 2026-11-13 — the people or equipment an end leaves for the driver, or a long item and a short load space.
          work: input.driverDid ? this.workRefusalSaid(input.driverDid, f, vehicle) : undefined,
          volume: volumeRefusalSaid(f.volumeM3, vehicle),
          volumeUnknown: f.volumeM3 && vehicle && vehicle.volumeM3 == null ? said('board.volumeUnknown', { volume: numberShown(String(f.volumeM3), f.volumeM3) }) : undefined,
          noRate,
          indicativeCharge: priced == null ? undefined : this.shipperBill(priced, f).gross,
          // The road, as drivers reported it.
          //
          // A HEIGHT IS PASSED AT LAST, and only when BOTH halves are known. What matters at a bridge is
          // the load PLUS the deck it stands on — a 4.0 m load is 5.2 m on a flatbed and 4.4 m on a
          // lowboy — and for years neither number existed, so this passed nothing and the map answered
          // HEIGHT_UNKNOWN against every height limit. That was the truth, and it was also the reason a
          // 40ft high-cube booked exactly like a standard box.
          //
          // Now a vehicle may declare its DECK and a load its HEIGHT, and the sum goes to the map. Either
          // one missing still yields undefined, which still answers HEIGHT_UNKNOWN: half of a sum is not
          // a smaller answer, it is no answer, and passing the load height alone would clear a load that
          // does not fit — the precise silent pass this whole feature exists to refuse.
          routeBlockers: this.constraints.checkRoute({
            from: f.pickupLocation,
            to: f.destLocation,
            totalHeightM: vehicle?.deckM != null && f.heightM != null ? Math.round((vehicle.deckM + f.heightM) * 100) / 100 : undefined,
            grossWeightKg: f.weightKg,
            hazmat: (f.requiredCapabilities ?? []).includes('hazmat'),
          }).concat(
            // CA6 — what the law says about this vehicle carrying this load, marked like any other reason it
            // cannot. The BORDER half needs the vehicle (cabotage is about the plates, a limit about the
            // axles); the BOND half is about the carrier and is asked whether or not anything is coupled.
            (input.driverDid
              ? [...(vehicle ? this.borderRefusals(vehicle, input.driverDid, this.wrapFreight(f)) : []), ...(this.bondRefusal(input.driverDid, this.wrapFreight(f)) ? [this.bondRefusal(input.driverDid, this.wrapFreight(f))!] : [])]
              : []
            ).map((r) => blockerOf('physical', r.code, r.said ?? r.message)),
          ),
        },
      );
      // 2026-11-26 — a load paid upfront in euros: connect Mollie before naming a price, or be paid the country's way.
      const mollieFirst = input.driverDid && f.escrow ? this.prepaid?.mollieFirst?.(f, input.driverDid) : undefined;
      rows.push({
        freightId: f.freightId,
        ...(ownMoney ? { currency: ownMoney } : {}),
        ...(f.settlement === 'between_parties' ? { paidByShipper: true } : {}),
        ...(mollieFirst ? { mollieFirst } : {}),
        ...this.shipperUnpaidOf(f, now),
        code: f.code,
        description: f.description,
        pickupLabel: f.pickupLabel,
        pickupLocation: f.pickupLocation,
        destLabel: f.destLabel,
        destLocation: f.destLocation,
        // 2026-12-25 — the door's receiving hours, and whether it is open now: known before the load is taken.
        ...((door) => (door ? { destDoor: door } : {}))(this.doorAtStop(f, now)),
        weightKg: f.weightKg,
        ...packingView(f, false),
        cargoClass: f.cargoClass,
        natureCode: f.natureCode,
        dimensionsCm: f.dimensionsCm,
        indivisible: f.indivisible,
        bodyDerived: bodyOf(f),
        bodyHint: f.bodyHint,
        commitMode: commitModeOf(f),
        ...(workViewOf(f.work, f.dimensionsCm) ? { work: workViewOf(f.work, f.dimensionsCm) } : {}),
        ...(mineBy.get(f.freightId) ? { mine: this.mineOf(mineBy.get(f.freightId)!, f) } : {}),
        scheduledPickupAt: f.scheduledPickupAt,
        deadheadKm,
        loadedKm,
        totalKm: round1(deadheadKm + loadedKm),
        price,
        earningsPerKm: earningsPerKm(price),
        canTake: takeable(blockers),
        blockers,
        ...(f.instructions?.deliveryWindow ? { deliveryWindow: f.instructions.deliveryWindow } : {}),
        // Y2 — a box going home, and whether there is anything in it. A haulier deciding on a run wants
        // both: an empty box is real work with no cargo, and the tare is why a bike cannot take it.
        ...(f.containerNo ? { containerNo: f.containerNo } : {}),
        ...(f.emptyRun ? { emptyRun: true } : {}),
        // BL1 — said on the board, because a driver who cannot take it is entitled to know why before
        // tapping it, and one who has just been licensed should see the work that licence is for.
        ...(f.bonded ? { bonded: true, bondCountry: f.bondCountry } : {}),
        ...(f.coverRequired ? { coverRequired: true } : {}),
      });
    }

    // Sorted by what the money is worth per kilometre TURNED, empty run included — a 200 km haul reached by
    // 180 km of deadhead is a worse job than a 40 km haul at the door, and proximity sorting answers the
    // platform's question rather than the operator's. Rows with no computable rate sink rather than float:
    // an unsortable row must never lead the board. Nearest first among them, as the only honest fallback.
    return rows.sort((a, b) => (b.earningsPerKm ?? -1) - (a.earningsPerKm ?? -1) || a.deadheadKm - b.deadheadKm);
  }

  /**
   * FB3b — the market as a stranger sees it: no account, no vehicle, no session.
   *
   * A different question from board()'s, which is why it is a different method and a different row rather
   * than a filtered one. board() answers "can I take this", and needs a vehicle to judge against. This
   * answers "what work is there here, and what would I need to do it" — the question asked by someone
   * deciding whether to buy a flatbed, or whether the corridor they are thinking of moving to has a market
   * worth moving for. User, 2026-08-30: not just a driver, also someone planning to live and work abroad.
   *
   * Two things follow, and they pull in opposite directions.
   *
   * The WORK is published in full — weight, body needed, equipment, both distances, the money — because that
   * is the data an entrepreneur cannot get anywhere else and the whole reason the network should give it
   * away. The LOAD is not located: a coarse town, a pin rounded to about 5 km, and no code, label or
   * description at all. A public board that named the shop would be a standing, anonymous, searchable
   * inventory of valuable goods with dates against them, and nothing about the investment question needs it.
   *
   * Money is INDICATIVE and says so in the payload. Every price on the driver's board is computed against
   * that driver's own rate card; an anonymous caller has none, so this uses the rates of the company of the
   * country the load is picked up in, in its money (2026-10-25 — it used the network's defaults, in no
   * country's money). It is the same computeFreightPrice the offer uses — the same arithmetic, a different
   * rate card — so the public figure and a real offer can never diverge in method, only in whose rate it is.
   */
  publicMarket(input: { from: GeoPoint; radiusKm?: number }, now: number = Date.now()): MarketRow[] {
    this.publishReady(now);
    this.publishReadyFreight(now);
    const radius = input.radiusKm != null && Number.isFinite(input.radiusKm) && input.radiusKm > 0 ? input.radiusKm : undefined;

    const rows: MarketRow[] = [];
    for (const f of this.freights.values()) {
      if (!(f.status === 'available' || (f.status === 'scheduled' && f.allowEarlyClaim))) continue;
      const deadheadKm = round1(this.router.roadKm(input.from, f.pickupLocation));
      if (radius != null && deadheadKm > radius) continue;
      const loadedKm = round1(f.destLocation ? this.router.roadKm(f.pickupLocation, f.destLocation) : 0);
      // Whose rates: the company of the country the load is picked up in (unknown, the network's own, as everywhere).
      const company = this.entities.forJurisdiction(f.pickupCountry ?? NETWORK_JURISDICTION);
      const rates = company ? this.entities.amountsFor(company.entityId) : undefined;
      const price = rates?.currency
        ? computeFreightPrice({
            baseFee: rates.freightBaseFee,
            ratePerKm: rates.freightPerKm,
            deadheadKm,
            tripKm: loadedKm,
            multiplier: freightMultiplier(new Date(now), { min: REFERENCE_PROFILE.min, max: REFERENCE_PROFILE.max }, this.market.factorFor(f.pickupLocation, now)),
          })
        : undefined;
      rows.push({
        area: nearestPlace(f.pickupLocation, 60, f.pickupCountry)?.name,
        destArea: f.destLocation ? nearestPlace(f.destLocation, 60, f.destCountry)?.name : undefined,
        pickupAbout: coarsePoint(f.pickupLocation),
        weightKg: f.weightKg,
        cargoClass: f.cargoClass,
        natureCode: f.natureCode,
        indivisible: f.indivisible,
        bodyDerived: bodyOf(f),
        requiredEquipment: f.requiredEquipment?.length ? f.requiredEquipment : undefined,
        requiredCapabilities: f.requiredCapabilities?.length ? f.requiredCapabilities : undefined,
        deadheadKm,
        loadedKm,
        totalKm: round1(deadheadKm + loadedKm),
        scheduledPickupAt: f.scheduledPickupAt,
        ...(price && rates?.currency ? { indicativeTotal: price.total, indicativePerKm: earningsPerKm(price), currency: rates.currency } : {}),
      });
    }

    // Sorted exactly as the driver's board is — by what the work is worth per kilometre TURNED. The public
    // page is read to decide where the good corridors are, and proximity sorting would answer a question
    // nobody browsing a market from another country is asking.
    return rows.sort((a, b) => (b.indicativePerKm ?? -1) - (a.indicativePerKm ?? -1) || a.deadheadKm - b.deadheadKm);
  }

  /**
   * FB4 — the market series around a point: what was asked for, against what moved.
   *
   * Geography is applied to the LOAD's own pickup, not to anybody's vehicle, so the same question can be
   * asked about a city nobody involved has ever been to. Omit the radius and it is the whole network — which
   * is the honest default for "how much flatbed work is there", a question with no natural centre.
   *
   * The window is the caller's, and it is echoed back in the answer: a kilometre count means nothing without
   * the period it accrued over, and "yearly km" is a rate a reader has to be able to check.
   */
  marketSeries(input: { from?: GeoPoint; radiusKm?: number; since: number; until: number }): MarketSeries {
    const radius = input.radiusKm != null && Number.isFinite(input.radiusKm) && input.radiusKm > 0 ? input.radiusKm : undefined;
    const near = (f: Freight) => !input.from || radius == null || this.router.roadKm(input.from, f.pickupLocation) <= radius;
    // P1 — an order under a contract was never offered to anybody: counting it would invent demand the market did not
    // have, and publish whose lanes a fleet works.
    const scoped = this.freightsSince(input.since).filter((f) => !this.isPrivateOrder(f) && near(f));
    return buildSeries(scoped, { from: input.since, to: input.until }, (a, b) => this.router.roadKm(a, b));
  }

  /**
   * Who carried on one lane. The lane is named by its two ENDS, the same way the series names it.
   *
   * Returns dids and counts; resolving a did to a trading name and a public handle belongs to the caller,
   * which already holds the fleet register and the handle directory. Keeping that out of here is what
   * stops a dispatch service growing two more dependencies for one read.
   */
  laneCarriage(input: { from: string; to: string; since: number; until: number }): ReturnType<typeof carriersOn> {
    // The driver registry is here and not in market-series, so the resolver is passed in: a driver who
    // drives for a fleet attributes to the fleet, and one who drives for themselves to themselves.
    const fleetOf = (driverDid: string): string | undefined => {
      try {
        return this.drivers.get(driverDid).managerDid ?? undefined;
      } catch {
        return undefined;
      }
    };
    return carriersOn(this.freightsSince(input.since).filter((f) => !this.isPrivateOrder(f)), input.from, input.to, { from: input.since, to: input.until }, fleetOf);
  }

  /* ------------------------------------------------- FB0c: negotiate before commit -- */

  /**
   * A driver's price for a load posted 'negotiate'.
   *
   * A proposal reserves NOTHING. The load stays open to every other driver and to every other proposal until
   * a poster accepts one — which is the honest reading of "negotiate": the shipper is shopping, and a
   * proposal that quietly held the load would turn the first bid into a claim by another name.
   *
   * `from` is required rather than optional so the accepted haul records a REAL deadhead. Defaulting an
   * unknown empty run to zero would flatter every negotiated job in the market series (FB0a's rule: never
   * invent a split), and the driver's app already reports its position.
   */
  /**
   * 2026-11-13 — WHY THIS DRIVER CANNOT DO THE WORK A LOAD NAMES (unusual loads, U1/U3), in their words — or undefined. Only a
   * gap limits: the helpers they said work with them, the tail-lift and pallet jack on their vehicle; and a long item against a
   * load space whose length is known.
   */
  private workRefusal(driverDid: string, f: Freight, vehicle: Vehicle | null | undefined): string | undefined {
    const s = this.workRefusalSaid(driverDid, f, vehicle);
    return s ? sayEnglish(s) : undefined;
  }

  /** 2026-11-29 — the same, as a phrase, for a refusal said in the app's language. */
  private workRefusalSaid(driverDid: string, f: Freight, vehicle: Vehicle | null | undefined): Said | undefined {
    if (!f.work && !f.dimensionsCm) return undefined;
    let helpers = 0;
    try {
      helpers = this.drivers.get(driverDid).helpers ?? 0;
    } catch {
      // no driver record: works alone
    }
    const long = marksOf(f.work, f.dimensionsCm).includes('long') && f.dimensionsCm?.length ? Math.max(...f.dimensionsCm) : undefined;
    return cannotDoSaid(f.work, bringsOf(helpers, vehicle?.equipment), long, vehicle?.loadLengthM);
  }

  propose(input: { freightId: string; driverDid: string; from: GeoPoint; price: number; note?: string }, now: number = Date.now()): FreightProposal {
    const f = this.requireFreight(input.freightId);
    if (commitModeOf(f) !== 'negotiate') throw refused('INVALID_STATE', said('refuse.dispatch.thisLoadIsTakenAt'));
    if (!(f.status === 'available' || (f.status === 'scheduled' && f.allowEarlyClaim))) throw refused('INVALID_STATE', said('refuse.dispatch.freightIs', { status: codeSaid('freight', f.status) }));
    if (!Number.isFinite(input.price) || input.price <= 0) throw refused('INVALID_INPUT', said('refuse.dispatch.nameAPriceAboveZero'));
    // Gate the driver the same way the board does, so a proposal cannot be made by someone who could never be
    // accepted — a shipper reading bids they are not allowed to take is worse than an empty list.
    // 2026-12-07 — and not by a driver kept off the road: a price nobody could accept is not put in front of the poster.
    this.fleet.assertTakesNew(input.driverDid, 'driver', now);
    const vehicle = this.fleet.vehicleForDriver(input.driverDid);
    if (!vehicle) throw refused('NOT_COUPLED', said('refuse.dispatch.coupleToAVehicleBefore'));
    // The same capacity and capability checks acceptance makes, asked at the door. Found in the browser pass:
    // a driver on a bike offered a price on 600 kg, and the shop only learned it could never be taken when it
    // pressed Accept. An offer that can never be accepted is refused to the person who could fix it — the
    // driver — rather than delivered to the person who cannot. Accept still re-checks: coupling can change.
    if (f.weightKg > this.remainingCapacity(input.driverDid)) {
      throw refused('CAPACITY_EXCEEDED', said('refuse.dispatch.yourVehicleHasNoRoom'));
    }
    const need = this.loadRequirements('freight', f.freightId);
    if (
      need.capabilities.some((cap) => !vehicle[cap]) ||
      !DispatchService.hasEquipmentFor(vehicle, need.equipment) ||
      (need.bulk && !vehicle.carriesBulk) ||
      (need.fragile && !vehicle.allowsFragile)
    ) {
      throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.dispatch.yourVehicleLacksSomethingThis'));
    }
    // 2026-11-13 — and the work it names: what an end leaves for the driver to bring (unusual loads, U1).
    const cannot = this.workRefusalSaid(input.driverDid, f, vehicle);
    if (cannot) throw refused('VEHICLE_MISSING_CAPABILITY', cannot);
    // 2026-11-03 — and not beside a cold load aboard at a temperature it cannot share: the accept would refuse it.
    const cold = this.coldRefusalSaid(input.driverDid, 'freight', f.freightId);
    if (cold) throw refused('CARGO_INCOMPATIBLE', cold);
    this.requireBorderAllows(vehicle, input.driverDid, 'freight', f.freightId);
    // 2026-12-23 — a load SeeBuyGet pays for, in another money than this driver's, with no rate between the two: the accept would refuse it.
    requireRate(f, this.drivers.rateCurrencyForDriver(input.driverDid), this.fx);
    this.assertLoadsOpen(input.driverDid, 'driver', now);

    // One live proposal per driver per load: a driver changing their mind REPLACES their number rather than
    // stacking a second one, so a poster never has to guess which of two bids from the same person is current.
    for (const p of this.proposals.values()) {
      if (p.freightId === f.freightId && p.driverDid === input.driverDid && p.status === 'open') {
        p.status = 'withdrawn';
        p.decidedAt = new Date(now).toISOString();
        this.proposals.set(p.proposalId, p);
      }
    }
    const proposal: FreightProposal = {
      proposalId: `prp_${randomBytes(5).toString('hex')}`,
      freightId: f.freightId,
      driverDid: input.driverDid,
      price: Math.round(input.price * 100) / 100,
      note: input.note,
      deadheadKm: this.router.roadKm(input.from, f.pickupLocation),
      loadedKm: f.destLocation ? this.router.roadKm(f.pickupLocation, f.destLocation) : 0,
      status: 'open',
      createdAt: new Date(now).toISOString(),
    };
    this.proposals.set(proposal.proposalId, proposal);
    return proposal;
  }

  /**
   * THE MONEY A POSTER SETS A BUDGET IN: its company’s. A business carries its own (where it stands decides it); a shop’s
   * is its sister’s; a store’s is its sister’s; a fleet’s is the company that settles work in it. None where no company of
   * ours settles the poster — a country we only match in — and none for a load nobody posted.
   */
  /**
   * The money a load's prices are in: its poster's — or, for a person (2026-11-13), the company paid first, or the pickup country's.
   * 2026-12-23 — a load billed to a store's balance first: in that balance's money, whoever typed the load in and wherever it is taken over.
   */
  private postedCurrencyFor(input: { postedByDid?: string; shipperDid?: string; sellerEntityId?: string; betweenParties?: boolean; pickupCountry?: string }): string | undefined {
    const billed = input.shipperDid && this.vendors.has(input.shipperDid) ? this.vendors.currencyOf(this.vendors.get(input.shipperDid)) : undefined;
    if (billed) return billed;
    const poster = this.posterCurrencyOf(input.postedByDid);
    if (poster) return poster;
    if (input.sellerEntityId) return this.entities.find(input.sellerEntityId)?.currency;
    return input.betweenParties && input.pickupCountry ? catalogueEntry(input.pickupCountry.toUpperCase())?.currency : undefined;
  }

  posterCurrencyOf(did: string | undefined): string | undefined {
    if (!did) return undefined;
    const entity = this.entities.byDid(did);
    if (entity) return entity.currency;
    if (this.agents.find(did)) return this.agents.amountsOf(did).currency;
    const store = this.vendors.byDid(did);
    if (store) return this.vendors.currencyOf(store);
    // A fleet's office, or nobody we know: the company that settles a fleet's work, or none.
    return this.drivers.rateCurrencyOf({ managerDid: did });
  }

  /**
   * FB2b — the loads THIS shop posted, newest first, each with how many prices are waiting.
   *
   * Owner-scoped at the source rather than by filtering the public list: a screen that filters someone
   * else's data has already received it, and the register epic's data-firewall lesson was exactly this.
   * Matches on postedByDid OR shipperDid — usually the same party, but a counter booking has a shop that
   * posted it and no shipper at all, and a diverted vendor order has a shipper who never touched a counter.
   */
  postedBy(did: string, now: number = Date.now(), which: 'all' | 'recent' = 'all', reader: LoadReader = 'party'): PostedFreightRow[] {
    if (!did) return [];
    const open = this.openProposalCounts();
    // 2026-11-29 — 'recent' leaves out the loads in the archive (done for 60 days): what a list shows first.
    // 2026-12-08 — as its sender reads it unless staff ask: no name of the staff who decided its claim or answered for it.
    return (which === 'all' ? this.freightsOfPoster.all(did) : this.freightsOfPoster.of(did))
      .filter((f) => !f.rejoinedInto && (f.postedByDid === did || f.shipperDid === did))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((f) => postedRowShown(this.postedRowOf(f, open.get(f.freightId) ?? 0, now), reader));
  }

  /** One load by its id, archived or not — nothing where there is none. (`listFreight` gives only what is not archived.) */
  findFreight(freightId: string | undefined): Freight | undefined {
    return freightId ? this.freights.get(freightId) : undefined;
  }

  /** Archive now what is done for the age — the timer does this by itself; a test and a start-up call it with a clock. */
  archiveNow(now?: number, ageMs?: number): number {
    return this.freights.archiveNow(now, ageMs);
  }

  /** How many of this party's loads are in the archive, and so not among the recent ones. */
  postedOlderCount(did: string): number {
    if (!did) return 0;
    return this.freightsOfPoster.archivedFold('count', did, (old) => old.filter((f) => !f.rejoinedInto).length);
  }

  /** One load this party posted, by its id — archived or not — as its list shows it. Nothing when it is not theirs. */
  postedOne(did: string, freightId: string, now: number = Date.now(), reader: LoadReader = 'party'): PostedFreightRow | undefined {
    const f = this.freights.get(freightId);
    if (!did || !f || f.rejoinedInto || !(f.postedByDid === did || f.shipperDid === did)) return undefined;
    return postedRowShown(this.postedRowOf(f, this.openProposalCounts().get(freightId) ?? 0, now), reader);
  }

  /** How many of the loads this party posted were delivered, whenever that was. */
  postedDeliveredCount(did: string): number {
    if (!did) return 0;
    const done = (f: Freight) => !f.rejoinedInto && f.status === 'delivered';
    return this.freightsOfPoster.of(did).filter(done).length + this.freightsOfPoster.archivedFold('delivered', did, (old) => old.filter(done).length);
  }

  private openProposalCounts(): Map<string, number> {
    const open = new Map<string, number>();
    for (const p of this.proposals.values()) {
      if (p.status === 'open') open.set(p.freightId, (open.get(p.freightId) ?? 0) + 1);
    }
    return open;
  }

  private postedRowOf(f: Freight, openProposals: number, now: number): PostedFreightRow {
    return {
        freightId: f.freightId,
        code: f.code,
        ...(f.held ? { held: f.held } : {}),
        ...(f.fiscalCodes?.length ? { fiscalCodes: fiscalCardOf(f.fiscalCodes, now), fiscalCompliance: fiscalComplianceOf(f.fiscalCodes) } : {}),
        // 2026-12-09 — S7: the sender's word still to give, in one tap.
        ...(fiscalWordPending(f) ? { fiscalWordAwaited: true } : {}),
        description: f.description,
        destLabel: f.destLabel,
        weightKg: f.weightKg,
        status: f.status,
        commitMode: commitModeOf(f),
        ...(f.postedCurrency ? { currency: f.postedCurrency } : {}),
        maxSpend: f.maxSpend,
        scheduledPickupAt: f.scheduledPickupAt,
        createdAt: f.createdAt,
        openProposals,
        ...this.untakenSaid(f, openProposals, now),
        ...(f.onBehalfOf ? { onBehalfOf: f.onBehalfOf } : {}),
        ...(f.partOf ? { partOf: f.partOf } : {}),
        ...(this.outsideWindowOf(f) ? { outsideWindow: this.outsideWindowOf(f) } : {}),
        ...(this.plannedAboutOf(f) ? { plannedAbout: this.plannedAboutOf(f) } : {}),
        ...(this.leftOutOf(f) ? { leftOut: this.leftOutOf(f) } : {}),
        ...(this.lateOf(f, now) ? { runningLate: this.lateOf(f, now) } : {}),
        ...(f.deliveryTiming ? { deliveryTiming: f.deliveryTiming } : {}),
        ...(f.contract ? { contract: f.contract, deliverOn: f.deliverOn, ...(f.orderRef ? { orderRef: f.orderRef } : {}) } : {}),
        agreedPrice: f.lockedPrice,
        pickedUpAt: f.pickedUpAt,
        deliveredAt: f.deliveredAt,
        receiverName: f.proofOfDelivery?.receiverName,
        // D9 — what the receiver found not as the note says, at the handover.
        ...(f.proofOfDelivery?.exceptions?.length ? { exceptions: exceptionViewsOf(f) } : {}),
        cancelledAt: f.cancelledAt,
        // A load bringing a store's parcel home is never simply withdrawn: the store raises its most, or sends it to a shop.
        canCancel: !f.bringsBack && !f.deliversParcel && (f.status === 'scheduled' || f.status === 'available' || f.status === 'claimed'),
        ...(f.deliveryAttempts?.length ? { attempts: f.deliveryAttempts } : {}),
        // Refused at the door (the user, 2026-10-27): by when the sender decides, what it decided, and where "back" is.
        ...(f.refusal ? { refusal: f.refusal, canDecideRefusal: (f.status === 'in_transit' || (f.status === 'delivered' && Boolean(f.refusal.part))) && !f.refusal.decision, pickupLabel: f.pickupLabel } : {}),
        ...(f.returnOf ? { returnOf: f.returnOf } : {}),
        ...(f.bringsBack ? { bringsBack: f.bringsBack } : {}),
        // A match (2026-10-27): the poster pays the driver directly — and, once the driver says so, that it was paid.
        ...(f.settlement === 'between_parties' ? { paysDriverDirect: true } : {}),
        ...(f.paidDirect ? { paidDirect: f.paidDirect } : {}),
        ...(f.notPaidDirect && !f.paidDirect ? { notPaidDirect: f.notPaidDirect, ...(f.paidDirectAnswer ? { paidDirectAnswer: f.paidDirectAnswer } : { canAnswerNotPaid: true }) } : {}),
        // Made by this business, or by the one the load was sent to (under a term that passed it the risk).
        ...(f.claim ? { claim: { ...f.claim, by: this.claimRaisedBy(f) } } : {}),
        canClaim: f.status === 'delivered' && !f.claim && (f.deliveredAt ? Date.now() - new Date(f.deliveredAt).getTime() <= FREIGHT_CLAIM_WINDOW_DAYS * 86_400_000 : true),
        // FP6 — the link to hand on, who is carrying it, and the verdict.
        ...(f.trackingKey ? { trackingKey: f.trackingKey, trackingUrl: trackingUrlOf(f.trackingKey) } : {}),
        // Reloaded onto another of the carrier's vehicles after a breakdown: the driver and the vehicle carrying it now.
        ...(f.carriage ? { carrier: carrierNow(f, this.driverNameOf(f.carriage.driverDid)) } : {}),
        // 2026-11-15 — who has it now, by the company we contract with and the kind of vehicle (plan R1).
        ...this.nowWithOf(f),
        ...(f.rating ? { rating: { stars: f.rating.stars, issues: f.rating.issues, at: f.rating.at } } : {}),
        canRate: f.status === 'delivered' && Boolean(f.claimedBy) && (f.deliveredAt ? Date.now() - new Date(f.deliveredAt).getTime() <= FREIGHT_RATING_WINDOW_DAYS * 86_400_000 : true),
        ...(f.incoterm ? { incoterm: f.incoterm, claimant: riskBearerOf(f.incoterm) } : {}),
        ...(f.namedPlace ? { namedPlace: f.namedPlace } : {}),
        ...(f.handBacks?.length ? { handBacks: f.handBacks.map((h) => ({ reason: h.reason, at: h.at })) } : {}),
        // FP7 — box 13, and whether it is still the sender's to rewrite or only to add to.
        ...(instructionsViewOf(f) ? { instructions: instructionsViewOf(f) } : {}), ...(workViewOf(f.work, f.dimensionsCm) ? { work: workViewOf(f.work, f.dimensionsCm) } : {}),
        ...(f.reservations ? { reservations: { note: f.reservations.note, at: f.reservations.at, ...(f.reservations.answer ? { answer: f.reservations.answer } : {}) } } : {}),
        ...(f.escrow ? { escrow: true } : {}),
        ...this.holdOf(f.freightId),
        ...(f.deliveryCode && !['delivered', 'cancelled'].includes(f.status) ? { deliveryCode: f.deliveryCode, ...(f.posterConfirmedAt ? { arrivedSaid: true } : {}), ...(f.codeMailBouncedAt && f.receiverEmail && !f.posterConfirmedAt ? { codeMailBounced: { to: f.receiverEmail, at: f.codeMailBouncedAt } } : {}) } : {}),
        ...(f.payHold ? { awaitingPayment: f.payHold.until } : {}),
        instructionsMode: f.status === 'scheduled' || f.status === 'available' || f.status === 'claimed' ? 'edit' : f.status === 'in_transit' ? 'amend' : 'none',
        // 2026-12-22 — our label on each package, and whether the sender may still change that (until the goods are taken over).
        ...(f.labelled ? { labelled: true } : {}),
        ...(labelsOpen(f) ? { labelsOpen: true } : {}),
        ...(markingOf(f) ? { marking: markingOf(f) } : {}),
        ...packingView(f, true),
        ...(namedReceiverOf(f) ? { receiverNamed: namedReceiverOf(f) } : {}),
        // 2026-12-24 — its own packing list, attached; and the labels scanned as the goods changed hands.
        ...(f.ownPackingList ? { ownPackingList: ownPackingListOf(f) } : {}),
        ...(f.scans ? { scans: f.scans } : {}),
        ...(f.countedAtPickup !== undefined && !f.airTerminal ? { countedAtPickup: f.countedAtPickup } : {}),
        // Round 14 — at a border post, cleared it, at a hub; crossing a border, when it is expected.
        // Held by an authority on the road, as its driver said.
        ...(this.heldByAuthority(f) ? { heldByAuthority: this.heldByAuthority(f) } : {}),
        ...this.passageFacts(f, now),
        // 2026-12-23 — the photographs its note names, whether its driver can be written to, and that it is later than it should be.
        ...(loadPhotosOf(f).length ? { photos: loadPhotosOf(f) } : {}),
        ...(chatWithCarrierOpen(f, now) && this.senderDidOf(f) !== f.claimedBy ? { canMessage: true } : {}),
        ...this.lateSaid(f, now),
        // Round 15 — its seals, and what became of each.
        ...(this.seals?.of(f.freightId).length ? { seals: this.seals.views(f.freightId) } : {}),
        // Round 25 — its cold chain broken on the road: the reading that broke it, when, and whether we heard of it late.
        ...(coldChainBreachOf(f) ? { coldChainBroken: coldChainBreachOf(f) } : {}),
        // 2026-11-03 — kept cold: the range it is kept in, the business's own or the usual 2–8 °C, and whether it gave it.
        ...(bandOf(f) ? { keptBetween: { ...bandOf(f)!, own: Boolean(f.tempRange) } } : {}),
    };
  }

  /**
   * FP7 — the sender's instructions, after posting. Until the goods are taken over the box is the sender's to
   * rewrite. Once on the road it can only be ADDED to — a subsequent instruction with its own time, as the
   * CMR does it — so the note shows what the driver was told and when. The driver holding the load is told.
   */
  /**
   * THE SENDER ANSWERS THE CARRIER'S RESERVATIONS (CMR Art. 8(2): "Such reservations shall not bind the sender unless he
   * has expressly agreed to be bound by them in the consignment note"). Agreed, or disputed in its own words — once,
   * from its own sign-in, as every party here gives one answer to a word said against it.
   */
  answerReservations(freightId: string, byDid: string, input: { agreed: boolean; note?: string }, byName: FloorHand, now = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (!f.reservations) throw refused('INVALID_STATE', said('refuse.dispatch.theCarrierWroteNoReservations'));
    if (f.reservations.answer) throw refused('INVALID_STATE', said(f.reservations.answer.agreed ? 'refuse.dispatch.youAlreadyAgreedReservations' : 'refuse.dispatch.youAlreadyDisputedReservations'));
    const note = input.note?.trim().slice(0, 500);
    if (!input.agreed && (!note || note.length < 3)) throw refused('FIELD_REQUIRED', said('refuse.dispatch.sayWhyYouDisputeThem'), { field: 'note' });
    // 2026-12-08 — whose side answered is kept with the name (the sign-in's, never typed): the sender's copy says "SeeBuyGet
    // staff" where staff answered for it, never their name (load-shown.ts).
    const hand = handOf(byName);
    f.reservations = { ...f.reservations, answer: { agreed: input.agreed, ...(note ? { note } : {}), by: hand.name.slice(0, 80) || byDid, ...(hand.byStaff ? { byStaff: true } : {}), at: new Date(now).toISOString() } };
    this.freights.set(f.freightId, f);
    return f;
  }

  /**
   * 2026-11-23 — A NEW CODE FROM THE SENDER (fiscal-codes.ts): Romania's UIT or Bulgaria's UTN that ran out, or was wrong, replaced
   * until the goods are delivered, or the word that none is needed; what it replaces is kept. The driver holding it is told.
   */
  setFiscalCodes(freightId: string, byDid: string, byName: string, input: FiscalCodesInput, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (!['scheduled', 'available', 'ordered', 'claimed', 'in_transit'].includes(f.status)) throw refused('INVALID_STATE', said('refuse.dispatch.freightIsItsCodesAre', { status: codeSaid('freight', f.status) }));
    // 2026-12-09 — S7: the sender's word alone, on the codes the load carries — a load staff made waits for it. Given once.
    if (!input.ro && !input.bg && input.indemnity === true && f.fiscalCodes?.length && !f.fiscalIndemnity) {
      f.fiscalIndemnity = fiscalIndemnityFor(input, f.fiscalCodes, { now, by: byName });
      this.freights.set(f.freightId, f);
      return f;
    }
    const next = fiscalCodesFor(input, { pickupCountry: f.pickupCountry, destCountry: f.destCountry, weightKg: f.weightKg }, { now, by: byName }, false);
    if (!next.length) throw refused('FIELD_REQUIRED', said('refuse.dispatch.giveTheCodeOfRomania'), { field: 'fiscalCodes' });
    // 2026-11-24 — a new code is certified again, as the first was.
    const indemnity = fiscalIndemnityFor(input, next, { now, by: byName });
    const replaced = (f.fiscalCodes ?? []).filter((c) => next.some((n) => n.country === c.country));
    f.fiscalCodes = [...(f.fiscalCodes ?? []).filter((c) => !next.some((n) => n.country === c.country)), ...next];
    if (replaced.length) f.fiscalCodesBefore = [...(f.fiscalCodesBefore ?? []), ...replaced];
    if (indemnity) f.fiscalIndemnity = indemnity;
    this.freights.set(f.freightId, f);
    if (f.claimedBy) {
      const text = fiscalNoteLines(next, (iso) => iso.slice(0, 10)).join('; ');
      void this.events.publish(GlosEvent.Pudo.FreightInstructed, { freightId: f.freightId, code: f.code, driverDid: f.claimedBy, amended: true, text }, { source: 'pudo' }).catch(() => undefined);
    }
    return f;
  }

  /**
   * 2026-11-24 — THE CODES WITHIN A DAY OF THEIR END (the owner's brief, feature 2; FiscalCodeSweeper): each UIT or UTN on a load
   * still moving whose end is within 24 hours, or past, that its sender, driver and office were not told of yet.
   */
  fiscalCodesToTell(now: number = Date.now()): Array<{ freightId: string; code: string; key: string; country: 'RO' | 'BG'; kind: 'UIT' | 'UTN'; fiscalCode: string; expiresAt: string; expired: boolean; senderDid?: string; driverDid?: string; fleetDid?: string }> {
    const out: ReturnType<DispatchService['fiscalCodesToTell']> = [];
    for (const f of this.freights.values()) {
      if (!(['scheduled', 'available', 'ordered', 'claimed', 'in_transit'] as string[]).includes(f.status)) continue;
      for (const c of fiscalCodesDue(f.fiscalCodes, f.fiscalTold, now)) {
        const expiresAt = expiresAtOf(c)!;
        const fleetDid = f.claimedBy ? this.fleetOfDriver(f.claimedBy) : undefined;
        out.push({ freightId: f.freightId, code: f.code, key: fiscalKey(c), country: c.country, kind: c.kind, fiscalCode: c.code ?? '', expiresAt, expired: Date.parse(expiresAt) < now, ...(f.postedByDid ? { senderDid: f.postedByDid } : {}), ...(f.claimedBy ? { driverDid: f.claimedBy } : {}), ...(fleetDid ? { fleetDid } : {}) });
      }
    }
    return out;
  }

  /** …and kept as told, so each is told once. */
  markFiscalTold(freightId: string, key: string): void {
    const f = this.freights.get(freightId);
    if (!f) return;
    f.fiscalTold = [...new Set([...(f.fiscalTold ?? []), key])];
    this.freights.set(f.freightId, f);
  }

  setInstructions(freightId: string, byDid: string, input: { text?: string; contactName?: string; contactPhone?: string; deliveryWindow?: string }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    const at = new Date(now).toISOString();
    let amended = false;
    if (f.status === 'scheduled' || f.status === 'available' || f.status === 'ordered' || f.status === 'claimed') {
      const next = instructionsOf(input, byDid, now);
      if (next) f.instructions = next.instructions;
      else delete f.instructions;
    } else if (f.status === 'in_transit') {
      const text = input.text?.trim();
      if (!text) throw refused('FIELD_REQUIRED', said('refuse.dispatch.theGoodsAreOnThe'));
      f.instructionAmendments = [...(f.instructionAmendments ?? []), { text, at, by: byDid }];
      amended = true;
    } else {
      throw refused('INVALID_STATE', said('refuse.dispatch.freightIsThereIsNobody', { status: codeSaid('freight', f.status) }));
    }
    this.freights.set(f.freightId, f);
    if (f.claimedBy) {
      const v = instructionsViewOf(f);
      void this.events
        .publish(GlosEvent.Pudo.FreightInstructed, { freightId: f.freightId, code: f.code, driverDid: f.claimedBy, amended, text: amended ? f.instructionAmendments![f.instructionAmendments!.length - 1].text : v?.text, contactName: v?.contactName, contactPhone: v?.contactPhone, deliveryWindow: v?.deliveryWindow }, { source: 'pudo' })
        .catch(() => undefined);
    }
    return f;
  }

  /**
   * 2026-12-22 — OUR LABEL ON EACH PACKAGE, switched on or off by the sender (the owner: "I would like to toggle; create a label
   * for this load"). Common practice: the sender labels its packages before the carrier takes them over, and the consignment
   * note's marks name the labels; so it is the sender's to change until then, and fixed once the goods are on the road.
   */
  setLabelled(freightId: string, byDid: string, on: boolean, now: number = Date.now()): Freight {
    return this.setMarking(freightId, byDid, on ? 'labels' : undefined, now);
  }

  /**
   * 2026-12-24 — HOW ITS PACKAGES ARE TOLD APART, one of three or none (the owner: "Common is to write the receiver name on the
   * packages or more advanced that companies put their packing list or even a label per pallet"): our label on each, the receiver's
   * name written on each — only where the load names one — or the sender's own labels. Said on the note and to the driver.
   */
  setMarking(freightId: string, byDid: string, how: Marking | undefined, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (!labelsOpen(f)) throw refused('INVALID_STATE', said('refuse.dispatch.labelsTakenOver', { status: codeSaid('freight', f.status) }));
    if (how === 'name' && !namedReceiverOf(f)) throw refused('INVALID_STATE', said('refuse.dispatch.nameTheReceiverFirst'), { field: 'how' });
    const said_ = { at: new Date(now).toISOString(), by: byDid };
    delete f.labelled;
    delete f.marked;
    if (how === 'labels') f.labelled = said_;
    else if (how) f.marked = { how, ...said_ };
    this.freights.set(f.freightId, f);
    return f;
  }

  /** 2026-12-24 — whether its sender may still attach, change or take off its own packing list: until the goods are taken over. */
  assertPackingListOpen(freightId: string): Freight {
    const f = this.requireFreight(freightId);
    if (!labelsOpen(f)) throw refused('INVALID_STATE', said('refuse.dispatch.packingListTakenOver', { status: codeSaid('freight', f.status) }));
    return f;
  }

  /**
   * 2026-12-24 — THE SENDER'S OWN PACKING LIST (own-packing-list.ts), attached in place of the one before it, or taken off. The file it
   * replaces is deleted at once — unless another load of the same order, split since, still travels with it.
   */
  setOwnPackingList(freightId: string, byDid: string, paper: { mediaId: string; contentType: string } | undefined, now: number = Date.now()): Freight {
    const f = this.assertPackingListOpen(freightId);
    const before = f.ownPackingList?.mediaId;
    if (paper) f.ownPackingList = { ...paper, at: new Date(now).toISOString(), by: byDid };
    else delete f.ownPackingList;
    this.freights.set(f.freightId, f);
    if (before && before !== paper?.mediaId && !this.loadsOf(f.freightId).some((x) => x.freightId !== f.freightId && x.ownPackingList?.mediaId === before)) this.media.dropPackingList(before, f.freightId);
    return f;
  }

/**
   * P1 — THE ORDERS A FLEET MUST CARRY, by the day they must arrive: everything ordered under its contracts, whatever
   * has become of it, so the office plans tomorrow and still sees what yesterday left undone. Read for one fleet only.
   */
  ordersForFleet(fleetDid: string, q: { from?: string; to?: string } = {}, now: number = Date.now()): FleetOrderRow[] {
    const today = this.fleetDay(fleetDid, now);
    const rows: FleetOrderRow[] = [];
    // 2026-11-29 — the archived orders too, where the days asked about reach back to them.
    const archived = !q.from || reachesIntoArchive(Date.parse(q.from), now) ? this.freightsOfCarrier.archived(fleetDid) : [];
    for (const f of [...archived, ...this.freights.values()]) {
      if (!f.contract || !f.deliverOn || f.rejoinedInto) continue;
      const h = f.handOn;
      // own: ordered from this fleet · partner: this fleet took it and carries it · passed: this fleet took it and
      // passed it on to the one carrying it · offered: it is on offer to this fleet, by its own fleet or by a partner.
      const role: FleetOrderRow['role'] | undefined =
        f.contract.fleetDid === fleetDid
          ? 'own'
          : h?.state === 'partner' && h.partner?.fleetDid === fleetDid
            ? 'partner'
            : h?.state === 'partner' && h.via?.fleetDid === fleetDid
              ? 'passed'
              : (h?.state === 'offered' && h.offeredTo?.some((p) => p.fleetDid === fleetDid)) || h?.onward?.offeredTo.some((p) => p.fleetDid === fleetDid)
                ? 'offered'
                : undefined;
      if (!role) continue;
      // Who this fleet has the order FROM: the partner offering it on, the partner that passed it on, or the fleet it
      // was ordered from.
      const from = role === 'offered' && h?.onward ? h.partner! : role === 'partner' && h?.via ? h.via : { fleetDid: f.contract.fleetDid, fleetName: f.contract.fleetName };
      const mine = (list: Array<{ fleetDid: string; fleetName: string }>) => list.filter((p) => p.fleetDid === fleetDid);
      // The last time it was given back TO this fleet.
      const back = [...(f.handedBack ?? [])].reverse().find((x) => (x.toFleetDid ?? f.contract!.fleetDid) === fleetDid);
      // An offer that is still only an offer says what a carrier needs to decide — what, from where to where, how
      // heavy, for which day — and not whose customer it is: that is the offering fleet's until the order is taken.
      const masked = role === 'offered';
      if (q.from && f.deliverOn < q.from) continue;
      if (q.to && f.deliverOn > q.to) continue;
      let driverName: string | undefined;
      if (f.claimedBy) {
        try {
          driverName = this.drivers.get(f.claimedBy).displayName;
        } catch {
          /* a driver no longer on record is still on the haul — by plate below */
        }
      }
      const window = instructionsViewOf(f)?.deliveryWindow;
      // The vehicle is frozen onto the load when the goods are taken over. Until then the truck that will collect it
      // is whichever one its driver is out in now — read live, because before pickup that is still the office's to change.
      const plate = vehicleNow(f)?.plate ?? (f.claimedBy && f.status === 'claimed' ? this.fleet.vehicleForDriver(f.claimedBy)?.plate : undefined);
      rows.push({
        freightId: f.freightId,
        code: f.code,
        contract: masked ? { contractId: f.contract.contractId, fleetDid: from.fleetDid, fleetName: from.fleetName, shipperName: from.fleetName } : f.contract,
        ...(f.orderRef && !masked ? { orderRef: f.orderRef } : {}),
        uploaded: role === 'own' && f.postedByDid === fleetDid,
        ...(f.partOf ? { partOf: f.partOf } : {}),
        ...(f.indivisible ? { indivisible: true } : {}),
        // A plan is the carrier's: the fleet that handed an order on does not see the partner's trucks.
        ...(f.planned && this.carrierOfOrder(f) === fleetDid ? { planned: f.planned } : {}),
        ...(f.deliveryTiming && this.carrierOfOrder(f) === fleetDid ? { deliveryTiming: f.deliveryTiming } : {}),
        role,
        // A fleet being offered an order sees itself on the offer, never who else was asked.
        ...(h ? { handOn: role === 'offered' ? { ...h, ...(h.offeredTo ? { offeredTo: mine(h.offeredTo) } : {}), ...(h.onward ? { onward: { ...h.onward, offeredTo: mine(h.onward.offeredTo) } } : {}) } : h } : {}),
        ...(role !== 'own' ? { fromFleetName: from.fleetName } : {}),
        ...(back && (role === 'own' || role === 'partner') ? { handedBack: { fleetName: back.fleetName, reason: back.reason, at: back.at } } : {}),
        deliverOn: f.deliverOn,
        ...(window ? { deliveryWindow: window } : {}),
        ...(this.windowOnCarrierClock(f, now) ? { windowOnCarrierClock: true } : {}),
        description: f.description,
        weightKg: f.weightKg,
        ...packingView(f, false),
        packaging: f.packaging ?? DEFAULT_PACKAGING,
        pickupLabel: f.pickupLabel,
        pickupLocation: f.pickupLocation,
        destLabel: f.destLabel,
        ...(f.destLocation ? { destLocation: f.destLocation } : {}),
        status: f.status,
        ...(f.postedByName && role === 'own' ? { postedByName: f.postedByName } : {}),
        ...(f.onBehalfOf && !masked ? { onBehalfOf: f.onBehalfOf } : {}),
        ...(driverName ? { driverName } : {}),
        ...(plate ? { plate } : {}),
        createdAt: f.createdAt,
        ...(f.claimedAt ? { claimedAt: f.claimedAt } : {}),
        ...(f.pickedUpAt ? { pickedUpAt: f.pickedUpAt } : {}),
        ...(f.deliveredAt ? { deliveredAt: f.deliveredAt } : {}),
        ...(f.proofOfDelivery?.receiverName ? { receiverName: f.proofOfDelivery.receiverName } : {}),
        ...(f.cancellation ? { cancelledAt: f.cancellation.at } : {}),
        // Late is a FACT about the day, not an estimate: the day it had to arrive is behind us and it has not.
        late: f.deliverOn < today && f.status !== 'delivered' && f.status !== 'cancelled',
        // Every order is minted with a key; one never is without.
        trackingKey: f.trackingKey!,
        trackingUrl: trackingUrlOf(f.trackingKey!),
      });
    }
    return rows.sort((a, b) => a.deliverOn.localeCompare(b.deliverOn) || a.createdAt.localeCompare(b.createdAt));
  }

/**
   * P1b — the order already under a contract with this shipper's number, if there is one. A withdrawn order does not
   * hold its number: the shipper may send that order again.
   */
  contractOrderByRef(contractId: string, orderRef: string): Freight | undefined {
    const wanted = orderRef.trim().toLowerCase();
    if (!wanted) return undefined;
    for (const f of this.freightsOfOrderRef.all(`${contractId}:${wanted}`)) {
      if (f.contract?.contractId === contractId && f.status !== 'cancelled' && f.orderRef?.toLowerCase() === wanted) return f;
    }
    return undefined;
  }

  /**
   * P1b — the fleet's office withdraws an order IT uploaded. An order the shipper placed itself is the shipper's to
   * withdraw; the fleet's answer to one it cannot carry is to hand it on, not to delete it.
   */
  withdrawUploadedOrder(fleetDid: string, freightId: string, reason: string, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (f.contract?.fleetDid !== fleetDid) throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOrder'));
    if (f.postedByDid !== fleetDid) throw refused('FORBIDDEN', said('refuse.dispatch.theShipperPlacedThisOrder'));
    return this.cancelFreight(freightId, { did: fleetDid, role: 'shipper' }, reason, now);
  }

/**
   * P1b — the office puts an uploaded order's delivery address ON THE MAP. A sheet gives an address in words; where
   * the map does not know it, the order arrives with no point and cannot be planned. Only for an order this office
   * uploaded, and only until the goods are taken over: after that the place it was carried to is a record.
   */
  pinOrderDestination(fleetDid: string, freightId: string, location: GeoPoint): Freight {
    const f = this.requireFreight(freightId);
    if (f.contract?.fleetDid !== fleetDid) throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOrder'));
    if (f.postedByDid !== fleetDid) throw refused('FORBIDDEN', said('refuse.dispatch.theShipperPlacedThisOrder2'));
    if (f.status !== 'ordered' && f.status !== 'claimed') throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsWhereIt', { status: codeSaid('freight', f.status) }));
    if (!Number.isFinite(location?.lat) || !Number.isFinite(location?.lng) || Math.abs(location.lat) > 90 || Math.abs(location.lng) > 180) throw refused('INVALID_INPUT', said('refuse.dispatch.aPointIsALatitude'));
    f.destLocation = { lat: location.lat, lng: location.lng };
    this.freights.set(f.freightId, f);
    void this.events.publish(GlosEvent.Pudo.OrderChanged, { freightId: f.freightId, code: f.code }, { source: 'pudo' }).catch(() => undefined);
    return f;
  }

/**
   * P3 — COULD THIS VEHICLE CARRY THIS LOAD AT ALL — its equipment, what it is fitted for, loose goods, fragile goods.
   * Room is a separate question. The one test, asked by an assignment (of the truck the driver is in now) and by a
   * plan (of every truck in the yard), so the plan never proposes what an assignment would then refuse.
   */
  vehicleCanCarryFreight(vehicle: Vehicle, freightId: string): boolean {
    const need = this.loadRequirements('freight', freightId);
    return !(need.capabilities.some((cap) => !vehicle[cap]) || !DispatchService.hasEquipmentFor(vehicle, need.equipment) || (need.bulk && !vehicle.carriesBulk) || (need.fragile && !vehicle.allowsFragile));
  }

  /** P3 — a fleet's contract orders for one day that are still without a truck: what a plan for that day is made of. */
  contractOrdersForDay(fleetDid: string, day: string): Freight[] {
    return [...this.freights.values()].filter((f) => this.carrierOfOrder(f) === fleetDid && f.handOn?.state !== 'offered' && !f.handOn?.onward && f.deliverOn === day && f.status === 'ordered').sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  /**
   * P3 — write an accepted plan onto its orders, and take the day's OLD plan off the ones the new plan left out. Only
   * orders still without a truck are touched: one already on a driver keeps what it was planned on, as history.
   */
  stampPlan(fleetDid: string, day: string, stamps: Map<string, PlannedOn>, now: number = Date.now(), left?: Map<string, string>): void {
    for (const f of this.contractOrdersForDay(fleetDid, day)) {
      const stamp = stamps.get(f.freightId);
      if (stamp) {
        f.planned = stamp;
        // Said to be on no vehicle — by a plan, or by the clock on its day — and on one now: that is said too, as late
        // or early where it is, as planned where
        // it is not. What was said of its window before it was left out no longer stands in the way of saying it.
        const byClock = f.lateTold?.what === 'unplanned';
        const back = Boolean(f.planLeft) || byClock;
        if (back) {
          delete f.planLeft;
          delete f.windowTold;
          // Off the order, so that if it comes off its vehicle again the clock can say so again.
          if (byClock) delete f.lateTold;
        }
        if (back && !stamp.lateMin && !stamp.earlyMin) this.tellOnVehicle(f, stamp);
        else this.tellWindow(f, stamp, now);
      } else {
        const had = f.planned?.day === day;
        if (had) delete f.planned;
        const reason = left?.get(f.freightId);
        const said = reason ? this.tellLeftOut(f, day, reason, now) : false;
        if (!had && !said) continue;
      }
      this.freights.set(f.freightId, f);
    }
  }

  /** The shipper of a contract order, where it is somebody here to tell: not the carrier's own office, which typed it in. */
  private shipperToTell(f: Freight): string | undefined {
    return f.postedByDid && f.postedByDid !== f.contract?.fleetDid ? f.postedByDid : undefined;
  }

  /**
   * THE SHIPPER HEARS THAT ITS ORDER IS ON NO VEHICLE. The user, 2026-10-06: "It's commonly a phonecall away, but he
   * needs at least a notification." Until this, an order an accepted plan left out simply stayed "with your carrier"
   * in the shipper's list — on the day itself, with nothing coming.
   *
   * Said when the plan is accepted, once for a day and a reason: accepting the day again with the order still left out
   * for the same reason says nothing; another reason, or another day's plan, does. The record is kept on the order
   * whoever placed it, so the list shows it; only a shipper that is somebody here is told. Answers whether anything
   * changed.
   */
  private tellLeftOut(f: Freight, day: string, reason: string, now: number): boolean {
    const why = shipperWhy(reason);
    if (f.planLeft?.day === day && f.planLeft.why === why) return false;
    f.planLeft = { day, why, at: new Date(now).toISOString() };
    const shipperDid = this.shipperToTell(f);
    if (shipperDid) void this.events.publish(GlosEvent.Pudo.OrderLeftOut, { freightId: f.freightId, code: f.code, shipperDid, fleetName: f.contract?.fleetName ?? '', day, left: true, why }, { source: 'pudo' }).catch(() => undefined);
    return true;
  }

  /** …and that it is on a vehicle after all, inside its window or with none: about when. */
  private tellOnVehicle(f: Freight, stamp: PlannedOn): void {
    const shipperDid = this.shipperToTell(f);
    if (!shipperDid) return;
    void this.events
      .publish(GlosEvent.Pudo.OrderLeftOut, { freightId: f.freightId, code: f.code, shipperDid, fleetName: f.contract?.fleetName ?? '', day: stamp.day, left: false, arrive: stamp.arrive, ...(stamp.window ? { window: stamp.window } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
  }

  /**
   * WHAT HAPPENS AFTER THE ALARM. A shipper told an order is on no vehicle — when a plan left it out, or by the clock
   * on its day — is told when it is on one after all. A new plan says that itself (stampPlan). This is every other
   * way onto a vehicle: the office's own hand, or the plan sending a trip the order had missed. No hour is said,
   * because nothing planned one. What was said comes off the order, so that if it comes off its vehicle again the
   * clock can say so again.
   */
  private tellOnDriver(f: Freight): void {
    const byClock = f.lateTold?.what === 'unplanned';
    if (!f.planLeft && !byClock) return;
    delete f.planLeft;
    if (byClock) delete f.lateTold;
    const shipperDid = this.shipperToTell(f);
    if (!shipperDid) return;
    void this.events.publish(GlosEvent.Pudo.OrderLeftOut, { freightId: f.freightId, code: f.code, shipperDid, fleetName: f.contract?.fleetName ?? '', day: f.deliverOn ?? '', left: false }, { source: 'pudo' }).catch(() => undefined);
  }

  /** About when the accepted plan has an order at the door, while it is on its way and nothing has stopped it loading. */
  private plannedAboutOf(f: Freight): PlannedAbout | undefined {
    const p = f.planned;
    if (!p || p.held) return undefined;
    if (f.status !== 'ordered' && f.status !== 'claimed' && f.status !== 'in_transit') return undefined;
    return { day: p.day, arrive: p.arrive, ...(p.window ? { window: p.window } : {}) };
  }

  /* --------------------------------------------------------- on the carrier's own clock -- */

  /**
   * D10 — WHEN A LOAD ON THE ROAD IS EXPECTED AT THE DOOR, as a moment any clock can read: the hour its carrier's plan
   * has it there (on the carrier's clock, on the day it was ordered for), else when its drive or its border crossing
   * says. Nothing before it is on the road, while an authority holds it, or once the plan's hour is no longer said.
   */
  expectedAtOf(f: Freight, now: number = Date.now()): number | undefined {
    if (f.status !== 'in_transit') return undefined;
    const hour = planHourOf(f);
    const minutes = minutesOf(hour);
    const zone = hour ? this.zoneOfCarrier(f) : undefined;
    if (zone && f.deliverOn && minutes !== undefined) return momentAt(f.deliverOn, minutes, zone);
    const facts = this.passageFacts(f, now);
    const at = facts.arrival?.expectedAt ?? facts.crossing?.expectedAt;
    return at && Number.isFinite(Date.parse(at)) ? Date.parse(at) : undefined;
  }

  /** 2026-12-27 — the live loads delivered on these days (UTC dates), by index. */
  deliveredOn(days: readonly string[]): Freight[] {
    return days.flatMap((d) => this.freightsDeliveredOn.of(d));
  }

  /** The time zone of the fleet that must carry an order — the clock its day, its plan and its deliveries are read on. */
  private zoneOfCarrier(f: Freight): string | undefined {
    return f.contract ? this.managers?.zoneOf(this.carrierOfOrder(f) ?? f.contract.fleetDid) : undefined;
  }

  /**
   * WHERE A HANDOVER FELL AGAINST WHAT WAS ASKED, read on the carrier's clock at the moment of the handover. The day
   * first: on another day than it was ordered for, the window is beside the point. Then the window, as the order asks
   * for it now and where it is written as hours. Nothing where the carrier has no clock: a time on the wrong clock is
   * worse than no time.
   */
  private deliveryTimingOf(f: Freight, now: number): DeliveryTiming | undefined {
    const zone = f.deliverOn ? this.zoneOfCarrier(f) : undefined;
    if (!zone || !f.deliverOn) return undefined;
    const t = clockAt(now, zone);
    const otherDay = t.day < f.deliverOn ? ('early' as const) : t.day > f.deliverOn ? ('late' as const) : undefined;
    const w = this.windowForCarrier(f);
    const lateMin = !otherDay && w?.toMin !== undefined && t.minutes > w.toMin ? t.minutes - w.toMin : 0;
    const earlyMin = !otherDay && w?.fromMin !== undefined && t.minutes < w.fromMin ? w.fromMin - t.minutes : 0;
    return { timeZone: zone, day: t.day, at: t.clock, ...(otherDay ? { otherDay } : {}), ...(w ? { window: windowWords(w) } : {}), ...(lateMin ? { lateMin } : {}), ...(earlyMin ? { earlyMin } : {}) };
  }

  /**
   * IS IT RUNNING LATE, on its carrier's own clock? `day` — the day it was ordered for has gone and it has not been
   * delivered. `hour` — it is still its day, and the hour its accepted plan had it at the door passed more than
   * LATE_GRACE_MIN ago: a plan's time is an estimate, and a quarter of an hour is not news. Wherever it is — on the
   * road, on its driver, or not gone out at all. No hour is judged for an order in no plan or one that missed its
   * trip: it has none. Nothing at all for a carrier with no clock.
   *
   * And `unplanned` — the user, 2026-10-07, of the two silences left: "some of them can be worked on already". The
   * day's work has begun and it is on NO VEHICLE: in no plan anybody accepted for that day (or it missed its trip),
   * and on no driver. That is the day a plan put nothing on a vehicle and so could not be accepted, the day nobody
   * planned, and the order placed after the plan was accepted — all of which told the shipper nothing.
   *
   * FROM THE HOUR A PLANNED DAY STARTS — this carrier's own, kept from the plan it last accepted (2026-12-02) — not from midnight: an office that plans its day at seven has not failed to
   * plan it at five past twelve, and a shipper woken to be told so has been told nothing true. And not in an
   * order's first hour: one placed for today is given time to be planned before anybody is told it has not been.
   */
  lateOf(f: Freight, now: number = Date.now()): RunningLate | undefined {
    if (!f.contract || !f.deliverOn) return undefined;
    if (f.status !== 'ordered' && f.status !== 'available' && f.status !== 'claimed' && f.status !== 'in_transit') return undefined;
    const zone = this.zoneOfCarrier(f);
    if (!zone) return undefined;
    const t = clockAt(now, zone);
    if (t.day > f.deliverOn) return 'day';
    if (t.day < f.deliverOn) return undefined;
    const due = f.planned && !f.planned.held && f.planned.day === f.deliverOn ? minutesOf(f.planned.arrive) : undefined;
    if (due !== undefined && t.minutes > due + LATE_GRACE_MIN) return 'hour';
    const onNoVehicle = (f.status === 'ordered' || f.status === 'available') && due === undefined;
    // The hour THIS carrier's day starts, where its office has accepted a plan; seven for one that never has.
    const begins = this.managers?.dayStartOf(this.carrierOfOrder(f) ?? f.contract.fleetDid) ?? DEFAULT_DAY_START;
    if (!onNoVehicle || t.minutes < (minutesOf(begins) ?? 0)) return undefined;
    return now - Date.parse(f.createdAt) >= UNPLANNED_GRACE_MIN * 60_000 ? 'unplanned' : undefined;
  }

  /**
   * THE ORDERS WHOSE SHIPPER IS NOW TO BE TOLD THEY ARE LATE — and marked as told, so each is said once for its hour
   * and once more if its whole day goes. Nothing happens when a load does not arrive, which is why nobody was ever
   * told: only a sweep can say it. An order the carrier's own office typed in has nobody here to tell.
   */
  takeLateToTell(now: number = Date.now()): Array<{ freightId: string; code: string; shipperDid: string; fleetName: string; what: RunningLate; day: string; arrive?: string; status: FreightStatus }> {
    const out: ReturnType<DispatchService['takeLateToTell']> = [];
    for (const f of this.freights.values()) {
      const shipperDid = this.shipperToTell(f);
      if (!shipperDid || f.rejoinedInto) continue;
      const what = this.lateOf(f, now);
      // Once for each, and never back down the ladder: on no vehicle, then its hour, then its day.
      if (!what || LATE_RANK[what] <= (f.lateTold ? LATE_RANK[f.lateTold.what] : 0)) continue;
      // Told when the plan was accepted that it leaves this order out: the morning does not say it again.
      if (what === 'unplanned' && f.planLeft?.day === f.deliverOn) continue;
      f.lateTold = { what, at: new Date(now).toISOString() };
      this.freights.set(f.freightId, f);
      out.push({ freightId: f.freightId, code: f.code, shipperDid, fleetName: f.contract?.fleetName ?? '', what, day: f.deliverOn!, ...(what === 'hour' && f.planned ? { arrive: f.planned.arrive } : {}), status: f.status });
    }
    return out;
  }

  /* ---------------------------------------- a load off the board that should have arrived (load-overdue.ts) -- */

  /**
   * 2026-12-23 — how late a load is, for one nobody's own clock watches. Nothing for an order with its day (lateOf has it), nor where
   * somebody is at it already: held by an authority or under the tamper protocol, refused at the door, nobody home.
   */
  private overdueOf(f: Freight, now: number): Overdue | undefined {
    if (f.status !== 'in_transit' || !f.claimedBy || !f.pickedUpAt || f.held || f.refusal || this.heldByAuthority(f) || (f.deliverOn && this.zoneOfCarrier(f))) return undefined;
    const drive = this.expectedAtOf(f, now);
    return drive === undefined ? undefined : overdueAt(f, drive, now);
  }

  /** What both its sides read of it on the load. */
  private lateSaid(f: Freight, now: number): { late?: LoadLate } {
    const o = this.overdueOf(f, now);
    const late = o && lateView(f, o);
    return late ? { late } : {};
  }

  /**
   * WHO IS TO BE ASKED OR TOLD NOW, each step once and marked as taken: its driver, asked whether it is delivered; and, still nothing
   * two hours on, whoever sent it and the office of the driver. Only a sweep can: nothing happens when a load does not arrive.
   */
  takeOverdueToTell(now: number = Date.now()): Array<{ steps: Array<'ask' | 'tell'>; freightId: string; code: string; destLabel: string; expectedAt: string; zone?: string; driverDid: string; driverName?: string; posterDid?: string; officeDid?: string }> {
    const out: ReturnType<DispatchService['takeOverdueToTell']> = [];
    for (const f of this.freights.values()) {
      const o = this.overdueOf(f, now);
      const due = o && overdueSteps(f.overdue, o, now);
      if (!o || !due) continue;
      f.overdue = due.keep;
      this.freights.set(f.freightId, f);
      const sender = this.senderDidOf(f);
      const office = this.carrierOf(f);
      out.push({
        steps: due.steps,
        freightId: f.freightId,
        code: f.code,
        destLabel: f.destLabel,
        expectedAt: new Date(o.expected).toISOString(),
        ...(zonesOfCountry(f.destCountry)[0] ? { zone: zonesOfCountry(f.destCountry)[0] } : {}),
        driverDid: f.claimedBy!,
        driverName: this.driverNameOf(f.claimedBy!),
        ...(sender && sender !== f.claimedBy && sender !== office ? { posterDid: sender } : {}),
        ...(office && office !== f.claimedBy ? { officeDid: office } : {}),
      });
    }
    return out;
  }

  /** A load bringing a parcel to a door: its own screens say that nobody took it, and raise its most (raiseMaxSpend, PersonDoorService). */
  private static toADoor(f: Freight): boolean {
    return Boolean(f.bringsBack || f.deliversParcel);
  }

  /** Its price is each driver's own rate, and whoever posted it can read the prices drivers name: a store has no screen for them. */
  private canOpenToPrices(f: Freight): boolean {
    return commitModeOf(f) === 'instant' && f.maxSpend == null && !(f.shipperDid && this.vendors.has(f.shipperDid));
  }

  /** 2026-12-29 — what whoever sent it reads on a load that no driver takes, from the moment they are told of it (load-untaken.ts). */
  private untakenSaid(f: Freight, openProposals: number, now: number): { untaken?: UntakenLoad } {
    const c = openProposals || DispatchService.toADoor(f) ? undefined : untakenClock(f);
    if (!c || now < c.first) return {};
    const raiseTo = raisesOf(f.maxSpend);
    return {
      untaken: {
        since: new Date(c.since).toISOString(),
        overdue: c.pickup !== undefined && c.pickup <= now,
        ...(raiseTo.length ? { raiseTo } : {}),
        ...(this.canOpenToPrices(f) ? { canOpen: true } : {}),
      },
    };
  }

  /**
   * WHO SENT A LOAD THAT NO DRIVER TAKES, to be told now: once while there is still time to change something, and once more when its hour
   * has come. Not while a driver's price waits for an answer.
   */
  takeUntakenToTell(now: number = Date.now()): Array<{ step: 'first' | 'again'; freightId: string; code: string; destLabel: string; pickupAt?: string; zone?: string; posterDid: string }> {
    const out: ReturnType<DispatchService['takeUntakenToTell']> = [];
    let open: Map<string, number> | undefined;
    for (const f of this.freights.values()) {
      const due = DispatchService.toADoor(f) ? undefined : untakenStep(f, now);
      if (!due) continue;
      open ??= this.openProposalCounts();
      if (open.get(f.freightId)) continue;
      f.untaken = due.keep;
      this.freights.set(f.freightId, f);
      const sender = this.senderDidOf(f);
      if (!sender) continue;
      const zone = zonesOfCountry(f.pickupCountry)[0];
      out.push({ step: due.step, freightId: f.freightId, code: f.code, destLabel: f.destLabel, ...(f.scheduledPickupAt ? { pickupAt: f.scheduledPickupAt } : {}), ...(zone ? { zone } : {}), posterDid: sender });
    }
    return out;
  }

  /** The loads no driver takes, for the staff who can call a fleet: from the moment whoever sent it is told, a parcel's way to a door as well. */
  untakenForStaff(now: number = Date.now()): Array<{ load: Freight; hours: number; since: string }> {
    const due = [...this.freights.values()].map((load) => ({ load, clock: untakenClock(load) })).filter(({ clock }) => clock && now >= clock.first);
    if (!due.length) return [];
    const open = this.openProposalCounts();
    return due.filter(({ load }) => !open.get(load.freightId)).map(({ load, clock }) => ({ load, hours: Math.max(0, Math.round((now - clock!.since) / 3_600_000)), since: new Date(clock!.since).toISOString() }));
  }

  /**
   * 2026-12-29 — A LOAD NOBODY TOOK, OFFERED AGAIN WITH ONE THING CHANGED: the most it pays, raised; drivers let name their price; or
   * another day. By whoever sent it (the route decides who that is). Drivers near it are told again, and the clock starts anew.
   */
  offerAgain(freightId: string, dto: OfferAgainDto, now: number = Date.now()): OfferedAgain {
    const f = this.requireFreight(freightId);
    const asked = [dto.maxSpend != null, dto.openToPrices === true, dto.scheduledPickupAt != null].filter(Boolean).length;
    if (asked !== 1) throw refused('INVALID_INPUT', said('refuse.dispatch.oneChangeAtATime'));
    if (f.claimedBy) throw refused('INVALID_STATE', said('refuse.dispatch.loadWasTakenAlreadyIts', { code: f.code }));
    if (DispatchService.toADoor(f) || !untakenClock(f)) throw refused('INVALID_STATE', said('refuse.dispatch.notOnTheBoardNow', { code: f.code }));
    if (this.openProposalCounts().get(freightId)) throw refused('INVALID_STATE', said('refuse.dispatch.answerThePricesFirst', { code: f.code }));
    let raisedTo: number | undefined;
    if (dto.maxSpend != null) {
      const most = Math.round(Number(dto.maxSpend) * 100) / 100;
      if (f.maxSpend == null) throw refused('INVALID_INPUT', said('refuse.dispatch.itNamesNoMost', { code: f.code }), { field: 'maxSpend' });
      if (!Number.isFinite(most) || most <= f.maxSpend) throw refused('INVALID_INPUT', said('refuse.dispatch.sayMoreThanMostRaised', { most: f.maxSpend }), { field: 'maxSpend' });
      if (f.shipperDid && this.billedThroughUs(f) && this.vendors.has(f.shipperDid) && this.vendors.balanceOf(f.shipperDid) + 1e-9 < most) throw refused('WALLET_INSUFFICIENT', said('refuse.dispatch.topUpFirstYourBalance', { most }));
      f.maxSpend = most;
      raisedTo = most;
    } else if (dto.openToPrices) {
      if (!this.canOpenToPrices(f)) throw refused('INVALID_STATE', said('refuse.dispatch.itsPriceIsNotOpened', { code: f.code }));
      f.commitMode = 'negotiate';
    } else {
      const when = Date.parse(dto.scheduledPickupAt!);
      if (!Number.isFinite(when) || when <= now || when > now + PUT_OFF_DAYS * 86_400_000) throw refused('INVALID_INPUT', said('refuse.dispatch.aTimeAhead', { days: PUT_OFF_DAYS }), { field: 'scheduledPickupAt' });
      f.scheduledPickupAt = new Date(when).toISOString();
      f.status = 'scheduled';
    }
    f.untaken = { offeredAt: new Date(now).toISOString() };
    this.freights.set(f.freightId, f);
    // One that no driver may take before its day is said to them on that day (publishReadyFreight).
    if (f.status === 'available' || f.allowEarlyClaim) {
      void this.events
        .publish(GlosEvent.Pudo.FreightPosted, { freightId: f.freightId, code: f.code, pickupLocation: f.pickupLocation, destLabel: f.destLabel, weightKg: f.weightKg, cargoClass: f.cargoClass, ...(raisedTo !== undefined ? { raisedTo, ...(f.postedCurrency ? { currency: f.postedCurrency } : {}) } : {}) }, { source: 'pudo' })
        .catch(() => undefined);
    }
    return { freightId: f.freightId, code: f.code, status: f.status, commitMode: commitModeOf(f), ...(f.maxSpend != null ? { maxSpend: f.maxSpend } : {}), ...(f.scheduledPickupAt ? { scheduledPickupAt: f.scheduledPickupAt } : {}) };
  }

  /** Whoever sent it was told that it is late and its driver has not said, or a day has gone: a case for staff (load-overdue.ts, monitor.service.ts). */
  overdueForStaff(f: Freight, now: number = Date.now()): { hours: number; expectedAt: string } | undefined {
    const o = this.overdueOf(f, now);
    return o && forStaff(f.overdue, o) ? { hours: Math.floor(o.lateMin / 60), expectedAt: new Date(o.expected).toISOString() } : undefined;
  }

  /**
   * WHEN IT COMES, in its driver's word: within the hour, later today, tomorrow. That is the time it is held to from then on, and whoever
   * sent it hears it at once. The same tap sent again (it waited for a signal) is the one already kept.
   */
  sayStillComing(freightId: string, driverDid: string, input: { when: StillComing; observedAt?: string }, now: number = Date.now()): StillComingSaid {
    const f = this.requireFreight(freightId);
    if (f.claimedBy !== driverDid) throw refused('FORBIDDEN', said('refuse.loadPassage.thisFreightWasClaimedBy'));
    if (f.status !== 'in_transit') throw refused('INVALID_STATE', said('refuse.loadPassage.whenItComesOnTheRoad', { status: codeSaid('freight', f.status) }));
    return this.keepStillComing(f, input.when, whenSeen(input.observedAt, now).at, now);
  }

  /**
   * 2026-12-28 — THE SAME WORD, SAID TO OUR STAFF ON THE TELEPHONE (case-reach.service.ts): the driver did not tap it, and it is kept as
   * told to staff. The sender hears the new time as they do from the driver's own tap, and the load is held to it from then on.
   */
  stillComingToldStaff(freightId: string, when: StillComing, now: number = Date.now()): StillComingSaid {
    const f = this.requireFreight(freightId);
    if (f.status !== 'in_transit') throw refused('INVALID_STATE', said('refuse.loadPassage.whenItComesOnTheRoad', { status: codeSaid('freight', f.status) }));
    return this.keepStillComing(f, when, now, now, true);
  }

  private keepStillComing(f: Freight, when: StillComing, at: number, now: number, toldStaff = false): StillComingSaid {
    const saidAt = new Date(at).toISOString();
    const until = new Date(untilOf(when, at, f.destCountry)).toISOString();
    if (f.overdue?.said?.at !== saidAt || f.overdue.said.when !== when) {
      f.overdue = { expectedAt: until, said: { when, at: saidAt, until, ...(toldStaff ? { toldStaff: true as const } : {}) } };
      this.freights.set(f.freightId, f);
      const sender = this.senderDidOf(f);
      if (sender && sender !== f.claimedBy)
        void this.events.publish(GlosEvent.Pudo.FreightStillComing, { freightId: f.freightId, code: f.code, posterDid: sender, when }, { source: 'pudo' }).catch(() => undefined);
    }
    return { late: this.lateSaid(f, now).late ?? { expectedAt: until, late: false, said: { when, at: saidAt } } };
  }

  /** That the accepted plan for its day leaves an order out — for as long as that is still what the plan says of it. */
  private leftOutOf(f: Freight): LeftOutOfPlan | undefined {
    const l = f.planLeft;
    if (!l || f.planned || f.status !== 'ordered' || f.deliverOn !== l.day) return undefined;
    return { day: l.day, why: l.why };
  }

  /**
   * THE SHIPPER HEARS WHEN THE PLAN MISSES ITS WINDOW. Until this, an order planned to arrive after the window its
   * shipper asked for was said to be late to the carrier's office and to nobody else — and the shipper is the one who
   * can still ring the door, or the carrier, the day before.
   *
   * Said when the plan is accepted, not each time it is: an office accepts a day several times while it tunes it. So
   * what was last said is kept on the order, and it is said again only when the plan has moved to the other side of
   * the window or by half an hour or more — and once more when the plan has it inside the window after all. An order
   * the carrier's own office typed in has nobody here to tell.
   */
  private tellWindow(f: Freight, stamp: PlannedOn, now: number): void {
    const shipperDid = f.postedByDid && f.postedByDid !== f.contract?.fleetDid ? f.postedByDid : undefined;
    if (!shipperDid) return;
    const off = stamp.lateMin ? { lateMin: stamp.lateMin } : stamp.earlyMin ? { earlyMin: stamp.earlyMin } : undefined;
    const told = f.windowTold;
    if (!off && !told) return;
    if (off && told && Boolean(off.lateMin) === Boolean(told.lateMin) && Math.abs((off.lateMin ?? off.earlyMin ?? 0) - (told.lateMin ?? told.earlyMin ?? 0)) < WINDOW_RETELL_MIN) return;
    if (off) f.windowTold = { ...off, at: new Date(now).toISOString() };
    else delete f.windowTold;
    void this.events
      .publish(GlosEvent.Pudo.OrderWindowPlanned, { freightId: f.freightId, code: f.code, shipperDid, fleetName: f.contract?.fleetName ?? '', day: stamp.day, arrive: stamp.arrive, ...(stamp.window ? { window: stamp.window } : {}), ...(off ?? {}) }, { source: 'pudo' })
      .catch(() => undefined);
  }

  /** What the shipper is shown of a plan that misses its window, while the order is still on its way to the door. */
  private outsideWindowOf(f: Freight): OutsideWindow | undefined {
    const p = f.planned;
    if (!p || !(p.lateMin || p.earlyMin)) return undefined;
    if (f.status !== 'ordered' && f.status !== 'claimed' && f.status !== 'in_transit') return undefined;
    return { day: p.day, arrive: p.arrive, ...(p.window ? { window: p.window } : {}), ...(p.lateMin ? { lateMin: p.lateMin } : {}), ...(p.earlyMin ? { earlyMin: p.earlyMin } : {}) };
  }

/** P3b — the orders an accepted plan put on one vehicle for a day that have not yet gone onto a driver, in the order they are driven. */
  plannedOrdersOn(fleetDid: string, day: string, vehicleId: string): Freight[] {
    return this.contractOrdersForDay(fleetDid, day)
      .filter((f) => f.planned?.day === day && f.planned.vehicleId === vehicleId)
      .sort((a, b) => a.planned!.tripNo - b.planned!.tripNo || a.planned!.seq - b.planned!.seq);
  }

  /**
   * 2026-12-17 (round 6, E13) — THE FIRST TIME AFTER `since` THIS DRIVER WORKED A LOAD: claimed it, collected it or delivered it. A shift
   * end the phone dated earlier is contradicted by it (LeftAboardService.assertNotWorkedSince). Nothing where they did not.
   */
  loadActedSince(driverDid: string, since: number): string | undefined {
    let first: number | undefined;
    for (const f of this.freightsOfClaimer.of(driverDid)) {
      if (f.claimedBy !== driverDid) continue;
      for (const iso of [f.claimedAt, f.pickedUpAt, f.deliveredAt]) {
        const at = iso ? Date.parse(iso) : NaN;
        if (at > since && (first === undefined || at < first)) first = at;
      }
    }
    return first === undefined ? undefined : new Date(first).toISOString();
  }

  /** P3b — how many loads a driver has taken on and not yet delivered: a truck with goods aboard does not get its next trip. */
  loadsAboard(driverDid: string): number {
    return this.freightsOfClaimer.of(driverDid).filter((f) => f.claimedBy === driverDid && (f.status === 'claimed' || f.status === 'in_transit')).length;
  }

  /**
   * A BREAKDOWN'S QUESTION: the loads a driver has taken on and not delivered — in this vehicle now, or still to be
   * collected by it — and the shipper to tell about each, where that is somebody here and not the carrier's own office.
   */
  loadsOnVehicle(driverDid: string, vehicleId: string): Array<{ freightId: string; code: string; state: 'aboard' | 'to_collect'; weightKg: number; volumeM3?: number; shipperDid?: string }> {
    const inIt = (f: Freight) => vehicleNow(f)?.vehicleId;
    // 2026-12-30 — of this driver's loads alone, not of every load on the network: a fleet's office asks it of each driver on a shift.
    return this.freightsOfClaimer
      .of(driverDid)
      .filter((f) => f.claimedBy === driverDid && (f.status === 'claimed' || (f.status === 'in_transit' && (!inIt(f) || inIt(f) === vehicleId))))
      .map((f) => {
        const shipperDid = this.shipperToTell(f);
        return { freightId: f.freightId, code: f.code, state: f.status === 'in_transit' ? ('aboard' as const) : ('to_collect' as const), weightKg: f.weightKg, ...(f.volumeM3 ? { volumeM3: f.volumeM3 } : {}), ...(shipperDid ? { shipperDid } : {}) };
      });
  }

  /**
   * Could this driver's vehicle take these loads over — room for them all (and `alsoKg` more), and whatever each of
   * them needs? Asked before anything moves, so a handover that cannot take every load takes none.
   */
  assertCanTakeLoads(freightIds: string[], driverDid: string, alsoKg = 0, bagCodes: string[] = []): void {
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle) throw refused('NOT_COUPLED', said('refuse.dispatch.thatDriverIsNotOn'));
    const loads = freightIds.map((id) => this.requireFreight(id));
    const kg = Math.round((loads.reduce((n, f) => n + f.weightKg, 0) + alsoKg) * 100) / 100;
    const room = this.remainingCapacity(driverDid);
    if (kg > room) throw refused('CAPACITY_EXCEEDED', said('refuse.dispatch.plateHasRoomFor', { plate: vehicle.plate, room: numberShown(room.toLocaleString('en-GB'), room), kg: numberShown(kg.toLocaleString('en-GB'), kg) }));
    const cannot = loads.find((f) => !this.vehicleCanCarryFreight(vehicle, f.freightId));
    if (cannot) throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.dispatch.cannotCarryItLacksWhat', { plate: vehicle.plate, code: cannot.code }));
    // 2026-11-03 — what is kept cold, beside the cold loads already on the truck taking it over: one body, one temperature.
    // (What comes off the broken vehicle rode together there already.)
    for (const [kind, ref, code] of [...loads.map((f) => ['freight', f.freightId, f.code] as const), ...bagCodes.map((c) => ['tote', c, `bag ${c}`] as const)]) {
      // 2026-11-23 — a bag on a road route goes on only in a vehicle of the route's fleet (step 3c).
      const road = this.roadRefusalSaid(driverDid, { kind, ref });
      if (road) throw refused('FORBIDDEN', said('refuse.dispatch.cannotTake', { plate: vehicle.plate, code, road }));
      const cold = this.coldRefusalSaid(driverDid, kind, ref);
      if (cold) throw refused('CARGO_INCOMPATIBLE', said('refuse.dispatch.cannotTake2', { plate: vehicle.plate, code, cold }));
    }
  }

  /**
   * THE LOADS GO TO ANOTHER DRIVER of the same carrier, after a breakdown: theirs to deliver, or to collect, from now.
   * Each load keeps the reload, which its consignment note writes in box 18 — the one record of it. Goods already taken
   * over are in the new driver's vehicle now; the vehicle they were taken over in stays as the note's carrier box has it.
   * Checked first with assertCanTakeLoads.
   */
  moveLoads(freightIds: string[], toDriverDid: string, reload: { fromPlate: string; toDriverName: string; breakdownId: string; proof: 'pass' | 'office'; by: string; location?: { lat: number; lng: number } }, now: number = Date.now()): void {
    const vehicle = this.fleet.vehicleForDriver(toDriverDid);
    if (!vehicle) throw refused('NOT_COUPLED', said('refuse.dispatch.thatDriverIsNotOn'));
    for (const id of freightIds) {
      const f = this.requireFreight(id);
      const entry: FreightReload = {
        at: new Date(now).toISOString(),
        aboard: f.status === 'in_transit',
        fromPlate: vehicleNow(f)?.plate ?? reload.fromPlate,
        toVehicleId: vehicle.vehicleId,
        toPlate: vehicle.plate,
        toVehicleClass: vehicle.vehicleClass,
        toDriverName: reload.toDriverName,
        breakdownId: reload.breakdownId,
        proof: reload.proof,
        by: reload.by,
        ...(reload.location ? { location: { lat: reload.location.lat, lng: reload.location.lng } } : {}),
      };
      f.claimedBy = toDriverDid;
      f.reloads = [...(f.reloads ?? []), entry];
      delete f.overdue; // when it comes was the other driver's word; this one is asked anew (load-overdue.ts)
      this.freights.set(f.freightId, f);
    }
  }

  /** The loads delivered from a vehicle — the one they were in when handed over — with their weight and the kilometres loaded and empty. */
  deliveriesOf(vehicleId: string): Array<{ deliveredAt: string; weightKg: number; loadedKm?: number; emptyKm?: number }> {
    return this.freightsOfVehicle
      .all(vehicleId)
      .filter((f) => f.status === 'delivered' && f.deliveredAt && vehicleNow(f)?.vehicleId === vehicleId)
      .map((f) => {
        const split = distanceSplit(f.priceBreakdown);
        return { deliveredAt: f.deliveredAt!, weightKg: f.weightKg, ...(split ? { loadedKm: split.loadedKm, emptyKm: split.deadheadKm } : {}) };
      });
  }

  /** The reloads of a load that followed one breakdown — read back from the load, where the note reads them. */
  reloadsAfter(freightId: string, breakdownId: string): FreightReload[] {
    return (this.freights.get(freightId)?.reloads ?? []).filter((r) => r.breakdownId === breakdownId).map((r) => ({ ...r }));
  }

  /** P3b — the plan tried to put this order on its truck and was refused: kept on the order, in the refusal's own words. */
  holdPlanned(freightId: string, why: string | undefined, now: number = Date.now()): void {
    const f = this.freights.get(freightId);
    if (!f?.planned) return;
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { held: _was, ...rest } = f.planned;
    // No reason means it went on after all: the old refusal comes off.
    f.planned = why ? { ...rest, held: { why: why.slice(0, 280), at: new Date(now).toISOString() } } : rest;
    this.freights.set(f.freightId, f);
  }

  /** The vehicle a load was planned on, and whose plan — what a delivery needs to know to send that truck its next trip. */
  planOf(freightId: string): { fleetDid: string; day: string; vehicleId: string } | undefined {
    const f = this.freights.get(freightId);
    const carrier = f ? this.carrierOfOrder(f) : undefined;
    return f?.planned && carrier ? { fleetDid: carrier, day: f.planned.day, vehicleId: f.planned.vehicleId } : undefined;
  }

  freightStatusOf(freightId: string): Freight['status'] | undefined {
    return this.freights.get(freightId)?.status;
  }

  /**
   * THE WINDOW AS THE CARRIER'S CLOCK READS IT (2026-12-02). A window is the door's — "after 15:00" is three in the
   * afternoon where the goods are received — and it was read on the carrier's clock even where the door is in another
   * time zone, so a Nairobi fleet delivering in Kigali was an hour out. The door's clock is its country's, where the
   * country keeps exactly one; 2026-12-10 — in a country with several, the drop point's pin says which (hubClockOf, as a
   * hub's pin); where it cannot, nothing is guessed, and the window is then read as before, on the carrier's. Moved onto the carrier's clock for the day the order is for, because the plan, the driver's times and
   * "late" are all on that clock. Undefined where the words are no window.
   */
  windowForCarrier(f: Freight, now: number = Date.now()): DayWindow | undefined {
    // 2026-12-25 — where the sender wrote no window that can be read, the door's own receiving hours that day are the window.
    const w = windowOf(this.deliveryWindowOf(f)) ?? this.doorWindowOf(f);
    const carrier = this.zoneOfCarrier(f);
    const door = f.destCountry ? hubClockOf(f.destCountry, f.destLocation, now) : undefined;
    if (!w || !carrier || !f.deliverOn || !door || door === carrier) return w;
    const onto = (min: number) => minutesOnClock(f.deliverOn!, min, door, carrier);
    return { ...(w.fromMin !== undefined ? { fromMin: onto(w.fromMin) } : {}), ...(w.toMin !== undefined ? { toMin: onto(w.toMin) } : {}) };
  }

  /**
   * 2026-12-10 — IS ITS WINDOW READ ON THE CARRIER'S CLOCK, the door's not being known (gap 4)? A window there is, the country it goes
   * to keeps more than one clock, and no pin at the drop point says which: windowForCarrier then reads it as written, on the
   * carrier's clock, and the order says so.
   */
  windowOnCarrierClock(f: Freight, now: number = Date.now()): boolean {
    if (!(windowOf(this.deliveryWindowOf(f)) ?? this.doorWindowOf(f)) || !f.destCountry) return false;
    return hubClockChoices(f.destCountry, now).length > 0 && !hubClockOf(f.destCountry, f.destLocation, now);
  }

  /**
   * 2026-12-25 — THE HOURS ITS DOOR RECEIVES GOODS, where it goes to a business's receiving point that said them (the owner: "a
   * driver can arrive at a closed door and the sender pays for the refusal"). Read from the place as it is NOW, never from the
   * load: a door that changed its hours since the load was posted is the door the driver meets. Nothing once the place no longer
   * receives through us, or where it said none.
   */
  doorOf(f: Pick<Freight, 'receiver'>): DoorKept | undefined {
    return f.receiver ? this.places?.receivingDoorAt(f.receiver.siteId) : undefined;
  }

  /**
   * …AS THE WINDOW OF THE DAY IT IS ORDERED FOR: from the door's opening to its closing that day, on the door's clock like any
   * window. Nothing where the order names no day, the door keeps no hours, or it is closed that day (doorClosedOn says that).
   */
  private doorWindowOf(f: Freight): DayWindow | undefined {
    return f.deliverOn ? doorWindowOn(this.doorOf(f), f.deliverOn) : undefined;
  }

  /** …and whether the door takes no goods at all on a day: said by its own hours, never guessed where it keeps none. */
  doorClosedOn(f: Pick<Freight, 'receiver'>, day: string | undefined): boolean {
    return Boolean(day && doorShutOn(this.doorOf(f), day));
  }

  /**
   * …and what a driver reads of it: the hours, and whether it is open now on the door's own clock — its country's where that keeps
   * one clock, else the one the door's pin says (hubClockOf, as for a hub). Where no clock can be told, the hours alone.
   */
  private doorAtStop(f: Freight, now: number): DoorAtStop | undefined {
    const door = this.doorOf(f);
    if (!doorKeeps(door)) return undefined;
    const zone = this.doorClockOf(f, now);
    const openNow = doorOpenNow(door, zone, now);
    const closedDays = doorClosedDaysFrom(door, zone ? clockAt(now, zone).day : earliestToday(now), DOOR_DAYS_AHEAD);
    return { ...(door.hours ? { receivingHours: door.hours } : {}), ...(closedDays.length ? { closedDays } : {}), ...(openNow ? { openNow } : {}) };
  }

  /** The door's own clock: its country's where that keeps one, else the one its pin says (hubClockOf, as for a hub). */
  private doorClockOf(f: Freight, now: number): string | undefined {
    const country = f.destCountry ?? (f.receiver ? this.entities.find(f.receiver.entityId)?.jurisdiction : undefined);
    return hubClockOf(country, f.destLocation, now);
  }

  /**
   * 2026-12-25 — A RECEIVING PLACE CHANGED WHEN IT TAKES GOODS (the weakness: "the sender only learns of it when the carrier plans
   * that day"). Every load booked for it on a day it now keeps closed — by its week or by a single closed day — is told to its
   * sender at once, once for a day: saving the same hours again says nothing, and a day it opens again may be told of again if
   * it closes. Loads delivered, refused or called off are no longer anybody's to move. Answers how many loads stand so, for the
   * place's own people to read.
   */
  tellDoorClosed(siteId: string, now: number = Date.now()): number {
    const from = earliestToday(now);
    let booked = 0;
    for (const f of this.freights.values()) {
      if (f.receiver?.siteId !== siteId || !f.deliverOn || f.deliverOn < from) continue;
      if (f.status === 'delivered' || f.status === 'cancelled' || f.status === 'refused') continue;
      if (!this.doorClosedOn(f, f.deliverOn)) {
        if (f.doorTold) {
          delete f.doorTold;
          this.freights.set(f.freightId, f);
        }
        continue;
      }
      booked += 1;
      if (f.doorTold?.day === f.deliverOn) continue;
      f.doorTold = { day: f.deliverOn, at: new Date(now).toISOString() };
      this.freights.set(f.freightId, f);
      const shipperDid = this.senderDidOf(f);
      if (shipperDid) void this.events.publish(GlosEvent.Pudo.OrderDoorClosed, { freightId: f.freightId, code: f.code, shipperDid, day: f.deliverOn, name: f.receiver.name, place: f.receiver.siteName }, { source: 'pudo' }).catch(() => undefined);
    }
    return booked;
  }

  /** The window the sender gave for delivery, if any — read through the one place that knows where it is kept. */
  deliveryWindowOf(f: Freight): string | undefined {
    return instructionsViewOf(f)?.deliveryWindow;
  }

/* ------------------------------------------------------- an order in several loads -- */

  /** Every load of the order this one belongs to, first to last. One, when the order was never split. */
  loadsOf(freightId: string): Freight[] {
    const f = this.freights.get(freightId);
    if (!f) return [];
    const root = f.partOf?.rootId ?? f.freightId;
    const first = this.freights.get(root);
    return [...(first ? [first] : []), ...this.freightsOfRoot.all(root).filter((x) => x.freightId !== root)]
      .filter((x) => !x.rejoinedInto && (x.freightId === root || x.partOf?.rootId === root))
      .sort((a, b) => (a.partOf?.no ?? 1) - (b.partOf?.no ?? 1));
  }

  /** May this fleet split this order: its own, still without a truck, in nobody else's hands, and not one piece. */
  maySplit(fleetDid: string, f: Freight): boolean {
    return f.contract?.fleetDid === fleetDid && f.status === 'ordered' && !f.handOn && !f.indivisible && !f.rejoinedInto;
  }

  /**
   * SPLIT AN ORDER INTO LOADS. The user, 2026-10-06: an order heavier than the largest truck is split by the office,
   * and the shipper is told. The order becomes its first load (it keeps its code, its tracking link and the shipper's
   * own order number) and a load is made for each of the rest: the same goods, shipper, day, door and instructions,
   * with the weight the office gave it. What each needs to be carried is worked out again from its own weight — two
   * tonnes of bricks do not need what twelve did. A load can itself be split again.
   *
   * Only the fleet the order was ordered from, and only while it is still an order: not on a truck, not handed on
   * (a partner that cannot carry it gives it back), and not goods that are one piece.
   */
  splitOrder(fleetDid: string, freightId: string, loadsKg: number[], by: string, now: number = Date.now()): Freight[] {
    const f = this.freights.get(freightId);
    if (!f || f.contract?.fleetDid !== fleetDid || f.rejoinedInto) throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOrder'));
    if (f.status !== 'ordered') throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsItCan', { status: codeSaid('freight', f.status) }));
    if (f.handOn) throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderHasBeenHanded'));
    if (f.indivisible) throw refused('INVALID_STATE', said('refuse.dispatch.theseGoodsAreOnePiece'));
    const kgs = (Array.isArray(loadsKg) ? loadsKg : []).map((k) => Math.round(Number(k) * 100) / 100);
    if (kgs.length < 2) throw refused('INVALID_INPUT', said('refuse.dispatch.splitItIntoAtLeast'), { field: 'loadsKg' });
    if (kgs.some((k) => !Number.isFinite(k) || k < 1)) throw refused('INVALID_INPUT', said('refuse.dispatch.everyLoadWeighsAtLeast'), { field: 'loadsKg' });
    if (Math.abs(kgs.reduce((s, k) => s + k, 0) - f.weightKg) > 0.5) throw refused('INVALID_INPUT', said('refuse.dispatch.theLoadsMustAddUp', { weightKg: f.weightKg }), { field: 'loadsKg' });
    const before = this.loadsOf(freightId);
    if (before.length - 1 + kgs.length > MAX_ORDER_LOADS) throw refused('INVALID_INPUT', said('refuse.dispatch.anOrderGoesInLoads', { MAX_ORDER_LOADS }), { field: 'loadsKg' });
    const root = before[0];
    const orderKg = root.partOf?.orderKg ?? root.weightKg;
    const at = new Date(now).toISOString();

    // 2026-12-24 — which package goes on which load nobody said: the order's packages are kept with its first load, for when it is put back.
    if (!root.partOf && (root.packages || root.packageLines)) root.unsplit = { ...(root.packages ? { packages: root.packages } : {}), ...(root.packageLines ? { packageLines: root.packageLines } : {}) };
    delete f.packages;
    delete f.packageLines;
    this.reweigh(f, kgs[0]);
    delete f.planned;
    // A plan that left the order out was about the order as it was. Its loads have been in no plan yet.
    delete f.planLeft;
    const made = kgs.slice(1).map((kg) => {
      this.freightSeq += 1;
      const load: Freight = { ...f, freightId: `frt_${randomBytes(5).toString('hex')}`, code: `FRT-${String(this.freightSeq).padStart(3, '0')}`, trackingKey: `T-${randomBytes(5).toString('hex').toUpperCase()}`, createdAt: at };
      delete load.handedBack;
      // What the order's shipper was told about its window was said of the order, under its code: a new load starts unsaid.
      delete load.windowTold;
      delete load.unsplit;
      this.reweigh(load, kg);
      return load;
    });
    // The new loads stand right after the one they were split from; every load of the order is numbered again.
    const all = before.flatMap((x) => (x.freightId === f.freightId ? [f, ...made] : [x]));
    all.forEach((x, i) => {
      x.partOf = { rootId: root.freightId, rootCode: root.code, no: i + 1, of: all.length, orderKg, at, by };
      this.freights.set(x.freightId, x);
    });
    this.tellSplit(root, all.length, false);
    return all;
  }

  /**
   * PUT AN ORDER BACK TOGETHER — the way back from a split, while nobody has acted on it: every load still an order,
   * none on a truck, none handed on. The first load is the order again, at its whole weight; the others stop being
   * loads (kept, so a tracking link somebody was given still says what became of it; in no list from then on).
   */
  rejoinOrder(fleetDid: string, freightId: string, by: string, now: number = Date.now()): Freight {
    const loads = this.loadsOf(freightId);
    const root = loads[0];
    if (!root || root.contract?.fleetDid !== fleetDid) throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOrder'));
    if (loads.length < 2 || !root.partOf) throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsInOne'));
    const moved = loads.find((x) => x.status !== 'ordered' || x.handOn);
    if (moved) throw refused('INVALID_STATE', said(moved.handOn ? 'refuse.dispatch.loadIsHandedOnNoRejoin' : 'refuse.dispatch.loadIsStatusNoRejoin', { no: moved.partOf?.no, code: moved.code, status: codeSaid('freight', moved.status) }));
    const at = new Date(now).toISOString();
    for (const x of loads.slice(1)) {
      x.status = 'cancelled';
      x.cancelledAt = at;
      x.cancellation = { by: fleetDid, role: 'shipper', reason: `Put back together with order ${root.code} by ${by}`, at };
      x.rejoinedInto = root.freightId;
      delete x.planned;
      this.freights.set(x.freightId, x);
    }
    this.reweigh(root, root.partOf.orderKg);
    Object.assign(root, root.unsplit ?? {});
    delete root.unsplit;
    delete root.partOf;
    delete root.planned;
    delete root.planLeft;
    this.freights.set(root.freightId, root);
    this.tellSplit(root, 1, true);
    return root;
  }

  /** A load's weight, and everything that was worked out from it: its class, what must lift it, the body it needs. */
  private reweigh(f: Freight, kg: number): void {
    f.weightKg = Math.round(kg * 100) / 100;
    // The measurements were the whole order's; a load of it has none of its own.
    delete f.dimensionsCm;
    const packaging = f.packaging ?? DEFAULT_PACKAGING;
    f.cargoClass = this.cargo.classify({ kg: f.weightKg });
    f.requiredEquipment = selfLoading(packaging) ? [] : this.cargo.requiredEquipment(f.cargoClass);
    f.bodyDerived = canonicalBody({ requiredCapabilities: f.requiredCapabilities, packaging, natureCode: f.natureCode, weightKg: f.weightKg, indivisible: f.indivisible });
  }

  /** The shipper hears that its order comes in several loads, or in one after all — where it is somebody who can be told. */
  private tellSplit(root: Freight, loads: number, rejoined: boolean): void {
    const shipperDid = root.postedByDid && root.postedByDid !== root.contract?.fleetDid ? root.postedByDid : undefined;
    void this.events
      .publish(GlosEvent.Pudo.OrderSplit, { freightId: root.freightId, code: root.code, loads, rejoined, orderKg: root.partOf?.orderKg ?? root.weightKg, deliverOn: root.deliverOn, fleetName: root.contract?.fleetName ?? '', ...(shipperDid ? { shipperDid } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
  }

/* ------------------------------------------------------------ P4: handing an order on -- */

  /**
   * THE FLEET THAT MUST CARRY A CONTRACT ORDER: the partner that took it, else the fleet it was ordered from. Asked by
   * everything that decides whose queue, whose plan and whose office — so handing an order on moves all of them at once.
   */
  carrierOfOrder(f: Freight): string | undefined {
    return f.handOn?.state === 'partner' ? f.handOn.partner?.fleetDid : f.contract?.fleetDid;
  }

  /** Who must carry the order with this id, or nothing when there is no such order. */
  carrierOfOrderId(freightId: string): string | undefined {
    const f = this.freights.get(freightId);
    return f ? this.carrierOfOrder(f) : undefined;
  }

  /** An order this fleet was ordered from, that it may still hand on: not on a truck, not already a partner's. */
  private ownOrderToHandOn(fleetDid: string, freightId: string): Freight {
    const f = this.requireFreight(freightId);
    if (f.contract?.fleetDid !== fleetDid) throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOrder'));
    if (f.handOn?.state === 'partner') throw refused('INVALID_STATE', said('refuse.dispatch.partnerHasTakenOrder', { partner: f.handOn.partner?.fleetName ?? 'A partner' }));
    return f;
  }

  /**
   * OFFER AN ORDER TO THE FLEET'S PARTNERS. All of them at once; the first to take it carries it. It leaves this
   * fleet's own plan — an order cannot be planned on a truck and offered away in the same breath.
   */
  offerToPartners(fleetDid: string, freightId: string, partners: Array<{ fleetDid: string; fleetName: string }>, by: string, now: number = Date.now()): Freight {
    const f = this.ownOrderToHandOn(fleetDid, freightId);
    if (f.status !== 'ordered') throw refused('INVALID_STATE', said(f.status === 'available' ? 'refuse.dispatch.orderOnOpenBoardTakeBack' : 'refuse.dispatch.orderStatusNoLongerOffered', { status: codeSaid('freight', f.status) }));
    if (partners.length === 0) throw refused('INVALID_STATE', said('refuse.dispatch.youHaveNoPartnerFleet'));
    f.handOn = { state: 'offered', at: new Date(now).toISOString(), by, offeredTo: partners.map((p) => ({ fleetDid: p.fleetDid, fleetName: p.fleetName })) };
    delete f.planned;
    this.freights.set(f.freightId, f);
    return f;
  }

  /** The partners an order is on offer to right now. Empty when it is not on offer. */
  offeredTo(freightId: string): Array<{ fleetDid: string; fleetName: string }> {
    const f = this.freights.get(freightId);
    return f?.handOn?.state === 'offered' ? [...(f.handOn.offeredTo ?? [])] : [...(f?.handOn?.onward?.offeredTo ?? [])];
  }

  /** 2026-12-07 — the orders on offer to this fleet right now, by a partner or passed on by one (the review of W5: a fleet SeeBuyGet
   * staff stopped comes off them). Live orders only: an order still on offer is never archived. */
  offersOpenTo(fleetDid: string): string[] {
    return [...this.freights.values()]
      .filter((f) => f.status === 'ordered' && ((f.handOn?.state === 'offered' && Boolean(f.handOn.offeredTo?.some((p) => p.fleetDid === fleetDid))) || Boolean(f.handOn?.onward?.offeredTo.some((p) => p.fleetDid === fleetDid))))
      .map((f) => f.freightId);
  }

  /** How an order has been handed on, as it stands — a copy, for whoever has to tell people after it changes. */
  handOnOf(freightId: string): Freight['handOn'] {
    const h = this.freights.get(freightId)?.handOn;
    return h ? { ...h, ...(h.onward ? { onward: { ...h.onward, offeredTo: [...h.onward.offeredTo] } } : {}) } : undefined;
  }

  /** The fleet an order was ordered from. */
  contractFleetOf(freightId: string): { fleetDid: string; fleetName: string } | undefined {
    const c = this.freights.get(freightId)?.contract;
    return c ? { fleetDid: c.fleetDid, fleetName: c.fleetName } : undefined;
  }

  /** The orders of one fleet that one partner is offering on right now. */
  onwardOffersOf(contractFleetDid: string, holderDid: string): Freight[] {
    return [...this.freights.values()].filter((f) => f.contract?.fleetDid === contractFleetDid && f.handOn?.state === 'partner' && f.handOn.partner?.fleetDid === holderDid && Boolean(f.handOn.onward));
  }

  /**
   * A PARTNER THAT TOOK AN ORDER OFFERS IT ON to fleets of its own — all of them at once, the first to take it
   * carries it. ONE STEP AND NO FURTHER: an order that was itself passed on is carried or given back. The fleet it
   * was ordered from is not asked to take its own order back this way, and the order leaves the partner's own plan
   * while the offer stands. WHETHER the partner may do this at all is the offering fleet's to say, and is asked by
   * the caller — and again when the order is taken.
   *
   * `partners` are the ones that may be offered work now; `named` every partner the holder has. 2026-12-07 — when the order
   * could go on to some, and SeeBuyGet staff stopped every one of them, that is the answer — never which nor why (W5). It is
   * asked after the order's own state, so an order on a truck or already on offer is told that instead (the second review). It
   * is said of the fleets this order could go on to, not of all the holder's partners: the fleet it was ordered from may still
   * work, and is not asked to take its own order back (the third review).
   */
  passOnOffer(holderDid: string, freightId: string, partners: Array<{ fleetDid: string; fleetName: string }>, by: string, now: number = Date.now(), named: Array<{ fleetDid: string }> = partners): Freight {
    const f = this.freights.get(freightId);
    if (!f || f.handOn?.state !== 'partner' || f.handOn.partner?.fleetDid !== holderDid) throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOrder'));
    if (f.handOn.via) throw refused('INVALID_STATE', said('refuse.dispatch.passedThisOrderOnTo', { fleetName: f.handOn.via.fleetName }));
    if (f.status !== 'ordered') throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsItCan2', { status: codeSaid('freight', f.status) }));
    if (f.handOn.onward) throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsAlreadyOn'));
    const onward = <P extends { fleetDid: string }>(list: P[]): P[] => list.filter((p) => p.fleetDid !== holderDid && p.fleetDid !== f.contract!.fleetDid);
    const to = onward(partners);
    if (to.length === 0) throw refused('INVALID_STATE', said(onward(named).length > 0 ? 'refuse.dispatch.noOnwardPartnerTakesWorkNow' : 'refuse.dispatch.youHaveNoPartnerFleet2'));
    f.handOn = { ...f.handOn, onward: { at: new Date(now).toISOString(), by, offeredTo: to.map((p) => ({ fleetDid: p.fleetDid, fleetName: p.fleetName })) } };
    delete f.planned;
    this.freights.set(f.freightId, f);
    return f;
  }

  /**
   * Is this an order no market may see: under a contract, and not released to the open board? One answer for every
   * list, series and figure that describes the open market.
   */
  isPrivateOrder(f: Freight): boolean {
    return Boolean(f.contract) && f.handOn?.state !== 'board';
  }

  /** The offering fleet takes its offer back, while nobody has taken the order. */
  withdrawOffer(fleetDid: string, freightId: string): Freight {
    // The partner that took it, taking back its own offer to pass it on: the order is its to carry again.
    const held = this.freights.get(freightId);
    if (held?.handOn?.state === 'partner' && held.handOn.partner?.fleetDid === fleetDid) {
      if (!held.handOn.onward) throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsNotOn'));
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { onward: _taken, ...rest } = held.handOn;
      held.handOn = rest;
      this.freights.set(held.freightId, held);
      return held;
    }
    const f = this.ownOrderToHandOn(fleetDid, freightId);
    if (f.handOn?.state !== 'offered') throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsNotOn'));
    delete f.handOn;
    this.freights.set(f.freightId, f);
    return f;
  }

  /**
   * A PARTNER ANSWERS AN OFFER. Taking it makes the order the partner's to plan and carry — first come: the others
   * are no longer asked. Leaving it takes only that partner off the offer; when the last one has, the offer has run
   * out and the order is back with nobody. A fleet the order was never offered to is told there is no such offer —
   * the same answer as once somebody else has taken it.
   */
  answerOffer(partnerDid: string, freightId: string, take: boolean, by: string, now: number = Date.now(), mayPassOn: (contractFleetDid: string, holderDid: string) => boolean = () => false): Freight {
    const f = this.freights.get(freightId);
    const onward = f?.handOn?.state === 'partner' ? f.handOn.onward : undefined;
    const mine = (f?.handOn?.state === 'offered' ? f.handOn.offeredTo : onward?.offeredTo)?.find((p) => p.fleetDid === partnerDid);
    if (!f || !mine || f.status !== 'ordered') throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOfferItMay'));
    if (onward) {
      // AN ORDER BEING PASSED ON. Taking it is the moment the goods go one fleet further than the fleet their
      // shipper chose — so the offering fleet's leave is asked HERE, not only when the offer was made: it may have
      // been withdrawn since. With no answer, the answer is no.
      const holder = f.handOn!.partner!;
      // eslint-disable-next-line @typescript-eslint/no-unused-vars
      const { onward: _open, ...held } = f.handOn!;
      if (take) {
        if (!mayPassOn(f.contract!.fleetDid, holder.fleetDid)) throw refused('INVALID_STATE', said('refuse.dispatch.fleetDoesNotLetPassOn', { fleetName: f.contract!.fleetName, holder: holder.fleetName }));
        f.handOn = { state: 'partner', at: held.at, by: held.by, partner: mine, via: holder, takenAt: new Date(now).toISOString(), takenBy: by };
        delete f.planned;
      } else {
        const rest = onward.offeredTo.filter((p) => p.fleetDid !== partnerDid);
        f.handOn = rest.length ? { ...held, onward: { ...onward, offeredTo: rest } } : held;
      }
      this.freights.set(f.freightId, f);
      return f;
    }
    if (take) {
      f.handOn = { state: 'partner', at: f.handOn!.at, by: f.handOn!.by, partner: mine, takenAt: new Date(now).toISOString(), takenBy: by };
    } else {
      const rest = f.handOn!.offeredTo!.filter((p) => p.fleetDid !== partnerDid);
      if (rest.length) f.handOn = { ...f.handOn!, offeredTo: rest };
      else delete f.handOn;
    }
    this.freights.set(f.freightId, f);
    return f;
  }

  /**
   * A PARTNER GIVES BACK an order it had taken, before it is on a truck — with a reason, because the fleet it came
   * from now has less time to do something about it than it had. Once it is on a truck it is carried.
   */
  handBackToPartner(partnerDid: string, freightId: string, reason: string, now: number = Date.now()): Freight {
    const f = this.freights.get(freightId);
    if (!f || f.handOn?.state !== 'partner' || f.handOn.partner?.fleetDid !== partnerDid) throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOrder'));
    const why = (reason ?? '').trim();
    if (why.length < 3) throw refused('REASON_REQUIRED', said('refuse.dispatch.sayWhyYouAreGiving'));
    if (f.status !== 'ordered') throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsItIs', { status: codeSaid('freight', f.status) }));
    // Fleets it is still on offer to would be left answering an offer that had quietly ceased to exist.
    if (f.handOn.onward) throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsOnOffer'));
    // Back to whoever it came from: the partner that passed it on, when there was one, else the fleet it was ordered from.
    const via = f.handOn.via;
    f.handedBack = [...(f.handedBack ?? []), { fleetName: f.handOn.partner.fleetName, reason: why.slice(0, 280), at: new Date(now).toISOString(), ...(via ? { toFleetDid: via.fleetDid } : {}) }];
    if (via) f.handOn = { state: 'partner', at: f.handOn.at, by: f.handOn.by, partner: via };
    else delete f.handOn;
    delete f.planned;
    this.freights.set(f.freightId, f);
    return f;
  }

  /**
   * RELEASE AN ORDER TO THE OPEN BOARD: any checked carrier may now take it, at the board's price, and the drivers
   * near its collection point are told. It is still settled between the parties — the fleet pays whoever it hired.
   * The contract it was ordered under stays on it: the papers are still the shipper's and the fleet's.
   */
  releaseToBoard(fleetDid: string, freightId: string, by: string, now: number = Date.now()): Freight {
    const f = this.ownOrderToHandOn(fleetDid, freightId);
    if (f.status !== 'ordered') throw refused('INVALID_STATE', said(f.status === 'available' ? 'refuse.dispatch.orderAlreadyOnOpenBoard' : 'refuse.dispatch.orderStatusNoLongerReleased', { status: codeSaid('freight', f.status) }));
    f.status = 'available';
    f.handOn = { state: 'board', at: new Date(now).toISOString(), by };
    delete f.planned;
    this.freights.set(f.freightId, f);
    void this.events
      .publish(GlosEvent.Pudo.FreightPosted, { freightId: f.freightId, code: f.code, pickupLocation: f.pickupLocation, destLabel: f.destLabel, weightKg: f.weightKg, cargoClass: f.cargoClass }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /** Take an order back off the open board, while nobody has taken it. Offers already on drivers' phones lapse. */
  takeBackFromBoard(fleetDid: string, freightId: string): Freight {
    const f = this.requireFreight(freightId);
    if (f.contract?.fleetDid !== fleetDid || f.handOn?.state !== 'board') throw refused('NOT_FOUND', said('refuse.dispatch.noSuchOrderOnThe'));
    if (f.status !== 'available') throw refused('INVALID_STATE', said('refuse.dispatch.aCarrierHasItThis', { status: codeSaid('freight', f.status) }));
    f.status = 'ordered';
    delete f.handOn;
    this.freights.set(f.freightId, f);
    for (const o of this.offers.values()) if (o.ref === f.freightId && o.status === 'pending') o.status = 'expired';
    void this.events.publish(GlosEvent.Pudo.OrderChanged, { freightId: f.freightId, code: f.code }, { source: 'pudo' }).catch(() => undefined);
    return f;
  }

  /** FP6 — the load behind a tracking key, or nothing. The key is the credential: no other lookup is offered. */
  freightByTrackingKey(trackingKey: string): Freight | undefined {
    return this.freightsOfTrackingKey.of(trackingKey)[0] ?? this.freightsOfTrackingKey.older(trackingKey, 1).records[0];
  }

  /** Round 19 — a load by the code printed on its label (`FRT-12`), as a person types it. */
  freightByCode(code: string): Freight | undefined {
    return this.freightsOfCode.of(code)[0] ?? this.freightsOfCode.older(code, 1).records[0];
  }

  /**
   * FP6 — the shipper's verdict on a delivered load. Delivered only (there is nothing to judge before), within
   * the window, and only while a carrier is on the record. Last wins on the same load; the driver's composite
   * moves with it. Recorded on the freight so the shipper's list can show what they said.
   */
  rateFreight(freightId: string, byDid: string, input: { stars: number; issues?: DriverIssue[] }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (f.status !== 'delivered') throw refused('INVALID_STATE', said('refuse.dispatch.freightIsALoadIs', { status: codeSaid('freight', f.status) }));
    if (!f.claimedBy) throw refused('INVALID_STATE', said('refuse.dispatch.noCarrierIsRecordedOn'));
    if (f.deliveredAt && now - new Date(f.deliveredAt).getTime() > FREIGHT_RATING_WINDOW_DAYS * 86_400_000) throw refused('WINDOW_EXPIRED', said('refuse.dispatch.aLoadIsRatedWithin', { FREIGHT_RATING_WINDOW_DAYS }));
    const { rating } = this.ratings.rateFreight({ freightId: f.freightId, driverDid: f.claimedBy, byDid, stars: input.stars, issues: input.issues });
    f.rating = { stars: rating.stars, issues: rating.issues, at: rating.at, by: byDid };
    this.freights.set(f.freightId, f);
    return f;
  }

  private driverNameOf(did: string): string | undefined {
    try {
      return this.drivers.get(did).displayName;
    } catch {
      return undefined;
    }
  }

  /** The proposals on a load, newest first. The poster's whole view of the negotiation. */
  proposalsFor(freightId: string): FreightProposal[] {
    return [...this.proposals.values()].filter((p) => p.freightId === freightId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  /** A driver pulls their own price back — before a poster acts on a number they no longer mean. */
  withdrawProposal(proposalId: string, driverDid: string, now: number = Date.now()): FreightProposal {
    const p = this.requireProposal(proposalId);
    if (p.driverDid !== driverDid) throw refused('FORBIDDEN', said('refuse.dispatch.thatProposalIsNotYours'));
    if (p.status !== 'open') throw refused('INVALID_STATE', said('refuse.dispatch.proposalIs', { status: codeSaid('proposal', p.status) }));
    p.status = 'withdrawn';
    p.decidedAt = new Date(now).toISOString();
    this.proposals.set(p.proposalId, p);
    return p;
  }

  /** The poster says no to one price without closing the negotiation — the load and the others stay open. */
  declineProposal(proposalId: string, now: number = Date.now()): FreightProposal {
    const p = this.requireProposal(proposalId);
    if (p.status !== 'open') throw refused('INVALID_STATE', said('refuse.dispatch.proposalIs', { status: codeSaid('proposal', p.status) }));
    p.status = 'declined';
    p.decidedAt = new Date(now).toISOString();
    this.proposals.set(p.proposalId, p);
    return p;
  }

  /**
   * The poster takes a price — and THAT is what claims the load.
   *
   * Everything is re-checked against the world as it is now, not as it was when the price was named: the
   * driver may have de-coupled, re-coupled to an unsuitable vehicle, filled their capacity, or dropped below
   * the rating floor since. A proposal is an offer to treat with a shelf life, not a reservation.
   */
  /** This driver's own open price on a load, as the board says it: the price back, accepted and being paid, or taken back. */
  private mineOf(p: FreightProposal, f: Freight): { proposalId: string; price: number; counter?: FreightProposal['counter']; awaitingPayment?: string; counterTaken?: boolean } {
    return {
      proposalId: p.proposalId,
      price: p.price,
      ...(p.counter ? { counter: p.counter } : {}),
      ...(f.payHold?.proposalId === p.proposalId ? { awaitingPayment: f.payHold.until } : {}),
      ...(p.counterTaken ? { counterTaken: true } : {}),
    };
  }

  /**
   * 2026-11-13 — THE POSTER ANSWERS A PRICE WITH ITS OWN (unusual loads, U4: "the poster accepts, counters or waits"). Kept on the
   * driver's price until the driver takes it or names another; said wrong, refused in words; over the load's budget, refused —
   * the poster could not pay it. The driver is told on the bell.
   */
  counterProposal(proposalId: string, input: { price: number; note?: string; by?: string }, now: number = Date.now()): FreightProposal {
    const p = this.requireProposal(proposalId);
    if (p.status !== 'open') throw refused('INVALID_STATE', said('refuse.dispatch.proposalIs', { status: codeSaid('proposal', p.status) }));
    const f = this.requireFreight(p.freightId);
    if (!Number.isFinite(input.price) || input.price <= 0) throw refused('INVALID_INPUT', said('refuse.dispatch.nameAPriceAboveZero'));
    const price = Math.round(input.price * 100) / 100;
    if (price === p.price) throw refused('INVALID_INPUT', said('refuse.dispatch.thatIsTheDriverS'));
    if (f.maxSpend != null && this.shipperBill(price, f).gross > f.maxSpend) throw refused('BUDGET_EXCEEDED', said('refuse.dispatch.thatPriceComesToMore'));
    const note = input.note?.trim().slice(0, 280);
    p.counter = { price, ...(note ? { note } : {}), at: new Date(now).toISOString(), ...(input.by ? { by: input.by } : {}) };
    this.proposals.set(p.proposalId, p);
    const money = f.postedCurrency ? moneyShown(`${f.postedCurrency} ${price.toLocaleString('en')}`, price, f.postedCurrency) : numberShown(price.toLocaleString('en'), price);
    void this.notifications
      ?.notify(p.driverDid, { kind: 'freight_counter', ...noticeOf(said('dispatchService.counter.title', { code: f.code }), said('dispatchService.counter.body', { money, description: f.description })), link: '/?board', tag: `counter:${p.proposalId}`, data: { freightId: f.freightId, proposalId: p.proposalId } })
      .catch(() => undefined);
    return p;
  }

  /** 2026-11-13 — the driver takes the poster's price back: the load is committed at it, as an accepted price is (U4). */
  takeCounter(proposalId: string, driverDid: string, now: number = Date.now()): { proposal: FreightProposal; freight: Freight } {
    const p = this.requireProposal(proposalId);
    if (p.driverDid !== driverDid) throw refused('FORBIDDEN', said('refuse.dispatch.thatPriceIsNotYours'));
    if (p.status !== 'open') throw refused('INVALID_STATE', said('refuse.dispatch.proposalIs', { status: codeSaid('proposal', p.status) }));
    if (!p.counter) throw refused('INVALID_STATE', said('refuse.dispatch.thePosterHasNotAnswered'));
    // 2026-12-07 — kept off the road: the price back is not taken, and a poster is not asked to pay for a load nobody may carry.
    this.fleet.assertTakesNew(driverDid, 'driver', now);
    this.assertLoadsOpen(driverDid, 'driver', now);
    // 2026-11-13 — a load paid first: taking the price back makes it the person's to pay, and the load is committed when it is.
    const f = this.requireFreight(p.freightId);
    if (f.escrow) {
      p.counterTaken = new Date(now).toISOString();
      this.proposals.set(p.proposalId, p);
      void this.notifications
        ?.notify(f.postedByDid ?? '', { kind: 'load_payment', ...noticeOf(said('dispatchService.taken.title', { code: f.code }), said('dispatchService.taken.body')), link: '/?screen=parcels', tag: `take:${p.proposalId}`, data: { freightId: f.freightId } })
        .catch(() => undefined);
      return { proposal: p, freight: f };
    }
    return this.acceptProposal(proposalId, now, p.counter.price);
  }

  acceptProposal(proposalId: string, now: number = Date.now(), agreedPrice?: number): { proposal: FreightProposal; freight: Freight } {
    const p = this.requireProposal(proposalId);
    if (p.status !== 'open') throw refused('INVALID_STATE', said('refuse.dispatch.proposalIs', { status: codeSaid('proposal', p.status) }));
    const f = this.requireFreight(p.freightId);
    // 2026-12-07 — the driver was kept off the road after naming the price: the poster hears only that they cannot now.
    this.fleet.assertTakesNew(p.driverDid, 'counter', now);
    // 2026-12-27 — the same for a driver whose new loads were paused since: whose rating it is about is not the poster's to read.
    this.assertLoadsOpen(p.driverDid, 'poster', now);
    const vehicle = this.fleet.vehicleForDriver(p.driverDid);
    if (!vehicle) throw refused('NOT_COUPLED', said('refuse.dispatch.thatDriverIsNoLonger'));
    if (f.weightKg > this.remainingCapacity(p.driverDid)) throw refused('CAPACITY_EXCEEDED', said('refuse.dispatch.thatDriverNoLongerHas'));
    // S31/S32 — the same capability/equipment re-check the counter claim does. Coupling is re-assignable, so
    // what held when the price was named may not hold now.
    const need = this.loadRequirements('freight', f.freightId);
    if (
      need.capabilities.some((cap) => !vehicle[cap]) ||
      !DispatchService.hasEquipmentFor(vehicle, need.equipment) ||
      (need.bulk && !vehicle.carriesBulk) ||
      (need.fragile && !vehicle.allowsFragile)
    ) {
      throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.dispatch.thatDriverSCurrentVehicle'));
    }
    if (this.workRefusal(p.driverDid, f, vehicle)) throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.dispatch.thatDriverCanNoLonger'));
    this.requireBorderAllows(vehicle, p.driverDid, 'freight', f.freightId);

    // The commit runs first: if it throws (budget, status, rating) nothing is marked accepted and the
    // negotiation is left exactly as it was, so the poster can raise a cap and try the same price again.
    const freight = this.lockFreightToDriver(f, p.driverDid, vehicle, { deadheadKm: p.deadheadKm, loadedKm: p.loadedKm }, agreedPrice ?? p.price, now);
    const at = new Date(now).toISOString();
    p.status = 'accepted';
    if (agreedPrice != null) p.agreedPrice = agreedPrice;
    p.decidedAt = at;
    this.proposals.set(p.proposalId, p);
    // Everyone else's price is now moot — say so explicitly rather than leaving open proposals against a load
    // that is gone. 'superseded' is a distinct outcome from 'declined': nobody judged these numbers.
    for (const other of this.proposals.values()) {
      if (other.freightId === f.freightId && other.proposalId !== p.proposalId && other.status === 'open') {
        other.status = 'superseded';
        other.decidedAt = at;
        this.proposals.set(other.proposalId, other);
      }
    }
    // Retire any live counter-offers on the same load, exactly as an instant claim does.
    for (const o of this.offers.values()) if (o.ref === f.freightId && o.status === 'pending') o.status = 'ignored';
    void this.events.publish(GlosEvent.Pudo.LoadClaimed, { driverDid: p.driverDid, kind: 'freight', ref: f.freightId, weightKg: f.weightKg }, { source: 'pudo' }).catch(() => undefined);
    return { proposal: p, freight };
  }

  /**
   * FP5 — the fleet office puts a load on one of its drivers.
   *
   * The third door to the one commit (lockFreightToDriver), beside the counter claim and an accepted
   * proposal, and it passes every gate they pass: the driver must be ON A SHIFT (a load is put on a vehicle,
   * and the price is that vehicle's), with room, with the capability and the papers the road needs, under
   * the shipper's budget and above the rating floor. What differs is who decided — recorded on the freight,
   * so a driver who did not choose this work can see that, and so the office's decisions are on the record.
   *
   * A load posted for negotiation cannot be assigned: its price is not settled, and an office committing
   * a driver at a counter rate would take it at a number nobody agreed to.
   *
   * Priced from where the driver IS, because the empty run is real kilometres the shipper pays for. A shift
   * that has never reported a position is priced from the pickup — an unknown empty run is not billed.
   */
  assign(freightId: string, driverDid: string, by: { managerDid: string; name?: string }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    // P1 — whose order it is comes before anything about the truck: another fleet learns nothing about whether it fits.
    if (f.status === 'ordered' && this.carrierOfOrder(f) !== by.managerDid) throw refused('FORBIDDEN', said('refuse.dispatch.thisIsAnOrderUnder'));
    if (f.status === 'ordered' && (f.handOn?.state === 'offered' || f.handOn?.onward)) throw refused('INVALID_STATE', said('refuse.dispatch.thisOrderIsOnOffer2'));
    // 2026-12-07 — a driver kept off the road is given nothing new: the office reads the driver's name and why. An order placed
    // with the fleet before staff stopped it is still put on its drivers (W5).
    this.fleet.assertTakesNew(driverDid, 'office', now, f.status === 'ordered');
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle) throw refused('NOT_COUPLED', said('refuse.dispatch.thatDriverIsNotOn2'));
    if (commitModeOf(f) === 'negotiate') throw refused('NEGOTIATION_REQUIRED', said('refuse.dispatch.thisLoadIsPostedFor2'));
    if (f.weightKg > this.remainingCapacity(driverDid)) throw refused('CAPACITY_EXCEEDED', said('refuse.dispatch.thatDriverSVehicleHas'));
    // 2026-11-01 — too big for the load space the fleet declared: said as that, not as a missing capability.
    const tooBig = volumeRefusalSaid(f.volumeM3, vehicle);
    if (tooBig) throw refused('CAPACITY_EXCEEDED', tooBig);
    if (!this.vehicleCanCarryFreight(vehicle, f.freightId)) {
      throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.dispatch.thatDriverSVehicleLacks'));
    }
    this.requireBorderAllows(vehicle, driverDid, 'freight', f.freightId);
    const at = this.fleet.activeForDriver(driverDid)?.location;
    const deadheadKm = at ? round1(this.router.roadKm(at, f.pickupLocation)) : 0;
    const loadedKm = round1(f.destLocation ? this.router.roadKm(f.pickupLocation, f.destLocation) : 0);
    const freight = this.lockFreightToDriver(f, driverDid, vehicle, { deadheadKm, loadedKm }, undefined, now, by.managerDid);
    const atIso = new Date(now).toISOString();
    freight.assignedBy = { managerDid: by.managerDid, ...(by.name ? { name: by.name } : {}), at: atIso };
    this.freights.set(freight.freightId, freight);
    // Everyone else's price and every live counter-offer on this load are moot now, exactly as after a claim.
    for (const other of this.proposals.values()) {
      if (other.freightId === f.freightId && other.status === 'open') {
        other.status = 'superseded';
        other.decidedAt = atIso;
        this.proposals.set(other.proposalId, other);
      }
    }
    for (const o of this.offers.values()) if (o.ref === f.freightId && o.status === 'pending') o.status = 'ignored';
    // Taking a load is saying where you are going — the same restraint as a claim (deriveLegFromLoad).
    if (f.destLocation) this.fleet.deriveLegFromLoad(driverDid, { fromLabel: f.pickupLabel, from: f.pickupLocation, toLabel: f.destLabel, to: f.destLocation });
    void this.events.publish(GlosEvent.Pudo.LoadClaimed, { driverDid, kind: 'freight', ref: f.freightId, weightKg: f.weightKg }, { source: 'pudo' }).catch(() => undefined);
    void this.events
      .publish(GlosEvent.Pudo.FreightAssigned, { freightId: f.freightId, code: f.code, driverDid, managerDid: by.managerDid, byName: by.name, pickupLabel: f.pickupLabel, destLabel: f.destLabel, weightKg: f.weightKg, earning: driverPayOf(freight), currency: lockedCurrencyOf(freight) }, { source: 'pudo' })
      .catch(() => undefined);
    return freight;
  }

  /** Lookups the controller needs to authorise a negotiation before it acts. Read-only. */
  requireProposalPublic(proposalId: string): FreightProposal {
    return this.requireProposal(proposalId);
  }

  requireFreightPublic(freightId: string): Freight {
    return this.requireFreight(freightId);
  }

  private requireProposal(proposalId: string): FreightProposal {
    const p = this.proposals.get(proposalId);
    if (!p) throw refused('NOT_FOUND', said('refuse.dispatch.proposalNotFound'));
    return p;
  }

  /**
   * How often work at a given price is actually taken — the instrument for the question nobody could answer.
   *
   * *"Below some fee nobody takes the hop, and that number decides how dense the node network has to be."*
   * The data for it was never missing: every offer carries what it would pay and what the driver did about
   * it. Nothing read it. This reads it, and deliberately reports a CURVE rather than a threshold — see the
   * four rules in `offer-response.ts`, of which the sharpest is that a lapsed offer is not a refusal.
   *
   * KNOWN LIMIT, reported rather than papered over: offers live in memory, so the window is usually "since
   * the last restart". `observedFrom`/`observedTo` are read off the offers themselves so a reader can see
   * the real edges instead of trusting a period we never had the data to fill.
   */
  offerResponse(opts: { kind?: 'tote' | 'freight'; driverDid?: string } = {}, now: number = Date.now()): OfferResponse {
    const offers = [...this.offers.values()].filter(
      (o) => (!opts.kind || o.kind === opts.kind) && (!opts.driverDid || o.driverDid === opts.driverDid),
    );
    return buildOfferResponse(offers, now);
  }

  ignore(offerId: string): Offer {
    const offer = this.requireOffer(offerId);
    if (offer.status === 'pending') {
      offer.status = 'ignored';
      // "Not now", in the app or from the notice: whoever waits on this answer hears it now, not when the offer lapses.
      try {
        this.declined?.(offer);
      } catch (err) {
        Logger.warn(`after "not now" on ${offerId}: ${(err as Error).message}`, DispatchService.name);
      }
    }
    return offer;
  }

  /** Offers still awaiting an answer (lapsed ones are reported as auto-ignored). */
  activeOffersFor(driverDid: string, now: number = Date.now()): Offer[] {
    // 2026-12-07 — none while kept off the road: an offer made before the hold would only be refused when taken.
    if (!this.fleet.takesNew(driverDid, now)) return [];
    const live: Offer[] = [];
    for (const o of this.offers.values()) {
      if (o.driverDid !== driverDid) continue;
      if (o.status === 'pending' && new Date(o.expiresAt).getTime() <= now) o.status = 'expired'; // auto-ignore
      if (o.status === 'pending') live.push(o);
    }
    return live.sort((a, b) => a.detourKm - b.detourKm);
  }

  // --- capacity ---

  /** Total load the fleet manager set on the vehicle, minus everything the driver is already carrying. */
  remainingCapacity(driverDid: string): number {
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle) return 0;
    const toteKg = this.bagsHeldBy(driverDid).reduce((s, t) => s + t.weightKg, 0);
    const freightKg = this.freightsOfClaimer.of(driverDid).filter((f) => f.claimedBy === driverDid && (f.status === 'claimed' || f.status === 'in_transit')).reduce((s, f) => s + f.weightKg, 0);
    // 2026-11-05 — and the room a driver promised by taking parcels on ahead (pre-drop-off): promised once, not twice.
    const ahead = this.aheadOf?.(driverDid).kg ?? 0;
    return Math.round((vehicle.capacityKg - toteKg - freightKg - this.looseKgOn(driverDid) - ahead) * 100) / 100;
  }

  /** 2026-11-05 — the room held by parcels a driver took on ahead (PickupAheadService registers it; it sits above dispatch). */
  private aheadOf?: (driverDid: string) => { kg: number; bags: number };

  registerAhead(fn: (driverDid: string) => { kg: number; bags: number }): void {
    this.aheadOf = fn;
  }

  /**
   * 2026-11-05 — A BAG GIVEN TO THE DRIVER WHO TOOK ITS PARCELS ON AHEAD (pre-drop-off; the owner: "the one the bag is
   * offered to once sealed"). Claimed for them with the checks a claim makes — a vehicle, room for its kilos and a bag
   * place, what the bag asks of the vehicle, the cold, the border, the declaration. The caller marks the promise given
   * first, so the room it held is not counted beside the bag. Returns why it could not be, or nothing when it was claimed.
   */
  claimBagFor(code: string, driverDid: string, now: number = Date.now()): SayValue | undefined {
    // 2026-11-27 — why not, as phrases where the words are ours, so the driver reads it in their language (details.ts).
    // 2026-12-07 — a driver kept off the road since taking them on is given no bag: why, in their words.
    if (!this.fleet.takesNew(driverDid, now)) return this.fleet.notTakingSaid(driverDid, 'driver', now);
    // …and none over the shift limit (FP8), as a claim refuses one.
    if (this.fleet.overHours(driverDid, now)) return this.fleet.overHoursSaid(driverDid, now);
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle) return said('pickupAhead.refused.reason.noVehicle');
    const tote = this.totes.requireByCode(code);
    if (tote.status !== 'available') return said('pickupAhead.refused.reason.status', { status: said(`bag.status.${tote.status}` as NoticeKey) });
    if (this.atHubDown(tote.locationId)) return said('pickupAhead.refused.reason.hubDown');
    if (this.atShopClosed(tote.locationId, now)) return said('pickupAhead.refused.reason.shopClosed');
    if (tote.weightKg > this.remainingCapacity(driverDid)) return said('pickupAhead.refused.reason.tooHeavy', { kg: tote.weightKg });
    if (this.remainingTotes(driverDid) < bagPlacesOf(tote.capacityUnits)) return said('pickupAhead.refused.reason.noPlace');
    const need = this.loadRequirements('tote', code);
    if (need.capabilities.some((cap) => !vehicle[cap]) || !DispatchService.hasEquipmentFor(vehicle, need.equipment) || (need.bulk && !vehicle.carriesBulk) || (need.fragile && !vehicle.allowsFragile)) {
      return said('pickupAhead.refused.reason.cannotCarry');
    }
    const road = this.roadRefusalSaid(driverDid, { kind: 'tote', ref: code });
    if (road) return road;
    const cold = this.coldRefusalSaid(driverDid, 'tote', code);
    if (cold) return cold;
    try {
      this.requireBorderAllows(vehicle, driverDid, 'tote', code);
      this.declarations?.assertMayCarry(driverDid, now);
    } catch (err) {
      // An unsigned security declaration, said as a phrase; anything else in the words it was refused with.
      return (err instanceof GlosError ? declarationRefusalSaid(err) : undefined) ?? (err as Error).message;
    }
    this.totes.markClaimed(code, driverDid, this.roadKeptFor(code));
    this.lockToteHaul(code, vehicle);
    return undefined;
  }

  /**
   * 2026-11-05 — the kilos counters handed a driver loose (ParcelService.onBusWith), which were counted nowhere: a bike given
   * 15 kg at one counter had all 20 left at the next, and a bag loaded after them was weighed against bags alone. Unknown
   * driver → nothing, as the other reads of the registry here fail open.
   */
  private looseKgOn(driverDid: string): number {
    if (!this.parcels) return 0;
    let badgeId: string | undefined;
    try {
      badgeId = this.drivers.get(driverDid).badgeId;
    } catch {
      return 0;
    }
    return this.parcels.onBusWith(badgeId).reduce((s, p) => s + p.weightKg, 0);
  }

  /**
   * The platform's take on THIS freight — the selling sister's dedicated-lane stack.
   *
   * One helper, used by every gate and by the billing, because they must not disagree: a load that passed
   * a budget check at one rate and then billed at another would overshoot a cap the shipper was promised.
   *
   * No sister where there is no shipper — a counter-booked cash freight settles off-platform, so nobody is
   * billed and there is no seller whose rate could apply. Falls back rather than throwing for the same
   * reason everywhere else does: a pricing lookup must never be what stops a load being offered.
   */
  /** The company whose rates price a load: the one it names as its seller (a person's door load), else its store's. */
  private billingEntityOf(f?: { shipperDid?: string; sellerEntityId?: string }): string | undefined {
    if (f?.sellerEntityId) return f.sellerEntityId;
    return f?.shipperDid ? this.vendors.entityIdOf(this.vendors.get(f.shipperDid)) : undefined;
  }

  private freightFeePct(f?: { shipperDid?: string; sellerEntityId?: string }): number {
    if (!f?.shipperDid && !f?.sellerEntityId) return PLATFORM_FEE_PCT;
    try {
      return this.entities.ratesFor(this.billingEntityOf(f)!, 'dedicated').totalPct;
    } catch {
      return PLATFORM_FEE_PCT;
    }
  }

  /**
   * The tax the shipper's own sister charges on a dedicated haul. Zero where there is no shipper — a
   * counter-booked cash freight settles off-platform, so nobody is billed and there is nothing to tax.
   *
   * Falls back rather than throwing for the same reason `freightFeePct` does: a pricing lookup must never
   * be the thing that stops a load being offered.
   */
  private freightTaxPct(f?: { shipperDid?: string; sellerEntityId?: string }): number {
    if (!f?.shipperDid && !f?.sellerEntityId) return 0;
    try {
      return this.entities.taxFor(this.billingEntityOf(f)!, 'dedicated').ratePct;
    } catch {
      return 0;
    }
  }

  /**
   * What a shipper actually pays for a haul: the driver's earning, the platform's take, and the tax on
   * both — ONE computation, so a budget gate and the bill it gates can never disagree.
   *
   * Every budget check in this service goes through here for exactly that reason. `maxSpend` is the most a
   * shipper will part with, and what leaves their account is the gross; comparing a net figure to their
   * cap would commit them to a haul they cannot pay for and only find out at the billing.
   */
  private shipperBill(driverTotal: number, f?: { shipperDid?: string; sellerEntityId?: string }): { net: number; tax: number; gross: number; feePct: number; taxPct: number; provision: number } {
    const feePct = this.freightFeePct(f);
    const taxPct = this.freightTaxPct(f);
    // The cost-of-risk slice, on the same base the fee was computed on — a haul's provider cost IS the
    // driver's earning, exactly as node fees plus transport are a parcel's.
    const provision = Math.round(Math.max(0, driverTotal) * this.freightRiskPct(f) * 100) / 100;
    return { ...taxOn(shipperCharge(driverTotal, feePct), taxPct), feePct, taxPct, provision };
  }

  /** The cost-of-risk rate for a dedicated haul. Falls back to none, like its two neighbours above: a
   *  pricing lookup must never be the thing that stops a load being offered. */
  private freightRiskPct(f?: { shipperDid?: string; sellerEntityId?: string }): number {
    if (!f?.shipperDid && !f?.sellerEntityId) return 0;
    try {
      return this.entities.ratesFor(this.billingEntityOf(f)!, 'dedicated').costOfRiskPct;
    } catch {
      return 0;
    }
  }

  /**
   * WHETHER THIS DRIVER'S PRICE FITS THE LOAD'S BUDGET — for the gates, which hold a Claimable. `shipperDid` deliberately does NOT ride
   * on Claimable: that shape reaches drivers, and who pays is not a driver's business. 2026-12-23 — their price is in the money they are
   * paid in and the budget in the load's: compared in the load's; `no_rate` where the two cannot be, which the claim refuses.
   */
  private budgetSays(driverDid: string, driverTotal: number, load: { ref: string; maxSpend?: number }): 'fits' | 'over' | 'no_rate' {
    const f = this.freights.get(load.ref);
    const total = f ? inLoadMoney(f, driverTotal, this.drivers.rateCurrencyForDriver(driverDid), this.fx) : driverTotal;
    if (total == null) return 'no_rate';
    return load.maxSpend != null && this.shipperBill(total, f).gross > load.maxSpend ? 'over' : 'fits';
  }

  /** The same rate, from a load's ref — for the gates, which hold a Claimable. `shipperDid` deliberately
   *  does NOT ride on Claimable: that shape reaches drivers, and who pays is not a driver's business. */
  private freightFeePctFor(ref: string): number {
    return this.freightFeePct(this.freights.get(ref));
  }

  /** How many BAGS this vehicle holds (the shared pure helper — see fleet.config toteCapacityOf). */
  toteCapacityOf(vehicle: Vehicle): number {
    return toteCapacityOf(vehicle);
  }

  /**
   * Bag spaces left in the hold — the capacity kilos cannot express.
   *
   * A tote of letters weighs nothing, so a bus with 500 kg free could be offered a hundred bags while its
   * boot holds a dozen. Counted in BAGS, against what the driver is already carrying or has reserved.
   */
  remainingTotes(driverDid: string): number {
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle) return 0;
    // 2026-11-05 — a bag place promised by taking parcels on ahead is taken too.
    // 2026-12-08 — hub plan part 3: a bag bigger than a standard one (a sort centre's roll cage) takes the places of the
    // standard bags it holds.
    const held = this.bagsHeldBy(driverDid).reduce((n, t) => n + bagPlacesOf(t.capacityUnits), 0) + (this.aheadOf?.(driverDid).bags ?? 0);
    return Math.max(0, this.toteCapacityOf(vehicle) - held);
  }

  /** 2026-12-08 — how many of a vehicle's bag places a bag takes: one, or more for a bag bigger than a standard one. */
  bagPlacesFor(code: string): number {
    return bagPlacesOf(this.totes.byCodeMaybe(code)?.capacityUnits);
  }

  /**
   * The bags a driver holds: claimed for them, or on their vehicle. A bag a counter loads by the pass on their phone is
   * never claimed, and it takes a bag space and its kilos all the same.
   */
  private bagsHeldBy(driverDid: string): Tote[] {
    // 2026-12-09 — from the bags kept per driver, not every bag on the network (the weaknesses of 12-09, B): a load at a hub asks it.
    return this.totes.heldBy(driverDid).filter((t) => (t.claimedBy === driverDid && (t.status === 'claimed' || t.status === 'in_transit')) || (t.carriedBy === driverDid && t.status === 'in_transit'));
  }

  /** The bags a driver holds — claimed for them, or on their vehicle — for a breakdown to say what is aboard and move it. */
  bagsWith(driverDid: string): Tote[] {
    return this.bagsHeldBy(driverDid);
  }

  /**
   * How far a bag still has to go from a point on the road to where it is bound, by the same road measure its haul was
   * priced on — what a takeover splits its road by. Undefined where its destination cannot be placed.
   */
  bagRoadLeftKm(tote: Tote, at: GeoPoint): number | undefined {
    const to = this.destinationPlace(tote);
    return to ? this.router.roadKm(at, to.loc) : undefined;
  }

  /**
   * Would this driver take a load HERE, given what they said about their day?
   *
   * "A load near you" has always meant near your last GPS fix, which is only half the question — a driver
   * leaving Hawassa for Addis is a hundred metres from a bag going the other way, and got pinged about it.
   * What they declared answers it, in one of two shapes:
   *   - a ROAD: is this load on my way? (the same detour budget the offer list uses, so being told about a
   *     load and being offered it agree with each other);
   *   - a PATCH: is this load within my radius of where I am NOW? A bajaj works a district, not a corridor,
   *     and the circle travels with the rider — which is the only reading of "near me" that survives them
   *     drifting across town all morning.
   *
   * A driver who has declared nothing is not excluded: we cannot say they are NOT going there, and going
   * quiet on them would punish the very drivers we most want to start declaring. Never throws — this is a
   * notification filter, and a rider with no fix yet is better over-told than silenced.
   */
  worksNear(driverDid: string, point: GeoPoint): boolean {
    const work = this.fleet.workFor(driverDid);
    if (!work) return true;
    try {
      if (work.kind === 'area') {
        const at = this.fleet.activeForDriver(driverDid)?.location;
        return at ? haversineKm(at, point) <= work.radiusKm : true;
      }
      return this.router.detourKm(work.from, point, work.to) <= DISPATCH_MAX_DETOUR_KM;
    } catch {
      return true; // an unroutable declaration must not silence a driver
    }
  }

  /**
   * Can this driver's CURRENTLY-coupled vehicle carry this freight? A capability-fitness check only —
   * the same capabilities / equipment / bulk / fragile predicate claim() enforces (loadRequirements +
   * hasEquipmentFor), minus the claim-time capacity/budget gates. Used to TARGET a freight-posted
   * notification at drivers who could actually claim it, so a bike/small-van driver is never pinged for a
   * pallet. Never throws (a notification filter): an uncoupled driver or an unknown freight → false.
   */
  freightCarryableByDriver(freightId: string, driverDid: string): boolean {
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    if (!vehicle || !this.freights.has(freightId)) return false;
    const need = this.loadRequirements('freight', freightId);
    return !(
      need.capabilities.some((cap) => !vehicle[cap]) ||
      !DispatchService.hasEquipmentFor(vehicle, need.equipment) ||
      (need.bulk && !vehicle.carriesBulk) ||
      (need.fragile && !vehicle.allowsFragile) ||
      // 2026-11-03 — nor pinged about a cold load the cold loads aboard could not share a body with.
      Boolean(this.coldRefusal(driverDid, 'freight', freightId))
    );
  }

  /** Loads the driver currently holds (claimed or on the vehicle). */
  claimsFor(driverDid: string): Claimable[] {
    // Round 37 — and a bag a hub or shop loaded onto them by their pass without their claiming it: it is on their vehicle,
    // and they read its seal from here.
    const totes = this.bagsHeldBy(driverDid)
      .map((t) => this.wrapTote(t.code, driverDid))
      .filter((c): c is Claimable => c != null);
    // …and a delivered load whose refused part they keep until the sender says where it goes (2026-10-27).
    const freight = this.freightsOfClaimer.of(driverDid).filter((f) => f.claimedBy === driverDid && (f.status === 'claimed' || f.status === 'in_transit' || (f.status === 'delivered' && Boolean(f.refusal?.part) && !f.refusal?.decision))).map((f) => this.wrapFreight(f));
    return [...totes, ...freight];
  }

  /** Freight is picked up (claimed → in_transit) then delivered (→ delivered, capacity released). S32b: when
   *  a driver DID is given (the authenticated driver-app path), only the driver who CLAIMED it may advance it —
   *  a claimed freight is that driver's obligation, not a free-for-all. */
  pickupFreight(freightId: string, driverDid?: string, check?: { confirmed?: string[]; securementPhotoId?: string; reservations?: string; seals?: Array<{ sealId: string; number: string; photoRef: string }>; observedAt?: string; inspection?: InspectionInput[]; countedPieces?: number; scannedPackages?: number[]; position?: HandoverPositionDto }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (driverDid && f.claimedBy !== driverDid) throw refused('FORBIDDEN', said('refuse.dispatch.thisFreightWasClaimedBy'));
    if (f.status !== 'claimed') throw refused('INVALID_STATE', said('refuse.dispatch.freightIsExpectedClaimed', { status: codeSaid('freight', f.status) }));
    // 2026-12-07 — a driver kept off the road since claiming it collects nothing new: they hand it back (handBack) or the office
    // releases it to the board. What is already aboard is delivered as ever. A load claimed before staff stopped the driver's
    // fleet is the fleet's to deliver still: collected as claimed (W5).
    if (f.claimedBy) this.fleet.assertTakesNew(f.claimedBy, driverDid ? 'driver' : 'office', now, true);
    // A store's parcel waiting at a hub (2026-10-27): the hub hands it over first, by the driver's pass — the box is the hub's
    // to hand on, and it hands it to nobody but the driver who took this load.
    if (f.bringsBack && !f.bringsBack.handedAt) throw refused('SET_ASIDE', said('refuse.dispatch.parcelWaitsAtShowYour', { parcelId: f.bringsBack.parcelId, hubName: f.bringsBack.hubName }), { parcelId: f.bringsBack.parcelId });
    // A business's parcel waiting at a shop for its door (2026-10-29): the same, at the shop's counter.
    if (f.deliversParcel && !f.deliversParcel.handedAt) throw refused('SET_ASIDE', said('refuse.dispatch.parcelWaitsAtShowYour2', { parcelId: f.deliversParcel.parcelId, shopName: f.deliversParcel.shopName }), { parcelId: f.deliversParcel.parcelId });
    // Round 35 — held under the tamper protocol: not taken over until operations releases it.
    this.refuseIfHeld(f);
    // A load reserved ahead of its date can't be picked up before it — the cargo (or the consolidated lot)
    // isn't ready yet. It becomes pickable on/after the booked pickup date.
    if (f.scheduledPickupAt && now < new Date(f.scheduledPickupAt).getTime()) throw refused('INVALID_STATE', said('refuse.dispatch.pickupIsBookedForIt', { scheduledPickupAt: atShown(f.scheduledPickupAt, f.scheduledPickupAt) }));
    // No papers, no loading: a load a business posted that crosses a border waits for its commercial invoice (the user,
    // 2026-10-18). Asked before anything is written, so the load stays claimed and the driver is told why.
    const noInvoice = this.invoices?.pickupRefusalSaid(f, this.postedByBusiness(f));
    if (noInvoice) throw refused('COMMERCIAL_INVOICE_REQUIRED', noInvoice);
    // 2026-11-10 — between Kenya and Ethiopia, the border manifest complete first (the owner: "Yes, refuse at pickup"): the
    // shipper's invoice, tax numbers, HS codes and customs numbers; the vehicle's registration and Yellow Card; the driver's passport.
    const noManifest = this.manifests?.pickupRefusalSaid(f, this.manifestCarrier(f, driverDid ?? f.claimedBy) ?? {}, now);
    if (noManifest) throw refused('BORDER_MANIFEST_INCOMPLETE', noManifest);
    // 2026-11-23 — Romania's UIT or Bulgaria's UTN past its last day: not taken over until the sender gives a new one (fiscal-codes.ts).
    const codeRunOut = fiscalPickupRefusalSaid(f.fiscalCodes, now);
    if (codeRunOut) throw refused('FISCAL_CODE_EXPIRED', codeRunOut);
    // 2026-12-09 — S7: a load made without its sender's word on its codes is not taken over until the sender gives it.
    if (fiscalWordPending(f)) throw refused('INVALID_STATE', said('refuse.load.waitsForTheSendersWord'), { field: 'fiscalCodes.indemnity' });
    // Round 38 — where the country the goods are taken over in requires it, the load leaves sealed ("Each country decides").
    const noSeal = this.sealRefusalSaid(f);
    if (noSeal) throw refused('SEAL_REQUIRED', noSeal);
    // Round 38 — a new independent rider carries no more than their company's cap: a load counts as one.
    if (driverDid) this.parcels?.assertRiderWithinCap(driverDid);
    // S33 — the load-safety gate. Every dedicated freight must clear the load-safety checklist THIS cargo
    // requires (re-derived from the freight, so a client that under-reports can't bypass it) AND carry a
    // securement photo, before it leaves the pickup. The check happens BEFORE any mutation, so a failed gate
    // leaves the freight untouched (still 'claimed').
    const required = requiredLoadKeys({ bulk: f.bulk, fragile: f.fragile, requiredCapabilities: f.requiredCapabilities, ...(f.liveAnimals ? { animalKind: f.liveAnimals.kind } : {}) });
    const missing = missingKeys(required, check?.confirmed);
    if (missing.length) throw refused('SAFETY_CHECK_INCOMPLETE', said('refuse.dispatch.completeTheLoadSafetyChecklist', { length: missing.length }));
    const securementPhotoId = check?.securementPhotoId;
    if (!securementPhotoId) throw refused('SECUREMENT_PHOTO_REQUIRED', said('refuse.dispatch.attachAPhotoOfThe'));
    // 2026-11-01 — collected from an airline's cargo terminal: the pieces counted, before the goods leave the shed.
    if (f.airTerminal?.side === 'collection' && !(Number.isInteger(check?.countedPieces) && (check?.countedPieces ?? -1) >= 0)) {
      throw refused('FIELD_REQUIRED', said('refuse.dispatch.countThePiecesHandsYou', { handler: f.airTerminal.handler, awb: f.airTerminal.awb, pieces: f.airTerminal.pieces }), { field: 'countedPieces' });
    }
    // 2026-12-24 — of any load of several packages, the driver's count (CMR Art. 8(1)(a): the carrier checks their number). The app asks it;
    // one kept on a phone from before it did still goes through, and then nothing is said of a count.
    if (check?.countedPieces !== undefined && f.airTerminal?.side !== 'collection' && (!Number.isInteger(check.countedPieces) || check.countedPieces < 1)) {
      throw refused('INVALID_INPUT', said('refuse.dispatch.theNumberOfPackagesIs'), { field: 'countedPieces' });
    }
    // 2026-12-24 — …and the labels the driver scanned, where ours are on them: more of them than were counted cannot be.
    const scanned = readScanned(f, check?.scannedPackages);
    if (check?.countedPieces !== undefined && f.airTerminal?.side !== 'collection' && scanned.length > check.countedPieces) {
      throw refused('INVALID_INPUT', said('refuse.dispatch.moreScannedThanCounted', { scanned: scanned.length, counted: check.countedPieces }), { field: 'countedPieces' });
    }
    // Round 31 — the driver's own photo of this load: refused before the goods are taken over, not dropped after.
    this.media.requireHeld(securementPhotoId, driverDid, { type: 'freight', id: f.freightId }, 'securementPhotoId');
    // Round 15 — each seal the shipper wrote, read off the door: a number that is not the one written and the load does
    // not leave. Asked before anything changes; kept once the goods are taken over.
    const keepSeals = this.seals?.checkAtPickup(f, driverDid ?? '', check?.seals);
    // Round 40 — the 7-point inspection ("Cross-border closed loads"): a container or a closed body leaving for a border is
    // looked over at seven points, each with its own photograph, before the goods are taken over. Asked before anything changes.
    const asked = inspectionAsked(f, this.bodyAtPickup(f, driverDid));
    const inspection = asked ? requireInspection(asked, check?.inspection, [securementPhotoId]) : undefined;
    for (const p of inspection ?? []) this.media.requireHeld(p.photoRef, driverDid, { type: 'freight', id: f.freightId }, 'inspection');
    // Seven looks, not one picture sent seven times: each upload has its own id, so the pictures themselves are compared.
    if (inspection) {
      const prints = [securementPhotoId, ...inspection.map((p) => p.photoRef)].map((ref) => this.media.get(ref)?.sha256 ?? ref);
      if (new Set(prints).size !== prints.length) throw refused('INSPECTION_INCOMPLETE', said('refuse.dispatch.eachPointIsPhotographedOn'), { field: 'inspection' });
    }
    // Round 22 — dated when the driver took the goods over, by the phone, within limits — never before the claim; when
    // it reached us is kept beside it where the two differ (a pickup kept on the phone with no signal).
    const taken = handedAt(check?.observedAt, now, [f.claimedAt]);
    f.status = 'in_transit';
    f.pickedUpAt = taken.at;
    if (taken.receivedAt) f.pickupReceivedAt = taken.receivedAt;
    else delete f.pickupReceivedAt;
    keepSeals?.(f.pickedUpAt);
    // 2026-11-10 — where the driver's phone was, beside the photo; how far from the pickup. Asked of the driver's own app only.
    const takenWhere = check?.position ? positionAtAct(check.position, f.pickupLocation, f.pickedUpAt) : undefined;
    f.loadSafety = { confirmed: [...new Set(check?.confirmed ?? [])], securementPhotoRef: securementPhotoId, at: f.pickedUpAt, by: driverDid, ...(takenWhere ? { position: takenWhere } : {}) };
    if (asked && inspection) f.inspection = { kind: asked, points: inspection, at: f.pickedUpAt, ...(driverDid ? { by: driverDid } : {}) };
    else delete f.inspection;
    // FP3 — box 18: what the carrier saw when the goods were handed over. Optional, and only ever the driver's words.
    // 2026-11-01 — collected from an airline's cargo terminal: the pieces counted against the waybill, and a count that
    // differs said on the note in the driver's own reservation (CMR Art. 8(1)(a)) — what the shed handed over is what
    // the road answers for, and the airline is the one to complain to about the rest.
    const shed = f.airTerminal?.side === 'collection' ? f.airTerminal : undefined;
    // Every label scanned is every package counted, whether the count was said or not.
    const counted = shed || f.packages ? (check?.countedPieces ?? (!shed && scanned.length === f.packages ? f.packages : undefined)) : undefined;
    const notHere = shed ? [] : notThere(f.packages ?? 1, scanned, counted);
    const differs = !shed && counted !== undefined && counted !== f.packages;
    const short = shed && counted !== shed.pieces ? `Counted ${counted} pieces at ${shed.handler}; air waybill ${shed.awb} says ${shed.pieces}.` : differs ? `Counted ${counted} ${counted === 1 ? 'package' : 'packages'}; this note says ${f.packages}.${notHere.length ? ` Not there, by the labels scanned: ${numbersSaid(notHere)}.` : ''}` : '';
    const reservations = [short, check?.reservations?.trim() ?? ''].filter(Boolean).join(' ');
    f.reservations = reservations ? { note: reservations.slice(0, 500), at: f.pickedUpAt, by: driverDid } : undefined;
    if (counted !== undefined) f.countedAtPickup = counted;
    else delete f.countedAtPickup;
    if (scanned.length) f.scans = { pickup: { scanned, of: f.packages ?? 1 } };
    else delete f.scans;
    this.anchorCustody(f, 'picked_up');
    // Bind the securement photo to the freight so its retention clock is the freight's, not the 48h orphan
    // reaper. adopt() (not link()) because this id came from the CLIENT: it only re-kinds/links a photo the
    // DRIVER owns and that isn't attached elsewhere, so a passed id can never launder another actor's media
    // (S29). Anchored at delivery (the terminal state).
    this.media.adopt(securementPhotoId, driverDid ?? '', { type: 'freight', id: f.freightId }, 'securement');
    for (const p of inspection ?? []) this.media.adopt(p.photoRef, driverDid ?? '', { type: 'freight', id: f.freightId }, 'inspection');
    // FP2 — the consignment note names the vehicle that took the goods over. Fixed now, from the driver's shift.
    if (driverDid) {
      const session = this.fleet.sessionFor(driverDid);
      if (session.active) {
        let managerDid: string | undefined;
        try {
          managerDid = this.drivers.get(driverDid).managerDid ?? undefined;
        } catch {
          managerDid = undefined;
        }
        f.carriage = { vehicleId: session.vehicle.vehicleId, plate: session.vehicle.plate, vehicleClass: session.vehicle.vehicleClass, driverDid, ...(managerDid ? { managerDid } : {}), at: f.pickedUpAt };
      }
    }
    this.freights.set(f.freightId, f);
    // 2026-11-10 — the manifest's first copy, frozen as the goods are taken over: the vehicle and driver now named.
    this.manifests?.freeze(f.freightId, 'Taken over', now);
    // The goods are on the truck: the moment the sender's original is signed and stops being editable.
    // Published after the write, so nothing downstream reads a load that has not been saved yet.
    void this.events.publish(GlosEvent.Pudo.FreightPickedUp, { freightId: f.freightId, code: f.code, driverDid: f.claimedBy }, { source: 'pudo' }).catch(() => undefined);
    // 2026-12-24 — a count that differs is told to the sender at once, while the driver is still near.
    const senderDid = this.senderDidOf(f);
    if (differs && senderDid) void this.events.publish(GlosEvent.Pudo.FreightCountDiffers, { freightId: f.freightId, code: f.code, posterDid: senderDid, counted, of: f.packages, ...(notHere.length ? { missing: notHere } : {}), pickupLabel: f.pickupLabel }, { source: 'pudo' }).catch(() => undefined);
    return f;
  }
  deliverFreight(freightId: string, driverDid?: string, check?: { confirmed?: string[]; receiverName?: string; podPhotoId?: string; remarks?: string; exceptions?: ReadonlyArray<{ kind: string; count: number; photoRefs?: string[] }>; sealsAtDelivery?: SealsAtDelivery; observedAt?: string; terminalReceipt?: string; position?: HandoverPositionDto; deliveryCode?: string; nameChecked?: boolean; paidSeen?: boolean; scannedPackages?: number[]; packagesByHand?: boolean }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (driverDid && f.claimedBy !== driverDid) throw refused('FORBIDDEN', said('refuse.dispatch.thisFreightWasClaimedBy'));
    if (f.status !== 'in_transit') throw refused('INVALID_STATE', said('refuse.dispatch.freightIsExpectedInTransit', { status: codeSaid('freight', f.status) }));
    // 2026-11-13 — A LOAD PAID FIRST is delivered with the code the sender gave whoever receives it, or after the sender said it
    // arrived: the driver is paid on it, so it is never only the driver's word (part 3b). Five wrong codes stop the tries.
    if (f.deliveryCode && !f.posterConfirmedAt) {
      if ((f.deliveryCodeTries ?? 0) >= 5) throw refused('FORBIDDEN', said('refuse.dispatch.tooManyWrongCodesThe'));
      // 2026-11-15 — the code went by email: whoever holds the email holds the code, so the driver checks the name too (R2).
      // Before a try is counted: nothing is written for a refusal.
      if (f.codeEmailedAt && f.receiverName && !check?.nameChecked) {
        throw refused('FIELD_REQUIRED', said('refuse.dispatch.theCodeWasEmailedCheck', { receiverName: f.receiverName }), { field: 'nameChecked' });
      }
      if ((check?.deliveryCode ?? '').trim() !== f.deliveryCode) {
        f.deliveryCodeTries = (f.deliveryCodeTries ?? 0) + 1;
        this.freights.set(f.freightId, f);
        throw refused('OTP_INVALID', said('refuse.dispatch.thatIsNotTheDelivery'), { field: 'deliveryCode' });
      }
      f.deliveredWithCode = true;
    }
    // Round 35 — held under the tamper protocol: not handed to the receiver until operations releases it.
    this.refuseIfHeld(f);
    // Held by an authority on the road, as the driver said: delivered once they have said it was let go.
    if (this.heldByAuthority(f)) throw refused('INVALID_STATE', said('refuse.dispatch.itIsHeldByAn'));
    // S33 — the unload gate: the unload checklist must be complete before the freight is marked delivered. D9 — goods
    // found damaged at the handover are not asked to be called intact: what was found goes on the note instead.
    const damagedFound = Boolean(check?.exceptions?.some((x) => x.kind === 'damaged' && x.count > 0));
    const missing = missingKeys(requiredUnloadKeys({ damaged: damagedFound }), check?.confirmed);
    if (missing.length) throw refused('SAFETY_CHECK_INCOMPLETE', said('refuse.dispatch.completeTheUnloadChecklistBefore', { length: missing.length }));
    // FP3 — proof of delivery. "Delivered" without a receiver's name and a photo of the goods as put down is the
    // driver's word against the sender's; with them it is box 24 of the consignment note. Both are required,
    // like the securement photo at pickup — it is the driver this protects first.
    const receiverName = check?.receiverName?.trim() ?? '';
    if (receiverName.length < 2) throw refused('RECEIVER_REQUIRED', said('refuse.dispatch.recordWhoReceivedTheGoods'));
    // 2026-11-01 — handed in at an airline's cargo terminal: the handler's receipt, or it is only the driver's word that the
    // goods are in the shed before the latest acceptance time.
    const terminalReceipt = check?.terminalReceipt?.trim();
    if (f.airTerminal?.side === 'acceptance' && !(terminalReceipt && terminalReceipt.length >= 3)) {
      throw refused('FIELD_REQUIRED', said('refuse.dispatch.giveTheReceiptGaveFor', { handler: f.airTerminal.handler, awb: f.airTerminal.awb }), { field: 'terminalReceipt' });
    }
    if (f.airTerminal?.side === 'acceptance' && terminalReceipt) f.terminalReceipt = terminalReceipt.slice(0, 60);
    const podPhotoId = check?.podPhotoId;
    if (!podPhotoId) throw refused('DELIVERY_PHOTO_REQUIRED', said('refuse.dispatch.attachAPhotoOfThe2'));
    this.media.requireHeld(podPhotoId, driverDid, { type: 'freight', id: f.freightId }, 'podPhotoId'); // round 31
    // D9 — what the receiver found not as the note says: read whole, and refused, before anything is written.
    const exceptions = this.receivingExceptionsOf(f, check?.exceptions, driverDid);
    // 2026-12-24 — the labels scanned as the goods were handed over, where ours are on them; the rest checked by hand, as the driver said.
    const scannedAtDoor = readScanned(f, check?.scannedPackages);
    // Round 35 — seals not as the note says: operations is told before the receiver takes the goods, so it is reported
    // first (with its photograph), and the load is held until operations releases it.
    if (check?.sealsAtDelivery === 'not_as_on_the_note' && !this.tamper?.reportedAt(f.freightId, 'delivery')) {
      throw refused('TAMPER_REPORT_FIRST', said('refuse.dispatch.theSealsAreNotAs'), { field: 'sealsAtDelivery' });
    }
    // Round 15 — a load that has had a seal: the receiver looks at the door with the driver.
    const keepAtDoor = this.seals?.checkAtDelivery(f, driverDid ?? '', check?.sealsAtDelivery);
    // Round 22 — dated when the goods were handed over, by the phone, within limits — never before the pickup, a step
    // the driver said on the road, or an attempt at the door; when it reached us is kept beside it where the two differ.
    const handed = handedAt(check?.observedAt, now, [f.pickedUpAt, ...(this.passages?.of(f.freightId).map((p) => p.at) ?? []), ...(f.deliveryAttempts ?? []).map((a) => a.at)]);
    f.status = 'delivered'; // no longer counts against the driver's remaining capacity
    f.deliveredAt = handed.at;
    if (handed.receivedAt) f.deliveryReceivedAt = handed.receivedAt;
    keepAtDoor?.(f.deliveredAt);
    // Read against the day and the window asked for, on the carrier's clock, at the moment it was HANDED OVER — not the
    // moment a phone out of signal found one — and kept with the delivery.
    const timing = this.deliveryTimingOf(f, Date.parse(f.deliveredAt));
    if (timing) f.deliveryTiming = timing;
    // Never both: damaged goods found, and "intact" confirmed. The record says what was found.
    f.unloadReport = { confirmed: [...new Set(check?.confirmed ?? [])].filter((k) => !(exceptions.some((x) => x.kind === 'damaged') && k === 'intact')), at: f.deliveredAt, by: driverDid };
    const remarks = check?.remarks?.trim();
    // 2026-11-10 — where the driver's phone was at the handover, beside the photo; how far from the place of delivery.
    const handedWhere = check?.position ? positionAtAct(check.position, f.destLocation, f.deliveredAt) : undefined;
    f.proofOfDelivery = { receiverName: receiverName.slice(0, 120), photoRef: podPhotoId, ...(remarks ? { remarks: remarks.slice(0, 500) } : {}), ...(exceptions.length ? { exceptions } : {}), at: f.deliveredAt, by: driverDid, ...(handedWhere ? { position: handedWhere } : {}) };
    const byHand = Boolean(check?.packagesByHand) && canScan(f) && scannedAtDoor.length < (f.packages ?? 1);
    if (scannedAtDoor.length || byHand) f.scans = { ...f.scans, delivery: { scanned: scannedAtDoor, of: f.packages ?? 1, ...(byHand ? { byHand: true } : {}) } };
    this.anchorCustody(f, 'delivered');
    // Same adopt-not-link rule as the securement photo (S29): only the driver's own, unattached upload is taken.
    this.media.adopt(podPhotoId, driverDid ?? '', { type: 'freight', id: f.freightId }, 'pod');
    for (const ref of exceptions.flatMap((x) => x.photoRefs ?? [])) this.media.adopt(ref, driverDid ?? '', { type: 'freight', id: f.freightId }, 'pod');
    // 2026-11-15 — a load a person paid first: the driver's pay waits 24 hours for a problem to be reported (the hold, H1).
    this.payOrHold(f, now);
    this.manifests?.freeze(f.freightId, 'Delivered', now);
    // Refused at an earlier attempt, then taken after all: nothing is left for the sender to decide. The attempt stays —
    // unless a PART was refused at this handover (the user, 2026-10-27: "Refusal rules, for the part"): the rest is delivered,
    // and the sender decides what happens to those packages as for goods refused whole; the 48 hours run from the first
    // refusal there was.
    const refusedPart = exceptions.find((x) => x.kind === 'refused')?.count ?? 0;
    const earlier = f.refusal && !f.refusal.decision ? f.refusal : undefined;
    if (refusedPart && f.packages) {
      f.refusal = {
        at: earlier?.at ?? f.deliveredAt,
        ...(driverDid ? { by: driverDid } : {}),
        ...(earlier?.note ? { note: earlier.note } : {}),
        decideBy: earlier?.decideBy ?? new Date(Date.parse(f.deliveredAt) + REFUSAL_DECIDE_H * 3_600_000).toISOString(),
        part: { packages: refusedPart, of: f.packages },
      };
    } else if (earlier) delete f.refusal;
    // S33 — delivery is terminal: start the securement photo's retention clock (shipment-proof bin).
    this.media.anchorFreightTerminal(f.freightId);
    this.freights.set(f.freightId, f);
    // FP2 — the consignment closes: whoever documents and bills it is told.
    // …and whoever sent it is told it arrived. Not the carrier's own office for an order it typed in itself: its
    // customer is not ours to write to, and the office saw its own driver hand it over.
    const sender = this.senderDidOf(f);
    const posterDid = sender && sender !== f.contract?.fleetDid && sender !== f.claimedBy ? sender : undefined;
    void this.events
      .publish(GlosEvent.Pudo.FreightDelivered, { freightId: f.freightId, code: f.code, driverDid: f.claimedBy, ...(posterDid ? { posterDid } : {}), description: f.description, destLabel: f.destLabel, receivedBy: f.proofOfDelivery.receiverName, ...(exceptions.length ? { exceptions: exceptions.map(({ kind, count }) => ({ kind, count })) } : {}), ...(timing ? { timing, orderedFor: f.deliverOn } : {}), ...(f.refusal?.part && !f.refusal.decision ? { refusedPart: { packages: f.refusal.part.packages, of: f.refusal.part.of, decideBy: f.refusal.decideBy, pickupLabel: f.pickupLabel } } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    // 2026-11-19 — PAID AS THE GOODS CHANGED HANDS (the payments plan, part 1): on a load the shipper pays directly, the
    // driver said at the handover that the price agreed was paid. Said once, dated at the handover, and the shipper is told,
    // as when it is said afterwards. A load SeeBuyGet pays the carrier for has no such payment, so nothing is said there.
    if (check?.paidSeen && f.settlement === 'between_parties' && f.lockedPrice != null) return this.confirmPaidDirect(f.freightId, 'driver', Date.parse(f.deliveredAt));
    return f;
  }

  /**
   * D9 — WHAT THE RECEIVER FOUND AT THE HANDOVER, read whole before the delivery is written: one line of each kind at
   * most, counted in packages; a damaged line with a photograph the driver took of it, of this load and nothing else.
   * Against the note's own count where it states one: none of them come is nothing handed over — a door, not a delivery —
   * and nothing can be damaged or wrong that did not come. Kept in one order, whatever order they were said in.
   */
  private receivingExceptionsOf(f: Freight, lines: ReadonlyArray<{ kind: string; count: number; photoRefs?: string[] }> | undefined, driverDid: string | undefined): ReceivingException[] {
    if (!lines?.length) return [];
    const seen = new Map<ReceivingExceptionKind, ReceivingException>();
    for (const line of lines) {
      const kind = line.kind as ReceivingExceptionKind;
      if (!RECEIVING_EXCEPTIONS.includes(kind)) throw refused('INVALID_INPUT', said('refuse.dispatch.sayWhatWasNotAs'), { field: 'exceptions' });
      if (seen.has(kind)) throw refused('INVALID_INPUT', said('refuse.dispatch.sayOnceWithHowMany', { kind: exceptionKindSaid(kind) }), { field: 'exceptions' });
      if (!Number.isInteger(line.count) || line.count < 1) throw refused('INVALID_INPUT', said('refuse.dispatch.countThePackagesOneOr', { kind: exceptionKindSaid(kind) }), { field: 'exceptions' });
      const photos = [...new Set((line.photoRefs ?? []).filter((r) => typeof r === 'string' && r.length > 0))];
      if (kind === 'damaged' && !photos.length) throw refused('PHOTO_REQUIRED', said('refuse.dispatch.takeAPhotoOfWhat'), { field: 'exceptions' });
      for (const ref of photos) this.media.requireHeld(ref, driverDid, { type: 'freight', id: f.freightId }, 'exceptions');
      seen.set(kind, { kind, count: line.count, ...(photos.length ? { photoRefs: photos } : {}) });
    }
    const count = (k: ReceivingExceptionKind) => seen.get(k)?.count ?? 0;
    if (f.packages) {
      if (count('short') >= f.packages) throw refused('INVALID_INPUT', said('refuse.dispatch.theNoteSaysPackagesIf', { packages: f.packages }), { field: 'exceptions' });
      const came = f.packages - count('short') + count('over');
      for (const k of ['damaged', 'wrong'] as const) {
        if (count(k) > came) throw refused('INVALID_INPUT', said('refuse.dispatch.countKindAndCame', { count: count(k), kind: exceptionKindSaid(k), came }), { field: 'exceptions' });
      }
      // A PART refused (2026-10-27): what came less what was refused is what was handed over — and something must be.
      if (count('refused') >= came) throw refused('INVALID_INPUT', said('refuse.dispatch.countRefusedAndCame', { count: count('refused'), came }), { field: 'exceptions' });
    } else if (count('refused')) {
      throw refused('INVALID_INPUT', said('refuse.dispatch.theNoteCountsNoPackages'), { field: 'exceptions' });
    }
    return RECEIVING_EXCEPTIONS.flatMap((k) => (seen.has(k) ? [seen.get(k)!] : []));
  }

  /**
   * FP3b — the driver was at the door and could not hand over: nobody there, the receiver refused, or the place
   * could not be reached. The load STAYS in transit — the goods are still on the van and still the carrier's to
   * answer for — and the attempt is written down and told to the sender, who is the one who can do something
   * about it (ring the receiver, name another door, take it back). Box 24 of the note lists every attempt.
   */
  failDelivery(freightId: string, driverDid: string | undefined, input: { outcome: DeliveryFailure; note?: string; position?: HandoverPositionDto }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (driverDid && f.claimedBy !== driverDid) throw refused('FORBIDDEN', said('refuse.dispatch.thisFreightWasClaimedBy'));
    if (f.status !== 'in_transit') throw refused('INVALID_STATE', said('refuse.dispatch.freightIsExpectedInTransit', { status: codeSaid('freight', f.status) }));
    if (!DELIVERY_FAILURES.includes(input.outcome)) throw refused('INVALID_INPUT', said('refuse.dispatch.sayWhatHappenedAtThe'));
    if (input.outcome === 'no_code' && !(f.deliveryCode && !f.posterConfirmedAt)) throw refused('INVALID_INPUT', said('refuse.dispatch.thisLoadNeedsNoDelivery'));
    const note = input.note?.trim();
    const at = new Date(now).toISOString();
    // 2026-11-10 — the door the driver stood at: where their phone was, and how far from the place of delivery.
    const atDoor = input.position ? positionAtAct(input.position, f.destLocation, at) : undefined;
    // 2026-12-25 — and whether that was inside the hours the place keeps for receiving goods: written now, from the door as it is kept now.
    const doorThen = doorAtAttempt(this.doorOf(f), this.doorClockOf(f, now), now);
    f.deliveryAttempts = [...(f.deliveryAttempts ?? []), { outcome: input.outcome, ...(note ? { note: note.slice(0, 500) } : {}), at, by: driverDid, ...(atDoor ? { position: atDoor } : {}), ...(doorThen ? { door: doorThen } : {}) }];
    // REFUSED (the user, 2026-10-27): the sender decides what happens to the goods, within REFUSAL_DECIDE_H hours — the first
    // refusal starts the clock, and a second at the same door does not restart it.
    // 2026-11-15 — no code at the door: it is sent to the receiver again (NotificationDispatcher), and the sender is asked.
    if (input.outcome === 'no_code') void this.events.publish(GlosEvent.Pudo.DeliveryCodeIssued, { freightId: f.freightId }, { source: 'pudo' }).catch(() => undefined);
    if (input.outcome === 'refused' && !f.refusal) f.refusal = { at, ...(driverDid ? { by: driverDid } : {}), ...(note ? { note: note.slice(0, 500) } : {}), decideBy: new Date(now + REFUSAL_DECIDE_H * 3_600_000).toISOString() };
    this.freights.set(f.freightId, f);
    void this.events
      .publish(GlosEvent.Pudo.FreightDeliveryFailed, { freightId: f.freightId, code: f.code, driverDid: f.claimedBy, posterDid: this.senderDidOf(f), outcome: input.outcome, note, destLabel: f.destLabel, attempts: f.deliveryAttempts.length, ...(doorThen ? { door: doorThen.inside ? 'inside' : 'outside' } : {}), ...(f.refusal && !f.refusal.decision ? { decideBy: f.refusal.decideBy, pickupLabel: f.pickupLabel } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /**
   * THE SENDER DECIDES WHAT HAPPENS TO GOODS REFUSED AT THE DOOR (the user, 2026-10-27) — and pays the way: as CMR has it,
   * the carrier follows the sender's instructions and is paid for them.
   *  - back, to where they were picked up; elsewhere, to a place the sender names: the driver who holds them carries them
   *    as a NEW load, with its own note and custody, taken over where they were refused (carryOnAsReturn);
   *  - give_up: nothing travels. The receiver may keep them if it will; otherwise the carrier disposes of them, any cost of
   *    that the sender's, and nothing more is kept.
   * Either way the load they were refused on closes as refused, with the reason — and its road is paid: it was driven to the
   * door. `by` absent: the deadline decided — with no answer in REFUSAL_DECIDE_H hours the goods go back (sweepRefusals).
   */
  decideRefusal(freightId: string, by: string | undefined, input: { choice: RefusalChoice; destLabel?: string; destLocation?: { lat: number; lng: number }; contactName?: string; contactPhone?: string }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    // Refused whole, the goods still on the road; or a PART refused at the handover of a load delivered (2026-10-27).
    const part = f.status === 'delivered' ? f.refusal?.part : undefined;
    if (!f.refusal || (f.status !== 'in_transit' && !part)) throw refused('INVALID_STATE', said('refuse.dispatch.nothingWasRefusedOnThis'));
    if (f.refusal.decision) throw refused('INVALID_STATE', said('refuse.dispatch.whatHappensToTheseGoods'));
    if (!REFUSAL_CHOICES.includes(input.choice)) throw refused('INVALID_INPUT', said('refuse.dispatch.sayWhetherTheGoodsGo'), { field: 'choice' });
    // Where they go, and who carries them — refused before anything is written.
    let dest: { label: string; location: GeoPoint } | undefined;
    if (input.choice === 'back') dest = { label: f.pickupLabel, location: { lat: f.pickupLocation.lat, lng: f.pickupLocation.lng } };
    else if (input.choice === 'elsewhere') {
      const label = input.destLabel?.trim() ?? '';
      if (label.length < 3) throw refused('FIELD_REQUIRED', said('refuse.dispatch.sayWhereTheGoodsGo'), { field: 'destLabel' });
      const p = input.destLocation;
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) throw refused('FIELD_REQUIRED', said('refuse.dispatch.showWhereTheGoodsGo'), { field: 'destLocation' });
      dest = { label: label.slice(0, 120), location: { lat: p.lat, lng: p.lng } };
    }
    const holder = f.claimedBy;
    if (dest && !holder) throw refused('INVALID_STATE', said('refuse.dispatch.nobodyHoldsTheGoodsTo'));
    // The new load first: if it cannot be made, the refused one is left as it was, still waiting on the sender.
    const ret = dest ? this.carryOnAsReturn(f, dest, input, now, part) : undefined;
    const at = new Date(now).toISOString();
    // Refused whole, the load closes as refused and its road is paid: it was driven to the door. A part: the load was
    // delivered, and its road paid then — it stays delivered.
    if (!part) {
      f.status = 'refused';
      this.payTheRoad(f);
      this.media.anchorFreightTerminal(f.freightId);
    }
    f.refusal = {
      ...f.refusal,
      decision: {
        choice: input.choice,
        at,
        ...(by ? { by } : { byDeadline: true }),
        ...(dest ? { destLabel: dest.label, destLocation: dest.location } : {}),
        ...(ret ? { returnLeg: { freightId: ret.freightId, code: ret.code } } : {}),
      },
    };
    this.freights.set(f.freightId, f);
    void this.events
      .publish(GlosEvent.Pudo.FreightRefusalDecided, { freightId: f.freightId, code: f.code, choice: input.choice, byDeadline: !by, driverDid: holder, posterDid: this.senderDidOf(f), ...(dest ? { destLabel: dest.label } : {}), ...(ret ? { returnFreightId: ret.freightId, returnCode: ret.code } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /**
   * REFUSED GOODS RIDE ON as a new load — its own code, note and custody — taken over where they were refused, by the driver
   * who holds them, in the vehicle they are in. Priced as any claim is: that vehicle's own figures and the market there, now,
   * over the road to where they go, nothing to drive empty first. Settled as the first was: a store billed, a business
   * between the parties. Offered to nobody: the goods are aboard, and the carrier follows the sender's instructions.
   */
  private carryOnAsReturn(f: Freight, dest: { label: string; location: GeoPoint }, contact: { contactName?: string; contactPhone?: string }, now: number, part?: { packages: number; of: number }): Freight {
    const holder = f.claimedBy!;
    const inIt = vehicleNow(f);
    const vehicle = this.fleet.vehicleForDriver(holder) ?? (inIt ? this.fleet.vehicleOf(inIt.vehicleId) : undefined);
    if (!vehicle) throw refused('INVALID_STATE', said('refuse.dispatch.theVehicleTheGoodsAre'));
    // Where they were refused: the door it was going to. A load posted without a place on the map has no other point but
    // its pickup — the only place of it anybody marked.
    const from = f.destLocation ?? f.pickupLocation;
    const ret = this.registerFreight(
      {
        description: f.description,
        pickupLocation: from,
        pickupLabel: f.destLabel,
        destLabel: dest.label,
        destLocation: dest.location,
        // A PART refused: its share of the weight by the note's count, and only its packages — the measurements of the whole
        // are not theirs.
        weightKg: part ? Math.max(0.1, Math.round(((f.weightKg * part.packages) / part.of) * 10) / 10) : f.weightKg,
        fragile: f.fragile,
        ...(f.packaging ? { packaging: f.packaging } : {}),
        ...(part ? { packages: part.packages } : f.packages ? { packages: f.packages } : {}),
        ...(f.packageLines && !part ? { packageLines: f.packageLines } : {}),
        natureCode: f.natureCode,
        ...(f.dimensionsCm && !part ? { dimensionsCm: f.dimensionsCm } : {}),
        ...(f.heightM && !part ? { heightM: f.heightM } : {}),
        ...(f.indivisible && !part ? { indivisible: true } : {}),
        ...(f.postedByDid ? { postedByDid: f.postedByDid } : {}),
        ...(f.postedByName ? { postedByName: f.postedByName } : {}),
        ...(f.onBehalfOf ? { onBehalfOf: f.onBehalfOf } : {}),
        ...(f.shipperDid ? { shipperDid: f.shipperDid } : {}),
        // 2026-12-22 — a person's load going back is still theirs: the note names them as they confirmed it for the way out.
        ...(f.senderParty ? { senderParty: f.senderParty, ...(dest.label === f.pickupLabel ? { consignee: f.senderParty } : {}) } : {}),
        ...(f.destCountry ? { pickupCountry: f.destCountry } : {}),
        ...(dest.label === f.pickupLabel && f.pickupCountry ? { destCountry: f.pickupCountry } : {}),
        ...(contact.contactName?.trim() ? { contactName: contact.contactName.trim() } : {}),
        ...(contact.contactPhone?.trim() ? { contactPhone: contact.contactPhone.trim() } : {}),
        ...(f.externalOrderId ? { externalOrderId: f.externalOrderId } : {}),
        returnOf: { freightId: f.freightId, code: f.code },
      },
      now,
    );
    const at = new Date(now).toISOString();
    const profile = this.pricingProfile(vehicle);
    const computed = computeFreightPrice({
      baseFee: profile.baseFee,
      ratePerKm: profile.ratePerKm,
      deadheadKm: 0,
      tripKm: round1(this.router.roadKm(from, dest.location)),
      multiplier: freightMultiplier(new Date(now), { min: profile.min, max: profile.max }, this.market.factorFor(from, now)),
    });
    ret.status = 'in_transit';
    ret.claimedBy = holder;
    const carrierDid = f.carrierDid ?? this.carrierDidOf(holder);
    if (carrierDid) ret.carrierDid = carrierDid;
    ret.carriedBy = f.carriedBy ?? { vehicleClass: vehicle.vehicleClass, truckSubtype: vehicle.truckSubtype as TruckSubtype | undefined };
    ret.claimedAt = at;
    ret.lockedAt = at;
    const paidIn = this.drivers.rateCurrencyForDriver(holder);
    const fixed = priceToLock(ret, computed, undefined, paidIn, this.fx);
    ret.priceBreakdown = fixed.breakdown;
    ret.lockedPrice = fixed.price;
    const lockedIn = moneyToLock(ret, paidIn);
    if (lockedIn) ret.lockedCurrency = lockedIn;
    if (fixed.pay) ret.driverPay = fixed.pay;
    ret.priceOrigin = 'computed';
    ret.driverPaid = false;
    this.settleShipper(ret, fixed.price);
    // Taken over where they were refused, without leaving the vehicle: the same driver, in the vehicle they are in now.
    ret.pickedUpAt = at;
    ret.carriage = { vehicleId: vehicle.vehicleId, plate: vehicle.plate, vehicleClass: vehicle.vehicleClass, driverDid: holder, ...(f.carriage?.managerDid ? { managerDid: f.carriage.managerDid } : {}), at };
    this.anchorCustody(ret, 'picked_up');
    this.freights.set(ret.freightId, ret);
    void this.events.publish(GlosEvent.Pudo.FreightPickedUp, { freightId: ret.freightId, code: ret.code, driverDid: holder }, { source: 'pudo' }).catch(() => undefined);
    return ret;
  }

  /**
   * THE MOST TO ALLOW FOR A LOAD TO A STORE'S DOOR, SUGGESTED (the user, 2026-10-27: "As a load to its door"): what a car
   * (or the smallest body that holds the box where a car cannot) would be paid at its busiest, from DOOR_GUIDE_DEADHEAD_KM away, over the road from
   * the hub to the door — as the store would be billed it. A suggestion only: each driver's own figures decide the price,
   * and none may take the load above what the store allows.
   */
  doorGuide(input: { from: GeoPoint; to: GeoPoint; weightKg: number; fragile: boolean; shipperDid: string; sellerEntityId?: string }): { suggestedMax: number; vehicleClass: string } {
    // A car's, or the smallest body that holds it where a car cannot: room for a bicycle, a motorbike, a tuk-tuk or a car to take it.
    const order = ['car', 'van', 'truck'] as const;
    const cls = order.find((c) => VEHICLE_SPEC[c].maxParcelKg >= input.weightKg && (!input.fragile || VEHICLE_SPEC[c].allowsFragile)) ?? 'truck';
    const price = computeFreightPrice({
      baseFee: VEHICLE_SPEC[cls].defaultBaseFee,
      ratePerKm: DEFAULT_PRICE_PER_KM,
      deadheadKm: DOOR_GUIDE_DEADHEAD_KM,
      tripKm: round1(this.router.roadKm(input.from, input.to)),
      multiplier: DEFAULT_MAX_MULTIPLIER,
    });
    return { suggestedMax: Math.max(1, Math.ceil(this.shipperBill(price.total, { shipperDid: input.shipperDid, sellerEntityId: input.sellerEntityId }).gross)), vehicleClass: cls };
  }

  /**
   * A SHOP HANDS A BUSINESS'S PARCEL TO THE DRIVER WHO TOOK ITS LOAD TO ITS DOOR (2026-10-29), by their pass: nobody else's,
   * and not before a driver has taken it. Refused, in words the counter can act on, before anything is written.
   */
  handDeliversParcel(freightId: string, shopDid: string, badgeId: string, byName: string, now: number = Date.now(), at?: PassTypedAt): { load: Freight; driverDid: string } {
    const f = this.requireFreight(freightId);
    if (!f.deliversParcel || f.deliversParcel.atShopDid !== shopDid) throw refused('NOT_FOUND', said('refuse.dispatch.noParcelWaitsHereFor'));
    if (f.deliversParcel.handedAt) throw refused('INVALID_STATE', said('refuse.dispatch.parcelWasHandedToIts', { parcelId: f.deliversParcel.parcelId }));
    if (f.status === 'available' || f.status === 'scheduled') throw refused('INVALID_STATE', said('refuse.dispatch.noDriverHasTakenLoad', { code: f.code }));
    if (f.status !== 'claimed') throw refused('INVALID_STATE', said('refuse.dispatch.loadIs', { code: f.code, status: codeSaid('freight', f.status) }));
    const driverDid = this.takerByPass(f, badgeId, at);
    f.deliversParcel = { ...f.deliversParcel, handedAt: new Date(now).toISOString(), handedBy: byName.slice(0, 80) };
    this.freights.set(f.freightId, f);
    return { load: f, driverDid };
  }

  /**
   * 2026-12-04 — THE DRIVER WHO TOOK THE LOAD, BY THEIR PASS, proved as at every counter (FleetService.badgeShown): the pass
   * from their own phone, its QR code scanned or the badge typed with this shift's six digits, never the badge number on
   * its own. These doors looked the whole pass up as a badge, so the real pass was refused and the bare badge, which every
   * counter sees, handed the parcel on with nothing asked (the review of 12-04). Another driver's pass is refused before a
   * try is counted against them.
   */
  private takerByPass(f: Freight, shown: string, at?: PassTypedAt): string {
    const pass = String(shown ?? '').trim();
    if (!f.claimedBy || this.fleet.passHolder(pass) !== f.claimedBy) throw refused('FORBIDDEN', said('refuse.dispatch.thatPassIsNotThe', { code: f.code }));
    // 2026-12-07 — the right driver, kept off the road: said as that across the counter (never why), not as somebody else's pass,
    // and before the pass is tried, so no try is counted for a hand-over that could not happen. The load is theirs already, so
    // their fleet's stop does not hold it at the counter (W5).
    this.fleet.assertTakesNew(f.claimedBy, 'counter', Date.now(), true);
    const driver = this.fleet.resolveBadge(this.fleet.badgeShown(pass, at));
    if (!driver || driver.driverDid !== f.claimedBy) throw refused('FORBIDDEN', said('refuse.dispatch.thatPassIsNotThe', { code: f.code }));
    return driver.driverDid;
  }

  /** A business's load to its door, withdrawn because its parcel was collected at the shop after all — never once on the road. */
  withdrawDeliversParcel(freightId: string, why: string, now: number = Date.now()): Freight | undefined {
    const f = this.requireFreight(freightId);
    if (!f.deliversParcel || f.status === 'cancelled' || f.status === 'delivered' || f.status === 'in_transit') return undefined;
    return this.withdraw(f, { did: f.shipperDid ?? 'system', role: 'shipper' }, why, now);
  }

  /** Every load taking a business's parcel to its door. */
  deliversParcelLoads(): Freight[] {
    return [...this.freights.values()].filter((f) => Boolean(f.deliversParcel));
  }

  /**
   * A HUB HANDS A STORE'S PARCEL TO THE DRIVER WHO TOOK ITS LOAD (2026-10-27), by their pass: nobody else's, and not before a
   * driver has taken the load. Refused, in words the counter can act on, before anything is written. Answers the driver.
   */
  handBringsBack(freightId: string, mdpId: string, badgeId: string, byName: string, now: number = Date.now(), at?: PassTypedAt): { load: Freight; driverDid: string } {
    const f = this.requireFreight(freightId);
    if (!f.bringsBack || f.bringsBack.atMdpId !== mdpId) throw refused('NOT_FOUND', said('refuse.dispatch.noParcelWaitsHereFor'));
    if (f.bringsBack.handedAt) throw refused('INVALID_STATE', said('refuse.dispatch.parcelWasHandedToIts', { parcelId: f.bringsBack.parcelId }));
    if (f.status === 'available' || f.status === 'scheduled') throw refused('INVALID_STATE', said('refuse.dispatch.noDriverHasTakenLoad', { code: f.code }));
    if (f.status !== 'claimed') throw refused('INVALID_STATE', said('refuse.dispatch.loadIs', { code: f.code, status: codeSaid('freight', f.status) }));
    const driverDid = this.takerByPass(f, badgeId, at);
    f.bringsBack = { ...f.bringsBack, handedAt: new Date(now).toISOString(), handedBy: byName.slice(0, 80) };
    this.freights.set(f.freightId, f);
    return { load: f, driverDid };
  }

  /**
   * THE MOST A STORE PAYS FOR ITS PARCEL'S WAY TO ITS DOOR, RAISED (2026-10-27) — while no driver has taken the load: it cannot
   * be withdrawn (the goods would wait at the hub for nobody), so a figure nobody takes it for is raised instead. Only up,
   * only its own load, and only what its balance covers. Drivers near the hub are told again.
   */
  raiseMaxSpend(freightId: string, vendorId: string, amount: number): Freight {
    const f = this.requireFreight(freightId);
    // A store's load bringing its parcel home, or a business's taking its parcel to its own door (2026-10-29).
    if (!(f.bringsBack || f.deliversParcel) || f.shipperDid !== vendorId) throw refused('NOT_FOUND', said('refuse.dispatch.noLoadOfYoursBrings'));
    if (f.status !== 'available') throw refused('INVALID_STATE', said('refuse.dispatch.loadWasTakenAlreadyIts', { code: f.code }));
    const most = Math.round(Number(amount) * 100) / 100;
    if (!Number.isFinite(most) || most <= (f.maxSpend ?? 0)) throw refused('INVALID_INPUT', said('refuse.dispatch.sayMoreThanMostRaised', { most: f.maxSpend ?? 0 }), { field: 'maxSpend' });
    if (this.vendors.balanceOf(vendorId) + 1e-9 < most) throw refused('WALLET_INSUFFICIENT', said('refuse.dispatch.topUpFirstYourBalance', { most }));
    f.maxSpend = most;
    this.freights.set(f.freightId, f);
    void this.events
      .publish(GlosEvent.Pudo.FreightPosted, { freightId: f.freightId, code: f.code, pickupLocation: f.pickupLocation, destLabel: f.destLabel, weightKg: f.weightKg, cargoClass: f.cargoClass, raisedTo: most, ...(f.postedCurrency ? { currency: f.postedCurrency } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /**
   * THE 48 HOURS (the user, 2026-10-27: "Back after 2 days"). A sender who has not decided is told, REFUSAL_REMIND_H hours
   * before the end, what happens with no answer — while there is still time to give one; at the end the goods go back to
   * where they were picked up, at the sender's cost. Each once. Answers what it did, for a test with a fixed clock.
   */
  sweepRefusals(now: number = Date.now()): { reminded: string[]; decided: string[] } {
    const reminded: string[] = [];
    const decided: string[] = [];
    for (const f of [...this.freights.values()]) {
      if (!f.refusal || f.refusal.decision || !(f.status === 'in_transit' || (f.status === 'delivered' && f.refusal.part))) continue;
      const end = Date.parse(f.refusal.decideBy);
      if (now >= end) {
        try {
          this.decideRefusal(f.freightId, undefined, { choice: 'back' }, now);
          decided.push(f.freightId);
        } catch (err) {
          new Logger(DispatchService.name).warn(`refused goods of ${f.code} could not be sent back: ${(err as Error).message}`);
        }
      } else if (!f.refusal.remindedAt && now >= end - REFUSAL_REMIND_H * 3_600_000) {
        f.refusal = { ...f.refusal, remindedAt: new Date(now).toISOString() };
        this.freights.set(f.freightId, f);
        void this.events
          .publish(GlosEvent.Pudo.FreightRefusalReminder, { freightId: f.freightId, code: f.code, decideBy: f.refusal.decideBy, pickupLabel: f.pickupLabel, destLabel: f.destLabel, posterDid: this.senderDidOf(f) }, { source: 'pudo' })
          .catch(() => undefined);
        reminded.push(f.freightId);
      }
    }
    return { reminded, decided };
  }

  /**
   * THE ROAD PAID, ONCE: the driver's LOCKED earning, at delivery — or when a refused load closes, for it was driven to the
   * door. A system-level ledger outflow (drivers hold no agent wallet); a legacy or bulletin freight claimed before pricing
   * (no lockedPrice) is skipped. Never for a haul settled between the parties: the shipper pays the carrier, and a payable on
   * our books would be a second debt for the same work, owed by a company that never held the money.
   */
  private payTheRoad(f: Freight): void {
    // Only a load somebody paid US for — billed, or billed and owed (a store short at the take): never a match, and never a
    // load billed to nobody (2026-10-27), whatever its stamp says.
    const billed = f.paidStatus === 'billed' || f.paidStatus === 'billing_failed';
    if (f.lockedPrice != null && !f.driverPaid && f.claimedBy && f.settlement !== 'between_parties' && billed) {
      // WHO it was owed to, read in the same turn the payout resolves it and kept on the load: a claim upheld
      // weeks later takes the money back from this party, not from a fleet the driver has joined since.
      const payee = this.drivers.payeeOrNone(f.claimedBy);
      // Billed by a company of ours: never owed by a partner where none of ours pays this driver (3a).
      // 2026-12-23 — in the money that company pays in: what the price came to at the claim, never the load's own number.
      if (this.gate.driverPayout(f.claimedBy, driverPayOf(f) as number, { ours: true }) && payee.entityId) f.driverPayee = { payeeDid: payee.payeeDid, entityId: payee.entityId };
      f.driverPaid = true;
      // 2026-11-25 — in the same turn it was owed: a load paid first through Mollie pays its carrier there (route plan part 9b, step 2).
      // Never one paid in another money than the person paid in: that payment cannot be routed to them.
      if (f.driverPayee && !f.driverPay) this.prepaid?.roadPaid?.(f, f.driverPayee, f.lockedPrice);
    }
  }

  /**
   * Settle the shipper at the lock: a diverted vendor order (shipperDid = the vendor) is billed its earning + the platform
   * fee from its prepaid balance. THREE distinct states, so an uncollected debt is never silent:
   *  - 'billed'         a known shipper whose prepaid balance covered the charge;
   *  - 'billing_failed' a known shipper whose balance fell SHORT — a real debt for a Local Admin to collect;
   *  - 'unpaid'         a bulletin freight with no shipper, or a store no sister of ours settles (it stands in a
   *                     country we only match) — settled off-platform between shipper and carrier.
   * The driver is still paid on delivery in every case — labour done is owed regardless of shipper collection.
   */
  private settleShipper(f: Freight, earning: number): void {
    // Paid first, by a person, for a load to their own door (2026-10-27): billed out of that payment, never a balance.
    if (this.prepaid?.owns(f)) {
      const bill = this.shipperBill(earning, f);
      f.paidStatus = this.prepaid.bill(f, bill) ? 'billed' : 'billing_failed';
      f.billed = { ...bill, coverLimit: this.freightCoverStated(f) };
      return;
    }
    if (f.shipperDid && this.vendors.has(f.shipperDid) && this.vendors.settlesWithUs(f.shipperDid)) {
      const bill = this.shipperBill(earning, f);
      const { paid } = this.vendors.billShipment(f.shipperDid, f.freightId, bill.gross, 0, bill.tax, bill.provision);
      f.paidStatus = paid ? 'billed' : 'billing_failed';
      // Stamped at the instant of charging, so a release reverses THIS, not whatever the rates resolve to
      // whenever the release happens to run. Kept even on a failed billing: what the shipper owes is a real
      // debt for a Local Admin to collect, and it is only collectable if somebody can say what it was.
      // The cover the billing company has stated, stamped with the bill: a company that states cover later does not
      // thereby owe it on a load it billed before, and one that withdraws it does not thereby escape what it promised.
      f.billed = { ...bill, coverLimit: this.freightCoverStated(f) };
    } else {
      f.paidStatus = 'unpaid';
    }
  }

  /**
   * FP3b — the sender says the delivered goods were damaged, short, or never arrived. One claim per load, within
   * the claim window (the CMR gives seven days for damage that was not apparent at delivery), and only against a
   * DELIVERED load: a load still on the road is a conversation with the driver, not a claim. The photo, if any,
   * is adopted under the same ownership rule as every other client-supplied picture, and all the load's proof —
   * securement, delivery, this — goes onto the dispute-evidence clock so nothing is swept while the case is open.
   */
  openFreightClaim(freightId: string, byDid: string, input: { kind: FreightClaimKind; description: string; photoRef?: string }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (f.status !== 'delivered') throw refused('INVALID_STATE', said(f.status === 'in_transit' ? 'refuse.dispatch.goodsStillOnRoadClaim' : 'refuse.dispatch.freightIsExpectedDelivered', { status: codeSaid('freight', f.status) }));
    if (f.claim) throw refused('INVALID_STATE', said(f.claim.state === 'open' ? 'refuse.dispatch.claimAlreadyOpen' : 'refuse.dispatch.loadClaimAlreadyDecided'));
    if (!FREIGHT_CLAIM_KINDS.includes(input.kind)) throw refused('INVALID_INPUT', said('refuse.dispatch.sayWhatIsWrongDamaged'));
    const description = (input.description ?? '').trim();
    if (description.length < 3) throw refused('FIELD_REQUIRED', said('refuse.dispatch.sayWhatYouFoundThe'));
    // 2026-11-15 — while the driver's pay is held, a problem you can see comes with a photo of it (the hold, H2).
    if (this.holdOpen(f) && input.kind !== 'not_received' && !input.photoRef) {
      throw refused('FIELD_REQUIRED', said('refuse.dispatch.addAPhotoOfWhat'), { field: 'photoRef' });
    }
    const deliveredAt = f.deliveredAt ? new Date(f.deliveredAt).getTime() : now;
    if (now - deliveredAt > FREIGHT_CLAIM_WINDOW_DAYS * 86_400_000) throw refused('WINDOW_EXPIRED', said('refuse.dispatch.aClaimIsMadeWithin', { FREIGHT_CLAIM_WINDOW_DAYS }));
    if (input.photoRef) this.media.requireHeld(input.photoRef, byDid, { type: 'freight', id: f.freightId }); // round 31
    const at = new Date(now).toISOString();
    f.claim = { state: 'open', kind: input.kind, description: description.slice(0, 1000), ...(input.photoRef ? { photoRef: input.photoRef } : {}), raisedBy: byDid, raisedAt: at };
    if (input.photoRef) this.media.adopt(input.photoRef, byDid, { type: 'freight', id: f.freightId }, 'dispute');
    this.media.holdFreightForDispute(f.freightId, new Date(now));
    this.freights.set(f.freightId, f);
    void this.events.publish(GlosEvent.Pudo.FreightClaimOpened, { freightId: f.freightId, code: f.code, kind: input.kind, byDid, driverDid: f.claimedBy }, { source: 'pudo' }).catch(() => undefined);
    // Where nothing of ours pays, nobody of ours decides: the claim closes with the report, the moment it is made.
    if (this.claimCoverLimit(f) <= 0) this.closeFreightClaimWithReport(f, now);
    // 2026-11-15 — reported while the driver's pay is held: it stays held for the protocol, and the driver answers once (H5).
    if (this.holdOpen(f) && f.claimedBy) {
      this.tellHold(f.claimedBy, said('dispatchService.problem.title', { code: f.code }), said('dispatchService.problem.body', { description: f.claim.description }), f.freightId);
    }
    return f;
  }

  /**
   * CL1 — WHO OWNS THE LOSS, and therefore who may open a claim on this load.
   *
   * Derived from the agreed term and nothing else. Under a C term the seller pays the carriage to the
   * destination while risk passed to the buyer at origin, so goods damaged on the road are the buyer's loss
   * and the sender is not the party to claim for them. Under the D terms the seller carries the risk the
   * whole way and the sender is.
   *
   * A load with no term recorded answers 'sender', which is what this system did before the term existed and
   * is what every load already on the record is entitled to. That default is the reason this change can ship
   * without rewriting history.
   */
  claimantOf(f: Freight): { party: 'sender' | 'receiver'; term?: string; why: string } {
    const term = incotermEntry(f.incoterm);
    if (!term) return { party: 'sender', why: sayEnglish(this.claimantWhySaid(f)) };
    const party = riskBearerOf(term.code);
    return { party, term: term.code, why: sayEnglish(this.claimantWhySaid(f)) };
  }

  /** The same reason as a phrase, said in the reader's language (the trade term's code as it is). */
  claimantWhySaid(f: Freight): Said {
    const term = incotermEntry(f.incoterm);
    if (!term) return said('refuse.claimant.noTermRecorded');
    return said(riskBearerOf(term.code) === 'receiver' ? 'refuse.claimant.riskPassesAtOrigin' : 'refuse.claimant.riskStaysWithSender', { term: term.code });
  }

  /** Who made the claim on a load, as either side reads it: the business it was sent to, or the sender's side (staff included). */
  private claimRaisedBy(f: Freight): 'sender' | 'receiver' {
    const receiverDid = f.receiver ? this.entities.find(f.receiver.entityId)?.did : undefined;
    return receiverDid && f.claim?.raisedBy === receiverDid ? 'receiver' : 'sender';
  }

  /** A load's evidence as its claim's row shows it: the securement, the inspection, the delivery and its exceptions, the claim's own, and what was filed to it. */
  private claimEvidenceOf(f: Freight): string[] {
    return [f.loadSafety?.securementPhotoRef, ...(f.inspection?.points.map((p) => p.photoRef) ?? []), f.proofOfDelivery?.photoRef, ...(f.proofOfDelivery?.exceptions?.flatMap((x) => x.photoRefs ?? []) ?? []), f.claim?.photoRef, ...this.media.linkedTo({ type: 'freight', id: f.freightId }, 'filed')].filter((x): x is string => Boolean(x));
  }

  /**
   * 2026-12-14 — THE EVIDENCE OF A LOAD'S CLAIM WHILE IT WAITS FOR STAFF, for the claim's own door: exactly what its row shows, and
   * nothing once it is decided (or for a load with no claim open), as a joining shop's papers are served only while they wait.
   */
  openClaimEvidence(freightId: string): string[] {
    const f = this.freights.get(freightId);
    return f?.claim?.state === 'open' ? this.claimEvidenceOf(f) : [];
  }

  /** The claims waiting on a person, oldest first — the one somebody has waited longest for needs answering most. */
  openFreightClaims(): Freight[] {
    return [...this.freights.values()].filter((f) => f.claim?.state === 'open').sort((a, b) => (a.claim?.raisedAt ?? '').localeCompare(b.claim?.raisedAt ?? ''));
  }

  /** Whether a sister billed this load — and so holds a provision an award can be drawn from. */
  claimCoverable(f: Freight): boolean {
    return Boolean(f.billed && f.shipperDid && this.vendors.has(f.shipperDid));
  }

  /**
   * WHAT THE COMPANY THAT BILLED THIS LOAD PAYS FROM ITS OWN BOOKS ON A CLAIM, at most: the cover it has stated for
   * dedicated freight, as it stood when the load was billed. Zero where it has stated none, and zero where nobody of
   * ours billed the load at all — and zero means no award, by anybody (the user, 2026-10-13: "the rule holds for
   * freight too"). A load billed before the cover was stamped reads as zero: nothing was promised on it.
   */
  claimCoverLimit(f: Freight): number {
    if (!this.claimCoverable(f)) return 0;
    return Math.max(0, f.billed?.coverLimit ?? 0);
  }

  /** The cover the billing company states for dedicated freight, read at billing. A freight declares no value: the free limit is the whole of it. */
  private freightCoverStated(f: Freight): number {
    if (!f.sellerEntityId && (!f.shipperDid || !this.vendors.has(f.shipperDid))) return 0;
    try {
      return coverFor({ ...this.entities.insuranceFor(this.billingEntityOf(f)!, 'dedicated') }).limit;
    } catch {
      return 0;
    }
  }

  /**
   * NOTHING OF OURS TO DECIDE, so the claim closes itself — and the consignment note, frozen with the claim on it,
   * is the damage claim report (the same copy the archive keeps at every signature, handed on by its links).
   *
   * The user, 2026-10-13: "the rule holds for freight too." Where the company that billed the load has stated no
   * cover — or nobody of ours billed it — a member of staff reading the claim has nothing to grant or refuse. So it
   * does not wait in a queue for a decision nobody will make: the sender has the note at once, and whoever they
   * claim from — the carrier, an insurer — is theirs to choose. `decidedBy` names nobody, because nobody decided.
   */
  private closeFreightClaimWithReport(f: Freight, now: number): void {
    const c = f.claim;
    if (!c || c.state !== 'open') return;
    f.claim = { ...c, state: 'resolved', decision: 'report_only', award: 0, note: FREIGHT_REPORT_ONLY_NOTE, decidedBy: 'the record', decidedAt: new Date(now).toISOString() };
    this.freights.set(f.freightId, f);
    void this.events
      .publish(GlosEvent.Pudo.FreightClaimDecided, { freightId: f.freightId, code: f.code, decision: 'report_only', award: 0, note: FREIGHT_REPORT_ONLY_NOTE, posterDid: this.senderDidOf(f), claimantDid: c.raisedBy, driverDid: f.claimedBy }, { source: 'pudo' })
      .catch(() => undefined);
  }

  freightClaimRowOf(f: Freight, names: { sender: string; carrier?: string }): FreightClaimQueueRow {
    const c = f.claim!;
    const coverable = this.claimCoverable(f);
    const cover = this.claimCoverLimit(f);
    return {
      freightId: f.freightId,
      code: f.code,
      description: f.description,
      destLabel: f.destLabel,
      kind: c.kind,
      reason: c.description,
      raisedAt: c.raisedAt,
      raisedBy: c.raisedBy,
      senderName: names.sender,
      ...(names.carrier ? { carrierName: names.carrier } : {}),
      ...(f.billed ? { carriage: f.billed.gross, currency: carriageCurrencyOf(f) } : f.lockedPrice != null ? { carriage: f.lockedPrice, currency: carriageCurrencyOf(f) } : {}),
      // CL1 — the term, and who it gives standing to. An operator awarding money should see which party owns
      // the loss and why, not just who happened to file.
      ...(f.incoterm ? { incoterm: f.incoterm, claimant: this.claimantOf(f).party, standingWhy: this.claimantOf(f).why } : {}),
      // FP8 — what the network paid the carrier for this haul, and so the most an upheld award takes back from them.
      ...(f.driverPaid && f.claimedBy && (f.lockedPrice ?? 0) > 0 ? { carrierPaid: f.lockedPrice } : {}),
      coverable,
      // No cover stated is no award at all: the queue shows the stated cover, or that there is nothing to award.
      awardCap: cover,
      capBasis: cover > 0 ? 'free-limit' : 'none',
      // …and, 2026-11-02, the photos either side FILED to the load from a conversation (damage, a paper, proof), each kept
      // with its own fingerprint (filed-photo.types.ts) — read here because a claim is where staff read a load's evidence.
      evidence: this.claimEvidenceOf(f),
      attempts: f.deliveryAttempts?.length ?? 0,
      ...(f.proofOfDelivery ? { receiverName: f.proofOfDelivery.receiverName } : {}),
    };
  }

  /**
   * FP3b — decide the claim. Every ending carries a note the claimant is shown, including a rejection. An award
   * is paid the way a parcel award is — from the sender's sister's claims provision, to the store that was
   * billed — and ONLY where somebody was billed through the network: a load settled between sender and carrier
   * was announced as carried under nothing of ours, so upholding it records that the sender was right and that
   * the money is between the parties. Awarding on such a load is refused, not silently zeroed.
   */
  resolveFreightClaim(freightId: string, input: { decision: FreightClaimDecision; award?: number; note: string; by?: string }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    const c = f.claim;
    if (!c || c.state !== 'open') throw refused('INVALID_STATE', said(c ? 'refuse.dispatch.claimAlreadyDecided' : 'refuse.dispatch.noClaimOnLoad'));
    if (!(FREIGHT_CLAIM_DECISIONS as readonly string[]).includes(input.decision)) throw refused('INVALID_INPUT', said('refuse.dispatch.aDecisionIsUpheldPartly'));
    const note = (input.note ?? '').trim();
    if (!note) throw refused('FIELD_REQUIRED', said('refuse.dispatch.aDecisionNeedsAReason'));
    const award = input.decision === 'rejected' ? 0 : Math.round(Math.max(0, Number(input.award) || 0) * 100) / 100;
    const coverable = this.claimCoverable(f);
    // AN AWARD NEEDS A COMPANY THAT PAYS. Nothing of ours pays unless the company that billed the load has stated
    // cover — a claim on such a load closes itself with the report and never reaches here; one still open from
    // before can be closed with a reason and no money. It used to allow up to a sanity bound of a million.
    const cover = this.claimCoverLimit(f);
    if (award > 0 && !coverable) throw refused('INVALID_STATE', said('refuse.dispatch.nobodyWasBilledForThis'));
    if (award > 0 && cover <= 0) throw refused('INVALID_STATE', said('refuse.dispatch.theCompanyThatBilledThis'));
    if (award > cover) throw refused('INVALID_INPUT', said('refuse.dispatch.loadCoveredTo', { cover: numberShown(cover.toFixed(2), cover, 2) }));
    if (input.decision !== 'rejected' && cover > 0 && award <= 0) throw refused('INVALID_INPUT', said('refuse.dispatch.upholdingACoveredClaimMeans'));
    let funding: { fromProvision: number; fromExpense: number } | undefined;
    let paidTo: NonNullable<Freight['claim']>['paidTo'];
    if (award > 0) {
      funding = this.vendors.payClaim(f.shipperDid!, f.freightId, award, `freight claim · ${f.code}`);
      paidTo = { kind: 'vendor', id: f.shipperDid! };
    } else if (input.decision !== 'rejected') {
      paidTo = { kind: 'between_parties' };
    }
    const at = new Date(now).toISOString();
    // FP8 — the carrier bears what was awarded, up to what they were paid for the haul. Only where the network
    // actually paid them (accrued at delivery); a haul settled between the parties has nothing here to take back.
    if (award > 0 && f.claimedBy && f.driverPaid && (f.lockedPrice ?? 0) > 0) {
      // The award is in the load's money; what is taken back is in the money they were paid in.
      const back = inDriverMoney(f, Math.min(award, f.lockedPrice!));
      if (this.gate.driverClawback(f.claimedBy, back, f.freightId, f.driverPayee)) f.clawback = { amount: back, at, note: `claim upheld · ${f.code}` };
    }
    f.claim = { ...c, state: 'resolved', decision: input.decision, award, note: note.slice(0, 1000), ...(input.by ? { decidedBy: input.by } : {}), decidedAt: at, ...(funding ? { funding } : {}), ...(paidTo ? { paidTo } : {}) };
    this.freights.set(f.freightId, f);
    void this.events
      .publish(GlosEvent.Pudo.FreightClaimDecided, { freightId: f.freightId, code: f.code, decision: input.decision, award, ...(award > 0 ? { currency: this.claimCurrencyOf(f) } : {}), note, posterDid: this.senderDidOf(f), claimantDid: c.raisedBy, driverDid: f.claimedBy }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /**
   * FP8 — the driver hands a claimed load back before pickup. The other half of FP5: an office can put a load
   * on a driver, so a driver must be able to say no — and a driver who claimed it themselves can change their
   * mind before anything physical has happened. Nothing has been taken over, so it all unwinds the way a
   * withdrawal does: the sender's charge comes back, the price lock goes, and the load is on the market again
   * as if untouched — except that the hand-back is on the record, with the reason, and the sender and the
   * office that assigned it are told. From pickup on the goods are on the truck and this is no longer the word.
   */
  /**
   * THE CARRIER SAYS IT WAS PAID (the user, 2026-10-27: "Driver ticks 'paid'"). On a load settled between the parties the
   * shipper pays the carrier directly, at the price agreed here; the driver it is on — or the office of the fleet that
   * carries it — says it was paid, and when. Their word, on the record for both sides: the shipper sees it on its load and is
   * told. No money moves through us and nothing on our books changes. Said once: a second tick answers with the first.
   */
  confirmPaidDirect(freightId: string, by: 'driver' | 'office' | 'mollie', now: number = Date.now(), reference?: string): Freight {
    const f = this.requireFreight(freightId);
    if (f.settlement !== 'between_parties') throw refused('INVALID_STATE', said('refuse.dispatch.seebuygetPaysTheCarrierFor'));
    if (f.paidDirect) return f;
    if (!(f.status === 'claimed' || f.status === 'in_transit' || f.status === 'delivered') || f.lockedPrice == null) {
      throw refused('INVALID_STATE', said('refuse.dispatch.thisLoadIsAPayment', { status: codeSaid('freight', f.status) }));
    }
    // 2026-11-19 — by Mollie: its own id for the payment rides along, so either side can find it in Mollie.
    f.paidDirect = { at: new Date(now).toISOString(), amount: f.lockedPrice, currency: lockedCurrencyOf(f), by, ...(reference ? { reference } : {}) };
    this.freights.set(f.freightId, f);
    this.unpaid = undefined;
    void this.events
      .publish(GlosEvent.Pudo.FreightPaidDirect, { freightId: f.freightId, code: f.code, amount: f.lockedPrice, currency: lockedCurrencyOf(f), by, driverName: this.driverNameOf(f.claimedBy ?? ''), posterDid: this.senderDidOf(f), destLabel: f.destLabel, ...(f.claimedBy ? { driverDid: f.claimedBy } : {}), ...(reference ? { reference } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /**
   * NOT PAID YET (2026-10-27, after "Driver ticks 'paid'"): delivered, and the shipper has not paid the price agreed — the
   * driver it was on, or the office of the fleet that carried it, says so. The shipper is told and sees it on its load. Their
   * word, and no money moves through us; said paid later, paid is what stands. Said once.
   */
  sayNotPaidDirect(freightId: string, by: 'driver' | 'office', now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (f.settlement !== 'between_parties') throw refused('INVALID_STATE', said('refuse.dispatch.seebuygetPaysTheCarrierFor2'));
    if (f.paidDirect) throw refused('INVALID_STATE', said('refuse.dispatch.itWasSaidPaidAlready'));
    if (f.status !== 'delivered' || f.lockedPrice == null) throw refused('INVALID_STATE', said('refuse.dispatch.thisLoadIsSayIt', { status: codeSaid('freight', f.status) }));
    if (f.notPaidDirect) return f;
    f.notPaidDirect = { at: new Date(now).toISOString(), by };
    this.freights.set(f.freightId, f);
    this.unpaid = undefined;
    void this.events
      .publish(GlosEvent.Pudo.FreightNotPaidDirect, { freightId: f.freightId, code: f.code, amount: f.lockedPrice, currency: lockedCurrencyOf(f), by, driverName: this.driverNameOf(f.claimedBy ?? ''), posterDid: this.senderDidOf(f), destLabel: f.destLabel }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /**
   * WHAT DRIVERS SAY OF A SHIPPER WHO PAYS THEM DIRECTLY (the user, 2026-10-27: "build the driver warning"): how many of its
   * loads a driver — or the office of the fleet that carried it — said were NOT paid, and that are still not said paid
   * UNPAID_SHOWN_AFTER_D days later: the shipper had a week. Only what was said is counted, never silence. Kept by the
   * account that posted the loads (a business's people share one), read at most once a minute and again whenever a load is
   * said paid or not.
   */
  private unpaidByShipper(now: number): Map<string, { unpaid: number; disputed: number }> {
    if (this.unpaid && now >= this.unpaid.at && now - this.unpaid.at < 60_000) return this.unpaid.counts;
    const counts = new Map<string, { unpaid: number; disputed: number }>();
    const before = now - UNPAID_SHOWN_AFTER_D * 86_400_000;
    for (const f of this.freights.values()) {
      if (f.settlement !== 'between_parties' || !f.notPaidDirect || f.paidDirect || Date.parse(f.notPaidDirect.at) > before) continue;
      const shipper = f.postedByDid ?? f.shipperDid;
      if (!shipper) continue;
      // Both sides heard (2026-10-27): a load the shipper answered it paid is DISPUTED, never counted as unpaid.
      const c = counts.get(shipper) ?? { unpaid: 0, disputed: 0 };
      if (f.paidDirectAnswer) c.disputed += 1;
      else c.unpaid += 1;
      counts.set(shipper, c);
    }
    this.unpaid = { at: now, counts };
    return counts;
  }

  /** On a matched load, before it is taken: how many of its shipper's loads are said unpaid after a week. Nothing when none. */
  private shipperUnpaidOf(f: Freight, now: number): { shipperUnpaid?: number; shipperDisputed?: number } {
    const shipper = f.postedByDid ?? f.shipperDid;
    if (f.settlement !== 'between_parties' || !shipper) return {};
    const c = this.unpaidByShipper(now).get(shipper);
    return { ...(c?.unpaid ? { shipperUnpaid: c.unpaid } : {}), ...(c?.disputed ? { shipperDisputed: c.disputed } : {}) };
  }

  /**
   * THE SHIPPER ANSWERS (the user, 2026-10-27: "build the shipper answer as a fair principle"): a driver said a load was not
   * paid; the shipper — signed in as itself, never staff in its name — answers that it paid, with a reference that can be
   * checked (an M-Pesa code, a bank reference, or when and to whom cash was handed). Its word stands beside the driver's: the
   * driver and their fleet's office are told and see it, and drivers deciding on its next loads see such a load as DISPUTED,
   * not unpaid. We judge neither, and no money moves through us. One answer, as there is one "not paid"; a driver who then
   * says it was paid closes it.
   */
  answerNotPaidDirect(freightId: string, input: { reference: string; byName?: string }, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (!f.notPaidDirect || f.paidDirect) throw refused('INVALID_STATE', said(f.paidDirect ? 'refuse.dispatch.driverSaidPaidNothingToAnswer' : 'refuse.dispatch.nobodySaidNotPaidNothingToAnswer'));
    if (f.paidDirectAnswer) throw refused('INVALID_STATE', said('refuse.dispatch.youAnsweredOnThatYouPaid', { day: dayShown(f.paidDirectAnswer.at.slice(0, 10), f.paidDirectAnswer.at.slice(0, 10)), reference: f.paidDirectAnswer.reference }));
    const reference = String(input.reference ?? '').trim().replace(/\s+/g, ' ');
    if (reference.length < 3) throw refused('FIELD_REQUIRED', said('refuse.dispatch.giveTheReferenceTheDriver'), { field: 'reference' });
    f.paidDirectAnswer = { at: new Date(now).toISOString(), reference: reference.slice(0, 80), ...(input.byName?.trim() ? { byName: input.byName.trim().slice(0, 80) } : {}) };
    this.freights.set(f.freightId, f);
    this.unpaid = undefined;
    const carrier = this.carrierOf(f);
    void this.events
      .publish(GlosEvent.Pudo.FreightNotPaidAnswered, { freightId: f.freightId, code: f.code, reference: f.paidDirectAnswer.reference, amount: f.lockedPrice ?? 0, currency: lockedCurrencyOf(f), driverDid: f.claimedBy, ...(carrier && carrier !== f.claimedBy ? { officeDid: carrier } : {}), destLabel: f.destLabel }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /**
   * WERE YOU PAID? A load settled between the parties, delivered PAID_DIRECT_ASK_H ago, about which nobody has said a word:
   * its driver — and the office of the fleet that carried it — is asked, once. Every ten minutes (RefusedGoodsSweeper).
   */
  sweepUnconfirmedPay(now: number = Date.now()): string[] {
    const asked: string[] = [];
    for (const f of [...this.freights.values()]) {
      if (f.settlement !== 'between_parties' || f.status !== 'delivered' || f.paidDirect || f.notPaidDirect || f.paidDirectAskedAt || f.lockedPrice == null || !f.claimedBy) continue;
      const delivered = Date.parse(f.deliveredAt ?? '');
      if (!Number.isFinite(delivered) || now - delivered < PAID_DIRECT_ASK_H * 3_600_000) continue;
      f.paidDirectAskedAt = new Date(now).toISOString();
      this.freights.set(f.freightId, f);
      const carrier = this.carrierOf(f);
      void this.events
        .publish(GlosEvent.Pudo.FreightPaidDirectAsked, { freightId: f.freightId, code: f.code, amount: f.lockedPrice, currency: lockedCurrencyOf(f), driverDid: f.claimedBy, ...(carrier && carrier !== f.claimedBy ? { officeDid: carrier } : {}), destLabel: f.destLabel }, { source: 'pudo' })
        .catch(() => undefined);
      asked.push(f.freightId);
    }
    return asked;
  }

  handBack(freightId: string, driverDid: string, reason: string, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    const why = (reason ?? '').trim();
    if (why.length < 3) throw refused('REASON_REQUIRED', said('refuse.dispatch.sayWhyYouCannotTake'));
    if (f.status !== 'claimed') throw refused('INVALID_STATE', said(f.status === 'in_transit' ? 'refuse.dispatch.goodsOnYourVehicle' : 'refuse.dispatch.freightIs', { status: codeSaid('freight', f.status) }));
    if (f.claimedBy !== driverDid) throw refused('FORBIDDEN', said('refuse.dispatch.thisLoadIsOnAnother'));
    const at = new Date(now).toISOString();
    this.giveBackBill(f, 'load handed back by the driver before pickup');
    const assignedBy = f.assignedBy;
    // The hand-back keeps the carrier it was given back BY, read before the claim is unwound below: it counts on
    // that fleet's record, not on whichever fleet the driver drives for when somebody next reads it.
    const carrierDid = this.carrierOf(f);
    f.handBacks = [...(f.handBacks ?? []), { driverDid, ...(carrierDid ? { carrierDid } : {}), reason: why.slice(0, 500), at }];
    // Back on the market as if untouched: a booked-for-later load whose day has not come goes back to waiting for it.
    this.putBack(f, now);
    this.freights.set(f.freightId, f);
    void this.events
      .publish(GlosEvent.Pudo.FreightHandedBack, { freightId: f.freightId, code: f.code, driverDid, driverName: this.driverNameOf(driverDid), reason: why, posterDid: this.senderDidOf(f), managerDid: assignedBy?.managerDid, destLabel: f.destLabel }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /**
   * FP3 — the sender withdraws a load before the goods are taken over. Who may (the poster, the shipper, staff) is
   * decided by the caller; this is what withdrawing MEANS. Until pickup nothing has physically happened, so the
   * whole thing unwinds: a billed sender gets exactly the stamped charge back (the no-show rule), open prices
   * are moot, pending offers lapse, and a driver who had claimed it is told by event. From pickup on the goods
   * are on somebody's truck and "cancel" is no longer the word — a load on the road is turned back or a
   * delivered one is claimed against, never erased. The record stays, terminal, with the reason on it.
   */
  cancelFreight(freightId: string, by: { did: string; role: 'shipper' | 'operator' }, reason: string, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    const why = (reason ?? '').trim();
    if (why.length < 3) throw refused('REASON_REQUIRED', said('refuse.dispatch.sayWhyTheLoadIs'));
    if (f.status === 'cancelled') throw refused('INVALID_STATE', said('refuse.dispatch.thisLoadIsAlreadyCancelled'));
    if (f.status === 'delivered') throw refused('INVALID_STATE', said('refuse.dispatch.thisLoadIsDeliveredA'));
    if (f.status === 'in_transit') throw refused('INVALID_STATE', said('refuse.dispatch.theGoodsAreAlreadyOn'));
    // The only way home for a store's parcel called off at a hub: withdrawn, the goods would wait there for nobody.
    if (f.bringsBack) throw refused('INVALID_STATE', said('refuse.dispatch.thisLoadBringsParcelBack', { parcelId: f.bringsBack.parcelId, hubName: f.bringsBack.hubName }));
    if (f.deliversParcel) throw refused('INVALID_STATE', said('refuse.dispatch.thisLoadTakesParcelFrom', { parcelId: f.deliversParcel.parcelId, shopName: f.deliversParcel.shopName }));
    return this.withdraw(f, by, why, now);
  }

  /**
   * A STORE'S LOAD TO ITS DOOR, WITHDRAWN TO SEND THE BOX TO A SHOP INSTEAD (the user, 2026-10-27: "Switch to a shop") — only
   * while no driver has taken it, and only by the store whose parcel it brings back. Nothing was billed: a load is billed
   * when a driver takes it. The box goes on as a parcel from the hub (CallOffService.switchToShop).
   */
  withdrawBringsBack(freightId: string, vendorId: string, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (!f.bringsBack || f.shipperDid !== vendorId) throw refused('NOT_FOUND', said('refuse.dispatch.noLoadOfYoursBrings'));
    if (f.status !== 'available') throw refused('INVALID_STATE', said('refuse.dispatch.aDriverHasTakenLoad', { code: f.code }));
    return this.withdraw(f, { did: vendorId, role: 'shipper' }, 'Sent to a shop instead', now);
  }

  /**
   * A PERSON'S LOAD TO THEIR DOOR, WITHDRAWN (2026-10-27) — only while no driver has taken it, and only one paid for first
   * (PersonDoorService vouches for whose it is: the load carries nobody's id). The box goes on to the shop instead.
   */
  withdrawPrepaid(freightId: string, why: string, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (!f.bringsBack || !this.prepaid?.owns(f)) throw refused('NOT_FOUND', said('refuse.dispatch.noLoadPaidForFirst'));
    if (f.status !== 'available') throw refused('INVALID_STATE', said('refuse.dispatch.aDriverHasTakenLoad', { code: f.code }));
    return this.withdraw(f, { did: 'network', role: 'operator' }, why, now);
  }

  /**
   * THE MOST A PERSON PAID FOR THEIR LOAD TO THEIR DOOR, RAISED (the user, 2026-10-27: "Yes, a second M-Pesa ask") — once the
   * difference is paid, while no driver has taken it. Called by the prepaid shipper that holds the money (PersonDoorService),
   * never from a route. Only up. Drivers near the hub are told again.
   */
  raisePrepaidMax(freightId: string, most: number): Freight {
    const f = this.requireFreight(freightId);
    if (!f.bringsBack || !this.prepaid?.owns(f)) throw refused('NOT_FOUND', said('refuse.dispatch.noLoadPaidForFirst'));
    if (f.status !== 'available') throw refused('INVALID_STATE', said('refuse.dispatch.aDriverHasTakenLoad2', { code: f.code }));
    const m = Math.round(Number(most) * 100) / 100;
    if (!Number.isFinite(m) || m <= (f.maxSpend ?? 0)) throw refused('INVALID_INPUT', said('refuse.dispatch.sayMoreThanMostRaised', { most: f.maxSpend ?? 0 }), { field: 'maxSpend' });
    f.maxSpend = m;
    this.freights.set(f.freightId, f);
    void this.events
      .publish(GlosEvent.Pudo.FreightPosted, { freightId: f.freightId, code: f.code, pickupLocation: f.pickupLocation, destLabel: f.destLabel, weightKg: f.weightKg, cargoClass: f.cargoClass, raisedTo: m, ...(f.postedCurrency ? { currency: f.postedCurrency } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return f;
  }

  /** The loads bringing a store's parcel back to its door — for the reminder that none has been taken. */
  bringsBackLoads(): Freight[] {
    return [...this.freights.values()].filter((f) => Boolean(f.bringsBack));
  }

  /** The store was told no driver had taken it: once. */
  markBringsBackReminded(freightId: string, now: number = Date.now()): Freight {
    const f = this.requireFreight(freightId);
    if (f.bringsBack && !f.bringsBack.remindedAt) {
      f.bringsBack = { ...f.bringsBack, remindedAt: new Date(now).toISOString() };
      this.freights.set(f.freightId, f);
    }
    return f;
  }

  /**
   * Whether this load will be billed through us when a driver takes it: a store's, where that store settles with us — or one
   * a person paid for first, which names the company that sold it (PersonDoorService, 2026-10-27).
   */
  private billedThroughUs(input: { shipperDid?: string; sellerEntityId?: string }): boolean {
    if (input.sellerEntityId) return true;
    return Boolean(input.shipperDid && this.vendors.has(input.shipperDid) && this.vendors.settlesWithUs(input.shipperDid));
  }

  /**
   * Give a billed shipper back exactly what it was charged for this load, off the stamp — a store's balance, or what a person
   * paid first (2026-10-27). Answers what went back, or nothing where nothing had been billed.
   */
  private giveBackBill(f: Freight, why: string): number | undefined {
    if (f.paidStatus !== 'billed') return undefined;
    const charged = f.billed ?? this.shipperBill(f.lockedPrice ?? 0, f);
    // A person's load carries nobody's id: what they paid first is found beside it.
    if (this.prepaid?.owns(f)) {
      this.prepaid.giveBack(f, charged, why);
      return charged.gross;
    }
    if (!f.shipperDid || !this.vendors.has(f.shipperDid)) return undefined;
    this.vendors.rebate(f.shipperDid, f.freightId, charged.gross, why, charged.tax, charged.provision);
    return charged.gross;
  }

  /** 2026-11-15 — a load's carrier, by name: the fleet's trading name or the courier's, and the kind of vehicle (HolderNamesService). */
  private carrierNames?: (driverDid: string) => { name?: string; vehicle?: string };

  registerCarrierNames(fn: (driverDid: string) => { name?: string; vehicle?: string }): void {
    this.carrierNames = fn;
  }

  /** Who has a load now: taken by a driver (not yet picked up), or on the road with them. Nothing before or after. */
  nowWithOf(f: Freight): { nowWith?: NowWithView } {
    if (!f.claimedBy || (f.status !== 'claimed' && f.status !== 'in_transit')) return {};
    const pickedUp = f.status === 'in_transit';
    const driverDid = pickedUp ? (f.carriage?.driverDid ?? f.claimedBy) : f.claimedBy;
    const named = this.carrierNames?.(driverDid) ?? {};
    // On the road the vehicle it is in now — reloaded after a breakdown, the one it was moved to.
    const vehicle = pickedUp && f.carriage ? carrierNow(f, undefined).vehicleClass : named.vehicle;
    const since = (pickedUp ? f.pickedUpAt : f.claimedAt) ?? new Date().toISOString();
    return { nowWith: { kind: 'carrier', since, pickedUp, ...(named.name ? { name: named.name } : {}), ...(vehicle ? { vehicle } : {}) } };
  }

  /** Say how a load paid for first is billed and given back (PersonDoorService, at boot). */
  registerPrepaid(prepaid: PrepaidShipper): void {
    this.prepaids.push(prepaid);
  }

  /* ----------------------- 2026-11-13 — a person's load paid first and held until delivery (part 3b) -- */

  /** What the person pays, all in, for this driver's price on this load. */
  chargeFor(freightId: string, price: number): number {
    return this.shipperBill(price, this.requireFreight(freightId)).gross;
  }

  /** A price accepted and being paid: held for it, the driver told on the board. */
  holdForPayment(freightId: string, proposalId: string, until: string): void {
    const f = this.requireFreight(freightId);
    f.payHold = { proposalId, until };
    this.freights.set(f.freightId, f);
  }

  releasePayHold(freightId: string): void {
    const f = this.requireFreight(freightId);
    if (!f.payHold) return;
    delete f.payHold;
    this.freights.set(f.freightId, f);
  }

  /** Paid and committed: the code the person hands on, and the driver gives at the door. */
  issueDeliveryCode(freightId: string): string {
    const f = this.requireFreight(freightId);
    f.deliveryCode = String(100000 + (randomBytes(4).readUInt32BE(0) % 900000));
    f.deliveryCodeTries = 0;
    this.freights.set(f.freightId, f);
    // 2026-11-15 — its named receiver is given it: in their Send app, or by email (plan R2; NotificationDispatcher).
    void this.events.publish(GlosEvent.Pudo.DeliveryCodeIssued, { freightId: f.freightId }, { source: 'pudo' }).catch(() => undefined);
    return f.deliveryCode;
  }

  /** The code went to the receiver by email: from now the driver also checks their name. */
  markCodeEmailed(freightId: string, now: number = Date.now()): void {
    const f = this.freights.get(freightId);
    if (!f) return;
    f.codeEmailedAt = new Date(now).toISOString();
    this.freights.set(f.freightId, f);
  }

  /**
   * 2026-11-16 — loads whose delivery code was emailed to this address and is still wanted — not handed over, not said
   * to have arrived — and whose poster is not yet told the email came back (the owner: "a bounce deserves a notice").
   */
  codeMailedTo(address: string): Freight[] {
    const a = address.trim().toLowerCase();
    if (!a) return [];
    return [...this.freights.values()].filter((f) => f.receiverEmail === a && f.codeEmailedAt && f.deliveryCode && !f.codeMailBouncedAt && !f.posterConfirmedAt && f.status !== 'delivered' && f.status !== 'cancelled');
  }

  markCodeMailBounced(freightId: string, now: number = Date.now()): void {
    const f = this.freights.get(freightId);
    if (!f) return;
    f.codeMailBouncedAt = new Date(now).toISOString();
    this.freights.set(f.freightId, f);
  }

  /**
   * 2026-11-16 — THE POSTER NAMES ANOTHER ADDRESS for the receiver's code: written down, and the code emailed there (or
   * to the receiver's Send app, as it would have gone at first). Only while the code is still wanted.
   */
  newReceiverEmail(freightId: string, email: string): Freight {
    const f = this.freights.get(freightId);
    if (!f) throw refused('NOT_FOUND', said('refuse.dispatch.freightNotFound'));
    if (!f.deliveryCode || f.posterConfirmedAt || f.status === 'delivered' || f.status === 'cancelled') {
      throw refused('INVALID_STATE', said('refuse.dispatch.itsDeliveryCodeIsNo'));
    }
    f.receiverEmail = email.trim().toLowerCase();
    delete f.codeMailBouncedAt;
    delete f.codeEmailedAt;
    this.freights.set(f.freightId, f);
    void this.events.publish(GlosEvent.Pudo.DeliveryCodeIssued, { freightId: f.freightId }, { source: 'pudo' }).catch(() => undefined);
    return this.requireFreightPublic(freightId);
  }

  /** The person says it arrived: the driver may deliver without the code. */
  posterSaysArrived(freightId: string, now: number = Date.now(), by?: string): string {
    const f = this.requireFreight(freightId);
    // 2026-11-15 — any load with a delivery code, not only one paid first: the way out when the code is lost.
    if (!f.deliveryCode) throw refused('INVALID_STATE', said('refuse.dispatch.thisLoadIsDeliveredAs'));
    if (!(f.status === 'claimed' || f.status === 'in_transit')) throw refused('INVALID_STATE', said('refuse.dispatch.theLoadIs', { status: codeSaid('freight', f.status) }));
    if (!f.posterConfirmedAt && by) f.posterConfirmedBy = by;
    f.posterConfirmedAt = f.posterConfirmedAt ?? new Date(now).toISOString();
    this.freights.set(f.freightId, f);
    return f.posterConfirmedAt;
  }

  /* --------------------------- 2026-11-15 — the 24-hour hold and its protocol (pay-hold.types.ts) -- */

  /** At delivery: a load a person paid first waits HOLD_HOURS before its driver is paid; any other is paid now. */
  private payOrHold(f: Freight, now: number): void {
    if (this.prepaid?.owns(f) && f.settlement !== 'between_parties') {
      f.heldPay = { until: new Date(now + HOLD_HOURS * 3_600_000).toISOString() };
      if (f.claimedBy) this.tellHold(f.claimedBy, said('dispatchService.delivered.title', { code: f.code }), said('dispatchService.delivered.body', { hours: HOLD_HOURS }), f.freightId);
      return;
    }
    this.payTheRoad(f);
  }

  /** Held, and not yet released or decided. */
  private holdOpen(f: Freight): f is Freight & { heldPay: HeldPay } {
    return Boolean(f.heldPay && !f.heldPay.releasedAt && !f.heldPay.decision);
  }

  /** A problem reported while the pay was held — it keeps the pay until the protocol is applied. */
  private problemInHold(f: Freight): boolean {
    return Boolean(f.heldPay && f.claim && Date.parse(f.claim.raisedAt) <= Date.parse(f.heldPay.until));
  }

  /** Every minute: a hold run out with nothing reported is released to the driver. */
  releaseDueHolds(now: number = Date.now()): number {
    let released = 0;
    for (const f of this.freights.values()) {
      if (!this.holdOpen(f) || Date.parse(f.heldPay.until) > now || this.problemInHold(f)) continue;
      this.payTheRoad(f);
      f.heldPay.releasedAt = new Date(now).toISOString();
      this.freights.set(f.freightId, f);
      if (f.claimedBy) this.tellHold(f.claimedBy, said('dispatchService.paid.title', { code: f.code }), said('dispatchService.paid.body'), f.freightId);
      released += 1;
    }
    return released;
  }

  /** The protocol, read for a load whose pay is held and a problem was reported. */
  readHold(freightId: string): ProtocolReading {
    const f = this.requireFreight(freightId);
    if (!f.heldPay || !f.claim || !this.problemInHold(f)) throw refused('NOT_FOUND', said('refuse.dispatch.noProblemReportedOnThat'));
    return readProtocol(f, { kind: f.claim.kind });
  }

  /** Staff's queue: the held loads with a problem reported, oldest first, each with the record side by side and what the protocol says. */
  holdQueue(): HoldQueueRow[] {
    return [...this.freights.values()]
      .filter((f) => this.holdOpen(f) && this.problemInHold(f))
      .sort((a, b) => (a.claim!.raisedAt < b.claim!.raisedAt ? -1 : 1))
      .map((f) => ({
        freightId: f.freightId,
        code: f.code,
        description: f.description,
        ...(f.pickupCountry ? { country: f.pickupCountry } : {}),
        ...(f.lockedPrice != null ? { price: f.lockedPrice } : {}),
        ...(f.postedCurrency ? { currency: f.postedCurrency } : {}),
        deliveredAt: f.deliveredAt ?? '',
        heldUntil: f.heldPay!.until,
        problem: { kind: f.claim!.kind, description: f.claim!.description, at: f.claim!.raisedAt, ...(f.claim!.photoRef ? { photoRef: f.claim!.photoRef } : {}) },
        ...(f.loadSafety?.securementPhotoRef ? { pickupPhotoRef: f.loadSafety.securementPhotoRef } : {}),
        ...(f.reservations?.note ? { pickupNote: f.reservations.note } : {}),
        ...(f.proofOfDelivery?.photoRef ? { doorPhotoRef: f.proofOfDelivery.photoRef } : {}),
        doorNotes: (f.proofOfDelivery?.exceptions ?? []).filter((x) => x.count > 0).map((x) => `${x.kind} × ${x.count}`),
        ...(f.heldPay!.answer ? { answer: f.heldPay!.answer } : {}),
        ...(f.heldPay!.pendingOverride ? { pendingOverride: f.heldPay!.pendingOverride } : {}),
        reading: readProtocol(f, { kind: f.claim!.kind }),
        // 2026-11-15 — waiting more than a day is said on the row; after three days the protocol's answer applies.
        ...(Date.now() - Date.parse(f.claim!.raisedAt) >= HOLD_REMIND_HOURS * 3_600_000 ? { overdue: true } : {}),
        appliesAt: new Date(Date.parse(f.claim!.raisedAt) + HOLD_DECIDE_HOURS * 3_600_000).toISOString(),
      }));
  }

  /**
   * 2026-11-15 — NOBODY DECIDED IN THREE DAYS (the owner: "as recommended"): the protocol's own answer applies, since it is
   * read from the record anyway — a driver's pay is never held for days on a decision staff only confirm. Going against
   * the record that a second member of staff did not approve in time lapses: it takes two people, and they did not agree.
   */
  decideOverdueHolds(now: number = Date.now()): number {
    let decided = 0;
    for (const f of this.freights.values()) {
      if (!this.holdOpen(f) || !this.problemInHold(f)) continue;
      if (now - Date.parse(f.claim!.raisedAt) < HOLD_DECIDE_HOURS * 3_600_000) continue;
      delete f.heldPay.pendingOverride;
      const reading = readProtocol(f, { kind: f.claim!.kind });
      this.decideHold(f, { step: reading.step, outcome: reading.outcome, by: 'the protocol, after three days', at: new Date(now).toISOString(), automatic: true });
      decided += 1;
    }
    return decided;
  }

  /** Staff apply the protocol: the outcome the record says, confirmed by one person, everyone told with the step that decided. */
  applyHoldProtocol(freightId: string, by: string, now: number = Date.now()): HeldPay {
    const f = this.requireFreight(freightId);
    if (!this.holdOpen(f) || !this.problemInHold(f)) throw refused('INVALID_STATE', said('refuse.dispatch.nothingOnThatLoadWaits'));
    if (f.heldPay.pendingOverride) throw refused('INVALID_STATE', said('refuse.dispatch.goingAgainstTheProtocolWaits'));
    const reading = readProtocol(f, { kind: f.claim!.kind });
    this.decideHold(f, { step: reading.step, outcome: reading.outcome, by, at: new Date(now).toISOString() });
    return f.heldPay!;
  }

  /** Going against the record: one member of staff asks, with a reason; a different one approves. */
  proposeHoldOverride(freightId: string, input: { outcome: HoldOutcome; reason: string; by: string; byKey?: string }, now: number = Date.now()): HeldPay {
    const f = this.requireFreight(freightId);
    if (!this.holdOpen(f) || !this.problemInHold(f)) throw refused('INVALID_STATE', said('refuse.dispatch.nothingOnThatLoadWaits'));
    if (!HOLD_OUTCOMES.includes(input.outcome)) throw refused('INVALID_INPUT', said('refuse.dispatch.sayWhatInsteadReleaseIt'));
    if (input.outcome === readProtocol(f, { kind: f.claim!.kind }).outcome) throw refused('INVALID_STATE', said('refuse.dispatch.thatIsWhatTheProtocol'));
    const reason = (input.reason ?? '').trim();
    if (reason.length < 5) throw refused('REASON_REQUIRED', said('refuse.dispatch.sayWhyTheRecordIs'));
    f.heldPay.pendingOverride = { outcome: input.outcome, reason: reason.slice(0, 500), by: input.by, ...(input.byKey ? { byKey: input.byKey } : {}), at: new Date(now).toISOString() };
    this.freights.set(f.freightId, f);
    return f.heldPay;
  }

  approveHoldOverride(freightId: string, by: string, byKey: string | undefined, now: number = Date.now()): HeldPay {
    const f = this.requireFreight(freightId);
    const pending = f.heldPay?.pendingOverride;
    if (!this.holdOpen(f) || !pending) throw refused('INVALID_STATE', said('refuse.dispatch.nothingOnThatLoadWaits2'));
    const same = (byKey && pending.byKey ? byKey === pending.byKey : false) || by.trim().toLowerCase() === pending.by.trim().toLowerCase();
    if (same) throw refused('FORBIDDEN', said('refuse.dispatch.aDifferentMemberOfStaff'));
    const reading = readProtocol(f, { kind: f.claim!.kind });
    delete f.heldPay.pendingOverride;
    this.decideHold(f, { step: reading.step, outcome: pending.outcome, by: pending.by, at: new Date(now).toISOString(), overridden: true, reason: pending.reason, secondBy: by });
    return f.heldPay!;
  }

  /** The driver answers the report once, while the pay is held: words and their own photos, shown beside it. */
  answerHeldProblem(freightId: string, driverDid: string, input: { words: string; photoRefs?: string[] }, now: number = Date.now()): HeldPay {
    const f = this.requireFreight(freightId);
    if (f.claimedBy !== driverDid) throw refused('FORBIDDEN', said('refuse.dispatch.onlyTheDriverWhoCarried'));
    if (!this.holdOpen(f) || !this.problemInHold(f)) throw refused('INVALID_STATE', said('refuse.dispatch.nothingOnThatLoadWaits3'));
    if (f.heldPay.answer) throw refused('INVALID_STATE', said('refuse.dispatch.youAnsweredAlreadyOnceIs'));
    const words = (input.words ?? '').trim();
    if (words.length < 3) throw refused('FIELD_REQUIRED', said('refuse.dispatch.sayWhatYouKnowOf'), { field: 'words' });
    const photoRefs = [...new Set(input.photoRefs ?? [])].slice(0, 5);
    for (const ref of photoRefs) this.media.requireHeld(ref, driverDid, { type: 'freight', id: f.freightId });
    for (const ref of photoRefs) this.media.adopt(ref, driverDid, { type: 'freight', id: f.freightId }, 'dispute');
    f.heldPay.answer = { words: words.slice(0, 1000), photoRefs, at: new Date(now).toISOString(), by: driverDid };
    this.freights.set(f.freightId, f);
    return f.heldPay;
  }

  /** The loads this driver carried whose pay is held for a reported problem. */
  heldProblemsFor(driverDid: string): Array<{ freightId: string; code: string; description: string; heldUntil: string; problem: { kind: string; description: string; at: string }; answered: boolean }> {
    return [...this.freights.values()]
      .filter((f) => f.claimedBy === driverDid && this.holdOpen(f) && this.problemInHold(f))
      .map((f) => ({ freightId: f.freightId, code: f.code, description: f.description, heldUntil: f.heldPay!.until, problem: { kind: f.claim!.kind, description: f.claim!.description, at: f.claim!.raisedAt }, answered: Boolean(f.heldPay!.answer) }));
  }

  /** What the person who paid sees of the hold: until when, whether they can still report, and what was decided. */
  holdOf(freightId: string, now: number = Date.now()): { heldUntil?: string; canReport?: boolean; reported?: boolean; holdWords?: string } {
    const f = this.freights.get(freightId);
    if (!f?.heldPay) return {};
    const d = f.heldPay.decision;
    return {
      ...(!f.heldPay.releasedAt && !d ? { heldUntil: f.heldPay.until } : {}),
      ...(this.holdOpen(f) && !f.claim && Date.parse(f.heldPay.until) > now ? { canReport: true } : {}),
      ...(f.claim && this.problemInHold(f) ? { reported: true } : {}),
      ...(d ? { holdWords: d.overridden ? `Two members of staff went against the record: ${d.reason}` : STEP_WORDS[d.step] } : {}),
    };
  }

  /** Whether this person paid for this load first (a load they posted, a load to their own door). */
  isPrepaidPayer(f: Freight, did: string): boolean {
    return Boolean(did) && this.prepaid?.payerOf?.(f) === did;
  }

  private decideHold(f: Freight, decision: HoldDecision): void {
    // Who paid, read before the money moves: a payment given back no longer says it owns the load.
    const payer = this.prepaid?.payerOf?.(f);
    if (decision.outcome === 'release') this.payTheRoad(f);
    else if (f.billed) this.prepaid?.refundCarriage?.(f, { gross: f.billed.gross, tax: f.billed.tax, provision: f.billed.provision }, STEP_WORDS[decision.step]);
    f.heldPay!.decision = decision;
    this.freights.set(f.freightId, f);
    const stepSaid = said(`dispatchService.step.${decision.step}`);
    const words = decision.overridden
      ? said('dispatchService.decided.overridden', { reason: decision.reason })
      : decision.automatic
        ? said('dispatchService.decided.automatic', { step: stepSaid })
        : stepSaid;
    const outcome = decision.outcome === 'release' ? said('dispatchService.decided.release') : said('dispatchService.decided.refund');
    // Both sides told the same words, with the page that explains the protocol to everybody (H6).
    for (const did of new Set([payer, f.claimedBy].filter((x): x is string => Boolean(x)))) {
      void this.notifications?.notify(did, { kind: 'pay_decided', ...noticeOf(said('dispatchService.decided.title', { code: f.code, outcome }), words), link: HOLD_HELP_PATH, tag: `hold:${f.freightId}:decided`, data: { freightId: f.freightId } }).catch(() => undefined);
    }
  }

  /** The driver, in their own app: held, a problem reported, released. */
  private tellHold(did: string, title: Said, body: Said, freightId: string): void {
    const words = noticeOf(title, body);
    void this.notifications?.notify(did, { kind: 'pay_hold', ...words, link: '/', tag: `hold:${freightId}:${words.title}`, data: { freightId } }).catch(() => undefined);
  }

  /** A load withdrawn, its checks done: what was billed given back, open proposals and offers closed, everyone told. */
  private withdraw(f: Freight, by: { did: string; role: 'shipper' | 'operator' }, why: string, now: number): Freight {
    const at = new Date(now).toISOString();
    const refunded = this.giveBackBill(f, 'freight cancelled by the sender');
    for (const p of this.proposals.values()) {
      if (p.freightId === f.freightId && p.status === 'open') {
        p.status = 'superseded'; // nobody judged these numbers — the load went away
        p.decidedAt = at;
        this.proposals.set(p.proposalId, p);
      }
    }
    for (const o of this.offers.values()) if (o.ref === f.freightId && o.status === 'pending') o.status = 'expired';
    const driverDid = f.claimedBy;
    f.status = 'cancelled';
    f.cancelledAt = at;
    f.cancellation = { by: by.did, role: by.role, reason: why.slice(0, 500), at, ...(refunded != null ? { refunded } : {}) };
    this.freights.set(f.freightId, f);
    // 2026-12-24 — it goes nowhere, so what was attached to it (its packing list, its seals' photographs) starts its 90 days now.
    this.media.anchorFreightTerminal(f.freightId, new Date(now));
    void this.events.publish(GlosEvent.Pudo.FreightCancelled, { freightId: f.freightId, code: f.code, driverDid, shipperDid: f.shipperDid, reason: why, by: by.role, destLabel: f.destLabel }, { source: 'pudo' }).catch(() => undefined);
    return f;
  }

  /**
   * S33b — log a temperature reading for a cold-chain freight IN TRANSIT. Only the claiming driver may log it;
   * a reading outside the cargo's safe band marks the freight breached (STICKY — the chain, once broken, stays
   * flagged even if it recovers) and emits an event for the operator watchtower. A freight whose cargo is not
   * temperature-controlled has no band, so logging is refused (there is nothing to monitor).
   *
   * Round 24 — READ WHEN IT WAS READ: a reading kept on the phone with no signal is dated by the phone (within limits,
   * never before the taking over nor before the reading before it), and when it reached us is kept beside it — so a
   * breach heard of late says when the load was too warm, and that we learned it later.
   */
  recordTemp(freightId: string, celsius: number, driverDid?: string, observedAt?: string): Freight {
    const f = this.requireFreight(freightId);
    if (driverDid && f.claimedBy !== driverDid) throw refused('FORBIDDEN', said('refuse.dispatch.thisFreightWasClaimedBy'));
    if (f.status !== 'in_transit') throw refused('INVALID_STATE', said('refuse.dispatch.freightIsExpectedInTransit', { status: codeSaid('freight', f.status) }));
    const band = bandOf(f);
    if (!band) throw refused('NOT_TEMPERATURE_CONTROLLED', said('refuse.dispatch.thisFreightIsNotTemperature'));
    if (!Number.isFinite(celsius)) throw refused('INVALID_INPUT', said('refuse.dispatch.aNumericTemperatureReadingIs'));
    const c = Math.round(celsius * 10) / 10;
    const breach = isTempBreach(c, band);
    const read = handedAt(observedAt, Date.now(), [f.pickedUpAt, ...(f.tempReadings ?? []).map((r) => r.at)]);
    f.tempReadings = [...(f.tempReadings ?? []), { celsius: c, at: read.at, by: driverDid, breach, ...(read.receivedAt ? { receivedAt: read.receivedAt } : {}) }];
    if (breach && !f.tempBreached) {
      f.tempBreached = true; // sticky
      // Round 25 — told to whoever can act on it: the shipper, and the office of the fleet carrying it (see the listeners).
      const reading = { celsius: c, at: read.at, band, ...(read.receivedAt ? { receivedAt: read.receivedAt } : {}) };
      void this.events
        .publish(GlosEvent.Pudo.FreightTempBreach, { freightId: f.freightId, code: f.code, celsius: c, band, driverDid, readAt: read.at, ...(read.receivedAt ? { receivedAt: read.receivedAt } : {}), reading, posterDid: this.senderDidOf(f), carrierDid: this.carrierOf(f) }, { source: 'pudo' })
        .catch(() => undefined);
    }
    this.freights.set(f.freightId, f);
    return f;
  }

  /**
   * ROUND 14 — THE DRIVER SAYS WHERE THE LOAD IS: at a border post, cleared it, at a hub (load-passage.service.ts judges
   * it). Its shipper's system and its fleet's are told; its shipper reads it on its Loads screen and anybody holding its
   * tracking link on the page. A tap sent twice is answered as it was and tells nobody again.
   */
  recordPassage(
    freightId: string,
    driverDid: string,
    input: { kind: PassageKind; post?: string; hub?: string; location?: GeoPoint; observedAt?: string; seals?: { asTheyWere?: boolean; replaced?: Array<{ sealId: string; newNumber: string; photoRef: string; officer?: string }> } },
    now: number = Date.now(),
  ): PassageRecorded {
    if (!this.passages) throw refused('INVALID_STATE', said('refuse.dispatch.bordersAndHubsAreNot'));
    const f = this.requireFreight(freightId);
    // Round 15 — clearing a border with seals on, the driver says what became of them; asked after every check of the
    // step and before it is kept, and kept only once the step is.
    let atPost: ReturnType<LoadSealService['checkAtPost']>;
    const { passage, replayed } = this.passages.record(f, driverDid, input, now, () => {
      if (input.kind !== 'cleared_border' || !this.seals) return undefined;
      atPost = this.seals.checkAtPost(f, driverDid, input.seals);
      return atPost?.says;
    });
    if (!replayed) atPost?.keep(passage.at, passage.post);
    // 2026-11-10 — a step at a border or a hub: a new copy of the manifest, with where the load has been.
    if (!replayed) this.manifests?.freeze(f.freightId, passageWords(passage), now);
    const view = passageView(passage);
    if (!replayed) {
      void this.events.publish(GlosEvent.Pudo.FreightPassed, { freightId: f.freightId, code: f.code, driverDid, posterDid: this.senderDidOf(f), passage: view }, { source: 'pudo' }).catch(() => undefined);
    }
    const crossing = this.passages.crossingOf(f, now, this.laneDriveFor(f, now));
    return { passage: view, ...(crossing ? { crossing } : {}), replayed };
  }

  /**
   * ROUND 15 — A SEAL FOUND BROKEN ON THE ROAD, reported by the driver carrying the load (load-seal.service.ts judges it).
   * Its shipper is told at once — in its bell and its own system — and so is the fleet's system; a copy of the note is
   * frozen with it, the record any claim on the goods is reported from.
   */
  reportBrokenSeal(freightId: string, driverDid: string, sealId: string, input: { cause: SealBreakCause; note?: string; photoRefs: string[]; paperRef?: string; location?: GeoPoint; observedAt?: string }, now: number = Date.now()): LoadSealView {
    if (!this.seals) throw refused('INVALID_STATE', said('refuse.dispatch.sealsAreNotRecordedIn'));
    const f = this.requireFreight(freightId);
    const seals = this.seals;
    // 2026-12-10 — ONE ACT, ONE WRITE: the seal written broken and the exception under the tamper protocol (the load held,
    // operations told) — both kept, or neither; the shipper and its system told only once it is kept.
    const broken = allOrNothing(() => {
      const mark = seals.reportBroken(f, driverDid, sealId, input, now);
      // Round 35 — an exception under the tamper protocol: the load held until operations releases it, operations told now.
      this.tamper?.sealBroken(f, driverDid, mark, now);
      return mark;
    });
    const view = seals.views(f.freightId).find((s) => s.sealId === broken.sealId)!;
    void this.events
      .publish(GlosEvent.Pudo.FreightSealBroken, { freightId: f.freightId, code: f.code, driverDid, posterDid: this.senderDidOf(f), seal: view }, { source: 'pudo' })
      .catch(() => undefined);
    return view;
  }

  /* ------------------------------------------------------------- the tamper hold -- */

  private tamper?: TamperHooks;

  /**
   * Round 35 — THE TAMPER PROTOCOL (tamper.service.ts) registers itself here: a broken seal is an exception too, made
   * inside the report; delivery asks whether the seals were reported not as the note says; the note says each exception.
   * Registered rather than injected: it reads the load.
   */
  registerTamper(hooks: TamperHooks): void {
    this.tamper = hooks;
  }

  private detentions?: DetentionHooks;

  /** A load held by the police or customs (load-detention.service.ts) registers itself here: it reads the load. */
  registerDetentions(hooks: DetentionHooks): void {
    this.detentions = hooks;
  }

  /** The trail: a step of custody anchored in the chain as it is kept — what changed hands, when, from whom, to whom. */
  private anchorCustody(f: Freight, step: 'picked_up' | 'delivered'): void {
    const txId = this.ledger?.anchor(custodyAnchorOf(f, step)).txId;
    if (txId) f.custodyAnchors = [...(f.custodyAnchors ?? []).filter((a) => a.step !== step), { step, txId }];
  }

  /** Held by an authority now, as its driver said: only on the road. */
  heldByAuthority(f: Freight): HeldByAuthority | undefined {
    return f.status === 'in_transit' ? this.detentions?.current(f.freightId) : undefined;
  }

  /** Held under the tamper protocol: kept on the load, so pickup and delivery refuse by reading the load itself. */
  holdFreight(freightId: string, hold: UnitHold): Freight {
    const f = this.requireFreight(freightId);
    f.held = hold;
    this.freights.set(f.freightId, f);
    return f;
  }

  /** Released by operations: the load may change hands again. The exception stays on its record. */
  unholdFreight(freightId: string): Freight {
    const f = this.requireFreight(freightId);
    delete f.held;
    this.freights.set(f.freightId, f);
    return f;
  }

  /** Box 18: each exception on the load, and its release. */
  tamperOnNote(freightId: string): string[] {
    return this.tamper?.noteLines(freightId) ?? [];
  }

  /** A held load changes hands with nobody: not taken over, not handed to the receiver, until operations releases it. */
  private refuseIfHeld(f: Freight): void {
    if (!f.held) return;
    throw refused('UNIT_HELD', said('refuse.dispatch.loadIsHeld', { finding: findingSaid(f.held.finding), where: whereSaid(f.held.where), date: dayShown(f.held.since.slice(0, 10), f.held.since.slice(0, 10)), time: f.held.since.slice(11, 16) }), { exceptionId: f.held.exceptionId });
  }

  /** The seals of a load as its shipper and the note's other readers see them. */
  sealsOf(f: Freight): LoadSealView[] {
    return this.seals?.views(f.freightId) ?? [];
  }

  /**
   * ROUND 16 — WHERE A DRIVER HAS REASON TO STAND: its loads' next stops, where it picked up or delivered in the last two
   * hours (a truck is still at the customer's gate after the goods are off), a hub its driver said a load is at — and
   * whether a load it carries is waiting at a border post its driver said it is at, which has no place on the map, or is
   * held by an authority, as its driver said.
   */
  reasonsToStand(driverDid: string, now: number = Date.now()): { places: GeoPoint[]; atBorder: boolean; held: boolean } {
    const next = this.activeCargo(new Set([driverDid])).items.map((i) => i.nextStop?.location).filter((p): p is GeoPoint => Boolean(p));
    const since = now - 2 * 3_600_000;
    const mine = this.freightsOfClaimer.of(driverDid).filter((f) => f.claimedBy === driverDid);
    const recent = mine.flatMap((f) => [...(f.pickedUpAt && Date.parse(f.pickedUpAt) >= since ? [f.pickupLocation] : []), ...(f.deliveredAt && Date.parse(f.deliveredAt) >= since && f.destLocation ? [f.destLocation] : [])]);
    const onRoad = mine.filter((f) => f.status === 'in_transit');
    const atBorder = Boolean(this.passages) && onRoad.some((f) => Boolean(this.passages!.forDriver(f, now).atPost));
    const hubs = this.passages
      ? onRoad.flatMap((f) => {
          const steps = this.passages!.of(f.freightId);
          const last = steps[steps.length - 1];
          return last?.kind === 'at_hub' && last.location ? [last.location] : [];
        })
      : [];
    // Held by an authority, as its driver said: it stands where it is held, and its fleet has been told why.
    const held = onRoad.some((f) => Boolean(this.heldByAuthority(f)));
    return { places: [...next, ...recent, ...hubs], atBorder, held };
  }

  /** The seals' photographs: the note's copies carry them. */
  sealPhotosOf(freightId: string): string[] {
    return this.seals?.photosOf(freightId) ?? [];
  }

  /** The seals as the consignment note says them, and what box 18 must observe of them. */
  sealsOnNote(freightId: string, numbers = true): { lines: string[]; observations: string[] } {
    return { lines: this.seals?.noteLines(freightId, numbers) ?? [], observations: this.seals?.noteObservations(freightId) ?? [] };
  }

  /** What its driver said on the road, and — crossing a border — where it has got to: for the shipper, its system, the page. */
  passageFacts(f: Freight, now: number = Date.now()): { passages?: LoadPassageView[]; crossing?: LoadCrossing; arrival?: LoadArrival } {
    if (!this.passages) return {};
    const passages = this.passages.views(f.freightId);
    // Where it has got to is said while it is on the road. Delivered, its steps tell how it went — a driver who never said
    // "cleared" must not leave a delivered load reading as still at the border.
    // Held by an authority, as its driver said: when it arrives cannot be promised until it is let go — said nowhere.
    const held = Boolean(this.heldByAuthority(f));
    const onRoad = f.status === 'in_transit' ? this.passages.crossingOf(f, now, this.laneDriveFor(f, now)) : undefined;
    const crossing = onRoad && held ? { ...onRoad, expectedAt: undefined } : onRoad;
    // Round 26 — in one country, when it is expected (never for a crossing: arrivalOf): unless its carrier's own plan has
    // the hour (planHourOf), which is the carrier's word and is said instead — one load is never promised at two times.
    const arrival = f.status === 'in_transit' && !held && !planHourOf(f) ? this.passages.arrivalOf(f, this.laneDriveFor(f, now)) : undefined;
    // 2026-12-18 — its driver on a break: expected later by what is left of it (shift-breaks.ts). Only the time moves; no reader is told why.
    const left = f.claimedBy ? this.fleet.breakLeftMs?.(f.claimedBy, now) ?? 0 : 0;
    const later = <T extends { expectedAt?: string }>(x: T | undefined): T | undefined => (x?.expectedAt && left > 0 ? { ...x, expectedAt: new Date(Date.parse(x.expectedAt) + left).toISOString() } : x);
    const crossingSaid = later(crossing);
    const arrivalSaid = later(arrival);
    return { ...(passages.length ? { passages } : {}), ...(crossingSaid ? { crossing: crossingSaid } : {}), ...(arrivalSaid ? { arrival: arrivalSaid } : {}) };
  }

  /**
   * Round 21 — the pace a load's lane is promised at (lane-times.ts): its finished trips', once five were measured in
   * ninety days, else the standard for its kind of vehicle. Read fresh: a load delivered a minute ago counts at once.
   */
  laneDriveFor(f: Freight, now: number = Date.now()): LaneDrive {
    const tripsOf = (loads: Iterable<Freight>): LaneTrip[] => {
      const found: LaneTrip[] = [];
      for (const g of loads) {
        if (g.status !== 'delivered' || !g.deliveredAt || !g.destLocation) continue;
        const kmh = tripKmh(g, this.passages?.waitedMinOf(g.freightId) ?? 0, this.router.roadKm(g.pickupLocation, g.destLocation));
        if (kmh !== undefined) found.push({ group: groupOf(g), ...lanesOf(g), kmh, deliveredAt: g.deliveredAt });
      }
      return found;
    };
    // 2026-11-29 — ninety days reach past the sixty a finished load stays in memory: the archived trips are worked out
    // once and kept until more are archived.
    const trips: LaneTrip[] = [...this.freights.archivedFold('lane-trips', (old) => tripsOf(old)), ...tripsOf(this.freights.values())];
    return laneDrive(f, trips, VEHICLE_SPEED_KMH[groupOf(f) === 'truck' ? 'truck' : 'bus'], now);
  }

  listFreight(filter: { status?: Freight['status'] } = {}): Freight[] {
    return [...this.freights.values()].filter((f) => !filter.status || f.status === filter.status);
  }

  // --- driver jobs + earnings register (R5): the driver's OWN freight hauls, owner-scoped by the caller ---

  driverJobsPage(driverDid: string, q: DriverJobsQuery): Page<DriverJobRow> {
    const filtered = filterDriverJobs(this.freightsOfClaimer.all(driverDid), driverDid, q);
    const { items, total } = paginate(filtered, q.limit, q.offset);
    return { items: items.map(driverJobRowOf), total };
  }

  /** Running totals (earned / paid / unpaid / delivered / count) for the CURRENT filtered view. */
  driverJobsSummary(driverDid: string, q: DriverJobsQuery): DriverJobsSummary {
    return driverJobsSummaryOf(filterDriverJobs(this.freightsOfClaimer.all(driverDid), driverDid, q));
  }

  driverJobsCsv(driverDid: string, q: DriverJobsQuery): string {
    return driverJobsToCsv(filterDriverJobs(this.freightsOfClaimer.all(driverDid), driverDid, q));
  }

  /* --- FP1: the fleet's register over every haul taken for it --- */

  /**
   * WHOSE JOB THIS WAS: the carrier of record, fixed at the claim. A load claimed before that was recorded is
   * read from the driver's fleet as it stands, which is what every reader did before — and still right for
   * them, because no driver could move fleets until the carrier was recorded.
   */
  /**
   * WHO SENT IT, as somebody who can be told: the account that posted it, or — for a store's order turned into freight,
   * whose shipper is the store's RECORD — the store's own account. Never the record id: a notice addressed to it is filed
   * where no bell reads, and a store was told of none of its loads' troubles (found 2026-10-27).
   */
  /** 2026-11-27 — the currency a claim on a load is paid in: the float it is paid from (VendorService.payClaim), where known. */
  private claimCurrencyOf(f: Pick<Freight, 'shipperDid'>): string | undefined {
    try {
      return f.shipperDid ? this.vendors.currencyOf(this.vendors.get(f.shipperDid)) : undefined;
    } catch {
      return undefined;
    }
  }

  senderDidOf(f: Pick<Freight, 'postedByDid' | 'shipperDid'>): string | undefined {
    return f.postedByDid ?? (f.shipperDid && this.vendors.has(f.shipperDid) ? this.vendors.get(f.shipperDid).did : f.shipperDid);
  }

  carrierOf(f: Freight): string | undefined {
    if (f.carrierDid) return f.carrierDid;
    return f.claimedBy ? this.carrierDidOf(f.claimedBy) : undefined;
  }

  /** A fleet's register is the hauls taken FOR it — by whoever was driving for it then, whoever they drive for now. */
  private takenFor(fleetDid: string): (f: Freight) => boolean {
    return (f) => this.carrierOf(f) === fleetDid;
  }

  /** Whose a hand-back was — kept on it since the carrier was recorded, read from the driver before that. */
  private handBackCarrierOf = (h: HandBack): string | undefined => h.carrierDid ?? this.carrierDidOf(h.driverDid);

  /** CL4 — a carrier's mobilisation record: the loads taken for it (optionally by one driver), and given back by it. */
  mobilisationFor(carrierDid: string, driverDid?: string): Mobilisation {
    return mobilisationForCarrier(this.carriedFor(carrierDid), carrierDid, (f) => this.carrierOf(f), this.handBackCarrierOf, driverDid);
  }

  /** Every driver who has taken or given back a load FOR this carrier — current drivers and those who have moved on. */
  driversWhoCarriedFor(carrierDid: string): string[] {
    const dids = new Set<string>();
    for (const f of this.carriedFor(carrierDid)) {
      if (f.claimedBy && this.carrierOf(f) === carrierDid) dids.add(f.claimedBy);
      for (const h of f.handBacks ?? []) if (this.handBackCarrierOf(h) === carrierDid) dids.add(h.driverDid);
    }
    return [...dids];
  }

  /** The loads given back for this carrier, newest first. */
  handBacksFor(carrierDid: string): Array<{ code: string; driverDid: string; reason: string; at: string }> {
    return this.carriedFor(carrierDid)
      .flatMap((f) => (f.handBacks ?? []).filter((h) => this.handBackCarrierOf(h) === carrierDid).map((h) => ({ code: f.code, driverDid: h.driverDid, reason: h.reason, at: h.at })))
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  fleetJobsPage(fleetDid: string, nameOf: (did: string) => string, q: FleetJobsQuery): Page<FleetJobRow> {
    const filtered = filterFleetJobs(this.carriedFor(fleetDid), this.takenFor(fleetDid), q);
    const { items, total } = paginate(filtered, q.limit, q.offset);
    return { items: items.map((f) => fleetJobRowOf(f, nameOf)), total };
  }

  fleetEarningsSummary(fleetDid: string, nameOf: (did: string) => string, q: FleetJobsQuery): FleetEarningsSummary {
    return fleetEarningsSummaryOf(filterFleetJobs(this.carriedFor(fleetDid), this.takenFor(fleetDid), q), nameOf);
  }

  fleetJobsCsv(fleetDid: string, nameOf: (did: string) => string, q: FleetJobsQuery): string {
    return fleetJobsToCsv(filterFleetJobs(this.carriedFor(fleetDid), this.takenFor(fleetDid), q), nameOf);
  }

  /** All cargo currently claimed or moving (optionally scoped to one fleet's drivers) for the dashboard. */
  /**
   * Cargo on the fleet's vehicles, and each one's NEXT STOP: where it is to be collected while it is only claimed,
   * where it is going once it is aboard. A place the network knows — a shop, a hub, a pinned pickup — and never a
   * road: nothing here knows which road a driver takes. Absent where the place has no position on record.
   */
  activeCargo(driverDids?: Set<string>): { items: Array<{ kind: 'tote' | 'freight'; ref: string; weightKg: number; destLabel: string; status: string; driverDid: string; parcels?: number; nextStop?: NextStop }>; count: number; totalKg: number } {
    const mine = (did: string) => !driverDids || driverDids.has(did);
    // Claimed off the board OR handed over a counter — both are cargo on somebody's vehicle, and only the
    // first used to count. A manager watching a driver ride around with three bags saw an empty fleet.
    const totes = this.totes
      .list()
      .map((t) => ({ t, holder: t.claimedBy ?? t.carriedBy }))
      .filter(({ t, holder }) => holder && mine(holder) && (t.status === 'claimed' || t.status === 'in_transit'))
      .map(({ t, holder }) => {
        const place = t.status === 'claimed' ? this.pickupPlace(t.locationId) : this.destinationPlace(t);
        const nextStop = place && (place.loc.lat !== 0 || place.loc.lng !== 0) ? { what: t.status === 'claimed' ? ('pickup' as const) : ('drop' as const), label: place.label, location: place.loc } : undefined;
        return { kind: 'tote' as const, ref: t.code, weightKg: t.weightKg, destLabel: t.destinationLabel || 'destination', status: t.status, driverDid: holder!, parcels: t.parcels.length, ...(nextStop ? { nextStop } : {}) };
      });
    const freight = [...this.freights.values()]
      .filter((f) => f.claimedBy && mine(f.claimedBy) && (f.status === 'claimed' || f.status === 'in_transit'))
      .map((f) => {
        const nextStop: NextStop | undefined =
          f.status === 'claimed' ? { what: 'pickup', label: f.pickupLabel, location: f.pickupLocation } : f.destLocation ? { what: 'drop', label: f.destLabel, location: f.destLocation } : undefined;
        return { kind: 'freight' as const, ref: f.code, weightKg: f.weightKg, destLabel: f.destLabel, status: f.status, driverDid: f.claimedBy!, ...(nextStop ? { nextStop } : {}) };
      });
    const items = [...totes, ...freight];
    return { items, count: items.length, totalKg: Math.round(items.reduce((s, i) => s + i.weightKg, 0) * 100) / 100 };
  }

  // --- internals ---

  private availableLoads(now: number = Date.now()): Claimable[] {
    // 2026-11-02 — never a bag held for room at the hub it goes to: it is offered to nobody until it goes on by itself.
    const totes = this.totes
      .list({ status: 'available' })
      .filter((t) => !t.waitsForRoom)
      // 2026-11-11 — never a bag standing at a hub that is down: nobody is there to hand it over.
      .filter((t) => !this.atHubDown(t.locationId))
      // 2026-12-16 — nor one standing at a shop that is closed now, by "Close for now" or a closure it planned (E6): nobody is
      // there to hand it over. Offered again the moment it opens, by the same sweeps.
      .filter((t) => !this.atShopClosed(t.locationId, now))
      .map((t) => this.wrapTote(t.code))
      .filter((c): c is Claimable => c != null);
    // 'available' loads, PLUS a scheduled load the shipper lets drivers reserve ahead of its date (early claim).
    // FB0c — but never a load posted for NEGOTIATION. Everything downstream of here is a push: an offer card, a
    // lock-screen nudge, one decision and a Claim button. A load whose price is not settled cannot answer that
    // button, so pushing it would be an interruption that dead-ends. It is not hidden — it is on the freight
    // list and on the board, where the action is "send them your price" and the negotiation can actually happen.
    const freight = [...this.freights.values()]
      .filter((f) => f.status === 'available' || (f.status === 'scheduled' && f.allowEarlyClaim))
      .filter((f) => commitModeOf(f) === 'instant')
      .map((f) => this.wrapFreight(f));
    return [...totes, ...freight];
  }

  /** 2026-11-06 — a bag going to a shop that is closed, in its driver's claims (ShopChoiceService registers it: above this). */
  private shopChoiceView?: (code: string, holder?: string) => Pick<Claimable, 'destShop' | 'shopChoice'> | undefined;

  registerShopChoiceView(fn: (code: string, holder?: string) => Pick<Claimable, 'destShop' | 'shopChoice'> | undefined): void {
    this.shopChoiceView = fn;
  }

  /** 2026-11-11 — a hub that is down, where a bag stands — unless it opened its door for drivers to collect its bags. */
  private atHubDown(locationId: string): boolean {
    const hub = this.mdps.find(locationId);
    return Boolean(hub && this.mdps.isDown(hub) && !hub.down?.collectable);
  }

  /** 2026-12-16 — a shop closed at that moment, whichever way (AgentService.closedNow, the one answer): nobody hands a bag over there. */
  private atShopClosed(locationId: string | undefined, at: number): boolean {
    return Boolean(locationId && this.agents.closedNow(locationId, at));
  }

  private wrapTote(code: string, holder?: string): Claimable | null {
    const t = this.totes.byCodeMaybe(code);
    if (!t) return null;
    // Round 37 — how it was closed, to the driver holding it only: claimsFor names them, and lists only what they hold.
    const closure = holder ? this.bagClosures?.current(t) : undefined;
    // A bag has always known where it is going by NAME and never as a place. That gap is why "is this on my
    // way?" could be asked of a freight and not of a bag, why a driver could navigate to the pickup but not
    // through to the drop, and why the haul had to resolve the destination separately to price it. Resolved
    // through the one function that knows what a destination can be — a node, or the hub serving a zone.
    const dest = this.destinationPlace(t);
    // A loaded (in-transit) tote sits on the bus — fall back to an "on board" label so it still shows
    // among the driver's loads. Available/claimed totes resolve to their PUDO/MDP pickup point.
    const place = this.pickupPlace(t.locationId) ?? { loc: { lat: 0, lng: 0 }, label: 'on board' };
    const fragile = false; // totes are not individually flagged fragile here; parcel rules apply at load
    // S31: surface the capabilities the bag's cargo needs (perishable → cold chain, hazardous → hazmat) so a
    // vehicle that lacks one is never offered the tote — the offer would only dead-end at loadBag otherwise.
    return {
      kind: 'tote',
      ref: t.code,
      code: t.code,
      // 2026-12-04 — its GS1 returnable-asset code, kept from when it was first given: the Driver app tells the bag's own
      // barcode from another company's with the same serial (the second review of 12-04).
      ...(t.grai ? { grai: t.grai } : {}),
      ...(t.held ? { held: t.held } : {}),
      // 2026-12-03 — no check of the seal's number goes to the phone any more: a short number could be tried against it until
      // it fit. The server reads it, and three wrong in a row hold the bag (BagClosureService, SEAL_WRONG_TO_HOLD).
      ...(closure ? { bagSeal: { closedWith: closure.kind, taken: closure.taken?.by.did === holder } } : {}),
      pickupLocation: place.loc,
      pickupLabel: place.label,
      ...this.hubStop('pickupHub', t.locationId),
      destLabel: t.destinationLabel || 'destination',
      // 2026-11-11 — sent to another hub because the one it went to is down: said on the card, with the extra leg paid.
      ...(t.throughTo ? { throughTo: t.throughToName ?? t.throughTo } : {}),
      ...(t.redirects?.length && (t.status === 'claimed' || t.status === 'in_transit') ? { redirected: { fromName: t.redirects[t.redirects.length - 1].fromName, toName: t.redirects[t.redirects.length - 1].toName, paidExtra: Boolean(t.redirects[t.redirects.length - 1].paidExtra), ...(t.redirects[t.redirects.length - 1].extraKm ? { extraKm: t.redirects[t.redirects.length - 1].extraKm } : {}) } } : {}),
      // The hub chosen for a zone's bag when it was offered (2026-11-02), else its address.
      ...this.hubStop('destHub', t.toHubId ?? t.destinationNodeId),
      // Absent when the destination cannot be placed — never a guess, because a coordinate is about to be
      // used for distances and directions.
      destLocation: dest?.loc,
      weightKg: t.weightKg,
      // What the bag's pay is made of, and what tells a whole slot's worth from a fifth of one.
      parcels: t.parcels.length,
      fillPct: this.totes.fillPct(t),
      fragile,
      bulk: false,
      status: t.status,
      requiredCapabilities: this.mdps.toteRequiredCapabilities(t),
      ...(this.shopChoiceView?.(t.code, holder) ?? {}),
    };
  }

  /**
   * S34 — resolve a vehicle's pricing profile, filling class defaults for any missing field. A vehicle
   * persisted BEFORE S34a rehydrates with baseFee/minMultiplier/maxMultiplier undefined: PersistentMap.load()
   * does no migration, and vehicle.service.register() only defaults them for a NEWLY created vehicle. Reading
   * them raw would drive NaN into the price and, from there, into a vendor's durable balance and the ledger.
   * Every pricing read goes through here, so a legacy vehicle prices at its class default — mirroring the
   * write-time defaults in register(). (pricing.ts also sanitises non-finite inputs as a last-line backstop.)
   */
  private pricingProfile(vehicle: Vehicle): { baseFee: number; ratePerKm: number; min: number; max: number } {
    const spec = VEHICLE_SPEC[vehicle.vehicleClass];
    const baseFee = Number.isFinite(vehicle.baseFee) ? vehicle.baseFee : (spec?.defaultBaseFee ?? 1);
    const ratePerKm = Number.isFinite(vehicle.pricePerKm) ? vehicle.pricePerKm : DEFAULT_PRICE_PER_KM;
    const min = clampMultiplier(Number.isFinite(vehicle.minMultiplier) ? vehicle.minMultiplier : DEFAULT_MIN_MULTIPLIER);
    const max = Math.max(min, clampMultiplier(Number.isFinite(vehicle.maxMultiplier) ? vehicle.maxMultiplier : DEFAULT_MAX_MULTIPLIER));
    return { baseFee, ratePerKm, min, max };
  }

  /** Was this load posted by a customer's business (its own form, or a road leg of its import)? */
  postedByBusiness(f: Freight): boolean {
    return this.entities.byDid(f.postedByDid)?.kind === 'business';
  }

  /**
   * Round 38 — WHY A SEAL IS REQUIRED ON THIS LOAD, if it is (the user: "Each country decides"): the company of the country
   * the goods are taken over in requires one on loads that cross a border, or on container legs. Said with that company, so
   * the shipper and the driver read whose rule it is. Undefined where no rule asks for one.
   */
  sealRequiredBy(f: Freight): { why: 'crossBorder' | 'container' | 'secured'; company: string } | undefined {
    // Secured air cargo is sealed whatever any company's rule says: its security is kept by the seal (2026-10-29).
    if (f.securedBy) return { why: 'secured', company: f.securedBy };
    const entity = f.pickupCountry ? this.entities.forJurisdiction(f.pickupCountry) : undefined;
    if (!entity) return undefined;
    const rules = this.entities.sealRulesFor(entity.entityId);
    if (rules.crossBorder && crossesBorder(f)) return { why: 'crossBorder', company: entity.name };
    if (rules.containers && f.containerNo) return { why: 'container', company: entity.name };
    return undefined;
  }

  /**
   * Round 39 — THE DESKS A DRIVER HELD AT A CHECKPOINT RINGS (the user: "One per country"): the company of the country the
   * load was taken over in, and of the country it goes to when that is another — a load held at a border is in one or the
   * other. Each company's own number, from its own card; a country whose company has written none has none here.
   */
  desksFor(f: Freight): DeskNumber[] {
    const countries = [...new Set([f.pickupCountry, f.destCountry].filter((c): c is string => Boolean(c)).map((c) => c.toUpperCase()))];
    const out: DeskNumber[] = [];
    for (const country of countries) {
      const company = this.entities.forJurisdiction(country);
      const phone = company ? this.contacts?.deskOf(company.entityId) : undefined;
      if (company && phone) out.push({ country, company: company.name, phone });
    }
    return out;
  }

  /** Why this load may not be taken over unsealed: a seal is required on it and none is on. Asked before anything is written. */
  /**
   * Round 40 — WHAT CARRIES THE LOAD AT PICKUP: the vehicle on the driver's shift, which is the one being loaded; or, with no
   * shift to read, the body frozen when the load was claimed.
   */
  private bodyAtPickup(f: Freight, driverDid?: string): CarryingBody | undefined {
    if (driverDid) {
      try {
        const session = this.fleet.sessionFor(driverDid);
        if (session.active) return { vehicleClass: session.vehicle.vehicleClass, truckSubtype: session.vehicle.truckSubtype };
      } catch {
        /* no shift to read */
      }
    }
    return f.carriedBy;
  }

  sealRefusal(f: Freight): string | undefined {
    const s = this.sealRefusalSaid(f);
    return s ? sayEnglish(s) : undefined;
  }

  /** 2026-11-29 — the same, as a phrase. */
  sealRefusalSaid(f: Freight): Said | undefined {
    const required = this.sealRequiredBy(f);
    if (!required || (this.seals?.on(f.freightId).length ?? 0) > 0) return undefined;
    return said('refuse.load.sealRequired', { company: required.company, what: said(required.why === 'crossBorder' ? 'refuse.load.sealWhatCrossBorder' : required.why === 'secured' ? 'refuse.load.sealWhatSecured' : 'refuse.load.sealWhatContainer') });
  }

  private wrapFreight(f: Freight): Claimable {
    // S32: freight now carries its cargo model, so it matches vehicles on capability AND equipment like a tote.
    // S32b: status lets the driver app drive the claimed → picked-up → delivered flow in-app.
    // Said on the load before the driver reaches the gate, and refused at it (pickupFreight): the same rule both times.
    const invoiceMissing = f.status === 'claimed' && Boolean(this.invoices?.pickupRefusal(f, this.postedByBusiness(f)));
    // Round 38 — an invoice written here, this driver's to show at the border: across one, from pickup on.
    const invoiceToShow = Boolean(this.invoices?.current(f.freightId)) && carrierReadsInvoice(f, f.claimedBy);
    // Round 38 — a seal its country requires and none written: not to be taken over yet, and the driver told why.
    const sealMissing = f.status === 'claimed' ? this.sealRefusal(f) : undefined;
    // Round 14 — on the road: what the driver needs to say a border or a hub.
    const passage = f.status === 'in_transit' && this.passages ? this.passages.forDriver(f) : undefined;
    // Round 15 — the seals to find on the door: what each is, never its number.
    const sealsToFind = (f.status === 'claimed' || f.status === 'in_transit') && this.seals?.of(f.freightId).length ? this.seals.toFind(f.freightId) : undefined;
    const heldByAuthority = this.heldByAuthority(f);
    // 2026-12-23 — while it is this driver's: whether its sender can be written to, and that it should have arrived.
    const senderDid = f.status === 'claimed' || f.status === 'in_transit' ? this.senderDidOf(f) : undefined;
    const canMessage = Boolean(senderDid && senderDid !== f.claimedBy && chatWithCarrierOpen(f, Date.now()));
    // Round 39 — while it is this driver's on the way: who to ring if it is held. Carried on the card, so it is on the phone without signal.
    const desks = f.status === 'claimed' || f.status === 'in_transit' ? this.desksFor(f) : [];
    // Round 40 — before pickup: whether its container or closed body is to be inspected at seven points, and which.
    const askedFor = f.status === 'claimed' ? inspectionAsked(f, f.carriedBy) : undefined;
    const inspectionAsk = askedFor ? { kind: askedFor, points: [...INSPECTION_POINTS] } : undefined;
    // 2026-11-10 — between Kenya and Ethiopia: what the border manifest still lacks before pickup, and its page from then on.
    const borderManifest = this.manifests?.pairOf(f) && (f.status === 'claimed' || f.status === 'in_transit') ? this.manifestCard(f) : undefined;
    // 2026-12-22 — who it is for, once it is this driver's: with several small packages aboard, which goes to whom.
    const forName = f.status === 'claimed' || f.status === 'in_transit' ? namedReceiverOf(f) : undefined;
    // 2026-12-24 — …its labels to scan, known on the phone without signal; and the packing list its sender attached.
    const labels = f.status === 'claimed' || f.status === 'in_transit' ? labelCodesOf(f, this.shipperCodes?.codesFor(f.freightId)?.codes) : undefined;
    const own = f.status === 'claimed' || f.status === 'in_transit' ? ownPackingListOf(f) : undefined;
    // 2026-12-25 — the door it goes to: when goods are received there and whether it is open now. On the board too, before anybody takes it.
    const destDoor = f.status === 'delivered' || f.status === 'cancelled' ? undefined : this.doorAtStop(f, Date.now());
    return { ...(destDoor ? { destDoor } : {}), ...(canMessage ? { canMessage } : {}), ...this.lateSaid(f, Date.now()), ...(forName ? { forName } : {}), ...(f.labelled ? { labelled: true } : {}), ...(markingOf(f) ? { marking: markingOf(f) } : {}), ...(f.packageLines ? packingView(f, f.status === 'claimed' || f.status === 'in_transit') : {}), ...(f.countedAtPickup !== undefined && !f.airTerminal ? { countedAtPickup: f.countedAtPickup } : {}), ...(labels ? { labels } : {}), ...(own ? { ownPackingList: own } : {}), ...(invoiceMissing ? { invoiceMissing: true } : {}), ...(invoiceToShow ? { invoiceToShow: true } : {}), ...(borderManifest ? { borderManifest } : {}), ...(sealMissing ? { sealMissing } : {}), ...(inspectionAsk ? { inspection: inspectionAsk } : {}), ...(desks.length ? { desks } : {}), ...(heldByAuthority ? { heldByAuthority } : {}), ...(passage ? { passage } : {}), ...(sealsToFind ? { seals: sealsToFind } : {}), ...(f.held ? { held: f.held } : {}), ...(f.status === 'in_transit' && this.tamper?.reportedAt(f.freightId, 'delivery') ? { doorReported: true } : {}), ...(f.settlement === 'between_parties' ? { paidByShipper: true } : {}), ...this.shipperUnpaidOf(f, Date.now()), ...(f.paidDirect ? { paidDirect: f.paidDirect } : {}), kind: 'freight', ref: f.freightId, code: f.code, pickupLocation: f.pickupLocation, pickupLabel: f.pickupLabel, destLabel: f.destLabel, destLocation: f.destLocation, weightKg: f.weightKg, ...(f.packages ? { packages: f.packages } : {}), ...(f.packaging ? { packaging: f.packaging } : {}), fragile: f.fragile, bulk: f.bulk, status: f.status, scheduledPickupAt: f.scheduledPickupAt, requiredCapabilities: f.requiredCapabilities, requiredEquipment: f.requiredEquipment, lockedPrice: driverPayOf(f), ...(f.lockedPrice == null ? {} : { currency: lockedCurrencyOf(f) }), ...(f.driverPay ? {} : { priceBreakdown: f.priceBreakdown }), maxSpend: f.maxSpend, cargoClass: f.cargoClass, natureCode: f.natureCode, loadChecklist: loadSafetyItems({ bulk: f.bulk, fragile: f.fragile, requiredCapabilities: f.requiredCapabilities, ...(f.liveAnimals ? { animalKind: f.liveAnimals.kind } : {}) }), unloadChecklist: unloadSafetyItems(), tempBand: bandOf(f) ?? undefined, lastTempC: f.tempReadings?.length ? f.tempReadings[f.tempReadings.length - 1].celsius : undefined, tempBreached: f.tempBreached, pickupCountry: f.pickupCountry, destCountry: f.destCountry, bonded: f.bonded, bondCountry: f.bondCountry, ...(f.assignedBy ? { assignedBy: { ...(f.assignedBy.name ? { name: f.assignedBy.name } : {}), at: f.assignedBy.at } } : {}), ...(instructionsViewOf(f) ? { instructions: instructionsViewOf(f) } : {}), ...(workViewOf(f.work, f.dimensionsCm) ? { work: workViewOf(f.work, f.dimensionsCm) } : {}), ...(f.refusal && !f.refusal.decision ? { refusedUntil: f.refusal.decideBy } : {}), ...(f.refusal?.part && !f.refusal.decision ? { refusedPart: f.refusal.part.packages } : {}), ...(f.returnOf ? { returnOf: f.returnOf } : {}), ...(f.bringsBack ? { collectAtHub: { parcelId: f.bringsBack.parcelId, hubName: f.bringsBack.hubName, handed: Boolean(f.bringsBack.handedAt) } } : f.deliversParcel ? { collectAtHub: { parcelId: f.deliversParcel.parcelId, hubName: f.deliversParcel.shopName, handed: Boolean(f.deliversParcel.handedAt) } } : {}), ...(f.airTerminal ? { airTerminal: { side: f.airTerminal.side, awb: f.airTerminal.awb, airline: f.airTerminal.airline, handler: f.airTerminal.handler, pieces: f.airTerminal.pieces } } : {}), ...(f.truckFlight ? { truckFlight: truckFlightWords(f.truckFlight) } : {}), ...(f.fiscalCodes?.length ? { fiscalCodes: fiscalCardOf(f.fiscalCodes, Date.now()), fiscalCompliance: fiscalComplianceOf(f.fiscalCodes) } : {}), ...(f.status === 'claimed' && fiscalWordPending(f) ? { fiscalWordAwaited: true } : {}), ...(f.volumeM3 ? { volumeM3: f.volumeM3 } : {}), ...(f.deliveryCode && !f.posterConfirmedAt ? { deliveryCodeNeeded: true, ...(f.codeEmailedAt && f.receiverName ? { checkName: f.receiverName } : {}) } : {}) };
  }

  /**
   * 2026-11-10 — THE VEHICLE AND DRIVER A MANIFEST NAMES: the vehicle the goods were taken over on, else the one the driver is on
   * shift with; the driver's passport as their fleet office recorded it, with the name printed on it.
   */
  manifestCarrier(f: Freight, driverDid: string | undefined = f.carriage?.driverDid ?? f.claimedBy): ManifestCarrier | undefined {
    if (!driverDid) return undefined;
    let vehicle: Vehicle | undefined;
    try {
      vehicle = f.carriage?.vehicleId && this.vehicleBook ? this.vehicleBook.get(f.carriage.vehicleId) : this.fleet.vehicleForDriver(driverDid);
    } catch {
      vehicle = undefined;
    }
    let crew: ManifestCarrier['crew'];
    try {
      const d = this.drivers.get(driverDid);
      crew = { name: d.passport?.name ?? d.displayName, ...(d.licence?.number && d.licence.number !== 'n/a' ? { licenceNumber: d.licence.number } : {}), ...(d.passport ? { passport: { number: d.passport.number, country: d.passport.country, expiresAt: d.passport.expiresAt } } : {}) };
    } catch {
      crew = undefined;
    }
    const docs = vehicle?.documents;
    return {
      ...(vehicle
        ? {
            vehicle: {
              plate: vehicle.plate,
              vehicleClass: vehicle.vehicleClass,
              ...(docs?.registrationCountry ? { registrationCountry: docs.registrationCountry } : {}),
              ...(docs?.trailerPlate ? { trailerPlate: docs.trailerPlate } : {}),
              ...(docs?.yellowCardNumber ? { yellowCard: { number: docs.yellowCardNumber, ...(docs.yellowCardExpiresAt ? { expiresAt: docs.yellowCardExpiresAt } : {}) } } : {}),
              ...(docs?.customsLicenceKind && docs.customsLicenceNumber ? { customsLicence: { kind: docs.customsLicenceKind, number: docs.customsLicenceNumber, ...(docs.customsLicenceExpiresAt ? { expiresAt: docs.customsLicenceExpiresAt } : {}) } } : {}),
            },
          }
        : {}),
      ...(crew ? { crew } : {}),
    };
  }

  /** What a load's manifest reads from its records: its carrier, its seals with their numbers, and where it has been. */
  private manifestFacts(f: Freight): ManifestFacts {
    const events: Array<{ at: string; words: string }> = [];
    if (f.pickedUpAt) events.push({ at: f.pickedUpAt, words: `Taken over at ${f.pickupLabel}` });
    for (const p of this.passages?.of(f.freightId) ?? []) events.push({ at: p.at, words: passageWords(p) });
    if (f.deliveredAt) events.push({ at: f.deliveredAt, words: `Delivered at ${f.destLabel}` });
    events.sort((a, b) => a.at.localeCompare(b.at));
    return { carrier: this.manifestCarrier(f), seals: f.pickedUpAt ? this.sealsOnNote(f.freightId, true).lines : [], events };
  }

  /** The driver's card: before pickup what is missing (theirs and the sender's), from pickup on the page to show. */
  private manifestCard(f: Freight): { missing: Array<{ key: string; who: 'shipper' | 'carrier'; words: string }>; toShow: boolean } {
    if (f.status === 'in_transit') return { missing: [], toShow: true };
    const gaps = this.manifests!.gaps(f, this.manifestCarrier(f)).filter((g) => g.blocking);
    return { missing: gaps.map(({ key, who, words }) => ({ key, who, words })), toShow: false };
  }

  /**
   * 2026-11-23 — THE ROAD ROUTE A BAG CROSSES (step 3c, P3-1 "dedicated route drivers"): a bag standing in one EU country and
   * going to a hub or shop in another goes only on the road route between them, carried only by that route's fleet. Undefined for
   * a bag staying in one country; 'none' where no road route between the two is on, so nobody carries it.
   */
  private roadRouteOfBag(code: string): RoadRouteRef | 'none' | undefined {
    const t = this.totes.byCodeMaybe(code);
    // 2026-12-09 — a bag claimed keeps the road route as it stood at the claim, and so the fleet that claimed it: staff switching
    // the route off or giving it to another fleet leave the claim to be loaded and carried as taken (F2 — committed work goes on).
    if (t?.status === 'claimed' && t.roadClaimedOn) return t.roadClaimedOn;
    if (!t?.locationId || !t.destinationNodeId) return undefined;
    const from = this.nodeCountry(t.locationId);
    const to = this.nodeCountry(t.destinationNodeId);
    if (!from || !to || !unionBetween(from, to)) return undefined;
    const roads = this.roadRoutes();
    if (!roads) return undefined;
    try {
      // 2026-12-07 — a bag already booked, asked as carriage: the route's fleet runs it even while SeeBuyGet staff have stopped
      // that fleet, so a bag its driver claimed before the stop is still theirs (W5). New work is refused by takesNew, not here.
      return roads.roadCarriedBy(from, to);
    } catch {
      return 'none';
    }
  }

  /** 2026-12-09 — the road route a bag crosses, as it stands at its claim, for the claim to keep (F2). Nothing for a bag crossing none. */
  private roadKeptFor(code: string): RoadRouteRef | undefined {
    const road = this.roadRouteOfBag(code);
    return road && road !== 'none' ? road : undefined;
  }

  /**
   * For the "a load is near you" bell (2026-11-23, step 3c): whether this driver may carry this bag across a road route (always,
   * for a bag that crosses none), and the route's arrival country where it crosses one.
   */
  roadBagFor(driverDid: string, code: string): { may: boolean; to?: string } {
    const road = this.roadRouteOfBag(code);
    return { may: !this.roadRefusal(driverDid, { kind: 'tote', ref: code }), ...(road && road !== 'none' ? { to: road.to } : {}) };
  }

  private roadRoutesFound?: Pick<BorderRouteService, 'roadCarriedBy'>;

  /** The road routes, found once they are there; nothing in a setting that has none (a test listing its own services). */
  private roadRoutes(): Pick<BorderRouteService, 'roadCarriedBy'> | undefined {
    if (!this.roadRoutesFound) {
      try {
        this.roadRoutesFound = this.moduleRef?.get<Pick<BorderRouteService, 'roadCarriedBy'>>(ROAD_ROUTES, { strict: false }) ?? undefined;
      } catch {
        return undefined;
      }
    }
    return this.roadRoutesFound;
  }

  /** The country of a hub or a shop by its id; nothing for one we do not know. */
  private nodeCountry(id: string): string | undefined {
    const hub = this.mdps.find(id);
    if (hub) return this.mdps.countryOf(hub);
    const shop = this.agents.find(id);
    return shop ? this.agents.countryOf(shop) : undefined;
  }

  /** 2026-11-24 — a bag as the master manifest reads it: where it was taken from and goes, their countries, its parcels and kilos. */
  bagFacts(code: string): { fromLabel?: string; from?: string; toLabel?: string; to?: string; parcels: number; weightKg: number } | undefined {
    const t = this.totes.byCodeMaybe(code);
    if (!t) return undefined;
    // Aboard a vehicle its locationId names only the vehicle: where it left from is the shop or hub it was loaded at.
    const at = t.locationId?.startsWith('bus:') ? (t.loadedFrom ?? t.haul?.fromId) : t.locationId;
    const from = at ? this.nodeCountry(at) : undefined;
    const to = t.destinationNodeId ? this.nodeCountry(t.destinationNodeId) : undefined;
    return {
      ...(at ? { fromLabel: this.pickupPlace(at)?.label ?? at } : {}),
      ...(from ? { from } : {}),
      ...(t.destinationLabel ? { toLabel: t.destinationLabel } : {}),
      ...(to ? { to } : {}),
      parcels: t.parcels?.length ?? 0,
      weightKg: t.weightKg ?? 0,
    };
  }

  /** The fleet a driver drives for, or nothing for one who drives for none (or is unknown). */
  private fleetOfDriver(driverDid: string): string | undefined {
    try {
      return this.drivers.get(driverDid).managerDid;
    } catch {
      return undefined;
    }
  }

  /** Why this driver may not carry this bag across a road route, in words; nothing where they may, or where it crosses none. */
  private roadRefusal(driverDid: string, load: Pick<Claimable, 'kind' | 'ref'>): string | undefined {
    const s = this.roadRefusalSaid(driverDid, load);
    return s ? sayEnglish(s) : undefined;
  }

  /** 2026-11-27 — the same, as a phrase, for a notice the driver reads in their own language; a country by its own name. */
  private roadRefusalSaid(driverDid: string, load: Pick<Claimable, 'kind' | 'ref'>): Said | undefined {
    if (load.kind !== 'tote') return undefined;
    const road = this.roadRouteOfBag(load.ref);
    if (!road) return undefined;
    if (road === 'none') return said('dispatch.roadRefusal.none');
    const fleet = this.fleetOfDriver(driverDid);
    if (fleet !== road.fleetDid) return said('dispatch.roadRefusal.otherFleet', { from: countryName(road.from, road.from), to: countryName(road.to, road.to), fleet: road.fleetName });
    return undefined;
  }

  /**
   * 2026-11-23 — THE ROUTE'S LOAD, AS ITS DRIVER SEES IT (step 3c; the owner's P3-1: "dedicated route drivers gather a consolidated
   * full load and take it to the central distribution hub"): every bag waiting, anywhere in the sending country, for a road route
   * this driver's fleet runs — where each stands and what it weighs — and how full the vehicle would be with them all. Not limited
   * to what is near: the route's drivers go and fetch it, and decide themselves when it is full enough to go.
   */
  roadLoad(driverDid: string): { routes: Array<{ from: string; to: string; hubName: string; bags: Array<{ code: string; at: string; atId: string; location: { lat: number; lng: number }; parcels: number; weightKg: number; fillPct: number }>; weightKg: number }>; vehicle?: { bagPlaces: number; freeBagPlaces: number; freeKg: number } } {
    // 2026-12-07 — a driver kept off the road is shown no route's load to fetch: every bag of it would be refused them.
    const fleet = this.fleet.takesNew(driverDid) ? this.fleetOfDriver(driverDid) : undefined;
    const routes = new Map<string, { from: string; to: string; hubName: string; bags: Array<{ code: string; at: string; atId: string; location: { lat: number; lng: number }; parcels: number; weightKg: number; fillPct: number }>; weightKg: number }>();
    if (fleet) {
      for (const t of this.totes.list({ status: 'available' })) {
        if (t.waitsForRoom || this.atHubDown(t.locationId) || this.atShopClosed(t.locationId, Date.now())) continue;
        const road = this.roadRouteOfBag(t.code);
        if (!road || road === 'none' || road.fleetDid !== fleet) continue;
        const key = `${road.from}>${road.to}`;
        const entry = routes.get(key) ?? { from: road.from, to: road.to, hubName: road.hubName, bags: [], weightKg: 0 };
        const place = this.pickupPlace(t.locationId);
        const weightKg = Math.round((t.weightKg ?? 0) * 10) / 10;
        entry.bags.push({ code: t.code, at: place?.label ?? t.locationId ?? '', atId: t.locationId ?? '', location: place?.loc ?? { lat: 0, lng: 0 }, parcels: t.parcels?.length ?? 0, weightKg, fillPct: this.totes.fillPct(t) });
        entry.weightKg = Math.round((entry.weightKg + weightKg) * 10) / 10;
        routes.set(key, entry);
      }
    }
    const vehicle = this.fleet.vehicleForDriver(driverDid);
    return {
      routes: [...routes.values()].map((r) => ({ ...r, bags: r.bags.sort((a, b) => a.at.localeCompare(b.at)) })),
      ...(vehicle ? { vehicle: { bagPlaces: this.toteCapacityOf(vehicle), freeBagPlaces: this.remainingTotes(driverDid), freeKg: Math.round(this.remainingCapacity(driverDid) * 10) / 10 } } : {}),
    };
  }

  /**
   * 2026-11-23 — TAKING THE ROUTE'S LOAD (step 3c): the bags this driver chose from the route's load, claimed one by one through the
   * same claim every bag goes through — its kilos, its bag place, its route — as far as the vehicle holds; what did not fit, or was
   * taken meanwhile, is said beside each.
   */
  takeRoadLoad(driverDid: string, codes: string[], now: number = Date.now(), say: SayWhy = inEnglish): { taken: string[]; refused: Array<{ code: string; why: string }> } {
    // 2026-12-07 — kept off the road: refused whole, in their words, before any bag is offered to them.
    this.fleet.assertTakesNew(driverDid, 'driver', now);
    if (!this.fleet.vehicleForDriver(driverDid)) throw refused('NOT_COUPLED', said('refuse.dispatch.coupleToAVehicleBefore2'));
    const mine = new Map(this.roadLoad(driverDid).routes.flatMap((r) => r.bags.map((b) => [b.code, b] as const)));
    const taken: string[] = [];
    const notTaken: Array<{ code: string; why: string }> = [];
    // 2026-12-08 — why each bag was not taken, said in the driver's language (`say`, from the controller): a claim's own refusal
    // by its phrase; an internal fault never as its message.
    const notWaiting = said('refuse.dispatch.notWaitingForYourRoute');
    for (const code of [...new Set(codes.map((c) => String(c).trim().toUpperCase()))]) {
      if (!mine.has(code)) {
        notTaken.push({ code, why: say(notWaiting) });
        continue;
      }
      const load = this.wrapTote(code);
      if (!load) {
        notTaken.push({ code, why: say(notWaiting) });
        continue;
      }
      try {
        const offer = this.makeOffer(driverDid, load, { detour: 0, minutesAway: 0, ratePerKm: this.pricingProfile(this.fleet.vehicleForDriver(driverDid)!).ratePerKm, now });
        this.claim(offer.offerId, now);
        taken.push(code);
      } catch (e) {
        notTaken.push({ code, why: say(whyOf(e, said('refuse.dispatch.bagCouldNotBeTaken'))) });
      }
    }
    return { taken, refused: notTaken };
  }

  /** CA6 — why the law does not let this vehicle carry this load (cabotage, a crossing's weight limit). Empty = it may. */
  private borderRefusals(vehicle: Vehicle, driverDid: string, load: Claimable): BorderRefusal[] {
    if (!this.borders || load.kind !== 'freight') return [];
    // 2026-11-22 — under the EU count (BG-4) the rule reads this vehicle's own loads: taken over in it, or claimed by its driver
    // and not yet taken over. Read only when the rule asks, never for the whole board's every offer.
    const tripOf = (f: Freight) => ({ pickupCountry: f.pickupCountry, destCountry: f.destCountry, status: f.status, startedAt: f.claimedAt ?? f.pickedUpAt, deliveredAt: f.deliveredAt });
    // 2026-11-29 — with the vehicle's archived loads, as a kept summary: the rule decides how far back it counts, not the archive.
    const vehicleLoads = () => [
      ...this.freightsOfCarriage.archivedFold('trips', vehicle.vehicleId, (old) => old.map((f) => ({ ref: f.freightId, ...tripOf(f) }))).filter((x) => x.ref !== load.ref).map(({ ref: _ref, ...trip }) => trip),
      ...[...this.freights.values()]
        .filter((f) => f.freightId !== load.ref && (f.carriage?.vehicleId === vehicle.vehicleId || (f.status === 'claimed' && f.claimedBy === driverDid)))
        .map(tripOf),
    ];
    return this.borders.refusalsFor(load, this.drivers.homeCountryOf(driverDid, vehicle.managerDid), vehicleLoads);
  }

  /**
   * COVER THE SENDER ASKED FOR (the user, 2026-10-28: "a specific matching of bookings that explicitly want to work with
   * carriers that have an insurance cover"): whoever answers for the driver — the fleet, or the driver riding for
   * themselves — must hold insurance SeeBuyGet checked off the policy it sent, still running. Undefined = it may, or no
   * cover was asked. Asked wherever a load is offered or taken, as the bond is.
   */
  private coverRefusal(driverDid: string, f: Freight | undefined, now = Date.now()): string | undefined {
    const s = this.coverRefusalSaid(driverDid, f, now);
    return s ? sayEnglish(s) : undefined;
  }

  /** 2026-11-29 — the same, as a phrase. */
  private coverRefusalSaid(driverDid: string, f: Freight | undefined, now = Date.now()): Said | undefined {
    if (!f?.coverRequired) return undefined;
    const carrier = this.carrierDidOf(driverDid);
    if (carrier !== driverDid && this.managers?.coverOf(carrier, now)) return undefined;
    // Riding for themselves, the driver is the carrier: their own cover, proven, opens it (2026-10-28).
    if (carrier === driverDid && this.drivers.coverOf(driverDid, now)) return undefined;
    return carrier === driverDid ? said('refuse.load.coverNoneYours') : said('refuse.load.coverNoneFleet');
  }

  /**
   * SECURED AIR CARGO (2026-10-29, the user: carried with safeguards): in a closed vehicle that locks and takes a seal —
   * never on a bike, a motorcycle or a tuk-tuk (open truck bodies the load itself rules out) — and taken only by a driver
   * whose ID was seen: vetted before a heavier vehicle rode, approved to ride alone, answered for by a fleet, or the photo
   * looked at by staff. Undefined = it may, or the load is not secured.
   */
  private securedRefusal(driverDid: string, f: Freight | undefined, vehicle?: Pick<Vehicle, 'vehicleClass'> | null): string | undefined {
    const s = this.securedRefusalSaid(driverDid, f, vehicle);
    return s ? sayEnglish(s) : undefined;
  }

  /** 2026-11-29 — the same, as a phrase. */
  private securedRefusalSaid(driverDid: string, f: Freight | undefined, vehicle?: Pick<Vehicle, 'vehicleClass'> | null): Said | undefined {
    if (!f?.securedBy) return undefined;
    if (vehicle && UNLOCKED_CLASSES.includes(vehicle.vehicleClass)) return said('refuse.load.securedClosedVehicle');
    if (!idUnseen(this.drivers.get(driverDid))) return undefined;
    return said('refuse.load.securedIdSeen');
  }

  private coverRefusalFor(driverDid: string, load: Claimable, now = Date.now()): string | undefined {
    return load.kind === 'freight' ? this.coverRefusal(driverDid, this.freights.get(load.ref), now) : undefined;
  }

  private securedRefusalFor(driverDid: string, load: Claimable, vehicle?: Vehicle | null): string | undefined {
    if (load.kind !== 'freight') return undefined;
    const f = this.freights.get(load.ref);
    // Secured air cargo, and live animals (2026-10-30): each only on a vehicle that suits it.
    return this.securedRefusal(driverDid, f, vehicle) ?? animalVehicleRefusal(f?.liveAnimals, vehicle) ?? palletVehicleRefusal(f?.airPallets, vehicle);
  }

  private railRefusalFor(load: Claimable): string | undefined {
    // The rail's gate, and the airport's (2026-10-29): both keep a load from the offers until the goods may be collected.
    if (load.kind !== 'freight') return undefined;
    const f = this.freights.get(load.ref);
    return railRefusal(f) ?? releaseRefusal(f);
  }

  /**
   * WHERE ROAD MEETS RAIL (2026-10-29): the import sets the gate on its road leg while the box is on its way by rail, and
   * lifts it when the railway's arrival notice is recorded or the importer says to collect anyway. Only an untaken load
   * gets a gate: one already taken is the import's to warn about, never pulled from under its driver.
   */
  /**
   * WHERE ROAD MEETS AIR (2026-10-29): the import sets the gate on its road leg while the cargo is not released at the
   * airport, and lifts it when the last release is recorded or the importer says to go anyway. As the rail's: only an
   * untaken load gets a gate closed on it.
   */
  setReleaseGate(freightId: string, gate: FreightReleaseGate | undefined): boolean {
    const f = this.freights.get(freightId);
    if (!f) return false;
    const closes = gate && gate.missing.length && !gate.collectAnyway;
    if (closes && (f.claimedBy || !['scheduled', 'available'].includes(f.status))) return false;
    if (gate) f.waitsForRelease = gate;
    else delete f.waitsForRelease;
    this.freights.set(freightId, f);
    return true;
  }

  setRailGate(freightId: string, gate: FreightRailGate | undefined): boolean {
    const f = this.freights.get(freightId);
    if (!f) return false;
    // Opening a gate is always allowed; closing one never reaches a load that is already taken.
    const closes = gate && !gate.arrivedAt && !gate.collectAnyway;
    if (closes && (f.claimedBy || !['scheduled', 'available'].includes(f.status))) return false;
    if (gate) f.waitsForRail = gate;
    else delete f.waitsForRail;
    this.freights.set(freightId, f);
    return true;
  }

  /**
   * BL1 — WHO IS THE CARRIER? The fleet where there is one, the driver themselves where there is not.
   *
   * The same line the handle rule draws and the same line `settlingEntityIdOf` draws when deciding who
   * gets paid: the network contracts with the fleet, or with the owner-driver. A transit licence is held
   * by whoever contracts to carry, so it is asked of the same party.
   */
  private carrierDidOf(driverDid: string): string {
    try {
      return this.drivers.get(driverDid).managerDid ?? driverDid;
    } catch {
      return driverDid;
    }
  }

  /**
   * BL1 — why this carrier may not move uncleared goods. Undefined = they may, or it is not bonded.
   *
   * Shaped as a BorderRefusal on purpose: it belongs to the same family as cabotage and a crossing's
   * weight limit — something the LAW forbids, asked again at every take point, and said in a sentence
   * rather than as a code somebody has to interpret. The user's line was "not closing an eye and wait
   * for trouble", and the trouble here is a truck turning up at a bonded gate without a licence.
   */
  private bondRefusal(driverDid: string, load: Claimable): BorderRefusal | undefined {
    if (load.kind !== 'freight') return undefined;
    /*
     * READ OFF THE RECORD, NEVER OFF THE WRAPPER. `Claimable` is built field by field by `wrapFreight`,
     * and the first version of this asked it for `bonded` — a field that copy did not carry, so the gate
     * was dead and every test still passed. The freight itself cannot forget to copy something to itself.
     */
    const freight = this.freights.get(load.ref);
    if (!freight) return undefined;
    const carrier = this.carrierDidOf(driverDid);
    return transitRefusal(freight, (country) => this.transit?.permits(carrier, country) ?? false);
  }

  /** CA6 — asked again at every point a load is taken, because coupling (and so the vehicle's country) can change. */
  private requireBorderAllows(vehicle: Vehicle, driverDid: string, kind: ClaimableKind, ref: string): void {
    if (kind !== 'freight') return;
    const load = this.wrapFreight(this.requireFreight(ref));
    // BL1 first: it is the more specific refusal, and hearing "you need a transit authority" is more use
    // than hearing about cabotage on a leg that never leaves the country.
    // Said as a phrase where it came as one; a refusal copied on its way here (its phrase is not enumerable) keeps its English.
    const bond = this.bondRefusal(driverDid, load);
    if (bond) throw bond.said ? refused('FORBIDDEN', bond.said) : new GlosError('FORBIDDEN', bond.message);
    const refusal = this.borderRefusals(vehicle, driverDid, load)[0];
    if (refusal) throw refusal.said ? refused('FORBIDDEN', refusal.said) : new GlosError('FORBIDDEN', refusal.message);
  }

  /** CA6 — for a load that crosses a border: where it may cross, when, what to carry, and the limits. */
  private borderAdviceFor(load: Claimable): BorderAdvice | undefined {
    if (!this.borders || load.kind !== 'freight' || !load.pickupCountry || !load.destCountry || load.pickupCountry === load.destCountry) return undefined;
    return this.borders.adviceFor(load.pickupCountry, load.destCountry);
  }

  private vehicleCanCarry(vehicle: Vehicle, load: Claimable, remainingKg: number, remainingTotes = Number.POSITIVE_INFINITY): boolean {
    if (load.weightKg > remainingKg) return false;
    if (load.weightKg > vehicle.capacityKg) return false;
    // 2026-11-01 — a load bigger than the load space the fleet declared: not offered. Unknown space is not a refusal.
    if (volumeRefusal(load.volumeM3, vehicle)) return false;
    // A bag needs a bag space, not just kilos — otherwise the offer list keeps offering bags to a full boot.
    if (load.kind === 'tote' && remainingTotes < this.bagPlacesFor(load.ref)) return false;
    if (load.fragile && !vehicle.allowsFragile) return false;
    if (load.bulk && !vehicle.carriesBulk) return false;
    // S31: the vehicle must satisfy EVERY capability the load's cargo requires (perishable → cold chain,
    // hazardous → hazmat — a load needing both needs both).
    if ((load.requiredCapabilities ?? []).some((cap) => !vehicle[cap])) return false;
    // S32: and it must carry AT LEAST ONE piece of qualifying load/unload equipment (requiredEquipment is an
    // any-of set — a P4 load can be handled by a hand-truck OR a pallet-jack OR a tail-lift OR a ramp).
    if (!DispatchService.hasEquipmentFor(vehicle, load.requiredEquipment)) return false;
    return true;
  }

  /** Does the vehicle carry at least one piece of the equipment a load requires? An empty requirement (bulk /
   *  light cargo) is always satisfied. requiredEquipment is ANY-OF, so one qualifying piece is enough. */
  private static hasEquipmentFor(vehicle: Vehicle, required?: Equipment[]): boolean {
    if (!required || required.length === 0) return true;
    const have = vehicle.equipment ?? [];
    return required.some((eq) => have.includes(eq));
  }

  /**
   * 2026-11-03 — TWO COLD LOADS ON ONE TRUCK: why this load cannot go onto this driver's vehicle beside the cold loads
   * already on it, or undefined (heavy-cargo.ts, coldClash). Asked by every door that puts a load or a bag on a vehicle —
   * the offers, a claim, a price named and accepted, the office's assignment, the day's plan, a breakdown's handover, a
   * hub loading a bag by the driver's pass — and marked on the board in the same words.
   */
  coldRefusal(driverDid: string, kind: ClaimableKind, ref: string): string | undefined {
    const band = this.bandOfLoad(kind, ref);
    return band ? coldClash(this.coldAboard(driverDid, ref), band) : undefined;
  }

  /** 2026-11-27 — the same, as a phrase, for a notice the driver reads in their own language. */
  private coldRefusalSaid(driverDid: string, kind: ClaimableKind, ref: string): Said | undefined {
    const band = this.bandOfLoad(kind, ref);
    return band ? coldClashSaid(this.coldAboard(driverDid, ref), band) : undefined;
  }

  /** What a load is kept at: a freight its own range (or its cargo's 2–8 °C); a bag of chilled parcels 2–8 °C, a bag having no range of its own. */
  private bandOfLoad(kind: ClaimableKind, ref: string): TempBand | null {
    if (kind === 'tote') {
      const t = this.totes.byCodeMaybe(ref);
      return t && this.mdps.toteRequiredCapabilities(t).includes('coldChain') ? COLD_CHAIN_BAND : null;
    }
    const f = this.freights.get(ref);
    return f ? freightBand(f) : null;
  }

  /**
   * The ranges of the cold loads on this driver's vehicle — taken and not yet collected, riding, refused goods still kept,
   * and the bags held — leaving out `ref` itself. A load only OFFERED holds no place, as it holds no kilos.
   */
  private coldAboard(driverDid: string, ref?: string): TempBand[] {
    const out: TempBand[] = [];
    for (const f of this.freights.values()) {
      if (f.freightId === ref || f.claimedBy !== driverDid) continue;
      if (!(f.status === 'claimed' || f.status === 'in_transit' || (f.status === 'delivered' && Boolean(f.refusal?.part) && !f.refusal?.decision))) continue;
      const band = freightBand(f);
      if (band) out.push(band);
    }
    for (const t of this.bagsHeldBy(driverDid)) if (t.code !== ref && this.mdps.toteRequiredCapabilities(t).includes('coldChain')) out.push(COLD_CHAIN_BAND);
    return out;
  }

  /** Everything a claimable's cargo requires of a vehicle (tote via its parcels; freight from its record) —
   *  capabilities, equipment, AND the bulk/fragile flags. Used by claim() to re-check the driver's CURRENT
   *  vehicle (coupling is re-assignable), so it mirrors EVERY axis vehicleCanCarry filters on. */
  private loadRequirements(kind: ClaimableKind, ref: string): { capabilities: VehicleCapability[]; equipment: Equipment[]; bulk: boolean; fragile: boolean } {
    if (kind === 'tote') {
      const t = this.totes.byCodeMaybe(ref);
      return { capabilities: t ? this.mdps.toteRequiredCapabilities(t) : [], equipment: [], bulk: false, fragile: false };
    }
    const f = this.freights.get(ref);
    return { capabilities: f?.requiredCapabilities ?? [], equipment: f?.requiredEquipment ?? [], bulk: f?.bulk ?? false, fragile: f?.fragile ?? false };
  }

  /** Resolve a tote's locationId (an MDP id or an agent DID) → its coordinates + display label. */
  /**
   * Where a bag is standing, and what a driver should be told it is called.
   *
   * The one place that knows what a load's `locationId` can BE. It was a PUDO or a hub; a vendor's own dock
   * is the third kind, and adding it here is the whole of what "the network can collect from a warehouse"
   * required — everything downstream (the offer, the price, the notification) reads the pickup through this.
   * Public because the notification rules need the same answer, and two copies of this question would drift.
   */
  /** 2026-11-09 — the country of a hub or shop a bag waits at (a store's own place: none known — its day is the UTC one). */
  pickupCountry(locationId: string): string | undefined {
    const mdp = this.mdps.find(locationId);
    if (mdp) return this.mdps.countryOf(mdp);
    const a = this.agents.find(locationId);
    return a ? this.agents.countryOf(a) : undefined;
  }

  pickupPlace(locationId: string): { loc: { lat: number; lng: number }; label: string } | null {
    const mdp = this.mdps.find(locationId);
    if (mdp) return { loc: mdp.location, label: mdp.name };
    try {
      const a = this.agents.get(locationId);
      return { loc: a.location, label: a.shopName };
    } catch {
      /* not a PUDO — a vendor dock, or nowhere */
    }
    const vendor = this.vendors.byDid(locationId);
    if (vendor?.collection) return { loc: vendor.collection.location, label: vendor.collection.label };
    return null;
  }

  /**
   * Where a bag's DESTINATION is, on the ground.
   *
   * `destinationNodeId` is documented as "a PUDO did or an MDP id", and for a hub-sorted bag it is. But the
   * two bags that START a journey — a shop's and a vendor dock's — address themselves to a ZONE, which is a
   * name and not a place. So resolve a real node first, and fall back to the hub that SERVES that zone,
   * which is genuinely where such a bag is driven.
   *
   * Null when neither resolves. Nothing is invented — a zone centroid would be a number that looks like a
   * distance and is not one, and this figure is about to be paid to somebody.
   */
  /**
   * A HUB AT A BAG'S STOP — where it is taken, or where it goes (a hub by its id, or the hub serving the zone it names): is
   * it open now, and how does the driver reach somebody there. Nothing where the stop is no hub.
   */
  private hubStop(key: 'pickupHub' | 'destHub', id: string | undefined): Partial<Pick<Claimable, 'pickupHub' | 'destHub'>> {
    if (!id || !this.hubContacts) return {};
    const hub = this.mdps.find(id) ?? (key === 'destHub' && !this.pickupPlace(id) ? this.mdps.mdpForZone(id) : undefined);
    const stop = hub ? this.hubContacts.atStop(hub.mdpId) : undefined;
    return stop ? { [key]: stop } : {};
  }

  private destinationPlace(tote: { destinationNodeId?: string; toHubId?: string }): { loc: { lat: number; lng: number }; label: string } | null {
    // 2026-11-02 — a zone's bag goes to the hub chosen for it, with room, when it was offered: kept, so the offer, the pay
    // locked at claim and the driver's next stop all name that one hub, whatever the zone's hubs hold since.
    const chosen = tote.toHubId ? this.mdps.find(tote.toHubId) : undefined;
    if (chosen) return { loc: chosen.location, label: chosen.name };
    const id = tote.destinationNodeId;
    if (!id) return null;
    const node = this.pickupPlace(id); // a real node — an MDP, a shop, or a dock
    if (node) return node;
    const hub = this.mdps.mdpForZone(id); // …or the hub that serves the zone the bag names
    return hub ? { loc: hub.location, label: hub.name } : null;
  }

  /**
   * What the road on this bag is worth at a given per-km rate.
   *
   * ONE computation, used to SHOW the driver a number on the offer and to LOCK it at claim, because those
   * two must agree. A driver told one figure on a lock screen and paid another has been misled, and two
   * copies of this arithmetic is exactly how that happens.
   */
  private haulFor(code: string, ratePerKm: number): Omit<ToteHaul, 'lockedAt'> | null {
    const tote = this.totes.byCodeMaybe(code);
    if (!tote) return null;
    const from = this.pickupPlace(tote.locationId);
    const to = this.destinationPlace(tote);
    const resolved = Boolean(from && to);
    const haul = computeToteHaul({ ratePerKm, tripKm: resolved ? this.router.roadKm(from!.loc, to!.loc) : 0, units: this.chargedUnitsOf(tote) });
    return { ...haul, basis: resolved ? 'measured' : 'unresolved' };
  }

  /**
   * WHAT THE BAG'S PARCELS WERE CHARGED FOR THE ROAD, in medium-equivalents — what its driver is paid on. Each parcel by the
   * factor its price was quoted at: its measurement where it was measured, else its size. Found 2026-10-27, answering how
   * size reaches a price: the pay counted every parcel by its size TIER while a measured parcel's price followed its
   * measurement, so a 2 kg shoebox charged 0.4 of a medium paid its driver a whole one, out of the network's own pocket —
   * against computeToteHaul's own rule that the two sides are counted in one unit. Room in the bag is still counted by the
   * tier (Tote.unitsUsed). A bag whose parcels cannot all be read is paid on its fill, as before.
   */
  private chargedUnitsOf(tote: Tote): number {
    if (!this.parcels || !tote.parcels?.length) return tote.unitsUsed;
    let units = 0;
    for (const id of tote.parcels) {
      try {
        units += ParcelService.transportFactorOf(this.parcels.get(id));
      } catch {
        return tote.unitsUsed;
      }
    }
    return Math.round(units * 1000) / 1000;
  }

  /**
   * What this job pays the driver, all in — the number they are agreeing to when they tap Claim.
   *
   * Freight: the priced total. A bag: the handling fee for scanning it aboard PLUS the road. Before the road
   * existed, a bag's pay was a constant and every surface could hard-code it; now it varies with distance
   * and contents, so it has to be carried on the offer or the driver is consenting to a number nobody
   * showed them.
   */
  private expectedEarn(driverDid: string, load: Claimable, price: PriceBreakdown | undefined, ratePerKm: number): number | undefined {
    if (load.kind === 'freight') return price?.total;
    const haul = this.haulFor(load.ref, ratePerKm);
    // The handling fee is THIS driver's company's (the scan that pays it asks the same function).
    return haul ? Math.round((this.drivers.payTermsOf(driverDid).bagLoadPay + haul.road) * 100) / 100 : undefined;
  }

  /** What loading a bag pays this driver and in what money — for a surface that has to say a figure with no offer to read it off. */
  driverPayTerms(driverDid: string): { bagLoadPay: number; currency: string } {
    return this.drivers.payTermsOf(driverDid);
  }

  /**
   * Price the road for a claimed bag and stamp it. See `ToteHaul` for why it is locked here.
   *
   * The rate is the CARRYING VEHICLE'S OWN advertised per-km — the same fuel-pump model the quote used to
   * price the parcels inside it, so the two sides are struck at one rate rather than two.
   */
  private lockToteHaul(code: string, vehicle: Vehicle): void {
    const haul = this.haulFor(code, this.pricingProfile(vehicle).ratePerKm);
    // 2026-11-11 — with where it was claimed from: an extra leg (a hub down) is measured from the trip's start.
    if (haul) this.totes.lockHaul(code, { ...haul, lockedAt: new Date().toISOString(), fromId: this.totes.byCodeMaybe(code)?.locationId });
  }

  /**
   * The two figures a driver actually decides on: the extra minutes to COLLECT a load, and the extra
   * minutes that DELIVERING it then costs on top.
   *
   * Measured against the road they declared, so both are genuinely additional:
   *
   *   collect = (here→pickup) + (pickup→road end) − (here→road end)
   *   deliver = (pickup→drop) + (drop→road end) − (pickup→road end)
   *
   * The two sum to the whole diversion, and splitting them is what makes the offer honest. `detourKm` has
   * always treated a load as a single via-point, which silently priced the DESTINATION at zero: a pickup
   * next door whose drop is an hour the wrong way reported a two-kilometre detour. The first line above is
   * that same old figure; the second is the part that was missing.
   *
   * With no declared road (`to` absent — a rider working a patch, where there is no "on the way") there is
   * nothing for the time to be extra TO, so each leg reports its plain travel time. That is the honest
   * reading rather than a special case: with no plan, all of it is extra.
   *
   * At the vehicle's own speed, because a bike and a truck do not spend the same minutes on the same road.
   */
  private timeCost(
    vehicle: Vehicle,
    route: { from: GeoPoint; to?: GeoPoint },
    load: Claimable,
  ): { collectMin: number; deliverMin?: number } {
    // 2026-11-13 — towing, no faster than the country's limit with a trailer (trailer plan D4).
    const speed = Math.min(VEHICLE_SPEED_KMH[vehicle.vehicleClass === 'truck' ? 'truck' : 'bus'], vehicle.towing?.maxKmh ?? Number.POSITIVE_INFINITY);
    const eta = (a: GeoPoint, b: GeoPoint) => this.router.etaMinutes(a, b, speed);
    const drop = load.destLocation;
    const end = route.to;
    if (!end) {
      return { collectMin: eta(route.from, load.pickupLocation), deliverMin: drop ? eta(load.pickupLocation, drop) : undefined };
    }
    const collect = Math.max(0, eta(route.from, load.pickupLocation) + eta(load.pickupLocation, end) - eta(route.from, end));
    if (!drop) return { collectMin: collect };
    const deliver = Math.max(0, eta(load.pickupLocation, drop) + eta(drop, end) - eta(load.pickupLocation, end));
    return { collectMin: collect, deliverMin: deliver };
  }

  private minutes(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
    return this.router.etaMinutes(a, b, VEHICLE_SPEED_KMH.bus);
  }

  /** WHOSE OFFER IS THIS — the one driver it was made to. What the door asks before it lets anybody take or leave it. */
  offerDriver(offerId: string): string {
    return this.requireOffer(offerId).driverDid;
  }

  private requireOffer(offerId: string): Offer {
    const o = this.offers.get(offerId);
    if (!o) throw refused('NOT_FOUND', said('refuse.dispatch.offerNotFound', { offerId }));
    return o;
  }

  private requireFreight(freightId: string): Freight {
    const f = this.freights.get(freightId);
    if (!f) throw refused('NOT_FOUND', said('refuse.dispatch.freightNotFound2', { freightId }));
    return f;
  }
}

/** The most loads one order goes in. A very heavy order on small vehicles, with room; not a way to mint orders. */
export const MAX_ORDER_LOADS = 20;

/** A plan that still misses a window is said to the shipper again only when it has moved by this many minutes. */
export const WINDOW_RETELL_MIN = 30;

/** How long past its planned hour a load is before it is called late: a plan's time is an estimate. */
export const LATE_GRACE_MIN = 30;

/** How long an order is left alone after it is placed before anybody is told it is on no vehicle. */
export const UNPLANNED_GRACE_MIN = 60;

const LATE_RANK: Record<RunningLate, number> = { unplanned: 1, hour: 2, day: 3 };

/** The vehicle the goods are in now: the last one they were reloaded onto while aboard, or the one they were taken over in. */
export function vehicleNow(f: Freight): { vehicleId: string; plate: string; vehicleClass: string } | undefined {
  const r = [...(f.reloads ?? [])].reverse().find((x) => x.aboard);
  return r ? { vehicleId: r.toVehicleId, plate: r.toPlate, vehicleClass: r.toVehicleClass } : f.carriage;
}

/** Who is carrying it now, as the sender sees it: the driver and vehicle of the last reload, or those it was taken over by. */
export function carrierNow(f: Freight, takenOverBy: string | undefined): { driverName?: string; plate: string; vehicleClass: string } {
  const r = [...(f.reloads ?? [])].reverse().find((x) => x.aboard);
  if (r) return { driverName: r.toDriverName, plate: r.toPlate, vehicleClass: r.toVehicleClass };
  return { driverName: takenOverBy, plate: f.carriage!.plate, vehicleClass: f.carriage!.vehicleClass };
}

/**
 * Round 25 — THE COLD CHAIN BROKEN, as the shipper reads it: the reading that broke the band, the band, when it was read,
 * and — read with no signal — when it reached us. Nothing on a load that never broke it.
 */
export function coldChainBreachOf(f: Freight): ColdChainBreachView | undefined {
  const r = f.tempBreached ? f.tempReadings?.find((x) => x.breach) : undefined;
  const band = bandOf(f);
  if (!r || !band) return undefined;
  return { celsius: r.celsius, at: r.at, minC: band.minC, maxC: band.maxC, ...(r.receivedAt ? { receivedAt: r.receivedAt } : {}) };
}

/**
 * The hour its carrier's own plan has a load at the door: only once the goods are on the road, on the day it was ordered
 * for, on a plan that still holds it — and not after a door nobody answered, when that hour has passed. The carrier's
 * word: where there is one, nobody else promises an hour (round 26).
 */
export function planHourOf(f: Pick<Freight, 'status' | 'deliverOn' | 'planned' | 'deliveryAttempts'>): string | undefined {
  return f.status === 'in_transit' && f.deliverOn && f.planned && !f.planned.held && f.planned.day === f.deliverOn && !f.deliveryAttempts?.length ? f.planned.arrive : undefined;
}
