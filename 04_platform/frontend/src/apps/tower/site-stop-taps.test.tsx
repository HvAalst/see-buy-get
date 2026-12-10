// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readerLocale, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HubsStoppedFold, SiteStopLine, SiteStopStaff } from './screens/SiteStopStaff';
import { SiteNameStaff } from './screens/SiteNameStaff';
import type { SiteStaffStep, SiteStop } from './network';
import type { TowerActions } from './useTowerApp';

/*
 * 2026-12-09 — A SHOP OR A HUB STOPPED BY ONE OF US, TAPPED THROUGH (the owner's S3: "build as recommended", the same stop as a
 * fleet's). Stopped only with why, trimmed; a refusal said on the row with the words kept; a stopped place says when, by whom and
 * why, and is let work again only with why and with the stop it lifts; words written to stop are never sent as why it may work
 * again; staff without vetting read the stop and act on nothing; History is read for that place when opened, a failed read said.
 */
const AT = '2026-12-09T08:00:00.000Z';
const shownAt = (iso: string) => new Date(iso).toLocaleString(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' });

describe('a shop or a hub stopped by one of us, on its row', () => {
  let host: HTMLElement;
  let stop: ReturnType<typeof vi.fn>;
  let again: ReturnType<typeof vi.fn>;
  let history: ReturnType<typeof vi.fn>;
  let done: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
    stop = vi.fn(async () => null);
    again = vi.fn(async () => null);
    history = vi.fn(async (): Promise<SiteStaffStep[]> => []);
    done = vi.fn();
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.unstubAllGlobals();
  });
  const show = async (kind: 'shop' | 'hub', stopped?: SiteStop, may = true) => {
    const actions = { client: () => null, stopSite: stop, letSiteWorkAgain: again, siteStaffHistory: history } as unknown as TowerActions;
    await act(async () => render(<SiteStopStaff kind={kind} id={kind === 'shop' ? 'did:glos:njeri' : 'mdp_ruiru'} name={kind === 'shop' ? 'Duka la Njeri' : 'Ruiru hub'} stopped={stopped} may={may} actions={actions} onDone={done} />, host));
  };
  const text = () => host.textContent ?? '';
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const fieldOf = (key: Parameters<typeof t>[0]) => withText(host, '.cfield__label', t(key))?.closest('label')?.querySelector('textarea') as HTMLTextAreaElement | null | undefined;
  const typeInto = async (el: HTMLTextAreaElement | null | undefined, value: string) => {
    if (!el) throw new Error('no field to type into');
    await act(async () => {
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));

  it('stops a shop only with why — trimmed — says what it does first; a refusal is said on the row, the words kept; done, it says so and reads the list again', async () => {
    await show('shop');
    expect(button('tower.fleets.stop.againAsk')).toBeUndefined();
    await tap(button('tower.siteStop.shop.ask'));
    expect(text()).toContain(t('tower.siteStop.shop.note'));
    expect(button('tower.siteStop.shop.do')?.disabled).toBe(true);
    await typeInto(fieldOf('tower.siteStop.shop.why'), '   ');
    expect(button('tower.siteStop.shop.do')?.disabled).toBe(true);
    const said = 'Duka la Njeri is stopped already';
    stop.mockResolvedValueOnce({ code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: said, retryable: false });
    await typeInto(fieldOf('tower.siteStop.shop.why'), ' Codes were not checked. ');
    await tap(button('tower.siteStop.shop.do'));
    expect(stop).toHaveBeenCalledWith('shop', 'did:glos:njeri', 'Codes were not checked.');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe(said);
    expect(fieldOf('tower.siteStop.shop.why')?.value).toBe(' Codes were not checked. ');
    expect(done).not.toHaveBeenCalled();
    await tap(button('tower.siteStop.shop.do'));
    expect(stop).toHaveBeenCalledTimes(2);
    expect(again).not.toHaveBeenCalled();
    expect(fieldOf('tower.siteStop.shop.why')).toBeFalsy();
    expect(text()).toContain(t('tower.siteStop.done', { name: 'Duka la Njeri' }));
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('a hub says its own words: what a stop does to its bags, and that it is not the hub being down', async () => {
    await show('hub');
    await tap(button('tower.siteStop.hub.ask'));
    expect(text()).toContain(t('tower.siteStop.hub.note'));
    await typeInto(fieldOf('tower.siteStop.hub.why'), 'The floor flooded.');
    await tap(button('tower.siteStop.hub.do'));
    expect(stop).toHaveBeenCalledWith('hub', 'mdp_ruiru', 'The floor flooded.');
    expect(text()).toContain(t('tower.siteStop.hubDone', { name: 'Ruiru hub' }));
  });

  it('a stopped place: said in words with a tag, when, by whom and why — or with no name kept — and let work again only with why and the stop it lifts', async () => {
    await show('shop', { reason: 'Codes were not checked', at: AT, by: 'Juma Mwangi' });
    expect(text()).toContain(t('tower.siteStop.tag'));
    expect(text()).toContain(t('tower.fleets.stop.stoppedBy', { when: shownAt(AT), name: 'Juma Mwangi', reason: 'Codes were not checked' }));
    expect(button('tower.siteStop.shop.ask')).toBeUndefined();
    await tap(button('tower.fleets.stop.againAsk'));
    expect(text()).toContain(t('tower.siteStop.againNote'));
    await typeInto(fieldOf('tower.fleets.stop.againWhy'), ' Spoken to. ');
    await tap(button('tower.fleets.stop.againDo'));
    expect(again).toHaveBeenCalledWith('shop', 'did:glos:njeri', 'Spoken to.', AT);
    expect(stop).not.toHaveBeenCalled();
    expect(text()).toContain(t('tower.siteStop.againDone', { name: 'Duka la Njeri' }));
    await show('shop', { reason: 'Codes were not checked', at: AT });
    expect(text()).toContain(t('tower.fleets.stop.stoppedNoName', { when: shownAt(AT), reason: 'Codes were not checked' }));
    expect(text()).not.toContain('Juma Mwangi');
  });

  it('stopped by somebody else meanwhile: words written to stop are never sent as why it may work again', async () => {
    await show('hub');
    await tap(button('tower.siteStop.hub.ask'));
    await typeInto(fieldOf('tower.siteStop.hub.why'), 'The floor flooded');
    await show('hub', { reason: 'Somebody else’s words', at: AT, by: 'Juma Mwangi' });
    expect(button('tower.siteStop.hub.do')).toBeUndefined();
    await tap(button('tower.fleets.stop.againAsk'));
    expect(fieldOf('tower.fleets.stop.againWhy')?.value).toBe('');
  });

  it('staff without vetting read the stop and act on nothing; a place not stopped shows them nothing', async () => {
    await show('shop', { reason: 'Codes were not checked', at: AT, by: 'Juma Mwangi' }, false);
    expect(text()).toContain(t('tower.siteStop.tag'));
    expect(button('tower.fleets.stop.againAsk')).toBeUndefined();
    expect(button('tower.fleets.history')).toBeUndefined();
    await show('shop', undefined, false);
    expect(text()).toBe('');
  });

  it('History is read for that place when opened — by whom and why, newest first — and a failed read is said, never "none"', async () => {
    history.mockResolvedValueOnce([
      { act: 'workAgain', at: AT, by: 'Baraka', reason: 'Spoken to' },
      { act: 'stopped', at: '2026-12-08T08:00:00.000Z', by: 'Amina', reason: 'Codes were not checked' },
    ]);
    await show('hub');
    await tap(button('tower.fleets.history'));
    await settle();
    expect(history).toHaveBeenCalledWith('hub', 'mdp_ruiru');
    expect(text()).toContain(t('tower.siteStop.historyNote'));
    expect(text()).toContain(t('tower.badgePhotos.historyBy', { by: 'Baraka' }));
    expect(text()).toContain(t('tower.badgePhotos.historyWhy', { reason: 'Codes were not checked' }));
    expect(text().indexOf('Baraka')).toBeLessThan(text().indexOf('Amina'));
    await tap(button('tower.fleets.history'));
    // 2026-12-09 — a name refused (moderation): which name, and the name it has again, by whom and why.
    history.mockResolvedValueOnce([{ act: 'nameRefused', at: AT, by: 'Amina', reason: 'Offensive.', name: 'Rude Hub', previous: 'Ruiru hub' }]);
    await tap(button('tower.fleets.history'));
    await settle();
    expect(text()).toContain(t('tower.siteName.historyStep', { name: 'Rude Hub', previous: 'Ruiru hub' }));
    expect(text()).toContain(t('tower.badgePhotos.historyWhy', { reason: 'Offensive.' }));
    await tap(button('tower.fleets.history'));
    history.mockResolvedValueOnce({ code: 'FORBIDDEN', status: 403, title: 'FORBIDDEN', detail: 'Not yours to read', retryable: false });
    await tap(button('tower.fleets.history'));
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Not yours to read');
    expect(text()).not.toContain(t('tower.siteStop.historyNone'));
  });

  // 2026-12-09 — w2-hub 2: the moment a hub's stop first held a bag more than a day, a dated line of its History with the count then.
  it('a hub’s History says when its stop first held a bag more than a day, with how many waited then — no name, no why', async () => {
    history.mockResolvedValueOnce([
      { act: 'workAgain', at: '2026-12-11T08:00:00.000Z', by: 'Baraka', reason: 'Roof fixed' },
      { act: 'heldLong', at: '2026-12-10T09:30:00.000Z', bagsWaiting: 4 },
      { act: 'stopped', at: AT, by: 'Amina', reason: 'The floor flooded' },
    ]);
    await show('hub');
    await tap(button('tower.fleets.history'));
    await settle();
    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(3);
    expect(rows[1].textContent).toContain(t('tower.siteStop.historyStep.heldLong', { n: 4 }));
    expect(rows[1].textContent).toContain(shownAt('2026-12-10T09:30:00.000Z'));
    // No "by" and no "why" under it: the network wrote it.
    expect(rows[1].querySelectorAll('td:last-child .ctbl__sub')).toHaveLength(0);
  });

  // 2026-12-10 (w6-hub round 3) — an approved place's changed address, and one of us looking at it, in its History.
  it('History says an address changed, from what to what — the place’s own word, no name — and who looked at it', async () => {
    history.mockResolvedValueOnce([
      { act: 'addressSeen', at: '2026-12-10T12:00:00.000Z', by: 'Amina', address: 'Kenyatta Avenue 22, Nakuru' },
      { act: 'addressChanged', at: '2026-12-10T09:00:00.000Z', address: 'Kenyatta Avenue 22, Nakuru', previous: 'Moi Avenue, Nairobi' },
      { act: 'addressChanged', at: AT, address: 'Moi Avenue, Nairobi' },
    ]);
    await show('shop');
    await tap(button('tower.fleets.history'));
    await settle();
    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(3);
    expect(rows[0].textContent).toContain(t('tower.addressChanges.historyStep.seen', { address: 'Kenyatta Avenue 22, Nakuru' }));
    expect(rows[0].textContent).toContain(t('tower.badgePhotos.historyBy', { by: 'Amina' }));
    expect(rows[1].textContent).toContain(t('tower.addressChanges.historyStep.changed', { address: 'Kenyatta Avenue 22, Nakuru', previous: 'Moi Avenue, Nairobi' }));
    expect(rows[2].textContent).toContain(t('tower.addressChanges.historyStep.changedFirst', { address: 'Moi Avenue, Nairobi' }));
    // The place changed it: nobody of ours is named on that line.
    expect(rows[1].querySelectorAll('td:last-child .ctbl__sub')).toHaveLength(0);
  });

  // 2026-12-10 (w6-hub round 4) — one of us asked it to drop its own pin after the change: who, and at which address.
  it('History says one of us asked it for its own pin, at the address it gave then, and who', async () => {
    history.mockResolvedValueOnce([{ act: 'pinAsked', at: '2026-12-10T11:00:00.000Z', by: 'Amina', address: 'Kenyatta Avenue 22, Nakuru' }]);
    await show('hub');
    await tap(button('tower.fleets.history'));
    await settle();
    const rows = [...host.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain(t('tower.addressChanges.historyStep.pinAsked', { address: 'Kenyatta Avenue 22, Nakuru' }));
    expect(rows[0].textContent).toContain(t('tower.badgePhotos.historyBy', { by: 'Amina' }));
    // Never read as a stop or a lift.
    expect(rows[0].textContent).not.toContain(t('tower.fleets.historyStep.workAgain'));
  });

  // 2026-12-09 — w-stop 1: how many bags wait because of a hub's stop, a count only, on its card and at the head of its History.
  it('a stopped hub says how many bags wait because of the stop — none said as none — on its card and in its History; a shop never', async () => {
    await show('hub', { reason: 'The floor flooded', at: AT, by: 'Juma Mwangi', bagsWaiting: 3 });
    expect(text()).toContain(t('tower.siteStop.bagsWaiting', { n: 3 }));
    await tap(button('tower.fleets.history'));
    await settle();
    expect(text().split(t('tower.siteStop.bagsWaiting', { n: 3 })).length - 1).toBe(2);
    await show('hub', { reason: 'The floor flooded', at: '2026-12-09T09:00:00.000Z', bagsWaiting: 0 }, false);
    expect(text()).toContain(t('tower.siteStop.noBagsWaiting'));
    expect(text()).not.toContain(t('tower.siteStop.bagsWaiting', { n: 3 }));
    await show('shop', { reason: 'Codes were not checked', at: AT, bagsWaiting: 2 } as SiteStop, false);
    expect(text()).not.toContain(t('tower.siteStop.bagsWaiting', { n: 2 }));
    expect(text()).not.toContain(t('tower.siteStop.noBagsWaiting'));
  });
});

/*
 * 2026-12-09 — w-stop 2: THE STOP SAID THE SAME WHEREVER STAFF OPEN THE PLACE — the vetting queue, the shop's licence — from the
 * one source. Read with the real line, as the network screen shows it.
 */
describe('the stop line, wherever a place is opened by staff', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });

  it('says the tag, when, who (where kept) and why; a hub its bags; and the queue and the licence use this very line', async () => {
    await act(async () => render(<SiteStopLine kind="hub" stopped={{ reason: 'The floor flooded', at: AT, by: 'Juma Mwangi', bagsWaiting: 1 }} />, host));
    const said = host.textContent ?? '';
    expect(said).toContain(t('tower.siteStop.tag'));
    expect(said).toContain(t('tower.fleets.stop.stoppedBy', { when: shownAt(AT), name: 'Juma Mwangi', reason: 'The floor flooded' }));
    expect(said).toContain(t('tower.siteStop.bagsWaiting', { n: 1 }));
    // The same source on every staff view: the vetting queue's rows and the shop's licence draw this line, not their own.
    const read = (f: string) => readFileSync(join(__dirname, 'screens', f), 'utf8');
    expect(read('QueuesScreen.tsx')).toMatch(/<SiteStopLine kind="shop" stopped=\{row\.stoppedByStaff\} \/>/);
    expect(read('QueuesScreen.tsx')).toMatch(/<SiteStopLine kind="hub" stopped=\{row\.stoppedByStaff\} \/>/);
    expect(read('ShopLicences.tsx')).toMatch(/<SiteStopLine kind="shop" stopped=\{row\.stoppedByStaff\} \/>/);
    expect(read('ShopLicences.tsx')).toMatch(/row\.stoppedByStaff \? <span class=\{ctag\('warn'\)\}>\{t\('tower\.siteStop\.tag'\)\}<\/span>/);
  });
});

/*
 * 2026-12-09 — w-stop 1: THE HUBS STAFF STOPPED, for staff who vet places: each with its stop and its bags, since when a bag has
 * waited more than a day, and "Show its card" — which opens the hub's card, as the notice does.
 */
describe('the hubs staff stopped', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const LONG = '2026-12-10T08:00:00.000Z';
  const fold = async (answer: unknown, onShow = vi.fn()) => {
    const hubStops = vi.fn(async () => answer);
    const actions = { client: () => ({ api: { hubStops } }) } as unknown as TowerActions;
    await act(async () => render(<HubsStoppedFold actions={actions} readAt={1} onShow={onShow} />, host));
    await settle();
    return { hubStops, onShow };
  };
  const text = () => host.textContent ?? '';
  // The fold's own headline: its title, and the count under it.
  const openFold = async () => {
    const head = host.querySelector('button.cfold');
    expect(head?.textContent).toContain(t('tower.siteStop.stops.title'));
    await tap(head);
  };

  it('counts them on its closed row; opened, each says its stop, its bags and since when one waited a day; "Show its card" opens that hub', async () => {
    const { hubStops, onShow } = await fold({
      data: {
        items: [
          { mdpId: 'mdp_ruiru', name: 'Ruiru hub', country: 'KE', stoppedByStaff: { reason: 'The floor flooded', at: AT, by: 'Juma Mwangi', bagsWaiting: 2 }, heldLongSince: LONG },
          { mdpId: 'mdp_thika', name: 'Thika hub', country: 'KE', stoppedByStaff: { reason: 'Seals were broken', at: AT, bagsWaiting: 0 } },
        ],
      },
      error: null,
    });
    expect(hubStops).toHaveBeenCalledTimes(1);
    expect(text()).toContain(t('tower.siteStop.stops.count', { n: 2 }));
    await openFold();
    expect(text()).toContain(t('tower.siteStop.bagsWaiting', { n: 2 }));
    expect(text()).toContain(t('tower.siteStop.noBagsWaiting'));
    expect(text()).toContain(t('tower.siteStop.stops.heldLong', { when: shownAt(LONG) }));
    expect(text().split(t('tower.siteStop.stops.heldLong', { when: shownAt(LONG) })).length - 1).toBe(1);
    const shows = [...host.querySelectorAll('button')].filter((b) => b.textContent === t('tower.siteStop.stops.show'));
    expect(shows).toHaveLength(2);
    await tap(shows[1]);
    expect(onShow).toHaveBeenCalledWith('mdp_thika');
  });

  it('none stopped is said as none; a failed read is said, never "none", and read again on Retry', async () => {
    await fold({ data: { items: [] }, error: null });
    expect(text()).toContain(t('tower.siteStop.stops.count', { n: 0 }));
    await act(async () => render(null, host));
    const { hubStops } = await fold({ data: undefined, error: { code: 'FORBIDDEN', status: 403, title: 'FORBIDDEN', detail: 'no', retryable: false } });
    await openFold();
    expect(text()).toContain(t('common.listFailed'));
    expect(text()).not.toContain(t('tower.siteStop.stops.count', { n: 0 }));
    await tap(withText(host, 'button', t('common.retry')));
    await settle();
    expect(hubStops).toHaveBeenCalledTimes(2);
  });
});

/*
 * 2026-12-09 — STAFF REFUSE A SHOP’S OR A HUB’S NAME, TAPPED THROUGH (moderation; the coordinator, settled by common practice).
 * Only with why, trimmed; what it does said first; a refusal said on the row, the words kept; done, the name refused and the name
 * it is shown as again; staff without vetting see no control; its staff history says the name refused.
 */
describe('a shop’s or a hub’s name refused by one of us', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const button = (key: Parameters<typeof t>[0]) => withText(host, 'button', t(key)) as HTMLButtonElement | undefined;
  const why = () => withText(host, '.cfield__label', t('tower.siteName.why'))?.closest('label')?.querySelector('textarea') as HTMLTextAreaElement | null | undefined;
  const typeWhy = async (value: string) =>
    act(async () => {
      const el = why()!;
      el.value = value;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });

  it('refuses a hub’s name only with why — trimmed — says what it does first; a refusal is kept on the row; done, it says the name it has again', async () => {
    const refuse = vi.fn(async (): Promise<unknown> => ({ refused: 'Post Office Ruiru', shownAs: 'Ruiru hub' }));
    refuse.mockResolvedValueOnce({ error: { code: 'INVALID_STATE', status: 400, title: 'INVALID_STATE', detail: 'There is no earlier name to go back to', retryable: false } });
    const done = vi.fn();
    const actions = { refuseSiteName: refuse } as unknown as TowerActions;
    await act(async () => render(<SiteNameStaff kind="hub" id="mdp_ruiru" may actions={actions} onDone={done} />, host));
    await tap(button('tower.siteName.ask'));
    expect(host.textContent).toContain(t('tower.siteName.hubNote'));
    expect(button('tower.siteName.do')?.disabled).toBe(true);
    await typeWhy('   ');
    expect(button('tower.siteName.do')?.disabled).toBe(true);
    await typeWhy(' Says it is a government post office. ');
    await tap(button('tower.siteName.do'));
    expect(refuse).toHaveBeenCalledWith('hub', 'mdp_ruiru', 'Says it is a government post office.');
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('There is no earlier name to go back to');
    expect(why()?.value).toBe(' Says it is a government post office. ');
    expect(done).not.toHaveBeenCalled();
    await tap(button('tower.siteName.do'));
    expect(host.textContent).toContain(t('tower.siteName.done', { name: 'Post Office Ruiru', previous: 'Ruiru hub' }));
    expect(why()).toBeFalsy();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('a shop’s says the shop’s note, and the last name refused with why; staff without vetting see nothing', async () => {
    const actions = { refuseSiteName: vi.fn() } as unknown as TowerActions;
    const refused = { name: 'Rude Word Shop', reason: 'Offensive.', at: AT };
    await act(async () => render(<SiteNameStaff kind="shop" id="did:glos:njeri" refused={refused} may actions={actions} onDone={() => undefined} />, host));
    expect(host.textContent).toContain(t('tower.siteName.refusedLine', { name: 'Rude Word Shop', day: new Date(AT).toLocaleDateString(readerLocale(), { dateStyle: 'medium' }), reason: 'Offensive.' }));
    await tap(button('tower.siteName.ask'));
    expect(host.textContent).toContain(t('tower.siteName.shopNote'));
    await act(async () => render(<SiteNameStaff kind="shop" id="did:glos:njeri" refused={refused} may={false} actions={actions} onDone={() => undefined} />, host));
    expect(host.textContent).toBe('');
  });

  it('the network screen gives the control to staff who vet places, on the shop’s row and the hub’s card', () => {
    const screen = readFileSync(join(__dirname, 'screens', 'NetworkScreen.tsx'), 'utf8');
    expect(screen).toMatch(/<SiteNameStaff kind="shop" id=\{row\.did\} refused=\{row\.nameRefused\} may=\{stops\}/);
    expect(screen).toMatch(/<SiteNameStaff kind="hub" id=\{hub\.mdpId\} refused=\{hub\.nameRefused\} may=\{stops\}/);
    expect(screen).toMatch(/const stops = state\.who\?\.mode === 'operator' && holds\(state\.who\.roles, 'vetting'\);/);
  });
});
