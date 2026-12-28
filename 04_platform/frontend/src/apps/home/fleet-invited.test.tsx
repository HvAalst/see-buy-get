// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { saveDeviceKey } from '../../shared/account/pin';
import { heldInvitation, keepInvitation } from '../../shared/invitation';
import './english';
import { JoinScreen } from './screens/JoinScreen';
import { useHomeApp } from './useHomeApp';

/*
 * 2026-12-28 — A FLEET THAT SIGNS UP FROM A BUSINESS'S INVITATION, through the sign-up itself with a stand-in server: it reads who invited
 * it for as long as it signs up, the invitation's code goes along by itself, and the last screen says what comes next. Gone on without
 * it, or with one that no longer stands, the sign-up is the one it always was.
 */
const PHONE = '+254712000123';
const CODE = 'ABCDEFGHJK';
let host: HTMLElement;
let sent: Array<Record<string, unknown>>;
let state: 'open' | 'used' | 'gone';
let page: ReturnType<typeof useHomeApp>;

function Page() {
  page = useHomeApp();
  return page.state.screen === 'join' ? <JoinScreen state={page.state} actions={page.actions} /> : <p>front</p>;
}
const settle = (ms = 10) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const set = (p: Parameters<typeof page.actions.setForm>[0]) => act(async () => page.actions.setForm(p));
const button = (words: string) => withText(host, 'button', words) as HTMLButtonElement | undefined;
const text = () => host.textContent ?? '';
const invites = () => t('account.invitation.carrier', { from: 'Unga Mills' });

async function begin() {
  await act(async () => render(<Page />, host));
  await act(async () => page.actions.startJoin('fleet'));
  await settle();
}
async function fillAndSend() {
  saveDeviceKey(PHONE, 'dvc_here');
  await set({ country: 'KE', phone: PHONE });
  await tap(button(t('home.join.pin.cta')));
  await set({ pin: '48261' });
  await tap(button(t('home.join.pin.cta')));
  await settle();
  await set({ displayName: 'Rift Haulage', fullName: 'Otieno Rift', nationalId: '27781234', businessRegistrationNo: 'BR-1', operatorLicence: 'TOL-1', taxId: 'P051', contactEmail: 'office@rift.example', agreementHere: 'covered' as never });
  await act(async () => void page.actions.submitFleetLater());
  await settle();
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  sent = [];
  state = 'open';
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), 'http://stand-in.test');
    const say = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (url.pathname.endsWith(`/invitations/${CODE}`)) return state === 'gone' ? say({}, 404) : say({ kind: 'carrier', state, from: 'Unga Mills', to: 'Rift Haulage', until: '2027-01-27T10:00:00.000Z' });
    if (url.pathname.endsWith('/identity/login')) return say({ token: { access_token: 'tok' } });
    if (url.pathname.endsWith('/fleet/signups/mine')) return say({ items: [] });
    if (url.pathname.endsWith('/fleet/signups')) {
      const body = JSON.parse(String(init?.body ?? (input instanceof Request ? await input.text() : '{}'))) as Record<string, unknown>;
      sent.push(body);
      // As the server does: the invitation is used by the fleet it brought.
      if (body.carrierInvite) state = 'used';
      return say({ did: 'did:sbg:fleet:rift', companyName: body.companyName, jurisdiction: 'KE', status: 'DRAFT' }, 201);
    }
    return new Promise<Response>(() => undefined);
  });
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('a fleet signing up from an invitation', () => {
  it('reads who invited it, sends the code by itself, and is told what comes next', async () => {
    keepInvitation('carrier', CODE);
    await begin();
    expect(text()).toContain(invites());
    await fillAndSend();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ companyName: 'Rift Haulage', carrierInvite: CODE });
    expect(heldInvitation('carrier')).toBeNull();
    await settle();
    expect(text()).toContain(t('home.fleet.done.invited', { from: 'Unga Mills' }));
    expect(text()).toContain(t('home.fleet.done.invitedLater'));
  });
  it('gone on without it: nobody is named, and no code goes', async () => {
    keepInvitation('carrier', CODE);
    await begin();
    await tap(button(t('account.invitation.without')));
    expect(text()).not.toContain('Unga Mills');
    await fillAndSend();
    expect(Object.keys(sent[0]!)).not.toContain('carrierInvite');
    expect(text()).not.toContain('Unga Mills');
  });
  it('one that was taken back since: let go before anything is typed', async () => {
    keepInvitation('carrier', CODE);
    state = 'gone';
    await begin();
    expect(text()).not.toContain('Unga Mills');
    expect(heldInvitation('carrier')).toBeNull();
    await fillAndSend();
    expect(Object.keys(sent[0]!)).not.toContain('carrierInvite');
  });
});
