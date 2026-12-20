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
 * 2026-12-20 — A COUNTRY'S CAPITAL CITIES, TAPPED THROUGH UNDER WHERE WE OPERATE. Nothing set says so (a figure split by capital then
 * counts nothing there as a capital); one to four names, each 2 to 60 characters, sent with why and waiting for a second person.
 */
const row: PresenceRow = { jurisdiction: 'KE', level: 'matched', capabilities: {} as PresenceRow['capabilities'], hasEntity: false, recorded: true };
const open = (item: string) => ({ item, state: 'open' as const, changes: [] });
const list = (): CountryChecklist =>
  ({ country: 'KE', items: [open('unclaimed_goods'), open('criminal_record')], settings: [open('waiting_limits'), open('driver_hours'), open('bags_overnight'), open('capital_cities'), open('town_names')], done: 0, total: 2, complete: false }) as unknown as CountryChecklist;

describe('a country’s capital cities, under Where we operate', () => {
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
      figures: async () => ({ data: { items: [], wishes: [], townsGiven: [{ country: 'KE', town: 'Kisumu Townn', places: 2 }, { country: 'UG', town: 'Kisumu Townn', places: 5 }] } }),
      tickChecklist: async (country: string, item: string, body: Record<string, unknown>) => {
        ticked.push([country, item, body]);
        return { data: list() };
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
  const state = { presence: [row], proposals: [], interest: [], catalogue: null, openId: 'KE', presenceForm: { level: '', note: '' }, countryForm: EMPTY_COUNTRY_FORM, who: { name: 'Amina Otieno' }, done: null, queueError: null, readAt: null, loading: false, busyId: null } as unknown as TowerState;
  const rowOf = (key: Parameters<typeof t>[0]) => [...host.querySelectorAll('tr')].find((tr) => tr.querySelector('.ctbl__strong')?.textContent === t(key))!;
  const inputByLabel = (scope: Element, label: string) => withText(scope, '.cfield__label', label)?.closest('label')?.querySelector('input') as HTMLInputElement;
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('none set is said; a name too short is refused; two names sent with why, the empty boxes left out', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const cap = () => rowOf('tower.checklist.item.capital_cities');
    expect(cap()).toBeTruthy();
    expect(cap().textContent).toContain(t('tower.checklist.capitals.none'));
    await tap(withText(cap(), 'button', t('tower.checklist.tick')));
    expect(cap().querySelectorAll('[data-capitals] input')).toHaveLength(4);
    const send = () => withText(cap(), 'button', t('tower.checklist.send')) as HTMLButtonElement;
    await typeInto(inputByLabel(cap(), t('tower.checklist.f.why')), 'The constitution names Nairobi the capital');
    expect(send().disabled).toBe(true);
    expect(cap().textContent).toContain(t('tower.checklist.block.capitals'));
    await typeInto(inputByLabel(cap(), t('tower.checklist.capitals.field', { n: 1 })), 'N');
    expect(send().disabled).toBe(true);
    await typeInto(inputByLabel(cap(), t('tower.checklist.capitals.field', { n: 1 })), '  Nairobi ');
    await typeInto(inputByLabel(cap(), t('tower.checklist.capitals.field', { n: 3 })), 'Mombasa');
    expect(send().disabled).toBe(false);
    await tap(send());
    await settle();
    expect(ticked[0]).toEqual(['KE', 'capital_cities', expect.objectContaining({ value: { cities: ['Nairobi', 'Mombasa'] } })]);
  });

  it('2026-12-20 — town names merged: none set is said; a half-filled pair is refused; a pair sent with why, the empty pairs left out', async () => {
    await act(async () => render(<PresenceScreen state={state} actions={actions} />, host));
    await settle();
    const towns = () => rowOf('tower.checklist.item.town_names');
    expect(towns().textContent).toContain(t('tower.checklist.towns.none'));
    await tap(withText(towns(), 'button', t('tower.checklist.tick')));
    // Three empty pairs to start, more on a tap; three boxes for towns spelt right.
    expect(towns().querySelectorAll('[data-towns] .twr-corridorform input')).toHaveLength(6);
    await tap(withText(towns(), 'button', t('tower.checklist.towns.addPair')));
    expect(towns().querySelectorAll('[data-towns] .twr-corridorform input')).toHaveLength(8);
    expect(towns().querySelectorAll('[data-towns-right] input')).toHaveLength(3);
    const send = () => withText(towns(), 'button', t('tower.checklist.send')) as HTMLButtonElement;
    await typeInto(inputByLabel(towns(), t('tower.checklist.f.why')), 'Two shops spell the one town apart');
    await typeInto(inputByLabel(towns(), t('tower.checklist.towns.from', { n: 1 })), 'Kisumu Townn');
    expect(send().disabled).toBe(true);
    expect(towns().textContent).toContain(t('tower.checklist.block.towns'));
    await typeInto(inputByLabel(towns(), t('tower.checklist.towns.to', { n: 1 })), ' Kisumu ');
    expect(send().disabled).toBe(false);
    // What the pair would move, read from the figures list beside it.
    await settle();
    expect(towns().querySelector('[data-towns-impact]')!.textContent).toContain(t('tower.checklist.towns.moves', { from: 'Kisumu Townn', to: 'Kisumu', n: 2 }));
    await typeInto(inputByLabel(towns(), t('tower.checklist.towns.right', { n: 1 })), 'kisumu townn');
    expect(send().disabled).toBe(true);
    await typeInto(inputByLabel(towns(), t('tower.checklist.towns.right', { n: 1 })), ' Kibos ');
    expect(send().disabled).toBe(false);
    await tap(send());
    await settle();
    expect(ticked[0]).toEqual(['KE', 'town_names', expect.objectContaining({ value: { merges: [{ from: 'Kisumu Townn', to: 'Kisumu' }], correct: ['Kibos'] } })]);
  });
});
