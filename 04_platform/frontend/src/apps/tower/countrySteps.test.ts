import { describe, expect, it } from 'vitest';
import type { ChecklistItemView, ChecklistSummary } from './checklist';
import type { CompanyRecordView, ReadinessItem } from './company';
import { approversOf, companyLines, companyOf, countrySteps, doorBody, doorOf, needsOf, openings, stepToOpen, wayOf, type CountryFacts, type CountryStep, type CountryWay } from './countrySteps';
import { LEVEL_DEFAULTS, blankRow, type PresenceCompany, type PresenceLevel, type PresenceProposalRow, type PresenceRow } from './presence';

/*
 * 2026-12-31 — OPENING A COUNTRY: what each step needs and what stands in the way, worked out from what the server has (countrySteps.ts).
 */
const row = (level: PresenceLevel, over: Partial<PresenceRow> = {}): PresenceRow => ({ ...blankRow('GH'), level, capabilities: { ...LEVEL_DEFAULTS[level] }, recorded: true, ...over });
const firm = (over: Partial<PresenceCompany> = {}): PresenceCompany => ({ entityId: 'sbg-gh', name: 'SeeBuyGet Ghana', kind: 'sister', status: 'draft', ready: false, ...over });
const asks = (level: PresenceLevel, over: Partial<PresenceProposalRow> = {}): PresenceProposalRow => ({ proposalId: 'p1', jurisdiction: 'GH', level, gains: [], proposedBy: 'Amina Otieno', proposedAt: '2026-12-31T08:00:00Z', expiresAt: '2027-01-07T08:00:00Z', status: 'pending', ...over });
const law = (item: 'unclaimed_goods' | 'criminal_record', how: 'open' | 'mine' | 'theirs' | 'force'): ChecklistItemView =>
  ({ item, state: how === 'open' ? 'open' : how === 'force' ? 'done' : 'waiting', changes: [], ...(how === 'force' ? { current: {} } : how === 'open' ? {} : { pending: { mine: how === 'mine' } }) }) as unknown as ChecklistItemView;
const IN_FORCE = [law('unclaimed_goods', 'force'), law('criminal_record', 'force')];
const record = (unmet: string[], over: { status?: 'draft' | 'active'; documents?: unknown[] } = {}): CompanyRecordView =>
  ({ entity: { entityId: 'sbg-gh', name: 'SeeBuyGet Ghana', status: over.status ?? 'draft' }, documents: over.documents ?? [], readiness: { ready: !unmet.length, items: unmet.map((key): ReadinessItem => ({ key, met: false, label: key }) as ReadinessItem) } }) as unknown as CompanyRecordView;
const facts = (over: Partial<CountryFacts> = {}): CountryFacts => ({ code: 'GH', entry: { code: 'GH', name: 'Ghana', currency: 'GHS', languages: ['en'], priceable: true } as unknown as CountryFacts['entry'], row: blankRow('GH'), laws: [law('unclaimed_goods', 'open'), law('criminal_record', 'open')], testers: 0, priced: false, me: 'Amina Otieno', named: true, ...over });
const states = (f: CountryFacts, way: CountryWay | null, left = {}) => Object.fromEntries(countrySteps(f, way, left).map((s) => [s.key, s.state])) as Record<CountryStep, string>;

describe('how we work in a country, as far as anything done already says so', () => {
  it('nothing done: nobody has said; a company of ours or a standing says it; what is asked for counts too', () => {
    expect(wayOf(blankRow('GH'))).toBeNull();
    expect(wayOf(row('matched'))).toBe('match');
    expect(wayOf(row('partnered'))).toBe('partner');
    expect(wayOf(row('observed', { companies: [firm()] }))).toBe('own');
    expect(wayOf(row('observed', { companies: [firm({ kind: 'partner' })] }))).toBe('partner');
    // A customs agent being made ready in a country where we match does not turn it into a partner's country.
    expect(wayOf(row('matched', { companies: [firm({ kind: 'partner' })] }))).toBe('match');
    expect(wayOf(blankRow('GH'), asks('matched'))).toBe('match');
  });

  it('of several partners the one that is on is taken, then the one that is ready, then the first on record', () => {
    const agent = firm({ entityId: 'agent', name: 'A customs agent', kind: 'partner' });
    const ready = firm({ entityId: 'ready', kind: 'partner', ready: true });
    const on = firm({ entityId: 'on', kind: 'partner', status: 'active' });
    expect(companyOf(row('observed', { companies: [agent, ready, on] }), 'partner')?.entityId).toBe('on');
    expect(companyOf(row('observed', { companies: [agent, ready] }), 'partner')?.entityId).toBe('ready');
    expect(companyOf(row('observed', { companies: [agent] }), 'partner')?.entityId).toBe('agent');
    expect(companyOf(row('observed', { companies: [agent] }), 'own')).toBeUndefined();
    expect(companyOf(row('matched', { companies: [firm()] }), 'match')).toBeUndefined();
  });
});

describe('which step the work is at', () => {
  it('nothing done yet: the first step now, all the others later', () => {
    expect(states(facts(), null)).toEqual({ country: 'now', signups: 'todo', rules: 'todo', company: 'todo', prices: 'todo', test: 'todo', open: 'todo' });
    expect(stepToOpen(countrySteps(facts(), null), facts())).toBe('country');
  });

  it('matching alone needs its one rule, and no company and no prices', () => {
    const f = facts({ laws: [law('unclaimed_goods', 'force'), law('criminal_record', 'open')] });
    expect(states(f, 'match')).toMatchObject({ rules: 'done', company: 'skip', prices: 'skip', test: 'now', open: 'todo' });
    expect(needsOf('open', f, 'match')).toEqual([]);
  });

  it('sign-ups can be left out, and are over once a rule is being answered or goods ever moved there', () => {
    expect(states(facts(), 'own').signups).toBe('now');
    expect(states(facts(), 'own', { signups: true })).toMatchObject({ signups: 'skip', rules: 'now' });
    expect(states(facts({ laws: [law('unclaimed_goods', 'mine'), law('criminal_record', 'open')] }), 'own').signups).toBe('skip');
    expect(states(facts({ row: row('coming') }), 'own').signups).toBe('done');
  });

  it('testers and everybody come after the rules and the company, whatever else is done', () => {
    const f = facts({ row: row('coming'), laws: IN_FORCE, company: record(['legal_name']), priced: true });
    expect(states(f, 'own')).toMatchObject({ company: 'now', prices: 'done', test: 'todo', open: 'todo' });
    expect(states({ ...f, company: record([]) }, 'own')).toMatchObject({ company: 'done', test: 'now', open: 'todo' });
    expect(states({ ...f, company: record([]) }, 'own', { test: true })).toMatchObject({ test: 'skip', open: 'now' });
  });

  it('a change that waits is “now” for whoever can approve it, and “waits” for whoever asked', () => {
    const f = facts({ row: row('coming'), laws: IN_FORCE, company: record([]), testers: 1, proposal: asks('established', { testersOnly: true, mine: true }) });
    expect(states(f, 'own').test).toBe('waits');
    const other = { ...f, me: 'Brian Kamau', proposal: asks('established', { testersOnly: true, mine: false }) };
    expect(states(other, 'own').test).toBe('now');
    expect(stepToOpen(countrySteps(other, 'own'), other)).toBe('test');
  });

  it('opens at what waits for the reader: a rule a colleague answered, or a paper a colleague put on record', () => {
    const rule = facts({ laws: [law('unclaimed_goods', 'theirs'), law('criminal_record', 'open')] });
    expect(stepToOpen(countrySteps(rule, 'own'), rule)).toBe('rules');
    const paper = { documentId: 'd1', kind: 'incorporation', status: 'awaiting_verification', uploadedBy: 'Brian Kamau', mine: false };
    const f = facts({ laws: IN_FORCE, row: row('coming'), company: record(['doc:incorporation', 'legal_name'], { documents: [paper] }) });
    expect(stepToOpen(countrySteps(f, 'own'), f)).toBe('company');
  });

  it('open to everybody: done, and its prices are still to do where it has none', () => {
    const f = facts({ row: row('established', { openedAt: '2026-12-31T09:00:00Z' }), laws: IN_FORCE, company: record([], { status: 'active' }) });
    expect(states(f, 'own')).toMatchObject({ prices: 'now', test: 'skip', open: 'done' });
    expect(states({ ...f, row: row('established', { testersOnly: true, testers: 1 }) }, 'own')).toMatchObject({ test: 'done', open: 'todo' });
    expect(states({ ...f, priced: true, row: row('established', { testersOnly: true, testers: 1 }) }, 'own')).toMatchObject({ test: 'done', open: 'now' });
  });

  it('a country that only matches, taken further with a company of ours, is not there yet', () => {
    const f = facts({ row: row('matched', { openedAt: '2026-10-01T00:00:00Z' }), laws: IN_FORCE, company: record([]), priced: true });
    expect(states(f, 'own')).toMatchObject({ test: 'skip', open: 'now' });
    expect(states(f, 'match').open).toBe('done');
  });
});

describe('whose hands a line of the company is in', () => {
  it('ours, a second one of us, its administrator, its terms, its law, or whoever builds the apps', () => {
    const mine = { documentId: 'd1', kind: 'incorporation', status: 'awaiting_verification', uploadedBy: 'Amina Otieno', mine: true };
    const licence = { documentId: 'd2', kind: 'licence', relatesTo: 'courier', status: 'awaiting_verification', uploadedBy: 'Brian Kamau', mine: false };
    const view = record(['legal_name', 'doc:incorporation', 'licence:courier', 'licence:bond', 'desk_phone', 'country_terms', 'checklist:unclaimed_goods', 'language:pt'], { documents: [mine, licence] });
    expect(companyLines(view, 'Amina Otieno', true).map((l) => [l.item.key, l.by, l.mine])).toEqual([
      ['legal_name', 'us', undefined],
      ['doc:incorporation', 'check', true],
      ['licence:courier', 'check', false],
      ['licence:bond', 'us', undefined],
      ['desk_phone', 'admin', undefined],
      ['country_terms', 'terms', undefined],
      ['checklist:unclaimed_goods', 'rules', undefined],
      ['language:pt', 'build', undefined],
    ]);
  });

  it('nothing left but what others do: the step waits, it is not the reader’s', () => {
    const f = facts({ row: row('coming'), laws: IN_FORCE, company: record(['desk_phone', 'visiting_days']) });
    expect(states(f, 'own').company).toBe('waits');
  });
});

describe('the three changes that are asked for', () => {
  it('a waiting change is one of them, or none: a trade term or a capability switched by hand is no opening', () => {
    expect(doorOf(asks('coming'), blankRow('GH'))).toBe('signups');
    expect(doorOf(asks('matched', { testersOnly: true }), blankRow('GH'))).toBe('test');
    expect(doorOf(asks('matched'), row('coming'))).toBe('open');
    expect(doorOf(asks('matched', { testersOnly: false, opensToPublic: true }), row('matched', { testersOnly: true }))).toBe('open');
    expect(doorOf(asks('matched', { overrides: { claims: true } }), row('matched'))).toBeNull();
    expect(doorOf(undefined, row('matched'))).toBeNull();
  });

  it('says every thing that comes first at once: the rate, the rules, the company, the test list', () => {
    const f = facts({ entry: { ...facts().entry!, priceable: false } });
    expect(needsOf('test', f, 'own')).toEqual(['rate', 'rules', 'company', 'testers']);
    expect(needsOf('open', f, 'own')).toEqual(['rate', 'rules', 'company']);
    expect(needsOf('open', f, 'match')).toEqual(['rate', 'rules']);
    expect(needsOf('signups', f, 'own')).toEqual([]);
    // Goods move there already: a rate is no reason to keep it from going further.
    expect(needsOf('open', { ...f, row: row('matched'), laws: IN_FORCE }, 'match')).toEqual([]);
  });

  it('sends what somebody switched by hand along with it, never a lapsed paper, and lifts the list only where there is one', () => {
    const f = facts({ row: row('matched', { testersOnly: true, overrides: { claims: true } }) });
    expect(doorBody('open', f, 'own')).toEqual({ level: 'established', overrides: { claims: true }, testersOnly: false });
    expect(doorBody('test', f, 'own')).toEqual({ level: 'established', overrides: { claims: true }, testersOnly: true });
    expect(doorBody('open', facts(), 'match')).toEqual({ level: 'matched', overrides: {} });
    expect(doorBody('signups', facts(), 'own')).toEqual({ level: 'coming', overrides: {} });
  });

  it('whoever wrote the terms that go out with it cannot approve it: with two of us, the writer has to ask', () => {
    const f = facts({ company: record([]), terms: { writtenBy: 'Brian Kamau', mine: false } });
    expect(approversOf(['Brian Kamau'], f, 'test', 'own')).toEqual([]);
    expect(approversOf(['Brian Kamau', 'Zawadi'], f, 'open', 'own')).toEqual(['Zawadi']);
    expect(approversOf(['Brian Kamau'], { ...f, terms: { writtenBy: 'Amina Otieno', mine: true } }, 'open', 'own')).toEqual(['Brian Kamau']);
    expect(approversOf(['Brian Kamau'], f, 'signups', 'own')).toEqual(['Brian Kamau']);
    expect(approversOf(null, f, 'open', 'own')).toBeNull();
  });
});

describe('the countries being opened', () => {
  const tick = (country: string, done: number, waiting = 0) => ({ country, done, waiting, total: 2 }) as unknown as ChecklistSummary;
  it('what waits for the reader first; then the others, each with where it stands', () => {
    const rows = [
      { ...row('coming'), jurisdiction: 'ZW' },
      { ...row('established', { testersOnly: true, testers: 0 }), jurisdiction: 'MT' },
      { ...row('observed', { companies: [firm()] }), jurisdiction: 'GH' },
      { ...row('coming'), jurisdiction: 'IE' },
      { ...row('matched'), jurisdiction: 'NL' },
    ];
    const list = openings(rows, [asks('established', { jurisdiction: 'IE', proposedBy: 'Brian Kamau', mine: false }), asks('matched', { proposalId: 'p2', jurisdiction: 'BE', mine: true })], [tick('PT', 1), tick('ES', 0)], 'Amina Otieno', true);
    expect(list[0]).toEqual({ code: 'IE', said: 'yours' });
    expect(list.slice(1)).toEqual([
      { code: 'ZW', said: 'signups' },
      { code: 'MT', said: 'testing', n: 0 },
      { code: 'GH', said: 'company', company: 'SeeBuyGet Ghana' },
      { code: 'BE', said: 'waits' },
      { code: 'PT', said: 'rules' },
    ]);
  });

  it('a partner made ready in a country that is open is no opening', () => {
    const agent = firm({ kind: 'partner', name: 'A customs agent' });
    expect(openings([row('matched', { companies: [agent] })], [], [], undefined, false)).toEqual([]);
    expect(openings([row('observed', { companies: [agent] })], [], [], undefined, false)).toEqual([{ code: 'GH', said: 'company', company: 'A customs agent' }]);
  });
});
