import { CountryChecklistService } from './country-checklist.service';
import { aiAnswersOn, bagsOvernightOf, chatSalesOf, counterCashOn, criminalRecordRuleOf, lowRatingPauseOn, partnerAccountOn, fleetNumbersOn, fleetTickCounts, recordDueAgain, recordDueAgainAt, recordKeepsWorking, invoiceDetailsFirst, liveMapOn, openLongerOn, returnToSenderOn, signupCountsOn, signupPapersOn, selfBillingOn, senderPaysHoldingOn, townStandingOn } from './country-checklist';
import { criminalRecordAsked, criminalRecordCountries, driverHoursBad, driverHoursOf, DRIVER_HOURS_DEFAULT, hoursForVehicle, ruleBookOf, vehicleIsHeavy, unclaimedRuleOf, useCountryRuleBook, waitingLimitsOf, WAITING_LIMITS_DEFAULT } from './country-checklist';

/*
 * 2026-12-15 — A COUNTRY'S TICK LIST BEFORE IT IS SWITCHED ON (E8), and the two rules read from it: what is done with goods
 * nobody collects (E8), and whose criminal record the country's law asks (E5). Ticked by one member of staff with where the law
 * can be read, confirmed by a different one; nothing changes until then. Each item is a line of the country's company's
 * readiness, so a country is not raised to Established or Partnered before both are in force.
 */
const NOW = Date.parse('2026-12-15T10:00:00Z');
const amina = { name: 'Amina Otieno', key: 'operator:1' };
const boris = { name: 'Boris Petrov', key: 'operator:2' };
const rule = { keptDays: 30, notice: 'app', after: 'charity', shopDoes: 'to_hub' };
const law = { source: 'Unclaimed Goods Act, s. 12' };

describe('a country’s tick list', () => {
  let checks: Array<(entity: { jurisdiction?: string }) => Array<{ key: string; met: boolean; vars?: Record<string, unknown> }>>;
  let list: CountryChecklistService;

  beforeEach(() => {
    checks = [];
    list = new CountryChecklistService({ also: (c: (typeof checks)[number]) => checks.push(c) } as never);
    (list as unknown as { entries: { clear(): void } }).entries.clear();
  });
  afterEach(() => list.onModuleDestroy());

  it('nothing is asked of anybody, and no rule is in force, until somebody ticks and a second person confirms', () => {
    expect(unclaimedRuleOf('KE')).toBeUndefined();
    expect(criminalRecordAsked('KE', 'shop')).toBe(false);
    const v = list.tick('ke', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    expect(v.items.find((i) => i.item === 'unclaimed_goods')).toMatchObject({ state: 'waiting', pending: { by: 'Amina Otieno', source: law.source, mine: true } });
    // Waiting changes nothing.
    expect(unclaimedRuleOf('KE')).toBeUndefined();
    // The one who ticked cannot confirm it.
    expect(() => list.confirm('KE', 'unclaimed_goods', amina, NOW)).toThrow(/not the one who ticked it/);
    const done = list.confirm('KE', 'unclaimed_goods', boris, NOW + 1000);
    expect(done.items.find((i) => i.item === 'unclaimed_goods')).toMatchObject({ state: 'done', current: { by: 'Amina Otieno', confirmedBy: 'Boris Petrov', value: rule } });
    expect(unclaimedRuleOf('KE')).toEqual(rule);
    // Another country is as it was.
    expect(unclaimedRuleOf('UG')).toBeUndefined();
    expect(done).toMatchObject({ done: 1, total: 2, complete: false });
  });

  it('a tick is refused before anything is written: every part said, and where the law can be read', () => {
    expect(() => list.tick('KE', 'unclaimed_goods', { value: { ...rule, keptDays: 0 }, ...law }, amina, NOW)).toThrow();
    expect(() => list.tick('KE', 'unclaimed_goods', { value: { ...rule, after: 'burnt' }, ...law }, amina, NOW)).toThrow();
    expect(() => list.tick('KE', 'unclaimed_goods', { value: rule, source: 'law' }, amina, NOW)).toThrow();
    expect(() => list.tick('KE', 'criminal_record', { value: { asked: ['shop', 'nobody'] }, ...law }, amina, NOW)).toThrow();
    expect(() => list.tick('XX', 'unclaimed_goods', { value: rule, ...law }, amina, NOW)).toThrow();
    expect(() => list.tick('KE', 'speed_limit', { value: rule, ...law }, amina, NOW)).toThrow();
    expect(list.view('KE').items.every((i) => i.state === 'open' && i.changes.length === 0)).toBe(true);
  });

  it('whose criminal record is asked is each role apart, read by one function; nobody where the law asks nobody', () => {
    list.tick('KE', 'criminal_record', { value: { asked: ['driver', 'shop'] }, ...law }, amina, NOW);
    list.confirm('KE', 'criminal_record', boris, NOW);
    expect(criminalRecordAsked('KE', 'shop')).toBe(true);
    expect(criminalRecordAsked('ke', 'driver')).toBe(true);
    expect(criminalRecordAsked('KE', 'hub')).toBe(false);
    expect(criminalRecordAsked(undefined, 'shop')).toBe(false);
    list.tick('UG', 'criminal_record', { value: { asked: [] }, ...law }, amina, NOW);
    list.confirm('UG', 'criminal_record', boris, NOW);
    expect(criminalRecordAsked('UG', 'shop')).toBe(false);
    // What the public read says: the countries that ask, and of whom, in the order the roles are listed.
    expect(criminalRecordCountries(['KE', 'UG', 'TZ'])).toEqual([{ country: 'KE', who: ['shop', 'driver'] }]);
  });

  it('a change waits for a second person while the answer in force stays; a decline keeps it, with a reason', () => {
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    const changing = list.tick('KE', 'unclaimed_goods', { value: { ...rule, keptDays: 60 }, ...law }, boris, NOW + 1000);
    expect(changing.items.find((i) => i.item === 'unclaimed_goods')?.state).toBe('changing');
    expect(unclaimedRuleOf('KE')?.keptDays).toBe(30);
    expect(() => list.decline('KE', 'unclaimed_goods', 'no', amina, NOW)).toThrow();
    const kept = list.decline('KE', 'unclaimed_goods', 'The Act says thirty days.', amina, NOW + 2000);
    expect(kept.items.find((i) => i.item === 'unclaimed_goods')).toMatchObject({ state: 'done' });
    expect(unclaimedRuleOf('KE')?.keptDays).toBe(30);
    expect(kept.items.find((i) => i.item === 'unclaimed_goods')?.changes.map((c) => c.kind)).toEqual(['declined', 'ticked', 'confirmed', 'ticked']);
    expect(() => list.confirm('KE', 'unclaimed_goods', boris, NOW)).toThrow();
  });

  it('each item is a line of the readiness of the country’s company, met only once it is in force', () => {
    expect(checks).toHaveLength(1);
    const lines = () => checks[0]({ jurisdiction: 'KE' });
    expect(lines().map((l) => [l.key, l.met])).toEqual([['checklist:unclaimed_goods', false], ['checklist:criminal_record', false]]);
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    expect(lines()[0].met).toBe(false);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    expect(lines()[0]).toMatchObject({ met: true, vars: { country: 'KE' } });
    expect(checks[0]({})).toEqual([]);
  });

  it('staff of the country are told of an answer waiting, never the one who gave it', () => {
    list.tick('KE', 'criminal_record', { value: { asked: ['hub'] }, ...law }, amina, NOW);
    expect(list.staffWaiting()).toEqual([expect.objectContaining({ country: 'KE', first: amina })]);
    expect(list.summaries(['KE', 'UG'])).toEqual([{ country: 'KE', done: 0, total: 2, waiting: 1, unclaimed: false }, { country: 'UG', done: 0, total: 2, waiting: 0, unclaimed: false }]);
  });

  it('a country taking parcels with no rule for goods nobody collects is named until its rule is in force — waiting is not in force', () => {
    expect(list.withoutUnclaimedRule(['ug', 'KE', 'KE', 'XX'])).toEqual(['KE', 'UG']);
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    expect(list.withoutUnclaimedRule(['UG', 'KE'])).toEqual(['KE', 'UG']);
    expect(list.summaries(['KE']).find((x) => x.country === 'KE')).toMatchObject({ unclaimed: false, waiting: 1 });
    list.confirm('KE', 'unclaimed_goods', boris, NOW + 1000);
    expect(list.withoutUnclaimedRule(['UG', 'KE'])).toEqual(['UG']);
    expect(list.summaries(['KE']).find((x) => x.country === 'KE')).toMatchObject({ unclaimed: true, done: 1 });
  });

  it('2026-12-17 (round 4) — a country’s own waiting limits: the defaults until set, ticked with why and confirmed by a second, never a line of readiness', () => {
    const limits = { recordRemindDays: 10, recordOverdueDays: 21, boxAtShopDays: 5, boxWithDriverDays: 1 };
    const why = { source: 'Our drivers pass every shop twice a week' };
    // Nothing set: the figures every country had before.
    expect(waitingLimitsOf('KE')).toEqual({ recordRemindDays: 14, recordOverdueDays: 30, boxAtShopDays: 7, boxWithDriverDays: 2 });
    expect(waitingLimitsOf(undefined)).toEqual(WAITING_LIMITS_DEFAULT);
    expect(list.view('KE').settings).toEqual([
      { item: 'waiting_limits', state: 'open', changes: [] },
      { item: 'driver_hours', state: 'open', changes: [] },
      { item: 'bags_overnight', state: 'open', changes: [] },
      { item: 'capital_cities', state: 'open', changes: [] },
      { item: 'town_names', state: 'open', changes: [] },
      { item: 'self_billing', state: 'open', changes: [] },
      { item: 'ai_answers', state: 'open', changes: [] },
      { item: 'open_longer', state: 'open', changes: [] },
      { item: 'signup_papers', state: 'open', changes: [] },
      { item: 'signup_counts', state: 'open', changes: [] },
      { item: 'live_map', state: 'open', changes: [] },
      { item: 'carrier_sales', state: 'open', changes: [] },
      { item: 'counter_cash', state: 'open', changes: [] },
      { item: 'town_standing', state: 'open', changes: [] },
      { item: 'fleet_numbers', state: 'open', changes: [] },
      { item: 'use_counts', state: 'open', changes: [] },
      { item: 'visit_counts', state: 'open', changes: [] },
      { item: 'low_rating_pause', state: 'open', changes: [] },
      { item: 'partner_account', state: 'open', changes: [] },
      { item: 'chat_sales', state: 'open', changes: [] },
      { item: 'hand_credits', state: 'open', changes: [] },
    ]);
    // Refused before anything is written: every figure, a whole number within its bounds, staff told a week after the reminder, and why.
    for (const bad of [
      { ...limits, recordRemindDays: 6 },
      { ...limits, recordRemindDays: 61 },
      { ...limits, recordOverdueDays: 181 },
      { ...limits, recordOverdueDays: 16 },
      { ...limits, boxAtShopDays: 1 },
      { ...limits, boxAtShopDays: 22 },
      { ...limits, boxWithDriverDays: 0 },
      { ...limits, boxWithDriverDays: 8 },
      { ...limits, boxAtShopDays: 2.5 },
      { ...limits, boxAtShopDays: '5' },
      { recordRemindDays: 10, recordOverdueDays: 21, boxAtShopDays: 5 },
    ]) {
      expect(() => list.tick('KE', 'waiting_limits', { value: bad, ...why }, amina, NOW)).toThrow(/whole days, each within its least and most/);
    }
    expect(() => list.tick('KE', 'waiting_limits', { value: limits, source: 'why' }, amina, NOW)).toThrow(/Say why these figures/);
    expect(list.view('KE').settings[0]).toMatchObject({ state: 'open', changes: [] });
    // Ticked: waiting changes nothing; the one who ticked cannot confirm; a second person does.
    list.tick('KE', 'waiting_limits', { value: limits, ...why }, amina, NOW);
    expect(waitingLimitsOf('KE').recordOverdueDays).toBe(30);
    expect(list.staffWaiting()).toEqual([expect.objectContaining({ country: 'KE', first: amina })]);
    expect(() => list.confirm('KE', 'waiting_limits', amina, NOW)).toThrow(/not the one who ticked it/);
    const done = list.confirm('KE', 'waiting_limits', boris, NOW + 1000);
    expect(done.settings[0]).toMatchObject({ state: 'done', current: { value: limits, source: why.source, confirmedBy: 'Boris Petrov' } });
    expect(waitingLimitsOf('ke')).toEqual(limits);
    expect(waitingLimitsOf('UG')).toEqual(WAITING_LIMITS_DEFAULT);
    // Not a line of the law: not counted in the tick list, not a line of the company's readiness.
    expect(done).toMatchObject({ done: 0, total: 2, complete: false });
    expect(done.items.map((i) => i.item)).toEqual(['unclaimed_goods', 'criminal_record']);
    expect(checks[0]({ jurisdiction: 'KE' }).map((l) => l.key)).toEqual(['checklist:unclaimed_goods', 'checklist:criminal_record']);
    // A change waiting shows as waiting on the country's row.
    list.tick('KE', 'waiting_limits', { value: { ...limits, boxAtShopDays: 9 }, ...why }, boris, NOW + 2000);
    expect(list.summaries(['KE'])).toEqual([{ country: 'KE', done: 0, total: 2, waiting: 1, unclaimed: false }]);
    expect(waitingLimitsOf('KE').boxAtShopDays).toBe(5);
  });

  it('2026-12-30 — selling in a chat with an order link: on from the start; off, or the most one order may cost, once two of us said so', () => {
    const why = { source: 'The consumer law here asks more above this sum' };
    const set = (value: Record<string, unknown>, at: number) => {
      list.tick('KE', 'chat_sales', { value, ...why }, amina, at);
      return list.confirm('KE', 'chat_sales', boris, at + 1000);
    };
    // Nothing set: on, with no figure of the country's own.
    expect(chatSalesOf('KE')).toEqual({ on: true });
    expect(chatSalesOf(undefined)).toEqual({ on: true });
    // Refused before anything is written: a yes or a no, and a whole number within its bounds.
    for (const bad of [{ most: 100 }, { on: 'yes' }, { on: true, most: -1 }, { on: true, most: 1.5 }, { on: true, most: 1_000_000_001 }, { on: true, most: 'a lot' }, { on: true, shown: 'no' }]) {
      expect(() => list.tick('KE', 'chat_sales', { value: bad, ...why }, amina, NOW)).toThrow();
    }
    expect(chatSalesOf('KE')).toEqual({ on: true });
    // Ticked is not in force; a second person's yes is.
    // 2027-01-01 — above what sum two of us credit money on our word: a whole sum, 0 for always; nothing given is not 0.
    for (const bad of [{}, { above: '' }, { above: -1 }, { above: 1.5 }, { above: 1_000_000_001 }]) expect(() => list.tick('KE', 'hand_credits', { value: bad, ...why }, amina, NOW)).toThrow();
    list.tick('KE', 'hand_credits', { value: { above: 0 }, ...why }, amina, NOW);
    list.confirm('KE', 'hand_credits', boris, NOW + 1000);
    expect(list.answerOf('KE', 'hand_credits')).toEqual({ above: 0 });
    list.tick('KE', 'chat_sales', { value: { on: true, most: 25_000 }, ...why }, amina, NOW);
    expect(chatSalesOf('KE')).toEqual({ on: true });
    list.confirm('KE', 'chat_sales', boris, NOW + 1000);
    expect(chatSalesOf('ke')).toEqual({ on: true, most: 25_000 });
    expect(chatSalesOf('UG')).toEqual({ on: true });
    // Turned off without a word about the figure: it stays. Said as 0: the country has none of its own again.
    set({ on: false }, NOW + 5000);
    expect(chatSalesOf('KE')).toEqual({ on: false, most: 25_000 });
    const none = set({ on: true, most: 0 }, NOW + 10_000);
    expect(chatSalesOf('KE')).toEqual({ on: true });
    // 2026-12-31 — kept off our own page for sellers: said once, it stays with whatever else changes, until it is said again.
    set({ on: true, shown: false }, NOW + 20_000);
    expect(chatSalesOf('KE')).toEqual({ on: true, shown: false });
    set({ on: true, most: 300 }, NOW + 30_000);
    expect(chatSalesOf('KE')).toEqual({ on: true, most: 300, shown: false });
    set({ on: true, most: 0, shown: true }, NOW + 40_000);
    expect(chatSalesOf('KE')).toEqual({ on: true });
    // A setting of its own: never a line of the law's tick list.
    expect(none).toMatchObject({ done: 0, total: 2, complete: false });
  });

  it('2026-12-18 — a country’s own driving hours: the defaults until set, bounded both ways, the smallest part never above the break, confirmed by a second', () => {
    const hours = { shiftHours: 10, restHours: 11, breakAfterMinutes: 240, breakMinutes: 30, breakPartMinutes: 15 };
    const why = { source: 'The national road transport act, hours of drivers' };
    // Nothing set: the figures every country had before, and the EU's break.
    expect(driverHoursOf('KE')).toMatchObject({ shiftHours: 13, restHours: 9, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 15 });
    expect(driverHoursOf(undefined)).toEqual(DRIVER_HOURS_DEFAULT);
    // The bounds, both ways, as a pure check the console's form and the impact read share.
    expect(driverHoursBad({ ...DRIVER_HOURS_DEFAULT, ...hours })).toBeUndefined();
    expect(driverHoursBad(DRIVER_HOURS_DEFAULT)).toBeUndefined();
    expect(driverHoursBad({ ...DRIVER_HOURS_DEFAULT, ...hours, breakMinutes: 20, breakPartMinutes: 25 })).toBe('breakPartMinutes');
    expect(driverHoursBad({ ...DRIVER_HOURS_DEFAULT, ...hours, breakMinutes: 20, breakPartMinutes: 20 })).toBeUndefined();
    // Refused before anything is written: each a whole number within its least and most, the part no longer than the break.
    for (const [bad, field] of [
      [{ ...hours, shiftHours: 5 }, 'shiftHours'],
      [{ ...hours, shiftHours: 17 }, 'shiftHours'],
      [{ ...hours, restHours: 6 }, 'restHours'],
      [{ ...hours, restHours: 13 }, 'restHours'],
      [{ ...hours, breakAfterMinutes: 119 }, 'breakAfterMinutes'],
      [{ ...hours, breakAfterMinutes: 481 }, 'breakAfterMinutes'],
      [{ ...hours, breakMinutes: 14 }, 'breakMinutes'],
      [{ ...hours, breakMinutes: 61 }, 'breakMinutes'],
      [{ ...hours, breakPartMinutes: 9 }, 'breakPartMinutes'],
      [{ ...hours, breakPartMinutes: 31 }, 'breakPartMinutes'],
      [{ ...hours, breakMinutes: 15, breakPartMinutes: 20 }, 'breakPartMinutes'],
      [{ ...hours, shiftHours: 10.5 }, 'shiftHours'],
      [{ ...hours, restHours: '11' }, 'restHours'],
      [{ shiftHours: 10, restHours: 11, breakAfterMinutes: 240, breakMinutes: 30 }, 'breakPartMinutes'],
    ] as const) {
      let thrown: unknown;
      try {
        list.tick('KE', 'driver_hours', { value: bad, ...why }, amina, NOW);
      } catch (err) {
        thrown = err;
      }
      expect(String((thrown as Error)?.message)).toMatch(/every driving-hours figure/);
      expect((thrown as { params?: { field?: string } }).params?.field).toBe(field);
    }
    expect(() => list.tick('KE', 'driver_hours', { value: hours, source: 'why' }, amina, NOW)).toThrow(/Say why these figures/);
    expect(list.view('KE').settings.find((s) => s.item === 'driver_hours')).toMatchObject({ state: 'open', changes: [] });
    // Ticked: waiting changes nothing; the one who ticked cannot confirm; a second person does.
    list.tick('KE', 'driver_hours', { value: hours, ...why }, amina, NOW);
    expect(driverHoursOf('KE').shiftHours).toBe(13);
    expect(() => list.confirm('KE', 'driver_hours', amina, NOW)).toThrow(/not the one who ticked it/);
    const done = list.confirm('KE', 'driver_hours', boris, NOW + 1000);
    expect(done.settings.find((s) => s.item === 'driver_hours')).toMatchObject({ state: 'done', current: { value: hours, source: why.source, confirmedBy: 'Boris Petrov' } });
    // The day's five as ticked; the switches, the week and the heavy set as they were (the defaults).
    expect(driverHoursOf('ke')).toEqual({ ...DRIVER_HOURS_DEFAULT, ...hours });
    expect(driverHoursOf('UG')).toEqual(DRIVER_HOURS_DEFAULT);
    // The waiting limits are untouched, and neither is a line of the law.
    expect(waitingLimitsOf('KE')).toEqual(WAITING_LIMITS_DEFAULT);
    expect(done).toMatchObject({ done: 0, total: 2, complete: false });
    // A change waiting shows as waiting on the country's row; the hours in force stay until it is confirmed.
    list.tick('KE', 'driver_hours', { value: { ...hours, shiftHours: 12 }, ...why }, boris, NOW + 2000);
    expect(list.summaries(['KE'])).toEqual([{ country: 'KE', done: 0, total: 2, waiting: 1, unclaimed: false }]);
    expect(driverHoursOf('KE').shiftHours).toBe(10);
  });

  it('2026-12-18 — the switches, the week and the heavy set: defaults until set, checked as strictly, an older answer reading the defaults', () => {
    const why = { source: 'The national road transport act, hours of drivers' };
    // The defaults: the reminder and the ending of a forgotten shift on; the week and the heavy set off, with the EU's figures ready.
    expect(DRIVER_HOURS_DEFAULT).toMatchObject({ breakReminder: true, endForgottenShift: true, weeklyLimits: false, heavySet: false, weekHours: 60, weeklyRestHours: 24 });
    expect(DRIVER_HOURS_DEFAULT.heavy).toEqual({ shiftHours: 13, restHours: 11, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 15 });
    const day = { shiftHours: 10, restHours: 11, breakAfterMinutes: 240, breakMinutes: 30, breakPartMinutes: 15 };
    // Refused before anything is written: a switch that is not a yes or a no, a week's figure out of bounds, a heavy figure out of bounds.
    for (const [value, field] of [
      [{ ...day, weeklyLimits: 'yes' }, 'weeklyLimits'],
      [{ ...day, breakReminder: 1 }, 'breakReminder'],
      [{ ...day, weekHours: 39 }, 'weekHours'],
      [{ ...day, weekHours: 71 }, 'weekHours'],
      [{ ...day, weeklyRestHours: 23 }, 'weeklyRestHours'],
      [{ ...day, weeklyRestHours: 49 }, 'weeklyRestHours'],
      [{ ...day, heavy: { ...DRIVER_HOURS_DEFAULT.heavy, restHours: 13 } }, 'heavy.restHours'],
      [{ ...day, heavy: { ...DRIVER_HOURS_DEFAULT.heavy, breakMinutes: 15, breakPartMinutes: 20 } }, 'heavy.breakPartMinutes'],
    ] as const) {
      let thrown: unknown;
      try {
        list.tick('KE', 'driver_hours', { value, ...why }, amina, NOW);
      } catch (err) {
        thrown = err;
      }
      expect((thrown as { params?: { field?: string } }).params?.field).toBe(field);
    }
    expect(list.view('KE').settings.find((s) => s.item === 'driver_hours')).toMatchObject({ state: 'open' });
    // Switched by two: the week on, the reminder off, a heavy set of their own.
    const heavy = { shiftHours: 12, restHours: 11, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 15 };
    list.tick('KE', 'driver_hours', { value: { ...day, weeklyLimits: true, breakReminder: false, weekHours: 56, heavySet: true, heavy }, ...why }, amina, NOW);
    expect(driverHoursOf('KE').weeklyLimits).toBe(false);
    list.confirm('KE', 'driver_hours', boris, NOW + 1000);
    expect(driverHoursOf('KE')).toEqual({ ...DRIVER_HOURS_DEFAULT, ...day, weeklyLimits: true, breakReminder: false, weekHours: 56, heavySet: true, heavy });
    // A form that sends the day's five alone changes only them: the switches in force stay.
    list.tick('KE', 'driver_hours', { value: { ...day, shiftHours: 9 }, ...why }, boris, NOW + 2000);
    list.confirm('KE', 'driver_hours', amina, NOW + 3000);
    expect(driverHoursOf('KE')).toMatchObject({ shiftHours: 9, weeklyLimits: true, breakReminder: false, weekHours: 56, heavySet: true, heavy });
    // An answer confirmed before the switches were asked holds the five alone: the defaults are read for the rest.
    list.onModuleDestroy();
    useCountryRuleBook(ruleBookOf({ TZ: { driver_hours: day } }));
    expect(driverHoursOf('TZ')).toEqual({ ...DRIVER_HOURS_DEFAULT, ...day });
    useCountryRuleBook(undefined);
  });

  it('2026-12-18 — the heavy set by the vehicle: over 3.5 tonnes by its registered weight, else a truck or a bus', () => {
    expect(vehicleIsHeavy({ vehicleClass: 'truck' })).toBe(true);
    expect(vehicleIsHeavy({ vehicleClass: 'bus' })).toBe(true);
    expect(vehicleIsHeavy({ vehicleClass: 'van' })).toBe(false);
    expect(vehicleIsHeavy({ vehicleClass: 'van', towLimits: { grossKg: 4200 } })).toBe(true);
    expect(vehicleIsHeavy({ vehicleClass: 'van', towLimits: { grossKg: 3500 } })).toBe(false);
    expect(vehicleIsHeavy(undefined)).toBe(false);
    const on = { ...DRIVER_HOURS_DEFAULT, heavySet: true, heavy: { ...DRIVER_HOURS_DEFAULT.heavy, shiftHours: 12 } };
    expect(hoursForVehicle(on, true)).toMatchObject({ shiftHours: 12, restHours: 11 });
    expect(hoursForVehicle(on, false)).toMatchObject({ shiftHours: 13, restHours: 9 });
    // Off: the light set whatever the vehicle.
    expect(hoursForVehicle({ ...on, heavySet: false }, true)).toMatchObject({ shiftHours: 13, restHours: 9 });
  });

  it('2026-12-18 (L95) — told once an answer is in force, with before and after; the public read says where only staff tick a driver', () => {
    const told: Array<[string, string, unknown, unknown]> = [];
    list.onConfirmed((country, item, before, after) => told.push([country, item, before, after]));
    list.onConfirmed(() => {
      throw new Error('a listener that fails');
    });
    list.tick('KE', 'criminal_record', { value: { asked: ['driver'] }, ...law }, amina, NOW);
    expect(told).toEqual([]);
    list.confirm('KE', 'criminal_record', boris, NOW);
    expect(told).toEqual([['KE', 'criminal_record', undefined, { asked: ['driver'] }]]);
    list.tick('KE', 'criminal_record', { value: { asked: ['driver'], keepWorkingWhileOutstanding: false, fleetTickCounts: false }, ...law }, amina, NOW);
    // A listener that fails never undoes the confirmation.
    list.confirm('KE', 'criminal_record', boris, NOW);
    expect(told[1]).toEqual(['KE', 'criminal_record', { asked: ['driver'] }, { asked: ['driver'], keepWorkingWhileOutstanding: false, fleetTickCounts: false }]);
    expect(recordKeepsWorking('KE')).toBe(false);
    expect(criminalRecordCountries(['KE'])).toEqual([{ country: 'KE', who: ['driver'], staffTicks: true }]);
  });

  it('2026-12-18 (L95) — the record’s three switches: defaults for an older answer, kept only where changed, checked as strictly', () => {
    list.tick('KE', 'criminal_record', { value: { asked: ['shop'] }, ...law }, amina, NOW);
    list.confirm('KE', 'criminal_record', boris, NOW);
    // An answer from before the switches: keep working, the fleet's tick counts, never again.
    expect(criminalRecordRuleOf('KE')).toEqual({ asked: ['shop'], keepWorkingWhileOutstanding: true, fleetTickCounts: true, checkAgainMonths: 0 });
    expect(recordKeepsWorking('KE')).toBe(true);
    expect(fleetTickCounts('KE')).toBe(true);
    // Months: 0, or 6 to 60, whole.
    for (const bad of [5, 61, 12.5, -1, '12']) expect(() => list.tick('KE', 'criminal_record', { value: { asked: ['shop'], checkAgainMonths: bad }, ...law }, amina, NOW)).toThrow(/0 \(never\) or a whole number of months from 6 to 60/);
    expect(() => list.tick('KE', 'criminal_record', { value: { asked: ['shop'], fleetTickCounts: 'no' }, ...law }, amina, NOW)).toThrow();
    list.tick('KE', 'criminal_record', { value: { asked: ['shop', 'driver'], keepWorkingWhileOutstanding: false, fleetTickCounts: false, checkAgainMonths: 12 }, ...law }, amina, NOW);
    // Waiting changes nothing.
    expect(recordKeepsWorking('KE')).toBe(true);
    list.confirm('KE', 'criminal_record', boris, NOW);
    expect(criminalRecordRuleOf('KE')).toEqual({ asked: ['shop', 'driver'], keepWorkingWhileOutstanding: false, fleetTickCounts: false, checkAgainMonths: 12 });
    // A tick that leaves them out keeps the ones in force; defaults are not stored.
    list.tick('KE', 'criminal_record', { value: { asked: ['shop'] }, ...law }, amina, NOW);
    list.confirm('KE', 'criminal_record', boris, NOW);
    expect(criminalRecordRuleOf('KE')).toMatchObject({ keepWorkingWhileOutstanding: false, fleetTickCounts: false, checkAgainMonths: 12 });
    list.tick('KE', 'criminal_record', { value: { asked: ['shop'], keepWorkingWhileOutstanding: true, fleetTickCounts: true, checkAgainMonths: 0 }, ...law }, amina, NOW);
    list.confirm('KE', 'criminal_record', boris, NOW);
    expect(list.view('KE').items.find((i) => i.item === 'criminal_record')?.current?.value).toEqual({ asked: ['shop'] });
    // Another country is as it was.
    expect(criminalRecordRuleOf('UG')).toEqual({ asked: [], keepWorkingWhileOutstanding: true, fleetTickCounts: true, checkAgainMonths: 0 });
  });

  it('2026-12-18 (L95 (5)) — a clear mark falls due again at the months set, on the same day of the month (or its last)', () => {
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'], checkAgainMonths: 12 } }, UG: { criminal_record: { asked: ['shop'], checkAgainMonths: 6 } }, TZ: { criminal_record: { asked: ['shop'] } } }));
    expect(new Date(recordDueAgainAt('KE', '2026-03-15T08:00:00Z')!).toISOString()).toBe('2027-03-15T08:00:00.000Z');
    expect(new Date(recordDueAgainAt('UG', '2026-08-31T08:00:00Z')!).toISOString()).toBe('2027-02-28T08:00:00.000Z');
    expect(recordDueAgain('KE', '2026-03-15T08:00:00Z', Date.parse('2027-03-15T07:59:59Z'))).toBe(false);
    expect(recordDueAgain('KE', '2026-03-15T08:00:00Z', Date.parse('2027-03-15T08:00:00Z'))).toBe(true);
    // Never where none is set, nor for a mark whose day is not known.
    expect(recordDueAgainAt('TZ', '2020-01-01T00:00:00Z')).toBeUndefined();
    expect(recordDueAgain('KE', undefined, Date.parse('2040-01-01T00:00:00Z'))).toBe(false);
  });

  it('2026-12-18 (L97) — bags kept aboard overnight: allowed and not asked where until set; two switches, confirmed by a second', () => {
    expect(bagsOvernightOf('KE')).toEqual({ allowed: true, askWhereKept: false });
    expect(list.view('KE').settings.map((s) => s.item)).toContain('bags_overnight');
    expect(() => list.tick('KE', 'bags_overnight', { value: { allowed: 'no' }, source: 'Insurer asks it' }, amina, NOW)).toThrow();
    list.tick('KE', 'bags_overnight', { value: { allowed: false }, source: 'Insurer asks it' }, amina, NOW);
    expect(bagsOvernightOf('KE').allowed).toBe(true);
    list.confirm('KE', 'bags_overnight', boris, NOW);
    expect(bagsOvernightOf('KE')).toEqual({ allowed: false, askWhereKept: false });
    list.tick('KE', 'bags_overnight', { value: { allowed: true, askWhereKept: true }, source: 'Insurer asks it' }, amina, NOW);
    list.confirm('KE', 'bags_overnight', boris, NOW);
    expect(bagsOvernightOf('ke')).toEqual({ allowed: true, askWhereKept: true });
    // Never a line of readiness.
    expect(list.view('KE').total).toBe(2);
  });

  it('2026-12-22 — self-billing: on in every country until two of its staff turn it off; never a line of readiness', () => {
    const lines = list.view('NL').total;
    expect(selfBillingOn('NL')).toBe(true);
    expect(selfBillingOn(undefined)).toBe(true);
    expect(() => list.tick('NL', 'self_billing', { value: { on: 'no' }, source: 'Our tax adviser asks it' }, amina, NOW)).toThrow();
    list.tick('NL', 'self_billing', { value: { on: false }, source: 'Our tax adviser asks it' }, amina, NOW);
    expect(selfBillingOn('NL')).toBe(true);
    list.confirm('NL', 'self_billing', boris, NOW);
    expect(selfBillingOn('nl')).toBe(false);
    expect(selfBillingOn('BG')).toBe(true);
    // 2026-12-23 — invoice details first: on until turned off, whatever the other switch says; left out of an answer, as it stands.
    expect([invoiceDetailsFirst('NL'), invoiceDetailsFirst('BG'), invoiceDetailsFirst(undefined)]).toEqual([true, true, true]);
    expect(() => list.tick('NL', 'self_billing', { value: { on: true, detailsFirst: 'no' }, source: 'Our tax adviser asks it' }, amina, NOW)).toThrow();
    list.tick('NL', 'self_billing', { value: { on: true, detailsFirst: false }, source: 'Our tax adviser asks it' }, amina, NOW);
    list.confirm('NL', 'self_billing', boris, NOW);
    expect([invoiceDetailsFirst('nl'), selfBillingOn('NL')]).toEqual([false, true]);
    list.tick('NL', 'self_billing', { value: { on: false }, source: 'Our tax adviser asks it' }, amina, NOW);
    list.confirm('NL', 'self_billing', boris, NOW);
    expect(invoiceDetailsFirst('NL')).toBe(false);
    expect(list.view('NL').total).toBe(lines);
  });

  it('2026-12-24 — answers written by AI in the help: on in every country until two of its staff turn them off; never a line of readiness', () => {
    const lines = list.view('NL').total;
    expect([aiAnswersOn('NL'), aiAnswersOn(undefined)]).toEqual([true, true]);
    expect(() => list.tick('NL', 'ai_answers', { value: { on: 'no' }, source: 'Our lawyer asks it' }, amina, NOW)).toThrow();
    list.tick('NL', 'ai_answers', { value: { on: false }, source: 'Our lawyer asks it' }, amina, NOW);
    expect(aiAnswersOn('NL')).toBe(true);
    list.confirm('NL', 'ai_answers', boris, NOW);
    expect([aiAnswersOn('nl'), aiAnswersOn('KE')]).toEqual([false, true]);
    expect(list.view('NL').total).toBe(lines);
  });

  it('2026-12-24 (L104) — a shop or a hub open longer today: on in every country until two of its staff turn it off; never a line of readiness', () => {
    const lines = list.view('NL').total;
    expect([openLongerOn('NL'), openLongerOn(undefined)]).toEqual([true, true]);
    expect(() => list.tick('NL', 'open_longer', { value: { on: 'no' }, source: 'The town fixes closing times' }, amina, NOW)).toThrow();
    list.tick('NL', 'open_longer', { value: { on: false }, source: 'The town fixes closing times' }, amina, NOW);
    expect(openLongerOn('NL')).toBe(true);
    list.confirm('NL', 'open_longer', boris, NOW);
    expect([openLongerOn('nl'), openLongerOn('KE')]).toEqual([false, true]);
    expect(list.view('NL').total).toBe(lines);
  });

  it('2026-12-27 (L111) — cash at a shop’s counter: taken in every country until two of its staff turn it off; never a line of readiness', () => {
    const lines = list.view('NL').total;
    expect([counterCashOn('NL'), counterCashOn(undefined)]).toEqual([true, true]);
    expect(() => list.tick('NL', 'counter_cash', { value: { on: 'no' }, source: 'All money enters digitally' }, amina, NOW)).toThrow();
    list.tick('NL', 'counter_cash', { value: { on: false }, source: 'All money enters digitally' }, amina, NOW);
    expect(counterCashOn('NL')).toBe(true);
    list.confirm('NL', 'counter_cash', boris, NOW);
    expect([counterCashOn('nl'), counterCashOn('KE')]).toEqual([false, true]);
    expect(list.view('NL').total).toBe(lines);
  });

  it('2026-12-25 (L105, L106) — a fleet’s papers awaited and the steps of a sign-up counted: each on in every country until two of its staff turn it off', () => {
    const lines = list.view('NL').total;
    expect([signupPapersOn('NL'), signupPapersOn(undefined), signupCountsOn('NL'), signupCountsOn(undefined)]).toEqual([true, true, true, true]);
    expect(() => list.tick('NL', 'signup_papers', { value: { on: 'no' }, source: 'Fleets here wait as long as they like' }, amina, NOW)).toThrow();
    expect(() => list.tick('NL', 'signup_counts', { value: {}, source: 'The regulator asks leave first' }, amina, NOW)).toThrow();
    list.tick('NL', 'signup_papers', { value: { on: false }, source: 'Fleets here wait as long as they like' }, amina, NOW);
    list.tick('NL', 'signup_counts', { value: { on: false }, source: 'The regulator asks leave first' }, amina, NOW);
    // One member of staff is not enough: both stay as they were until a second confirms.
    expect([signupPapersOn('NL'), signupCountsOn('NL')]).toEqual([true, true]);
    list.confirm('NL', 'signup_papers', boris, NOW);
    expect([signupPapersOn('nl'), signupCountsOn('nl'), signupPapersOn('KE')]).toEqual([false, true, true]);
    list.confirm('NL', 'signup_counts', boris, NOW);
    expect([signupCountsOn('nl'), signupCountsOn('KE')]).toEqual([false, true]);
    expect(list.view('NL').total).toBe(lines);
  });

  it('2026-12-26 (L107) — an office sees where its drivers are: on in every country until two of its staff turn it off', () => {
    expect([liveMapOn('NL'), liveMapOn(undefined)]).toEqual([true, true]);
    expect(() => list.tick('NL', 'live_map', { value: { on: 1 }, source: 'The works council has to agree first' }, amina, NOW)).toThrow();
    list.tick('NL', 'live_map', { value: { on: false }, source: 'The works council has to agree first' }, amina, NOW);
    expect(liveMapOn('NL')).toBe(true);
    list.confirm('NL', 'live_map', boris, NOW);
    expect([liveMapOn('nl'), liveMapOn('KE')]).toEqual([false, true]);
  });

  it('2026-12-27 (L114) — where one stands in its town, and an office reading its drivers side by side: each on until two of its staff turn it off, without the other', () => {
    expect([townStandingOn('NL'), fleetNumbersOn('NL'), townStandingOn(undefined), fleetNumbersOn(undefined)]).toEqual([true, true, true, true]);
    expect(() => list.tick('NL', 'fleet_numbers', { value: { on: 'no' }, source: 'The works council has to agree first' }, amina, NOW)).toThrow();
    list.tick('NL', 'fleet_numbers', { value: { on: false }, source: 'The works council has to agree first' }, amina, NOW);
    expect(fleetNumbersOn('NL')).toBe(true);
    list.confirm('NL', 'fleet_numbers', boris, NOW);
    expect([fleetNumbersOn('nl'), fleetNumbersOn('KE'), townStandingOn('NL')]).toEqual([false, true, true]);
    list.tick('NL', 'town_standing', { value: { on: false }, source: 'The lawyer answered L114' }, amina, NOW);
    list.confirm('NL', 'town_standing', boris, NOW);
    expect([townStandingOn('NL'), townStandingOn('KE')]).toEqual([false, true]);
  });

  it('2026-12-27 (L114) — SeeBuyGet looks at low ratings, and may pause new loads, until two of the country’s staff turn it off', () => {
    expect([lowRatingPauseOn('NL'), lowRatingPauseOn(undefined)]).toEqual([true, true]);
    expect(() => list.tick('NL', 'low_rating_pause', { value: { on: 1 }, source: 'The lawyer answered L114' }, amina, NOW)).toThrow();
    list.tick('NL', 'low_rating_pause', { value: { on: false }, source: 'The lawyer answered L114' }, amina, NOW);
    expect(lowRatingPauseOn('NL')).toBe(true);
    list.confirm('NL', 'low_rating_pause', boris, NOW);
    expect([lowRatingPauseOn('nl'), lowRatingPauseOn('KE')]).toEqual([false, true]);
  });

  it('2026-12-29 (L120) — a partner that stands in for us keeps an account of its own, until two of the country’s staff turn it off', () => {
    expect([partnerAccountOn('NL'), partnerAccountOn(undefined)]).toEqual([true, true]);
    expect(() => list.tick('NL', 'partner_account', { value: { on: 'no' }, source: 'The lawyer answered L120' }, amina, NOW)).toThrow();
    list.tick('NL', 'partner_account', { value: { on: false }, source: 'The lawyer answered L120' }, amina, NOW);
    expect(partnerAccountOn('NL')).toBe(true);
    list.confirm('NL', 'partner_account', boris, NOW);
    expect([partnerAccountOn('nl'), partnerAccountOn('KE')]).toEqual([false, true]);
  });

  it('2026-12-18 (L20) — a store is offered back its parcel nobody collects unless the country’s rule turned it off; no rule: on', () => {
    expect(returnToSenderOn('KE')).toBe(true);
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    expect(unclaimedRuleOf('KE')).toEqual(rule);
    expect(returnToSenderOn('KE')).toBe(true);
    list.tick('KE', 'unclaimed_goods', { value: { ...rule, returnToSender: false }, ...law }, amina, NOW);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    expect(returnToSenderOn('KE')).toBe(false);
    // Left out of a later tick: the one in force stays.
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    expect(returnToSenderOn('KE')).toBe(false);
    expect(() => list.tick('KE', 'unclaimed_goods', { value: { ...rule, returnToSender: 'yes' }, ...law }, amina, NOW)).toThrow();
  });

  it('2026-12-18 — a private sender taking it back pays its days on the shelf unless the country turned it off; no rule: on', () => {
    expect(senderPaysHoldingOn('KE')).toBe(true);
    list.tick('KE', 'unclaimed_goods', { value: { ...rule, senderPaysHolding: false }, ...law }, amina, NOW);
    expect(senderPaysHoldingOn('KE')).toBe(true); // one person's tick is not yet in force
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    expect(senderPaysHoldingOn('KE')).toBe(false);
    expect(returnToSenderOn('KE')).toBe(true); // the other switch untouched
    // Left out of a later tick: the one in force stays.
    list.tick('KE', 'unclaimed_goods', { value: rule, ...law }, amina, NOW);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    expect(senderPaysHoldingOn('KE')).toBe(false);
    list.tick('KE', 'unclaimed_goods', { value: { ...rule, senderPaysHolding: true }, ...law }, amina, NOW);
    list.confirm('KE', 'unclaimed_goods', boris, NOW);
    expect(senderPaysHoldingOn('KE')).toBe(true);
    expect(unclaimedRuleOf('KE')).toEqual(rule); // kept only where it is off
    expect(() => list.tick('KE', 'unclaimed_goods', { value: { ...rule, senderPaysHolding: 'yes' }, ...law }, amina, NOW)).toThrow();
  });

  it('a hand-built rule book, for specs that need a country’s rules without the service', () => {
    list.onModuleDestroy();
    useCountryRuleBook(ruleBookOf({ TZ: { criminal_record: { asked: ['hub'] }, unclaimed_goods: { keptDays: 7, notice: 'letter', after: 'sold', shopDoes: 'keep' } } }));
    expect(criminalRecordAsked('TZ', 'hub')).toBe(true);
    expect(unclaimedRuleOf('TZ')?.after).toBe('sold');
    useCountryRuleBook(undefined);
    expect(criminalRecordAsked('TZ', 'hub')).toBe(false);
  });
});
