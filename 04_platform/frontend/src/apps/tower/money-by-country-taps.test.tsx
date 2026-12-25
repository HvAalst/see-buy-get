// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { runTowerApp, standInServer } from './hookHarness';
import { MoneyScreen } from './screens/MoneyScreen';
import { LedgerScreen } from './screens/LedgerScreen';
import { NetworkScreen } from './screens/NetworkScreen';
import { CountryPick } from './CountryPick';
import { clearCreds } from './api';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-23 — THE CONSOLE'S MONEY, ALWAYS OF A COUNTRY (the owner: "the console also shows on the homepage/overview KES, that should not
 * be general but always specific per country. staff Operators of other countries need not see a currency that isn't theirs."): the
 * Overview's tile and the ledger drawn for one country, for several, and for a country none of our companies stands in.
 */
const NL = { country: 'NL', currency: 'EUR', amount: 40 };
const KE = { country: 'KE', currency: 'KES', amount: 1200 };
const line = (id: string, country: string, currency: string) => ({ id, type: 'FEE', sign: '-' as const, amount: 5, currency, country, reference: `REF-${id}`, at: '2026-12-23T09:00:00.000Z' });

describe('the console’s money, always of a country', () => {
  let host: HTMLElement;
  const actions = { client: () => null, refresh: vi.fn(), go: vi.fn(), chooseEntity: vi.fn() } as unknown as TowerActions;
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    clearCreds();
    vi.unstubAllGlobals();
  });
  const stateFor = (over: Partial<TowerState>, countries = ['*']) =>
    ({
      who: { mode: 'operator', name: 'Dawit Bekele', roles: ['support'], named: true, countries },
      picked: null, readAt: 1, agents: [], entities: [{ entityId: 'ent', kind: 'sister', name: 'Ours', jurisdiction: 'KE', currency: 'KES' }], entityId: 'ent', dashboard: null, coverage: null, error: null, loading: false, catalogue: null, bagsOnRoad: null,
      pricing: null, books: null, payouts: [], morningRun: null, funding: [], unmatched: [], held: [], finance: null,
      ...over,
    }) as unknown as TowerState;
  const tile = () => [...host.querySelectorAll('.twr-kpi')].find((k) => k.querySelector('.twr-kpi__l')?.textContent === t('tower.network.kpi.float'))!.querySelector('.twr-kpi__v')!;
  const overview = (state: TowerState) => act(async () => render(<NetworkScreen state={state} actions={actions} askedHub={null} />, host));
  const money = (state: TowerState) => act(async () => render(<MoneyScreen state={state} actions={actions} />, host));
  // 2026-12-25 — the ledger is no company's, and has a page of its own (LedgerScreen.tsx).
  const ledgerPage = (state: TowerState) => act(async () => render(<LedgerScreen state={state} actions={actions} />, host));
  const ledger = () => [...host.querySelectorAll('.cons__panel')].find((p) => p.querySelector('.cons__panelt')?.textContent === t('tower.money.ledgerTitle'))!;

  it('the Overview’s tile: one country’s figure alone, each with its name where several are in view, and words where nothing is held', async () => {
    await overview(stateFor({ picked: 'NL', dashboard: { floats: [NL] } }));
    expect(tile().textContent).toBe('40.00 EUR');
    await overview(stateFor({ dashboard: { floats: [NL] } }, ['NL']));
    expect(tile().textContent).toBe('40.00 EUR');
    await overview(stateFor({ dashboard: { floats: [NL, KE] } }));
    expect([...tile().querySelectorAll('li')].map((li) => [...li.children].map((c) => c.textContent))).toEqual([['Kenya', '1,200.00 KES'], ['Netherlands', '40.00 EUR']]);
    await overview(stateFor({ picked: 'NL', dashboard: { floats: [] } }));
    expect(tile().textContent).toBe(t('tower.money.noFloat'));
    await overview(stateFor({ picked: 'NL', dashboard: null }));
    expect(tile().textContent).toBe('—');
  });

  it('the ledger: one country’s float and fees at its top and no column of countries; each country on a line, and on each row, where several are', async () => {
    await ledgerPage(stateFor({ picked: 'NL', finance: { floats: [NL], todayFees: [{ ...NL, amount: 5 }], recentLedger: [line('a', 'NL', 'EUR')] } }));
    expect(ledger().querySelector('.cons__panelhead .ctbl__sub')?.textContent).toBe(`40.00 EUR · ${t('tower.money.todayRevenue', { amount: '5.00 EUR' })}`);
    expect(ledger().querySelector('.twr-ledgerlines')).toBeNull();
    expect([...ledger().querySelectorAll('th')].map((th) => th.textContent)).not.toContain(t('tower.presence.col.country'));

    await ledgerPage(stateFor({ finance: { floats: [KE, NL], todayFees: [{ ...KE, amount: 30 }], recentLedger: [line('a', 'NL', 'EUR'), line('b', 'KE', 'KES')] } }));
    expect([...ledger().querySelectorAll('.twr-ledgerlines li')].map((li) => li.textContent)).toEqual([`Kenya: 1,200.00 KES · ${t('tower.money.todayRevenue', { amount: '30.00 KES' })}`, 'Netherlands: 40.00 EUR']);
    expect(ledger().querySelector('.cons__panelhead .ctbl__sub')).toBeNull();
    expect([...ledger().querySelectorAll('tbody tr')].map((tr) => tr.children[2].textContent)).toEqual([`${t('tower.presence.col.country')}Netherlands`, `${t('tower.presence.col.country')}Kenya`]);

    await ledgerPage(stateFor({ finance: { floats: [], todayFees: [], recentLedger: [] } }));
    expect(ledger().querySelector('.cons__panelhead .ctbl__sub')?.textContent).toBe(t('tower.money.noFloat'));
    // One company's money page carries no ledger any more: the network's is not that company's.
    await act(async () => render(null, host));
    await money(stateFor({ finance: { floats: [NL], todayFees: [], recentLedger: [line('a', 'NL', 'EUR')] } }));
    expect(ledger()).toBeUndefined();
  });

  it('a country without a company of ours: said on the money page, and its ledger still there on the ledger’s own', async () => {
    const none = stateFor({ picked: 'BG', entities: [], entityId: null, payouts: null, funding: null, finance: { floats: [], todayFees: [], recentLedger: [] } });
    await money(none);
    expect(host.textContent).toContain(t('tower.checklist.noCompany', { country: 'Bulgaria' }));
    expect(host.querySelector('.twr-kpis')).toBeNull();
    expect(host.querySelector('input')).toBeNull();
    await act(async () => render(null, host));
    await ledgerPage(none);
    expect(ledger()).toBeTruthy();
    // Every country in view and no company open: said, with the way to the companies — never figures of no company.
    await act(async () => render(null, host));
    await money(stateFor({ entities: [], entityId: null }));
    expect(host.textContent).toContain(t('tower.co.none.title'));
    expect(host.querySelector('.twr-kpis')).toBeNull();
    const back = [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === t('tower.nav.companies'))!;
    await tap(back);
    expect(actions.go).toHaveBeenCalledWith('companies');
  });

  it('the picker stays while a country is picked, with every country it offered before, and the way back to all of them', async () => {
    const pickCountry = vi.fn();
    const draw = (state: TowerState) => act(async () => render(<CountryPick state={state} actions={{ pickCountry } as unknown as TowerActions} />, host));
    const rows = (...codes: string[]) => codes.map((jurisdiction) => ({ entityId: jurisdiction, kind: 'sister', name: jurisdiction, jurisdiction })) as unknown as TowerState['entities'];
    await draw(stateFor({ entities: rows('KE', 'NL'), presence: null }));
    // The server narrows the companies to the country picked: the picker does not go with them.
    await draw(stateFor({ picked: 'NL', entities: rows('NL'), presence: null }));
    expect(host.textContent).toContain('Netherlands');
    await tap(host.querySelector('button') as HTMLButtonElement);
    const offered = [...document.querySelectorAll('[role="dialog"] button')].filter((b) => /Every country|Kenya|Netherlands/.test(b.textContent ?? ''));
    expect(offered.map((b) => (b.textContent ?? '').match(/Every country|Kenya|Netherlands/)![0])).toEqual(['Every country', 'Kenya', 'Netherlands']);
    await tap(offered[0] as HTMLButtonElement);
    expect(pickCountry).toHaveBeenCalledWith(null);
    // One country only, and none picked: its name for who works there, nothing for who works everywhere.
    await act(async () => render(null, host));
    await draw(stateFor({ entities: rows('NL'), presence: null }));
    expect(host.textContent).toBe('');
    await draw(stateFor({ entities: rows('NL'), presence: null }, ['NL']));
    expect(host.textContent).toBe('Netherlands');
    expect(host.querySelector('button')).toBeNull();
  });

  it('picking such a country puts away the company looked at before, with all that was read of it', async () => {
    let here = [{ entityId: 'ent_ke', kind: 'sister', name: 'SeeBuyGet Kenya', jurisdiction: 'KE', currency: 'KES' }, { entityId: 'ent_ug', kind: 'sister', name: 'SeeBuyGet Uganda', jurisdiction: 'UG', currency: 'UGX' }];
    let finance: unknown = { floats: [KE], todayFees: [], recentLedger: [] };
    const server = standInServer({
      entities: () => ({ data: here }),
      pricing: { data: { name: 'SeeBuyGet Kenya', kind: 'sister', currency: 'KES' } },
      books: { data: { coverage: { held: 1, owed: 0, cover: 1, lent: 0, currency: 'KES' } } },
      payouts: { data: { items: [] } },
      funding: { data: { items: [], unmatched: [], held: [] } },
      finance: () => ({ data: finance }),
    });
    const app = await runTowerApp(server);
    await app.act((a) => a.pickCountry(null));
    expect(app.state).toMatchObject({ entityId: 'ent_ke', books: { coverage: { currency: 'KES' } }, finance: { floats: [KE] } });
    expect(app.state.companies).toHaveLength(2);
    here = [];
    finance = { floats: [NL], todayFees: [], recentLedger: [] };
    await app.act((a) => a.pickCountry('NL'));
    expect(app.state).toMatchObject({ picked: 'NL', entityId: null, books: null, pricing: null, payouts: null, funding: null, finance: { floats: [NL] } });
    expect(app.state.companies).toEqual([]);
    await app.stop();
  });
});
