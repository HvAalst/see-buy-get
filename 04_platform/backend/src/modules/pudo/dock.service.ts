import { Injectable, Optional } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { AgentService } from './agent.service';
import { JourneyPlanService } from './journey-plan.service';
import { MdpService } from './mdp.service';
import { ParcelService } from './parcel.service';
import { keptPlanOf, nextStopOf } from './route-plan.service';
import type { OffPlanSaid } from './route-plan.types';
import { haversineKm } from './geo';
import { RoutingService, type RouteEnd } from './routing.service';
import { ToteService } from './tote.service';
import { VendorService } from './vendor.service';
import { BagClosureService } from './bag-closure.service';
import { NotificationService } from './notification.service';
import { noticeOf, said } from './notice-words/say';
import { CollectionPoint, Parcel, Tote, Vendor } from './pudo.types';
import { refused } from './notice-words/refuse';
import { codeSaid } from './notice-words/codes';

/**
 * DockService — bagging at a vendor's OWN collection point.
 *
 * The shop path and this one are the same physical act — parcels go into a bag, the bag is closed, a driver
 * scans it once — but they answer to different people, and the differences are the whole point:
 *
 *  - the shop bags parcels it TOOK IN from strangers and was paid a labour fee for; the vendor bags its own
 *    goods and NOBODY is paid an intake fee, because nobody took anything in;
 *  - a shop parcel is At_PUDO (the network has custody); a dock parcel is still the vendor's until the
 *    driver scans the bag aboard, which is the honest reading — and it is why nothing here changes a
 *    parcel's status. Custody moves when the bag does.
 *
 * 2026-11-06 — ONE PLAN PER PARCEL HERE TOO (movement unification). A dock's parcels were bagged by the AREA they go to,
 * while their price was worked out on a route from the dock through the hubs; and they were never planned at all, so
 * nothing asked them their way and plan versus actual never saw them. Now the dock bags by each parcel's NEXT STOP — a
 * hub, or the shop a direct route runs to (an area's bag could be received by no shop) — and a parcel's plan is kept from
 * the dock the moment it is bagged: the store's "it goes now", as a shop's taking a parcel in is.
 *
 * Its own service for the reason BagPlanService is: MdpService knows nothing about vendors, and teaching it
 * would drag the store ledger into the hub. Nothing depends on this one, so it reads from all of them.
 */
@Injectable()
export class DockService {
  constructor(
    private readonly vendors: VendorService,
    private readonly parcels: ParcelService,
    private readonly totes: ToteService,
    private readonly mdps: MdpService,
    private readonly events: EventBus,
    private readonly closures: BagClosureService,
    private readonly agents: AgentService,
    private readonly routing: RoutingService,
    // Optional only for the tests that build the parcel module without the plans: without it, no plan is kept here.
    @Optional() private readonly journeys?: JourneyPlanService,
    @Optional() private readonly notifications?: NotificationService,
  ) {
    // 2026-12-03 — a store's loading door, for the hub service to measure a driver's phone from as it does a shop's pin.
    // 2026-12-04 — only a pin dropped on the door: a place saved by its address is a town's centre (the review of 12-04).
    this.mdps?.registerDockPin?.((did) => {
      const at = this.vendors?.byDid(did)?.collection;
      return at && at.locationFrom !== 'address' ? at.location : undefined;
    });
  }

  /** Open a bag on the vendor's dock for one destination. Refused once the dock's floor is full. */
  openBag(vendorId: string, destination: string): Tote {
    const vendor = this.vendors.get(vendorId);
    const dock = this.vendors.requireCollection(vendorId);
    const to = destination?.trim();
    if (!to) throw refused('FIELD_REQUIRED', said('refuse.dock.aBagNeedsADestination'));
    // 2026-11-06 — addressed to the stop its parcels go to next (the dock's plan, by stop): a hub that may work, called by its
    // name, or the shop a direct route runs to, which receives it (MdpService.deliverBag).
    const hub = this.mdps.list().some((m) => m.mdpId === to) ? this.mdps.working(to) : undefined;
    const shop = hub ? undefined : this.agents.find(to);
    // 2026-11-06 — its room as it said it, as a shop's: the bags it works on at once, and a corner for closed ones.
    const room = this.roomOf(vendor.did, dock);
    if (room.free <= 0) {
      const why =
        room.onFloor === 0
          ? said('refuse.dock.thisDockHasRoomForOpen', { places: room.places, open: room.open })
          : room.corner === 0
            ? said('refuse.dock.thisDockHasRoomForWaiting', { places: room.places, waiting: room.open + room.onFloor })
            : said('refuse.dock.thisDockHasRoomForCorner', { places: room.places, corner: room.corner, onFloor: room.onFloor });
      throw refused('STAGING_FULL', why, { capacity: room.places, used: room.open + room.onFloor, open: room.open, closed: room.closed, corner: room.corner });
    }
    // Keyed to the vendor's DID exactly as a shop bag is keyed to the agent's, so every downstream reader
    // (dispatch, the driver's offer, the notification) resolves the pickup the same way for both.
    const tote = this.totes.register(vendor.did);
    return this.totes.assign(tote.code, to, hub ? hub.name : shop ? shop.shopName : to, { sealRequired: true });
  }

  /** The bags standing on this dock right now (the shop's staging rule, at a vendor's door). */
  stagedBags(vendorDid: string): Tote[] {
    return this.totes.atLocation(vendorDid).filter((t) => t.status === 'filling' || t.status === 'available' || t.status === 'claimed');
  }

  /**
   * 2026-12-04 — A BAG ON THIS DOCK, ITS CODE FOR THE DOCK'S SCREEN (the owner: "I love the idea of point 1 and 2"): the code
   * that changes every 30 seconds, for the driver loading it to scan there — and the check code under it. Only a bag standing
   * on this dock: a store or business holds its own bags' codes, nobody else's.
   */
  liveTag(vendorId: string, code: string): { code: string; qr: string; check: string; changesAt: string; typingClosed: boolean } {
    const vendor = this.vendors.get(vendorId);
    const tote = this.totes.requireByCode(code);
    if (!this.stagedBags(vendor.did).some((t) => t.toteId === tote.toteId)) throw refused('WRONG_PUDO', said('refuse.dock.bagIsNotOnThis', { code: tote.code }));
    return { code: tote.code, ...this.totes.liveSticker(tote), typingClosed: this.totes.typingClosed(tote) };
  }

  /**
   * Put one of this vendor's own parcels into the bag.
   *
   * Three things must hold, and each is a different way the wrong parcel could otherwise ride: it is THIS
   * vendor's parcel (not a neighbour's), the shipping is PAID (a dock cannot post unpaid freight any more
   * than a counter can), and it is going where the bag is going — its next stop (2026-11-06).
   */
  fillBag(code: string, vendorId: string, parcelId: string): { tote: Tote; fillPct: number } {
    const vendor = this.vendors.get(vendorId);
    const bag = this.totes.requireByCode(code);
    if (bag.locationId !== vendor.did) throw refused('WRONG_PUDO', said('refuse.dock.bagIsNotOnThis', { code }));
    if (bag.status !== 'filling') throw refused('INVALID_STATE', said('refuse.dock.bagIsItIsClosed', { code, status: codeSaid('bag', bag.status) }));

    const parcel = this.parcels.get(parcelId);
    if (parcel.vendorId !== vendorId) throw refused('FORBIDDEN', said('refuse.dock.parcelBelongsToAnotherStore', { parcelId }));
    if (parcel.paidStatus !== 'ParcelPaid') throw refused('SHIPMENT_NOT_PAID', said('refuse.dock.parcelIsNotPaidYet', { parcelId }));
    if (parcel.status !== 'Created') throw refused('INVALID_STATE', said('refuse.dock.parcelIsAlready', { parcelId, status: codeSaid('parcel', parcel.status) }));
    // A parcel booked to be handed in at a SHOP is that shop's to expect — it was quoted with that shop's fee
    // and its drop-off is what the shop was told to wait for. Only a parcel with no first PUDO leaves here.
    if (parcel.originAgentDid) throw refused('WRONG_PUDO', said('refuse.dock.parcelIsBookedForDrop', { parcelId }));
    // Reading B — booked to be handed in at a hub, in bulk: the store takes it there itself.
    if (parcel.handInMdpId) throw refused('WRONG_PUDO', said('refuse.dock.parcelIsBookedToBe', { parcelId }));
    // 2026-11-06 — the bag for its NEXT STOP by its plan: kept, or as it is planned from this dock now. Refused, with where it
    // goes — a dock does not send a parcel another way: the network plans it.
    const next = this.stopFor(vendor, parcel);
    if (!this.goesTo(bag, next.key)) {
      throw refused('WRONG_DESTINATION', said('refuse.dock.goesToNextButThis', { parcelId, label: next.label, destinationLabel: bag.destinationLabel }), {
        parcelId,
        parcelDest: next.label,
        bagDest: bag.destinationLabel,
      });
    }
    const holder = this.totes.atLocation(vendor.did).find((t) => t.parcels.includes(parcelId));
    if (holder) throw refused('ALREADY_IN_BAG', said('refuse.dock.parcelIsAlreadyInBag', { parcelId, code: holder.code }), { parcelId, bagCode: holder.code });

    const filled = this.mdps.fillTote(code, parcelId); // capacity + cargo compatibility, shared with every other bag
    // Its plan kept from this dock, now — once (JourneyPlanService.freeze keeps the first). The route checked above.
    const from = this.dockEnd(vendor);
    if (from) this.journeys?.freeze(parcelId, Date.now(), from);
    return filled;
  }

  /**
   * Close the bag and offer it. The completeness gate applies here too — a paid parcel left on a dock is as
   * stranded as one left on a shelf, and the person who can fix it is standing next to it.
   */
  sealBag(code: string, vendorId: string, input: { acknowledgeShortShip?: boolean; shortShipReason?: string; closure?: { seal?: string; photoRef?: string }; by?: string } = {}): { tote: Tote; parcels: string[]; missed: string[]; shortShipped: boolean } {
    const vendor = this.vendors.get(vendorId);
    const bag = this.totes.requireByCode(code);
    if (bag.locationId !== vendor.did) throw refused('WRONG_PUDO', said('refuse.dock.bagIsNotOnThis', { code }));
    if (bag.sealedAt) throw refused('INVALID_STATE', said('refuse.dock.bagIsAlreadyClosed', { code }));
    if (bag.status !== 'filling' && bag.status !== 'available') throw refused('INVALID_STATE', said('refuse.dock.bagIsItCanNo', { code, status: codeSaid('bag', bag.status) }));

    const inBag = new Set(bag.parcels);
    // 2026-11-06 — a parcel in ANOTHER bag on this dock (closed, waiting for its driver) is not left behind: it was counted as
    // missed, and leaving it "on purpose" marked it short-shipped while it sat in the first bag — as at a shop (0b79b7fa).
    const inOtherBags = new Set(this.totes.atLocation(vendor.did).filter((t) => t.code !== bag.code).flatMap((t) => t.parcels));
    const missed = this.waiting(vendorId)
      .filter((p) => !inBag.has(p.parcelId) && !inOtherBags.has(p.parcelId) && this.goesTo(bag, this.stopFor(vendor, p).key))
      .map((p) => p.parcelId);
    if (missed.length && !input.acknowledgeShortShip) {
      throw refused('INCOMPLETE_MANIFEST', said('refuse.dock.paidParcelSForAre', { length: missed.length, destinationLabel: bag.destinationLabel }), {
        missed,
        code,
      });
    }
    // Round 36 — closed for the road as at a counter: its coded seal's number and a photograph, or a photograph alone.
    // The photograph is the business's own where the dock is a business's place (2026-10-29), as its content photos are.
    const keepClosure = this.closures.checkClose(bag, { did: vendor.did, name: input.by?.trim() || vendor.name, place: vendor.name }, vendor.business?.did ?? vendor.did, input.closure);
    // A knowing omission is stamped exactly as a shop's is, so the control tower reads one story either way.
    if (missed.length) this.parcels.markShortShipped(missed, vendor.did, `bag ${code}`, (input.shortShipReason ?? '').trim() || 'not bagged');

    const announce = bag.status === 'filling';
    const closedBefore = this.roomOf(vendor.did, this.vendors.requireCollection(vendorId)).closed;
    const tote = announce ? this.totes.markAvailable(code) : bag;
    this.totes.markSealed(code);
    keepClosure({ at: new Date().toISOString() });
    // 2026-11-06 — closed: into the corner, if it has room. Filled by this one, the store is told.
    if (announce) this.tellCornerFull(vendor, closedBefore);
    // 2026-11-02 — offered where the hub it goes to has room; held on the dock, the store told, where none has.
    if (announce) this.mdps.offerBag(tote.code, 'sealed');
    return { tote, parcels: [...bag.parcels], missed, shortShipped: missed.length > 0 };
  }

  /**
   * What is waiting on this dock: the vendor's own parcels, paid, minted for collection here, not yet gone.
   *
   * `Created` is the whole filter and it is deliberate — a parcel that reached a PUDO is At_PUDO and no
   * longer this dock's business, and an unpaid one is not the network's business at all yet.
   */
  waiting(vendorId: string) {
    return this.parcels
      .list({ vendorId })
      // …and no first PUDO: a parcel the store booked to hand in at a shop is going there, not onto this
      // dock, so it must not be demanded by the seal gate either.
      .filter((p) => p.status === 'Created' && p.paidStatus === 'ParcelPaid' && !p.originAgentDid && !p.handInMdpId && !p.shortShippedAt);
  }

  /** What to bag, and what is already open — the dock's answer to the shop's bag plan: by next stop (2026-11-06). */
  plan(vendorId: string): {
    groups: Array<{ key: string; label: string; parcelIds: string[]; openBagCode?: string }>;
    bags: Array<{ code: string; destinationLabel?: string; parcelIds: string[]; parcels: number; fillPct: number; status: string; waitsFor?: string; check: string; typingClosed?: boolean }>;
    staging: { capacity: number; used: number; free: number; closed: { waiting: number; corner: number } };
    /** 2026-11-06 — the hubs its parcels could be sent through instead: working, nearest first. */
    ways: Array<{ id: string; label: string; km: number }>;
  } {
    const vendor = this.vendors.get(vendorId);
    const dock = this.vendors.requireCollection(vendorId);
    const open = this.totes.atLocation(vendor.did).filter((t) => t.status === 'filling' || t.status === 'available');
    const byStop = new Map<string, { label: string; parcelIds: string[] }>();
    // 2026-11-06 — a parcel already in a bag here waits in the bag, not in its group: listed there, the next "add one" would
    // be sent it again and refused (ALREADY_IN_BAG).
    for (const parcel of this.waiting(vendorId).filter((p) => !p.toteId)) {
      const next = this.stopFor(vendor, parcel);
      const group = byStop.get(next.key) ?? { label: next.label, parcelIds: [] };
      group.parcelIds.push(parcel.parcelId);
      byStop.set(next.key, group);
    }
    const room = this.roomOf(vendor.did, dock);
    return {
      // Busiest first, exactly as a shop's plan: with a bay or two free, the fullest bag is the one to pack.
      groups: [...byStop.entries()]
        .sort((a, b) => b[1].parcelIds.length - a[1].parcelIds.length || a[1].label.localeCompare(b[1].label))
        .map(([key, g]) => ({ key, label: g.label, parcelIds: g.parcelIds, openBagCode: open.find((t) => t.destinationNodeId === key && t.status === 'filling')?.code })),
      // 2026-11-02 — a closed bag held on the dock for room at its hub says which hub: it goes on by itself.
      // 2026-12-03 — with each its QR code and check code, for the dock's screen: a driver loading it scans it there (the owner:
      // "a QR and a code that needs to match"). A bag a driver is coming for stays listed until it is loaded, so it can be shown.
      // 2026-12-04 — and whether typing its number is closed after five wrong check codes, as a shop's and a hub's screens say.
      // 2026-12-04 — its check code only: the screen asks for the code that changes every 30 seconds (liveTag), and the printed
      // tag's QR code is never in this list, which a phone keeps to work without signal (the second review of 12-04).
      bags: this.stagedBags(vendor.did).map((t) => ({ code: t.code, destinationLabel: t.destinationLabel, parcelIds: [...t.parcels], parcels: t.parcels.length, fillPct: this.totes.fillPct(t), status: t.status, ...(t.waitsForRoom ? { waitsFor: t.waitsForRoom.hubName } : {}), check: this.totes.sticker(t).check, ...(this.totes.typingClosed(t) ? { typingClosed: true } : {}) })),
      staging: { capacity: room.places, used: room.open + room.onFloor, free: room.free, closed: { waiting: room.closed, corner: room.corner } },
      ways: this.waysFrom(vendor, dock),
    };
  }

  /** The hubs a parcel here could go through instead: approved and open, in this place's country, nearest first — six at most. */
  private waysFrom(vendor: Vendor, dock: CollectionPoint): Array<{ id: string; label: string; km: number }> {
    const country = this.vendors.dockCountryOf(vendor);
    return this.mdps
      .list()
      .filter((m) => this.mdps.isApproved(m) && !this.mdps.notOpenYet(m) && (!country || !m.country || m.country === country))
      .map((m) => ({ id: m.mdpId, label: m.name, km: Math.round(haversineKm(dock.location, m.location) * 10) / 10 }))
      .sort((a, b) => a.km - b.km)
      .slice(0, 6);
  }

  /**
   * 2026-11-06 — SENT ANOTHER WAY FROM ITS OWN PLACE (the owner: "I follow point 1 to 6 at your recommendation"): a store's or
   * a business's parcels waiting here for a bag, sent through another hub than their plan's — as a shop can send its own —
   * with the reason said: no driver going their way, the hub on it full, faster, or in its own words. Each keeps its plan
   * (kept now, where it was not yet) with the step and its reason, and from then is grouped, bagged and offered by the hub
   * it goes to. Refused before anything is written where that hub may not work, or a parcel is another's; one already in a
   * bag, or going there anyway, is left as it is.
   */
  sendAnotherWay(vendorId: string, parcelIds: string[], toHubId: string, offPlan: OffPlanSaid, now: number = Date.now()): { sent: string[]; left: string[]; to: { id: string; label: string } } {
    const vendor = this.vendors.get(vendorId);
    this.vendors.requireCollection(vendorId);
    const hub = this.mdps.working(toHubId);
    const from = this.dockEnd(vendor)!;
    const parcels = parcelIds.map((id) => this.parcels.get(id));
    const foreign = parcels.find((p) => p.vendorId !== vendorId);
    if (foreign) throw refused('FORBIDDEN', said('refuse.dock.parcelBelongsToAnotherStore', { parcelId: foreign.parcelId }));
    const sent: string[] = [];
    const left: string[] = [];
    for (const p of parcels) {
      const waitsHere = p.status === 'Created' && p.paidStatus === 'ParcelPaid' && !p.originAgentDid && !p.handInMdpId && !p.toteId;
      if (!waitsHere || this.stopFor(vendor, p).key === hub.mdpId) {
        left.push(p.parcelId);
        continue;
      }
      this.journeys?.freeze(p.parcelId, now, from);
      const parcel = this.parcels.get(p.parcelId);
      if (!keptPlanOf(parcel)) {
        left.push(p.parcelId); // no plan could be kept from here: nothing to send another way
        continue;
      }
      this.mdps.sendAnotherWay(parcel, hub.mdpId, vendor.did, offPlan);
      sent.push(p.parcelId);
    }
    return { sent, left, to: { id: hub.mdpId, label: hub.name } };
  }

  /**
   * 2026-11-06 — A DOCK'S ROOM FOR BAGS, as a shop's (MdpService.bagRoomOf; the owner: "go ahead"): the bags it works on at
   * once (`bays`), and the closed bags it keeps in a corner while they wait for a driver (`closedRoom`). A closed bag with no
   * corner left stands where it was filled and takes one of the places. A dock that has not said a corner has none.
   */
  private roomOf(vendorDid: string, dock: CollectionPoint): { places: number; open: number; closed: number; corner: number; onFloor: number; free: number } {
    const staged = this.stagedBags(vendorDid);
    const open = staged.filter((t) => t.status === 'filling').length;
    const closed = staged.length - open;
    const corner = dock.closedRoom ?? 0;
    const onFloor = Math.max(0, closed - corner);
    return { places: dock.bays, open, closed, corner, onFloor, free: Math.max(0, dock.bays - open - onFloor) };
  }

  /** The store told in its bell, once, as its corner for closed bags fills — not where it said it has none. 2026-12-04 — a
   *  business's own place is a store record nobody signs in to: the business is told in its own bell, opening its Parcels. */
  private tellCornerFull(vendor: Vendor, before: number): void {
    const dock = vendor.collection;
    if (!this.notifications || !dock) return;
    const room = this.roomOf(vendor.did, dock);
    if (room.corner === 0 || before >= room.corner || room.closed < room.corner) return;
    const business = vendor.business?.did;
    void this.notifications
      .notify(business ?? vendor.did, {
        kind: 'bag_room',
        ...noticeOf(said('dock.cornerFull.title'), said('dock.cornerFull.body', { closed: room.closed, label: dock.label, free: room.free })),
        link: business ? '/?go=parcels' : '/?go=dock',
        tag: `bag-room:${vendor.did}:${new Date().toISOString().slice(0, 13)}`,
        data: { closed: room.closed, corner: room.corner },
      })
      .catch(() => undefined);
  }

  /* --------------------------------------------------------------------------------------------------------- inside -- */

  /** This vendor's dock as the place a journey starts: its collection point — a place on the route, not a node of the network. */
  private dockEnd(vendor: Vendor): RouteEnd | undefined {
    const dock = vendor.collection;
    return dock ? { type: 'dock', id: vendor.did, label: dock.label, zone: dock.zone, country: this.vendors.dockCountryOf(vendor), location: dock.location } : undefined;
  }

  /**
   * Where a parcel on this dock goes next (2026-11-06): its kept plan's next stop; else as it is planned from this dock now —
   * a hub, or the shop a direct route runs to; else, with no route to plan, its zone, as before.
   */
  private stopFor(vendor: Vendor, parcel: Parcel): { key: string; label: string } {
    // 2026-11-06 — sent another way from here on purpose (sendAnotherWay): where it was said to be heading.
    const heading = keptPlanOf(parcel)?.heading;
    if (heading) return { key: heading.to, label: heading.label };
    const kept = nextStopOf(parcel);
    if (kept) return { key: kept.id, label: kept.label };
    const from = parcel.destAgentDid ? this.dockEnd(vendor) : undefined;
    if (from) {
      try {
        const next = this.routing.planJourney({ from, destAgentDid: parcel.destAgentDid!, weightKg: parcel.weightKg }).hops[1];
        if (next) return { key: next.id, label: next.label };
      } catch {
        // No route from here to plan: its zone, the honest answer left.
      }
    }
    return { key: parcel.destZone, label: parcel.destZone };
  }

  /** Whether a bag goes to this stop: addressed to it, or packed for it and sent on for room (Tote.packedFor). */
  private goesTo(bag: Tote, key: string): boolean {
    return bag.destinationNodeId === key || bag.packedFor === key;
  }
}
