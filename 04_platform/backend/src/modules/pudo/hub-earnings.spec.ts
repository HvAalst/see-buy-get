import 'reflect-metadata';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { GlosError } from '../../foundation/http/glos-error';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { hubEarnedPage, hubEarnings, hubPayStanding, weekStartOf } from './hub-earnings';
import { payeePayoutsPage } from './payee-payouts';
import { hubMay } from './hub-people';
import { HubSpaceController } from './hub-space.controller';
import { WalletGateService } from './wallet-gate.service';

/*
 * 2026-12-14 — WHAT A HUB WAS PAID, READ BACK FROM THE BOOKS (the owner's rule: a hub is paid its own fee, at the custody event).
 * Its sorting, its bags passed on and its receiving are booked by the gate as the work is done (WalletGateService.hubLabour, as
 * MdpService.sortParcel, the pass-on and the arrival's count call it); the Hub app's "What you were paid" reads those entries back.
 * Held here: its totals are exactly what was booked as owed to it, week by week (Sunday to Saturday, UTC); another hub's work and a
 * recharge to the company that sold the parcel add nothing; a hub a partner pays has none of it; and only its owner reads it.
 */

const KE = 'sbg-ke';
const UG = 'sbg-ug';
const HUB = { mdpId: 'mdp_kibera', did: 'did:glos:hub-kibera', country: 'KE' };
// A Wednesday: this week started on Sunday 2026-12-13, last week on Sunday 2026-12-06.
const NOW = Date.parse('2026-12-16T10:00:00Z');

function aWorld() {
  const entity = (id: string) => ({ entityId: id, name: id, kind: 'sister', currency: id === UG ? 'UGX' : 'KES', jurisdiction: id === UG ? 'UG' : 'KE', status: 'active' });
  const entities = { get: entity, find: entity, requireTransacting: entity, amountsFor: () => ({ currency: 'KES' }) };
  const books = new BooksService(entities as never);
  const fx = { convert: (amount: number) => amount * 30 };
  const gate = new WalletGateService({} as never, {} as never, { publish: async () => undefined } as never, books, entities as never, fx as never, {} as never);
  return { books, gate };
}

/** Booked at a moment of our choosing: the books stamp an entry with the time it is posted. */
function at<T>(iso: string, fn: () => T): T {
  jest.setSystemTime(Date.parse(iso));
  return fn();
}

describe('what a hub was paid, read from its company’s books', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }));
  afterEach(() => jest.useRealTimers());

  it('the weeks start on a Sunday in UTC', () => {
    expect(new Date(weekStartOf(NOW)).toISOString()).toBe('2026-12-13T00:00:00.000Z');
    // A Sunday is the first day of its own week; a Saturday night the last of the one before.
    expect(new Date(weekStartOf(Date.parse('2026-12-13T00:00:00Z'))).toISOString()).toBe('2026-12-13T00:00:00.000Z');
    expect(new Date(weekStartOf(Date.parse('2026-12-12T23:59:59Z'))).toISOString()).toBe('2026-12-06T00:00:00.000Z');
  });

  it('its totals are what sorting, passing on and receiving booked as owed to it — this week and last, per kind', () => {
    const { books, gate } = aWorld();
    // Last week: two parcels sorted, one of them sold by the Ugandan company (recharged to it at cost), and a bag passed on.
    at('2026-12-07T09:00:00Z', () => gate.sortLabour(HUB.mdpId, 50, 'PCL-1', KE, undefined, 'KE'));
    at('2026-12-08T09:00:00Z', () => gate.sortLabour(HUB.mdpId, 50, 'PCL-2', KE, UG, 'KE'));
    at('2026-12-12T23:59:00Z', () => gate.passOnLabour(HUB.mdpId, 30, 'BAG-1', KE, 'KE'));
    // This week: three parcels sorted at fees that changed, a bag passed on, a store's arrival counted in.
    at('2026-12-13T00:00:00Z', () => gate.sortLabour(HUB.mdpId, 50, 'PCL-3', KE, undefined, 'KE'));
    at('2026-12-14T08:00:00Z', () => gate.sortLabour(HUB.mdpId, 45.5, 'PCL-4', KE, undefined, 'KE'));
    at('2026-12-15T08:00:00Z', () => gate.sortLabour(HUB.mdpId, 0.1, 'PCL-5', KE, undefined, 'KE'));
    at('2026-12-15T09:00:00Z', () => gate.passOnLabour(HUB.mdpId, 30, 'BAG-2', KE, 'KE'));
    at('2026-12-15T10:00:00Z', () => gate.receivingLabour(HUB.mdpId, 120, 'ARR-1', KE, undefined, 'KE'));
    // Another hub's work, and a fortnight ago: never this hub's week.
    at('2026-12-14T08:00:00Z', () => gate.sortLabour('mdp_other', 999, 'PCL-9', KE, undefined, 'KE'));
    at('2026-12-05T08:00:00Z', () => gate.sortLabour(HUB.mdpId, 77, 'PCL-0', KE, undefined, 'KE'));

    const view = hubEarnings(books, HUB.mdpId, { mdpId: HUB.mdpId, entityId: KE, currency: 'KES' }, NOW);
    expect(view).toMatchObject({ ours: true, currency: 'KES' });
    const [thisWeek, lastWeek] = view.weeks;
    expect(thisWeek).toEqual({
      week: 'this',
      from: '2026-12-13',
      to: '2026-12-19',
      total: 245.6,
      kinds: [
        { kind: 'sort', count: 3, amount: 95.6 },
        { kind: 'pass_on', count: 1, amount: 30 },
        { kind: 'receiving', count: 1, amount: 120 },
      ],
    });
    expect(lastWeek).toEqual({
      week: 'last',
      from: '2026-12-06',
      to: '2026-12-12',
      total: 130,
      kinds: [
        { kind: 'sort', count: 2, amount: 100 },
        { kind: 'pass_on', count: 1, amount: 30 },
        { kind: 'receiving', count: 0, amount: 0 },
      ],
    });
    // The same money the books hold as owed to it: everything ever booked to this hub, less the fortnight-old sort.
    const payable = -books.balance(KE, ACCOUNT_CODES.PAYABLE_PROVIDER, 'KES', HUB.mdpId);
    expect(Math.round((thisWeek.total + lastWeek.total + 77) * 100) / 100).toBe(payable);
  });

  it('a hub no company of ours contracts — a partner pays it — has none of it here', () => {
    const { books } = aWorld();
    expect(hubEarnings(books, HUB.mdpId, undefined, NOW)).toEqual({ mdpId: HUB.mdpId, ours: false, currency: '', weeks: [] });
    // Nor a pay standing: what a partner owes is on its own ledger.
    expect(hubPayStanding({ owedTo: () => 99, list: () => [] }, undefined)).toBeUndefined();
  });

  it('receiving is said in units and deliveries: the units read from each arrival the line references', () => {
    const { books, gate } = aWorld();
    at('2026-12-14T10:00:00Z', () => gate.receivingLabour(HUB.mdpId, 40, 'ARR-1', KE, undefined, 'KE'));
    at('2026-12-15T10:00:00Z', () => gate.receivingLabour(HUB.mdpId, 50, 'ARR-2', KE, undefined, 'KE'));
    at('2026-12-15T11:00:00Z', () => gate.receivingLabour(HUB.mdpId, 30, 'ARR-3', KE, undefined, 'KE'));
    const counted: Record<string, number> = { 'ARR-1': 4, 'ARR-2': 5, 'ARR-3': 3 };
    const hub = { mdpId: HUB.mdpId, entityId: KE, currency: 'KES', unitsPaidOn: (id: string) => counted[id] };
    expect(hubEarnings(books, HUB.mdpId, hub, NOW).weeks[0].kinds[2]).toEqual({ kind: 'receiving', count: 3, amount: 120, units: 12 });
    // The list behind it: each delivery with its own units, newest first.
    expect(hubEarnedPage(books, hub, 'this', 'receiving', 0, 20, NOW).items.map((l) => [l.reference, l.units])).toEqual([
      ['ARR-3', 3],
      ['ARR-2', 5],
      ['ARR-1', 4],
    ]);
    // Sorting has no units, and a week with no receiving counts none.
    expect(hubEarnings(books, HUB.mdpId, hub, NOW).weeks[0].kinds[0]).toEqual({ kind: 'sort', count: 0, amount: 0 });
    expect(hubEarnings(books, HUB.mdpId, hub, NOW).weeks[1].kinds[2]).toEqual({ kind: 'receiving', count: 0, amount: 0, units: 0 });
    // One delivery whose units are not known: no total that leaves it out — the deliveries are still counted.
    delete counted['ARR-2'];
    expect(hubEarnings(books, HUB.mdpId, hub, NOW).weeks[0].kinds[2]).toEqual({ kind: 'receiving', count: 3, amount: 120 });
  });

  it('what is still owed is the books’ payable after each payout; the last payment carries its state, date and reference', () => {
    const { books, gate } = aWorld();
    const entities = { get: () => ({ entityId: KE, currency: 'KES', jurisdiction: 'KE' }) };
    const rail = { submit: () => ({ taken: true as const, providerRef: 'RCPT-1' }) };
    const payouts = new PayoutService(books, entities as never, rail, null);
    const hub = { mdpId: HUB.mdpId, entityId: KE, currency: 'KES' };
    const owedOnBooks = () => -books.balance(KE, ACCOUNT_CODES.PAYABLE_PROVIDER, 'KES', HUB.mdpId);
    // Cash held by the company, so a run may pay out.
    books.post({ entityId: KE, kind: 'top-up', ref: 'funding', lines: [{ code: ACCOUNT_CODES.CASH_CUSTODY, amount: 1000 }, { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: 'did:glos:shop', amount: -1000 }] });
    at('2026-12-14T08:00:00Z', () => gate.sortLabour(HUB.mdpId, 50, 'PCL-1', KE, undefined, 'KE'));
    at('2026-12-14T09:00:00Z', () => gate.receivingLabour(HUB.mdpId, 45.5, 'ARR-1', KE, undefined, 'KE'));
    // Another payee's payout never shows as the hub's.
    at('2026-12-14T09:30:00Z', () => gate.sortLabour('mdp_other', 70, 'PCL-9', KE, undefined, 'KE'));

    // Nothing paid out yet: all of it owed, no last payment — and when the run is raised, as given.
    expect(hubPayStanding(payouts, hub, '06:00')).toEqual({ stillOwed: 95.5, onItsWay: 0, runsAt: '06:00' });

    // The morning run raises it: M-Pesa pays whole shillings, so 95 is on its way and all 95.5 still owed until it lands.
    const run = payouts.runFor(KE, Date.parse('2026-12-15T03:00:00Z'));
    const raised = run.raised.find((p) => p.payeeDid === HUB.mdpId)!;
    expect(raised.amount).toBe(95);
    expect(hubPayStanding(payouts, hub)).toEqual({ stillOwed: 95.5, onItsWay: 95, lastPayout: { amount: 95, status: 'requested', at: '2026-12-15T03:00:00.000Z' } });
    payouts.submit(raised.payoutId, Date.parse('2026-12-15T07:00:00Z'), { name: 'Money staff' });
    expect(hubPayStanding(payouts, hub)?.lastPayout).toEqual({ amount: 95, status: 'submitted', at: '2026-12-15T07:00:00.000Z', reference: 'RCPT-1' });
    // It landed: the books move, and what is owed is what the books hold — the half shilling left for the next run.
    payouts.settle(raised.payoutId, undefined, Date.parse('2026-12-15T07:05:00Z'));
    const paid = hubPayStanding(payouts, hub)!;
    expect(paid).toEqual({ stillOwed: 0.5, onItsWay: 0, lastPayout: { amount: 95, status: 'settled', at: '2026-12-15T07:05:00.000Z', reference: 'RCPT-1' } });
    expect(paid.stillOwed).toBe(owedOnBooks());

    // More work, then a payout that did not go: still owed, all of it, and said as failed.
    at('2026-12-15T10:00:00Z', () => gate.sortLabour(HUB.mdpId, 30, 'PCL-2', KE, undefined, 'KE'));
    const next = payouts.runFor(KE, Date.parse('2026-12-16T03:00:00Z')).raised.find((p) => p.payeeDid === HUB.mdpId)!;
    payouts.submit(next.payoutId, Date.parse('2026-12-16T06:00:00Z'), { name: 'Money staff' });
    payouts.fail(next.payoutId, 'number not registered', Date.parse('2026-12-16T07:00:00Z'));
    const failed = hubPayStanding(payouts, hub)!;
    expect(failed).toEqual({ stillOwed: 30.5, onItsWay: 0, lastPayout: { amount: 30, status: 'failed', at: '2026-12-16T07:00:00.000Z', reference: 'RCPT-1' } });
    expect(failed.stillOwed).toBe(owedOnBooks());

    // 2026-12-16 — one stopped by staff before it was sent is cancelled: no payment, so never the hub's last one; still owed.
    const again = payouts.runFor(KE, Date.parse('2026-12-17T03:00:00Z')).raised.find((p) => p.payeeDid === HUB.mdpId)!;
    expect(payouts.fail(again.payoutId, 'raised in error', Date.parse('2026-12-17T04:00:00Z')).status).toBe('cancelled');
    expect(hubPayStanding(payouts, hub)).toEqual(failed);
    // 2026-12-22 — every payment to it, behind the last one: newest first, the cancelled one not among them, each as it stands.
    expect(payeePayoutsPage(payouts, { payeeDid: HUB.mdpId, entityId: KE }, 0, 20)).toEqual({
      total: 2,
      items: [
        { payoutId: next.payoutId, amount: 30, currency: 'KES', status: 'failed', at: '2026-12-16T07:00:00.000Z', day: next.day, reference: 'RCPT-1' },
        { payoutId: raised.payoutId, amount: 95, currency: 'KES', status: 'settled', at: '2026-12-15T07:05:00.000Z', day: raised.day, reference: 'RCPT-1' },
      ],
    });
  });

  it('a run that passed the hub by says why while it is owed; a number set since is said as ready; a run that paid it clears it', () => {
    const { books, gate } = aWorld();
    const entities = { get: () => ({ entityId: KE, currency: 'KES', jurisdiction: 'KE' }) };
    const payouts = new PayoutService(books, entities as never, { submit: () => ({ taken: true as const }) }, null);
    // The hub's payout number, as its Settings keeps it: none at first.
    let number: { numberId: string; masked: string } | undefined;
    payouts.registerDestinations({ of: () => number ?? { reason: 'no payout number yet', code: 'no_number' }, full: () => undefined });
    const hub = { mdpId: HUB.mdpId, entityId: KE, currency: 'KES' };
    books.post({ entityId: KE, kind: 'top-up', ref: 'funding', lines: [{ code: ACCOUNT_CODES.CASH_CUSTODY, amount: 1000 }, { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: 'did:glos:shop', amount: -1000 }] });
    at('2026-12-14T08:00:00Z', () => gate.sortLabour(HUB.mdpId, 50, 'PCL-1', KE, undefined, 'KE'));

    // No run yet: nothing to say.
    expect(hubPayStanding(payouts, hub, '06:00', NOW)?.passedBy).toBeUndefined();
    // The morning run passes it by: no payout number yet — said with the run's time, and nothing ready.
    payouts.runFor(KE, Date.parse('2026-12-15T03:00:00Z'));
    expect(hubPayStanding(payouts, hub, '06:00', NOW)).toEqual({ stillOwed: 50, onItsWay: 0, passedBy: { reason: 'no_number', at: '2026-12-15T03:00:00.000Z' }, runsAt: '06:00' });
    // The hub sets its number: the same reason, now said as ready — the next run pays it.
    number = { numberId: 'pn_1', masked: '254712***678' };
    expect(hubPayStanding(payouts, hub, '06:00', NOW)?.passedBy).toEqual({ reason: 'no_number', at: '2026-12-15T03:00:00.000Z', numberReady: true });
    // The next run raises it: passed by no more.
    payouts.runFor(KE, Date.parse('2026-12-16T03:00:00Z'));
    const paid = hubPayStanding(payouts, hub, '06:00', NOW)!;
    expect(paid.passedBy).toBeUndefined();
    expect(paid.onItsWay).toBe(50);
  });

  it('nothing is said while nothing is owed, whatever the last run said', () => {
    const outcome = { entityId: KE, payeeDid: HUB.mdpId, at: '2026-12-15T03:00:00.000Z', day: '2026-12-15', outcome: 'passed' as const, reason: 'below_minimum' as const };
    const hub = { mdpId: HUB.mdpId, entityId: KE, currency: 'KES' };
    expect(hubPayStanding({ owedTo: () => 0, list: () => [], lastRunFor: () => outcome }, hub)?.passedBy).toBeUndefined();
    expect(hubPayStanding({ owedTo: () => 0.5, list: () => [], lastRunFor: () => outcome }, hub)?.passedBy).toEqual({ reason: 'below_minimum', at: '2026-12-15T03:00:00.000Z' });
  });
});

describe('the door: its owner’s alone', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }));
  afterEach(() => jest.useRealTimers());

  const hands: Record<string, 'owner' | 'supervisor' | 'clerk'> = { owner: 'owner', 'shopstaff:ssm_boss': 'supervisor', 'shopstaff:ssm_let': 'supervisor', 'shopstaff:ssm_clerk': 'clerk' };
  const hubHandOf = (a: IntrospectionResult) => (a.did === HUB.did ? hands[a.revocationKey ?? 'owner'] : a.role === 'mdp' && a.did ? 'owner' : undefined);
  // 2026-12-15 — who reads it, as ShopStaffService.readsEarnings says (E9): the owner, and the supervisor the owner let in.
  const people = { hubHandOf, readsEarnings: (a: IntrospectionResult) => hubHandOf(a) === 'owner' || a.revocationKey === 'shopstaff:ssm_let' };
  const mdps = {
    require: (id: string) => {
      if (id !== HUB.mdpId) throw new GlosError('NOT_FOUND', 'no hub');
      return HUB;
    },
    entityIdOrNone: () => KE,
    currencyOf: () => 'KES',
  };
  const refusal = (fn: () => unknown): string | undefined => {
    try {
      fn();
    } catch (e) {
      return (e as GlosError).code;
    }
    return undefined;
  };

  it('the owner reads the weeks and the list behind a line, and a supervisor the owner let in (E9); another supervisor, a clerk, staff and another hub are refused', () => {
    const { books, gate } = aWorld();
    at('2026-12-14T08:00:00Z', () => gate.sortLabour(HUB.mdpId, 50, 'PCL-3', KE, undefined, 'KE'));
    at('2026-12-14T09:00:00Z', () => gate.sortLabour(HUB.mdpId, 40, 'PCL-4', KE, undefined, 'KE'));
    jest.setSystemTime(NOW);
    at('2026-12-14T10:00:00Z', () => gate.receivingLabour(HUB.mdpId, 60, 'ARR-7', KE, undefined, 'KE'));
    jest.setSystemTime(NOW);
    const payouts = new PayoutService(books, { get: () => ({ currency: 'KES', jurisdiction: 'KE' }) } as never, { submit: () => ({ taken: true as const }) }, null);
    const arrivals = { paidUnits: (mdpId: string, arrivalId: string) => (mdpId === HUB.mdpId && arrivalId === 'ARR-7' ? 6 : undefined) };
    const controller = new HubSpaceController(mdps as never, {} as never, {} as never, people as never, books, payouts, arrivals as never);
    const owner: IntrospectionResult = { active: true, role: 'mdp', did: HUB.did };
    const view = controller.earnings(HUB.mdpId, owner);
    expect(view.weeks[0].kinds[0]).toEqual({ kind: 'sort', count: 2, amount: 90 });
    // Receiving in units from the hub's own arrivals; what is still owed from the books, and when the morning run is raised.
    expect(view.weeks[0].kinds[2]).toEqual({ kind: 'receiving', count: 1, amount: 60, units: 6 });
    expect(view.pay).toEqual({ stillOwed: 150, onItsWay: 0, runsAt: '06:00' });
    const page = controller.earningsLines(HUB.mdpId, owner, 'sort', 'this', '1', '1');
    expect(page).toEqual({ week: 'this', kind: 'sort', currency: 'KES', total: 2, items: [{ at: '2026-12-14T08:00:00.000Z', kind: 'sort', reference: 'PCL-3', amount: 50 }] });
    expect(refusal(() => controller.earningsLines(HUB.mdpId, owner, 'lunch'))).toBe('VALIDATION_FAILED');

    const supervisor: IntrospectionResult = { ...owner, revocationKey: 'shopstaff:ssm_boss' };
    const clerk: IntrospectionResult = { ...owner, revocationKey: 'shopstaff:ssm_clerk' };
    const staff: IntrospectionResult = { active: true, role: 'operator', did: 'did:glos:ops1' };
    const otherHub: IntrospectionResult = { active: true, role: 'mdp', did: 'did:glos:hub-elsewhere' };
    // 2026-12-22 — every payment to it: none raised yet.
    expect(controller.payoutsList(HUB.mdpId, owner)).toEqual({ items: [], total: 0 });
    for (const who of [supervisor, clerk, staff, otherHub]) {
      expect(refusal(() => controller.earnings(HUB.mdpId, who))).toBe('FORBIDDEN');
      expect(refusal(() => controller.earningsLines(HUB.mdpId, who, 'sort'))).toBe('FORBIDDEN');
      expect(refusal(() => controller.payoutsList(HUB.mdpId, who))).toBe('FORBIDDEN');
    }
    // 2026-12-15 — the supervisor its owner let see it reads what the owner reads (E9).
    const letIn: IntrospectionResult = { ...owner, revocationKey: 'shopstaff:ssm_let' };
    expect(controller.earnings(HUB.mdpId, letIn)).toEqual(view);
    expect(controller.earningsLines(HUB.mdpId, letIn, 'sort', 'this', '1', '1')).toEqual(page);
    expect(controller.payoutsList(HUB.mdpId, letIn)).toEqual({ items: [], total: 0 });
    // The rule itself: the owner's alone, as its fee is.
    expect([hubMay('owner', 'readEarnings'), hubMay('supervisor', 'readEarnings'), hubMay('clerk', 'readEarnings')]).toEqual([true, false, false]);
  });
});
