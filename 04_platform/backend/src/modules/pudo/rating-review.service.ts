import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { EntityService } from '../../foundation/entity/entity.service';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AgentService } from './agent.service';
import { lowRatingPauseOn } from './country-checklist';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { dayOfMoment, noticeOf, said, type Said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import { NotificationService } from './notification.service';
import {
  ANSWER_DAYS,
  KEEP_MONTHS,
  NEW_RATINGS_AGAIN,
  OBJECTION_DAYS,
  REVIEW_WORDS_MOST,
  type MyRatingReview,
  type MyRatingView,
  type PauseDays,
  type RatingReview,
  type RatingReviewRow,
  type ReviewEnd,
  type ReviewState,
} from './rating-review.types';
import { RATING_FLOOR, RatingService, belowFloor, type DriverRatingRecord } from './rating.service';

const DAY = 86_400_000;
export const REVIEW_SWEEP_MS = 3_600_000;

const iso = (ms: number): string => new Date(ms).toISOString();
/** The end of the day that many days on: a day somebody is given counts in full. */
const endOfDay = (now: number, days: number): string => `${iso(now + days * DAY).slice(0, 10)}T23:59:59.999Z`;
/** The start of the day that many days on: a pause "until 3 January" is over on 3 January. */
const startOfDay = (now: number, days: number): string => `${iso(now + days * DAY).slice(0, 10)}T00:00:00.000Z`;

/**
 * 2026-12-27 — A LOW RATING IS LOOKED AT BY A PERSON (rating-review.types.ts says how it goes).
 *
 * The one thing that keeps a driver from new loads for their rating is a member of staff's decision, held here: DispatchService asks
 * RatingService.loadsPaused, which asks `pausedOf`. That is worked out each time it is asked (`over`), so a pause whose days are over, or
 * whose driver's rating rose, stops no load even before the hourly look has written it down and told the driver.
 */
@Injectable()
export class RatingReviewService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RatingReviewService.name);
  /** The reviews of each driver, the oldest first. */
  private readonly reviews = new PersistentMap<string, RatingReview[]>('pudo-rating-reviews');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly ratings: RatingService,
    private readonly drivers: DriverService,
    @Optional() private readonly fleets?: FleetManagerService,
    @Optional() private readonly agents?: AgentService,
    @Optional() private readonly entities?: EntityService,
    @Optional() private readonly dispatch?: DispatchService,
    @Optional() private readonly notifications?: NotificationService,
  ) {
    this.ratings.registerReviews({
      rated: (did) => {
        // A rating is given whatever happens here: the hourly look opens what this could not.
        try {
          this.look(did);
        } catch (err) {
          this.logger.warn(`a low rating was not looked at: ${(err as Error).message}`);
        }
      },
      pausedOf: (did, now) => this.pausedOf(did, now),
    });
  }

  onApplicationBootstrap(): void {
    if (process.env.JEST_WORKER_ID) return;
    this.timer = setInterval(() => this.run(), REVIEW_SWEEP_MS);
    this.timer.unref?.();
    // The first look soon after the start: a driver the old rule shut out has their review opened then.
    setTimeout(() => this.run(), 60_000).unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private run(): void {
    try {
      this.sweep();
    } catch (err) {
      this.logger.warn(`the low ratings were not looked at: ${(err as Error).message}`);
    }
  }

  /** Every driver who has a rating: end what is over, open what is new, and forget what is over for thirteen months. */
  sweep(now: number = Date.now()): void {
    for (const did of new Set([...this.ratings.ratedDrivers(), ...this.reviews.keys()])) this.look(did, now);
    const before = new Date(now);
    before.setUTCMonth(before.getUTCMonth() - KEEP_MONTHS);
    for (const [did, list] of [...this.reviews.entries()]) {
      const kept = list.filter((r) => !r.ended || Date.parse(r.ended.at) >= before.getTime());
      if (kept.length === list.length) continue;
      if (kept.length) this.reviews.set(did, kept);
      else this.reviews.delete(did);
    }
  }

  /** One driver: end their review if it is over, and open one if their rating is too low and none runs. */
  look(did: string, now: number = Date.now()): void {
    this.settle(did, now);
    const driver = this.drivers.find(did);
    if (!driver || !this.onFor(did)) return;
    const rating = this.ratings.driverRating(did);
    if (!belowFloor(rating)) return;
    const list = this.reviews.get(did) ?? [];
    const last = list[list.length - 1];
    if (last && !last.ended) return;
    // Decided before: only what came in since makes a new question. The same ratings are never looked at twice.
    if (last?.decision && this.ratings.driverRatingsFor(did).filter((r) => r.at > last.decision!.at).length < NEW_RATINGS_AGAIN) return;
    const review: RatingReview = { reviewId: `rrv_${randomBytes(6).toString('hex')}`, openedAt: iso(now), average: rating.average, count: rating.count, answerBy: endOfDay(now, ANSWER_DAYS) };
    this.reviews.set(did, [...list, review]);
    this.tell(did, said('ratingReview.opened.title', { average: rating.average }), said('ratingReview.opened.body', { date: dayOfMoment(review.answerBy) }), review);
  }

  /** New loads are paused for this driver, by a member of staff's decision that still stands: until when. */
  pausedOf(did: string, now: number = Date.now()): { until: string } | undefined {
    const review = this.last(did);
    if (!review?.decision?.until || this.over(did, review, now)) return undefined;
    return { until: review.decision.until };
  }

  /* ------------------------------------------------------------------------------------------------ the driver's own -- */

  mine(did: string, now: number = Date.now()): MyRatingView {
    const rating = this.ratings.driverRating(did);
    const review = this.last(did);
    return {
      average: rating.average,
      count: rating.count,
      isNew: rating.isNew,
      limit: RATING_FLOOR,
      on: this.onFor(did),
      objectionDays: OBJECTION_DAYS,
      // Fewer than three, and a line would say who gave it: no line until there are three, as no number is shown either.
      ratings: rating.isNew ? [] : this.newestFirst(did).map((r) => ({ stars: r.stars, issues: [...r.issues], month: r.at.slice(0, 7), about: r.freightId ? ('load' as const) : ('counter' as const) })),
      ...(review ? { review: this.mineOf(did, review, now) } : {}),
    };
  }

  /** What the driver's own record says of it, beside their rating: enough for a note with one button. Nothing where nothing runs. */
  briefOf(did: string, now: number = Date.now()): { state: 'open' | 'paused'; until?: string; answerBy?: string; mayAnswer: boolean; mayObject: boolean } | undefined {
    const review = this.last(did);
    if (!review) return undefined;
    const m = this.mineOf(did, review, now);
    if (m.state === 'over') return undefined;
    return { state: m.state, ...(m.state === 'paused' ? { until: m.decision?.until } : { answerBy: m.answerBy }), mayAnswer: m.mayAnswer, mayObject: m.mayObject };
  }

  /** The driver says something before anybody decides. Once: it is what the decision is made on. */
  answer(did: string, reviewId: string, words: string, now: number = Date.now()): MyRatingView {
    const review = this.running(did, reviewId, now);
    if (review.decision) throw refused('INVALID_STATE', said('refuse.ratingReview.decidedAlready'));
    if (review.answer) throw refused('INVALID_STATE', said('refuse.ratingReview.saidAlready'));
    review.answer = { words: this.words(words, 'refuse.ratingReview.sayMore', 'words'), at: iso(now) };
    this.keepReview(did, review);
    return this.mine(did, now);
  }

  /** The driver does not agree with the pause. Once: a different member of staff looks. */
  object(did: string, reviewId: string, words: string, now: number = Date.now()): MyRatingView {
    const review = this.running(did, reviewId, now);
    if (review.decision?.act !== 'paused') throw refused('INVALID_STATE', said('refuse.ratingReview.notPaused'));
    if (review.objection) throw refused('INVALID_STATE', said('refuse.ratingReview.objectedAlready'));
    review.objection = { words: this.words(words, 'refuse.ratingReview.sayMore', 'words'), at: iso(now), answerBy: endOfDay(now, OBJECTION_DAYS) };
    this.keepReview(did, review);
    return this.mine(did, now);
  }

  /* --------------------------------------------------------------------------------------------------- staff's own -- */

  /** Every review: what runs first, the oldest first; then what is over, the newest first. */
  list(reader?: Signer, now: number = Date.now()): RatingReviewRow[] {
    const rows: RatingReviewRow[] = [];
    for (const [did, list] of this.reviews.entries()) {
      const review = list[list.length - 1];
      if (review) rows.push(this.row(did, review, list.slice(0, -1), reader, now));
    }
    const over = (r: RatingReviewRow): number => (r.state === 'over' ? 1 : 0);
    return rows.sort((a, b) => over(a) - over(b) || (over(a) ? b.openedAt.localeCompare(a.openedAt) : a.openedAt.localeCompare(b.openedAt)));
  }

  /** The loads stay open to this driver. At any moment while nobody decided. */
  keep(did: string, reviewId: string, reason: string, staff: Signer, now: number = Date.now()): RatingReviewRow {
    const review = this.undecided(did, reviewId, now);
    const why = this.words(reason, 'refuse.ratingReview.reasonNeeded', 'reason');
    review.decision = { act: 'kept', reason: why, by: staff.name, byKey: staff.key ?? '', at: iso(now) };
    review.ended = { at: iso(now), why: 'kept' };
    this.keepReview(did, review);
    this.tell(did, said('ratingReview.kept.title'), said('ratingReview.kept.body', { reason: why }), review);
    return this.rowOf(did, staff, now);
  }

  /** No new loads for one, two or four weeks. Only once the driver answered, or had the days to. */
  pause(did: string, reviewId: string, reason: string, days: PauseDays, staff: Signer, now: number = Date.now()): RatingReviewRow {
    const review = this.undecided(did, reviewId, now);
    if (!mayPause(review, now)) throw refused('INVALID_STATE', said('refuse.ratingReview.tooEarly', { date: dayOfMoment(review.answerBy) }));
    const why = this.words(reason, 'refuse.ratingReview.reasonNeeded', 'reason');
    const until = startOfDay(now, days);
    review.decision = { act: 'paused', reason: why, by: staff.name, byKey: staff.key ?? '', at: iso(now), days, until };
    this.keepReview(did, review);
    const date = dayOfMoment(until);
    this.tell(did, said('ratingReview.paused.title', { date }), said('ratingReview.paused.body', { reason: why }), review);
    this.tellOffice(did, (name) => [said('ratingReview.officePaused.title', { name, date }), said('ratingReview.officePaused.body', { reason: why, name })], review);
    return this.rowOf(did, staff, now);
  }

  /** The second look: the pause stands. Never by whoever paused. */
  uphold(did: string, reviewId: string, reason: string, staff: Signer, now: number = Date.now()): RatingReviewRow {
    const review = this.paused(did, reviewId, now);
    if (!review.objection || review.second) throw refused('INVALID_STATE', said('refuse.ratingReview.noObjection'));
    if (sameSigner({ name: review.decision!.by, key: review.decision!.byKey }, staff)) throw refused('CONFLICT', said('refuse.ratingReview.another'));
    const why = this.words(reason, 'refuse.ratingReview.reasonNeeded', 'reason');
    review.second = { reason: why, by: staff.name, at: iso(now) };
    this.keepReview(did, review);
    this.tell(did, said('ratingReview.upheld.title', { date: dayOfMoment(review.decision!.until!) }), said('ratingReview.upheld.body', { reason: why }), review);
    return this.rowOf(did, staff, now);
  }

  /** The pause ends now. By anybody of staff, whoever paused included: giving work back needs no second person. */
  lift(did: string, reviewId: string, reason: string, staff: Signer, now: number = Date.now()): RatingReviewRow {
    const review = this.paused(did, reviewId, now);
    const why = this.words(reason, 'refuse.ratingReview.reasonNeeded', 'reason');
    review.lifted = { reason: why, by: staff.name, at: iso(now) };
    review.ended = { at: iso(now), why: 'lifted' };
    this.keepReview(did, review);
    this.tell(did, said('ratingReview.again.title'), said('ratingReview.lifted.body', { reason: why }), review);
    this.tellOpenAgain(did, review);
    return this.rowOf(did, staff, now);
  }

  /** What waits on staff: a review the driver answered (or had the days to), and an objection — that one not for whoever paused. */
  staffWaiting(now: number = Date.now()): Array<{ did: string; reviewId: string; objection?: true; first?: Signer }> {
    return [...this.reviews.keys()].flatMap((did) => {
      const review = this.last(did);
      if (!review || this.over(did, review, now)) return [];
      if (!review.decision) return mayPause(review, now) ? [{ did, reviewId: review.reviewId }] : [];
      return review.objection && !review.second ? [{ did, reviewId: review.reviewId, objection: true as const, first: { name: review.decision.by, key: review.decision.byKey } }] : [];
    });
  }

  /** The account is closed: what was written about its rating goes with it. */
  forget(did: string): void {
    this.reviews.delete(did);
  }

  /* -------------------------------------------------------------------------------------------------------- the rule -- */

  /** Why a review is over, if it is — whether or not it was written down yet. */
  private over(did: string, review: RatingReview, now: number): ReviewEnd | undefined {
    if (review.ended) return review.ended.why;
    if (!this.onFor(did)) return 'switchedOff';
    if (!belowFloor(this.ratings.driverRating(did))) return 'recovered';
    if (!review.decision?.until) return undefined;
    if (now >= Date.parse(review.decision.until)) return 'time';
    if (review.objection && !review.second && now > Date.parse(review.objection.answerBy)) return 'unanswered';
    return undefined;
  }

  /** Write down that a review is over, and tell the driver — and their office, where loads were paused. */
  private settle(did: string, now: number): void {
    const review = this.last(did);
    if (!review || review.ended) return;
    const why = this.over(did, review, now);
    if (!why) return;
    review.ended = { at: iso(now), why };
    this.keepReview(did, review);
    if (review.decision?.act !== 'paused') {
      // Nothing was ever stopped: said only where there is good news to say, or the driver would go on waiting.
      this.tell(did, said('ratingReview.closed.title'), said(why === 'recovered' ? 'ratingReview.closed.recovered' : 'ratingReview.closed.switchedOff'), review);
      return;
    }
    this.tell(did, said('ratingReview.again.title'), said(AGAIN[why] ?? 'ratingReview.again.time'), review);
    this.tellOpenAgain(did, review);
  }

  private onFor(did: string): boolean {
    return lowRatingPauseOn(this.drivers.find(did) ? this.drivers.countryOfWork(did) : undefined);
  }

  /* ------------------------------------------------------------------------------------------------------ the record -- */

  private last(did: string): RatingReview | undefined {
    const list = this.reviews.get(did);
    return list?.[list.length - 1];
  }

  private keepReview(did: string, review: RatingReview): void {
    this.reviews.set(did, (this.reviews.get(did) ?? []).map((r) => (r.reviewId === review.reviewId ? review : r)));
  }

  /** The driver's review that runs, and the one the caller was looking at: anything else is refused, so nobody decides on an old page. */
  private running(did: string, reviewId: string, now: number): RatingReview {
    this.settle(did, now);
    const review = this.last(did);
    if (!review) throw refused('NOT_FOUND', said('refuse.ratingReview.noSuch'));
    if (review.ended || review.reviewId !== reviewId) throw refused('INVALID_STATE', said('refuse.ratingReview.over'));
    return review;
  }

  private undecided(did: string, reviewId: string, now: number): RatingReview {
    const review = this.running(did, reviewId, now);
    if (review.decision) throw refused('INVALID_STATE', said('refuse.ratingReview.decidedAlready'));
    return review;
  }

  private paused(did: string, reviewId: string, now: number): RatingReview {
    const review = this.running(did, reviewId, now);
    if (review.decision?.act !== 'paused') throw refused('INVALID_STATE', said('refuse.ratingReview.notPaused'));
    return review;
  }

  private words(typed: string, missing: 'refuse.ratingReview.sayMore' | 'refuse.ratingReview.reasonNeeded', field: string): string {
    const words = (typed ?? '').trim();
    if (words.length < 3) throw refused('FIELD_REQUIRED', said(missing), { field });
    return words.slice(0, REVIEW_WORDS_MOST);
  }

  private newestFirst(did: string): DriverRatingRecord[] {
    return this.ratings.driverRatingsFor(did).sort((a, b) => b.at.localeCompare(a.at));
  }

  /* ----------------------------------------------------------------------------------------------------- how it reads -- */

  private stateOf(did: string, review: RatingReview, now: number): ReviewState {
    return this.over(did, review, now) ? 'over' : review.decision ? 'paused' : 'open';
  }

  private endedOf(did: string, review: RatingReview, now: number): { ended?: { at: string; why: ReviewEnd } } {
    const why = this.over(did, review, now);
    return review.ended ? { ended: review.ended } : why ? { ended: { at: iso(now), why } } : {};
  }

  private mineOf(did: string, review: RatingReview, now: number): MyRatingReview {
    const state = this.stateOf(did, review, now);
    const d = review.decision;
    return {
      reviewId: review.reviewId,
      state,
      openedAt: review.openedAt,
      answerBy: review.answerBy,
      mayAnswer: state === 'open' && !review.answer,
      mayObject: state === 'paused' && !review.objection,
      ...(review.answer ? { answer: review.answer } : {}),
      // Staff's reason, never who.
      ...(d ? { decision: { act: d.act, reason: d.reason, at: d.at, ...(d.until ? { until: d.until } : {}) } } : {}),
      ...(review.objection ? { objection: review.objection } : {}),
      ...(review.second ? { second: { reason: review.second.reason, at: review.second.at } } : {}),
      ...(review.lifted ? { lifted: { reason: review.lifted.reason, at: review.lifted.at } } : {}),
      ...this.endedOf(did, review, now),
    };
  }

  private rowOf(did: string, reader: Signer, now: number): RatingReviewRow {
    const list = this.reviews.get(did)!;
    return this.row(did, list[list.length - 1], list.slice(0, -1), reader, now);
  }

  private row(did: string, review: RatingReview, earlier: RatingReview[], reader: Signer | undefined, now: number): RatingReviewRow {
    const driver = this.drivers.find(did);
    const rating = this.ratings.driverRating(did);
    const d = review.decision;
    const fleet = this.fleetName(driver?.managerDid);
    return {
      did,
      name: driver?.displayName ?? '',
      ...(driver ? { country: this.drivers.countryOfWork(did) } : {}),
      ...(fleet ? { fleet } : {}),
      reviewId: review.reviewId,
      state: this.stateOf(did, review, now),
      openedAt: review.openedAt,
      average: review.average,
      count: review.count,
      averageNow: rating.average,
      countNow: rating.count,
      answerBy: review.answerBy,
      mayPause: !d && mayPause(review, now),
      ...(review.answer ? { answer: review.answer } : {}),
      ...(d ? { decision: { act: d.act, reason: d.reason, by: d.by, at: d.at, ...(d.days ? { days: d.days, until: d.until } : {}) } } : {}),
      ...(review.objection ? { objection: review.objection } : {}),
      ...(d && reader && sameSigner({ name: d.by, key: d.byKey }, reader) ? { yours: true } : {}),
      ...(review.second ? { second: review.second } : {}),
      ...(review.lifted ? { lifted: review.lifted } : {}),
      ...this.endedOf(did, review, now),
      ratings: this.newestFirst(did).map((r) => {
        const f = r.freightId ? this.dispatch?.findFreight(r.freightId) : undefined;
        // Who gave it: a shop or a hub by its name, a sender by the business's or the name on the load. For staff alone.
        const by = this.agents?.find(r.byAgentDid)?.shopName ?? this.entities?.byDid(r.byAgentDid)?.name ?? f?.postedByName;
        return { stars: r.stars, issues: [...r.issues], at: r.at, ...(by ? { by } : {}), ...(r.freightId ? { load: f?.code ?? r.freightId } : {}) };
      }),
      before: [...earlier].reverse().map((r) => ({
        openedAt: r.openedAt,
        average: r.average,
        ...(r.decision ? { act: r.decision.act, reason: r.decision.reason, by: r.decision.by, ...(r.decision.until ? { until: r.decision.until } : {}) } : {}),
        ...(r.ended ? { ended: r.ended.why } : {}),
      })),
    };
  }

  private fleetName(managerDid: string | undefined): string | undefined {
    const m = managerDid ? this.fleets?.list().find((f) => f.did === managerDid) : undefined;
    return m ? m.tradingName || m.companyName : undefined;
  }

  /* ------------------------------------------------------------------------------------------------------ who is told -- */

  private tell(did: string, title: Said, body: Said, review: RatingReview): void {
    void this.notifications?.notify(did, { kind: 'rating_review', ...noticeOf(title, body), link: '/?go=rating', tag: `rating:${did}`, data: { reviewId: review.reviewId } }).catch(() => undefined);
  }

  /** A fleet plans its loads around its drivers: its office is told of a pause and of its end, as it is of a driver staff stopped. */
  private tellOffice(did: string, words: (name: string) => [Said, Said], review: RatingReview): void {
    const driver = this.drivers.find(did);
    if (!driver?.managerDid) return;
    const [title, body] = words(driver.displayName);
    void this.notifications?.notify(driver.managerDid, { kind: 'rating_review', ...noticeOf(title, body), link: '/?go=drivers', tag: `rating:${did}`, data: { driverDid: did, reviewId: review.reviewId } }).catch(() => undefined);
  }

  private tellOpenAgain(did: string, review: RatingReview): void {
    this.tellOffice(did, (name) => [said('ratingReview.officeAgain.title', { name }), said('ratingReview.officeAgain.body')], review);
  }
}

/** Staff may pause once the driver answered, or had the days to. */
function mayPause(review: RatingReview, now: number): boolean {
  return Boolean(review.answer) || now > Date.parse(review.answerBy);
}

/** What a driver reads when a pause ended by itself. */
const AGAIN = {
  time: 'ratingReview.again.time',
  recovered: 'ratingReview.again.recovered',
  unanswered: 'ratingReview.again.unanswered',
  switchedOff: 'ratingReview.again.switchedOff',
  kept: undefined,
  lifted: undefined,
} as const;
