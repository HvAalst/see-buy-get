import type { MessageKey } from '../../shared/i18n';
import type { IconName } from '../../shared/ui/Icon';
import type { Screen } from './useTowerApp';

/**
 * How the console is navigated — four groups, on a phone and on a desk.
 *
 * It began as ten flat sections in a rail, which is one too many for a sidebar and far too many for the
 * horizontal strip that rail became on a narrow screen. Ten things side by side is not a menu, it is a
 * search problem.
 *
 * THE GROUPS ANSWER FOUR DIFFERENT QUESTIONS, which is what makes them groups rather than shelves:
 *
 *   OVERVIEW       is anything wrong?
 *   WAITING ON YOU what will not move until a person acts? — and it is the only one that carries a count
 *   MONEY          what do we hold, owe, and pay?
 *   SETUP          what do we charge, and how do we present ourselves?
 *
 * "Activity" was the obvious name for the second and it is the wrong one: an activity feed is a record of
 * what happened, and every screen in that group is a thing that has NOT happened yet.
 */

export interface NavGroup {
  key: 'overview' | 'waiting' | 'checks' | 'money' | 'places' | 'setup' | 'tools' | 'cohappening' | 'copeople' | 'corecord' | 'coprices' | 'comoney';
  labelKey: MessageKey;
  icon: IconName;
  screens: Screen[];
}

/**
 * Every group, in the order they are read. The order is a claim about priority: what is wrong, what is
 * waiting, what is owed, and only then what is configured.
 */
export const NAV_GROUPS: NavGroup[] = [
  // Y4's yard register sits here rather than under setup: a yard's own list is read every morning, and an
  // operator reading it is asking the market question — which yards exist and what do they say they hold.
  // STORES sit beside the shops, hubs and fleets they are a counterpart of — and on a screen of their own,
  // because a store is the one participant somebody has to FIND: it rings, and it gives its name.
  { key: 'overview', labelKey: 'tower.group.overview', icon: 'home', screens: ['network', 'pilot', 'stores', 'market', 'movers', 'depots'] },
  {
    key: 'waiting',
    labelKey: 'tower.group.waiting',
    icon: 'clock',
    // `support` belongs here rather than in a group of its own: somebody looking a parcel up is doing it
    // because a person is waiting on the other end of a phone.
    // Messages first: a person wrote to us, and is waiting for an answer.
    screens: ['messages', 'questions', 'cases', 'hazards', 'claims', 'disposal', 'reports', 'support'],
  },
  // 2026-12-20 (the owner: "the side bar is very crowded, fold it into a few categories under icons"): the
  // fifteen queues split in two — a PERSON waiting on an answer (above), and a RECORD waiting on a check
  // (here). Both are work, so both carry a count.
  {
    key: 'checks',
    labelKey: 'tower.group.checks',
    icon: 'badge',
    screens: ['approvals', 'businesses', 'accountmoves', 'iddisputes', 'lowratings', 'stopped', 'paperreports', 'papers', 'risks', 'imports'],
  },
  // 2026-12-25 — one company's money is in that company's own view (COMPANY_GROUPS); here, what is no single company's.
  { key: 'money', labelKey: 'tower.group.money', icon: 'wallet', screens: ['ledger', 'payways', 'fxrates', 'figures', 'visitors', 'stops', 'apphealth'] },
  // Setup's twenty screens split in three: what we charge and where; who we are and what we hold to; the
  // staff's own tools. 2026-12-25 — what ONE company charges, and its zones, left for that company's own view.
  { key: 'places', labelKey: 'tower.group.places', icon: 'pin', screens: ['corridors', 'borders', 'abroad', 'presence'] },
  { key: 'setup', labelKey: 'tower.group.setup', icon: 'edit', screens: ['settings', 'companies', 'documents', 'legal', 'rules', 'codes', 'files'] },
  { key: 'tools', labelKey: 'tower.group.tools', icon: 'person', screens: ['staff', 'languages', 'pictures', 'connections', 'training', 'staffreads'] },
];

/**
 * 2026-12-25 — ONE COMPANY, ITS OWN SIDEBAR (the owner: "opening 1 new company would come with it's own sidebar and show
 * everything related to what is happening"). What the console holds about one company sat on four screens in three groups,
 * each with a "which company" of its own; who can sign in for it sat under "Rates & tax", and a partner or the mother
 * company had no such list at all. A company is now OPENED, from The companies, and these are its pages: what is
 * happening, its people, its record, what it charges and where, its money. The same pages are a company administrator's
 * own console.
 *
 * In reading order, as the console's own groups are: what waits, who, what it is, what it charges, what it holds.
 */
export const COMPANY_GROUPS: NavGroup[] = [
  { key: 'cohappening', labelKey: 'tower.nav.cohappening', icon: 'home', screens: ['cohappening'] },
  { key: 'copeople', labelKey: 'tower.nav.copeople', icon: 'person', screens: ['copeople'] },
  { key: 'corecord', labelKey: 'tower.nav.company', icon: 'badge', screens: ['company'] },
  { key: 'coprices', labelKey: 'tower.group.places', icon: 'pin', screens: ['rates', 'corules', 'zones', 'zoneprices', 'hubdensity'] },
  { key: 'comoney', labelKey: 'tower.nav.money', icon: 'wallet', screens: ['money'] },
];

/** A company's pages: every screen that is about the ONE company that is open. */
export const COMPANY_SCREENS: readonly Screen[] = COMPANY_GROUPS.flatMap((g) => g.screens);

/** Whether a screen is one company's page: the console then wears that company's sidebar. */
export function inCompany(screen: Screen): boolean {
  return COMPANY_SCREENS.includes(screen);
}

/**
 * Which pages a company of each kind has. The mother company trades nowhere: it has no record here, charges nothing and
 * keeps no zones. A local partner keeps its own price list and is paid by statement; a country's zones and its rules for
 * shops, hubs and carriers are our own company's there. Unknown (not read yet): none, never every page.
 */
const PAGES_OF_KIND: Record<'group' | 'sister' | 'partner', readonly Screen[]> = {
  group: ['cohappening', 'copeople', 'money'],
  partner: ['cohappening', 'copeople', 'company', 'rates', 'zones', 'money'],
  sister: COMPANY_SCREENS,
};

export function companyPagesOf(kind: 'group' | 'sister' | 'partner' | undefined): readonly Screen[] {
  return kind ? PAGES_OF_KIND[kind] : [];
}

/** The open company's sidebar: its kind's pages, cut to what this person reaches; a group nothing is left in is left out. */
export function companyGroupsFor(available: Screen[], kind: 'group' | 'sister' | 'partner' | undefined): NavGroup[] {
  const pages = companyPagesOf(kind);
  return COMPANY_GROUPS.map((g) => ({ ...g, screens: g.screens.filter((s) => pages.includes(s) && available.includes(s)) })).filter((g) => g.screens.length > 0);
}

/** Where opening a company lands: the first of its pages this person reaches, or nowhere when none is theirs. */
export function companyLanding(available: Screen[], kind: 'group' | 'sister' | 'partner' | undefined): Screen | null {
  return companyGroupsFor(available, kind)[0]?.screens[0] ?? null;
}

/** The groups whose screens are work: only these carry a count. */
export const WORK_GROUPS: ReadonlySet<NavGroup['key']> = new Set(['waiting', 'checks']);

/**
 * What each screen is CALLED and what it is drawn as, in one place.
 *
 * It used to be spelled out inline where the rail was built, which was survivable while there was one
 * rail and became a duplication the moment the same ten screens had to be listed again in a sheet. A
 * screen named twice is a screen that will eventually be named two different things.
 */
export const SCREEN_META: Record<Screen, { labelKey: MessageKey; icon: IconName }> = {
  network: { labelKey: 'tower.nav.network', icon: 'home' },
  pilot: { labelKey: 'tower.nav.pilot', icon: 'star' },
  stores: { labelKey: 'tower.nav.stores', icon: 'bag' },
  cases: { labelKey: 'tower.nav.cases', icon: 'warning' },
  hazards: { labelKey: 'tower.nav.hazards', icon: 'route' },
  claims: { labelKey: 'tower.nav.claims', icon: 'warning' },
  disposal: { labelKey: 'tower.nav.disposal', icon: 'box' },
  approvals: { labelKey: 'tower.nav.approvals', icon: 'badge' },
  businesses: { labelKey: 'tower.nav.businesses', icon: 'grid' },
  accountmoves: { labelKey: 'tower.nav.accountmoves', icon: 'phone' },
  iddisputes: { labelKey: 'tower.nav.iddisputes', icon: 'lock' },
  lowratings: { labelKey: 'tower.nav.lowratings', icon: 'star' },
  stopped: { labelKey: 'tower.nav.stopped', icon: 'pause' },
  paperreports: { labelKey: 'tower.nav.paperreports', icon: 'warning' },
  papers: { labelKey: 'tower.nav.papers', icon: 'truck' },
  // Round 39 — the risk register: what incidents proposed, and every corridor and hub rated per threat.
  risks: { labelKey: 'tower.nav.risks', icon: 'warning' },
  imports: { labelKey: 'tower.nav.imports', icon: 'box' },
  market: { labelKey: 'tower.nav.market', icon: 'scale' },
  movers: { labelKey: 'tower.nav.movers', icon: 'truck' },
  reports: { labelKey: 'tower.nav.reports', icon: 'send' },
  support: { labelKey: 'tower.nav.support', icon: 'search' },
  // What people wrote from the help's "Write to us" (2026-10-22).
  messages: { labelKey: 'tower.nav.messages', icon: 'mail' },
  // 2026-12-24 — asked in the help, and answered by none of our pages (QuestionsScreen.tsx).
  questions: { labelKey: 'tower.nav.questions', icon: 'help' },
  money: { labelKey: 'tower.nav.money', icon: 'wallet' },
  // 2026-12-25 — one company's pages (COMPANY_GROUPS): what is happening there, who can sign in for it, and its rules.
  cohappening: { labelKey: 'tower.nav.cohappening', icon: 'home' },
  copeople: { labelKey: 'tower.nav.copeople', icon: 'person' },
  corules: { labelKey: 'tower.nav.corules', icon: 'scale' },
  // 2026-12-25 — the network's own ledger and the closed fleets still owed: no single company's (LedgerScreen.tsx).
  ledger: { labelKey: 'tower.nav.ledger', icon: 'wallet' },
  figures: { labelKey: 'tower.nav.figures', icon: 'grid' },
  // 2026-12-28 — how many new visitors open our site, what they tap first, and how many sign up (VisitorsScreen.tsx).
  visitors: { labelKey: 'tower.nav.visitors', icon: 'globe' },
  // 2026-12-27 — what our apps were refused, and where people stopped (StopsScreen.tsx): counts with nobody in them.
  stops: { labelKey: 'tower.nav.stops', icon: 'block' },
  // 2026-12-27 — whether each app does as well as it did: every release beside the one before (HealthScreen.tsx).
  apphealth: { labelKey: 'tower.nav.apphealth', icon: 'phone' },
  // 2026-12-24 — how much of each currency a dollar buys: read daily, set by hand by two (ExchangeRatesScreen.tsx).
  fxrates: { labelKey: 'tower.nav.fxrates', icon: 'repeat' },
  // 2026-12-26 — how a parcel is paid for in each country, what it costs, and what was chosen (CountryPaymentsScreen.tsx).
  payways: { labelKey: 'tower.nav.payways', icon: 'scan' },
  // 2026-12-30 — the questions we need a lawyer for, and the advisers they are shared with (LegalScreen.tsx).
  legal: { labelKey: 'tower.nav.legal', icon: 'scale' },
  companies: { labelKey: 'tower.nav.companies', icon: 'grid' },
  company: { labelKey: 'tower.nav.company', icon: 'badge' },
  settings: { labelKey: 'tower.nav.settings', icon: 'edit' },
  rates: { labelKey: 'tower.nav.rates', icon: 'edit' },
  corridors: { labelKey: 'tower.nav.corridors', icon: 'route' },
  borders: { labelKey: 'tower.nav.borders', icon: 'pin' },
  presence: { labelKey: 'tower.nav.presence', icon: 'pin' },
  depots: { labelKey: 'tower.nav.depots', icon: 'box' },
  pictures: { labelKey: 'tower.nav.pictures', icon: 'camera' },
  connections: { labelKey: 'tower.nav.connections', icon: 'repeat' },
  // 2026-11-16 — the routes a sign-in code goes by, steered per country (the plan "Sign-in codes beyond Twilio SMS", D1).
  codes: { labelKey: 'tower.nav.codes', icon: 'key' },
  // 2026-11-30 — each country's own regulations: enforced, warn only or on hold (the owner: "On Hold … via the country staff console").
  rules: { labelKey: 'tower.nav.rules', icon: 'scale' },
  // 2026-12-13 — the staff library: files per country, in folders (the owner: "store these files in the marketing folder").
  files: { labelKey: 'tower.nav.files', icon: 'box' },
  training: { labelKey: 'tower.nav.training', icon: 'star' },
  abroad: { labelKey: 'tower.nav.abroad', icon: 'globe' },
  staffreads: { labelKey: 'tower.nav.staffreads', icon: 'lock' },
  // 2026-12-25 — who is on staff, on a page of its own (StaffScreen.tsx): named as its panel is.
  staff: { labelKey: 'tower.staff.title', icon: 'person' },
  // 2026-10-25 — the terms of use, the data notice and the cookie statement: every version, published by two.
  documents: { labelKey: 'tower.nav.documents', icon: 'edit' },
  // 2026-11-03 — each country reviews the apps’ words in its languages: version 2 beside version 1.
  languages: { labelKey: 'tower.nav.languages', icon: 'globe' },
  // 2026-11-08 — a country's zones: its official areas, grouped, each in one of its price groups.
  zones: { labelKey: 'tower.nav.zones', icon: 'pin' },
  // 2026-11-08 — its price card: what a parcel costs between two of its zones.
  zoneprices: { labelKey: 'tower.nav.zoneprices', icon: 'scale' },
  // 2026-11-12 — where hubs are needed: coverage, demand and pressure on a map, and what it suggests.
  hubdensity: { labelKey: 'tower.nav.hubdensity', icon: 'route' },
};

/** Which group a screen lives in. Every screen has exactly one home. */
export function groupOf(screen: Screen): NavGroup['key'] | null {
  return [...NAV_GROUPS, ...COMPANY_GROUPS].find((g) => g.screens.includes(screen))?.key ?? null;
}

/**
 * The groups this caller can actually see, holding only the screens they can reach.
 *
 * Built from what is AVAILABLE rather than trimmed afterwards, and a group whose every screen is out of
 * reach disappears entirely — an empty group is a promise of somewhere to go that goes nowhere. A
 * company administrator, who reaches neither the queues nor the overview, is left with two groups.
 */
export function groupsFor(available: Screen[]): NavGroup[] {
  return NAV_GROUPS.map((g) => ({ ...g, screens: g.screens.filter((s) => available.includes(s)) })).filter((g) => g.screens.length > 0);
}

/**
 * THE ONLY GROUP THAT CARRIES A NUMBER is the one whose screens are work.
 *
 * A count on a group icon reads as "this many things need you". The companies group would happily show a
 * 3, and the 3 would mean "we have three companies" — a fact, dressed as a demand. So the badge is the
 * sum of the queues that are genuinely waiting on a person, and every other group carries none.
 *
 * Returns null while nothing has been read: a badge of 0 says "you are up to date", which is a different
 * claim from "we have not looked yet" and is the one thing a queue count must never get wrong.
 */
export function groupBadge(group: NavGroup, counts: Partial<Record<Screen, number | null>>): number | null {
  if (!WORK_GROUPS.has(group.key)) return null;
  const known = group.screens.map((s) => counts[s]).filter((n): n is number => typeof n === 'number');
  return known.length ? known.reduce((a, b) => a + b, 0) : null;
}

/**
 * Does tapping this group open the sheet, or go straight there?
 *
 * A sheet listing one destination is a tap that asks a question with one answer. Groups holding a single
 * screen navigate directly — which is most of why Overview and Money feel instant on a phone.
 */
export function opensSheet(group: NavGroup): boolean {
  return group.screens.length > 1;
}

/** Where tapping a group lands when it does not open a sheet. */
export function firstScreen(group: NavGroup): Screen {
  return group.screens[0];
}

/**
 * Which group the console is currently IN.
 *
 * The bottom bar marks a group rather than a screen, so it has to answer this for whatever screen is
 * open — including one that is no longer offered (a company administrator restored into an operator's
 * last screen). It falls back to the first group on offer rather than to none: a navigation with
 * nothing marked tells somebody they are nowhere.
 */
export function activeGroupKey(groups: NavGroup[], screen: Screen): NavGroup['key'] | null {
  return groups.find((g) => g.screens.includes(screen))?.key ?? groups[0]?.key ?? null;
}

/**
 * 2026-11-09 — WHO IS OFFERED THE COMPANIES: network staff always — the first company of a country is created there, and it
 * was offered only once two companies existed, so a server with the group alone could create none (the owner: "'the
 * companies' doesn't have the option"). A company's own login, only where there are others to set beside it (the group's).
 */
export function offersCompanies(isOperator: boolean, companies: number): boolean {
  return isOperator || companies > 1;
}
