import type { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import type { EntityService } from '../../foundation/entity/entity.service';
import type { EventBus } from '../../foundation/events/event-bus.service';
import type { AgentService } from './agent.service';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import type { DispatchService } from './dispatch.service';
import type { DriverService } from './driver.service';
import type { FleetManagerService } from './fleet-manager.service';
import type { NotificationService } from './notification.service';
import type { NotificationPayload } from './notification.types';
import type { ParcelService } from './parcel.service';
import { RatingReviewController } from './rating-review.controller';
import { RatingReviewService } from './rating-review.service';
import { RatingService } from './rating.service';

const DAY = 86_400_000;
const AMOS = 'did:drv:amos';
const LONER = 'did:drv:loner';
const OFFICE = 'did:fleet:kilima';
const FATUMA = { name: 'Fatuma Ali', key: 'operator:op-fatuma' };
const DAWIT = { name: 'Dawit Bekele', key: 'operator:op-dawit' };
const START = Date.parse('2026-12-27T10:00:00.000Z');

/** 2026-12-27 — A LOW RATING IS LOOKED AT BY A PERSON: the number opens a question, and only a member of staff stops anything. */
describe('a low rating, looked at by a person', () => {
  let ratings: RatingService;
  let reviews: RatingReviewService;
  let told: Array<{ to: string } & NotificationPayload>;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(START);
    told = [];
    const drivers: Record<string, { did: string; displayName: string; managerDid?: string }> = { [AMOS]: { did: AMOS, displayName: 'Amos', managerDid: OFFICE }, [LONER]: { did: LONER, displayName: 'Lea' } };
    ratings = new RatingService({} as ParcelService, {} as AgentService, { updateReputation: () => undefined } as unknown as OperationalStore, { publish: () => Promise.resolve() } as unknown as EventBus);
    reviews = new RatingReviewService(
      ratings,
      { find: (did: string) => drivers[did], countryOfWork: () => 'KE' } as unknown as DriverService,
      { list: () => [{ did: OFFICE, companyName: 'Kilima Haulage Ltd', tradingName: 'Kilima Haulage' }] } as unknown as FleetManagerService,
      { find: (did: string) => (did === 'shop1' ? { shopName: 'Duka la Amina' } : undefined) } as unknown as AgentService,
      { byDid: (did: string) => (did === 'biz1' ? { name: 'Safi Stores' } : undefined) } as unknown as EntityService,
      { findFreight: () => ({ code: 'LD-7', postedByName: 'Joseph' }) } as unknown as DispatchService,
      { notify: (to: string, p: NotificationPayload) => (told.push({ to, ...p }), Promise.resolve()) } as unknown as NotificationService,
    );
  });
  afterEach(() => {
    jest.useRealTimers();
    useCountryRuleBook(undefined);
  });

  const rate = (did: string, ...stars: number[]) => stars.forEach((s, i) => ratings.rateDriver({ driverDid: did, byAgentDid: `shop${i + 1}`, stars: s, issues: s < 3 ? ['LATE_ARRIVAL'] : [] }));
  const to = (did: string) => told.filter((t) => t.to === did).map((t) => t.title);
  const later = (days: number) => jest.setSystemTime(Date.now() + days * DAY);
  const id = (did = AMOS) => reviews.mine(did).review!.reviewId;
  const paused = (did = AMOS, days: 7 | 14 | 28 = 14) => {
    rate(did, 1, 2, 1);
    reviews.answer(did, id(did), 'The road was closed for three days');
    return reviews.pause(did, id(did), 'Three shops say you came late', days, FATUMA);
  };

  it('two bad ratings open nothing; the third opens a review, tells the driver once, and stops nothing', () => {
    rate(AMOS, 1, 1);
    expect(reviews.mine(AMOS)).toMatchObject({ isNew: true, ratings: [] });
    expect(reviews.mine(AMOS)).not.toHaveProperty('review');
    rate(AMOS, 1, 1, 2);
    expect(reviews.mine(AMOS)).toMatchObject({ average: 1.33, count: 3, limit: 2.5, on: true, review: { state: 'open', mayAnswer: true, mayObject: false, answerBy: '2026-12-30T23:59:59.999Z' } });
    expect(ratings.loadsPaused(AMOS)).toBeUndefined();
    rate(AMOS, 1, 1, 2, 1);
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ to: AMOS, kind: 'rating_review', link: '/?go=rating', title: 'Your rating is low: 1.33 out of 5', body: 'Nothing is stopped. SeeBuyGet staff will look at it. Do you want to say something first? You can until 30 December 2026.' });
  });

  it('the driver reads what the number is made of, and never who gave it nor on which day', () => {
    rate(AMOS, 1, 2);
    ratings.rateFreight({ freightId: 'f1', driverDid: AMOS, byDid: 'biz1', stars: 1, issues: ['ROUGH_HANDLING'] });
    const mine = reviews.mine(AMOS);
    expect(mine.ratings).toHaveLength(3);
    expect(mine.ratings).toContainEqual({ stars: 1, issues: ['ROUGH_HANDLING'], month: '2026-12', about: 'load' });
    // The load's own name whole: a review's random number may end in f1 too, one time in 256.
    expect(JSON.stringify(mine)).not.toMatch(/shop1|biz1|"f1"|Safi|Amina/);
  });

  it('staff may leave the loads open at any moment, and pause them only once the driver answered or had three days', () => {
    rate(AMOS, 1, 1, 1);
    expect(reviews.list()[0]).toMatchObject({ did: AMOS, name: 'Amos', fleet: 'Kilima Haulage', country: 'KE', state: 'open', mayPause: false });
    expect(reviews.staffWaiting()).toEqual([]);
    expect(() => reviews.pause(AMOS, id(), 'Late', 14, FATUMA)).toThrow(/may answer until 30 December 2026/);
    reviews.answer(AMOS, id(), 'My lorry broke down');
    expect(reviews.list()[0]).toMatchObject({ mayPause: true, answer: { words: 'My lorry broke down' } });
    expect(reviews.staffWaiting()).toEqual([{ did: AMOS, reviewId: id() }]);
    expect(() => reviews.answer(AMOS, id(), 'And one more thing')).toThrow(/said something already/);
    // Nobody answered at all: after the days.
    rate(LONER, 1, 1, 1);
    later(4);
    expect(reviews.list().find((r) => r.did === LONER)).toMatchObject({ mayPause: true });
    expect(reviews.pause(LONER, id(LONER), 'Three shops say you came late', 7, FATUMA)).toMatchObject({ state: 'paused', decision: { by: 'Fatuma Ali', days: 7 } });
  });

  it('a pause reaches every door, says its day and its reason, tells the office too, and never who decided', () => {
    paused();
    expect(ratings.loadsPaused(AMOS)).toEqual({ until: '2027-01-10T00:00:00.000Z' });
    const mine = told.filter((t) => t.to === AMOS).pop()!;
    expect(mine.title).toBe('No new loads for you until 10 January 2027');
    expect(mine.body).toContain('“Three shops say you came late”');
    expect(told.filter((t) => t.to === OFFICE)).toMatchObject([{ title: 'No new loads for Amos until 10 January 2027', link: '/?go=drivers' }]);
    expect(JSON.stringify([told, reviews.mine(AMOS)])).not.toContain('Fatuma');
    expect(reviews.briefOf(AMOS)).toEqual({ state: 'paused', until: '2027-01-10T00:00:00.000Z', mayAnswer: false, mayObject: true });
    // A courier with no office: nobody else is told.
    paused(LONER);
    expect(new Set(told.map((t) => t.to))).toEqual(new Set([AMOS, OFFICE, LONER]));
  });

  it('a pause ends by itself on its day, and the driver and the office are told', () => {
    paused(AMOS, 7);
    later(6);
    expect(ratings.loadsPaused(AMOS)).toBeDefined();
    later(1);
    // Even before anybody wrote it down.
    expect(ratings.loadsPaused(AMOS)).toBeUndefined();
    expect(reviews.mine(AMOS).review).toMatchObject({ state: 'over', ended: { why: 'time' } });
    reviews.sweep();
    expect(to(AMOS).pop()).toBe('You can take new loads again');
    expect(to(OFFICE).pop()).toBe('Amos can take new loads again');
    const said = told.length;
    reviews.sweep();
    expect(told).toHaveLength(said);
  });

  it('a pause ends at once when the rating is above the floor again', () => {
    paused();
    for (const shop of ['a', 'b', 'c', 'd']) ratings.rateDriver({ driverDid: AMOS, byAgentDid: shop, stars: 5 });
    expect(ratings.loadsPaused(AMOS)).toBeUndefined();
    expect(told.filter((t) => t.to === AMOS).pop()).toMatchObject({ title: 'You can take new loads again', body: 'Your rating is good enough again.' });
  });

  it('the driver objects once, and somebody else than whoever paused looks again', () => {
    paused();
    reviews.object(AMOS, id(), 'I called every shop');
    expect(() => reviews.object(AMOS, id(), 'Again')).toThrow(/already that you disagree/);
    expect(reviews.staffWaiting()).toEqual([{ did: AMOS, reviewId: id(), objection: true, first: FATUMA }]);
    expect(reviews.list(FATUMA)[0].yours).toBe(true);
    expect(reviews.list(DAWIT)[0]).not.toHaveProperty('yours');
    expect(() => reviews.uphold(AMOS, id(), 'Still late', FATUMA)).toThrow(/somebody else looks again/);
    reviews.uphold(AMOS, id(), 'The shops say nobody called', DAWIT);
    expect(told.filter((t) => t.to === AMOS).pop()).toMatchObject({ title: 'Still no new loads for you until 10 January 2027', body: 'Somebody else of SeeBuyGet looked at it again and wrote: “The shops say nobody called”' });
    expect(() => reviews.uphold(AMOS, id(), 'Once more', DAWIT)).toThrow(/No objection/);
    expect(reviews.staffWaiting()).toEqual([]);
    expect(ratings.loadsPaused(AMOS)).toBeDefined();
  });

  it('an objection nobody answers in five days ends the pause', () => {
    paused(AMOS, 28);
    reviews.object(AMOS, id(), 'I called every shop');
    later(5);
    expect(ratings.loadsPaused(AMOS)).toBeDefined();
    later(1);
    expect(ratings.loadsPaused(AMOS)).toBeUndefined();
    reviews.sweep();
    expect(told.filter((t) => t.to === AMOS).pop()!.body).toMatch(/did not answer in time/);
  });

  it('whoever paused may end the pause, with a reason', () => {
    paused();
    expect(() => reviews.lift(AMOS, id(), '  ', FATUMA)).toThrow(/reads your words/);
    expect(reviews.lift(AMOS, id(), 'The road was closed, as you said', FATUMA)).toMatchObject({ state: 'over', ended: { why: 'lifted' }, lifted: { by: 'Fatuma Ali' } });
    expect(ratings.loadsPaused(AMOS)).toBeUndefined();
    expect(told.filter((t) => t.to === AMOS).pop()!.body).toContain('“The road was closed, as you said”');
  });

  it('after a decision nobody is looked at again for the same ratings: three new ones open the next', () => {
    rate(AMOS, 1, 1, 1);
    const first = id();
    reviews.keep(AMOS, first, 'The road was closed that week', FATUMA);
    expect(told.filter((t) => t.to === AMOS).pop()).toMatchObject({ title: 'You keep taking loads' });
    expect(() => reviews.pause(AMOS, first, 'Late', 7, DAWIT)).toThrow(/over already/);
    later(1);
    reviews.sweep();
    ratings.rateDriver({ driverDid: AMOS, byAgentDid: 'x1', stars: 1 });
    ratings.rateDriver({ driverDid: AMOS, byAgentDid: 'x2', stars: 1 });
    expect(id()).toBe(first);
    ratings.rateDriver({ driverDid: AMOS, byAgentDid: 'x3', stars: 1 });
    expect(id()).not.toBe(first);
    expect(reviews.list()).toHaveLength(1);
    expect(reviews.list()[0]).toMatchObject({ state: 'open', before: [{ act: 'kept', by: 'Fatuma Ali', ended: 'kept' }] });
  });

  it('a decision about a review the page no longer shows is refused', () => {
    rate(AMOS, 1, 1, 1);
    const old = id();
    ratings.rateDriver({ driverDid: AMOS, byAgentDid: 'shop1', stars: 5 });
    ratings.rateDriver({ driverDid: AMOS, byAgentDid: 'shop2', stars: 5 });
    expect(told.filter((t) => t.to === AMOS).pop()).toMatchObject({ title: 'Nobody has to look at your rating any more' });
    rate(AMOS, 1, 1, 1);
    expect(id()).not.toBe(old);
    expect(() => reviews.keep(AMOS, old, 'Fine', FATUMA)).toThrow(/over already/);
    expect(() => reviews.keep('did:drv:nobody', old, 'Fine', FATUMA)).toThrow(/Nobody is looking/);
  });

  it('a country that turned it off: no review opens, and a pause that runs is over', () => {
    paused();
    useCountryRuleBook(ruleBookOf({ KE: { low_rating_pause: { on: false } } }));
    expect(ratings.loadsPaused(AMOS)).toBeUndefined();
    reviews.sweep();
    expect(told.filter((t) => t.to === AMOS).pop()!.body).toMatch(/no longer pauses loads/);
    rate(LONER, 1, 1, 1);
    expect(reviews.mine(LONER)).toMatchObject({ on: false });
    expect(reviews.mine(LONER)).not.toHaveProperty('review');
  });

  it('staff read who gave each rating; what is over is forgotten after thirteen months, and with the account', () => {
    rate(AMOS, 1, 1);
    ratings.rateFreight({ freightId: 'f1', driverDid: AMOS, byDid: 'biz1', stars: 1 });
    expect(reviews.list()[0].ratings.map((r) => r.by).sort()).toEqual(['Duka la Amina', 'Safi Stores', undefined].sort());
    expect(reviews.list()[0].ratings.filter((r) => r.load).map((r) => [r.by, r.load])).toEqual([['Safi Stores', 'LD-7']]);
    reviews.keep(AMOS, id(), 'The road was closed that week', FATUMA);
    later(390);
    reviews.sweep();
    expect(reviews.list()).toHaveLength(1);
    later(30);
    reviews.sweep();
    expect(reviews.list()).toHaveLength(0);
    paused(LONER);
    reviews.forget(LONER);
    expect(ratings.loadsPaused(LONER)).toBeUndefined();
  });

  it('a driver whom the old rule shut out has a review opened at the first look', () => {
    // Rated while nobody listened: as every rating before today.
    ratings.registerReviews({ rated: () => undefined, pausedOf: (did, now) => reviews.pausedOf(did, now) });
    rate(AMOS, 1, 1, 1);
    expect(told).toEqual([]);
    reviews.sweep();
    expect(to(AMOS)).toEqual(['Your rating is low: 1 out of 5']);
    expect(ratings.loadsPaused(AMOS)).toBeUndefined();
  });

  it('the driver’s doors are for the driver alone, from the sign-in', () => {
    const door = new RatingReviewController(reviews);
    rate(AMOS, 1, 1, 1);
    expect(door.mine({ active: true, role: 'driver', did: AMOS }).count).toBe(3);
    expect(() => door.mine({ active: true, role: 'operator', did: 'op' })).toThrow(/Only a driver/);
    expect(door.answer({ reviewId: id(), words: 'My lorry broke down' }, { active: true, role: 'driver', did: AMOS }).review).toMatchObject({ mayAnswer: false });
    expect(door.list({ active: true, role: 'operator' }).items).toHaveLength(1);
  });
});
