import { describe, expect, it } from 'vitest';
import { LOOKUPS, STATE_WORDS } from './GuidedSteps';
import { changesFrom, comingCard, examplesOf, fillFromCosts, givenBack, idleCard, madeBy, pricingSteps, roundStep, stepToOpen, whoCanApprove, type PricingStep } from './pricingSteps';
import type { PriceCardTerms, PriceCardView, PriceCardsView } from './priceCards';
import type { ZoneSetup } from './zones';

/*
 * 2026-12-31 — ZONES AND PRICES, STEP BY STEP (the owner: "yes, build the zones and price card steps"): where the work stands is worked out
 * from what the server has, so it can be left at any step and gone on with by a colleague; and the prices filled in from the costs.
 */
const TERMS: PriceCardTerms = {
  bands: [
    { key: 'local', name: 'Local', maxZones: 0, maxKm: 30 },
    { key: 'national', name: 'National', maxZones: null, maxKm: null },
  ],
  steps: [1, 5, 20],
  table: { local: [0, 0, 0], national: [0, 0, 0] },
  perExtraKg: { local: 0, national: 0 },
  groupCharges: {},
  zoneCharges: {},
  pairs: [],
  weight: { divisorShop: 6000, divisorDoor: 5000, stepKg: 0.5, maxKg: 20, volumeFromKg: 0 },
  surcharges: { door: 0, oversize: 0, oversizeCm: 100, fragile: 0 },
  minimum: 0,
  cashStep: 0,
};
const card = (over: Partial<PriceCardView> = {}): PriceCardView => ({ ...TERMS, version: 1, kind: 'zones', status: 'draft', zoneMapVersion: 1, currency: 'KES', createdAt: '2026-12-31T08:00:00Z', createdBy: 'Amina', problems: [], ...over });
const view = (over: Partial<PriceCardsView> = {}): PriceCardsView => ({ entityId: 'sbg-ke', currency: 'KES', settings: { filingRequired: false, noticeDays: 30 }, zoneMaps: [], mode: 'fixed', pending: [], history: [], costs: [], startFigures: [], ...over });
const zones = (over: Partial<ZoneSetup> = {}): ZoneSetup => ({ scheduled: [], groups: [], outside: [], ...over }) as unknown as ZoneSetup;
const PUBLISHED = zones({ inForce: { version: 1, zones: [] } as never });
const states = (z: ZoneSetup, v: PriceCardsView, me = 'Amina', looked = false) => Object.fromEntries(pricingSteps(z, v, me, looked).map((s) => [s.key, s.state])) as Record<PricingStep, string>;
const opens = (z: ZoneSetup, v: PriceCardsView, me = 'Amina') => stepToOpen(pricingSteps(z, v, me), v);

describe('where zones and prices stand', () => {
  it('nothing yet: it begins at the zones, and the prices cannot be opened before there is a card', () => {
    const steps = pricingSteps(zones(), view(), 'Amina');
    expect(steps.map((s) => s.state)).toEqual(['now', 'todo', 'todo', 'todo', 'todo', 'todo']);
    expect(steps.filter((s) => s.open).map((s) => s.key)).toEqual(['zones', 'way']);
    expect(opens(PUBLISHED, view())).toBe('way');
  });

  it('a card with one price for each size needs no zones: that is said, and holds nothing up', () => {
    const v = view({ pending: [card({ kind: 'fixed', problems: ['no price'] })] });
    expect(states(zones(), v)).toMatchObject({ zones: 'skip', way: 'done', prices: 'now' });
    expect(opens(zones(), v)).toBe('prices');
    // By distance they are needed.
    expect(states(zones(), view({ pending: [card({ problems: ['no price'] })] })).zones).toBe('now');
  });

  it('a draft with every price goes to what it leaves; looked at, to the day; and a look on another screen counts for nothing', () => {
    const v = view({ pending: [card()] });
    expect(opens(PUBLISHED, v)).toBe('try');
    expect(states(PUBLISHED, v, 'Amina', true)).toMatchObject({ try: 'done', start: 'now' });
    // Looked at, and then a price taken out: neither is done any more.
    expect(states(PUBLISHED, view({ pending: [card({ problems: ['no price'] })] }), 'Amina', true)).toMatchObject({ prices: 'now', try: 'todo' });
  });

  it('made ready it waits for somebody else, in whoever made it’s own eyes; for a colleague it is the thing to do now', () => {
    const v = view({ pending: [card({ status: 'ready', readyBy: 'Amina' })] });
    expect(states(PUBLISHED, v, ' amina ').approve).toBe('waits');
    expect(states(PUBLISHED, v, 'Brian').approve).toBe('now');
    expect(opens(PUBLISHED, v, 'Brian')).toBe('approve');
    // With the regulator it waits for both.
    expect(states(PUBLISHED, view({ pending: [card({ status: 'filed', readyBy: 'Amina' })] }), 'Brian').approve).toBe('waits');
    expect(madeBy(card({ readyBy: 'Amina' }), undefined)).toBe(false);
  });

  it('given back, it opens at the prices, where what has to change is read, though every price is still there', () => {
    const v = view({ pending: [card({ backBy: 'Brian', backWhy: 'Too high' })] });
    expect(givenBack(v)?.version).toBe(1);
    expect(opens(PUBLISHED, v)).toBe('prices');
    // Made ready again, it is no longer a card given back.
    expect(givenBack(view({ pending: [card({ status: 'ready', readyBy: 'Amina', backWhy: 'Too high' })] }))).toBeUndefined();
  });

  it('approved: done, also when it starts later; and a card that prices nothing is not called done', () => {
    const inForce = card({ status: 'in_force', effectiveFrom: '2026-12-01T00:00:00Z' });
    expect(Object.values(states(PUBLISHED, view({ mode: 'factors', inForce })))).toEqual(['done', 'done', 'done', 'done', 'done', 'done']);
    const later = card({ status: 'scheduled', effectiveFrom: '2027-01-30T00:00:00Z' });
    expect(states(PUBLISHED, view({ pending: [later] })).approve).toBe('done');
    expect(comingCard(view({ pending: [card({ version: 2, status: 'scheduled', effectiveFrom: '2027-03-01T00:00:00Z' }), later] }))?.version).toBe(1);
    // Of the kind the country does not price by, and nothing that says it will change: approved, and it prices nothing.
    const idle = view({ mode: 'fixed', inForceOther: inForce });
    expect(idleCard(idle)?.version).toBe(1);
    expect(states(PUBLISHED, idle).approve).toBe('now');
    expect(idleCard(view({ mode: 'fixed', inForceOther: inForce, modeNext: { mode: 'factors', from: '2027-01-30', card: 1 } }))).toBeUndefined();
  });
});

describe('prices filled in from the costs', () => {
  const costs = [
    { band: 'local', stepKg: 1, price: 0, cost: 20.1, alone: 200 },
    { band: 'local', stepKg: 5, price: 0, cost: 40, alone: 210 },
    { band: 'local', stepKg: 20, price: 0, cost: 110, alone: 230 },
    { band: 'national', stepKg: 1, price: 0, cost: 18, alone: 300 },
    { band: 'national', stepKg: 5, price: 0, cost: 170, alone: 400 },
    { band: 'national', stepKg: 20, price: 0, cost: 600, alone: 780 },
  ];

  it('each is its cost with the part on top, rounded up; never cheaper for a longer way', () => {
    const filled = fillFromCosts(TERMS, costs, 25);
    expect(filled.table.local).toEqual([25.5, 50, 137.5]);
    // 18 + 25% would be 22.50: less than the same parcel nearby, which the card refuses.
    expect(filled.table.national).toEqual([25.5, 212.5, 750]);
    expect(TERMS.table.local).toEqual([0, 0, 0]);
  });

  it('the country’s own rounding goes first, and a weight whose cost is not known keeps its price', () => {
    expect(fillFromCosts({ ...TERMS, cashStep: 5 }, costs, 25).table.local).toEqual([30, 50, 140]);
    const typed = { ...TERMS, table: { local: [33, 60, 200], national: [44, 300, 900] } };
    expect(fillFromCosts(typed, [], 25).table).toEqual(typed.table);
    expect([roundStep(1.51), roundStep(150), roundStep(0), roundStep(150, 10)]).toEqual([0.05, 5, 0.05, 10]);
  });

  it('each kg above the last weight gets a price where a parcel may weigh more than that', () => {
    expect(fillFromCosts(TERMS, costs, 25).perExtraKg.local).toBe(0);
    // From 5 to 20 kg costs 70 more, so 4.67 for each kg, and a quarter on top.
    expect(fillFromCosts({ ...TERMS, weight: { ...TERMS.weight, maxKg: 30 } }, costs, 25).perExtraKg.local).toBeCloseTo(5.85, 2);
  });

  it('what a small, a medium and a large parcel leave, in a full bag and alone in one', () => {
    const rows = examplesOf(fillFromCosts(TERMS, costs, 25), costs);
    expect(rows.map((r) => `${r.kg} ${r.bandName}`)).toEqual(['1 Local', '5 Local', '20 Local', '1 National', '5 National', '20 National']);
    expect(rows[0]).toMatchObject({ price: 25.5, cost: 20.1, left: 5.4, alone: 200, leftAlone: -174.5 });
  });
});

describe('what the one who approves is shown', () => {
  it('which prices differ from the card in force; null where the two cannot be laid beside each other', () => {
    const was = card({ status: 'in_force', table: { local: [70, 100, 200], national: [150, 260, 500] } });
    const is = card({ version: 2, table: { local: [70, 110, 200], national: [150, 260, 480] } });
    expect(changesFrom(was, is)).toEqual([
      { bandName: 'Local', kg: 5, was: 100, is: 110 },
      { bandName: 'National', kg: 20, was: 500, is: 480 },
    ]);
    expect(changesFrom(was, card({ version: 2, table: was.table }))).toEqual([]);
    expect(changesFrom(undefined, is)).toBeNull();
    expect(changesFrom({ ...was, kind: 'fixed' }, is)).toBeNull();
  });

  it('who can: administrators who work in the country and the company’s own, once each, never the reader; nothing where no list came', () => {
    const staff = [
      { name: 'Amina', roles: ['admin'], countries: ['*'] },
      { name: 'Brian', roles: ['admin'], countries: ['KE'] },
      { name: 'Chantal', roles: ['admin'], countries: ['NL'] },
      { name: 'Dawit', roles: ['support'], countries: ['KE'] },
      { name: 'Gone', roles: ['admin'], countries: ['KE'], revokedAt: '2026-12-01' },
    ];
    expect(whoCanApprove(staff, [{ name: 'brian' }, { name: 'Esther' }], 'KE', 'Amina')).toEqual(['Brian', 'Esther']);
    expect(whoCanApprove([], [], 'KE', 'Amina')).toEqual([]);
    expect(whoCanApprove(null, null, 'KE', 'Amina')).toBeNull();
  });
});

describe('the pieces every task done step by step is made of', () => {
  it('a state is a word as well as a mark, and a quick look is a name and at least two sentences', () => {
    expect(new Set(Object.values(STATE_WORDS)).size).toBe(5);
    for (const [title, ...lines] of Object.values(LOOKUPS)) {
      expect(lines.length, title).toBeGreaterThanOrEqual(2);
      for (const l of lines) expect(l.startsWith(`${title}.`), l).toBe(true);
    }
  });
});
