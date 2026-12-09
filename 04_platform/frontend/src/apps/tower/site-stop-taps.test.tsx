// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { readerLocale, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { SiteStopStaff } from './screens/SiteStopStaff';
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
    history.mockResolvedValueOnce({ code: 'FORBIDDEN', status: 403, title: 'FORBIDDEN', detail: 'Not yours to read', retryable: false });
    await tap(button('tower.fleets.history'));
    await settle();
    expect(host.querySelector('[role="alert"]')?.textContent).toBe('Not yours to read');
    expect(text()).not.toContain(t('tower.siteStop.historyNone'));
  });
});
