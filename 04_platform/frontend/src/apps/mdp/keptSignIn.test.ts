// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { t } from '../../shared/i18n';
import './english';
import { markAccountUnlock } from '../../shared/account/unlock';
import { saveShopDeviceKey } from '../../shared/account/shopDevice';
import { saveEmail } from './api';
import { HUB_STAFF_KEY } from './useMdpApp';
import { followTheFingerprint, keptSignIn, keepSignIn, noteSignInEnds } from './keptSignIn';
import { HUB, openHub, runHubApp, standInServer } from './hookHarness';

/*
 * 2026-12-08 — THE HUB'S SIGN-IN KEPT ON A CONFIRMED PHONE (hub plan part 2; the owner, D3: "Yes, confirmed device"). Held to
 * here: kept only while the hub's fingerprint or face is on for its account on this phone, only for the sign-in's own hours,
 * never for one of the hub's people; a closed browser opens on the lock, a reload does not; the lock opens only when the phone
 * says the person was verified, and then the hub opens as it was; signing out forgets it.
 */

const MAIL = 'hub@juja.test';
const PASSKEY = 'cGFzc2tleS0x';
const tabKey = `sbg:mdp:${HUB}`;

/** The hub's fingerprint turned on for its account on this phone, on the key the phone holds for it. */
function fingerprintOn() {
  saveEmail(MAIL);
  saveShopDeviceKey(MAIL, 'dk_1', 'hub');
  markAccountUnlock(MAIL, 'dk_1', PASSKEY);
}

/** The phone's own check: `verified` sets the flag that says the person was verified on the phone. */
function phoneAnswers(verified: boolean | 'cancel') {
  const data = new Uint8Array(37);
  data[32] = verified === true ? 0x05 : 0x01;
  const get = vi.fn(async () => {
    if (verified === 'cancel') throw new Error('NotAllowedError');
    return { response: { authenticatorData: data.buffer } };
  });
  vi.stubGlobal('PublicKeyCredential', class {});
  Object.defineProperty(globalThis.navigator, 'credentials', { value: { get }, configurable: true });
  return get;
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('kept while the fingerprint is on, and only then', () => {
  const later = Date.now() + 3_600_000;
  it('keeps the tab’s sign-in where the fingerprint is on, for the sign-in’s own hours', () => {
    noteSignInEnds(HUB, later);
    followTheFingerprint(HUB, { email: MAIL, token: 'tok', passkeyOn: true, asPerson: false });
    expect(keptSignIn(HUB)).toEqual({ token: 'tok', until: later, email: MAIL });
  });
  it('forgets it the moment the fingerprint is off', () => {
    noteSignInEnds(HUB, later);
    keepSignIn(HUB, { token: 'tok', until: later, email: MAIL });
    followTheFingerprint(HUB, { email: MAIL, token: 'tok', passkeyOn: false, asPerson: false });
    expect(keptSignIn(HUB)).toBeNull();
  });
  it('never keeps one of the hub’s people’s sign-in: the phone’s lock opens for anybody it knows', () => {
    noteSignInEnds(HUB, later);
    followTheFingerprint(HUB, { email: MAIL, token: 'tok', passkeyOn: true, asPerson: true });
    expect(keptSignIn(HUB)).toBeNull();
  });
  it('never keeps a sign-in whose hours are over, nor one the tab does not hold, and forgets one kept past its hours', () => {
    noteSignInEnds(HUB, Date.now() - 1);
    followTheFingerprint(HUB, { email: MAIL, token: 'tok', passkeyOn: true, asPerson: false });
    expect(keptSignIn(HUB)).toBeNull();
    noteSignInEnds(HUB, later);
    followTheFingerprint(HUB, { email: MAIL, token: null, passkeyOn: true, asPerson: false });
    expect(keptSignIn(HUB)).toBeNull();
    keepSignIn(HUB, { token: 'tok', until: Date.now() - 1, email: MAIL });
    expect(keptSignIn(HUB)).toBeNull();
    expect(localStorage.getItem(`sbg.hub.signin.v1:${HUB}`)).toBeNull();
  });
});

describe('the Hub app opened again after the browser was closed', () => {
  type App = Awaited<ReturnType<typeof runHubApp>>;
  let app: App | null = null;
  afterEach(async () => {
    await app?.stop();
    app = null;
  });

  it('opens on the lock, asking the server nothing, where a sign-in is kept and the tab holds none', async () => {
    fingerprintOn();
    keepSignIn(HUB, { token: 'tok', until: Date.now() + 3_600_000, email: MAIL });
    const server = standInServer(openHub());
    app = await runHubApp(server);
    expect(app.state.phase).toBe('locked');
    expect(app.state.locked).toEqual({ name: MAIL });
    expect(server.called('mdps')).toEqual([]);
  });

  it('a reload, with the tab’s sign-in still there, opens the hub straight away', async () => {
    fingerprintOn();
    keepSignIn(HUB, { token: 'tok', until: Date.now() + 3_600_000, email: MAIL });
    sessionStorage.setItem(tabKey, 'tok');
    app = await runHubApp(standInServer(openHub()));
    expect(app.state.phase).toBe('ready');
  });

  it('opens when the phone says the person was verified, the kept sign-in the tab’s; and keeps it while the fingerprint is on', async () => {
    fingerprintOn();
    const until = Date.now() + 3_600_000;
    keepSignIn(HUB, { token: 'tok', until, email: MAIL });
    const get = phoneAnswers(true);
    const server = standInServer(openHub());
    app = await runHubApp(server);
    await app.act((a) => a.unlock());
    expect(get).toHaveBeenCalledTimes(1);
    const asked = (get.mock.calls[0] as unknown as [CredentialRequestOptions])[0].publicKey!;
    expect(asked.userVerification).toBe('required');
    expect(app.state.phase).toBe('ready');
    expect(sessionStorage.getItem(tabKey)).toBe('tok');
    expect(server.called('mdps').length).toBe(1);
    expect(keptSignIn(HUB)).toEqual({ token: 'tok', until, email: MAIL });
  });

  it('stays locked, said so, where the phone did not verify the person or the check was cancelled', async () => {
    fingerprintOn();
    keepSignIn(HUB, { token: 'tok', until: Date.now() + 3_600_000, email: MAIL });
    phoneAnswers(false);
    const server = standInServer(openHub());
    app = await runHubApp(server);
    await app.act((a) => a.unlock());
    expect(app.state.phase).toBe('locked');
    expect(app.state.error).toMatchObject({ code: 'SAID', detail: t('mdp.lock.notOpened') });
    expect(sessionStorage.getItem(tabKey)).toBeNull();
    phoneAnswers('cancel');
    await app.act((a) => a.unlock());
    expect(app.state.phase).toBe('locked');
    expect(server.called('mdps')).toEqual([]);
  });

  it('with the fingerprint turned off since, the lock goes to the sign-in screen and forgets what it kept', async () => {
    saveEmail(MAIL);
    keepSignIn(HUB, { token: 'tok', until: Date.now() + 3_600_000, email: MAIL });
    const get = phoneAnswers(true);
    app = await runHubApp(standInServer(openHub()));
    expect(app.state.phase).toBe('locked');
    await app.act((a) => a.unlock());
    expect(get).not.toHaveBeenCalled();
    expect(app.state.phase).toBe('signin');
    expect(keptSignIn(HUB)).toBeNull();
  });

  it('a floor read forgets the kept sign-in where one of the hub’s people is signed in; signing out forgets it too', async () => {
    fingerprintOn();
    sessionStorage.setItem(tabKey, 'tok');
    noteSignInEnds(HUB, Date.now() + 3_600_000);
    app = await runHubApp(standInServer(openHub()));
    expect(keptSignIn(HUB)).toMatchObject({ token: 'tok', email: MAIL });
    sessionStorage.setItem(HUB_STAFF_KEY, JSON.stringify({ shopDid: HUB, shopName: 'Juja Hub', memberId: 'm1', name: 'Wanjiru' }));
    await app.act((a) => a.refresh());
    expect(keptSignIn(HUB)).toBeNull();
    sessionStorage.removeItem(HUB_STAFF_KEY);
    await app.act((a) => a.refresh());
    expect(keptSignIn(HUB)).not.toBeNull();
    await app.act((a) => a.signOut());
    expect(keptSignIn(HUB)).toBeNull();
  });
});
