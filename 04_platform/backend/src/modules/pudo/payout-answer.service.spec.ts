import { Test } from '@nestjs/testing';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { DidService } from '../../foundation/did/did.service';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Signer } from '../../foundation/entity/same-person';
import { EventBus } from '../../foundation/events/event-bus.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PayoutAnswerService } from './payout-answer.service';

/**
 * 2027-01-02 — WHAT BECAME OF A PAYMENT, SAID BY ONE OF US. Held here: nothing is written down before the statement was read; one that did not go,
 * or that came back, takes two of us, as the next run pays it again; one number closes one payment; what came back is not credited to somebody as
 * well; and whoever was not reached because of their number is asked to look at it, and nobody else.
 */
const AMINA: Signer = { name: 'Amina Otieno', key: 'operator:op-amina' };
const BRIAN: Signer = { name: 'Brian Kamau', key: 'operator:op-brian' };
/** A payee is paid once a day: every payment of a test goes to another one. */
const RIDERS = 'did:glos:rider';
const ABOVE = 1_000;
const code = (fn: () => unknown): string => {
  try {
    fn();
  } catch (e) {
    return ((e as { getResponse?: () => { code?: string } }).getResponse?.().code ?? String(e)) as string;
  }
  return 'went through';
};

describe('what became of a payment we made', () => {
  let payouts: PayoutService;
  let books: BooksService;
  let entities: EntityService;
  let riders = 0;
  let desk: PayoutAnswerService;
  let came: { unmatched?: { id: string; appliedAt?: string; returnedAt?: string } } | undefined;
  let closed: string[];
  let told: Array<[string, string]>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [PayoutService, BooksService, EntityService, DidService, LedgerService, EventBus, { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter }, SandboxPayoutRail, { provide: PAYOUT_RAIL, useExisting: SandboxPayoutRail }],
    }).compile();
    entities = moduleRef.get(EntityService);
    entities.seed();
    riders = 0;
    books = moduleRef.get(BooksService);
    books.reset();
    payouts = moduleRef.get(PayoutService);
    for (const where of ['KE', 'ET']) books.post({ entityId: companyOf(where), kind: 'top-up', ref: 'funding', lines: [{ code: ACCOUNT_CODES.CASH_CUSTODY, amount: 90_000 }, { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: 'did:glos:shop', amount: -90_000 }] });
    came = undefined;
    closed = [];
    told = [];
    const none = { find: () => undefined };
    desk = new PayoutAnswerService(
      payouts,
      entities,
      { twoAbove: () => ABOVE, moneyStaffIn: (_w: unknown, me?: Signer) => [AMINA, BRIAN].filter((x) => x.key !== me?.key).map((x) => x.name) } as never,
      { byReceipt: () => came, wentBack: (id: string) => void closed.push(id) } as never,
      none as never,
      none as never,
      { find: (did: string) => (did.startsWith(RIDERS) ? { displayName: 'Juma' } : undefined) } as never,
      { get: () => { throw new Error('no such fleet'); } } as never,
      { findByDid: () => undefined } as never,
      { notify: async (did: string, n: { title: string }) => void told.push([did, n.title]) } as never,
    );
  });

  const companyOf = (where: string) => entities.requireForJurisdiction(where).entityId;
  /** One payment to a rider, sent: in Kenya by M-Pesa, in Ethiopia by hand. */
  function sent(amount: number, where: 'KE' | 'ET' = 'KE'): string {
    const entityId = companyOf(where);
    const payeeDid = `${RIDERS}${(riders += 1)}`;
    books.post({ entityId, kind: 'driver-payout', ref: payeeDid, lines: [{ code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount }, { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: payeeDid, amount: -amount }] });
    const p = payouts.runFor(entityId).raised.find((x) => x.payeeDid === payeeDid)!;
    payouts.submit(p.payoutId);
    return p.payoutId;
  }
  const owed = (id: string) => {
    const p = payouts.get(id);
    return books.balance(p.entityId, ACCOUNT_CODES.PAYABLE_PROVIDER, p.currency, p.payeeDid);
  };

  it('paid, up to what the country sets: one of us, with the number and the amount of the statement, and who said it is kept', () => {
    const id = sent(400);
    expect(desk.sheet(id, AMINA)).toMatchObject({ payee: 'Juma', kind: 'driver', amount: 400, twoAbove: ABOVE, seconds: ['Brian Kamau'] });
    // Without the number, with another amount: nothing.
    expect(code(() => desk.say(id, { became: 'paid', amount: 400 }, AMINA))).toBe('FIELD_REQUIRED');
    expect(code(() => desk.say(id, { became: 'paid', ref: 'SJK4M7X2QP', amount: 4_000 }, AMINA))).toBe('AMOUNT_INVALID');
    expect(payouts.get(id).status).toBe('submitted');
    const r = desk.say(id, { became: 'paid', ref: 'SJK4M7X2QP', amount: 400 }, AMINA);
    expect(r.state).toBe('done');
    expect(r.sheet.last).toMatchObject({ became: 'paid', state: 'done', by: 'Amina Otieno', ref: 'SJK4M7X2QP' });
    expect(r.sheet.last?.second).toBeUndefined();
    expect(payouts.get(id)).toMatchObject({ status: 'settled', providerRef: 'SJK4M7X2QP', saidBy: [{ name: 'Amina Otieno' }] });
    expect(owed(id)).toBe(0);
    expect(told).toEqual([]);
  });

  it('a number closes one payment: typed for a second one it is refused, however it is typed', () => {
    const one = sent(400);
    desk.say(one, { became: 'paid', ref: 'SJK4M7X2QP', amount: 400 }, AMINA);
    const two = sent(400);
    expect(code(() => desk.say(two, { became: 'paid', ref: 'sjk4 m7x2 qp', amount: 400 }, AMINA))).toBe('CONFLICT');
    expect(payouts.get(two).status).toBe('submitted');
  });

  it('paid, above what the country sets: nothing moves until a second person read the same number', () => {
    const id = sent(4_000);
    expect(desk.say(id, { became: 'paid', ref: 'SJK4M7X2QP', amount: 4_000 }, AMINA)).toMatchObject({ state: 'waits', sheet: { ask: { because: ['sum'], by: 'Amina Otieno', yours: true } } });
    expect(payouts.get(id).status).toBe('submitted');
    // The number is not told to whoever has to read it on the statement.
    const seen = desk.sheet(id, BRIAN);
    expect(JSON.stringify(seen)).not.toContain('SJK4M7X2QP');
    expect(desk.waits(BRIAN)).toMatchObject([{ payoutId: id, payee: 'Juma', became: 'paid', by: 'Amina Otieno', yours: false }]);
    expect(desk.beside(payouts.list())).toMatchObject([{ payeeName: 'Juma', waitsFor: 'paid' }]);
    const at = seen.ask!.at;
    expect(code(() => desk.say(id, { became: 'paid', ref: 'SJK4M7X2QP', amount: 4_000 }, BRIAN))).toBe('INVALID_STATE'); // it is asked already
    expect(code(() => desk.second(id, { at, ends: 'X2QP' }, AMINA))).toBe('FORBIDDEN');
    expect(code(() => desk.second(id, { at, ends: 'X2Q9' }, BRIAN))).toBe('VALIDATION_FAILED');
    expect(code(() => desk.second(id, { at: '2020-01-01T00:00:00.000Z', ends: 'X2QP' }, BRIAN))).toBe('CONFLICT');
    expect(payouts.get(id).status).toBe('submitted');
    expect(desk.second(id, { at, ends: 'x2qp' }, BRIAN).sheet.last).toMatchObject({ state: 'done', by: 'Amina Otieno', second: 'Brian Kamau' });
    expect(payouts.get(id)).toMatchObject({ status: 'settled', saidBy: [{ name: 'Amina Otieno' }, { name: 'Brian Kamau' }] });
    expect(desk.waits(BRIAN)).toEqual([]);
    expect(desk.answers()).toMatchObject([{ id, became: 'done', staffId: 'op-amina' }]);
  });

  it('did not go: looked at first, with why, and always two of us; still owed, and asked to look at their number', () => {
    const id = sent(400);
    expect(code(() => desk.say(id, { became: 'failed', nothingLeft: true }, AMINA))).toBe('FIELD_REQUIRED');
    expect(code(() => desk.say(id, { became: 'failed', why: 'number' }, AMINA))).toBe('FIELD_REQUIRED');
    expect(code(() => desk.say(id, { became: 'failed', why: 'recalled', nothingLeft: true }, AMINA))).toBe('FIELD_REQUIRED'); // a why of another answer
    const asked = desk.say(id, { became: 'failed', why: 'number', nothingLeft: true }, AMINA);
    expect([asked.state, asked.sheet.ask?.because]).toEqual(['waits', ['again']]);
    const at = asked.sheet.ask!.at;
    expect(code(() => desk.second(id, { at }, BRIAN))).toBe('FIELD_REQUIRED');
    expect(told).toEqual([]);
    expect(desk.second(id, { at, nothingLeft: true }, BRIAN).state).toBe('done');
    expect(payouts.get(id).status).toBe('failed');
    expect(owed(id)).toBe(-400);
    expect(told.map(([did]) => did)).toEqual([payouts.get(id).payeeDid]);
  });

  it('nobody is asked about a number where that is not why, nor where M-Pesa does not pay it', () => {
    const other = sent(400);
    const a = desk.say(other, { became: 'failed', why: 'nothing', nothingLeft: true }, AMINA);
    desk.second(other, { at: a.sheet.ask!.at, nothingLeft: true }, BRIAN);
    const bank = sent(300, 'ET');
    expect(desk.sheet(bank, AMINA).way).toBe('by_hand');
    const b = desk.say(bank, { became: 'failed', why: 'number', nothingLeft: true }, AMINA);
    desk.second(bank, { at: b.sheet.ask!.at, nothingLeft: true }, BRIAN);
    expect(payouts.get(bank).status).toBe('failed');
    expect(told).toEqual([]);
  });

  it('M-Pesa may still answer: until then nobody says that it did not go, and its own answer ends what waits', () => {
    const id = sent(4_000);
    desk.say(id, { became: 'paid', ref: 'SJK4M7X2QP', amount: 4_000 }, AMINA);
    payouts.settle(id, 'SJK4M7X2QP'); // the rail was first
    expect(desk.waits(BRIAN)).toEqual([]);
    expect(desk.staffWaiting()).toEqual([]);
    expect(desk.answers()).toEqual([]);
    expect(desk.sheet(id, BRIAN).ask).toBeUndefined();
    const until = new Date(Date.now() + 3_600_000).toISOString();
    jest.spyOn(payouts, 'railMayAnswerUntil').mockReturnValue(until);
    const second = sent(500);
    expect(desk.sheet(second, AMINA).waitsUntil).toBe(until);
    expect(code(() => desk.say(second, { became: 'failed', why: 'nothing', nothingLeft: true }, AMINA))).toBe('CONFLICT');
  });

  it('came back: a number of its own, owed again, and closed among the payments without a name; credited to somebody it is refused', () => {
    const id = sent(400);
    expect(code(() => desk.say(id, { became: 'back', ref: 'BACK778899', amount: 400, why: 'closed' }, AMINA))).toBe('INVALID_STATE'); // it was not paid yet
    desk.say(id, { became: 'paid', ref: 'SJK4M7X2QP', amount: 400 }, AMINA);
    expect(code(() => desk.say(id, { became: 'back', ref: 'SJK4M7X2QP', amount: 400, why: 'closed' }, AMINA))).toBe('VALIDATION_FAILED'); // the number it was paid with
    came = { unmatched: { id: 'um_1', appliedAt: '2027-01-02T08:00:00.000Z' } };
    expect(code(() => desk.say(id, { became: 'back', ref: 'BACK778899', amount: 400, why: 'closed' }, AMINA))).toBe('CONFLICT');
    came = { unmatched: { id: 'um_1' } };
    const asked = desk.say(id, { became: 'back', ref: 'BACK778899', amount: 400, why: 'closed' }, AMINA);
    expect([asked.state, closed]).toEqual(['waits', []]);
    // Credited to somebody while it waited: nothing moves.
    came = { unmatched: { id: 'um_1', appliedAt: '2027-01-02T09:00:00.000Z' } };
    expect(code(() => desk.second(id, { at: asked.sheet.ask!.at, ends: '8899' }, BRIAN))).toBe('CONFLICT');
    expect(payouts.get(id).status).toBe('settled');
    came = { unmatched: { id: 'um_1' } };
    desk.second(id, { at: asked.sheet.ask!.at, ends: '8899' }, BRIAN);
    expect(payouts.get(id)).toMatchObject({ status: 'reversed', providerRef: 'SJK4M7X2QP', returnRef: 'BACK778899' });
    expect(closed).toEqual(['um_1']);
    expect(owed(id)).toBe(-400);
  });

  it('a partner company that is owed is named as one, and an account that is no longer here is not called a fleet', () => {
    const et = companyOf('ET');
    books.post({ entityId: companyOf('ET'), kind: 'driver-payout', ref: 'x', lines: [{ code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount: 300 }, { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: companyOf('KE'), amount: -100 }, { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: 'did:glos:closed', amount: -200 }] });
    const kinds = payouts.runFor(et).raised.map((p) => desk.sheet(p.payoutId, AMINA)).map((x) => [x.kind, x.payee]);
    expect(kinds).toEqual(expect.arrayContaining([['partner', entities.get(companyOf('KE')).name], ['gone', undefined]]));
  });

  it('a no of the second person, or taken back by whoever asked: nothing moved, and it can be said again', () => {
    const id = sent(400);
    const say = () => desk.say(id, { became: 'failed', why: 'nothing', nothingLeft: true }, AMINA).sheet.ask!.at;
    expect(desk.notThis(id, say(), 'there', BRIAN)).toMatchObject({ state: 'again', sheet: { status: 'submitted', last: { state: 'not', not: 'there', second: 'Brian Kamau' } } });
    expect(desk.answers()).toMatchObject([{ became: 'not', staffId: 'op-amina' }]);
    expect(desk.notThis(id, say(), 'there', AMINA).sheet.last).toMatchObject({ not: 'mine' });
    expect(desk.answers()).toEqual([]); // nobody is told of what they did themselves
    expect(payouts.get(id).status).toBe('submitted');
    expect(desk.say(id, { became: 'paid', ref: 'SJK4M7X2QP', amount: 400 }, AMINA).state).toBe('done');
  });
});
