// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, type ComponentChild } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgClient } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { AccountScreen } from './screens/AccountScreen';
import { LoadPostScreen } from './screens/PersonLoad';
import type { SendActions, SendState } from './useSendApp';

/*
 * 2026-12-28 — ON "POST A LOAD", A NOTICE FOR WHOEVER SENDS FOR THEIR WORK (the owner: "a notice (that can be hidden) that professionals
 * should sign up as a business and put up a link there as well"). Held to here: it stands above the form, its link opens the Business app
 * with their number along, hidden it stays hidden for that person only, and Account brings it back.
 */
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));
const stand = (over: Record<string, unknown> = {}) =>
  new Proxy({ ...over } as Record<string, unknown>, { get: (o, k: string) => (k === 'then' ? undefined : (o[k] ??= vi.fn(async () => ({ data: null, error: null })))) });

describe('the notice for a business, on “Post a load”', () => {
  let host: HTMLElement;
  const draw = async (what: ComponentChild) => {
    await act(async () => render(null, host));
    await act(async () => render(what, host));
    await settle();
  };
  const client = { request: (run: (c: unknown) => unknown) => run({ GET: async () => ({ data: {} }), POST: async () => ({ data: {} }) }) } as unknown as SbgClient;
  const load = (personId = 'p1', carry?: () => Promise<{ data: { code: string }; error: null }>) =>
    draw(<LoadPostScreen state={{ authPhone: '+256700123456', dims: { kg: '3' }, identity: { personId } } as unknown as SendState} actions={{ go: vi.fn() } as unknown as SendActions} client={client} carry={carry as never} />);
  const account = () =>
    draw(
      <AccountScreen
        state={{ identity: { personId: 'p1', displayName: 'Achieng O.', hasPin: true, createdAt: '2026-12-01T08:00:00.000Z', roles: [] }, authPhone: '+256700123456', invites: null, invitesState: 'ready', inviteMap: [], media: [], mediaState: 'ready' } as never}
        actions={stand() as never}
        account={stand({ account: null, passkey: null }) as never}
      />,
    );
  const link = () => withText(host, 'a', t('send.load.business.link')) as HTMLAnchorElement | undefined;
  const shown = () => Boolean(host.textContent?.includes(t('send.load.business.title')));

  beforeEach(() => {
    localStorage.clear();
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('stands above the form, with a link to the Business app', async () => {
    await load();
    expect(shown()).toBe(true);
    expect(link()?.getAttribute('href')).toMatch(/\/business\/$/);
    expect(link()?.querySelector('svg')).toBeTruthy();
    expect(host.innerHTML.indexOf(t('send.load.business.link'))).toBeLessThan(host.innerHTML.indexOf('<textarea') === -1 ? host.innerHTML.indexOf('<input') : host.innerHTML.indexOf('<textarea'));
  });

  it('its link takes their number along, and opens without it when that is refused', async () => {
    const went: string[] = [];
    vi.spyOn(globalThis.location, 'assign').mockImplementation((to) => void went.push(String(to)));
    await load('p1', async () => ({ data: { code: 'jc_abcdefgh12' }, error: null }));
    await tap(link());
    await settle();
    await load('p1', async () => ({ data: null, error: { code: 'X' } }) as never);
    await tap(link());
    await settle();
    expect(went).toHaveLength(2);
    expect(went[0]).toMatch(/\/business\/#carry=jc_abcdefgh12$/);
    expect(went[1]).toMatch(/\/business\/$/);
  });

  it('hidden, it stays hidden for them and for nobody else; Account brings it back', async () => {
    await account();
    expect(withText(host, 'button', t('common.tips.restoreOne'))).toBeUndefined();
    await load();
    await tap(withText(host, 'button', t('common.tips.dismissBlock')));
    expect(shown()).toBe(false);
    await load();
    expect(shown()).toBe(false);
    await load('p2');
    expect(shown()).toBe(true);

    await account();
    await tap(withText(host, 'button', t('common.tips.restoreOne')));
    expect(withText(host, 'button', t('common.tips.restoreOne'))).toBeUndefined();
    await load();
    expect(shown()).toBe(true);
  });
});
