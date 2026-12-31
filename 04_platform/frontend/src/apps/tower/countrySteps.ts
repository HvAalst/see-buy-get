import type { StepState } from './GuidedSteps';
import type { ChecklistItem, ChecklistItemView, ChecklistSummary } from './checklist';
import type { CompanyDocument, CompanyRecordView, ReadinessItem } from './company';
import { PRESENCE_LEVELS, blankRow, overridesOf, ownOf, pendingFor, takesGoods, type CatalogueCountry, type PresenceCapability, type PresenceCompany, type PresenceLevel, type PresenceProposalRow, type PresenceRow } from './presence';

/**
 * 2026-12-31 — OPENING A COUNTRY, STEP BY STEP (the owner: "opening a country is next"): what each step needs and what stands in the way,
 * worked out from what the server has. Some twenty things on six pages, in an order that was said nowhere. Nothing is kept on this computer:
 * the work is left at any step, and gone on with by a colleague.
 */
export const COUNTRY_STEPS = ['country', 'signups', 'rules', 'company', 'prices', 'test', 'open'] as const;
export type CountryStep = (typeof COUNTRY_STEPS)[number];

/** How we work in a country: we only match, a local partner stands in for us, or a company of our own is there. */
export const COUNTRY_WAYS = ['match', 'partner', 'own'] as const;
export type CountryWay = (typeof COUNTRY_WAYS)[number];
/** The standing each way works at. */
export const WAY_LEVEL: Record<CountryWay, PresenceLevel> = { match: 'matched', partner: 'partnered', own: 'established' };

/** The three changes of a country's standing the steps ask for, each approved by somebody else: sign-ups, testers only, everybody. */
export type Door = 'signups' | 'test' | 'open';

/** What the server says of one country, as the steps read it. */
export interface CountryFacts {
  code: string;
  entry?: CatalogueCountry;
  row: PresenceRow;
  /** The change that waits for a second person. */
  proposal?: PresenceProposalRow;
  /** What its law says: goods nobody collects, and criminal records. */
  laws: ChecklistItemView[];
  /** The company of the way we work there, with its papers. */
  company?: CompanyRecordView;
  /** How many numbers are on its test list. */
  testers: number;
  /** A price card is approved, in force or to start on its day. */
  priced: boolean;
  /** Its terms of use naming the company, waiting for the switch-on: who wrote them, and whether that is the reader. */
  terms?: { writtenBy: string; mine: boolean };
  me?: string;
  named: boolean;
}

const rank = (level: PresenceLevel): number => PRESENCE_LEVELS.indexOf(level);

/** Goods move there and everybody may use the apps, not its testers alone. */
export const openToAll = (row: PresenceRow): boolean => takesGoods(row.level) && !row.testersOnly;

/** How we work there, as far as anything already done says so; null where nothing does yet. */
export function wayOf(row: PresenceRow, proposal?: PresenceProposalRow): CountryWay | null {
  const level = proposal && rank(proposal.level) > rank(row.level) ? proposal.level : row.level;
  const has = (kind: 'sister' | 'partner') => (row.companies ?? []).some((c) => c.kind === kind);
  if (level === 'established' || has('sister')) return 'own';
  if (level === 'partnered') return 'partner';
  if (takesGoods(level)) return 'match';
  return has('partner') ? 'partner' : null;
}

/** The company of the way we work there, as the server picks it: one that is on first, then one that is ready, then the first on record. */
export function companyOf(row: PresenceRow, way: CountryWay | null): PresenceCompany | undefined {
  if (way === 'match') return undefined;
  const of = (row.companies ?? []).filter((c) => c.kind === (way === 'partner' ? 'partner' : 'sister'));
  return of.find((c) => c.status === 'active') ?? of.find((c) => c.ready) ?? of[0];
}

/** Which of the three changes a waiting one is; null for any other: a trade term, a capability switched on by hand. */
export function doorOf(proposal: PresenceProposalRow | undefined, row: PresenceRow): Door | null {
  if (!proposal) return null;
  if (proposal.level === 'coming') return row.capabilities.signUp ? null : 'signups';
  if (!takesGoods(proposal.level)) return null;
  const moves = proposal.level !== row.level || Boolean(proposal.opensToPublic) || !row.capabilities.takeIn;
  if (!moves) return null;
  return proposal.testersOnly ? 'test' : 'open';
}

/** Whether a waiting change is the reader's own: they asked for it, so somebody else approves it. */
export const askedByMe = (f: Pick<CountryFacts, 'proposal' | 'me' | 'named'>): boolean => Boolean(f.proposal && ownOf(f.proposal.mine, f.named, f.me, f.proposal.proposedBy));

/** The lines of its law that have to be in force first: goods nobody collects where we only match; both where a company answers. */
export const lawsFor = (way: CountryWay | null): ChecklistItem[] => (way === 'match' || way === null ? ['unclaimed_goods'] : ['unclaimed_goods', 'criminal_record']);

/* ---------------------------------------------------------------- the company -- */

/** Whose hands a line of the company's readiness is in: one of us, a second one of us, its own administrator, or whoever builds the apps. */
export type LineBy = 'us' | 'check' | 'admin' | 'terms' | 'rules' | 'build';
export const LINE_ORDER: readonly LineBy[] = ['us', 'check', 'terms', 'admin', 'rules', 'build'];
const ADMINS_OWN = new Set(['visitors_address', 'visiting_days', 'desk_phone', 'partner_account']);

/** The paper a line waits for: put on record, and not looked at by a second person yet. */
export function paperWaiting(key: string, documents: CompanyDocument[]): CompanyDocument | undefined {
  const [head, ...rest] = key.split(':');
  const tail = rest.join(':');
  const kind = head === 'doc' ? tail : head === 'licence' ? 'licence' : head === 'insurance' ? 'insurance_policy' : head === 'obligation' ? 'obligation_registration' : '';
  if (!kind) return undefined;
  return documents.find((d) => d.status === 'awaiting_verification' && d.kind === kind && (head === 'doc' || d.relatesTo === tail));
}

export interface CompanyLine {
  item: ReadinessItem;
  by: LineBy;
  /** A paper waiting for a second person that the reader put on record themselves. */
  mine?: boolean;
}

/** What still has to be done before the company can be switched on, each with whose hands it is in. */
export function companyLines(view: CompanyRecordView, me: string | undefined, named: boolean): CompanyLine[] {
  return (view.readiness?.items ?? [])
    .filter((i) => !i.met)
    .map((item): CompanyLine => {
      if (item.key.startsWith('checklist:')) return { item, by: 'rules' };
      if (item.key.startsWith('language:')) return { item, by: 'build' };
      if (item.key === 'country_terms') return { item, by: 'terms' };
      if (ADMINS_OWN.has(item.key)) return { item, by: 'admin' };
      const paper = paperWaiting(item.key, view.documents);
      return paper ? { item, by: 'check', mine: ownOf(paper.mine, named, me, paper.uploadedBy ?? '') } : { item, by: 'us' };
    });
}

/** Ready to be switched on, or switched on already. */
export const companyReady = (view: CompanyRecordView | undefined): boolean => Boolean(view && (view.entity.status === 'active' || view.readiness?.ready));

/* ------------------------------------------------------------------ the steps -- */

export interface CountryStepRow {
  key: CountryStep;
  state: StepState;
}
/** What the reader left out in this sitting: taking sign-ups first, or testing first. */
export interface LeftOut {
  signups?: boolean;
  test?: boolean;
}

export function countrySteps(f: CountryFacts, way: CountryWay | null, left: LeftOut = {}): CountryStepRow[] {
  const { row, proposal } = f;
  const door = doorOf(proposal, row);
  const target = way ? WAY_LEVEL[way] : null;
  const arrived = Boolean(target && takesGoods(row.level) && rank(row.level) >= rank(target));
  const everybody = openToAll(row);
  const asked = (d: Door): StepState | null => (door === d ? (askedByMe(f) ? 'waits' : 'now') : null);

  const need = lawsFor(way).map((item) => f.laws.find((l) => l.item === item));
  const missing = need.filter((l) => !l?.current);
  const lawsBegun = f.laws.some((l) => l.current || l.pending);
  const lines = f.company && !companyReady(f.company) ? companyLines(f.company, f.me, f.named) : [];

  // Each step's own state; `go`: to do, and the first of them is the one the work is at.
  const own: Record<CountryStep, StepState | 'go'> = {
    country: way ? 'done' : 'go',
    signups: asked('signups') ?? (row.capabilities.signUp ? 'done' : row.openedAt || lawsBegun || left.signups ? 'skip' : 'go'),
    rules: !missing.length ? 'done' : missing.every((l) => l?.pending?.mine) ? 'waits' : 'go',
    company: way === 'match' ? 'skip' : companyReady(f.company) ? 'done' : lines.length && lines.every((l) => l.by === 'admin' || l.by === 'build' || (l.by === 'check' && l.mine)) ? 'waits' : 'go',
    prices: way === 'match' || way === 'partner' ? 'skip' : f.priced ? 'done' : 'go',
    test: asked('test') ?? (everybody ? 'skip' : row.testersOnly && arrived ? 'done' : left.test ? 'skip' : 'go'),
    open: everybody && arrived ? 'done' : (asked('open') ?? 'go'),
  };
  // Testers and everybody come after what has to be in order first; one that waits for somebody else holds up what follows it.
  const settled = (s: StepState | 'go') => s === 'done' || s === 'skip';
  const ready = settled(own.country) && settled(own.rules) && settled(own.company);
  let found = false;
  return COUNTRY_STEPS.map((key) => {
    const s = own[key];
    if (s !== 'go') return { key, state: s };
    const held = (key === 'test' && !ready) || (key === 'open' && (!ready || !settled(own.test)));
    if (held || found) return { key, state: 'todo' as const };
    found = true;
    return { key, state: 'now' as const };
  });
}

/**
 * The step the steps open at: what waits for the reader first (a change a colleague asked for, a rule somebody else filled in, a paper to look
 * at), then the first that is to be done, then what waits for somebody else. Everything done: the last, which says so.
 */
export function stepToOpen(steps: CountryStepRow[], f: CountryFacts): CountryStep {
  const door = doorOf(f.proposal, f.row);
  if (door && !askedByMe(f)) return door;
  const state = (k: CountryStep) => steps.find((s) => s.key === k)?.state;
  if (state('rules') !== 'done' && f.laws.some((l) => l.pending && !l.pending.mine)) return 'rules';
  if (state('company') !== 'done' && f.company && companyLines(f.company, f.me, f.named).some((l) => l.by === 'check' && !l.mine)) return 'company';
  return steps.find((s) => s.state === 'now')?.key ?? steps.find((s) => s.state === 'waits')?.key ?? 'open';
}

/* ------------------------------------------------------------------ the doors -- */

/** What has to be in order before one of the three changes can be asked for; each is a step, or a page, away. */
export type Need = 'rate' | 'rules' | 'company' | 'testers';
export function needsOf(door: Door, f: CountryFacts, way: CountryWay | null): Need[] {
  if (door === 'signups') return [];
  const out: Need[] = [];
  if (!f.row.capabilities.takeIn && f.entry && !f.entry.priceable) out.push('rate');
  if (lawsFor(way).some((item) => !f.laws.find((l) => l.item === item)?.current)) out.push('rules');
  if (way !== 'match' && !companyReady(f.company)) out.push('company');
  if (door === 'test' && !f.testers) out.push('testers');
  return out;
}

/** What is sent to ask for it: what somebody switched on or off there by hand goes with it, so that it stays. */
export function doorBody(door: Door, f: Pick<CountryFacts, 'row'>, way: CountryWay): { level: PresenceLevel; overrides: Partial<Record<PresenceCapability, boolean>>; testersOnly?: boolean } {
  const overrides = overridesOf(f.row);
  if (door === 'signups') return { level: 'coming', overrides };
  if (door === 'test') return { level: WAY_LEVEL[way], overrides, testersOnly: true };
  return { level: WAY_LEVEL[way], overrides, ...(f.row.testersOnly ? { testersOnly: false } : {}) };
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
/**
 * WHO CAN APPROVE IT, once the terms it publishes are counted in: whoever wrote them cannot. Null where the list of staff could not be had.
 * With two of us, the one who wrote the terms has to be the one who asks: asked by the other, neither could approve it.
 */
export function approversOf(people: string[] | null, f: Pick<CountryFacts, 'terms' | 'company'>, door: Door, way: CountryWay | null): string[] | null {
  if (!people || door === 'signups' || way !== 'own' || !f.terms || f.terms.mine) return people;
  const writer = f.terms.writtenBy;
  return people.filter((p) => !same(p, writer));
}

/* ------------------------------------------------------- what is under way -- */

/** One country being opened, and where it stands, for the page it is opened from. */
export interface OpeningLine {
  code: string;
  said: 'yours' | 'waits' | 'testing' | 'signups' | 'company' | 'rules';
  n?: number;
  company?: string;
}
/** Every country somebody began to open and that is not open to everybody yet; what waits for the reader first. */
export function openings(rows: PresenceRow[], proposals: PresenceProposalRow[] | null, ticks: ChecklistSummary[], me: string | undefined, named: boolean): OpeningLine[] {
  const out: OpeningLine[] = [];
  for (const row of rows) {
    const code = row.jurisdiction;
    const proposal = pendingFor(proposals, code);
    // A draft of ours; or of a partner, where nothing moves yet: in a country that is open, more partners may be made ready at any time.
    const company = companyOf(row, wayOf(row));
    const draft = company?.status === 'draft' && (company.kind === 'sister' || !row.capabilities.takeIn) ? company : undefined;
    const tick = ticks.find((x) => x.country === code);
    if (doorOf(proposal, row)) out.push({ code, said: askedByMe({ proposal, me, named }) ? 'waits' : 'yours' });
    else if (row.testersOnly) out.push({ code, said: 'testing', n: row.testers ?? 0 });
    else if (row.level === 'coming') out.push({ code, said: 'signups' });
    else if (draft) out.push({ code, said: 'company', company: draft.name });
    else if (!row.capabilities.takeIn && tick && (tick.done || tick.waiting)) out.push({ code, said: 'rules' });
  }
  // A change asked for a country that has no row of its own yet, and rules filled in for one.
  for (const p of proposals ?? []) if (p.status === 'pending' && !rows.some((r) => r.jurisdiction === p.jurisdiction) && doorOf(p, blankRow(p.jurisdiction))) out.push({ code: p.jurisdiction, said: askedByMe({ proposal: p, me, named }) ? 'waits' : 'yours' });
  for (const x of ticks) if ((x.done || x.waiting) && !rows.some((r) => r.jurisdiction === x.country) && !out.some((o) => o.code === x.country)) out.push({ code: x.country, said: 'rules' });
  return out.sort((a, b) => Number(b.said === 'yours') - Number(a.said === 'yours'));
}
