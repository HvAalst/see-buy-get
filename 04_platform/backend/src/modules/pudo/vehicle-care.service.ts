import { Injectable, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { DriverService } from './driver.service';
import { MediaService } from './media.service';
import type { VehicleClass } from './fleet.config';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { isDay } from './carriage-contract.service';
import { FleetManagerService } from './fleet-manager.service';
import { FleetService } from './fleet.service';
import { Vehicle } from './fleet.types';
import { VehicleService, vehicleClassSaid } from './vehicle.service';
import { VehicleBreakdownService } from './vehicle-breakdown.service';
import { dayWords, kmWords } from './upkeep-words';
import { day as dayShown, number as numberShown, said, sayEnglish, type Said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { CareSettings, CheckItem, CheckResult, CheckSheet, DefectItem, EndReadingResult, OdometerReading, OffRoadReason, OffRoadSpell, ReadingSource, ServiceDueView, ServiceKind, ServicePlanView, ServiceRecord, VehicleCareView, VehicleDefect } from './vehicle-care.types';
import { inEnglish, refused, whyOf, type SayWhy } from './notice-words/refuse';

/** The most a vehicle drives in a day, for telling a doubtful reading from a likely one. */
export const MAX_KM_PER_DAY = 1500;
/** How many readings a vehicle's sheet lists. */
const READINGS_SHOWN = 10;

/** What each class of vehicle is checked for, and which of those are safety-critical. Brakes, tyres and lights always. */
export const CHECKLIST: Record<VehicleClass, Array<{ item: CheckItem; safety: boolean }>> = {
  bike: [{ item: 'tyres', safety: true }, { item: 'brakes', safety: true }, { item: 'lights', safety: true }, { item: 'chain', safety: false }],
  motorcycle: [{ item: 'tyres', safety: true }, { item: 'brakes', safety: true }, { item: 'lights', safety: true }, { item: 'mirrors', safety: false }, { item: 'horn', safety: false }, { item: 'chain', safety: false }, { item: 'leaks', safety: false }],
  tuktuk: [{ item: 'tyres', safety: true }, { item: 'brakes', safety: true }, { item: 'lights', safety: true }, { item: 'mirrors', safety: false }, { item: 'horn', safety: false }, { item: 'leaks', safety: false }, { item: 'body', safety: false }],
  car: [{ item: 'tyres', safety: true }, { item: 'brakes', safety: true }, { item: 'lights', safety: true }, { item: 'mirrors', safety: false }, { item: 'wipers', safety: false }, { item: 'leaks', safety: false }, { item: 'body', safety: false }],
  van: [{ item: 'tyres', safety: true }, { item: 'brakes', safety: true }, { item: 'lights', safety: true }, { item: 'mirrors', safety: false }, { item: 'wipers', safety: false }, { item: 'horn', safety: false }, { item: 'leaks', safety: false }, { item: 'load_gear', safety: false }, { item: 'body', safety: false }],
  bus: [{ item: 'tyres', safety: true }, { item: 'brakes', safety: true }, { item: 'lights', safety: true }, { item: 'mirrors', safety: false }, { item: 'wipers', safety: false }, { item: 'horn', safety: false }, { item: 'leaks', safety: false }, { item: 'load_gear', safety: false }, { item: 'body', safety: false }],
  truck: [{ item: 'tyres', safety: true }, { item: 'brakes', safety: true }, { item: 'lights', safety: true }, { item: 'mirrors', safety: false }, { item: 'wipers', safety: false }, { item: 'horn', safety: false }, { item: 'leaks', safety: false }, { item: 'load_gear', safety: false }, { item: 'body', safety: false }],
};

/** What a defect is about, as the line every refusal, notice and screen says. */
export const ITEM_WORDS: Record<DefectItem, string> = {
  tyres: 'Tyres',
  brakes: 'Brakes',
  lights: 'Lights',
  mirrors: 'Mirrors',
  horn: 'Horn',
  wipers: 'Wipers',
  leaks: 'A leak',
  chain: 'Chain',
  load_gear: 'Straps and load gear',
  body: 'Body and doors',
  other: 'Something else',
};

/** How many decided defects a vehicle's sheet lists. */
const DECIDED_SHOWN = 5;

/** What a defect's report and decision tell, for the notices (NotificationDispatcher). */
export interface VehicleDefectReported {
  fleetDid?: string;
  plate: string;
  defect: VehicleDefect;
}
export interface VehicleDefectDecided {
  plate: string;
  defect: VehicleDefect;
}

/** How often each class is serviced unless its office says otherwise: every so many km or months, whichever comes first. */
export const SERVICE_USUAL: Record<VehicleClass, { everyKm?: number; everyMonths: number }> = {
  bike: { everyMonths: 3 },
  motorcycle: { everyKm: 3000, everyMonths: 3 },
  tuktuk: { everyKm: 5000, everyMonths: 3 },
  car: { everyKm: 10_000, everyMonths: 6 },
  van: { everyKm: 10_000, everyMonths: 6 },
  bus: { everyKm: 10_000, everyMonths: 6 },
  truck: { everyKm: 15_000, everyMonths: 6 },
};
/** "Due soon": this many days before the day it is due — or a tenth of the km between services before the km, never under 500. */
export const SERVICE_SOON_DAYS = 14;
const SOON_KM_SHARE = 0.1;
const SOON_KM_LEAST = 500;
/** How many services a vehicle's sheet lists. */
const SERVICES_SHOWN = 10;
/** How often the network looks for services coming due, to tell the offices. */
const SERVICE_SWEEP_MS = 60 * 60 * 1000;

/** A service coming due on one of a fleet's vehicles, for its office (NotificationDispatcher). */
export interface VehicleServiceDue {
  fleetDid: string;
  vehicleId: string;
  plate: string;
  state: 'soon' | 'overdue';
  line: string;
  /** 2026-11-27 — the same line as phrases, so the office reads it in its own language. */
  lineSaid?: Said;
  /** Overdue, and the fleet keeps a vehicle overdue for a service off the road. */
  offRoad: boolean;
}

/** How far ahead a vehicle may be booked off the road. */
export const OFF_ROAD_DAYS_AHEAD = 365;

/** What a spell is, as the start of the line a driver and an office read. */
const REASON_WORDS: Record<OffRoadReason, string> = {
  repair: 'In the workshop',
  service: 'In for a service',
  accident: 'Off the road after an accident',
  breakdown: 'Broken down',
  other: 'Off the road',
};

/**
 * A VEHICLE'S UPKEEP (see vehicle-care.types). This part: OFF THE ROAD, AND BACK.
 *
 * Grounding had no way back: once grounded, a vehicle stayed grounded, and the office's only way to keep a truck in the
 * workshop out of a plan was to leave it out of each day's plan by hand. A spell has a reason, a first day and a last
 * one (or none, until it is put back), and the vehicle is back the day after — or the moment somebody says so. It is
 * read where every other reason is (VehicleService.offRoadReasons): a shift does not start in it, a plan for one of its
 * days does not use it, a run is not booked on it, and the driver's list of vehicles says why.
 */
@Injectable()
export class VehicleCareService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly spells = new PersistentMap<string, OffRoadSpell>('vehicle-off-road');
  private readonly readings = new PersistentMap<string, OdometerReading>('vehicle-readings');
  private readonly defects = new PersistentMap<string, VehicleDefect & { photoRef?: string }>('vehicle-defects');
  /** One check per vehicle per day is what a fleet can ask for: vehicleId|day → who, when, and whether it was clean. */
  private readonly checks = new PersistentMap<string, { vehicleId: string; day: string; by: string; byDid: string; at: string; clean: boolean }>('vehicle-checks');
  private readonly settings = new PersistentMap<string, CareSettings>('fleet-care-settings');
  /** A vehicle's own schedule, where its office set one; otherwise its class's usual. */
  private readonly plans = new PersistentMap<string, { everyKm?: number; everyMonths?: number; setBy: string; setAt: string }>('vehicle-service-plans');
  private readonly services = new PersistentMap<string, ServiceRecord & { photoRef?: string }>('vehicle-services');
  /** Which notices went out for a vehicle's present count (its last service, its schedule): each told once. */
  private readonly serviceTold = new PersistentMap<string, { cycle: string; soon?: string; overdue?: string }>('vehicle-service-told');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly vehicles: VehicleService,
    private readonly managers: FleetManagerService,
    private readonly fleet: FleetService,
    private readonly drivers: DriverService,
    private readonly media: MediaService,
    private readonly events: EventBus,
    // Optional so the specs that build this by hand keep working; app.boot.spec is what catches it missing.
    @Optional() private readonly breakdowns?: VehicleBreakdownService,
  ) {
    // Registered here rather than on module start, so a service built by hand in a test reads the same gate.
    this.vehicles.addOffRoadSource(
      (v, at) => this.spellsOn(v.vehicleId, at.day ?? this.todayOf(v, at.now)).map(spellLine),
      (v, at) => this.spellsOn(v.vehicleId, at.day ?? this.todayOf(v, at.now)).map(spellLineSaid),
    );
    // An open safety defect keeps it off the road until the office says otherwise — whatever day is asked about.
    this.vehicles.addOffRoadSource(
      (v) => this.openDefectsOf(v.vehicleId).filter((d) => d.safety).map(defectLine),
      (v) => this.openDefectsOf(v.vehicleId).filter((d) => d.safety).map(defectLineSaid),
    );
    // A service overdue keeps it off the road only where its fleet says so — on the day asked about, so a plan for next
    // week leaves out a truck whose service falls due before then. Anywhere else it is a note on its row.
    this.vehicles.addOffRoadSource(
      (v, at) => {
        if (v.status === 'RETIRED' || !this.enforcesService(v)) return [];
        const due = this.serviceDue(v, at.now, at.day);
        return due.state === 'overdue' ? [due.line] : [];
      },
      (v, at) => {
        if (v.status === 'RETIRED' || !this.enforcesService(v)) return [];
        const due = this.serviceDue(v, at.now, at.day);
        return due.state === 'overdue' ? [serviceLineSaid(due, at.day ?? this.todayOf(v, at.now)) ?? said('refuse.vehicle.offRoadText', { text: due.line })] : [];
      },
    );
    this.vehicles.addNoteSource(
      (v, now) => {
        if (v.status === 'RETIRED') return [];
        const due = this.serviceDue(v, now);
        return due.state === 'soon' || (due.state === 'overdue' && !this.enforcesService(v)) ? [due.line] : [];
      },
      // 2026-12-09 — the same note, said in the reader's language (weakness C).
      (v, now) => {
        if (v.status === 'RETIRED') return [];
        const due = this.serviceDue(v, now);
        return due.state === 'soon' || (due.state === 'overdue' && !this.enforcesService(v)) ? [serviceLineSaid(due, this.todayOf(v, now)) ?? said('refuse.vehicle.offRoadText', { text: due.line })] : [];
      },
    );
  }

  /** A look as the server starts — one restarted more often than hourly would otherwise never look — and every hour. */
  onApplicationBootstrap(): void {
    const look = () => {
      try {
        this.sweepServiceDue();
      } catch {
        // the next pass tries again
      }
    };
    look();
    this.timer = setInterval(look, SERVICE_SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** A vehicle's upkeep, as its owner reads it: why it is off the road said in their language (`say`, 2026-12-09, weakness C). */
  view(vehicleId: string, now: number = Date.now(), say: SayWhy = inEnglish): VehicleCareView {
    const v = this.vehicles.get(vehicleId);
    const today = this.todayOf(v, now);
    return {
      vehicleId: v.vehicleId,
      plate: v.plate,
      today,
      usable: this.vehicles.isUsable(v.vehicleId, now),
      offRoad: [...(v.status === 'GROUNDED' ? [said('vehicle.offRoad.grounded')] : []), ...this.vehicles.offRoadReasonsSaid(v.vehicleId, now)].map(say),
      ...(v.status === 'GROUNDED' ? { grounded: true } : {}),
      ...(v.outOfService ? { outOfService: { reason: v.outOfService.reason, at: v.outOfService.at } } : {}),
      spells: this.liveSpellsOf(v.vehicleId).filter((s) => !s.untilDay || s.untilDay >= today),
      inUse: Boolean(this.fleet.activeForVehicle(v.vehicleId)),
      ...(this.latestReading(v.vehicleId) ? { odometer: this.latestReading(v.vehicleId) } : {}),
      readings: this.readingsOf(v.vehicleId).slice(0, READINGS_SHOWN),
      defects: this.openDefectsOf(v.vehicleId).map(publicDefect),
      decided: this.defectsOf(v.vehicleId).filter((d) => d.status !== 'open').sort((a, b) => (b.decidedAt ?? '').localeCompare(a.decidedAt ?? '')).slice(0, DECIDED_SHOWN).map(publicDefect),
      service: this.serviceDue(v, now),
      services: this.servicesOf(v.vehicleId).slice(0, SERVICES_SHOWN).map(publicService),
      breakdowns: this.breakdowns?.of(v.vehicleId, now) ?? [],
      ...this.lastCheckOf(v.vehicleId),
    };
  }

  /* -------------------------------------------------------------------------- the daily check, defects -- */

  /** A fleet's own rules for its vehicles' upkeep. */
  settingsOf(fleetDid: string): CareSettings {
    this.managers.get(fleetDid);
    return { requireDailyCheck: false, serviceOverdue: 'warn', stickerStarts: true, ...this.settings.get(fleetDid) };
  }

  /** Any of the rules: what is not said stays as it was. */
  setSettings(fleetDid: string, next: Partial<CareSettings>): CareSettings {
    const was = this.settingsOf(fleetDid);
    this.settings.set(fleetDid, {
      requireDailyCheck: next.requireDailyCheck ?? was.requireDailyCheck,
      serviceOverdue: next.serviceOverdue ?? was.serviceOverdue,
      stickerStarts: next.stickerStarts ?? was.stickerStarts,
    });
    return this.settingsOf(fleetDid);
  }

  /**
   * 2026-12-03 — whether the office's bell says a shift was started by a vehicle's sticker off the driver's list. Never
   * throws: asked for any fleet a vehicle names.
   */
  hearsStickerStarts(fleetDid: string): boolean {
    return this.settings.get(fleetDid)?.stickerStarts !== false;
  }

  /** What the driver is asked before a shift in this vehicle — named as picked, or by the QR on its dashboard. */
  checkSheet(driverDid: string, pick: { vehicleId?: string; vehicleQr?: string }, now: number = Date.now()): CheckSheet {
    const v = this.vehicleFor(driverDid, pick);
    const done = this.checks.get(`${v.vehicleId}|${this.todayOf(v, now)}`);
    return {
      vehicleId: v.vehicleId,
      plate: v.plate,
      vehicleClass: v.vehicleClass,
      items: CHECKLIST[v.vehicleClass].map((c) => ({ ...c })),
      ...(done ? { checkedTodayBy: done.by, checkedTodayAt: done.at } : {}),
      required: this.requiresCheck(v),
    };
  }

  /**
   * A DAILY CHECK: every item of the vehicle's class answered, fine or not. A problem says what is wrong, in words or
   * a photograph. Each new problem becomes a defect (one already open for that item is not reported twice); a
   * safety-critical one takes the vehicle off the road. Refused whole, before anything is kept, when an item is missing
   * or answered twice, a problem says nothing, or a photograph is not the driver's own.
   */
  submitCheck(driverDid: string, pick: { vehicleId?: string; vehicleQr?: string }, answers: Array<{ item: CheckItem; ok: boolean; note?: string; photoRef?: string }>, now: number = Date.now(), say: SayWhy = inEnglish): CheckResult {
    const v = this.vehicleFor(driverDid, pick);
    const list = CHECKLIST[v.vehicleClass];
    const asked = new Set(list.map((c) => c.item));
    const seen = new Set<CheckItem>();
    for (const a of answers) {
      if (!asked.has(a.item)) throw refused('INVALID_INPUT', said('refuse.vehicleCare.aIsNotCheckedFor', { vehicleClass: vehicleClassSaid(v.vehicleClass), item: itemLowerSaid(a.item) }), { field: 'answers' });
      if (seen.has(a.item)) throw refused('INVALID_INPUT', said('refuse.vehicleCare.isAnsweredTwice', { item: itemSaid(a.item) }), { field: 'answers' });
      seen.add(a.item);
      if (!a.ok && !a.note?.trim() && !a.photoRef) throw refused('INVALID_INPUT', said('refuse.vehicleCare.sayWhatIsWrongWithThe', { item: itemLowerSaid(a.item) }), { field: 'answers' });
      if (a.photoRef) this.assertOwnPhoto(a.photoRef, driverDid);
    }
    const missing = list.find((c) => !seen.has(c.item));
    if (missing) throw refused('INVALID_INPUT', said('refuse.vehicleCare.answerEveryItemIsNotAnswered', { item: itemLowerSaid(missing.item) }), { field: 'answers' });

    const by = this.drivers.get(driverDid).displayName;
    const open = this.openDefectsOf(v.vehicleId);
    const found: VehicleDefect[] = [];
    const alreadyOpen: VehicleDefect[] = [];
    for (const a of answers.filter((x) => !x.ok)) {
      const existing = open.find((d) => d.item === a.item);
      if (existing) {
        alreadyOpen.push(publicDefect(existing));
        continue;
      }
      const safety = list.find((c) => c.item === a.item)!.safety;
      found.push(this.keepDefect(v, { item: a.item, note: a.note, photoRef: a.photoRef, safety, by, byDid: driverDid, found: 'check' }, now));
    }
    const checkId = `${v.vehicleId}|${this.todayOf(v, now)}`;
    this.checks.set(checkId, { vehicleId: v.vehicleId, day: this.todayOf(v, now), by, byDid: driverDid, at: new Date(now).toISOString(), clean: found.length === 0 && alreadyOpen.length === 0 });
    return { checkId, clean: found.length === 0 && alreadyOpen.length === 0, found, alreadyOpen, usable: this.vehicles.isUsable(v.vehicleId, now), offRoad: this.vehicles.offRoadReasonsSaid(v.vehicleId, now).map(say) };
  }

  /**
   * A DEFECT REPORTED AT ANY TIME — on the road, at the end of a day — by a driver of the vehicle or its office. The
   * one who reports it says whether it is safe to drive: not safe takes the vehicle off the road. The same item already
   * open is not reported twice.
   */
  reportDefect(vehicleId: string, who: { by: string; byDid?: string }, input: { item: DefectItem; note: string; photoRef?: string; safe: boolean }, now: number = Date.now()): VehicleDefect {
    const v = this.vehicles.get(vehicleId);
    if (!input.note?.trim()) throw refused('INVALID_INPUT', said('refuse.vehicleCare.sayWhatIsWrong'), { field: 'note' });
    if (input.photoRef && who.byDid) this.assertOwnPhoto(input.photoRef, who.byDid);
    const existing = this.openDefectsOf(vehicleId).find((d) => d.item === input.item && input.item !== 'other');
    if (existing) throw refused('INVALID_STATE', said('refuse.vehicleCare.onIsAlreadyReportedThe', { item: itemSaid(input.item), plate: v.plate, by: existing.reportedBy, day: dayShown(dayWords(existing.reportedAt.slice(0, 10)), existing.reportedAt.slice(0, 10)) }));
    return this.keepDefect(v, { item: input.item, note: input.note, photoRef: input.photoRef, safety: !input.safe, by: who.by, byDid: who.byDid, found: 'report' }, now);
  }

  /**
   * The office's word on a defect: FIXED, or CLEARED — safe to drive as it is. Either takes it off the list of what
   * keeps the vehicle off the road, and either needs a reason in words. The driver who reported it is told.
   */
  decideDefect(vehicleId: string, defectId: string, decision: 'fixed' | 'cleared', note: string, by: string, now: number = Date.now()): VehicleCareView {
    const d = this.defects.get(defectId);
    if (!d || d.vehicleId !== vehicleId) throw refused('NOT_FOUND', said('refuse.vehicleCare.noSuchDefectOnThis'));
    if (d.status !== 'open') throw refused('INVALID_STATE', said('refuse.vehicleCare.thatDefectHasAlreadyBeen'));
    if (!note?.trim()) throw refused('INVALID_INPUT', said(decision === 'fixed' ? 'refuse.vehicleCare.sayWhatWasDone' : 'refuse.vehicleCare.sayWhyItIsSafeTo'), { field: 'note' });
    const decided = { ...d, status: decision, decidedBy: by, decidedAt: new Date(now).toISOString(), decisionNote: note.trim() } as VehicleDefect & { photoRef?: string };
    this.defects.set(defectId, decided);
    const v = this.vehicles.get(vehicleId);
    void this.events.publish(GlosEvent.Pudo.VehicleDefectDecided, { plate: v.plate, defect: publicDefect(decided) } satisfies VehicleDefectDecided, { source: 'pudo' }).catch(() => undefined);
    return this.view(vehicleId, now);
  }

  /**
   * Whether this driver may start a shift in this vehicle as far as its check goes: a fleet that asks for a daily
   * check, and none today, is a refusal in words. Nothing for a vehicle whose fleet does not ask, or a courier's own.
   */
  checkBlocker(vehicleId: string, now: number = Date.now()): string | undefined {
    const s = this.checkBlockerSaid(vehicleId, now);
    return s ? sayEnglish(s) : undefined;
  }

  /** The same refusal as a phrase, for the app to be told in its own language. */
  checkBlockerSaid(vehicleId: string, now: number = Date.now()): Said | undefined {
    const v = this.vehicles.get(vehicleId);
    if (!this.requiresCheck(v)) return undefined;
    if (this.checks.get(`${v.vehicleId}|${this.todayOf(v, now)}`)) return undefined;
    return said('refuse.vehicleCare.checkFirstAsksForADaily', { plate: v.plate, company: this.managers.get(v.managerDid!).companyName });
  }

  /** The photograph of a defect, for the vehicle's owner — the upkeep routes decide who that is. */
  defectPhoto(vehicleId: string, defectId: string, variant: 'full' | 'thumb'): { bytes: Buffer; contentType: string } {
    const d = this.defects.get(defectId);
    if (!d || d.vehicleId !== vehicleId || !d.photoRef) throw refused('NOT_FOUND', said('refuse.vehicleCare.noPhotographForThisDefect'));
    return this.media.blob(d.photoRef, variant);
  }

  /** The vehicle a driver may check or report on: their fleet's, or their own. */
  private vehicleFor(driverDid: string, pick: { vehicleId?: string; vehicleQr?: string }): Vehicle {
    const v = pick.vehicleId ? this.vehicles.get(pick.vehicleId) : pick.vehicleQr ? this.vehicles.byQr(pick.vehicleQr) : undefined;
    if (!v) throw refused('NOT_FOUND', said(pick.vehicleQr ? 'refuse.vehicleCare.noVehicleHasThatQr' : 'refuse.vehicleCare.nameTheVehiclePickIt'));
    const driver = this.drivers.get(driverDid);
    const theirs = (v.managerDid && driver.managerDid === v.managerDid) || v.ownerDriverDid === driverDid;
    if (!theirs) throw refused('FORBIDDEN', said('refuse.vehicleCare.isNotAVehicleYou', { plate: v.plate }));
    return v;
  }

  private requiresCheck(v: Vehicle): boolean {
    return Boolean(v.managerDid && this.settings.get(v.managerDid)?.requireDailyCheck);
  }

  private assertOwnPhoto(photoRef: string, ownerDid: string): void {
    const ref = this.media.get(photoRef);
    if (!ref || ref.ownerDid !== ownerDid || ref.status !== 'active' || (ref.link && ref.link.type !== 'vehicle')) throw refused('INVALID_INPUT', said('refuse.vehicleCare.thatPhotographIsNotOne'), { field: 'photoRef' });
  }

  private keepDefect(v: Vehicle, d: { item: DefectItem; note?: string; photoRef?: string; safety: boolean; by: string; byDid?: string; found: 'check' | 'report' }, now: number): VehicleDefect {
    const note = d.note?.trim();
    const defect: VehicleDefect & { photoRef?: string } = {
      defectId: `dft_${randomBytes(6).toString('hex')}`,
      vehicleId: v.vehicleId,
      item: d.item,
      ...(note ? { note } : {}),
      safety: d.safety,
      reportedBy: d.by,
      ...(d.byDid ? { reportedByDid: d.byDid } : {}),
      reportedAt: new Date(now).toISOString(),
      found: d.found,
      status: 'open',
    };
    // The photograph becomes the vehicle's record: attached to it, kept with it, no longer the uploader's to delete.
    if (d.photoRef && d.byDid && this.media.adopt(d.photoRef, d.byDid, { type: 'vehicle', id: v.vehicleId }, 'defect')) {
      defect.photoRef = d.photoRef;
      defect.hasPhoto = true;
    }
    this.defects.set(defect.defectId, defect);
    void this.events.publish(GlosEvent.Pudo.VehicleDefectReported, { ...(v.managerDid ? { fleetDid: v.managerDid } : {}), plate: v.plate, defect: publicDefect(defect) } satisfies VehicleDefectReported, { source: 'pudo' }).catch(() => undefined);
    return publicDefect(defect);
  }

  private defectsOf(vehicleId: string): Array<VehicleDefect & { photoRef?: string }> {
    return [...this.defects.values()].filter((d) => d.vehicleId === vehicleId);
  }

  private openDefectsOf(vehicleId: string): Array<VehicleDefect & { photoRef?: string }> {
    return this.defectsOf(vehicleId)
      .filter((d) => d.status === 'open')
      .sort((a, b) => Number(b.safety) - Number(a.safety) || a.reportedAt.localeCompare(b.reportedAt));
  }

  private lastCheckOf(vehicleId: string): { lastCheckBy?: string; lastCheckAt?: string; lastCheckClean?: boolean } {
    const last = [...this.checks.values()].filter((c) => c.vehicleId === vehicleId).sort((a, b) => b.at.localeCompare(a.at))[0];
    return last ? { lastCheckBy: last.by, lastCheckAt: last.at, lastCheckClean: last.clean } : {};
  }

  /**
   * HOW A BREAKDOWN ENDED: back on the road, or into the workshop — which keeps it off the road as a repair from today,
   * until the day said or until put back. Refused before anything is written, the workshop's spell included.
   */
  resolveBreakdown(vehicleId: string, breakdownId: string, input: { outcome: 'back_on_road' | 'workshop'; note: string; untilDay?: string }, by: string, now: number = Date.now()): VehicleCareView {
    if (!this.breakdowns) throw refused('INVALID_STATE', said('refuse.vehicleCare.breakdownsAreNotKeptHere'));
    this.breakdowns.assertResolvable(vehicleId, breakdownId, input.note);
    if (input.outcome === 'workshop') this.takeOffRoad(vehicleId, { reason: 'repair', note: input.note.trim(), ...(input.untilDay ? { untilDay: input.untilDay } : {}) }, by, now);
    this.breakdowns.resolve(vehicleId, breakdownId, input.outcome, input.note, by, now);
    return this.view(vehicleId, now);
  }

  /* ------------------------------------------------------------------------------------- services -- */

  /**
   * WHEN THE NEXT SERVICE IS DUE: so many months after the last service, or so many km — whichever comes first. With no
   * service recorded the count runs from when the vehicle was registered, and from its first reading. The km driven are
   * added reading by reading, so a new meter (which starts lower) does not lose the count. "Soon" is a fortnight before
   * the day, or a tenth of the km between services before the km.
   */
  serviceDue(v: Vehicle, now: number, day?: string): ServiceDueView {
    const stored = this.plans.get(v.vehicleId);
    const usual = SERVICE_USUAL[v.vehicleClass];
    const plan: ServicePlanView = stored
      ? { ...(stored.everyKm ? { everyKm: stored.everyKm } : {}), ...(stored.everyMonths ? { everyMonths: stored.everyMonths } : {}), source: 'office' }
      : { ...(usual.everyKm ? { everyKm: usual.everyKm } : {}), everyMonths: usual.everyMonths, source: 'class' };
    const today = day ?? this.todayOf(v, now);
    const last = this.servicesOf(v.vehicleId).find((s) => s.what === 'service');
    const from = last ? 'service' : 'registered';
    const baseDay = last?.day ?? this.todayOf(v, Date.parse(v.createdAt));
    const dueDay = plan.everyMonths ? addMonths(baseDay, plan.everyMonths) : undefined;

    // The km driven since the base, reading by reading after it; a new meter adds nothing on the day it is fitted.
    const ascending = this.readingsOf(v.vehicleId).reverse();
    let baseKm = last?.km;
    let after = ascending;
    // Readings the same day as the service count when they are at or past its km (taken after it), or a new meter.
    if (last) after = ascending.filter((r) => this.dayOf(v, r.at) > last.day || (this.dayOf(v, r.at) === last.day && baseKm !== undefined && (r.newMeter || r.km >= baseKm)));
    if (baseKm === undefined) {
      const first = last ? ascending.find((r) => this.dayOf(v, r.at) >= last.day) : ascending[0];
      baseKm = first?.km;
      after = first ? ascending.slice(ascending.indexOf(first) + 1) : [];
    }
    const currentKm = this.latestReading(v.vehicleId)?.km;
    let dueKm: number | undefined;
    if (plan.everyKm && baseKm !== undefined && currentKm === undefined) dueKm = baseKm + plan.everyKm;
    if (plan.everyKm && baseKm !== undefined && currentKm !== undefined) {
      let driven = 0;
      let prev = baseKm;
      for (const r of after) {
        if (!r.newMeter) driven += Math.max(0, r.km - prev);
        prev = r.km;
      }
      dueKm = currentKm + plan.everyKm - driven;
    }

    const soonKm = plan.everyKm ? Math.max(SOON_KM_LEAST, Math.round(plan.everyKm * SOON_KM_SHARE)) : 0;
    const kmLeft = dueKm !== undefined && currentKm !== undefined ? dueKm - currentKm : undefined;
    const lateByDay = dueDay !== undefined && today > dueDay;
    const lateByKm = kmLeft !== undefined && kmLeft <= 0;
    const state: ServiceDueView['state'] =
      lateByDay || lateByKm ? 'overdue' : (dueDay && today >= addDays(dueDay, -SERVICE_SOON_DAYS)) || (kmLeft !== undefined && kmLeft <= soonKm) ? 'soon' : dueDay || dueKm !== undefined ? 'ok' : 'unknown';

    const by = [dueDay ? `by ${dayWords(dueDay)}` : '', dueKm !== undefined ? `at ${kmWords(dueKm)} km` : ''].filter(Boolean);
    const when = by.join(' or ') + (by.length > 1 ? ', whichever comes first' : '');
    const line =
      state === 'overdue'
        ? lateByDay
          ? `Service overdue: it was due by ${dayWords(dueDay!)}`
          : `Service overdue: it was due at ${kmWords(dueKm!)} km, and reads ${kmWords(currentKm!)} km`
        : state === 'soon'
          ? `Service due soon: ${when}${kmLeft !== undefined ? ` (it reads ${kmWords(currentKm!)} km)` : ''}`
          : state === 'ok'
            ? `Next service ${when}`
            : `Serviced every ${kmWords(plan.everyKm ?? 0)} km — no odometer reading yet to count from`;
    return { plan, ...(dueDay ? { dueDay } : {}), ...(dueKm !== undefined ? { dueKm } : {}), ...(currentKm !== undefined ? { currentKm } : {}), state, line, from, fromDay: baseDay };
  }

  /** How often this vehicle is serviced — or back to its class's usual. Either or both of km and months. */
  setServicePlan(vehicleId: string, input: { everyKm?: number; everyMonths?: number; useClassUsual?: boolean }, by: string, now: number = Date.now()): VehicleCareView {
    this.vehicles.get(vehicleId);
    if (input.useClassUsual) {
      this.plans.delete(vehicleId);
      return this.view(vehicleId, now);
    }
    if (!input.everyKm && !input.everyMonths) throw refused('INVALID_INPUT', said('refuse.vehicleCare.sayHowOftenEverySo'));
    this.plans.set(vehicleId, { ...(input.everyKm ? { everyKm: input.everyKm } : {}), ...(input.everyMonths ? { everyMonths: input.everyMonths } : {}), setBy: by, setAt: new Date(now).toISOString() });
    return this.view(vehicleId, now);
  }

  /**
   * WHAT WAS DONE TO IT: a service, a repair, tyres, an inspection — on a day already past or today, with the odometer
   * then, the workshop and its job card. A km that cannot be — fewer than a reading before that day, more than one after
   * it — is refused before anything is kept. A service recorded for today with a higher km is also today's reading.
   * Only a SERVICE starts the count to the next one again. Never a price, never a part.
   */
  recordService(vehicleId: string, input: { day: string; what: ServiceKind; km?: number; workshop?: string; note?: string; photoRef?: string }, who: { by: string; byDid?: string }, now: number = Date.now()): VehicleCareView {
    const v = this.vehicles.get(vehicleId);
    if (v.status === 'RETIRED') throw refused('INVALID_STATE', said('refuse.vehicleCare.isRetiredNothingMoreIs', { plate: v.plate }));
    const today = this.todayOf(v, now);
    if (!isDay(input.day)) throw refused('INVALID_INPUT', said('refuse.vehicleCare.aDayIsYyyyMm'), { field: 'day' });
    if (input.day > today) throw refused('INVALID_INPUT', said('refuse.vehicleCare.aServiceIsRecordedOnce'), { field: 'day' });
    if (input.km !== undefined) {
      const rs = this.readingsOf(vehicleId);
      const before = rs.find((r) => this.dayOf(v, r.at) < input.day);
      const next = [...rs].reverse().find((r) => this.dayOf(v, r.at) > input.day);
      if (before && input.km < before.km) throw refused('INVALID_INPUT', said('refuse.vehicleCare.readKmOnAServiceAfter', { plate: v.plate, km: numberShown(kmWords(before.km), before.km), day: dayShown(dayWords(this.dayOf(v, before.at)), this.dayOf(v, before.at)) }), { field: 'km' });
      if (next && !next.newMeter && input.km > next.km) throw refused('INVALID_INPUT', said('refuse.vehicleCare.readKmOnAServiceBefore', { plate: v.plate, km: numberShown(kmWords(next.km), next.km), day: dayShown(dayWords(this.dayOf(v, next.at)), this.dayOf(v, next.at)) }), { field: 'km' });
    }
    if (input.photoRef && who.byDid) this.assertOwnPhoto(input.photoRef, who.byDid);
    const workshop = input.workshop?.trim();
    const note = input.note?.trim();
    const record: ServiceRecord & { photoRef?: string } = {
      recordId: `svc_${randomBytes(6).toString('hex')}`,
      vehicleId,
      day: input.day,
      what: input.what,
      ...(input.km !== undefined ? { km: input.km } : {}),
      ...(workshop ? { workshop } : {}),
      ...(note ? { note } : {}),
      by: who.by,
      at: new Date(now).toISOString(),
    };
    // The job card becomes the vehicle's record: attached to it, kept with it, no longer the uploader's to delete.
    if (input.photoRef && who.byDid && this.media.adopt(input.photoRef, who.byDid, { type: 'vehicle', id: vehicleId }, 'job_card')) {
      record.photoRef = input.photoRef;
      record.hasPhoto = true;
    }
    this.services.set(record.recordId, record);
    const latest = this.latestReading(vehicleId);
    if (input.km !== undefined && input.day === today && (!latest || input.km > latest.km)) this.recordReading(vehicleId, input.km, { by: who.by, ...(who.byDid ? { byDid: who.byDid } : {}), source: 'office' }, now);
    return this.view(vehicleId, now);
  }

  /** A job card's photograph, for the vehicle's owner — the upkeep routes decide who that is. */
  servicePhoto(vehicleId: string, recordId: string, variant: 'full' | 'thumb'): { bytes: Buffer; contentType: string } {
    const s = this.services.get(recordId);
    if (!s || s.vehicleId !== vehicleId || !s.photoRef) throw refused('NOT_FOUND', said('refuse.vehicleCare.noJobCardForThis'));
    return this.media.blob(s.photoRef, variant);
  }

  /**
   * TELL THE OFFICE, ONCE: a fleet's vehicle whose service comes due soon, and again when it is overdue. Told once each
   * for the present count — a service recorded, or a schedule changed, starts a new one. Run every hour; a test calls it.
   */
  sweepServiceDue(now: number = Date.now()): VehicleServiceDue[] {
    const told: VehicleServiceDue[] = [];
    for (const v of this.vehicles.list()) {
      if (!v.managerDid || v.status === 'RETIRED') continue;
      const due = this.serviceDue(v, now);
      if (due.state !== 'soon' && due.state !== 'overdue') continue;
      const plan = this.plans.get(v.vehicleId);
      const cycle = `${this.servicesOf(v.vehicleId).find((s) => s.what === 'service')?.recordId ?? 'registered'}|${plan?.everyKm ?? ''}|${plan?.everyMonths ?? ''}`;
      const was = this.serviceTold.get(v.vehicleId);
      const mark = was?.cycle === cycle ? was : { cycle };
      if (mark[due.state]) continue;
      this.serviceTold.set(v.vehicleId, { ...mark, [due.state]: new Date(now).toISOString() });
      const lineSaid = serviceLineSaid(due, this.todayOf(v, now));
      const notice: VehicleServiceDue = { fleetDid: v.managerDid, vehicleId: v.vehicleId, plate: v.plate, state: due.state, line: due.line, ...(lineSaid ? { lineSaid } : {}), offRoad: due.state === 'overdue' && this.enforcesService(v) };
      void this.events.publish(GlosEvent.Pudo.VehicleServiceDue, notice, { source: 'pudo' }).catch(() => undefined);
      told.push(notice);
    }
    return told;
  }

  private enforcesService(v: Vehicle): boolean {
    return Boolean(v.managerDid && this.settings.get(v.managerDid)?.serviceOverdue === 'off_road');
  }

  /** Newest first: by the day it was done, then by when it was recorded. */
  private servicesOf(vehicleId: string): Array<ServiceRecord & { photoRef?: string }> {
    return [...this.services.values()].filter((s) => s.vehicleId === vehicleId).sort((a, b) => b.day.localeCompare(a.day) || b.at.localeCompare(a.at));
  }

  /** The owner's day a moment fell on. */
  private dayOf(v: Vehicle, iso: string): string {
    return this.todayOf(v, Date.parse(iso));
  }

  /* ---------------------------------------------------------------------------------------- readings -- */

  /**
   * Is this reading one that can be kept? Asked BEFORE a shift starts on it, so a slip is refused with nothing written.
   * Lower than the last is refused — unless the office records a new meter.
   */
  checkReading(vehicleId: string, km: number, newMeter = false): void {
    const v = this.vehicles.get(vehicleId);
    if (!Number.isInteger(km) || km < 0) throw refused('INVALID_INPUT', said('refuse.vehicleCare.anOdometerReadingIsWhole'), { field: 'odometerKm' });
    const last = this.latestReading(vehicleId);
    if (last && km < last.km && !newMeter) {
      throw refused('INVALID_INPUT', said('refuse.vehicleCare.sLastReadingWasKmA', { plate: v.plate, km: numberShown(last.km.toLocaleString('en-GB'), last.km) }), { field: 'odometerKm' });
    }
  }

  /** Keep a reading, checked first. A jump bigger than the vehicle could have driven since the last is kept, and said to be doubtful. */
  recordReading(vehicleId: string, km: number, who: { by: string; byDid?: string; source: ReadingSource; newMeter?: boolean }, now: number = Date.now()): OdometerReading {
    this.checkReading(vehicleId, km, who.newMeter);
    const last = this.latestReading(vehicleId);
    const doubtful = !who.newMeter && last ? jumpWords(last, km, now) : undefined;
    const reading: OdometerReading = {
      readingId: `odo_${randomBytes(6).toString('hex')}`,
      vehicleId,
      km,
      at: new Date(now).toISOString(),
      source: who.source,
      by: who.by,
      ...(who.byDid ? { byDid: who.byDid } : {}),
      ...(who.newMeter ? { newMeter: true } : {}),
      ...(doubtful ? { doubtful } : {}),
    };
    this.readings.set(reading.readingId, reading);
    return reading;
  }

  /**
   * A reading given as a shift ENDED. Never in the way of ending it — an end can be sent from an outbox long after the
   * phone lost signal, and a shift that would not end over a typing slip is a driver who cannot go home. A reading that
   * cannot be kept is not kept, and the answer says why.
   */
  recordEndReading(vehicleId: string, km: number, who: { by: string; byDid?: string }, now: number = Date.now(), say: SayWhy = inEnglish): EndReadingResult {
    try {
      const r = this.recordReading(vehicleId, km, { ...who, source: 'shift_end' }, now);
      return { kept: true, ...(r.doubtful ? { doubtful: r.doubtful } : {}) };
    } catch (err) {
      // Said in the driver's language (`say`, from the controller); an internal fault never as its message.
      return { kept: false, why: say(whyOf(err, said('refuse.vehicleCare.readingNotKept'))) };
    }
  }

  /**
   * Kilometres driven on these days, from the readings given on them: reading by reading, a new meter adding nothing on
   * the day it is fitted. Nothing when fewer than two readings were given — never a guess.
   */
  drivenOn(vehicleId: string, days: ReadonlySet<string>, dayOf: (iso: string) => string): number | undefined {
    const within = this.readingsOf(vehicleId).reverse().filter((r) => days.has(dayOf(r.at)));
    if (within.length < 2) return undefined;
    let km = 0;
    for (let i = 1; i < within.length; i++) if (!within[i].newMeter) km += Math.max(0, within[i].km - within[i - 1].km);
    return km;
  }

  /** Every spell a vehicle was taken off the road for, as days: from its first day to its last — or to the day it was ended. */
  spellSpansOf(vehicleId: string, dayOf: (iso: string) => string): Array<{ from: string; until?: string }> {
    return [...this.spells.values()]
      .filter((s) => s.vehicleId === vehicleId)
      .map((s) => {
        const ended = s.endedAt ? dayOf(s.endedAt) : undefined;
        const until = ended && (!s.untilDay || ended < s.untilDay) ? ended : s.untilDay;
        return { from: s.fromDay, ...(until ? { until } : {}) };
      })
      .filter((s) => !s.until || s.until >= s.from);
  }

  /** The latest reading of a vehicle: what service intervals count from. */
  latestReading(vehicleId: string): OdometerReading | undefined {
    return this.readingsOf(vehicleId)[0];
  }

  private readingsOf(vehicleId: string): OdometerReading[] {
    return [...this.readings.values()].filter((r) => r.vehicleId === vehicleId).sort((a, b) => b.at.localeCompare(a.at) || b.km - a.km);
  }

  /**
   * Take it off the road: why, from which day (today unless said), until which day (or until put back). Refused before
   * anything is kept when the days are wrong, or it is already off the road for any of those days — that spell is the
   * one to end first, so two reasons never argue about the same day.
   */
  takeOffRoad(vehicleId: string, input: { reason: OffRoadReason; note?: string; fromDay?: string; untilDay?: string }, by: string, now: number = Date.now()): VehicleCareView {
    const v = this.vehicles.get(vehicleId);
    if (v.status === 'RETIRED') throw refused('INVALID_STATE', said('refuse.vehicleCare.isRetiredItDoesNot', { plate: v.plate }));
    const today = this.todayOf(v, now);
    const fromDay = input.fromDay ?? today;
    if (!isDay(fromDay) || (input.untilDay !== undefined && !isDay(input.untilDay))) throw refused('INVALID_INPUT', said('refuse.vehicleCare.aDayIsYyyyMm'));
    if (fromDay < today) throw refused('INVALID_INPUT', said('refuse.vehicleCare.aSpellOffTheRoad'), { field: 'fromDay' });
    if (input.untilDay !== undefined && input.untilDay < fromDay) throw refused('INVALID_INPUT', said('refuse.vehicleCare.theLastDayOffThe'), { field: 'untilDay' });
    if ((input.untilDay ?? fromDay) > addDays(today, OFF_ROAD_DAYS_AHEAD)) throw refused('INVALID_INPUT', said('refuse.vehicleCare.aSpellOffTheRoad2', { OFF_ROAD_DAYS_AHEAD }), { field: 'untilDay' });
    const clash = this.liveSpellsOf(vehicleId).find((s) => overlaps(s, fromDay, input.untilDay));
    if (clash) throw refused('INVALID_STATE', said('refuse.vehicleCare.isAlreadyOffTheRoadEnd', { plate: v.plate, span: spanSaid(clash), reason: said(`refuse.vehicleCare.reasonLower.${clash.reason}` as NoticeKey) }));
    const note = input.note?.trim();
    const spell: OffRoadSpell = {
      spellId: `ofr_${randomBytes(6).toString('hex')}`,
      vehicleId,
      reason: input.reason,
      ...(note ? { note } : {}),
      fromDay,
      ...(input.untilDay ? { untilDay: input.untilDay } : {}),
      setBy: by,
      setAt: new Date(now).toISOString(),
    };
    this.spells.set(spell.spellId, spell);
    return this.view(vehicleId, now);
  }

  /** End one spell from this moment — or call it off, when it has not begun. */
  endSpell(vehicleId: string, spellId: string, by: string, now: number = Date.now()): VehicleCareView {
    const spell = this.spells.get(spellId);
    if (!spell || spell.vehicleId !== vehicleId) throw refused('NOT_FOUND', said('refuse.vehicleCare.noSuchSpellOffThe'));
    if (spell.endedAt) throw refused('INVALID_STATE', said('refuse.vehicleCare.thatSpellHasAlreadyEnded'));
    this.spells.set(spellId, { ...spell, endedAt: new Date(now).toISOString(), endedBy: by });
    return this.view(vehicleId, now);
  }

  /** Back on the road NOW: every spell covering today ends, and a vehicle grounded the old way is reinstated. Spells to come stay. */
  backOnTheRoad(vehicleId: string, by: string, now: number = Date.now()): VehicleCareView {
    const v = this.vehicles.get(vehicleId);
    const today = this.todayOf(v, now);
    const current = this.spellsOn(vehicleId, today);
    // 2026-12-09 — out of service by SeeBuyGet staff's order is not the fleet's to end (w2-fleet 1): said so, never "not off the road".
    if (!current.length && v.status !== 'GROUNDED' && v.outOfService) throw refused('INVALID_STATE', said('refuse.vehicleCare.outOfServiceByStaff', { plate: v.plate, reason: v.outOfService.reason }));
    if (!current.length && v.status !== 'GROUNDED') throw refused('INVALID_STATE', said('refuse.vehicleCare.isNotOffTheRoad', { plate: v.plate }));
    for (const s of current) this.spells.set(s.spellId, { ...s, endedAt: new Date(now).toISOString(), endedBy: by });
    this.vehicles.reinstate(vehicleId);
    return this.view(vehicleId, now);
  }

  /** The spells that keep it off the road on a day. */
  private spellsOn(vehicleId: string, day: string): OffRoadSpell[] {
    return this.liveSpellsOf(vehicleId).filter((s) => s.fromDay <= day && (!s.untilDay || day <= s.untilDay));
  }

  private liveSpellsOf(vehicleId: string): OffRoadSpell[] {
    return [...this.spells.values()].filter((s) => s.vehicleId === vehicleId && !s.endedAt).sort((a, b) => a.fromDay.localeCompare(b.fromDay));
  }

  /** Today on the owner's clock: the fleet's for a fleet's vehicle. */
  private todayOf(v: Vehicle, now: number): string {
    return this.managers.todayOf(v.managerDid, now);
  }
}

/** A jump past what the vehicle could drive since the last reading, in words; nothing when it is likely. */
function jumpWords(last: OdometerReading, km: number, now: number): string | undefined {
  const days = Math.max(1, Math.ceil((now - Date.parse(last.at)) / 86_400_000));
  const most = MAX_KM_PER_DAY * days;
  if (km - last.km <= most) return undefined;
  return `${(km - last.km).toLocaleString('en-GB')} km since the last reading — more than ${most.toLocaleString('en-GB')} km in ${days === 1 ? 'a day' : `${days} days`}`;
}

/** A service as it is shown: never the job card's id, only that there is one. */
function publicService(s: ServiceRecord & { photoRef?: string }): ServiceRecord {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { photoRef, ...rest } = s;
  return rest;
}

/** The same day so many months on — the last day of the month when that month is shorter (31 Aug + 6 = 28 Feb). */
function addMonths(day: string, months: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d, last))).toISOString().slice(0, 10);
}

/** A defect as it is shown: never the photograph's id, only that there is one. */
function publicDefect(d: VehicleDefect & { photoRef?: string }): VehicleDefect {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { photoRef, ...rest } = d;
  return rest;
}

/** An open safety defect, as the line every refusal and screen says: "Brakes reported unsafe by Amos K. on 15 Oct 2026: pulling left". */
export function defectLine(d: Pick<VehicleDefect, 'item' | 'reportedBy' | 'reportedAt' | 'note'>): string {
  return `${ITEM_WORDS[d.item]} reported unsafe by ${d.reportedBy} on ${dayWords(d.reportedAt.slice(0, 10))}${d.note ? `: ${d.note}` : ''}`;
}

/** One spell as the line every refusal and screen says: "In the workshop until 17 Oct 2026: brakes". */
export function spellLine(s: Pick<OffRoadSpell, 'reason' | 'untilDay' | 'note'>): string {
  return `${REASON_WORDS[s.reason]}${s.untilDay ? ` until ${dayWords(s.untilDay)}` : ''}${s.note ? `: ${s.note}` : ''}`;
}

/** What a defect is about, as a phrase in the reader's language — at the start of a sentence, and inside one. */
function itemSaid(item: DefectItem): Said {
  return said(`refuse.vehicleCare.item.${item}` as NoticeKey);
}
function itemLowerSaid(item: DefectItem): Said {
  return said(`refuse.vehicleCare.itemLower.${item}` as NoticeKey);
}

/** defectLine as phrases: its English is the line as it was. */
function defectLineSaid(d: Pick<VehicleDefect, 'item' | 'reportedBy' | 'reportedAt' | 'note'>): Said {
  const when = d.reportedAt.slice(0, 10);
  const vars = { item: itemSaid(d.item), by: d.reportedBy, day: dayShown(dayWords(when), when) };
  return d.note ? said('refuse.vehicleCare.defectLineNote', { ...vars, note: d.note }) : said('refuse.vehicleCare.defectLine', vars);
}

/** spellLine as phrases: its English is the line as it was. */
function spellLineSaid(s: Pick<OffRoadSpell, 'reason' | 'untilDay' | 'note'>): Said {
  const reason = said(`refuse.vehicleCare.reason.${s.reason}` as NoticeKey);
  if (s.untilDay) {
    const day = dayShown(dayWords(s.untilDay), s.untilDay);
    return s.note ? said('refuse.vehicleCare.spellUntilNote', { reason, day, note: s.note }) : said('refuse.vehicleCare.spellUntil', { reason, day });
  }
  return s.note ? said('refuse.vehicleCare.spellNote', { reason, note: s.note }) : reason;
}

function spanSaid(s: OffRoadSpell): Said {
  const from = dayShown(dayWords(s.fromDay), s.fromDay);
  return s.untilDay ? said('refuse.vehicleCare.spanRange', { from, until: dayShown(dayWords(s.untilDay), s.untilDay) }) : said('refuse.vehicleCare.spanOpen', { from });
}

function overlaps(s: OffRoadSpell, fromDay: string, untilDay?: string): boolean {
  const endsBefore = untilDay !== undefined && untilDay < s.fromDay;
  const startsAfter = s.untilDay !== undefined && fromDay > s.untilDay;
  return !endsBefore && !startsAfter;
}

function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * 2026-11-27 — A SERVICE'S DUE LINE AS PHRASES, for the notice (the owner: "fix as recommended"): the same words as `line`, a day
 * and kilometres each written the reader's way. Only the states a notice is sent for: due soon, and overdue.
 */
export function serviceLineSaid(due: Pick<ServiceDueView, 'state' | 'dueDay' | 'dueKm' | 'currentKm'>, today: string): Said | undefined {
  const dayOf = (d: string) => dayShown(dayWords(d), d);
  const km = (n: number) => numberShown(kmWords(n), n);
  if (due.state === 'overdue') {
    if (due.dueDay !== undefined && today > due.dueDay) return said('dispatch2.serviceDue.line.overdueDay', { day: dayOf(due.dueDay) });
    if (due.dueKm === undefined || due.currentKm === undefined) return undefined;
    return said('dispatch2.serviceDue.line.overdueKm', { due: km(due.dueKm), km: km(due.currentKm) });
  }
  if (due.state !== 'soon') return undefined;
  const by = [due.dueDay ? said('dispatch2.serviceDue.byDay', { day: dayOf(due.dueDay) }) : undefined, due.dueKm !== undefined ? said('dispatch2.serviceDue.atKm', { km: km(due.dueKm) }) : undefined].filter((x): x is Said => Boolean(x));
  if (!by.length) return undefined;
  const when = by.length > 1 ? said('dispatch2.serviceDue.either', { a: by[0], b: by[1] }) : by[0];
  return due.dueKm !== undefined && due.currentKm !== undefined ? said('dispatch2.serviceDue.line.soonReads', { when, km: km(due.currentKm) }) : said('dispatch2.serviceDue.line.soon', { when });
}
