// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { signInEnded } from '../../lib/sbg';
import { t } from '../../shared/i18n';
import { withText } from '../../shared/taps';
import './english';
import { readLastFleet, readManager, readWho, rememberWho, saveManager, type FleetChoice } from './api';
import { COMPANY, OFFICE, oneDriver, runFleetApp, standInServer } from './hookHarness';
import { SignInScreen } from './screens/SignInScreen';
import { MAP_EVERY_MS } from './useFleetApp';

/*
 * 2026-12-31 — A FLEET OFFICE WHOSE SIGN-IN ENDED (the owner, with a phone in hand: a dashboard full of zeros that said "Please sign in
 * again." and led nowhere). The app is at its sign-in by itself, as every other app: whether it finds out as it opens or while it stands
 * open. There the number is filled in, so the PIN is all that is left to type, and a manager of several fleets is back in the one they
 * had open. Whoever signs out themselves chooses again.
 */
const PHONE = '+254712345678';
const ended = { error: signInEnded() };
const ALL_ENDED = Object.fromEntries(['dashboard', 'vehicles', 'drivers', 'assignments', 'corridors', 'truckSubtypes', 'departures', 'ownPapers', 'fleetOffers'].map((name) => [name, ended]));
let app: Awaited<ReturnType<typeof runFleetApp>> | null = null;
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  vi.useRealTimers();
  await act(async () => render(null, host));
  host.remove();
  await app?.stop();
  app = null;
  localStorage.clear();
  sessionStorage.clear();
});

describe('the sign-in has ended', () => {
  it('found out as the app opens: the sign-in, and never the empty dashboard', async () => {
    app = await runFleetApp(standInServer(ALL_ENDED));
    expect(app.state.phase).toBe('signin');
    expect(app.state.error?.code).toBe('UNAUTHORIZED');
    expect(readManager()).toBeNull();
    expect(readLastFleet()).toBe(OFFICE);
  });

  it('found out by the map, which reads by itself while the dashboard stands open', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const server = standInServer(oneDriver());
    app = await runFleetApp(server);
    expect(app.state.phase).toBe('ready');
    Object.assign(server.answers, ALL_ENDED);
    await app.act(() => void vi.advanceTimersByTime(MAP_EVERY_MS + 1));
    expect(app.state.phase).toBe('signin');
  });

  it('any other refusal of one read keeps the office on the screen', async () => {
    app = await runFleetApp(standInServer(oneDriver({ vehicles: { error: { code: 'INTERNAL', status: 500, title: '', detail: '', retryable: true } } })));
    expect(app.state.phase).toBe('ready');
    expect(app.state.error?.code).toBe('INTERNAL');
  });

  it('their own sign-out forgets which fleet was open, and keeps the number', async () => {
    rememberWho(PHONE);
    app = await runFleetApp(standInServer(oneDriver()));
    await app.act((a) => a.signOut());
    expect(app.state.phase).toBe('signin');
    expect(readLastFleet()).toBeNull();
    expect(readWho().phone).toBe(PHONE);
  });
});

describe('the sign-in after it', () => {
  const fleet = (did: string, companyName: string, status = 'ACTIVE') => ({ did, companyName, status }) as FleetChoice;
  let opened: string[];
  const show = async (found: FleetChoice[]) => {
    opened = [];
    const actions = { findMyFleets: async () => found, signInToFleet: async (did: string) => void opened.push(did), clearCompany: () => undefined } as never;
    await act(async () => render(<SignInScreen actions={actions} error={signInEnded()} busy={false} company={null} />, host));
  };
  const submit = async () => {
    await act(async () => void host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    await act(async () => void (await new Promise((r) => setTimeout(r, 0))));
  };
  const field = (id: string) => document.getElementById(id) as HTMLInputElement | null;

  it('says that they are asked again, with the number filled in', async () => {
    rememberWho(PHONE);
    await show([]);
    expect(host.textContent).toContain(t('error.sign_in'));
    expect(field('mgr-phone')?.value.replace(/\D/g, '')).toMatch(/712345678$/);
  });

  it('opens on the email address for whoever signed in with one', async () => {
    rememberWho(PHONE);
    rememberWho('office@example.com');
    await show([]);
    expect(field('mgr-email')?.value).toBe('office@example.com');
    expect(readWho()).toEqual({ phone: '', email: 'office@example.com' });
  });

  it('of several fleets, opens the one that was open', async () => {
    saveManager(OFFICE, COMPANY);
    await show([fleet('did:sbg:fleet:other', 'Other Haulage'), fleet(OFFICE, COMPANY)]);
    await submit();
    expect(opened).toEqual([OFFICE]);
  });

  it('of several fleets, lists them where none was open, or where that one is stopped', async () => {
    await show([fleet('did:sbg:fleet:other', 'Other Haulage'), fleet(OFFICE, COMPANY)]);
    await submit();
    expect(opened).toEqual([]);
    expect(withText(host, '.row__t', COMPANY)).toBeTruthy();
    await act(async () => render(null, host));
    saveManager(OFFICE, COMPANY);
    await show([fleet('did:sbg:fleet:other', 'Other Haulage'), fleet(OFFICE, COMPANY, 'SUSPENDED')]);
    await submit();
    expect(opened).toEqual([]);
  });
});
