// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { NetworkScreen } from './screens/NetworkScreen';
import type { AgentRow, HubRow } from './network';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-09 — THE NETWORK SCREEN, DRAWN WHOLE, FOR STAFF WITH AND WITHOUT VETTING (w-stop 3). Stopping a shop or a hub is vetting's
 * (staff-areas.table.ts): staff without it read a stop and are offered no way to make or lift one, nor the list of hubs stopped.
 * And (w-stop 1) a hub a notice asked for opens its card: the server asked for that hub by its exact id (w2-hub 3), the fold opened,
 * the card marked — never another hub whose id begins the same (mdp_ke and mdp_ke2).
 */
const AT = '2026-12-09T08:00:00.000Z';
const hubs: HubRow[] = [
  { mdpId: 'mdp_ruiru', name: 'Ruiru hub', zones: ['KE-RUI'], stoppedByStaff: { reason: 'The floor flooded', at: AT, by: 'Juma Mwangi', bagsWaiting: 2 } } as HubRow,
  { mdpId: 'mdp_thika', name: 'Thika hub', zones: ['KE-THI'] } as HubRow,
  { mdpId: 'mdp_ke', name: 'Kenya hub', zones: ['KE-NBO'] } as HubRow,
  { mdpId: 'mdp_ke2', name: 'Kenya hub two', zones: ['KE-NBO2'] } as HubRow,
];
const shops: AgentRow[] = [
  { did: 'did:glos:njeri', shopName: 'Duka la Njeri', zone: 'KE-RUI', stoppedByStaff: { reason: 'Codes were not checked', at: AT, by: 'Juma Mwangi' } } as AgentRow,
  { did: 'did:glos:amani', shopName: 'Amani Shop', zone: 'KE-THI' } as AgentRow,
];

describe('the network screen, for staff with and without vetting', () => {
  let host: HTMLElement;
  let hubsPage: ReturnType<typeof vi.fn>;
  let hubStops: ReturnType<typeof vi.fn>;
  let actions: TowerActions;
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    // As the server answers: words found anywhere in a row (so mdp_ke finds mdp_ke2), an id exactly.
    hubsPage = vi.fn(async (ask: { q?: string; mdpId?: string }) => {
      const items = hubs.filter((h) => (!ask.q || h.mdpId.includes(ask.q)) && (!ask.mdpId || h.mdpId === ask.mdpId));
      return { data: { items, total: items.length }, error: null };
    });
    hubStops = vi.fn(async () => ({ data: { items: [{ mdpId: 'mdp_ruiru', name: 'Ruiru hub', country: 'KE', stoppedByStaff: hubs[0].stoppedByStaff }] }, error: null }));
    const known: Record<string, unknown> = {
      hubsPage,
      hubStops,
      agentsPage: vi.fn(async () => ({ data: { items: shops, total: shops.length }, error: null })),
    };
    // Anything else the screen reads is never answered: what is drawn here is the screen's own.
    const api = new Proxy(known, { get: (o, k: string) => o[k] ?? (() => new Promise(() => undefined)) });
    const client = { api, client: { sbg: { request: () => new Promise(() => undefined) } } };
    actions = { client: () => client, refresh: vi.fn(async () => undefined), go: vi.fn(), stopSite: vi.fn(), letSiteWorkAgain: vi.fn(), siteStaffHistory: vi.fn(async () => []) } as unknown as TowerActions;
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const settle = (ms = 10) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
  const stateFor = (roles: string[]) =>
    ({ who: { mode: 'operator', name: 'Dawit Bekele', roles, named: true, countries: ['KE'] }, readAt: 1, agents: shops, dashboard: null, coverage: null, error: null, loading: false, catalogue: null, bagsOnRoad: null }) as unknown as TowerState;
  const draw = async (roles: string[], asked?: { hub: string; seen: () => void }) => {
    await act(async () => render(<NetworkScreen state={stateFor(roles)} actions={actions} askedHub={asked?.hub ?? null} onAskedHubSeen={asked?.seen} />, host));
    await settle();
  };
  const fold = (titleKey: Parameters<typeof t>[0]) => [...host.querySelectorAll('button.cfold')].find((b) => b.querySelector('.cons__panelt')?.textContent === t(titleKey)) as HTMLButtonElement | undefined;
  const text = () => host.textContent ?? '';
  const buttons = (key: Parameters<typeof t>[0]) => [...host.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t(key));

  it('with vetting: the hubs stopped by staff, and on each shop and hub the way to stop it, or to let a stopped one work again', async () => {
    await draw(['vetting']);
    expect(fold('tower.siteStop.stops.title')).toBeTruthy();
    expect(hubStops).toHaveBeenCalledTimes(1);
    await tap(fold('tower.network.hubsTitle'));
    await settle();
    expect(buttons('tower.siteStop.hub.ask')).toHaveLength(hubs.length - 1);
    expect(buttons('tower.fleets.stop.againAsk')).toHaveLength(1);
    expect(text()).toContain(t('tower.siteStop.bagsWaiting', { n: 2 }));
    await tap(fold('tower.network.shopsTitle'));
    await settle();
    expect(buttons('tower.siteStop.shop.ask')).toHaveLength(1);
    expect(buttons('tower.fleets.stop.againAsk')).toHaveLength(2);
  });

  it('without vetting: the stop is read — tag, why, bags — and no way to make or lift one is offered, nor the list of hubs stopped', async () => {
    await draw(['support']);
    expect(fold('tower.siteStop.stops.title')).toBeUndefined();
    expect(hubStops).not.toHaveBeenCalled();
    await tap(fold('tower.network.hubsTitle'));
    await settle();
    await tap(fold('tower.network.shopsTitle'));
    await settle();
    expect(text()).toContain(t('tower.siteStop.tag'));
    expect(text()).toContain('The floor flooded');
    expect(text()).toContain(t('tower.siteStop.bagsWaiting', { n: 2 }));
    expect(buttons('tower.siteStop.hub.ask')).toHaveLength(0);
    expect(buttons('tower.siteStop.shop.ask')).toHaveLength(0);
    expect(buttons('tower.fleets.stop.againAsk')).toHaveLength(0);
    expect(buttons('tower.fleets.history')).toHaveLength(0);
  });

  it('a hub a notice asked for: the hubs searched for it, the fold opened, its card marked and said — then the ask forgotten', async () => {
    const seen = vi.fn();
    await draw(['vetting'], { hub: 'mdp_thika', seen });
    expect(seen).toHaveBeenCalledTimes(1);
    await settle(400);
    expect(hubsPage).toHaveBeenLastCalledWith(expect.objectContaining({ q: '', mdpId: 'mdp_thika' }));
    const marked = host.querySelector('.twr-hub.is-open');
    expect(marked?.textContent).toContain('Thika hub');
    expect(marked?.getAttribute('aria-current')).toBe('true');
    expect(host.querySelectorAll('.twr-hub.is-open')).toHaveLength(1);
    // Said, with the way back to every hub beside it (w2-hub 3).
    const said = [...host.querySelectorAll('[role="status"]')].find((e) => e.textContent?.includes(t('tower.network.pinned', { name: 'Thika hub' })));
    expect(said?.textContent).toContain(t('tower.network.showAll'));
    expect([...host.querySelectorAll('.twr-hub')]).toHaveLength(1);
  });

  it('"Show its card" among the hubs stopped opens that hub’s card the same way', async () => {
    await draw(['vetting']);
    await tap(fold('tower.siteStop.stops.title'));
    await tap(buttons('tower.siteStop.stops.show')[0]);
    await settle(400);
    expect(hubsPage).toHaveBeenLastCalledWith(expect.objectContaining({ mdpId: 'mdp_ruiru' }));
    expect(host.querySelector('.twr-hub.is-open')?.textContent).toContain('Ruiru hub');
  });

  it('a notice about mdp_ke opens mdp_ke alone — never mdp_ke2, whose id begins the same — and "Show every hub" brings them all back', async () => {
    await draw(['vetting'], { hub: 'mdp_ke', seen: vi.fn() });
    await settle(400);
    const cards = [...host.querySelectorAll('.twr-hub')].map((c) => c.querySelector('.ctbl__strong')?.textContent);
    expect(cards).toEqual(['Kenya hub']);
    expect(host.querySelector('.twr-hub.is-open')?.textContent).toContain('Kenya hub');
    await tap(buttons('tower.network.showAll')[0]);
    await settle(400);
    expect(hubsPage).toHaveBeenLastCalledWith(expect.not.objectContaining({ mdpId: expect.anything() }));
    expect(host.querySelectorAll('.twr-hub')).toHaveLength(hubs.length);
    expect(buttons('tower.network.showAll')).toHaveLength(0);
  });
});
