// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { answerLine, draftBlocker, draftOf, DRIVER_HOURS_DEFAULT, hoursImpactFigures, valueOf, type ChecklistItemView, type CountryChecklist } from './checklist';
import { EMPTY_COUNTRY_FORM, type PresenceRow } from './presence';
import { PresenceScreen } from './screens/PresenceScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-18 — A COUNTRY'S DRIVING HOURS, TAPPED THROUGH UNDER WHERE WE OPERATE. Beside the waiting limits, the country's own driving
 * hours: the defaults said while nothing is set; "Tick" opens the five figures started from the defaults, each with its least and most
 * in its own unit; the smallest part of a break never longer than the break; what lower hours would do at once read before anything
 * is sent; nothing is sent without why; sent, it waits for a second person like every line of the tick list.
 */
const row: PresenceRow = { jurisdiction: 'NL', level: 'matched', capabilities: {} as PresenceRow['capabilities'], hasEntity: false, recorded: true };
const open = (item: 'unclaimed_goods' | 'criminal_record' | 'waiting_limits' | 'driver_hours') => ({ item, state: 'open' as const, changes: [] });
const list = (over: Partial<CountryChecklist> = {}): CountryChecklist => ({ country: 'NL', items: [open('unclaimed_goods'), open('criminal_record')], settings: [open('waiting_limits'), open('driver_hours')], done: 0, total: 2, complete: false, ...over });

describe('a country’s driving hours, under Where we operate', () => {
  let host: HTMLElement;
  let ticked: Array<[string, string, Record<string, unknown>]>;
  let asked: Array<[string, Record<string, number>]>;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    ticked = [];
    asked = [];
    const answers: Record<string, unknown> = {
      countryChecklists: async () => ({ data: { items: [] } }),
      countryChecklist: async () => ({ data: list() }),
      driverHoursImpact: async (country: string, figures: Record<string, number>) => {
        asked.push([country, figures]);
        return { data: { country, current: DRIVER_HOURS_DEFAULT, next: figures, overShift: figures.shiftHours < 13 ? 2 : 0, restLonger: figures.restHours > 9 ? 1 : 0 } };
      },
      tickChecklist: async (country: string, item: string, body: Record<string, unknown>) => {
        ticked.push([country, item, body]);
        return {
          data: list({ settings: [open('waiting_limits'), { item: 'driver_hours', state: 'waiting', pending: { value: body.value as never, source: String(body.source), by: 'Amina Otieno', at: '2026-12-18T08:00:00.000Z', mine: true }, changes: [] }] }),
        };
      },
    };
    // Nothing else the open row reads is answered.
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn(), setPresenceForm: vi.fn(), setCountryForm: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const state = { presence: [row], proposals: [], interest: [], catalogue: null, openId: 'NL', presenceForm: { level: '', note: '' }, countryForm: EMPTY_COUNTRY_FORM, who: { name: 'Amina Otieno' }, done: null, queueError: null, readAt: null, loading: false, busyId: null } as unknown as TowerState;
  const hoursRow = () => [...host.querySelectorAll('tr')].find((tr) => tr.querySelector('.ctbl__strong')?.textContent === t('tower.checklist.item.driver_hours'))!;
  const inputOf = (scope: Element, key: Parameters<typeof t>[0]) => withText(scope, '.cfield__label', t(key))?.closest('label')?.querySelector('input') as HTMLInputElement;
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('says the defaults; ticked from them, the part kept within the break, what it does at once read, with why it waits for a second person', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    // Beside the waiting limits, under the country's own figures; the defaults said.
    expect(host.textContent).toContain(t('tower.checklist.ownTitle'));
    const defaults = t('tower.checklist.hoursLine', { shift: 13, rest: 9, after: 270, length: 45, part: 15 });
    expect(hoursRow().textContent).toContain(t('tower.checklist.defaultsHold', { line: defaults }));

    await tap(withText(hoursRow(), 'button', t('tower.checklist.tick')));
    // The five figures, started from the defaults, each with its least and most in its own unit.
    expect(inputOf(hoursRow(), 'tower.checklist.f.shiftHours').value).toBe('13');
    expect(inputOf(hoursRow(), 'tower.checklist.f.restHours').value).toBe('9');
    expect(inputOf(hoursRow(), 'tower.checklist.f.breakAfterMinutes').value).toBe('270');
    expect(inputOf(hoursRow(), 'tower.checklist.f.breakMinutes').value).toBe('45');
    expect(inputOf(hoursRow(), 'tower.checklist.f.breakPartMinutes').value).toBe('15');
    expect(hoursRow().textContent).toContain(t('tower.checklist.f.hoursBounds', { least: 6, most: 16 }));
    expect(hoursRow().textContent).toContain(t('tower.checklist.f.minutesBounds', { least: 10, most: 30 }));
    expect(hoursRow().textContent).toContain(t('tower.checklist.f.hoursHint'));
    // Why, not where the law is: nothing goes without it.
    const send = () => withText(hoursRow(), 'button', t('tower.checklist.send')) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    expect(hoursRow().textContent).toContain(t('tower.checklist.block.why'));
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.why'), 'Arbeidstijdenbesluit, hours of drivers');
    // Out of bounds, and a part longer than the break: said, and nothing sent.
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.shiftHours'), '17');
    expect(send().disabled).toBe(true);
    expect(hoursRow().textContent).toContain(t('tower.checklist.block.hours'));
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.shiftHours'), '10');
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.breakMinutes'), '20');
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.breakPartMinutes'), '25');
    expect(send().disabled).toBe(true);
    expect(hoursRow().textContent).toContain(t('tower.checklist.block.hoursPart'));
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.breakMinutes'), '45');
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.restHours'), '11');
    expect(send().disabled).toBe(false);
    // What these hours would do at once, read before they are sent: drivers past a lower shift limit, drivers who would rest longer.
    await settle(400);
    expect(asked[asked.length - 1]).toEqual(['NL', { shiftHours: 10, restHours: 11, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 25 }]);
    expect(hoursRow().textContent).toContain(t('tower.checklist.impact.overShift', { n: 2 }));
    expect(hoursRow().textContent).toContain(t('tower.checklist.impact.restLonger', { n: 1 }));
    await tap(send());
    await settle();
    expect(ticked).toEqual([['NL', 'driver_hours', { value: { shiftHours: 10, restHours: 11, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 25, weekHours: 60, weeklyRestHours: 24, breakReminder: true, endForgottenShift: true, weeklyLimits: false, heavySet: false, heavy: DRIVER_HOURS_DEFAULT.heavy }, source: 'Arbeidstijdenbesluit, hours of drivers', by: 'Amina Otieno' }]]);
    // Waiting for a second person, with why — and the one who ticked it cannot confirm.
    expect(hoursRow().textContent).toContain(t('tower.checklist.state.waiting'));
    expect(hoursRow().textContent).toContain(t('tower.checklist.why', { source: 'Arbeidstijdenbesluit, hours of drivers' }));
    expect(hoursRow().textContent).toContain(t('tower.checklist.mine'));
  });

  it('the four switches, each with its line; the week and the heavy set open under theirs, bounded, and sent with the figures', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    await tap(withText(hoursRow(), 'button', t('tower.checklist.tick')));
    // A box is flipped by a real click: the browser turns it, then says so (a bare click event would not turn it).
    const flip = (el: HTMLInputElement) => act(async () => void el.click());
    const box = (key: Parameters<typeof t>[0]) => withText(hoursRow(), '.docs__check', t(key))?.querySelector('input') as HTMLInputElement;
    // Two on, two off, as the server holds them where nothing is set; each says what it does.
    expect(box('tower.checklist.sw.breakReminder').checked).toBe(true);
    expect(box('tower.checklist.sw.endForgottenShift').checked).toBe(true);
    expect(box('tower.checklist.sw.weeklyLimits').checked).toBe(false);
    expect(box('tower.checklist.sw.heavySet').checked).toBe(false);
    expect(hoursRow().textContent).toContain(t('tower.checklist.sw.weeklyLimitsHint'));
    expect(inputOf(hoursRow(), 'tower.checklist.f.weekHours')).toBeUndefined();
    // Switched on, the week's two figures open, started from the defaults.
    await flip(box('tower.checklist.sw.weeklyLimits'));
    expect(inputOf(hoursRow(), 'tower.checklist.f.weekHours').value).toBe('60');
    expect(inputOf(hoursRow(), 'tower.checklist.f.weeklyRestHours').value).toBe('24');
    await flip(box('tower.checklist.sw.heavySet'));
    const heavyInput = () => withText(hoursRow(), '.cfield__label', t('tower.checklist.f.heavyFigure', { figure: t('tower.checklist.f.restHours') }))?.closest('label')?.querySelector('input') as HTMLInputElement;
    expect(heavyInput().value).toBe('11');
    await flip(box('tower.checklist.sw.breakReminder'));
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.why'), 'Arbeidstijdenwet');
    const send = () => withText(hoursRow(), 'button', t('tower.checklist.send')) as HTMLButtonElement;
    // A week past its most, and a heavy figure past its: said, and nothing sent.
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.weekHours'), '71');
    expect(send().disabled).toBe(true);
    expect(hoursRow().textContent).toContain(t('tower.checklist.block.hours'));
    await typeInto(inputOf(hoursRow(), 'tower.checklist.f.weekHours'), '48');
    await typeInto(heavyInput(), '5');
    expect(send().disabled).toBe(true);
    expect(hoursRow().textContent).toContain(t('tower.checklist.block.heavy'));
    await typeInto(heavyInput(), '12');
    expect(send().disabled).toBe(false);
    await tap(send());
    await settle();
    expect(ticked[0][2].value).toEqual({
      ...DRIVER_HOURS_DEFAULT,
      weekHours: 48,
      breakReminder: false,
      weeklyLimits: true,
      heavySet: true,
      heavy: { ...DRIVER_HOURS_DEFAULT.heavy, restHours: 12 },
    });
  });
});

describe('a country’s driving hours, read by the form', () => {
  it('started from the hours in force, else the defaults; bounded both ways; the part within the break; why asked', () => {
    const view: ChecklistItemView = { item: 'driver_hours', state: 'open', changes: [] };
    const d = draftOf(view);
    expect(d.hours).toEqual({ shiftHours: '13', restHours: '9', breakAfterMinutes: '270', breakMinutes: '45', breakPartMinutes: '15', weekHours: '60', weeklyRestHours: '24' });
    expect(d.switches).toEqual({ breakReminder: true, endForgottenShift: true, weeklyLimits: false, heavySet: false });
    expect(answerLine('driver_hours', DRIVER_HOURS_DEFAULT, t)).toBe(
      'A shift takes nothing new after 13 hours, then 9 hours of rest. A break of 45 minutes is due after 270 minutes on shift, in parts of at least 15 minutes. Break reminder on. A shift left running is ended. No week counted. The same figures for every vehicle.',
    );
    // An answer from before the switches read the defaults; one with the week on says it.
    expect(answerLine('driver_hours', { ...DRIVER_HOURS_DEFAULT, weeklyLimits: true, breakReminder: false }, t)).toContain('Break reminder off. A shift left running is ended. A week of at most 60 hours on shift, with 24 hours of unbroken rest in every 7 days.');
    expect(answerLine('driver_hours', {}, t)).toBe('—');
    expect(draftBlocker('driver_hours', d)).toBe('tower.checklist.block.why');
    const why = { ...d, source: 'The road transport act' };
    expect(draftBlocker('driver_hours', why)).toBeNull();
    for (const [f, v] of [['shiftHours', '5'], ['shiftHours', '17'], ['restHours', '6'], ['restHours', '13'], ['breakAfterMinutes', '119'], ['breakAfterMinutes', '481'], ['breakMinutes', '14'], ['breakMinutes', '61'], ['breakPartMinutes', '9'], ['breakPartMinutes', '31'], ['shiftHours', '10.5']] as const) {
      expect(draftBlocker('driver_hours', { ...why, hours: { ...why.hours, [f]: v } })).toBe('tower.checklist.block.hours');
    }
    expect(draftBlocker('driver_hours', { ...why, hours: { ...why.hours, breakMinutes: '20', breakPartMinutes: '25' } })).toBe('tower.checklist.block.hoursPart');
    expect(draftBlocker('driver_hours', { ...why, hours: { ...why.hours, breakMinutes: '20', breakPartMinutes: '20' } })).toBeNull();
    expect(valueOf('driver_hours', why)).toEqual(DRIVER_HOURS_DEFAULT);
    // The impact is read for the hours typed within bounds (why or not), or the change waiting; never for another item.
    const five = { shiftHours: 13, restHours: 9, breakAfterMinutes: 270, breakMinutes: 45, breakPartMinutes: 15 };
    expect(hoursImpactFigures(view, d)).toEqual(five);
    expect(hoursImpactFigures(view, { ...d, hours: { ...d.hours, shiftHours: '20' } })).toBeNull();
    expect(hoursImpactFigures({ ...view, item: 'waiting_limits' }, d)).toBeNull();
    const waiting: ChecklistItemView = { ...view, state: 'waiting', pending: { value: { ...DRIVER_HOURS_DEFAULT, shiftHours: 10 }, source: 'x', by: 'A', at: '2026-12-18T08:00:00.000Z', mine: false } };
    expect(hoursImpactFigures(waiting, null)).toEqual({ ...five, shiftHours: 10 });
  });
});
