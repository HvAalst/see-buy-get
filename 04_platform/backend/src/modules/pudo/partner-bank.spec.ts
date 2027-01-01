import { useCountryRuleBook } from './country-checklist';
import { PARTNER_ACCOUNT_ITEM, PartnerAccountService } from './partner-account.service';
import { FILE_EVERY_DAYS, LINES_KEPT_MONTHS, PartnerBankService } from './partner-bank.service';
import { bankRefOf } from './partner-payout.service';
import type { ReadinessItem } from '../../foundation/entity/company-readiness.service';

/**
 * 2026-12-29 — A PARTNER'S OWN ACCOUNT FOR SEEBUYGET MONEY, AND WHAT IT SHOWS (the owner). Here: who may say that an account is right, which
 * one is in use, which line is which payment, and what time does to it. Over the wire: test/partner-bank.e2e-spec.ts.
 */
const NOW = Date.parse('2026-12-29T09:00:00Z');
const DAY = 86_400_000;
const on = (day: string) => Date.parse(`${day}T09:00:00Z`);
const NILE = { entityId: 'nile', did: 'did:glos:nile', name: 'Nile Parcels', kind: 'partner', jurisdiction: 'KE', status: 'active', currency: 'KES' };
const LAKE = { entityId: 'lake', did: 'did:glos:lake', name: 'Lake Couriers', kind: 'partner', jurisdiction: 'KE', status: 'draft', currency: 'KES' };
// Where we only match, a partner sells its own trips: an account is welcome, and not asked.
const ROAD = { entityId: 'road', did: 'did:glos:road', name: 'Road Carriers', kind: 'partner', jurisdiction: 'UG', status: 'active', currency: 'UGX' };
const DELTA = { entityId: 'delta', did: 'did:glos:delta', name: 'Delta Bezorgers', kind: 'partner', jurisdiction: 'NL', status: 'draft', currency: 'EUR' };
const OURS = { entityId: 'sbg-ke', did: 'did:glos:ke', name: 'SeeBuyGet Kenya', kind: 'sister', jurisdiction: 'KE', status: 'active', currency: 'KES' };
const NOOR = { name: 'Noor Abdi', key: 'did:person:noor' };
const [ADA, BEN, VERA] = ['ada', 'ben', 'vera'].map((id) => ({ name: id[0].toUpperCase() + id.slice(1), key: `operator:${id}` }));

function aWorld() {
  const list = [NILE, LAKE, ROAD, DELTA, OURS].map((e) => ({ ...e }));
  const papers = new Map<string, { documentId: string; status: string; kind: string; by: string }>();
  const told: Array<Record<string, unknown>> = [];
  const asks: Array<{ entityId: string; tag: string; title: string }> = [];
  const contacts: Record<string, string[]> = {};
  let checks: (e: unknown) => ReadinessItem[] = () => [];
  const entities = {
    find: (id: string) => list.find((e) => e.entityId === id),
    list: () => list,
    amountsFor: (id: string) => ({ currency: list.find((e) => e.entityId === id)?.currency }),
    recordOf: (id: string) => ({ legalName: `${list.find((e) => e.entityId === id)?.name} Limited` }),
  };
  const documents = {
    upload: (i: { kind: string; dataUrl: string; by: string }) => {
      if (!i.dataUrl.startsWith('data:application/pdf')) throw Object.assign(new Error('no paper'), { code: 'INVALID_INPUT' });
      const paper = { documentId: `doc_${papers.size + 1}`, status: 'awaiting_verification', kind: i.kind, by: i.by };
      papers.set(paper.documentId, paper);
      return paper;
    },
    get: (_e: string, id: string) => papers.get(id)!,
    verify: (_e: string, id: string) => void (papers.get(id)!.status = 'verified'),
    reject: (_e: string, id: string) => void (papers.get(id)!.status = 'rejected'),
  };
  /** Noor signs in with this number, written one way or the other. */
  const members = { signsInWith: (key: string, phone: string) => key === NOOR.key && phone.replace(/\D/g, '') === '254712000200', tellAccount: (entityId: string, c: Record<string, unknown>) => void told.push({ entityId, ...c }), tellOf: (entityId: string, _go: string, title: { key: string }, _b: unknown, tag: string) => void asks.push({ entityId, tag, title: title.key }) };
  const contactsOf = {
    refuseContact: (id: string, key: string) => {
      if (contacts[id]?.includes(key.replace('operator:', ''))) throw Object.assign(new Error('its contact'), { code: 'FORBIDDEN' });
    },
    idsOf: (id: string) => contacts[id] ?? [],
    isContact: (id: string, key?: string) => Boolean(key && contacts[id]?.includes(key.replace('operator:', ''))),
  };
  const accounts = new PartnerAccountService(entities as never, documents as never, { possibleIn: (c: string) => c === 'UG' } as never, undefined, members as never, contactsOf as never, { also: (fn: typeof checks) => void (checks = fn) } as never);
  const payments: Array<Record<string, unknown>> = [];
  const payouts: Array<Record<string, unknown>> = [];
  const weeks: Array<Record<string, unknown>> = [];
  const bank = new PartnerBankService(
    accounts,
    entities as never,
    { kept: (id: string) => payments.filter((p) => p.ownerEntityId === id) } as never,
    { payoutsOf: () => payouts } as never,
    { statementsOf: () => ({ statements: weeks }) } as never,
    members as never,
    contactsOf as never,
    undefined,
    { get: () => ({ shopName: 'Mama Njeri Shop' }) } as never,
  );
  const give = (id: string, number = '0110 2233 4455', extra: Record<string, unknown> = {}, now = NOW) => accounts.give(id, { bankName: 'Harbour Bank', holder: 'Nile Parcels Limited', number, letter: 'data:application/pdf;base64,AA==', agreed: true, signedName: 'Noor Abdi', signedPhone: '+254 712 000 200', terms: '2027-01-01', ...extra } as never, NOOR, now);
  const confirm = (id: string, now = NOW) => {
    const accountId = accounts.viewFor(id).waiting!.accountId;
    accounts.decide(id, { accountId, right: true }, ADA, now);
    accounts.decide(id, { accountId, right: true }, BEN, now);
  };
  /** A payout to a hand, paid from the account. */
  const paidOut = (payoutId: string, amount: number, day: string) => {
    payouts.push({ payoutId, payeeKind: 'shop', payeeId: 'shop-1' });
    payments.push({ paymentId: `pay_${payoutId}`, kind: 'out', ownerEntityId: 'nile', reference: payoutId, amount, currency: 'KES', toBank: true, state: 'paid', test: false, askedAt: `${day}T08:00:00Z`, settledAt: `${day}T08:00:00Z` });
  };
  return { list, papers, told, asks, contacts, accounts, bank, payments, payouts, weeks, give, confirm, paidOut, readiness: (id: string) => checks(list.find((e) => e.entityId === id)) };
}
const codeOf = (fn: () => unknown): string | undefined => {
  try {
    fn();
    return undefined;
  } catch (err) {
    return (err as { code?: string }).code ?? (err as Error).message;
  }
};
const csv = (...rows: string[]) => Buffer.from(['Date,Description,Amount,Balance', ...rows].join('\n')).toString('base64');

describe('the account', () => {
  afterEach(() => useCountryRuleBook(undefined));

  it('is asked of a partner that stands in for us, welcome from a carrier that sells its own trips, and off where its country turned it off', () => {
    const w = aWorld();
    expect(['nile', 'road', 'delta'].map((id) => w.accounts.viewFor(id).wanted)).toEqual(['needed', 'optional', 'needed']);
    expect(w.accounts.partners().map((e) => e.entityId)).toEqual(['nile', 'lake', 'delta']);
    expect(w.readiness('lake')).toEqual([expect.objectContaining({ key: PARTNER_ACCOUNT_ITEM, met: false, vars: { currency: 'KES' } })]);
    expect(w.readiness('road')).toEqual([]);
    expect(w.readiness('sbg-ke')).toEqual([]);
    expect(codeOf(() => w.accounts.viewFor('sbg-ke'))).toBe('NOT_FOUND');
    useCountryRuleBook({ answerOf: (c: string, item: string) => (item === 'partner_account' && c === 'KE' ? { on: false } : undefined) } as never);
    expect(w.accounts.viewFor('nile').wanted).toBe('off');
    expect(w.readiness('lake')).toEqual([]);
    expect(codeOf(() => w.give('nile'))).toBe('INVALID_STATE');
    // One that chose to give one, gives it.
    w.give('road');
    expect(w.accounts.partners().map((e) => e.entityId)).toEqual(['road', 'delta']);
  });

  it('is given with a yes, a bank, a name, a number that reads and a letter: nothing is kept of one that is refused', () => {
    const w = aWorld();
    expect(codeOf(() => w.give('nile', '01102233', { agreed: false }))).toBe('FIELD_REQUIRED');
    expect(codeOf(() => w.give('nile', '01102233', { bankName: '  ' }))).toBe('FIELD_REQUIRED');
    expect(codeOf(() => w.give('nile', '01102233', { holder: '  ' }))).toBe('FIELD_REQUIRED');
    expect(codeOf(() => w.give('nile', 'my own account'))).toBe('VALIDATION_FAILED');
    // A country that writes its accounts as an IBAN: checked as one, spaces and all.
    expect(codeOf(() => w.give('delta', 'NL92 ABNA 0417 1643 00'))).toBe('VALIDATION_FAILED');
    expect(codeOf(() => w.give('nile', '01102233', { letter: 'data:text/plain;base64,AA==' }))).toBe('INVALID_INPUT');
    expect([w.accounts.stateOf('nile'), w.accounts.stateOf('delta'), w.papers.size]).toEqual(['none', 'none', 0]);
    w.give('delta', 'NL91 ABNA 0417 1643 00');
    expect(w.accounts.viewFor('delta').waiting).toMatchObject({ ends: '4300', holder: 'Nile Parcels Limited', givenBy: 'Noor Abdi', currency: 'EUR' });
    // The partner's own app never holds the whole number again.
    expect(JSON.stringify(w.accounts.viewFor('delta'))).not.toContain('0417');
    expect([...w.papers.values()]).toEqual([expect.objectContaining({ kind: 'bank_confirmation', by: 'Noor Abdi' })]);
  });

  /* 2027-01-01 — the owner: "Agreeing to the terms should also be more than a tick": a name and a number written by hand, and the time. */
  it('is signed for the company: a name, the number they sign in with and the moment; what our staff read of it, and what its own people do', () => {
    const w = aWorld();
    expect(codeOf(() => w.give('nile', '01102233', { signedName: ' . ' }))).toBe('FIELD_REQUIRED');
    expect(codeOf(() => w.give('nile', '01102233', { signedPhone: '+254712000999' }))).toBe('VALIDATION_FAILED');
    expect(w.papers.size).toBe(0);
    w.give('nile', '01102233', { signedName: '  Noor   Abdi Hassan ' });
    const at = new Date(NOW).toISOString();
    expect(w.accounts.viewFor('nile').waiting).toMatchObject({ agreedBy: 'Noor Abdi Hassan', agreedAt: at, givenBy: 'Noor Abdi' });
    expect(w.accounts.viewFor('nile').waiting).not.toHaveProperty('agreedEnds');
    expect(w.accounts.staffView('nile', ADA).waiting).toMatchObject({ agreedBy: 'Noor Abdi Hassan', agreedAt: at, agreedEnds: '200' });
    // A time may hold those three figures by chance.
    expect(JSON.stringify(w.accounts.staffView('nile', ADA)).replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, '#')).not.toContain('712');
  });

  it('is right when one says so and a different one confirms, never the partner’s contact: only then the partner may start', () => {
    const w = aWorld();
    w.contacts.lake = ['vera'];
    w.give('lake');
    const accountId = w.accounts.viewFor('lake').waiting!.accountId;
    expect(w.accounts.staffWaiting()).toEqual([{ entityId: 'lake', country: 'KE', at: new Date(NOW).toISOString() }]);
    expect(w.accounts.staffView('lake', ADA)).toMatchObject({ legalName: 'Lake Couriers Limited', waiting: { number: '011022334455', documentId: 'doc_1' } });
    // The contact may look at it first; the last word is another's.
    w.accounts.decide('lake', { accountId, right: true }, VERA, NOW + 1);
    expect(w.accounts.stateOf('lake')).toBe('second');
    expect(w.accounts.staffWaiting()[0]).toMatchObject({ first: { name: 'Vera' } });
    expect(w.accounts.staffView('lake', VERA).waiting?.firstMine).toBe(true);
    expect(w.accounts.staffView('lake', ADA).waiting?.firstMine).toBeUndefined();
    expect(codeOf(() => w.accounts.decide('lake', { accountId, right: true }, VERA, NOW + 2))).toBe('FORBIDDEN');
    expect([w.readiness('lake')[0].met, w.papers.get('doc_1')?.status]).toEqual([false, 'awaiting_verification']);
    w.contacts.lake = ['vera', 'ada'];
    // Both look after it: somebody else confirms, and Ada reads that before pressing.
    expect(w.accounts.staffView('lake', ADA).waiting?.bothContacts).toBe(true);
    expect(w.accounts.staffView('lake', BEN).waiting?.bothContacts).toBeUndefined();
    expect(codeOf(() => w.accounts.decide('lake', { accountId, right: true }, ADA, NOW + 2))).toBe('FORBIDDEN');
    w.accounts.decide('lake', { accountId, right: true }, BEN, NOW + 3);
    expect([w.readiness('lake')[0].met, w.papers.get('doc_1')?.status, w.accounts.stateOf('lake')]).toEqual([true, 'verified', 'confirmed']);
    expect(w.told).toEqual([expect.objectContaining({ entityId: 'lake', what: 'confirmed', ends: '4455' })]);
    expect(codeOf(() => w.accounts.decide('lake', { accountId, right: true }, BEN, NOW + 4))).toBe('INVALID_STATE');
    expect(w.accounts.staffView('lake', ADA).history.map((h) => [h.what, h.by])).toEqual([['confirmed', 'Ben'], ['first', 'Vera'], ['given', 'Noor Abdi']]);
  });

  it('2026-12-31 — with two of us alone, whoever looks first: the contact may be the second where the first is not one', () => {
    const w = aWorld();
    w.contacts.lake = ['vera'];
    w.give('lake');
    const accountId = w.accounts.viewFor('lake').waiting!.accountId;
    w.accounts.decide('lake', { accountId, right: true }, ADA, NOW + 1);
    expect(w.accounts.staffView('lake', VERA).waiting?.bothContacts).toBeUndefined();
    w.accounts.decide('lake', { accountId, right: true }, VERA, NOW + 2);
    expect(w.accounts.stateOf('lake')).toBe('confirmed');
  });

  it('not right needs a reason, which the company reads until it gives another', () => {
    const w = aWorld();
    w.give('nile');
    const accountId = w.accounts.viewFor('nile').waiting!.accountId;
    expect(codeOf(() => w.accounts.decide('nile', { accountId, right: false, reason: ' ' }, ADA, NOW))).toBe('FIELD_REQUIRED');
    w.accounts.decide('nile', { accountId, right: false, reason: 'The letter is in another name' }, ADA, NOW);
    expect(w.accounts.viewFor('nile')).toMatchObject({ turnedDown: { ends: '4455', reason: 'The letter is in another name' } });
    expect([w.accounts.stateOf('nile'), w.papers.get('doc_1')?.status]).toEqual(['turned_down', 'rejected']);
    expect(w.told[0]).toMatchObject({ what: 'turned_down', reason: 'The letter is in another name' });
    w.give('nile', '01102233');
    expect(w.accounts.viewFor('nile').turnedDown).toBeUndefined();
    // One given before anybody looked makes room for the next: only the last is checked.
    w.give('nile', '99887766');
    expect(w.accounts.viewFor('nile').waiting?.ends).toBe('7766');
    expect(w.accounts.staffWaiting()).toHaveLength(1);
  });

  it('another one: the old stays in use until the new is confirmed, and everybody of the company is told at once', () => {
    const w = aWorld();
    w.give('nile');
    w.confirm('nile');
    expect(codeOf(() => w.give('nile', '0110-2233-4455'))).toBe('CONFLICT');
    w.told.length = 0;
    w.give('nile', '55667788');
    expect(w.told).toEqual([expect.objectContaining({ what: 'given', ends: '7788', by: 'Noor Abdi' })]);
    expect(w.accounts.viewFor('nile')).toMatchObject({ current: { ends: '4455' }, waiting: { ends: '7788' } });
    expect(w.accounts.currentOf('nile')?.number).toBe('011022334455');
    // The same number at another partner is said to whoever checks it.
    w.give('lake', '55667788');
    expect(w.accounts.staffView('lake', ADA).waiting?.alsoOf).toBe('Nile Parcels');
    w.confirm('nile', NOW + DAY);
    expect(w.accounts.viewFor('nile').waiting).toBeUndefined();
    expect(w.accounts.currentOf('nile')?.number).toBe('55667788');
  });
});

describe('a file of the bank', () => {
  const ready = () => {
    const w = aWorld();
    w.give('nile', undefined, {}, on('2026-12-01'));
    w.confirm('nile', on('2026-12-01'));
    return w;
  };
  const put = (w: ReturnType<typeof aWorld>, file: string, now = NOW) => w.bank.read('nile', { name: 'december.csv', file, keep: true }, 'Noor Abdi', now);

  it('is read once the account is confirmed; looked at first, kept when asked, and not twice', () => {
    const w = aWorld();
    const file = csv('2026-12-21,Mollie settlement,5000.00,5000.00', '2026-12-22,Monthly fee,-150.00,4850.00');
    expect(codeOf(() => put(w, file))).toBe('INVALID_STATE');
    w.give('nile');
    w.confirm('nile');
    const look = w.bank.read('nile', { name: 'december.csv', file }, 'Noor Abdi', NOW);
    expect(look).toMatchObject({ kept: false, from: '2026-12-21', to: '2026-12-22', lines: 2, fresh: 2, known: 0, in: 5000, out: -150 });
    expect(look.first?.map((l) => l.looksLike)).toEqual(['provider', 'costs']);
    expect(w.bank.viewFor('nile', false, NOW)).toMatchObject({ files: [], open: [] });
    expect(put(w, file).kept).toBe(true);
    expect(w.bank.viewFor('nile', false, NOW)?.totals).toMatchObject({ in: 5000, out: -150, lines: 2, open: 2 });
    expect(codeOf(() => put(w, file))).toBe('CONFLICT');
  });

  it('about another account, or in other money, is refused; a table nobody knows is asked about once', () => {
    const w = ready();
    const mt = (account: string, money: string) => Buffer.from(`:20:A\n:25:${account}\n:28C:1/1\n:60F:C261220${money}100,00\n:61:2612211221C250,00NTRFNONREF\n:86:Cash\n:62F:C261221${money}350,00\n-`).toString('base64');
    expect(codeOf(() => put(w, mt('999988887777', 'KES')))).toBe('INVALID_INPUT');
    expect(codeOf(() => put(w, mt('011022334455', 'USD')))).toBe('INVALID_INPUT');
    expect(put(w, mt('011022334455', 'KES')).fresh).toBe(1);
    const strange = (day: string) => Buffer.from(['Alpha,Beta,Gamma', `${day},Rent for the van,-300.00`, `${day},Shop money,900.00`].join('\n')).toString('base64');
    const asked = put(w, strange('2026-12-23'));
    expect(asked).toMatchObject({ kept: false, question: { headings: ['Alpha', 'Beta', 'Gamma'] } });
    const columns = { heading: asked.question!.heading, day: 0, text: 1, amount: 2 };
    expect(w.bank.read('nile', { name: 'x.csv', file: strange('2026-12-23'), columns, keep: true }, 'Noor Abdi', NOW)).toMatchObject({ kept: true, fresh: 2 });
    expect(put(w, strange('2026-12-24'))).toMatchObject({ kept: true, fresh: 2 });
  });

  it('that overlaps another brings only what is new, also where one day holds two lines that are the same', () => {
    const w = ready();
    put(w, csv('2026-12-21,Cash shop,100.00,100.00', '2026-12-22,Cash shop,100.00,200.00'));
    expect(put(w, csv('2026-12-21,Cash shop,100.00,100.00', '2026-12-22,Cash shop,100.00,200.00', '2026-12-22,Cash shop,100.00,300.00', '2026-12-23,Cash shop,40.00,340.00')).fresh).toBe(2);
    expect(w.bank.viewFor('nile', false, NOW)?.totals).toMatchObject({ lines: 4, in: 340 });
  });

  it('a line is a payment of our books by its reference, or when only one of each fits; two that could be each other stay open', () => {
    const w = ready();
    w.paidOut('po_1', 420, '2026-12-21');
    w.paidOut('po_2', 300, '2026-12-22');
    w.paidOut('po_3', 75, '2026-12-22');
    w.paidOut('po_4', 75, '2026-12-23');
    w.weeks.push({ statementId: 'st_1', currency: 'KES', amount: 1800, paidAt: '2026-12-23T10:00:00Z', paidReference: 'WK51-NILE-77', sellerName: 'SeeBuyGet Kenya' });
    put(w, csv(`2026-12-21,Transfer ${bankRefOf('po_1')} NILE,-420.00,1`, '2026-12-23,Transfer shop,-300.00,1', '2026-12-23,Transfer A,-75.00,1', '2026-12-23,Transfer B,-75.00,1', '2026-12-24,wk51 nile 77,1800.00,1', '2026-12-24,Something else,-300.00,1'));
    const v = w.bank.viewFor('nile', false, NOW)!;
    // The second 300 on another day could be that payout as well: neither is taken.
    expect(v.lines.map((l) => [l.day, l.match?.to, l.match?.name])).toEqual([
      ['2026-12-24', 'week', 'SeeBuyGet Kenya'],
      ['2026-12-21', 'payout', 'Mama Njeri Shop'],
    ]);
    expect(v.open.map((l) => l.amount)).toEqual([-300, -75, -75, -300]);
    expect(codeOf(() => w.bank.explain('nile', { lineIds: [v.lines[0].lineId], as: 'own' }, 'Noor Abdi', NOW))).toBe('INVALID_STATE');
  });

  it('a payment of our books that is not on the account is said, once the days are behind it; so are days between two files', () => {
    const w = ready();
    w.paidOut('po_1', 420, '2026-12-15');
    w.paidOut('po_2', 500, '2026-12-21');
    const mt = (from: string, to: string, opening: string, closing: string, lines: string) => Buffer.from(`:20:A\n:25:011022334455\n:28C:1/1\n:60F:C${from}KES${opening}\n${lines}\n:62F:C${to}KES${closing}\n-`).toString('base64');
    put(w, mt('261213', '261216', '1000,00', '1100,00', ':61:2612131213C100,00NTRFNONREF\n:86:Cash'));
    put(w, mt('261219', '261222', '900,00', '950,00', ':61:2612221222C50,00NTRFNONREF\n:86:Cash'));
    const v = w.bank.viewFor('nile', false, NOW)!;
    // The 21st lies within the last three days of the files: a bank may still write it.
    expect(v.notSeen).toEqual([{ day: '2026-12-15', amount: -420, match: expect.objectContaining({ to: 'payout', name: 'Mama Njeri Shop' }) }]);
    expect(v.gaps).toEqual([expect.objectContaining({ after: '2026-12-16', held: 1100, then: 900 })]);
  });

  it('what a line is: said once, offered for the next one like it; “wrong” and “something else” with a word; asked about, it stands open again', () => {
    const w = ready();
    put(w, csv('2026-12-20,Deposit counter 12,900.00,1', '2026-12-21,Withdrawal,-60.00,1'));
    const [deposit, out] = w.bank.viewFor('nile', false, NOW)!.open;
    w.bank.explain('nile', { lineIds: [deposit.lineId], as: 'cash' }, 'Noor Abdi', NOW);
    expect(codeOf(() => w.bank.explain('nile', { lineIds: [out.lineId], as: 'other' }, 'Noor Abdi', NOW))).toBe('FIELD_REQUIRED');
    expect(codeOf(() => w.bank.explain('lake', { lineIds: [out.lineId], as: 'own' }, 'Noor Abdi', NOW))).toBe('NOT_FOUND');
    w.bank.explain('nile', { lineIds: [out.lineId], as: 'other', note: 'Fuel for the van' }, 'Noor Abdi', NOW);
    expect(w.bank.viewFor('nile', false, NOW)!.totals).toMatchObject({ said: 2, open: 0 });
    put(w, csv('2026-12-22,Deposit counter 14,700.00,1', '2026-12-22,Withdrawal,-10.00,1'), NOW + 1);
    expect(w.bank.viewFor('nile', false, NOW)!.open.map((l) => l.looksLike)).toEqual(expect.arrayContaining(['cash', undefined]));
    w.bank.ask('nile', out.lineId, ' For which van? ', 'Ada', NOW + 5000);
    expect(w.asks).toEqual([expect.objectContaining({ entityId: 'nile', title: 'partner.bankAsked.title' })]);
    const asked = w.bank.viewFor('nile', false, NOW)!.open.find((l) => l.lineId === out.lineId)!;
    expect(asked).toMatchObject({ state: 'open', as: 'other', note: 'Fuel for the van', asked: { question: 'For which van?' } });
    expect(asked.asked).not.toHaveProperty('by');
    expect(w.bank.viewFor('nile', true, NOW)!.open.find((l) => l.lineId === out.lineId)!.asked?.by).toBe('Ada');
    w.bank.explain('nile', { lineIds: [out.lineId], as: 'other', note: 'The van of Kisumu, KDA 214' }, 'Noor Abdi', NOW + 9000);
    expect(w.bank.viewFor('nile', false, NOW)!.lines.find((l) => l.lineId === out.lineId)).toMatchObject({ state: 'said', note: 'The van of Kisumu, KDA 214' });
  });

  it('is asked for once a week from a partner that works, and its contact hears of what stands open for a week', () => {
    const w = ready();
    w.contacts.nile = ['vera'];
    w.give('lake', '55667788');
    w.confirm('lake', on('2026-12-01'));
    const due = on('2026-12-01') + FILE_EVERY_DAYS * DAY;
    w.bank.look(due - 1);
    expect(w.asks).toEqual([]);
    w.bank.look(due);
    w.bank.look(due + 6 * DAY);
    // Lake has not started: nothing goes over its account yet.
    expect(w.asks.map((a) => a.entityId)).toEqual(['nile']);
    w.bank.look(due + 7 * DAY);
    expect(w.asks).toHaveLength(2);
    expect(w.bank.contactWaiting(due + 6 * DAY)).toEqual([]);
    expect(w.bank.contactWaiting(due + 7 * DAY)).toEqual([{ entityId: 'nile', country: 'KE', weeks: 0, contacts: ['vera'] }]);
    put(w, csv('2026-12-15,Cash,10.00,1', '2026-12-28,Cash,10.00,1'), on('2026-12-29'));
    expect(w.bank.viewFor('nile', false, on('2026-12-29'))?.fileDueSince).toBeUndefined();
    expect(w.bank.contactWaiting(on('2027-01-04'))).toEqual([]);
    expect(w.bank.contactWaiting(on('2027-01-05'))).toHaveLength(1);
    expect(w.bank.rows(on('2026-12-29')).map((r) => [r.entityId, r.state, r.open])).toEqual([['delta', 'none', 0], ['nile', 'confirmed', 2], ['lake', 'confirmed', 0]]);
  });

  it('a payment our books learn of later is found by itself; a line is gone two years after its day', () => {
    const w = ready();
    put(w, csv('2026-12-21,Transfer,-420.00,1', '2026-12-24,Cash,5.00,1'));
    w.paidOut('po_1', 420, '2026-12-20');
    w.bank.look(NOW);
    expect(w.bank.viewFor('nile', false, NOW)!.totals).toMatchObject({ known: 1, open: 1 });
    const later = new Date(NOW);
    later.setUTCMonth(later.getUTCMonth() + LINES_KEPT_MONTHS);
    w.bank.look(on('2028-12-20'));
    expect(w.bank.viewFor('nile', false, NOW)!.totals.lines).toBe(2);
    w.bank.look(later.getTime());
    expect(w.bank.viewFor('nile', false, NOW)!).toMatchObject({ totals: { lines: 0 }, files: [] });
  });
});
