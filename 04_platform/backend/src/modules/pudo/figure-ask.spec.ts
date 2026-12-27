import { AskModel } from './ask-model';
import type { FactRow } from './fact-days';
import { FactDaysService } from './fact-days.service';
import { countsTheSame, figureAskText, pickOf, questionOf } from './figure-ask';
import { EXAMPLES_ASKED_AT, FIGURE_EXAMPLES } from './figure-ask.examples';
import { FIGURE_ASKS_DAILY, FigureAskService } from './figure-ask.service';
import { changesOf } from './figure-changes';
import { BUILT_IN_FIGURES, periodOf } from './figures';
import { FiguresService } from './figures.service';

/**
 * 2026-12-27 — QUESTIONS PUT TO THE FIGURES (analytics.html, slice 6). Held to here: the AI picks and never counts, what it writes is held to the
 * list and to the rules a person is held to, no number, address or code leaves us with the question, and without an AI the console still answers.
 */
const NOW = EXAMPLES_ASKED_AT;
const STAFF = { name: 'Ada', key: 'ada' };
const said = (o: object) => JSON.stringify({ outcome: 'figure', figure: '', period: { kind: 'week', at: '', from: '', to: '' }, draft: { name: '', measure: '', filters: [], share: [], split: [] }, wanted: '', ...o });
const pick = (o: object) => pickOf(said(o), BUILT_IN_FIGURES, NOW);

describe('what leaves us', () => {
  it('the question without addresses, codes and long numbers, and with its years and days', () => {
    expect(questionOf('Deliveries in November 2026 for amos@x.co, +254 712 345 678, parcel SBG-7K2M9?')).toBe('Deliveries in November 2026 for […] […], parcel […]?');
    expect(questionOf('from 2026-11-01 to 2026-11-15')).toBe('from 2026-11-01 to 2026-11-15');
    expect(questionOf('call +31 6 2026 1234 or 2026 1234 5678')).not.toMatch(/\d/);
    expect(questionOf('account NL91ABNA2026164300')).not.toMatch(/2026/);
  });
  it('the list with how each is counted, and the day — no number of ours', () => {
    const text = figureAskText('how many <b>?', BUILT_IN_FIGURES, NOW);
    expect(text).toContain('Today is 2026-12-16, a Wednesday.');
    for (const f of BUILT_IN_FIGURES) expect(text).toContain(`${f.id}: ${f.name}`);
    expect(text).toContain('as the share where vehicle is bike');
    expect(text).toContain('how many  b ?');
  });
});

describe('what it picked, held to the list and the rules', () => {
  it('a figure of the list, for the days named, or its own usual ones', () => {
    expect(pick({ figure: 'busiest-places', period: { kind: 'week', at: '2026-12-08', from: '', to: '' } })).toEqual({ outcome: 'figure', figureId: 'busiest-places', period: { kind: 'week', at: '2026-12-08' } });
    expect(pick({ figure: 'on-time-by-city' })).toMatchObject({ period: { kind: 'month', at: '2026-12-16' } });
    expect(pick({ figure: 'on-time-by-city', period: { kind: 'days', at: '', from: '2026-11-01', to: '2026-11-15' } })).toMatchObject({ period: { kind: 'days', from: '2026-11-01', to: '2026-11-15' } });
  });
  it('a figure that is not there, days that are none, and days that have not come are no answer', () => {
    expect(pick({ figure: 'drivers-by-name' })).toBeNull();
    expect(pick({ figure: 'busiest-places', period: { kind: 'week', at: '2026-13-40', from: '', to: '' } })).toBeNull();
    expect(pick({ figure: 'busiest-places', period: { kind: 'month', at: '2027-03-01', from: '', to: '' } })).toBeNull();
    expect(pickOf('I think it is 42.', BUILT_IN_FIGURES, NOW)).toBeNull();
    expect(pickOf('{"outcome": "figure", ', BUILT_IN_FIGURES, NOW)).toBeNull();
  });
  it('one written out is held to what a person’s is; one that is there already is opened instead', () => {
    const draft = { name: 'Weight by truck, by week', measure: 'kg', filters: [{ dimension: 'vehicle', values: ['truck'] }], share: [], split: ['week'] };
    expect(pick({ outcome: 'new_figure', draft })).toEqual({ outcome: 'new_figure', drafted: { name: 'Weight by truck, by week', measure: 'kg', filters: { vehicle: ['truck'] }, split: ['week'], period: 'week' }, period: { kind: 'week', at: '2026-12-16' } });
    expect(pick({ outcome: 'new_figure', draft: { ...draft, split: ['driver'] } })).toEqual({ outcome: 'not_counted', wanted: 'driver' });
    expect(pick({ outcome: 'new_figure', draft: { ...draft, split: ['week', 'day'] } })).toBeNull();
    const there = BUILT_IN_FIGURES.find((f) => f.id === 'deliveries-by-country')!;
    expect(pick({ outcome: 'new_figure', draft: { name: 'Deliveries', measure: 'count', filters: [{ dimension: 'outcome', values: ['delivered'] }], share: [], split: ['country', 'week'] } })).toMatchObject({ outcome: 'figure', figureId: there.id });
    expect(countsTheSame(there, { ...there, split: ['country'] })).toBe(false);
  });
  it('what we do not count is said in a few words, never with a number of ours or an address in it', () => {
    expect(pick({ outcome: 'not_counted', wanted: 'fuel used, ask jan@x.nl' })).toEqual({ outcome: 'not_counted', wanted: 'fuel used, ask […]' });
    expect(pick({ outcome: 'not_counted' })).toBeNull();
  });
  it('the questions an AI is tried on name figures that are there, and days that are a period', () => {
    for (const e of FIGURE_EXAMPLES) {
      expect(Boolean(e.figure) !== Boolean(e.else)).toBe(true);
      if (e.figure) expect(BUILT_IN_FIGURES.map((f) => f.id)).toContain(e.figure);
      if (e.from) expect(periodOf(e.kind, e.from, undefined, undefined, NOW)?.from).toBe(e.from);
    }
  });
});

describe('asked in the console', () => {
  class Scripted extends AskModel {
    asked: string[] = [];
    how: 'on' | 'off' | 'no_key' = 'on';
    says: string | null = said({ figure: 'on-time-by-city' });
    override state() {
      return this.how;
    }
    override async put<T>(words: { text: string }, read: (text: string) => T | null): Promise<T | null> {
      this.asked.push(words.text);
      return this.says === null ? null : read(this.says);
    }
  }
  const made = () => {
    const facts = { between: () => [], windowStart: () => '2026-10-17', lastSweep: () => undefined } as unknown as FactDaysService;
    const figures = new FiguresService(facts);
    const model = new Scripted();
    return { model, figures, asks: new FigureAskService(model, figures) };
  };

  it('with no AI it says so, and asks nobody', async () => {
    const { model, asks } = made();
    model.how = 'off';
    expect(await asks.ask('Are we on time in Nakuru?', STAFF, NOW)).toEqual({ outcome: 'by_words', why: 'off' });
    expect(asks.on()).toBe(false);
    expect(model.asked).toEqual([]);
  });
  it('the same question is asked once a day; one it made nothing of is asked again', async () => {
    const { model, asks } = made();
    const first = await asks.ask('Are we on time in Nakuru?', STAFF, NOW);
    expect(first).toEqual({ outcome: 'figure', figureId: 'on-time-by-city', period: { kind: 'month', at: '2026-12-16' } });
    await asks.ask('are we on time in nakuru?', STAFF, NOW);
    expect(model.asked).toHaveLength(1);
    await asks.ask('Are we on time in Nakuru?', STAFF, NOW + 86_400_000);
    expect(model.asked).toHaveLength(2);
    model.says = null;
    expect(await asks.ask('And in Kisumu?', STAFF, NOW)).toEqual({ outcome: 'by_words', why: 'no_answer' });
    await asks.ask('And in Kisumu?', STAFF, NOW);
    expect(model.asked).toHaveLength(4);
  });
  it('a limit a day of its own', async () => {
    const { model, asks } = made();
    model.says = null;
    for (let i = 0; i < FIGURE_ASKS_DAILY; i += 1) await asks.ask('on time?', STAFF, NOW);
    expect(await asks.ask('on time?', STAFF, NOW)).toEqual({ outcome: 'by_words', why: 'enough_today' });
    expect(model.asked).toHaveLength(FIGURE_ASKS_DAILY);
  });
  it('what we do not count is kept as a wish, once; a question with no words in it is refused', async () => {
    const { model, asks, figures } = made();
    model.says = said({ outcome: 'not_counted', wanted: 'fuel used' });
    await asks.ask('How much diesel do we use?', STAFF, NOW);
    await asks.ask('How much diesel do we use?', STAFF, NOW);
    expect(figures.list(STAFF, NOW).wishes).toMatchObject([{ by: 'Ada', name: 'How much diesel do we use?', wanted: 'fuel used' }]);
    await expect(asks.ask('?!?', STAFF, NOW)).rejects.toMatchObject({ response: { code: 'VALIDATION_FAILED' } });
  });
  it('a figure two people approved is in the list it chooses from; one that waits is not', async () => {
    const { model, asks, figures } = made();
    const waits = figures.propose({ name: 'Weight by truck', measure: 'kg', filters: { vehicle: ['truck'] }, split: ['week'] }, STAFF, NOW);
    await asks.ask('weight by truck', STAFF, NOW);
    expect(model.asked[0]).not.toContain(waits.figure.id);
    figures.approve(waits.figure.id, { name: 'Ben', key: 'ben' }, NOW);
    await asks.ask('weight by truck', STAFF, NOW);
    expect(model.asked[1]).toContain(`${waits.figure.id}: Weight by truck`);
  });
});

describe('what changed last week', () => {
  const row = (over: Partial<FactRow>): FactRow => ({ country: 'KE', city: 'Nakuru', place: 'p', placeKind: 'shop', vehicle: 'van', handover: 'shop', border: 'domestic', outcome: 'delivered', currency: 'KES', count: 100, grams: 0, paid: 0, fee: 0, holdingByUs: 0, ...over });
  const ctx = (scope: string[] | null = null) => ({ scope, capitalsOf: () => [] });
  // Wednesday 16 December: the last whole week is 6 to 12, the one before 29 November to 5 December.
  const changes = (before: Array<Partial<FactRow>>, week: Array<Partial<FactRow>>, scope: string[] | null = null) =>
    changesOf([{ day: '2026-12-01', rows: before.map(row) }, { day: '2026-12-08', rows: week.map(row) }, { day: '2026-12-15', rows: [row({ count: 9999 })] }] as never, ctx(scope), NOW);

  it('the last whole week against the one before, the running one left out; the largest first, one a figure', () => {
    const c = changes([{ timed: 100, onTime: 90 }, { country: 'UG', city: 'Kampala', count: 200 }], [{ count: 170, timed: 100, onTime: 60 }, { country: 'UG', city: 'Kampala', count: 260 }]);
    expect([c.week, c.before]).toEqual([{ from: '2026-12-06', to: '2026-12-12' }, { from: '2026-11-29', to: '2026-12-05' }]);
    expect(c.items).toEqual([
      { figureId: 'deliveries-by-country', measure: 'count', isShare: false, by: 'country', where: 'KE', now: 170, before: 100 },
      { figureId: 'on-time-by-city', measure: 'onTime', isShare: true, by: 'city', where: 'Nakuru', now: 0.6, before: 0.9 },
    ]);
  });
  it('what chance does in any two weeks is not named: twelve and then eighteen, or a share of few', () => {
    const c = changes([{ count: 12, timed: 12, onTime: 11 }], [{ count: 18, timed: 18, onTime: 15 }]);
    expect(c.items).toEqual([]);
    expect(c.compared).toBeGreaterThan(0);
  });
  it('a country that fell to fewer than ten is named with those words, and no number of it is given', () => {
    const c = changes([{ count: 80 }], [{ count: 4 }]);
    expect(c.items).toEqual([{ figureId: 'deliveries-by-country', measure: 'count', isShare: false, by: 'country', where: 'KE', before: 80 }]);
    expect(changes([{ count: 80 }], []).items[0]).not.toHaveProperty('now');
  });
  it('an average of hours only on thirty or more, by an hour and a fifth', () => {
    const hours = (n: number, h: number) => ({ count: 0, trips: n, tripMin: n * h * 60 });
    expect(changes([hours(40, 20)], [hours(40, 26)]).items).toMatchObject([{ measure: 'tripHours', by: 'border', where: 'domestic', now: 26, before: 20 }]);
    expect(changes([hours(20, 20)], [hours(20, 26)]).items).toEqual([]);
    expect(changes([hours(40, 20)], [hours(40, 22)]).items).toEqual([]);
  });
  it('only the reader’s countries', () => expect(changes([{ count: 80 }], [{ count: 300 }], ['NL'])).toMatchObject({ items: [], compared: 0 }));
});
