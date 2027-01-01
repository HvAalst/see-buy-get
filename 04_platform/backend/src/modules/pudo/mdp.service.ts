import { Inject, Injectable, Optional } from '@nestjs/common';
import { ModuleRef } from '@nestjs/core';
import { MediaService } from './media.service';
import { hashPhone } from '../../foundation/identity/phone';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import { SecurityDeclarationService } from './security-declaration.service';
import { RiskRegisterService } from './risk-register.service';
import { CorridorService } from './corridor.service';
import { GlosError } from '../../foundation/http/glos-error';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { PartnerLedgerService } from './partner-ledger.service';
import { afterKept, allOrNothing, PersistentMap } from '../../foundation/store/persistent-map';
import { randomBytes } from 'crypto';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { DidService } from '../../foundation/did/did.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { AgentService } from './agent.service';
import { custodianOf, ParcelService } from './parcel.service';
import { ToteService, type TagShownBy } from './tote.service';
import { toteCapacityOf } from './fleet.config';
import { soldBy } from './bought-by';
import { FleetService } from './fleet.service';
import { WalletGateService } from './wallet-gate.service';
import { CargoService } from './cargo.service';
import { CargoNature, VehicleCapability } from './cargo.types';
import { countryOfSite, requireCountryCode } from './country';
import { EntityService } from '../../foundation/entity/entity.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { Agent, GeoPoint, HubBaysView, HubBayView, HubCheckInScanView, HubCheckInsView, HubCheckInView, HubComingBag, HubComingView, type LeftAboardWhy, HubCutOffDays, HubCutOffStop, HubCutOffsView, HubLevelView, HubMoveView, HubPapers, HubSortBag, HubSortComing, HubSortParcel, HubSortStop, HubSortTable, HubSpaceView, Mdp, NextHop, Parcel, SiteToolsView, Tote, type HubMoveKind } from './pudo.types';
import type { SayWhy } from './notice-words/refuse';

/** 2026-12-08 — a bay's name: letters and numbers, a space, a dot, a dash or a slash between, as painted at the bay. */
const BAY_NAME_MOST = 16;
const BAY_NAME = new RegExp(`^[\\p{L}\\p{N}][\\p{L}\\p{N}\\p{M} ./-]{0,${BAY_NAME_MOST - 1}}$`, 'u');
/** 2026-12-08 — the most parcels a hub's kept sort table carries (a standard hub sorts up to 2,000 a day). */
const SORT_TABLE_MOST = 4000;
/** 2026-12-08 — the most bags a hub's "Coming in" lists at once (hub plan part 4); the rest show as these arrive. */
const COMING_MOST = 200;

/** 2026-12-08 — a check-in as the hub reads it (hub plan part 4, D4). */
/**
 * 2026-12-08 — a bag on its way to this hub: addressed to it (its next stop, or the hub it goes whole to), not here yet, with
 * parcels in it, and waiting for a driver, taken by one or aboard. One test for the sort table and for "Coming in" alike.
 * A bag held under the tamper protocol is not coming: it goes nowhere, and is received nowhere, until operations release it
 * (a bag received with no signal and held for its seal stood on the floor as "coming" until this).
 */
function comingHere(t: Tote, mdpId: string): t is Tote & { status: 'available' | 'claimed' | 'in_transit' } {
  if ((t.destinationNodeId !== mdpId && t.toHubId !== mdpId) || t.locationId === mdpId || !t.parcels.length || t.held) return false;
  return t.status === 'available' || t.status === 'claimed' || t.status === 'in_transit';
}

function checkInView(c: BagCheckIn): HubCheckInView {
  return {
    checkInId: c.checkInId,
    code: c.code,
    ...(c.sealNumber ? { sealNumber: c.sealNumber } : {}),
    ...(c.closedWith ? { closedWith: c.closedWith } : {}),
    ...(c.closedBy ? { fromPlace: c.closedBy.place, fromName: c.closedBy.name } : {}),
    listed: c.listed,
    scanned: c.scanned,
    extra: c.extra,
    openedAt: c.openedAt,
    openedBy: c.openedBy,
    // 2026-12-08 — which of the two was staff standing in: the hub's door leaves that name out (checkInShown).
    ...(c.openedByStaff ? { openedByStaff: true } : {}),
    ...(c.closedAt ? { checkedAt: c.closedAt, checkedBy: c.closedByName, ...(c.closedByStaff ? { checkedByStaff: true } : {}), short: c.short ?? [] } : {}),
    ...(c.complete ? { complete: true } : {}),
  };
}

/** 2026-12-08 — a sort answer: the stop, the bag (or the counter's slot), and, for a sort kept with no signal, the move it asks. */
export interface SortAnswer {
  parcelId: string;
  nextDestination: NextHop;
  toteCode: string;
  toteId: string;
  fillPct: number;
  counterSlot?: string;
  bay?: string;
  /** Kept in this bag with no signal, and it goes in another: move it from here to `toteCode` (or onto the counter's shelf). */
  moveFrom?: string;
  /** Kept aside with no signal, as no bag for its stop was known: put it in `toteCode` now. */
  fromAside?: boolean;
  /** 2026-12-08 — the move asked, as the hub's list keeps it (GET mdps/:id/moves). */
  moveId?: string;
  /**
   * 2026-12-08 — hub plan part 4 (D5): nothing sorted yet; put it in this bag and scan the bag's tag to confirm (`put`). A
   * parcel for the hub's own counter goes onto its shelf by hand, and is never asked.
   */
  confirm?: boolean;
}

/** 2026-12-08 — a sort kept with no signal that the server could not make: take it out of its bag (if it went in one) and set it aside, why. */
export interface SortKeptAside {
  parcelId: string;
  aside: { code: string; why: string };
  moveFrom?: string;
  moveId?: string;
}

/** 2026-12-08 — a move kept for a hub's floor: its `why` kept as said, and said to each reader in their language. */
export interface HubMove extends Omit<HubMoveView, 'why'> {
  mdpId: string;
  why?: Said | string;
}
import { buildSiteTools, siteToolsView, type SiteToolsInput } from './site-tools';
import type { OffPlanSaid, RouteKeeper } from './route-plan.types';
import { handedAt } from './observed-at';
import { BagClosureService } from './bag-closure.service';
import type { BagClosureKind } from './bag-closure.types';
import { HubTransferService } from './hub-transfer.service';
import { HubCheckInService, type BagCheckIn } from './hub-check-in.service';
import { handOf, type FloorHand } from './hub-floor-shown';
import { stickerParts } from './sticker-proof';
import { VendorService } from './vendor.service';
import { bagHolderOf } from './bag-holder';
import type { HubTransfer, HubTransferInput } from './hub-transfer.types';
import { kmSaid, nearProblem, positionAtAct, type HandoverPositionDto } from './handover-position';
import type { StickerProofInput } from './sticker-proof';
import { haversineKm } from './geo';
import { confirmedInTime, confirmOpen, hubIsDown, HUB_DOWN_CONFIRM_WINDOW_H, HUB_DOWN_MAX_DAYS, HUB_DOWN_REASONS, unconfirmedPast, type HubDownReason } from './hub-down.types';
import { ROUTER, type Router } from './router';
import { INVITE_CODE } from './hub-list.types';
import { ROAD_CIRCUITY_FACTOR } from './pudo.config';
import { FINDING_WORDS, whereSaid } from './tamper.types';
import { roadLeftToPay } from './pricing';
import { clockAt, zoneName } from './fleet-clock';
import { hubClockChoices, hubClockOf, hubClockReading, isHubClockChoice, type HubClockLostTold } from './hub-clock';
import { bagsAtCutOff, cutOffAct, cutOffOn, CUT_OFF_TELL_MIN, minutesToReach, nextCutOff, shutOnArrival, type CutOffAct, type CutOffDone, type CutOffWeek } from './hub-out-on-time';
import { WEEKDAYS, type SiteWeek } from './fleet-site.types';
import { NotificationService } from './notification.service';
import { HubDrop, HubFloorBook, spaceProblem, THROUGH_DAYS, THROUGH_DAYS_FULL, withDay, type HubDay } from './hub-space';
import { BAG_CAPACITY_UNITS, SIZE_UNITS } from './pudo.config';
import { DOORS_MAX, DOORS_MIN, HUB_MOST_PEOPLE, bagPlacesOf, capacityOf, hubLevelOf } from './hub-level';
import { at as momentAt, clock, countryName, money, noticeOf, said, type Said, type SayValue } from './notice-words/say';
import { HUB_UNIT_KINDS, type HubUnitKind } from './hub-arrival.types';
import { RECEIVING_AMOUNT_KEYS } from './amount-keys';
import type { NoticeKey } from './notice-words/catalog';
import { refused } from './notice-words/refuse';
import { criminalRecordAsked, recordDueAgain, recordKeepsWorking } from './country-checklist';
import { codeSaid } from './notice-words/codes';
import { nameRefusedBack, renameChecked, renamedTo } from './former-names';
import { addressChangedFrom, assertPinAskable, heldByStopMs, HubStopRow, SiteStopBook, STOP_HELD_TELL_H, stoppedAt, stopWhy, type SitePinAskedTold, type SiteStaffStep, type SiteStopShown } from './site-stop';
import type { PlacedFrom } from './geocoder';

/** A vehicle class said in the reader's language (its English the class itself); a class not known stays as it is. */
function vehicleClassSaid(c: string): SayValue {
  return ['bike', 'motorcycle', 'tuktuk', 'car', 'van', 'bus', 'truck'].includes(c) ? said(`vehicle.class.${c}` as NoticeKey) : c;
}

/** What a vehicle must have for a bag's cargo, said in the reader's language (its English the capability's own name). */
function capabilitySaid(c: string): SayValue {
  return ['hazmat', 'coldChain', 'carriesBulk', 'allowsFragile'].includes(c) ? said(`refuse.mdp.capability.${c}` as NoticeKey) : c;
}

/** What a tamper finding is, said in the reader's language (the English as FINDING_WORDS has it). */
function findingSaid(f: string): SayValue {
  return f in FINDING_WORDS ? said(`dispatch.finding.${f}` as NoticeKey) : f;
}

/** The words for why a hub is down, as phrases (the same English as HUB_DOWN_WORDS). */
function downWhySaid(reason: HubDownReason): Said {
  return said(`mdp.downWhy.${reason}`);
}

/**
 * MdpService — Main Distribution Point hubs + the tote-bag sort flow (Compendium Ch 17).
 *
 * An MDP is the middle of a multi-hop journey: a regional sort centre that covers a set of zones.
 * Unlike a PUDO it does not shelve parcels — it sorts them into tote bags by next destination. The
 * field choreography this service implements:
 *
 *   1. fillTote / loadBag  — an upstream node packs a bag toward this MDP; the driver scans the BAG.
 *   2. dropBag             — the bus drops a bag; the MDP scans its code and EMPTIES it (tote freed).
 *   3. sortParcel          — the worker scans each parcel; the system computes its next destination
 *                            and the destination bag code; the worker drops it into that bag.
 *   4. loadBag             — once a destination bag is full/ready, the onward driver scans it away.
 *
 * Bulk goods never enter a tote — they go truck-direct and are rejected here.
 */
/** 2026-11-06 — what the closed-shop choices tell the hubs (ShopChoiceService registers them: it is above this). */
export interface ShopChoiceHooks {
  /** A bag for a closed shop, handed in at one of its driver's picks: may it be? */
  may: (code: string, agentDid: string) => boolean;
  settle: (code: string, agentDid: string, now?: number) => void;
  /** 2026-11-09 — a parcel about to be bagged for its closed shop, its buyer not having chosen: moved to the nearest offered? */
  beforeBag?: (parcelId: string, now: number) => boolean;
}

/**
 * 2026-11-11 — how far from its shop a first-leg bag may be sent to a hub serving its parcels' destination instead, when its own
 * hub cannot take it and no other hub serves the shop's area: twice the leg the driver took on, and at least this. Until each
 * country confirms its road map of hubs (the next-hub-on-the-road plan), when its own minimum stop distance takes over.
 */
const FIRST_LEG_REACH_KM = 25;

/** 2026-11-12 — a hub's measured waits: the last this many parcels, trusted once there are this many. */
const DWELLS_KEPT = 50;
const DWELLS_TRUSTED = 5;

/** 2026-12-09 — the one value the stopped hubs are kept under (w-stop 1). */
const STOPPED = 'stopped';

/**
 * Where a bag offered goes (placeBag): to a hub with room; nowhere yet — it waits for `current`; or (2026-12-09, S11) straight to
 * its parcels' one shop, `past` the zone's hub that takes no new bag. Nothing: it runs as addressed.
 */
type Placed = { goes: true; hub: Mdp; zoneBag: boolean } | { goes: false; current: Mdp; areas: string[] } | { straight: Agent; past: Mdp; goes?: undefined } | undefined;
/** The catchment lookups CatchmentService gives when it starts (useCatchments). */
type CatchmentLookups = {
  hubForPoint: (country: string, point: GeoPoint, now: number) => string | undefined;
  serves: (mdpId: string, country: string, point: GeoPoint, now: number) => boolean;
  // 2026-12-09 — every hub serving a pin's zone, down or stopped too (w4-hub 1).
  everyHubForPoint?: (country: string, point: GeoPoint, now: number) => string[];
};

/** 2026-12-13 — a town as a hub gives it: trimmed, its spaces single, at most 60 characters; nothing for an empty one. */
export function townWord(raw: string | undefined): string | undefined {
  const town = raw?.trim().replace(/\s+/g, ' ');
  return town ? town.slice(0, 60) : undefined;
}

@Injectable()
export class MdpService {
  // Durable: onboarded MDP sort-hubs (a signed-up participant type).
  private readonly mdps = new PersistentMap<string, Mdp>('pudo-mdps');
  /** 2026-12-09 — each hub by the account it signs in with (the weaknesses of 12-09, B): a hub's people's acts ask it at every count. */
  private readonly mdpsOfDid = this.mdps.indexBy('did', (m) => m.did);
  /** 2026-12-09 — the hubs SeeBuyGet staff stopped (w-stop 1): what staff's list of stops, and its minute's notice, read. */
  private readonly mdpsStopped = this.mdps.indexBy('stopped', (m) => (m.stoppedByStaff ? STOPPED : undefined));
  /**
   * 2026-12-09 — since when a hub's stop has held a bag more than STOP_HELD_TELL_H hours (w-stop 1), as '<the stop's at>|<since>':
   * kept for the stop, so staff are told once for it; forgotten when it is lifted.
   */
  private readonly stopHeldLong = new PersistentMap<string, string>('pudo-hub-stop-held-long');

  constructor(
    private readonly agents: AgentService,
    private readonly parcels: ParcelService,
    private readonly totes: ToteService,
    private readonly fleet: FleetService,
    private readonly gate: WalletGateService,
    private readonly events: EventBus,
    private readonly dids: DidService,
    private readonly core: OperationalStore,
    private readonly cargo: CargoService,
    private readonly entities: EntityService,
    private readonly presence: PresenceService,
    private readonly closures: BagClosureService,
    // Round 39 — the security declarations: a hub adds no new tote, and no bag goes onto a driver, without one in force.
    @Optional() private readonly declarations?: SecurityDeclarationService,
    // Round 39 — the risk register: a hub or corridor rated high asks for a coded seal, and no night running.
    @Optional() private readonly risk?: RiskRegisterService,
    @Optional() private readonly corridors?: CorridorService,
    // The papers' ID photo is deleted at staff's decision (2026-11-01). Optional for the specs that build this by hand.
    @Optional() private readonly media?: MediaService,
    // 2026-11-02 — a bag held for room at its hub, and let go on, is told to whoever holds it; a hub whose day is full is
    // told so. In the bell, never a text. Optional for the specs that build this by hand.
    @Optional() private readonly notifications?: NotificationService,
    // 2026-11-11 — the road, to measure an extra leg by (a hub down, its country paying runs by km). Optional for the specs.
    @Optional() @Inject(ROUTER) private readonly router?: Router,
    // 2026-11-20 — where a partner contracts and pays (Partnered), its own list is a hub's starting fee (the payments plan, 3a).
    @Optional() private readonly partners?: PartnerLedgerService,
    // 2026-11-24 — a bag from another country is handed over by name on both sides, and goes on a coded seal (slice 4).
    @Optional() private readonly transfers?: HubTransferService,
    // 2026-12-03 — a bag standing at a business's own place is the business's to hear of: its parcel account is a store
    // record nobody signs in to (VendorService.openForBusiness). Looked up when needed, as DispatchService finds its road
    // routes, so this service's place in the order the app is built stays as it was. Optional for hand-built specs.
    @Optional() private readonly moduleRef?: ModuleRef,
    // 2026-12-08 — a bag checked in parcel by parcel where the hub checks bags in (hub plan part 4, D4). Optional for the specs.
    @Optional() private readonly checkIns?: HubCheckInService,
  ) {
    // 2026-12-09 — a hub's counter takes nothing new in while its hub is stopped by staff (S3): the shops ask here.
    this.agents.registerHubStop?.((id) => {
      const hub = this.mdps.get(id);
      return hub?.stoppedByStaff ? { name: hub.name, stop: hub.stoppedByStaff } : undefined;
    });
    // 2026-12-18 (L95 (7)) — …and while its hub is held for its owner's declaration of a clean criminal record.
    this.agents.registerHubRecordHeld?.((id, now) => {
      const hub = this.mdps.get(id);
      return Boolean(hub && this.recordHeld(hub, now));
    });
  }

  /**
   * 2026-12-09 — WHO OF SEEBUYGET STAFF STOPPED A HUB, OR LET IT WORK AGAIN, when and why (the owner's S3): kept BESIDE the hub,
   * never on it, as a fleet's is — the record is the hub's own to read.
   */
  private readonly staffSteps = new SiteStopBook('pudo-hub-staff-steps');

  private storesFound?: Pick<VendorService, 'byDid'>;
  /** The stores, to ask which store record is a business's own (bag-holder.ts). */
  private stores(): Pick<VendorService, 'byDid'> | undefined {
    if (!this.storesFound) {
      try {
        this.storesFound = this.moduleRef?.get(VendorService, { strict: false }) ?? undefined;
      } catch {
        return undefined;
      }
    }
    return this.storesFound;
  }

  /** 2026-11-24 — the country a bag left, and the shop or hub it was loaded at: read off where it stands, or where it was loaded. */
  originOf(t: Tote): { country: string; place: string } | undefined {
    const at = t.locationId.startsWith('bus:') ? (t.loadedFrom ?? t.haul?.fromId) : t.locationId;
    if (!at) return undefined;
    const hub = this.mdps.get(at);
    if (hub) return { country: this.countryOf(hub), place: hub.name };
    const shop = this.agents.find(at);
    return shop ? { country: this.agents.countryOf(shop), place: shop.shopName } : undefined;
  }

  /**
   * 2026-11-02 — WHAT STANDS ON EACH HUB'S FLOOR THAT ITS BAGS NO LONGER SAY: the bags emptied at it on arrival, until every
   * parcel in them is sorted (a bag is emptied in the records the moment it is received, and stands on the floor until its
   * parcels are in other bags); the parcels sorted on its clock's day; the day it was told its sorting was full.
   */
  private readonly floors = new PersistentMap<string, HubFloorBook>('pudo-hub-floors');

  /**
   * 2026-12-08 — THE MOVES THE SERVER ASKED OF EACH HUB'S FLOOR (hub plan part 2; D2): where a sort or a bag kept with no signal
   * went otherwise than the server put it, the move to make — kept here, so every phone of the hub shows it, not only the one
   * that kept the step, and a bag with one owed is not loaded. One open move per parcel; gone once one of its people says done.
   */
  private readonly hubMoves = new PersistentMap<string, HubMove>('pudo-hub-moves');
  /** 2026-12-09 — each hub's moves, kept in a list per hub (hub plan part 9): a kept sort reads its own hub's, not the network's. */
  private readonly movesAt = this.hubMoves.indexBy('hub', (m) => m.mdpId);

  /** The kilos left on a driver's vehicle, everything they hold counted (DispatchService.remainingCapacity). */
  private roomOf?: (driverDid: string) => number | undefined;

  /** Registered rather than injected: dispatch reads the hub. Without it a bag is weighed against an empty vehicle. */
  registerRoom(fn: (driverDid: string) => number | undefined): void {
    this.roomOf = fn;
  }

  /** 2026-12-08 — a bag the hub loaded onto a driver of ours (HubLoadOutService registers it: it sits above this). */
  private hubLoaded?: (mdpId: string, tote: Tote, now: number) => void;

  registerHubLoaded(fn: (mdpId: string, tote: Tote, now: number) => void): void {
    this.hubLoaded = fn;
  }

  /** 2026-12-08 — how many people a hub has added, working or asked (ShopStaffService registers it: it sits above this). */
  private peopleOf?: (hubDid: string) => number;

  registerPeople(fn: (hubDid: string) => number): void {
    this.peopleOf = fn;
  }

  /**
   * 2026-12-15 — A HUB'S RECEIVING FEES, KEPT WHERE ITS BULK WORD IS (E3; HubArrivalService registers itself, as the people do): what
   * it charges per kind of unit now, and the fees staff approved, put in force there. Without it no receiving fee is approved here.
   */
  private receiving?: { now: (mdpId: string) => Partial<Record<HubUnitKind, number>> | undefined; apply: (mdpId: string, fees: Partial<Record<HubUnitKind, number>>) => void };

  registerReceiving(fns: { now: (mdpId: string) => Partial<Record<HubUnitKind, number>> | undefined; apply: (mdpId: string, fees: Partial<Record<HubUnitKind, number>>) => void }): void {
    this.receiving = fns;
  }

  /** 2026-12-15 — what this hub charges to take in one unit of each kind now (E3); nothing where it takes no bulk or charges nothing. */
  receivingFeesOf(mdpId: string): Partial<Record<HubUnitKind, number>> | undefined {
    return this.receiving?.now(mdpId);
  }

  /**
   * 2026-12-15 — RECEIVING FEES ASKED ABOVE THE CEILING (E3): kept on the hub with any sort or pass-on fee it asked, waiting for staff
   * in the same queue — or, `asked` empty, no receiving fee waits any more. A new ask clears the last refusal, as setPrice's does.
   */
  askReceiving(mdpId: string, asked: Partial<Record<HubUnitKind, number>> | undefined, now: number = Date.now()): void {
    const mdp = this.require(mdpId);
    const some = asked && Object.keys(asked).length ? asked : undefined;
    const rest = mdp.feeAsked ? { ...mdp.feeAsked } : undefined;
    if (rest) delete rest.receiving;
    const stillAsked = rest && (rest.pricePerParcel !== undefined || rest.passOnFee !== undefined);
    if (some) {
      // The same fees asked again (its hours changed, say): still waiting since they were first asked.
      const same = JSON.stringify(mdp.feeAsked?.receiving ?? {}) === JSON.stringify(some);
      mdp.feeAsked = { ...(stillAsked ? rest : {}), receiving: { ...some }, at: same && mdp.feeAsked ? mdp.feeAsked.at : new Date(now).toISOString() };
      if (!same) delete mdp.feeRefused;
    } else if (stillAsked) mdp.feeAsked = rest;
    else if (mdp.feeAsked) delete mdp.feeAsked;
    else return;
    this.mdps.set(mdp.mdpId, mdp);
  }

  /** 2026-11-03 — why a bag cannot go beside the cold loads on a driver's vehicle (DispatchService.coldRefusal). */
  private coldOf?: (driverDid: string, bagCode: string) => Said | undefined;

  /** Registered as the room is: dispatch knows what is aboard. Without it a bag of chilled parcels could join a frozen load. */
  registerCold(fn: (driverDid: string, bagCode: string) => Said | undefined): void {
    this.coldOf = fn;
  }

  /**
   * 2026-11-05 — PRE-DROP-OFF: a closed bag is given first to the driver who took its parcels on ahead (PickupAheadService
   * registers it; it sits above this service). True when it was given — then it is offered to nobody else.
   */
  private promisedFor?: (tote: Tote, now: number) => boolean;

  registerPromised(fn: (tote: Tote, now: number) => boolean): void {
    this.promisedFor = fn;
  }

  /** 2026-11-06 — the parcel's plan, asked at every hand-over (RoutePlanService registers it: it reads routing, above this). */
  private routeKeeper?: RouteKeeper;

  /** 2026-11-06 — a bag for a closed shop, handed in at one of its driver's picks (ShopChoiceService registers it). */
  private shopChoice?: ShopChoiceHooks;

  registerShopChoice(c: ShopChoiceHooks): void {
    this.shopChoice = c;
  }

  registerRouteKeeper(k: RouteKeeper): void {
    this.routeKeeper = k;
  }

  /** Whether this bag is not where the parcel's plan sends it next: the stop it should go to, or nothing. Either of a readdressed bag's addresses will do. */
  private offPlanInto(parcel: Parcel, bag: Tote) {
    const keeper = this.routeKeeper;
    if (!keeper || !bag.destinationNodeId) return undefined;
    const off = keeper.offPlan(parcel, bag.destinationNodeId);
    if (!off || (bag.packedFor && !keeper.offPlan(parcel, bag.packedFor))) return undefined;
    return off;
  }

  /** 2026-11-05 — where a parcel waiting at its shop goes NEXT (BagPlanService.nextHopFor): a hub's id, or its own zone. */
  private nextHopOf?: (parcel: Parcel) => string;

  /** Registered as the room is: the bag plan reads routing, and routing reads the hub. Without it a shop's bag is matched by zone alone. */
  registerNextHop(fn: (parcel: Parcel) => string): void {
    this.nextHopOf = fn;
  }

  /**
   * 2026-11-05 — WHETHER A PARCEL WAITING AT A SHOP BELONGS IN THIS SHOP'S BAG: the bag goes where the parcel goes next —
   * its zone, as always, or the hub its route runs through (the bag plan's group). A hub's bag was compared with the zone
   * and took nothing. A bag room sent on to another hub still answers for the hub it was packed for (Tote.packedFor).
   */
  private belongsInShopBag(parcel: Parcel, bag: Tote): boolean {
    // 2026-11-06 — by its plan, where it has one: its next stop is where this bag goes.
    if (this.routeKeeper?.nextStop(parcel)) return !this.offPlanInto(parcel, bag);
    const to = [bag.destinationNodeId, bag.packedFor].filter((id): id is string => Boolean(id));
    if (to.includes(parcel.destZone)) return true;
    if (parcel.destAgentDid && to.includes(parcel.destAgentDid)) return true; // 2026-11-06 — a bag for its own shop
    const hubs = to.filter((id) => this.mdps.has(id));
    if (!hubs.length || !this.nextHopOf) return false;
    return hubs.includes(this.nextHopOf(parcel));
  }

  /** The country this hub stands in — declared at registration, this deployment's home for older records. */
  countryOf(mdp: Mdp): string {
    return countryOfSite(mdp);
  }

  /** The sister that contracts this hub, resolved from the country the hub is in (see AgentService). The money
   *  gate: a hub in a country we only match has none, and the refusal is the presence's, by name. */
  entityIdOf(mdp: Mdp): string {
    const own = this.entityIdOrNone(mdp);
    if (own) return own;
    this.presence.require(this.countryOf(mdp), 'payouts');
    return this.entities.requireForJurisdiction(this.countryOf(mdp)).entityId;
  }

  /** The read-and-custody twin: the sister, or nothing where the hub stands in a country we only match. */
  entityIdOrNone(mdp: Mdp): string | undefined {
    return mdp.entityId ?? this.entities.forJurisdiction(this.countryOf(mdp))?.entityId;
  }

  /**
   * The money a hub's sort fee is in: the company's that contracts it, as a shop's price is its company's. Where no
   * company of ours stands yet, the money of the country the hub is in — a hub signing up in the Netherlands before a
   * company there was shown its fee in Kenyan shillings (the owner, 2026-10-30: "we must settle for EURO").
   */
  currencyOf(mdp: Mdp): string {
    return this.entities.amountsFor(this.entityIdOrNone(mdp)).currency ?? currencyForJurisdiction(this.countryOf(mdp));
  }

  // --- cargo helpers (S31): the tote path's view of what its parcels are + need ---

  /** The primary cargo nature of a parcel (default GEN for legacy/unstamped parcels). */
  private natureOf(parcelId: string): CargoNature {
    return this.parcels.get(parcelId).natureCode ?? 'GEN';
  }

  /** The distinct cargo natures currently in a tote (via its parcels). */
  toteNatures(tote: Tote): CargoNature[] {
    return [...new Set(tote.parcels.map((id) => this.natureOf(id)))];
  }

  /** The vehicle capabilities a tote's contents collectively require (cold chain, hazmat, …). */
  toteRequiredCapabilities(tote: Tote): VehicleCapability[] {
    return this.cargo.requiredCapabilities(this.toteNatures(tote));
  }

  /** May a parcel of `nature` join a bag already holding `parcels`? Only if compatible with every one. */
  private bagAccepts(nature: CargoNature, parcels: string[]): boolean {
    return parcels.every((id) => this.cargo.canShareVehicle(nature, this.natureOf(id)));
  }

  // --- registry ---

  /**
   * `vouched` says who stands behind the hub (the ISO 28000 check: "hubs are not vetted at all"): a member of staff who
   * registered it themselves, and so approved it, by name — or `'joining'`, a hub that signed itself up and is vetted
   * from its papers before it works. Asked of every caller, so that no new way in can skip it by leaving it out.
   */
  register(input: { name: string; zones: string[]; town?: string; country?: string; location?: { lat: number; lng: number }; contactPhone?: string; address?: string; pricePerParcel?: number; bagPlaces?: number; sortPerDay?: number; inviteCode?: string; criminalRecordClear?: boolean }, vouched: { approvedBy: string } | 'joining', placed: PlacedFrom = {}): Mdp {
    // 2026-12-31 — an area with nothing in it is no area: a hub in the Netherlands, whose form asks its address and not its area, was
    // kept as serving "", so no parcel ever went through it (the rehearsal of the mystery box).
    const zones = (Array.isArray(input.zones) ? input.zones : []).map((z) => String(z ?? '').trim()).filter(Boolean);
    if (!zones.length) throw refused('ZONES_REQUIRED', said('refuse.mdp.zonesRequired'));
    // 2026-12-09 (w6-hub round 2) — WHERE IT STANDS: its own pin, or — a hub signing itself up with no map or no position — where its
    // typed address places it, as the address search at the door found it (`placed`; never a stand-in point). An address no search
    // found is refused before anything is written; its approval then waits for its own pin (decidePapers), as a shop's does.
    const typedAddress = input.address?.trim();
    if (!input.location && !typedAddress) throw refused('ADDRESS_REQUIRED', said('refuse.agent.addressRequired'), { field: 'address' });
    if (!input.location && !placed.placedFromAddress) throw refused('NOT_FOUND', said('refuse.mdp.addressNotPlaced', { address: typedAddress! }), { field: 'address' });
    const location = input.location ?? placed.placedFromAddress!;
    const addressPlace = placed.placedFromAddress;
    // 2026-11-02 — its space, asked at sign-up ("About your hub"): both numbers, or neither — a hub that says neither is asked
    // on its start screen. The sign-up's profile is the form's own object, so the numbers are checked here, not by a DTO.
    const saysSpace = input.bagPlaces != null || input.sortPerDay != null;
    const wrongSpace = saysSpace ? spaceProblem(input.bagPlaces, input.sortPerDay) : null;
    if (wrongSpace) throw refused('INVALID_INPUT', wrongSpace.said, { field: wrongSpace.field });
    // Same question a shop answers: does the network operate here at all? Where we only match, a hub stands with
    // no sister behind it — it sorts and records custody, and nothing of ours is booked for the work.
    const country = requireCountryCode(input.country);
    // Signing up is taken where the network operates and where it is COMING (2026-10-25): the account and its papers ahead of the day it opens.
    if (!this.presence.can(country, 'signUp')) throw refused('FORBIDDEN', said('refuse.mdp.signUpsClosed', { country }));
    // 2026-11-13 — test mode: only a listed number signs a hub up.
    this.presence.requireTester(country, input.contactPhone, said('refuse.presence.what.signingAHubUp'));
    // 2026-12-15 — A CLEAN CRIMINAL RECORD, DECLARED BY ITS OWNER, only where its country's law asks it of a hub (E5; one function,
    // country-checklist.ts) — as a shop's owner declares. Staff registering a hub say the owner declared it. Refused before anything is written.
    const recordAsked = criminalRecordAsked(country, 'hub');
    if (recordAsked && input.criminalRecordClear !== true) {
      throw refused('REQUIREMENTS_NOT_MET', said('refuse.checklist.hubRecordNotDeclared', { country: countryName(catalogueEntry(country)?.name ?? country, country) }), { field: 'criminalRecordClear' });
    }
    const entity = this.entities.forJurisdiction(country);
    // Real DID (S2) — an MDP worker is a first-class actor and their token binds to this, not to a
    // synthetic mdp_<hex> id. A pseudonymous operational profile makes it OperationalStore-resolvable
    // (tier/tokenVersion) like every other participant. No PII goes to the core (contact/address stay
    // on the domain record only).
    const did = this.dids.generate(`mdp:${input.name}`, { role: 'pudo-mdp' }).id;
    const now = new Date().toISOString();
    this.core.upsert({ did, tier: 2, status: vouched === 'joining' ? 'pending' : 'active', capabilities: ['pudo-mdp'], metadata: { zones } });
    // 2026-12-13 — the town it stands in: as it said, else the town or area it gave first (the sign-up form's one place word).
    const town = townWord(input.town) ?? townWord(zones[0]);
    const mdp: Mdp = {
      mdpId: `mdp_${randomBytes(5).toString('hex')}`,
      did,
      name: input.name,
      country, // where the hub stands — a leg into a hub in another country is a border crossing
      ...(entity ? { entityId: entity.entityId } : {}), // the sister that contracts this hub, where one exists
      zones,
      ...(town ? { town } : {}),
      location: { lat: location.lat, lng: location.lng },
      locatedBy: input.location ? 'pin' : 'address',
      ...(addressPlace ? { addressPlace: { lat: addressPlace.lat, lng: addressPlace.lng }, addressFoundTo: placed.addressFoundTo ?? 'town' } : {}),
      contactPhone: input.contactPhone,
      ...(input.contactPhone ? { phoneHash: hashPhone(input.contactPhone) } : {}),
      address: input.address?.trim() || undefined,
      // Its own fee — what senders are charged and what it is paid for each parcel it sorts. A hub that names none starts
      // at its company's list (the user, 2026-10-26: "Its own fee"), and sets its own from its home screen.
      // 2026-11-20 — where no company of ours stands but a partner contracts and pays (Partnered): the partner's list (3a).
      pricePerParcel: input.pricePerParcel ?? this.entities.amountsFor(entity?.entityId ?? this.partners?.ratesEntityAt(country)).mdpSortFee,
      createdAt: now,
      vetting: vouched === 'joining' ? { state: 'draft' } : { state: 'approved', approvedAt: now, approvedBy: vouched.approvedBy },
      ...(recordAsked ? { criminalRecordDeclared: true } : {}),
      ...(saysSpace ? { bagPlaces: input.bagPlaces, sortPerDay: input.sortPerDay, spaceSaidAt: now } : {}),
      // 2026-11-12 — signed up through a hub-list row's invitation (D2): its code, as the link carried it.
      ...(typeof input.inviteCode === 'string' && INVITE_CODE.test(input.inviteCode.trim().toUpperCase()) ? { inviteCode: input.inviteCode.trim().toUpperCase() } : {}),
    };
    this.mdps.set(mdp.mdpId, mdp);
    return mdp;
  }

  // --- vetting (the ISO 28000 check: "hubs are not vetted at all") ---

  /** Approved by a member of staff who saw its papers, or who registered it. Nothing else lets a hub work. */
  isApproved(mdp: Mdp): boolean {
    return mdp.vetting?.state === 'approved';
  }

  /**
   * THE HUB, IF IT MAY WORK. Every act on a hub's floor asks this first: a bag received, a parcel sorted, a tote added, a
   * bag filled, closed, addressed or loaded. Refused before anything is written, in words the hub can act on.
   */
  working(mdpId: string): Mdp {
    const mdp = this.require(mdpId);
    if (!this.isApproved(mdp)) throw this.notApproved(mdp);
    // COMING (2026-10-25): approved ahead of the day its country opens — the floor opens on that day.
    const country = this.countryOf(mdp);
    if (this.notOpenYet(mdp)) {
      throw refused('COUNTRY_NOT_OPEN', said('refuse.mdp.countryNotOpen', { country: countryName(catalogueEntry(country)?.name ?? country, country), hub: mdp.name }), { country });
    }
    return mdp;
  }

  /** The same for a bag: where it stands, if that is a hub, must be one that may work. A shop's bag is the shop's to answer. */
  private workingWhereBagIs(locationId: string): void {
    const hub = this.mdps.get(locationId);
    if (hub && !this.isApproved(hub)) throw this.notApproved(hub);
  }

  private notApproved(mdp: Mdp): GlosError {
    const state = mdp.vetting?.state ?? 'draft';
    const why = state === 'pending' ? said('refuse.mdp.whyPending') : mdp.vetting?.refusal ? said('refuse.mdp.whyNotAccepted') : said('refuse.mdp.whyNotSent');
    return refused('HUB_NOT_APPROVED', said('refuse.mdp.notApproved', { hub: mdp.name, why }), { state });
  }

  /**
   * The hub sends its papers: a copy of the responsible person's ID, its trading licence, a photograph of the premises.
   * From `draft` only — papers with staff are not sent twice, and an approved hub has nothing to send. The controller has
   * checked each is a photograph this hub took, before this writes anything.
   */
  submitPapers(mdpId: string, papers: { idCopyRef: string; licenceRef: string; photoRefs: string[] }, now: Date = new Date()): Mdp {
    const mdp = this.require(mdpId);
    this.assertCanSend(mdp);
    if (!papers.idCopyRef || !papers.licenceRef || !papers.photoRefs?.length) throw refused('KYC_INCOMPLETE', said('refuse.mdp.kycIncomplete'));
    const sent: HubPapers = { idCopyRef: papers.idCopyRef, licenceRef: papers.licenceRef, photoRefs: [...papers.photoRefs], submittedAt: now.toISOString() };
    mdp.vetting = { ...(mdp.vetting ?? { state: 'draft' }), state: 'pending', papers: sent };
    this.mdps.set(mdp.mdpId, mdp);
    // 2026-12-09 (w6-hub round 2) — still where its address placed it: told now that approval waits for its own pin, one tap away.
    if (mdp.locatedBy === 'address') {
      void this.events.publish(GlosEvent.Pudo.SitePinAsked, { kind: 'hub', did: mdp.did, mdpId: mdp.mdpId } satisfies SitePinAskedTold, { source: 'pudo' }).catch(() => undefined);
    }
    return mdp;
  }

  /**
   * 2026-12-09 (w6-hub round 2) — THE HUB DROPS ITS OWN PIN (from the Hub app's settings): where it is, from now on — no longer where
   * its address placed it, which is kept beside it so staff see how far apart the two are. Its owner's word, as its name is.
   */
  setLocation(mdpId: string, location: { lat: number; lng: number }, now: number = Date.now()): Mdp {
    const mdp = this.require(mdpId);
    // 2026-12-10 (w6-hub round 4) — its own pin since its address changed: staff have nothing left to ask it for.
    if (mdp.addressChanged) mdp.addressChanged = { ...mdp.addressChanged, pinnedAt: new Date(now).toISOString() };
    mdp.location = { lat: location.lat, lng: location.lng };
    mdp.locatedBy = 'pin';
    this.mdps.set(mdp.mdpId, mdp);
    return mdp;
  }

  /**
   * 2026-12-10 (w6-hub round 3) — THE HUB CHANGES ITS ADDRESS (from the Hub app's settings), placed again by the same search as at
   * sign-up — the door's, `placed`. An address no search found is refused before anything is written, as at sign-up. Its address's
   * place and how precisely are kept, so staff measure its pin against the address it gives now; a hub still standing where its
   * address placed it moves there, and one with its own pin keeps it. An approved hub keeps working, and its country's staff are
   * told to look, after the fact (the common practice of re-checking a vetted address when it changes) — a shop's change the same.
   */
  setAddress(mdpId: string, address: string, placed: PlacedFrom = {}, now: number = Date.now(), town?: string): Mdp {
    const mdp = this.require(mdpId);
    const typed = address?.trim();
    if (!typed) throw refused('ADDRESS_REQUIRED', said('refuse.agent.addressRequired'), { field: 'address' });
    // 2026-12-13 — its town, changed with its address: said, or kept as it was. An empty town is refused, as an empty address is.
    const newTown = town === undefined ? undefined : townWord(town);
    if (town !== undefined && !newTown) throw refused('INVALID_INPUT', said('refuse.mdp.townRequired'), { field: 'town' });
    if (!placed.placedFromAddress) throw refused('NOT_FOUND', said('refuse.mdp.addressNotPlaced', { address: typed }), { field: 'address' });
    const place = placed.placedFromAddress;
    const before = mdp.address;
    const townBefore = mdp.town;
    const townMoved = newTown !== undefined && newTown !== townBefore;
    mdp.address = typed;
    if (newTown) mdp.town = newTown;
    mdp.addressPlace = { lat: place.lat, lng: place.lng };
    mdp.addressFoundTo = placed.addressFoundTo ?? 'town';
    if (mdp.locatedBy === 'address') mdp.location = { lat: place.lat, lng: place.lng };
    if (this.isApproved(mdp) && (before !== typed || townMoved)) {
      // Its town is part of where it stands: a changed town is looked at as a changed address is, and said with it, before and now.
      const waiting = mdp.addressChanged;
      const withTown = townMoved || Boolean(waiting?.withTown);
      const placeOf = (a: string | undefined, t: string | undefined) => (a && withTown && t ? `${a} · ${t}` : a);
      // The place one of us last saw: from a change still waiting, said with its town from the moment the town is part of it.
      const seen = waiting ? (townMoved && !waiting.withTown ? placeOf(waiting.from, townBefore) : waiting.from) : placeOf(before, townBefore);
      mdp.addressChanged = { ...addressChangedFrom(undefined, seen, now), ...(withTown ? { withTown: true } : {}) };
      const previous = placeOf(before, townBefore);
      this.staffSteps.note(mdpId, { act: 'addressChanged', address: placeOf(typed, mdp.town)!, ...(previous ? { previous } : {}) }, now);
    }
    this.mdps.set(mdp.mdpId, mdp);
    return mdp;
  }

  /** 2026-12-10 (w6-hub round 3) — the approved hubs whose changed address no member of staff has looked at yet, oldest first. */
  addressChangesWaiting(): Mdp[] {
    return [...this.mdps.values()].filter((m) => m.addressChanged).sort((a, b) => a.addressChanged!.at.localeCompare(b.addressChanged!.at));
  }

  /** 2026-12-10 (w6-hub round 3) — a member of staff looked at a hub's changed address: who, in its staff history only. Nothing waiting is refused. */
  addressSeen(mdpId: string, by: string | undefined, now: number = Date.now()): Mdp {
    const mdp = this.require(mdpId);
    if (!mdp.addressChanged) throw refused('INVALID_STATE', said('refuse.addressChange.nothingWaits'));
    delete mdp.addressChanged;
    this.staffSteps.note(mdpId, { act: 'addressSeen', ...(by ? { by } : {}), ...(mdp.address ? { address: mdp.address } : {}) }, now);
    this.mdps.set(mdp.mdpId, mdp);
    return mdp;
  }

  /**
   * 2026-12-10 (w6-hub round 4) — a member of staff asks a hub whose address changed to drop its own pin: the one-tap pin notice, in its
   * own language; who asked, in its staff history only. Refused before anything is written when no change waits, and when the hub has
   * dropped its own pin since the change. As a shop's (AgentService.askPin).
   */
  askPin(mdpId: string, by: string | undefined, now: number = Date.now()): Mdp {
    const mdp = this.require(mdpId);
    // 2026-12-10 (w6-hub round 5) — and refused when one of us asked less than a day ago, saying when.
    assertPinAskable(mdp.addressChanged, now);
    mdp.addressChanged = { ...mdp.addressChanged, pinAskedAt: new Date(now).toISOString() };
    this.staffSteps.note(mdpId, { act: 'pinAsked', ...(by ? { by } : {}), ...(mdp.address ? { address: mdp.address } : {}) }, now);
    this.mdps.set(mdp.mdpId, mdp);
    void this.events.publish(GlosEvent.Pudo.SitePinAsked, { kind: 'hub', did: mdp.did, mdpId: mdp.mdpId, why: 'addressChanged' } satisfies SitePinAskedTold, { source: 'pudo' }).catch(() => undefined);
    return mdp;
  }

  /** Refused unless the hub is still to send its papers: asked before the photographs are taken in. */
  assertCanSend(mdp: Mdp): void {
    const state = mdp.vetting?.state ?? 'draft';
    if (state === 'pending') throw refused('INVALID_STATE', said('refuse.mdp.papersPending'));
    if (state === 'approved') throw refused('INVALID_STATE', said('refuse.mdp.papersApproved'));
  }

  /**
   * A member of staff decides, having seen the papers. Approved: the hub works from now on. Refused: back to `draft`, with
   * the reason — required, because the hub is shown it — and the papers let go, so it sends a fresh set. The hub is told.
   */
  decidePapers(mdpId: string, approve: boolean, by: string, reason?: string, now: Date = new Date()): Mdp {
    const mdp = this.require(mdpId);
    if (mdp.vetting?.state !== 'pending') throw refused('INVALID_STATE', said('refuse.mdp.noPapersWaiting', { hub: mdp.name }));
    const at = now.toISOString();
    // The responsible person's ID photo goes with the decision, either way (the owner, 2026-11-01: "People's ID photos only" — as a driver's since 2026-10-30); approved, the licence and the
    // photos of the premises are the hub's record and are kept.
    // 2026-12-09 (w6-hub round 2) — A HUB GOES LIVE ON ITS EXACT PLACE, as a shop does (AgentService.decideKyc): drivers are sent to it.
    // A hub placed from its address is approved once it drops its own pin — asked before anything is written. Refusing is never held.
    if (approve && mdp.locatedBy === 'address') throw refused('APPROVAL_BLOCKED', said('refuse.mdp.approveNeedsPin'), { field: 'location' });
    // 2026-12-14 — a refusal's reason is asked before anything is deleted (it deleted the ID photo first, then refused for want of one).
    const why = approve ? undefined : reason?.trim();
    if (!approve && !why) throw refused('REASON_REQUIRED', said('refuse.mdp.refusalSaysWhy'));
    this.media?.dropCheckedPaper(mdp.vetting.papers?.idCopyRef);
    if (approve) {
      const papers = mdp.vetting.papers ? { ...mdp.vetting.papers, idCopyRef: undefined, idPhotoDeletedAt: at } : undefined;
      mdp.vetting = { state: 'approved', ...(papers ? { papers } : {}), approvedAt: at, approvedBy: by };
      this.core.upsert({ did: mdp.did, tier: 2, status: 'active', capabilities: ['pudo-mdp'], metadata: { zones: mdp.zones, by } });
    } else {
      // 2026-12-14 — refused, the licence and the photos of the premises are deleted too (data minimisation): nothing was decided on
      // them and the hub sends a fresh set. What stays is the reason and who refused.
      for (const ref of [mdp.vetting.papers?.licenceRef, ...(mdp.vetting.papers?.photoRefs ?? [])]) this.media?.dropRefusedPaper(ref);
      mdp.vetting = { state: 'draft', refusal: { reason: why!, at, by } };
    }
    this.mdps.set(mdp.mdpId, mdp);
    void this.events
      .publish(GlosEvent.Pudo.HubPapersDecided, { did: mdp.did, mdpId: mdp.mdpId, name: mdp.name, approved: approve, ...(approve ? {} : { reason: mdp.vetting.refusal?.reason }) }, { source: 'pudo' })
      .catch(() => undefined);
    return mdp;
  }

  /**
   * 2026-12-14 — THE PAPERS A HUB SENT, WHILE THEY WAIT FOR STAFF: its trading licence, the responsible person's ID and the photos
   * of its premises, in the order its row shows them. Nothing once staff have decided — as a shop's (AgentService.papersAwaitingDecision).
   */
  papersAwaitingDecision(mdpId: string): string[] {
    const mdp = this.require(mdpId);
    const p = mdp.vetting?.state === 'pending' ? mdp.vetting.papers : undefined;
    if (!p) return [];
    return [p.licenceRef, p.idCopyRef, ...(p.photoRefs ?? [])].filter((x): x is string => Boolean(x));
  }

  /** Hubs whose papers wait for a member of staff, the oldest first. */
  papersQueue(): Mdp[] {
    return [...this.mdps.values()].filter((m) => m.vetting?.state === 'pending').sort((a, b) => (a.vetting?.papers?.submittedAt ?? '').localeCompare(b.vetting?.papers?.submittedAt ?? ''));
  }

  /** The hubs that may work: what anybody but the hub itself and staff is shown, and all the network routes through. */
  approvedList(): Mdp[] {
    return this.list().filter((m) => this.isApproved(m));
  }

  /**
   * 2026-12-16 — A DECLARATION MISSING (E5): an approved hub whose country's law asks its owner's criminal record, and whose owner never
   * declared it (the country's tick list turned it on after the hub was let in). Never stopped for it: its owner is asked in the Hub app.
   */
  recordMissing(mdp: Mdp, now: number = Date.now()): boolean {
    if (!this.isApproved(mdp) || !criminalRecordAsked(this.countryOf(mdp), 'hub')) return false;
    // 2026-12-18 (L95 (5)) — or declared longer ago than the country re-checks (at sign-up, where it declared then): asked again.
    return !mdp.criminalRecordDeclared || this.recordAgain(mdp, now);
  }

  /** 2026-12-18 (L95 (5)) — declared, and the declaration is older than the country's `checkAgainMonths`: due again. */
  recordAgain(mdp: Mdp, now: number = Date.now()): boolean {
    return Boolean(mdp.criminalRecordDeclared) && recordDueAgain(this.countryOf(mdp), mdp.recordDeclaredAt ?? mdp.createdAt, now);
  }

  /**
   * 2026-12-18 (L95 (7)) — HELD FOR ITS OWNER'S DECLARATION: outstanding (never made, or due again) where its country turned off working
   * meanwhile. No new bag is sent to it and no new booking goes through it (takesNew); what stands on its floor goes on, as for a stop.
   */
  recordHeld(mdp: Mdp, now: number = Date.now()): boolean {
    return !recordKeepsWorking(this.countryOf(mdp)) && this.recordMissing(mdp, now);
  }

  /** Its owner declares it now, from the Hub app: only where its country asks it — anywhere else nothing is kept. */
  declareRecord(mdpId: string, now: number = Date.now()): Mdp {
    const mdp = this.require(mdpId);
    if (!criminalRecordAsked(this.countryOf(mdp), 'hub')) throw refused('INVALID_STATE', said('refuse.record.notAsked'));
    mdp.criminalRecordDeclared = true;
    mdp.recordDeclaredAt = new Date(now).toISOString();
    delete mdp.recordAskedAt;
    delete mdp.recordRemindedAt;
    this.mdps.set(mdpId, mdp);
    // 2026-12-18 (L95) — no longer held: the bags that waited for it go on now, as when a stop is lifted (and each minute anyway).
    this.letWaitingGo(now, mdpId);
    return mdp;
  }

  /** 2026-12-16 — RecordDeclarationService reminded its owner, once, 14 days after the ask. */
  noteRecordReminded(mdpId: string, now: number = Date.now()): void {
    const mdp = this.mdps.get(mdpId);
    if (!mdp) return;
    mdp.recordRemindedAt = new Date(now).toISOString();
    this.mdps.set(mdpId, mdp);
  }

  /** RecordDeclarationService asked its owner for it: once, kept so it is not asked again. */
  noteRecordAsked(mdpId: string, now: number = Date.now()): void {
    const mdp = this.mdps.get(mdpId);
    if (!mdp) return;
    mdp.recordAskedAt = new Date(now).toISOString();
    this.mdps.set(mdpId, mdp);
  }

  /**
   * The hub sets its own sort fee: public (nearby hubs compete on it), what senders are charged for each parcel it sorts,
   * and what it is paid for each (the user, 2026-10-26: "Its own fee"). Parcels already sold keep the fee they were sold
   * at. Written at once — it is money.
   */
  setPrice(mdpId: string, pricePerParcel: number, passOnFee?: number, now: number = Date.now()): Mdp {
    if (pricePerParcel < 0 || (passOnFee !== undefined && passOnFee < 0)) throw refused('AMOUNT_INVALID', said('refuse.mdp.priceNegative'));
    const mdp = this.require(mdpId);
    // 2026-11-12 — THE OWNER'S D3 (and D5): a hub sets its own sort and pass-on fees "up to a multiple of its country's list
    // figure (starting at 1.5 times); above that needs staff approval". A fee within the ceiling is its own at once; one above it
    // is kept as asked, its fee staying as it was, until a member of staff approves it.
    const ceiling = this.feeCeilingOf(mdp);
    const sort = Math.round(pricePerParcel * 100) / 100;
    const pass = passOnFee !== undefined ? Math.round(passOnFee * 100) / 100 : undefined;
    const asked: { pricePerParcel?: number; passOnFee?: number } = {};
    if (sort <= ceiling.sort) mdp.pricePerParcel = sort;
    else asked.pricePerParcel = sort;
    if (pass !== undefined) {
      if (pass <= ceiling.passOn) mdp.passOnFee = pass;
      else asked.passOnFee = pass;
    }
    // 2026-12-15 — receiving fees asked from the hub's bulk word (E3) keep waiting: this is its sort and pass-on fees only.
    const receiving = mdp.feeAsked?.receiving;
    if (asked.pricePerParcel !== undefined || asked.passOnFee !== undefined) {
      mdp.feeAsked = { ...asked, ...(receiving ? { receiving } : {}), at: new Date(now).toISOString() };
      delete mdp.feeRefused;
    } else if (receiving) mdp.feeAsked = { receiving, at: mdp.feeAsked!.at };
    else delete mdp.feeAsked;
    this.mdps.set(mdp.mdpId, mdp);
    return mdp;
  }

  /**
   * WHAT A HUB IS PAID TO SORT A PARCEL: its own fee, in its own money — the one it advertised when the parcel was sold,
   * which is what the store paid for; its fee now where the parcel was never sold through this hub (sent another way
   * since, or sold before fees were kept per stop), or where the hub's money has changed since.
   */
  /**
   * 2026-11-06 — sent another way than its plan by whoever holds it — a store's or a business's own place — with the reason
   * said: the step and the reason kept on its plan, where it is heading kept until it arrives (RouteKeeper.leave).
   */
  sendAnotherWay(parcel: Parcel, to: string, by: string, said: OffPlanSaid): void {
    this.routeKeeper?.leave(parcel, to, by, said);
  }

  /**
   * 2026-11-12 — THE CEILING ON A HUB'S FEES (the owner's D3): its country's list figures times its company's multiple.
   */
  feeCeilingOf(mdp: Mdp): { sort: number; passOn: number; multiple: number; listSort: number; listPassOn: number; receiving: Record<HubUnitKind, number>; listReceiving: Record<HubUnitKind, number> } {
    const entityId = this.entityIdOrNone(mdp);
    // 2026-11-20 — no company of ours here: the partner's own list, where a partner contracts and pays (3a).
    const list = this.entities.amountsFor(entityId ?? this.partners?.ratesEntityAt(this.countryOf(mdp)));
    const multiple = this.entities.hubFeeCeilingFor(entityId);
    const round2 = (n: number) => Math.round(n * 100) / 100;
    // 2026-12-15 — and for each kind of unit it takes in from a store (E3): the same multiple of the list's figure for that kind.
    const listReceiving = Object.fromEntries(HUB_UNIT_KINDS.map((k) => [k, list[RECEIVING_AMOUNT_KEYS[k]]])) as Record<HubUnitKind, number>;
    const receiving = Object.fromEntries(HUB_UNIT_KINDS.map((k) => [k, round2(listReceiving[k] * multiple)])) as Record<HubUnitKind, number>;
    return { sort: round2(list.mdpSortFee * multiple), passOn: round2(list.mdpPassOnFee * multiple), multiple, listSort: list.mdpSortFee, listPassOn: list.mdpPassOnFee, receiving, listReceiving };
  }

  /** Hubs that asked for fees above the ceiling, waiting for staff, the oldest first. */
  feesAsked(): Mdp[] {
    return [...this.mdps.values()].filter((m) => m.feeAsked).sort((a, b) => a.feeAsked!.at.localeCompare(b.feeAsked!.at));
  }

  /**
   * A member of staff decides fees a hub asked for above the ceiling: approved, they are its fees from now; refused, with why,
   * its fees stay as they were. The hub is told by a bell notice.
   */
  decideFees(mdpId: string, approve: boolean, by: string, reason?: string, now: number = Date.now()): Mdp {
    const mdp = this.require(mdpId);
    const asked = mdp.feeAsked;
    if (!asked) throw refused('INVALID_STATE', said('refuse.mdp.noFeeAsk', { hub: mdp.name }));
    if (!approve && !reason?.trim()) throw refused('FIELD_REQUIRED', said('refuse.mdp.sayWhy'), { field: 'reason' });
    // 2026-12-15 — receiving fees asked (E3) go in force where the hub keeps its bulk word; refused, they stay as they were.
    const receivingAsked = asked.receiving && Object.keys(asked.receiving).length ? (asked.receiving as Partial<Record<HubUnitKind, number>>) : undefined;
    if (approve) {
      if (asked.pricePerParcel !== undefined) mdp.pricePerParcel = asked.pricePerParcel;
      if (asked.passOnFee !== undefined) mdp.passOnFee = asked.passOnFee;
      if (receivingAsked) this.receiving?.apply(mdpId, receivingAsked);
    } else mdp.feeRefused = { by, reason: reason!.trim(), at: new Date(now).toISOString() };
    delete mdp.feeAsked;
    this.mdps.set(mdpId, mdp);
    if (this.notifications) {
      // 2026-11-27 — each fee a sum in the hub's own currency, written the reader's way (the English as before).
      const fee = (n: number) => money(String(n), n, this.currencyOf(mdp));
      const hubFees: Said | '' =
        asked.pricePerParcel !== undefined && asked.passOnFee !== undefined
          ? said('mdp.fees.both', { sort: fee(asked.pricePerParcel), passOn: fee(asked.passOnFee) })
          : asked.pricePerParcel !== undefined
            ? said('mdp.fees.sort', { sort: fee(asked.pricePerParcel) })
            : asked.passOnFee !== undefined
              ? said('mdp.fees.passOn', { passOn: fee(asked.passOnFee) })
              : '';
      // 2026-12-15 — and each receiving fee asked, per kind of unit, after them (E3): "…, and a receiving fee of KES 200.00 for 1 pallet".
      const parts: Said[] = [
        ...(hubFees ? [hubFees] : []),
        ...HUB_UNIT_KINDS.filter((k) => receivingAsked?.[k] !== undefined).map((k) => said('mdp.fees.receiving', { fee: fee(receivingAsked![k]!), unit: said(`hubArrival.unit.${k}`, { n: 1 }) })),
      ];
      const what: Said | '' = parts.reduce<Said | ''>((before, next) => (before ? said('mdp.fees.also', { before, next }) : next), '');
      void this.notifications
        .notify(mdp.did, {
          kind: 'hub_fees',
          ...(approve
            ? noticeOf(said('mdp.feesApproved.title'), said('mdp.feesApproved.body', { what }))
            : noticeOf(said('mdp.feesRefused.title'), said('mdp.feesRefused.body', { what, reason: reason!.trim() }))),
          link: '/',
          tag: `hub-fees:${mdpId}:${asked.at}`,
          data: { mdpId },
        })
        .catch(() => undefined);
    }
    return mdp;
  }

  /** 2026-11-12 — what a whole bag passed on unopened pays this hub (D5): its own fee, else its country's list figure. */
  passOnFeeOf(mdp: Mdp): number {
    return mdp.passOnFee ?? this.entities.amountsFor(this.entityIdOrNone(mdp)).mdpPassOnFee;
  }

  /**
   * 2026-12-15 — WHAT A WHOLE BAG PASSED ON UNOPENED PAYS THIS HUB (E4; the owner: "per recommendation"): its fee as the bag's parcels
   * were sold — held, as its sort fee is (sortPayOf). Its parcels were sold with its fee for a bag in their price (Parcel.passOnFees);
   * where they were sold at different fees — it changed its fee between their sales — each counts for the part of the bag it takes.
   * A parcel sold without this hub's fee (before fees were held, sent another way since, or the hub's money changed) counts at its
   * fee now. An empty bag: its fee now.
   */
  passOnPayOf(mdp: Mdp, parcels: Array<Pick<Parcel, 'passOnFees' | 'size'>>): number {
    const now = this.passOnFeeOf(mdp);
    const currency = this.currencyOf(mdp);
    let units = 0;
    let sum = 0;
    for (const p of parcels) {
      const held = p.passOnFees?.find((f) => f.id === mdp.mdpId && f.currency === currency);
      const u = SIZE_UNITS[p.size] ?? 1;
      units += u;
      sum += u * (held ? held.perBag : now);
    }
    return units > 0 ? Math.round((sum / units) * 100) / 100 : now;
  }

  sortPayOf(mdp: Mdp, parcel: Pick<Parcel, 'stopFees'>): number {
    const sold = parcel.stopFees?.find((s) => s.type === 'mdp' && s.id === mdp.mdpId);
    return sold && sold.currency === this.currencyOf(mdp) ? sold.fee : mdp.pricePerParcel;
  }

  // --- its space (2026-11-02, the owner: "shouldn't a hub also declare its space?") ---

  /**
   * THE HUB'S OWNER SAYS ITS SPACE: how many bags can stand on its floor at once, and how many parcels it sorts in a day. Its
   * own word, as its fee is — its people read it and staff change nothing in its name (the controller says who). Bags held
   * for room here go on at once where the new number makes room for them.
   */
  setSpace(mdpId: string, input: { bagPlaces: number; sortPerDay: number }, now: number = Date.now()): HubSpaceView {
    const wrong = spaceProblem(input.bagPlaces, input.sortPerDay);
    if (wrong) throw refused('INVALID_INPUT', wrong.said, { field: wrong.field });
    const mdp = this.require(mdpId);
    mdp.bagPlaces = input.bagPlaces;
    mdp.sortPerDay = input.sortPerDay;
    mdp.spaceSaidAt = new Date(now).toISOString();
    this.mdps.set(mdp.mdpId, mdp);
    this.letWaitingGo(now, mdp.mdpId);
    return this.spaceOf(mdp, now);
  }

  /** 2026-11-13 — its tools (site-tools.ts), the whole set as the hub says it now; kept with who said it and what changed. */
  setTools(mdpId: string, input: SiteToolsInput, by: string, now: number = Date.now()): SiteToolsView {
    const mdp = this.require(mdpId);
    const made = buildSiteTools(input, { country: this.countryOf(mdp), before: mdp.tools, beforeEquipment: mdp.equipment, by, now, adoptCertificate: (ref) => Boolean(this.media?.adopt(ref, mdp.did, { type: 'hub', id: mdp.mdpId }, 'kyc_licence')) });
    mdp.tools = made.tools;
    mdp.equipment = made.equipment;
    this.mdps.set(mdp.mdpId, mdp);
    return this.toolsOf(mdp, now);
  }

  toolsOf(mdp: Mdp, now: number = Date.now()): SiteToolsView {
    return siteToolsView(mdp.equipment ?? ['MAN'], mdp.tools, this.countryOf(mdp), now);
  }

  // --- bay names (2026-12-08, hub plan part 1: "each next stop gets a short place name the hub chooses") ---

  /** The bay this hub's owner named for a next stop, or nothing. */
  bayOf(mdp: Pick<Mdp, 'stopBays'>, nextStopId: string | undefined): string | undefined {
    return nextStopId ? mdp.stopBays?.[nextStopId] : undefined;
  }

  /** A next stop's name and kind — a hub or a shop — or nothing where it is neither. */
  private stopNamed(id: string): { label: string; kind: 'mdp' | 'pudo' } | undefined {
    const hub = this.mdps.get(id);
    if (hub) return { label: hub.name, kind: 'mdp' };
    const shop = this.agents.find(id);
    return shop ? { label: shop.shopName, kind: 'pudo' } : undefined;
  }

  /**
   * ITS NEXT STOPS, EACH WITH ITS BAY: those it has bags for on its floor now (not the bags that came in to it), and those its
   * owner named a bay for. Named bays first, in their order as said ("Bay 2" before "Bay 10"); then the rest by name.
   */
  baysOf(mdpId: string): HubBaysView {
    const mdp = this.require(mdpId);
    const bags = new Map<string, number>();
    for (const t of this.totes.list({ locationId: mdpId })) {
      const to = t.destinationNodeId;
      if (!to || to === mdpId || t.status === 'free') continue;
      bags.set(to, (bags.get(to) ?? 0) + 1);
    }
    const ids = new Set([...bags.keys(), ...Object.keys(mdp.stopBays ?? {})]);
    const stops: HubBayView[] = [];
    for (const id of ids) {
      const named = this.stopNamed(id) ?? { label: id, kind: 'pudo' as const };
      const bay = this.bayOf(mdp, id);
      stops.push({ nextStopId: id, label: named.label, kind: named.kind, ...(bay ? { bay } : {}), bags: bags.get(id) ?? 0 });
    }
    const order = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    stops.sort((a, b) => (a.bay && b.bay ? order.compare(a.bay, b.bay) : a.bay ? -1 : b.bay ? 1 : order.compare(a.label, b.label)));
    return { mdpId, stops };
  }

  /**
   * 2026-12-08 — THE HUB'S SORT TABLE, FOR ITS PHONE TO KEEP (hub plan part 2; the owner, D2: "Yes, thin + standard"): what a
   * sort would answer for each parcel on its floor and in each bag coming in, read now — so with no signal the phone answers
   * from it, keeps the sort, and the server checks it when the signal is back (sortParcel's `kept`). Reads only: nothing is
   * counted, charged, planned or noted, as a sort does. A parcel a sort would refuse or set aside is said `aside`; whatever a
   * table cannot know (a shop closed since, a bag that will not take its cargo) the server says on the kept sort, as a move.
   */
  sortTableOf(mdpId: string, now: number = Date.now()): HubSortTable {
    const hub = this.require(mdpId);
    const counterDid = hub.counter?.agentDid;
    const bins = new Set(this.throughBinsOf(mdpId, now).map((b) => b.mdpId));
    const stops = new Map<string, HubSortStop>();
    const stopOf = (id: string, kind: 'mdp' | 'pudo', label: string) => {
      if (stops.has(id)) return;
      const bay = this.bayOf(hub, id);
      stops.set(id, { id, label, kind: id === counterDid ? 'counter' : kind, ...(bay ? { bay } : {}) });
    };
    const target = (parcel: Parcel, ahead: boolean): HubSortParcel => {
      const units = SIZE_UNITS[parcel.size] ?? 1;
      const aside = { parcelId: parcel.parcelId, units, aside: true };
      if (parcel.held || parcel.status === 'Returned' || parcel.doorHold || !parcel.destAgentDid) return aside;
      try {
        this.parcels.refuseIfForCarrier(parcel, mdpId);
        const next = this.routeKeeper?.sortTarget(parcel, mdpId, ahead) ?? this.nextHop(hub, parcel.destZone, parcel.destAgentDid, now);
        stopOf(next.id, next.type, next.label);
        if (next.id === counterDid) return { parcelId: parcel.parcelId, units, to: next.id };
        const far = this.lastHubOf(parcel);
        const through = next.type === 'mdp' && far && far !== next.id && bins.has(far) ? far : undefined;
        return { parcelId: parcel.parcelId, units, to: next.id, ...(through ? { through } : {}) };
      } catch {
        return aside; // a sort would refuse it: set aside until the server can say
      }
    };
    const bagCodes = new Map<string, string>();
    const bags: HubSortBag[] = [];
    for (const t of this.totes.list({ locationId: mdpId, status: 'filling' })) {
      bagCodes.set(t.toteId, t.code);
      if (t.closureId || !t.destinationNodeId || t.destinationNodeId === mdpId) continue;
      const named = this.stopNamed(t.destinationNodeId);
      if (named) stopOf(t.destinationNodeId, named.kind, named.label);
      bags.push({ code: t.code, toteId: t.toteId, to: t.destinationNodeId, ...(t.throughTo ? { through: t.throughTo } : {}), units: t.unitsUsed, ...(t.capacityUnits ? { capacity: capacityOf(t) } : {}) });
    }
    const parcels: HubSortParcel[] = [];
    let cut = false;
    const put = (p: HubSortParcel) => (parcels.length < SORT_TABLE_MOST ? parcels.push(p) : (cut = true));
    for (const p of this.parcels.atHub(mdpId, 'At_MDP')) {
      const inBag = p.toteId ? bagCodes.get(p.toteId) : undefined;
      if (p.toteId) {
        if (inBag) put({ parcelId: p.parcelId, units: SIZE_UNITS[p.size] ?? 1, inBag });
        continue;
      }
      put(target(p, false));
    }
    const hubCountry = this.countryOf(hub);
    const coming: HubSortComing[] = [];
    for (const t of this.totes.boundTo(mdpId)) {
      if (!comingHere(t, mdpId)) continue;
      const closure = this.closures.current(t);
      const origin = this.originOf(t);
      const fromCountry = origin && this.transfers?.crosses(origin.country, hubCountry) ? origin.country : undefined;
      const passesOn = Boolean(t.throughTo && t.throughTo !== mdpId);
      coming.push({ code: t.code, toteId: t.toteId, ...(closure ? { closedWith: closure.kind } : {}), ...(fromCountry ? { fromCountry } : {}), ...(passesOn ? { passesOn } : {}), parcels: passesOn ? [] : [...t.parcels] });
      if (passesOn) continue;
      for (const id of t.parcels) {
        try {
          put(target(this.parcels.get(id), true));
        } catch {
          // a parcel the bag lists and the store does not
        }
      }
    }
    return { mdpId, at: new Date(now).toISOString(), capacity: BAG_CAPACITY_UNITS, stops: [...stops.values()], bags, parcels, coming, ...(cut ? { cut } : {}) };
  }

  /**
   * ITS OWNER NAMES THE BAY FOR A NEXT STOP — a number or a word, as it is painted or hung there ("Bay 4", "Door 2"); never two
   * stops in one bay. An empty name takes the bay's name away. Refused before anything is written.
   */
  setBay(mdpId: string, nextStopId: string, name: string): HubBaysView {
    const mdp = this.require(mdpId);
    const bay = name.trim().replace(/\s+/g, ' ');
    if (nextStopId === mdpId || !this.stopNamed(nextStopId)) throw refused('NOT_FOUND', said('refuse.mdp.bayNoSuchStop'), { field: 'nextStopId' });
    if (bay && !BAY_NAME.test(bay)) throw refused('VALIDATION_FAILED', said('refuse.mdp.bayName', { most: BAY_NAME_MOST }), { field: 'name' });
    const taken = bay ? Object.entries(mdp.stopBays ?? {}).find(([id, b]) => id !== nextStopId && b.toLowerCase() === bay.toLowerCase()) : undefined;
    if (taken) throw refused('CONFLICT', said('refuse.mdp.bayTaken', { bay, stop: this.stopNamed(taken[0])?.label ?? taken[0] }), { field: 'name' });
    const next = { ...(mdp.stopBays ?? {}) };
    if (bay) next[nextStopId] = bay;
    else delete next[nextStopId];
    mdp.stopBays = Object.keys(next).length ? next : undefined;
    this.mdps.set(mdp.mdpId, mdp);
    return this.baysOf(mdpId);
  }

  // --- out on time (2026-12-08, hub plan part 5; the owner, D9: "a" — cut-offs per next stop and weekday, required at a sort centre) ---

  /** What the cut-off sweep did for each hub's stop today: told before it, closed at it (key: hub|stop). */
  private readonly cutOffDays = new PersistentMap<string, CutOffDone & { day: string }>('pudo-hub-cut-off-days');

  /**
   * The hub's clock: its country's, where its country keeps one. 2026-12-10 — where it keeps several, the one its pin is clearly
   * nearest (hub-clock.ts); none where the pin lies between two. 2026-12-10 — its owner's choice first, while it is one of its
   * country's clocks. Every hub path reads its clock here.
   */
  clockOfHub(mdp: Mdp, now: number = Date.now()): string | undefined {
    return hubClockOf(this.countryOf(mdp), mdp.location, now, mdp.timeZone);
  }

  /**
   * 2026-12-10 — THE HUB'S OWNER CHOOSES ITS CLOCK (the coordinator, by common practice: as a device asks its time zone): one of its
   * own country's places, where that country keeps more than one clock. Kept on the hub and read before its pin. What was recorded
   * stays as recorded: a cut-off already done today stays done.
   */
  setHubClock(mdpId: string, zone: string, now: number = Date.now()): HubCutOffsView {
    const mdp = this.require(mdpId);
    const z = (zone ?? '').trim();
    if (!isHubClockChoice(this.countryOf(mdp), z, now)) throw refused('VALIDATION_FAILED', said('refuse.mdp.clockNotOfCountry'), { field: 'timeZone' });
    mdp.timeZone = z;
    // A new choice: a notice about an earlier one no longer valid is behind it.
    delete mdp.clockLostTold;
    this.mdps.set(mdp.mdpId, mdp);
    return this.cutOffsOf(mdpId, now);
  }

  /**
   * 2026-12-10 — A CLOCK CHOICE NO LONGER VALID (gap 3; the coordinator): a new release of the time-zone database can merge, move
   * or end a country's clocks, and an owner's choice is then no longer one of its country's — the hub goes by its pin, or by none,
   * and its owner would not know. Each hub so left is told, once for that choice, in its owner's language, with the way to choose
   * again one tap away. A choice valid again forgets the notice; the owner's new choice too (setHubClock). The choice itself is
   * kept: it is the owner's record, read again should it be valid again. Run by HubClockSweeper. The hubs told.
   */
  tellLostClocks(now: number = Date.now()): string[] {
    const told: string[] = [];
    for (const mdp of this.list()) {
      if (!mdp.timeZone) continue;
      if (isHubClockChoice(this.countryOf(mdp), mdp.timeZone, now)) {
        if (mdp.clockLostTold) {
          delete mdp.clockLostTold;
          this.mdps.set(mdp.mdpId, mdp);
        }
        continue;
      }
      if (mdp.clockLostTold === mdp.timeZone) continue;
      mdp.clockLostTold = mdp.timeZone;
      this.mdps.set(mdp.mdpId, mdp);
      told.push(mdp.mdpId);
      void this.events.publish(GlosEvent.Pudo.HubClockLost, { did: mdp.did, mdpId: mdp.mdpId, zone: mdp.timeZone } satisfies HubClockLostTold, { source: 'pudo' }).catch(() => undefined);
    }
    return told;
  }

  /**
   * 2026-12-10 — THE HOUR A HUB'S WALL SCREENS TAKE A NEW VERSION (the coordinator: the automatic lull stays the default; the owner may
   * fix an hour): 0–23 on the hub's clock, or none (null) to leave it to the screens. Said by its owner (wall-screen.controller.ts).
   */
  setWallReloadHour(mdpId: string, hour: number | null): Mdp {
    const mdp = this.require(mdpId);
    if (hour !== null && !(Number.isInteger(hour) && hour >= 0 && hour <= 23)) throw refused('VALIDATION_FAILED', said('refuse.wallScreen.hour'), { field: 'hour' });
    if (hour === null) delete mdp.wallReloadHour;
    else mdp.wallReloadHour = hour;
    this.mdps.set(mdp.mdpId, mdp);
    return mdp;
  }

  /**
   * A HUB'S CUT-OFF TIMES, BY NEXT STOP: the stops it has bags for or a bay named for, and those with a cut-off; each with its
   * days, its next cut-off on the hub's clock (and whether that is within the half hour: close the bags now), and the bags filling
   * for it. A sort centre must have them; one with none is `missing`, said plainly on its Home screen.
   */
  cutOffsOf(mdpId: string, now: number = Date.now()): HubCutOffsView {
    const mdp = this.require(mdpId);
    const zone = this.clockOfHub(mdp, now);
    const cutOffs = mdp.cutOffs ?? {};
    const filling = this.totes.list({ locationId: mdpId, status: 'filling' });
    const stops: HubCutOffStop[] = [];
    const listed = this.baysOf(mdpId).stops;
    const ids = new Set([...listed.map((s) => s.nextStopId), ...Object.keys(cutOffs)]);
    for (const id of ids) {
      const known = listed.find((s) => s.nextStopId === id);
      const named = known ?? { label: this.stopNamed(id)?.label ?? id, kind: this.stopNamed(id)?.kind ?? ('pudo' as const) };
      const bay = this.bayOf(mdp, id);
      const week = cutOffs[id];
      const next = zone ? nextCutOff(week, zone, now) : undefined;
      const bags = filling.filter((t) => t.destinationNodeId === id && t.parcels.length);
      const days: HubCutOffDays = {};
      for (const d of WEEKDAYS) if (week?.[d]) days[d] = week[d];
      stops.push({
        nextStopId: id,
        label: named.label,
        kind: named.kind,
        ...(bay ? { bay } : {}),
        days,
        ...(next ? { next: { day: next.day, weekday: next.weekday, clock: next.clock, at: new Date(next.at).toISOString(), ...(next.at - now <= CUT_OFF_TELL_MIN * 60_000 ? { soon: true } : {}) } } : {}),
        bags: bags.length,
        parcels: bags.reduce((n, t) => n + t.parcels.length, 0),
      });
    }
    const required = this.levelOf(mdpId).level === 'sort_centre';
    const any = Object.values(cutOffs).some((w) => Object.keys(w).length);
    // 2026-12-10 — where its clock comes from, and the clocks its owner may choose from where its country keeps several.
    const from = hubClockReading(this.countryOf(mdp), mdp.location, now, mdp.timeZone).from;
    const clocks = hubClockChoices(this.countryOf(mdp), now).map((z) => ({ zone: z, now: clockAt(now, z).clock }));
    return {
      mdpId,
      ...(zone ? { zone, zoneName: zoneName(zone, now), ...(from ? { clockFrom: from } : {}) } : {}),
      ...(clocks.length ? { clocks } : {}),
      required,
      missing: required && !any,
      stops,
    };
  }

  /**
   * ITS OWNER SAYS A NEXT STOP'S CUT-OFFS FOR THE WEEK, whole: a day left out or empty has none. Refused before anything is written:
   * a stop that is not one, a hub whose clock cannot be said. A time already passed today is not acted on today — the floor is not
   * closed under the hands of the person setting it.
   */
  setCutOffs(mdpId: string, nextStopId: string, days: Partial<Record<(typeof WEEKDAYS)[number], string>>, now: number = Date.now()): HubCutOffsView {
    const mdp = this.require(mdpId);
    if (nextStopId === mdpId || !this.stopNamed(nextStopId)) throw refused('NOT_FOUND', said('refuse.mdp.cutOffNoSuchStop'), { field: 'nextStopId' });
    const zone = this.clockOfHub(mdp, now);
    if (!zone) throw refused('INVALID_STATE', said('refuse.mdp.cutOffNoClock'));
    const week: CutOffWeek = {};
    for (const d of WEEKDAYS) {
      const v = (days[d] ?? '').trim();
      if (!v) continue;
      if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) throw refused('VALIDATION_FAILED', said('refuse.mdp.cutOffClock'), { field: `days.${d}` });
      week[d] = v;
    }
    const all = { ...(mdp.cutOffs ?? {}) };
    if (Object.keys(week).length) all[nextStopId] = week;
    else delete all[nextStopId];
    mdp.cutOffs = Object.keys(all).length ? all : undefined;
    this.mdps.set(mdp.mdpId, mdp);
    const today = cutOffOn(week, zone, clockAt(now, zone).day);
    if (today && now >= today.at) this.cutOffDays.set(`${mdpId}|${nextStopId}`, { day: today.day, told: true, closed: true });
    return this.cutOffsOf(mdpId, now);
  }

  /**
   * THE CUT-OFF SWEEP (HubCutOffSweeper, every minute; only hubs with cut-offs are read). For each stop: in the half hour before
   * today's cut-off the hub is told once, in its bell, to close the bags for that stop; at it, the bags filling for that stop go
   * to drivers, full or not — as a bag full or 24 hours old does (offerBag: to a hub with room, and open when the driver gets
   * there). A bag holding parcels handed over here from another country leaves only on a coded seal a person puts on: it is not
   * closed by itself, and the hub is told so. Without cut-offs nothing changes.
   */
  sweepCutOffs(now: number = Date.now()): { told: string[]; offered: string[]; sealFirst: string[] } {
    const told: string[] = [];
    const offered: string[] = [];
    const sealFirst: string[] = [];
    for (const mdp of this.mdps.values()) {
      if (!mdp.cutOffs) continue;
      const zone = this.clockOfHub(mdp, now);
      if (!zone) continue;
      for (const [stop, week] of Object.entries(mdp.cutOffs)) {
        const key = `${mdp.mdpId}|${stop}`;
        const day = clockAt(now, zone).day;
        const kept = this.cutOffDays.get(key);
        const done = kept?.day === day ? kept : undefined;
        const act = cutOffAct(week, zone, now, done);
        if (!act) continue;
        const bags = this.totes.list({ locationId: mdp.mdpId, status: 'filling' }).filter((t) => t.destinationNodeId === stop && !t.held && t.parcels.length);
        if (act.act === 'tell') {
          // 2026-12-08 — told, and kept as told, only with bags filling for the stop: one that starts filling within the half
          // hour is told then (a part 5 follow-up).
          if (bags.length) {
            this.cutOffDays.set(key, { ...(done ?? {}), day, told: true });
            this.tellCutOff(mdp, stop, act, bags);
            told.push(key);
          }
          continue;
        }
        this.cutOffDays.set(key, { ...(done ?? {}), day, told: true, closed: true });
        const { close, tell } = bagsAtCutOff(bags, (b) => Boolean(this.transfers?.needsCodedSeal(mdp.mdpId, b.parcels)));
        for (const b of close) {
          this.totes.markAvailable(b.code, new Date(now).toISOString());
          this.offerBag(b.code, 'cut_off', now);
          offered.push(b.code);
        }
        for (const b of tell) {
          this.tellSealFirst(mdp, stop, act, b);
          sealFirst.push(b.code);
        }
      }
    }
    return { told, offered, sealFirst };
  }

  /** The stop's name as the hub's floor reads it: its name, and its bay where one is named. */
  private stopSaid(mdp: Mdp, stop: string): string {
    const label = this.stopNamed(stop)?.label ?? stop;
    const bay = this.bayOf(mdp, stop);
    return bay ? `${label} (${bay})` : label;
  }

  /** Half an hour before a cut-off: the hub told, once, to close the bags for that stop. One tap opens its bags (Load). */
  private tellCutOff(mdp: Mdp, stop: string, act: CutOffAct, bags: Tote[]): void {
    const parcels = bags.reduce((n, t) => n + t.parcels.length, 0);
    void this.notifications
      ?.notify(mdp.did, {
        kind: 'hub_cut_off',
        ...noticeOf(said('mdp.cutOffSoon.title', { stop: this.stopSaid(mdp, stop), clock: act.clock }), said('mdp.cutOffSoon.body', { stop: this.stopSaid(mdp, stop), clock: act.clock, bags: bags.length, parcels })),
        link: '/?go=load',
        tag: `cut-off:${mdp.mdpId}:${stop}:${act.day}`,
        data: { mdpId: mdp.mdpId, nextStopId: stop, at: new Date(act.at).toISOString() },
      })
      .catch(() => undefined);
  }

  /** At a cut-off, a bag that leaves only on a coded seal: not sent by itself; the hub told to close it with one. */
  private tellSealFirst(mdp: Mdp, stop: string, act: CutOffAct, bag: Tote): void {
    void this.notifications
      ?.notify(mdp.did, {
        kind: 'hub_cut_off',
        ...noticeOf(said('mdp.cutOffSeal.title', { code: bag.code }), said('mdp.cutOffSeal.body', { code: bag.code, stop: this.stopSaid(mdp, stop), clock: act.clock })),
        link: '/?go=load',
        tag: `cut-off-seal:${bag.code}:${act.day}`,
        data: { mdpId: mdp.mdpId, code: bag.code, nextStopId: stop },
      })
      .catch(() => undefined);
  }

  /** A moment as the hub's clock shows it, for a notice: said in each reader's language, on the hub's clock. */
  private momentOnHubClock(hub: Mdp, at: number): SayValue {
    const zone = this.clockOfHub(hub, at) ?? 'UTC';
    const here = clockAt(at, zone);
    return momentAt(`${here.day} ${here.clock}`, new Date(at).toISOString(), zone);
  }

  /** 2026-12-08 — the hours a hub keeps (HubContactService registers them: it sits above this service). */
  private openingHoursOf?: (mdpId: string, at?: number) => SiteWeek | undefined;

  registerOpeningHours(fn: (mdpId: string, at?: number) => SiteWeek | undefined): void {
    this.openingHoursOf = fn;
  }

  /**
   * 2026-12-08 — OPENING HOURS USED (hub plan part 5): when a driver offered this bag now would reach the hub, is it closed? Then
   * when it opens next. Nothing where it will be open, keeps no hours, or has no clock that can be said.
   */
  private shutWhenReached(hub: Mdp, tote: Tote, now: number): number | undefined {
    const arrive = now + minutesToReach(this.pinOfPlace(tote.locationId), hub.location) * 60_000;
    // 2026-12-24 — its hours as they count when the driver gets there: until later on the one day it said "open longer".
    const week = this.openingHoursOf?.(hub.mdpId, arrive);
    if (!week) return undefined;
    return shutOnArrival(week, this.clockOfHub(hub, now), arrive)?.opensAt;
  }

  /**
   * 2026-12-08 — A HUB'S LEVEL (hub plan part 3, D1): worked out from what it declares and the people it has, never typed.
   * The owner counts as one person, beside the people they added.
   */
  levelOf(mdpId: string): HubLevelView {
    const mdp = this.require(mdpId);
    const people = 1 + (this.peopleOf?.(mdp.did) ?? 0);
    const doors = mdp.doors ?? DOORS_MIN;
    const sortPerDay = typeof mdp.sortPerDay === 'number' ? mdp.sortPerDay : undefined;
    const level = hubLevelOf({ sortPerDay, people, doors });
    // 2026-12-08 — hub plan part 4 (D4, D5 as recommended): required at a sort centre, switched on by its owner below.
    const required = level === 'sort_centre';
    return {
      mdpId,
      level,
      ...(sortPerDay !== undefined ? { sortPerDay } : {}),
      people,
      // 2026-12-08 — how many people it may add at this level (hub plan part 7, D7).
      peopleMost: HUB_MOST_PEOPLE[level],
      doors,
      bagUnits: this.bagUnitsOf(mdp),
      bagUnitsMin: BAG_CAPACITY_UNITS,
      bagUnitsMax: this.bagUnitsMaxOf(mdp),
      checkIn: required || Boolean(mdp.features?.checkIn),
      checkInRequired: required,
      putToBag: required || Boolean(mdp.features?.putToBag),
      putToBagRequired: required,
    };
  }

  /** 2026-12-08 — hub plan part 4: whether this hub checks each parcel out of a received bag (D4), and confirms each sort (D5). */
  checksOf(mdp: Mdp): { checkIn: boolean; putToBag: boolean } {
    const l = this.levelOf(mdp.mdpId);
    return { checkIn: l.checkIn, putToBag: l.putToBag };
  }

  /** 2026-12-08 — a hub's bags being checked in, and those checked in the last day (hub plan part 4, D4). */
  checkInsOf(mdpId: string, now: number = Date.now()): HubCheckInsView {
    this.require(mdpId);
    const all = this.checkIns?.of(mdpId, now) ?? { open: [], closed: [] };
    return { mdpId, open: all.open.map(checkInView), closed: all.closed.map(checkInView) };
  }

  /** One parcel scanned out of a bag being checked in. Short or extra, once closed, is told to whoever closed the bag. */
  checkInScan(mdpId: string, code: string, parcelId: string, byName: string | undefined, now: number = Date.now()): HubCheckInScanView {
    const mdp = this.require(mdpId);
    if (!this.checkIns) throw refused('NOT_FOUND', said('refuse.mdp.checkInNoneOpen', { code }));
    const r = this.checkIns.scan(mdpId, code, parcelId, byName?.trim() || mdp.name, now);
    return { found: r.found, checkIn: checkInView(r.checkIn) };
  }

  /** The hub closes a bag's check-in: what was listed and never scanned is short; the bag's closer is told what was short or extra. */
  checkInClose(mdpId: string, code: string, byName: string | undefined, now: number = Date.now()): HubCheckInView {
    const mdp = this.require(mdpId);
    if (!this.checkIns) throw refused('NOT_FOUND', said('refuse.mdp.checkInNoneOpen', { code }));
    const c = this.checkIns.close(mdpId, code, byName?.trim() || mdp.name, now);
    this.tellCloser(mdp, c);
    return checkInView(c);
  }

  /**
   * What a check-in found, told to the shop or hub that closed the bag, there and then: what was short and what was extra, by
   * number. Reported, not judged (L82): it says what was found, never whose fault it is. Nothing to tell where nothing was off.
   */
  private tellCloser(mdp: Mdp, c: BagCheckIn): void {
    const short = c.short?.length ?? 0;
    const extra = c.extra.length;
    // 2026-12-08 — and the driver who carried it, of what was short (the owner on L82: "Both the driver and the hub that closed
    // should be notified of the missing parcel but the hub should answer for it"): what was found, blaming nobody.
    if (c.carriedBy && short) {
      void this.notifications
        ?.notify(c.carriedBy, {
          kind: 'bag_check_in',
          ...noticeOf(said('mdp.checkInShortDriver.title', { code: c.code }), said('mdp.checkInShortDriver.body', { code: c.code, hub: mdp.name, short, shortList: (c.short ?? []).slice(0, 10).join(', ') })),
          tag: `check-in-driver:${c.checkInId}`,
          data: { code: c.code, mdpId: mdp.mdpId },
        })
        .catch(() => undefined);
    }
    if (!c.closedBy?.did || (!short && !extra)) return;
    void this.notifications
      ?.notify(c.closedBy.did, {
        kind: 'bag_check_in',
        ...noticeOf(said('mdp.checkInOff.title', { code: c.code }), said('mdp.checkInOff.body', { hub: mdp.name, short, extra, shortList: (c.short ?? []).slice(0, 10).join(', ') || '—', extraList: c.extra.slice(0, 10).join(', ') || '—' })),
        tag: `check-in:${c.checkInId}`,
        data: { code: c.code, mdpId: mdp.mdpId },
      })
      .catch(() => undefined);
  }

  /**
   * 2026-12-08 — BAGS ON THEIR WAY TO A HUB (hub plan part 4): each bag addressed to it — waiting for a driver, taken by one, or
   * aboard — with where it was closed, how many parcels, and the driver and plate carrying it where one does. The oldest first.
   */
  comingTo(mdpId: string): HubComingView {
    const hub = this.require(mdpId);
    const hubCountry = this.countryOf(hub);
    const items: HubComingBag[] = [];
    let cut = false;
    // 2026-12-09 — from the bags addressed to it (hub plan part 9), not every bag on the network; in the store's order, as before.
    for (const t of this.totes.boundTo(mdpId)) {
      if (!comingHere(t, mdpId)) continue;
      if (items.length >= COMING_MOST) {
        cut = true;
        break;
      }
      const closure = this.closures.current(t);
      const origin = this.originOf(t);
      const fromCountry = origin && this.transfers?.crosses(origin.country, hubCountry) ? origin.country : undefined;
      const carrier = t.carriedBy ?? t.claimedBy;
      const vehicle = carrier ? this.fleet.vehicleForDriver(carrier) : undefined;
      const driver = carrier ? this.driverNameOf?.(carrier) : undefined;
      // 2026-12-17 — kept aboard overnight when its driver's shift ended (E13): said on its line, with why.
      const leftAboard = t.status === 'in_transit' ? this.leftAboardOf?.(t.toteId) : undefined;
      items.push({
        code: t.code,
        status: t.status,
        parcels: t.parcels.length,
        ...(closure ? { fromPlace: closure.closedBy.place, closedWith: closure.kind, closedAt: closure.closedAt } : {}),
        ...(driver ? { driver } : {}),
        ...(vehicle?.plate ? { plate: vehicle.plate } : {}),
        ...(fromCountry ? { fromCountry } : {}),
        ...(t.throughTo && t.throughTo !== mdpId ? { passesOn: true } : {}),
        ...(leftAboard ? { leftAboard } : {}),
      });
    }
    items.sort((a, b) => (a.closedAt ?? '').localeCompare(b.closedAt ?? ''));
    return { mdpId, items, ...(cut ? { cut } : {}) };
  }

  /** The name a driver goes by, registered by the service that knows drivers (it sits above this one). */
  private driverNameOf?: (driverDid: string) => string | undefined;

  registerDriverNames(fn: (driverDid: string) => string | undefined): void {
    this.driverNameOf = fn;
  }

  /** 2026-12-17 — a bag kept aboard when its driver's shift ended, and why (E13), registered by the service that keeps it (left-aboard.service.ts). */
  private leftAboardOf?: (toteId: string) => { why: LeftAboardWhy; at: string } | undefined;

  registerLeftAboard(fn: (toteId: string) => { why: LeftAboardWhy; at: string } | undefined): void {
    this.leftAboardOf = fn;
  }

  /** The bags a hub opens, in units: its own size, never above what its country allows now. */
  bagUnitsOf(mdp: Mdp): number {
    const own = mdp.bagUnits && mdp.bagUnits > BAG_CAPACITY_UNITS ? mdp.bagUnits : BAG_CAPACITY_UNITS;
    return Math.min(own, this.bagUnitsMaxOf(mdp));
  }

  private bagUnitsMaxOf(mdp: Mdp): number {
    return Math.max(BAG_CAPACITY_UNITS, this.entities.hubBagUnitsMaxFor(this.entityIdOrNone(mdp)));
  }

  /**
   * 2026-12-08 — ITS OWNER SAYS HOW MANY DOORS IT HAS AND HOW BIG ITS BAGS ARE (hub plan part 3). Refused before anything is
   * written. A bag already opened keeps its size; only bags opened from now take the new one.
   */
  setLevelFacts(mdpId: string, facts: { doors: number; bagUnits: number; checkIn?: boolean; putToBag?: boolean }): HubLevelView {
    const mdp = this.require(mdpId);
    if (!Number.isInteger(facts.doors) || facts.doors < DOORS_MIN || facts.doors > DOORS_MAX) {
      throw refused('VALIDATION_FAILED', said('refuse.mdp.doorsWrong', { min: DOORS_MIN, max: DOORS_MAX }), { field: 'doors' });
    }
    const most = this.bagUnitsMaxOf(mdp);
    if (!Number.isInteger(facts.bagUnits) || facts.bagUnits < BAG_CAPACITY_UNITS || facts.bagUnits > most) {
      throw refused('VALIDATION_FAILED', said('refuse.mdp.bagUnitsWrong', { min: BAG_CAPACITY_UNITS, max: most }), { field: 'bagUnits' });
    }
    mdp.doors = facts.doors === DOORS_MIN ? undefined : facts.doors;
    mdp.bagUnits = facts.bagUnits === BAG_CAPACITY_UNITS ? undefined : facts.bagUnits;
    // 2026-12-08 — hub plan part 4: the checks switched on below the level that requires them; a sort centre makes both whatever
    // is said (levelOf), so a switch said off there changes nothing.
    if (facts.checkIn !== undefined || facts.putToBag !== undefined) {
      const features = { ...(mdp.features ?? {}) };
      if (facts.checkIn !== undefined) features.checkIn = facts.checkIn || undefined;
      if (facts.putToBag !== undefined) features.putToBag = facts.putToBag || undefined;
      mdp.features = features.checkIn || features.putToBag ? { ...(features.checkIn ? { checkIn: true } : {}), ...(features.putToBag ? { putToBag: true } : {}) } : undefined;
    }
    this.mdps.set(mdp.mdpId, mdp);
    return this.levelOf(mdpId);
  }

  /** Its owner has said both numbers. */
  declaresSpace(mdp: Mdp): boolean {
    return typeof mdp.bagPlaces === 'number' && mdp.bagPlaces > 0 && typeof mdp.sortPerDay === 'number' && mdp.sortPerDay > 0;
  }

  /**
   * WHAT STANDS ON A HUB'S FLOOR NOW, against what its owner said: the bags waiting to be sorted (emptied here, their parcels
   * not all in other bags yet) and the bags going out (being filled, waiting for a driver, or claimed by one who has not
   * come) — a flat empty bag takes no place; what is on its way to it; what it has sorted today, on its own clock.
   *
   * FULL is two things, and they are not the same. The FLOOR is full when the bags standing on it fill every place — what its
   * start screen says, in red past it. No room to SEND one more is the floor and what is already on its way to it together:
   * a bag offered to drivers, claimed or on the road takes its place the moment it comes, so counting only what stands there
   * would send every waiting bag the minute one place came free, and a driver would arrive at a floor fuller than ever.
   *
   * A HUB THAT HAS NOT SAID IS NEVER FULL. "Absence of a report is not clearance", turned the other way round: nobody has
   * told us its floor is full, so nothing is held back for it — bags held on a number nobody gave would strand real parcels
   * on a guess. Its start screen asks its owner instead.
   */
  spaceOf(mdp: Mdp, now: number = Date.now()): HubSpaceView {
    const inbound = this.inboundBags(mdp.mdpId).length;
    // 2026-12-09 — FREE SPACE COUNTED WHEN IT CHANGES (hub plan part 9): the bags going out, coming in and waiting for room here,
    // each counted as a bag changes (ToteService: onFloorAt, comingCountTo, waitingCountFor) — never by reading every bag on the
    // network, as every act that sends a bag anywhere asked it.
    const outbound = this.totes.onFloorAt(mdp.mdpId);
    const onFloor = inbound + outbound;
    const comingIn = this.mdps.has(mdp.mdpId) ? this.totes.comingCountTo(mdp.mdpId) : this.bagsComingTo(mdp.mdpId).length;
    const waiting = this.totes.waitingCountFor(mdp.mdpId);
    const day = this.dayOf(mdp, now);
    const sortedToday = this.sortedOn(mdp.mdpId, day);
    const declared = this.declaresSpace(mdp);
    const places = mdp.bagPlaces ?? 0;
    const perDay = mdp.sortPerDay ?? 0;
    return {
      mdpId: mdp.mdpId,
      name: mdp.name,
      declared,
      ...(declared ? { bagPlaces: places, sortPerDay: perDay, free: Math.max(0, places - onFloor), ...(onFloor > places ? { overBy: onFloor - places } : {}) } : {}),
      ...(mdp.spaceSaidAt ? { saidAt: mdp.spaceSaidAt } : {}),
      inbound,
      outbound,
      onFloor,
      comingIn,
      waiting,
      sortedToday,
      day,
      floorFull: declared && onFloor >= places,
      dayFull: declared && sortedToday >= perDay,
      noRoom: declared && onFloor + comingIn >= places,
    };
  }

  /** The bags emptied at this hub whose parcels are not all sorted yet; the book is kept to those. */
  private inboundBags(mdpId: string): HubDrop[] {
    const book = this.floors.get(mdpId);
    if (!book?.drops.length) return [];
    const standing = book.drops.filter((d) => d.parcelIds.some((id) => this.unsortedHere(id, mdpId)));
    if (standing.length !== book.drops.length) this.floors.set(mdpId, { ...book, drops: standing });
    return standing;
  }

  /** A parcel still loose on this hub's floor: here, and in no bag yet. One sorted, sent back or gone is not. */
  private unsortedHere(parcelId: string, mdpId: string): boolean {
    try {
      const p = this.parcels.get(parcelId);
      return p.status === 'At_MDP' && p.atMdpId === mdpId && !p.toteId;
    } catch {
      return false;
    }
  }

  /** The hub a bag is sent to, where it is sent to one: its address, or — a zone's bag — the hub chosen for it when offered. */
  private hubOfBag(tote: Tote): string | undefined {
    if (tote.toHubId) return tote.toHubId;
    return tote.destinationNodeId && this.mdps.has(tote.destinationNodeId) ? tote.destinationNodeId : undefined;
  }

  /**
   * The bags on their way to this hub — offered to drivers, claimed, or on the road — none of them held for room. 2026-12-09 —
   * read from the bags addressed to it (hub plan part 9); spaceOf counts them (ToteService.comingCountTo) and asks this only for a
   * hub not in the store.
   */
  private bagsComingTo(mdpId: string): Tote[] {
    return this.totes.boundTo(mdpId).filter((t) => !t.waitsForRoom && (t.status === 'available' || t.status === 'claimed' || t.status === 'in_transit') && t.locationId !== mdpId && this.hubOfBag(t) === mdpId);
  }

  /** Today on the hub's clock (clockOfHub) — UTC where it has none, as its hours are read. */
  private dayOf(mdp: Mdp, now: number): string {
    return clockAt(now, this.clockOfHub(mdp, now) ?? 'UTC').day;
  }

  private sortedOn(mdpId: string, day: string): number {
    const sorted = this.floors.get(mdpId)?.sorted;
    return sorted && sorted.day === day ? sorted.count : 0;
  }

  /** A bag received here: it stands on the floor until its parcels are sorted. */
  private noteDrop(mdpId: string, code: string, parcelIds: string[], now: number): void {
    const book = this.floors.get(mdpId) ?? { mdpId, drops: [] };
    this.floors.set(mdpId, { ...book, drops: [...book.drops.filter((d) => d.code !== code), { code, parcelIds: [...parcelIds], at: new Date(now).toISOString() }] });
  }

  /**
   * One more parcel sorted here today. The parcel that fills the day's sorting tells the hub, once a day, in its bell: it
   * goes on sorting — nothing is refused — and new bags go to another hub with room today where there is one.
   */
  /**
   * 2026-11-12 — HOW LONG A HUB HOLDS A PARCEL, MEASURED (the plan's recommendation: "it will count each stop as it is measured
   * on that road"): from its arrival on the floor to its bag leaving, the last DWELLS_KEPT of them; the median, once there
   * are DWELLS_TRUSTED. Nothing before: arrival times count the half hour they always did.
   */
  private noteDwells(mdpId: string, parcelIds: string[], now: number): void {
    const hours: number[] = [];
    for (const id of parcelIds) {
      try {
        const scans = this.parcels.get(id).scans ?? [];
        const arrived = [...scans].reverse().find((s) => s.status === 'At_MDP');
        const at = arrived ? Date.parse(arrived.at) : NaN;
        if (Number.isFinite(at) && at <= now) hours.push(Math.round(((now - at) / 3_600_000) * 100) / 100);
      } catch {
        // a parcel the bag lists and the store does not
      }
    }
    if (!hours.length) return;
    const book = this.floors.get(mdpId) ?? { mdpId, drops: [] };
    this.floors.set(mdpId, { ...book, dwells: [...(book.dwells ?? []), ...hours].slice(-DWELLS_KEPT) });
  }

  /** The median hours this hub holds a parcel, once measured on enough of them; nothing before. */
  dwellHoursOf(mdpId: string): number | undefined {
    const d = this.floors.get(mdpId)?.dwells ?? [];
    if (d.length < DWELLS_TRUSTED) return undefined;
    const sorted = [...d].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }

  /** 2026-11-12 — the last hub of a parcel's plan: where its journey leaves the hubs for its shop. */
  private lastHubOf(parcel: Parcel): string | undefined {
    return [...(parcel.plan?.hops ?? [])].reverse().find((h) => h.type === 'mdp')?.id;
  }

  /** 2026-11-12 — sorted here for a far hub, in bag units, on this hub's day (D4 reads the last 14). */
  private noteThrough(mdpId: string, far: string, units: number, now: number): void {
    const mdp = this.require(mdpId);
    const day = this.dayOf(mdp, now);
    const book = this.floors.get(mdpId) ?? { mdpId, drops: [] };
    const through = { ...(book.through ?? {}) };
    through[day] = { ...(through[day] ?? {}), [far]: Math.round(((through[day]?.[far] ?? 0) + units) * 100) / 100 };
    const keep = Object.keys(through).sort().slice(-THROUGH_DAYS);
    this.floors.set(mdpId, { ...book, through: Object.fromEntries(keep.map((k) => [k, through[k]])) });
  }

  /**
   * 2026-11-12 — THIS HUB'S BINS FOR FAR HUBS (D4: "when this hub's parcels for it filled a bag on at least 10 of the last 14
   * days"): far hubs — not its neighbours on the road — its parcels for which filled a bag on THROUGH_DAYS_FULL of the last
   * THROUGH_DAYS days, with the next stop a whole bag for each goes by. Nothing where parcels do not go along the road map.
   */
  throughBinsOf(mdpId: string, now: number = Date.now(), adding?: { far: string; units: number }): Array<{ mdpId: string; name: string; via: string; viaName: string }> {
    if (!this.roadMap) return [];
    const mdp = this.require(mdpId);
    const kept = this.floors.get(mdpId)?.through ?? {};
    // 2026-12-10 — `adding`: the parcel being sorted, counted as it will be once it is bagged (noteThrough, in the act that bags
    // it) — so it counts towards its own bin as it always did, and is counted only once, by the sort that bags it.
    const today = adding ? this.dayOf(mdp, now) : '';
    const book = adding ? { ...kept, [today]: { ...(kept[today] ?? {}), [adding.far]: Math.round(((kept[today]?.[adding.far] ?? 0) + adding.units) * 100) / 100 } } : kept;
    const days = new Set(Array.from({ length: THROUGH_DAYS }, (_, i) => this.dayOf(mdp, now - i * 86_400_000)));
    const full = new Map<string, number>();
    for (const [day, byHub] of Object.entries(book)) {
      if (!days.has(day)) continue;
      for (const [far, units] of Object.entries(byHub)) if (units >= BAG_CAPACITY_UNITS) full.set(far, (full.get(far) ?? 0) + 1);
    }
    const out: Array<{ mdpId: string; name: string; via: string; viaName: string }> = [];
    for (const [far, n] of full) {
      if (n < THROUGH_DAYS_FULL) continue;
      const via = this.roadMap.nextToward(mdpId, far, now);
      const farHub = this.mdps.get(far);
      const viaHub = via ? this.mdps.get(via) : undefined;
      // 2026-12-09 — nor a whole bag for a far hub staff stopped (S3): it is a new bag for it.
      if (!farHub || !viaHub || via === far || !this.takesNew(farHub, now)) continue;
      out.push({ mdpId: far, name: farHub.name, via: viaHub.mdpId, viaName: viaHub.name });
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  /** 2026-11-12 — a day it ran full: a bag held for room on its floor (the hub density map counts them). */
  private noteFullDay(mdp: Mdp, now: number): void {
    const day = this.dayOf(mdp, now);
    const book = this.floors.get(mdp.mdpId) ?? { mdpId: mdp.mdpId, drops: [] };
    this.floors.set(mdp.mdpId, { ...book, days: withDay(book.days, day, (d) => ({ ...d, full: true })) });
  }

  /** 2026-11-12 — its last days, day by day (the hub density map): how many it sorted, and the days it ran full. */
  daysOf(mdpId: string, lastDays: number, now: number = Date.now()): Array<{ day: string } & HubDay> {
    const mdp = this.require(mdpId);
    const days = this.floors.get(mdpId)?.days ?? {};
    const out: Array<{ day: string } & HubDay> = [];
    for (let i = lastDays - 1; i >= 0; i--) {
      const day = this.dayOf(mdp, now - i * 86_400_000);
      out.push({ day, ...(days[day] ?? { sorted: 0 }) });
    }
    return out;
  }

  private noteSorted(mdp: Mdp, now: number): void {
    const day = this.dayOf(mdp, now);
    const book = this.floors.get(mdp.mdpId) ?? { mdpId: mdp.mdpId, drops: [] };
    const count = (book.sorted?.day === day ? book.sorted.count : 0) + 1;
    const fills = this.declaresSpace(mdp) && count >= (mdp.sortPerDay ?? 0) && book.dayFullToldOn !== day;
    const full = this.declaresSpace(mdp) && count >= (mdp.sortPerDay ?? 0);
    this.floors.set(mdp.mdpId, { ...book, sorted: { day, count }, ...(fills ? { dayFullToldOn: day } : {}), days: withDay(book.days, day, (d) => ({ sorted: count, ...(d.full || full ? { full: true } : {}) })) });
    if (!fills) return;
    void this.notifications
      ?.notify(mdp.did, {
        kind: 'hub_space',
        ...noticeOf(said('mdp.sortingFull.title'), said('mdp.sortingFull.body', { hub: mdp.name, count })),
        link: '/',
        tag: `hub-space:${mdp.mdpId}:day:${day}`,
        data: { mdpId: mdp.mdpId, day },
      })
      .catch(() => undefined);
  }

  /** The hubs that may work and serve every one of these zones, in the order they joined. */
  private hubsServing(zones: string[], now: number = Date.now()): Mdp[] {
    // 2026-11-11 — never a hub that is down: nothing is sent to it until it is open again.
    // 2026-12-09 — nor one SeeBuyGet staff stopped (S3): it is sent no new bag, and no new booking goes through it.
    return [...this.mdps.values()].filter((m) => zones.every((z) => m.zones.includes(z)) && this.isApproved(m) && !this.notOpenYet(m) && this.takesNew(m, now));
  }

  /**
   * OF THE HUBS THAT COULD TAKE A BAG, THE FIRST WITH ROOM (the owner: "new bags go to another approved hub that serves the
   * same zones"): room on its floor and in today's sorting first; room on its floor alone next — a full day goes on, and is
   * sorted tomorrow; none with room on its floor, and nothing: the bag waits where it is. A hub that has not said its space
   * always has room (spaceOf).
   */
  private withRoom(hubs: Mdp[], now: number): Mdp | undefined {
    const room = hubs
      .filter((h) => this.takesNew(h, now)) // a hub that is down has no room for anything; one stopped by staff takes no new bag (S3)
      .map((h) => ({ h, s: this.declaresSpace(h) ? this.spaceOf(h, now) : undefined }))
      .filter(({ s }) => !s?.noRoom);
    return (room.find(({ s }) => !s?.dayFull) ?? room[0])?.h;
  }

  /**
   * WHERE A BAG GOES, WHERE IT GOES TO A HUB, AND WHETHER IT MAY GO NOW. A bag sorted for another hub may go to any approved
   * hub serving where every parcel in it is going; a bag addressed to a zone (a shop's, a dock's), to any approved hub serving
   * the zone. The one it was going to first, where that has room. Nothing for a bag going to a shop, or to a zone no hub
   * serves (it runs direct). Nothing is written: the caller keeps what this says.
   */
  private placeBag(tote: Tote, now: number): Placed {
    const id = tote.destinationNodeId;
    if (!id) return undefined;
    const addressed = this.mdps.get(id);
    let current: Mdp;
    let candidates: Mdp[];
    let areas: string[];
    const fromShop = addressed ? this.leftFromShop(tote) : undefined;
    if (addressed && fromShop) {
      // 2026-11-11 — ITS FIRST LEG (the owner's question, "how does the routing logic for hubs work?"): a bag on its way from a
      // shop to its first hub goes, when that hub cannot take it, to another hub for the SHOP's own area, the nearest to the
      // shop. A hub serving its parcels' destination only when it is close to the shop too — no farther than twice the leg
      // the driver took on, or FIRST_LEG_REACH_KM — never the far end of the country.
      areas = [fromShop.zone];
      const country = this.agents.countryOf(fromShop);
      const byPin = this.catchments && fromShop.location ? this.catchments.hubForPoint(country, fromShop.location, now) : undefined;
      const pinned = byPin && byPin !== addressed.mdpId ? this.mdps.get(byPin) : undefined;
      const near = (h: Mdp) => (fromShop.location && h.location ? haversineKm(fromShop.location, h.location) : Number.MAX_SAFE_INTEGER);
      const others = this.hubsServing([fromShop.zone], now)
        .filter((h) => h.mdpId !== addressed.mdpId && h.mdpId !== pinned?.mdpId)
        .sort((a, b) => near(a) - near(b));
      const reach = Math.max(2 * near(addressed), FIRST_LEG_REACH_KM);
      const destZones = [...new Set(tote.parcels.map((p) => this.destZoneOf(p)).filter((z): z is string => Boolean(z)))];
      const taken = new Set([addressed.mdpId, pinned?.mdpId, ...others.map((h) => h.mdpId)]);
      const closeEnough = destZones.length ? this.hubsServing(destZones, now).filter((h) => !taken.has(h.mdpId) && near(h) <= reach).sort((a, b) => near(a) - near(b)) : [];
      current = addressed;
      candidates = [addressed, ...(pinned ? [pinned] : []), ...others, ...closeEnough];
    } else if (addressed) {
      areas = [...new Set(tote.parcels.map((p) => this.destZoneOf(p)).filter((z): z is string => Boolean(z)))];
      const others = areas.length ? this.hubsServing(areas, now).filter((h) => h.mdpId !== addressed.mdpId && h.mdpId !== tote.locationId) : [];
      // 2026-11-12 — along the road map (step 4): a hub on the way that cannot take it is passed — the bag goes on to the next
      // stop towards its parcels' hub, the road map leaving out a hub that is down.
      const road = this.roadAround(tote, addressed, now);
      current = addressed;
      candidates = [addressed, ...(road ? [road] : []), ...others.filter((h) => h.mdpId !== road?.mdpId)];
    } else {
      if (this.agents.find(id)) return undefined; // a shop: the last mile, no hub's floor on it
      const serving = this.hubsServing([id], now);
      if (!serving.length) {
        // 2026-12-09 — THE ZONE'S HUBS ARE THERE, BUT NONE TAKES A NEW BAG NOW: down, or stopped by staff — one path for both (S11,
        // the owner's rule: freight is routed around a place that cannot take it rather than held for it). A bag whose parcels
        // all go to one shop goes straight there (goStraight); one for several shops cannot be split on the road, and waits where
        // it stands for the zone's hub, going on by itself once a hub takes it or a way opens (letWaitingGo).
        // 2026-12-09 — asked of the zone map too, for the pin of the shop its parcels go to, where a map is in force (w4-hub 1).
        const shop = this.receivingShop(tote);
        const unavailable = this.unavailableAt(id, shop ?? this.firstShopOf(tote), tote.toHubId, now);
        if (!unavailable) return undefined;
        return shop ? { straight: shop, past: unavailable } : { goes: false, current: unavailable, areas: [id] };
      }
      current = serving.find((h) => h.mdpId === tote.toHubId) ?? serving[0];
      candidates = [current, ...serving.filter((h) => h.mdpId !== current.mdpId)];
      areas = [id];
    }
    const hub = this.withRoom(candidates, now);
    if (hub) return { goes: true, hub, zoneBag: !addressed };
    // 2026-12-09 — A BAG ADDRESSED TO ITS PARCELS' LAST HUB, WHICH TAKES NOTHING NEW NOW — down, or stopped by staff — and no other
    // hub takes it (w4-hub 1): as a zone's bag does (S11), it goes straight to the one shop all its parcels are for, where no hub
    // serving that shop takes new work, asked of the area name and of the zone map for the shop's pin. A shop's bag is addressed to
    // the hub its parcels' plans name (BagPlanService), so this is the path a real bag takes, mapped or not. A hub that is only full
    // keeps its bag waiting for room, as the owner ruled; a bag for several shops waits, as a zone's bag does.
    if (addressed && !this.takesNew(addressed, now)) {
      const shop = this.receivingShop(tote);
      if (shop && this.unavailableAt(shop.zone, shop, addressed.mdpId, now)?.mdpId === addressed.mdpId) return { straight: shop, past: addressed };
    }
    return { goes: false, current, areas };
  }

  /**
   * 2026-11-12 — the next stop on the road for a bag whose hub cannot take it: from the hub it left towards the hub most of
   * its parcels' plans end at — nothing where parcels do not go along the road map, or the bag is for its last hub.
   */
  private roadAround(tote: Tote, addressed: Mdp, now: number): Mdp | undefined {
    if (!this.roadMap) return undefined;
    const from = tote.locationId.startsWith('bus:') ? tote.haul?.fromId : tote.locationId;
    if (!from || !this.mdps.has(from)) return undefined;
    const ends = new Map<string, number>();
    for (const id of tote.parcels) {
      try {
        const hops = this.parcels.get(id).plan?.hops ?? [];
        const last = [...hops].reverse().find((h) => h.type === 'mdp');
        if (last) ends.set(last.id, (ends.get(last.id) ?? 0) + 1);
      } catch {
        // a parcel the bag lists and the store does not
      }
    }
    const end = [...ends.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (!end || end === addressed.mdpId) return undefined;
    const next = this.roadMap.nextToward(from, end, now);
    const hub = next && next !== addressed.mdpId ? this.mdps.get(next) : undefined;
    return hub && this.takesNew(hub, now) ? hub : undefined;
  }

  /** 2026-11-11 — the shop a bag left from, standing there or on its way from it (where its road was locked); not a hub's counter. */
  private leftFromShop(tote: Tote): ReturnType<AgentService['find']> {
    const from = tote.locationId.startsWith('bus:') ? tote.haul?.fromId : tote.locationId;
    const shop = from ? this.agents.find(from) : undefined;
    return shop && !shop.hubCounterOf ? shop : undefined;
  }

  private destZoneOf(parcelId: string): string | undefined {
    try {
      return this.parcels.get(parcelId).destZone;
    } catch {
      return undefined;
    }
  }

  /**
   * 2026-12-09 — an approved hub serving `zone` that takes no new bag now — down, or stopped by staff, alike (S11: one path): the one
   * the bag was given where it is one, else the first. None where the zone has no such hub (it has none at all, or one whose
   * country is not open yet): the bag runs as it always did.
   */
  private unavailableServing(zone: string, toHubId: string | undefined, now: number): Mdp | undefined {
    const out = [...this.mdps.values()].filter((h) => this.isApproved(h) && h.zones.includes(zone) && !this.notOpenYet(h) && !this.takesNew(h, now));
    return out.find((h) => h.mdpId === toHubId) ?? out[0];
  }

  /**
   * 2026-12-09 — THE ONE SHOP A BAG CAN GO STRAIGHT TO (S11): every parcel in it for the same shop, that shop trading — and the bag
   * still at its holder, never with a driver (an address is changed only before a driver has it, ToteService.pointTo). None where
   * its parcels go to several shops: a closed bag is not split on the road.
   */
  private receivingShop(tote: Tote): Agent | undefined {
    if ((tote.status !== 'filling' && tote.status !== 'available') || !tote.parcels.length) return undefined;
    const dids = new Set<string | undefined>();
    for (const id of tote.parcels) {
      try {
        dids.add(this.parcels.get(id).destAgentDid);
      } catch {
        return undefined; // a parcel the bag lists and the store does not: not sent anywhere new
      }
    }
    const [did] = [...dids];
    if (dids.size !== 1 || !did) return undefined;
    const shop = this.agents.find(did);
    return shop && this.takesStraight(shop) && did !== tote.locationId ? shop : undefined;
  }

  /**
   * 2026-12-09 — A SHOP THAT CAN BE DRIVEN TO STRAIGHT, past its zone's hub (S11): trading, and not a hub's counter — a counter takes
   * its parcels through its hub's floor. One rule for a bag going straight (receivingShop), a booking planned straight
   * (RoutingService.planJourney) and a parcel sorted straight (nextHop).
   */
  takesStraight(shop: Agent): boolean {
    return shop.status === 'ACTIVE' && !shop.hubCounterOf;
  }

  /**
   * 2026-12-09 — A NEW BOOKING OR A SORT FOR A ZONE WHOSE HUBS ARE THERE, BUT NONE TAKES ANYTHING NEW NOW — down, or stopped by staff,
   * one path (S11; w2-hub finding 3): the hub it would have gone through. None where a hub of the zone takes new work, or the zone has
   * no hub at all (then it routes as it always did).
   */
  unavailableFor(zone: string, now: number = Date.now(), shop?: Agent): Mdp | undefined {
    return this.unavailableAt(zone, shop, undefined, now);
  }

  /**
   * 2026-12-09 — NONE OF THE ZONE'S HUBS TAKES NEW WORK NOW (S11), asked of the area name and — where a country's zone map is in force
   * — of the map, for the shop's pin (w4-hub 1): a hub by either that takes new work, and nothing (it goes as it always did); else
   * the hub that cannot take it, the one given where it is one. By the map where the map names hubs for the pin, as a journey's hubs
   * are chosen (RoutingService.buildRoute: the area name only where no zone answers).
   */
  private unavailableAt(zone: string, shop: Agent | undefined, toHubId: string | undefined, now: number): Mdp | undefined {
    if (this.hubsServing([zone], now).length) return undefined;
    const mapped = shop ? this.mappedHubsAt(shop, now) : [];
    if (!mapped.length) return this.unavailableServing(zone, toHubId, now);
    if (mapped.some((h) => this.takesNew(h, now))) return undefined;
    return mapped.find((h) => h.mdpId === toHubId) ?? mapped[0];
  }

  /** 2026-12-09 — the approved hubs, open in their country, the zone map says serve a shop's pin — down or stopped too (w4-hub 1). */
  private mappedHubsAt(shop: Agent, now: number): Mdp[] {
    const country = this.agents.countryOf(shop);
    const ids: string[] = country && shop.location ? (this.catchments?.everyHubForPoint?.(country, shop.location, now) ?? []) : [];
    return ids.map((id) => this.mdps.get(id)).filter((h): h is Mdp => Boolean(h) && this.isApproved(h!) && !this.notOpenYet(h!));
  }

  /** 2026-12-09 — the shop the first parcel in a bag goes to: where a zone map is asked for a bag for several shops (w4-hub 1). */
  private firstShopOf(tote: Tote): Agent | undefined {
    for (const id of tote.parcels) {
      try {
        const did = this.parcels.get(id).destAgentDid;
        const shop = did ? this.agents.find(did) : undefined;
        if (shop) return shop;
      } catch {
        // a parcel the bag lists and the store does not
      }
    }
    return undefined;
  }

  /**
   * 2026-12-09 — SENT STRAIGHT TO ITS PARCELS' SHOP, its zone's hub taking no new bag (S11): readdressed to the shop — the first
   * address kept as what was packed for — the hub it was given let go, and each parcel's plan made again to the shop, with why: the
   * hub down, or the network changed (a stop). Received there as any bag addressed to a shop is (deliverBag).
   */
  private goStraight(tote: Tote, shop: Agent, past: Mdp, now: number): void {
    this.totes.sendStraightTo(tote.code, shop.did, shop.shopName);
    // Held for the hub, it is not held now: offered to drivers for the shop (a bag a hub's down found waiting, too).
    if (this.totes.requireByCode(tote.code).waitsForRoom) this.totes.markWaiting(tote.code, undefined);
    const reason = this.isDown(past, now) ? 'hub_down' : 'network_changed';
    for (const parcelId of tote.parcels) {
      try {
        this.routeKeeper?.redirect(this.parcels.get(parcelId), shop.did, reason, 'system');
      } catch {
        // a parcel the bag lists and the store does not: nothing to plan
      }
    }
  }

  /** Keep the hub a bag was placed at: a hub's bag readdressed to it, a zone's bag given it. */
  private keepPlace(tote: Tote, hub: Mdp, zoneBag: boolean, reason: 'room' | 'hub_down' | 'network_changed' = 'room'): void {
    const moved = zoneBag ? tote.toHubId !== hub.mdpId : tote.destinationNodeId !== hub.mdpId;
    if (zoneBag) {
      if (tote.toHubId !== hub.mdpId) this.totes.pointTo(tote.code, { toHubId: hub.mdpId });
    } else if (tote.destinationNodeId !== hub.mdpId) {
      this.totes.pointTo(tote.code, { destinationNodeId: hub.mdpId, destinationLabel: hub.name });
    }
    // 2026-11-06 — the hub it goes to is each parcel's next stop now: where their plans said another hub, that hub was full,
    // and the plans are made again through this one — kept, with why (movement unification). Only where the bag goes to
    // another hub than it was addressed to: a bag going where it was addressed changes no plan. A parcel put in it for
    // another way had its own reason kept as it went in, and was recorded as sent on for room when it was not.
    if (!moved) return;
    for (const parcelId of tote.parcels) {
      try {
        this.routeKeeper?.redirect(this.parcels.get(parcelId), hub.mdpId, reason, 'system');
      } catch {
        // a parcel the bag lists and the store does not: nothing to plan
      }
    }
  }

  /**
   * A BAG PUT UP FOR DRIVERS, WHERE ITS HUB HAS ROOM (2026-11-02). Every way a bag is offered comes here — a shop's or a
   * dock's bag closed, a hub's closed, full or out of time, or let go early. Going to a hub: to one with room on its floor
   * (the one it was going to, or another approved hub for its areas), and offered. None has room: it waits where it stands,
   * offered to nobody, and whoever holds it is told — once. It goes on by itself when room frees (letWaitingGo). True when
   * it was offered.
   */
  offerBag(code: string, reason: string, now: number = Date.now()): boolean {
    const tote = this.totes.requireByCode(code);
    let placed = this.placeBag(tote, now);
    // 2026-12-09 — its zone's hub takes no new bag: straight to its parcels' shop, offered as a bag addressed to a shop is (S11).
    if (placed && 'straight' in placed) {
      this.goStraight(tote, placed.straight, placed.past, now);
      placed = undefined;
    }
    if (placed && !placed.goes) {
      if (!tote.waitsForRoom) {
        const since = new Date(now).toISOString();
        this.totes.markWaiting(code, { hubId: placed.current.mdpId, hubName: placed.current.name, since });
        this.tellHolder(tote, 'waits', placed.current, placed.areas, since);
        this.noteFullDay(placed.current, now);
      }
      return false;
    }
    if (placed) this.keepPlace(tote, placed.hub, placed.zoneBag);
    // 2026-12-08 — the hub it goes to will be closed when a driver gets there (hub plan part 5): it waits where it stands, its
    // holder told once, and goes on by itself once a driver would find it open (letWaitingGo).
    const opensAt = placed ? this.shutWhenReached(placed.hub, tote, now) : undefined;
    if (placed && opensAt !== undefined) {
      if (!tote.waitsForRoom) {
        const since = new Date(now).toISOString();
        this.totes.markWaiting(code, { hubId: placed.hub.mdpId, hubName: placed.hub.name, since, opensAt: new Date(opensAt).toISOString() });
        this.tellHolder(tote, 'shut', placed.hub, [], since, opensAt);
      }
      return false;
    }
    // Taken on ahead by a driver: theirs, and offered to nobody else (2026-11-05). Read again — keepPlace may have readdressed it.
    if (this.promisedFor?.(this.totes.requireByCode(code), now)) return true;
    void this.events.publish(GlosEvent.Pudo.ToteAvailable, { code, reason, weightKg: tote.weightKg, destination: tote.destinationLabel }, { source: 'pudo' }).catch(() => undefined);
    return true;
  }

  /**
   * ROOM FREED: THE BAGS HELD FOR IT GO ON BY THEMSELVES, OLDEST FIRST (the owner: "whoever is waiting is told"). Asked
   * wherever a hub's floor can have changed — a parcel sorted, a bag dropped or collected, its owner raising its places — and
   * by the dispatch sweep. Each placed again: to the hub it waits for where that has room now, to another where that has, or
   * it keeps waiting. Each let go is offered to drivers and its holder told. The codes let go.
   * 2026-12-09 — PER HUB AT THE ACT, THE WHOLE NETWORK EVERY MINUTE (the owner's answer H1): an act on a hub's floor names that
   * hub, and only the bags held for it are asked again; every other held bag — one held for another hub that this hub's room
   * could take, one held for a hub's hours, room freed by a bag that went elsewhere — goes at the next minute's sweep
   * (HubCutOffSweeper), asked with no hub. A bag may wait up to a minute longer than before; nothing else changes.
   */
  letWaitingGo(now: number = Date.now(), hubId?: string): string[] {
    // 2026-12-09 — the bags held, from their own list (hub plan part 9); for one hub, from that hub's list.
    const waiting = (hubId === undefined ? this.totes.allWaiting() : this.totes.waitingFor(hubId))
      .filter((t) => t.waitsForRoom && t.status === 'available')
      .sort((a, b) => a.waitsForRoom!.since.localeCompare(b.waitsForRoom!.since) || a.code.localeCompare(b.code));
    const gone: string[] = [];
    for (const tote of waiting) {
      // Read before it is placed: going straight lets the wait go (goStraight).
      const since = tote.waitsForRoom!.since;
      const forHours = Boolean(tote.waitsForRoom!.opensAt);
      let placed = this.placeBag(tote, now);
      // 2026-12-09 — held for a zone's hub that takes no new bag, its parcels all for one shop: it goes straight there (S11).
      const straight = placed && 'straight' in placed ? placed : undefined;
      if (straight) {
        this.goStraight(tote, straight.straight, straight.past, now);
        placed = undefined;
      }
      if (placed && !placed.goes) continue;
      // 2026-12-08 — room, but the hub would be closed when a driver got there (hub plan part 5): it waits on, for its hours.
      const opensAt = placed ? this.shutWhenReached(placed.hub, tote, now) : undefined;
      if (placed && opensAt !== undefined) {
        const wait = tote.waitsForRoom!;
        if (wait.hubId !== placed.hub.mdpId || !wait.opensAt) this.totes.markWaiting(tote.code, { hubId: placed.hub.mdpId, hubName: placed.hub.name, since: wait.since, opensAt: new Date(opensAt).toISOString() });
        continue;
      }
      this.totes.markWaiting(tote.code, undefined);
      if (placed) this.keepPlace(tote, placed.hub, placed.zoneBag);
      // Held for room, its holder is told it goes on; held for the hub's hours, it was told when it opens, and nothing more.
      if (placed && !forHours) this.tellHolder(tote, 'goes', placed.hub, [], since);
      // 2026-12-09 — sent straight to its shop: the holder told "waits" is told where it goes now, held for room or for hours alike —
      // its address changed (w2-hub finding 2).
      if (straight) this.tellHolder(tote, 'straight', straight.past, [], since, undefined, straight.straight.shopName);
      // Taken on ahead by a driver: theirs now (2026-11-05).
      if (this.promisedFor?.(this.totes.requireByCode(tote.code), now)) {
        gone.push(tote.code);
        continue;
      }
      void this.events.publish(GlosEvent.Pudo.ToteAvailable, { code: tote.code, reason: 'room', weightKg: tote.weightKg, destination: tote.destinationLabel }, { source: 'pudo' }).catch(() => undefined);
      gone.push(tote.code);
    }
    return gone;
  }

  /**
   * Whoever holds a bag held for room, or let go on, told in their bell — never a text — with the way to their bags: a
   * hub's load screen, a shop's bags, a store's dock.
   */
  private tellHolder(tote: Tote, what: 'waits' | 'goes' | 'shut' | 'straight', hub: Mdp, areas: string[], since: string, opensAt?: number, shop?: string): void {
    if (!this.notifications) return;
    // 2026-12-03 — a business's bag: its own bell, opened on its parcels, where its bags are (bag-holder.ts).
    const holder = bagHolderOf(tote, {
      hubDid: (id) => this.mdps.get(id)?.did,
      isShop: (did) => Boolean(this.agents.find(did)),
      businessOf: (did) => this.stores()?.byDid(did)?.business?.did,
    });
    if (!holder) return;
    const did = holder.did;
    const link = holder.at === 'hub' ? '/?go=load' : holder.at === 'shop' ? '/?go=bag' : holder.at === 'business' ? '/?go=parcels' : holder.at === 'driver' ? '/?go=loads' : '/?go=dock';
    const where = areas.length ? areas.join(', ') : (tote.destinationLabel ?? said('mdp.itsArea'));
    // 2026-12-09 — held because staff stopped the hub (S3): said as a hub taking no new bags now — never "no room", and never why.
    const words =
      what === 'waits' && this.isStopped(hub)
        ? noticeOf(said('mdp.bagWaitsStopped.title', { code: tote.code }), said('mdp.bagWaitsStopped.body', { code: tote.code, hub: hub.name, where }))
        : what === 'waits'
          ? noticeOf(said('mdp.bagWaits.title', { code: tote.code, hub: hub.name }), said('mdp.bagWaits.body', { code: tote.code, hub: hub.name, where }))
          : what === 'shut'
            ? // 2026-12-08 — hub plan part 5: when it opens, on the hub's own clock (said in the reader's language and time).
              noticeOf(said('mdp.bagWaitsOpen.title', { code: tote.code, hub: hub.name }), said('mdp.bagWaitsOpen.body', { code: tote.code, hub: hub.name, opens: this.momentOnHubClock(hub, opensAt ?? Date.now()) }))
            : what === 'straight'
              ? // 2026-12-09 — its zone's hub taking no new bag, straight to the one shop its parcels are for (S11) — never why.
                noticeOf(said('mdp.bagGoesStraight.title', { code: tote.code, shop: shop ?? '' }), said('mdp.bagGoesStraight.body', { code: tote.code, hub: hub.name, shop: shop ?? '' }))
              : noticeOf(said('mdp.bagGoesOn.title', { code: tote.code }), said('mdp.bagGoesOn.body', { code: tote.code, hub: hub.name }));
    void this.notifications
      .notify(did, { kind: 'hub_space', ...words, link, tag: `hub-space:${tote.code}:${what}:${since}`, data: { code: tote.code, mdpId: hub.mdpId } })
      .catch(() => undefined);
  }

  list(): Mdp[] {
    return [...this.mdps.values()];
  }

  /**
   * 2026-12-09 — THE HUB TAKES A NEW NAME (the coordinator: hubs as shops, P3), from its own sign-in: at once. The name it leaves
   * still finds it for 90 days, shown "formerly …"; once every 30 days, not waiting after a name staff refused. Its counter shop
   * takes the same name (AgentService.counterFollowsHub).
   */
  rename(mdpId: string, typed: string, now: number = Date.now()): Mdp {
    const hub = this.require(mdpId);
    const next = renameChecked(hub, typed, 'refuse.rename.hubNameTooShort', now);
    if (next === hub.name) return hub;
    hub.formerNames = renamedTo(hub, next, now).formerNames;
    delete hub.nameRefused;
    hub.name = next;
    this.mdps.set(mdpId, hub);
    this.agents.counterFollowsHub(mdpId, next, 'renamed', now);
    return hub;
  }

  /**
   * 2026-12-09 — STAFF REFUSE A HUB'S NAME (moderation, never typing one for it, S2): with why. Back to its previous name at once,
   * its counter with it; told why, never who, and asked to choose another, which does not wait the 30 days. Who and why: its staff
   * history.
   */
  refuseName(mdpId: string, reason: string | undefined, by?: string, now: number = Date.now()): Mdp {
    const hub = this.require(mdpId);
    const back = nameRefusedBack(hub, reason, now);
    hub.name = back.previous;
    hub.formerNames = back.formerNames;
    hub.nameRefused = back.nameRefused;
    this.mdps.set(mdpId, hub);
    this.agents.counterFollowsHub(mdpId, back.previous, 'back', now);
    this.staffSteps.note(mdpId, { act: 'nameRefused', ...(by ? { by } : {}), reason: back.nameRefused.reason, name: back.nameRefused.name, previous: back.previous }, now);
    void this.events.publish(GlosEvent.Pudo.SiteNameRefused, { kind: 'hub', did: hub.did, mdpId, name: back.nameRefused.name, previous: back.previous, reason: back.nameRefused.reason }, { source: 'pudo' }).catch(() => undefined);
    return hub;
  }

  require(mdpId: string): Mdp {
    const mdp = this.mdps.get(mdpId);
    if (!mdp) throw refused('NOT_FOUND', said('refuse.mdp.notFound', { mdpId }));
    return mdp;
  }

  /**
   * The hub that last-mile-serves a delivery zone (the regional sort centre for that zone) — and where several do, the
   * first with room (2026-11-02: placeBag's rule, read by the plan, the sort and the driver's offer alike). One hub for a
   * zone is that zone's hub, full or not: a bag for it waits for it, it is never sent anywhere else.
   */
  mdpForZone(zone: string, now: number = Date.now()): Mdp | undefined {
    // Only a hub that may work: one not yet approved is chosen for nothing, so nothing is routed to it — nor one in a
    // country not open yet, whose floor opens the day it does.
    const serving = this.hubsServing([zone], now);
    if (serving.length < 2) return serving[0];
    return this.withRoom(serving, now) ?? serving[0];
  }

  /** COMING (2026-10-25): signed up where SeeBuyGet takes sign-ups and is not open yet. Only COMING — see DriverService. */
  notOpenYet(mdp: Mdp): boolean {
    const country = this.countryOf(mdp);
    // 2026-11-13 — and, in test mode, a hub not on the country's test list.
    return this.presence.resolve(country).level === 'coming' || this.presence.closedTo(country, mdp.phoneHash);
  }

  /** Register a fresh laminated tote into the pool at this MDP. */
  registerTote(mdpId: string): Tote {
    const hub = this.working(mdpId);
    // Round 39 — a new tote is new work: not without the hub's security declaration in force.
    this.declarations?.assertHubMayOpen(hub.did, hub.name);
    return this.totes.register(mdpId, this.bagUnitsOf(hub));
  }

  // --- bag flow at a SHOP (tote genesis at the origin PUDO) ---

  /**
   * A shop opens a bag for one destination zone, so its outbound parcels leave as ONE scan instead of
   * a dozen. Bag genesis used to be MDP-only, which left the busiest hand-over in the network — a
   * shopkeeper and a waiting driver at a counter — working parcel by parcel.
   *
   * The bag is homed at the shop and addressed to the next hop the bag plan names: a zone, where the corridor decides the
   * rest, or the hub the route runs through.
   */
  openShopBag(agentDid: string, destZone: string): Tote {
    this.refuseCounterBag(agentDid);
    this.agents.get(agentDid); // 404 for an unknown shop
    if (!destZone?.trim()) throw refused('FIELD_REQUIRED', said('refuse.mdp.bagNeedsDestination'));
    // 2026-11-05 — a route through a hub: the bag plan's next hop is the hub's id. Addressed to it as a hub's bag is
    // (assignTote: an approved hub only), and called by its name — its id was the label a driver and a tracking page read.
    const hub = this.mdps.get(destZone.trim());
    if (hub && !this.isApproved(hub)) throw this.notApproved(hub);
    // 2026-11-06 — or the shop a direct route runs to (the bag plan's group, by the parcels' plans): called by its name, and
    // received there (deliverBag takes a bag addressed to that shop). Never to this shop itself: a parcel collected here stays.
    const shop = hub ? undefined : this.agents.find(destZone.trim());
    if (shop?.did === agentDid) throw refused('INVALID_INPUT', said('refuse.mdp.bagToAnotherPlace'), { field: 'destZone' });
    // A bag is a physical object standing on a floor, and floors run out. The shelf has always been sized by
    // the shop; this is the same declaration for the other pile in the room. Counted as what is STANDING
    // there — filling, sealed and waiting, or claimed by a driver who has not arrived — because all three
    // take up the same square metre. A flat, unassigned tote takes none.
    this.assertStagingRoom(agentDid);
    const tote = this.totes.register(agentDid);
    // sealRequired: this bag leaves the shop when the SHOPKEEPER says it is closed, never when a sweep
    // decides it looks full. A bag on a counter is open until a human shuts it.
    return this.totes.assign(tote.code, destZone.trim(), hub ? hub.name : shop ? shop.shopName : destZone.trim(), { sealRequired: true });
  }

  /** The bags physically taking up room at this shop right now (see openShopBag for why these three). */
  stagedBags(agentDid: string): Tote[] {
    return this.totes.atLocation(agentDid).filter((t) => t.status === 'filling' || t.status === 'available' || t.status === 'claimed');
  }

  /**
   * Address a bag to its next destination — the generic route, which a HUB uses freely.
   *
   * A bag becomes staged the moment it is addressed, not when it is registered (a flat, unassigned tote
   * takes no floor room), so the shop's bay limit has to be applied here too. Otherwise the limit is walked
   * around by opening a bare tote and addressing it afterwards, which is two calls the same app can make.
   */
  assignTote(code: string, destinationNodeId: string, destinationLabel: string): Tote {
    const tote = this.totes.requireByCode(code);
    this.workingWhereBagIs(tote.locationId);
    const toHub = this.mdps.get(destinationNodeId);
    if (toHub && !this.isApproved(toHub)) throw this.notApproved(toHub);
    const shop = this.agents.find(tote.locationId); // 2026-12-09 — by its account, not every shop read (weakness B)
    if (shop) this.assertStagingRoom(shop.did);
    return this.totes.assign(code, destinationNodeId, destinationLabel);
  }

  /**
   * 2026-11-06 — A SHOP'S ROOM FOR BAGS, as the shop declared it (the owner: "open bags need space to work around, but full
   * bags can be kept in any empty corner"): the bags it works on at once (`places`), and the closed bags it can keep waiting
   * for a driver in a corner (`corner`). A closed bag the corner has no room for stands where it was filled and takes one of
   * the places. So `free` — the bags it may open now — is the places less the open bags and the closed ones on the floor.
   * A shop that has not said has no corner: every closed bag stands on the floor, as every bag was counted before.
   */
  bagRoomOf(agentDid: string): { places: number; open: number; closed: number; corner: number; onFloor: number; free: number } {
    const agent = this.agents.get(agentDid);
    const places = this.agents.bagBaysOf(agent);
    const corner = this.agents.closedBagRoomOf(agent);
    const staged = this.stagedBags(agentDid);
    const open = staged.filter((t) => t.status === 'filling').length;
    const closed = staged.length - open;
    const onFloor = Math.max(0, closed - corner);
    return { places, open, closed, corner, onFloor, free: Math.max(0, places - open - onFloor) };
  }

  /** Refuse a new bag when the shop's floor is already carrying as many as it declared it can. Closing one is never refused. */
  private assertStagingRoom(agentDid: string): void {
    const room = this.bagRoomOf(agentDid);
    if (room.free > 0) return;
    // Said as it is: its open bags fill the places, or closed bags the corner has no room for stand in them.
    const why =
      room.onFloor === 0
        ? said('refuse.mdp.stagingFullOpen', { places: room.places, open: room.open })
        : room.corner === 0
          ? said('refuse.mdp.stagingFullFloor', { places: room.places, floor: room.open + room.onFloor })
          : said('refuse.mdp.stagingFullCorner', { places: room.places, corner: room.corner, onFloor: room.onFloor });
    throw refused('STAGING_FULL', why, { capacity: room.places, used: room.open + room.onFloor, open: room.open, closed: room.closed, corner: room.corner });
  }

  /**
   * 2026-11-06 — the shop told, in its bell, when its corner for closed bags has just filled: no bag stands in it any more, the
   * next closed one takes a place it works in, and drivers are what empties it. Once as it fills — not at every bag after.
   * A shop that has said it has no corner is not told: its closed bags stand where they were filled, as they always have.
   */
  private tellCornerFull(agentDid: string, before: number): void {
    const room = this.bagRoomOf(agentDid);
    if (!this.notifications || room.corner === 0 || before >= room.corner || room.closed < room.corner) return;
    const shop = this.agents.get(agentDid);
    void this.notifications
      .notify(shop.did, {
        kind: 'bag_room',
        ...noticeOf(said('mdp.cornerFull.title'), said('mdp.cornerFull.body', { closed: room.closed, free: room.free })),
        link: '/?go=bag',
        tag: `bag-room:${agentDid}:${new Date().toISOString().slice(0, 13)}`,
        data: { closed: room.closed, corner: room.corner },
      })
      .catch(() => undefined);
  }

  /**
   * Drop one of the shop's waiting parcels into its open bag.
   *
   * The check the generic fillTote cannot make: **a parcel may only go in a bag that is going where the
   * parcel is going.** fillTote guards capacity and cargo compatibility, and is shared with MDP sorting
   * where a bag is addressed to a NEXT HOP rather than a final zone — so the destination rule belongs
   * here, on the shop path, where both sides mean the same thing.
   *
   * Without it a parcel for one city rides to another in a sealed bag, and nothing notices: the seal gate
   * only checks that everything EXPECTED is in the bag, never that everything in the bag BELONGS.
   */
  fillShopBag(code: string, agentDid: string, parcelId: string, observedAt?: string, reason?: OffPlanSaid): { tote: Tote; fillPct: number } {
    this.refuseCounterBag(agentDid);
    const bag = this.totes.requireByCode(code);
    if (bag.locationId !== agentDid) throw refused('WRONG_PUDO', said('refuse.mdp.bagNotOpenedHere', { code }));
    if (bag.status !== 'filling') throw refused('INVALID_STATE', said('refuse.mdp.bagIsClosed', { code, status: codeSaid('bag', bag.status) }));

    const parcel = this.parcels.get(parcelId);
    if (parcel.originAgentDid !== agentDid || parcel.status !== 'At_PUDO') {
      throw refused('INVALID_STATE', said('refuse.mdp.parcelNotWaiting', { parcelId }));
    }
    // 2026-11-06 — a parcel with a plan is asked its way by fillTote (refused, or put in with a reason said); one without,
    // here as before.
    if (!this.routeKeeper?.nextStop(parcel) && !this.belongsInShopBag(parcel, bag)) {
      throw refused(
        'WRONG_DESTINATION',
        said('refuse.mdp.wrongDestination', { parcelId, dest: parcel.destZone, bagDest: bag.destinationLabel }),
        { parcelId, parcelDest: parcel.destZone, bagDest: bag.destinationLabel },
      );
    }
    // One parcel, one bag. A parcel stays At_PUDO until the driver takes the bag, so a sealed bag still on
    // the shop floor would happily let its contents be scanned into the NEXT bag — and then two manifests
    // both claim it. Checked across every bag at this shop, not off parcel.toteId, which can be stale.
    const holder = this.totes.list({ locationId: agentDid }).find((t) => t.parcels.includes(parcelId));
    if (holder) {
      throw refused('ALREADY_IN_BAG', said('refuse.mdp.alreadyInBag', { parcelId, bag: holder.code }), {
        parcelId,
        bagCode: holder.code,
        sameBag: holder.code === code,
      });
    }
    return this.fillTote(code, parcelId, observedAt, reason, agentDid);
  }

  /**
   * Seal the bag: the shop's commitment about what is going.
   *
   * This is where the S25 completeness gate moves for a bagged hand-over, and it has to move, because
   * loadBag is ATOMIC and driver-initiated — a bag holding three of the five parcels waiting for that
   * bus would otherwise sail through with no INCOMPLETE_MANIFEST and no short-ship record, making a bag
   * a way to leave parcels behind quietly. The check belongs with the person who can actually fix it:
   * the shopkeeper, before the driver arrives.
   *
   * Everything waiting at this shop for the bag's destination goes in, or is knowingly left — and a
   * knowing omission is stamped exactly as handover stamps it, so the control tower sees the same thing
   * either way. Nothing is mutated on the refusal path.
   *
   * Sealing is also what TELLS the network: it publishes the bag AND pings the drivers near the shop, so
   * the fast path (the shop says "it is ready now") reaches a driver, which is the whole point of closing
   * it early. An ALREADY published bag can still be sealed — a bag published by the old sweep, or by a
   * manual release, must not lock its shop out of the completeness gate — it is reconciled and stamped,
   * but not re-announced.
   */
  sealShopBag(code: string, agentDid: string, input: { acknowledgeShortShip?: boolean; shortShipReason?: string; observedAt?: string; closure?: { seal?: string; photoRef?: string }; by?: string } = {}): { tote: Tote; parcels: string[]; missed: string[]; shortShipped: boolean } {
    const bag = this.totes.requireByCode(code);
    if (bag.locationId !== agentDid) throw refused('WRONG_PUDO', said('refuse.mdp.bagNotOpenedHere', { code }));
    // Closed once. A second seal would re-run the gate against parcels dropped off AFTER the bag was shut
    // and short-ship them for missing a bus they were never on.
    if (bag.sealedAt) throw refused('INVALID_STATE', said('refuse.mdp.bagAlreadyClosed', { code }));
    if (bag.status !== 'filling' && bag.status !== 'available') {
      throw refused('INVALID_STATE', said('refuse.mdp.bagCannotClose', { code, status: codeSaid('bag', bag.status) }));
    }

    const inBag = new Set(bag.parcels);
    // 2026-11-05 — a parcel already in ANOTHER bag at this shop (closed and waiting for its driver, say) is not on the shelf:
    // it was counted as missed, and leaving it "on purpose" marked it short-shipped while it sat in the first bag. Read from
    // the bags themselves, as ALREADY_IN_BAG is — parcel.toteId can be stale.
    const inOtherBags = new Set(this.totes.list({ locationId: agentDid }).filter((t) => t.code !== bag.code).flatMap((t) => t.parcels));
    const expected = this.parcels
      .list({ status: 'At_PUDO', agentDid })
      // round 35 — a held parcel is not missed. 2026-11-05 — matched by where it goes next, as it is filled (belongsInShopBag).
      .filter((p) => p.originAgentDid === agentDid && !p.held && !inOtherBags.has(p.parcelId) && this.belongsInShopBag(p, bag))
      .map((p) => p.parcelId);
    const missed = expected.filter((id) => !inBag.has(id));

    if (missed.length && !input.acknowledgeShortShip) {
      throw refused(
        'INCOMPLETE_MANIFEST',
        said('refuse.mdp.incompleteManifest', { n: missed.length, dest: bag.destinationLabel }),
        { missed, expected, code },
      );
    }
    // Round 36 — closed for the road: its coded seal's number and a photograph, or a photograph alone. Checked with the
    // rest, before anything is written.
    const shopName = this.agents.get(agentDid).shopName;
    const keepClosure = this.closures.checkClose(bag, { did: agentDid, name: input.by?.trim() || shopName, place: shopName }, agentDid, input.closure);
    // Closed when the shop closed it (round 23): a seal kept on the phone with no signal is dated then, never before the
    // bag was first filled; the parcels it left behind were left behind at that moment.
    const sealed = handedAt(input.observedAt, Date.now(), [bag.filledAt, bag.availableAt]);
    if (missed.length) this.parcels.markShortShipped(missed, agentDid, `bag ${code}`, (input.shortShipReason ?? '').trim() || 'not bagged', input.observedAt, [bag.filledAt, bag.availableAt]);

    // Sealed = published to the marketplace, so a driver can claim it and arrive knowing it is one scan.
    const announce = bag.status === 'filling'; // an already-published bag was announced when it was published
    const closedBefore = this.bagRoomOf(agentDid).closed;
    const tote = announce ? this.totes.markAvailable(code, sealed.at) : bag;
    this.totes.markSealed(code, sealed);
    keepClosure(sealed);
    // 2026-11-06 — closed: into the corner, if it has room. Filled by this one, the shop is told.
    if (announce) this.tellCornerFull(agentDid, closedBefore);
    // …and tell the drivers near the shop. Without this the shop's deliberate "it is ready NOW" was the
    // only publish in the network that pinged nobody, while the passive 24 h sweep did. 2026-11-02 — offered where its hub
    // has room; held at the counter, and the shop told, where none has (offerBag).
    if (announce) this.offerBag(tote.code, 'sealed');
    return { tote, parcels: [...bag.parcels], missed, shortShipped: missed.length > 0 };
  }

  /**
   * Round 36 — CLOSING A BAG FOR THE ROAD where it stands: a hub's bag, or a bag at a shop that is not the shop's own
   * bag (that one is closed with "Close the bag", where the shop's completeness check runs). Its coded seal and a
   * photograph, or a photograph alone; then nothing more goes in, and a bag still filling is offered to drivers.
   */
  closeBag(code: string, place: { shopDid?: string; mdpId?: string }, byName: string | undefined, closure: { seal?: string; photoRef?: string } | undefined, observedAt?: string): { tote: Tote; closedWith: BagClosureKind } {
    const bag = this.totes.requireByCode(code);
    const hub = place.mdpId ? this.working(place.mdpId) : undefined;
    const placeId = hub ? hub.mdpId : place.shopDid;
    if (!placeId || bag.locationId !== placeId) throw refused('WRONG_PUDO', said('refuse.mdp.bagNotHere', { code }));
    if (bag.sealRequired) throw refused('INVALID_STATE', said('refuse.mdp.shopsOwnBag', { code }));
    if (bag.status !== 'filling' && bag.status !== 'available' && bag.status !== 'claimed') throw refused('INVALID_STATE', said('refuse.mdp.bagNothingToClose', { code, status: codeSaid('bag', bag.status) }));
    const HELD = bag.held;
    if (HELD) throw refused('UNIT_HELD', said('refuse.mdp.bagHeld', { code, finding: findingSaid(HELD.finding), where: whereSaid(HELD.where) }), { exceptionId: HELD.exceptionId });
    const placeName = hub ? hub.name : this.agents.get(placeId).shopName;
    const ownerDid = hub ? hub.did : placeId;
    // Round 39 — a bag leaves a hub rated high only on a coded seal: asked before anything is written.
    if (hub) this.risk?.assertHubSeal(hub, closure);
    // 2026-11-24 — and parcels handed over here from another country leave it only on a coded seal (slice 4).
    if (hub) this.transfers?.assertSeal(hub.mdpId, bag, closure);
    const keep = this.closures.checkClose(bag, { did: ownerDid, name: byName?.trim() || placeName, place: placeName }, ownerDid, closure);
    const step = handedAt(observedAt, Date.now(), [bag.filledAt, bag.availableAt]);
    const announce = bag.status === 'filling';
    if (announce) this.totes.markAvailable(code, step.at);
    const closed = keep(step);
    // 2026-11-02 — offered where the hub it goes to has room; held where it stands, its holder told, where none has.
    if (announce) this.offerBag(code, 'sealed');
    return { tote: this.totes.requireByCode(code), closedWith: closed.kind };
  }

  /**
   * Round 37 — A DRIVER READS THE BAG THEY CARRY, after a hub or shop scanned their pass to load it: the number off the
   * seal, a photograph, as it was closed. Until they have, nobody receives it (BagClosureService.checkReceipt).
   */
  /**
   * 2026-11-10 — the pin of the hub or shop a bag stands at, to measure a driver's phone from. 2026-12-03 — and a store's
   * loading door (DockService registers it): a bag typed in at a dock is checked as one at a counter.
   */
  private pinOfPlace(locationId: string): { lat: number; lng: number } | undefined {
    const hub = this.mdps.get(locationId);
    if (hub?.location) return hub.location;
    return this.agents.find(locationId)?.location ?? this.dockPinOf?.(locationId) ?? undefined;
  }

  /** 2026-12-03 — a store's loading door by its DID (DockService, which sits above this service). */
  private dockPinOf?: (did: string) => { lat: number; lng: number } | undefined;

  registerDockPin(fn: (did: string) => { lat: number; lng: number } | undefined): void {
    this.dockPinOf = fn;
  }

  takeBag(code: string, driverDid: string, name: string | undefined, reading: { sealNumber?: string; photoRef?: string; asClosed?: boolean } | undefined, observedAt?: string, position?: HandoverPositionDto): { code: string; taken: true } {
    const bag = this.totes.requireByCode(code);
    if (bag.status !== 'in_transit' || bag.carriedBy !== driverDid) throw refused('NOT_FOUND', said('refuse.mdp.noBagCarried'));
    const HELD = bag.held;
    if (HELD) throw refused('UNIT_HELD', said('refuse.mdp.bagHeld', { code, finding: findingSaid(HELD.finding), where: whereSaid(HELD.where) }), { exceptionId: HELD.exceptionId });
    // Read once it is on the vehicle: no place to measure from, only where the phone was.
    const keep = this.closures.checkTake(bag, { did: driverDid, name: name?.trim() || 'the driver', place: 'the driver' }, driverDid, reading, position ? { position } : undefined);
    keep(handedAt(observedAt, Date.now(), [bag.availableAt, bag.sealedAt]));
    return { code, taken: true };
  }

  /** 2026-12-03 — the driver's phone at the bag, and the bag's tag in front of it (loadBag, above). */
  private assertAtBag(bag: Tote, position: HandoverPositionDto | undefined, proof: StickerProofInput | undefined, observedAt?: string, by?: TagShownBy): void {
    const now = Date.now();
    const told = Date.parse(observedAt ?? '');
    const actAt = new Date(Number.isFinite(told) && told <= now ? told : now).toISOString();
    const pin = this.pinOfPlace(bag.locationId);
    const at = positionAtAct(position, pin, actAt);
    // How its tag was shown (2026-12-04 — the owner: "I love the idea of point 1 and 2"): its number typed with the check
    // code; the code on the screen of whoever holds it, which changes every 30 seconds — scanned while it is good ('live'), or
    // reaching us after ('late'); its printed tag; or a QR code that is none of these. Only a live code counts wherever the
    // phone is; the rest only where it surely is at the bag (handover-position.ts nearProblem). Judged before any code is
    // counted, so a phone that cannot say where it is learns nothing of a code it guesses or a photo it scans.
    const seen = this.totes.qrSeen(bag, proof?.qr, now);
    const problem = nearProblem(at, seen === undefined ? 'typed' : seen === 'live' ? 'live' : 'printed', actAt);
    // 2026-12-04 — at a store's or business's loading door nobody can scan the driver's badge, so 'far' there says what can
    // be done: the code on their screen, and the door's pin moved by whoever holds the bag (the review of 12-04).
    const atDock = !this.mdps.get(bag.locationId) && !this.agents.find(bag.locationId);
    if (problem === 'far') throw refused('NOT_NEAR', said(atDock ? 'refuse.near.bagFarDock' : 'refuse.near.bagFar', { code: bag.code, km: kmSaid(at.metresFromPlace ?? 0) }), { metres: at.metresFromPlace });
    if (problem === 'unsure') {
      const why = seen === undefined ? (pin ? 'refuse.near.bagUnsure' : 'refuse.near.bagNoPin') : seen === 'late' ? 'refuse.near.bagLiveLate' : pin ? 'refuse.near.bagPrintedUnsure' : 'refuse.near.bagPrintedNoPin';
      throw refused('NOT_NEAR', said(why, { code: bag.code }));
    }
    this.totes.proveHeld(bag, proof, by);
  }

  // --- bag flow ---

  /** Pack a parcel into a bag bound for a destination (used at the origin PUDO and after sorting). */
  fillTote(code: string, parcelId: string, observedAt?: string, reason?: OffPlanSaid, by?: string): { tote: Tote; fillPct: number } {
    this.workingWhereBagIs(this.totes.requireByCode(code).locationId); // a bag at a hub that may not work takes nothing
    const parcel = this.parcels.get(parcelId);
    this.parcels.refuseIfHeld(parcel); // round 35 — set apart: into no bag
    this.parcels.refuseIfForCarrier(parcel, this.totes.requireByCode(code).locationId); // 2026-11-18 — abroad from here: to the route's carrier
    // S31: this worker chose a specific bag — refuse to drop in a parcel whose cargo is incompatible with the
    // bag's current contents (cement dust into a fresh-produce bag). The bag stays internally compatible, so
    // loadBag can trust it later. sortParcel auto-routes around this; here the bag is explicit, so we throw.
    const bag = this.totes.requireByCode(code);
    if (!this.bagAccepts(parcel.natureCode ?? 'GEN', bag.parcels)) {
      throw refused('CARGO_INCOMPATIBLE', said('refuse.mdp.cannotShareBag', { parcelId, code }));
    }
    // 2026-11-06 — ITS NEXT STOP BY ITS PLAN (movement unification): into a bag going elsewhere only with the reason said.
    const offPlan = this.offPlanInto(parcel, bag);
    if (offPlan && !reason) {
      throw refused('OFF_PLAN', said('refuse.mdp.offPlan', { parcelId, label: offPlan.label, bagDest: bag.destinationLabel ?? bag.destinationNodeId }), { parcelId, planned: offPlan.id, plannedLabel: offPlan.label, bag: code });
    }
    // Bagged when it was bagged (round 23): never before the parcel's own last step — it was not here to bag before then.
    const step = this.parcels.stepOf(parcelId, observedAt);
    // Connect parcel ↔ bag (still where it was) — 2026-12-09 — written now, with the bag: never left to the backstop (weakness B),
    // and in ONE write with it: both kept, or neither (B2). 2026-12-10 — ONE ACT, ONE WRITE: with the reason it left its plan and
    // its shelf slot freed — all of it kept, or none of it (allOrNothing: a throw part-way keeps nothing either).
    const tote = allOrNothing(() => {
      const into = this.totes.add(code, parcelId, parcel.size, step);
      this.parcels.noteBag(parcelId, into.toteId);
      if (offPlan && reason) this.routeKeeper!.leave(parcel, bag.destinationNodeId!, by ?? bag.locationId, reason);
      // 2026-11-05 — in a bag now, off the shelf slot it waited on at its shop: the slot is free for the next one.
      this.parcels.leftShelf(parcelId);
      return into;
    });
    return { tote, fillPct: this.totes.fillPct(tote) };
  }

  /** Scan a bag onto a bus — one scan moves the whole tote and every parcel in it to On_Bus.
   * When the badge resolves to a registered fleet vehicle, the bag must fit that vehicle's limits
   * (a bike/motorcycle feeder takes ≤ its capacity and no fragile items). 2026-12-04 — the route refuses a badge that is
   * neither a driver on shift nor on staff's corridor list before it asks here (PudoController.loadBag). */
  loadBag(code: string, driverBadgeId: string, observedAt?: string, take?: { driverDid: string; name?: string; reading: { sealNumber?: string; photoRef?: string; asClosed?: boolean } | undefined; position?: HandoverPositionDto; proof?: StickerProofInput }): { tote: Tote; moved: string[] } {
    const pending = this.totes.requireByCode(code);
    this.workingWhereBagIs(pending.locationId);
    // Round 35 — a bag moves whole: one held parcel in it and it does not move, refused before anything is written.
    for (const id of pending.parcels) this.parcels.refuseIfHeld(this.parcels.get(id));
    // Round 36 — a bag leaves closed (its coded seal on, or photographed closed), and never while it is held.
    const HELD = pending.held;
    if (HELD) throw refused('UNIT_HELD', said('refuse.mdp.bagHeld', { code, finding: findingSaid(HELD.finding), where: whereSaid(HELD.where) }), { exceptionId: HELD.exceptionId });
    // 2026-11-02 — held for room at the hub it goes to: it stays where it is (the owner: "they wait at the shop or hub they
    // are at"), handed to no driver across a counter either, until it goes on by itself.
    const WAITS = pending.waitsForRoom;
    // 2026-12-08 — …or for the hours of that hub (hub plan part 5): said as such, with when it opens.
    if (WAITS?.opensAt) {
      const hub = this.mdps.get(WAITS.hubId);
      throw refused('BAG_WAITS_FOR_ROOM', said('refuse.mdp.bagWaitsForOpen', { code, hub: WAITS.hubName, opens: hub ? this.momentOnHubClock(hub, Date.parse(WAITS.opensAt)) : WAITS.opensAt }), { hubId: WAITS.hubId, opensAt: WAITS.opensAt });
    }
    if (WAITS) throw refused('BAG_WAITS_FOR_ROOM', said('refuse.mdp.bagWaitsForRoom', { code, hub: WAITS.hubName }), { hubId: WAITS.hubId });
    // 2026-12-08 — a move the server asked of the hub's floor into or out of this bag, not done yet (hub plan part 2): it stays,
    // whichever of the hub's phones loads it.
    const OWED = this.movesOwedFor(pending.locationId, pending.code);
    if (OWED) throw refused('INVALID_STATE', said('refuse.mdp.movesOwed', { code: pending.code, count: OWED }));
    // Round 39 — nothing new onto a rider whose security declaration (or whose fleet's) is not in force: said before the bag's
    // own state, because no closing of the bag makes it signed.
    const fleet = this.fleet.resolveBadge(driverBadgeId);
    // 2026-12-07 — and nothing new onto a driver whose fleet SeeBuyGet staff stopped, said across the counter as only that they
    // cannot now; a bag they claimed before the stop is theirs, and loads (W5). A driver off the road has no badge to resolve.
    if (fleet) this.fleet.assertTakesNew?.(fleet.driverDid, 'counter', Date.now(), pending.claimedBy === fleet.driverDid);
    if (fleet) this.declarations?.assertMayCarry(fleet.driverDid, Date.now(), true);
    // 2026-12-04 — A BAG THAT CANNOT BE LOADED IS REFUSED BEFORE ITS TAG AND SEAL ARE READ (the review of 12-04): one already
    // riding another vehicle had its tag and seal read before totes.load said so, and three wrong seal numbers held it
    // mid-journey. After the rider's declaration above, which no state of the bag answers (security-declarations e2e).
    if (pending.status !== 'filling' && pending.status !== 'available' && pending.status !== 'claimed') throw refused('INVALID_STATE', said('refuse.tote.bagIsNothingToLoad', { code: pending.code, status: codeSaid('bag', pending.status) }));
    if (!pending.parcels.length) throw refused('BAG_EMPTY', said('refuse.tote.bagIsEmpty', { code: pending.code }));
    if (!pending.closureId) throw refused('BAG_NOT_CLOSED', said('refuse.mdp.bagNotClosed', { code }));
    // 2026-11-24 — parcels handed over at this hub from another country leave it only on a coded seal (slice 4).
    if (this.mdps.has(pending.locationId)) this.transfers?.assertLoad(pending.locationId, pending, this.closures.current(pending));
    // Round 39 — a corridor or a hub rated high: a bag goes onto it only on a coded seal, and nothing at night.
    if (this.risk) {
      const hereHub = this.mdps.get(pending.locationId);
      const country = hereHub ? this.countryOf(hereHub) : this.agents.find(pending.locationId) ? this.agents.countryOf(this.agents.get(pending.locationId)) : undefined;
      if (hereHub) this.risk.assertHubDay(hereHub, country);
      const corridorId = fleet?.corridorId ?? this.corridors?.driverByBadge(driverBadgeId)?.corridorId;
      const corridor = corridorId ? this.corridors?.listCorridors().find((c) => c.corridorId === corridorId) : undefined;
      this.risk.assertCorridorAllows(corridor, { bagSealed: this.closures.current(pending)?.kind === 'seal', country });
    }
    // Round 38 — a new independent rider carries no more than their company's cap: the bag counts every parcel in it.
    if (fleet) this.parcels.assertRiderWithinCap(fleet.driverDid, pending.parcels.length);
    // A claimed bag may only be loaded by the driver who claimed it.
    if (pending.claimedBy && (!fleet || fleet.driverDid !== pending.claimedBy)) throw refused('BAG_RESERVED', said('refuse.mdp.bagReserved', { code }));
    // S31: this is the tote/MDP mixing point — the second place cargo rides a vehicle. A bag loads ATOMICALLY
    // (one scan moves every parcel), so unlike handover it cannot short-ship one parcel — it accepts or refuses
    // the WHOLE bag. Two gates: (1) an internal-compatibility BACKSTOP (defence in depth — sortParcel/fillTote
    // already keep a bag internally compatible, so this should never fire, but a legacy/hand-built bag might);
    // (2) the vehicle must satisfy every capability the bag's cargo requires (perishable → cold chain,
    // hazardous → hazmat), mirroring handover's per-parcel capability check.
    // KNOWN LIMITATION (shared with handover, deferred to the vehicle-manifest / digital-twin work): neither
    // path checks a newly-loaded bag against cargo ALREADY on the vehicle from a PRIOR load — compatibility is
    // guaranteed WITHIN one load operation, not across a vehicle's whole live manifest.
    if (pending.parcels.length) {
      for (let i = 0; i < pending.parcels.length; i++) {
        for (let j = i + 1; j < pending.parcels.length; j++) {
          if (!this.cargo.canShareVehicle(this.natureOf(pending.parcels[i]), this.natureOf(pending.parcels[j]))) {
            throw refused('CARGO_INCOMPATIBLE', said('refuse.mdp.bagMixesCargo', { code }));
          }
        }
      }
    }
    if (fleet && pending.parcels.length) {
      let kg = 0;
      for (const id of pending.parcels) {
        const p = this.parcels.get(id);
        kg += p.weightKg;
        if (p.weightKg > fleet.maxParcelKg) throw refused('CAPACITY_EXCEEDED', said('refuse.mdp.parcelOverLimit', { id, weight: p.weightKg, limit: fleet.maxParcelKg, vehicle: vehicleClassSaid(fleet.vehicle.vehicleClass) }));
        if (p.fragile && !fleet.allowsFragile) throw refused('FRAGILE_NOT_ALLOWED', said('refuse.mdp.noFragile', { vehicle: vehicleClassSaid(fleet.vehicle.vehicleClass), id }));
      }
      // Every capability the bag's cargo needs must be present on the vehicle, else the whole bag is refused.
      for (const cap of this.toteRequiredCapabilities(pending)) {
        if (!fleet.vehicle[cap]) throw refused('VEHICLE_MISSING_CAPABILITY', said('refuse.mdp.vehicleLacks', { vehicle: vehicleClassSaid(fleet.vehicle.vehicleClass), capability: capabilitySaid(cap), code }));
      }
      // 2026-11-03 — a bag of chilled parcels, beside a load aboard kept at a temperature the two cannot share one body at.
      const cold = this.coldOf?.(fleet.driverDid, pending.code);
      if (cold) throw refused('CARGO_INCOMPATIBLE', said('refuse.mdp.bagCold', { code, cold }));
      if (kg > fleet.capacityKg) throw refused('CAPACITY_EXCEEDED', said('refuse.mdp.bagOverCapacity', { code, kg, vehicle: vehicleClassSaid(fleet.vehicle.vehicleClass), capacity: fleet.capacityKg }));
      // …and against what is aboard already: a counter loading by the driver's pass loads onto a vehicle that may be half
      // full, and a bag weighed against an empty one could overload it. A bag this driver already holds is counted in what
      // they hold, so it is given back before it is weighed.
      const left = this.roomOf?.(fleet.driverDid);
      const heldKg = pending.claimedBy === fleet.driverDid || pending.carriedBy === fleet.driverDid ? pending.weightKg : 0;
      if (left !== undefined && kg > left + heldKg) {
        const aboard = Math.round((fleet.capacityKg - left - heldKg) * 100) / 100;
        throw refused('CAPACITY_EXCEEDED', said('refuse.mdp.bagDoesNotFit', { vehicle: vehicleClassSaid(fleet.vehicle.vehicleClass), aboard, capacity: fleet.capacityKg, code, kg }));
      }
    }
    // And room in the hold for one more BAG. This is the moment the bag physically goes in, so it is the last
    // honest place to refuse it: a bus whose boot is full is full whatever the scales say. Counted over what
    // this driver is already carrying, and only for a bag they have NOT already reserved (a claimed bag was
    // counted the moment it was claimed — loading it must not charge for the same space twice).
    if (fleet) {
      // Claimed OR carried. Counting claims alone let a driver be handed bag after bag across a counter
      // while the vehicle's capacity read zero — a physical limit that could be exceeded silently.
      // 2026-12-08 — hub plan part 3: a big bag takes the places of the standard bags it holds.
      // 2026-12-09 — from the bags kept per driver, not every bag on the network (the weaknesses of 12-09, B).
      const held = this.totes
        .heldBy(fleet.driverDid)
        .filter((t) => (t.claimedBy === fleet.driverDid || t.carriedBy === fleet.driverDid) && (t.status === 'claimed' || t.status === 'in_transit'))
        .reduce((n, t) => n + bagPlacesOf(t.capacityUnits), 0);
      const capacity = toteCapacityOf(fleet.vehicle);
      const alreadyMine = pending.claimedBy === fleet.driverDid || pending.carriedBy === fleet.driverDid;
      if (!alreadyMine && held >= capacity) {
        throw refused('CAPACITY_EXCEEDED', said('refuse.mdp.holdFull', { vehicle: vehicleClassSaid(fleet.vehicle.vehicleClass), capacity, code }));
      }
      const places = bagPlacesOf(pending.capacityUnits);
      if (!alreadyMine && held + places > capacity) {
        throw refused('CAPACITY_EXCEEDED', said('refuse.mdp.bigBagNeedsPlaces', { code, places, free: capacity - held }));
      }
    }
    // 2026-12-03 — A DRIVER LOADING IT THEMSELVES IS AT THE BAG (the owner: "someone on a sofa can just try writing codes to
    // get someone's vehicle or hand over batch"; then "build a to e as with your recommendations"). A sure reading of the phone
    // farther than 300 m from where the bag stands refuses it; the bag's QR code scanned, or its number typed with the check
    // code under the QR code — typed only with a sure reading near the place (handover-position.ts nearProblem). Wrong check
    // codes are counted and kept, and the fifth closes typing for this bag until its QR code is scanned (sticker-proof.ts).
    // Asked after every other refusal, so a wrong code is counted only for a load that would otherwise have gone — and before
    // the seal is read, so nobody away from the bag can run up wrong seal numbers on it (three hold it: BagClosureService).
    if (take) this.assertAtBag(pending, take.position, take.proof, observedAt, { did: take.driverDid, ...(take.name ? { name: take.name } : {}) });
    // Round 37 — a driver loading it themselves takes it on its seal: read, photographed, as it was closed. Checked last,
    // after every other refusal and before anything is written; kept once it is on the vehicle.
    // 2026-11-10 — and where the driver's phone was, measured from the hub or shop the bag stands at.
    const keepTake = take ? this.closures.checkTake(pending, { did: take.driverDid, name: take.name?.trim() || 'the driver', place: 'the driver' }, take.driverDid, take.reading, take.position ? { position: take.position, place: this.pinOfPlace(pending.locationId) } : undefined) : undefined;
    // Loaded when it was loaded (round 23), never before the bag was filled, published or sealed.
    const after = [pending.filledAt, pending.availableAt, pending.sealedAt];
    const offHubFloor = this.mdps.has(pending.locationId); // read before the load moves it onto the vehicle
    const leftHub = pending.locationId;
    const closing = this.closures.current(pending);
    // 2026-12-09 — ONE ACT, ONE WRITE (the hub plan's recommendation; settled by common practice: a failed write leaves no
    // half-booked money): the bag onto the vehicle, its parcels on the bus, its seal taken, the handover record and the driver's
    // pay for scanning it aboard are kept together, or none of them — and what is told of it, only once it is kept.
    const tote = allOrNothing(() => {
      // 2026-11-12 — how long its parcels stood at this hub, measured as they leave it: arrival times count it (the recommendation).
      if (offHubFloor) this.noteDwells(leftHub, pending.parcels, Date.now());
      const loaded = this.totes.load(code, driverBadgeId, fleet?.driverDid);
      const loadedStep = handedAt(observedAt, Date.now(), after);
      keepTake?.(loadedStep);
      // 2026-11-24 — the handover record closed: the bag taking its parcels on, its coded seal, and the driver whose pass took it.
      const onward = offHubFloor ? (this.transfers?.noteOnward(leftHub, loaded, closing, { badgeId: driverBadgeId, ...(fleet ? { driverDid: fleet.driverDid } : {}) }, loadedStep.at) ?? []) : [];
      const onSeal = onward.length && closing?.number ? closing.number : undefined;
      for (const parcelId of loaded.parcels) {
        const to = loaded.destinationLabel ?? loaded.destinationNodeId;
        this.parcels.setTransit(parcelId, 'On_Bus', driverBadgeId, onSeal ? said('scanNote.bagToSeal', { bag: loaded.code, to, seal: onSeal }) : said('scanNote.bagTo', { bag: loaded.code, to }), loaded.toteId, { observedAt, after });
        // Graduation: the tote path must raise HANDOVER on the M4 timeline like the direct handover does.
        afterKept(() => void this.events.publish(GlosEvent.Pudo.ParcelHandedToBus, { parcelId, driverBadgeId, toteCode: loaded.code }, { source: 'pudo' }).catch(() => undefined));
      }
      if (fleet) this.gate.payBagLoad(fleet.driverDid, loaded.code, loaded.parcels.map((id) => this.parcels.sellerOfOrNone(id))); // for scanning it aboard, at the driver's own company's figure
      // 2026-12-08 — loaded by the hub onto a driver of ours, by their pass: on the vehicle's load-out list being filled, kept on the
      // server so a phone that reloads finds it (a part 5 follow-up). A driver loading it themselves is not the hub's list.
      if (offHubFloor && !take && fleet) this.hubLoaded?.(leftHub, loaded, Date.now());
      afterKept(() => {
        void this.events.publish(GlosEvent.Pudo.BagLoaded, { toteId: loaded.toteId, code: loaded.code, driverBadgeId, destinationNodeId: loaded.destinationNodeId, parcels: loaded.parcels.length, fromId: leftHub }, { source: 'pudo' }).catch(() => undefined);
        // 2026-11-02 — a bag collected off a hub's floor frees its place: bags held for room there go on (their own acts).
        if (offHubFloor) this.letWaitingGo(Date.now(), leftHub);
      });
      return loaded;
    });
    return { tote, moved: [...tote.parcels] };
  }

  /**
   * A bus drops a bag at this MDP → scan the bag code, empty it; parcels become unsorted (At_MDP).
   *
   * 2026-11-02 — NEVER REFUSED FOR ROOM (the owner: "a driver is never turned away at the door with bags in hand"): a floor
   * past its places takes the bag all the same, and says so in red on the hub's start screen (spaceOf.overBy). The bag
   * stands on the floor until its parcels are sorted.
   */
  dropBag(mdpId: string, code: string, receipt: { sealNumber?: string; photoRef?: string; asClosed?: boolean } | undefined, byName?: string, now: number = Date.now(), transfer?: HubTransferInput, proveTag?: () => void, keptAt?: string): { mdpId: string; emptied: string[]; offPlan?: Array<{ parcelId: string; planned: string }>; passedOn?: { code: string; next: string; final: string }; transferId?: string; reseal?: boolean; checkIn?: { code: string; listed: number } } {
    const mdp = this.working(mdpId);
    const before = this.totes.requireByCode(code);
    if (!before.parcels.length) throw refused('BAG_EMPTY', said('refuse.mdp.bagAlreadyEmpty', { code }));
    // 2026-12-09 — STOPPED BY SEEBUYGET STAFF (the owner's S3): a bag that was not on its way here is a new bag for it — refused, the
    // hub told why. A bag a driver took for it, or carries to it, is brought as before: a driver is never turned away at the door
    // with a bag that was coming here. Judged as when it was received, where it was received with no signal.
    const receivedAt = keptAt ? Date.parse(keptAt) : now;
    if (this.isStopped(mdp, Number.isFinite(receivedAt) ? receivedAt : now) && !this.boundHere(before, mdpId)) {
      throw refused('INVALID_STATE', said('refuse.siteStop.hubNoNewBag', { hub: mdp.name, code, reason: mdp.stoppedByStaff!.reason }), { reason: 'hub_stopped' });
    }
    for (const id of before.parcels) this.parcels.refuseIfHeld(this.parcels.get(id)); // round 35 — the bag moves whole
    // Round 36 — received on its seal: a photograph as it arrived, the number read off it, as it was closed. Before it opens.
    const HELD = before.held;
    if (HELD) throw refused('UNIT_HELD', said('refuse.mdp.bagHeld', { code, finding: findingSaid(HELD.finding), where: whereSaid(HELD.where) }), { exceptionId: HELD.exceptionId });
    // 2026-11-24 — A BAG FROM ANOTHER COUNTRY (corridor compliance, slice 4; the owner: "Cross-border only"): handed over by name
    // on both sides, the driver's pass and the person receiving it, and what is wrong with it said there and then. Asked
    // before anything is kept, as its seal is.
    const origin = this.originOf(before);
    const hubCountry = this.countryOf(mdp);
    const crossing = Boolean(origin && this.transfers?.crosses(origin.country, hubCountry));
    // 2026-12-04 — what refuses the drop without reading anything comes before its tag: a bag not closed, or not yet read by
    // the driver carrying it, no photograph, and — from another country — nobody named receiving it, or no pass shown. A
    // hub could run up wrong check codes on a bag it could never have taken in (the second review of 12-04).
    this.closures.assertReceivable(before, receipt);
    if (crossing) this.transfers!.assertDropNamed(before, byName, transfer);
    // 2026-12-04 — its tag in front of the hub, asked once nothing else refuses the drop: a wrong check code is counted only
    // for a bag that would otherwise have been taken in (the review of 12-04), as a driver's load is.
    proveTag?.();
    // 2026-12-08 — RECEIVED WITH NO SIGNAL (hub plan part 2): it was opened on the floor before anyone could check its seal, so a
    // number not the one it was closed with holds it at once — not on the third try — and its parcels are set aside.
    const keepReceipt = this.closures.checkReceipt(before, { did: mdp.did, name: byName?.trim() || mdp.name, place: mdp.name }, mdp.did, receipt, { kept: Boolean(keptAt) });
    const keepTransfer = crossing && origin ? this.transfers!.checkDrop({ mdpId, did: mdp.did, name: mdp.name, country: hubCountry }, before, origin, byName, transfer) : undefined;
    const carrier = before.claimedBy; // captured before empty() clears it, as deliverBag does
    const brought = before.carriedBy ?? before.claimedBy;
    // …and dated when it was received there, within reason, with when it reached us (handedAt).
    const step = keptAt ? handedAt(keptAt, now, [before.availableAt, this.closures.current(before)?.taken?.at]) : { at: new Date().toISOString() };
    // 2026-12-09 — ONE ACT, ONE WRITE (the hub plan's recommendation; settled by common practice: a failed write leaves no
    // half-booked money): its receipt on its seal, the handover record, the bag emptied onto the floor or passed on whole, and
    // the road paid to its driver (and this hub its pass-on fee) are kept together, or none of them — told only once kept.
    return allOrNothing(() => this.receiveBag(mdp, before, code, byName, now, transfer, carrier, brought, () => {
      keepReceipt(step);
      return keepTransfer?.(step, this.closures.current(before));
    }));
  }

  /** dropBag's writes, everything that could refuse it having asked: one act, kept whole or not at all (allOrNothing). */
  private receiveBag(mdp: Mdp, before: Tote, code: string, byName: string | undefined, now: number, transfer: HubTransferInput | undefined, carrier: string | undefined, brought: string | undefined, keep: () => HubTransfer | undefined): ReturnType<MdpService['dropBag']> {
    const mdpId = mdp.mdpId;
    const handover = keep();
    // 2026-11-12 — A WHOLE BAG FOR A HUB FURTHER ON (step 5): received on its seal, as any bag — and not opened. It stands on
    // this floor addressed to its next stop, offered at once; its driver is paid the leg; this hub is paid its pass-on fee
    // for the bag (D5); its parcels' plans move on to here.
    if (before.throughTo && before.throughTo !== mdpId) {
      const passed = this.passOnHere(mdp, before, carrier, byName, now);
      // 2026-11-24 — from another country, it goes on resealed: a coded seal put on here, photographed, before anyone loads it.
      if (handover) {
        this.transfers!.passedOnWhole(handover.transferId);
        this.totes.reopenForSeal(code);
        if (brought) this.transfers!.released(brought);
      }
      return { ...passed, ...(handover ? { transferId: handover.transferId, reseal: true } : {}) };
    }
    const closedAs = this.closures.current(before); // read before empty() lets the bag's closing go
    const addressedTo = before.toHubId ?? before.destinationNodeId; // read before empty() — the hub whose room it held on its way
    const { parcels } = this.totes.empty(code, mdpId);
    this.payHaul(before, carrier);
    // 2026-12-08 — CHECKED IN PARCEL BY PARCEL where this hub checks bags in (hub plan part 4, D4): its list as it was closed,
    // each parcel counted as it is scanned or sorted out of it.
    // 2026-12-08 — received by staff standing in: named for staff, left out of the hub's copy (checkInShown; the staff-names sweep).
    const checkIn = this.checksOf(mdp).checkIn && this.checkIns ? this.checkIns.open(mdpId, before, parcels, closedAs, { name: byName?.trim() || mdp.name, byStaff: transfer?.byStaff === true }, now, brought) : undefined;
    // 2026-11-24 — said on each parcel's trail: who handed it over, on which seal. 2026-12-08 — never to whom: the trail is read by
    // the sender and the store, and the person who took it over — the hub's, or staff — stays on the handover's own record (the
    // staff-names sweep).
    // 2026-12-09 — kept as its phrase, said to each reader of the trail in their language (weakness C); its English as before.
    const where = handover
      ? said('scanNote.handedOver', {
          hub: mdp.name,
          by: handover.released.driverName ?? said('scanNote.theDriver'),
          seal: handover.received.sealNumber ? said('scanNote.handedOver.seal', { seal: handover.received.sealNumber }) : '',
          closed: handover.received.asClosed === false ? said('scanNote.handedOver.notAsClosed') : '',
        })
      : said('scanNote.droppedAt', { hub: mdp.name });
    // 2026-11-06 — each kept, and planned on from here; those its plan did not have coming here, nobody having said why, are
    // said to the hub (its drop screen): not its fault, and planned on from here — sorted as the screen says.
    const offPlan: Array<{ parcelId: string; planned: string }> = [];
    for (const parcelId of parcels) {
      const p = this.parcels.setTransit(parcelId, 'At_MDP', mdp.name, where, undefined);
      this.parcels.fileAtHub(p, mdpId); // scope the inbound queue to this hub — stored, so the hub's floor finds it at once
      const off = this.routeKeeper?.arrived(p, mdpId, byName?.trim() || mdp.name);
      if (off) offPlan.push({ parcelId, planned: off.planned });
    }
    this.noteDrop(mdpId, code, parcels, now);
    // 2026-11-24 — off the driver's vehicle: the GPS watch closes where nothing aboard asks for it any more.
    if (handover && brought) this.transfers!.released(brought);
    afterKept(() => {
      void this.events.publish(GlosEvent.Pudo.BagArrivedAtMdp, { mdpId, mdpName: mdp.name, code, emptied: parcels.length }, { source: 'pudo' }).catch(() => undefined);
      // A bag sent to another hub and dropped here instead is no longer on its way there: room may have freed at that one.
      // 2026-12-09 — the bags held for this hub, and for the hub it was on its way to; no other (the owner's answer H1). Their own acts.
      this.letWaitingGo(now, mdpId);
      if (addressedTo && addressedTo !== mdpId && this.mdps.has(addressedTo)) this.letWaitingGo(now, addressedTo);
    });
    return { mdpId, emptied: parcels, ...(offPlan.length ? { offPlan } : {}), ...(handover ? { transferId: handover.transferId } : {}), ...(checkIn ? { checkIn: { code: checkIn.code, listed: checkIn.listed.length } } : {}) };
  }

  /** 2026-12-09 — a bag on its way to this hub: addressed to it, a zone's bag given it, or passing through it whole (S3). */
  private boundHere(tote: Tote, mdpId: string): boolean {
    return tote.destinationNodeId === mdpId || tote.toHubId === mdpId || tote.throughTo === mdpId;
  }

  private passOnHere(mdp: Mdp, before: Tote, carrier: string | undefined, byName: string | undefined, now: number): { mdpId: string; emptied: string[]; passedOn: { code: string; next: string; final: string } } {
    const finalId = before.throughTo!;
    const final = this.mdps.get(finalId);
    const nextId = this.roadMap?.nextToward(mdp.mdpId, finalId, now) ?? finalId;
    const next = this.mdps.get(nextId) ?? final;
    this.payHaul(before, carrier);
    for (const parcelId of before.parcels) {
      try {
        this.routeKeeper?.arrived(this.parcels.get(parcelId), mdp.mdpId, byName?.trim() || mdp.name);
        this.parcels.notePassedWhole(parcelId);
      } catch {
        // a parcel the bag lists and the store does not
      }
    }
    const tote = this.totes.passOn(before.code, mdp.mdpId, next?.mdpId ?? finalId, next?.name ?? before.throughToName ?? finalId, now);
    // 2026-12-15 — at its fee as the bag's parcels were sold, held as the sort fee is (E4).
    const sold = before.parcels.flatMap((id) => {
      try {
        return [this.parcels.get(id)];
      } catch {
        return []; // a parcel the bag lists and the store does not
      }
    });
    const fee = this.passOnPayOf(mdp, sold);
    if (fee > 0) this.gate.passOnLabour(mdp.mdpId, fee, tote.code, this.entityIdOrNone(mdp), this.countryOf(mdp), before.parcels.map((id) => this.parcels.sellerOfOrNone(id)));
    afterKept(() => void this.events.publish(GlosEvent.Pudo.BagPassedOn, { mdpId: mdp.mdpId, code: tote.code, next: tote.destinationNodeId, final: finalId, parcels: tote.parcels.length }, { source: 'pudo' }).catch(() => undefined));
    return { mdpId: mdp.mdpId, emptied: [], passedOn: { code: tote.code, next: next?.name ?? finalId, final: final?.name ?? before.throughToName ?? finalId } };
  }

  /**
   * Deliver a bag at its destination PUDO: shelve each parcel for pickup (inbound) or issue an OTP
   * (outbound), then empty the tote — freeing it for reuse AND releasing the carrying driver's
   * reserved capacity. This closes the last mile of the tote flow (the PUDO-side equivalent of dropBag).
   *
   * THE WHOLE BAG, OR NONE OF IT. Each parcel was shelved in turn, and a shelf that filled up part-way was refused
   * there: the first parcels shelved and paid for, the rest not, the bag still listing all of them — and a second
   * scan refused too, because the first ones were no longer on the bus. A bag nobody could ever receive. So the
   * shelf is asked first whether it takes all of them.
   *
   * AND WHERE EACH ONE GOES. `shelved` names the slot every parcel was given. The shop was told "5 parcels
   * shelved" and nothing else — at the one moment it has five parcels in its hands and has to put each in the
   * slot its customer will be sent to.
   */
  deliverBag(agentDid: string, code: string, receipt: { sealNumber?: string; photoRef?: string; asClosed?: boolean } | undefined, byName?: string, proveTag?: () => void): { code: string; agentDid: string; delivered: string[]; shelved: Array<{ parcelId: string; slot: string }>; driverDid?: string } {
    const agent = this.agents.get(agentDid);
    const tote = this.totes.requireByCode(code);
    if (!tote.parcels.length) throw refused('BAG_EMPTY', said('refuse.mdp.bagEmpty', { code }));
    for (const id of tote.parcels) this.parcels.refuseIfHeld(this.parcels.get(id)); // round 35 — the bag moves whole
    const driverDid = tote.claimedBy; // REP2 — the driver who carried the bag here, captured before empty() clears it
    // 2026-11-06 — addressed to a shop that was closed, it may be handed in at one of its driver's picks (ShopChoiceService).
    const redirected = Boolean(tote.destinationNodeId && tote.destinationNodeId !== agentDid && this.shopChoice?.may(code, agentDid));
    if (tote.destinationNodeId && tote.destinationNodeId !== agentDid && !redirected) throw refused('BAG_MISADDRESSED', said('refuse.mdp.bagMisaddressed', { code, dest: tote.destinationLabel || tote.destinationNodeId, shop: agent.shopName }));
    if (!this.parcels.shelfTakes(agentDid, tote.parcels)) {
      const holds = said('hubArrival.parcels', { n: tote.parcels.length });
      throw refused('SHELF_FULL', said('refuse.mdp.shelfFull', { code, holds }), { parcels: tote.parcels.length });
    }
    // Round 36 — received on its seal: a photograph as it arrived, the number read off it, as it was closed. Before it opens.
    const HELD = tote.held;
    if (HELD) throw refused('UNIT_HELD', said('refuse.mdp.bagHeld', { code, finding: findingSaid(HELD.finding), where: whereSaid(HELD.where) }), { exceptionId: HELD.exceptionId });
    // 2026-12-04 — its tag in front of the shop, asked once nothing else refuses the receipt: a shop anywhere could close
    // typing for a bag not coming to it with five wrong check codes (the review of 12-04) — and once its closing, its
    // driver's reading and a photograph are there (the second review of 12-04).
    this.closures.assertReceivable(tote, receipt);
    proveTag?.();
    const keepReceipt = this.closures.checkReceipt(tote, { did: agentDid, name: byName?.trim() || agent.shopName, place: agent.shopName }, agentDid, receipt);
    // Everything that could refuse it has: the bag, and its parcels, this shop's now.
    // 2026-12-09 — ONE ACT, ONE WRITE (the hub plan's recommendation): its receipt on its seal, every parcel shelved (the shop
    // paid, its line anchored on the chained ledger), out of the bag, the bag empty and the road paid to its driver — kept
    // together, or none of it. (Until 12-09 the shelving was each parcel's own write, because a block not kept could not take
    // back the chained ledger's line; now it can: ifNotKept.)
    return allOrNothing(() => {
      keepReceipt({ at: new Date().toISOString() });
      if (redirected) this.shopChoice!.settle(code, agentDid);
      const delivered: string[] = [];
      const shelved: Array<{ parcelId: string; slot: string }> = [];
      for (const parcelId of [...tote.parcels]) {
        const parcel = this.parcels.get(parcelId);
        // inbound → shelved for its collection code; outbound → the receiver's code goes live
        const put = parcel.direction === 'inbound' ? this.parcels.shelve(parcelId, agentDid) : this.parcels.arrive(parcelId, agentDid);
        delivered.push(parcelId);
        shelved.push({ parcelId, slot: put.binSlot });
      }
      // 2026-12-09 — out of its bag, written now: not left to the backstop (weakness B).
      for (const parcelId of delivered) this.parcels.noteBag(parcelId, undefined);
      this.totes.empty(code, agentDid); // free the tote + release the driver's reserved capacity
      this.payHaul(tote, driverDid);
      void this.events.publish(GlosEvent.Pudo.BagDelivered, { code, agentDid, delivered: delivered.length }, { source: 'pudo' }).catch(() => undefined);
      return { code, agentDid, delivered, shelved, driverDid };
    });
  }

  /**
   * Pay the road, once the road has been driven.
   *
   * Deliberately settled on ARRIVAL rather than at load, unlike the handling fee beside it. `TOTE_LOAD_FEE`
   * pays for the act of scanning a bag aboard and is earned the moment it happens; this pays for a journey,
   * and a journey that has not happened yet is not owed. The flat fifty cents was small enough that nobody
   * had to care where it was paid — a distance-priced haul is not.
   *
   * Silent where there is nothing to pay: a bag loaded without ever being claimed through the marketplace
   * carries no locked price, and an unresolvable destination locked a road of 0. Both are visible on the
   * bag's own `haul.basis` rather than inferred from an absent ledger line.
   */
  private payHaul(tote: Tote, driverDid?: string): void {
    if (!driverDid || !tote.haul || !(tote.haul.road > 0)) return;
    // The road is paid once: a stretch already paid to a driver it was taken over from on the way is not paid again.
    const left = roadLeftToPay(tote.haul);
    // 2026-11-24 — in a Partnered country the partner pays the road; the bag's parcels we sold owe the partner their share (part 4).
    if (left > 0) this.gate.driverPayout(driverDid, left, { work: 'road', reference: tote.code, sellers: tote.parcels.map((id) => this.parcels.sellerOfOrNone(id)) });
  }

  /**
   * Sort one parcel at an MDP: compute its next destination, find/open the destination bag, drop it
   * in. Returns exactly what the worker's screen shows — the next destination + the bag code to use.
   */
  sortParcel(mdpId: string, parcelId: string, now: number = Date.now(), kept?: { bag?: string }, put?: string, by?: FloorHand): SortAnswer {
    const mdp = this.working(mdpId);
    // 2026-11-09 — a parcel taken in at this hub's own counter crosses to the floor as it is sorted: by hand, no bag.
    // 2026-12-10 — REFUSE BEFORE YOU WRITE: whether it may cross, and every refusal below of the parcel as it will stand once
    // across, asked before anything is written; the crossing is written in the sort's one act (sortAsked).
    const counterDid = mdp.counter?.agentDid;
    const found = this.parcels.get(parcelId);
    const crossing = Boolean(counterDid && found.status === 'At_PUDO' && custodianOf(found)?.holderId === counterDid);
    if (crossing) this.parcels.refuseTakeAcross(found, mdp, counterDid!);
    const parcel: Parcel = crossing ? { ...found, status: 'At_MDP', atMdpId: mdpId } : found;
    // Called off at this hub by its store (2026-10-27): the box still wears its old label. Told which label to put on it, and
    // nothing is sorted under the old one.
    // …or going to its store's own door as a load: set aside, for the driver who took that load.
    if (parcel.status === 'Returned' && parcel.returnLoad && parcel.atMdpId === mdpId) {
      const where = parcel.vendorId ? said('refuse.mdp.setAsideStore') : said('refuse.mdp.setAsideSender');
      throw refused('SET_ASIDE', said('refuse.mdp.setAside', { parcelId, where, loadCode: parcel.returnLoad.code }), { parcelId, loadCode: parcel.returnLoad.code });
    }
    // A person's goods, held while their sender pays for a load to their door (2026-10-27): not sorted before the time runs out.
    if (parcel.doorHold && Date.parse(parcel.doorHold.until) > Date.now() && parcel.atMdpId === mdpId) {
      throw refused('SET_ASIDE', said('refuse.mdp.setAsideDoorHold', { parcelId, until: clock(parcel.doorHold.until.slice(11, 16), parcel.doorHold.until, 'UTC') }), { parcelId });
    }
    if (parcel.status === 'Returned' && parcel.returnParcelId) {
      const back = this.parcels.get(parcel.returnParcelId);
      if (back.status === 'At_MDP' && back.atMdpId === mdpId) {
        // A store's parcel called off by the store, or a person's withdrawn by staff (2026-10-27): either way, a new label.
        throw refused('NEW_LABEL', said('refuse.mdp.newLabel', { parcelId, how: said(parcel.vendorId ? 'refuse.mdp.calledOffByStore' : 'refuse.mdp.withdrawn'), back: back.parcelId }), { parcelId, returnParcelId: back.parcelId });
      }
    }
    if (parcel.status !== 'At_MDP') throw refused('INVALID_STATE', said('refuse.mdp.parcelNotAtHub', { status: codeSaid('parcel', parcel.status) }));
    this.parcels.refuseIfHeld(parcel); // round 35 — set apart: not sorted on
    this.parcels.refuseIfForCarrier(parcel, mdpId); // 2026-11-18 — abroad from here: to the route's carrier, not into a bag
    if (!parcel.destAgentDid) throw refused('INVALID_STATE', said('refuse.mdp.noDestinationShop'));
    // 2026-12-10 — ONE ACT, ONE WRITE: across from the counter, its plan made again, the bag opened for it, the parcel in it, the
    // hub's sort pay and the counts — kept together, or none of it. What depends on where its plan now sends it (a counter shelf
    // with no place) is refused inside, and nothing of it is kept. An answer that sorts nothing yet — the bag to scan, or a bag
    // scanned that does not take it — keeps what it names: the bag opened for it, and the plan it was answered from.
    const done = allOrNothing(() => {
      if (crossing) this.parcels.takeAcrossFromCounter(parcelId, mdp, counterDid!, now);
      return this.sortAsked(mdp, parcelId, now, kept, put, by);
    });
    if ('refusal' in done) throw done.refusal;
    return done.answer;
  }

  /** 2026-12-10 — sortParcel's one act, its refusals asked: where the parcel goes, and into what (inside sortParcel's block). */
  private sortAsked(mdp: Mdp, parcelId: string, now: number, kept: { bag?: string } | undefined, put: string | undefined, by: FloorHand | undefined): { answer: SortAnswer } | { refusal: GlosError } {
    const mdpId = mdp.mdpId;
    const counterDid = mdp.counter?.agentDid;
    const parcel = this.parcels.get(parcelId);

    // 2026-11-06 — ITS NEXT STOP BY ITS PLAN, where that can still be used (movement unification). Where it cannot — a hub
    // no longer to be used, or a plan that does not have it here — the hub chooses as it always did (2026-11-02: onward, of
    // the hubs serving its zone, one with room), and the plan is made again from that choice, with why.
    const planned = this.routeKeeper?.sortTarget(parcel, mdpId);
    let next: NextHop = planned ?? this.nextHop(mdp, parcel.destZone, parcel.destAgentDid!, now); // one with none was refused first
    if (!planned) this.routeKeeper?.redirect(parcel, next.id, 'network_changed', mdp.name);
    // 2026-11-09 — about to be bagged for its shop, which is closed, and its buyer never chose another (the owner, Q3: "until
    // bagged for it"): it goes to the nearest of the shops offered them, the end of its plan moved there — sorted for that.
    if (next.type === 'pudo' && next.id === parcel.destAgentDid && this.shopChoice?.beforeBag?.(parcelId, now)) {
      const moved = this.parcels.get(parcelId);
      next = this.routeKeeper?.sortTarget(moved, mdpId) ?? this.nextHop(mdp, moved.destZone, moved.destAgentDid!, now);
    }

    // 2026-11-09 — for this hub's own counter: onto its shelf there and then, by hand — sorted and paid as any parcel here.
    if (counterDid && next.type === 'pudo' && next.id === counterDid) {
      const hub = this.require(mdpId);
      const sortPay = this.sortPayOf(hub, parcel);
      // 2026-12-09 — ONE ACT, ONE WRITE: onto the shelf, counted, and the hub's sort pay booked — kept together, or none of it.
      const put = allOrNothing(() => {
        const shelved = this.parcels.acrossToCounter(parcelId, hub, counterDid, now);
        // 2026-12-08 — onto the shelf is out of its bag too: counted where its bag is checked in, and found where one closed short
        // or extra had it (hub plan part 6).
        this.checkIns?.sorted(mdpId, parcelId, handOf(by, hub.name), now);
        // 2026-11-24 — handed over here from another country: its record says it went onto the counter's shelf (slice 4).
        this.transfers?.noteCounter(mdpId, parcelId, shelved.binSlot, new Date(now).toISOString());
        if (sortPay > 0) this.gate.sortLabour(mdpId, sortPay, parcelId, this.entityIdOrNone(hub), soldBy(parcel), this.countryOf(hub));
        this.parcels.notePaid(this.parcels.get(parcelId), { type: 'mdp', id: mdpId, label: hub.name }, sortPay, this.currencyOf(hub), now);
        void this.events.publish(GlosEvent.Pudo.ParcelSorted, { parcelId, mdpId, nextDestinationId: next.id, nextDestinationType: next.type, toteCode: '' }, { source: 'pudo' }).catch(() => undefined);
        this.noteSorted(hub, now);
        return shelved;
      });
      return { answer: { parcelId, nextDestination: next, toteCode: '', toteId: '', fillPct: 0, counterSlot: put.binSlot, ...this.movedOf(kept, '') } };
    }

    // Find a filling bag already bound to that next hop with room AND cargo-compatible with this parcel, else
    // open a fresh one (S31). Passing the compatibility gate to findFilling means an incompatible parcel never
    // co-totes — every bag stays internally compatible, so loadBag can trust the whole bag as one unit.
    const nature = parcel.natureCode ?? 'GEN';
    // 2026-11-12 — WHOLE BAGS PAST HUBS (step 5; D4): its last hub counted for this hub's far-hub bins; where this hub has a
    // bin for it, into a whole bag for it — addressed to the next stop, passed on unopened by the hubs on the way. 2026-12-10 —
    // counted only in the act that bags it (below): an ask, or a bag scanned that does not take it, counts nothing; its bin is
    // chosen as though it were counted, as it always was.
    const far = this.lastHubOf(parcel);
    const counted = next.type === 'mdp' && far && far !== next.id && far !== mdpId ? { far, units: SIZE_UNITS[parcel.size] ?? 1 } : undefined;
    const through = next.type === 'mdp' && far && far !== next.id && this.throughBinsOf(mdpId, now, counted).some((b) => b.mdpId === far) ? far : undefined;
    // 2026-12-08 — SORTED WITH NO SIGNAL INTO A BAG (hub plan part 2): that bag, where a sort now would take it — here, filling,
    // for the same stop and the same far hub, with room, and its cargo agreeing; else chosen as always, and a move asked.
    const keptIn = kept?.bag ? this.totes.byCodeMaybe(kept.bag) : undefined;
    const keptFits = Boolean(keptIn && keptIn.status === 'filling' && !keptIn.closureId && keptIn.locationId === mdpId && keptIn.destinationNodeId === next.id && (keptIn.throughTo ?? '') === (through ?? '') && this.totes.fits(keptIn, parcel.size) && this.bagAccepts(nature, keptIn.parcels));
    let tote = keptFits ? keptIn : this.totes.findFilling(mdpId, next.id, parcel.size, (parcels) => this.bagAccepts(nature, parcels), through);
    const opened = !tote;
    if (!tote) {
      tote = this.totes.register(mdpId, this.bagUnitsOf(mdp));
      this.totes.assign(tote.code, next.id, next.label);
      if (through) this.totes.markThrough(tote.code, through, this.mdps.get(through)?.name ?? through);
    }
    // 2026-12-08 — EACH SORT CONFIRMED BY THE BAG IT WENT IN (hub plan part 4, D5 as recommended: "required at a sort centre,
    // optional below"). Asked: the answer, and nothing sorted until the bag's tag is scanned. Scanned: into that bag where it
    // is a bag for this stop that takes it — the one said, or another filling for the same stop — else refused, unsorted.
    if (!kept && (put !== undefined || this.checksOf(mdp).putToBag)) {
      const bay = this.bayOf(mdp, next.id);
      if (put === undefined) return { answer: { parcelId, nextDestination: next, toteCode: tote.code, toteId: tote.toteId, fillPct: this.totes.fillPct(tote), ...(bay ? { bay } : {}), confirm: true } };
      const scanned = this.totes.byCodeMaybe(stickerParts(put).code);
      const takes = Boolean(scanned && scanned.status === 'filling' && !scanned.closureId && scanned.locationId === mdpId && scanned.destinationNodeId === next.id && (scanned.throughTo ?? '') === (through ?? '') && this.totes.fits(scanned, parcel.size) && this.bagAccepts(nature, scanned.parcels));
      if (!takes) {
        const words = { parcelId, scanned: scanned?.code ?? stickerParts(put).code, bag: tote.code, ...(bay ? { bay } : {}) };
        const no = refused('CONFLICT', said(bay ? 'refuse.mdp.putWrongBagBay' : 'refuse.mdp.putWrongBag', words), { parcelId, bag: tote.code, field: 'put' });
        // 2026-12-10 — refused inside the act, nothing of it kept; but a bag opened for it here is the bag the refusal names, so it
        // is kept, as an ask keeps it — refused after the act (sortParcel).
        if (!opened) throw no;
        return { refusal: no };
      }
      tote = scanned!;
    }
    // Bag ↔ parcel; stays At_MDP until the bag is loaded onward — 2026-12-09 — written now, with the bag (weakness B), in ONE
    // write with it (B2). 2026-12-09 — and with what the sort is paid and counted: the parcel in its bag, its count where its bag
    // is checked in, the hub's sort pay and the parcel's plan marked paid — kept together, or none of it (one act, one write).
    const into = tote;
    const hub = this.require(mdpId);
    const hubEntity = this.entityIdOrNone(hub);
    const sortPay = this.sortPayOf(hub, parcel);
    allOrNothing(() => {
      this.totes.add(into.code, parcelId, parcel.size);
      this.parcels.noteBag(parcelId, into.toteId);
      // 2026-11-12 — sorted here for a far hub: counted for this hub's far-hub bins (2026-12-10 — here, as it is bagged, once).
      if (counted) this.noteThrough(mdpId, counted.far, counted.units, now);
      // 2026-12-08 — taken out of the bag it came in: counted where that bag is being checked in (hub plan part 4, D4).
      // Sorted by staff standing in: so marked, and left out of the hub's copy (checkInShown).
      this.checkIns?.sorted(mdpId, parcelId, handOf(by, mdp.name), now);
      // MDP sort labour at the hub's OWN fee (the user, 2026-10-26: "Its own fee"), recharged at cost when this hub's
      // sister is not the one that sold the shipment.
      if (sortPay > 0) this.gate.sortLabour(mdpId, sortPay, parcelId, hubEntity, soldBy(parcel), this.countryOf(hub));
      // 2026-11-06 — kept on its plan as paid, priced through this hub or not (what another way cost: the lanes).
      this.parcels.notePaid(parcel, { type: 'mdp', id: mdpId, label: hub.name }, sortPay, this.currencyOf(hub), now);
      void this.events.publish(GlosEvent.Pudo.ParcelSorted, { parcelId, mdpId, nextDestinationId: next.id, nextDestinationType: next.type, toteCode: into.code }, { source: 'pudo' }).catch(() => undefined);
      // 2026-11-02 — counted against the day's sorting; and the last parcel of a bag sorted frees that bag's place.
      this.noteSorted(hub, now);
      afterKept(() => this.letWaitingGo(now, mdpId)); // 2026-12-09 — this hub's held bags only; the rest at the minute's sweep (the owner's answer H1)
    });
    // 2026-12-08 — and the bay its bag stands in, where the hub named one (hub plan part 1).
    const bay = this.bayOf(hub, next.id);
    return { answer: { parcelId, nextDestination: next, toteCode: tote.code, toteId: tote.toteId, fillPct: this.totes.fillPct(tote), ...(bay ? { bay } : {}), ...this.movedOf(kept, tote.code) } };
  }

  /** 2026-12-08 — what a kept sort asks of the floor: nothing where it went where the server put it; else a move, or a parcel from aside. */
  private movedOf(kept: { bag?: string } | undefined, into: string): { moveFrom?: string; fromAside?: boolean } {
    if (!kept) return {};
    if (!kept.bag) return { fromAside: true };
    const was = this.totes.byCodeMaybe(kept.bag)?.code ?? kept.bag;
    return was === into ? {} : { moveFrom: was };
  }

  /**
   * 2026-12-08 — A SORT KEPT WITH NO SIGNAL, AS IT REACHES THE SERVER (hub plan part 2, D2). It has happened on the floor: the
   * parcel is in the bag the phone said, or set aside. So it is never refused for the parcel — a refusal would stop every kept
   * step behind it on the phone. Where the server would sort it into another bag, it is sorted there and the move is asked;
   * where it would not sort it at all (held, set aside for a load, a new label, gone on already), nothing is written and the
   * phone is told to take it out and set it aside, and why, in the reader's language. Only a refusal is answered so: a fault
   * is thrown, and the phone keeps the step to send again.
   */
  sortKept(mdpId: string, parcelId: string, kept: { bag?: string }, sayWhy: SayWhy, now: number = Date.now(), by?: FloorHand): SortAnswer | SortKeptAside {
    let parcel: Parcel | undefined;
    try {
      parcel = this.parcels.get(parcelId);
    } catch {
      parcel = undefined; // unknown: sortParcel says so, below
    }
    // Sorted already, into a bag still filling here (sorted online after it was kept, or the same parcel scanned twice): that bag.
    // 2026-12-09 — its bag by its id, still filling here (the weaknesses of 12-09, B): one record, not every bag at the hub.
    const was = parcel?.toteId && parcel.status === 'At_MDP' && parcel.atMdpId === mdpId ? this.totes.byIdMaybe(parcel.toteId) : undefined;
    const inBag = was && was.locationId === mdpId && was.status === 'filling' ? was : undefined;
    if (inBag) {
      const hub = this.require(mdpId);
      const bay = this.bayOf(hub, inBag.destinationNodeId);
      const named = inBag.destinationNodeId ? this.stopNamed(inBag.destinationNodeId) : undefined;
      const next: NextHop = { type: named?.kind ?? 'pudo', id: inBag.destinationNodeId ?? '', label: named?.label ?? inBag.destinationLabel ?? '', zone: parcel!.destZone };
      return this.owedFrom(mdpId, { parcelId, nextDestination: next, toteCode: inBag.code, toteId: inBag.toteId, fillPct: this.totes.fillPct(inBag), ...(bay ? { bay } : {}), ...this.movedOf(kept, inBag.code) }, undefined, now);
    }
    let answer: SortAnswer;
    try {
      // 2026-12-08 — whoever sorted it, staff marked, as a sort made online (the check-in it closes; the staff-names sweep).
      answer = this.sortParcel(mdpId, parcelId, now, kept, undefined, by);
    } catch (e) {
      if (!(e instanceof GlosError) || e.getStatus() >= 500) throw e;
      const was = kept.bag ? (this.totes.byCodeMaybe(kept.bag)?.code ?? kept.bag) : undefined;
      return this.owedFrom(mdpId, { parcelId, aside: { code: e.code, why: sayWhy(e.said ?? e.message) }, ...(was ? { moveFrom: was } : {}) }, e.said ?? e.message, now);
    }
    return this.owedFrom(mdpId, answer, undefined, now);
  }

  /** 2026-12-08 — a kept answer with the move it asks written down for the hub (a newer one for the parcel replaces it), and its id said. */
  private owedFrom<T extends SortAnswer | SortKeptAside>(mdpId: string, a: T, why: Said | string | undefined, now: number): T {
    const sorted = 'aside' in a ? undefined : (a as SortAnswer);
    const kind: HubMoveKind | undefined = !sorted ? 'out' : sorted.counterSlot && (sorted.moveFrom || sorted.fromAside) ? 'shelf' : sorted.moveFrom ? 'move' : sorted.fromAside ? 'put' : undefined;
    // Asked once for a parcel: what an earlier kept step asked of it no longer stands.
    for (const m of this.movesAt.of(mdpId)) if (m.mdpId === mdpId && m.parcelId === a.parcelId) this.hubMoves.delete(m.moveId);
    if (!kind) return a;
    const moveId = `mv_${randomBytes(6).toString('hex')}`;
    this.hubMoves.set(moveId, {
      moveId,
      mdpId,
      kind,
      parcelId: a.parcelId,
      at: new Date(now).toISOString(),
      ...(a.moveFrom ? { from: a.moveFrom } : {}),
      ...(sorted?.toteCode ? { to: sorted.toteCode } : {}),
      ...(sorted?.bay ? { bay: sorted.bay } : {}),
      ...(sorted?.counterSlot ? { slot: sorted.counterSlot } : {}),
      ...(why !== undefined ? { why } : {}),
    });
    return { ...a, moveId };
  }

  /** 2026-12-08 — a bag received with no signal and held for its seal: kept apart, as it is, until one of the hub's people says so. */
  oweHeldBag(mdpId: string, code: string, why: Said | string, now: number = Date.now()): string {
    for (const m of this.movesAt.of(mdpId)) if (m.mdpId === mdpId && m.kind === 'held' && m.bag === code) return m.moveId;
    const moveId = `mv_${randomBytes(6).toString('hex')}`;
    this.hubMoves.set(moveId, { moveId, mdpId, kind: 'held', bag: code, why, at: new Date(now).toISOString() });
    return moveId;
  }

  /** 2026-12-08 — the moves owed on a hub's floor, oldest first. */
  movesOf(mdpId: string): HubMove[] {
    this.require(mdpId);
    // A bag held for its seal that operations has since released is off the list: there is nothing left to keep apart.
    for (const m of this.movesAt.of(mdpId)) {
      if (m.mdpId !== mdpId || m.kind !== 'held' || !m.bag) continue;
      const bag = this.totes.byCodeMaybe(m.bag);
      if (bag && !bag.held) this.hubMoves.delete(m.moveId);
    }
    return this.movesAt.of(mdpId).filter((m) => m.mdpId === mdpId).sort((a, b) => a.at.localeCompare(b.at) || a.moveId.localeCompare(b.moveId));
  }

  /** 2026-12-08 — done, said by one of the hub's people: gone from every phone. Said again (a phone that sent it twice), nothing more. */
  moveDone(mdpId: string, moveId: string): void {
    this.require(mdpId);
    if (this.hubMoves.get(moveId)?.mdpId === mdpId) this.hubMoves.delete(moveId);
  }

  /** 2026-12-08 — how many moves into or out of a bag at a hub are still owed: such a bag is not loaded. */
  movesOwedFor(mdpId: string, code: string): number {
    let owed = 0;
    for (const m of this.movesAt.of(mdpId)) if (m.mdpId === mdpId && m.kind !== 'held' && (m.from === code || m.to === code)) owed += 1;
    return owed;
  }

  /**
   * Next hop for a parcel sitting at `mdp`, heading to `destAgentDid` in `destZone`:
   * if this MDP serves the destination zone → the destination PUDO (last mile);
   * otherwise → the MDP that serves the destination zone (inter-hub leg).
   */
  /**
   * 2026-11-09 — WHICH HUB SERVES A PIN, where its country has said (hub catchments, the catchments-and-runs plan, Part A).
   * Given by CatchmentService when it starts, so the two never need each other to be built.
   */
  private catchments?: CatchmentLookups;

  /** 2026-11-12 — the road map of hubs: the next hub towards another, along it (given by RoadMapService when it starts). */
  private roadMap?: { nextToward: (at: string, to: string, now: number) => string | undefined };

  useRoadMap(lookup: { nextToward: (at: string, to: string, now: number) => string | undefined }): void {
    this.roadMap = lookup;
  }

  /** 2026-11-09 — a net of hubs: which hub a pin goes to (the nearest of its zone's hubs with room), and whether a hub serves it. */
  useCatchments(lookups: CatchmentLookups): void {
    this.catchments = lookups;
  }

  /** 2026-11-09 — a hub's own counter fills no bags: its parcels cross to the hub's floor by hand, and are sorted there. */
  private refuseCounterBag(agentDid: string): void {
    const counter = this.agents.find(agentDid); // 2026-12-09 — by its account, not every shop read (weakness B)
    if (counter?.hubCounterOf) throw refused('INVALID_STATE', said('refuse.mdp.hubCounter', { shop: counter.shopName }));
  }

  /** 2026-11-09 — "Sort and hand out": its counter, kept on the hub; stopped when it sorts only again. */
  /** A hub by its id, or nothing (where a caller only asks whether a place is a hub). */
  find(mdpId: string): Mdp | undefined {
    return this.mdps.get(mdpId);
  }

  /** 2026-12-09 — a hub by the account it signs in with, or nothing: the first in the store's order, as reading every hub found it. */
  byDid(did: string | undefined): Mdp | undefined {
    return this.mdpsOfDid.one(did);
  }

  /** 2026-11-11 — down now: said so, and not past the time it was said to open again. */
  isDown(mdp: Mdp, now: number = Date.now()): boolean {
    return hubIsDown(mdp.down, now);
  }

  /* --- 2026-12-09 — a hub stopped by SeeBuyGet staff (the owner's S3; site-stop.ts) --- */

  /**
   * Whether staff stopped this hub. Never throws. `at` (ms): stopped AT that moment — an act made with no signal before the stop is
   * judged as when it was made. Without it: now.
   */
  isStopped(mdp: Pick<Mdp, 'stoppedByStaff'> | undefined, at?: number): boolean {
    return stoppedAt(mdp?.stoppedByStaff, at);
  }

  /**
   * MAY A NEW BAG BE SENT TO THIS HUB, OR A NEW BOOKING GO THROUGH IT? Not while it is down, nor while staff stopped it (S3). Every
   * way a hub is chosen for something new asks this; what stands on its floor, and what is already on its way to it, does not.
   */
  takesNew(mdp: Mdp, now: number = Date.now()): boolean {
    // 2026-12-18 (L95 (7)) — nor while it is held for its owner's declaration of a clean criminal record, where its country says so.
    return !this.isDown(mdp, now) && !this.isStopped(mdp, now) && !this.recordHeld(mdp, now);
  }

  /**
   * STOP THIS HUB (the owner's S3: "the same stop for shops and hubs: only new work refused, work already taken in goes on"). Staff
   * write why, from their own sign-in. From then no new bag is sent to it and no new booking goes through it: the bags offered to
   * drivers for it and not yet taken by one are placed again — another hub for their zones, or they wait where they stand, their
   * holder told. Bags on its floor are sorted and go out; bags a driver already took for it, or carries to it, are still brought.
   * It stays approved: it signs in and reads why. Who did it is a step in its staff history, staff's alone. Refused before anything
   * is written.
   */
  stopHub(mdpId: string, reason: string | undefined, by?: string, now: number = Date.now()): { hub: Mdp; redirected: string[]; waiting: string[] } {
    const hub = this.require(mdpId);
    if (!this.isApproved(hub)) throw refused('INVALID_STATE', said('refuse.siteStop.hubNotWorkingYet', { hub: hub.name }));
    if (hub.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.siteStop.alreadyStopped', { name: hub.name }));
    const why = stopWhy(reason, false);
    hub.stoppedByStaff = { reason: why, at: new Date(now).toISOString() };
    this.mdps.set(mdpId, hub);
    this.staffSteps.note(mdpId, { act: 'stopped', ...(by ? { by } : {}), reason: why }, now);
    const { redirected, waiting } = this.placeAgainAwayFrom(hub, now);
    void this.events.publish(GlosEvent.Pudo.SiteStopped, { kind: 'hub', did: hub.did, mdpId, name: hub.name, reason: why }, { source: 'pudo' }).catch(() => undefined);
    return { hub, redirected, waiting };
  }

  /**
   * 2027-01-01 — WHAT STANDS AT THIS HUB BEFORE IT IS STOPPED (the stop desk): the parcels on its floor; the bags offered for it, which a
   * stop places again; the bags a driver has for it, still brought; and the areas no other hub takes now, whose bags would wait.
   */
  beforeStop(mdpId: string, now: number = Date.now()): { floor: number; offered: number; coming: number; onlyHubFor: string[] } {
    const hub = this.require(mdpId);
    const coming = this.totes.boundTo(mdpId).filter((t) => (t.destinationNodeId === mdpId || t.toHubId === mdpId) && t.locationId !== mdpId);
    return {
      floor: this.parcels.atHub(mdpId, 'At_MDP').length,
      offered: coming.filter((t) => t.status === 'available' && !t.waitsForRoom).length,
      coming: coming.filter((t) => t.status === 'claimed' || t.status === 'in_transit').length,
      onlyHubFor: hub.zones.filter((z) => !this.hubsServing([z], now).some((h) => h.mdpId !== mdpId)),
    };
  }

  /**
   * 2026-12-18 (L95) — A HUB HELD FOR ITS OWNER'S DECLARATION, its bags placed again as a stop's are: where its country turned off
   * working while a declaration is outstanding, a hub held takes no new bag (takesNew), and the bags offered to drivers for it and not
   * yet taken go elsewhere or wait — the same as stopHub. Asked by the declaration sweep and when a country confirms that switch; a bag
   * placed once is no longer offered for it, so asking again moves nothing. Answers the codes placed again or held.
   */
  placeAgainIfHeld(now: number = Date.now(), country?: string): string[] {
    const moved: string[] = [];
    for (const hub of this.mdps.values()) {
      if (country && this.countryOf(hub) !== country) continue;
      if (!this.recordHeld(hub, now)) continue;
      const { redirected, waiting } = this.placeAgainAwayFrom(hub, now);
      moved.push(...redirected, ...waiting);
    }
    return moved;
  }

  /**
   * The bags offered for this hub, not yet taken: placed again as any bag offered is (placeBag no longer chooses it, takesNew). A bag a
   * driver took, or carries, goes on to it: a driver is never turned away at the door with bags in hand.
   */
  private placeAgainAwayFrom(hub: Mdp, now: number): { redirected: string[]; waiting: string[] } {
    const mdpId = hub.mdpId;
    const redirected: string[] = [];
    const waiting: string[] = [];
    for (const tote of this.totes.boundTo(mdpId)) {
      const goesHere = tote.destinationNodeId === mdpId || tote.toHubId === mdpId;
      if (!goesHere || tote.locationId === mdpId || tote.status !== 'available' || tote.waitsForRoom) continue;
      const placed = this.placeBag(tote, now);
      if (placed && 'straight' in placed) {
        // 2026-12-09 — no other hub for its zone takes it: straight to its parcels' shop, as when a zone's hub is down (S11).
        this.goStraight(tote, placed.straight, placed.past, now);
        this.tellHolder(tote, 'straight', placed.past, [], new Date(now).toISOString(), undefined, placed.straight.shopName);
        redirected.push(tote.code);
      } else if (placed?.goes) {
        this.keepPlace(tote, placed.hub, placed.zoneBag, 'network_changed');
        redirected.push(tote.code);
      } else if (placed) {
        const since = new Date(now).toISOString();
        this.totes.markWaiting(tote.code, { hubId: hub.mdpId, hubName: hub.name, since });
        this.tellHolder(tote, 'waits', hub, placed.areas, since);
        waiting.push(tote.code);
      }
    }
    return { redirected, waiting };
  }

  /**
   * LET IT WORK AGAIN (staff, with why): the stop is lifted, a step in the staff history, the hub told, and the bags held for it go
   * on by themselves. `stoppedAtSeen`: when the stop staff read was made — a stop made again since is refused, not lifted.
   */
  letHubWorkAgain(mdpId: string, reason: string | undefined, by?: string, now: number = Date.now(), stoppedAtSeen?: string): Mdp {
    const hub = this.require(mdpId);
    if (!hub.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.siteStop.notStopped', { name: hub.name }));
    if (stoppedAtSeen !== undefined && stoppedAtSeen !== hub.stoppedByStaff.at) throw refused('INVALID_STATE', said('refuse.siteStop.stoppedAgainSince'));
    const why = stopWhy(reason, true);
    delete hub.stoppedByStaff;
    this.mdps.set(mdpId, hub);
    // 2026-12-09 — the stop is over: what it held, and whether staff were told of it, goes with it (w-stop 1).
    this.stopHeldLong.delete(mdpId);
    this.staffSteps.note(mdpId, { act: 'workAgain', ...(by ? { by } : {}), reason: why }, now);
    this.letWaitingGo(now);
    void this.events.publish(GlosEvent.Pudo.SiteWorksAgain, { kind: 'hub', did: hub.did, mdpId, name: hub.name, reason: why }, { source: 'pudo' }).catch(() => undefined);
    return hub;
  }

  /**
   * The stop as staff read it: when, why, and who did it, from the staff history, where the name is staff's alone — and how many
   * bags wait because of it (w-stop 1). Every staff view of a hub's stop reads it here: the hub list, the vetting queue, the stops.
   */
  stopOf(mdpId: string): SiteStopShown | undefined {
    const shown = this.staffSteps.shown(mdpId, this.mdps.get(mdpId)?.stoppedByStaff);
    return shown ? { ...shown, bagsWaiting: this.heldByStop(mdpId).length } : undefined;
  }

  /**
   * 2026-12-09 — THE BAGS A HUB'S STOP HOLDS (w-stop 1): while staff have it stopped, every bag held for it, offered to nobody — a
   * zone's bag whose only hub it is waits at its shop, or wherever it stands. From the hub's own list of bags held (tote.service),
   * never every bag. None while it is not stopped.
   */
  private heldByStop(mdpId: string): Tote[] {
    if (!this.mdps.get(mdpId)?.stoppedByStaff) return [];
    return this.totes.waitingFor(mdpId).filter((t) => t.waitsForRoom && t.status === 'available');
  }

  /**
   * 2026-12-09 — THE HUBS STAFF STOPPED, as staff read them (w-stop 1; GET sbg/hub-stops): each with its stop, how many bags it holds,
   * and since when it has held one more than STOP_HELD_TELL_H hours. That moment is kept for the stop the first time it is seen, so
   * its country's staff are told once for the stop however its bags come and go after (staff-notice.sources.ts), and forgotten when
   * the stop is lifted. Read from the stopped hubs' own list, never every hub.
   */
  hubStops(now: number = Date.now()): HubStopRow[] {
    const out: HubStopRow[] = [];
    for (const hub of this.mdpsStopped.of(STOPPED)) {
      const stop = hub.stoppedByStaff;
      if (!stop) continue;
      const held = this.heldByStop(hub.mdpId);
      let since = this.stopHeldLong.get(hub.mdpId);
      if (since && since.split('|')[0] !== stop.at) since = undefined; // kept for an earlier stop of this hub: not this one's
      if (!since && held.some((t) => heldByStopMs(stop, t.waitsForRoom!.since, now) > STOP_HELD_TELL_H * 3_600_000)) {
        since = `${stop.at}|${new Date(now).toISOString()}`;
        this.stopHeldLong.set(hub.mdpId, since);
        // 2026-12-09 — and a dated line in its staff history, with how many bags waited then (w2-hub 2): it stays when the stop is
        // lifted, and the moment it was kept under goes with the stop.
        this.staffSteps.note(hub.mdpId, { act: 'heldLong', bagsWaiting: held.length }, now);
      }
      // 2026-12-09 — since when the bag held longest has been held by the stop (w2-hub 1): what each notice of it says.
      const oldest = held.map((t) => heldByStopMs(stop, t.waitsForRoom!.since, now)).reduce((a, b) => Math.max(a, b), -Infinity);
      const shown: SiteStopShown = { ...this.staffSteps.shown(hub.mdpId, stop)!, bagsWaiting: held.length };
      out.push({ mdpId: hub.mdpId, name: hub.name, country: this.countryOf(hub), stoppedByStaff: shown, ...(since ? { heldLongSince: since.split('|')[1] } : {}), ...(held.length ? { oldestHeldSince: new Date(now - oldest).toISOString() } : {}) });
    }
    return out.sort((a, b) => a.stoppedByStaff.at.localeCompare(b.stoppedByStaff.at) || a.mdpId.localeCompare(b.mdpId));
  }

  /** Who stopped this hub or let it work again, when and why: newest first. Staff's alone. */
  staffHistory(mdpId: string): SiteStaffStep[] {
    this.require(mdpId);
    return this.staffSteps.history(mdpId);
  }

  /**
   * 2026-11-11 — A HUB DOWN (ISO 28000 gap 12; the owner: "build it now"). The hub — or staff, when it cannot be reached —
   * says it is down, why, and until when if it knows. From then: nothing new is sent to it (every way a hub is chosen asks
   * isDown); the bags going to it that are offered, claimed or on a vehicle are sent to another approved hub serving where
   * their parcels go, each parcel's plan made again with why ("hub_down"); a bag on a vehicle already pays its driver the
   * extra leg, as the network's cost; bags standing at it are offered to nobody until it opens. None can take a bag: it
   * waits where it is, and whoever holds it is told. Asked before anything is written; kept with the hub.
   */
  markDown(mdpId: string, input: { reason: HubDownReason; note?: string; until?: string }, by: { name: string; role: 'hub' | 'staff' }, now: number = Date.now()): { hub: Mdp; redirected: string[]; waiting: string[] } {
    const hub = this.require(mdpId);
    if (!this.isApproved(hub)) throw this.notApproved(hub);
    if (!(HUB_DOWN_REASONS as readonly string[]).includes(input.reason)) throw refused('INVALID_INPUT', said('refuse.mdp.sayWhyDown'), { field: 'reason' });
    // 2026-11-11 — the owner: "Reopening time should be a mandatory field when closing a hub": a best guess where it is not
    // known — the hub is asked every day, and confirms on the last.
    if (!input.until) throw refused('FIELD_REQUIRED', said('refuse.mdp.sayWhenOpens'), { field: 'until' });
    const until = this.reopeningAt(input.until, now);
    const note = input.note?.trim().slice(0, 200);
    hub.down = { since: new Date(now).toISOString(), until: new Date(until).toISOString(), reason: input.reason, ...(note ? { note } : {}), by: by.name, byRole: by.role, askedAt: new Date(now).toISOString() };
    this.mdps.set(mdpId, hub);
    const redirected: string[] = [];
    const waiting: string[] = [];
    // 2026-12-09 — the bags addressed to it, from their list (hub plan part 9), in the store's order as before.
    for (const tote of this.totes.boundTo(mdpId)) {
      const goesHere = tote.destinationNodeId === mdpId || tote.toHubId === mdpId;
      if (!goesHere || tote.locationId === mdpId) continue;
      if (tote.status !== 'available' && tote.status !== 'claimed' && tote.status !== 'in_transit') continue; // a bag still filling is placed when it is offered
      let placed = this.placeBag(tote, now);
      // 2026-12-09 — a zone's bag no other hub for its zone takes, its parcels all for one shop and no driver holding it: straight
      // to that shop (S11) — the same path a bag of a zone whose hub staff stopped takes.
      if (placed && 'straight' in placed) {
        this.goStraight(tote, placed.straight, placed.past, now);
        this.tellHolder(tote, 'straight', placed.past, [], new Date(now).toISOString(), undefined, placed.straight.shopName);
        redirected.push(tote.code);
        continue;
      }
      // Claimed or on a vehicle, and no hub serving its zones can take it: the nearest hub open in the country, rather than
      // a driver arriving at a closed door — that hub sorts it on.
      if (placed && !placed.goes && tote.status !== 'available') {
        const nearest = this.nearestOpenHub(hub, now, this.leftFromShop(tote)?.location);
        if (nearest) placed = { goes: true, hub: nearest, zoneBag: tote.destinationNodeId !== mdpId };
      }
      if (placed?.goes) {
        const onBoard = tote.status === 'in_transit' && Boolean(tote.carriedBy);
        // The extra leg, the network's cost — never the reason a hub cannot be said down: a money question with no answer
        // leaves the bag redirected and the leg unpaid, said so on the bag. By the driver's country's run pay (the owner,
        // 2026-11-11): by km, the bag's road grows by the extra km at the rate it was locked at, paid on arrival; by bag, one
        // more bag's fee now.
        const extra = onBoard ? this.payExtraLeg(tote, hub, placed.hub) : { paid: false };
        const paid = extra.paid;
        const entry = { at: new Date(now).toISOString(), fromId: hub.mdpId, fromName: hub.name, toId: placed.hub.mdpId, toName: placed.hub.name, reason: 'hub_down' as const, ...(paid ? { paidExtra: true, paidAs: extra.as } : {}), ...(extra.km ? { extraKm: extra.km } : {}) };
        this.totes.redirectTo(tote.code, placed.zoneBag ? { toHubId: placed.hub.mdpId } : { destinationNodeId: placed.hub.mdpId, destinationLabel: placed.hub.name }, entry);
        for (const parcelId of tote.parcels) {
          try {
            this.routeKeeper?.redirect(this.parcels.get(parcelId), placed.hub.mdpId, 'hub_down', 'system');
          } catch {
            // a parcel the bag lists and the store does not: nothing to plan
          }
        }
        this.tellRedirect(this.totes.requireByCode(tote.code), hub, placed.hub, paid, extra.km);
        redirected.push(tote.code);
      } else if (placed && !tote.waitsForRoom && tote.status === 'available') {
        const since = new Date(now).toISOString();
        this.totes.markWaiting(tote.code, { hubId: hub.mdpId, hubName: hub.name, since });
        this.tellHolder(tote, 'waits', hub, placed.areas, since);
        waiting.push(tote.code);
      }
    }
    // Said by staff: the hub is told, so it knows why nothing comes to it.
    if (by.role === 'staff' && this.notifications) {
      void this.notifications
        .notify(hub.did, { kind: 'hub_space', ...noticeOf(said('mdp.markedDown.title', { hub: hub.name }), said('mdp.markedDown.body', { why: downWhySaid(input.reason), note: note ? said('mdp.markedDown.note', { note }) : '' })), link: '/', tag: `hub-down:${hub.mdpId}:${hub.down.since}`, data: { mdpId: hub.mdpId } })
        .catch(() => undefined);
    }
    void this.events.publish(GlosEvent.Pudo.HubDown, { mdpId: hub.mdpId, name: hub.name, reason: input.reason, until: hub.down.until, byRole: by.role, redirected: redirected.length }, { source: 'pudo' }).catch(() => undefined);
    return { hub, redirected, waiting };
  }

  /** 2026-11-11 — open again: bags are sent to it as before, and the bags held for room go on by themselves. */
  markUp(mdpId: string, by: string, now: number = Date.now()): Mdp {
    const hub = this.require(mdpId);
    if (!hub.down) throw refused('INVALID_STATE', said('refuse.mdp.notMarkedDown', { hub: hub.name }));
    delete hub.down;
    this.mdps.set(mdpId, hub);
    this.letWaitingGo(now, mdpId); // 2026-12-09 — the bags held for it; any other at the minute's sweep (the owner's answer H1)
    void this.events.publish(GlosEvent.Pudo.HubUp, { mdpId: hub.mdpId, name: hub.name, by }, { source: 'pudo' }).catch(() => undefined);
    return hub;
  }

  /**
   * 2026-11-11 — the nearest other hub that may work in the same country, the first with room — by distance as the crow
   * flies from `near` (the shop a first-leg bag left), else from the hub that is down.
   */
  private nearestOpenHub(from: Mdp, now: number, near?: GeoPoint): Mdp | undefined {
    const country = this.countryOf(from);
    const at = near ?? from.location;
    const open = [...this.mdps.values()]
      .filter((m) => m.mdpId !== from.mdpId && this.isApproved(m) && !this.notOpenYet(m) && this.takesNew(m, now) && this.countryOf(m) === country && m.location)
      .sort((a, b) => haversineKm(at, a.location) - haversineKm(at, b.location));
    return this.withRoom(open, now) ?? open[0];
  }

  /** A reopening time said: to come, and no more than HUB_DOWN_MAX_DAYS away. */
  private reopeningAt(text: string, now: number): number {
    const until = Date.parse(text);
    if (!Number.isFinite(until) || until <= now) throw refused('INVALID_INPUT', said('refuse.mdp.opensInPast'), { field: 'until' });
    if (until > now + HUB_DOWN_MAX_DAYS * 86_400_000) throw refused('INVALID_INPUT', said('refuse.mdp.downTooLong', { days: HUB_DOWN_MAX_DAYS }), { field: 'until' });
    return until;
  }

  /** Road km between two points: the road engine where it is switched on, else as the crow flies times the usual detour. */
  private roadKmOf(a: GeoPoint, b: GeoPoint): number {
    try {
      if (this.router) return this.router.roadKm(a, b);
    } catch {
      // the road engine could not answer: the usual detour
    }
    return haversineKm(a, b) * ROAD_CIRCUITY_FACTOR;
  }

  /**
   * 2026-11-11 — THE EXTRA LEG OF A BAG ON A VEHICLE, PAID BY ITS DRIVER'S COUNTRY'S RUN PAY (the owner: "By the country's run
   * pay"). By km: its road grows by how much longer the trip is now — from where it was claimed to the new hub, against to the
   * old — at the rate and fill it was locked at, paid on arrival with the rest. By bag: one more bag's fee, now.
   */
  private payExtraLeg(tote: Tote, from: Mdp, to: Mdp): { paid: boolean; as?: 'bag' | 'km'; km?: number } {
    // Whose run pay: the company that pays the driver. One not on record pays by bag, as every company does that never said.
    let as: 'bag' | 'km' = 'bag';
    try {
      as = this.entities.runPayFor(this.gate.payeeEntityOf(tote.carriedBy!));
    } catch {
      as = 'bag';
    }
    try {
      if (as === 'km' && tote.haul) {
        const start = tote.haul.fromId ? (this.agents.find(tote.haul.fromId)?.location ?? this.mdps.get(tote.haul.fromId)?.location) : undefined;
        const origin = start ?? from.location;
        const km = Math.round(Math.max(0, this.roadKmOf(origin, to.location) - this.roadKmOf(origin, from.location)) * 10) / 10;
        if (km > 0) this.totes.extendHaul(tote.code, km);
        return { paid: km > 0, as, ...(km > 0 ? { km } : {}) };
      }
      return { paid: Boolean(this.gate.payBagLoad(tote.carriedBy!, tote.code, tote.parcels.map((id) => this.parcels.sellerOfOrNone(id)))), as: 'bag' };
    } catch {
      return { paid: false };
    }
  }

  /**
   * 2026-11-11 — THE HUB'S WORD ON ITS REOPENING (the owner: "we need to confirm before it opens whether it actually will be
   * open through a daily bell"). A new time: kept, and it is the hub's word on that time. No time: it opens at the time it
   * gave — said in the last day before it — or, that time past, it is open now.
   */
  confirmReopening(mdpId: string, input: { until?: string }, by: string, now: number = Date.now()): Mdp {
    const hub = this.require(mdpId);
    if (!hub.down) throw refused('INVALID_STATE', said('refuse.mdp.notMarkedDown', { hub: hub.name }));
    if (input.until) {
      hub.down = { ...hub.down, until: new Date(this.reopeningAt(input.until, now)).toISOString(), confirmedAt: new Date(now).toISOString() };
      delete hub.down.unconfirmedToldAt;
      this.mdps.set(mdpId, hub);
      return hub;
    }
    if (hub.down.until && Date.parse(hub.down.until) <= now) return this.markUp(mdpId, by, now);
    if (!confirmOpen(hub.down, now)) {
      const from = new Date(Date.parse(hub.down.until!) - HUB_DOWN_CONFIRM_WINDOW_H * 3_600_000).toISOString();
      throw refused('INVALID_STATE', said('refuse.mdp.confirmLastDay', { from: momentAt(from.slice(0, 16).replace('T', ' '), from, 'UTC') }), { field: 'until' });
    }
    hub.down = { ...hub.down, confirmedAt: new Date(now).toISOString() };
    this.mdps.set(mdpId, hub);
    return hub;
  }

  /**
   * 2026-11-11 — DRIVERS MAY COME FOR THE BAGS STANDING IN A HUB THAT IS DOWN (the owner: "makes sense"): the hub, or staff
   * when it said its door opens for them. Its bags are offered to drivers again; its people hand them over, as on any day.
   */
  setCollectable(mdpId: string, collectable: boolean, by: { name: string; role: 'hub' | 'staff' }, now: number = Date.now()): Mdp {
    const hub = this.require(mdpId);
    if (!hub.down) throw refused('INVALID_STATE', said('refuse.mdp.notMarkedDownBagsGo', { hub: hub.name }));
    if (collectable) hub.down = { ...hub.down, collectable: { since: new Date(now).toISOString(), by: by.name, byRole: by.role } };
    else {
      hub.down = { ...hub.down };
      delete hub.down.collectable;
    }
    this.mdps.set(mdpId, hub);
    const standing = this.totes.list({ locationId: mdpId, status: 'available' }).length; // 2026-12-09 — this hub's bags only (part 9)
    if (collectable && by.role === 'staff' && this.notifications) {
      void this.notifications
        .notify(hub.did, { kind: 'hub_space', ...noticeOf(said('mdp.collectable.title', { hub: hub.name }), said('mdp.collectable.body', { standing })), link: '/', tag: `hub-collect:${hub.mdpId}:${hub.down.collectable!.since}`, data: { mdpId: hub.mdpId } })
        .catch(() => undefined);
    }
    return hub;
  }

  /**
   * 2026-11-11 — THE DAILY BELL OF A HUB THAT IS DOWN (HubDownSweeper, every quarter hour). Once a day it is asked: in the
   * last day before its time, to confirm it opens then; before that, whether the time is still right. Past a time it
   * confirmed: open, its waiting bags go on. Past a time it never confirmed: it stays closed, told so once — and staff see
   * it among the flags. Returns what it did, for a test with a fixed clock.
   */
  sweepDown(now: number = Date.now()): { asked: string[]; opened: string[]; unconfirmed: string[] } {
    const out = { asked: [] as string[], opened: [] as string[], unconfirmed: [] as string[] };
    const today = new Date(now).toISOString().slice(0, 10);
    for (const hub of [...this.mdps.values()]) {
      const down = hub.down;
      if (!down?.until) continue;
      if (Date.parse(down.until) <= now && confirmedInTime(down)) {
        this.markUp(hub.mdpId, 'system: it confirmed it opens', now);
        out.opened.push(hub.mdpId);
        this.tellHub(hub, noticeOf(said('mdp.openAgain.title', { hub: hub.name }), said('mdp.openAgain.body', { hub: hub.name })), `hub-open:${hub.mdpId}:${down.until}`);
        continue;
      }
      if (unconfirmedPast(down, now)) {
        if (!down.unconfirmedToldAt) {
          hub.down = { ...down, unconfirmedToldAt: new Date(now).toISOString() };
          this.mdps.set(hub.mdpId, hub);
          out.unconfirmed.push(hub.mdpId);
          this.tellHub(hub, noticeOf(said('mdp.staysClosed.title', { hub: hub.name }), said('mdp.staysClosed.body', { hub: hub.name, at: momentAt(`${down.until.slice(0, 16).replace('T', ' ')} UTC`, down.until) })), `hub-unconfirmed:${hub.mdpId}:${down.until}`);
        }
        continue;
      }
      if ((down.askedAt ?? '').slice(0, 10) === today) continue;
      hub.down = { ...down, askedAt: new Date(now).toISOString() };
      this.mdps.set(hub.mdpId, hub);
      out.asked.push(hub.mdpId);
      const at = momentAt(`${down.until.slice(0, 16).replace('T', ' ')} UTC`, down.until);
      if (confirmOpen(down, now) && !confirmedInTime(down)) {
        this.tellHub(hub, noticeOf(said('mdp.confirmOpen.title', { hub: hub.name, at }), said('mdp.confirmOpen.body', { hub: hub.name, at })), `hub-confirm:${hub.mdpId}:${today}`);
      } else if (!confirmedInTime(down)) {
        this.tellHub(hub, noticeOf(said('mdp.downUntil.title', { hub: hub.name, at }), said('mdp.downUntil.body', { at })), `hub-still:${hub.mdpId}:${today}`);
      }
    }
    return out;
  }

  private tellHub(hub: Mdp, words: ReturnType<typeof noticeOf>, tag: string): void {
    if (!this.notifications) return;
    void this.notifications.notify(hub.did, { kind: 'hub_space', ...words, link: '/', tag, data: { mdpId: hub.mdpId } }).catch(() => undefined);
  }

  /** The driver carrying a bag, or the shop or hub holding it, told where it goes now that its hub is down. */
  private tellRedirect(tote: Tote, from: Mdp, to: Mdp, paid: boolean, extraKm?: number): void {
    if (!this.notifications) return;
    const holder = tote.status === 'available' ? (this.mdps.get(tote.locationId)?.did ?? tote.locationId) : (tote.carriedBy ?? tote.claimedBy);
    if (!holder) return;
    const why = from.down ? downWhySaid(from.down.reason) : downWhySaid('other');
    void this.notifications
      .notify(holder, {
        kind: 'hub_space',
        ...noticeOf(
          said('mdp.redirect.title', { code: tote.code, to: to.name }),
          said('mdp.redirect.body', { from: from.name, why, code: tote.code, to: to.name, paid: paid ? (extraKm ? said('mdp.redirect.paidKm', { km: extraKm }) : said('mdp.redirect.paidLeg')) : '' }),
        ),
        link: tote.status === 'available' ? '/' : '/?go=loads',
        tag: `hub-down:${tote.code}:${to.mdpId}`,
        data: { code: tote.code, from: from.mdpId, to: to.mdpId },
      })
      .catch(() => undefined);
  }

  setCounter(mdpId: string, counter: Mdp['counter']): Mdp {
    const mdp = this.require(mdpId);
    if (counter) mdp.counter = counter;
    else delete mdp.counter;
    this.mdps.set(mdpId, mdp);
    return mdp;
  }

  /** 2026-11-09 — whether a hub can take one more bag: one that never said its space always can (spaceOf). */
  hasRoom(mdp: Mdp, now: number = Date.now()): boolean {
    // 2026-12-09 — a hub staff stopped has no room for a new bag either (S3).
    if (!this.takesNew(mdp, now)) return false;
    return !(this.declaresSpace(mdp) && this.spaceOf(mdp, now).noRoom);
  }

  nextHop(mdp: Mdp, destZone: string, destAgentDid: string, now: number = Date.now()): NextHop {
    // 2026-11-09 — a net of hubs: a hub that serves the destination shop's zone hands it to the shop; any other hub sends it
    // to the nearest of that zone's hubs with room. The area name typed at sign-up only where no catchment answers.
    // 2026-12-09 — the shop and the hub serving it by their keys, not every shop and hub read at each sort (weakness B).
    const shop = destAgentDid ? this.agents.find(destAgentDid) : undefined;
    const country = shop ? this.agents.countryOf(shop) : undefined;
    if (shop && country && this.catchments?.serves(mdp.mdpId, country, shop.location, now)) return { type: 'pudo', id: shop.did, label: shop.shopName, zone: destZone };
    const servedBy = shop && country && this.catchments ? this.catchments.hubForPoint(country, shop.location, now) : undefined;
    const byZone = servedBy ? this.mdps.get(servedBy) : undefined;
    if (byZone) return this.towards(mdp, byZone, destZone, now);
    if (mdp.zones.includes(destZone)) {
      const dest = this.agents.get(destAgentDid);
      return { type: 'pudo', id: dest.did, label: dest.shopName, zone: destZone };
    }
    const onward = this.mdpForZone(destZone, now);
    if (!onward) {
      // 2026-12-09 — the zone's hubs there, none taking anything new now (down, or stopped by staff — S11): straight to its shop, as a
      // bag for one shop goes (w2-hub finding 3). A hub's counter takes its parcels through its hub, and is not driven to past it.
      if (shop && this.takesStraight(shop) && this.unavailableFor(destZone, now, shop)) return { type: 'pudo', id: shop.did, label: shop.shopName, zone: destZone };
      throw refused('INVALID_STATE', said('refuse.mdp.noHubServes', { zone: destZone }));
    }
    return this.towards(mdp, onward, destZone, now);
  }

  /** 2026-11-12 — to a far hub by the next stop on the road map, where parcels go along it (step 4); else straight to it. */
  private towards(at: Mdp, target: Mdp, destZone: string, now: number): NextHop {
    const via = this.roadMap?.nextToward(at.mdpId, target.mdpId, now);
    const hub = via && via !== target.mdpId ? this.mdps.get(via) : undefined;
    return hub ? { type: 'mdp', id: hub.mdpId, label: hub.name, zone: destZone } : { type: 'mdp', id: target.mdpId, label: target.name, zone: destZone };
  }
}
