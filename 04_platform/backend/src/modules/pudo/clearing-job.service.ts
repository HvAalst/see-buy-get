import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { catalogueEntry, isKnownCurrency } from '../../foundation/countries/catalogue';
import { EntityService } from '../../foundation/entity/entity.service';
import { listedPublicly, type Entity } from '../../foundation/entity/entity.types';
import { GlosError } from '../../foundation/http/glos-error';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { clearancePlace, foldPlace, placesMeant, type ClearancePlace } from './clearance-places';
import { ClearingConductService } from './clearing-conduct.service';
import {
  type ClearingJob,
  type ClearingJobFile,
  type ClearingJobFileView,
  type ClearingJobMine,
  type ClearingJobOffer,
  type ClearingJobShown,
  type ClearingJobStaffRow,
  type ClearingWork,
  type ClearingWorkRow,
  type JobEnd,
  type JobFit,
  type JobWhyNot,
} from './clearing-job.types';
import { ClearingLicenceService } from './clearing-licence.service';
import type { MandateSigner, MandateTerms } from './clearing-mandate.service';
import type { ReportFileKind } from './clearing-report.types';
import { DirectoryService } from './directory.service';
import { ExportService } from './export.service';
import { FreightClearingService } from './freight-clearing.service';
import { ImportService } from './import.service';
import { CLEARANCE_SPECIALISMS, type ClearanceSpecialism } from './import.types';
import { NotificationService } from './notification.service';
import { clearJobLink } from './notification.types';
import { refused } from './notice-words/refuse';
import { countryName, day, noticeOf, said, sumOfMoney } from './notice-words/say';

/** Who does it: the company, and which of its people. */
export interface JobHand {
  entityId: string;
  name: string;
}

/** A job stands thirty days, or until the day after the one it is wanted by, whichever is later. */
export const JOB_DAYS = 30;
const DAY = 86_400_000;

/** What the file's way of travelling says about the place: a ship to a port, an aeroplane to an airport, a lorry to a border post. */
const KIND_BY_MODE: Record<string, ClearancePlace['kind'][]> = { sea: ['port'], air: ['airport'], road: ['border', 'inland'], rail: ['inland', 'border'] };

/**
 * 2026-12-28 — CLEARING WORK, PUT OUT FOR AGENTS TO TAKE (clearing-job.types.ts says what for). The board for road loads has done this for
 * drivers from the start; this is the same for customs, with what is different about customs kept: the agent is appointed by the trader
 * alone, under a signed authorisation, and only where its licence and its code of conduct allow it.
 *
 * THE FILE DECIDES. A job is never a thing of its own: when an agent is appointed another way, or the goods are released, it ends by
 * itself. That is read at every door and looked for every hour (clearing-expiry.sweeper.ts), so nobody offers on goods that left.
 */
@Injectable()
export class ClearingJobService {
  private readonly jobs = new PersistentMap<string, ClearingJob>('clearing-jobs');

  constructor(
    private readonly entities: EntityService,
    private readonly imports: ImportService,
    private readonly exports: ExportService,
    private readonly freight: FreightClearingService,
    @Optional() private readonly directory?: DirectoryService,
    @Optional() private readonly licences?: ClearingLicenceService,
    @Optional() private readonly conduct?: ClearingConductService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /* ------------------------------------------------------------------ the trader -- */

  /** One of its own files: whether its clearing may be put out, what the form starts from, and the last job on it. */
  fileView(kind: ReportFileKind, fileId: string, traderEntityId: string, now = Date.now()): ClearingJobFileView {
    this.settle(now);
    const file = this.requireFile(kind, fileId, traderEntityId);
    const last = [...this.jobs.values()].filter((j) => j.fileKind === kind && j.fileId === fileId).sort((a, b) => b.putAt.localeCompare(a.putAt))[0];
    const at = this.placeOfFile(file);
    return {
      code: file.code,
      country: file.country,
      way: file.way,
      mayPut: file.open && !file.agentEntityId && last?.state !== 'open',
      goods: file.goods,
      ...(file.mode ? { mode: file.mode } : {}),
      ...(file.place ? { place: file.place } : {}),
      ...(at ? { at } : {}),
      ...(last ? { job: this.mine(last, now) } : {}),
    };
  }

  /** PUT IT OUT. Every refusal before anything is written; then every agent who works there and clears such goods hears of it. */
  put(
    input: { fileKind: ReportFileKind; fileId: string; placeId?: string; place?: string; kinds: string[]; goods: string; wantedBy?: string; words?: string },
    by: JobHand,
    now = Date.now(),
  ): ClearingJobMine {
    this.settle(now);
    const file = this.requireFile(input.fileKind, input.fileId, by.entityId);
    if (!file.open) throw refused('INVALID_STATE', said('refuse.clearingJob.fileClosed', { code: file.code }));
    if (file.agentEntityId) throw refused('INVALID_STATE', said('refuse.clearingJob.hasAgent', { agent: this.nameOf(file.agentEntityId), code: file.code }));
    const open = [...this.jobs.values()].find((j) => j.state === 'open' && j.fileKind === input.fileKind && j.fileId === input.fileId);
    if (open) throw refused('CONFLICT', said('refuse.clearingJob.outAlready', { code: file.code }));
    const at = clearancePlace(input.placeId);
    const place = at?.name ?? input.place?.trim().slice(0, 120);
    if (!place) throw refused('FIELD_REQUIRED', said('refuse.clearingJob.sayWhere'), { field: 'place' });
    const kinds = [...new Set(input.kinds ?? [])].filter((k): k is ClearanceSpecialism => (CLEARANCE_SPECIALISMS as readonly string[]).includes(k));
    const goods = input.goods?.trim().slice(0, 200);
    if (!goods) throw refused('FIELD_REQUIRED', said('refuse.clearingJob.sayTheGoods'), { field: 'goods' });
    const wantedBy = input.wantedBy?.trim() || undefined;
    if (wantedBy) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(wantedBy) || Number.isNaN(Date.parse(`${wantedBy}T00:00:00Z`))) throw refused('VALIDATION_FAILED', said('refuse.clearingJob.dayUnclear'), { field: 'wantedBy' });
      // A day that is over everywhere on earth is past; today is not, wherever the trader sits.
      if (wantedBy < new Date(now - DAY).toISOString().slice(0, 10)) throw refused('VALIDATION_FAILED', said('refuse.clearingJob.dayPast'), { field: 'wantedBy' });
      if (Date.parse(`${wantedBy}T00:00:00Z`) > now + 366 * DAY) throw refused('VALIDATION_FAILED', said('refuse.clearingJob.dayTooFar'), { field: 'wantedBy' });
    }
    const words = input.words?.trim().slice(0, 600);
    const job: ClearingJob = {
      jobId: `cjob_${randomBytes(8).toString('hex')}`,
      code: this.nextCode(),
      fileKind: input.fileKind,
      fileId: input.fileId,
      fileCode: file.code,
      traderEntityId: by.entityId,
      country: file.country,
      way: file.way,
      ...(at ? { placeId: at.placeId } : {}),
      place,
      kinds,
      ...(file.mode ? { mode: file.mode } : {}),
      goods,
      ...(wantedBy ? { wantedBy } : {}),
      ...(words ? { words } : {}),
      putAt: new Date(now).toISOString(),
      putBy: by.name.trim().slice(0, 120),
      told: 0,
      state: 'open',
      offers: [],
    };
    const hear = this.agentsFor(job, now);
    job.told = hear.length;
    this.jobs.set(job.jobId, job);
    const told = noticeOf(
      said('clearingJob.put.title', { place }),
      said('clearingJob.put.body', { goods, place, country: this.countrySaid(job.country), by: wantedBy ? said('clearingJob.put.by', { day: daySaid(wantedBy) }) : '' }),
    );
    for (const e of hear) this.ring(e.entityId, clearJobLink(job.jobId), told, `${job.jobId}:put`);
    return this.mine(job, now);
  }

  /** Taken off by the trader: the agents who offered are told, and nothing is owed to anybody. */
  withdraw(jobId: string, by: JobHand, now = Date.now()): ClearingJobMine {
    this.settle(now);
    const job = this.requireMine(jobId, by.entityId);
    this.requireOpen(job);
    this.close(job, { state: 'withdrawn', closedBy: by.name.trim().slice(0, 120) }, now);
    this.tellOffered(job, 'clearingJob.takenOff.title', 'clearingJob.takenOff.body', 'off');
    return this.mine(job, now);
  }

  /**
   * CHOOSE ONE. The appointment is the file's own, with everything it asks: the licence, the code of conduct, the signed authorisation —
   * any of them may still refuse, and then nothing has changed. Only after it stands is the offer written as that agent's quotation and
   * agreed, since both sides said yes to that figure. The others are told that another was chosen, never which nor for how much.
   */
  choose(jobId: string, offerId: string, by: JobHand & { did?: string }, authorise?: { terms?: MandateTerms; signer?: MandateSigner }, now = Date.now()): ClearingJobMine {
    this.settle(now);
    const job = this.requireMine(jobId, by.entityId);
    this.requireOpen(job);
    const offer = job.offers.find((o) => o.offerId === offerId && !o.withdrawnAt);
    if (!offer) throw refused('NOT_FOUND', said('refuse.clearingJob.noSuchOffer'), { field: 'offerId' });
    const agent = this.entities.find(offer.entityId);
    if (!agent) throw refused('NOT_FOUND', said('refuse.clearingJob.noSuchOffer'), { field: 'offerId' });
    this.appoint(job, offer, by, authorise, now);
    Object.assign(job, { takenOfferId: offer.offerId });
    this.close(job, { state: 'taken', closedBy: by.name.trim().slice(0, 120) }, now);
    this.tellOffered(job, 'clearingJob.notChosen.title', 'clearingJob.notChosen.body', 'other', offer.offerId);
    return this.mine(job, now);
  }

  /* ------------------------------------------------------------------ the agent -- */

  /** The open jobs, as a clearing agent reads them: never its own company's, each saying how near it is and whether it may offer. */
  workFor(entityId: string, now = Date.now()): ClearingWork {
    this.settle(now);
    const me = this.entities.find(entityId);
    if (!me || !this.isAgent(me)) return { items: [] };
    const items = this.openJobs()
      .filter((j) => j.traderEntityId !== entityId)
      .map((j): ClearingWorkRow => {
        const trader = this.entities.find(j.traderEntityId);
        const whyNot = this.whyNot(me, j.country, now);
        const offer = j.offers.find((o) => o.entityId === entityId && !o.withdrawnAt);
        return {
          ...shown(j),
          goods: j.goods,
          ...(j.words ? { words: j.words } : {}),
          ...(trader?.jurisdiction ? { traderCountry: trader.jurisdiction } : {}),
          traderChecked: Boolean(trader && listedPublicly(trader)),
          fits: this.fits(me, j),
          currency: catalogueEntry(j.country)?.currency ?? 'USD',
          ...(whyNot ? { whyNot } : {}),
          ...(offer ? { mine: { offerId: offer.offerId, amount: offer.amount, currency: offer.currency, ...(offer.words ? { words: offer.words } : {}), at: offer.at, ...(offer.changedAt ? { changedAt: offer.changedAt } : {}) } } : {}),
        };
      });
    return { items };
  }

  /** Its fee for the work, said once and changed as often as it likes while the job is open. The trader hears of each. */
  offer(jobId: string, input: { amount: number; currency: string; words?: string }, by: JobHand, now = Date.now()): ClearingWorkRow {
    this.settle(now);
    const job = this.jobs.get(jobId);
    const me = this.entities.find(by.entityId);
    if (!job || !me) throw refused('NOT_FOUND', said('refuse.clearingJob.noSuchJob'));
    if (job.traderEntityId === by.entityId) throw refused('VALIDATION_FAILED', said('refuse.clearingJob.ownJob'));
    this.requireOpen(job);
    this.requireMayOffer(me, job.country, now);
    const amount = Math.round(Number(input.amount) * 100) / 100;
    if (!(amount > 0)) throw refused('VALIDATION_FAILED', said('refuse.clearingJob.sayTheFee'), { field: 'amount' });
    const currency = (input.currency ?? '').trim().toUpperCase();
    if (!isKnownCurrency(currency)) throw refused('VALIDATION_FAILED', said('refuse.import.noCurrencyWeKnow', { currency }), { field: 'currency' });
    const words = input.words?.trim().slice(0, 600) || undefined;
    const at = new Date(now).toISOString();
    const had = job.offers.find((o) => o.entityId === by.entityId && !o.withdrawnAt);
    if (had) {
      if (had.amount === amount && had.currency === currency && had.words === words) return this.rowOf(job, by.entityId, now);
      const moved = had.amount !== amount || had.currency !== currency;
      Object.assign(had, { amount, currency, words, changedAt: at, by: by.name.trim().slice(0, 120), ...(moved ? { was: [...(had.was ?? []), { amount: had.amount, currency: had.currency, at: had.changedAt ?? had.at }].slice(-20) } : {}) });
      if (!words) delete had.words;
    } else {
      job.offers.push({ offerId: `off_${randomBytes(8).toString('hex')}`, entityId: by.entityId, amount, currency, ...(words ? { words } : {}), at, by: by.name.trim().slice(0, 120) });
    }
    this.jobs.set(job.jobId, job);
    this.ringTrader(
      job,
      noticeOf(
        said(had ? 'clearingJob.changed.title' : 'clearingJob.offered.title', { code: job.fileCode }),
        said(had ? 'clearingJob.changed.body' : 'clearingJob.offered.body', { name: me.name, code: job.fileCode, place: job.place, amount: sumOfMoney(amount, currency) }),
      ),
      `offer:${by.entityId}:${amount}:${currency}`,
    );
    return this.rowOf(job, by.entityId, now);
  }

  withdrawOffer(jobId: string, by: JobHand, now = Date.now()): ClearingWorkRow {
    this.settle(now);
    const job = this.jobs.get(jobId);
    const had = job?.offers.find((o) => o.entityId === by.entityId && !o.withdrawnAt);
    if (!job || !had) throw refused('NOT_FOUND', said('refuse.clearingJob.noOfferOfYours'));
    this.requireOpen(job);
    had.withdrawnAt = new Date(now).toISOString();
    this.jobs.set(job.jobId, job);
    this.ringTrader(job, noticeOf(said('clearingJob.offerBack.title', { code: job.fileCode }), said('clearingJob.offerBack.body', { name: this.nameOf(by.entityId), code: job.fileCode })), `back:${by.entityId}`);
    return this.rowOf(job, by.entityId, now);
  }

  /* ------------------------------------------------------------------ everybody, and staff -- */

  /** The open jobs as a stranger reads them, the newest first: where, what kind of goods, by when. Never the goods, never whose. */
  openList(ask: { placeId?: string; country?: string } = {}, now = Date.now()): ClearingJobShown[] {
    this.settle(now);
    const country = ask.country?.trim().toUpperCase();
    return this.openJobs()
      .filter((j) => (!ask.placeId || j.placeId === ask.placeId) && (!country || j.country === country))
      .map(shown);
  }

  /** How many are open at each place of the map. */
  jobsByPlace(now = Date.now()): Map<string, number> {
    const counted = new Map<string, number>();
    for (const j of this.openList({}, now)) if (j.at) counted.set(j.at.placeId, (counted.get(j.at.placeId) ?? 0) + 1);
    return counted;
  }

  /** Every job for our staff, those open first, then the newest. */
  staffList(now = Date.now()): ClearingJobStaffRow[] {
    this.settle(now);
    return [...this.jobs.values()]
      .sort((a, b) => Number(b.state === 'open') - Number(a.state === 'open') || b.putAt.localeCompare(a.putAt))
      .map((j) => {
        const taken = j.offers.find((o) => o.offerId === j.takenOfferId);
        return {
          ...shown(j),
          goods: j.goods,
          ...(j.words ? { words: j.words } : {}),
          fileCode: j.fileCode,
          traderEntityId: j.traderEntityId,
          traderName: this.nameOf(j.traderEntityId),
          state: j.state,
          ...(j.why ? { why: j.why } : {}),
          ...(j.closedAt ? { closedAt: j.closedAt } : {}),
          told: j.told,
          offers: j.offers.map((o) => ({ entityId: o.entityId, name: this.nameOf(o.entityId), amount: o.amount, currency: o.currency, at: o.changedAt ?? o.at, ...(o.withdrawnAt ? { withdrawnAt: o.withdrawnAt } : {}) })),
          ...(taken ? { takenBy: this.nameOf(taken.entityId) } : {}),
        };
      });
  }

  /** What our staff are told of: clearing work nobody heard of when it was put out, and nobody has offered on. Somebody must find an agent. */
  staffWaiting(now = Date.now()): Array<{ jobId: string; country: string }> {
    this.settle(now);
    return this.openJobs()
      .filter((j) => !j.told && !j.offers.some((o) => !o.withdrawnAt))
      .map((j) => ({ jobId: j.jobId, country: j.country }));
  }

  /* ------------------------------------------------------------------ by itself -- */

  /** End what is over: the file has an agent, the file is closed, or its days are up. How many. */
  settle(now = Date.now()): number {
    let n = 0;
    for (const job of this.jobs.values()) {
      if (job.state !== 'open') continue;
      const why = this.fateOf(job, now);
      if (!why) continue;
      n += 1;
      this.close(job, { state: 'ended', why }, now);
      if (why === 'over') {
        this.tellOffered(job, 'clearingJob.over.titleAgent', 'clearingJob.over.bodyAgent', 'over');
        this.ringTrader(job, noticeOf(said('clearingJob.over.title', { code: job.fileCode }), said('clearingJob.over.body', { code: job.fileCode, place: job.place })), 'over');
      } else if (why === 'appointed') this.tellOffered(job, 'clearingJob.notChosen.title', 'clearingJob.notChosen.body', 'other', undefined, this.fileOf(job.fileKind, job.fileId)?.agentEntityId);
      else this.tellOffered(job, 'clearingJob.takenOff.title', 'clearingJob.takenOff.body', 'off');
    }
    return n;
  }

  private fateOf(job: ClearingJob, now: number): JobEnd | undefined {
    const file = this.fileOf(job.fileKind, job.fileId);
    if (!file) return 'closed';
    if (file.agentEntityId) return 'appointed';
    if (!file.open) return 'closed';
    return now >= endOf(job) ? 'over' : undefined;
  }

  /* ------------------------------------------------------------------ helpers -- */

  private openJobs(): ClearingJob[] {
    return [...this.jobs.values()].filter((j) => j.state === 'open').sort((a, b) => b.putAt.localeCompare(a.putAt));
  }

  private fileOf(kind: ReportFileKind, id: string): ClearingJobFile | undefined {
    if (kind === 'freight') return this.freight.jobFileOf(id);
    return kind === 'import' ? this.imports.jobFileOf(id) : this.exports.jobFileOf(id);
  }

  private requireFile(kind: ReportFileKind, id: string, traderEntityId: string): ClearingJobFile {
    const file = this.fileOf(kind, id);
    if (!file || file.traderEntityId !== traderEntityId) throw refused('NOT_FOUND', said('refuse.clearingJob.noSuchFile'));
    return file;
  }

  private requireMine(jobId: string, traderEntityId: string): ClearingJob {
    const job = this.jobs.get(jobId);
    if (!job || job.traderEntityId !== traderEntityId) throw refused('NOT_FOUND', said('refuse.clearingJob.noSuchJob'));
    return job;
  }

  private requireOpen(job: ClearingJob): void {
    if (job.state !== 'open') throw refused('INVALID_STATE', said('refuse.clearingJob.notOpen'));
  }

  /** The appointment, the quotation and the yes to it, at the file's own doors. The trader is not told of a quotation it just chose. */
  private appoint(job: ClearingJob, offer: ClearingJobOffer, by: JobHand & { did?: string }, authorise: { terms?: MandateTerms; signer?: MandateSigner } | undefined, now: number): void {
    if (job.fileKind === 'import') {
      this.imports.appoint(job.fileId, offer.entityId, by.entityId, by.name, now, authorise);
      this.imports.quoteFee(job.fileId, offer.entityId, offer.amount, offer.words, offer.by, now, { currency: offer.currency, quiet: true });
      this.imports.acceptFee(job.fileId, by.entityId, by.name, now);
      return;
    }
    if (job.fileKind === 'export') {
      this.exports.appointAgent(job.fileId, by.entityId, offer.entityId, by.name, now, authorise);
      this.exports.quoteFee(job.fileId, offer.entityId, { amount: offer.amount, currency: offer.currency, note: offer.words }, offer.by, now, true);
      this.exports.acceptFee(job.fileId, by.entityId, by.name, now);
      return;
    }
    const on = this.freight.sideFile(job.fileId);
    if (!on) throw refused('NOT_FOUND', said('refuse.clearingJob.noSuchFile'));
    this.freight.appoint(on.freight, by.entityId, { side: on.side, agentEntityId: offer.entityId }, by.name, authorise, now);
    this.freight.quoteFee(on.freight, offer.entityId, on.side, { amount: offer.amount, currency: offer.currency, note: offer.words }, offer.by, now, true);
    this.freight.agreeFee(on.freight, on.side, { name: by.name, entityId: by.entityId, ...(by.did ? { did: by.did } : {}) }, now);
  }

  private close(job: ClearingJob, how: Pick<ClearingJob, 'state' | 'why' | 'closedBy'>, now: number): void {
    Object.assign(job, { ...how, closedAt: new Date(now).toISOString() });
    this.jobs.set(job.jobId, job);
  }

  private mine(j: ClearingJob, now: number): ClearingJobMine {
    // The firms as the directory shows them inside the apps, read once for all the offers.
    const standing = j.offers.filter((o) => !o.withdrawnAt);
    const firms = new Map(standing.length && this.directory ? this.directory.choose('clearing_agent', j.traderEntityId).items.map((f) => [f.id, f]) : []);
    return {
      ...shown(j),
      goods: j.goods,
      ...(j.words ? { words: j.words } : {}),
      state: j.state,
      ...(j.why ? { why: j.why } : {}),
      ...(j.closedAt ? { closedAt: j.closedAt } : {}),
      told: j.told,
      offers: standing.map((o) => {
        const e = this.entities.find(o.entityId);
        const whyNot = j.state === 'open' && e ? this.whyNot(e, j.country, now) : undefined;
        const firm = firms.get(o.entityId);
        return {
          offerId: o.offerId,
          entityId: o.entityId,
          name: e?.name ?? o.entityId,
          ...(firm ? { firm } : {}),
          amount: o.amount,
          currency: o.currency,
          ...(o.words ? { words: o.words } : {}),
          at: o.at,
          ...(o.changedAt ? { changedAt: o.changedAt } : {}),
          ...(whyNot ? { whyNot } : {}),
        };
      }),
    };
  }

  private rowOf(job: ClearingJob, entityId: string, now: number): ClearingWorkRow {
    return this.workFor(entityId, now).items.find((r) => r.jobId === job.jobId)!;
  }

  /** The place a file's own words mean, where they mean one: "Mombasa" by sea is the port, by air the airport. */
  private placeOfFile(file: ClearingJobFile): ClearancePlace | undefined {
    if (!file.place) return undefined;
    const found = placesMeant(file.place).map((id) => clearancePlace(id)!);
    const kinds = file.mode ? KIND_BY_MODE[file.mode] : undefined;
    const fitting = kinds ? found.filter((p) => kinds.includes(p.kind)) : found;
    return fitting.length === 1 ? fitting[0] : undefined;
  }

  /** A company that clears: by its activity, its appointments, or what it says it clears — the directory's own rule. */
  private isAgent(e: Entity): boolean {
    return e.kind === 'business' && (this.directory?.kindsOfCompany(e).includes('clearing_agent') ?? true);
  }

  /** Who hears of a job: a clearing agent who may offer, works there or in its country, and clears such goods — or has not said what it clears. Ordinary goods: every one of them. */
  private agentsFor(job: ClearingJob, now: number): Entity[] {
    return this.entities.list().filter((e) => {
      if (e.entityId === job.traderEntityId || !this.isAgent(e) || this.whyNot(e, job.country, now)) return false;
      if (this.fits(e, job) === 'elsewhere') return false;
      const says = this.imports.offerOf(e.entityId)?.specialisms ?? [];
      return !job.kinds.length || !says.length || says.some((s) => job.kinds.includes(s));
    });
  }

  private fits(e: Entity, job: ClearingJob): JobFit {
    const at = this.imports.placesOfAgent(e.entityId);
    if (job.placeId ? at.has(job.placeId) : (this.imports.offerOf(e.entityId)?.places ?? []).some((p) => foldPlace(p) === foldPlace(job.place))) return 'place';
    if (e.jurisdiction?.toUpperCase() === job.country.toUpperCase()) return 'country';
    return [...at].some((id) => clearancePlace(id)?.countries.includes(job.country)) ? 'country' : 'elsewhere';
  }

  private whyNot(e: Entity, country: string, now: number): JobWhyNot | undefined {
    if (!listedPublicly(e)) return 'company';
    if (this.conduct && !this.conduct.kept(e.entityId)) return 'conduct';
    try {
      this.licences?.assertMayClear(e.entityId, country, now);
      return undefined;
    } catch (err) {
      if (err instanceof GlosError) return 'licence';
      throw err;
    }
  }

  /** The same three, each in its own words, at the door. */
  private requireMayOffer(e: Entity, country: string, now: number): void {
    if (!this.isAgent(e)) throw refused('FORBIDDEN', said('refuse.clearingJob.onlyAgents'));
    if (!listedPublicly(e)) throw refused('INVALID_STATE', said('refuse.clearingJob.notCheckedYet'));
    if (this.conduct && !this.conduct.kept(e.entityId)) throw refused('INVALID_STATE', said('refuse.clearingJob.conductFirst'));
    this.licences?.assertMayClear(e.entityId, country, now);
  }

  private tellOffered(job: ClearingJob, title: 'clearingJob.takenOff.title' | 'clearingJob.notChosen.title' | 'clearingJob.over.titleAgent', body: 'clearingJob.takenOff.body' | 'clearingJob.notChosen.body' | 'clearingJob.over.bodyAgent', act: string, exceptOffer?: string, exceptEntity?: string): void {
    for (const o of job.offers) {
      if (o.withdrawnAt || o.offerId === exceptOffer || o.entityId === exceptEntity) continue;
      this.ring(o.entityId, clearJobLink(job.jobId), noticeOf(said(title, { place: job.place }), said(body, { place: job.place, goods: job.goods })), `${job.jobId}:${act}`);
    }
  }

  private ringTrader(job: ClearingJob, told: ReturnType<typeof noticeOf>, act: string): void {
    const file = this.fileOf(job.fileKind, job.fileId);
    if (file) this.ring(job.traderEntityId, file.link, told, `${job.jobId}:${act}`);
  }

  private ring(toEntityId: string, link: string, told: ReturnType<typeof noticeOf>, act: string): void {
    const did = this.entities.find(toEntityId)?.did;
    if (!did) return;
    void this.notifications?.notify(did, { kind: 'freight_problem', ...told, link, tag: `clearing-job:${act}` }).catch(() => undefined);
  }

  private nameOf(entityId: string): string {
    return this.entities.find(entityId)?.name ?? entityId;
  }

  private countrySaid(code: string) {
    return countryName(catalogueEntry(code)?.name ?? code, code);
  }

  private nextCode(): string {
    const highest = [...this.jobs.values()].reduce((n, j) => Math.max(n, Number(j.code.slice(4)) || 0), 0);
    return `CLR-${String(highest + 1).padStart(3, '0')}`;
  }
}

/** The moment it is over: thirty days after it was put out, or the end of the day after the one it is wanted by. */
function endOf(j: ClearingJob): number {
  const stands = Date.parse(j.putAt) + JOB_DAYS * DAY;
  return j.wantedBy ? Math.max(stands, Date.parse(`${j.wantedBy}T00:00:00Z`) + 2 * DAY) : stands;
}

function shown(j: ClearingJob): ClearingJobShown {
  const at = clearancePlace(j.placeId);
  return {
    jobId: j.jobId,
    code: j.code,
    country: j.country,
    way: j.way,
    place: at?.name ?? j.place,
    ...(at ? { at } : {}),
    kinds: j.kinds,
    ...(j.mode ? { mode: j.mode } : {}),
    ...(j.wantedBy ? { wantedBy: j.wantedBy } : {}),
    putAt: j.putAt,
    until: new Date(endOf(j) - 1).toISOString().slice(0, 10),
  };
}

const daySaid = (ymd: string) => day(new Date(`${ymd}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), ymd);
