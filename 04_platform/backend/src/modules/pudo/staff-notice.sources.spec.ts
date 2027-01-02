import { STAFF_AREAS } from '../../foundation/auth/staff-areas.table';
import { countrySourceOf } from '../../foundation/auth/staff-country-sources';
import { WORKING_ROLES } from '../../foundation/auth/staff-roles';
import { staffNoticeSources, type NoticeReads } from './staff-notice.sources';
import { NOTICE_SCREENS, OPENS_PARAM } from './staff-notice.types';

/*
 * 2026-12-05 — WHAT A STAFF NOTICE TELLS IS READ WHERE THE CONSOLE READS IT. Each source names the console's own list: the
 * roles a notice of it reaches are that list's, and its rows' countries are read by that list's rule. Held to here, so a
 * source cannot name a list that is not a staff list, or one whose country rule it cannot follow.
 */
const none = () => [];
const EVERY: Required<NoticeReads> = {
  cases: { openNow: none },
  parcels: { openDisputes: none },
  dispatch: { openFreightClaims: none, holdQueue: none },
  unclaimed: { awaitingDisposal: none },
  agents: { kycQueue: none },
  drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: none, badgePhotoDisputes: none, badgeIdMissCases: none },
  fleets: { setupWaiting: none },
  hubs: { papersQueue: none },
  businesses: { checksWaiting: none },
  licences: { checksWaiting: none },
  // 2026-12-11 — payments asked without a receipt, reported (the clearing-agent plan, part 6).
  paymentReports: { staffWaiting: none },
  // 2026-12-28 — clearing work no agent heard of.
  clearingJobs: { staffWaiting: none },
  gs1: { staffWaiting: none },
  moves: { staffWaiting: none, answers: none },
  idDisputes: { staffWaiting: none },
  ratingReviews: { staffWaiting: none },
  stopDesk: { staffWaiting: none },
  joinDesk: { staffWaiting: none, answers: none },
  handCredits: { unnamed: none, typedNotHere: none, staffWaiting: none, answers: none },
  payoutAnswers: { staffWaiting: none, answers: none },
  // 2026-12-30 — what a legal adviser wrote.
  legal: { staffWaiting: none },
  paperReports: { staffWaiting: none },
  papers: { networkReport: () => ({ couriers: [], vehicles: [], carrierPapers: [], shops: [] }) },
  support: { inbox: () => ({ items: [] }) },
  constraints: { disputed: none },
  risks: { openProposals: none, overdue: none },
  staff: { staffWaiting: none, newcomers: none },
  presence: { staffWaiting: none },
  hubStops: { hubStops: none },
  documents: { waitingForSecond: none, answers: none },
  files: { waitingForSecond: none },
  addressChanges: { waiting: none },
  // 2026-12-15 — shops below a shop's least hours, and the closures shops planned (E6).
  shopHours: { watch: none },
  // 2026-12-16 — declarations of a criminal record missing more than 30 days (E5).
  records: { overdue: none },
  // 2026-12-15 — a country's tick list waiting for a second person (E8).
  checklists: { staffWaiting: none },
  // 2026-12-16 — countries taking parcels with no rule for goods nobody collects in force.
  unclaimedRule: { missing: none },
  // 2026-12-17 (y6) — the nights that brought shops' take-outs in line with their payouts.
  takeOutFixes: { broughtInLine: none },
  // 2026-12-23 — those we pay whose invoice details are not complete as the month ends.
  invoiceDetails: { detailsNotices: none },
  // 2026-12-27 — what goes less well in our apps than it did.
  appHealth: { toTell: none },
  // 2026-12-29 — a night with no copy of the records.
  copies: { toTell: none },
  // 2026-12-29 — a partner's contacts, and the partners that stopped on their way in.
  partnerContacts: { chosen: none, withoutOne: none },
  partnersStuck: { stuck: none },
  // 2026-12-29 — a partner's account to check, and what stands open on one.
  partnerAccounts: { staffWaiting: none },
  // 2026-12-31 — a partner's payment key waiting to be switched on.
  partnerKeys: { staffWaiting: none },
  partnerMail: { late: none },
  partnerLines: { contactWaiting: none },
  // 2026-12-24 — an exchange rate waiting for a second person, or to look at.
  fxRates: { staffWaiting: none, toLookAt: none, answers: none },
  // 2026-12-31 — a country's price card waiting for a second person.
  priceCards: { staffWaiting: none },
  // 2026-12-26 — a carrier that asked to sell trips where we only match, or waits for a second member of staff.
  carriers: { staffWaiting: none },
  // 2026-12-30 — whoever sells in a chat, whose ID waits for one of us.
  sellers: { toCheck: none },
  // 2026-12-31 — what they sell, before it stands on our own page.
  things: { thingsToLook: none },
  // …one stopped over payments that never came, a partner long on hold, a company that applied to become one.
  carriersDenied: { staffWaiting: none },
  partnerHolds: { staffWaiting: none },
  partnerApplications: { staffWaiting: none },
};

describe('staff notice sources', () => {
  const sources = staffNoticeSources(EVERY);

  it('one for each list, each once', () => {
    expect(sources.length).toBeGreaterThanOrEqual(20);
    expect(new Set(sources.map((s) => s.key)).size).toBe(sources.length);
  });

  it('each names a staff list of a working role: a notice of it reaches exactly who may open it', () => {
    for (const s of sources) {
      expect(`${s.route}: ${s.route.startsWith('GET sbg/')}`).toBe(`${s.route}: true`);
      // 2026-12-09 — or, where only some who read the list may decide it, the door it is decided at (C2): that door's role.
      const decides = s.decidedAt ?? s.route;
      // 2026-12-13 — or of every working role (`any`: the staff library's files waiting for a second person).
      expect(`${decides}: ${[...WORKING_ROLES, 'any'].includes(STAFF_AREAS[decides] ?? '')}`).toBe(`${decides}: true`);
      if (!s.decidedAt) continue;
      // …a staff door that decides, whose role also reads the list it is shown on.
      expect(`${s.decidedAt}: ${/^(POST|PUT|PATCH|DELETE) sbg\//.test(s.decidedAt)} ${['any', STAFF_AREAS[s.decidedAt]].includes(STAFF_AREAS[s.route] ?? '')}`).toBe(`${s.decidedAt}: true true`);
      expect(`${s.decidedAt}: ${Boolean(countrySourceOf(s.decidedAt))}`).toBe(`${s.decidedAt}: true`);
    }
  });

  it('2027-01-01 — a new colleague: the second person is brought to that one request, and whoever asked hears what became of it', () => {
    const first = { name: 'Esther Mwangi', key: 'operator:op-esther' };
    const reads: NoticeReads = {
      staff: {
        staffWaiting: () => [{ proposalId: 'spr_1', countries: ['KE'], first }, { proposalId: 'spr_2', countries: ['KE'], first, about: { name: 'Zara Ali', key: 'operator:op-zara' } }],
        newcomers: () => [{ id: 'opr_9:approved:2027-01-01T09:00:00.000Z', opens: 'spr_9', became: 'approved', countries: ['KE'], staffId: 'op-esther' }],
      },
    };
    const sources = staffNoticeSources(reads);
    expect(sources.map((s) => [s.key, s.group, s.screen, s.route, s.at])).toEqual([['staff', 'second', 'staff', 'GET sbg/operators', '*'], ['newcomers', 'newcomer', 'staff', 'GET sbg/operators', '*']]);
    // A change of somebody's roles is decided in the list itself: only a new colleague has steps to open.
    expect(sources[0].read(0).map((r) => [r.id, r.opens])).toEqual([['staffask:spr_1', 'spr_1'], ['staffask:spr_2', undefined]]);
    expect(sources[1].read(0)).toEqual([{ id: 'newcomer:opr_9:approved:2027-01-01T09:00:00.000Z', country: ['KE'], opens: 'spr_9', onlyFor: ['op-esther'], alone: true, says: 'approved' }]);
  });

  it('2027-01-01 — somebody who asks to join opens their own steps; with something not the same, others than whoever asked hear it at once', () => {
    const first = { name: 'Esther Mwangi', key: 'operator:op-esther' };
    const reads: NoticeReads = {
      agents: { kycQueue: () => [{ did: 'did:a', country: 'KE' }, { did: 'did:b', country: 'KE' }] } as unknown as NoticeReads['agents'],
      joinDesk: {
        staffWaiting: () => [{ who: 'shop~did:b', at: '2027-01-01T09:00:00.000Z', country: 'KE', first }],
        answers: () => [{ who: 'hub~h1', at: '2027-01-01T10:00:00.000Z', became: 'back', country: 'KE', staffId: 'op-esther' }],
      },
    };
    const read = (key: string) => staffNoticeSources(reads).find((s) => s.key === key)!;
    // The one that waits for a second person is not told as one that waits to be looked at too.
    expect(read('shops').read(0)).toEqual([{ id: 'shop:did:a', country: 'KE', opens: 'shop~did:a', as: 'joining' }]);
    expect(read('joining-second')).toMatchObject({ group: 'second', screen: 'approvals', route: 'GET sbg/joining' });
    expect(read('joining-second').read(0)).toEqual([expect.objectContaining({ opens: 'shop~did:b', as: 'joining', notFor: [first] })]);
    expect(read('joined').read(0)).toEqual([expect.objectContaining({ onlyFor: ['op-esther'], alone: true, says: 'back' })]);
  });

  it('2027-01-02 — an account to move opens its own steps, for the first of us and the second; and whoever passed it on hears what became of it', () => {
    const first = { name: 'Esther Mwangi', key: 'operator:op-esther' };
    const sources = staffNoticeSources({
      moves: {
        staffWaiting: () => [{ moveId: 'mv_1', state: 'asked' }, { moveId: 'mv_2', state: 'checked', first }],
        answers: () => [{ moveId: 'mv_3', at: '2027-01-02T10:00:00.000Z', became: 'not', staffId: 'op-esther' }],
      },
    });
    expect(sources.map((s) => [s.key, s.group, s.screen, s.route, s.at])).toEqual([['account-moves', 'accountmoves', 'accountmoves', 'GET sbg/account-moves', '*'], ['account-moved', 'joined', 'accountmoves', 'GET sbg/account-moves', '*']]);
    expect(sources[0].read(0)).toEqual([{ id: 'move:mv_1:asked', recordId: 'mv_1', opens: 'mv_1' }, { id: 'move:mv_2:checked', recordId: 'mv_2', opens: 'mv_2', group: 'second', notFor: [first] }]);
    expect(sources[1].read(0)).toEqual([{ id: 'moved:mv_3:2027-01-02T10:00:00.000Z', recordId: 'mv_3', opens: 'mv_3', onlyFor: ['op-esther'], alone: true, says: 'not' }]);
    expect(OPENS_PARAM.accountmoves).toBe('moving');
  });

  it('2027-01-01 — a payment without a name opens its steps; one that waits for a second person is told to others than whoever asked', () => {
    const first = { name: 'Esther Mwangi', key: 'operator:op-esther' };
    const reads: NoticeReads = {
      handCredits: {
        unnamed: () => [{ id: 'unm_1', currency: 'KES', at: '2027-01-01T09:00:00.000Z' }, { id: 'unm_3', currency: 'KES', at: '2027-01-01T09:00:00.000Z', typed: true }],
        typedNotHere: () => [{ who: 'agent~did:shop:1', receipt: 'RJ84K2LMN0', at: '2027-01-01T08:00:00.000Z', currency: 'KES' }],
        staffWaiting: () => [{ id: 'unm_2', at: '2027-01-01T09:30:00.000Z', currency: 'KES', country: 'KE', first }],
        answers: () => [{ id: 'unm_3', at: '2027-01-01T10:00:00.000Z', became: 'returned', currency: 'KES', staffId: 'op-esther' }],
      },
    };
    const read = (key: string) => staffNoticeSources(reads).find((s) => s.key === key)!;
    expect(read('unnamed-money')).toMatchObject({ group: 'unnamed', screen: 'money', route: 'GET sbg/hand-credits' });
    // One whose number a shop typed since is told once more: somebody waits for it. A number nobody paid with carries no number.
    expect(read('unnamed-money').read(0)).toEqual([{ id: 'unnamed:unm_1', recordId: 'unm_1', currency: 'KES', opens: 'unm_1', as: 'naming' }, expect.objectContaining({ id: 'unnamed:unm_3:typed', opens: 'unm_3' })]);
    expect(read('typed-not-here').read(0)).toEqual([{ id: 'typed:agent~did:shop:1:2027-01-01T08:00:00.000Z', recordId: 'agent~did:shop:1', currency: 'KES' }]);
    expect(read('hand-credit-second').read(0)).toEqual([expect.objectContaining({ country: 'KE', opens: 'unm_2', as: 'naming', notFor: [first] })]);
    expect(read('hand-credit-answered').read(0)).toEqual([expect.objectContaining({ currency: 'KES', onlyFor: ['op-esther'], alone: true, says: 'returned' })]);
  });

  it('2027-01-02 — what one of us said of a payment we made opens its steps for somebody else, and what became of that goes to whoever said it', () => {
    const first = { name: 'Esther Mwangi', key: 'operator:op-esther' };
    const reads: NoticeReads = {
      payoutAnswers: {
        staffWaiting: () => [{ id: 'pay_1', at: '2027-01-02T09:30:00.000Z', first }],
        answers: () => [{ id: 'pay_2', at: '2027-01-02T10:00:00.000Z', became: 'not', staffId: 'op-esther' }],
      },
    };
    const read = (key: string) => staffNoticeSources(reads).find((s) => s.key === key)!;
    expect(read('payout-second')).toMatchObject({ group: 'second', screen: 'money', route: 'GET sbg/payout-answers', at: 'waits' });
    expect(read('payout-second').read(0)).toEqual([{ id: 'payout:pay_1:2027-01-02T09:30:00.000Z', recordId: 'pay_1', opens: 'pay_1', as: 'payout', notFor: [first] }]);
    expect(read('payout-answered').read(0)).toEqual([{ id: 'payoutsaid:pay_2:2027-01-02T10:00:00.000Z', recordId: 'pay_2', opens: 'pay_2', as: 'payout', onlyFor: ['op-esther'], alone: true, says: 'payoutNot' }]);
  });

  it('a new Terms version waiting for a second person: told as one, on Terms and notices, never to its writer, each version a new thing', () => {
    const writer = { name: 'Esther Mwangi', key: 'operator:op-esther' };
    const reads: NoticeReads = {
      documents: {
        waitingForSecond: () => [{ versionId: 'dv_1', key: 'terms', writer }, { versionId: 'dv_2', key: 'terms@KE', country: 'KE', writer }],
        answers: () => [{ versionId: 'dv_0', key: 'privacy', became: 'declined', at: '2027-01-01T09:00:00.000Z', staffId: 'op-esther' }],
      },
    };
    const source = staffNoticeSources(reads).find((x) => x.key === 'documents')!;
    // 2027-01-01 — and what became of it, to whoever wrote it alone.
    const told = staffNoticeSources(reads).find((x) => x.key === 'documentsAnswered')!;
    expect([told.group, told.screen]).toEqual(['textanswered', 'documents']);
    expect(told.read(0)).toEqual([{ id: 'documentanswer:dv_0:2027-01-01T09:00:00.000Z', opens: 'privacy', onlyFor: ['op-esther'], alone: true, says: 'declined' }]);
    expect([source.route, source.at, source.decidedAt, source.group, source.screen]).toEqual(['GET sbg/documents', 'items', 'POST sbg/documents/versions/:versionId/publish', 'second', 'documents']);
    expect(source.read(0)).toEqual([
      { id: 'document:dv_1', opens: 'terms', notFor: [writer] },
      { id: 'document:dv_2', country: 'KE', opens: 'terms@KE', notFor: [writer] },
    ]);
    // Published by administrators of every country: the publish door is not split by country.
    expect(STAFF_AREAS[source.decidedAt!]).toBe('admin');
    expect('every' in countrySourceOf(source.decidedAt!)!).toBe(true);
  });

  it('each list’s country rule is declared, and one the source can follow: a list of rows, or every country', () => {
    for (const s of sources) {
      const declared = countrySourceOf(s.route);
      expect(`${s.route}: ${Boolean(declared)}`).toBe(`${s.route}: true`);
      expect(`${s.route}: ${'list' in declared! || 'every' in declared!}`).toBe(`${s.route}: true`);
      if (!('list' in declared!)) continue;
      // The list of the answer the source reads is one the route names (or the route's rule for every list of it).
      const places = declared.list.map((r) => r.at ?? '');
      expect(`${s.route}: ${places.includes(s.at ?? '') || places.includes('*')}`).toBe(`${s.route}: true`);
    }
  });

  it('a file of the staff library waiting for a second person: told on Files, never to the one who asked; every country’s names no country', () => {
    const asker = { name: 'Hana T.', key: 'staff:hana' };
    const source = staffNoticeSources({ files: { waitingForSecond: () => [{ fileId: 'sf_1', country: 'ET', version: 2, asker }, { fileId: 'sf_2', country: '*', version: 1, asker }] } }).find((x) => x.key === 'files')!;
    expect([source.route, source.at, source.decidedAt, source.group, source.screen]).toEqual(['GET sbg/staff-files', 'items', undefined, 'second', 'files']);
    // Each version asked is a thing of its own: a newer version asked again is told again.
    expect(source.read(0)).toEqual([
      { id: 'file:sf_1:v2', country: 'ET', notFor: [asker] },
      { id: 'file:sf_2:v1', notFor: [asker] },
    ]);
  });

  it('an exchange rate asked for by hand: told at once, never to the one who asked; one to look at: with the rest, each opening that currency', () => {
    const first = { name: 'Hana T.', key: 'operator:hana' };
    const reads: NoticeReads = {
      fxRates: {
        staffWaiting: () => [{ currency: 'KES', at: '2026-12-24T08:00:00.000Z', first }],
        toLookAt: () => [{ currency: 'EUR', why: 'held' }],
        answers: () => [{ currency: 'KES', at: '2026-12-24T09:00:00.000Z', used: false, staffId: 'hana' }],
      },
    };
    // 2027-01-01 — and what became of it, to whoever asked alone.
    const told = staffNoticeSources(reads).find((x) => x.key === 'fxRatesAnswered')!;
    expect([told.group, told.screen]).toEqual(['rateanswered', 'fxrates']);
    expect(told.read(0)).toEqual([{ id: 'fxanswer:KES:2026-12-24T09:00:00.000Z', currency: 'KES', opens: 'KES', onlyFor: ['hana'], alone: true, says: 'declined' }]);
    const [second, look] = ['fxRatesSecond', 'fxRates'].map((key) => staffNoticeSources(reads).find((x) => x.key === key)!);
    expect([second.route, second.at, second.decidedAt, second.group, second.screen]).toEqual(['GET sbg/fx', 'items', 'POST sbg/fx/:currency/hand/approve', 'second', 'fxrates']);
    expect(second.read(0)).toEqual([{ id: 'fxrate:KES:2026-12-24T08:00:00.000Z', currency: 'KES', opens: 'KES', notFor: [first] }]);
    expect([look.group, look.screen]).toEqual(['rates', 'fxrates']);
    expect(look.read(0)).toEqual([{ id: 'fxrate:EUR:held', currency: 'EUR', opens: 'EUR' }]);
  });

  it('a price card made ready: told at once to the administrators of its country, never to whoever made it ready, opening the steps at the approval', () => {
    const first = { name: 'Hana T.', key: 'operator:hana' };
    const source = staffNoticeSources({ priceCards: { staffWaiting: () => [{ entityId: 'sbg-nl', country: 'NL', version: 2, at: '2026-12-31T08:00:00.000Z', first }] } }).find((x) => x.key === 'priceCards')!;
    expect([source.route, source.at, source.decidedAt, source.group, source.screen]).toEqual(['GET sbg/entities', undefined, 'POST sbg/entities/:entityId/price-cards/:version/approve', 'second', 'zoneprices']);
    expect(source.read(0)).toEqual([{ id: 'pricecard:sbg-nl:2:2026-12-31T08:00:00.000Z', country: 'NL', opens: 'sbg-nl', notFor: [first] }]);
    // The approval is split by country: an administrator of the Netherlands is told, not only those who work in every country.
    expect(STAFF_AREAS[source.decidedAt!]).toBe('admin');
    expect('every' in countrySourceOf(source.decidedAt!)!).toBe(false);
  });

  it('a carrier that asked to sell trips: told to whoever may give it; put forward, to a second person and never to the first', () => {
    const first = { name: 'Hana T.', key: 'operator:hana' };
    const reads: NoticeReads = {
      carriers: {
        staffWaiting: () => [
          { entityId: 'jiji', country: 'UG', at: '2026-12-26T08:00:00.000Z' },
          { entityId: 'nile', country: 'UG', at: '2026-12-26T09:00:00.000Z', first },
        ],
      },
    };
    const source = staffNoticeSources(reads).find((x) => x.key === 'carriers')!;
    expect([source.route, source.at, source.decidedAt, source.group, source.screen]).toEqual(['GET sbg/carriers', 'items', 'POST sbg/entities/:entityId/carrier-permit/decision', 'joining', 'approvals']);
    expect(source.read(0)).toEqual([
      { id: 'carrier:jiji:2026-12-26T08:00:00.000Z', country: 'UG' },
      { id: 'carrier:nile:2026-12-26T09:00:00.000Z:confirm', country: 'UG', group: 'second', notFor: [first] },
    ]);
  });

  it('2026-12-26 — a carrier stopped over payments that never came, a partner long on hold, a company that applied: each to whoever decides it, opening The companies', () => {
    const asked: number[] = [];
    const reads: NoticeReads = {
      carriersDenied: { staffWaiting: (now) => (asked.push(now!), [{ entityId: 'nile', country: 'UG', id: 'nile:s1' }]) },
      partnerHolds: { staffWaiting: (now) => (asked.push(now!), [{ entityId: 'jiji', country: 'UG', id: 'jiji:2026-12-01:1' }]) },
      partnerApplications: { staffWaiting: (now) => (asked.push(now!), [{ reference: 'SBG-7K2MNP', country: 'SO' }]) },
    };
    const made = staffNoticeSources(reads);
    const of = (key: string) => made.find((x) => x.key === key)!;
    expect(['carriers-denied', 'partner-holds', 'partner-applications'].map((k) => [of(k).decidedAt, of(k).group, of(k).screen])).toEqual([
      ['POST sbg/entities/:entityId/carrier-payments/:settlementId/proven', 'joining', 'companies'],
      ['POST sbg/entities/:entityId/hold/lift', 'joining', 'companies'],
      ['POST sbg/partner-applications/:reference/decision', 'joining', 'companies'],
    ]);
    // Who is told: whoever may decide it — money, whoever checks papers, whoever may make a company.
    expect(['carriers-denied', 'partner-holds', 'partner-applications'].map((k) => STAFF_AREAS[of(k).decidedAt!])).toEqual(['money', 'vetting', 'admin']);
    expect(['carriers-denied', 'partner-holds', 'partner-applications'].map((k) => of(k).read(7))).toEqual([
      [{ id: 'carrier-denied:nile:s1', country: 'UG' }],
      [{ id: 'partner-hold:jiji:2026-12-01:1', country: 'UG' }],
      [{ id: 'partner-application:SBG-7K2MNP', country: 'SO' }],
    ]);
    expect(asked).toEqual([7, 7, 7]);
  });

  it('every screen the console counts as waiting has a source, and each source opens one of the console’s screens', () => {
    const waitingScreens = ['messages', 'cases', 'hazards', 'claims', 'disposal', 'approvals', 'businesses', 'accountmoves', 'iddisputes', 'lowratings', 'paperreports', 'papers', 'risks'];
    for (const screen of waitingScreens) expect(`${screen}: ${sources.some((s) => s.screen === screen)}`).toBe(`${screen}: true`);
    for (const s of sources) expect(NOTICE_SCREENS).toContain(s.screen);
  });

  it('a decision waiting for a second person is told as one, and never to the first — nor to the person a change is about', () => {
    const first = { name: 'Dawit Bekele', key: 'operator:op-dawit' };
    const zara = { name: 'Zara Phiri', key: 'operator:op-zara' };
    const reads: NoticeReads = {
      dispatch: { openFreightClaims: none, holdQueue: () => [{ freightId: 'f1', country: 'KE', pendingOverride: { by: first.name, byKey: first.key, at: '2026-12-05T09:00:00Z' } }] },
      fleets: { setupWaiting: () => [{ did: 'fl1', jurisdiction: 'KE', step: 'approve', first }] },
      businesses: { checksWaiting: () => [{ entityId: 'b1', country: 'KE', state: 'checking', first }] },
      // 2026-12-11 — a clearing licence checked once against the authority's list: a different member of staff checks it again.
      licences: { checksWaiting: () => [{ licenceId: 'lic1', country: 'KE', state: 'checking', first }] },
      gs1: { staffWaiting: () => [{ disputeId: 'g1', state: 'proposed', first }] },
      moves: { staffWaiting: () => [{ moveId: 'm1', state: 'checked', first }], answers: none },
      idDisputes: { staffWaiting: () => [{ disputeId: 'i1', second: true, first }] },
      // 2026-12-27 — a driver objects to a pause of their loads: somebody else than whoever paused looks again.
      ratingReviews: { staffWaiting: () => [{ did: 'd1', reviewId: 'rrv1', objection: true, first }] },
      paperReports: { staffWaiting: () => [{ caseId: 'p1', entityId: 'e1', first }] },
      staff: { staffWaiting: () => [{ proposalId: 's1', countries: ['KE'], first, about: zara }], newcomers: none },
      presence: { staffWaiting: () => [{ proposalId: 'r1', jurisdiction: 'KE', first }] },
      // 2026-12-05 — a renewed card's number read off a badge photo's ID: a second, different member of staff reads it.
      drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: () => [{ did: 'd1', portraitSent: { sentAt: '2026-12-05T08:00:00Z' }, renewed: { at: '2026-12-05T09:00:00Z', first } }] },
    };
    const rows = staffNoticeSources(reads).flatMap((s) => s.read(Date.UTC(2026, 11, 5)).map((r) => ({ key: s.key, ...r, group: r.group ?? s.group })));
    expect(rows.map((r) => r.key).sort()).toEqual(['account-moves', 'badge-photos', 'businesses', 'fleets', 'gs1', 'holds', 'id-disputes', 'licences', 'low-ratings', 'paper-reports', 'presence', 'staff']);
    for (const r of rows) expect(`${r.key}: ${r.group} ${JSON.stringify(r.notFor?.[0])}`).toBe(`${r.key}: second ${JSON.stringify(first)}`);
    expect(rows.find((r) => r.key === 'staff')!.notFor).toEqual([first, zara]);
    // 2026-12-31 — a change of a country opens that country, in one tap.
    expect(rows.find((r) => r.key === 'presence')).toMatchObject({ country: 'KE', opens: 'KE' });
    // A first part kept under a name alone (an older record) still keeps the second part from that person.
    const byName = staffNoticeSources({ moves: { staffWaiting: () => [{ moveId: 'm2', state: 'checked', first: { name: first.name } }], answers: none } })[0].read(Date.UTC(2026, 11, 5));
    expect(byName[0].notFor).toEqual([{ name: first.name }]);
  });

  it('a shop below a shop’s least hours, and each closure a shop planned: told hourly on Joining the network, to its country, once each (E6)', () => {
    const source = staffNoticeSources({ shopHours: { watch: () => [{ did: 'did:s1', country: 'KE', fullDays: 3, closures: [] }, { did: 'did:s2', country: 'NL', closures: [{ closureId: 'clo_a' }, { closureId: 'clo_b' }] }] } }).find((x) => x.key === 'shop-hours')!;
    expect([source.route, source.at, source.group, source.screen]).toEqual(['GET sbg/shop-hours-watch', 'items', 'joining', 'approvals']);
    expect(source.read(0)).toEqual([
      { id: 'hours:did:s1:3', country: 'KE' },
      { id: 'closure:did:s2:clo_a', country: 'NL' },
      { id: 'closure:did:s2:clo_b', country: 'NL' },
    ]);
    expect(STAFF_AREAS[source.route]).toBe('vetting');
  });

  it('a country taking parcels with no rule for goods nobody collects: told to its administrators, opening its tick list in one tap', () => {
    const source = staffNoticeSources({ unclaimedRule: { missing: () => ['TZ', 'UG'] } }).find((x) => x.key === 'unclaimedRule')!;
    expect([source.route, source.at, source.decidedAt, source.group, source.screen]).toEqual(['GET sbg/country-checklists', 'items', 'POST sbg/country-checklists/:country/:item/tick', 'countryrules', 'presence']);
    expect(source.read(0)).toEqual([
      { id: 'unclaimedrule:TZ', country: 'TZ', opens: 'TZ' },
      { id: 'unclaimedrule:UG', country: 'UG', opens: 'UG' },
    ]);
    // Decided by those who tick a country's tick list: its administrators, in that country.
    expect(STAFF_AREAS[source.decidedAt!]).toBe('admin');
    expect(countrySourceOf(source.decidedAt!)).toEqual({ country: 'param', name: 'country' });
  });

  it('a new badge photo is a new thing to look at, though the driver is the same', () => {
    const idOf = (sentAt: string) =>
      staffNoticeSources({ drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: () => [{ did: 'd1', portraitSent: { sentAt } }] } })
        .find((s) => s.key === 'badge-photos')!
        .read(0)[0].id;
    expect(idOf('2026-12-05T09:00:00Z')).not.toBe(idOf('2026-12-05T10:00:00Z'));
  });

  it('a renewed card’s number read again is a new reading to check, by somebody other than whoever read it last', () => {
    const amina = { name: 'Amina', key: 'operator:op-amina' };
    const brian = { name: 'Brian', key: 'operator:op-brian' };
    const rowOf = (renewed?: { at: string; first: typeof amina }) =>
      staffNoticeSources({ drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: () => [{ did: 'd1', portraitSent: { sentAt: '2026-12-05T08:00:00Z' }, ...(renewed ? { renewed } : {}) }] } })
        .find((s) => s.key === 'badge-photos')!
        .read(0)[0];
    const plain = rowOf();
    const first = rowOf({ at: '2026-12-05T09:00:00Z', first: amina });
    const again = rowOf({ at: '2026-12-05T10:00:00Z', first: brian });
    expect([plain.group, plain.notFor]).toEqual([undefined, undefined]);
    expect([first.group, first.notFor, first.recordId]).toEqual(['second', [amina], 'd1']);
    expect([again.group, again.notFor]).toEqual(['second', [brian]]);
    expect(new Set([plain.id, first.id, again.id]).size).toBe(3);
  });

  it('2026-12-17 (round 4) — a fleet office past the limit is told on Joining the network, once an office a country, beside the shops, hubs and couriers', () => {
    const overdue = () => [
      { kind: 'shop', id: 'did:shop:1', country: 'KE' },
      { kind: 'fleet', id: 'did:fleet:1', country: 'KE' },
      { kind: 'fleet', id: 'did:fleet:1', country: 'UG' },
    ];
    const source = staffNoticeSources({ records: { overdue } }).find((s) => s.key === 'record-declarations')!;
    expect([source.route, source.at, source.group, source.screen]).toEqual(['GET sbg/record-declarations/missing', 'items', 'joining', 'approvals']);
    expect(source.read(0)).toEqual([
      { id: 'record:shop:did:shop:1', country: 'KE' },
      // 2026-12-17 (round 5, V2) — an office's row opens its own line on Approvals.
      { id: 'record:fleet:did:fleet:1:KE', country: 'KE', opens: 'did:fleet:1' },
      { id: 'record:fleet:did:fleet:1:UG', country: 'UG', opens: 'did:fleet:1' },
    ]);
  });

  it('a driver who says the badge photo counters show is not them: told at once, on Joining the network, each saying a new thing', () => {
    const rowsOf = (saidAt: string) => {
      const source = staffNoticeSources({ drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: none, badgePhotoDisputes: () => [{ did: 'd1', portraitDisputed: { saidAt } }] } }).find((s) => s.key === 'badge-disputes')!;
      expect([source.route, source.at, source.group, source.screen]).toEqual(['GET sbg/fleet/drivers/badge-photos', 'disputed', 'notme', 'approvals']);
      return source.read(0);
    };
    const one = rowsOf('2026-12-05T09:00:00Z');
    expect(one).toEqual([{ id: 'notme:d1:2026-12-05T09:00:00Z', recordId: 'd1' }]);
    expect(rowsOf('2026-12-06T09:00:00Z')[0].id).not.toBe(one[0].id);
    // A server whose drivers cannot say it has no such source.
    expect(staffNoticeSources({ drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: none } }).map((s) => s.key)).not.toContain('badge-disputes');
  });

  // 2026-12-06 — the owner: "fix 3 and 4", the third.
  it('ID numbers typed at counters that were not the driver’s: told hourly on Joining the network, and again when the driver is told again', () => {
    const rowsOf = (toldAt: string) => {
      const source = staffNoticeSources({ drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: none, badgeIdMissCases: () => [{ did: 'd1', toldAt }] } }).find((s) => s.key === 'badge-id-misses')!;
      expect([source.route, source.at, source.group, source.screen]).toEqual(['GET sbg/fleet/drivers/badge-photos', 'idMisses', 'joining', 'approvals']);
      return source.read(0);
    };
    const one = rowsOf('2026-12-06T09:00:00Z');
    expect(one).toEqual([{ id: 'idmiss:d1:2026-12-06T09:00:00Z', recordId: 'd1' }]);
    expect(rowsOf('2026-12-07T09:00:00Z')[0].id).not.toBe(one[0].id);
    expect(staffNoticeSources({ drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: none } }).map((s) => s.key)).not.toContain('badge-id-misses');
  });

  // 2026-12-06 — the owner: "fix as recommended", the fifth.
  it('a shop or hub where they were not the driver’s for five drivers in a day: told hourly on Joining the network, to staff of its country, and again when told again', () => {
    const rowsOf = (toldAt: string, country?: string) => {
      const source = staffNoticeSources({ drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: none, badgeIdMissCounterCases: () => [{ did: 's1', toldAt, ...(country ? { country } : {}) }] } }).find((s) => s.key === 'badge-id-miss-counters')!;
      expect([source.route, source.at, source.group, source.screen]).toEqual(['GET sbg/fleet/drivers/badge-photos', 'idMissCounters', 'joining', 'approvals']);
      return source.read(0);
    };
    const one = rowsOf('2026-12-06T09:00:00Z', 'KE');
    expect(one).toEqual([{ id: 'idmisscounter:s1:2026-12-06T09:00:00Z', country: 'KE' }]);
    expect(rowsOf('2026-12-07T09:00:00Z', 'KE')[0].id).not.toBe(one[0].id);
    expect(staffNoticeSources({ drivers: { kycQueue: none, idPhotoQueue: none, badgePhotoQueue: none } }).map((s) => s.key)).not.toContain('badge-id-miss-counters');
  });

  // 2026-12-09 — w-stop 1.
  it('a hub staff stopped: told once it has held a bag more than a day — to its country, opening its card, with how many bags wait — and once for each stop', () => {
    const rowsOf = (stops: Array<{ mdpId: string; country: string; stoppedByStaff: { at: string; bagsWaiting?: number }; heldLongSince?: string; oldestHeldSince?: string }>) => {
      const source = staffNoticeSources({ hubStops: { hubStops: () => stops } }).find((s) => s.key === 'hub-stops')!;
      expect([source.route, source.at, source.group, source.screen]).toEqual(['GET sbg/hub-stops', 'items', 'hubstops', 'network']);
      return source.read(0);
    };
    expect(rowsOf([{ mdpId: 'h1', country: 'KE', stoppedByStaff: { at: '2026-12-08T09:00:00Z', bagsWaiting: 2 } }])).toEqual([]);
    const one = rowsOf([{ mdpId: 'h1', country: 'KE', stoppedByStaff: { at: '2026-12-08T09:00:00Z', bagsWaiting: 2 }, heldLongSince: '2026-12-09T09:30:00Z' }]);
    expect(one).toEqual([{ id: 'hubstop:h1:2026-12-08T09:00:00Z', country: 'KE', hub: 'h1', count: 2 }]);
    // 2026-12-09 — with since when the oldest bag has waited, what each notice says (w2-hub 1); and nothing once no bag waits, though
    // the stop goes on and it once held one more than a day.
    expect(rowsOf([{ mdpId: 'h1', country: 'KE', stoppedByStaff: { at: '2026-12-08T09:00:00Z', bagsWaiting: 2 }, heldLongSince: '2026-12-09T09:30:00Z', oldestHeldSince: '2026-12-08T10:00:00Z' }])).toEqual([{ id: 'hubstop:h1:2026-12-08T09:00:00Z', country: 'KE', hub: 'h1', count: 2, since: '2026-12-08T10:00:00Z' }]);
    expect(rowsOf([{ mdpId: 'h1', country: 'KE', stoppedByStaff: { at: '2026-12-08T09:00:00Z', bagsWaiting: 0 }, heldLongSince: '2026-12-09T09:30:00Z' }])).toEqual([]);
    expect(rowsOf([{ mdpId: 'h1', country: 'KE', stoppedByStaff: { at: '2026-12-10T09:00:00Z', bagsWaiting: 1 }, heldLongSince: '2026-12-11T09:30:00Z' }])[0].id).not.toBe(one[0].id);
    expect(staffNoticeSources({}).map((s) => s.key)).not.toContain('hub-stops');
  });

  // 2026-12-10 (w6-hub round 3).
  it('an approved shop or hub that changed its address: told hourly on Joining the network, to staff of its country, and again for a later change', () => {
    const rowsOf = (at: string) => {
      const source = staffNoticeSources({ addressChanges: { waiting: () => [{ kind: 'shop', id: 's1', country: 'KE', at }, { kind: 'hub', id: 'h1', country: 'NL', at }] } }).find((s) => s.key === 'address-changes')!;
      expect([source.route, source.at, source.group, source.screen]).toEqual(['GET sbg/address-changes', 'items', 'joining', 'approvals']);
      return source.read(0);
    };
    const one = rowsOf('2026-12-10T09:00:00Z');
    expect(one).toEqual([
      { id: 'address:shop:s1:2026-12-10T09:00:00Z', country: 'KE' },
      { id: 'address:hub:h1:2026-12-10T09:00:00Z', country: 'NL' },
    ]);
    expect(rowsOf('2026-12-11T09:00:00Z')[0].id).not.toBe(one[0].id);
    expect(staffNoticeSources({}).map((s) => s.key)).not.toContain('address-changes');
  });

  // 2026-12-10 (w6-hub round 5) — a pin dropped after one of us asked for it: told once more, quietly, as the same row.
  it('a place that drops its own pin after one of us asked: told once more, as the same row — once per change, never for a pin nobody asked for', () => {
    const at = '2026-12-10T09:00:00Z';
    const idsOf = (rows: Array<{ pinAskedAt?: string; pinnedAt?: string }>) =>
      staffNoticeSources({ addressChanges: { waiting: () => rows.map((r, i) => ({ kind: 'shop' as const, id: `s${i}`, country: 'KE', at, ...r })) } })
        .find((s) => s.key === 'address-changes')!
        .read(0)
        .map((r) => r.id);
    const asked = '2026-12-10T10:00:00Z';
    expect(idsOf([{}, { pinAskedAt: asked }, { pinnedAt: '2026-12-10T11:00:00Z' }, { pinAskedAt: asked, pinnedAt: '2026-12-10T11:00:00Z' }])).toEqual([
      `address:shop:s0:${at}`,
      `address:shop:s1:${at}`,
      `address:shop:s2:${at}`,
      `address:shop:s3:${at}:pinned`,
    ]);
    // Dropped again later, for the same change: the same row, so nobody is told twice.
    expect(idsOf([{ pinAskedAt: asked, pinnedAt: '2026-12-10T15:00:00Z' }])).toEqual([`address:shop:s0:${at}:pinned`]);
    // Still quiet: Joining the network, hourly — never at once.
    expect(staffNoticeSources({ addressChanges: { waiting: () => [] } }).find((s) => s.key === 'address-changes')!.group).toBe('joining');
  });

  it('papers on the road, row for row as the console counts them: off the road, or something sent to look at — nothing else', () => {
    const reads: NoticeReads = {
      papers: {
        networkReport: () => ({
          couriers: [
            { did: 'c-off', offRoad: ['licence'] },
            { did: 'c-renewed', offRoad: [], renewal: { sentAt: '2026-12-05T09:00:00Z' } },
            { did: 'c-fine', offRoad: [] },
          ],
          vehicles: [
            { vehicleId: 'v-off', offRoad: ['inspection'] },
            { vehicleId: 'v-fine', offRoad: [] },
          ],
          carrierPapers: [{ did: 'k-sent', sent: { insurance: {} } }, { did: 'k-empty', sent: {} }, { did: 'k-none' }],
          shops: [{ did: 's-renewed', renewal: { sentAt: '2026-12-05T09:00:00Z' } }, { did: 's-fine' }],
        }),
      },
    };
    expect(staffNoticeSources(reads)[0].read(0).map((r) => r.id)).toEqual(['papers:courier:c-off', 'papers:courier:c-renewed', 'papers:vehicle:v-off', 'papers:carrier:k-sent', 'papers:shop:s-renewed']);
  });

  it('the risk register: a proposal waiting, and a rating past its review day', () => {
    const NOW = Date.UTC(2026, 11, 5);
    const reads: NoticeReads = { risks: { openProposals: () => [{ proposalId: 'p1' }], overdue: (now) => (now === NOW ? ['corridor:co1:pilferage'] : []) } };
    expect(staffNoticeSources(reads)[0].read(NOW).map((r) => r.id)).toEqual(['risk:p1', 'riskdue:corridor:co1:pilferage']);
  });

  it('a first look is anybody’s of the list’s role and country: told in the list’s own group, kept from nobody', () => {
    const reads: NoticeReads = {
      dispatch: { openFreightClaims: none, holdQueue: () => [{ freightId: 'f1', country: 'KE' }] },
      fleets: { setupWaiting: () => [{ did: 'fl1', jurisdiction: 'KE', step: 'approve' }, { did: 'fl2', step: 'bond' }] },
      businesses: { checksWaiting: () => [{ entityId: 'b1', country: 'KE', state: 'asked' }] },
      gs1: { staffWaiting: () => [{ disputeId: 'g1', state: 'open' }] },
      moves: { staffWaiting: () => [{ moveId: 'm1', state: 'asked' }], answers: none },
      idDisputes: { staffWaiting: () => [{ disputeId: 'i1', second: false }] },
      ratingReviews: { staffWaiting: () => [{ did: 'd1', reviewId: 'rrv1' }] },
      paperReports: { staffWaiting: () => [{ caseId: 'p1', entityId: 'e1' }] },
      cases: { openNow: () => [{ caseId: 'c1', subject: 'bag:1', severity: 'high' }] },
      support: { inbox: () => ({ items: [{ reference: 'SUP-1', urgent: false }] }) },
    };
    for (const s of staffNoticeSources(reads)) for (const r of s.read(Date.UTC(2026, 11, 5))) expect(`${s.key}: ${r.group ?? s.group} ${r.notFor ?? ''}`).toBe(`${s.key}: ${s.group} `);
  });

  it('a server without one of the lists tells of the others', () => {
    expect(staffNoticeSources({ cases: EVERY.cases }).map((s) => s.key)).toEqual(['cases']);
    expect(staffNoticeSources({})).toEqual([]);
  });
});
