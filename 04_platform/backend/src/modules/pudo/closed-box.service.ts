import { Injectable, Optional } from '@nestjs/common';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { AgentService } from './agent.service';
import type { ClosedBoxDoneView, DriverClosedBoxesView, HubClosedBoxesView, HubClosedBoxView, ShopClosedBoxesView, ShopClosedBoxHandedView } from './closed-box.types';
import { DriverService } from './driver.service';
import { FleetService } from './fleet.service';
import { handOf, type FloorHand } from './hub-floor-shown';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { countryName, day, said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { closedBoxOpen, custodianOf, parcelCurrency, ParcelService } from './parcel.service';
import type { Parcel } from './pudo.types';
import { ToteService } from './tote.service';
import { UnclaimedService, type DisposalRow } from './unclaimed.service';

/**
 * 2026-12-16 — THE CLOSED BOX GOES TO THE HUB (E8: "once known, the shop hands a closed box to the next driver for the hub, scanned
 * as any hand-over, so custody stays unbroken").
 *
 * Where a country's confirmed rule for goods nobody collects says the shop hands the box on (`shopDoes: 'to_hub'`), staff closing it
 * name the hub serving the shop's area (UnclaimedService.writeOff). From there the box moves by the hand-over scans every parcel
 * moves by — the common carrier practice for returns and unclaimed items at a parcel shop: the shop scans it out to the courier who
 * calls for the depot (the driver's pass, from their phone), the courier carries it, and the depot scans it in. Each scan writes the
 * custody chain and the parcel's trail (ParcelService.moveClosedBox), so there is never a moment nobody answers for it.
 *
 * - THE NEXT DRIVER FOR THE HUB: a driver of ours on shift who has claimed or carries a bag to that hub. Anybody else is refused, in
 *   words, before anything is written — a box handed to a driver going elsewhere would be carried round the country.
 * - AT THE HUB it is kept for disposal: listed apart from the floor's parcels (it is sorted nowhere), until staff record what was done
 *   with it under the rule as it stood when it was closed (`after`), with who and when. Its days after notice were counted before it
 *   could be closed at all (UnclaimedService.closableFrom); they are asked again here, as every path that does the act asks them.
 * - NOTHING HERE SELLS, GIVES AWAY OR DESTROYS ANYTHING. The goods stay their owner's; this only moves custody, and records the end.
 */
@Injectable()
export class ClosedBoxService {
  constructor(
    private readonly parcels: ParcelService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly totes: ToteService,
    private readonly fleet: FleetService,
    private readonly drivers: DriverService,
    @Optional() unclaimed?: UnclaimedService,
  ) {
    // The console's "Awaiting disposal" shows each box until staff record what was done with it, and where it is.
    unclaimed?.registerBoxRows((now) => this.rows(now));
  }

  /** The closed boxes at this shop, waiting for the next driver going to their hub. */
  atShop(agentDid: string): ShopClosedBoxesView {
    this.agents.get(agentDid); // 404 for an unknown shop
    return {
      items: this.parcels
        .closedBoxes()
        .filter((p) => this.holder(p, 'shop') === agentDid)
        .map((p) => ({ parcelId: p.parcelId, hubName: p.disposal!.toHub!.hubName, closedAt: p.disposal!.at, ...(p.size ? { size: p.size } : {}) })),
    };
  }

  /**
   * THE SHOP SCANS THE BOXES OUT TO THE DRIVER, by the pass on the driver's phone (read by the door: FleetService.badgeShown). Every
   * box is checked first — at this shop, and going to a hub this driver is taking a bag to — and nothing is written unless all are.
   */
  handToDriver(agentDid: string, driverBadgeId: string, parcelIds: string[], now: number = Date.now()): ShopClosedBoxHandedView {
    const shop = this.agents.get(agentDid);
    const ids = [...new Set((parcelIds ?? []).map((id) => String(id ?? '').trim()).filter(Boolean))];
    if (!ids.length) throw refused('VALIDATION_FAILED', said('refuse.closedBox.noneScanned'));
    const driver = this.fleet.resolveBadge(driverBadgeId);
    if (!driver) throw refused('INVALID_INPUT', said('refuse.closedBox.notOurDriver'));
    // A driver whose fleet staff stopped takes nothing new on (W5), as at every counter.
    this.fleet.assertTakesNew?.(driver.driverDid, 'counter', now);
    const boxes = ids.map((id) => this.box(id));
    for (const p of boxes) {
      if (this.holder(p, 'shop') !== agentDid) throw refused('INVALID_STATE', said('refuse.closedBox.notAtThisShop', { parcel: p.parcelId }));
      if (!this.goesTo(driver.driverDid, p.disposal!.toHub!.mdpId)) throw refused('INVALID_STATE', said('refuse.closedBox.driverNotForHub', { hub: p.disposal!.toHub!.hubName }));
    }
    // A new rider carries no more than their company's cap, boxes included (the loose hand-over asks the same).
    this.parcels.assertRiderWithinCap(driver.driverDid, boxes.length);
    const driverName = this.drivers.find(driver.driverDid)?.displayName;
    for (const p of boxes) {
      const note = said('scanNote.closedBoxToDriver', { shop: shop.shopName, driver: driverName ?? driver.badgeId, hub: p.disposal!.toHub!.hubName });
      this.parcels.moveClosedBox(p.parcelId, { kind: 'driver', id: driver.driverDid }, driver.badgeId, note, now);
    }
    return { handed: boxes.map((p) => p.parcelId), hubName: boxes[0].disposal!.toHub!.hubName, ...(driverName ? { driverName } : {}) };
  }

  /** The driver's own: boxes to collect at a shop where they take a bag to the box's hub, and the boxes with them. */
  forDriver(driverDid: string): DriverClosedBoxesView {
    const open = this.parcels.closedBoxes();
    const withMe = open.filter((p) => this.holder(p, 'driver') === driverDid).map((p) => ({ parcelId: p.parcelId, hubName: p.disposal!.toHub!.hubName, since: this.since(p) }));
    // The shops where this driver collects a bag for a hub, and that hub: a claimed bag still standing at its shop.
    const pickups = this.totes
      .heldBy(driverDid)
      .filter((t) => t.status === 'claimed' && t.claimedBy === driverDid)
      .map((t) => ({ shop: t.locationId, hub: t.toHubId ?? t.destinationNodeId }));
    const toCollect = open
      .filter((p) => pickups.some((k) => k.hub === p.disposal!.toHub!.mdpId && this.holder(p, 'shop') === k.shop))
      .map((p) => {
        const shopDid = this.holder(p, 'shop')!;
        const shopName = this.agents.find(shopDid)?.shopName;
        return { parcelId: p.parcelId, hubName: p.disposal!.toHub!.hubName, ...(shopName ? { shopName } : {}), since: this.since(p) };
      });
    return { toCollect, withMe };
  }

  /** The hub's: boxes on their way here with a driver, and those kept here for disposal. */
  atHub(mdpId: string): HubClosedBoxesView {
    this.mdps.require(mdpId);
    const view = (p: Parcel): HubClosedBoxView => {
      const leg = custodianOf(p);
      const shopName = p.destAgentDid ? this.agents.find(p.destAgentDid)?.shopName : undefined;
      const driverName = leg?.holderKind === 'driver' ? this.drivers.find(leg.holderId)?.displayName : undefined;
      const readyFrom = new Date(this.closableFrom(p, p.disposal!.rule!.keptDays)).toISOString();
      return { parcelId: p.parcelId, ...(shopName ? { shopName } : {}), ...(driverName ? { driverName } : {}), since: this.since(p), closedAt: p.disposal!.at, readyFrom };
    };
    const boxes = this.parcels.closedBoxes(mdpId);
    return {
      coming: boxes.filter((p) => custodianOf(p)?.holderKind === 'driver').map(view),
      kept: boxes.filter((p) => custodianOf(p)?.holderKind === 'hub').map(view),
    };
  }

  /** THE HUB SCANS THE BOX IN from the driver who brought it, and keeps it for disposal. Only a box for this hub, with a driver. */
  takeIn(mdpId: string, code: string, by: FloorHand, now: number = Date.now()): HubClosedBoxesView {
    const hub = this.mdps.working(mdpId);
    const p = this.box(String(code ?? '').trim().toUpperCase());
    if (p.disposal!.toHub!.mdpId !== mdpId) throw refused('WRONG_PUDO', said('refuse.closedBox.notForThisHub', { parcel: p.parcelId, hub: p.disposal!.toHub!.hubName }));
    const kind = custodianOf(p)?.holderKind;
    if (kind === 'hub') throw refused('INVALID_STATE', said('refuse.closedBox.atHubAlready', { parcel: p.parcelId }));
    if (kind !== 'driver') throw refused('INVALID_STATE', said('refuse.closedBox.notWithADriver', { parcel: p.parcelId }));
    this.parcels.moveClosedBox(p.parcelId, { kind: 'hub', id: hub.name }, handOf(by, hub.name).name || hub.name, said('scanNote.closedBoxAtHub', { hub: hub.name }), now);
    return this.atHub(mdpId);
  }

  /**
   * STAFF RECORD WHAT WAS DONE WITH IT, under the rule as it stood when it was closed (`after`), with who and when — only once the
   * hub has it, and only once its days after notice are over. Custody ends there: nobody of the network holds it any more.
   */
  dispose(parcelId: string, by: string, note?: string, now: number = Date.now()): ClosedBoxDoneView {
    const p = this.parcels.get(parcelId);
    if (p.status === 'Voided' && p.disposal?.toHub && p.disposal.done) throw refused('INVALID_STATE', said('refuse.closedBox.doneAlready', { parcel: parcelId }));
    if (!closedBoxOpen(p)) throw refused('INVALID_STATE', said('refuse.closedBox.notGoingToAHub', { parcel: parcelId }));
    const toHub = p.disposal!.toHub!;
    if (custodianOf(p)?.holderKind !== 'hub') throw refused('INVALID_STATE', said('refuse.closedBox.notAtHubYet', { parcel: parcelId, hub: toHub.hubName }));
    const rule = p.disposal!.rule!;
    const country = this.countryOf(p);
    const from = this.closableFrom(p, rule.keptDays);
    if (now < from) {
      const ymd = new Date(from).toISOString().slice(0, 10);
      throw refused('INVALID_STATE', said('refuse.checklist.keptDaysNotOver', { country: countryName(catalogueEntry(country)?.name ?? country ?? '', country ?? ''), days: rule.keptDays, day: day(ymd, ymd) }), { closableFrom: new Date(from).toISOString() });
    }
    const at = new Date(now).toISOString();
    const words = note?.trim() || undefined;
    p.disposal!.done = { at, by, after: rule.after, ...(words ? { note: words } : {}) };
    const after = said(`dispatch2.shopClosedByStaff.after.${rule.after}` as NoticeKey);
    this.parcels.endClosedBox(parcelId, by, said('scanNote.closedBoxDone', { country: countryName(catalogueEntry(country)?.name ?? country ?? '', country ?? ''), after }), now);
    return { parcelId, after: rule.after, at, by };
  }

  /** The console's rows: every box not yet dealt with, where it is, and what the rule says is done with it then. */
  private rows(now: number): DisposalRow[] {
    return this.parcels.closedBoxes().map((p) => {
      const leg = custodianOf(p);
      const where: 'shop' | 'driver' | 'hub' = leg?.holderKind === 'driver' ? 'driver' : leg?.holderKind === 'hub' ? 'hub' : 'shop';
      const shop = p.destAgentDid ? this.agents.find(p.destAgentDid) : undefined;
      const since = (p.relinquishedAt ?? p.noAnswerAt ?? p.disposal!.at)!;
      const driverName = where === 'driver' && leg ? this.drivers.find(leg.holderId)?.displayName : undefined;
      const country = this.countryOf(p);
      const rule = p.disposal!.rule!;
      return {
        parcelId: p.parcelId,
        ...(p.destAgentDid ? { agentDid: p.destAgentDid } : {}),
        ...(shop?.shopName ? { shopName: shop.shopName } : {}),
        relinquishedAt: since,
        why: p.relinquishedAt ? ('given_up' as const) : ('no_answer' as const),
        heldDays: Math.max(0, Math.floor((now - new Date(p.unclaimedAt ?? since).getTime()) / 86_400_000)),
        declaredValue: p.declaredValue,
        // The shop was paid for its days when staff closed it: nothing more is owed to it.
        owedToShop: 0,
        currency: this.parcels.holdingOwed(p, now).currency,
        valueCurrency: parcelCurrency(p),
        ...(country ? { country } : {}),
        rule: { keptDays: rule.keptDays, notice: rule.notice, after: rule.after, shopDoes: rule.shopDoes } as DisposalRow['rule'],
        closableFrom: new Date(this.closableFrom(p, rule.keptDays)).toISOString(),
        box: { where, hubName: p.disposal!.toHub!.hubName, since: this.since(p), closedAt: p.disposal!.at, after: rule.after, ...(driverName ? { driverName } : {}) },
      };
    });
  }

  /** A box staff closed that goes to a hub and is not dealt with yet — or a refusal saying it is not one. */
  private box(parcelId: string): Parcel {
    let p: Parcel | undefined;
    try {
      p = this.parcels.get(parcelId);
    } catch {
      p = undefined;
    }
    if (!p || !closedBoxOpen(p)) throw refused('NOT_FOUND', said('refuse.closedBox.notGoingToAHub', { parcel: parcelId }));
    return p;
  }

  /** Who holds it now, where that is a party of this kind: its custody chain, recorded at every hand-over. */
  private holder(p: Parcel, kind: 'shop' | 'driver'): string | undefined {
    const leg = custodianOf(p);
    return leg?.holderKind === kind ? leg.holderId : undefined;
  }

  /** Whether this driver goes to that hub now: a bag to it claimed by them, or on their vehicle. */
  private goesTo(driverDid: string, mdpId: string): boolean {
    return this.totes
      .heldBy(driverDid)
      .some((t) => ((t.status === 'claimed' && t.claimedBy === driverDid) || (t.status === 'in_transit' && t.carriedBy === driverDid)) && (t.toHubId === mdpId || t.destinationNodeId === mdpId));
  }

  /** When it came to where it is: its open custody leg's start. */
  private since(p: Parcel): string {
    return custodianOf(p)?.from ?? p.disposal!.at;
  }

  private countryOf(p: Parcel): string | undefined {
    const shop = p.destAgentDid ? this.agents.find(p.destAgentDid) : undefined;
    return shop ? this.agents.countryOf(shop) : undefined;
  }

  /** Its days after notice over: from the final notice, when its free time ran out (as UnclaimedService counts them). */
  private closableFrom(p: Parcel, keptDays: number): number {
    const notice = Date.parse(p.unclaimedAt ?? p.relinquishedAt ?? p.noAnswerAt ?? '');
    return (Number.isFinite(notice) ? notice : 0) + keptDays * 86_400_000;
  }
}
