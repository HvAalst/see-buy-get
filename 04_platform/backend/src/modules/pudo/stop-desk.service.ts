import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { isStaffAccount } from '../../foundation/auth/setup-key';
import { holdsEvery } from '../../foundation/auth/staff-countries';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { looksLikePhone, phoneHashesOf } from './console-search.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { FlagCaseService } from './flag-case.service';
import { FleetManagerService } from './fleet-manager.service';
import { FleetService } from './fleet.service';
import { LeftAboardService } from './left-aboard.service';
import { MdpService } from './mdp.service';
import { MediaService } from './media.service';
import { refused } from './notice-words/refuse';
import { dayOfMoment, noticeOf, said, type Said } from './notice-words/say';
import { NotificationService } from './notification.service';
import { ParcelService } from './parcel.service';
import { PersonService } from './person.service';
import { PickupAheadService } from './pickup-ahead.service';
import { NETWORK_JURISDICTION } from './pudo.config';
import { StaffReadService } from './staff-reads.service';
import {
  ANSWER_LEAST,
  ANSWER_PHOTOS_MOST,
  ANSWER_WITHIN,
  ANSWER_WORDS_MOST,
  LOOK_AGAIN_DEFAULT,
  STOP_KEEP_MONTHS,
  STOP_WORDS_LEAST,
  STOP_WORDS_MOST,
  readWho,
  whoOf,
  type MyStop,
  type MyStopView,
  type StopAboard,
  type StopCase,
  type StopDone,
  type StopFound,
  type StopKind,
  type StopPast,
  type StopReach,
  type StopRow,
  type StopSubject,
  type StopThemDto,
  type StopWaiting,
} from './stop-desk.types';
import { ToteService } from './tote.service';
import { VehicleService } from './vehicle.service';

const DAY = 86_400_000;
export const STOP_SWEEP_MS = 60_000;
/** Standing now, in the index of the same name. */
const STANDING = '*';
/** How many of each kind a search shows, and how many stops that are over a list does. */
const FOUND_MOST = 6;
const ENDED_SHOWN = 50;
const PURPOSE = 'stop-desk-call';

const iso = (ms: number): string => new Date(ms).toISOString();
/** The end of the day that many days on: the day somebody is given counts in full. */
const endOfDay = (now: number, days: number): string => `${iso(now + days * DAY).slice(0, 10)}T23:59:59.999Z`;
/** The start of the day that many days on: "we look again on 8 January" is due as 8 January begins. */
const startOfDay = (now: number, days: number): string => `${iso(now + days * DAY).slice(0, 10)}T00:00:00.000Z`;

/** What the record of somebody says of them: their name, their country, and the stop that stands on it. */
interface Subject {
  kind: StopKind;
  id: string;
  name: string;
  line?: string;
  country?: string;
  cannot?: 'closed' | 'notWorking';
  stop?: { reason: string; at: string; by?: string };
}

/**
 * 2027-01-01 — THE STOP DESK (stop-desk.types.ts says how it goes). The stop itself stays where it was, on the record of the shop, the hub, the
 * driver or the fleet, and every door that refuses new work still asks that. What is kept here is the decision: what it was about, where
 * we knew it from, whether they were heard, when we look again, what they answered, and who looked at that.
 *
 * A stop made or lifted without this desk (the older doors, a closed account) is taken in as it is found: `settle`.
 */
@Injectable()
export class StopDeskService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(StopDeskService.name);
  private readonly stops = new PersistentMap<string, StopCase>('pudo-stop-desk');
  private readonly ofWho = this.stops.indexBy('who', (c) => whoOf(c.kind, c.id));
  private readonly standing = this.stops.indexBy('standing', (c) => (c.ended ? undefined : STANDING));
  private timer?: ReturnType<typeof setInterval>;
  private tidiedAt = 0;

  constructor(
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    private readonly managers: FleetManagerService,
    private readonly fleet: FleetService,
    private readonly dispatch: DispatchService,
    private readonly totes: ToteService,
    private readonly parcels: ParcelService,
    private readonly leftAboard: LeftAboardService,
    private readonly cases: FlagCaseService,
    private readonly notifications: NotificationService,
    private readonly persons: PersonService,
    private readonly reads: StaffReadService,
    private readonly media: MediaService,
    @Optional() private readonly vehicles?: VehicleService,
    @Optional() private readonly ahead?: PickupAheadService,
  ) {
    this.fleet.registerAboard((did) => this.aboardOf(did).length > 0);
  }

  onApplicationBootstrap(): void {
    if (process.env.JEST_WORKER_ID) return;
    this.timer = setInterval(() => this.run(), STOP_SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private run(): void {
    try {
      this.sweep();
    } catch (err) {
      this.logger.warn(`the stops were not looked at: ${(err as Error).message}`);
    }
  }

  /**
   * EVERY MINUTE: a stopped driver who brought everything has their shift ended, and is told. ONCE AN HOUR: stops made by the older doors are
   * taken in, and what is over for thirteen months is forgotten.
   */
  sweep(now: number = Date.now()): void {
    for (const c of [...this.standing.of(STANDING)]) if (c.kind === 'driver') this.broughtAll(c, now);
    if (now - this.tidiedAt < 3_600_000) return;
    this.tidiedAt = now;
    this.takeIn(now);
    const before = new Date(now);
    before.setUTCMonth(before.getUTCMonth() - STOP_KEEP_MONTHS);
    for (const [id, c] of [...this.stops.entries()]) if (c.ended && Date.parse(c.ended.at) < before.getTime()) this.stops.delete(id);
  }

  private broughtAll(c: StopCase, now: number): void {
    const driver = this.drivers.find(c.id);
    if (!driver?.stoppedByStaff?.bringsFirst || this.aboardOf(c.id).length) return;
    const onShift = Boolean(this.fleet.activeForDriver(c.id));
    this.drivers.setBringsFirst(c.id, false);
    if (onShift) this.fleet.endSession(c.id, undefined, 'staffStop');
    this.stops.set(c.stopId, { ...c, broughtAt: iso(now) });
    this.tell(c, said('stopDesk.brought.title'), said(onShift ? 'stopDesk.brought.shiftEnded' : 'stopDesk.brought.body'));
  }

  /* ------------------------------------------------------------------------------------------------- who it can be -- */

  /**
   * SOMEBODY TO STOP, BY THEIR NAME (from three letters, any word of it), their pass or their whole phone number — never part of a number. Of the
   * reader's countries only. A search by a number is noted with what it found, as the console's own search is.
   */
  find(raw: string | undefined, actor: IntrospectionResult | undefined, now: number = Date.now()): StopFound[] {
    const q = String(raw ?? '').trim().slice(0, 80);
    if (q.length < 3) return [];
    // 2027-01-01 — every country is a grant of its own (`*`), and no code of a country: read as one, it reached nowhere.
    const countries = actor && isStaffAccount(actor) && !holdsEvery(actor.staffCountries) ? actor.staffCountries : undefined;
    const here = (s: Subject | undefined): s is Subject => Boolean(s && s.cannot !== 'closed' && (!countries || (s.country && countries.includes(s.country))));
    const out = new Map<string, Subject>();
    const add = (kind: StopKind, ids: Iterable<string>) => {
      let n = 0;
      for (const id of ids) {
        const s = this.subjectOf(kind, id);
        if (!here(s) || out.has(whoOf(kind, id))) continue;
        out.set(whoOf(kind, id), s);
        if (++n >= FOUND_MOST) break;
      }
    };
    const badge = this.drivers.byBadge(q.toUpperCase());
    if (badge) add('driver', [badge.did]);
    if (looksLikePhone(q)) {
      let any = false;
      for (const hash of phoneHashesOf(q, countries)) {
        for (const link of this.persons.findByHash(hash)?.roles ?? []) {
          any = true;
          if (link.role === 'driver') add('driver', [link.entityDid]);
          else if (link.role === 'agent') add('shop', [link.entityDid]);
          else if (link.role === 'fleet_manager') add('fleet', [link.entityDid]);
          else if (link.role === 'mdp') add('hub', [(this.mdps.byDid(link.entityDid) ?? this.mdps.find(link.entityDid))?.mdpId ?? '']);
        }
      }
      if (any) this.reads.note(actor, 'GET sbg/stopped/find', `a phone number → ${[...out.keys()].join(', ') || 'nobody to stop'}`, now);
    } else {
      const named = (name: string | undefined) => nameFits(name, q);
      add('shop', this.agents.list().filter((a) => !a.hubCounterOf && named(a.shopName)).map((a) => a.did));
      add('hub', this.mdps.list().filter((m) => named(m.name)).map((m) => m.mdpId));
      add('driver', this.drivers.list().filter((d) => named(d.displayName)).map((d) => d.did));
      add('fleet', this.managers.list().filter((m) => named(m.companyName) || named(m.tradingName)).map((m) => m.did));
    }
    return [...out.values()].map((s) => this.found(s));
  }

  /** WHAT STANDS THERE NOW: read before they are stopped, and again after. */
  subject(who: string, now: number = Date.now()): StopSubject {
    const s = this.require(who);
    return {
      ...this.found(s),
      ...(s.cannot ? { cannot: s.cannot } : {}),
      callWho: this.officeOf(s.kind, s.id) ? 'office' : 'own',
      callHeld: this.hasNumber(s),
      ...(s.kind === 'shop' ? { shop: this.shopNow(s.id) } : {}),
      ...(s.kind === 'hub' ? { hub: this.mdps.beforeStop(s.id, now) } : {}),
      ...(s.kind === 'driver' ? { driver: this.driverNow(s.id) } : {}),
      ...(s.kind === 'fleet' ? { fleet: this.fleetNow(s.id) } : {}),
      before: this.before(s),
      cases: this.cases.liveAbout(this.namesOf(s)).map((c) => ({ caseId: c.caseId, kind: c.kind, subject: c.subject, openedAt: c.openedAt })),
    };
  }

  /**
   * THE NUMBER TO CALL THEM ON, asked when the button is pressed and never printed: their own, or their fleet's office. Kept in "What staff
   * opened": who asked, when, and whose — never the number.
   */
  reach(who: string, actor: IntrospectionResult | undefined, requester: string, now: number = Date.now()): StopReach {
    const s = this.require(who);
    const office = this.officeOf(s.kind, s.id);
    const phone = this.numberOf(s, requester)?.trim() || undefined;
    if (phone) this.reads.note(actor, 'GET sbg/stopped/:who/reach', `the number of ${whoOf(s.kind, s.id)}${office ? ' (their office)' : ''}`, now, s.country ? [s.country] : undefined);
    return { who: office ? 'office' : 'own', held: Boolean(phone), ...(phone ? { phone } : {}) };
  }

  /* -------------------------------------------------------------------------------------------------- staff decide -- */

  /** STOP THEM. Everything that can be refused is refused before anything is written. */
  stop(who: string, dto: StopThemDto, staff: Signer, now: number = Date.now()): StopRow {
    const s = this.require(who);
    const reason = words(dto.reason, STOP_WORDS_LEAST, 'refuse.stopDesk.sayWhy', 'reason');
    // Where we know it from, in a few words: who told us, what was seen, which letter. A case picked from the list says it itself.
    const sourceWords = dto.source === 'case' && dto.caseId ? optional(dto.sourceWords) : words(dto.sourceWords, 3, 'refuse.stopDesk.sayWhere', 'sourceWords');
    // Heard: what they said. Not yet: why it cannot wait.
    const heardWords = dto.heard === 'noAnswer' ? optional(dto.heardWords) : words(dto.heardWords, 3, dto.heard === 'spoke' ? 'refuse.stopDesk.sayWhatTheySaid' : 'refuse.stopDesk.sayWhyNotHeard', 'heardWords');
    const done = this.stopOnRecord(s, reason, staff.name, dto.when, now);
    const stop = this.subjectOf(s.kind, s.id)?.stop;
    const c: StopCase = {
      stopId: `stp_${randomBytes(6).toString('hex')}`,
      kind: s.kind,
      id: s.id,
      at: stop?.at ?? iso(now),
      reason,
      by: staff.name,
      byKey: staff.key ?? '',
      cause: dto.cause,
      source: dto.source,
      ...(sourceWords ? { sourceWords } : {}),
      ...(dto.caseId ? { caseId: dto.caseId } : {}),
      heard: dto.heard,
      ...(heardWords ? { heardWords } : {}),
      lookAgainBy: startOfDay(now, dto.lookInDays),
      kept: [],
      done,
    };
    this.stops.set(c.stopId, c);
    return this.row(c, staff, now);
  }

  private stopOnRecord(s: Subject, reason: string, by: string, when: StopThemDto['when'], now: number): StopDone {
    if (s.kind === 'shop') {
      this.agents.stopShop(s.id, reason, by, now);
      return {};
    }
    if (s.kind === 'hub') {
      const { redirected, waiting } = this.mdps.stopHub(s.id, reason, by, now);
      return { redirected: redirected.length, waiting: waiting.length };
    }
    if (s.kind === 'fleet') {
      this.managers.stopFleet(s.id, reason, by, now);
      return {};
    }
    // A DRIVER. What is aboard is brought first unless staff say now; with nothing aboard the two are the same.
    const aboard = this.aboardOf(s.id).length;
    const bringsFirst = aboard > 0 && when !== 'now';
    this.drivers.stopDriver(s.id, reason, by, now, { bringsFirst, aboard, officeLoads: this.officeLoadsOf(s.id) });
    // What they claimed and have not fetched is offered to others at once; what a shop had coming for them is anybody's again.
    for (const p of this.ahead?.mine(s.id, now) ?? []) if (p.state === 'promised') this.ahead!.letGo(s.id, p.promiseId, now);
    const freed = this.dispatch.releaseClaimsOf(s.id, now);
    const shiftEnded = Boolean(this.fleet.activeForDriver(s.id)) && !bringsFirst;
    if (shiftEnded) {
      const shift = this.fleet.endSession(s.id, undefined, 'staffStop');
      // The bags aboard are kept aboard by staff (E13): each parcel's step, and each bag's next place told.
      this.leftAboard.record(s.id, { assignmentId: shift.assignmentId, endedAt: shift.endedAt! }, { why: 'staff' });
    }
    return { aboard, released: freed.bags.length + freed.loads.length, officeLoads: freed.officeLoads.length, shiftEnded, ...(bringsFirst ? { bringsFirst } : {}) };
  }

  /** THE STOP STAYS, with why and a new day to look: by somebody else than whoever stopped them. It answers what they said, where they did. */
  keep(who: string, stopId: string, reason: string, lookInDays: number, staff: Signer, now: number = Date.now()): StopRow {
    const c = this.standingOne(who, stopId, now);
    if (sameSigner({ name: c.by, key: c.byKey }, staff)) throw refused('CONFLICT', said('refuse.stopDesk.another'));
    const why = words(reason, STOP_WORDS_LEAST, 'refuse.stopDesk.sayWhy', 'reason');
    const { answer, ...rest } = c;
    const kept = { reason: why, by: staff.name, byKey: staff.key ?? '', at: iso(now), lookAgainBy: startOfDay(now, lookInDays), ...(answer ? { answered: { words: answer.words, at: answer.at, ...(answer.photoRefs ? { photoRefs: answer.photoRefs } : {}) } } : {}) };
    const next: StopCase = { ...rest, kept: [...c.kept, kept], lookAgainBy: kept.lookAgainBy };
    this.stops.set(c.stopId, next);
    this.tell(next, said('stopDesk.kept.title'), said('stopDesk.kept.body', { reason: why, date: dayOfMoment(kept.lookAgainBy) }));
    return this.row(next, staff, now);
  }

  /** LET THEM WORK AGAIN: by anybody of staff, whoever stopped them included. Giving work back needs no second person. */
  lift(who: string, stopId: string, reason: string, staff: Signer, now: number = Date.now()): StopRow {
    const c = this.standingOne(who, stopId, now);
    const why = words(reason, 3, 'refuse.stopDesk.sayWhyAgain', 'reason');
    if (c.kind === 'shop') this.agents.letShopWorkAgain(c.id, why, staff.name, now, c.at);
    else if (c.kind === 'hub') this.mdps.letHubWorkAgain(c.id, why, staff.name, now, c.at);
    else if (c.kind === 'driver') this.drivers.letDriveAgain(c.id, why, staff.name, now, c.at);
    else this.managers.letWorkAgain(c.id, why, staff.name, now, c.at);
    const next = this.end(c, { at: iso(now), why: 'lifted', reason: why, by: staff.name });
    return this.row(next, staff, now);
  }

  /**
   * LET THEM BRING WHAT IS ABOARD AFTER ALL: a driver stopped at once, with something still on their vehicle. They may start a shift for
   * that and nothing else. Only the driver's own app says that a load is delivered, so a load aboard has no other way on.
   */
  letBring(who: string, stopId: string, staff: Signer, now: number = Date.now()): StopRow {
    const c = this.standingOne(who, stopId, now);
    if (c.kind !== 'driver' || !this.aboardOf(c.id).length) throw refused('INVALID_STATE', said('refuse.stopDesk.nothingAboard'));
    if (!this.drivers.find(c.id)?.stoppedByStaff?.bringsFirst) {
      this.drivers.setBringsFirst(c.id, true);
      this.tell(c, said('stopDesk.bring.title'), said('stopDesk.bring.body'));
    }
    return this.row(c, staff, now);
  }

  /** Every stop that stands, what waits on us first and then the longest; and the newest of those that are over. */
  list(reader?: Signer, now: number = Date.now()): StopRow[] {
    this.takeIn(now);
    const rows = [...this.stops.values()].map((c) => this.row(c, reader, now));
    const waits = (r: StopRow): number => (r.answer ? 0 : r.due ? 1 : 2);
    const standing = rows.filter((r) => !r.ended).sort((a, b) => waits(a) - waits(b) || a.at.localeCompare(b.at));
    const over = rows.filter((r) => r.ended).sort((a, b) => b.ended!.at.localeCompare(a.ended!.at));
    return [...standing, ...over.slice(0, ENDED_SHOWN)];
  }

  /**
   * WHAT WAITS ON STAFF: an answer, and a stop whose day to look again has come. Both for somebody else than whoever stopped them, as only
   * another may keep it.
   */
  staffWaiting(now: number = Date.now()): StopWaiting[] {
    return [...this.standing.of(STANDING)].flatMap((c): StopWaiting[] => {
      const s = this.subjectOf(c.kind, c.id);
      if (s?.stop?.at !== c.at) return []; // lifted at an older door, not written down here yet
      const base = { who: whoOf(c.kind, c.id), stopId: c.stopId, first: { name: c.by, key: c.byKey }, ...(s.country ? { country: s.country } : {}) };
      if (c.answer) return [{ ...base, what: 'answer', at: c.answer.at }];
      return Date.parse(c.lookAgainBy) <= now ? [{ ...base, what: 'look', at: c.lookAgainBy }] : [];
    });
  }

  /* --------------------------------------------------------------------------------------------------- their own app -- */

  mine(kind: StopKind, id: string | undefined, now: number = Date.now()): MyStopView {
    const c = id ? this.settle(kind, id, now) : undefined;
    if (!c) return {};
    const last = c.kept[c.kept.length - 1];
    const aboard = kind === 'driver' ? this.aboardOf(c.id) : [];
    const stop: MyStop = {
      stopId: c.stopId,
      kind,
      at: c.at,
      reason: c.reason,
      lookAgainBy: c.lookAgainBy,
      ...(last ? { keptAt: last.at, keptReason: last.reason, ...(last.answered ? { keptAnswered: last.answered.words, ...this.keptPhotos(last.answered.photoRefs, 'keptPhotoRefs') } : {}) } : {}),
      ...(c.answer ? { answer: this.shown(c.answer) } : {}),
      mayAnswer: !c.answer,
      aboard,
      ...(aboard.length && this.drivers.find(c.id)?.stoppedByStaff?.bringsFirst ? { bringsFirst: true } : {}),
    };
    return { stop };
  }

  /**
   * What they say to it, once for each decision, with up to three pictures: a different member of staff looks at it within two weeks. Each
   * picture is one we hold, uploaded by whoever answers (`by`), and asked for before anything is written.
   */
  answer(kind: StopKind, id: string | undefined, stopId: string, typed: string, now: number = Date.now(), pictures: { refs?: string[]; by?: string } = {}): MyStopView {
    const c = id ? this.settle(kind, id, now) : undefined;
    if (!c || c.stopId !== stopId) throw refused('INVALID_STATE', said('refuse.stopDesk.overAlready'));
    if (c.answer) throw refused('INVALID_STATE', said('refuse.stopDesk.answeredAlready'));
    const theirs = words(typed, 3, 'refuse.stopDesk.sayMore', 'words', ANSWER_WORDS_MOST);
    const link = { type: 'stop' as const, id: c.stopId };
    const photoRefs = [...new Set((pictures.refs ?? []).map((ref) => ref.trim()).filter(Boolean))].slice(0, ANSWER_PHOTOS_MOST);
    for (const ref of photoRefs) this.media.requireHeld(ref, pictures.by, link, 'photoRefs');
    for (const ref of photoRefs) this.media.adopt(ref, pictures.by ?? '', link, 'stop_answer');
    this.stops.set(c.stopId, { ...c, answer: { words: theirs, at: iso(now), answerBy: this.answerBy(c, now), ...(photoRefs.length ? { photoRefs } : {}) } });
    return this.mine(kind, id, now);
  }

  /**
   * THE PICTURES SENT WITH AN ANSWER, for the two doors they open through (stop-desk.controller.ts): staff's, of somebody and every stop of
   * theirs we still keep; and their own, of the stop that stands. Never one that is not kept any more.
   */
  photosOf(who: string): string[] {
    const at = readWho(who);
    return at ? [...this.ofWho.of(whoOf(at.kind, at.id))].flatMap((c) => this.picturesOf(c)) : [];
  }

  myPhotos(kind: StopKind, id: string | undefined, now: number = Date.now()): string[] {
    const c = id ? this.settle(kind, id, now) : undefined;
    return c ? this.picturesOf(c) : [];
  }

  private picturesOf(c: StopCase): string[] {
    return this.stillKept([...(c.answer?.photoRefs ?? []), ...c.kept.flatMap((k) => k.answered?.photoRefs ?? [])]);
  }

  private stillKept(refs: string[] | undefined): string[] {
    return (refs ?? []).filter((ref) => this.media.get(ref)?.status === 'active');
  }

  /** What was said, with the pictures we still have of it: a picture deleted in its time is not shown as one that will not open. */
  private shown<T extends { photoRefs?: string[] }>(answer: T): T {
    const { photoRefs, ...rest } = answer;
    const kept = this.stillKept(photoRefs);
    return { ...rest, ...(kept.length ? { photoRefs: kept } : {}) } as T;
  }

  private keptPhotos<K extends string>(refs: string[] | undefined, name: K): { [P in K]?: string[] } {
    const kept = this.stillKept(refs);
    return (kept.length ? { [name]: kept } : {}) as { [P in K]?: string[] };
  }

  /** By when somebody else looks at what they say now: the day we said that we look again, or two weeks where that is further away. */
  private answerBy(c: StopCase, now: number): string {
    const promised = Math.max(Date.parse(endOfDay(Date.parse(c.lookAgainBy), 0)), Date.parse(endOfDay(now, ANSWER_LEAST)));
    return iso(Math.min(Date.parse(endOfDay(now, ANSWER_WITHIN)), promised));
  }

  /** The account is closed: what was written about it goes with it (account-closing.service.ts). */
  forget(kind: StopKind, id: string): void {
    for (const c of [...this.ofWho.of(whoOf(kind, id))]) {
      this.media.dropStopAnswers(c.stopId);
      this.stops.delete(c.stopId);
    }
  }

  /** A stop is over: written down with how, and the pictures sent with an answer to it start their clock. */
  private end(c: StopCase, ended: NonNullable<StopCase['ended']>): StopCase {
    const next: StopCase = { ...c, ended };
    this.stops.set(c.stopId, next);
    this.media.anchorStopOver(c.stopId, new Date(ended.at));
    return next;
  }

  /* ------------------------------------------------------------------------------------------------- what is kept -- */

  /** Every stop on a record that no case is kept of, taken in; and every case whose stop is gone, ended. */
  private takeIn(now: number): void {
    for (const a of this.agents.list()) if (a.stoppedByStaff) this.settle('shop', a.did, now);
    for (const m of this.mdps.list()) if (m.stoppedByStaff) this.settle('hub', m.mdpId, now);
    for (const d of this.drivers.stoppedDrivers()) this.settle('driver', d.did, now);
    for (const m of this.managers.list()) if (m.stoppedByStaff) this.settle('fleet', m.did, now);
    for (const c of [...this.standing.of(STANDING)]) this.settle(c.kind, c.id, now);
  }

  /** THE STOP THAT STANDS FOR THEM, its case as their record has it: made where there is none, ended where the record has no such stop. */
  private settle(kind: StopKind, id: string, now: number): StopCase | undefined {
    const stop = this.subjectOf(kind, id)?.stop;
    let found: StopCase | undefined;
    for (const c of [...this.ofWho.of(whoOf(kind, id))]) {
      if (c.ended) continue;
      if (stop && c.at === stop.at) found = c;
      else this.end(c, this.endOnRecord(c, now));
    }
    if (found || !stop) return found;
    const made: StopCase = { stopId: `stp_${randomBytes(6).toString('hex')}`, kind, id, at: stop.at, reason: stop.reason, by: stop.by ?? '', byKey: '', lookAgainBy: startOfDay(Date.parse(stop.at), LOOK_AGAIN_DEFAULT), kept: [] };
    this.stops.set(made.stopId, made);
    return made;
  }

  /** How a stop ended that was not ended here: lifted at an older door, in its history; or its account is closed. */
  private endOnRecord(c: StopCase, now: number): NonNullable<StopCase['ended']> {
    let steps: ReturnType<StopDeskService['historyOf']> = [];
    try {
      steps = this.historyOf(c.kind, c.id);
    } catch {
      // nobody on record by that name any more
    }
    // Newest first: the first way back after this stop is the last one that is not older than it.
    const step = [...steps].reverse().find((h) => !h.stopped && h.at >= c.at);
    return step ? { at: step.at, why: 'lifted', ...(step.reason ? { reason: step.reason } : {}), ...(step.by ? { by: step.by } : {}) } : { at: iso(now), why: 'closed' };
  }

  private standingOne(who: string, stopId: string, now: number): StopCase {
    const s = this.require(who);
    const c = this.settle(s.kind, s.id, now);
    if (!c) throw refused('INVALID_STATE', said('refuse.stopDesk.notStopped', { name: s.name }));
    if (c.stopId !== stopId) throw refused('INVALID_STATE', said('refuse.stopDesk.stoppedAgainSince'));
    return c;
  }

  private require(who: string): Subject {
    const ref = readWho(who);
    const s = ref ? this.subjectOf(ref.kind, ref.id) : undefined;
    if (!s) throw refused('NOT_FOUND', said('refuse.stopDesk.nobody'));
    return s;
  }

  /* ------------------------------------------------------------------------------------------- read off the records -- */

  private subjectOf(kind: StopKind, id: string): Subject | undefined {
    try {
      return this.read(kind, id);
    } catch {
      return undefined; // nobody on record by that name
    }
  }

  private read(kind: StopKind, id: string): Subject | undefined {
    if (kind === 'shop') {
      const a = this.agents.find(id);
      if (!a) return undefined;
      return { kind, id, name: a.shopName, ...(a.zone ? { line: a.zone } : {}), country: this.agents.countryOf(a), ...(a.status === 'ACTIVE' ? {} : { cannot: 'notWorking' as const }), stop: this.agents.stopOf(id) };
    }
    if (kind === 'hub') {
      const m = this.mdps.find(id);
      if (!m) return undefined;
      return { kind, id: m.mdpId, name: m.name, ...(m.zones.length ? { line: m.zones.slice(0, 3).join(', ') } : {}), country: this.mdps.countryOf(m), ...(this.mdps.isApproved(m) ? {} : { cannot: 'notWorking' as const }), stop: this.mdps.stopOf(id) };
    }
    if (kind === 'driver') {
      const d = this.drivers.find(id);
      if (!d) return undefined;
      const line = [d.badgeId, this.fleetName(d.managerDid)].filter(Boolean).join(' · ');
      const cannot = d.status === 'SUSPENDED' ? ('closed' as const) : d.status === 'ACTIVE' ? undefined : ('notWorking' as const);
      return { kind, id, name: d.displayName, ...(line ? { line } : {}), country: this.drivers.countryOfWork(id), ...(cannot ? { cannot } : {}), stop: this.drivers.stopOf(id) };
    }
    const m = this.managers.get(id);
    const cannot = m.status === 'SUSPENDED' ? ('closed' as const) : m.status === 'ACTIVE' ? undefined : ('notWorking' as const);
    return { kind, id, name: m.tradingName || m.companyName, country: (m.jurisdiction ?? NETWORK_JURISDICTION).toUpperCase(), ...(cannot ? { cannot } : {}), stop: this.managers.stopOf(id) };
  }

  /** A driver of a fleet is called at its office: it plans their work, and it is who they work for. */
  private officeOf(kind: StopKind, id: string): boolean {
    return kind === 'driver' && Boolean(this.drivers.find(id)?.managerDid);
  }

  private fleetName(did: string | undefined): string | undefined {
    if (!did) return undefined;
    try {
      const m = this.managers.get(did);
      return m.tradingName || m.companyName;
    } catch {
      return undefined;
    }
  }

  private found(s: Subject): StopFound {
    return { who: whoOf(s.kind, s.id), kind: s.kind, name: s.name, ...(s.line ? { line: s.line } : {}), ...(s.country ? { country: s.country } : {}), stopped: Boolean(s.stop) };
  }

  /** The names a case may say them by. */
  private namesOf(s: Subject): string[] {
    const badge = s.kind === 'driver' ? this.drivers.find(s.id)?.badgeId : undefined;
    const did = s.kind === 'hub' ? this.mdps.find(s.id)?.did : undefined;
    // A driver's or a fleet's own name is never a case's subject, and two people may share one.
    const name = s.kind === 'shop' || s.kind === 'hub' ? s.name : undefined;
    return [s.id, name, badge, did].filter((x): x is string => Boolean(x));
  }

  /** Is there a number to call. Somebody who is on record no more has none: a stop that is over still stands in the list. */
  private hasNumber(s: { kind: StopKind; id: string }): boolean {
    if (s.kind === 'shop') return this.agents.hasPhone(s.id);
    if (s.kind === 'hub') return Boolean(this.mdps.find(s.id)?.contactPhone?.trim());
    const office = s.kind === 'fleet' ? s.id : this.drivers.find(s.id)?.managerDid;
    if (!office) return this.drivers.hasPhone(s.id);
    try {
      return Boolean(this.managers.get(office).contactPhone?.trim());
    } catch {
      return false;
    }
  }

  private numberOf(s: Subject, requester: string): string | undefined {
    if (s.kind === 'shop') return this.agents.phoneForStaff(s.id, requester, PURPOSE);
    if (s.kind === 'hub') return this.mdps.find(s.id)?.contactPhone;
    const office = s.kind === 'fleet' ? s.id : this.drivers.get(s.id).managerDid;
    return office ? this.managers.get(office).contactPhone : this.drivers.phoneForStaff(s.id, requester, PURPOSE);
  }

  private shopNow(did: string): { shelf: number; coming: number; booked: number } {
    const at = { shelf: 0, coming: 0, booked: 0 };
    for (const p of this.parcels.list({ agentDid: did })) {
      const to = p.destAgentDid === did;
      const from = p.originAgentDid === did;
      if (p.status === 'Created') at.booked += from ? 1 : 0;
      else if (p.status === 'Ready_For_Pickup' || p.status === 'Unclaimed') at.shelf += to ? 1 : 0;
      else if (p.status === 'At_PUDO') at[from ? 'shelf' : 'coming'] += 1;
      else if (p.status === 'On_Bus' || p.status === 'At_MDP') at.coming += to ? 1 : 0;
    }
    return at;
  }

  /** On a driver's vehicle now, and where each goes: the bags first. */
  /** What is on a driver's vehicle: bags, loads, and the parcels a counter handed them without a bag (62 of those were "nothing aboard"). */
  private aboardOf(did: string): StopAboard[] {
    const loose = new Map<string, StopAboard>();
    for (const p of this.parcels.onBusWith(this.drivers.find(did)?.badgeId)) {
      const key = p.destAgentDid ?? p.destZone ?? '';
      const line = loose.get(key);
      const to = (p.destAgentDid ? this.agents.find(p.destAgentDid)?.shopName : undefined) ?? p.destZone;
      loose.set(key, line ? { ...line, code: '', parcels: line.parcels! + 1 } : { what: 'parcel', code: p.parcelId, parcels: 1, ...(to ? { to } : {}) });
    }
    return [
      ...this.leftAboard.aboard(did).map((b) => {
        const to = this.leftAboard.nextOf(b)?.name ?? b.destinationLabel;
        return { what: 'bag' as const, code: b.code, parcels: b.parcels.length, ...(to ? { to } : {}) };
      }),
      ...this.dispatch.loadsCarriedBy(did).map((f) => ({ what: 'load' as const, code: f.code, to: f.destLabel })),
      ...loose.values(),
    ];
  }

  /** Loads they have not fetched that are their office's to give to another: the same ones releaseClaimsOf leaves. */
  private officeLoadsOf(did: string): number {
    const inFleet = Boolean(this.drivers.find(did)?.managerDid);
    return this.dispatch.loadsToFetchBy(did).filter((f) => inFleet || f.assignedBy || f.contract).length;
  }

  private driverNow(did: string): NonNullable<StopSubject['driver']> {
    const shift = this.fleet.activeForDriver(did);
    const officeLoads = this.officeLoadsOf(did);
    const bags = this.totes.heldBy(did).filter((t) => t.status === 'claimed').length;
    const fleet = this.fleetName(this.drivers.find(did)?.managerDid);
    let plate: string | undefined;
    try {
      plate = shift ? this.vehicles?.get(shift.vehicleId).plate : undefined;
    } catch {
      plate = undefined;
    }
    return { onShift: Boolean(shift), ...(plate ? { plate } : {}), ...(fleet ? { fleet } : {}), aboard: this.aboardOf(did), toFetch: bags + this.dispatch.loadsToFetchBy(did).length - officeLoads, officeLoads };
  }

  private fleetNow(did: string): NonNullable<StopSubject['fleet']> {
    const drivers = this.drivers.list({ managerDid: did }).filter((d) => d.status !== 'SUSPENDED');
    return {
      drivers: drivers.length,
      onShift: drivers.filter((d) => this.fleet.activeForDriver(d.did)).length,
      loads: drivers.reduce((n, d) => n + this.dispatch.loadsAboard(d.did), 0),
      bags: drivers.reduce((n, d) => n + this.totes.heldBy(d.did).length, 0),
      parcels: this.parcels.onBusWithAny(new Set(drivers.flatMap((d) => d.badgeId ?? []))),
    };
  }

  /** Each stop and each way back in their own staff history, the newest first. */
  private historyOf(kind: StopKind, id: string): Array<{ stopped: boolean; at: string; by?: string; reason?: string }> {
    const steps: Array<{ act: string; at: string; by?: string; reason?: string }> =
      kind === 'shop' ? this.agents.staffHistory(id) : kind === 'hub' ? this.mdps.staffHistory(id) : kind === 'fleet' ? this.managers.staffHistory(id) : this.drivers.badgePhotoHistory(id);
    return steps.filter((h) => h.act === 'stopped' || h.act === 'workAgain' || h.act === 'driveAgain').map((h) => ({ stopped: h.act === 'stopped', at: h.at, ...(h.by ? { by: h.by } : {}), ...(h.reason ? { reason: h.reason } : {}) }));
  }

  /** Stopped before and let go: the one that stands is not among them. */
  private before(s: Subject): StopPast[] {
    const steps = this.historyOf(s.kind, s.id);
    return steps.flatMap((h, i) => {
      if (!h.stopped || h.at === s.stop?.at) return [];
      const end = steps.slice(0, i).reverse().find((x) => !x.stopped);
      return [{ at: h.at, reason: h.reason ?? '', ...(h.by ? { by: h.by } : {}), ...(end ? { endedAt: end.at } : {}) }];
    });
  }

  private row(c: StopCase, reader: Signer | undefined, now: number): StopRow {
    const s = this.subjectOf(c.kind, c.id);
    const aboard = c.kind === 'driver' && !c.ended ? this.aboardOf(c.id) : [];
    const waiting = c.kind === 'hub' && !c.ended ? this.mdps.stopOf(c.id)?.bagsWaiting : undefined;
    return {
      stopId: c.stopId,
      who: whoOf(c.kind, c.id),
      kind: c.kind,
      name: s?.name ?? '',
      ...(s?.line ? { line: s.line } : {}),
      ...(s?.country ? { country: s.country } : {}),
      at: c.at,
      reason: c.reason,
      ...(c.by ? { by: c.by } : {}),
      ...(c.cause ? { cause: c.cause } : {}),
      ...(c.source ? { source: c.source } : {}),
      ...(c.sourceWords ? { sourceWords: c.sourceWords } : {}),
      ...(c.caseId ? { caseId: c.caseId } : {}),
      ...(c.heard ? { heard: c.heard } : {}),
      ...(c.heardWords ? { heardWords: c.heardWords } : {}),
      lookAgainBy: c.lookAgainBy,
      due: !c.ended && Date.parse(c.lookAgainBy) <= now,
      ...(c.answer ? { answer: this.shown(c.answer) } : {}),
      kept: c.kept.map((k) => ({ reason: k.reason, by: k.by, at: k.at, ...(k.answered ? { answered: this.shown(k.answered) } : {}) })),
      yours: Boolean(reader && sameSigner({ name: c.by, key: c.byKey }, reader)),
      callWho: this.officeOf(c.kind, c.id) ? 'office' : 'own',
      callHeld: this.hasNumber(c),
      ...(c.done ? { done: c.done } : {}),
      aboard,
      ...(aboard.length && this.drivers.find(c.id)?.stoppedByStaff?.bringsFirst ? { bringsFirst: true } : {}),
      ...(waiting ? { bagsWaiting: waiting } : {}),
      ...(c.ended ? { ended: c.ended } : {}),
    };
  }

  /* ------------------------------------------------------------------------------------------------------ who is told -- */

  /** The one who is stopped, on their own bell, opening the page their stop stands on. Never who of staff. */
  private tell(c: StopCase, title: Said, body: Said): void {
    const did = c.kind === 'hub' ? this.mdps.find(c.id)?.did : c.id;
    if (!did) return;
    const site = c.kind === 'shop' || c.kind === 'hub';
    const data = { stopped: true, ...(c.kind === 'driver' ? { driverDid: c.id } : c.kind === 'fleet' ? { fleetDid: c.id } : c.kind === 'hub' ? { mdpId: c.id } : { shopDid: c.id }) };
    void this.notifications
      .notify(did, {
        kind: site ? 'site_stop' : c.kind === 'fleet' ? 'fleet_stop' : 'driver_pass',
        ...noticeOf(title, body),
        link: c.kind === 'driver' ? '/?go=home' : c.kind === 'fleet' ? '/?go=dash' : '/',
        tag: site ? `site-stop:${did}` : c.kind === 'fleet' ? `fleet-stop:${did}` : `driver-stop:${did}`,
        data,
      })
      .catch(() => undefined);
  }
}

/** Any word of a name begins with what was typed, or the whole of it does. */
function nameFits(name: string | undefined, q: string): boolean {
  const n = (name ?? '').toLowerCase();
  const typed = q.toLowerCase();
  return n.startsWith(typed) || n.split(/[\s\-.,'’]+/).some((w) => w.startsWith(typed));
}

function optional(typed: string | undefined): string | undefined {
  return typed?.trim().slice(0, STOP_WORDS_MOST) || undefined;
}

function words(typed: string | undefined, least: number, missing: Parameters<typeof said>[0], field: string, most: number = STOP_WORDS_MOST): string {
  const w = (typed ?? '').trim();
  if (w.length < least) throw refused('FIELD_REQUIRED', said(missing), { field });
  return w.slice(0, most);
}
