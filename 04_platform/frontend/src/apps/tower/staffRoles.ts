import type { MessageKey } from '../../shared/i18n';
import type { Screen } from './useTowerApp';

/**
 * Round 38 — A MEMBER OF STAFF HOLDS ROLES (the user: "Four roles"): support (parcels, loads, cases), vetting (joining
 * and papers), money (payouts and books), administration (staff and settings). A person may hold several. The server
 * refuses every door that is not theirs (backend staff-roles.ts); the console offers only the screens that are, and
 * reads only what those screens show — a screen whose every read answers 403 teaches somebody the console is broken.
 *
 * Only a NAMED member of staff is held to roles. The setup key on a laptop is nobody in particular and reaches what it
 * always reached; a company's administrator is not staff at all. Both carry no roles here, which means "not held".
 */
export type StaffRole = 'support' | 'vetting' | 'money' | 'admin' | 'languages';

export const STAFF_ROLES: readonly StaffRole[] = ['support', 'vetting', 'money', 'admin', 'languages'];
/** The four working roles; a proofreader (`languages`) holds none of them and is offered the Languages screen alone. */
export const WORKING_ROLES: readonly StaffRole[] = ['support', 'vetting', 'money', 'admin'];

/** Each role's name, and what it covers. */
export const ROLE_WORDS: Record<StaffRole, { name: MessageKey; covers: MessageKey }> = {
  support: { name: 'tower.roles.support', covers: 'tower.roles.supportCovers' },
  vetting: { name: 'tower.roles.vetting', covers: 'tower.roles.vettingCovers' },
  money: { name: 'tower.roles.money', covers: 'tower.roles.moneyCovers' },
  admin: { name: 'tower.roles.admin', covers: 'tower.roles.adminCovers' },
  languages: { name: 'tower.roles.languages', covers: 'tower.roles.languagesCovers' },
};

/** Whether whoever is signed in holds a role. No roles at all (`undefined`): not a named member of staff, so not held to them. */
export function holds(roles: readonly string[] | undefined, role: StaffRole): boolean {
  return roles === undefined || roles.includes(role);
}

/**
 * The roles each screen is for, matching what the server says of the reads it makes. A screen not named here is for
 * every role (the overview, the market, the depots, somebody's own settings). Several roles: holding any one is enough.
 */
export const SCREEN_ROLES: Partial<Record<Screen, readonly StaffRole[]>> = {
  // support — parcels, loads and cases
  stores: ['support'],
  movers: ['support'],
  cases: ['support'],
  hazards: ['support'],
  claims: ['support'],
  disposal: ['support'],
  imports: ['support'],
  reports: ['support'],
  support: ['support'],
  // vetting — joining and papers
  approvals: ['vetting'],
  businesses: ['vetting'],
  accountmoves: ['vetting'],
  iddisputes: ['vetting'],
  lowratings: ['vetting'],
  // 2027-01-01 — a shop, a hub, a driver or a fleet stopped by us: who is, and the steps to stop one.
  stopped: ['vetting'],
  paperreports: ['vetting'],
  // What people wrote from the help: support answers it.
  messages: ['support'],
  // 2026-12-24 — what people asked in the help and our pages did not answer.
  questions: ['support'],
  papers: ['vetting'],
  // money — payouts and books
  money: ['money'],
  // 2026-12-25 — the network's own ledger and the closed fleets still owed: whoever keeps the money.
  ledger: ['money'],
  // 2026-12-24 — the exchange rates: whoever keeps the money, for the money of the countries they work in (the server says).
  fxrates: ['money'],
  // 2026-12-26 — payments per country: money corrects a figure, an administrator chooses and sets the limit (the server says).
  payways: ['money', 'admin'],
  // 2026-12-20 — the console's figures: read by every working role (counts, never people); proposing and approving is money's (the server says).
  figures: ['support', 'vetting', 'money', 'admin'],
  // 2026-12-30 — the legal questions: read by every working role in its countries; sharing and answering is administration's (the server says).
  legal: ['support', 'vetting', 'money', 'admin'],
  // 2026-12-28 — the visits to our site: counts as well.
  visitors: ['support', 'vetting', 'money', 'admin'],
  // 2026-12-27 — where people stop in our apps: counts as well, read by every working role.
  stops: ['support', 'vetting', 'money', 'admin'],
  apphealth: ['admin'],
  // administration — staff and settings
  pilot: ['admin'],
  rates: ['admin'],
  // 2026-11-08 — a country's zones: set where its other terms are set.
  zones: ['admin'],
  zoneprices: ['admin'],
  // 2026-11-12 — where hubs are needed: set where its zones are kept.
  hubdensity: ['admin'],
  corridors: ['admin'],
  borders: ['admin'],
  presence: ['admin'],
  pictures: ['admin'],
  connections: ['admin'],
  codes: ['admin'],
  rules: ['admin'],
  // 2026-11-18 — parcels across a border (step 1): routes, airports, warehouses, clearers and fees are administration's.
  abroad: ['admin'],
  staffreads: ['admin'],
  // 2026-12-25 — who is on staff, on a page of its own: administration's, as the panel is.
  staff: ['admin'],
  // What everybody agrees to at sign-up: administration writes and publishes it.
  documents: ['admin'],
  // 2026-11-03 — a country's review of the apps' words: a proofreader's (the owner: "we have credits for the proofreader accounts").
  languages: ['languages'],
  // Round 39 — rating a corridor or hub changes what the network asks there: administration's.
  risks: ['admin'],
  // 2026-12-25 — the companies are the door to each one's own pages: its terms (administration), its papers (vetting) and its
  // money (money). Each role is shown, of a company, the pages that are its own.
  companies: ['admin', 'vetting', 'money'],
  // What is happening at one company: read by whoever reaches any of its pages; each part is its own role's (the server says).
  cohappening: ['admin', 'vetting', 'money'],
  // Who can sign in for a company, and its rules for shops, hubs and carriers: administration's, as they were on Rates & tax.
  copeople: ['admin'],
  corules: ['admin'],
  // A company's record: its settings are administration's, its papers vetting's.
  company: ['admin', 'vetting'],
};

/** Whether a screen is offered to somebody holding these roles. Holding none, a member of staff is offered only what is everybody's. */
export function offered(screen: Screen, roles: readonly string[] | undefined): boolean {
  if (roles === undefined) return true;
  const need = SCREEN_ROLES[screen];
  // Somebody's own settings (their two-step sign-in, their password) are everybody's who holds a role, a proofreader's too.
  if (screen === 'settings') return roles.length > 0;
  if (!need) return WORKING_ROLES.some((r) => roles.includes(r));
  return need.some((r) => roles.includes(r));
}

/** Roles as the server sent them: known ones, each once, in the order above. */
export function rolesOf(raw: unknown): StaffRole[] {
  const given = Array.isArray(raw) ? raw : [];
  return STAFF_ROLES.filter((r) => given.includes(r));
}

/** Roles as a line says them: "Support, Money". */
export function rolesWords(roles: readonly StaffRole[], t: (key: MessageKey) => string): string {
  if (!roles.length) return t('tower.roles.none');
  return roles.map((r) => t(ROLE_WORDS[r].name)).join(', ');
}
