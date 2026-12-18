// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../../shared/i18n';
import { tap, withText } from '../../../shared/taps';
import { hoursWords, ruleLine, weightWords, type DayPlan, type FleetClock, type ordersApi, type PlanAsk, type PlanLeft, type PlanStop } from '../orders';
import { PlanBoard } from './PlanBoard';

/*
 * 2026-12-03 — THE FLEET'S PLAN FOR A DAY, TAPPED THROUGH (the owner: "fix as recommended"). One of the largest screens,
 * and nothing tapped through it: the board asks for the day's plan on opening, says first how much of the day is on a
 * truck, then each truck's day stop by stop; a window it could not keep is said in its warning look; an order kept off a
 * truck by hand asks for the plan again with that rule, and the rule is taken off the same way; accepting says
 * beforehand that shippers are told.
 */
const DAY = '2026-12-05';

const stop = (over: Partial<PlanStop> = {}): PlanStop => ({
  freightId: 'f1',
  code: 'SBG-AAA1',
  description: 'Maize flour',
  shipperName: 'Unga Ltd',
  destLabel: 'Nakuru',
  weightKg: 800,
  km: 150,
  arrive: '10:30',
  ...over,
});

const late = stop({ freightId: 'f2', code: 'SBG-BBB2', destLabel: 'Naivasha', weightKg: 600, deliveryWindow: '8 to 10', window: '08:00–10:00', lateMin: 45 });
const waits = stop({ freightId: 'f3', code: 'SBG-CCC3', destLabel: 'Gilgil', weightKg: 400, window: '12:00–14:00', waitMin: 20 });

const plan = (over: Partial<DayPlan> = {}): DayPlan => ({
  day: DAY,
  madeAt: '2026-12-04T10:00:00.000Z',
  routes: [
    {
      vehicleId: 'v1',
      plate: 'KDA 100A',
      vehicleClass: 'truck',
      siteId: 's1',
      siteName: 'Nairobi yard',
      capacityKg: 10_000,
      km: 320,
      emptyKm: 40,
      minutes: 480,
      leaves: '06:00',
      home: '16:00',
      weightKg: 1_800,
      fullestPct: 18,
      trips: [{ no: 1, pickupLabel: 'Nairobi yard', emptyKm: 0, start: '06:00', end: '16:00', weightKg: 1_800, stops: [stop(), late, waits] }],
    },
  ],
  unplanned: [],
  totals: { orders: 3, planned: 3, weightKg: 1_800, plannedKg: 1_800, km: 320, emptyKm: 40, trucksUsed: 1, trucksAvailable: 2, drivers: 2, outsideWindow: 1, unreadWindows: 0 },
  settings: { dayStart: '06:00', dayHours: 10, speedKmh: 50, loadMin: 30, unloadMin: 20 },
  vehicles: [
    { vehicleId: 'v1', plate: 'KDA 100A', vehicleClass: 'truck', capacityKg: 10_000, excluded: false },
    { vehicleId: 'v2', plate: 'KDB 200B', vehicleClass: 'van', capacityKg: 3_000, excluded: false },
  ],
  rules: [],
  ...over,
});

/** The plan once Nakuru's order is kept off the first truck: the rule in force, and the order left over. */
const keptOffPlan = (): DayPlan => {
  const left: PlanLeft = { freightId: 'f1', code: 'SBG-AAA1', description: 'Maize flour', shipperName: 'Unga Ltd', destLabel: 'Nakuru', weightKg: 800, reason: 'no_trucks' };
  const base = plan();
  return {
    ...base,
    routes: [{ ...base.routes[0], trips: [{ ...base.routes[0].trips[0], stops: [late, waits] }] }],
    unplanned: [left],
    totals: { ...base.totals, planned: 2 },
    rules: [{ kind: 'keep_off', freightId: 'f1', code: 'SBG-AAA1', vehicleId: 'v1', plate: 'KDA 100A' }],
  };
};

const clock: FleetClock = { source: 'country', timeZone: 'Africa/Nairobi', name: 'East Africa Time', now: '10:00', today: '2026-12-04', choices: [{ timeZone: 'Africa/Nairobi', name: 'East Africa Time', now: '10:00' }] };
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

describe('the Fleet plan for a day, tapped through', () => {
  let host: HTMLElement;
  const mount = async (api: Partial<ReturnType<typeof ordersApi>>, props: { hasPartners?: boolean; onAccepted?: () => void } = {}) => {
    const full = {
      clock: async () => ({ data: clock }),
      // The roster and the adviser are their own cards; here they have nothing to say.
      roster: async () => ({}),
      sites: async () => ({}),
      adviserStatus: async () => ({ data: { configured: false } }),
      ...api,
    } as unknown as ReturnType<typeof ordersApi>;
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<PlanBoard day={DAY} api={full} hasPartners={props.hasPartners} onClose={() => undefined} onAccepted={props.onAccepted ?? (() => undefined)} />, host);
    });
    await settle();
  };
  afterEach(async () => {
    if (!host) return;
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
  });

  it('asks for the day’s plan on opening, and says first how much is on a truck, then each truck’s day stop by stop', async () => {
    const proposePlan = vi.fn(async (_ask: PlanAsk) => ({ data: plan() }));
    await mount({ proposePlan: proposePlan as never });
    expect(proposePlan).toHaveBeenCalledTimes(1);
    expect(proposePlan).toHaveBeenCalledWith({ day: DAY });
    const head = host.querySelector('.plan__head')!;
    expect(head.textContent).toContain(t('fleet.plan.head', { planned: 3, orders: 3, used: 1, trucks: 2 }));
    // The window it could not keep is said above, before anybody reads the trucks.
    expect(host.textContent).toContain(t('fleet.plan.win.outsideOne', { n: 1 }));
    const truck = host.querySelector('section.plan__truck[aria-label="KDA 100A"]')!;
    expect(truck).toBeTruthy();
    expect(truck.textContent).toContain(t('fleet.plan.truckSub', { size: weightWords(10_000), full: 18 }));
    const stops = [...truck.querySelectorAll('.plan__stops > li')];
    expect(stops.map((s) => s.querySelector('.plan__stopt')?.textContent)).toEqual(['Nakuru', 'Naivasha', 'Gilgil']);
    // Nothing is set by hand until the office asks to change its day.
    expect(withText(host, 'button', t('fleet.plan.rules.keepOffCta'))).toBeUndefined();
  });

  it('says a window the plan could not keep in its warning look, and a wait quietly', async () => {
    await mount({ proposePlan: (async () => ({ data: plan() })) as never });
    const said = (text: string) => [...host.querySelectorAll('.plan__stops span')].find((s) => s.textContent === text);
    const lateLine = said(t('fleet.plan.win.late', { by: hoursWords(45), window: '08:00–10:00' }));
    expect(lateLine?.className).toContain('plan__win--danger');
    const waitLine = said(t('fleet.plan.win.waits', { by: hoursWords(20), window: '12:00–14:00' }));
    expect(waitLine?.className).toContain('plan__win--idle');
    expect(waitLine?.className).not.toMatch(/plan__win--(danger|warn)/);
    // A stop reached inside its window says nothing about it.
    const nakuru = host.querySelector('.plan__stops > li')!;
    expect(nakuru.querySelector('[class*="plan__win--"]')).toBeNull();
  });

  it('keeps an order off a truck by hand: asks for the plan again with that rule, says it, and takes it off again', async () => {
    const answers = [plan(), keptOffPlan(), plan()];
    const proposePlan = vi.fn(async (_ask: PlanAsk) => ({ data: answers.shift()! }));
    await mount({ proposePlan: proposePlan as never });
    await tap(withText(host, 'button', t('fleet.plan.tune')));
    // Each stop on a truck now has its "keep off": the first is Nakuru's, on KDA 100A.
    const nakuru = host.querySelector('section.plan__truck[aria-label="KDA 100A"] .plan__stops > li')!;
    await tap(withText(nakuru, 'button', t('fleet.plan.rules.keepOffCta')));
    await settle();
    expect(proposePlan).toHaveBeenCalledTimes(2);
    expect(proposePlan.mock.calls[1][0]).toEqual({ day: DAY, keepOff: [{ freightId: 'f1', vehicleId: 'v1' }], putOn: [] });
    // The rule in force, said in full; and beside the order left over, that a rule may be why.
    const rule = ruleLine({ kind: 'keep_off', code: 'SBG-AAA1', plate: 'KDA 100A' }, t);
    const rules = host.querySelector('.plan__rules')!;
    expect(rules.textContent).toContain(rule);
    expect(host.querySelector('.plan__ruled')?.textContent).toBe(t('fleet.plan.rules.onLeft', { rule }));
    expect(host.textContent).toContain(t('fleet.plan.left.noTrucks', { n: 1 }));
    // Taken off the same way: the plan asked for again with no rule.
    await tap(withText(rules, 'button', t('fleet.plan.rules.remove')));
    await settle();
    expect(proposePlan).toHaveBeenCalledTimes(3);
    expect(proposePlan.mock.calls[2][0]).toEqual({ day: DAY, keepOff: [], putOn: [] });
    expect(host.querySelector('.plan__rules')).toBeNull();
  });

  it('2026-12-18 — the day-hours field goes no higher than the shift limit of the office’s country, as the plan says it', async () => {
    const base = plan();
    await mount({ proposePlan: (async () => ({ data: { ...base, settings: { ...base.settings, dayHoursMost: 10 } } })) as never });
    await tap(withText(host, 'button', t('fleet.plan.tune')));
    expect((host.querySelector('#pl-hours') as HTMLInputElement).max).toBe('10');
  });

  it('says before accepting that shippers are told, then writes the plan and says who accepted it', async () => {
    const proposed = keptOffPlan();
    const acceptPlan = vi.fn(async (_ask: PlanAsk) => ({ data: { ...proposed, accepted: { at: '2026-12-04T11:00:00.000Z', by: 'Amina Otieno' } } }));
    const onAccepted = vi.fn();
    await mount({ proposePlan: (async () => ({ data: proposed })) as never, acceptPlan: acceptPlan as never }, { onAccepted });
    // An order left over reaches its shipper: said before the button is pressed.
    expect(host.textContent).toContain(t('fleet.plan.tellsShippers'));
    await tap(withText(host, 'button', t('fleet.plan.accept')));
    await settle();
    expect(acceptPlan).toHaveBeenCalledWith({ day: DAY });
    expect(onAccepted).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain('Amina Otieno');
    expect(host.textContent).toContain(t('fleet.plan.acceptedNote'));
    // An accepted plan is a record: no rule is taken off it, nor is it changed by hand.
    expect(withText(host, 'button', t('fleet.plan.rules.remove'))).toBeUndefined();
    expect(withText(host, 'button', t('fleet.plan.accept'))).toBeUndefined();
  });
});
