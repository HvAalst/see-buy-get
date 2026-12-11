import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { h } from 'preact';
import { renderToString } from 'preact-render-to-string';
import { readerLocale, setLocale, t, wordsOf, wordsReady } from '../../shared/i18n';
import { quoteWho, type QuoteView } from '../../shared/quote';
import { QuotePanel } from './screens/QuotePanel';
import {
  EMPTY_FEE_FORM,
  kindForLabel,
  EMPTY_IMPORT_FORM,
  EMPTY_ROAD_FORM,
  companyPapers,
  consignmentPapers,
  fileSize,
  partiesDiffer,
  paperFileName,
  paperKindShort,
  readersOf,
  feeQuoteBlocker,
  feeTone,
  knownNotAsked,
  liveGrants,
  outstanding,
  outstandingCount,
  paperTone,
  publishBlocker,
  readinessOf,
  registerBlocker,
  roadBlocker,
  slugOf,
  boxBasis,
  claimLine,
  type ContainerBoxView,
  type ImportDetailView,
  type ImportRow,
  type KnownPaper,
  type RequiredPaperView,
} from './imports';
import type { CompanyDocument } from './company';

const row = (over: Partial<ImportRow> = {}): ImportRow => ({
  importId: 'imp_1',
  code: 'IMP-001',
  status: 'appointed',
  goodsDescription: 'Factory plant',
  originCountry: 'NL',
  destCountry: 'ET',
  destPort: 'Djibouti',
  importerEntityId: 'importer',
  youAre: 'importer',
  accepted: 0,
  asked: 0,
  waitingOnYou: 0,
  feeState: 'none',
  createdAt: '2026-09-16T10:00:00.000Z',
  ...over,
});

const paper = (over: Partial<RequiredPaperView> = {}): RequiredPaperView => ({
  key: 'invoice',
  label: 'Invoice',
  addedBy: 'Selam',
  addedAt: '2026-09-16T10:00:00.000Z',
  stale: false,
  expired: false,
  state: 'waiting',
  ...over,
});

const doc = (over: Partial<CompanyDocument> = {}): CompanyDocument =>
  ({ documentId: 'doc_1', entityId: 'importer', kind: 'licence', title: 'Investment licence', version: 1, fingerprint: 'f', contentType: 'application/pdf', size: 1, uploadedBy: 'Hans', uploadedAt: '2026-09-16', status: 'verified', ...over }) as CompanyDocument;

describe('a container, its papers, and the agent who clears them', () => {
  it('refuses what the server would refuse, before the call is made', () => {
    expect(registerBlocker(EMPTY_IMPORT_FORM)).toBe('tower.imports.need.goods');
    const filled = { ...EMPTY_IMPORT_FORM, goodsDescription: 'Plant', originCountry: 'NL', destCountry: 'ET', destPort: 'Djibouti' };
    expect(registerBlocker(filled)).toBeNull();
    expect(registerBlocker({ ...filled, originCountry: 'Netherlands' })).toBe('tower.imports.need.origin');
    expect(registerBlocker({ ...filled, destCountry: '' })).toBe('tower.imports.need.dest');
    expect(registerBlocker({ ...filled, destPort: '  ' })).toBe('tower.imports.need.port');
    expect(registerBlocker({ ...filled, etaAt: 'soon' })).toBe('tower.imports.need.date');
    expect(registerBlocker({ ...filled, etaAt: '2026-11-01' })).toBeNull();
  });

  it('will not let an agent publish an empty list, or the same paper twice under different wording', () => {
    expect(publishBlocker([])).toBe('tower.imports.need.label');
    expect(publishBlocker([{ label: '   ' }])).toBe('tower.imports.need.label');
    // The server derives the same key from both, so the screen catches it rather than letting the call fail.
    expect(publishBlocker([{ label: 'Packing list' }, { label: 'packing  list' }])).toBe('tower.imports.need.unique');
    expect(publishBlocker([{ label: 'Packing list' }, { label: 'Invoice' }])).toBeNull();
    expect(slugOf('Ministry of Agriculture permit')).toBe('ministry_of_agriculture_permit');
  });

  it('prompts the agent with what OTHERS were asked for here, and drops what is already on their list', () => {
    const known: KnownPaper[] = [
      { key: 'investment_licence', label: 'Investment licence', agents: 4, times: 9, firstAskedAt: '2026-01-01', lastAskedAt: '2026-09-01' },
      { key: 'ministry_of_agriculture_permit', label: 'Ministry of Agriculture permit', agents: 2, times: 3, firstAskedAt: '2026-02-01', lastAskedAt: '2026-08-01' },
    ];
    // The agent has thought of the licence and not of the permit — which is the two-week container, exactly.
    const missed = knownNotAsked(known, [{ label: 'Investment licence' }]);
    expect(missed.map((k) => k.key)).toEqual(['ministry_of_agriculture_permit']);
    // Nothing is proposed once the agent has listed everything others asked for.
    expect(knownNotAsked(known, [{ label: 'Investment licence' }, { key: 'ministry_of_agriculture_permit', label: 'MoA permit' }])).toEqual([]);
  });

  it('says nothing before it has read, and counts only what is waiting on this reader', () => {
    expect(outstandingCount(null)).toBeNull();
    expect(outstandingCount([])).toBe(0);
    expect(outstandingCount([row({ waitingOnYou: 2 }), row({ waitingOnYou: 1 })])).toBe(3);
  });

  it('shows an accepted paper that cannot be relied on as loudly as a rejected one', () => {
    expect(paperTone(paper({ state: 'accepted' }))).toBe('ok');
    expect(paperTone(paper({ state: 'supplied' }))).toBe('warn');
    expect(paperTone(paper({ state: 'waiting' }))).toBe('quiet');
    expect(paperTone(paper({ state: 'rejected' }))).toBe('bad');
    // The failure this slice exists to prevent must never look calm.
    expect(paperTone(paper({ state: 'accepted', expired: true }))).toBe('bad');
    expect(paperTone(paper({ state: 'accepted', stale: true }))).toBe('bad');
  });

  it('puts what is still in the way at the top, and keeps a broken acceptance in the list', () => {
    const detail = {
      ...row({ accepted: 2, asked: 3 }),
      required: [paper({ key: 'a', label: 'A', state: 'accepted' }), paper({ key: 'b', label: 'B', state: 'waiting' }), paper({ key: 'c', label: 'C', state: 'accepted', expired: true })],
      documents: [],
      grants: [],
      money: { canBill: true, canPayOut: true },
      customsHolds: [],
      clearance: { entries: [] },
      cargoGaps: [],
    } as ImportDetailView;
    expect(outstanding(detail).map((p) => p.key)).toEqual(['b', 'c']);
    expect(readinessOf(detail)).toEqual({ accepted: 2, asked: 3, done: false });
    expect(readinessOf({ accepted: 3, asked: 3 })).toMatchObject({ done: true });
    // Nothing asked for yet is not "done" — an empty list is not a cleared container.
    expect(readinessOf({ accepted: 0, asked: 0 }).done).toBe(false);
  });

  it('separates the papers a standing grant reaches from the ones tied to this container', () => {
    const docs = [doc({ documentId: 'd1' }), doc({ documentId: 'd2', relatesTo: 'IMP-001', kind: 'packing_list' }), doc({ documentId: 'd3', relatesTo: 'IMP-002', kind: 'packing_list' }), doc({ documentId: 'd4', status: 'superseded' })];
    expect(companyPapers(docs).map((d) => d.documentId)).toEqual(['d1']);
    // A licence that names its licence is still a company paper (2026-12-11), not a stray container paper.
    expect(companyPapers([doc({ documentId: 'd5', relatesTo: 'investment' })]).map((d) => d.documentId)).toEqual(['d5']);
    expect(consignmentPapers(docs, 'imp-001').map((d) => d.documentId)).toEqual(['d2']);
  });

  it('refuses a fee, a receipt and a road leg that the server would refuse anyway', () => {
    expect(feeQuoteBlocker(EMPTY_FEE_FORM)).toBe('quote.lines.needAmount');
    // 2026-12-11 (part 5) — line by line: every line a real amount, and "another cost" named.
    const fee = (amount: string) => [{ kind: 'agent_fee' as const, label: '', amount }];
    expect(feeQuoteBlocker({ ...EMPTY_FEE_FORM, lines: fee('0') })).toBe('quote.lines.needAmount');
    expect(feeQuoteBlocker({ ...EMPTY_FEE_FORM, lines: fee('lots') })).toBe('quote.lines.needAmount');
    expect(feeQuoteBlocker({ ...EMPTY_FEE_FORM, lines: fee('4500'), note: 'Port dues' })).toBeNull();
    expect(feeQuoteBlocker({ ...EMPTY_FEE_FORM, lines: [...fee('4500'), { kind: 'duty_tax', label: '', amount: '' }] })).toBe('quote.lines.needAmount');
    expect(feeQuoteBlocker({ ...EMPTY_FEE_FORM, lines: [...fee('4500'), { kind: 'other', label: ' ', amount: '20' }] })).toBe('quote.lines.needLabel');
    // A currency is optional, and three letters when given.
    expect(feeQuoteBlocker({ ...EMPTY_FEE_FORM, lines: fee('4500'), currency: 'birr' })).toBe('tower.imports.needCurrency');
    expect(feeQuoteBlocker({ ...EMPTY_FEE_FORM, lines: fee('4500'), currency: 'usd' })).toBeNull();

    // The reference is the whole point of a receipt: without it nothing can be checked afterwards.

    /*
     * BOTH ENDS ARE PLACES NOW, chosen from the company's own list rather than typed.
     *
     * The case this replaces asserted that a latitude of "0" is a real coordinate and must not be read
     * as "not given" — a genuine trap, and one that cannot happen any more: a place is an id or it is
     * nothing, and half a place is not expressible.
     */
    expect(roadBlocker(EMPTY_ROAD_FORM)).toBe('tower.imports.needPort');
    expect(roadBlocker({ pickupSiteId: 'site_1', destSiteId: '', weightKg: '10' })).toBe('tower.imports.needDest');
    expect(roadBlocker({ pickupSiteId: 'site_1', destSiteId: 'site_2', weightKg: '0' })).toBe('tower.imports.needAmount');
    expect(roadBlocker({ pickupSiteId: 'site_1', destSiteId: 'site_2', weightKg: '12000' })).toBeNull();
  });

  it('shows a fee as settled only once money actually arrived', () => {
    expect(feeTone('none')).toBe('quiet');
    expect(feeTone('quoted')).toBe('warn');
    // Agreed is not paid — it stays somebody's turn to act.
    expect(feeTone('accepted')).toBe('warn');
    expect(feeTone('paid')).toBe('ok');
  });

  it('reads "who can see our papers" as the live grants only', () => {
    const grants = [
      { grantId: 'g1', scope: 'company' as const, ownerEntityId: 'importer', readerEntityId: 'agent', grantedBy: 'Hans', grantedAt: '2026-09-16' },
      { grantId: 'g2', scope: 'consignment' as const, ownerEntityId: 'importer', readerEntityId: 'old', grantedBy: 'Hans', grantedAt: '2026-08-01', revokedAt: '2026-09-01', revokedBy: 'Hans' },
    ];
    expect(liveGrants(grants).map((g) => g.grantId)).toEqual(['g1']);
  });

  it('says which side you are on only where the rows on screen disagree about it', () => {
    const mine = [{ youAre: 'importer' as const }, { youAre: 'importer' as const }];
    const both = [{ youAre: 'importer' as const }, { youAre: 'agent' as const }];
    expect(partiesDiffer(mine)).toBe(false);
    expect(partiesDiffer(both)).toBe(true);
    // An empty page disagrees about nothing, and a page of one has nothing to be told apart from.
    expect(partiesDiffer([])).toBe(false);
    expect(partiesDiffer([{ youAre: 'agent' as const }])).toBe(false);
  });

  it('names a downloaded paper from the SERVER content type, never from the title', () => {
    // A paper called "invoice.pdf" that is actually a photograph is the case worth getting right.
    expect(paperFileName({ title: 'invoice.pdf', contentType: 'image/jpeg', documentId: 'doc_1' })).toBe('invoice.pdf.jpg');
    expect(paperFileName({ title: 'Bill of lading', contentType: 'application/pdf', documentId: 'doc_2' })).toBe('Bill of lading.pdf');
  });

  it('takes the slashes out of a typed title, and falls back to the id when nothing is left', () => {
    expect(paperFileName({ title: 'C/O 2026: Kenya', contentType: 'application/pdf', documentId: 'doc_3' })).toBe('C O 2026 Kenya.pdf');
    expect(paperFileName({ title: '///', contentType: 'application/pdf', documentId: 'doc_4' })).toBe('doc_4.pdf');
  });

  it('says a size a person can judge', () => {
    expect(fileSize(400)).toBe('400 B');
    expect(fileSize(2048)).toBe('2.0 KB');
    expect(fileSize(5 * 1024 * 1024)).toBe('5 MB');
    expect(fileSize(Number.NaN)).toBe('—');
  });

  it('puts the extension on the tile, in letters, because this product uses no emoji', () => {
    expect(paperKindShort('application/pdf')).toBe('PDF');
    expect(paperKindShort('image/jpeg')).toBe('JPG');
    expect(paperKindShort('application/vnd.oasis.opendocument.text')).toBe('VND.');
  });

  it('works out who can read ONE paper from the grants, and a consignment grant never reaches a company paper', () => {
    const grants = [
      { grantId: 'g1', scope: 'consignment' as const, ownerEntityId: 'imp', readerEntityId: 'agent-a', grantedBy: 'Hans', grantedAt: '2026-09-16' },
      { grantId: 'g2', scope: 'company' as const, ownerEntityId: 'imp', readerEntityId: 'agent-b', grantedBy: 'Hans', grantedAt: '2026-09-16' },
      { grantId: 'g3', scope: 'company' as const, ownerEntityId: 'imp', readerEntityId: 'gone', grantedBy: 'Hans', grantedAt: '2026-08-01', revokedAt: '2026-09-01', revokedBy: 'Hans' },
    ];
    // A company paper: only the company-scoped grant reaches it, and a revoked one reaches nothing.
    expect(readersOf({ kind: 'certificate_of_incorporation' }, 'IMP-097', grants)).toEqual(['agent-b']);
    // 2026-12-11 — only the papers a clearance asks about the company: never a director's ID or the bank's letter…
    expect(readersOf({ kind: 'representative_id' }, 'IMP-097', grants)).toEqual([]);
    expect(readersOf({ kind: 'bank_confirmation' }, 'IMP-097', grants)).toEqual([]);
    // …and a licence naming its licence is the company's, read under the standing grant.
    expect(readersOf({ kind: 'licence', relatesTo: 'investment' }, 'IMP-097', grants)).toEqual(['agent-b']);
    // A paper the importer handed over on THIS container's list is read under this container's grant, whatever its kind.
    expect(readersOf({ kind: 'representative_id', documentId: 'd9' }, 'IMP-097', grants, new Set(['d9']))).toEqual(['agent-a']);
    // THE TWO SCOPES DO NOT NEST, which is the thing worth asserting: a company grant is a grant over the
    // company's OWN papers, and it does not reach into a container's. The server says the same
    // (`visibleDocuments`), so the screen must not promise a wider audience than the server allows.
    expect(readersOf({ relatesTo: 'IMP-097' }, 'IMP-097', grants)).toEqual(['agent-a']);
    // And another container's paper is not on this container at all.
    expect(readersOf({ relatesTo: 'IMP-014' }, 'IMP-097', grants)).toEqual([]);
  });
});

describe('reconciling the agent-s words with our kinds of paper', () => {
  it('lands a plainly-named paper on its own kind, longest phrase first', () => {
    expect(kindForLabel('Packing list')).toBe('packing_list');
    expect(kindForLabel('Original bill of lading, 3 copies')).toBe('bill_of_lading');
    // Two kinds start with the same word; the longer phrase is the one that was meant.
    expect(kindForLabel('Certificate of origin')).toBe('certificate_of_origin');
    expect(kindForLabel('Certificate of incorporation')).toBe('certificate_of_incorporation');
  });

  it('reads an investment licence as a licence, in either spelling', () => {
    // The paper the user was looking at. We do not know what an investment licence IS — but we can see
    // that it is a licence, which is enough to set the kind and no more than we are entitled to say.
    expect(kindForLabel('Investment licence')).toBe('licence');
    expect(kindForLabel('Investment license')).toBe('licence');
  });

  it('takes the plural as the same paper', () => {
    expect(kindForLabel('Import permits')).toBe('import_permit');
    expect(kindForLabel('Trading licences')).toBe('licence');
  });

  it('says other rather than guessing, and stops at a word boundary', () => {
    expect(kindForLabel('KEBS pre-export verification')).toBe('other');
    expect(kindForLabel('')).toBe('other');
    // The boundary that matters: a word merely STARTING with a kind is not that kind. A licenced
    // warehouse note is a note about a warehouse, and filing it as somebody-s licence would be wrong.
    expect(kindForLabel('Licenced warehouse note')).toBe('other');
  });
});

// 2026-12-08 — the staff-names sweep, family D, group 2: a party to an import or a quotation is handed no name of staff, only the
// mark, and the screen says "SeeBuyGet staff" in its reader's language; a name it IS handed is shown as it came.
describe('who did it, on an import and its quotation', () => {
  const staffQuote: QuoteView = {
    quoteId: 'quo_1',
    subject: { kind: 'import', id: 'imp_1', code: 'IMP-1' },
    issuer: { name: 'Selam Clearing' },
    payer: { name: 'Hans Imports' },
    amount: 18000,
    currency: 'ETB',
    proforma: { fileName: 'proforma.pdf', contentType: 'application/pdf', size: 1000, fingerprint: 'abc', addedByStaff: true, addedAt: '2026-12-01T10:00:00Z' },
    status: 'paid',
    paidAt: '2026-12-02T10:00:00Z',
    paidByStaff: true,
    history: [{ at: '2026-12-01T10:00:00Z', byStaff: true, what: 'quoted' }],
    createdAt: '2026-12-01T10:00:00Z',
    createdByStaff: true,
  };

  it('says SeeBuyGet staff where only the mark came, the name where one came, and nothing where neither did', () => {
    expect(t('common.seeBuyGetStaff')).toBe('SeeBuyGet staff');
    expect(quoteWho(undefined, true, t)).toBe(t('common.seeBuyGetStaff'));
    expect(quoteWho('Selam', undefined, t)).toBe('Selam');
    // Staff read the record whole: the name is there beside the mark, and the name is what they read.
    expect(quoteWho('Ops One', true, t)).toBe('Ops One');
    expect(quoteWho(undefined, undefined, t)).toBe('');
  });

  it('shows a quotation staff confirmed paid and attached the proforma to as SeeBuyGet staff, never as nobody', () => {
    const html = renderToString(h(QuotePanel, { quote: staffQuote, api: null, canChange: false, onChanged: () => undefined }));
    expect(html).toContain(t('quote.paidBy', { who: t('common.seeBuyGetStaff'), when: '2026-12-02' }));
    expect(html).toContain(t('quote.proformaBy', { who: t('common.seeBuyGetStaff'), when: '2026-12-01' }));
  });
});
/*
 * 2026-12-09 — THE BOX CLOCK'S SENTENCE IN THE READER'S LANGUAGE (the owner: "go ahead with the weaknesses", C). The server writes it in
 * English; the console says the same sentence from the box's own fields, with whose figure it is — "SeeBuyGet staff" where staff
 * said it for a party, never the name of staff.
 */
describe('the box clock, said in the reader’s language', () => {
  afterEach(() => setLocale('en'));
  const box = (over: Partial<ContainerBoxView>): ContainerBoxView => ({
    containerNo: 'MSCU1234565', firstSeenAt: '2026-11-01T00:00:00Z', timesUsed: 1, interchange: [], freeDays: [],
    clock: { kind: 'unknown', overdue: false, basis: 'THE SERVER SENTENCE' },
    ...over,
  });
  const running = box({
    outGatedAt: '2026-11-02T08:00:00Z',
    clock: { kind: 'detention', since: '2026-11-02T08:00:00Z', daysElapsed: 3, freeDays: 7, freeDaysBy: 'Amina', dueBackAt: '2026-11-09T08:00:00Z', daysLeft: 4, overdue: false, basis: 'THE SERVER SENTENCE' },
  });

  it('a clock running on a claim: what runs, the day of how many, and whose figure', () => {
    const said = boxBasis(running, t);
    expect(said).toMatch(/^Detention since .+: day 3 of the 7 free days Amina says it was given, due back .+\. That figure is theirs/);
    expect(said).not.toContain('THE SERVER SENTENCE');
  });

  it('a figure staff said for the importer names SeeBuyGet staff, never the person', () => {
    const said = boxBasis(box({ ...running, clock: { ...running.clock, freeDaysByStaff: true, freeDaysBy: 'Ops One' } }), t);
    expect(said).toContain(`${t('common.seeBuyGetStaff')} says`);
    expect(said).not.toContain('Ops One');
  });

  it('over its free days, and how long it stood inside first', () => {
    const said = boxBasis(box({ ...running, clock: { ...running.clock, daysElapsed: 9, daysLeft: -2, overdue: true, demurrageDays: 1 } }), t);
    expect(said).toMatch(/^Detention ran out on .+: day 9 of 7 free days, 2 days over\./);
    expect(said).toMatch(/It stood 1 day inside the terminal before the gate\.$/);
  });

  it('no claim, nothing recorded, bought, and returned by the leg home', () => {
    expect(boxBasis(box({ arrivedAt: '2026-11-01T00:00:00Z', clock: { kind: 'demurrage', since: '2026-11-01T00:00:00Z', daysElapsed: 1, overdue: false, basis: 'x' } }), t)).toMatch(/^Demurrage has been running since .+ — 1 day inside the terminal\. Nobody has said/);
    expect(boxBasis(box({}), t)).toBe(t('tower.imports.basis.unknown'));
    expect(boxBasis(box({ ending: 'bought', endedAt: '2026-11-20T00:00:00Z', endedBy: 'Ops One', endedByStaff: true, clock: { kind: 'stopped', overdue: false, basis: 'x' } }), t)).toMatch(new RegExp(`^Bought out of the line’s fleet on .+, recorded by ${t('common.seeBuyGetStaff')}\\.`));
    const home = boxBasis(box({ outGatedAt: '2026-11-02T00:00:00Z', ending: 'returned', returnedAt: '2026-11-07T00:00:00Z', endedAt: '2026-11-07T00:00:00Z', endedBy: 'FRT-2, the leg that took it back', endedByLeg: 'FRT-2', endedWhere: 'Modjo depot', clock: { kind: 'stopped', overdue: false, demurrageDays: 2, basis: 'x' } }), t);
    expect(home).toMatch(/^Returned to Modjo depot on .+, recorded by FRT-2, the leg that took it back, 5 days after it left the terminal\. It stood 2 days inside/);
  });

  it('the screen says the sentence through boxBasis, never the server’s English as it came', () => {
    const screen = readFileSync('src/apps/tower/screens/ImportsScreen.tsx', 'utf8');
    expect(screen).toContain('{boxBasis(detail.box, t)}');
    expect(screen).not.toMatch(/\{detail\.box\.clock\.basis\}/);
  });

  it('an older server without the day it ended: its own sentence, as before', () => {
    expect(boxBasis(box({ ending: 'bought', clock: { kind: 'stopped', overdue: false, basis: 'THE SERVER SENTENCE' } }), t)).toBe('THE SERVER SENTENCE');
  });

  it('said in Swahili to a reader who reads Swahili, never the English', async () => {
    wordsOf('tower-business'); // the console's own words, as its english.ts names them
    setLocale('sw');
    await wordsReady('sw');
    const said = boxBasis(running, t);
    expect(said).toMatch(/^Detention tangu .+: siku ya 3 kati ya siku 7 za bure ambazo Amina anasema/);
    expect(said).not.toMatch(/free days/);
  });
});

/*
 * 2026-12-09 — EVERY CLAIM OF FREE DAYS IN THE READER'S LANGUAGE (C2): which clock in the words the form chose it by, and the
 * day as the reader's locale writes it — never the code "detention" and an ISO date.
 */
describe('a claim of free days, in the reader’s language', () => {
  afterEach(() => setLocale('en'));
  const claim = { kind: 'demurrage' as const, days: 14, at: '2026-11-03T23:30:00Z' };

  it('names the clock in its words and writes the day the reader’s way, the day UTC has', () => {
    const said = claimLine(claim, 'Amina', t);
    expect(said).toBe(t('tower.imports.clockClaim', { kind: t('tower.imports.freeDays.demurrage'), n: 14, by: 'Amina', d: new Date(claim.at).toLocaleDateString(readerLocale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) }));
    expect(said).not.toMatch(/^demurrage:/);
    expect(said).not.toContain('2026-11-03');
    expect(claimLine({ ...claim, kind: 'detention' }, 'Amina', t)).toMatch(new RegExp(`^${t('tower.imports.freeDays.detention')}: 14 days`));
  });

  it('the screen says each claim through claimLine, never the kind as it came', () => {
    const screen = readFileSync('src/apps/tower/screens/ImportsScreen.tsx', 'utf8');
    expect(screen).toContain('claimLine(c, quoteWho(c.by, c.byStaff, t), t)');
    expect(screen).not.toMatch(/kind: c\.kind, n: c\.days/);
  });

  it('said in Swahili, with the month in Swahili', async () => {
    wordsOf('tower-business');
    setLocale('sw');
    await wordsReady('sw');
    const said = claimLine(claim, 'Amina', t);
    expect(said).toMatch(/^Demurrage — likiwa ndani ya terminali: siku 14, imesemwa na Amina tarehe 3 Nov 2026$/);
  });
});

/*
 * 2026-12-09 — STAFF ACT FOR NO COMPANY (the owner: "refuse staff acting for a company"). The server refuses staff every step of
 * an import, so the console shows staff no button for one — the gate, the leg home and the container's own record included —
 * and says why once, at the top, in the reader's language (tower.imports.staffOnly).
 */
describe('staff read an import and act for neither party', () => {
  const screen = readFileSync('src/apps/tower/screens/ImportsScreen.tsx', 'utf8');

  it('shows staff no button for what happened at the gate, the leg home or the container', () => {
    expect(screen).toContain("{isCompany && (!detail.box!.ending || g.side === 'in') ? (");
    expect(screen).toContain(') : isCompany && !detail.box.ending ? (');
    expect(screen).toContain('{isCompany && !detail.box.ending ? (');
    // No step of the container's is offered on its ending alone, whoever reads.
    expect(screen).not.toMatch(/\{!detail\.box!?\.ending|: !detail\.box\.ending \?/);
  });

  it('says why to staff, once, in their words', () => {
    expect(screen).toContain(`{!isCompany ? <p class="cons__caveat">{t('tower.imports.staffOnly')}</p> : null}`);
    expect(t('tower.imports.staffOnly')).toMatch(/nothing here is yours to act on/);
  });
});
