import { Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { FleetSiteService } from './fleet-site.service';
import { FleetService } from './fleet.service';
import { haversineKm } from './geo';
import { MdpService } from './mdp.service';
import type { GeoPoint } from './pudo.types';
import { VehicleBreakdownService } from './vehicle-breakdown.service';
import { VehicleService } from './vehicle.service';
import { refused } from './notice-words/refuse';
import { clock, noticeOf, said } from './notice-words/say';
// 2026-12-18 (helper J) — a driver's break, and a shift left running (shift-breaks.ts).
import { breakEnd, breakNow, dayStartOf, FORGOTTEN_SHIFT_IDLE_MIN, forgottenAt } from './shift-breaks';
import type { DriverHours } from './country-checklist';
import { clockAt, clocksOfCountry } from './fleet-clock';
import type { Assignment, ShiftBreak } from './fleet.types';
import { ParcelService } from './parcel.service';
import { ClosedBoxService } from './closed-box.service';
import { NotificationService } from './notification.service';
import { FleetManagerService } from './fleet-manager.service';
import {
  DARK_AFTER_MIN,
  SILENT_DEFAULT_MIN,
  STANDSTILL_DEFAULT_MIN,
  STANDSTILL_KEEP_HOURS,
  STANDSTILL_MAX_MIN,
  STANDSTILL_MIN_MIN,
  STANDSTILL_OUTCOMES,
  STILL_RADIUS_KM,
  STOP_RADIUS_KM,
  type SilenceSettingsView,
  type StandstillAnchor,
  type StandstillCase,
  type StandstillCaseView,
  type StandstillKind,
  type StandstillOutcome,
  type StandstillOverWhy,
  type StandstillSettings,
  type StandstillSettingsView,
} from './vehicle-standstill.types';

/** How often vehicles standing still, and phones gone silent, are looked at. */
const SWEEP_MS = Number(process.env.GLOS_STANDSTILL_SWEEP_MS ?? 60_000);
const MIN = 60_000;

/**
 * A VEHICLE STANDING STILL, AND A PHONE GONE SILENT (vehicle-standstill.types.ts; rounds 16 and 17).
 *
 * Every fix a phone on a shift sends (DriverMoved) is held against where the vehicle last stopped: within a few hundred
 * metres it is still standing there; further, it has moved on — and any case about the stop is over. A fix also ends any
 * case about the phone's silence: it is heard again, and where. Once a minute the shifts are looked at:
 *  - a stop longer than its fleet allows, with the phone still heard from, not at any place the vehicle had reason to be,
 *    not waiting at a border post its driver said it is at, and with no breakdown already reported, opens a case;
 *  - a phone that has said nothing for longer than its fleet allows, last heard away from any such place and with no
 *    breakdown reported, opens a case with where it was last heard.
 * Each once per stop, or per silence, and its fleet's managers are told.
 */
/** 2026-12-18 — the drivers named in an office's bell when several shifts were ended in one sweep; the rest counted. */
export const OFFICE_NAMES_SHOWN = 3;

@Injectable()
export class VehicleStandstillService implements OnModuleInit, OnModuleDestroy {
  private readonly settings = new PersistentMap<string, StandstillSettings>('fleet-standstill-settings');
  private readonly silences = new PersistentMap<string, StandstillSettings>('fleet-silence-settings');
  private readonly anchors = new PersistentMap<string, StandstillAnchor>('vehicle-standstill-anchors');
  private readonly cases = new PersistentMap<string, StandstillCase>('vehicle-standstill-cases');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly events: EventBus,
    private readonly fleet: FleetService,
    private readonly drivers: DriverService,
    private readonly vehicles: VehicleService,
    private readonly dispatch: DispatchService,
    private readonly sites: FleetSiteService,
    private readonly mdps: MdpService,
    private readonly agents: AgentService,
    @Optional() private readonly breakdowns?: VehicleBreakdownService,
    // 2026-12-18 — a shift left running: whether a parcel or a closed box is still with its driver, the driver's last act, and the bell.
    @Optional() private readonly parcels?: ParcelService,
    @Optional() private readonly closedBoxes?: ClosedBoxService,
    @Optional() private readonly notifications?: NotificationService,
    // 2026-12-18 — the office's own clock, for the time its bell names.
    @Optional() private readonly managers?: FleetManagerService,
  ) {}

  onModuleInit(): void {
    this.events.subscribe<{ driverDid?: string; location?: GeoPoint }>(GlosEvent.Pudo.DriverMoved, (e) => {
      if (e.payload?.driverDid && e.payload.location) this.track(e.payload.driverDid, e.payload.location);
    });
    this.events.subscribe<{ assignmentId?: string }>(GlosEvent.Pudo.DriverUncoupled, (e) => {
      if (e.payload?.assignmentId) this.shiftEnded(e.payload.assignmentId);
    });
    this.events.subscribe<{ vehicleId?: string; breakdown?: { vehicleId?: string } }>(GlosEvent.Pudo.VehicleBrokeDown, (e) => {
      const vehicleId = e.payload?.breakdown?.vehicleId ?? e.payload?.vehicleId;
      if (vehicleId) this.endCases((c) => c.vehicleId === vehicleId, 'breakdown');
    });
    this.timer = setInterval(() => this.sweep(), SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* -------------------------------------------------------------- the fleet's own setting -- */

  settingsOf(fleetDid: string): StandstillSettingsView {
    const s = this.settings.get(fleetDid);
    const q = this.silences.get(fleetDid);
    const silent: SilenceSettingsView = q ? { on: q.on, afterMin: q.afterMin, asStarted: false, setAt: q.setAt, setBy: q.setBy } : { on: true, afterMin: SILENT_DEFAULT_MIN, asStarted: true };
    return s ? { on: s.on, afterMin: s.afterMin, asStarted: false, setAt: s.setAt, setBy: s.setBy, silent } : { on: true, afterMin: STANDSTILL_DEFAULT_MIN, asStarted: true, silent };
  }

  /** The standing minutes. */
  setSettings(fleetDid: string, input: { on: boolean; afterMin: number }, by: string, now: number = Date.now()): StandstillSettingsView {
    this.settings.set(fleetDid, minutesOf(fleetDid, input, by, now));
    return this.settingsOf(fleetDid);
  }

  /** The silent minutes, kept apart from the standing ones: setting one never touches the other. */
  setSilence(fleetDid: string, input: { on: boolean; afterMin: number }, by: string, now: number = Date.now()): StandstillSettingsView {
    this.silences.set(fleetDid, minutesOf(fleetDid, input, by, now));
    return this.settingsOf(fleetDid);
  }

  /** What the driver is told: their fleet hears when the vehicle stands still this long away from a stop. */
  watchedFor(driverDid: string): number | undefined {
    const fleetDid = this.fleetOf(driverDid);
    if (!fleetDid) return undefined;
    const s = this.settingsOf(fleetDid);
    return s.on ? s.afterMin : undefined;
  }

  /** What the driver is told: their fleet hears when their phone says nothing this long on a shift. */
  silenceFor(driverDid: string): number | undefined {
    const fleetDid = this.fleetOf(driverDid);
    if (!fleetDid) return undefined;
    const s = this.settingsOf(fleetDid).silent;
    return s.on ? s.afterMin : undefined;
  }

  /* ---------------------------------------------------------------------------- the watch -- */

  /** A fix from a phone on a shift: heard again; still where it stopped, or moved on (and any case about the stop is over). */
  track(driverDid: string, location: GeoPoint, now: number = Date.now()): void {
    const shift = this.fleet.activeForDriver(driverDid);
    if (!shift) return;
    this.endCases((c) => c.kind === 'silent' && c.assignmentId === shift.assignmentId, 'heard', now, location);
    const at = new Date(now).toISOString();
    const anchor = this.anchors.get(shift.assignmentId);
    if (anchor && haversineKm(anchor.location, location) <= STILL_RADIUS_KM) {
      this.anchors.set(shift.assignmentId, { ...anchor, lastFixAt: at, lastLocation: location });
      this.restedStanding(shift, anchor, now);
      return;
    }
    // 2026-12-23 — put away for as long as a rest and heard again somewhere else: nothing says it was a rest, so its driver is asked.
    if (anchor) this.askIfRested(shift, Date.parse(anchor.lastFixAt), now);
    if (anchor) this.endCases((c) => kindOf(c) === 'standing' && c.assignmentId === shift.assignmentId && c.since === anchor.since, 'moved', now);
    this.anchors.set(shift.assignmentId, { assignmentId: shift.assignmentId, driverDid, vehicleId: shift.vehicleId, location, since: at, lastFixAt: at, lastLocation: location });
  }

  /**
   * 2026-12-23 — A REST TAKEN WITH THE SHIFT STILL OPEN (shift-breaks.ts dayStartOf): the vehicle has stood where it stands for the rest its
   * driver's country asks, and in that time nothing was done — no parcel, no load, no break taken. Kept on the shift, and made longer
   * for as long as that stays so. Not at a border its driver says they wait at: waiting there is work.
   */
  private restedStanding(shift: Assignment, anchor: StandstillAnchor, now: number): void {
    const need = this.fleet.hoursRuleOf(shift.driverDid).restHours * 3_600_000;
    if (now - Date.parse(anchor.since) < need) return;
    const from = this.lastSignOf(shift, Date.parse(anchor.since), now);
    if (now - from < need || this.dispatch.reasonsToStand(shift.driverDid, now).atBorder) return;
    this.fleet.recordRest(shift.driverDid, from, now, 'stood');
  }

  /** 2026-12-23 — nothing seen of this driver since `heard` for as long as a rest: whether they rested then is asked, and theirs to say. */
  private askIfRested(shift: Assignment, heard: number, now: number): void {
    const need = this.fleet.hoursRuleOf(shift.driverDid).restHours * 3_600_000;
    if (now - heard < need) return;
    const from = this.lastSignOf(shift, heard, now);
    if (now - from >= need) this.fleet.askRest(shift.driverDid, from, now);
  }

  /**
   * 2026-12-23 — THE DRIVER OPENS THEIR APP on a shift that has been silent: asked whether they rested, where the silence is as long as a
   * rest. A position sent a moment later from where the vehicle stood all along answers it for them (restedStanding).
   */
  openedApp(driverDid: string, now: number = Date.now()): void {
    const shift = this.fleet.activeForDriver(driverDid);
    if (!shift) return;
    const heard = this.anchors.get(shift.assignmentId)?.lastFixAt ?? shift.lastLocatedAt;
    this.askIfRested(shift, heard ? Date.parse(heard) : Date.parse(shift.startedAt), now);
  }

  /** The last sign of work on this shift at `now`: from `from` on, its working day's start, a break taken, an answer given, an act. */
  private lastSignOf(shift: Assignment, from: number, now: number): number {
    const signs = [from, Date.parse(shift.startedAt), shift.restAnsweredAt ? Date.parse(shift.restAnsweredAt) : NaN, ...(shift.breaks ?? []).map((b) => Date.parse(b.rest === 'said' ? b.endedAt! : b.from))];
    const last = Math.max(...signs.filter((x) => Number.isFinite(x) && x <= now));
    const act = this.lastActAfter(shift.driverDid, last, now);
    return act ? Date.parse(act) : last;
  }

  /** Once a minute: every stop, and every silence, longer than its fleet allows and away from any reason opens its case. */
  sweep(now: number = Date.now()): StandstillCase[] {
    // 2026-12-09 — and the loads an office moved off a broken-down vehicle that nobody confirmed at the meeting two hours on: the
    // same minute's look at the fleet's vehicles tells its office once (w4-console 1). Its trouble never stops the watch below.
    try {
      this.breakdowns?.tellUnconfirmedHandovers(now);
    } catch {
      // the next minute looks again
    }
    const opened: StandstillCase[] = [];
    for (const anchor of [...this.anchors.values()]) {
      const shift = this.fleet.activeForDriver(anchor.driverDid);
      if (!shift || shift.assignmentId !== anchor.assignmentId) {
        this.shiftEnded(anchor.assignmentId, now);
        continue;
      }
      const fleetDid = this.fleetOf(anchor.driverDid);
      if (!fleetDid) continue;
      const settings = this.settingsOf(fleetDid);
      const standing = this.standingCase(fleetDid, anchor, settings, now);
      if (standing) opened.push(standing);
      const silent = this.silentCase(fleetDid, anchor, settings, now);
      if (silent) opened.push(silent);
    }
    // 2026-12-18 — and a shift left running: ended at its last sign of work, its driver told (shift-breaks.ts). Never in the watch's way.
    try {
      this.endForgottenShifts(now);
    } catch {
      // the next minute looks again
    }
    return opened;
  }

  /**
   * 2026-12-18 — A SHIFT LEFT RUNNING (found comparing with courier apps, which take a driver offline after a while with no activity): a
   * driver who went home without ending the shift stayed on it, and ending it the next morning started the rest after a working day only
   * then, keeping them off the road. A shift past its country's limit, with nothing aboard or still to collect, no break running, and no
   * sign of work — no act, no move — for FORGOTTEN_SHIFT_IDLE_MIN is ended by SeeBuyGet AT the last sign of work, by the shift's own door
   * (FleetService.uncouple), so the rest owed is counted from then; the driver is told in their bell when and why. Never with anything
   * aboard: the hours notices stand for that. The ones it ended.
   */
  endForgottenShifts(now: number = Date.now()): Assignment[] {
    const ended: Assignment[] = [];
    // 2026-12-18 — each office told once a sweep, of all its drivers' shifts ended in it (tellOffices).
    const offices = new Map<string, Array<{ driverDid: string; shift: Assignment; hours: DriverHours }>>();
    for (const shift of this.fleet.list({ status: 'active' })) {
      try {
        const did = shift.driverDid;
        // 2026-12-18 — the hours this shift works under (its country's, by its vehicle where a heavy set is kept); nothing ended where
        // the country switched the ending of a forgotten shift off.
        const hours = this.fleet.hoursRuleOf(did);
        if (!hours.endForgottenShift) continue;
        // 2026-12-23 — a rest taken on it starts the day again (dayStartOf) once there is work after it; a driver still away since is not
        // on a new day, and their shift ends at the last sign of the old one.
        const day = Date.parse(dayStartOf(shift));
        const answered = shift.restAnsweredAt ? Date.parse(shift.restAnsweredAt) : NaN;
        const atWork = [this.anchors.get(shift.assignmentId)?.since, this.lastActAfter(did, day, now)].map((x) => (x ? Date.parse(x) : NaN)).concat(answered).some((x) => x >= day);
        const startedAt = atWork ? new Date(day).toISOString() : shift.startedAt;
        if (now - Date.parse(startedAt) <= hours.shiftHours * 3_600_000) continue;
        // The last move: when the vehicle came to stand where it stands (a phone left on at home goes on sending the same place).
        const moved = this.anchors.get(shift.assignmentId)?.since ?? shift.lastLocatedAt;
        const from = Math.max(Date.parse(startedAt), moved ? Date.parse(moved) : 0, Number.isFinite(answered) ? answered : 0);
        const act = this.lastActAfter(did, from, now);
        const at = forgottenAt(
          { startedAt, signs: [moved, act, shift.restAnsweredAt], shiftHours: hours.shiftHours, aboard: this.anythingWith(did), onBreak: Boolean(breakNow(shift.breaks, now)) },
          now,
        );
        if (!at) continue;
        const done = this.fleet.uncouple(did, at, { now });
        ended.push(done);
        this.tellForgotten(did, done, hours);
        const office = this.fleetOf(did);
        if (office) offices.set(office, [...(offices.get(office) ?? []), { driverDid: did, shift: done, hours }]);
      } catch {
        // one shift that cannot be read stops no other
      }
    }
    for (const [office, list] of offices) this.tellOffice(office, list);
    return ended;
  }

  /** 2026-12-18 — anything with this driver still: a bag or a load they carry or are to collect, a parcel in their hands, a closed box. */
  private anythingWith(driverDid: string): boolean {
    if (this.dispatch.claimsFor(driverDid).length) return true;
    const badge = this.drivers.find(driverDid)?.badgeId;
    if (this.parcels?.inHandsOf([driverDid, ...(badge ? [badge] : [])])) return true;
    return Boolean(this.closedBoxes?.forDriver(driverDid).withMe.length);
  }

  /** 2026-12-18 — the driver's last act after `from` (a parcel onto or off them, a load claimed, collected or delivered); nothing where none. */
  private lastActAfter(driverDid: string, from: number, now: number): string | undefined {
    const badge = this.drivers.find(driverDid)?.badgeId;
    const ids = [driverDid, ...(badge ? [badge] : [])];
    let last = from;
    // Each step reads the first act after the last found: a handful at most after the vehicle came to stand.
    for (let i = 0; i < 500; i += 1) {
      const next = [this.parcels?.riderActedSince(ids, last), this.dispatch.loadActedSince(driverDid, last)]
        .map((x) => (x ? Date.parse(x) : NaN))
        .filter((x) => Number.isFinite(x) && x > last && x <= now);
      if (!next.length) break;
      last = Math.min(...next);
    }
    return last > from ? new Date(last).toISOString() : undefined;
  }

  /** 2026-12-18 — the driver told, in their bell and their language, that their shift was ended for them, when, and why. */
  private tellForgotten(driverDid: string, shift: Assignment, hours: DriverHours): void {
    if (!this.notifications || !shift.endedAt) return;
    const endedAt = Date.parse(shift.endedAt);
    const zone = clocksOfCountry(this.countryOf(driverDid), endedAt)[0] ?? 'UTC';
    const time = clock(clockAt(endedAt, zone).clock, shift.endedAt, zone);
    void this.notifications
      .notify(driverDid, {
        kind: 'shift_hours',
        ...noticeOf(said('shiftBreak.idle.title'), said('shiftBreak.idle.body', { limit: hours.shiftHours, idle: FORGOTTEN_SHIFT_IDLE_MIN / 60, time })),
        link: '/?go=home',
        tag: `shift:idle:${shift.assignmentId}`,
      })
      .catch(() => undefined);
  }

  /**
   * 2026-12-18 — THE OFFICE TOLD, ONCE A SWEEP, quietly (a bell, no sound): one driver's shift ended — who, and when on the office's own
   * clock, one tap opening the driver's line; several — how many, the first names, one tap opening the drivers. Under one tag per office,
   * replacing its earlier one while unread, so a night of forgotten shifts is one line in the bell, not one per driver.
   */
  private tellOffice(office: string, list: Array<{ driverDid: string; shift: Assignment; hours: DriverHours }>): void {
    if (!this.notifications || !list.length) return;
    const tag = `shift:idle:office:${office}`;
    const idle = FORGOTTEN_SHIFT_IDLE_MIN / 60;
    if (list.length === 1) {
      const { driverDid, shift, hours } = list[0];
      if (!shift.endedAt) return;
      const endedAt = Date.parse(shift.endedAt);
      const officeZone = this.managers?.zoneOf(office, endedAt) ?? clocksOfCountry(this.countryOf(driverDid), endedAt)[0] ?? 'UTC';
      const officeTime = clock(clockAt(endedAt, officeZone).clock, shift.endedAt, officeZone);
      const name = this.nameOf(driverDid);
      void this.notifications
        .notify(
          office,
          {
            kind: 'shift_hours',
            ...noticeOf(said('shiftBreak.idle.office.title', { name }), said('shiftBreak.idle.office.body', { name, limit: hours.shiftHours, idle, time: officeTime })),
            link: `/?go=drivers&record=${encodeURIComponent(driverDid)}`,
            tag,
          },
          { push: false, replaces: true },
        )
        .catch(() => undefined);
      return;
    }
    const names = list.slice(0, OFFICE_NAMES_SHOWN).map((x) => this.nameOf(x.driverDid)).join(', ');
    const more = list.length - Math.min(list.length, OFFICE_NAMES_SHOWN);
    void this.notifications
      .notify(
        office,
        {
          kind: 'shift_hours',
          ...noticeOf(said('shiftBreak.idle.office.manyTitle', { n: list.length }), said('shiftBreak.idle.office.manyBody', { names, more, idle })),
          link: '/?go=drivers',
          tag,
        },
        { push: false, replaces: true },
      )
      .catch(() => undefined);
  }

  /** 2026-12-18 — the driver's name as their office knows it; their short id where it cannot be read. */
  private nameOf(driverDid: string): string {
    try {
      return this.drivers.get(driverDid).displayName || driverDid.slice(-6);
    } catch {
      return driverDid.slice(-6);
    }
  }

  /** 2026-12-18 — the country this driver works in; nothing where it cannot be read. */
  private countryOf(driverDid: string): string | undefined {
    try {
      return this.drivers.countryOfWork(driverDid);
    } catch {
      return undefined;
    }
  }

  /** 2026-12-18 — the driver's breaks on this shift: during one the vehicle has reason to stand, and a stop or a silence is counted from its end. */
  private breaksOf(anchor: StandstillAnchor): readonly ShiftBreak[] {
    const shift = this.fleet.activeForDriver(anchor.driverDid);
    return shift?.assignmentId === anchor.assignmentId ? (shift.breaks ?? []) : [];
  }

  /** 2026-12-18 — `since`, or the end of a break that ended after it (and by now), whichever is later. */
  private afterBreaks(breaks: readonly ShiftBreak[], since: number, now: number): number {
    return Math.max(since, ...breaks.map(breakEnd).filter((end) => end > since && end <= now));
  }

  /* ---------------------------------------------------------------------------- the cases -- */

  /** The fleet's cases: those still open or answered, and those over in the last day. */
  casesFor(fleetDid: string, now: number = Date.now()): StandstillCaseView[] {
    const keepFrom = now - STANDSTILL_KEEP_HOURS * 3_600_000;
    return [...this.cases.values()]
      .filter((c) => c.fleetDid === fleetDid && (!c.over || Date.parse(c.over.at) >= keepFrom))
      .sort((a, b) => Number(Boolean(a.over)) - Number(Boolean(b.over)) || b.openedAt.localeCompare(a.openedAt))
      .map((c) => viewOf(c, now));
  }

  /** The office says how it was when it called: all well, no answer, or something wrong — with its words. */
  answer(fleetDid: string, caseId: string, input: { outcome: StandstillOutcome; note?: string }, by: string, now: number = Date.now()): StandstillCaseView {
    const c = this.cases.get(caseId);
    if (!c || c.fleetDid !== fleetDid) throw refused('NOT_FOUND', said('refuse.vehicleStandstill.noSuchCaseForThis'));
    if (!STANDSTILL_OUTCOMES.includes(input.outcome)) throw refused('FIELD_REQUIRED', said('refuse.vehicleStandstill.sayHowItWasAll'), { field: 'outcome' });
    const note = input.note?.trim().slice(0, 500);
    if (input.outcome === 'problem' && !note) throw refused('FIELD_REQUIRED', said('refuse.vehicleStandstill.sayWhatIsWrongThe'), { field: 'note' });
    const answered: StandstillCase = { ...c, answer: { outcome: input.outcome, ...(note ? { note } : {}), by, at: new Date(now).toISOString() } };
    this.cases.set(caseId, answered);
    return viewOf(answered, now);
  }

  /* ------------------------------------------------------------------------------ inside -- */

  /** A stop longer than the fleet allows, the phone still heard, with no reason to stand there. */
  private standingCase(fleetDid: string, anchor: StandstillAnchor, settings: StandstillSettingsView, now: number): StandstillCase | undefined {
    if (!settings.on) return undefined;
    // 2026-12-18 — a driver on a break has reason to stand; after one, the stop is counted from its end (shift-breaks.ts).
    const breaks = this.breaksOf(anchor);
    if (breakNow(breaks, now)) return undefined;
    if (now - this.afterBreaks(breaks, Date.parse(anchor.since), now) < settings.afterMin * MIN) return undefined;
    // A phone not heard from is not a vehicle standing still: its silence is its own case.
    if (now - Date.parse(anchor.lastFixAt) > DARK_AFTER_MIN * MIN) return undefined;
    if (this.caseFor(anchor.assignmentId, 'standing', anchor.since)) return undefined;
    if (this.hasReasonToStand(fleetDid, anchor.driverDid, anchor.location, now)) return undefined;
    if (this.brokenDown(fleetDid, anchor.vehicleId)) return undefined;
    return this.open('standing', fleetDid, anchor, anchor.location, anchor.since, settings.afterMin, now);
  }

  /** A phone that has said nothing longer than the fleet allows, last heard where it had no reason to be. */
  private silentCase(fleetDid: string, anchor: StandstillAnchor, settings: StandstillSettingsView, now: number): StandstillCase | undefined {
    if (!settings.silent.on) return undefined;
    const heard = Date.parse(anchor.lastFixAt);
    // 2026-12-18 — nor a phone put away for a break: its silence is counted from the break's end (shift-breaks.ts).
    const breaks = this.breaksOf(anchor);
    if (breakNow(breaks, now)) return undefined;
    if (now - this.afterBreaks(breaks, heard, now) < settings.silent.afterMin * MIN) return undefined;
    if (this.caseFor(anchor.assignmentId, 'silent', anchor.lastFixAt)) return undefined;
    const where = anchor.lastLocation ?? anchor.location;
    // Its reasons as they were when it was last heard: a delivery made just before the phone was put away is one.
    if (this.hasReasonToStand(fleetDid, anchor.driverDid, where, heard)) return undefined;
    if (this.brokenDown(fleetDid, anchor.vehicleId)) return undefined;
    return this.open('silent', fleetDid, anchor, where, anchor.lastFixAt, settings.silent.afterMin, now);
  }

  private open(kind: StandstillKind, fleetDid: string, anchor: StandstillAnchor, location: GeoPoint, since: string, afterMin: number, now: number): StandstillCase {
    let plate = '';
    try {
      plate = this.vehicles.get(anchor.vehicleId).plate;
    } catch {
      /* a vehicle gone from the register still stood where it stood */
    }
    let driverName: string | undefined;
    try {
      driverName = this.drivers.get(anchor.driverDid).displayName;
    } catch {
      driverName = undefined;
    }
    const c: StandstillCase = {
      caseId: `still_${randomBytes(6).toString('hex')}`,
      kind,
      fleetDid,
      driverDid: anchor.driverDid,
      vehicleId: anchor.vehicleId,
      plate,
      ...(driverName ? { driverName } : {}),
      assignmentId: anchor.assignmentId,
      location,
      since,
      openedAt: new Date(now).toISOString(),
      afterMin,
    };
    this.cases.set(c.caseId, c);
    const topic = kind === 'silent' ? GlosEvent.Pudo.VehicleGoneSilent : GlosEvent.Pudo.VehicleStandingStill;
    void this.events.publish(topic, { fleetDid, case: viewOf(c, now) }, { source: 'pudo' }).catch(() => undefined);
    return c;
  }

  /** A place it had reason to be: its loads' stops, the fleet's own sites, the network's hubs and shops — or a border post. */
  private hasReasonToStand(fleetDid: string, driverDid: string, point: GeoPoint, now: number): boolean {
    const near = (p: GeoPoint | undefined) => Boolean(p) && haversineKm(p!, point) <= STOP_RADIUS_KM;
    const reasons = this.dispatch.reasonsToStand(driverDid, now);
    if (reasons.atBorder || reasons.held) return true;
    if (reasons.places.some(near)) return true;
    if (this.sites.sitesOf(fleetDid).some((s) => near(s.location))) return true;
    // Only places SeeBuyGet has vetted: a hub or shop that merely signed up somewhere would otherwise excuse a stop there.
    if (this.mdps.approvedList().some((m) => near(m.location))) return true;
    return this.agents.list().some((a) => a.status !== 'DRAFT' && a.status !== 'KYC_PENDING' && near(a.location));
  }

  private brokenDown(fleetDid: string, vehicleId: string): boolean {
    return Boolean(this.breakdowns?.openForFleet(fleetDid).some((b) => b.vehicleId === vehicleId && b.status === 'open'));
  }

  private caseFor(assignmentId: string, kind: StandstillKind, since: string): StandstillCase | undefined {
    return [...this.cases.values()].find((c) => c.assignmentId === assignmentId && kindOf(c) === kind && c.since === since);
  }

  private shiftEnded(assignmentId: string, now: number = Date.now()): void {
    this.anchors.delete(assignmentId);
    this.endCases((c) => c.assignmentId === assignmentId, 'shift_ended', now);
  }

  private endCases(which: (c: StandstillCase) => boolean, why: StandstillOverWhy, now: number = Date.now(), location?: GeoPoint): void {
    for (const c of this.cases.values()) {
      if (c.over || !which(c)) continue;
      this.cases.set(c.caseId, { ...c, over: { why, at: new Date(now).toISOString(), ...(location ? { location } : {}) } });
    }
  }

  /** The fleet a driver drives for; an owner-driver has none to tell. */
  private fleetOf(driverDid: string): string | undefined {
    try {
      return this.drivers.get(driverDid).managerDid ?? undefined;
    } catch {
      return undefined;
    }
  }

}

/** On or off, and minutes within what a fleet may set. */
function minutesOf(fleetDid: string, input: { on: boolean; afterMin: number }, by: string, now: number): StandstillSettings {
  if (typeof input.on !== 'boolean') throw refused('FIELD_REQUIRED', said('refuse.vehicleStandstill.sayWhetherTheWatchIs'), { field: 'on' });
  if (!Number.isInteger(input.afterMin) || input.afterMin < STANDSTILL_MIN_MIN || input.afterMin > STANDSTILL_MAX_MIN) {
    throw refused('VALIDATION_FAILED', said('refuse.vehicleStandstill.betweenMinutesAndHours', { STANDSTILL_MIN_MIN, hours: STANDSTILL_MAX_MIN / 60 }), { field: 'afterMin' });
  }
  return { fleetDid, on: input.on, afterMin: input.afterMin, setAt: new Date(now).toISOString(), setBy: by };
}

function kindOf(c: StandstillCase): StandstillKind {
  return c.kind ?? 'standing';
}

function viewOf(c: StandstillCase, now: number): StandstillCaseView {
  const until = c.over ? Date.parse(c.over.at) : now;
  return {
    caseId: c.caseId,
    kind: kindOf(c),
    plate: c.plate,
    driverDid: c.driverDid,
    ...(c.driverName ? { driverName: c.driverName } : {}),
    location: c.location,
    since: c.since,
    openedAt: c.openedAt,
    minutes: Math.max(0, Math.round((until - Date.parse(c.since)) / MIN)),
    afterMin: c.afterMin,
    state: c.over ? 'over' : c.answer ? 'answered' : 'open',
    ...(c.answer ? { answer: c.answer } : {}),
    ...(c.over ? { over: c.over } : {}),
  };
}
