// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { cellWord, draftBlocker, draftBody, EMPTY_FIGURE_DRAFT, type FigureAnswer, type FigureList, type FigureView } from './figures';
import { FiguresScreen } from './screens/FiguresScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-20 — FIGURES, TAPPED THROUGH (FiguresScreen.tsx). A figure opened is answered by the server: a group too small says
 * "fewer than 10" instead of its number, and how it is counted is said under the table. What the reader asked for themself cannot be
 * approved by them; another's can. A proposal is sent as the sheet was filled in.
 */
const def = (id: string, name: string) => ({ id, name, measure: 'count' as const, filters: {}, split: ['country' as const], period: 'month' as const });
const views = (): FigureView[] => [
  { figure: def('deliveries-by-country', 'Deliveries by country'), state: 'built_in', builtIn: true, mine: false },
  { figure: def('fig-mine', 'Parcels by town I asked for'), state: 'proposed', builtIn: false, proposedBy: 'Amina Otieno', proposedAt: '2026-12-19T10:00:00Z', mine: true },
  { figure: def('fig-other', 'Parcels by town another asked for'), state: 'proposed', builtIn: false, proposedBy: 'Baraka Mwangi', proposedAt: '2026-12-19T10:00:00Z', mine: false },
];
const answer = (): FigureAnswer => ({
  figure: { ...def('deliveries-by-country', 'Deliveries by country'), builtIn: true },
  period: { kind: 'month', from: '2026-12-01', to: '2026-12-31' },
  countries: ['KE', 'NL'],
  how: { measure: 'count', filters: {}, split: ['country'], minCell: 10, moneyBy: null },
  cells: [
    { key: ['KE'], deliveries: 42, value: 42 },
    { key: ['NL'], small: true },
    // 2026-12-21 — held beside the small one, so the total less the rest never gives it.
    { key: ['UG'], held: true },
  ],
  total: [{ key: ['*'], deliveries: 57, value: 57 }],
  daysKept: 0,
});

describe('figures, under Money and figures', () => {
  let host: HTMLElement;
  let calls: Array<[string, ...unknown[]]>;
  let actions: TowerActions;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    calls = [];
    const answers: Record<string, unknown> = {
      figures: async () => ({ data: { items: views(), wishes: [], unknownTowns: [{ country: 'KE', town: 'Kisumu Townn', places: 2 }] } satisfies FigureList }),
      figureAnswer: async (id: string, q: unknown) => {
        calls.push(['figureAnswer', id, q]);
        return { data: answer() };
      },
      approveFigure: async (id: string, body: unknown) => {
        calls.push(['approveFigure', id, body]);
        return { data: {} };
      },
      proposeFigure: async (body: unknown) => {
        calls.push(['proposeFigure', body]);
        return { data: {} };
      },
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const state = { who: { name: 'Amina Otieno' } } as unknown as TowerState;
  const rowOf = (id: string) => host.querySelector(`[data-figure="${id}"]`)!;
  const typeInto = async (el: HTMLInputElement, value: string) => {
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  /** A ConsolePick in the scope: open it by its label, then take the option by its words (the choice sheet lives on the body). */
  const pick = async (scope: ParentNode, label: string, option: string) => {
    const field = withText(scope, '.cfield__label', label)!.closest('.cfield')!;
    await tap(field.querySelector('.cselect__btn') as HTMLButtonElement);
    const opts = [...document.body.querySelectorAll('button.crow')].filter((b) => b.querySelector('.crow__name')?.textContent === option);
    await tap(opts[opts.length - 1] as HTMLButtonElement);
  };

  it('a figure opened: its table, "fewer than 10" for a small group, the bar beside a number, and how it is counted', async () => {
    await act(async () => render(<FiguresScreen state={state} actions={actions} />, host));
    await settle();
    expect(host.querySelectorAll('[data-figure]')).toHaveLength(3);
    // 2026-12-20 — the towns the map does not know, each with how many places gave it, to merge in the tick list.
    const town = host.querySelector('[data-unknown-towns] [data-town="Kisumu Townn"]')!;
    expect(town.textContent).toContain('KE');
    expect(town.textContent).toContain(t('tower.figures.unknownTownPlaces', { n: 2 }));
    await tap(withText(rowOf('deliveries-by-country'), 'button', 'Deliveries by country'));
    await settle();
    expect(calls[0]).toEqual(['figureAnswer', 'deliveries-by-country', { period: 'month' }]);
    const card = host.querySelector('[data-figure-card="deliveries-by-country"]')!;
    const small = card.querySelector('[data-cell="NL"]')!;
    expect(small.textContent).toContain(t('tower.figures.small', { n: 10 }));
    expect(small.querySelector('.twr-share')).toBeNull();
    const held = card.querySelector('[data-cell="UG"]')!;
    expect(held.textContent).toContain(t('tower.figures.held'));
    expect(held.querySelector('.twr-share')).toBeNull();
    const ke = card.querySelector('[data-cell="KE"]')!;
    expect(ke.textContent).toContain('42');
    expect(ke.querySelector('.twr-share__fill')).not.toBeNull();
    const how = [...card.querySelectorAll('[data-how] li')].map((li) => li.textContent);
    expect(how).toContain(t('tower.figures.how.small', { n: 10 }));
    expect(how).toContain(t('tower.figures.how.countries', { countries: 'KE, NL' }));
    await tap(withText(card, 'button', t('tower.figures.before')));
    await settle();
    expect(calls[1]).toEqual(['figureAnswer', 'deliveries-by-country', { period: 'month', at: '2026-11-01' }]);
  });

  it('says under the table what share has no known vehicle, and which moneys are left out of the converted total', async () => {
    await act(async () => render(<FiguresScreen state={state} actions={actions} />, host));
    await settle();
    await tap(withText(rowOf('deliveries-by-country'), 'button', 'Deliveries by country'));
    await settle();
    const card = host.querySelector('[data-figure-card="deliveries-by-country"]')!;
    // The answer above carries neither: nothing is said.
    expect(card.querySelector('[data-no-rate]')).toBeNull();
    expect(card.querySelector('[data-vehicle-unknown]')).toBeNull();
    await act(async () => render(null, host));
    const withBoth = { ...answer(), noRate: ['ETB', 'KES'], vehicleUnknown: 0.25 };
    const client = { api: new Proxy({}, { get: (_o, k) => (k === 'figures' ? async () => ({ data: { items: views(), wishes: [] } }) : k === 'figureAnswer' ? async () => ({ data: withBoth }) : () => new Promise(() => undefined)) }) };
    const both = { client: () => client, refresh: vi.fn(), open: vi.fn() } as unknown as TowerActions;
    await act(async () => render(<FiguresScreen state={state} actions={both} />, host));
    await settle();
    await tap(withText(rowOf('deliveries-by-country'), 'button', 'Deliveries by country'));
    await settle();
    const again = host.querySelector('[data-figure-card="deliveries-by-country"]')!;
    expect(again.querySelector('[data-no-rate]')!.textContent).toBe(t('tower.figures.noRate', { currencies: 'ETB, KES' }));
    expect(again.querySelector('[data-vehicle-unknown]')!.textContent).toContain('25');
  });

  it('an average in hours, and on time as a share, each said as what it is (2026-12-27)', async () => {
    expect(cellWord({ key: [], deliveries: 40, value: 1.5 }, 'tripHours', t)).toBe('1.5 hours');
    expect(cellWord({ key: [], deliveries: 40, value: 1 }, 'shelfHours', t)).toBe('1 hour');
    expect(cellWord({ key: [], deliveries: 40, share: 0.925 }, 'onTime', t)).toBe('92.5%');
  });

  it('what is a share already takes no share: the tick is not there, and one ticked before is not sent (2026-12-27)', async () => {
    const typed = { ...EMPTY_FIGURE_DRAFT, name: 'On time by town', measure: 'onTime' as const, shareOn: true };
    expect(draftBlocker(typed)).toBeNull();
    expect(draftBody(typed)).not.toHaveProperty('share');
    await act(async () => render(<FiguresScreen state={state} actions={actions} />, host));
    await settle();
    await tap(withText(host, 'button', t('tower.figures.propose')));
    const sheet = () => withText(document.body, 'button', t('tower.figures.proposeDo'))!.parentElement!;
    expect(sheet().textContent).toContain(t('tower.figures.f.shareOn'));
    await pick(sheet(), t('tower.figures.f.measure'), t('tower.figures.m.onTime'));
    expect(sheet().textContent).not.toContain(t('tower.figures.f.shareOn'));
    expect(sheet().textContent).toContain(t('tower.figures.f.rateHint'));
  });

  it('what the reader asked for cannot be approved by them; another’s is approved with their name', async () => {
    await act(async () => render(<FiguresScreen state={state} actions={actions} />, host));
    await settle();
    const mineApprove = withText(rowOf('fig-mine'), 'button', t('tower.figures.approve')) as HTMLButtonElement;
    expect(mineApprove.disabled).toBe(true);
    expect(rowOf('fig-mine').textContent).toContain(t('tower.figures.mine'));
    expect(withText(rowOf('deliveries-by-country'), 'button', t('tower.figures.withdraw'))).toBeUndefined();
    const other = withText(rowOf('fig-other'), 'button', t('tower.figures.approve')) as HTMLButtonElement;
    expect(other.disabled).toBe(false);
    await tap(other);
    await settle();
    expect(calls).toContainEqual(['approveFigure', 'fig-other', { by: 'Amina Otieno' }]);
  });

  it('a proposal: held until it has a name and a measure, then sent as filled in', async () => {
    await act(async () => render(<FiguresScreen state={state} actions={actions} />, host));
    await settle();
    await tap(withText(host, 'button', t('tower.figures.propose')));
    const sheet = () => withText(document.body, 'button', t('tower.figures.proposeDo'))!.parentElement!;
    const send = () => withText(document.body, 'button', t('tower.figures.proposeDo')) as HTMLButtonElement;
    expect(send().disabled).toBe(true);
    expect(sheet().textContent).toContain(t('tower.figures.block.name'));
    await typeInto(withText(sheet(), '.cfield__label', t('tower.figures.f.name'))!.closest('label')!.querySelector('input') as HTMLInputElement, '  Kilograms by town ');
    expect(send().disabled).toBe(true);
    await pick(sheet(), t('tower.figures.f.measure'), t('tower.figures.m.kg'));
    await pick(sheet(), t('tower.figures.f.split', { n: 1 }), t('tower.figures.d.city'));
    expect(send().disabled).toBe(false);
    await tap(send());
    await settle();
    expect(calls).toContainEqual(['proposeFigure', { name: 'Kilograms by town', measure: 'kg', filters: {}, split: ['city'], period: 'month', by: 'Amina Otieno' }]);
  });
});
