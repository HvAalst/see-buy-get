// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToString } from 'preact-render-to-string';
import { runHook, settle } from '../../shared/hookHarness';
import { t } from '../../shared/i18n';
import { resetLaunchForTests } from '../../shared/launch';
import { keepNoReads } from '../../shared/readcache';
import './english';
import { rememberPerson } from './api';
import { leaveLook, looksHere, takeLookCode } from './look';
import { OfficeSettings } from './screens/ChooseScreen';
import { ContactPanel, LookBar, LookEnded } from './screens/LookScreens';
import { usePartnerApp } from './usePartnerApp';

/*
 * 2026-12-29 — ONE OF OUR STAFF LOOKING ALONG (the owner: "signing in in the partner app via the console would allow them to see
 * everything first hand"), and THE PARTNER'S CONTACT. Held to here: the console's code opens the partner without a sign-in, is out of
 * the address before anything is asked and is sent once; a reload of the tab goes on without it; nothing of it is kept on the computer;
 * when it ends nothing of the partner stays on the screen and nobody is asked for a PIN; whoever signs in here on their own is as
 * before; and the partner reads its contact's name with the office they are reached at.
 */
const CODE = 'pl_abcdefghijklmnopqrstuvwxyz0123456789';
const partner = { entityId: 'nile', name: 'Nile Couriers', country: 'UG', currency: 'UGX', memberName: 'SeeBuyGet staff', contact: 'Ruth N.', looking: true };

let calls: Array<{ door: string; body: unknown; hash: string }> = [];
let ended = false;
const before = globalThis.fetch;
beforeEach(() => {
  calls = [];
  ended = false;
  localStorage.clear();
  sessionStorage.clear();
  history.replaceState(null, '', '/partner/');
  resetLaunchForTests();
  keepNoReads(); // as main.tsx does before anything is asked
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const asked = typeof input === 'object' && 'url' in input ? input : null;
    const url = new URL(asked ? asked.url : String(input), 'http://stand.in');
    const door = `${(asked?.method ?? init?.method ?? 'GET').toUpperCase()} ${url.pathname}`;
    calls.push({ door, body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined, hash: location.hash });
    const refused = [401, { code: 'UNAUTHORIZED', status: 401, title: 'Over', detail: 'Over.', retryable: false }] as const;
    const [status, body] = ended
      ? refused
      : door === 'POST /v1/sbg/partner/look'
        ? [201, { token: { access_token: 'look-token', expires_in: 3600 }, partner }]
        : door === 'GET /v1/sbg/partner/me'
          ? [200, partner]
          : door === 'GET /v1/sbg/partner/me/owed'
            ? [200, { partnerEntityId: 'nile', partnerName: 'Nile Couriers', currency: 'UGX', owed: 0, byPayee: [], lines: [], names: {} }]
            : [404, { code: 'NOT_FOUND', status: 404, title: 'None', detail: 'None.', retryable: false }];
    return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = before;
  vi.unstubAllGlobals();
});
const opened = async () => {
  const app = await runHook(usePartnerApp);
  await settle(20);
  return app;
};
const doors = () => calls.map((c) => c.door);

describe('opened from the console', () => {
  it('the partner opens at once: the code is out of the address before it is asked for, and nobody signs in', async () => {
    history.replaceState(null, '', `/partner/#look=${CODE}`);
    const app = await opened();
    expect(app.current.state).toMatchObject({ phase: 'ready', partner: { name: 'Nile Couriers', looking: true } });
    expect(calls[0]).toEqual({ door: 'POST /v1/sbg/partner/look', body: { code: CODE }, hash: '' });
    expect(doors().filter((d) => d.startsWith('POST'))).toEqual(['POST /v1/sbg/partner/look']);
    expect(doors().some((d) => d.includes('partner/mine'))).toBe(false);
    // Nothing of it on the computer: whoever opens this app next here finds it as it was.
    expect(Object.keys(localStorage)).toEqual([]);
    await app.stop();
  });

  it('a reload of that tab goes on without the code; the app of somebody who signs in here on their own is left alone', async () => {
    history.replaceState(null, '', `/partner/#look=${CODE}`);
    await (await opened()).stop();
    calls = [];
    const again = await opened();
    expect(again.current.state.phase).toBe('ready');
    expect(doors()).not.toContain('POST /v1/sbg/partner/look');
    await again.stop();
    // Another tab has no look of its own.
    sessionStorage.clear();
    expect(looksHere()).toBe(false);
  });

  it('a code that was used or is too old says so, and asks nobody for a PIN; the app’s own sign-in is one tap away', async () => {
    rememberPerson('person-1', '+256700000001');
    ended = true;
    history.replaceState(null, '', `/partner/#look=${CODE}`);
    const app = await opened();
    expect(app.current.state).toMatchObject({ phase: 'lookEnded', partner: null });
    await app.act((a) => a.actions.signInInstead());
    expect(app.current.state).toMatchObject({ phase: 'signin', phone: '+256700000001' });
    expect(looksHere()).toBe(false);
    await app.stop();
  });

  it('the hour is over while it is open: nothing of the partner stays on the screen', async () => {
    history.replaceState(null, '', `/partner/#look=${CODE}`);
    const app = await opened();
    ended = true;
    await app.act((a) => a.actions.refresh());
    expect(app.current.state).toMatchObject({ phase: 'lookEnded', partner: null, owed: null, permit: null });
    await app.stop();
  });

  it('"Stop looking" drops the session and closes the tab', async () => {
    const close = vi.fn();
    vi.stubGlobal('close', close);
    window.close = close;
    history.replaceState(null, '', `/partner/#look=${CODE}`);
    const app = await opened();
    expect(sessionStorage.getItem('sbg:partner:session')).not.toBeNull();
    await app.act((a) => a.actions.closeLook());
    expect(close).toHaveBeenCalled();
    expect(sessionStorage.getItem('sbg:partner:session')).toBeNull();
    expect(app.current.state.phase).toBe('lookEnded');
    await app.stop();
  });

  it('only a code of ours is taken from the address; anything else there is left where it is', () => {
    for (const hash of ['', '#apply', '#look=', '#look=abc', '#look=pl_short', `#look=${CODE}<x>`]) {
      history.replaceState(null, '', `/partner/${hash}`);
      expect(takeLookCode(), hash).toBeNull();
      expect(location.hash === hash || (hash.includes('<') && location.hash.startsWith('#look=')), hash).toBe(true);
    }
    expect(looksHere()).toBe(false);
    history.replaceState(null, '', `/partner/?x=1#look=${CODE}`);
    expect(looksHere()).toBe(true);
    expect(takeLookCode()).toBe(CODE);
    expect(location.search + location.hash).toBe('?x=1');
    leaveLook();
    expect(looksHere()).toBe(false);
  });
});

describe('what it says', () => {
  const app = readFileSync(join('src', 'apps/partner/app.tsx'), 'utf8');

  it('over the screens, with whose app this is, and that nothing can be changed', () => {
    const html = renderToString(<LookBar partner="Nile Couriers" onClose={() => undefined} />);
    expect(html).toContain('role="status"');
    expect(html).toContain('Nile Couriers');
    expect(html).toContain('Nothing can be changed here.');
    expect(app).toContain('{looking ? <LookBar partner={partner.name} onClose={actions.closeLook} /> : null}');
  });

  it('asks nothing of whoever looks along: no fingerprint, no agreement, no account of theirs, no step counted', () => {
    expect(app).toContain('{looking ? null : <PasskeyOffer');
    expect(app).toContain('{looking ? null : <AgreementGate');
    expect(app).toMatch(/useAccount\([^;]*&& !looking\)/);
    expect(readFileSync(join('src', 'apps/partner/main.tsx'), 'utf8')).toContain('if (!practice && !looksHere()) countSteps(');
  });

  it('when it has ended: where to open it again', () => {
    const html = renderToString(<LookEnded onSignIn={() => undefined} />);
    expect(html).toContain(t('partner.look.ended.title'));
    expect(html).toContain(t('partner.look.ended.signIn'));
  });
});

describe('the partner’s contact', () => {
  const office = { company: 'SeeBuyGet Uganda', phone: '+256414000000', email: 'office@example.org' };

  it('on Home: the name, what they help with, and the office one tap away', () => {
    const html = renderToString(<ContactPanel name="Ruth N." office={office} />);
    expect(html).toContain('Ruth N.');
    expect(html).toContain('Ask for Ruth N. at our office.');
    expect(html).toContain('tel:+256414000000');
    // Where the country has published no office, nothing is promised about one.
    expect(renderToString(<ContactPanel name="Ruth N." />)).not.toContain('at our office');
  });

  it('in Settings beside the office; with no contact, no name', () => {
    expect(renderToString(<OfficeSettings office={office} contact="Ruth N." />)).toContain('Ruth N.');
    expect(renderToString(<OfficeSettings office={office} />)).not.toContain(t('partner.app.contact.title'));
  });
});
