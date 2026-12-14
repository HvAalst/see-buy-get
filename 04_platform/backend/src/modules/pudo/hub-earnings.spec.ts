import 'reflect-metadata';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { GlosError } from '../../foundation/http/glos-error';
import { hubEarnings, weekStartOf } from './hub-earnings';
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
  });
});

describe('the door: its owner’s alone', () => {
  beforeEach(() => jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }));
  afterEach(() => jest.useRealTimers());

  const hands: Record<string, 'owner' | 'supervisor' | 'clerk'> = { owner: 'owner', 'shopstaff:ssm_boss': 'supervisor', 'shopstaff:ssm_clerk': 'clerk' };
  const people = { hubHandOf: (a: IntrospectionResult) => (a.did === HUB.did ? hands[a.revocationKey ?? 'owner'] : a.did ? 'owner' : undefined) };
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

  it('the owner reads the weeks and the list behind a line; a supervisor, a clerk, staff and another hub are refused', () => {
    const { books, gate } = aWorld();
    at('2026-12-14T08:00:00Z', () => gate.sortLabour(HUB.mdpId, 50, 'PCL-3', KE, undefined, 'KE'));
    at('2026-12-14T09:00:00Z', () => gate.sortLabour(HUB.mdpId, 40, 'PCL-4', KE, undefined, 'KE'));
    jest.setSystemTime(NOW);
    const controller = new HubSpaceController(mdps as never, {} as never, {} as never, people as never, books);
    const owner: IntrospectionResult = { active: true, role: 'mdp', did: HUB.did };
    expect(controller.earnings(HUB.mdpId, owner).weeks[0].kinds[0]).toEqual({ kind: 'sort', count: 2, amount: 90 });
    const page = controller.earningsLines(HUB.mdpId, owner, 'sort', 'this', '1', '1');
    expect(page).toEqual({ week: 'this', kind: 'sort', currency: 'KES', total: 2, items: [{ at: '2026-12-14T08:00:00.000Z', kind: 'sort', reference: 'PCL-3', amount: 50 }] });
    expect(refusal(() => controller.earningsLines(HUB.mdpId, owner, 'lunch'))).toBe('VALIDATION_FAILED');

    const supervisor: IntrospectionResult = { ...owner, revocationKey: 'shopstaff:ssm_boss' };
    const clerk: IntrospectionResult = { ...owner, revocationKey: 'shopstaff:ssm_clerk' };
    const staff: IntrospectionResult = { active: true, role: 'operator', did: 'did:glos:ops1' };
    const otherHub: IntrospectionResult = { active: true, role: 'mdp', did: 'did:glos:hub-elsewhere' };
    for (const who of [supervisor, clerk, staff, otherHub]) {
      expect(refusal(() => controller.earnings(HUB.mdpId, who))).toBe('FORBIDDEN');
      expect(refusal(() => controller.earningsLines(HUB.mdpId, who, 'sort'))).toBe('FORBIDDEN');
    }
    // The rule itself: the owner's alone, as its fee is.
    expect([hubMay('owner', 'readEarnings'), hubMay('supervisor', 'readEarnings'), hubMay('clerk', 'readEarnings')]).toEqual([true, false, false]);
  });
});
