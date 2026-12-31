// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { runHook, settle } from '../shared/hookHarness';
import { t } from '../shared/i18n';
import { tap } from '../shared/taps';
import { ErrorNote } from '../shared/ui/ErrorNote';
import { signInEnded } from '../lib/sbg';
import { openShop, runShopApp, standInServer as shopServer } from './agent/hookHarness';
import { createBusinessClient } from './business/api';
import { useBusinessApp } from './business/useBusinessApp';
import { onShift, runDriverApp, standInServer as driverServer } from './driver/hookHarness';
import { oneDriver, runFleetApp, standInServer as fleetServer } from './fleet/hookHarness';
import { personView, runSendApp, standInDoors, standInServer as sendServer } from './genesis/hookHarness';
import { openHub, runHubApp, standInServer as hubServer } from './mdp/hookHarness';
import { createPartnerClient } from './partner/api';
import { usePartnerApp } from './partner/usePartnerApp';
import { runTowerApp, standInServer as towerServer } from './tower/hookHarness';
import { runVendorApp, standInServer as vendorServer, storeRecord } from './vendor/hookHarness';
import { createSellerClient, rememberSeller } from './vendor/seller/api';
import { useSellerApp } from './vendor/seller/useSellerApp';

/*
 * 2026-12-31 — IN EVERY APP, "PLEASE SIGN IN AGAIN." GOES TO THE SIGN-IN WITH ONE TAP (the owner: "that box by itself should on click open
 * the sign in page … Now it's a bit of a process if you don't know where to navigate"). Each app's own hook runs signed in; the box stands
 * on its screen, as any part of the app may draw it; it is tapped, and the app is at its sign-in.
 */
type Running = { state: { phase?: string }; stop: () => Promise<unknown> | void };
const TOKEN = { access_token: 'tok', expires_in: 3600 };
let host: HTMLElement;
let app: Running | null = null;
/** What the (stand-in) server says of whoever is signed in, for the apps that are run on fetch. */
let me: Record<string, unknown>;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  me = {};
  host = document.createElement('div');
  document.body.appendChild(host);
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : new URL(String(input), 'http://api.example').href;
    const path = new URL(url).pathname;
    const signedIn = (input instanceof Request ? input.headers : new Headers(init?.headers)).get('authorization');
    const answer = signedIn && me[path];
    return new Response(JSON.stringify(answer || { code: 'NOT_FOUND', detail: '' }), { status: answer ? 200 : 404, headers: { 'content-type': 'application/json' } });
  });
});
afterEach(async () => {
  await act(async () => render(null, host));
  await app?.stop();
  app = null;
  host.remove();
  vi.unstubAllGlobals();
});

const hook = async (use: () => { state: { phase?: string } }): Promise<Running> => {
  const run = await runHook(use);
  return {
    get state() {
      return run.current.state;
    },
    stop: () => run.stop(),
  };
};

const APPS: Record<string, () => Promise<Running>> = {
  Shop: () => runShopApp(shopServer(openShop())),
  Driver: () => runDriverApp(driverServer(onShift())),
  Hub: () => runHubApp(hubServer(openHub())),
  Fleet: () => runFleetApp(fleetServer(oneDriver())),
  Store: () => runVendorApp(vendorServer({ me: { data: storeRecord() }, vendor: { data: storeRecord() } })),
  Console: () => runTowerApp(towerServer()),
  Business: async () => {
    me['/v1/sbg/business/me'] = { entityId: 'ent_1', name: 'A Business', activities: [], country: 'KE' };
    await createBusinessClient().client.seed(TOKEN);
    return hook(useBusinessApp);
  },
  Partner: async () => {
    me['/v1/sbg/partner/me'] = { entityId: 'ent_1', name: 'A Partner', country: 'ET' };
    // Whoever signed in on this computer is remembered by their number: without one it is a visitor's, and shows the page for partners.
    localStorage.setItem('glos-partner-phone', '+254712345678');
    await createPartnerClient().client.seed(TOKEN);
    return hook(usePartnerApp);
  },
  'Store, a seller in a chat': async () => {
    me['/v1/sbg/seller/me'] = { vendorId: 'ven_1', entityDid: 'did:sbg:vendor:hana', name: 'Hana', dropOffDid: null };
    me['/v1/sbg/seller/sales'] = { items: [] };
    rememberSeller('did:sbg:vendor:hana', '+254712345678', 'ven_1');
    await createSellerClient('did:sbg:vendor:hana').client.seed(TOKEN);
    return hook(() => useSellerApp() as never);
  },
};

describe('“Please sign in again.”, tapped', () => {
  it.each(Object.keys(APPS))('%s: is at its sign-in after one tap', async (name) => {
    app = await APPS[name]();
    expect(app.state.phase).toBe('ready');
    await act(async () => render(<ErrorNote error={signInEnded()} />, host));
    const door = host.querySelector('button');
    expect(door?.textContent).toBe(t('error.sign_in'));
    await tap(door);
    await settle();
    expect(app.state.phase).toBe('signin');
    // At the sign-in nobody is signed in any more: the same box is words.
    expect(host.querySelector('button')).toBeNull();
  });

  it('Send: from its first screen, which is open to everybody, to the one that asks who they are', async () => {
    const send = await runSendApp(sendServer({ me: { data: personView() } }), standInDoors(), { signedIn: true });
    app = send as never;
    expect(send.state.identity).not.toBeNull();
    expect(send.state.screen).toBe('send');
    await act(async () => render(<ErrorNote error={signInEnded()} />, host));
    await tap(host.querySelector('button'));
    await settle();
    expect(send.state.identity).toBeNull();
    expect(send.state.screen).toBe('parcels');
    expect(send.state.authError?.code).toBe('UNAUTHORIZED');
  });
});
