// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { ZonesAndPricesPanel, ZonesAndPricesSteps } from './screens/ZonesAndPricesSteps';
import { stampDay } from './stamp';
import type { TowerActions, TowerState } from './useTowerApp';
import type { PriceCardTerms, PriceCardView, PriceCardsView } from './priceCards';
import type { ZoneSetup } from './zones';

/*
 * 2026-12-31 — ZONES AND PRICES, STEP BY STEP, TAPPED THROUGH (ZonesAndPricesSteps.tsx; the owner: "yes, build the zones and price card
 * steps"). A small server that keeps a card, so each act is seen in what comes back: from nothing to a card that waits, somebody else who
 * gives it back or approves it, the card that was approved and priced nothing, and what was typed never lost.
 */
const ALL = { key: 'all', name: 'Anywhere', maxZones: null, maxKm: null };
const TERMS: PriceCardTerms = {
  bands: [ALL],
  steps: [1, 5, 15, 30],
  table: { all: [0, 0, 0, 0] },
  perExtraKg: { all: 0 },
  groupCharges: {},
  zoneCharges: {},
  pairs: [],
  weight: { divisorShop: 6000, divisorDoor: 5000, stepKg: 0.5, maxKg: 30, volumeFromKg: 0 },
  surcharges: { door: 0, oversize: 0, oversizeCm: 100, fragile: 0 },
  minimum: 0,
  cashStep: 0,
};
const COSTS = [
  { band: 'all', stepKg: 1, price: 0, cost: 610, alone: 5020 },
  { band: 'all', stepKg: 5, price: 0, cost: 1450, alone: 5500 },
  { band: 'all', stepKg: 15, price: 0, cost: 3550, alone: 6700 },
  { band: 'all', stepKg: 30, price: 0, cost: 6700, alone: 8500 },
];

describe('zones and prices, step by step', () => {
  let host: HTMLElement;
  let calls: Array<[string, ...unknown[]]>;
  let view: PriceCardsView;
  let zones: ZoneSetup;
  let me: string;
  let actions: TowerActions;
  let onLeave: ReturnType<typeof vi.fn>;
  let refuse: Record<string, string>;
  const newCard = (over: Partial<PriceCardView> = {}): PriceCardView => ({ ...TERMS, version: 1, kind: 'fixed', status: 'draft', zoneMapVersion: 0, currency: 'TZS', createdAt: '2026-12-31T08:00:00Z', createdBy: 'Amina Otieno', problems: ['Anywhere has a weight with no price'], ...over });
  const PRICED = { table: { all: [765, 1815, 4440, 8375] }, problems: [] as string[] };
  const update = (over: Partial<PriceCardView>) => {
    view = { ...view, pending: [{ ...view.pending[0], ...over }] };
  };

  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    calls = [];
    refuse = {};
    me = 'Amina Otieno';
    onLeave = vi.fn();
    zones = { scheduled: [], groups: [], outside: [] } as unknown as ZoneSetup;
    view = { entityId: 'sbg-tz', currency: 'TZS', settings: { filingRequired: false, noticeDays: 30 }, zoneMaps: [], mode: 'fixed', pending: [], history: [], costs: [], startFigures: ['freightPerKm', 'mdpSortFee', 'toteLoadFee'] };
    const does = (name: string, change: (...a: never[]) => void) => async (_entity: string, ...args: unknown[]) => {
      calls.push([name, ...args]);
      if (refuse[name]) return { error: { code: 'CONFLICT', status: 409, detail: refuse[name], message: refuse[name] } };
      change(...(args as never[]));
      return { data: view };
    };
    const answers: Record<string, unknown> = {
      zones: async () => ({ data: zones }),
      zoneShapes: async () => ({ error: { code: 'NOT_FOUND' } }),
      priceCards: async () => ({ data: view }),
      staff: async () => ({ data: { items: [{ name: 'Amina Otieno', roles: ['admin'] }, { name: 'Brian Kamau', roles: ['admin'] }] } }),
      admins: async () => ({ data: { items: [] } }),
      startPriceCard: does('start', (_v: unknown, kind: 'fixed' | 'zones') => {
        view = { ...view, pending: [newCard({ kind })], costs: COSTS };
      }),
      setAmounts: does('amounts', () => {
        view = { ...view, startFigures: [] };
      }),
      savePriceCard: does('save', (terms: PriceCardTerms) => update({ ...terms, problems: terms.table.all.every((n) => n > 0) ? [] : ['Anywhere has a weight with no price'] })),
      setPriceCardSettings: does('settings', (s: object) => {
        view = { ...view, settings: { ...view.settings, ...s } };
      }),
      readyPriceCard: does('ready', () => update({ status: 'ready', readyBy: me, backBy: undefined, backWhy: undefined })),
      giveBackPriceCard: does('back', (_v: number, why: string) => update({ status: 'draft', readyBy: undefined, backBy: me, backWhy: why })),
      approvePriceCard: does('approve', () => {
        view = { ...view, inForce: { ...view.pending[0], status: 'in_force', effectiveFrom: '2026-12-31T09:00:00Z', approvedBy: me }, pending: [] };
      }),
      setPricingMode: does('mode', (mode: 'fixed' | 'factors') => {
        view = { ...view, mode, inForce: view.inForceOther, inForceOther: undefined };
      }),
    };
    const api = new Proxy({}, { get: (_o, k) => answers[k as string] ?? (() => new Promise(() => undefined)) });
    const client = { api };
    actions = { client: () => client, go: vi.fn() } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    document.body.innerHTML = '';
  });
  const settle = (ms = 20) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const open = async (who = 'Amina Otieno') => {
    me = who;
    await act(async () => render(null, host));
    const state = { who: { mode: 'operator', name: who }, catalogue: [{ code: 'TZ', name: 'Tanzania' }], entities: [{ entityId: 'sbg-tz', name: 'SeeBuyGet Tanzania', jurisdiction: 'TZ' }] } as unknown as TowerState;
    await act(async () => render(<ZonesAndPricesSteps state={state} actions={actions} entityId="sbg-tz" onLeave={onLeave} />, host));
    await settle();
  };
  const press = async (words: string) => {
    const b = [...host.querySelectorAll('button')].find((x) => x.textContent?.trim() === words) as HTMLButtonElement | undefined;
    expect(b, `the button “${words}”`).toBeTruthy();
    expect(b!.disabled, `“${words}” can be pressed`).toBe(false);
    await tap(b!);
    await settle();
  };
  const type = async (id: string, value: string) => {
    const el = host.querySelector<HTMLInputElement>(`#${id}`)!;
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const here = () => host.querySelector('.twr-steps__item--here .twr-steps__name')?.textContent;
  const text = () => host.textContent ?? '';
  const made = (name: string) => calls.filter(([n]) => n === name);

  it('from nothing to a card that waits: the figures first, then the prices, what they leave, from when, and who is asked', async () => {
    await open();
    expect(here()).toBe(t('tower.zp.zones'));
    expect(text()).toContain(t('tower.zp.zones.none', { country: 'Tanzania' }));
    await press(t('tower.zp.zones.later'));
    expect(here()).toBe(t('tower.zp.way'));
    await press(t('tower.zp.way.start', { version: 0 }));
    expect(made('start')[0]).toEqual(['start', undefined, 'fixed']);
    expect(here()).toBe(t('tower.zp.prices'));

    // The costs rest on the figures every country starts with: those are asked first, and no price is filled in from them.
    expect(text()).toContain(t('tower.zp.own'));
    expect(withText(host, 'button', t('tower.zp.prices.fillGo'))).toBeUndefined();
    await type('zp-figure-freightPerKm', '4');
    await type('zp-figure-mdpSortFee', '200');
    expect((withText(host, 'button', t('tower.zp.own.save')) as HTMLButtonElement).disabled).toBe(true);
    await type('zp-figure-toteLoadFee', '1500');
    await press(t('tower.zp.own.save'));
    expect(made('amounts')[0]).toEqual(['amounts', { freightPerKm: 4, mdpSortFee: 200, toteLoadFee: 1500 }]);

    await press(t('tower.zp.prices.fillGo'));
    expect(host.querySelector<HTMLInputElement>('#cell-all-1')!.value).toBe('765');
    await press(t('tower.zp.saveNext'));
    expect(here()).toBe(t('tower.zp.try'));
    // In a full bag each leaves something; alone in one they lose, said in words.
    expect(text()).toContain(t('tower.zp.try.fine'));
    expect(text()).toContain(t('tower.zp.try.aloneSome', { n: 3, of: 3 }));
    expect(text()).toContain(t('tower.zp.try.loses', { amount: '4,255.00' }));
    await press(t('common.next'));

    // A first card gives nobody notice of anything: one tap takes the thirty days away.
    expect(here()).toBe(t('tower.zp.start'));
    await press(t('tower.zp.start.firstGo'));
    expect(made('settings')[0]).toEqual(['settings', { noticeDays: 0 }]);
    expect(withText(host, 'button', t('tower.zp.start.firstGo'))).toBeUndefined();
    expect(text()).toContain(t('tower.zp.approve.names', { names: 'Brian Kamau' }));
    // What it changes stands above the button, in the same five questions as everywhere.
    for (const k of ['what', 'who', 'when', 'told', 'undo'] as const) expect(host.querySelector('.twr-before')?.textContent).toContain(t(`tower.steps.b.${k}`));
    await press(t('tower.zp.start.ask'));
    expect(here()).toBe(t('tower.zp.approve'));
    expect(text()).toContain(t('tower.zp.approve.mine', { version: 1 }));
    // Whoever made it ready is never offered its approval.
    expect(withText(host, 'button', t('tower.zp.approve.go', { version: 1 }))).toBeUndefined();
  });

  it('somebody else gives it back with what to change; its maker opens at the prices and reads it, every price kept', async () => {
    view = { ...view, startFigures: [], costs: COSTS, pending: [newCard({ ...PRICED, status: 'ready', readyBy: 'Amina Otieno' })] };
    await open('Brian Kamau');
    expect(here()).toBe(t('tower.zp.approve'));
    await press(t('tower.zp.back.open'));
    expect((withText(host, 'button', t('tower.zp.back.go')) as HTMLButtonElement).disabled).toBe(true);
    await act(async () => {
      const el = host.querySelector<HTMLTextAreaElement>('#zp-back-why')!;
      el.value = 'The heavy one is too dear';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await press(t('tower.zp.back.go'));
    expect(made('back')[0]).toEqual(['back', 1, 'The heavy one is too dear']);
    await open('Amina Otieno');
    expect(here()).toBe(t('tower.zp.prices'));
    expect(text()).toContain(t('tower.zp.prices.back', { who: 'Brian Kamau', version: 1, why: 'The heavy one is too dear' }));
    expect(host.querySelector<HTMLInputElement>('#cell-all-30')!.value).toBe('8375');
  });

  it('approved by somebody else it takes over the pricing by itself, and the last step says it prices', async () => {
    view = { ...view, settings: { filingRequired: false, noticeDays: 0 }, startFigures: [], costs: COSTS, pending: [newCard({ ...PRICED, status: 'ready', readyBy: 'Amina Otieno' })] };
    await open('Brian Kamau');
    expect(text()).toContain(t('tower.zp.approve.b.what', { country: 'Tanzania', version: 1 }));
    // It starts at once: nothing is said of a time until then.
    expect(host.querySelector('.twr-before')?.textContent).not.toContain(t('tower.zp.until.none'));
    await press(t('tower.zp.approve.go', { version: 1 }));
    expect(made('approve')[0]).toEqual(['approve', 1, undefined, true]);
    expect(text()).toContain(t('tower.zp.said.done', { version: 1, date: stampDay('2026-12-31T09:00:00Z') }));
  });

  it('with notice to give, what is pressed says the day, and what prices parcels until then', async () => {
    view = { ...view, startFigures: [], costs: COSTS, pending: [newCard({ ...PRICED, status: 'ready', readyBy: 'Amina Otieno' })] };
    await open('Brian Kamau');
    const said = host.querySelector('.twr-before')?.textContent;
    expect(said).toContain(t('tower.zp.over.until', { until: t('tower.zp.until.none') }));
    expect(said).not.toContain(t('tower.zp.now'));
  });

  it('a card approved before that prices nothing is said, and priced by in one tap', async () => {
    zones = { ...zones, inForce: { version: 1, zones: [], effectiveFrom: '2026-12-01T00:00:00Z' } } as unknown as ZoneSetup;
    view = { ...view, startFigures: [], inForceOther: newCard({ ...PRICED, kind: 'zones', status: 'in_force', effectiveFrom: '2026-12-01T00:00:00Z' }) };
    await open();
    expect(text()).toContain(t('tower.zp.idle', { version: 1, way: t('tower.zp.way.fixed') }));
    await press(t('tower.zp.idle.go', { version: 1 }));
    expect(made('mode')[0]).toEqual(['mode', 'factors']);
    expect(text()).toContain(t('tower.zp.idle.done', { version: 1 }));
  });

  it('a draft of the zones says in words which zone is in which price group, the map’s fill being no answer for everybody', async () => {
    zones = { scheduled: [], outside: [], groups: [{ key: 'u', name: 'Urban' }, { key: 'r', name: 'Remote' }], draft: { version: 1, status: 'draft', zones: [{ code: 'b', name: 'Mwanza', group: 'u' }, { code: 'a', name: 'Dodoma', group: 'u' }, { code: 'c', name: 'Kigoma', group: 'r' }] } } as unknown as ZoneSetup;
    await open();
    const fold = withText(host, '.cons__panelt', t('tower.zp.zones.byGroup'))!.closest('button')!;
    expect(fold.textContent).toContain('Urban (2) · Remote (1)');
    await tap(fold);
    expect(text()).toContain('Dodoma, Mwanza');
    expect(withText(host, 'button', t('tower.zp.zones.publish'))).toBeTruthy();
  });

  it('by distance needs zones: said with the way to them, and no card is started without', async () => {
    await open();
    await press(t('tower.zp.zones.later'));
    await tap(host.querySelectorAll('.twr-choice')[1]);
    expect(text()).toContain(t('tower.zp.way.zonesNone'));
    expect((withText(host, 'button', t('tower.zp.way.start', { version: 0 })) as HTMLButtonElement).disabled).toBe(true);
  });

  it('a price typed is saved before the steps are left, by their own button or by the menu; and a refusal keeps them open', async () => {
    view = { ...view, startFigures: [], costs: COSTS, pending: [newCard({ ...PRICED, backBy: 'Brian Kamau', backWhy: 'Too dear' })] };
    await open();
    await type('cell-all-30', '8000');
    refuse.save = 'Somebody else changed this card.';
    await press(t('tower.steps.leave'));
    expect(onLeave).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain('Somebody else changed this card.');
    expect(host.querySelector<HTMLInputElement>('#cell-all-30')!.value).toBe('8000');
    refuse = {};
    await press(t('tower.steps.leave'));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(view.pending[0].table.all[3]).toBe(8000);
    // By the menu: the page is simply gone.
    await open();
    await type('cell-all-30', '7900');
    await act(async () => render(null, host));
    await settle();
    expect(view.pending[0].table.all[3]).toBe(7900);
  });

  it('nobody else to approve it is said before it is sent off', async () => {
    view = { ...view, startFigures: [], costs: COSTS, pending: [newCard(PRICED)] };
    const api = actions.client()!.api as unknown as Record<string, unknown>;
    const alone = new Proxy({}, { get: (_o, k) => (k === 'staff' ? async () => ({ data: { items: [{ name: 'Amina Otieno', roles: ['admin'] }] } }) : api[k as string]) });
    (actions as unknown as { client: () => unknown }).client = ((c) => () => c)({ api: alone });
    await open();
    await press(t('common.next'));
    expect(text()).toContain(t('tower.zp.start.nobody'));
    expect(withText(host, 'button', t('tower.nav.copeople'))).toBeTruthy();
  });

  it('the line on the Zones and the Prices page says where it stands, and goes on there', async () => {
    const go = vi.fn();
    const draw = (v: PriceCardsView, who: string) => act(async () => render(<ZonesAndPricesPanel zones={zones} view={v} me={who} onGo={go} />, host));
    await draw(view, 'Amina Otieno');
    expect(text()).toContain(t('tower.zp.said.none'));
    const ready = { ...view, pending: [newCard({ ...PRICED, status: 'ready', readyBy: 'Amina Otieno' })] };
    await draw(ready, 'Amina Otieno');
    expect(text()).toContain(t('tower.zp.said.waits', { version: 1 }));
    await draw(ready, 'Brian Kamau');
    expect(text()).toContain(t('tower.zp.said.yours', { version: 1, who: 'Amina Otieno' }));
    await draw({ ...view, pending: [newCard({ ...PRICED, backBy: 'Brian Kamau', backWhy: 'Too dear' })] }, 'Amina Otieno');
    expect(text()).toContain(t('tower.zp.prices.back', { who: 'Brian Kamau', version: 1, why: 'Too dear' }));
    await tap(host.querySelector('.twr-stepspanel button')!);
    expect(go).toHaveBeenCalledTimes(1);
  });
});
