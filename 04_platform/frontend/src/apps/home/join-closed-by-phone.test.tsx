// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { uploadHint } from '../../shared/upload';
import './english';
import { runHomeApp, standInFetch, type FetchAnswer } from './hookHarness';
import { EMPTY_JOIN, roleById, type JoinForm, type JoinKind, type JoinStep } from './logic';
import { fleetLanding, JOIN_KEPT_MS, joinRestored, joinSnapshot, readJoinAway } from './joinMemory';
import { JoinScreen } from './screens/JoinScreen';

/*
 * 2026-12-25 — THE PHONE CLOSED THE APP IN THE MIDDLE OF A SIGN-UP (the owner, at a fleet's papers: "loosing the filled data when I take a
 * picture from within the app. It closes the sign up procedure and opens the homepage. I have to start all over again"). An app on the
 * home screen starts afresh, with none of its tab's storage. On a phone the sign-up is kept for the same half hour in what outlives it,
 * and goes on, after the PIN, at the step it was at.
 */
const AWAY = 'sbg.join.away.v1';
const TYPED: Partial<JoinForm> = { country: 'KE', displayName: 'Baadaye Haulage', fullName: 'Otieno Baadaye', nationalId: '27781234', phone: '+254711000401' };
const PAPERS = { businessRegCertRef: 'med_1', operatorLicenceRef: 'med_2', ownerIdRef: '', proofOfAddressRef: '' };
const kindOf = (id: string): JoinKind | null => roleById(id)?.kind ?? null;
let app: Awaited<ReturnType<typeof runHomeApp>> | null = null;

const phone = (yes: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({ matches: q === '(pointer: coarse)' && yes, media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
const cameFrom = (referrer: string) => Object.defineProperty(document, 'referrer', { configurable: true, value: referrer });
function serve(answers: Array<[string, FetchAnswer]> = []) {
  const server = standInFetch(answers);
  vi.stubGlobal('fetch', server.fetch);
  return server;
}
/** The phone throws the app away, and it starts again: nothing of the tab is left, only what the phone keeps. */
async function closedByThePhone() {
  await app?.stop();
  sessionStorage.clear();
  app = await runHomeApp();
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  cameFrom('');
});
afterEach(async () => {
  await app?.stop();
  app = null;
  vi.unstubAllGlobals();
});

describe('a fleet at its papers, when the phone closes the app', () => {
  it('goes on at its papers after the PIN, with everything filled in and the photos already sent', async () => {
    phone(true);
    serve();
    app = await runHomeApp();
    await app.act((a) => a.startJoin('fleet'));
    await app.act((a) => a.setForm({ ...TYPED, pin: '48261', code: '123456', papers: PAPERS }));
    await app.act((a) => a.revisit('papers'));
    const kept = localStorage.getItem(AWAY)!;
    expect(kept).toContain('Baadaye Haulage');
    // The PIN and the code are never written down, here either.
    expect(kept).not.toMatch(/48261|123456/);

    serve([['/identity/login', { body: { token: { access_token: 'made-up' } } }], ['/fleet/signups/mine', { body: { items: [] } }], ['/signups', { body: { items: [] } }]]);
    await closedByThePhone();
    expect([app!.state.screen, app!.state.role?.id, app!.state.step, app!.state.samePin]).toEqual(['join', 'fleet', 'pin', true]);
    expect(app!.state.form).toMatchObject({ ...TYPED, papers: PAPERS, pin: '' });
    // Closed once more before they signed in: still the papers, not the PIN's own step.
    expect(JSON.parse(localStorage.getItem(AWAY)!)).toMatchObject({ step: 'papers' });

    await app!.act((a) => a.setForm({ pin: '48261' }));
    await app!.act((a) => a.choosePin());
    expect([app!.state.error, app!.state.step, app!.state.resume]).toEqual([null, 'papers', null]);
    expect(app!.state.form.papers).toEqual(PAPERS);
  });

  it('is told, at the PIN, why it is asked again and that nothing is lost', async () => {
    phone(true);
    serve();
    app = await runHomeApp();
    await app.act((a) => a.startJoin('fleet'));
    await app.act((a) => a.setForm(TYPED));
    await app.act((a) => a.revisit('papers'));
    await closedByThePhone();
    const host = document.createElement('div');
    await act(async () => render(<JoinScreen state={app!.state} actions={app!.actions} />, host));
    expect(host.textContent).toContain(t('home.join.kept.title'));
    expect(host.textContent).toContain(t('home.join.pin.titleSame'));
    // Somebody who starts by themselves is told no such thing.
    await act(async () => render(<JoinScreen state={{ ...app!.state, resume: null }} actions={app!.actions} />, host));
    expect(host.textContent).not.toContain(t('home.join.kept.title'));
    await act(async () => render(null, host));
  });

  it('is kept on a phone only, for half an hour, and gone once the sign-up is left', async () => {
    phone(false);
    serve();
    app = await runHomeApp();
    await app.act((a) => a.startJoin('fleet'));
    await app.act((a) => a.setForm(TYPED));
    // At a desk, which may be shared, only this tab's own copy.
    expect([localStorage.getItem(AWAY), Boolean(sessionStorage.getItem('sbg.join.v1'))]).toEqual([null, true]);
    phone(true);
    await app.act((a) => a.setForm({ fullName: 'Otieno B.' }));
    expect(localStorage.getItem(AWAY)).toContain('Otieno B.');
    await app.act((a) => a.back());
    expect([app.state.screen, localStorage.getItem(AWAY)]).toEqual(['welcome', null]);

    const old = joinSnapshot({ screen: 'join', roleId: 'fleet', step: 'about', form: { ...EMPTY_JOIN, ...TYPED }, pinEmail: null }, Date.now() - JOIN_KEPT_MS - 1000);
    localStorage.setItem(AWAY, JSON.stringify(old));
    expect([readJoinAway(Date.now()), localStorage.getItem(AWAY)]).toEqual([null, null]);
    localStorage.setItem(AWAY, JSON.stringify(old));
    await closedByThePhone();
    // Past its half hour it is not used, and it does not stay on the phone.
    expect([app!.state.screen, localStorage.getItem(AWAY)]).toEqual(['welcome', null]);
    localStorage.setItem(AWAY, '{not json');
    expect(readJoinAway(Date.now())).toBeNull();
  });

  it('the half hour counts from when the page was left, not from the last letter typed', async () => {
    phone(true);
    serve();
    app = await runHomeApp();
    await app.act((a) => a.startJoin('fleet'));
    await app.act((a) => a.setForm(TYPED));
    const past = JSON.parse(localStorage.getItem(AWAY)!);
    localStorage.setItem(AWAY, JSON.stringify({ ...past, at: past.at - JOIN_KEPT_MS - 5000 }));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    await app.act(() => document.dispatchEvent(new Event('visibilitychange')));
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    expect(readJoinAway(Date.now())?.form.displayName).toBe('Baadaye Haulage');
  });

  it('a tab opened from a page of ours stays on its own page, and leaves the copy to the sign-up it belongs to', async () => {
    phone(true);
    serve();
    const kept = JSON.stringify(joinSnapshot({ screen: 'join', roleId: 'fleet', step: 'about', form: { ...EMPTY_JOIN, ...TYPED }, pinEmail: null }, Date.now()));
    localStorage.setItem(AWAY, kept);
    cameFrom(`${location.origin}/help/fleet`);
    app = await runHomeApp();
    expect([app.state.screen, localStorage.getItem(AWAY)]).toEqual(['welcome', kept]);
  });
});

describe('coming back by a link to the sign-up', () => {
  const kept = (roleId: string, step: JoinStep) => localStorage.setItem(AWAY, JSON.stringify(joinSnapshot({ screen: 'join', roleId, step, form: { ...EMPTY_JOIN, ...TYPED }, pinEmail: null }, Date.now())));
  const openAt = async (path: string) => {
    history.replaceState(null, '', path);
    app = await runHomeApp();
  };
  afterEach(() => history.replaceState(null, '', '/'));

  it('from the Fleet app’s own “Sign up”, tapped again: on with the fleet half filled in, not over it', async () => {
    phone(true);
    serve();
    kept('fleet', 'papers');
    cameFrom(`${location.origin}/fleet/`);
    await openAt('/?join=fleet');
    expect([app!.state.screen, app!.state.role?.id, app!.state.step, app!.state.form.displayName]).toEqual(['join', 'fleet', 'pin', 'Baadaye Haulage']);
    expect(location.search).toBe('');
  });

  it('to another kind of account, or with an invitation’s own details: a new one, from its first step', async () => {
    phone(true);
    serve();
    kept('fleet', 'papers');
    await openAt('/?join=driver');
    expect([app!.state.role?.id, app!.state.step, app!.state.form.displayName]).toEqual(['driver', 'phone', '']);
    await app!.stop();
    sessionStorage.clear();
    kept('mdp', 'about');
    await openAt('/?join=mdp&place=Thika');
    expect([app!.state.role?.id, app!.state.step, app!.state.form.zone, app!.state.form.displayName]).toEqual(['mdp', 'phone', 'Thika', '']);
  });

  it('to send the papers of a fleet that is signed up already: its country and the email address are chosen, and another half-filled one stays out of it', async () => {
    phone(true);
    serve();
    kept('fleet', 'papers');
    cameFrom(`${location.origin}/fleet/`);
    await openAt('/?join=fleet&country=KE&by=email');
    expect([app!.state.step, app!.state.form.country, app!.state.form.byEmail, app!.state.form.displayName]).toEqual(['phone', 'KE', true, '']);
    expect(location.search).toBe('');
  });
});

describe('where they go on', () => {
  const at = (roleId: string, step: JoinStep, more: Record<string, unknown> = {}) => joinRestored(joinSnapshot({ screen: 'join', roleId, step, form: { ...EMPTY_JOIN, ...TYPED }, pinEmail: null, ...more } as never, 1000), kindOf, 2000);

  it('after the PIN they chose is typed — never a new one asked for, which the server refuses: its code was spent', () => {
    for (const step of ['about', 'where', 'papers'] as const) expect(at('fleet', step)).toMatchObject({ step: 'pin', samePin: true, resume: { step } });
    expect(at('driver', 'papers')).toMatchObject({ step: 'pin', samePin: true, resume: { step: 'papers' } });
    // Before the PIN nothing changes: exactly there, and nothing to go back to.
    expect(at('fleet', 'pin')).toMatchObject({ step: 'pin', samePin: false, resume: null });
    expect(at('pudo', 'where')).toMatchObject({ step: 'where', resume: null });
  });

  it('a shop at its papers has its account: it is done, and never signed up a second time', () => {
    const account = { role: 'pudo' as const, did: 'did:x', email: 'shop@example.com', entityStatus: 'KYC_PENDING', token: { access_token: 'secret-token' }, device: 'secret-device' };
    const saved = joinSnapshot({ screen: 'join', roleId: 'pudo', step: 'papers', form: EMPTY_JOIN, pinEmail: null, account }, 1000)!;
    // Its sign-in is not written down.
    expect(JSON.stringify(saved)).not.toMatch(/secret/);
    expect(joinRestored(saved, kindOf, 2000)).toMatchObject({ step: 'done', made: { did: 'did:x', email: 'shop@example.com', entityStatus: 'KYC_PENDING' } });
    expect(at('pudo', 'papers')).toBeNull();
  });

  it('papers for a fleet signed up before go to that fleet, while it waits for them; a fleet that did get signed up is not sent twice', () => {
    const mine = [{ did: 'f1', companyName: 'Baadaye Haulage', status: 'DRAFT' }, { did: 'f2', companyName: 'Other', status: 'KYC_PENDING' }];
    expect(at('fleet', 'papers', { resendFor: 'f1' })?.resume).toEqual({ step: 'papers', resendFor: 'f1' });
    expect(fleetLanding({ step: 'papers', resendFor: 'f1' }, mine, '')).toEqual({ step: 'papers', resendFor: 'f1', fleetAnother: false });
    // Sent by now, or not theirs: their list, where it stands.
    expect(fleetLanding({ step: 'papers', resendFor: 'f2' }, mine, '')).toEqual({ step: 'about', resendFor: null, fleetAnother: false });
    expect(fleetLanding({ step: 'papers' }, mine, ' baadaye haulage')).toEqual({ step: 'about', resendFor: null, fleetAnother: false });
    // A second fleet, half filled in: on with it, over the list of the first.
    expect(fleetLanding({ step: 'where' }, mine, 'Third Haulage')).toEqual({ step: 'where', resendFor: null, fleetAnother: true });
    expect(fleetLanding(null, mine, 'Third Haulage')).toEqual({ step: 'about', resendFor: null, fleetAnother: false });
  });
});

describe('the papers’ step, on the page', () => {
  it('begins at its top, takes a photo or a PDF of each of the four, and says the largest a file may be once', async () => {
    phone(true);
    serve();
    app = await runHomeApp();
    await app.act((a) => a.startJoin('fleet'));
    await app.act((a) => a.setForm(TYPED));
    const host = document.createElement('div');
    const draw = () => act(async () => render(<JoinScreen state={app!.state} actions={app!.actions} />, host));
    await draw();
    const scrolled: unknown[][] = [];
    vi.stubGlobal('scrollTo', (...to: unknown[]) => void scrolled.push(to));
    await app.act((a) => a.revisit('papers'));
    await draw();
    expect(scrolled).toEqual([[0, 0]]);
    // Something typed or taken on the step moves nothing.
    await app.act((a) => a.setForm({ papers: PAPERS }));
    await draw();
    expect(scrolled).toHaveLength(1);
    const files = [...host.querySelectorAll<HTMLInputElement>('input[type=file]')].filter((i) => !i.hasAttribute('capture'));
    expect(files.map((i) => [i.id, i.accept])).toEqual(['businessRegCertRef', 'operatorLicenceRef', 'ownerIdRef', 'proofOfAddressRef'].map((k) => [`paper-${k}-file`, 'image/*,application/pdf']));
    expect((host.textContent ?? '').split(uploadHint('document')).length - 1).toBe(1);
    await act(async () => render(null, host));
  });
});

describe('a shop closed at its papers, on the page', () => {
  it('sees that it is signed up and what to send from the Shop app; nothing is kept any longer', async () => {
    phone(true);
    serve();
    const saved = joinSnapshot({ screen: 'join', roleId: 'pudo', step: 'papers', form: { ...EMPTY_JOIN, displayName: 'Duka' }, pinEmail: null, account: { role: 'pudo', did: 'did:x', email: 'shop@example.com', entityStatus: 'KYC_PENDING' } }, Date.now());
    localStorage.setItem(AWAY, JSON.stringify(saved));
    app = await runHomeApp();
    expect([app.state.screen, app.state.step, app.state.account?.did, app.state.shopPapersSent]).toEqual(['join', 'done', 'did:x', false]);
    expect(localStorage.getItem(AWAY)).toBeNull();
    const host = document.createElement('div');
    await act(async () => render(<JoinScreen state={app!.state} actions={app!.actions} />, host));
    expect(host.textContent).toContain(t('home.join.done.shopPapers'));
    await act(async () => render(null, host));
  });
});
