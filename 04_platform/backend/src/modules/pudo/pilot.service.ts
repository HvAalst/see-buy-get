import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { createHash } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { ParcelService } from './parcel.service';
import { HandoverRecord, PILOT_TARGETS, PilotBoard, PilotTypedShop, PilotWeek, TAKE_IN_MAX_S, TakeInRecord, TYPED_SHOP_MIN, TYPED_SHOP_SHARE, TYPED_SHOPS_SHOWN } from './pilot.types';
import { AgentService } from './agent.service';
import { Parcel } from './pudo.types';
import type { PudoFlag } from './monitor.service';

const DAY = 24 * 3_600_000;
const WEEK = 7 * DAY;
/** Each hour a week that has ended is frozen, if it was not already. Reading the board does the same. */
const SWEEP_MS = 3_600_000;

/**
 * Sunday 00:00 UTC of the week `t` falls in. A week runs Sunday to Saturday (the user, 2026-10-26: "saturday should be
 * the last day of the week"; and for the pilot's weeks, "Sunday to Saturday") — no longer an ISO week, Monday to Sunday.
 */
export function weekStart(t: number): number {
  const d = new Date(t);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - d.getUTCDay());
}

/** A week by its first day, a Sunday: "2026-10-25". */
export function weekName(sunday: number): string {
  return new Date(sunday).toISOString().slice(0, 10);
}

const DAY_WORDS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTH_WORDS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** A week as a sentence says it: "the week of Sunday 25 October 2026". */
export function weekInWords(sunday: number): string {
  const d = new Date(sunday);
  return `the week of ${DAY_WORDS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_WORDS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** When the parcel was taken in at a counter: its intake, or a walk-up's first scan by the shop. Never a mint. */
export function takenInAt(p: Parcel): number | undefined {
  const scan = p.scans.find((s) => s.status === 'At_PUDO' || (s.status === 'CREATED' && Boolean(p.originAgentDid) && s.by === p.originAgentDid));
  return scan ? Date.parse(scan.at) : undefined;
}

/** The middle one, and the one nine in ten are faster than. */
function quantile(sorted: number[], q: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1));
  return sorted[i];
}

const ratio = (a: number, b: number): number | undefined => (b > 0 ? Math.round((a / b) * 10_000) / 10_000 : undefined);

/**
 * THE PILOT, WEEK BY WEEK (pilot.types.ts; the user, 2026-10-18). Two things the network did not keep are kept from now:
 * what each counter handover was due to load against what it scanned, and how long each take-in took at the counter.
 * The rest is read from the parcels. A week that has ended is frozen once, with a fingerprint, and never counted again.
 */
@Injectable()
export class PilotService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(PilotService.name);
  private readonly handovers = new PersistentMap<string, HandoverRecord>('pilot-handovers');
  private readonly takeIns = new PersistentMap<string, TakeInRecord>('pilot-take-ins');
  private readonly weeks = new PersistentMap<string, PilotWeek>('pilot-weeks');
  private timer?: NodeJS.Timeout;

  constructor(
    private readonly parcels: ParcelService,
    @Optional() private readonly agents?: AgentService,
  ) {}

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => {
      try {
        this.freeze();
      } catch (err) {
        this.logger.warn(`freezing pilot weeks failed: ${(err as Error).message}`);
      }
    }, SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** A counter handover: the parcels its manifest expected, the ones scanned onto the bus, the ones left behind. */
  noteHandover(agentDid: string, result: { manifestId: string; expected: string[]; handed: string[]; missed: string[]; driverDid?: string }, now: number = Date.now()): void {
    if (!result.expected.length && !result.handed.length) return;
    this.handovers.set(result.manifestId, { at: new Date(now).toISOString(), agentDid, expected: result.expected.length, handed: result.handed.length, missed: result.missed.length, ...(result.driverDid && result.handed.length ? { driverAsked: true } : {}) });
  }

  /** 2026-12-13 — the driver's answer to a hand-over's sheet: how many of its parcels they said were not with them. Once. */
  noteDriverAnswer(manifestId: string, missing: number, now: number = Date.now()): void {
    const h = this.handovers.get(manifestId);
    if (!h || h.driverAnsweredAt) return;
    this.handovers.set(manifestId, { ...h, driverAnsweredAt: new Date(now).toISOString(), driverMissing: Math.max(0, missing) });
  }

  /**
   * A take-in, timed by the counter's app from the first touch on the form to the parcel taken in. Kept once per parcel
   * (a take-in that waited for a signal is sent again with the same time), and only a plausible one: nothing, or longer
   * than TAKE_IN_MAX_S, is an interrupted take-in, not a slow one.
   */
  noteTakeIn(parcelId: string, agentDid: string, seconds: unknown, now: number = Date.now(), entry?: unknown): void {
    if (this.takeIns.get(parcelId)) return;
    const s = seconds == null ? NaN : Number(seconds);
    const timed = Number.isFinite(s) && s > 0 && s <= TAKE_IN_MAX_S;
    // 2026-12-13 — and how its sticker was read, as the app said: kept even where it was not timed.
    const how = entry === 'scanned' || entry === 'typed' ? entry : undefined;
    if (!timed && !how) return;
    this.takeIns.set(parcelId, { parcelId, agentDid, at: new Date(now).toISOString(), ...(timed ? { seconds: Math.round(s * 10) / 10 } : {}), ...(how ? { entry: how } : {}) });
  }

  /** The week still running (so far), every frozen week newest first, and the compendium's targets. */
  board(now: number = Date.now()): PilotBoard {
    this.freeze(now);
    const sunday = weekStart(now);
    return {
      thisWeek: this.compute(sunday, now, false),
      weeks: [...this.weeks.values()].sort((a, b) => b.from.localeCompare(a.from)),
      targets: {
        handshake: PILOT_TARGETS.handshake.target,
        handshakeWarn: PILOT_TARGETS.handshake.warn,
        loss: PILOT_TARGETS.loss.target,
        lossWarn: PILOT_TARGETS.loss.warn,
        takeInSeconds: PILOT_TARGETS.takeInSeconds.target,
        takeInWarnSeconds: PILOT_TARGETS.takeInSeconds.warn,
        retention: PILOT_TARGETS.retention.target,
        retentionAtWeek: PILOT_TARGETS.retention.atWeek,
      },
    };
  }

  /**
   * THE MONDAY REVIEW (the user, 2026-10-18: "a case per number"). The Playbook: "Run these every Monday morning. Anything
   * off-target gets a name attached to it before lunch." For the week that ended last, each number off its target is a
   * flag — so a case in Cases, high severity (escalated when nobody has it in four hours) — for the seven days after it
   * ended. Off target is past the target, not only past the warning line. Retention is judged from its week on.
   */
  offTarget(now: number = Date.now()): PudoFlag[] {
    this.freeze(now);
    const last = this.weeks.get(weekName(weekStart(now) - WEEK));
    if (!last) return [];
    const flags: PudoFlag[] = [];
    const say = (metric: string, detail: string) => flags.push({ type: 'Pilot_Off_Target', subject: `${last.week}:${metric}`, detail, ageHours: Math.max(0, Math.round((now - Date.parse(last.to)) / 3_600_000)) });
    const pct = (r: number) => `${Math.round(r * 1000) / 10}%`;
    const inWeek = weekInWords(Date.parse(last.from));
    const tg = PILOT_TARGETS;
    const h = last.handshake;
    if (h.rate !== undefined && h.rate < tg.handshake.target) say('handshake', `Handshake ${pct(h.rate)} in ${inWeek}, target ${pct(tg.handshake.target)}: ${h.handed} scanned onto a bus, ${h.missed} left behind`);
    const l = last.loss;
    if (l.rate !== undefined && l.rate >= tg.loss.target) say('loss', `Lost or damaged ${pct(l.rate)} in ${inWeek}, target under ${pct(tg.loss.target)}: ${l.lost} lost, ${l.damaged} damaged, of ${l.takenIn} taken in`);
    const ti = last.takeIn;
    if (ti.medianSeconds !== undefined && ti.medianSeconds >= tg.takeInSeconds.target) say('take-in', `Take-in time ${ti.medianSeconds} s in ${inWeek}, target under ${tg.takeInSeconds.target} s: the median of ${ti.timed} timed`);
    const r = last.retention;
    if (r && r.rate !== undefined && r.pilotWeek >= tg.retention.atWeek && r.rate < tg.retention.target) say('retention', `Original shops working ${pct(r.rate)} in ${inWeek} (week ${r.pilotWeek} of the pilot), target ${pct(tg.retention.target)}: ${r.active} of ${r.original}`);
    return flags;
  }

  /** Every week that has ended since the pilot's first, frozen if it was not. A frozen week is never counted again. */
  freeze(now: number = Date.now()): number {
    const first = this.firstWeek();
    if (first === undefined) return 0;
    let made = 0;
    for (let sunday = first; sunday + WEEK <= now; sunday += WEEK) {
      const key = weekName(sunday);
      if (this.weeks.get(key)) continue;
      const week = this.compute(sunday, sunday + WEEK, true, now);
      this.weeks.set(key, week);
      made += 1;
    }
    return made;
  }

  /** The Sunday that began the week the first parcel was taken in at a counter: week 1 of the pilot. */
  private firstWeek(): number | undefined {
    let first: number | undefined;
    // 2026-11-13 — a parcel made in test mode is counted in no report (T5).
    for (const p of this.parcels.list().filter((x) => !x.test)) {
      const t = takenInAt(p);
      if (t !== undefined && (first === undefined || t < first)) first = t;
    }
    // The first parcel of all may be archived by now (2026-11-29): its time is kept, worked out once.
    const old = this.parcels.archivedSummary('first-taken-in', (parcels) => {
      let t0: number | undefined;
      for (const p of parcels) {
        const t = p.test ? undefined : takenInAt(p);
        if (t !== undefined && (t0 === undefined || t < t0)) t0 = t;
      }
      return t0;
    });
    if (old !== undefined && (first === undefined || old < first)) first = old;
    return first === undefined ? undefined : weekStart(first);
  }

  private compute(from: number, to: number, frozen: boolean, now: number = to): PilotWeek {
    const within = (iso?: string) => {
      if (!iso) return false;
      const t = Date.parse(iso);
      return t >= from && t < to;
    };
    const parcels = this.parcels.list().filter((p) => !p.test);

    let handed = 0;
    let missed = 0;
    // 2026-12-13 — the drivers' answers to the week's sheets, counted by the week the hand-over was in.
    let driverAsked = 0;
    let driverConfirmed = 0;
    let driverSaidMissing = 0;
    const short = new Map<string, { sheets: number; parcels: number }>();
    for (const h of this.handovers.values()) {
      if (!within(h.at)) continue;
      handed += h.handed;
      missed += h.missed;
      if (h.driverAsked) driverAsked += 1;
      if (h.driverAnsweredAt && !h.driverMissing) driverConfirmed += 1;
      if (h.driverMissing) {
        driverSaidMissing += h.driverMissing;
        const s = short.get(h.agentDid) ?? { sheets: 0, parcels: 0 };
        s.sheets += 1;
        s.parcels += h.driverMissing;
        short.set(h.agentDid, s);
      }
    }
    const shortShops = [...short.entries()]
      .sort((a, b) => b[1].parcels - a[1].parcels || b[1].sheets - a[1].sheets || a[0].localeCompare(b[0]))
      .slice(0, TYPED_SHOPS_SHOWN)
      .map(([agentDid, s]) => ({ agentDid, shopName: this.agents?.find(agentDid)?.shopName ?? agentDid, ...s }));
    const answers = driverAsked ? { driverAsked, driverConfirmed, driverSaidMissing, ...(shortShops.length ? { shortShops } : {}) } : {};

    let takenIn = 0;
    let lost = 0;
    let damaged = 0;
    for (const p of parcels) {
      const t = takenInAt(p);
      if (t !== undefined && t >= from && t < to) takenIn += 1;
      // Declared lost this week and not found by the time it was counted: a parcel that turned up is not a loss.
      if (p.lost && within(p.lost.declaredAt) && !(p.lost.foundAt && Date.parse(p.lost.foundAt) <= now)) lost += 1;
      if (p.dispute && within(p.dispute.raisedAt)) damaged += 1;
    }

    const week_ = [...this.takeIns.values()].filter((r) => within(r.at));
    const times = week_
      .map((r) => r.seconds)
      .filter((s): s is number => typeof s === 'number')
      .sort((a, b) => a - b);
    const read = this.howRead(week_);

    const week: PilotWeek = {
      week: weekName(from),
      from: new Date(from).toISOString(),
      to: new Date(frozen ? to : from + WEEK).toISOString(),
      frozen,
      handshake: { handed, missed, ...(ratio(handed, handed + missed) !== undefined ? { rate: ratio(handed, handed + missed) } : {}), ...answers },
      loss: { lost, damaged, takenIn, ...(ratio(lost + damaged, takenIn) !== undefined ? { rate: ratio(lost + damaged, takenIn) } : {}) },
      takeIn: { timed: times.length, ...(times.length ? { medianSeconds: quantile(times, 0.5), p90Seconds: quantile(times, 0.9) } : {}), ...read },
      ...this.retention(parcels, from, to),
    };
    if (!frozen) return week;
    const frozenAt = new Date(now).toISOString();
    return { ...week, frozenAt, sha256: createHash('sha256').update(JSON.stringify(week)).digest('hex') };
  }

  /**
   * 2026-12-13 — HOW THE WEEK'S STICKERS WERE READ (the counter reviewed by common practice): how many the app said, how many of
   * them were typed by hand, and the few shops typing the most, to be followed up. Absent where no app said.
   */
  private howRead(records: TakeInRecord[]): { entries?: number; typed?: number; typedShops?: PilotTypedShop[] } {
    const said = records.filter((r) => r.entry);
    if (!said.length) return {};
    const byShop = new Map<string, { entries: number; typed: number }>();
    for (const r of said) {
      const s = byShop.get(r.agentDid) ?? { entries: 0, typed: 0 };
      s.entries += 1;
      if (r.entry === 'typed') s.typed += 1;
      byShop.set(r.agentDid, s);
    }
    const typedShops = [...byShop.entries()]
      .filter(([, s]) => s.entries >= TYPED_SHOP_MIN && s.typed / s.entries >= TYPED_SHOP_SHARE)
      .sort((a, b) => b[1].typed / b[1].entries - a[1].typed / a[1].entries || b[1].typed - a[1].typed || a[0].localeCompare(b[0]))
      .slice(0, TYPED_SHOPS_SHOWN)
      .map(([agentDid, s]) => ({ agentDid, shopName: this.agents?.find(agentDid)?.shopName ?? agentDid, entries: s.entries, typed: s.typed }));
    return { entries: said.length, typed: said.filter((r) => r.entry === 'typed').length, ...(typedShops.length ? { typedShops } : {}) };
  }

  /** Of the shops that worked a counter in the pilot's first week, how many worked one in this week. */
  private retention(parcels: Parcel[], from: number, to: number): Pick<PilotWeek, 'retention'> {
    const first = this.firstWeek();
    if (first === undefined || from < first) return {};
    const original = this.shopsWorking(parcels, first, first + WEEK);
    const now = from === first ? original : this.shopsWorking(parcels, from, to);
    const active = [...original].filter((shop) => now.has(shop)).length;
    return { retention: { pilotWeek: 1 + Math.round((from - first) / WEEK), original: original.size, active, ...(ratio(active, original.size) !== undefined ? { rate: ratio(active, original.size) } : {}) } };
  }

  /**
   * The shops that did counter work between `from` and `to`: a scan the shop itself signed, on a parcel it took in or was
   * to hand out — taking in, receiving, shelving, handing out. A hub's, a driver's or the network's own scans of the same
   * parcel are not the shop working.
   */
  private shopsWorking(parcels: Parcel[], from: number, to: number): Set<string> {
    const shops = new Set<string>();
    for (const p of parcels) {
      for (const s of p.scans) {
        if (s.by !== p.originAgentDid && s.by !== p.destAgentDid) continue;
        const t = Date.parse(s.at);
        if (t >= from && t < to) shops.add(s.by);
      }
    }
    return shops;
  }
}
