// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import type { StaffSession } from '../agent/staff';
import './english';
import { tabSignIn } from './api';
import { HUB, HUB_ID, openHub, runHubApp, settle, standInServer } from './hookHarness';
import { SwitchPerson, WhoIsWorking } from './screens/SwitchPerson';

/*
 * 2026-12-09 — SWITCHING PERSON ON THE HUB'S SHARED PHONE, TAPPED THROUGH WHOLE (weakness A2, item 3). The Hub app's own hook runs
 * (hookHarness.ts); the "Switch person" screen is drawn and typed into as a person does, against a stand-in server that knows three
 * people: Achieng and Baraka work this hub, Chebet works another. One signs in by their PIN and acts; the phone is handed over; the
 * next signs in by theirs and acts. Each act goes under the sign-in of whoever was on the phone — what the server counts it to.
 * A wrong PIN opens nothing; a person of another hub opens nothing here.
 */

const OTHER_HUB = 'did:sbg:mdp:thika';
interface Person {
  phone: string;
  pin: string;
  name: string;
  memberId: string;
  hub: string;
}
const PEOPLE: Person[] = [
  { phone: '+254700000001', pin: '13579', name: 'Achieng', memberId: 'ssm_achieng', hub: HUB },
  { phone: '+254700000002', pin: '24680', name: 'Baraka', memberId: 'ssm_baraka', hub: HUB },
  { phone: '+254700000003', pin: '11235', name: 'Chebet', memberId: 'ssm_chebet', hub: OTHER_HUB },
];

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** The doors a person's PIN goes through, as the server answers them; the hub's own calls go to the hook's stand-in. */
function signInServer() {
  const asked: string[] = [];
  const fetchFn = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url), 'https://api.test').pathname;
    const bearer = String((init?.headers as Record<string, string>)?.authorization ?? '').replace(/^Bearer /, '');
    const body = init?.body ? (JSON.parse(String(init.body)) as { phone?: string; pin?: string }) : {};
    asked.push(path);
    if (path.endsWith('/v1/sbg/identity/login')) {
      const who = PEOPLE.find((p) => p.phone === body.phone);
      if (!who || who.pin !== body.pin) return json(401, { code: 'UNAUTHORIZED', title: 'Wrong number or PIN', detail: 'That number and PIN do not match.', status: 401 });
      return json(200, { personId: `prs_${who.name}`, token: { access_token: `tok-person-${who.name}` } });
    }
    const who = PEOPLE.find((p) => bearer === `tok-person-${p.name}`);
    if (path.endsWith('/v1/sbg/shop-invitations')) {
      if (!who) return json(401, { code: 'UNAUTHORIZED' });
      return json(200, [{ memberId: who.memberId, shopDid: who.hub, shopName: who.hub === HUB ? 'Juja Hub' : 'Thika Hub', name: who.name, state: 'working', invitedAt: '2026-12-01T08:00:00Z', kind: 'hub' }]);
    }
    const session = path.match(/\/v1\/sbg\/hubs\/([^/]+)\/staff-session$/);
    if (session) {
      const did = decodeURIComponent(session[1]);
      // The server opens a hub's floor only to somebody who works there.
      if (!who || who.hub !== did) return json(403, { code: 'FORBIDDEN', detail: 'You do not work at this hub.' });
      return json(201, { shopDid: did, shopName: 'Juja Hub', name: who.name, memberId: who.memberId, role: 'clerk', token: { access_token: `tok-floor-${who.name}`, expires_in: 3600 } });
    }
    return json(404, { code: 'NOT_FOUND' });
  });
  return { fetchFn, asked };
}

let app: Awaited<ReturnType<typeof runHubApp>> | null = null;

/**
 * The hook's stand-in server, handing out a new client for each sign-in as the app's own factory does: a person switched in is a
 * new client, never the last one's (useMdpApp: `signedInAs`).
 */
function eachSignInItsClient(server: ReturnType<typeof standInServer>): ReturnType<typeof standInServer> {
  const make = () => ({ ...server.make() });
  return { ...server, make };
}
let host: HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  await app?.stop();
  app = null;
  vi.unstubAllGlobals();
});

/** A tap on a form's submit button, and what a browser then does: the form is sent (the page in the tests does not send it by itself). */
async function press(button: Element | undefined) {
  await tap(button);
  const form = (button as HTMLButtonElement | undefined)?.type === 'submit' ? (button as HTMLButtonElement).form : null;
  if (form && !(button as HTMLButtonElement).disabled) await act(async () => void form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
}

async function typeInto(id: string, value: string) {
  const input = document.getElementById(id) as HTMLInputElement;
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

/** "Switch person" drawn on the phone: its number and PIN typed, and its button tapped. What it opened, if anything. */
async function switchTo(phone: string, pin: string): Promise<StaffSession[]> {
  const opened: StaffSession[] = [];
  // Opened afresh each time, as the app opens it from the menu: the last person's screen was put down when they got in.
  await act(async () => render(null, host));
  await act(async () =>
    render(
      <SwitchPerson
        hubDid={HUB}
        onCancel={() => undefined}
        onSession={async (s) => {
          opened.push(s);
          await app!.actions.enterAsStaff(s);
        }}
      />,
      host,
    ),
  );
  await typeInto('staff-signin-phone', phone);
  await typeInto('staff-pin', pin);
  await press(withText(host, 'button', t('agent.staff.loginCta')));
  await settle();
  return opened;
}

describe('switching person on the hub’s shared phone, whole', () => {
  it('one signs in by PIN and acts; the next signs in by theirs and acts; each act under its own person’s sign-in', async () => {
    const server = signInServer();
    vi.stubGlobal('fetch', server.fetchFn);
    // Each act at the hub as the server takes it: under the sign-in the phone holds at that moment.
    const counted: Record<string, number> = {};
    const hub = standInServer(
      openHub({
        newTote: () => {
          const held = tabSignIn(HUB) ?? '';
          const who = ['Achieng', 'Baraka'].find((n) => held.includes(`tok-floor-${n}`)) ?? 'the hub';
          counted[who] = (counted[who] ?? 0) + 1;
          return { data: { toteId: `tote_${who}`, code: `BAG-${who.toUpperCase()}`, status: 'empty' } };
        },
      }),
    );
    app = await runHubApp(eachSignInItsClient(hub));
    expect(app.state.phase).toBe('ready');
    expect(app.state.staff).toBeNull();

    // Achieng takes the phone.
    expect(await switchTo('+254700000001', '13579')).toHaveLength(1);
    await settle();
    expect(app.state.phase).toBe('ready');
    expect(app.state.staff).toMatchObject({ name: 'Achieng', memberId: 'ssm_achieng', shopDid: HUB });
    expect(tabSignIn(HUB)).toContain('tok-floor-Achieng');
    await app.act((a) => a.submitNewTote());
    expect(counted).toEqual({ Achieng: 1 });

    // A wrong PIN for Baraka: nothing opens, and Achieng is still the one on the phone.
    expect(await switchTo('+254700000002', '99999')).toEqual([]);
    expect(host.querySelector('[role="alert"]')).not.toBeNull();
    expect(app.state.staff?.name).toBe('Achieng');

    // Baraka, with the right PIN: the phone is theirs, and what they do now is theirs.
    expect(await switchTo('+254700000002', '24680')).toHaveLength(1);
    await settle();
    expect(app.state.staff).toMatchObject({ name: 'Baraka', memberId: 'ssm_baraka' });
    expect(tabSignIn(HUB)).toContain('tok-floor-Baraka');
    expect(tabSignIn(HUB)).not.toContain('tok-floor-Achieng');
    await app.act((a) => a.submitNewTote());
    await app.act((a) => a.submitNewTote());
    expect(counted).toEqual({ Achieng: 1, Baraka: 2 });
    expect(hub.called('newTote')).toEqual([[HUB_ID], [HUB_ID], [HUB_ID]]);
  });

  it('a person who works another hub opens nothing on this hub’s phone', async () => {
    const server = signInServer();
    vi.stubGlobal('fetch', server.fetchFn);
    app = await runHubApp(eachSignInItsClient(standInServer(openHub())));
    expect(await switchTo('+254700000003', '11235')).toEqual([]);
    // Their own hub is not listed here, and no floor was asked for.
    expect(host.textContent).toContain('+254700000003');
    expect(host.textContent).not.toContain('Thika Hub');
    expect(server.asked.some((p) => p.includes('/staff-session'))).toBe(false);
    expect(app.state.staff).toBeNull();
    expect(tabSignIn(HUB) ?? '').not.toContain('tok-floor-Chebet');
  });

  it('2026-12-09 — left alone 30 minutes: signed out, nothing of theirs kept, and "Who is working?" opens this hub to the next (the owner’s answer H7)', async () => {
    const server = signInServer();
    vi.stubGlobal('fetch', server.fetchFn);
    app = await runHubApp(eachSignInItsClient(standInServer(openHub())));
    expect(await switchTo('+254700000001', '13579')).toHaveLength(1);
    await settle();
    expect(app.state.staff?.name).toBe('Achieng');

    // The watch (idle.ts, tested on its clock in idle-taps.test.tsx) calls this after 30 minutes with no tap.
    await app.act((a) => a.idleOut());
    expect(app.state.phase).toBe('signin');
    expect(app.state.whoIsWorking).toEqual({ hubDid: HUB });
    expect(app.state.staff).toBeNull();
    expect(app.state.hub).toBeNull();
    expect(app.state.totes).toEqual([]);
    expect(tabSignIn(HUB) ?? '').not.toContain('tok-floor-Achieng');
    expect(JSON.stringify({ ...localStorage })).not.toContain('Achieng');
    expect(JSON.stringify({ ...sessionStorage })).not.toContain('Achieng');

    // "Who is working?" says why, and opens this hub only to the next person.
    await act(async () => render(null, host));
    const opened: StaffSession[] = [];
    await act(async () =>
      render(
        <WhoIsWorking
          hubDid={HUB}
          onHub={() => app!.actions.leaveWhoIsWorking()}
          onSession={async (s) => {
            opened.push(s);
            await app!.actions.enterAsStaff(s);
          }}
        />,
        host,
      ),
    );
    expect(host.textContent).toContain(t('mdp.idle.title'));
    expect(host.textContent).toContain(t('mdp.idle.lede'));
    await typeInto('staff-signin-phone', '+254700000002');
    await typeInto('staff-pin', '24680');
    await press(withText(host, 'button', t('agent.staff.loginCta')));
    await settle();
    expect(opened).toHaveLength(1);
    await settle();
    expect(app.state.staff).toMatchObject({ name: 'Baraka' });
    expect(app.state.whoIsWorking).toBeNull();
  });

  it('2026-12-09 — the hub’s own sign-in on the phone is not signed out by the watch', async () => {
    app = await runHubApp(standInServer(openHub()));
    expect(app.state.staff).toBeNull();
    await app.act((a) => a.idleOut());
    expect(app.state.phase).toBe('ready');
    expect(app.state.whoIsWorking).toBeNull();
  });
});
