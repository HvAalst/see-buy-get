// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { formatDate, t } from '../../shared/i18n';
import { tap, withText } from '../../shared/taps';
import './english';
import { runHomeApp, standInFetch } from './hookHarness';
import { EMPTY_JOIN, roleById, roleMeta, stepsFor, type JoinForm } from './logic';
import { JOIN_LATER_MS, canKeepLater, laterKept, laterOffered, laterSnapshot, readJoinLater, writeJoinLater } from './joinMemory';
import { stepCounter } from './joinSteps';
import { JoinScreen } from './screens/JoinScreen';
import { LaterBox } from './screens/LaterBox';
import { SignedOutBar } from '../../shared/ui/SignedOutBar';

/*
 * 2026-12-25 — THREE THINGS FOR A SIGN-UP THAT CANNOT BE FINISHED IN ONE GO (the owner, standing before a fleet's four papers:
 * "noticed that I wouldn't get much further"; and, on a page about sign-ups given up: "How good are we at it?").
 *
 *  - FINISH LATER: what was typed is kept on this phone or computer for seven days, only when asked — never the PIN, a password,
 *    a code, the ID number, a photograph or a tick — and the front page says so, with the way on and the way to remove it.
 *  - EACH STEP IS COUNTED ONCE: which kind of account, which step, which country — and nothing else — so staff see where
 *    sign-ups stop. A sign-up gone on with later is not a second one given up.
 *  - A FLEET WAITING FOR ITS PAPERS reads the day its sign-up is removed unless they come.
 */
const T0 = Date.UTC(2026, 11, 25, 9, 0);
const DAY = 86_400_000;
const fleet = roleById('fleet')!;
const TYPED: Partial<JoinForm> = { country: 'NL', displayName: 'Baadaye Haulage', fullName: 'Otieno Baadaye', businessRegistrationNo: 'BR-1', operatorLicence: 'TOL-1', taxId: 'P051', contactEmail: 'office@baadaye.example', phone: '+254711000401' };
const form = (over: Partial<JoinForm> = {}): JoinForm => ({ ...EMPTY_JOIN, ...TYPED, ...over });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('what “Finish later” keeps', () => {
  const full = form({
    pin: '48261',
    password: 'hunter22',
    code: '123456',
    recoveryEmail: 'me@example.com',
    recoveryCode: '654321',
    nationalId: '27781234',
    foreignDocument: true,
    recordClear: true,
    papers: { businessRegCertRef: 'm1', operatorLicenceRef: 'm2', ownerIdRef: 'm3', proofOfAddressRef: 'm4' },
    driverPapers: { idCopyRef: 'd1', licenceCopyRef: 'd2' },
    shopPapers: { idCopyRef: 's1', tradingLicenceRef: 's2', shopPhotoRef: 's3' },
    agreement: { version: 'v3' } as never,
    agreementHere: 'covered' as never,
  });

  it('what was typed, the kind of account and the step — never a secret, the ID number, a photograph or a tick', () => {
    const kept = laterSnapshot({ roleId: 'fleet', step: 'papers', form: full }, T0)!;
    expect(kept).toMatchObject({ roleId: 'fleet', step: 'papers', at: T0 });
    expect(kept.form).toMatchObject({ country: 'NL', displayName: 'Baadaye Haulage', fullName: 'Otieno Baadaye', businessRegistrationNo: 'BR-1', contactEmail: 'office@baadaye.example', phone: '+254711000401', recoveryEmail: 'me@example.com' });
    for (const gone of ['pin', 'password', 'code', 'recoveryCode', 'nationalId', 'foreignDocument', 'papers', 'driverPapers', 'shopPapers', 'agreement', 'agreementHere', 'recordClear']) expect([gone, gone in kept.form]).toEqual([gone, false]);
    // Not one of the values left out is anywhere in what is written.
    const written = JSON.stringify(kept);
    for (const value of ['48261', 'hunter22', '123456', '654321', '27781234', 'm3', 'd1', 's3', 'v3']) expect([value, written.includes(value)]).toEqual([value, false]);
    // A sign-up that is made, or that never chose what to be, keeps nothing.
    expect(laterSnapshot({ roleId: 'fleet', step: 'done', form: full }, T0)).toBeNull();
    expect(laterSnapshot({ step: 'about', form: full }, T0)).toBeNull();
  });

  it('for seven days, for a kind of account the page still has, and never from a clock that ran backwards', () => {
    const kept = laterSnapshot({ roleId: 'fleet', step: 'papers', form: full }, T0);
    const known = (id: string) => Boolean(roleById(id));
    expect(JOIN_LATER_MS).toBe(7 * DAY);
    expect(laterKept(kept, known, T0 + 7 * DAY)).toBe(kept);
    expect(laterKept(kept, known, T0 + 7 * DAY + 1)).toBeNull();
    expect(laterKept(kept, known, T0 - 1)).toBeNull();
    expect(laterKept({ ...kept!, roleId: 'astronaut' }, known, T0)).toBeNull();
    expect(laterKept(null, known, T0)).toBeNull();
    expect(laterKept({ roleId: 'fleet' } as never, known, T0)).toBeNull();
  });

  it('is offered once there is something to keep, until the account is made — not for a shop at its papers, nor over a fleet’s list', () => {
    const offered = (step: string, more: Record<string, unknown> = {}) => laterOffered({ roleId: 'fleet', step: step as never, ...more });
    expect(['phone', 'code', 'pin', 'about', 'where', 'papers', 'login', 'done'].map((s) => offered(s))).toEqual([false, true, true, true, true, true, true, false]);
    // 2026-12-30 — nor at a store's first question: nothing is typed yet.
    expect(offered('how')).toBe(false);
    expect(offered('papers', { shopPapers: true })).toBe(false);
    expect(offered('about', { list: true })).toBe(false);
    expect(laterOffered({ step: 'about' })).toBe(false);
  });

  it('is written to this phone or computer and read back; where nothing can be kept, that is known before it is offered', () => {
    expect(canKeepLater()).toBe(true);
    const kept = laterSnapshot({ roleId: 'fleet', step: 'where', form: full }, T0)!;
    writeJoinLater(kept);
    expect(readJoinLater()).toEqual(kept);
    // Not in the tab's own half-hour copy, which is another thing.
    expect(sessionStorage.length).toBe(0);
    writeJoinLater(null);
    expect([readJoinLater(), localStorage.length]).toEqual([null, 0]);
    vi.stubGlobal('localStorage', { getItem: () => null, removeItem: () => undefined, setItem: () => { throw new Error('no room'); } });
    expect(canKeepLater()).toBe(false);
    expect(() => writeJoinLater(kept)).not.toThrow();
  });
});

describe('each step of a sign-up, counted once', () => {
  it('a step is told when it comes on screen, with the step gone on from — and never twice', () => {
    const steps = stepCounter();
    expect(steps.seen({ roleId: 'fleet', step: 'phone' })).toEqual({ role: 'fleet', step: 'phone' });
    expect(steps.seen({ roleId: 'fleet', step: 'phone' })).toBeNull();
    expect(steps.seen({ roleId: 'fleet', step: 'code', country: 'nl' })).toEqual({ role: 'fleet', step: 'code', country: 'NL', after: 'phone' });
    expect(steps.seen({ roleId: 'fleet', step: 'pin', country: 'NL' })).toEqual({ role: 'fleet', step: 'pin', country: 'NL', after: 'code', afterCountry: 'NL' });
    // Back and forward again: nothing new is on screen, so nothing is told.
    expect(steps.seen({ roleId: 'fleet', step: 'code', country: 'NL' })).toBeNull();
    expect(steps.seen({ roleId: 'fleet', step: 'pin', country: 'NL' })).toBeNull();
    // A step skipped (a number that has its PIN goes from the number to the PIN) is neither reached nor passed.
    const known = stepCounter();
    known.seen({ roleId: 'driver', step: 'phone' });
    expect(known.seen({ roleId: 'driver', step: 'pin' })).toEqual({ role: 'driver', step: 'pin', after: 'phone' });
    // Back to the step that was skipped: it is reached now, and going BACK passes nothing.
    expect(known.seen({ roleId: 'driver', step: 'code' })).toEqual({ role: 'driver', step: 'code' });
  });

  it('a step is passed under the country it was reached under, whatever was chosen since — and only a two-letter code is a country', () => {
    const steps = stepCounter();
    steps.seen({ roleId: 'pudo', step: 'phone' });
    // Reached before a country was chosen; chosen on the step; back and forward; then on.
    expect(steps.seen({ roleId: 'pudo', step: 'about', country: '' })).toEqual({ role: 'pudo', step: 'about', after: 'phone' });
    steps.seen({ roleId: 'pudo', step: 'phone', country: 'KE' });
    steps.seen({ roleId: 'pudo', step: 'about', country: 'KE' });
    expect(steps.seen({ roleId: 'pudo', step: 'where', country: 'KE' })).toEqual({ role: 'pudo', step: 'where', country: 'KE', after: 'about' });
    expect(steps.seen({ roleId: 'pudo', step: 'login', country: 'Kenya' })).toEqual({ role: 'pudo', step: 'login', after: 'where', afterCountry: 'KE' });
  });

  it('a path with its own order is counted in that order: who chooses a PIN after they said who they are passed that step (2026-12-30)', () => {
    const order = stepsFor('driver', true);
    const steps = stepCounter();
    expect(order.slice(0, -1).map((step) => steps.seen({ roleId: 'driver', step, steps: order })?.after)).toEqual([undefined, 'phone', 'code', 'about', 'where', 'pin']);
    // Put back at the PIN: every step before it in this order was counted, and the papers after it were not.
    const back = stepCounter();
    back.resumed('driver', 'pin', order);
    for (const step of ['phone', 'code', 'about', 'where', 'pin'] as const) expect([step, back.seen({ roleId: 'driver', step, steps: order })]).toEqual([step, null]);
    expect(back.seen({ roleId: 'driver', step: 'papers', steps: order })).toEqual({ role: 'driver', step: 'papers', after: 'pin' });
  });

  it('another kind of account, or a sign-up left, is a new sign-up; one put back says how far it had come', () => {
    const steps = stepCounter();
    steps.seen({ roleId: 'fleet', step: 'phone' });
    expect(steps.seen({ roleId: 'driver', step: 'phone' })).toEqual({ role: 'driver', step: 'phone' });
    steps.left();
    expect(steps.seen({ roleId: 'driver', step: 'phone' })).toEqual({ role: 'driver', step: 'phone' });

    // Kept at the papers and gone on with later: it starts at the number again, and nothing up to the papers is counted twice.
    const back = stepCounter();
    back.resumed('fleet', 'papers');
    for (const step of ['phone', 'code', 'pin', 'about', 'where', 'papers'] as const) expect([step, back.seen({ roleId: 'fleet', step, country: 'NL' })]).toEqual([step, null]);
    // Past the papers this time: the step it had stopped at is passed, where it is now.
    expect(back.seen({ roleId: 'fleet', step: 'done', country: 'NL' })).toEqual({ role: 'fleet', step: 'done', country: 'NL', after: 'papers', afterCountry: 'NL' });
  });
});

describe('the sign-up, run', () => {
  type App = Awaited<ReturnType<typeof runHomeApp>>;
  let app: App | null = null;
  let told: Array<Record<string, unknown>> = [];
  const serve = () => {
    const server = standInFetch();
    told = [];
    vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
      const url = String(typeof input === 'string' || input instanceof URL ? input : input.url);
      if (url.includes('/v1/sbg/join/steps')) {
        told.push(JSON.parse(String(init?.body ?? '{}')));
        return Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'content-type': 'application/json' } }));
      }
      return server.fetch(input);
    });
  };
  afterEach(async () => {
    await app?.stop();
    app = null;
  });

  it('tells the server each step once, with nothing of the person — and keeps nothing on the phone to do it', async () => {
    serve();
    app = await runHomeApp();
    expect(told).toEqual([]);
    await app.act((a) => a.startJoin('fleet'));
    await app.act((a) => a.setForm({ ...TYPED, nationalId: '27781234', pin: '48261' }));
    await app.act((a) => a.revisit('about'));
    await app.act((a) => a.revisit('phone'));
    await app.act((a) => a.revisit('about'));
    expect(told).toEqual([
      { role: 'fleet', step: 'phone' },
      { role: 'fleet', step: 'about', country: 'NL', after: 'phone' },
    ]);
    // The whole of what was sent: a kind of account, steps and a country.
    expect(JSON.stringify(told)).not.toMatch(/Baadaye|254711|27781234|48261|office@/);
    expect(localStorage.length).toBe(0);
  });

  it('“Finish later” keeps it, leaves the sign-up, and the front page knows; going on starts at the first step, filled in, and is not a second sign-up', async () => {
    serve();
    app = await runHomeApp();
    expect(app.state.later).toBeNull();
    await app.act((a) => a.startJoin('fleet'));
    await app.act((a) => a.setForm({ ...TYPED, nationalId: '27781234', pin: '48261', password: 'hunter22' }));
    await app.act((a) => a.revisit('papers'));
    const before = Date.now();
    await app.act((a) => a.finishLater());
    expect([app.state.screen, app.state.form.displayName, app.state.form.pin]).toEqual(['welcome', '', '']);
    expect(app.state.later).toMatchObject({ roleId: 'fleet' });
    expect(app.state.later!.until - before).toBeGreaterThanOrEqual(JOIN_LATER_MS);
    expect(app.state.later!.until - before).toBeLessThan(JOIN_LATER_MS + 5_000);
    const kept = readJoinLater()!;
    expect([kept.roleId, kept.step, kept.form.displayName, kept.form.phone]).toEqual(['fleet', 'papers', 'Baadaye Haulage', '+254711000401']);
    expect(JSON.stringify(kept)).not.toMatch(/27781234|48261|hunter22/);
    // The tab's own half-hour copy went with the sign-up that was left.
    expect(sessionStorage.getItem('sbg.join.v1')).toBeNull();

    // The page is closed and opened again, days later: read after the first paint, and offered.
    await app.stop();
    app = await runHomeApp();
    expect(app.state.later).toMatchObject({ roleId: 'fleet', until: kept.at + JOIN_LATER_MS });
    expect(app.state.screen).toBe('welcome');
    told = [];
    await app.act((a) => a.goOnLater());
    expect([app.state.screen, app.state.role?.id, app.state.step]).toEqual(['join', 'fleet', 'phone']);
    expect(app.state.form).toMatchObject({ displayName: 'Baadaye Haulage', phone: '+254711000401', country: 'NL', nationalId: '', pin: '', password: '' });
    // Walking back to where they were tells the server nothing; the step after it says the papers were passed.
    await app.act((a) => a.revisit('about'));
    await app.act((a) => a.revisit('papers'));
    expect(told).toEqual([]);
    await app.act((a) => a.revisit('done'));
    expect(told).toEqual([{ role: 'fleet', step: 'done', country: 'NL', after: 'papers', afterCountry: 'NL' }]);
    // Made: nothing is kept any longer, and the front page stops saying so.
    expect([app.state.later, readJoinLater()]).toEqual([null, null]);
  });

  it('a copy past its seven days is removed when the page opens; “Remove what is kept” removes it there and then', async () => {
    serve();
    writeJoinLater({ roleId: 'fleet', step: 'about', form: { displayName: 'Old Haulage' }, at: Date.now() - JOIN_LATER_MS - 1000 });
    app = await runHomeApp();
    expect([app.state.later, readJoinLater()]).toEqual([null, null]);
    await app.act((a) => a.goOnLater());
    expect(app.state.screen).toBe('welcome');

    writeJoinLater({ roleId: 'driver', step: 'about', form: { fullName: 'Amos Example' }, at: Date.now() - DAY });
    await app.stop();
    app = await runHomeApp();
    expect(app.state.later).toMatchObject({ roleId: 'driver' });
    await app.act((a) => a.dropLater());
    expect([app.state.later, readJoinLater()]).toEqual([null, null]);
    // A sign-up of ANOTHER kind made here does not remove a copy kept for this one.
    writeJoinLater({ roleId: 'driver', step: 'about', form: {}, at: Date.now() });
    await app.stop();
    app = await runHomeApp();
    await app.act((a) => a.startJoin('fleet'));
    await app.act((a) => a.revisit('done'));
    expect(app.state.later).toMatchObject({ roleId: 'driver' });
    expect(readJoinLater()).not.toBeNull();
  });
});

describe('on the screens', () => {
  let host: HTMLElement;
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
  });
  const show = async (state: Record<string, unknown>, actions: Record<string, unknown> = {}) => {
    const all = { role: fleet, step: 'papers', form: form({ nationalId: '27781234' }), busy: null, countries: [], countriesState: 'ready', issuedCode: null, points: [], person: null, fleetSignups: null, fleetAnother: false, resendFor: null, fleetSignup: null, error: null, ...state };
    await act(async () => render(<JoinScreen state={all as never} actions={{ setForm: vi.fn(), back: vi.fn(), finishLater: vi.fn(), ...actions } as never} />, host));
    await act(async () => undefined);
  };
  const laterButton = () => host.querySelector('[data-finish-later]') as HTMLButtonElement | null;

  it('the sign-up’s bar has “Finish later” beside Back and Help — four things at most — and a tap keeps and leaves', async () => {
    const finishLater = vi.fn();
    await show({}, { finishLater });
    const bar = host.querySelector('nav.sobar')!;
    expect(laterButton()!.textContent).toBe(t('common.bar.later'));
    expect(bar.querySelectorAll('.bnav__item').length).toBeLessThanOrEqual(4);
    expect(bar.textContent).toContain(t('common.back'));
    await tap(laterButton()!);
    expect(finishLater).toHaveBeenCalledTimes(1);
    // It takes the place All apps has elsewhere: a bar that has All apps never gets it as a fifth thing.
    await act(async () => render(null, host));
    await act(async () => render(<SignedOutBar help={{ open: vi.fn() }} later={vi.fn()} />, host));
    expect(laterButton()).toBeNull();
    await act(async () => render(null, host));
    await act(async () => render(<SignedOutBar help={{ open: vi.fn() }} allApps={false} later={vi.fn()} />, host));
    expect(laterButton()).not.toBeNull();
  });

  it('is not offered over a fleet’s own list, nor where this phone or computer keeps nothing between visits', async () => {
    const mine = [{ did: 'did:glos:f1', companyName: 'Baadaye Haulage', status: 'DRAFT', createdAt: '2026-12-25T09:00:00Z', papersBy: '2027-01-24T09:00:00Z' }];
    await show({ step: 'about', fleetSignups: mine });
    expect(laterButton()).toBeNull();
    await act(async () => render(null, host));
    vi.stubGlobal('localStorage', { getItem: () => null, removeItem: () => undefined, setItem: () => { throw new Error('private window'); } });
    await show({});
    expect(laterButton()).toBeNull();
  });

  it('a fleet waiting for its papers reads the day its sign-up is removed — beside it in its list, and on the screen that says it is kept', async () => {
    const by = '2027-01-24T09:00:00Z';
    const waiting = { did: 'did:glos:f1', companyName: 'Baadaye Haulage', status: 'DRAFT', createdAt: '2026-12-25T09:00:00Z', papersBy: by };
    const checked = { did: 'did:glos:f2', companyName: 'Kilima Logistics', status: 'KYC_PENDING', createdAt: '2026-12-20T09:00:00Z', papersSentAt: '2026-12-20T09:05:00Z' };
    await show({ step: 'about', fleetSignups: [waiting, checked] }, { resendPapers: vi.fn(), signUpAnother: vi.fn() });
    const said = [...host.querySelectorAll('[data-papers-by]')];
    expect(said.map((el) => el.getAttribute('data-papers-by'))).toEqual(['did:glos:f1']);
    expect(said[0].textContent).toBe(t('home.fleet.papersBy', { date: formatDate(by) }));
    expect(said[0].textContent).toContain(formatDate(by));
    // The way to send them is still the button beside it.
    expect(withText(host, 'button', t('home.fleet.mine.send'))).toBeTruthy();

    await act(async () => render(null, host));
    await show({ step: 'done', fleetSignup: waiting }, { restart: vi.fn() });
    expect(host.querySelector('[data-papers-by]')!.textContent).toBe(t('home.fleet.papersBy', { date: formatDate(by) }));
    // Sent with its papers, there is no such day to say.
    await act(async () => render(null, host));
    await show({ step: 'done', fleetSignup: checked }, { restart: vi.fn() });
    expect(host.querySelector('[data-papers-by]')).toBeNull();
  });

  it('the front page says what is kept, until when and what is not — with the way on, and the way to remove it', async () => {
    const onGoOn = vi.fn();
    const onRemove = vi.fn();
    const until = T0 + 7 * DAY;
    await act(async () => render(<LaterBox later={{ roleId: 'fleet', until }} onGoOn={onGoOn} onRemove={onRemove} />, host));
    const box = host.querySelector('[data-later="fleet"]')!;
    expect(box.textContent).toContain(t('home.later.title'));
    expect(box.textContent).toContain(t('home.later.body', { role: roleMeta(fleet, t).labelLower, date: formatDate(until) }));
    expect(t('home.later.body', { role: 'x', date: 'y' })).toMatch(/PIN or password.*codes.*ID number.*photos are not kept/);
    await tap(withText(box, 'button', t('home.later.goOn'))!);
    await tap(withText(box, 'button', t('home.later.remove'))!);
    expect([onGoOn.mock.calls.length, onRemove.mock.calls.length]).toEqual([1, 1]);
    // A kind of account the page no longer has: nothing is drawn.
    await act(async () => render(<LaterBox later={{ roleId: 'astronaut', until }} onGoOn={onGoOn} onRemove={onRemove} />, host));
    expect(host.textContent).toBe('');
  });
});
