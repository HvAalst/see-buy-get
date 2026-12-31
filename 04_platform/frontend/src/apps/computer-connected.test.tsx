// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { runHook } from '../shared/hookHarness';
import { COMPUTER_APPS, type ComputerApp, type ComputerSignedIn } from '../shared/account/computers';
import { useAgentApp } from './agent/useAgentApp';
import { useBusinessApp } from './business/useBusinessApp';
import { useFleetApp } from './fleet/useFleetApp';
import { useSendApp } from './genesis/useSendApp';
import { useMdpApp } from './mdp/useMdpApp';
import { usePartnerApp } from './partner/usePartnerApp';
import { useVendorApp } from './vendor/useVendorApp';

/*
 * 2026-12-26 — A COMPUTER CONNECTED FROM THE PHONE, IN EVERY APP THAT HAS A SIGN-IN FOR ONE: what the server hands the computer puts it
 * in that app as its own sign-in does, and its key is kept only where the owner said the computer is theirs.
 */
const token = { access_token: 'tok_computer', expires_in: 3600 };
const PERSON = { personId: 'did:sbg:person:a', roles: [], hasPin: true, createdAt: '2026-01-01', displayName: 'A Person', token };
const ACCOUNT = (role: string, kind: string) => ({ role, did: `did:sbg:${kind}:x`, email: 'counter@place.example', token });
type Hook = () => { state: { phase?: string }; actions: { computerConnected: (c: ComputerSignedIn) => Promise<void> } };
const APPS: Record<ComputerApp, { use: Hook; signIn: Record<string, unknown>; key: string; openAt?: string }> = {
  business: { use: useBusinessApp as unknown as Hook, signIn: PERSON, key: 'sbg-device:612345678', openAt: 'ent_2' },
  partner: { use: usePartnerApp as unknown as Hook, signIn: PERSON, key: 'sbg-device:612345678', openAt: 'ent_2' },
  genesis: { use: (() => useSendApp()) as unknown as Hook, signIn: PERSON, key: 'sbg-device:612345678' },
  fleet: { use: (() => useFleetApp()) as unknown as Hook, signIn: { did: 'did:sbg:fleet:x', companyName: 'A Fleet', token }, key: 'sbg-device:612345678' },
  agent: { use: (() => useAgentApp()) as unknown as Hook, signIn: ACCOUNT('pudo', 'agent'), key: 'sbg-shop-device:shop:counter@place.example' },
  mdp: { use: (() => useMdpApp()) as unknown as Hook, signIn: ACCOUNT('mdp', 'mdp'), key: 'sbg-shop-device:hub:counter@place.example' },
  vendor: { use: (() => useVendorApp()) as unknown as Hook, signIn: { ...ACCOUNT('vendor', 'vendor'), vendorId: 'ven_x', hasAccount: true }, key: 'sbg-shop-device:store:counter@place.example' },
};

/** The server, as an app just signed in meets it: every call written down with the token it carried. */
let calls: Array<{ path: string; bearer: string }>;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    const req = input instanceof Request ? input : new Request(new URL(String(input), 'http://api.example'), init);
    const path = new URL(req.url).pathname;
    calls.push({ path, bearer: (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '') });
    const joined = ['ent_1', 'ent_2'].map((entityId) => ({ memberId: `m_${entityId}`, entityId, name: entityId, state: 'joined', role: 'owner' }));
    if (/\/(business|partner)\/mine$/.test(path)) return new Response(JSON.stringify({ items: joined }), { status: 200, headers: { 'content-type': 'application/json' } });
    return new Response(JSON.stringify({ code: 'NOT_FOUND', detail: '' }), { status: 404, headers: { 'content-type': 'application/json' } });
  });
});
afterEach(() => vi.unstubAllGlobals());

describe('a computer connected from the phone', () => {
  it.each(COMPUTER_APPS)('%s: it is in, with the sign-in it was handed, and keeps its key where it is the owner’s own', async (app) => {
    const { use, signIn, key, openAt } = APPS[app];
    const run = await runHook(use);
    calls.splice(0);
    await run.act((now) => now.actions.computerConnected({ signIn, device: 'dvc_computer', who: '+31612345678', ...(openAt ? { openAt } : {}) }));
    expect(localStorage.getItem(key)).toBe('dvc_computer');
    // It reads as who was handed over, never as nobody.
    expect(calls.some((c) => c.bearer === 'tok_computer')).toBe(true);
    // The same business, or partner, the phone had open: with two to choose from, and no question asked.
    if (openAt) expect(calls.some((c) => c.path.endsWith(`/${openAt}/session`))).toBe(true);
    await run.stop();
  });

  it.each(COMPUTER_APPS)('%s: for one time only, nothing of it is kept on the computer to sign in with again', async (app) => {
    const { use, signIn } = APPS[app];
    const run = await runHook(use);
    await run.act((now) => now.actions.computerConnected({ signIn }));
    expect(Object.keys(localStorage).filter((k) => /device/.test(k))).toEqual([]);
    await run.stop();
  });

  it('every one of these apps draws the code at its sign-in', () => {
    const screen: Partial<Record<ComputerApp, string>> = { genesis: 'AuthScreen' };
    for (const app of COMPUTER_APPS) {
      const source = readFileSync(`src/apps/${app}/screens/${screen[app] ?? 'SignInScreen'}.tsx`, 'utf8');
      // The Store app has two halves, and each shows it (2026-12-31).
      if (app === 'vendor') expect(readFileSync('src/apps/vendor/seller/SellerSignIn.tsx', 'utf8')).toMatch(/<ComputerSignIn [^>]*app="vendor" onConnected=\{actions\.computerConnected\}/);
      expect([app, new RegExp(`<ComputerSignIn [^>]*app="${app}" onConnected=\\{actions\\.computerConnected\\}`).test(source)]).toEqual([app, true]);
    }
  });
});
