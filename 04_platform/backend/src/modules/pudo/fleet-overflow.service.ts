import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { DispatchService } from './dispatch.service';
import { Freight } from './dispatch.types';
import { FleetManagerService } from './fleet-manager.service';
import { FleetPartnerService } from './fleet-partner.service';
import { FleetPartnership } from './fleet-partner.types';
import { HandOnBatchResult, OrderHandedOn } from './fleet-overflow.types';
import { inEnglish, refused, whyOf, type SayWhy } from './notice-words/refuse';
import { said } from './notice-words/say';

/** The most orders one offer or release may carry: a day's leftovers, with room. */
export const MAX_HAND_ON_BATCH = 200;

/**
 * P4 — WHAT A FLEET CANNOT CARRY ITSELF GOES TO ITS PARTNERS FIRST, THEN TO THE OPEN BOARD.
 *
 * The user, 2026-10-05, choosing where a plan's leftovers go: "partner fleets, then board". So the office offers
 * orders to the fleets it has named — all at once, the first to take one carries it — and whatever no partner takes it
 * can release to the open board, where any checked carrier may. Both can be undone while nobody has acted on them: an
 * offer withdrawn, an order taken back off the board; and a partner that took an order can give it back, with a
 * reason, until it is on a truck.
 *
 * This is the layer that TELLS PEOPLE. Offering a batch is one message to each partner, not one an order; a partner
 * taking, leaving the last place on, or giving back an order is a message to the fleet that offered it. The order
 * itself is changed in DispatchService, which owns what an order is.
 */
@Injectable()
export class FleetOverflowService implements OnModuleInit {
  constructor(
    private readonly dispatch: DispatchService,
    private readonly partners: FleetPartnerService,
    private readonly events: EventBus,
    /** 2026-12-07 — a partner SeeBuyGet staff stopped takes no offered order (W5). */
    @Optional() private readonly managers?: FleetManagerService,
  ) {}

  onModuleInit(): void {
    // 2026-12-07 — a fleet SeeBuyGet staff stopped comes off every offer still open to it, as if it had left each one: whoever
    // offered hears once nobody is left, and is never told why (the review of W5). It is not put back when the stop is lifted.
    this.events.subscribe<{ did: string; company: string }>(GlosEvent.Pudo.FleetStopped, (e) => this.leaveOffersOf({ did: e.payload.did, name: e.payload.company }));
  }

  /**
   * 2026-12-07 — the partners that may be offered work now: a fleet SeeBuyGet staff stopped takes on none (the review of W5).
   * 2026-12-09 — nor one not approved (or no longer active): no business before vetting (F5); nor one paused by its owner or out of
   * a paper its company enforces — the reasons a fleet takes no new work (FleetManagerService.workBlockOf, F3).
   */
  private working<P extends { fleetDid: string }>(partners: P[]): P[] {
    return partners.filter((p) => !this.managers || (!this.managers.workBlockOf?.(p.fleetDid) && !this.managers.isStopped(p.fleetDid)));
  }

  /**
   * The stopped fleet comes off each offer. Whoever is left without anybody on an offer hears it once for all of theirs — the
   * fleet the order was ordered from, or the partner that was passing it on — as an offered batch is one message, not one an
   * order (the second review of W5).
   */
  private leaveOffersOf(fleet: { did: string; name: string }): void {
    const ranOut = new Map<string, { to: RanOut['to']; onward: boolean; orders: Freight[] }>();
    for (const id of this.dispatch.offersOpenTo(fleet.did)) {
      try {
        const { f, ranOut: out } = this.leave(fleet, id, 'SeeBuyGet', Date.now());
        if (!out) continue;
        const group = `${out.to.fromFleetDid}|${out.onward ? 'onward' : 'own'}`;
        const was = ranOut.get(group);
        if (was) was.orders.push(f);
        else ranOut.set(group, { to: out.to, onward: out.onward, orders: [f] });
      } catch {
        /* taken by another or withdrawn meanwhile: nothing left to leave */
      }
    }
    for (const g of ranOut.values()) this.tell({ what: 'ran_out', ...g.to, partnerName: fleet.name, ...(g.onward ? { onward: true } : {}), ...summaryOf(g.orders) });
  }

  /**
   * A partner comes off one offer. The offer ran out with it when nobody else is on it: then who is to hear. Otherwise the
   * offer stands with the others — not news to anybody's bell, but the order changed on the screens and systems of every
   * fleet on it, which are told (the second review of W5).
   */
  private leave(partner: { did: string; name: string }, freightId: string, by: string, now: number): { f: Freight; ranOut?: RanOut } {
    const was = this.dispatch.handOnOf(freightId);
    const f = this.dispatch.answerOffer(partner.did, freightId, false, by, now);
    const onward = Boolean(was?.onward && was.partner);
    if (onward ? f.handOn?.onward : f.handOn) {
      void this.events.publish(GlosEvent.Pudo.OrderChanged, { freightId: f.freightId, code: f.code }, { source: 'pudo' }).catch(() => undefined);
      return { f };
    }
    // A partner that was passing an order on is told; else the fleet it was ordered from.
    const to = onward ? { fromFleetDid: was!.partner!.fleetDid, fromFleetName: was!.partner!.fleetName } : { fromFleetDid: f.contract!.fleetDid, fromFleetName: f.contract!.fleetName };
    return { f, ranOut: { to, onward } };
  }

  /** Offer orders to every partner the fleet has. One refusal does not stop the rest: each order says how it went. */
  offer(fleet: { did: string; name: string }, freightIds: string[], by: string, now: number = Date.now(), say: SayWhy = inEnglish): HandOnBatchResult {
    const ids = this.batch(freightIds);
    const named = this.partners.activePartners(fleet.did);
    if (named.length === 0) throw refused('INVALID_STATE', said('refuse.fleetOverflow.youHaveNoPartnerFleet'));
    // Never said which partner cannot, nor why: that is between SeeBuyGet and that fleet.
    const partners = this.working(named);
    if (partners.length === 0) throw refused('INVALID_STATE', said('refuse.fleetOverflow.noPartnerTakesWorkNow'));
    const done: Freight[] = [];
    const notOffered: HandOnBatchResult['refused'] = [];
    for (const id of ids) {
      try {
        done.push(this.dispatch.offerToPartners(fleet.did, id, partners, by, now));
      } catch (e) {
        notOffered.push({ freightId: id, why: say(whyOf(e, said('refuse.fleetOverflow.couldNotBeOffered'))) });
      }
    }
    if (done.length) this.tell({ what: 'offered', fromFleetDid: fleet.did, fromFleetName: fleet.name, toFleetDids: partners.map((p) => p.fleetDid), ...summaryOf(done) });
    return { done: done.map((f) => f.code), refused: notOffered, to: partners.map((p) => p.fleetName) };
  }

  /**
   * PASS ORDERS ON. A partner that took orders offers them to the fleets it has named itself — if, and only if, the
   * fleet each order was ordered from has said this partner may (the user, 2026-10-06: "only if I allowed that
   * partner"). Each order says how it went; the fleets it is offered to get one message for the batch.
   */
  passOn(partner: { did: string; name: string }, freightIds: string[], by: string, now: number = Date.now(), say: SayWhy = inEnglish): HandOnBatchResult {
    const ids = this.batch(freightIds);
    const named = this.partners.activePartners(partner.did);
    if (named.length === 0) throw refused('INVALID_STATE', said('refuse.fleetOverflow.youHaveNoPartnerFleet2'));
    // 2026-12-07 — the partners that may be offered work now. Whether every fleet an order could go on to is stopped by SeeBuyGet
    // staff is asked per order, after the order's own state (passOnOffer): never for the batch, where it named the wrong reason
    // when the only partner left was the fleet the order came from (the second review of W5).
    const own = this.working(named);
    const done: Freight[] = [];
    const notPassed: HandOnBatchResult['refused'] = [];
    for (const id of ids) {
      try {
        const from = this.dispatch.contractFleetOf(id);
        // Not this fleet's to pass on: said as "no such order", like any order that is somebody else's.
        if (!from || this.dispatch.carrierOfOrderId(id) !== partner.did || from.fleetDid === partner.did) throw refused('NOT_FOUND', said('refuse.fleetOverflow.noSuchOrder'));
        if (!this.partners.mayPassOn(from.fleetDid, partner.did)) throw refused('FORBIDDEN', said('refuse.fleetOverflow.hasNotSaidItsOrders', { fleetName: from.fleetName }));
        done.push(this.dispatch.passOnOffer(partner.did, id, own, by, now, named));
      } catch (e) {
        notPassed.push({ freightId: id, why: say(whyOf(e, said('refuse.fleetOverflow.couldNotBePassedOn'))) });
      }
    }
    const to = new Map(done.flatMap((f) => f.handOn?.onward?.offeredTo ?? []).map((p) => [p.fleetDid, p.fleetName]));
    if (done.length) this.tell({ what: 'offered', fromFleetDid: partner.did, fromFleetName: partner.name, toFleetDids: [...to.keys()], ...summaryOf(done) });
    return { done: done.map((f) => f.code), refused: notPassed, to: [...to.values()] };
  }

  /** The offering fleet's switch: may this partner pass its orders on. Turned off, the partner's open offers to do so lapse. */
  setPassOn(fleet: { did: string; name: string }, partnershipId: string, allowed: boolean): FleetPartnership {
    const p = this.partners.setPassOn(fleet.did, partnershipId, allowed);
    if (!allowed) this.lapse(p);
    return p;
  }

  /** An arrangement ended, by either side. With it goes the leave to pass on: open offers to do so lapse. */
  endPartnership(fleetDid: string, partnershipId: string, by: string): FleetPartnership {
    const p = this.partners.end(fleetDid, partnershipId, by);
    this.lapse(p);
    return p;
  }

  /**
   * The leave to pass on is gone. Orders the partner already passed on stay where they are — somebody is carrying
   * them. Offers still open are taken back, and everybody on them is told: the fleets that were asked, and the partner.
   */
  private lapse(p: FleetPartnership): void {
    if (!p.toFleetDid) return;
    const open = this.dispatch.onwardOffersOf(p.fromFleetDid, p.toFleetDid);
    if (open.length === 0) return;
    const asked = new Set(open.flatMap((f) => this.dispatch.offeredTo(f.freightId).map((x) => x.fleetDid)));
    for (const f of open) this.dispatch.withdrawOffer(p.toFleetDid, f.freightId);
    this.tell({ what: 'withdrawn', fromFleetDid: p.toFleetDid, fromFleetName: p.partnerName, toFleetDids: [...asked], ...summaryOf(open) });
    this.tell({ what: 'lapsed', fromFleetDid: p.toFleetDid, fromFleetName: p.partnerName, partnerName: p.fromFleetName, ...summaryOf(open) });
  }

  withdrawOffer(fleet: { did: string; name: string }, freightId: string): Freight {
    const was = this.dispatch.offeredTo(freightId);
    const f = this.dispatch.withdrawOffer(fleet.did, freightId);
    if (was.length) this.tell({ what: 'withdrawn', fromFleetDid: fleet.did, fromFleetName: fleet.name, toFleetDids: was.map((p) => p.fleetDid), ...summaryOf([f]) });
    return f;
  }

  /** A partner takes an offered order, or leaves it. */
  answer(partner: { did: string; name: string }, freightId: string, take: boolean, by: string, now: number = Date.now()): Freight {
    // 2026-12-09 — and never by a fleet not approved yet: no business before vetting, refused by its name (F5).
    if (take) this.managers?.assertApproved?.(partner.did);
    // 2026-12-07 — taking an order is new work, which a fleet SeeBuyGet staff stopped does not take on (W5). Leaving one is not.
    if (take && this.managers?.isStopped(partner.did)) throw refused('CARRIER_NOT_TRADING', said('refuse.fleetOverflow.partnerStopped'));
    // 2026-12-09 — …nor while its owner has paused it, or a paper its company enforces lapsed: each said by name (F3's rule).
    if (take && this.managers?.workBlockOf?.(partner.did, now)) this.managers.assertMayTakeWork(partner.did, now);
    if (!take) {
      // A partner leaving it is only news once nobody is left: until then the offer still stands with the others.
      const { f, ranOut } = this.leave(partner, freightId, by, now);
      if (ranOut) this.tell({ what: 'ran_out', ...ranOut.to, partnerName: partner.name, ...(ranOut.onward ? { onward: true } : {}), ...summaryOf([f]) });
      return f;
    }
    const was = this.dispatch.handOnOf(freightId);
    const f = this.dispatch.answerOffer(partner.did, freightId, true, by, now, (contractFleetDid, holderDid) => this.partners.mayPassOn(contractFleetDid, holderDid));
    if (was?.onward && was.partner) {
      // An order a partner was passing on. The partner hears what its own partner did; the fleet the order was
      // ordered from hears only when its goods have actually gone a fleet further.
      this.tell({ what: 'taken', fromFleetDid: was.partner.fleetDid, fromFleetName: was.partner.fleetName, partnerName: partner.name, ...summaryOf([f]) });
      this.tell({ what: 'passed_on', fromFleetDid: f.contract!.fleetDid, fromFleetName: f.contract!.fleetName, partnerName: partner.name, viaName: was.partner.fleetName, ...summaryOf([f]) });
      return f;
    }
    this.tell({ what: 'taken', fromFleetDid: f.contract!.fleetDid, fromFleetName: f.contract!.fleetName, partnerName: partner.name, ...summaryOf([f]) });
    return f;
  }

  handBack(partner: { did: string; name: string }, freightId: string, reason: string, now: number = Date.now()): Freight {
    const f = this.dispatch.handBackToPartner(partner.did, freightId, reason, now);
    // It went back to whoever it came from — the partner that passed it on, where there was one — and that is who is told.
    const to = f.handOn?.state === 'partner' && f.handOn.partner ? f.handOn.partner : { fleetDid: f.contract!.fleetDid, fleetName: f.contract!.fleetName };
    this.tell({ what: 'handed_back', fromFleetDid: to.fleetDid, fromFleetName: to.fleetName, partnerName: partner.name, reason: reason.trim().slice(0, 280), ...(f.handOn ? { onward: true } : {}), ...summaryOf([f]) });
    return f;
  }

  /** Release orders to the open board. As with an offer, each says how it went. */
  release(fleet: { did: string; name: string }, freightIds: string[], by: string, now: number = Date.now(), say: SayWhy = inEnglish): HandOnBatchResult {
    const done: string[] = [];
    const refused: HandOnBatchResult['refused'] = [];
    for (const id of this.batch(freightIds)) {
      try {
        done.push(this.dispatch.releaseToBoard(fleet.did, id, by, now).code);
      } catch (e) {
        refused.push({ freightId: id, why: say(whyOf(e, said('refuse.fleetOverflow.couldNotBeReleased'))) });
      }
    }
    return { done, refused, to: [] };
  }

  takeBack(fleet: { did: string; name: string }, freightId: string): Freight {
    return this.dispatch.takeBackFromBoard(fleet.did, freightId);
  }

  private batch(freightIds: string[]): string[] {
    const ids = [...new Set((freightIds ?? []).filter((x) => typeof x === 'string' && x.trim()))];
    if (ids.length === 0) throw refused('FIELD_REQUIRED', said('refuse.fleetOverflow.chooseAtLeastOneOrder'), { field: 'freightIds' });
    if (ids.length > MAX_HAND_ON_BATCH) throw refused('INVALID_INPUT', said('refuse.fleetOverflow.atMostOrdersAtA', { MAX_HAND_ON_BATCH }), { field: 'freightIds' });
    return ids;
  }

  private tell(payload: OrderHandedOn): void {
    void this.events.publish(GlosEvent.Pudo.OrderHandedOn, payload, { source: 'pudo' }).catch(() => undefined);
  }
}

/** An offer that ran out when a partner came off it: whom to tell, and whether it was a partner passing the order on. */
interface RanOut {
  to: { fromFleetDid: string; fromFleetName: string };
  onward: boolean;
}

/** What a batch is, in the three figures a carrier decides on: how many, how heavy, for which day(s). */
function summaryOf(orders: Freight[]): Pick<OrderHandedOn, 'count' | 'weightKg' | 'days' | 'code' | 'freightIds'> {
  const days = [...new Set(orders.map((f) => f.deliverOn ?? ''))].filter(Boolean).sort();
  return { count: orders.length, weightKg: Math.round(orders.reduce((s, f) => s + f.weightKg, 0)), days, ...(orders.length === 1 ? { code: orders[0].code } : {}), freightIds: orders.map((f) => f.freightId) };
}
