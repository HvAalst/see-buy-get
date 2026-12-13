import { Injectable } from '@nestjs/common';
import { AgentService } from './agent.service';
import { MdpService } from './mdp.service';
import { ParcelService } from './parcel.service';
import { nextStopOf } from './route-plan.service';
import { RoutingService } from './routing.service';
import { ToteService } from './tote.service';
import { Parcel } from './pudo.types';

/** One bag's worth of work: the parcels sharing a next hop, and the open bag for it if there is one. */
export interface BagGroup {
  key: string; // the next stop's id — an MDP id, or the shop a direct route runs to (2026-11-06); a zone only with no shop named
  label: string;
  via: 'direct' | 'hub';
  parcelIds: string[];
  openBagCode?: string;
}

/**
 * BagPlanService — what a shop should be bagging right now.
 *
 * Its own service rather than a method on MdpService because RoutingService already depends on
 * MdpService: asking the hub service to consult routing would close a cycle. Nothing depends on this
 * one, so it can read from all three freely.
 */
@Injectable()
export class BagPlanService {
  constructor(
    private readonly agents: AgentService,
    private readonly parcels: ParcelService,
    private readonly totes: ToteService,
    private readonly routing: RoutingService,
    private readonly mdps: MdpService,
  ) {
    // 2026-11-05 — the shop's bag is filled and checked against the same next hop it is planned by: a bag for a hub was
    // compared with each parcel's zone, so it took none of the parcels the plan had put in its group. Registered rather
    // than asked for, for the cycle above.
    mdps.registerNextHop((parcel) => this.nextHopFor(parcel).key);
    // 2026-11-05 — PRE-DROP-OFF: a parcel taken in is told the bag already filling for its next stop, else a shelf slot.
    parcels.registerShopBag((agentDid, parcel) => this.openBagFor(agentDid, parcel));
    // 2026-12-13 — the bag at the shop a parcel is in, still at the shop: a loose hand-over never takes it out of its bag.
    parcels.registerBagHolding(
      (agentDid, parcelId) =>
        this.totes.atLocation(agentDid).find((t) => (t.status === 'filling' || t.status === 'available' || t.status === 'claimed') && t.parcels.includes(parcelId))?.code,
    );
  }

  /** The bag already filling at this shop for where this parcel goes next, if there is one. */
  private openBagFor(agentDid: string, parcel: Parcel): { code: string; label: string } | undefined {
    const hop = this.nextHopFor(parcel);
    const bag = this.totes.atLocation(agentDid).find((t) => t.status === 'filling' && t.destinationNodeId === hop.key);
    return bag ? { code: bag.code, label: bag.destinationLabel ?? hop.label } : undefined;
  }

  /** Where a parcel goes next from its shop, by name: a hub, or the place it is collected. */
  nextStop(parcel: Parcel): string {
    return this.nextHopFor(parcel).label;
  }

  /** The key a shop's bag for this parcel's next stop is addressed by, and its name (2026-11-05, taken on ahead). */
  hopOf(parcel: Parcel): { key: string; label: string } {
    const h = this.nextHopFor(parcel);
    return { key: h.key, label: h.label };
  }

  /**
   * Group the shop's waiting parcels by their NEXT HOP — not their final destination, which is the
   * distinction the network actually runs on.
   *
   * Several parcels for Addis Ababa leave a Hawassa shop as ONE bag straight for Addis, bypassing the
   * local hub entirely, while another bag goes to that hub and a third to Arba Minch. Routing decides
   * which; a shopkeeper should never have to work out whether a given parcel goes direct. So each group
   * is one bag's worth of work, and several bags are open at once by design.
   */
  forShop(agentDid: string): {
    groups: BagGroup[];
    bags: Array<{ code: string; destinationNodeId?: string; destinationLabel?: string; parcelIds: string[]; parcels: number; fillPct: number; status: string; waitsFor?: string; typingClosed?: boolean }>;
    staging: { capacity: number; used: number; free: number; closed: { waiting: number; corner: number } };
  } {
    this.agents.get(agentDid); // 404 for an unknown shop
    // 2026-12-04 — a closed bag a driver has taken on stands here too until they load it (the review of 12-04): its tag is
    // shown from this list until then.
    const open = this.totes.atLocation(agentDid).filter((t) => t.status === 'filling' || t.status === 'available' || t.status === 'claimed');
    const byKey = new Map<string, BagGroup>();

    for (const parcel of this.parcels.list({ status: 'At_PUDO', agentDid })) {
      if (parcel.originAgentDid !== agentDid) continue;
      if (parcel.held) continue; // round 35 — set apart under the tamper protocol: bagged once operations releases it
      const hop = this.nextHopFor(parcel);
      const group = byKey.get(hop.key) ?? { ...hop, parcelIds: [] };
      group.parcelIds.push(parcel.parcelId);
      byKey.set(hop.key, group);
    }

    // What the floor can take. Once bags are limited, "here is everything" stops being a plan: with room for
    // two bags and four destinations, the shop needs to know WHICH two to pack — which is what busiest-first
    // has always answered, now with the number that makes the ordering matter.
    // 2026-11-06 — the room as the shop declared it: the bags it works on at once, and the corner closed bags wait in for a
    // driver; a closed bag the corner has no room for takes a place (MdpService.bagRoomOf).
    const room = this.mdps.bagRoomOf(agentDid);

    return {
      // Busiest first: the bag with the most parcels in it is the one worth packing next.
      groups: [...byKey.values()]
        .sort((a, b) => b.parcelIds.length - a.parcelIds.length || a.label.localeCompare(b.label))
        // Only a FILLING bag is "the bag for this group": a sealed one is waiting for its driver, and
        // pointing the shop back into it would trap them there — the next parcel needs a new bag.
        .map((g) => ({ ...g, openBagCode: open.find((t) => t.destinationNodeId === g.key && t.status === 'filling')?.code })),
      staging: { capacity: room.places, used: room.open + room.onFloor, free: room.free, closed: { waiting: room.closed, corner: room.corner } },
      // parcelIds, not just a count: a shop fills a bag across a working day, so re-opening one has to show
      // what is already inside it — otherwise the screen says "0 in the bag" over a bag holding three.
      // 2026-11-02 — a closed bag held at the counter for room at its hub says which hub: it goes on by itself.
      // 2026-12-04 — where each goes, so a closed one opens on its tag; and whether five wrong check codes closed typing it.
      bags: open.map((t) => ({
        code: t.code,
        ...(t.destinationNodeId ? { destinationNodeId: t.destinationNodeId } : {}),
        destinationLabel: t.destinationLabel,
        parcelIds: [...t.parcels],
        parcels: t.parcels.length,
        fillPct: this.totes.fillPct(t),
        status: t.status,
        ...(t.waitsForRoom ? { waitsFor: t.waitsForRoom.hubName } : {}),
        ...(t.status !== 'filling' && this.totes.typingClosed(t) ? { typingClosed: true } : {}),
      })),
    };
  }

  /**
   * Where this parcel goes NEXT from here. 2026-11-06 — BY ITS PLAN, where it has one kept stop by stop (movement
   * unification): its next stop itself — a hub, or the shop it is collected at. A direct route's bag was addressed to the
   * AREA, and only a hub takes a bag for an area: a shop receives a bag addressed to that shop (MdpService.deliverBag), so
   * where no hub served the area, nobody could receive it. Without a plan, as it would be planned now: a route through a
   * hub stops at the hub, a direct route runs to its shop. Routing is only asked when it can answer — a parcel with no
   * nominated destination PUDO has no plannable journey yet, and its zone is the honest next hop.
   */
  private nextHopFor(parcel: Parcel): { key: string; label: string; via: 'direct' | 'hub' } {
    const next = nextStopOf(parcel);
    if (next && next.type !== 'dock') return { key: next.id, label: next.label, via: next.type === 'mdp' ? 'hub' : 'direct' };
    // 2026-11-23 — on a road route, not yet planned (step 3c): its bag goes straight to the route's central hub.
    if (parcel.roadRoute) return { key: parcel.roadRoute.hubMdpId, label: parcel.roadRoute.hubName, via: 'hub' };
    if (parcel.destAgentDid) {
      try {
        const plan = this.routing.planJourney({ originAgentDid: parcel.originAgentDid, destAgentDid: parcel.destAgentDid, weightKg: parcel.weightKg });
        const hub = plan.hops.find((h) => h.type === 'mdp');
        if (hub) return { key: hub.id, label: hub.label, via: 'hub' };
        const shop = plan.hops[plan.hops.length - 1];
        if (plan.hops.length > 1) return { key: shop.id, label: shop.label, via: 'direct' };
      } catch {
        // No plannable route (no corridor, no hub) — the zone is still a true answer, so fall through.
      }
    }
    return { key: parcel.destZone, label: parcel.destZone, via: 'direct' };
  }
}
