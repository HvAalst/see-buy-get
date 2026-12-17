import { Injectable, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { AgentService } from './agent.service';
import { waitingLimitsOf, waitingToldOf, WAITING_LIMITS_DEFAULT, type WaitingLimits, type WaitingTold } from './country-checklist';
import type { ClosedBoxDoneView, DriverClosedBoxesView, HubClosedBoxesView, HubClosedBoxView, ShopClosedBoxesView, ShopClosedBoxHandedView } from './closed-box.types';
import { DriverService } from './driver.service';
import { clockAt, clocksOfCountry } from './fleet-clock';
import { FleetService } from './fleet.service';
import { handOf, type FloorHand } from './hub-floor-shown';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { andList, countryName, day, listOf, noticeOf, said } from './notice-words/say';
import { NotificationService } from './notification.service';
import type { NoticeKey } from './notice-words/catalog';
import { closedBoxOpen, custodianOf, parcelCurrency, ParcelService } from './parcel.service';
import type { Parcel, Tote } from './pudo.types';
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
/**
 * 2026-12-16 — A WEEK AT ITS SHOP WITH NO DRIVER FOR ITS HUB, and staff are told to find one (the "Awaiting disposal" notice). The
 * carriers' practice for an item a parcel shop holds for collection: it is collected on the shop's next scheduled pickup, and one not
 * collected within a weekly cycle is an exception the depot's operations desk chases (an aged-item report). Seven days is one cycle
 * of the least often served shop's weekly round, counted from the day staff closed it, when it began to wait for a driver.
 * 2026-12-17 (round 4, P2) — the default only: each country sets its own on its tick list (waitingLimitsOf, `boxAtShopDays`).
 */
export const BOX_WAITS_LONG_DAYS = WAITING_LIMITS_DEFAULT.boxAtShopDays;

/**
 * 2026-12-16 — TWO DAYS WITH ITS DRIVER AND NOT AT ITS HUB, and staff are told the same way. In courier practice an item collected for
 * a depot is handed in on the same run or the next day's (a trunk hand-over is same- or next-day); one still with the driver after
 * that is a missed hand-in the operations desk chases with the driver. Counted from when the shop handed it over.
 * 2026-12-17 (round 4, P2) — the default only: each country sets its own (waitingLimitsOf, `boxWithDriverDays`).
 */
export const BOX_WITH_DRIVER_LONG_DAYS = WAITING_LIMITS_DEFAULT.boxWithDriverDays;

/** 2026-12-16 — how often the drivers who collect a bag where a box waits are looked for, beside the moments a bag is claimed. */
const TELL_EVERY_MS = 10 * 60_000;

@Injectable()
export class ClosedBoxService implements OnApplicationBootstrap, OnModuleDestroy {
  /** 2026-12-16 — the day (on its shop's clock) each driver was last told of each box: once a box a day, at most. */
  private readonly told = new PersistentMap<string, string>('closed-box-told');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly parcels: ParcelService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly totes: ToteService,
    private readonly fleet: FleetService,
    private readonly drivers: DriverService,
    @Optional() unclaimed?: UnclaimedService,
    // 2026-12-16 — the bells: the driver collecting a bag where a box waits, the hub a box is on its way to.
    @Optional() private readonly events?: EventBus,
    @Optional() private readonly notifications?: NotificationService,
  ) {
    // The console's "Awaiting disposal" shows each box until staff record what was done with it, and where it is.
    unclaimed?.registerBoxRows((now) => this.rows(now));
  }

  /**
   * 2026-12-16 — THE DRIVER IS TOLD WHEN A BOX WAITS WHERE THEY COLLECT A BAG FOR ITS HUB: the moment they claim the bag, the moment staff
   * close a box at a shop where they already have one, and — for a bag that came to them another way (taken on ahead, taken over on
   * the road) — at the next look, every few minutes. At most once a day for each box (on its shop's clock), opening their loads.
   */
  onApplicationBootstrap(): void {
    this.events?.subscribe<{ driverDid?: string; kind?: string; ref?: string }>(GlosEvent.Pudo.LoadClaimed, (e) => {
      if (e.payload.kind === 'tote' && e.payload.driverDid && e.payload.ref) this.tellOfBag(e.payload.driverDid, e.payload.ref);
    });
    this.events?.subscribe<{ parcelId?: string; toHub?: string }>(GlosEvent.Pudo.ParcelWrittenOff, (e) => {
      if (e.payload.toHub && e.payload.parcelId) this.tellDrivers(this.parcels.closedBoxes().filter((p) => p.parcelId === e.payload.parcelId));
    });
    this.timer = setInterval(() => {
      try {
        this.tellDrivers();
      } catch {
        /* told at the next look */
      }
    }, TELL_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** The boxes waiting at shops (all of them, or these), told to each driver who collects a bag there for the box's hub. How many told. */
  tellDrivers(boxes?: Parcel[], now: number = Date.now()): number {
    let told = 0;
    if (!boxes) {
      boxes = this.parcels.closedBoxes();
      // The whole look: who was told of a box no longer waiting is kept no longer.
      const open = new Set(boxes.map((p) => p.parcelId));
      for (const key of [...this.told.keys()]) if (!open.has(key.split('|')[0])) this.told.delete(key);
    }
    for (const p of boxes) {
      const shopDid = this.holder(p, 'shop');
      if (!shopDid) continue;
      for (const driverDid of this.collectingAt(shopDid, p.disposal!.toHub!.mdpId)) if (this.tellOne(p, shopDid, driverDid, now)) told += 1;
    }
    return told;
  }

  /** A bag just claimed: the boxes at its shop for its hub, told to the driver who claimed it. */
  private tellOfBag(driverDid: string, code: string, now: number = Date.now()): void {
    const bag = this.totes.byCodeMaybe(code);
    if (!bag || bag.status !== 'claimed' || bag.claimedBy !== driverDid) return;
    const hub = hubOfBag(bag);
    if (!hub) return;
    for (const p of this.parcels.closedBoxes(hub)) if (this.holder(p, 'shop') === bag.locationId) this.tellOne(p, bag.locationId, driverDid, now);
  }

  /** The drivers who have claimed a bag standing at this shop for this hub, and have not collected it yet. */
  private collectingAt(shopDid: string, mdpId: string): string[] {
    const who = this.totes
      .atLocation(shopDid)
      .filter((t) => t.status === 'claimed' && t.claimedBy && hubOfBag(t) === mdpId)
      .map((t) => t.claimedBy!);
    return [...new Set(who)];
  }

  /** One driver told of one box — unless told of it today already. True when told. */
  private tellOne(p: Parcel, shopDid: string, driverDid: string, now: number): boolean {
    if (!this.notifications) return false;
    const shop = this.agents.find(shopDid);
    const today = clockAt(now, clocksOfCountry(shop ? this.agents.countryOf(shop) : undefined, now)[0] ?? 'UTC').day;
    const key = `${p.parcelId}|${driverDid}`;
    if (this.told.get(key) === today) return false;
    this.told.set(key, today);
    const hub = p.disposal!.toHub!.hubName;
    void this.notifications
      .notify(driverDid, {
        kind: 'closed_box',
        ...noticeOf(said('closedBox.driver.title', { hub }), said('closedBox.driver.body', { shop: shop?.shopName ?? '', parcel: p.parcelId, hub })),
        // "My loads", where the box is listed to collect, with the shop and its hub — and the box itself, brought into sight and marked.
        link: boxLink('/?go=loads', [p.parcelId]),
        tag: `closed-box:${p.parcelId}:${today}`,
        data: { parcelId: p.parcelId },
      })
      .catch(() => undefined);
    return true;
  }

  /**
   * 2026-12-16 — NO SHIFT ENDED BY ITS DRIVER WITH A CLOSED BOX ABOARD: the box must reach its hub, scanned in, before the driver goes
   * home — the courier's end-of-day close-out, where every item handed to them is delivered or handed back in before the route is
   * closed. Refused in words, nothing written; the driver's door asks it first (SbgController.endSession).
   */
  assertNoneAboard(driverDid: string): void {
    const aboard = this.parcels.closedBoxes().filter((p) => this.holder(p, 'driver') === driverDid);
    if (!aboard.length) return;
    const hubs = [...new Set(aboard.map((p) => p.disposal!.toHub!.hubName))];
    throw refused('INVALID_STATE', said('refuse.closedBox.endShiftWithBox', { count: aboard.length, parcels: listOf(aboard.map((p) => p.parcelId)), hub: andList(hubs) }), {
      parcelIds: aboard.map((p) => p.parcelId),
    });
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
    this.tellHubs(boxes, shop.shopName, driverName ?? driver.badgeId);
    return { handed: boxes.map((p) => p.parcelId), hubName: boxes[0].disposal!.toHub!.hubName, ...(driverName ? { driverName } : {}) };
  }

  /**
   * 2026-12-16 — THE HUB IS TOLD A BOX IS ON ITS WAY, as the shop hands it to the driver: which, from which shop, with whom — opening
   * "Drop a bag", where its card lists the boxes coming and scans them in. One notice a hand-over, for each hub it went to.
   */
  private tellHubs(boxes: Parcel[], shopName: string, driver: string): void {
    if (!this.notifications) return;
    for (const mdpId of new Set(boxes.map((p) => p.disposal!.toHub!.mdpId))) {
      const hub = this.mdps.find(mdpId);
      if (!hub?.did) continue;
      const mine = boxes.filter((p) => p.disposal!.toHub!.mdpId === mdpId);
      void this.notifications
        .notify(hub.did, {
          kind: 'closed_box',
          ...noticeOf(said('closedBox.hub.title', { count: mine.length }), said('closedBox.hub.body', { driver, parcels: andList(mine.map((p) => p.parcelId)), shop: shopName })),
          // "Drop a bag", and the boxes this notice is about marked on its closed-box card.
          link: boxLink('/?go=drop', mine.map((p) => p.parcelId)),
          tag: `closed-box:${mdpId}:${mine[0].parcelId}`,
          data: { parcelIds: mine.map((p) => p.parcelId) },
        })
        .catch(() => undefined);
    }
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
        box: { where, hubName: p.disposal!.toHub!.hubName, since: this.since(p), closedAt: p.disposal!.at, after: rule.after, ...(driverName ? { driverName } : {}), ...(this.waitsLong(p, where, now) ? { waitingLong: true } : {}) },
      };
    });
  }

  /**
   * 2026-12-17 (round 5, V3) — WHAT LOWER FIGURES WOULD RAISE AT ONCE, in this country: the closed boxes not told to staff as waiting long
   * under the figures in force that would be under `next` — at their shop (`boxAtShopDays`), with their driver (`boxWithDriverDays`).
   * Read only, by the same rule the list reads (waitsLong). Higher figures raise none.
   */
  limitImpact(country: string, next: Pick<WaitingLimits, 'boxAtShopDays' | 'boxWithDriverDays'>, now: number = Date.now()): { boxAtShopDays: number; boxWithDriverDays: number } {
    const out = { boxAtShopDays: 0, boxWithDriverDays: 0 };
    for (const x of this.crossing(country, next, now)) out[x.figure] += 1;
    return out;
  }

  /**
   * 2026-12-17 (round 6, Z1) — AND WHOM STAFF WOULD CHASE AT ONCE, each counted once: the shops the boxes wait at (`boxAtShopDays`), the
   * drivers they are with (`boxWithDriverDays`). Read only.
   */
  limitTold(country: string, next: Pick<WaitingLimits, 'boxAtShopDays' | 'boxWithDriverDays'>, now: number = Date.now()): { boxAtShopDays: WaitingTold; boxWithDriverDays: WaitingTold } {
    const all = this.crossing(country, next, now);
    return {
      boxAtShopDays: waitingToldOf(all.filter((x) => x.figure === 'boxAtShopDays')),
      boxWithDriverDays: waitingToldOf(all.filter((x) => x.figure === 'boxWithDriverDays')),
    };
  }

  /** Each closed box of this country that `next` would raise at once and the figures in force do not: which figure, and who has it. */
  private crossing(country: string, next: Pick<WaitingLimits, 'boxAtShopDays' | 'boxWithDriverDays'>, now: number): Array<{ figure: 'boxAtShopDays' | 'boxWithDriverDays'; kind: keyof WaitingTold; party: string }> {
    const c = country.trim().toUpperCase();
    const was = waitingLimitsOf(c);
    const would: WaitingLimits = { ...was, ...next };
    const out: Array<{ figure: 'boxAtShopDays' | 'boxWithDriverDays'; kind: keyof WaitingTold; party: string }> = [];
    for (const p of this.parcels.closedBoxes()) {
      if ((this.countryOf(p) ?? '').toUpperCase() !== c) continue;
      const kind = custodianOf(p)?.holderKind;
      const where: 'shop' | 'driver' | 'hub' = kind === 'driver' ? 'driver' : kind === 'hub' ? 'hub' : 'shop';
      if (where === 'hub' || this.waitsLong(p, where, now, was) || !this.waitsLong(p, where, now, would)) continue;
      if (where === 'driver') out.push({ figure: 'boxWithDriverDays', kind: 'drivers', party: this.holder(p, 'driver') ?? p.parcelId });
      else out.push({ figure: 'boxAtShopDays', kind: 'shops', party: this.holder(p, 'shop') ?? p.destAgentDid ?? p.parcelId });
    }
    return out;
  }

  /**
   * 2026-12-16 — still at its shop BOX_WAITS_LONG_DAYS after staff closed it, and no driver collecting a bag there for its hub now: told
   * to staff (staff-notice.sources.ts, "Awaiting disposal"), who find a driver going there. One who has claimed a bag there will take it.
   */
  private waitsLong(p: Parcel, where: 'shop' | 'driver' | 'hub', now: number, limits: WaitingLimits = waitingLimitsOf(this.countryOf(p))): boolean {
    // With its driver: handed over BOX_WITH_DRIVER_LONG_DAYS ago or more, and not scanned in at its hub yet. 2026-12-17 — the days are
    // its shop's country's own (waitingLimitsOf), else the defaults.
    if (where === 'driver') return now - Date.parse(this.since(p)) >= limits.boxWithDriverDays * 86_400_000;
    if (where !== 'shop') return false;
    const shopDid = this.holder(p, 'shop');
    if (!shopDid || now - Date.parse(p.disposal!.at) < limits.boxAtShopDays * 86_400_000) return false;
    return this.collectingAt(shopDid, p.disposal!.toHub!.mdpId).length === 0;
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

/**
 * 2026-12-17 (q4 2) — A BOX NOTICE POINTS AT THE BOX: the screen's link, and `box=` naming the boxes it is about (comma-separated), which
 * the app brings into sight and marks "This one" (shared/launch.ts `box`, shared/soughtBox.tsx) — the common practice of a deep link to
 * a record: the list it is on, opened at the record. At most BOX_LINK_MOST, the first ones: more than that is the whole card anyway.
 */
export const BOX_LINK_MOST = 20;
export function boxLink(screen: string, parcelIds: readonly string[]): string {
  const ids = parcelIds.filter(Boolean).slice(0, BOX_LINK_MOST);
  return ids.length ? `${screen}&box=${ids.map((id) => encodeURIComponent(id)).join(',')}` : screen;
}

/** The hub a bag goes to, as the driver's list reads it (forDriver): the hub it is addressed through, else its next stop. */
function hubOfBag(t: Pick<Tote, 'toHubId' | 'destinationNodeId'>): string | undefined {
  return t.toHubId ?? t.destinationNodeId;
}
