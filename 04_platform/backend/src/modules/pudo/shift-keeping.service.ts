import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { DepartureService } from './departure.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { FleetService } from './fleet.service';
import type { Assignment } from './fleet.types';
import { LeftAboardService } from './left-aboard.service';
import { ParcelService } from './parcel.service';
import { CLAIM_WINDOW_DAYS } from './retention';

/**
 * 2026-12-18 — HOW LONG SEEBUYGET KEEPS A SHIFT: twelve months after it ended (the owner: "1 to 4 it is"). One figure, named, so the
 * lawyer's answer to L98 changes it in one place. The duty to keep working-time records is the employer's — the fleet, or an
 * independent driver themself — and each downloads the shifts (shift-export.ts); SeeBuyGet keeps its own copy no longer than a year,
 * the ordinary claim window on a carriage (retention.ts CLAIM_WINDOW_DAYS), unless something about the shift is still open.
 */
export const SHIFT_KEPT_MONTHS = 12;

/** How often the sweep looks, and from which hour (UTC) of a day it deletes: once a night, as the night's other looks do. */
const LOOK_MS = 60 * 60 * 1000;
const SWEEP_FROM_HOUR_UTC = 1;
const DAY_MS = 86_400_000;

/** When a shift ended at `endedAt` is deleted: SHIFT_KEPT_MONTHS calendar months after, on the UTC clock. */
export function shiftKeptUntil(endedAt: string): number {
  const e = new Date(endedAt);
  return Date.UTC(e.getUTCFullYear(), e.getUTCMonth() + SHIFT_KEPT_MONTHS, e.getUTCDate(), e.getUTCHours(), e.getUTCMinutes(), e.getUTCSeconds(), e.getUTCMilliseconds());
}

/** A time a driver's work is still in question over: a shift that overlaps it is kept. */
type OpenSpan = { from: number; to: number };

/**
 * 2026-12-18 — A SHIFT'S DETAILS DELETED 12 MONTHS AFTER IT ENDED, UNLESS SOMETHING ABOUT IT IS STILL OPEN (the practice of a legal
 * hold: a record that bears on an open claim is kept until it is closed, then deleted on the next pass).
 *
 * Kept past its twelve months, a shift:
 *  - on which bags were kept aboard that are aboard still (LeftAboardService.stillAboardOn);
 *  - that overlaps the time its driver held a parcel whose problem report (a damage report, a dispute) is not decided, or a parcel
 *    declared lost and not found, for the claim window after it was declared (retention.ts: a loss is never "closed");
 *  - that overlaps a load its driver carried whose claim is open, or a run they drove whose booking's claim is unanswered (for the
 *    claim window after it was raised: the carrier answers it, or nobody);
 *  - the driver's last one, while anything is still in their hands (the console's line for a day ended with cargo aboard reads it).
 *
 * What is deleted is the shift's own details (FleetService.forgetShift: the shift, its breaks, its last position, how it ended, its
 * pass's codes), its line in the count of shifts ended with bags aboard and each such bag's record once the bag has moved on
 * (LeftAboardService.forgetShift). NEVER money: earnings, payouts and the books keep their own rules, and read no shift.
 *
 * Every reader of a shift reads recent ones only (the rest after a working day, a pass of an earlier shift within a week, today's
 * hours, the shifts running now), or a period a fleet picks (its use of vehicles, its download), so an old shift gone breaks none.
 * On start, and once a night from SWEEP_FROM_HOUR_UTC.
 */
@Injectable()
export class ShiftKeepingService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(ShiftKeepingService.name);
  private timer?: ReturnType<typeof setInterval>;
  /** The UTC day the night's sweep last ran. */
  private sweptOn?: string;

  constructor(
    private readonly fleet: FleetService,
    private readonly drivers: DriverService,
    @Optional() private readonly parcels?: ParcelService,
    @Optional() private readonly dispatch?: DispatchService,
    @Optional() private readonly leftAboard?: LeftAboardService,
    @Optional() private readonly departures?: DepartureService,
  ) {}

  onApplicationBootstrap(): void {
    this.sweepQuietly(Date.now());
    this.timer = setInterval(() => this.nightly(), LOOK_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** The night's sweep: from SWEEP_FROM_HOUR_UTC, once a UTC day. How many shifts it deleted (none where it was not time). */
  nightly(now: number = Date.now()): number {
    const at = new Date(now);
    if (at.getUTCHours() < SWEEP_FROM_HOUR_UTC || this.sweptOn === at.toISOString().slice(0, 10)) return 0;
    return this.sweepQuietly(now).deleted.length;
  }

  private sweepQuietly(now: number): { deleted: string[]; kept: string[] } {
    const at = new Date(now);
    if (at.getUTCHours() >= SWEEP_FROM_HOUR_UTC) this.sweptOn = at.toISOString().slice(0, 10);
    try {
      const done = this.sweep(now);
      if (done.deleted.length || done.kept.length) this.logger.log(`shifts past ${SHIFT_KEPT_MONTHS} months: ${done.deleted.length} deleted, ${done.kept.length} kept while something about them is open`);
      return done;
    } catch (err) {
      this.logger.warn(`old shifts were not deleted: ${(err as Error).message}`);
      return { deleted: [], kept: [] };
    }
  }

  /** Delete every ended shift past its SHIFT_KEPT_MONTHS that nothing open holds. Which were deleted, and which kept. */
  sweep(now: number = Date.now()): { deleted: string[]; kept: string[] } {
    const ended = this.fleet.list({ status: 'ended' }).filter((a) => a.endedAt);
    const due = ended.filter((a) => shiftKeptUntil(a.endedAt!) <= now);
    if (!due.length) return { deleted: [], kept: [] };
    const spans = this.openSpans(now);
    const last = new Map<string, Assignment>();
    for (const a of ended) {
      const was = last.get(a.driverDid);
      if (!was || a.endedAt! > was.endedAt!) last.set(a.driverDid, a);
    }
    const deleted: string[] = [];
    const kept: string[] = [];
    for (const a of due) {
      if (this.holds(a, spans, last, now)) {
        kept.push(a.assignmentId);
        continue;
      }
      if (this.fleet.forgetShift(a.assignmentId)) {
        this.leftAboard?.forgetShift(a.assignmentId);
        deleted.push(a.assignmentId);
      }
    }
    return { deleted, kept };
  }

  /** Whether something still open holds this shift. */
  private holds(a: Assignment, spans: Map<string, OpenSpan[]>, last: Map<string, Assignment>, now: number): boolean {
    if (this.leftAboard?.stillAboardOn(a.assignmentId)) return true;
    const from = Date.parse(a.startedAt);
    const to = Date.parse(a.endedAt!);
    if ((spans.get(a.driverDid) ?? []).some((s) => s.from <= to && s.to >= from)) return true;
    return last.get(a.driverDid) === a && this.inHands(a.driverDid, now);
  }

  /** Anything still with the driver: a bag or a load they carry or are to collect, a parcel in their hands. */
  private inHands(driverDid: string, _now: number): boolean {
    if (this.dispatch?.claimsFor(driverDid).length) return true;
    const badge = this.drivers.find(driverDid)?.badgeId;
    return Boolean(this.parcels?.inHandsOf([driverDid, ...(badge ? [badge] : [])]));
  }

  /** The times each driver's work is still in question over, by driver: read once a sweep. */
  private openSpans(now: number): Map<string, OpenSpan[]> {
    const spans = new Map<string, OpenSpan[]>();
    const add = (holder: string | undefined, from: string | undefined, to: string | undefined) => {
      if (!holder || !from) return;
      const did = holder.startsWith('did:') ? holder : (this.drivers.byBadge(holder)?.did ?? holder);
      const f = Date.parse(from);
      const t = to ? Date.parse(to) : now;
      if (!Number.isFinite(f)) return;
      spans.set(did, [...(spans.get(did) ?? []), { from: f, to: Number.isFinite(t) ? t : now }]);
    };
    const window = CLAIM_WINDOW_DAYS * DAY_MS;
    // A parcel whose problem is not decided, or declared lost and not found within the claim window: its time in a driver's hands.
    for (const p of this.parcels?.list() ?? []) {
      const open = (p.status === 'Disputed' && p.dispute?.state !== 'resolved') || (p.status === 'Lost' && p.lost && !p.lost.foundAt && now - Date.parse(p.lost.declaredAt) <= window);
      if (!open) continue;
      for (const leg of p.custody ?? []) if (leg.holderKind === 'driver') add(leg.holderId, leg.from, leg.to);
    }
    // A load whose claim is open: from its claim to its delivery, with the driver who carried it.
    for (const f of this.dispatch?.openFreightClaims() ?? []) add(f.claimedBy, f.claimedAt ?? f.pickedUpAt, f.deliveredAt);
    // A run's booking whose claim the carrier has not answered, within the claim window: the run's driver, from its leaving.
    for (const d of this.departures?.list() ?? []) {
      if (!d.driverDid) continue;
      for (const b of d.bookings) {
        if (!b.claim || b.claim.answeredAt || now - Date.parse(b.claim.raisedAt) > window) continue;
        add(d.driverDid, d.departedAt ?? d.leavesAt, b.deliveredAt);
      }
    }
    return spans;
  }
}
