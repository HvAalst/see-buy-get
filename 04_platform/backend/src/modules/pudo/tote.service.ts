import { Injectable, Optional } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { randomBytes } from 'crypto';
import { graiFromScan } from '../../foundation/gs1/gs1';
import { BAG_CAPACITY_UNITS, SIZE_UNITS, SIZE_WEIGHT_KG, TOTE_CODE_PREFIX } from './pudo.config';
import { capacityOf } from './hub-level';
import { ParcelSize, Tote, ToteHaul, ToteHaulPart } from './pudo.types';
import type { RoadRouteRef } from './border-routes.types';
import type { Step } from './observed-at';
import type { UnitHold } from './tamper.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { codeSaid } from './notice-words/codes';
import { freshStickerCode, LiveLabel, QrSeen, ShownBy, stickerParts, StickerLabel, StickerProofInput, StickerProofs } from './sticker-proof';

/** The letters and digits after BAG-: 31^6, near 900 million, and short enough to read out. */
const BAG_NUMBER_LENGTH = 6;

/** 2026-12-09 — what the waiting index files every waiting bag under besides its hub: no hub's id is this. */
const WAITING_ANYWHERE = '*';

/** A bag step heard of as it happens: dated now. */
const stepNow = (): Step => ({ at: new Date().toISOString() });

/** 2026-12-03 — who showed a bag's tag: the shop, hub or driver whose screen asked, by account and by name. */
export interface TagShownBy {
  did?: string;
  name?: string;
  /** 2026-12-04 — SeeBuyGet staff in the console, acting for a counter. */
  staff?: boolean;
}

/** 2026-12-03 — the fifth wrong check code for a bag's tag closed typing its number: where the bag is, and who typed it. */
export interface BagTypingClosedNotice {
  code: string;
  locationId: string;
  carriedBy?: string;
  byDid?: string;
  byName?: string;
  /** 2026-12-04 — typed by SeeBuyGet staff in the console. */
  byStaff?: boolean;
  /** 2026-12-04 — how the fifth wrong one came: a check code typed, or a QR code with another secret scanned (an old tag, or a copy). */
  shownBy?: 'scanned' | 'typed';
}

/**
 * ToteService — the reusable tote-bag pool used at MDP hubs (and for the PUDO→MDP leg). A tote is a
 * laminated QR slotted into a bag pocket plus a human-readable `code` (BAG-7K3Q9M; its QR code adds a secret, and the
 * tag a check code under it — sticker-proof.ts). Lifecycle:
 *   free  → assign(code, destination) → filling → add(parcel) … → load(driver) → in_transit
 *   in_transit → empty() (the receiving MDP unpacks it) → free   (the bag is reused)
 * Capacity is "fill units" (Ch 17): letters barely count, a >20 kg heavy parcel fills a bag alone.
 * The bag is the unit of handover — a driver scans ONE bag QR, not every parcel inside it.
 */
@Injectable()
export class ToteService {
  /**
   * Durable. A bag is a physical object holding real parcels, and a shop fills one across a working day
   * — closing the app, or a restart, must not lose which parcels are in which bag. It was an in-memory
   * Map, which was survivable only while nothing outlived a single session.
   */
  private readonly totes = new PersistentMap<string, Tote>('pudo-totes'); // toteId → tote
  /*
   * 2026-12-09 — THE BAGS KEPT IN LISTS (hub plan part 9: "bags and parcels kept in lists per hub, so a lookup reads one hub, not
   * the network"). Derived memory beside the store of record — made from it when the server starts, kept in step on every write
   * (PersistentMap.indexBy), and under every test each lookup is checked against a full read. Never a second store.
   */
  /** Where each bag stands: a hub, a shop, a vehicle ('bus:<badge>'). */
  private readonly ofPlace = this.totes.indexBy('location', (t) => t.locationId);
  /** A bag by its number, or by its GRAI (filed as 'grai:<GRAI>': a number is never one). */
  private readonly ofScan = this.totes.indexBy('scan', (t) => [t.code, t.grai ? `grai:${t.grai}` : undefined]);
  /** The bags taking a place on a floor (filling, closed and waiting for a driver, claimed by one not come): by where they stand. */
  private readonly onFloor = this.totes.indexBy('onFloor', (t) => (t.status === 'filling' || t.status === 'available' || t.status === 'claimed' ? t.locationId : undefined));
  /**
   * The bags on their way to a hub — offered, claimed or on the road, none held for room — by the hub they go to (its address, or
   * the hub chosen for a zone's bag): MdpService.spaceOf's "coming in". A bag standing at the hub it goes to is not coming.
   */
  private readonly ofComing = this.totes.indexBy('coming', (t) => {
    if (t.waitsForRoom || (t.status !== 'available' && t.status !== 'claimed' && t.status !== 'in_transit')) return undefined;
    const hub = t.toHubId || t.destinationNodeId;
    return hub && hub !== t.locationId ? hub : undefined;
  });
  /** The bags held for room (or for a hub's hours), offered to nobody: by the hub they wait for, and all of them together. */
  private readonly ofWaiting = this.totes.indexBy('waiting', (t) => (t.waitsForRoom && t.status === 'available' ? [t.waitsForRoom.hubId, WAITING_ANYWHERE] : undefined));
  /** The bags being filled, by where they stand and the next stop they are filled for ('<place>|<next stop>'): what a sort asks. */
  private readonly ofFilling = this.totes.indexBy('filling', (t) => (t.status === 'filling' ? `${t.locationId}|${t.destinationNodeId ?? ''}` : undefined));
  /** The bags addressed to a place, or to a hub chosen for them: by either. */
  private readonly ofBound = this.totes.indexBy('bound', (t) => [t.destinationNodeId, t.toHubId]);
  /**
   * 2026-12-09 — the bags claimed or on the road, by the driver who claimed them and the driver carrying them (the weaknesses of
   * 12-09, B): what a load at a hub asks of a vehicle's bag places, read without every bag on the network.
   */
  private readonly ofDriver = this.totes.indexBy('heldBy', (t) => (t.status === 'claimed' || t.status === 'in_transit' ? [t.claimedBy, t.carriedBy] : undefined));
  /** 2026-12-03 — each bag's tag: the secret in its QR code and the check code under it, never in the bag's record. */
  private readonly stickers = new StickerProofs('pudo-tote-stickers');

  // Optional so the specs that build this by hand keep working: without it, nobody hears of a tag's typing closed.
  constructor(@Optional() private readonly events?: EventBus) {}

  /** Re-store an in-place-mutated tote so the snapshot store flushes it. */
  private save(tote: Tote): Tote {
    this.totes.set(tote.toteId, tote);
    return tote;
  }

  /** Round 36 — closed for the road (BagClosureService): how, and which closing. Nothing more goes in. */
  markClosed(code: string, kind: 'seal' | 'photo', closureId: string): Tote {
    const tote = this.requireByCode(code);
    tote.closedWith = kind;
    tote.closureId = closureId;
    return this.save(tote);
  }

  /**
   * 2026-11-24 — a whole bag taken over at a hub from another country goes on resealed (corridor compliance, slice 4): its old
   * closing, received here, is done with; the hub closes it again on a coded seal before anyone loads it.
   */
  reopenForSeal(code: string): Tote {
    const tote = this.requireByCode(code);
    tote.closedWith = undefined;
    tote.closureId = undefined;
    return this.save(tote);
  }

  /** Round 36 — held under the tamper protocol, and released. */
  hold(toteId: string, hold: UnitHold): Tote {
    const tote = this.requireById(toteId);
    tote.held = hold;
    return this.save(tote);
  }

  unhold(toteId: string): Tote {
    const tote = this.requireById(toteId);
    delete tote.held;
    return this.save(tote);
  }

  requireById(toteId: string): Tote {
    const tote = this.totes.get(toteId);
    if (!tote) throw refused('NOT_FOUND', said('refuse.tote.noSuchBag'));
    return tote;
  }

  /** 2026-12-09 — a bag by its id, or nothing: the one record, where every bag on the network was read to find it (weakness B). */
  byIdMaybe(toteId: string | undefined): Tote | undefined {
    return toteId ? this.totes.get(toteId) : undefined;
  }

  /**
   * 2026-12-09 — the bags claimed or on the road that name this driver, as claiming or carrying them, in the store's order: what
   * reading every bag and keeping those gave (weakness B). Each caller keeps its own rule of which of these the driver holds.
   */
  heldBy(driverDid: string): Tote[] {
    return this.ofDriver.of(driverDid);
  }

  /**
   * Register a fresh (laminated) tote into the pool at a location. `capacityUnits` (2026-12-08, hub plan part 3): a bag bigger
   * than a standard one, opened at a hub whose owner set a bigger bag; it keeps that size for its life.
   */
  register(locationId: string, capacityUnits?: number): Tote {
    // 2026-12-03 — a number nobody can work out from the last one (the owner: "build a to e as with your
    // recommendations"): BAG- and six letters and digits, where it counted up (BAG-001, BAG-002…) and yesterday's numbers
    // told today's. Never one a bag already has: checked against every bag, as a restart keeps no counter either.
    // 2026-12-09 — by the bags' numbers kept in a list (hub plan part 9), not by reading every bag.
    let code: string;
    do code = `${TOTE_CODE_PREFIX}-${freshStickerCode(BAG_NUMBER_LENGTH)}`;
    while (this.ofScan.of(code).some((t) => t.code === code));
    const tote: Tote = {
      toteId: `tote_${randomBytes(6).toString('hex')}`,
      code,
      status: 'free',
      locationId,
      parcels: [],
      unitsUsed: 0,
      weightKg: 0,
      ...(capacityUnits && capacityUnits > BAG_CAPACITY_UNITS ? { capacityUnits } : {}),
    };
    return this.save(tote);
  }

  /** Every tote currently at a location — the shop's bag shelf. */
  atLocation(locationId: string): Tote[] {
    return this.ofPlace.of(locationId).sort((a, b) => a.code.localeCompare(b.code));
  }

  /**
   * 2026-12-09 — HOW MANY BAGS TAKE A PLACE ON THIS FLOOR (hub plan part 9): filling, closed and waiting for a driver, or claimed
   * by one who has not come — counted as each bag changes, never by reading the bags (StoreIndex.count).
   */
  onFloorAt(locationId: string): number {
    return this.onFloor.count(locationId);
  }

  /** 2026-12-09 — how many bags are on their way to this hub: offered, claimed or on the road, none held for room (hub plan part 9). */
  comingCountTo(hubId: string): number {
    return this.ofComing.count(hubId);
  }

  /** 2026-12-09 — how many bags are held for room (or for its hours) at this hub, offered to nobody (hub plan part 9). */
  waitingCountFor(hubId: string): number {
    return this.ofWaiting.count(hubId);
  }

  /** 2026-12-09 — every bag held for room (or for a hub's hours), wherever it stands, in the store's order (hub plan part 9). */
  allWaiting(): Tote[] {
    return this.ofWaiting.of(WAITING_ANYWHERE);
  }

  /** 2026-12-09 — the bags held for room (or for its hours) at this hub only, in the store's order (the owner's answer H1). */
  waitingFor(hubId: string): Tote[] {
    return this.ofWaiting.of(hubId);
  }

  /** 2026-12-09 — the bags addressed to this place, or to this hub as the one chosen for them, in the store's order (hub plan part 9). */
  boundTo(id: string): Tote[] {
    return this.ofBound.of(id);
  }

  /** Link a free tote to a single next destination — it can now take parcels for that destination.
   *  `sealRequired` marks a SHOP bag: only the shopkeeper's seal publishes it (see Tote.sealRequired). */
  assign(code: string, destinationNodeId: string, destinationLabel: string, opts: { sealRequired?: boolean } = {}): Tote {
    const tote = this.requireByCode(code);
    if (tote.status !== 'free') throw refused('INVALID_STATE', said('refuse.tote.bagIsMustBeEmpty', { code, status: codeSaid('bag', tote.status) }));
    tote.status = 'filling';
    tote.destinationNodeId = destinationNodeId;
    tote.destinationLabel = destinationLabel;
    if (opts.sealRequired) tote.sealRequired = true;
    return this.save(tote);
  }

  /** Whether a parcel of this size still fits (heavy fills a bag on its own → needs an empty one). */
  fits(tote: Tote, size: ParcelSize): boolean {
    return tote.unitsUsed + SIZE_UNITS[size] <= capacityOf(tote) + 1e-9;
  }

  /** Drop a parcel into the bag (capacity-checked) and connect bag ↔ parcel. */
  add(code: string, parcelId: string, size: ParcelSize, step: Step = stepNow()): Tote {
    const tote = this.requireByCode(code);
    // Round 36 — closed for the road: its seal is on, and nothing more goes in (said before its status, which only says it
    // is no longer filling).
    if (tote.closureId) throw refused('INVALID_STATE', said('refuse.tote.bagIsClosedOpenAnother', { code }));
    if (tote.status !== 'filling') throw refused('INVALID_STATE', said('refuse.tote.bagIsAssignItTo', { code, status: codeSaid('bag', tote.status) }));
    // A parcel goes in ONCE. Bagging is a scanning loop, so the same sticker WILL be waved twice, and a
    // silent second push would double-count its units and weight — the bag would report itself full while
    // half empty, and the manifest would name a parcel that is in there once.
    if (tote.parcels.includes(parcelId)) throw refused('ALREADY_IN_BAG', said('refuse.tote.parcelIsAlreadyInBag', { parcelId, code }), { parcelId, bagCode: code, sameBag: true });
    if (!this.fits(tote, size)) throw refused('BAG_FULL', said('refuse.tote.bagIsFullOpenANew', { code, pct: this.fillPct(tote) }));
    if (!tote.parcels.length) {
      tote.filledAt = step.at;
      tote.filledReceivedAt = step.receivedAt;
    }
    tote.parcels.push(parcelId);
    tote.unitsUsed = Math.round((tote.unitsUsed + SIZE_UNITS[size]) * 1000) / 1000;
    tote.weightKg = Math.round((tote.weightKg + SIZE_WEIGHT_KG[size]) * 100) / 100;
    return this.save(tote);
  }

  /**
   * Round 35 — set apart under the tamper protocol: out of a bag that has not left, so the bag goes on without it and
   * nobody loads it by mistake. Its room and weight come back; a bag it leaves empty is as it was before its first parcel.
   */
  takeOut(code: string, parcelId: string, size: ParcelSize): Tote {
    const tote = this.requireByCode(code);
    if (tote.status === 'in_transit') throw refused('INVALID_STATE', said('refuse.tote.bagHasLeftItIs', { code }));
    if (!tote.parcels.includes(parcelId)) return tote;
    tote.parcels = tote.parcels.filter((id) => id !== parcelId);
    tote.unitsUsed = Math.max(0, Math.round((tote.unitsUsed - SIZE_UNITS[size]) * 1000) / 1000);
    tote.weightKg = Math.max(0, Math.round((tote.weightKg - SIZE_WEIGHT_KG[size]) * 100) / 100);
    if (!tote.parcels.length) {
      delete tote.filledAt;
      delete tote.filledReceivedAt;
    }
    return this.save(tote);
  }

  /** Truly full — cannot take even a small parcel (drives the auto-publish for claim). */
  isFull(tote: Tote): boolean {
    return !this.fits(tote, 'S');
  }

  /** Publish a filling bag to the dispatch marketplace (full or aged-out, or an early manual release). */
  markAvailable(code: string, at: string = new Date().toISOString()): Tote {
    const tote = this.requireByCode(code);
    if (tote.status !== 'filling') throw refused('INVALID_STATE', said('refuse.tote.bagIsOnlyAFilling', { code, status: codeSaid('bag', tote.status) }));
    if (!tote.parcels.length) throw refused('BAG_EMPTY', said('refuse.tote.bagIsEmpty', { code }));
    tote.status = 'available';
    tote.availableAt = at;
    return this.save(tote);
  }

  /** Record that the shop has been asked to close this bag, so the sweep asks once per reason. */
  noteSealPrompt(code: string, reason: 'full' | 'max_wait'): Tote {
    const tote = this.requireByCode(code);
    tote.sealPromptedFor = reason;
    return this.save(tote);
  }

  /** Stamp the shop's seal — the record that the completeness gate ran, separate from being published. */
  markSealed(code: string, step: Step = stepNow()): Tote {
    const tote = this.requireByCode(code);
    tote.sealedAt = step.at;
    tote.sealedReceivedAt = step.receivedAt;
    return this.save(tote);
  }

  /**
   * 2026-11-02 — WHICH HUB A BAG GOES TO, chosen with room on its floor (MdpService.placeBag): a bag addressed to a hub is
   * addressed to another; a bag addressed to a zone is given the hub it is driven to. Only before a driver has it.
   */
  pointTo(code: string, to: { destinationNodeId?: string; destinationLabel?: string; toHubId?: string }): Tote {
    const tote = this.requireByCode(code);
    if (tote.status !== 'filling' && tote.status !== 'available') throw refused('INVALID_STATE', said('refuse.tote.bagIsWhereItGoes', { code, status: codeSaid('bag', tote.status) }));
    // 2026-11-05 — sent on to another hub: the first address is kept, for the shop's check of what belongs in it (Tote.packedFor).
    if (to.destinationNodeId && tote.destinationNodeId && to.destinationNodeId !== tote.destinationNodeId && !tote.packedFor) tote.packedFor = tote.destinationNodeId;
    if (to.destinationNodeId) tote.destinationNodeId = to.destinationNodeId;
    if (to.destinationLabel) tote.destinationLabel = to.destinationLabel;
    if (to.toHubId) tote.toHubId = to.toHubId;
    return this.save(tote);
  }

  /**
   * 2026-12-09 — A ZONE'S BAG SENT STRAIGHT TO ITS PARCELS' SHOP, no hub of its zone taking a new bag (S11; MdpService.goStraight):
   * addressed to the shop, the zone kept as what it was packed for, and the hub it was given let go. Only before a driver has it.
   */
  sendStraightTo(code: string, shopDid: string, shopName: string): Tote {
    const tote = this.requireByCode(code);
    if (tote.status !== 'filling' && tote.status !== 'available') throw refused('INVALID_STATE', said('refuse.tote.bagIsWhereItGoes', { code, status: codeSaid('bag', tote.status) }));
    if (tote.destinationNodeId && tote.destinationNodeId !== shopDid && !tote.packedFor) tote.packedFor = tote.destinationNodeId;
    tote.destinationNodeId = shopDid;
    tote.destinationLabel = shopName;
    delete tote.toHubId;
    return this.save(tote);
  }

  /** 2026-11-02 — held for room at the hub it goes to, or let go on (`undefined`). */
  /** 2026-11-06 — carried to a shop that was closed, handed in at the one its buyers' choosing settled on (ShopChoiceService). */
  readdressCarried(code: string, destinationNodeId: string, destinationLabel: string): Tote {
    const tote = this.requireByCode(code);
    tote.destinationNodeId = destinationNodeId;
    tote.destinationLabel = destinationLabel;
    delete tote.toHubId;
    return this.save(tote);
  }

  /**
   * 2026-11-11 — SENT TO ANOTHER HUB BY THE NETWORK, the one it went to being down: claimed or on a vehicle as well — where it
   * goes is fixed for everybody else, not for the network that fixed it. Kept, with why.
   */
  redirectTo(code: string, to: { destinationNodeId: string; destinationLabel: string } | { toHubId: string }, entry: NonNullable<Tote['redirects']>[number]): Tote {
    const tote = this.requireByCode(code);
    if ('toHubId' in to) tote.toHubId = to.toHubId;
    else {
      if (tote.destinationNodeId && tote.destinationNodeId !== to.destinationNodeId && !tote.packedFor) tote.packedFor = tote.destinationNodeId;
      tote.destinationNodeId = to.destinationNodeId;
      tote.destinationLabel = to.destinationLabel;
    }
    tote.redirects = [...(tote.redirects ?? []), entry];
    return this.save(tote);
  }

  markWaiting(code: string, wait: Tote['waitsForRoom']): Tote {
    const tote = this.requireByCode(code);
    tote.waitsForRoom = wait;
    return this.save(tote);
  }

  /** 2026-11-06 — offered once more, to drivers further away, after waiting long for one near (NotificationDispatcher). */
  markOfferedWide(code: string, at: string): Tote {
    const tote = this.requireByCode(code);
    tote.offeredWideAt = at;
    return this.save(tote);
  }

  /**
   * A driver claims an available bag (reserves it for pickup). 2026-12-09 — `road`: the road route it crosses as it stood at the
   * claim, kept with the claim, so the claim stands whatever staff do to the route meanwhile (F2).
   */
  markClaimed(code: string, driverDid: string, road?: RoadRouteRef, now: number = Date.now()): Tote {
    const tote = this.requireByCode(code);
    if (tote.status !== 'available') throw refused('INVALID_STATE', said('refuse.tote.bagIsNotAvailableTo', { code, status: codeSaid('bag', tote.status) }));
    // 2026-11-02 — a bag held for room at its hub is offered to nobody, so nobody takes it.
    // 2026-12-08 — …or for its hours: the hub would be closed when the driver got there (hub plan part 5).
    if (tote.waitsForRoom?.opensAt) throw refused('BAG_WAITS_FOR_ROOM', said('refuse.tote.bagWaitsForOpenAt', { code, hubName: tote.waitsForRoom.hubName }), { hubId: tote.waitsForRoom.hubId, opensAt: tote.waitsForRoom.opensAt });
    if (tote.waitsForRoom) throw refused('BAG_WAITS_FOR_ROOM', said('refuse.tote.bagWaitsForRoomAt', { code, hubName: tote.waitsForRoom.hubName }), { hubId: tote.waitsForRoom.hubId });
    tote.status = 'claimed';
    tote.claimedBy = driverDid;
    tote.claimedAt = new Date(now).toISOString(); // the no-show clock starts (DispatchService.releaseNoShowBags)
    if (road) tote.roadClaimedOn = { from: road.from, to: road.to, hubMdpId: road.hubMdpId, hubName: road.hubName, fleetDid: road.fleetDid, fleetName: road.fleetName };
    else delete tote.roadClaimedOn;
    return this.save(tote);
  }

  /** Stamp what carrying this bag is worth, at the moment it is claimed. See Tote.haul for why it is
   *  locked rather than computed on arrival. */
  lockHaul(code: string, haul: ToteHaul): Tote {
    const tote = this.requireByCode(code);
    tote.haul = haul;
    return this.save(tote);
  }

  /**
   * 2026-11-11 — A BAG'S ROAD GROWN BY AN EXTRA LEG (a hub down; its country pays runs by km): the trip is longer by
   * `extraKm`, the road re-priced at the rate and fill it was locked at, and whoever arrives with it is paid what is left.
   */
  extendHaul(code: string, extraKm: number): Tote {
    const tote = this.requireByCode(code);
    if (!tote.haul || !(extraKm > 0)) return tote;
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const tripKm = round2(tote.haul.tripKm + extraKm);
    const parts = tote.haul.parts?.length ? [...tote.haul.parts.slice(0, -1), { ...tote.haul.parts[tote.haul.parts.length - 1], leftKm: round2(tote.haul.parts[tote.haul.parts.length - 1].leftKm + extraKm) }] : tote.haul.parts;
    tote.haul = { ...tote.haul, tripKm, road: round2(tripKm * Math.max(0, tote.haul.ratePerKm) * tote.haul.units), ...(parts ? { parts } : {}) };
    return this.save(tote);
  }

  /** 2026-11-12 — a whole bag for a far hub, passed on unopened by the hubs on the way (step 5). */
  markThrough(code: string, throughTo: string, name: string): Tote {
    const tote = this.requireByCode(code);
    tote.throughTo = throughTo;
    tote.throughToName = name;
    return this.save(tote);
  }

  /**
   * 2026-11-12 — A WHOLE BAG RECEIVED ON ITS SEAL AT A HUB ON THE WAY, AND PASSED ON UNOPENED (step 5): standing on its floor,
   * still closed, addressed to its next stop and offered at once — its driver's leg over (paid on arrival), the next leg
   * claimed afresh. Its parcels stay in it.
   */
  passOn(code: string, atMdpId: string, nextId: string, nextLabel: string, now: number = Date.now()): Tote {
    const tote = this.requireByCode(code);
    tote.status = 'available';
    tote.locationId = atMdpId;
    tote.destinationNodeId = nextId;
    tote.destinationLabel = nextLabel;
    tote.claimedBy = undefined;
    tote.claimedAt = undefined;
    tote.roadClaimedOn = undefined; // its leg is over: the next leg is claimed afresh, on the route as it stands then (F2)
    tote.carriedBy = undefined;
    tote.haul = undefined;
    tote.waitsForRoom = undefined;
    tote.availableAt = new Date(now).toISOString();
    return this.save(tote);
  }

  /**
   * TAKEN OVER ON THE ROAD: a bag with a driver whose vehicle broke down goes on with another (VehicleBreakdownService).
   * A bag on their vehicle is on the other's now; one they had claimed and not yet collected is the other's to collect.
   * The stretch of road the first driver drove, already paid them, is kept on its haul — the rest is paid on arrival.
   */
  takeOver(code: string, toDriverDid: string, toBadgeId: string | undefined, part?: ToteHaulPart): Tote {
    const tote = this.requireByCode(code);
    if (tote.status !== 'claimed' && tote.status !== 'in_transit') throw refused('INVALID_STATE', said('refuse.tote.bagIsNobodyIsCarrying', { code, status: codeSaid('bag', tote.status) }));
    if (tote.status === 'claimed') {
      tote.claimedBy = toDriverDid;
      tote.claimedAt = new Date().toISOString(); // the one taking over has their own time to collect it (releaseNoShowBags)
    } else {
      tote.carriedBy = toDriverDid;
      if (tote.claimedBy) tote.claimedBy = toDriverDid;
      if (toBadgeId) tote.locationId = `bus:${toBadgeId}`;
    }
    if (part && tote.haul) tote.haul = { ...tote.haul, parts: [...(tote.haul.parts ?? []), part] };
    return this.save(tote);
  }

  /** Release a claim back to the marketplace (driver dropped it / no-show). */
  unclaim(code: string): Tote {
    const tote = this.requireByCode(code);
    if (tote.status !== 'claimed') throw refused('INVALID_STATE', said('refuse.tote.bagIsNotClaimed', { code, status: codeSaid('bag', tote.status) }));
    tote.status = 'available';
    // The price was struck for the driver who is walking away from it. The next claimer's vehicle, distance
    // and the bag's contents may all differ, so their price must be struck fresh rather than inherited.
    tote.haul = undefined;
    tote.claimedBy = undefined;
    // 2026-12-09 — and the road route it was claimed on: the next claim is asked on the route as it stands then (F2).
    tote.roadClaimedOn = undefined;
    tote.claimedAt = undefined;
    return this.save(tote);
  }

  /** Scan the bag onto a bus — the whole tote (and its parcels) moves with one scan. */
  load(code: string, driverBadgeId: string, driverDid?: string): Tote {
    const tote = this.requireByCode(code);
    if (tote.status !== 'filling' && tote.status !== 'available' && tote.status !== 'claimed') throw refused('INVALID_STATE', said('refuse.tote.bagIsNothingToLoad', { code, status: codeSaid('bag', tote.status) }));
    if (!tote.parcels.length) throw refused('BAG_EMPTY', said('refuse.tote.bagIsEmpty', { code }));
    tote.status = 'in_transit';
    if (!tote.locationId.startsWith('bus:')) tote.loadedFrom = tote.locationId;
    tote.locationId = `bus:${driverBadgeId}`;
    // WHO IS CARRYING IT, as a field. locationId already said so, but as a 'bus:<badge>' string prefix —
    // a fact nothing could query, and so a fact the fleet map and the capacity check both missed.
    // Optional because a bus driver on staff's corridor list has no app and no account: the bag is on that bus all the same.
    // 2026-12-04 — any other badge that is no driver on shift is refused at the door before this (PudoController.loadBag).
    if (driverDid) tote.carriedBy = driverDid;
    return this.save(tote);
  }

  /** Unpack the bag at its destination → returns the parcelIds, frees + unlinks the tote for reuse. */
  empty(code: string, atLocationId: string): { tote: Tote; parcels: string[] } {
    const tote = this.requireByCode(code);
    const parcels = [...tote.parcels];
    tote.parcels = [];
    tote.unitsUsed = 0;
    tote.weightKg = 0;
    tote.status = 'free';
    tote.destinationNodeId = undefined;
    tote.destinationLabel = undefined;
    // 2026-11-02 — arrived: the hub it was sent to, and any wait for room there, are over with the journey.
    tote.toHubId = undefined;
    tote.packedFor = undefined;
    tote.waitsForRoom = undefined;
    tote.throughTo = undefined;
    tote.throughToName = undefined;
    tote.loadedFrom = undefined;
    tote.filledAt = undefined;
    tote.filledReceivedAt = undefined;
    tote.availableAt = undefined;
    tote.claimedBy = undefined;
    tote.claimedAt = undefined;
    tote.roadClaimedOn = undefined;
    tote.carriedBy = undefined; // it is off the vehicle — see Tote.carriedBy
    // Round 36 — received and opened: its closing is over (kept by BagClosureService); the bag is used again.
    tote.closedWith = undefined;
    tote.closureId = undefined;
    tote.locationId = atLocationId;
    return { tote: this.save(tote), parcels };
  }

  /**
   * A filling tote at this location already linked to the wanted destination, with room for the size.
   * `accepts` (S31) is an optional cargo-compatibility gate: a caller passes the bag's current parcelIds and
   * decides whether the incoming parcel may JOIN them — so an incompatible parcel skips this bag (the caller
   * opens a fresh one), keeping every tote internally compatible without ToteService knowing about cargo.
   */
  findFilling(locationId: string, destinationNodeId: string, size: ParcelSize, accepts?: (parcels: string[]) => boolean, throughTo?: string): Tote | undefined {
    // 2026-12-09 — of the bags filling here for that stop only (hub plan part 9), in the store's order as before.
    return this.ofFilling.of(`${locationId}|${destinationNodeId}`).find(
      (t) =>
        t.status === 'filling' &&
        t.locationId === locationId &&
        t.destinationNodeId === destinationNodeId &&
        // 2026-11-12 — a whole bag for a far hub and a bag for the next stop never take each other's parcels.
        (t.throughTo ?? '') === (throughTo ?? '') &&
        this.fits(t, size) &&
        (!accepts || accepts(t.parcels)),
    );
  }

  /** Looked up by scan rather than kept as a second index — one source of truth cannot drift from itself. */
  byCodeMaybe(scanned: string): Tote | undefined {
    // 2026-12-03 — its tag's QR code carries a secret after the number (sticker-proof.ts): looked up by the number.
    const { code } = stickerParts(scanned);
    // 2026-11-09 — or by its GRAI, as any GS1 scanner hands it over: the same bag.
    const grai = graiFromScan(code);
    // 2026-12-09 — from the bags' numbers and GRAIs kept in a list (hub plan part 9): the first in the store's order
    // with either, as reading every bag found it. Still one source of truth: the list is made from the bags and kept with them.
    return this.ofScan.ofAny([code, grai !== undefined ? `grai:${grai}` : undefined]).find((t) => t.code === code || (grai !== undefined && t.grai === grai));
  }

  /** 2026-12-03 — what its tag (or the screen of the place holding it) shows beside its number: the QR code's text and the check code. */
  sticker(tote: Tote): StickerLabel {
    return this.stickers.label('tote', tote.toteId, tote.code);
  }

  /**
   * 2026-12-04 — what the screen of whoever holds it shows: a code that changes every 30 seconds, with the check code under
   * it, and when it changes (the owner: "I love the idea of point 1 and 2"). The printed tag (`sticker`) does not change.
   */
  liveSticker(tote: Tote, now: number = Date.now()): LiveLabel {
    return this.stickers.live('tote', tote.toteId, tote.code, now);
  }

  /**
   * 2026-12-04 — how a QR code scanned for it stands, counting nothing: its printed tag, a screen's live code (good or
   * late), or neither. Undefined when no QR code with a secret came: its number was typed.
   */
  qrSeen(tote: Tote, qr: string | undefined, now: number = Date.now()): QrSeen | undefined {
    const { secret } = stickerParts(qr);
    return secret === undefined ? undefined : this.stickers.seen(tote.toteId, secret, now);
  }

  /** A new tag: the one printed before stops working (a tag photographed, lost or worn). */
  renewSticker(tote: Tote): StickerLabel {
    this.stickers.renew(tote.toteId);
    return this.sticker(tote);
  }

  /** Whether typing its number is closed until its QR code is scanned. */
  typingClosed(tote: Tote): boolean {
    return this.stickers.typingClosed(tote.toteId);
  }

  /**
   * 2026-12-03 — THE BAG IS IN FRONT OF THE PHONE (the owner: "a QR and a code that needs to match"): its QR code scanned,
   * or its number typed with the check code under the QR code. A QR code of another bag is said as such; wrong check
   * codes are counted, and the fifth closes typing until its QR code is scanned (sticker-proof.ts).
   *
   * 2026-12-03 — the try that closes it tells whoever holds the bag, with `by`, who typed it (the owner: "I agree on all
   * the weaknesses"). Only that try: one already closed tells nobody again.
   */
  proveHeld(tote: Tote, given: StickerProofInput | undefined, by?: TagShownBy): ShownBy {
    const scanned = given?.qr?.trim() ? stickerParts(given.qr).code.toUpperCase() : undefined;
    if (scanned && scanned !== tote.code && !(tote.grai && graiFromScan(scanned) === tote.grai)) {
      throw refused('INVALID_INPUT', said('refuse.sticker.otherBag', { scanned, code: tote.code }), { field: 'qr' });
    }
    const code = tote.code;
    const wasClosed = this.stickers.typingClosed(tote.toteId);
    try {
      return this.stickers.prove(tote.toteId, given, {
        needed: said('refuse.sticker.bagProofNeeded', { code }),
        wrongCheck: said('refuse.sticker.bagCheckWrong', { code }),
        closed: said('refuse.sticker.bagTypingClosed', { code }),
        otherQr: said('refuse.sticker.bagOtherQr', { code }),
      });
    } catch (e) {
      if (!wasClosed && this.stickers.typingClosed(tote.toteId)) {
        const notice: BagTypingClosedNotice = {
          code,
          locationId: tote.locationId,
          ...(tote.carriedBy ? { carriedBy: tote.carriedBy } : {}),
          ...(by?.did ? { byDid: by.did } : {}),
          ...(by?.staff ? { byStaff: true } : by?.name?.trim() ? { byName: by.name.trim() } : {}),
          shownBy: stickerParts(given?.qr).secret ? 'scanned' : 'typed',
        };
        void this.events?.publish(GlosEvent.Pudo.BagTypingClosed, notice, { source: 'pudo' }).catch(() => undefined);
      }
      throw e;
    }
  }

  /** 2026-11-09 — its GRAI, given once and kept: a bag that has one keeps it. */
  giveGrai(toteId: string, grai: string): Tote {
    const tote = this.requireById(toteId);
    if (tote.grai) return tote;
    tote.grai = grai;
    return this.save(tote);
  }

  requireByCode(code: string): Tote {
    const tote = this.byCodeMaybe(code);
    if (!tote) throw refused('NOT_FOUND', said('refuse.tote.toteNotFound', { code }));
    return tote;
  }

  fillPct(tote: Tote): number {
    return Math.round((tote.unitsUsed / capacityOf(tote)) * 100);
  }

  list(filter: { locationId?: string; status?: Tote['status'] } = {}): Tote[] {
    // 2026-12-09 — one place's bags from the list kept per place (hub plan part 9), in the store's order as a full read gives.
    return (filter.locationId ? this.ofPlace.of(filter.locationId) : [...this.totes.values()]).filter(
      (t) => (!filter.locationId || t.locationId === filter.locationId) && (!filter.status || t.status === filter.status),
    );
  }
}
