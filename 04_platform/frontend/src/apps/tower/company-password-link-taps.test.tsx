// @vitest-environment happy-dom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { runTowerApp, settle, standInServer } from './hookHarness';
import { clearCreds, companyForgot, companyLinkCheck, companyLinkPassword, staffForgot, staffWelcome, staffWelcomeCheck } from './api';
import { passwordTokenFrom, welcomeTokenFrom } from './staff';
import { stamp } from './stamp';
import { CompanyPeopleScreen } from './screens/CompanyPeopleScreen';
import { SignInScreen } from './screens/SignInScreen';
import { WelcomeScreen } from './screens/WelcomeScreen';
import type { TowerActions, TowerState } from './useTowerApp';

/*
 * 2026-12-25 — A COMPANY'S ADMINISTRATOR AND THEIR PASSWORD, tapped through (the owner: "I signed up as staff and registered
 * myself as a company manager for The Netherlands. I didn't see the password so I clicked 'I have it' to see what would
 * happen … I removed myself by revoking and wanted to try again. With no avail. I believe the password can stay until it
 * has been changed by the new member and a forgot password link should be emailed").
 *
 * The box of a new login read a field the server never sent, so it showed an address and nothing beside it. Held here:
 * the box shows the password under the name the server sends it by, and says a link went to the new person's email;
 * their row offers a new link until they have chosen a password; the company's sign-in has "Forgot your password?"; and
 * the link in an email opens the screen where the password is chosen, then the company's sign-in with the address filled.
 */
vi.mock('./api', async (original) => {
  const real = await original<typeof import('./api')>();
  return { ...real, companyForgot: vi.fn(), staffForgot: vi.fn(), companyLinkCheck: vi.fn(), companyLinkPassword: vi.fn(), staffWelcomeCheck: vi.fn(), staffWelcome: vi.fn() };
});

const KE = { entityId: 'ent_ke', name: 'Kilima Logistics', kind: 'sister' as const, jurisdiction: 'KE', currency: 'KES', status: 'active' as const };
const STAFF_WHO = { mode: 'operator', name: 'Amina Otieno', named: true, roles: ['admin'], countries: ['*'] };
const AHEAD = '2099-01-02T09:00:00.000Z';
const LAPSED = '2020-01-02T09:00:00.000Z';
const FIRST_PASSWORD = 'kJ3_x-9Qa7Zp';
const TOKEN = 'kJ3_x-9Qa7ZpL0vT2mN5bR8cWfYhUeGd';
const LINK = `https://console.seebuyget.example/#password=${TOKEN}`;
const row = (over: Record<string, unknown> = {}) => ({ adminId: 'adm_1', name: 'Wanjiru Kamau', email: 'wanjiru@example.test', entityId: 'ent_ke', createdAt: '2026-12-01T08:00:00.000Z', ...over });
const refusal = (code: string, detail: string) => ({ code, status: 400, title: detail, detail, retryable: false });

let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  vi.mocked(companyForgot).mockReset();
  vi.mocked(staffForgot).mockReset();
  vi.mocked(companyLinkCheck).mockReset();
  vi.mocked(companyLinkPassword).mockReset();
  vi.mocked(staffWelcomeCheck).mockReset();
  vi.mocked(staffWelcome).mockReset();
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
});
const text = () => host.textContent ?? '';
const button = (words: string) => [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === words) as HTMLButtonElement | undefined;
const pause = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));
const type = async (input: HTMLInputElement, value: string) => {
  await act(async () => {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
};
const submit = async () => {
  await act(async () => void host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
  await pause();
};

describe('the people of a company: a login just made, and one whose holder has not chosen a password', () => {
  const never = () => new Promise(() => undefined);
  const actionsFor = () =>
    ({
      client: () => ({ api: new Proxy({} as Record<string, unknown>, { get: (o, k: string) => o[k] ?? never }), client: { sbg: { request: never } } }),
      addAdmin: vi.fn(async () => undefined),
      revokeAdmin: vi.fn(async () => undefined),
      dismissNewAdmin: vi.fn(),
      sendAdminLink: vi.fn(async () => undefined),
      dismissAdminLink: vi.fn(),
      go: vi.fn(),
    }) as unknown as TowerActions;
  const stateFor = (over: Record<string, unknown> = {}) =>
    ({ who: STAFF_WHO, entities: [KE], entityId: 'ent_ke', admins: [row()], saveError: null, newAdmin: null, adminLink: null, busyId: null, catalogue: null, ...over }) as unknown as TowerState;
  const draw = async (state: TowerState, actions = actionsFor()) => {
    await act(async () => render(<CompanyPeopleScreen state={state} actions={actions} />, host));
    await pause();
    return actions;
  };

  it('the box shows the password the server sent, says a link went to their email, and is closed by hand', async () => {
    const actions = await draw(stateFor({ newAdmin: row({ temporaryPassword: FIRST_PASSWORD, passwordNotChosen: true, passwordLinkUntil: AHEAD }) }));
    const box = host.querySelector('[data-new-admin]')!;
    expect(box.querySelector('[data-new-admin-password]')?.textContent).toBe(FIRST_PASSWORD);
    expect(box.textContent).toContain('wanjiru@example.test');
    expect(box.querySelector('[data-new-admin-mailed]')?.textContent).toBe(`${t('tower.admins.revealMailed', { email: 'wanjiru@example.test' })} ${t('tower.staff.linkUntil', { when: stamp(AHEAD) })}`);
    expect(box.textContent).toContain(t('tower.admins.revealBody'));
    // Where email leaves, the link is in the email and nowhere on this screen.
    expect(host.querySelector('.twr-reveal__link')).toBeNull();
    await tap(button(t('tower.admins.revealDone')));
    expect(actions.dismissNewAdmin).toHaveBeenCalledTimes(1);
  });

  it('where no email leaves, the link itself is shown beside it — and a box made for another company is not shown here', async () => {
    await draw(stateFor({ newAdmin: row({ temporaryPassword: FIRST_PASSWORD, passwordNotChosen: true, passwordLinkUntil: AHEAD, link: LINK }) }));
    expect(host.querySelector('[data-new-admin] .twr-reveal__link')?.textContent).toBe(LINK);
    expect(text()).toContain(t('tower.staff.invited.sandbox'));
    await act(async () => render(null, host));
    await draw(stateFor({ newAdmin: row({ entityId: 'ent_other', temporaryPassword: FIRST_PASSWORD }), adminLink: { entityId: 'ent_other', name: 'Wanjiru Kamau', email: 'wanjiru@example.test' } }));
    expect(host.querySelector('[data-new-admin]')).toBeNull();
    expect(host.querySelector('[data-admin-link]')).toBeNull();
    expect(text()).not.toContain(FIRST_PASSWORD);
  });

  it('a row whose holder has not chosen a password says so in words, with a new link one tap away', async () => {
    const waiting = row({ passwordNotChosen: true, passwordLinkUntil: AHEAD });
    const settled = row({ adminId: 'adm_2', name: 'Daniel Kiptoo', email: 'daniel@example.test', lastSeenAt: '2026-12-20T08:00:00.000Z' });
    const actions = await draw(stateFor({ admins: [waiting, settled] }));
    const mark = host.querySelector('[data-not-chosen="adm_1"]')!;
    expect(mark.textContent).toContain(t('tower.staff.noPassword'));
    expect(mark.textContent).toContain(t('tower.staff.linkUntil', { when: stamp(AHEAD) }));
    expect(host.querySelector('[data-not-chosen="adm_2"]')).toBeNull();
    const send = [...host.querySelectorAll('button')].filter((b) => (b.textContent ?? '').trim() === t('tower.staff.sendLink'));
    expect(send).toHaveLength(1);
    await tap(send[0]);
    expect(actions.sendAdminLink).toHaveBeenCalledWith('ent_ke', 'adm_1');
    // Its two days passed: said, with the same button.
    await act(async () => render(null, host));
    await draw(stateFor({ admins: [row({ passwordNotChosen: true, passwordLinkUntil: LAPSED })] }));
    expect(host.querySelector('[data-not-chosen="adm_1"]')!.textContent).toContain(t('tower.staff.linkLapsed'));
    expect(button(t('tower.staff.sendLink'))).toBeTruthy();
    // While it is being sent the button answers no second tap.
    await act(async () => render(null, host));
    const busy = await draw(stateFor({ admins: [waiting], busyId: 'link:adm_1' }));
    expect(button(t('tower.staff.sendLink'))!.disabled).toBe(true);
    await tap(button(t('tower.staff.sendLink')));
    expect(busy.sendAdminLink).not.toHaveBeenCalled();
  });

  it('a new link sent is said until it is closed: to whose address, and that the one before stopped working', async () => {
    const actions = await draw(stateFor({ admins: [row({ passwordNotChosen: true, passwordLinkUntil: AHEAD })], adminLink: { entityId: 'ent_ke', name: 'Wanjiru Kamau', email: 'wanjiru@example.test' } }));
    const box = host.querySelector('[data-admin-link]')!;
    expect(box.textContent).toContain(t('tower.admins.linkSent.title', { name: 'Wanjiru Kamau' }));
    expect(box.textContent).toContain(t('tower.admins.linkSent.body', { email: 'wanjiru@example.test' }));
    expect(box.querySelector('.twr-reveal__link')).toBeNull();
    await tap([...box.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === t('common.close')));
    expect(actions.dismissAdminLink).toHaveBeenCalledTimes(1);
  });
});

describe('the console’s own hook: the password as the server names it, and a new link', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
  });
  afterEach(() => {
    clearCreds();
    vi.unstubAllGlobals();
  });
  const made = row({ adminId: 'adm_9', name: 'Daniel Kiptoo', email: 'daniel@example.test', passwordNotChosen: true, passwordLinkUntil: AHEAD });
  const server = (over: Record<string, unknown> = {}) =>
    standInServer({
      entities: { data: [KE] },
      pricing: (id: string) => ({ data: { entityId: id, name: id, kind: 'sister', currency: 'KES', lanes: [] } }),
      rateImpact: { data: null },
      admins: { data: { items: [made] } },
      books: (id: string) => ({ data: { entityId: id, integrity: { balanced: true, drift: 0 }, coverage: { currency: 'KES', held: 1, lent: 0, owed: 0, cover: 1 } } }),
      payouts: { data: { items: [] } },
      funding: { data: { items: [], unmatched: [], held: [] } },
      finance: { data: { floats: [], todayFees: [], recentLedger: [] } },
      createAdmin: { data: { ...made, temporaryPassword: FIRST_PASSWORD } },
      sendAdminLink: { data: made },
      ...over,
    } as never);

  it('a login made: the password is kept as `temporaryPassword` and is on the page — the box was empty before', async () => {
    const s = server();
    const app = await runTowerApp(s);
    await settle();
    await app.act((a) => a.enterCompany('ent_ke', 'copeople'));
    await settle();
    await app.act((a) => a.addAdmin('ent_ke', 'daniel@example.test', 'Daniel Kiptoo'));
    await settle();
    expect(s.called('createAdmin')).toEqual([['ent_ke', { email: 'daniel@example.test', name: 'Daniel Kiptoo' }]]);
    expect(app.state.newAdmin).toMatchObject({ adminId: 'adm_9', temporaryPassword: FIRST_PASSWORD, passwordLinkUntil: AHEAD });
    await act(async () => render(<CompanyPeopleScreen state={app.state} actions={app.actions} />, host));
    await pause();
    expect(host.querySelector('[data-new-admin-password]')?.textContent).toBe(FIRST_PASSWORD);
    await app.stop();
  });

  it('a new link: asked of the server for that login, said with its address, and the list read again', async () => {
    const s = server();
    const app = await runTowerApp(s);
    await settle();
    await app.act((a) => a.enterCompany('ent_ke', 'copeople'));
    await settle();
    s.clear();
    await app.act((a) => a.sendAdminLink('ent_ke', 'adm_9'));
    await settle();
    expect(s.called('sendAdminLink')).toEqual([['ent_ke', 'adm_9']]);
    expect(app.state.adminLink).toEqual({ entityId: 'ent_ke', name: 'Daniel Kiptoo', email: 'daniel@example.test' });
    expect(s.called('admins')).toEqual([['ent_ke']]);
    expect(app.state.busyId).toBeNull();
    await app.act((a) => a.dismissAdminLink());
    expect(app.state.adminLink).toBeNull();
    await app.stop();
  });

  it('where no email leaves the link is kept to show; a refusal is said and nothing is claimed sent', async () => {
    const sandbox = server({ sendAdminLink: { data: { ...made, link: LINK } } });
    const app = await runTowerApp(sandbox);
    await settle();
    await app.act((a) => a.sendAdminLink('ent_ke', 'adm_9'));
    await settle();
    expect(app.state.adminLink).toEqual({ entityId: 'ent_ke', name: 'Daniel Kiptoo', email: 'daniel@example.test', link: LINK });
    await app.stop();
    clearCreds();
    const refused = server({ sendAdminLink: { error: refusal('INVALID_STATE', 'Daniel Kiptoo has chosen a password of their own.') } });
    const again = await runTowerApp(refused);
    await settle();
    await again.act((a) => a.sendAdminLink('ent_ke', 'adm_9'));
    await settle();
    expect(again.state.adminLink).toBeNull();
    expect(again.state.saveError).toMatchObject({ code: 'INVALID_STATE' });
    expect(again.state.busyId).toBeNull();
    await again.stop();
  });
});

describe('the sign-in: “Forgot your password?” at the company’s door', () => {
  const actionsFor = () => ({ signInAsCompany: vi.fn(async () => undefined), signInAsStaff: vi.fn(async () => undefined), signIn: vi.fn(async () => undefined), cancelStaffStep: vi.fn() }) as unknown as TowerActions;
  const draw = async (props: { startAs?: 'staff' | 'company'; companyWelcomed?: string | null; error?: string | null; staffStep?: TowerState['staffStep'] } = {}, actions = actionsFor()) => {
    await act(async () => render(<SignInScreen actions={actions} state={{ staffStep: props.staffStep ?? null, signInNote: null }} error={props.error ?? null} busy={false} startAs={props.startAs} companyWelcomed={props.companyWelcomed} />, host));
    await pause();
    return actions;
  };
  const emailBox = () => host.querySelector<HTMLInputElement>('input[type="email"]')!;

  it('is under both forms, once each, and not while the setup key is asked for', async () => {
    await draw();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.staffTitle'));
    expect(host.querySelectorAll('[data-forgot]')).toHaveLength(1);
    await tap(button(t('tower.signIn.setupLink')));
    expect(host.querySelector('[data-forgot]')).toBeNull();
    await tap(button(t('tower.signIn.backToAccounts')));
    await tap(button(t('tower.signIn.asCompany')));
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.companyTitle'));
    expect(host.querySelector('[data-forgot]')?.textContent?.trim()).toBe(t('account.byEmail.forgot'));
  });

  it('asks for the address, with the one typed already there, and says the same whatever it was', async () => {
    vi.mocked(companyForgot).mockResolvedValue({ data: { ok: true }, error: null } as never);
    const actions = await draw({ startAs: 'company' });
    await type(emailBox(), 'wanjiru@example.test');
    await tap(host.querySelector('[data-forgot]'));
    // A wrong-password line from a moment ago is cleared: it is not about what is asked next.
    expect(actions.cancelStaffStep).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-forgot-form] h1')?.textContent).toBe(t('tower.forgot.title'));
    expect(text()).toContain(t('tower.forgot.lede'));
    expect(text()).toContain(t('tower.forgot.otherDoor', { other: t('tower.signIn.asStaff') }));
    expect(emailBox().value).toBe('wanjiru@example.test');
    expect(host.querySelector('input[type="password"]')).toBeNull();
    // Nothing that is an address: said here, and the server is not asked.
    await type(emailBox(), '  ');
    await submit();
    expect(host.querySelector('.cerr')?.textContent).toBe(t('tower.forgot.needEmail'));
    expect(companyForgot).not.toHaveBeenCalled();
    await type(emailBox(), '  Wanjiru@Example.test ');
    await submit();
    expect(vi.mocked(companyForgot).mock.calls).toEqual([['Wanjiru@Example.test']]);
    expect(staffForgot).not.toHaveBeenCalled();
    const sent = host.querySelector('[data-forgot-sent]')!;
    expect(sent.querySelector('h1')?.textContent).toBe(t('tower.forgot.sentTitle'));
    expect(sent.textContent).toContain(t('tower.forgot.sent', { email: 'Wanjiru@Example.test' }));
    expect(sent.textContent).toContain(t('tower.forgot.sentHint'));
    // Back at the sign-in: the form, with the way to ask again.
    await tap(button(t('tower.welcome.toSignIn')));
    expect(host.querySelector('[data-forgot-sent]')).toBeNull();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.companyTitle'));
    expect(host.querySelector('[data-forgot]')).toBeTruthy();
    expect(actions.signInAsCompany).not.toHaveBeenCalled();
  });

  it('a member of staff’s goes to the staff door, never to the company’s', async () => {
    vi.mocked(staffForgot).mockResolvedValue({ data: { ok: true }, error: null } as never);
    const actions = await draw();
    await type(emailBox(), 'chloe@sbg.test');
    await tap(host.querySelector('[data-forgot]'));
    expect(actions.cancelStaffStep).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-forgot-form] h1')?.textContent).toBe(t('tower.forgot.title'));
    expect(emailBox().value).toBe('chloe@sbg.test');
    expect(text()).toContain(t('tower.forgot.otherDoor', { other: t('tower.signIn.asCompany') }));
    await submit();
    expect(vi.mocked(staffForgot).mock.calls).toEqual([['chloe@sbg.test']]);
    expect(companyForgot).not.toHaveBeenCalled();
    expect(host.querySelector('[data-forgot-sent]')?.textContent).toContain(t('tower.forgot.sent', { email: 'chloe@sbg.test' }));
    await tap(button(t('tower.welcome.toSignIn')));
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.staffTitle'));
    expect(actions.signInAsStaff).not.toHaveBeenCalled();
  });

  it('is not offered while the authenticator’s code is asked: the password was right', async () => {
    await draw({ staffStep: { kind: 'code' } });
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.twoStep.codeTitle'));
    expect(host.querySelector('[data-forgot]')).toBeNull();
  });

  it('a refusal of the door itself (asked too often) is said, and nothing is claimed sent', async () => {
    vi.mocked(companyForgot).mockResolvedValue({ data: null, error: refusal('RATE_LIMITED', 'Too many tries from here. Wait a quarter of an hour.') } as never);
    await draw({ startAs: 'company' });
    await tap(host.querySelector('[data-forgot]'));
    await type(emailBox(), 'wanjiru@example.test');
    await submit();
    expect(host.querySelector('[data-forgot-sent]')).toBeNull();
    expect(host.querySelector('.cerr')?.textContent).toBeTruthy();
    expect(host.querySelector('[data-forgot-form]')).toBeTruthy();
  });

  it('whoever came by a company’s link lands on the company’s door, their address filled in once the password is chosen', async () => {
    await draw({ startAs: 'company', companyWelcomed: 'wanjiru@example.test' });
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.companyTitle'));
    expect(host.querySelector('[data-company-welcomed]')?.textContent).toBe(t('tower.welcome.done'));
    expect(emailBox().value).toBe('wanjiru@example.test');
    // By a dead link: the company's door, and nothing claimed.
    await act(async () => render(null, host));
    await draw({ startAs: 'company' });
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.companyTitle'));
    expect(host.querySelector('[data-company-welcomed]')).toBeNull();
    expect(emailBox().value).toBe('');
  });
});

describe('the link in the email: a company’s administrator chooses their password', () => {
  const who = { email: 'wanjiru@example.test', name: 'Wanjiru Kamau', company: 'Kilima Logistics' };
  const draw = async (kind?: 'staff' | 'company') => {
    const onDone = vi.fn();
    const onLeave = vi.fn();
    await act(async () => render(<WelcomeScreen token={TOKEN} onDone={onDone} onLeave={onLeave} kind={kind} />, host));
    await pause();
    return { onDone, onLeave };
  };
  const passwords = () => [...host.querySelectorAll<HTMLInputElement>('input[type="password"]')];

  it('a first link: whose sign-in and for which company, then the password, then on to the sign-in with the address', async () => {
    vi.mocked(companyLinkCheck).mockResolvedValue({ data: { ...who, first: true }, error: null } as never);
    vi.mocked(companyLinkPassword).mockResolvedValue({ data: { ok: true, email: 'wanjiru@example.test' }, error: null } as never);
    const { onDone } = await draw('company');
    expect(vi.mocked(companyLinkCheck).mock.calls).toEqual([[TOKEN]]);
    expect(staffWelcomeCheck).not.toHaveBeenCalled();
    expect(host.querySelector('[data-choose-password="company"]')).toBeTruthy();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.welcome.title'));
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.welcome.ledeCompany', { name: 'Wanjiru Kamau', company: 'Kilima Logistics' }));
    expect(text()).toContain('wanjiru@example.test');
    // Too short, and not the same twice: said before the server is asked.
    await type(passwords()[0], 'short');
    await type(passwords()[1], 'short');
    await submit();
    expect(host.querySelector('.cerr')?.textContent).toBe(t('tower.welcome.needTen'));
    expect(companyLinkPassword).not.toHaveBeenCalled();
    await type(passwords()[0], 'a-much-longer-one');
    await type(passwords()[1], 'a-much-longer-one');
    await submit();
    expect(vi.mocked(companyLinkPassword).mock.calls).toEqual([[TOKEN, 'a-much-longer-one']]);
    expect(staffWelcome).not.toHaveBeenCalled();
    expect(onDone).toHaveBeenCalledWith('wanjiru@example.test');
  });

  it('a link asked for with “Forgot your password?”: a NEW password, and what happens to the old one', async () => {
    vi.mocked(companyLinkCheck).mockResolvedValue({ data: { ...who, first: false }, error: null } as never);
    await draw('company');
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.welcome.titleNew'));
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.welcome.ledeForgot', { name: 'Wanjiru Kamau', company: 'Kilima Logistics' }));
  });

  it('a link used or lapsed says so in the reader’s words, and leads to the sign-in — where a new one is asked for', async () => {
    vi.mocked(companyLinkCheck).mockResolvedValue({ data: null, error: refusal('WINDOW_EXPIRED', 'This link has been used, or it has lapsed.') } as never);
    const { onLeave } = await draw('company');
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.welcome.deadTitle'));
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.welcome.dead'));
    expect(passwords()).toHaveLength(0);
    await tap(button(t('tower.welcome.toSignIn')));
    expect(onLeave).toHaveBeenCalledTimes(1);
  });

  it('spent while the password was being typed: the same words; a password the server will not take leaves the link working', async () => {
    vi.mocked(companyLinkCheck).mockResolvedValue({ data: { ...who, first: true }, error: null } as never);
    vi.mocked(companyLinkPassword).mockResolvedValueOnce({ data: null, error: refusal('PASSWORD_GUESSABLE', 'That password is too easy to guess.') } as never);
    const { onDone } = await draw('company');
    await type(passwords()[0], 'wanjiru-kamau-1');
    await type(passwords()[1], 'wanjiru-kamau-1');
    await submit();
    expect(host.querySelector('.cerr')?.textContent).toBeTruthy();
    expect(passwords()).toHaveLength(2);
    vi.mocked(companyLinkPassword).mockResolvedValueOnce({ data: null, error: refusal('WINDOW_EXPIRED', 'This link has been used, or it has lapsed.') } as never);
    await submit();
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.welcome.dead'));
    expect(passwords()).toHaveLength(0);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('a member of staff’s link is asked of the staff door as before, never of the company’s', async () => {
    vi.mocked(staffWelcomeCheck).mockResolvedValue({ data: { email: 'chloe@sbg.test', name: 'Chloe Wanjiru', first: true }, error: null } as never);
    await draw();
    expect(vi.mocked(staffWelcomeCheck).mock.calls).toEqual([[TOKEN]]);
    expect(companyLinkCheck).not.toHaveBeenCalled();
    expect(host.querySelector('[data-choose-password="staff"]')).toBeTruthy();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.welcome.title'));
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.welcome.lede', { name: 'Chloe Wanjiru' }));
  });

  it('a member of staff who forgot theirs is told what changes, and that the authenticator stays', async () => {
    vi.mocked(staffWelcomeCheck).mockResolvedValue({ data: { email: 'chloe@sbg.test', name: 'Chloe Wanjiru', first: false }, error: null } as never);
    await draw();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.welcome.titleNew'));
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.welcome.ledeForgotStaff', { name: 'Chloe Wanjiru' }));
  });

  it('a staff link that no longer works is said in the reader’s language, with where a new one is asked for', async () => {
    vi.mocked(staffWelcomeCheck).mockResolvedValue({ data: null, error: refusal('WINDOW_EXPIRED', 'The server’s own words.') } as never);
    await draw();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.welcome.deadTitle'));
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.welcome.dead'));
  });
});

describe('the token off a company administrator’s link', () => {
  it('is read off the address only when it is one: after the #, a token and nothing else', () => {
    expect(passwordTokenFrom(`#password=${TOKEN}`)).toBe(TOKEN);
    expect(passwordTokenFrom(` #password=${TOKEN} `)).toBe(TOKEN);
    for (const not of ['', undefined, '#', '#password=', '#password=short', `#other=${TOKEN}`, `#password=${TOKEN}&x=1`, `#password=${TOKEN}/../x`, `password=${TOKEN}`]) expect([not, passwordTokenFrom(not)]).toEqual([not, null]);
  });

  it('a staff link and a company link never open each other’s screen', () => {
    expect(passwordTokenFrom(`#welcome=${TOKEN}`)).toBeNull();
    expect(welcomeTokenFrom(`#password=${TOKEN}`)).toBeNull();
  });
});

describe('the whole console, opened by the link in an email', () => {
  const who = { email: 'wanjiru@example.test', name: 'Wanjiru Kamau', company: 'Kilima Logistics' };
  // 2027-01-01 — reading every screen of the console takes longer than one test may: it is done before the first, and not on its clock.
  beforeAll(async () => void (await import('./app')), 60_000);
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    clearCreds();
  });
  afterEach(() => {
    history.replaceState(null, '', '/');
    vi.unstubAllGlobals();
  });
  const open = async (hash: string) => {
    history.replaceState(null, '', `/${hash}`);
    const { App } = await import('./app');
    await act(async () => render(<App />, host));
    await pause();
  };
  const passwords = () => [...host.querySelectorAll<HTMLInputElement>('input[type="password"]')];

  it('a company administrator’s link: the password is chosen first, then the company’s sign-in with the address filled — and the token has left the address bar', async () => {
    vi.mocked(companyLinkCheck).mockResolvedValue({ data: { ...who, first: true }, error: null } as never);
    vi.mocked(companyLinkPassword).mockResolvedValue({ data: { ok: true, email: 'wanjiru@example.test' }, error: null } as never);
    await open(`#password=${TOKEN}`);
    expect(host.querySelector('[data-choose-password="company"]')).toBeTruthy();
    expect(vi.mocked(companyLinkCheck).mock.calls).toEqual([[TOKEN]]);
    expect(staffWelcomeCheck).not.toHaveBeenCalled();
    await type(passwords()[0], 'a-much-longer-one');
    await type(passwords()[1], 'a-much-longer-one');
    await submit();
    expect(vi.mocked(companyLinkPassword).mock.calls).toEqual([[TOKEN, 'a-much-longer-one']]);
    expect(location.hash).toBe('');
    expect(host.querySelector('[data-choose-password]')).toBeNull();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.companyTitle'));
    expect(host.querySelector('[data-company-welcomed]')?.textContent).toBe(t('tower.welcome.done'));
    expect(host.querySelector<HTMLInputElement>('input[type="email"]')!.value).toBe('wanjiru@example.test');
  });

  it('a link used or lapsed: said, and “Go to sign-in” lands on the company’s door, where a new one is asked for', async () => {
    vi.mocked(companyLinkCheck).mockResolvedValue({ data: null, error: refusal('WINDOW_EXPIRED', 'This link has been used, or it has lapsed.') } as never);
    await open(`#password=${TOKEN}`);
    expect(host.querySelector('.cons__lede')?.textContent).toBe(t('tower.welcome.dead'));
    await tap(button(t('tower.welcome.toSignIn')));
    expect(location.hash).toBe('');
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.companyTitle'));
    expect(host.querySelector('[data-company-welcomed]')).toBeNull();
    expect(host.querySelector('[data-forgot]')).toBeTruthy();
  });

  it('a member of staff’s link opens the staff screen as before, and their sign-in after it', async () => {
    vi.mocked(staffWelcomeCheck).mockResolvedValue({ data: { email: 'chloe@sbg.test', name: 'Chloe Wanjiru', first: true, code: true }, error: null } as never);
    vi.mocked(staffWelcome).mockResolvedValue({ data: { ok: true, email: 'chloe@sbg.test' }, error: null } as never);
    await open(`#welcome=${TOKEN}`);
    expect(host.querySelector('[data-choose-password="staff"]')).toBeTruthy();
    expect(companyLinkCheck).not.toHaveBeenCalled();
    await type(passwords()[0], 'a-much-longer-one');
    await type(passwords()[1], 'a-much-longer-one');
    // 2027-01-01 — not without the digits a colleague told them, nor without their name under what everybody on staff promises.
    await submit();
    expect(staffWelcome).not.toHaveBeenCalled();
    await type(host.querySelector('#welcome-code')!, '123 456');
    await type(host.querySelector('#welcome-name')!, 'Chloe Wanjiru');
    await submit();
    expect(vi.mocked(staffWelcome).mock.calls).toEqual([[TOKEN, 'a-much-longer-one', { code: '123456', signedAs: 'Chloe Wanjiru' }]]);
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.staffTitle'));
    expect(host.querySelector('[data-forgot]')).toBeTruthy();
    expect(host.querySelector<HTMLInputElement>('input[type="email"]')!.value).toBe('chloe@sbg.test');
  });

  it('a link pasted into a tab where the console is open already: the page is not loaded again, and the screen for it comes all the same', async () => {
    vi.mocked(staffWelcomeCheck).mockResolvedValue({ data: { email: 'chloe@sbg.test', name: 'Chloe Wanjiru', first: true, code: true }, error: null } as never);
    await open('');
    expect(host.querySelector('[data-choose-password]')).toBeNull();
    await act(async () => {
      history.replaceState(null, '', `/#welcome=${TOKEN}`);
      window.dispatchEvent(new Event('hashchange'));
    });
    await pause();
    expect(host.querySelector('[data-choose-password="staff"]')).toBeTruthy();
  });

  it('an address with no link in it opens the sign-in, on the staff door', async () => {
    await open('');
    expect(host.querySelector('[data-choose-password]')).toBeNull();
    expect(host.querySelector('h1')?.textContent).toBe(t('tower.signIn.staffTitle'));
  });
});
