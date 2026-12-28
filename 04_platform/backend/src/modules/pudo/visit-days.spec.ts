import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { ROLES_KEY } from '../../foundation/auth/scopes.decorator';
import { useCountryRuleBook, visitCountsOn } from './country-checklist';
import { UseDaysController } from './use-days.controller';
import { UseReportDto } from './use-days.types';
import { addVisits, isRobot, noVisits, visitParts, type VisitDay } from './visit-days';
import { VisitDaysService } from './visit-days.service';
import type { VisitDto } from './visit-days.types';

/*
 * 2026-12-28 — VISITS TO OUR SITE (visit-days.types.ts). What these hold: that nothing is counted in a country that did not switch it on, nor of a
 * visitor who turned it off, nor of a robot; that a row holds counts and never who, one cut at a time; that a number under ten is never said; that no
 * more go on than came; and that old days go.
 */
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Mobile Safari/537.36';
const T0 = Date.parse('2026-12-28T09:00:00Z');
const DAY = 86_400_000;
const on = (...countries: string[]) => useCountryRuleBook({ answerOf: (country: string, item: string) => (item === 'visit_counts' && countries.includes(country) ? { on: true } : undefined) } as never);
const from = (readCountry = 'KE', more: object = {}) => ({ client: 'home/v1', userAgent: ANDROID, lang: 'sw', readCountry, ...more });
const visit = (at: VisitDto['at'], n = 1, more: Partial<VisitDto> = {}): VisitDto => ({ at, from: 'search', landed: 'front', n, ...more });

describe('the visits to our site', () => {
  beforeEach(() => on('KE', 'NL'));
  afterEach(() => useCountryRuleBook(undefined as never));

  it('is off in every country until it is switched on there, and a switch of its own', () => {
    useCountryRuleBook({ answerOf: (_: string, item: string) => (item === 'use_counts' ? { on: true } : undefined) } as never);
    expect([visitCountsOn('KE'), visitCountsOn(undefined)]).toEqual([false, false]);
    on('KE');
    expect([visitCountsOn('KE'), visitCountsOn('NL')]).toEqual([true, false]);
  });

  it('counts nothing where it is off, where no country is known, of who turned it off, of another app, and of a robot', () => {
    on('KE');
    const s = new VisitDaysService();
    for (const who of [from('NL'), from(''), from('KE', { off: true }), from('KE', { client: 'driver/v1' }), from('KE', { client: 'tower/v1' })]) expect(s.report(who, [visit('open')], T0)).toBe(false);
    // A robot is not told anything about itself: it is answered as everybody, and not counted.
    expect(s.report(from('KE', { userAgent: 'Mozilla/5.0 (compatible; Googlebot/2.1)' }), [visit('open', 20)], T0)).toBe(true);
    expect(s.read(7, null, T0).items).toEqual([]);
    expect(s.read(7, null, T0).countingIn).toEqual(['KE']);
    expect([isRobot(undefined), isRobot('WhatsApp/2.23.20'), isRobot('Mozilla/5.0 (Linux; Android 10; CUBOT X20) Chrome/99 Mobile'), isRobot(ANDROID)]).toEqual([true, true, false, false]);
  });

  it('counts a visit the Send, Shop or Business app reports as one of the site’s, by the page it started on', () => {
    const s = new VisitDaysService();
    for (const client of ['genesis/v1', 'agent/v1', 'business/v1']) expect(s.report(from('KE', { client }), [visit('open', 6, { from: 'poster', landed: client === 'agent/v1' ? 'shop' : 'send' })], T0)).toBe(true);
    expect(s.read(7, null, T0).items[0].landed).toEqual([{ name: 'send', opened: 12 }, { name: 'shop' }]);
    expect(s.read(7, null, T0).items[0].from).toEqual([{ name: 'poster', opened: 18 }]);
  });

  it('says how many came how far, by each cut on its own, and nothing under ten', () => {
    const s = new VisitDaysService();
    for (let i = 0; i < 10; i += 1) s.report(from(), [visit('open', 20), visit('tap', 10, { first: 'earn' })], T0);
    s.report(from(), [visit('begin', 15, { first: 'earn', as: 'pudo' }), visit('begin', 9, { first: 'send', as: 'sender' }), visit('finish', 12, { first: 'earn', as: 'pudo' }), visit('finish', 3, { first: 'send', as: 'sender' })], T0);
    s.report(from('KE', { lang: 'en' }), [visit('known', 11)], T0);
    const view = s.read(7, null, T0);
    expect(view).toMatchObject({ since: '2026-12-22', days: 7, least: 10, countingIn: ['KE', 'NL'] });
    // One country with visits: no row for "all together" that says the same again.
    expect(view.total).toBeUndefined();
    const [ke] = view.items;
    expect(ke).toMatchObject({ country: 'KE', opened: 200, tapped: 100, began: 24, finished: 15, known: 11 });
    expect(ke.booked).toBeUndefined();
    expect(ke.first).toEqual([{ name: 'earn', tapped: 100, began: 15, finished: 12 }, { name: 'send' }]);
    expect(ke.as).toEqual([{ name: 'pudo', began: 15, finished: 12 }, { name: 'sender' }]);
    expect(ke.from).toEqual([{ name: 'search', opened: 200, tapped: 100, began: 24, finished: 15 }]);
    expect(ke.device).toEqual([{ name: 'android', opened: 200, tapped: 100, began: 24, finished: 15 }]);
    expect(ke.before).toBeUndefined();
  });

  it('keeps in a row counts and names out of our own lists, and nothing of who', () => {
    const s = new VisitDaysService();
    s.report(from(), [visit('open'), visit('begin', 1, { first: 'earn', as: 'driver' }), visit('known')], T0);
    const kept = [...(s as unknown as { days: Map<string, VisitDay> }).days.entries()];
    expect(kept).toEqual([
      ['2026-12-28|KE|open', { n: 1, by: { from: { search: 1 }, landed: { front: 1 }, device: { android: 1 }, lang: { sw: 1 } } }],
      ['2026-12-28|KE|begin', { n: 1, by: { from: { search: 1 }, landed: { front: 1 }, first: { earn: 1 }, as: { driver: 1 }, device: { android: 1 }, lang: { sw: 1 } } }],
      // A browser that had signed in to one of our apps: that, and nothing beside it.
      ['2026-12-28|KE|known', { n: 1, by: {} }],
    ]);
  });

  it('puts more than one country together, and reads only those of the reader', () => {
    const s = new VisitDaysService();
    s.report(from('KE'), [visit('open', 9)], T0);
    s.report(from('NL'), [visit('open', 12)], T0);
    const view = s.read(30, null, T0);
    expect(view.items.map((r) => [r.country, r.opened])).toEqual([['NL', 12], ['KE', undefined]]);
    expect(view.total).toMatchObject({ opened: 21 });
    const mine = s.read(30, ['KE'], T0);
    expect([mine.items.map((r) => r.country), mine.countingIn, mine.total]).toEqual([['KE'], ['KE'], undefined]);
  });

  it('sets the days before beside these, where they are all kept', () => {
    const s = new VisitDaysService();
    s.report(from(), [visit('open', 20), visit('tap', 15), visit('begin', 13), visit('finish', 12)], T0 - 10 * DAY);
    s.report(from(), [visit('open', 20)], T0);
    expect(s.read(7, null, T0).items[0].before).toEqual({ opened: 20, finished: 12 });
    // Thirty days hold both, and the thirty before them had none.
    expect(s.read(30, null, T0).items[0]).toMatchObject({ opened: 40, finished: 12 });
    expect(s.read(30, null, T0).items[0].before).toBeUndefined();
    // Of ninety days no more is kept than these ninety.
    expect(s.read(90, null, T0).items[0].before).toBeUndefined();
  });

  it('never says that more went on than came', () => {
    const s = new VisitDaysService();
    s.report(from(), [visit('open', 12), visit('tap', 11), visit('begin', 20), visit('finish', 20)], T0);
    expect(s.read(7, null, T0).items[0]).toMatchObject({ opened: 12, tapped: 11, began: 11, finished: 11 });
  });

  it('puts what is not known any more last, whatever its size', () => {
    const sums = noVisits();
    addVisits(sums.finish, { from: 'again' }, 20);
    addVisits(sums.open, { from: 'direct' }, 12);
    addVisits(sums.open, { from: 'search' }, 15);
    expect(visitParts(sums, 'from').map((p) => p.name)).toEqual(['search', 'direct', 'again']);
  });

  it('keeps ninety days', () => {
    const s = new VisitDaysService();
    s.report(from(), [visit('open')], T0 - 90 * DAY);
    s.report(from(), [visit('open')], T0 - 89 * DAY);
    s.report(from(), [visit('open')], T0);
    expect([...(s as unknown as { days: Map<string, VisitDay> }).days.keys()]).toEqual(['2026-09-30|KE|open', '2026-12-28|KE|open']);
  });

  it('is taken at the door only out of our own lists: never a word somebody typed, an address or a name', () => {
    const bad = (v: object) => validateSync(plainToInstance(UseReportDto, { visits: [v] }), { whitelist: true, forbidNonWhitelisted: true }).length;
    expect(bad(visit('finish', 1, { first: 'join-pudo', as: 'pudo' }))).toBe(0);
    for (const wrong of [{ ...visit('open'), from: 'https://www.google.com/search?q=amina' }, { ...visit('open'), first: 'amina' }, { ...visit('open'), who: 'amina' }, visit('open', 0), visit('open', 21), { ...visit('open'), at: 'left' }]) expect(bad(wrong)).toBe(1);
  });

  it('is read by staff only', () => {
    expect(Reflect.getMetadata(ROLES_KEY, UseDaysController.prototype.visits)).toEqual(['operator']);
  });
});
