// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { CountryChecklist } from './checklist';
import { EMPTY_COUNTRY_FORM, type PresenceRow } from './presence';
import { PresenceScreen } from './screens/PresenceScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-17 (round 4) — A COUNTRY'S OWN WAITING LIMITS, TAPPED THROUGH UNDER WHERE WE OPERATE. Below the country's tick list, its own
 * figures: the defaults said while nothing is set; "Tick" opens the four figures started from the defaults, each with its least and
 * most; nothing is sent without why; sent, it waits for a second person like every line of the tick list.
 */
const row: PresenceRow = { jurisdiction: 'KE', level: 'matched', capabilities: {} as PresenceRow['capabilities'], hasEntity: false, recorded: true };
const open = (item: 'unclaimed_goods' | 'criminal_record' | 'waiting_limits') => ({ item, state: 'open' as const, changes: [] });
const list = (over: Partial<CountryChecklist> = {}): CountryChecklist => ({ country: 'KE', items: [open('unclaimed_goods'), open('criminal_record')], settings: [open('waiting_limits')], done: 0, total: 2, complete: false, ...over });

describe('a country’s own waiting limits, under Where we operate', () => {
  let host: HTMLElement;
  let ticked: Array<[string, string, Record<string, unknown>]>;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    ticked = [];
    const answers: Record<string, unknown> = {
      countryChecklists: async () => ({ data: { items: [] } }),
      countryChecklist: async () => ({ data: list() }),
      tickChecklist: async (country: string, item: string, body: Record<string, unknown>) => {
        ticked.push([country, item, body]);
        return {
          data: list({ settings: [{ item: 'waiting_limits', state: 'waiting', pending: { value: body.value as never, source: String(body.source), by: 'Amina Otieno', at: '2026-12-17T08:00:00.000Z', mine: true }, changes: [] }] }),
        };
      },
    };
    // Nothing else the open row reads is answered.
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    // One client for the whole session, as the console keeps it: a new one each draw would read the list again and again.
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn(), setPresenceForm: vi.fn(), setCountryForm: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  const state = { presence: [row], proposals: [], interest: [], catalogue: null, openId: 'KE', presenceForm: { level: '', note: '' }, countryForm: EMPTY_COUNTRY_FORM, who: { name: 'Amina Otieno' }, done: null, queueError: null, readAt: null, loading: false, busyId: null } as unknown as TowerState;
  const limitsRow = () => [...host.querySelectorAll('tr')].find((tr) => tr.querySelector('.ctbl__strong')?.textContent === t('tower.checklist.item.waiting_limits'))!;
  const inputOf = (scope: Element, key: Parameters<typeof t>[0]) => withText(scope, '.cfield__label', t(key))?.closest('label')?.querySelector('input') as HTMLInputElement;
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('says the defaults while nothing is set; ticked from them with why, one figure changed, it waits for a second person', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    // Their own heading, apart from the tick list's total; the defaults said.
    expect(host.textContent).toContain(t('tower.checklist.ownTitle'));
    expect(host.textContent).toContain(t('tower.checklist.title', { done: 0, total: 2 }));
    const defaults = t('tower.checklist.limitsLine', { remind: 14, overdue: 30, atShop: 7, withDriver: 2 });
    expect(limitsRow().textContent).toContain(t('tower.checklist.defaultsHold', { line: defaults }));

    await tap(withText(limitsRow(), 'button', t('tower.checklist.tick')));
    const r = limitsRow();
    // The four figures, started from the defaults, each with its least and most.
    expect(inputOf(r, 'tower.checklist.f.recordRemindDays').value).toBe('14');
    expect(inputOf(r, 'tower.checklist.f.recordOverdueDays').value).toBe('30');
    expect(inputOf(r, 'tower.checklist.f.boxWithDriverDays').value).toBe('2');
    expect(r.textContent).toContain(t('tower.checklist.f.limitBounds', { least: 2, most: 21 }));
    // Why, not where the law is: nothing goes without it.
    expect(withText(r, '.cfield__label', t('tower.checklist.f.source'))).toBeUndefined();
    const send = () => withText(limitsRow(), 'button', t('tower.checklist.send')) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    expect(limitsRow().textContent).toContain(t('tower.checklist.block.why'));
    await typeInto(inputOf(r, 'tower.checklist.f.why'), 'Our drivers pass every shop twice a week');
    // Out of bounds: said, and nothing sent.
    await typeInto(inputOf(limitsRow(), 'tower.checklist.f.boxAtShopDays'), '30');
    expect(send().disabled).toBe(true);
    expect(limitsRow().textContent).toContain(t('tower.checklist.block.limits'));
    await typeInto(inputOf(limitsRow(), 'tower.checklist.f.boxAtShopDays'), '4');
    expect(send().disabled).toBe(false);
    await tap(send());
    await settle();
    expect(ticked).toEqual([['KE', 'waiting_limits', { value: { recordRemindDays: 14, recordOverdueDays: 30, boxAtShopDays: 4, boxWithDriverDays: 2 }, source: 'Our drivers pass every shop twice a week', by: 'Amina Otieno' }]]);
    // Waiting for a second person, with why — and the one who ticked it cannot confirm.
    expect(limitsRow().textContent).toContain(t('tower.checklist.state.waiting'));
    expect(limitsRow().textContent).toContain(t('tower.checklist.why', { source: 'Our drivers pass every shop twice a week' }));
    expect(limitsRow().textContent).toContain(t('tower.checklist.mine'));
  });
});
