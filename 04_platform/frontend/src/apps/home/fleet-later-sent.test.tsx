// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import { saveDeviceKey } from '../../shared/account/pin';
import './english';
import { JoinScreen } from './screens/JoinScreen';
import { useHomeApp } from './useHomeApp';

/*
 * 2026-12-25 — A FLEET SENT WITHOUT ITS PAPERS, through the sign-up itself with a stand-in server (the owner: "I got to 4 papers
 * for the fleet sign up and noticed that I wouldn't get much further"). What goes to the server carries no papers at all, never an
 * empty set of them; nothing goes before the country's terms are agreed to; the ordinary button still sends nothing without the
 * four; and the screen after it says the fleet is saved, not that its papers are being checked.
 */
const PHONE = '+254712000123';
type Reply = { body?: unknown; status?: number };
type Call = { path: string; body: Record<string, unknown> };

let host: HTMLElement;
let calls: Call[];
let page: ReturnType<typeof useHomeApp>;

function Page() {
  page = useHomeApp();
  return page.state.screen === 'join' ? <JoinScreen state={page.state} actions={page.actions} /> : <p>front</p>;
}
const settle = (ms = 10) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const set = (p: Parameters<typeof page.actions.setForm>[0]) => act(async () => page.actions.setForm(p));
const sent = () => calls.filter((c) => c.path.endsWith('/fleet/signups')).map((c) => c.body);
const button = (words: string) => withText(host, 'button', words) as HTMLButtonElement | undefined;

beforeEach(async () => {
  localStorage.clear();
  sessionStorage.clear();
  calls = [];
  const answers: Record<string, (body: Record<string, unknown>) => Reply> = {
    '/identity/login': () => ({ body: { token: { access_token: 'tok' } } }),
    '/fleet/signups/mine': () => ({ body: { items: [] } }),
    // As the server answers: a fleet with its papers waits for staff, one without them waits for its papers.
    '/fleet/signups': (b) => ({ status: 201, body: { did: 'did:sbg:fleet:baadaye', companyName: b.companyName, jurisdiction: 'KE', status: b.papers ? 'KYC_PENDING' : 'DRAFT' } }),
  };
  vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(String(input instanceof Request ? input.url : input), 'http://stand-in.test');
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ path: url.pathname, body });
    const key = Object.keys(answers).find((k) => url.pathname.endsWith(k));
    if (!key) return new Promise<Response>(() => undefined);
    const r = answers[key](body);
    return new Response(JSON.stringify(r.body ?? null), { status: r.status ?? 200, headers: { 'content-type': 'application/json' } });
  });
  host = document.createElement('div');
  document.body.appendChild(host);
  await act(async () => render(<Page />, host));
  await act(async () => page.actions.startJoin('fleet'));
  // Signed in as on a phone that knows the number: the PIN, and on to the company.
  saveDeviceKey(PHONE, 'dvc_here');
  await set({ country: 'KE', phone: PHONE });
  await tap(button(t('home.join.pin.cta')));
  await set({ pin: '48261' });
  await tap(button(t('home.join.pin.cta')));
  await settle();
  await set({ displayName: 'Baadaye Haulage', fullName: 'Otieno Baadaye', nationalId: '27781234', businessRegistrationNo: 'BR-1', operatorLicence: 'TOL-1', taxId: 'P051', contactEmail: 'office@baadaye.example' });
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  document.body.innerHTML = '';
  vi.unstubAllGlobals();
});

describe('a fleet whose papers are not at hand', () => {
  it('is signed in and at its company — where the test starts', () => {
    expect([page.state.step, page.state.person]).toEqual(['about', { token: 'tok' }]);
  });

  it('goes to the server without any papers, once its country’s terms are agreed to — and the screen says it is saved', async () => {
    // Not agreed to yet: nothing is sent, by either way.
    await act(async () => void page.actions.submitFleetLater());
    await settle();
    expect(sent()).toEqual([]);
    await set({ agreementHere: 'covered' });
    // The ordinary button still asks for the four.
    await act(async () => void page.actions.submitFleet());
    await settle();
    expect(sent()).toEqual([]);
    await act(async () => void page.actions.submitFleetLater());
    await settle();
    expect(sent()).toHaveLength(1);
    expect(Object.keys(sent()[0])).not.toContain('papers');
    expect(sent()[0]).toMatchObject({ companyName: 'Baadaye Haulage', ownerNationalId: '27781234', jurisdiction: 'KE' });
    expect([page.state.step, page.state.fleetSignup?.status]).toEqual(['done', 'DRAFT']);
    const title = host.querySelector('h1');
    expect([title?.getAttribute('data-fleet-done'), title?.textContent]).toEqual(['later', t('home.fleet.done.laterTitle')]);
    expect(host.textContent).toContain(t('home.fleet.done.laterNext2'));
    expect(host.textContent).not.toContain(t('home.fleet.done.next2'));
  });

  it('with all four at hand the ordinary button sends them, and the screen says they are with SeeBuyGet', async () => {
    const papers = { businessRegCertRef: 'm1', operatorLicenceRef: 'm2', ownerIdRef: 'm3', proofOfAddressRef: 'm4' };
    await set({ agreementHere: 'covered', papers });
    await act(async () => void page.actions.submitFleet());
    await settle();
    expect(sent()).toHaveLength(1);
    expect(sent()[0].papers).toEqual(papers);
    expect(host.querySelector('h1')?.getAttribute('data-fleet-done')).toBe('sent');
  });
});
