import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { FleetManagerService } from './fleet-manager.service';
import { DriverService } from './driver.service';
import { FleetMoveService } from './fleet-move.service';
import { NotificationService } from './notification.service';
import { noticeOf, said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import type { FleetWorkBlock } from './fleet.types';

/** How often every fleet is looked at again: a paper lapses by the clock, not by anybody's act. */
const SWEEP_MS = 10 * 60 * 1000;

/**
 * What ends something a driver had in hand: a load delivered or handed back, a bag dropped at a hub or a shop, a parcel delivered,
 * a vehicle's loads handed over, a run's booking delivered, a claim that lapsed.
 */
const DONE_EVENTS = [
  GlosEvent.Pudo.FreightDelivered,
  GlosEvent.Pudo.FreightHandedBack,
  GlosEvent.Pudo.BagArrivedAtMdp,
  GlosEvent.Pudo.BagDelivered,
  GlosEvent.Pudo.ParcelDelivered,
  GlosEvent.Pudo.ParcelAtDoor,
  GlosEvent.Pudo.VehicleLoadsHandedOver,
  GlosEvent.Pudo.DepartureDelivered,
  GlosEvent.Pudo.ClaimLapsed,
];

/** The reasons besides a staff stop, which has its own notices (NotificationDispatcher.tellFleetStop). */
type StandingBlock = Exclude<FleetWorkBlock, 'stopped'>;

const STARTS: Record<StandingBlock, { title: NoticeKey; body: NoticeKey }> = {
  closed: { title: 'dispatch.fleetBlock.closed.title', body: 'dispatch.fleetBlock.closed.body' },
  notApproved: { title: 'dispatch.fleetBlock.notApproved.title', body: 'dispatch.fleetBlock.notApproved.body' },
  paused: { title: 'dispatch.fleetBlock.paused.title', body: 'dispatch.fleetBlock.paused.body' },
  lapsed: { title: 'dispatch.fleetBlock.lapsed.title', body: 'dispatch.fleetBlock.lapsed.body' },
};

/**
 * 2026-12-09 — A DRIVER IS TOLD WHEN THEIR FLEET STOPS TAKING NEW WORK, AND WHEN IT WORKS AGAIN (the owner: "settle them the same
 * way", by common practice): its account closed, paused by its owner, a paper its company enforces run out, or not approved — each
 * a bell on the driver's phone when it starts, by the fleet's name and what is still theirs to do, and one when it ends, as for a
 * stop by SeeBuyGet staff. Never a member of staff's name, and never the fleet's own words.
 *
 * WHAT WAS TOLD IS KEPT, per fleet, so a reason is told once when it starts and once when it ends — whichever of the acts or the clock
 * brought it about. An owner's mute or wake, a closed account and an approval are acted on at once (their events); a paper running
 * out is a matter of the clock, so every fleet is looked at again every few minutes. A block that ends while staff have the fleet
 * stopped is not said to end: the stop's lift says so.
 *
 * A CLOSED FLEET RELEASES ITS DRIVERS (common practice: when the company account closes, the affiliation ends): those with nothing of
 * its in their hands at once, the others as soon as their work is done — asked again on every delivery, hand-over or lapsed claim,
 * and on every look (FleetMoveService.releaseFromClosed).
 * Each released driver is told by their own notice; one still finishing is told the fleet closed.
 */
@Injectable()
export class FleetBlockWatch implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(FleetBlockWatch.name);
  private readonly told = new PersistentMap<string, string>('fleet-blocks-told');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly managers: FleetManagerService,
    private readonly drivers: DriverService,
    private readonly events: EventBus,
    // Optional so the specs that build the fleet services by hand keep compiling: without it nobody is told, and nothing else changes.
    @Optional() private readonly notifications?: NotificationService,
    // Optional for the same reason: without it a closed fleet's drivers stay on its roster, told that it closed.
    @Optional() private readonly moves?: FleetMoveService,
  ) {
    this.events.subscribe<{ did: string }>(GlosEvent.Pudo.FleetClosed, (e) => void this.check(e.payload.did));
    this.events.subscribe<{ did: string }>(GlosEvent.Pudo.FleetManagerActivated, (e) => void this.check(e.payload.did));
    // A person's mute covers every role they own: every fleet is looked at, which is cheap, rather than asking whose it is.
    this.events.subscribe(GlosEvent.Pudo.AccountRestChanged, () => void this.sweep());
    // A closed fleet's driver is released as soon as the last thing they had of its is done: on each delivery, hand-over or lapse,
    // not only on the clock's look.
    for (const done of DONE_EVENTS) this.events.subscribe(done, () => void this.releaseClosed());
  }

  /** Every closed fleet: the drivers with nothing of its left in their hands are released. Returns how many were. */
  releaseClosed(now: number = Date.now()): number {
    if (!this.moves) return 0;
    let released = 0;
    for (const m of this.managers.list()) {
      if (m.status !== 'SUSPENDED') continue;
      try {
        released += this.moves.releaseFromClosed(m.did, now).released.length;
      } catch (err) {
        this.logger.warn(`closed fleet ${m.did}: ${(err as Error).message}`);
      }
    }
    return released;
  }

  onApplicationBootstrap(): void {
    this.sweep();
    this.timer = setInterval(() => this.sweep(), SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Every fleet, looked at again. Returns how many drivers were told. */
  sweep(now: number = Date.now()): number {
    let told = 0;
    for (const m of this.managers.list()) {
      try {
        told += this.check(m.did, now);
      } catch (err) {
        this.logger.warn(`fleet ${m.did}: ${(err as Error).message}`);
      }
    }
    return told;
  }

  /**
   * One fleet: a closed one releases the drivers it may; then, if its reason changed since it was last told, each driver still on
   * its roster is told. Returns how many drivers were told.
   */
  check(did: string, now: number = Date.now()): number {
    let company: string;
    let stopped: boolean;
    let closed: boolean;
    try {
      const m = this.managers.get(did);
      company = m.companyName;
      stopped = Boolean(m.stoppedByStaff);
      closed = m.status === 'SUSPENDED';
    } catch {
      return 0;
    }
    if (closed) this.moves?.releaseFromClosed(did, now);
    const block = this.managers.workBlockOf(did, now, false) as StandingBlock | undefined;
    const was = this.told.get(did);
    const is = block ?? '';
    if (is === was) return 0;
    this.told.set(did, is);
    // Looked at for the first time and working: there is nothing to say. (A fleet never approved has no drivers to tell: a driver is
    // registered only to a fleet that works.)
    if (was === undefined && !block) return 0;
    // Ended while staff have it stopped: the stop's lift is what tells them it may work again.
    if (!block && stopped) return 0;
    const words = block
      ? noticeOf(said(STARTS[block].title, { company }), said(STARTS[block].body, { company }))
      : noticeOf(said('dispatch.fleetWorksAgain.driverTitle', { company }), said('dispatch.fleetBlock.ended.body'));
    const data = { fleetDid: did, stopped: Boolean(block), ...(block ? { blocked: block } : {}) };
    // 2027-01-01 — fifty at a time, as a fleet's stop: a whole fleet told one by one keeps everybody else waiting.
    const theirs = this.drivers.list({ managerDid: did }).filter((d) => d.status === 'ACTIVE');
    void this.notifications?.notifyMany(theirs.map((d) => ({ ownerDid: d.did, payload: { kind: 'fleet_stop', ...words, link: '/?go=home', tag: `fleet-block:${did}`, data } })));
    return theirs.length;
  }
}
