import { Injectable, Optional } from '@nestjs/common';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { isDay } from './carriage-contract.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { FleetSiteService } from './fleet-site.service';
import { DEPOT_SITE } from './fleet-site.types';
import { FleetDriver } from './fleet.types';
import { DriverRosterView, RosterDay, RosterView } from './fleet-roster.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** How far ahead an office may say who drives: two months is a rota; further is a guess. */
export const ROSTER_DAYS_AHEAD = 62;

/** What a driver is told when the office puts them on a day's roster, or takes them off it. */
export interface DriverRostered {
  driverDid: string;
  fleetName: string;
  day: string;
  on: boolean;
}

/**
 * WHO DRIVES ON WHICH DAY — see RosterDay. The plan asks `driversFor`; the office reads and sets a day; each driver
 * reads their own coming days and is told when one changes for them.
 */
@Injectable()
export class FleetRosterService {
  private readonly days = new PersistentMap<string, RosterDay>('fleet-rosters');

  constructor(
    private readonly drivers: DriverService,
    private readonly managers: FleetManagerService,
    private readonly events: EventBus,
    // Optional so the specs that build this by hand keep working; a fleet without it has one site, its depot.
    @Optional() private readonly sites?: FleetSiteService,
  ) {}

  /**
   * Each driver a plan for the day counts, and the site they start from: where the office said for the day, else their
   * home site. A site said for the day that has since closed is their home again.
   */
  startsFor(fleetDid: string, day: string): Array<{ driver: FleetDriver; siteId: string; shiftId?: string }> {
    const { drivers } = this.driversFor(fleetDid, day);
    const kept = this.days.get(keyOf(fleetDid, day));
    return drivers.map((driver) => ({ driver, ...this.startOf(fleetDid, kept, driver.did) }));
  }

  /**
   * Where and on which shift a driver starts on a day: the site the office said for the day while it is open, else
   * their home; the shift it said while that site still has it, else the site's first. No shift where the site has none.
   */
  private startOf(fleetDid: string, kept: RosterDay | undefined, did: string): { siteId: string; shiftId?: string } {
    const sites = this.sites?.sitesOf(fleetDid) ?? [];
    const home = this.sites?.homeOf(fleetDid, 'driver', did) ?? DEPOT_SITE;
    const said = kept?.starts?.[did];
    const siteId = said && sites.some((s) => s.siteId === said) ? said : home;
    const shifts = [...(sites.find((s) => s.siteId === siteId)?.shifts ?? [])].sort((a, b) => a.start.localeCompare(b.start));
    if (!shifts.length) return { siteId };
    const shift = kept?.shifts?.[did];
    return { siteId, shiftId: shift && shifts.some((x) => x.shiftId === shift) ? shift : shifts[0].shiftId };
  }

  /**
   * The drivers a plan for the day counts: the office's roster where it set one — of those, the ones still active in
   * this fleet — and otherwise every active driver, as a plan always counted them.
   */
  driversFor(fleetDid: string, day: string): { source: 'roster' | 'everyone'; drivers: FleetDriver[] } {
    const active = this.activeOf(fleetDid);
    const kept = this.days.get(keyOf(fleetDid, day));
    if (!kept) return { source: 'everyone', drivers: active };
    const on = new Set(kept.driverDids);
    return { source: 'roster', drivers: active.filter((d) => on.has(d.did)) };
  }

  view(fleetDid: string, day: string): RosterView {
    if (!isDay(day)) throw refused('INVALID_INPUT', said('refuse.fleetRoster.aDayIsYyyyMm'), { field: 'day' });
    this.managers.get(fleetDid);
    const kept = this.days.get(keyOf(fleetDid, day));
    const { source, drivers } = this.driversFor(fleetDid, day);
    const on = new Set(drivers.map((d) => d.did));
    const homeOf = (did: string) => this.sites?.homeOf(fleetDid, 'driver', did) ?? DEPOT_SITE;
    return {
      day,
      source,
      drivers: drivers.length,
      list: this.activeOf(fleetDid).map((d) => ({ driverDid: d.did, name: d.displayName, rostered: on.has(d.did), ...this.startOf(fleetDid, kept, d.did), homeSiteId: homeOf(d.did) })),
      ...(kept ? { setAt: kept.setAt, setBy: kept.setBy, ...(kept.setByRole ? { setByRole: kept.setByRole } : {}) } : {}),
    };
  }

  /**
   * Say who drives on a day: the whole list, replacing what was said before. Refused whole, before anything is kept,
   * when the day has gone or is too far off, or a name on it is not an active driver of this fleet. Each driver whose
   * day changed is told: put on it, or taken off a day they had been told they drive. 2026-12-08 — `side`, whose side said it
   * (the office, or staff), is kept with the name: the office reads a name only its own side wrote (rosterShown).
   */
  set(fleetDid: string, day: string, driverDids: string[], by: string, now: number = Date.now(), starts: Array<{ driverDid: string; siteId: string; shiftId?: string }> = [], side?: 'office' | 'staff'): RosterView {
    if (!isDay(day)) throw refused('INVALID_INPUT', said('refuse.fleetRoster.aDayIsYyyyMm'), { field: 'day' });
    const fleet = this.managers.get(fleetDid);
    const today = this.managers.todayOf(fleetDid, now);
    if (day < today) throw refused('INVALID_INPUT', said('refuse.fleetRoster.thatDayHasGoneA'), { field: 'day' });
    if (day > addDays(today, ROSTER_DAYS_AHEAD)) throw refused('INVALID_INPUT', said('refuse.fleetRoster.aRosterIsForThe', { ROSTER_DAYS_AHEAD }), { field: 'day' });
    const active = new Map(this.activeOf(fleetDid).map((d) => [d.did, d]));
    const wanted = [...new Set(driverDids)];
    const stranger = wanted.find((did) => !active.has(did));
    if (stranger) {
      const known = this.drivers.list({ managerDid: fleetDid }).find((d) => d.did === stranger);
      throw refused('INVALID_INPUT', known ? said('refuse.fleetRoster.isNotAnActiveDriverAnd', { displayName: known.displayName }) : said('refuse.fleetRoster.aDriverOnThisListIs'), { field: 'driverDids' });
    }

    // Where each starts that day, and on which shift: an open site of this fleet, a shift of that site, for a driver on
    // the list. The site is kept only where it is not their home; the shift wherever it was said.
    const sites = this.sites?.sitesOf(fleetDid) ?? [];
    const open = new Set(sites.length ? sites.map((s) => s.siteId) : [DEPOT_SITE]);
    const away: Record<string, string> = {};
    const shiftOf: Record<string, string> = {};
    for (const s of starts) {
      if (!wanted.includes(s.driverDid)) throw refused('INVALID_INPUT', said('refuse.fleetRoster.aStartIsGivenFor'), { field: 'starts' });
      if (!open.has(s.siteId)) throw refused('INVALID_INPUT', said('refuse.fleetRoster.aStartNamesASite'), { field: 'starts' });
      if (s.shiftId && !sites.find((x) => x.siteId === s.siteId)?.shifts.some((x) => x.shiftId === s.shiftId)) throw refused('INVALID_INPUT', said('refuse.fleetRoster.aStartNamesAShift'), { field: 'starts' });
      if (s.siteId !== (this.sites?.homeOf(fleetDid, 'driver', s.driverDid) ?? DEPOT_SITE)) away[s.driverDid] = s.siteId;
      if (s.shiftId) shiftOf[s.driverDid] = s.shiftId;
    }

    const key = keyOf(fleetDid, day);
    const before = new Set(this.days.get(key)?.driverDids ?? []);
    this.days.set(key, { fleetDid, day, driverDids: wanted, ...(Object.keys(away).length ? { starts: away } : {}), ...(Object.keys(shiftOf).length ? { shifts: shiftOf } : {}), setAt: new Date(now).toISOString(), setBy: by, ...(side ? { setByRole: side } : {}) });

    // Told only what changed for them. Somebody left off a day the office had never rostered was never told they
    // drive it, so there is nothing to take back.
    const told: DriverRostered[] = [
      ...wanted.filter((did) => !before.has(did)).map((driverDid) => ({ driverDid, fleetName: fleet.companyName, day, on: true })),
      ...[...before].filter((did) => !wanted.includes(did) && active.has(did)).map((driverDid) => ({ driverDid, fleetName: fleet.companyName, day, on: false })),
    ];
    for (const payload of told) void this.events.publish(GlosEvent.Pudo.DriverRostered, payload, { source: 'pudo' }).catch(() => undefined);
    return this.view(fleetDid, day);
  }

  /** A driver's own coming days: each one their fleet has said who drives, today first, and whether they do. */
  forDriver(driverDid: string, now: number = Date.now()): DriverRosterView {
    const driver = this.drivers.get(driverDid);
    if (!driver.managerDid) return { days: [] };
    const fleetDid = driver.managerDid;
    const today = this.managers.todayOf(fleetDid, now);
    const days = [...this.days.values()]
      .filter((r) => r.fleetDid === fleetDid && r.day >= today)
      .sort((a, b) => a.day.localeCompare(b.day))
      .map((r) => ({ day: r.day, rostered: r.driverDids.includes(driverDid) }));
    return { fleetName: this.managers.get(fleetDid).companyName, days };
  }

  private activeOf(fleetDid: string): FleetDriver[] {
    return this.drivers
      .list({ managerDid: fleetDid })
      // 2026-12-06 — a driver staff stopped drives no day until they are let drive again, as a suspended one did not.
      // 2026-12-07 — nor one held for an ID, until an ID of their own is on record.
      .filter((d) => d.status === 'ACTIVE' && !d.stoppedByStaff && !d.idHold)
      .sort((a, b) => a.displayName.localeCompare(b.displayName, undefined, { numeric: true }));
  }
}

const keyOf = (fleetDid: string, day: string) => `${fleetDid}|${day}`;

/** A day a number of days after another, both YYYY-MM-DD. Worked at noon, so no clock change moves it. */
function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}
