import {
  createNotificationsApi,
  createSeededClient,
  createOperatorApi,
  makeConfig,
  publicRequest,
  type AppClient,
  type NotificationsApi,
  type OperatorApi,
  type Result,
  type SbgConfig,
} from '../../lib/sbg';

const APP_VERSION = '1.0.0';

/**
 * The console's session lives in sessionStorage, and that is the whole security model of this screen.
 *
 * What is kept is the SESSION, never the secret behind it. A password or the setup key is typed by a person, and
 * offered to the browser's own password manager to keep (the user, 2026-10-22) — the console keeps neither: it signs
 * in once, holds the token that sign-in returned (a working shift, this tab only), and when that ends it asks again.
 * Close the tab and this console is signed out.
 */
const CREDS_KEY = 'sbg:tower:creds';
const TOKEN_KEY = 'sbg:tower:token';

/**
 * WHO IS SIGNED IN — and they are two genuinely different kinds of caller, not two skins on one.
 *
 * NETWORK STAFF hold one shared operator key. It reaches everything, and it cannot say who is holding
 * it, which is why that mode asks for a name and says plainly that the name is not verified.
 *
 * A COMPANY's administrator has an account of their own. The token carries the company they administer
 * AND their name, established at login — so what they change is recorded against a person the network
 * actually authenticated, and they reach their own company and nothing else. A sister's admin sees its
 * own terms; the group's sees the group and every sister under it.
 */
export type TowerMode = 'operator' | 'company' | 'staff';

export interface OperatorCreds {
  mode: 'operator';
  /** Who is at the keyboard. Recorded beside every decision; NOT verified — see the sign-in screen. The key itself is never kept. */
  name: string;
}

/** A company's administrator. Their password is never kept: the token is the session. */
export interface CompanyCreds {
  mode: 'company';
  email: string;
}

/**
 * A member of NETWORK STAFF with an account of their own: operator rights, and a name the network established —
 * so a decision that needs two people really takes two. The shared key (`OperatorCreds`) stays for creating the
 * first of these accounts and for scripts.
 *
 * NO PASSWORD IS KEPT. Staff sign in with a password AND a code from an authenticator app, and a code is good for
 * half a minute — so the console could not sign itself back in with what it kept even if it kept it. The session
 * token is what lasts (a working shift, this tab only); when it ends, the person signs in again.
 */
export interface StaffCreds {
  mode: 'staff';
  email: string;
}

export type TowerCreds = OperatorCreds | CompanyCreds | StaffCreds;

/** What a staff login answers with when it signs somebody in. */
export interface StaffLogin {
  operatorId: string;
  email: string;
  name: string;
  /** Whether this account signs in with an authenticator code as well. */
  twoStep: boolean;
  /** Round 38 — the roles they hold: support, vetting, money, admin. What the console offers follows them. */
  roles: string[];
  token: { access_token: string; expires_in?: number };
}

/** What an authenticator app needs: the secret to type, and the same as a URI for the QR code. */
export interface TwoStepSetup {
  secret: string;
  uri: string;
}

/** Where two-step sign-in is required and not set up yet: no token — a secret to scan, and the first code signs in. */
export interface StaffSetupNeeded {
  operatorId: string;
  email: string;
  name: string;
  setup: TwoStepSetup;
}

/** A staff account as the console lists it. */
export interface StaffRow {
  operatorId: string;
  email: string;
  name: string;
  createdAt: string;
  lastSeenAt?: string;
  passwordChangedAt?: string;
  /** Signs in with an authenticator code as well as the password. */
  twoStep?: boolean;
  /** Round 38 — the roles they hold: support, vetting, money, admin. */
  roles?: string[];
  /** 2026-11-01 — the countries they work in, or `*` for every country. */
  countries?: string[];
  /** A reset of their two-step sign-in, asked for by this member of staff, waiting for a second. */
  twoStepResetAskedBy?: string;
  /** They have not chosen a password yet: until when the link in their email works (it may be past). */
  passwordLinkUntil?: string;
  /** The setup key asked to take this sign-in away: from when it can finish, unless a member of staff stops it. */
  removalFrom?: string;
  /** 2027-01-01 — the request it came from, and what whoever asked said of who they are and how we know them. */
  proposalId?: string;
  from?: string;
  askedBy?: string;
  approvedBy?: string;
  /** While no password is chosen: when the link was last sent, and the six digits a colleague tells them. */
  passwordLinkSentAt?: string;
  joinCode?: string;
  /** The code was typed wrong too often: the link is closed until a new one is sent. */
  joinCodeSpent?: boolean;
  firstInAt?: string;
  /** When they promised to keep what they see here to themselves, and the name they typed for it. */
  promisedAt?: string;
  promisedAs?: string;
}

/** What a second person's approval, or a link sent again, answers: whether the email went. Never a password — there is none. */
export interface StaffInvited extends StaffRow {
  sent: boolean;
  /** In a sandbox only, where no email leaves: the link that was written. */
  link?: string;
}

/** What a company login answers with — the person, and the company they administer. */
export interface EntityAdminLogin {
  adminId: string;
  email: string;
  name: string;
  entityId: string;
  token: { access_token: string; expires_in?: number };
}

export function towerConfig(): SbgConfig {
  return makeConfig('tower', APP_VERSION);
}

/* -------------------------------------------------------------------- auth -- */

/**
 * Mint an operator token — `POST /v1/auth/token` with `role: 'operator'`, the trusted-caller grant.
 *
 * This is the path the backend describes as "ops via script/curl … the client secret is the operator
 * trust boundary until a real ops console exists". This is that console, and it does not improve on the
 * boundary: it is still one shared key, so the token proves that SOMEBODY with the operator credential
 * is acting, and the name typed beside it is what says who. Real per-person operator accounts are a
 * slice of their own, and until they exist this screen says so out loud rather than implying otherwise.
 */
export function mintOperatorToken(key: string): Promise<Result<{ access_token: string; expires_in?: number }>> {
  return publicRequest(towerConfig(), '/v1/auth/token', { body: { role: 'operator', clientSecret: key } });
}

/** A company administrator signs in. @Public, like every other login: it cannot require what it issues. */
/** A company administrator changes their own password, proven with the current one. */
export function changeCompanyPassword(email: string, password: string, newPassword: string): Promise<Result<{ ok: true }>> {
  return publicRequest<{ ok: true }>(towerConfig(), '/v1/sbg/entities/admins/password', { body: { email, password, newPassword } });
}

/** A member of network staff signs in: the password, and — once asked for — the authenticator's code. */
export function staffLogin(email: string, password: string, code?: string): Promise<Result<StaffLogin | StaffSetupNeeded>> {
  return publicRequest<StaffLogin | StaffSetupNeeded>(towerConfig(), '/v1/sbg/operators/login', { body: { email, password, ...(code ? { code } : {}) } });
}

/** The signed-in member of staff's own account. */
export function myStaffAccount(client: TowerClient): Promise<Result<StaffRow>> {
  return client.client.sbg.request((raw) => raw.GET('/v1/sbg/operators/me' as never, {} as never) as never) as Promise<Result<StaffRow>>;
}

/** Who a company sign-in is, read off the token: asked when a tab comes back, instead of signing in again. */
export function myCompanyAccount(client: TowerClient): Promise<Result<{ name: string; entityId: string }>> {
  return client.client.sbg.request((raw) => raw.GET('/v1/sbg/entities/admins/me' as never, {} as never) as never) as Promise<Result<{ name: string; entityId: string }>>;
}

/** Set up two-step sign-in from Settings: a secret to scan. */
export function startTwoStep(client: TowerClient): Promise<Result<TwoStepSetup>> {
  return client.client.sbg.request((raw) => raw.POST('/v1/sbg/operators/me/two-step' as never, {} as never) as never) as Promise<Result<TwoStepSetup>>;
}

/** The first code from the app turns it on. */
export function confirmTwoStep(client: TowerClient, code: string): Promise<Result<StaffRow>> {
  return client.client.sbg.request((raw) => raw.POST('/v1/sbg/operators/me/two-step/confirm' as never, { body: { code } } as never) as never) as Promise<Result<StaffRow>>;
}

/** Ask for — or, as a second member of staff, complete — the reset of somebody's two-step sign-in. */
export function resetTwoStep(client: TowerClient, operatorId: string): Promise<Result<StaffRow>> {
  return client.client.sbg.request((raw) => raw.POST(`/v1/sbg/operators/${encodeURIComponent(operatorId)}/two-step/reset` as never, {} as never) as never) as Promise<Result<StaffRow>>;
}

/** 2026-11-09 — SeeBuyGet's own GS1 prefix as the server has it, and the location numbers (GLN) given under it. */
export interface OurGs1Status {
  prefix?: string;
  used: number;
  capacity: number;
  live: number;
  full?: boolean;
}

export function ourGs1(client: TowerClient): Promise<Result<OurGs1Status>> {
  return client.client.sbg.request((raw) => raw.GET('/v1/sbg/gs1/ours' as never, {} as never) as never) as Promise<Result<OurGs1Status>>;
}

/** What the console says of our prefix: not set, how many numbers are used of how many, or none left. */
export function ourGs1Line(s: OurGs1Status | null, t: (key: 'tower.network.gs1.none' | 'tower.network.gs1.set' | 'tower.network.gs1.full', vars?: Record<string, string | number>) => string): string {
  if (!s) return '';
  if (!s.prefix) return t('tower.network.gs1.none');
  return t(s.full ? 'tower.network.gs1.full' : 'tower.network.gs1.set', { prefix: s.prefix, used: s.used, capacity: s.capacity, live: s.live });
}

/** A member of network staff changes their own password, proven with the current one. */
export function changeStaffPassword(email: string, password: string, newPassword: string): Promise<Result<{ ok: true }>> {
  return publicRequest<{ ok: true }>(towerConfig(), '/v1/sbg/operators/password', { body: { email, password, newPassword } });
}

export function companyLogin(email: string, password: string): Promise<Result<EntityAdminLogin>> {
  return publicRequest<EntityAdminLogin>(towerConfig(), '/v1/sbg/entities/admins/login', { body: { email, password } });
}

/* ------------------------------------------------------------------ client -- */

export interface TowerClient {
  api: OperatorApi;
  client: AppClient;
  /** Hand the session the token a sign-in returned. */
  seed: (token: { access_token: string; expires_in?: number }) => Promise<void>;
}

/**
 * One kind of session for every way in: the token a sign-in returned (a working shift), held for this tab. No mode
 * keeps what it signed in with — a staff code lasts half a minute anyway, and a password or the setup key is the
 * browser's password manager's to keep, not this page's. When the token ends, every call says "sign in again" and the
 * shell goes back to the sign-in screen.
 */
export function createTowerClient(): TowerClient {
  const seeded = createSeededClient(towerConfig(), TOKEN_KEY);
  return { api: createOperatorApi(seeded.sbg), client: seeded, seed: (token) => seeded.seed({ access_token: token.access_token, expires_in: token.expires_in ?? 3600 }) };
}

/* ------------------------------------------------------------------- creds -- */

export function readCreds(): TowerCreds | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(CREDS_KEY);
    if (!raw) return null;
    // Read as a loose shape rather than a union: what came out of storage is whatever was put there,
    // possibly by an older build, and narrowing happens below where the fields are actually checked.
    const parsed = JSON.parse(raw) as { mode?: string; name?: string; key?: string; email?: string; password?: string };
    // Who, never how: an entry an older build wrote with a password or the key in it is read for the email or the name
    // only, and written back without the secret, so it does not sit in this tab a moment longer.
    const creds: TowerCreds | null =
      parsed?.mode === 'company' ? (parsed.email ? { mode: 'company', email: parsed.email } : null)
      : parsed?.mode === 'staff' ? (parsed.email ? { mode: 'staff', email: parsed.email } : null)
      // A stored shape from before there were modes reads as the operator one, which is what it was.
      : parsed?.name ? { mode: 'operator', name: parsed.name }
      : null;
    if (creds && (parsed.password !== undefined || parsed.key !== undefined)) saveCreds(creds);
    return creds;
  } catch {
    return null;
  }
}

export function saveCreds(creds: TowerCreds): void {
  try {
    globalThis.sessionStorage?.setItem(CREDS_KEY, JSON.stringify(creds));
  } catch {
    /* storage locked down — the console still works, it just will not survive a reload */
  }
}

/** Sign-out drops BOTH the credential and the bearer it minted. Either one left behind is a way back in. */
export function clearCreds(): void {
  try {
    globalThis.sessionStorage?.removeItem(CREDS_KEY);
    globalThis.sessionStorage?.removeItem(TOKEN_KEY);
  } catch {
    /* nothing was stored in the first place */
  }
}

/** Whose link is this? Asked before "choose your password" is shown. @Public: the link is all the caller has. */
export function staffWelcomeCheck(token: string): Promise<Result<{ email: string; name: string; first: boolean; /** 2027-01-01 — six digits a colleague tells them are asked beside it. */ code: boolean }>> {
  return publicRequest<{ email: string; name: string; first: boolean; code: boolean }>(towerConfig(), '/v1/sbg/operators/welcome/check', { body: { token } });
}

/** A member of staff chooses their own password, proven by the link they were emailed: the first, or a new one. It works once. */
export function staffWelcome(token: string, password: string, own: { code?: string; signedAs?: string } = {}): Promise<Result<{ ok: true; email: string }>> {
  return publicRequest<{ ok: true; email: string }>(towerConfig(), '/v1/sbg/operators/welcome', { body: { token, password, ...own } });
}

/** 2027-01-01 — somebody on staff from before it was asked promises to keep what they see here to themselves: their name, once. */
export function promiseStaff(client: TowerClient, name: string): Promise<Result<StaffRow>> {
  return client.client.sbg.request((raw) => raw.POST('/v1/sbg/operators/me/promise' as never, { body: { name } } as never) as never) as Promise<Result<StaffRow>>;
}

/** 2026-12-25 — "Forgot your password?" for staff: one answer whatever was typed; the link goes to the address if it is a member of staff's. */
export function staffForgot(email: string): Promise<Result<{ ok: true }>> {
  return publicRequest<{ ok: true }>(towerConfig(), '/v1/sbg/operators/forgot', { body: { email } });
}

/**
 * 2026-12-25 — A COMPANY'S ADMINISTRATOR AND THE LINK IN THEIR EMAIL (the owner made a login for themselves and had no way
 * in). Whose link it is, asked before a password is typed: `first` says whether they are choosing their first own password
 * or a new one for a forgotten one.
 */
export function companyLinkCheck(token: string): Promise<Result<{ email: string; name: string; company: string; first: boolean }>> {
  return publicRequest<{ email: string; name: string; company: string; first: boolean }>(towerConfig(), '/v1/sbg/entities/admins/password-link/check', { body: { token } });
}

/** A company's administrator chooses their own password, proven by the link they were emailed. It works once. */
export function companyLinkPassword(token: string, password: string): Promise<Result<{ ok: true; email: string }>> {
  return publicRequest<{ ok: true; email: string }>(towerConfig(), '/v1/sbg/entities/admins/password-link', { body: { token, password } });
}

/** "Forgot your password?" — one answer whatever was typed: the link goes to the address if it is a company's sign-in. */
export function companyForgot(email: string): Promise<Result<{ ok: true }>> {
  return publicRequest<{ ok: true }>(towerConfig(), '/v1/sbg/entities/admins/forgot', { body: { email } });
}

/** Send somebody who has not chosen a password yet a NEW link, to their own address. The old one stops working. */
export function sendStaffLink(client: TowerClient, operatorId: string): Promise<Result<StaffInvited>> {
  return client.client.sbg.request((raw) => raw.POST(`/v1/sbg/operators/${encodeURIComponent(operatorId)}/welcome-link` as never, {} as never) as never) as Promise<Result<StaffInvited>>;
}

/** The setup key asked to take a colleague's sign-in away: stop it. */
export function stopStaffRemoval(client: TowerClient, operatorId: string): Promise<Result<StaffRow>> {
  return client.client.sbg.request((raw) => raw.POST(`/v1/sbg/operators/${encodeURIComponent(operatorId)}/removal/stop` as never, {} as never) as never) as Promise<Result<StaffRow>>;
}

/* ----------------------------------------------------------------- notices -- */

/**
 * 2026-12-05 — THE SCREENS A STAFF NOTICE OPENS (the server's NOTICE_SCREENS, staff-notice.types.ts): opening one of them is
 * seeing what is urgent there, so nobody is told of it again for having waited.
 */
export const NOTICE_SCREENS = ['messages', 'cases', 'hazards', 'claims', 'disposal', 'approvals', 'businesses', 'accountmoves', 'iddisputes', 'lowratings', 'stopped', 'paperreports', 'papers', 'risks', 'network', 'money', 'fxrates', 'apphealth', 'presence', 'companies', 'documents', 'legal', 'files', 'staff', 'connections', 'zoneprices'] as const;
export type NoticeScreen = (typeof NOTICE_SCREENS)[number];

export function isNoticeScreen(screen: string): screen is NoticeScreen {
  return (NOTICE_SCREENS as readonly string[]).includes(screen);
}

/** A member of staff's own say over their notices, as the server keeps it. */
export interface StaffNoticeSettings {
  offDuty: boolean;
  /** Quiet hours, HH:MM on their own clock — both, or neither. */
  quietFrom?: string;
  quietTo?: string;
  /** Their clock (IANA): quiet hours and the morning's notice are on it. */
  zone: string;
  /** How many computers their notices are pushed to. */
  devices: number;
}

/** This computer's time zone, as the browser gives it; UTC where it gives none. */
export function thisComputersZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

/**
 * 2026-12-05 — A MEMBER OF STAFF'S OWN NOTICES, read and switched the way every app's are (shared/usePush.ts, the shared
 * bell): the same calls, on the staff routes — their bell, the computers notices are pushed to, a test. Turning notices
 * on on a computer gives its time zone too, so quiet hours and the morning are on the clock the person works by.
 */
export function staffNoticesApi(client: TowerClient): NotificationsApi {
  const sbg = client.client.sbg;
  return {
    // The server's push key is the same for everybody: the public route every app asks.
    vapidPublicKey: createNotificationsApi(sbg).vapidPublicKey,
    subscribe: (sub) => sbg.request<never>((raw) => raw.POST('/v1/sbg/operators/me/notices/subscribe' as never, { body: { ...sub, zone: thisComputersZone() } } as never) as never),
    unsubscribe: (endpoint) => sbg.request<never>((raw) => raw.DELETE('/v1/sbg/operators/me/notices/subscribe' as never, { body: { endpoint } } as never) as never),
    test: () => sbg.request<never>((raw) => raw.POST('/v1/sbg/operators/me/notices/test' as never, {} as never) as never),
    inbox: (query = {}) => sbg.request<never>((raw) => raw.GET('/v1/sbg/operators/me/notices' as never, { params: { query } } as never) as never),
    markRead: (id) => sbg.request<never>((raw) => raw.POST(`/v1/sbg/operators/me/notices/${encodeURIComponent(id)}/read` as never, {} as never) as never),
    markAllRead: () => sbg.request<never>((raw) => raw.POST('/v1/sbg/operators/me/notices/read-all' as never, {} as never) as never),
    // 2026-12-25 — staff have no screens: their bell says none are connected, so it never offers these; asked all the same, the
    // server refuses them by name.
    showOnScreen: createNotificationsApi(sbg).showOnScreen,
    takeOffScreen: createNotificationsApi(sbg).takeOffScreen,
  };
}

/** Their say over their notices, and how many computers they are pushed to. */
export function staffNoticeSettings(client: TowerClient): Promise<Result<StaffNoticeSettings>> {
  return client.client.sbg.request((raw) => raw.GET('/v1/sbg/operators/me/notices/settings' as never, {} as never) as never) as Promise<Result<StaffNoticeSettings>>;
}

/** Off duty, quiet hours (both, or neither: empty clears them) and their clock. What is left out stays as it was. */
export function saveStaffNoticeSettings(client: TowerClient, input: { offDuty?: boolean; quietFrom?: string; quietTo?: string; zone?: string }): Promise<Result<StaffNoticeSettings>> {
  return client.client.sbg.request((raw) => raw.PUT('/v1/sbg/operators/me/notices/settings' as never, { body: input } as never) as never) as Promise<Result<StaffNoticeSettings>>;
}

/** A screen of theirs is open and in front of them: what is urgent there and theirs is opened. */
export function staffNoticeSeen(client: TowerClient, screen: NoticeScreen): Promise<Result<{ opened: number }>> {
  return client.client.sbg.request((raw) => raw.POST('/v1/sbg/operators/me/notices/seen' as never, { body: { screen } } as never) as never) as Promise<Result<{ opened: number }>>;
}
