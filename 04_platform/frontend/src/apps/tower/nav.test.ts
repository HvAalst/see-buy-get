import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMPANY_GROUPS, COMPANY_SCREENS, NAV_GROUPS, SCREEN_META, activeGroupKey, companyGroupsFor, companyLanding, companyPagesOf, firstScreen, groupBadge, groupOf, groupsFor, inCompany, offersCompanies, opensSheet } from './nav';
import type { Screen } from './useTowerApp';

const ALL: Screen[] = ['staff', 'figures', 'visitors', 'stops', 'apphealth', 'fxrates', 'payways', 'network','pilot', 'stores', 'market', 'movers', 'depots', 'messages', 'questions', 'cases', 'hazards', 'claims', 'disposal', 'approvals', 'businesses', 'accountmoves', 'iddisputes', 'lowratings', 'stopped', 'paperreports', 'papers', 'risks', 'imports', 'reports', 'support', 'money', 'companies', 'company', 'rates', 'corridors', 'borders', 'presence', 'pictures', 'settings', 'connections', 'staffreads', 'documents', 'languages', 'zones', 'zoneprices', 'hubdensity', 'codes', 'rules', 'abroad', 'legal', 'files', 'training', 'ledger', 'cohappening', 'copeople', 'corules'];

/**
 * The console's navigation.
 *
 * Four failures these tests exist to prevent, and every one of them is a thing a menu can say without
 * anybody noticing: a screen with no home, a group that promises somewhere to go and goes nowhere, a
 * count that means "we have three companies" while looking like "three things need you", and a badge of
 * zero standing in for a question nobody has asked yet.
 */
describe('every screen has exactly one home', () => {
  // The list is written out rather than derived from SCREEN_META on purpose: a test that builds its
  // expectation from the thing it is testing asserts nothing. Adding a screen means adding it here,
  // which is exactly the moment to notice it has no home.
  it('places every one of them', () => {
    for (const screen of ALL) expect(groupOf(screen)).not.toBeNull();
  });

  it('never places one in two groups', () => {
    // A screen in two groups is a screen somebody can be looking at while the menu says they are
    // somewhere else.
    // 2026-12-25 — the network's groups and one company's pages together: a screen is the network's or a company's, never both.
    const seen = [...NAV_GROUPS, ...COMPANY_GROUPS].flatMap((g) => g.screens);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen.sort()).toEqual([...ALL].sort());
  });

  it('reads in the order of what matters: wrong, waiting, owed, configured', () => {
    expect(NAV_GROUPS.map((g) => g.key)).toEqual(['overview', 'waiting', 'checks', 'money', 'places', 'setup', 'tools']);
  });
});

describe('what a caller is offered', () => {
  it('offers network staff the companies always — the first company is created there; a company login only beside others (2026-11-09)', () => {
    // A server with the group alone: staff must still reach “Create a company”.
    expect(offersCompanies(true, 1)).toBe(true);
    expect(offersCompanies(true, 0)).toBe(true);
    expect(offersCompanies(false, 1)).toBe(false);
    expect(offersCompanies(false, 3)).toBe(true);
    // …and the menu asks it.
    const app = readFileSync('src/apps/tower/app.tsx', 'utf8');
    expect(app).toContain("...(offersCompanies(isOperator, state.entities?.length ?? 0) ? (['companies'] as Screen[]) : []),");
  });

  it('gives network staff all seven groups', () => {
    expect(groupsFor(ALL).map((g) => g.key)).toEqual(['overview', 'waiting', 'checks', 'money', 'places', 'setup', 'tools']);
  });

  it('drops a group whose every screen is out of reach', () => {
    // A company administrator reaches neither the queues nor the overview. An empty group would be a
    // promise of somewhere to go that goes nowhere.
    const groups = groupsFor(['ledger', 'corridors', 'companies']);
    expect(groups.map((g) => g.key)).toEqual(['money', 'places', 'setup']);
    expect(groups.find((g) => g.key === 'setup')?.screens).toEqual(['companies']);
    expect(groups.find((g) => g.key === 'places')?.screens).toEqual(['corridors']);
  });

  it('keeps a group that has one reachable screen left', () => {
    expect(groupsFor(['corridors']).map((g) => g.key)).toEqual(['places']);
  });

  it('offers nothing at all rather than empty groups', () => {
    expect(groupsFor([])).toEqual([]);
  });
});

/*
 * 2026-12-25 — ONE COMPANY, ITS OWN SIDEBAR (the owner: "opening 1 new company would come with it's own sidebar and show
 * everything related to what is happening"). Its pages are no part of the network's menu; which of them a company has
 * follows its kind; which of those somebody sees follows what they reach; and a kind not read yet has none.
 */
describe('one company’s own pages', () => {
  it('are the company’s alone: none of them is in the network’s groups', () => {
    const network = NAV_GROUPS.flatMap((g) => g.screens);
    for (const s of COMPANY_SCREENS) expect(network, s).not.toContain(s);
    expect([...COMPANY_SCREENS]).toEqual(['cohappening', 'copeople', 'company', 'rates', 'corules', 'zones', 'zoneprices', 'hubdensity', 'money']);
    for (const s of COMPANY_SCREENS) expect(inCompany(s), s).toBe(true);
    for (const s of ['companies', 'ledger', 'network', 'staff', 'settings'] as Screen[]) expect(inCompany(s), s).toBe(false);
  });

  it('open on what is happening, then who can sign in — before what it charges', () => {
    expect(COMPANY_GROUPS.map((g) => g.screens[0])).toEqual(['cohappening', 'copeople', 'company', 'rates', 'money']);
    expect(companyLanding(ALL, 'sister')).toBe('cohappening');
    // Somebody who keeps the money alone lands on what is theirs there.
    expect(companyLanding(['money', 'ledger'], 'sister')).toBe('money');
    expect(companyLanding(['corridors'], 'sister')).toBeNull();
  });

  it('follow the company’s kind: a partner keeps no zone prices and no rules of ours, the mother company trades nowhere', () => {
    const pages = (kind: 'group' | 'sister' | 'partner') => companyGroupsFor(ALL, kind).flatMap((g) => g.screens);
    expect(pages('sister')).toEqual([...COMPANY_SCREENS]);
    expect(pages('partner')).toEqual(['cohappening', 'copeople', 'company', 'rates', 'zones', 'money']);
    expect(pages('group')).toEqual(['cohappening', 'copeople', 'money']);
    // Every kind has its people: a partner and the mother company had no list of sign-ins on any screen.
    for (const kind of ['group', 'sister', 'partner'] as const) expect(companyPagesOf(kind), kind).toContain('copeople');
  });

  it('are cut to what this person reaches, and are none while the company’s kind is unread', () => {
    expect(companyGroupsFor(['cohappening', 'money'], 'sister').map((g) => g.key)).toEqual(['cohappening', 'comoney']);
    expect(companyGroupsFor(ALL, undefined)).toEqual([]);
    expect(companyPagesOf(undefined)).toEqual([]);
  });

  it('the console wears the company’s sidebar on its pages, for whoever has a list of companies to go back to', () => {
    const app = readFileSync('src/apps/tower/app.tsx', 'utf8');
    expect(app).toContain("const listed = available.includes('companies');");
    expect(app).toContain('const viewing = listed && inCompany(state.screen);');
    expect(app).toContain('const groups = !listed ? [...companyGroupsFor(available, company?.kind), ...groupsFor(available)] : viewing ? companyGroupsFor(available, company?.kind) : groupsFor(available);');
    expect(app.split('company={inCompanyNav}').length - 1).toBe(2);
  });
});

describe('the badge', () => {
  const waiting = NAV_GROUPS.find((g) => g.key === 'waiting')!;
  const setup = NAV_GROUPS.find((g) => g.key === 'setup')!;

  it('adds up only the things genuinely waiting on a person', () => {
    expect(groupBadge(waiting, { hazards: 3, claims: 1, disposal: 0, messages: 2 })).toBe(6);
  });

  it('counts the checks waiting on a person too, each group only its own queues (2026-12-20)', () => {
    const checks = NAV_GROUPS.find((g) => g.key === 'checks')!;
    expect(groupBadge(checks, { approvals: 2, iddisputes: 1, hazards: 5 })).toBe(3);
    expect(groupBadge(waiting, { approvals: 2, hazards: 5 })).toBe(5);
    expect(groupBadge(NAV_GROUPS.find((g) => g.key === 'places')!, { rates: 4 })).toBeNull();
  });

  it('never puts a number on a group that is not work', () => {
    // "3" beside the companies would mean "we have three companies" — a fact wearing the clothes of a
    // demand.
    expect(groupBadge(setup, { companies: 3, rates: 9, pictures: 24 })).toBeNull();
    expect(groupBadge(NAV_GROUPS[0], { network: 5 })).toBeNull();
  });

  it('says NOTHING rather than zero before anything has been read', () => {
    // A badge of 0 claims "you are up to date". Nothing read yet is a different claim, and this is the
    // one count that must never confuse them.
    expect(groupBadge(waiting, {})).toBeNull();
    expect(groupBadge(waiting, { hazards: null, claims: null })).toBeNull();
    expect(groupBadge(waiting, { hazards: 0, claims: 0, disposal: 0, messages: 0 })).toBe(0);
  });

  it('counts the queues it HAS read rather than waiting for all of them', () => {
    expect(groupBadge(waiting, { hazards: 2, claims: null })).toBe(2);
  });
});

describe('tapping a group', () => {
  it('opens a sheet only where there is a choice to make', () => {
    // A sheet listing one destination is a tap that asks a question with one answer.
    expect(opensSheet(NAV_GROUPS.find((g) => g.key === 'waiting')!)).toBe(true);
    // Money held one screen until the figures joined it (2026-12-20); narrowed to one, it goes straight there.
    expect(opensSheet(NAV_GROUPS.find((g) => g.key === 'money')!)).toBe(true);
    expect(opensSheet(groupsFor(['ledger'])[0])).toBe(false);
    // Overview held one screen until the market view joined it; two destinations is a real choice, so the
    // sheet is now the right answer there rather than a tap that asks a question with one answer.
    expect(opensSheet(NAV_GROUPS.find((g) => g.key === 'overview')!)).toBe(true);
  });

  it('goes straight to the only screen when a group has been narrowed to one', () => {
    const [setup] = groupsFor(['corridors']);
    expect(opensSheet(setup)).toBe(false);
    expect(firstScreen(setup)).toBe('corridors');
  });
});

describe('every screen can be drawn', () => {
  it('names and pictures all ten', () => {
    // A screen reachable from a menu that has no label is a blank row somebody has to click to identify.
    for (const screen of ALL) {
      expect(SCREEN_META[screen].labelKey).toBeTruthy();
      expect(SCREEN_META[screen].icon).toBeTruthy();
    }
  });

  it('gives no two screens the same label', () => {
    const labels = ALL.map((s) => SCREEN_META[s].labelKey);
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe('which group the console is in', () => {
  it('answers with the group holding the open screen', () => {
    const groups = groupsFor(ALL);
    expect(activeGroupKey(groups, 'disposal')).toBe('waiting');
    expect(activeGroupKey(groups, 'corridors')).toBe('places');
    expect(activeGroupKey(groups, 'approvals')).toBe('checks');
  });

  it('falls back to the first group on offer when the open screen is not one of them', () => {
    // A company administrator restored into an operator's last screen. Marking NOTHING would tell them
    // they are nowhere; the first group is at least somewhere they can be.
    expect(activeGroupKey(groupsFor(['ledger', 'corridors']), 'hazards')).toBe('money');
  });

  it('answers null only when there is nothing to offer', () => {
    expect(activeGroupKey([], 'money')).toBeNull();
  });
});
