// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { impactFigures, impactLines, type ChecklistItemView, type CountryChecklist } from './checklist';
import { EMPTY_COUNTRY_FORM, type PresenceRow } from './presence';
import { PresenceScreen } from './screens/PresenceScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-17 (round 5, V3) — WHAT LOWER WAITING FIGURES WOULD RAISE AT ONCE, SAID BEFORE THEY HOLD. Lowering a figure acts backwards: older
 * cases cross the new line the moment it is confirmed. So under the figures being typed, and under a change waiting for a second person,
 * the console says how many open cases each figure would raise at once — read from the server, nothing changed by reading it.
 */
const row: PresenceRow = { jurisdiction: 'KE', level: 'matched', capabilities: {} as PresenceRow['capabilities'], hasEntity: false, recorded: true };
const open = (item: 'unclaimed_goods' | 'criminal_record' | 'waiting_limits') => ({ item, state: 'open' as const, changes: [] });
const lower = { recordRemindDays: 7, recordOverdueDays: 14, boxAtShopDays: 3, boxWithDriverDays: 2 };
const waiting: ChecklistItemView = { item: 'waiting_limits', state: 'waiting', pending: { value: lower, source: 'Our drivers pass every shop twice a week', by: 'Amina Otieno', at: '2026-12-17T08:00:00.000Z', mine: false }, changes: [] };
const list = (settings: ChecklistItemView[]): CountryChecklist => ({ country: 'KE', items: [open('unclaimed_goods'), open('criminal_record')], settings, done: 0, total: 2, complete: false });

describe('what new waiting figures would raise at once', () => {
  let host: HTMLElement;
  let asked: Array<[string, Record<string, number>]>;
  let raised: Record<string, number>;
  let told: Record<string, Record<string, number>> | undefined;
  let settings: ChecklistItemView[];
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    asked = [];
    raised = { recordRemindDays: 0, recordOverdueDays: 12, boxAtShopDays: 1, boxWithDriverDays: 0 };
    told = undefined;
    settings = [waiting];
    const answers: Record<string, unknown> = {
      countryChecklists: async () => ({ data: { items: [] } }),
      countryChecklist: async () => ({ data: list(settings) }),
      waitingLimitsImpact: async (country: string, figures: Record<string, number>) => {
        asked.push([country, figures]);
        return { data: { country, current: {}, next: figures, raised, ...(told ? { told } : {}) } };
      },
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn(), setPresenceForm: vi.fn(), setCountryForm: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  /** Waits, a little at a time, until it holds (the first draw of the screen loads its words and its list first). */
  const until = async (holds: () => boolean) => {
    for (let i = 0; i < 60 && !holds(); i += 1) await settle(50);
  };
  const state = { presence: [row], proposals: [], interest: [], catalogue: null, openId: 'KE', presenceForm: { level: '', note: '' }, countryForm: EMPTY_COUNTRY_FORM, who: { name: 'Brian Ochieng' }, done: null, queueError: null, readAt: null, loading: false, busyId: null } as unknown as TowerState;
  const limitsRow = () => [...host.querySelectorAll('tr')].find((tr) => tr.querySelector('.ctbl__strong')?.textContent === t('tower.checklist.item.waiting_limits'))!;
  const inputOf = (scope: Element, key: Parameters<typeof t>[0]) => withText(scope, '.cfield__label', t(key))?.closest('label')?.querySelector('input') as HTMLInputElement;

  it('at the confirm step: per figure, how many open cases it would raise at once, beside the button that confirms it', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await until(() => asked.length > 0 && (limitsRow()?.textContent ?? '').includes(t('tower.checklist.impact.title')));
    expect(asked).toEqual([['KE', lower]]);
    const text = limitsRow().textContent ?? '';
    expect(text).toContain(t('tower.checklist.impact.title'));
    expect(text).toContain(t('tower.checklist.impact.recordOverdueDays', { n: 12 }));
    expect(text).toContain(t('tower.checklist.impact.boxAtShopDays', { n: 1 }));
    // A figure that raises nothing is not said.
    expect(text).not.toContain(t('tower.checklist.impact.recordRemindDays', { n: 0 }));
    expect(withText(limitsRow(), 'button', t('tower.checklist.confirm'))).toBeDefined();
  });

  it('2026-12-17 (round 6, Z1) — beside each case count, whom it reaches at once: each kind counted once, and a fleet office’s own bell', async () => {
    told = {
      recordRemindDays: { shops: 0, hubs: 0, offices: 0, drivers: 0 },
      recordOverdueDays: { shops: 5, hubs: 1, offices: 2, drivers: 1 },
      boxAtShopDays: { shops: 1, hubs: 0, offices: 0, drivers: 0 },
      boxWithDriverDays: { shops: 0, hubs: 0, offices: 0, drivers: 0 },
    };
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await until(() => asked.length > 0 && (limitsRow()?.textContent ?? '').includes(t('tower.checklist.impact.title')));
    const text = limitsRow().textContent ?? '';
    const who = [t('tower.checklist.impact.n.shops', { n: 5 }), t('tower.checklist.impact.n.hubs', { n: 1 }), t('tower.checklist.impact.n.offices', { n: 2 }), t('tower.checklist.impact.n.drivers', { n: 1 })].join(' · ');
    expect(text).toContain(t('tower.checklist.impact.chased', { who }));
    expect(text).toContain(t('tower.checklist.impact.officeBell', { n: 2 }));
    expect(text).toContain(t('tower.checklist.impact.chased', { who: t('tower.checklist.impact.n.shops', { n: 1 }) }));
    // Nothing reminded: no reminder line; a kind with none is not named.
    expect(text).not.toContain(t('tower.checklist.impact.reminded', { who: '' }).replace(/[:：፦]\s*$/, ''));
    expect(text).not.toContain(t('tower.checklist.impact.n.drivers', { n: 0 }));
  });

  it('while the first person types: read again for the figures typed, once each is within bounds; nothing raised is said so', async () => {
    settings = [open('waiting_limits')];
    raised = { recordRemindDays: 0, recordOverdueDays: 0, boxAtShopDays: 0, boxWithDriverDays: 0 };
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    await tap(withText(limitsRow(), 'button', t('tower.checklist.tick')));
    await settle(400);
    // Started from the defaults: asked about those, before why is given.
    expect(asked).toEqual([['KE', { recordRemindDays: 14, recordOverdueDays: 30, boxAtShopDays: 7, boxWithDriverDays: 2 }]]);
    expect(limitsRow().textContent).toContain(t('tower.checklist.impact.none'));
    // Out of bounds: not asked; back within, asked for those.
    const typeInto = async (el: HTMLInputElement, value: string) => {
      await act(async () => {
        el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };
    await typeInto(inputOf(limitsRow(), 'tower.checklist.f.boxAtShopDays'), '30');
    await settle(400);
    expect(asked).toHaveLength(1);
    expect(limitsRow().textContent).not.toContain(t('tower.checklist.impact.title'));
    raised = { recordRemindDays: 0, recordOverdueDays: 0, boxAtShopDays: 4, boxWithDriverDays: 0 };
    await typeInto(inputOf(limitsRow(), 'tower.checklist.f.boxAtShopDays'), '3');
    await settle(400);
    expect(asked[1]).toEqual(['KE', { recordRemindDays: 14, recordOverdueDays: 30, boxAtShopDays: 3, boxWithDriverDays: 2 }]);
    expect(limitsRow().textContent).toContain(t('tower.checklist.impact.boxAtShopDays', { n: 4 }));
  });
});

describe('the figures whose impact is read', () => {
  it('a change waiting; figures typed within bounds (why or not); none out of bounds, nor for another item', () => {
    expect(impactFigures(waiting, null)).toEqual(lower);
    const draft = { keptDays: '', notice: '', after: '', shopDoes: '', who: [], limits: { recordRemindDays: '7', recordOverdueDays: '20', boxAtShopDays: '3', boxWithDriverDays: '1' }, hours: { shiftHours: '13', restHours: '9', breakAfterMinutes: '270', breakMinutes: '45', breakPartMinutes: '15', weekHours: '60', weeklyRestHours: '24' }, heavy: { shiftHours: '13', restHours: '11', breakAfterMinutes: '270', breakMinutes: '45', breakPartMinutes: '15' }, switches: { breakReminder: true, endForgottenShift: true, weeklyLimits: false, heavySet: false }, record: { keepWorkingWhileOutstanding: true, fleetTickCounts: true }, months: '0', returnToSender: true, senderPaysHolding: true, bags: { allowed: true, askWhereKept: false }, selfBilling: true, detailsFirst: true, aiAnswers: true, openLonger: true, signupPapers: true, signupCounts: true, liveMap: true, counterCash: true, on: true, carrierSales: true, carrierPayDays: '7', chatSales: true, chatSalesMost: '', chatSalesShown: true, chatSalesLimit: true, capitals: ['', '', '', ''], towns: [], source: '', note: '' };
    expect(impactFigures(open('waiting_limits'), draft)).toEqual({ recordRemindDays: 7, recordOverdueDays: 20, boxAtShopDays: 3, boxWithDriverDays: 1 });
    expect(impactFigures(open('waiting_limits'), { ...draft, limits: { ...draft.limits, recordOverdueDays: '10' } })).toBeNull();
    expect(impactFigures(open('waiting_limits'), null)).toBeNull();
    expect(impactFigures({ ...waiting, item: 'criminal_record' }, null)).toBeNull();
    expect(impactLines({ recordRemindDays: 0, recordOverdueDays: 12, boxAtShopDays: 1, boxWithDriverDays: 0 })).toEqual([
      { field: 'recordOverdueDays', n: 12, who: [] },
      { field: 'boxAtShopDays', n: 1, who: [] },
    ]);
    // 2026-12-17 (round 6, Z1) — whom each reaches, the kinds with any, in a fixed order; a figure raising nothing has no line at all.
    expect(
      impactLines(
        { recordRemindDays: 0, recordOverdueDays: 12, boxAtShopDays: 1, boxWithDriverDays: 0 },
        { recordRemindDays: { shops: 3 }, recordOverdueDays: { drivers: 1, shops: 4, hubs: 0, offices: 2 }, boxAtShopDays: { shops: 1 } },
      ),
    ).toEqual([
      { field: 'recordOverdueDays', n: 12, who: [{ kind: 'shops', n: 4 }, { kind: 'offices', n: 2 }, { kind: 'drivers', n: 1 }] },
      { field: 'boxAtShopDays', n: 1, who: [{ kind: 'shops', n: 1 }] },
    ]);
  });
});
