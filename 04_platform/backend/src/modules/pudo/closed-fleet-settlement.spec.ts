import { Test } from '@nestjs/testing';
import { ClosedFleetSettlementService } from './closed-fleet-settlement.service';
import { PayeeStandingRegistrar } from './payee-standing';
import type { FleetManagerService } from './fleet-manager.service';
import type { FleetManager, FleetStaffStep } from './fleet.types';
import type { NotificationService } from './notification.service';
import type { AgentService } from './agent.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import type { PayoutDestination } from '../../foundation/payouts/payout-ways';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { EntityService } from '../../foundation/entity/entity.service';
import { DidService } from '../../foundation/did/did.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import type { PresenceService } from '../../foundation/presence/presence.service';
import { MailService } from '../../foundation/mail/mail.service';
import { OutboxMailSender } from '../../foundation/mail/outbox-mail.sender';

/**
 * 2026-12-09 — A CLOSED FLEET'S FINAL SETTLEMENT, BY HAND (the coordinator's w4 gaps 1 and 2): four eyes on a closed account's last
 * payment. One member of staff who keeps the money proposes it with why; a DIFFERENT one approves it; it is paid through the payout
 * rail and its own checks; recorded once in the books and once in the fleet's staff history; the fleet told, never by a staff name.
 * On the real payout service, books, payee gate and mail; the fleet records, the bell and the country setting stood in for.
 */
describe('a closed fleet’s final settlement, by hand', () => {
  const now = Date.parse('2026-12-09T10:00:00Z');
  const wanjiru = { name: 'Wanjiru Kamau', key: 'acct-wanjiru' };
  const otieno = { name: 'Otieno Achieng', key: 'acct-otieno' };
  const zm = { name: 'Mwila Banda', key: 'acct-mwila' };

  let payouts: PayoutService;
  let books: BooksService;
  let entities: EntityService;
  let service: ClosedFleetSettlementService;
  let fleets: Map<string, FleetManager>;
  let steps: Array<{ did: string; step: Partial<FleetStaffStep> }>;
  let told: Array<{ did: string; payload: unknown }>;
  let destinations: Map<string, PayoutDestination>;
  let paysOut: Set<string>;
  let outbox: OutboxMailSender;

  beforeEach(async () => {
    process.env.GLOS_PERSIST = 'off';
    const moduleRef = await Test.createTestingModule({
      providers: [
        PayoutService,
        BooksService,
        EntityService,
        DidService,
        LedgerService,
        EventBus,
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        SandboxPayoutRail,
        { provide: PAYOUT_RAIL, useExisting: SandboxPayoutRail },
      ],
    }).compile();
    entities = moduleRef.get(EntityService);
    entities.seed();
    books = moduleRef.get(BooksService);
    books.reset();
    payouts = moduleRef.get(PayoutService);

    fleets = new Map();
    steps = [];
    told = [];
    destinations = new Map();
    paysOut = new Set(['KE', 'ZM']);
    const managers = {
      list: () => [...fleets.values()],
      get: (did: string) => {
        const m = fleets.get(did);
        if (!m) throw new Error(`no fleet ${did}`);
        return m;
      },
      entityIdOrNone: (m: FleetManager) => entities.forJurisdiction(m.jurisdiction ?? 'KE')?.entityId,
      noteSettlementStep: (did: string, step: Partial<FleetStaffStep>) => steps.push({ did, step }),
    } as unknown as FleetManagerService;
    const presence = { can: (country: string) => paysOut.has((country ?? '').toUpperCase()) } as unknown as PresenceService;
    const notifications = {
      notify: async (did: string, payload: unknown) => {
        told.push({ did, payload });
        return {};
      },
    } as unknown as NotificationService;
    outbox = new OutboxMailSender();
    new PayeeStandingRegistrar(payouts, { list: () => [] } as unknown as AgentService, presence, entities, managers).onModuleInit();
    payouts.registerDestinations({ of: (did) => destinations.get(did), full: () => '254712345678' });
    service = new ClosedFleetSettlementService(managers, entities, payouts, presence, moduleRef.get(EventBus), notifications, new MailService(outbox));
  });

  const ke = () => entities.requireForJurisdiction('KE').entityId;

  function fleet(over: Partial<FleetManager> = {}): FleetManager {
    const did = `did:glos:fleet-${Math.random().toString(36).slice(2, 8)}`;
    const m = { did, companyName: 'Kilima Logistics', jurisdiction: 'KE', status: 'SUSPENDED', closedAt: '2026-12-01T08:00:00.000Z', contactEmail: 'ops@kilima.example', ...over } as FleetManager;
    fleets.set(did, m);
    return m;
  }

  /** Work the fleet did and was not paid for, and the cash to pay it. */
  function owe(did: string, amount: number) {
    books.post({ entityId: ke(), kind: 'driver-payout', ref: did, lines: [{ code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount }, { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: did, amount: -amount }] });
    books.post({ entityId: ke(), kind: 'top-up', ref: 'funding', lines: [{ code: ACCOUNT_CODES.CASH_CUSTODY, amount }, { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: 'did:glos:shop', amount: -amount }] });
  }

  const payTo = (did: string) => destinations.set(did, { numberId: `num-${did}`, masked: '254712***678' });
  const settleTo = (did: string) => payouts.list({ payeeDid: did });

  it('lists the closed fleets still owed, in their own currency, kept to the reader’s countries', () => {
    const closed = fleet({ companyName: 'Kilima Logistics' });
    owe(closed.did, 12500);
    owe(fleet({ companyName: 'Still Trading', status: 'ACTIVE' }).did, 900); // the morning run pays it
    fleet({ companyName: 'Owed Nothing' });
    const all = service.held(undefined, null).items;
    expect(all).toEqual([{ fleetDid: closed.did, company: 'Kilima Logistics', country: 'KE', amount: 12500, currency: 'KES', closedSince: '2026-12-01T08:00:00.000Z' }]);
    expect(service.held(undefined, ['KE']).items).toHaveLength(1);
    // Another country's staff see none of it — by their countries, and by the country they ask for.
    expect(service.held(zm, ['ZM']).items).toEqual([]);
    expect(service.held(undefined, null, 'zm').items).toEqual([]);
  });

  it('is proposed by one, approved by another, paid once through the rail, booked once and kept in the fleet’s history', async () => {
    const m = fleet();
    owe(m.did, 12500);
    payTo(m.did);
    const proposed = service.propose(m.did, 'Account closed on 1 December; last week’s trips', wanjiru, now);
    expect(proposed).toMatchObject({ status: 'proposed', amount: 12500, currency: 'KES', proposedBy: 'Wanjiru Kamau', mine: true });
    expect(settleTo(m.did)).toEqual([]); // proposing moves nothing

    const approved = service.approve(m.did, proposed.settlementId, otieno, now + 60_000);
    expect(approved).toMatchObject({ status: 'approved', approvedBy: 'Otieno Achieng', mine: false });
    const [payout] = settleTo(m.did);
    expect(payout).toMatchObject({ status: 'submitted', amount: 12500, finalSettlementId: proposed.settlementId, requestedBy: wanjiru, approvedBy: otieno, destination: { masked: '254712***678' } });

    // A second approval does nothing: the same payout is the answer.
    expect(service.approve(m.did, proposed.settlementId, otieno, now + 120_000).payoutId).toBe(payout.payoutId);
    expect(settleTo(m.did)).toHaveLength(1);

    // The books move once, on the rail's answer.
    payouts.settleByHand(payout.payoutId, undefined, now + 180_000);
    expect(books.journal({ entityId: ke(), ref: payout.payoutId })).toHaveLength(1);
    expect(payouts.owedTo(ke(), m.did, 'KES')).toBe(0);
    expect(service.held(undefined, null).items).toEqual([]);

    expect(steps).toEqual([{ did: m.did, step: { act: 'finalSettlement', by: 'Otieno Achieng', proposedBy: 'Wanjiru Kamau', reason: 'Account closed on 1 December; last week’s trips', amount: 12500, currency: 'KES', payoutId: payout.payoutId } }]);
  });

  it('tells the fleet in its bell and by email, never by a staff name', async () => {
    const m = fleet();
    owe(m.did, 12500);
    payTo(m.did);
    const { settlementId } = service.propose(m.did, 'Closed; last trips', wanjiru, now);
    service.approve(m.did, settlementId, otieno, now);
    await new Promise((r) => setImmediate(r));
    expect(told).toHaveLength(1);
    expect(told[0].did).toBe(m.did);
    const [mail] = outbox.recent('ops@kilima.example');
    expect(mail.subject).toContain('Kilima Logistics');
    const words = JSON.stringify([told, mail]);
    for (const name of ['Wanjiru', 'Kamau', 'Otieno', 'Achieng']) expect(words).not.toContain(name);
    expect(words).toContain('254712***678');
    expect(words).not.toContain('254712345678'); // the number masked
  });

  it('never lets the one who proposed it approve it — by account, whatever name is typed', () => {
    const m = fleet();
    owe(m.did, 12500);
    payTo(m.did);
    const { settlementId } = service.propose(m.did, 'Closed', wanjiru, now);
    expect(() => service.approve(m.did, settlementId, { name: 'Somebody Else', key: wanjiru.key }, now)).toThrow(/second member of staff/);
    expect(() => service.approve(m.did, settlementId, { name: 'Wanjiru Kamau' }, now)).toThrow(/second member of staff/);
    expect(settleTo(m.did)).toEqual([]);
    expect(steps).toEqual([]);
  });

  it('refuses the proposer approving even where no destination is on record — the rule of two is asked first', () => {
    const m = fleet();
    owe(m.did, 12500);
    payTo(m.did);
    const { settlementId } = service.propose(m.did, 'Closed', wanjiru, now);
    destinations.delete(m.did);
    expect(() => service.approve(m.did, settlementId, wanjiru, now)).toThrow(/second member of staff/);
  });

  it('settles only a fleet whose account closed: an active one is paid by the morning run', () => {
    const m = fleet({ status: 'ACTIVE' });
    owe(m.did, 12500);
    payTo(m.did);
    expect(() => service.propose(m.did, 'Pay them now', wanjiru, now)).toThrow(/has not closed its account/);
    // …and the payout's own gate says the same, asked directly.
    expect(() => payouts.payFinal({ entityId: ke(), payeeDid: m.did, amount: 12500, settlementId: 'fset_x', proposedBy: wanjiru, approvedBy: otieno }, now)).toThrow(/only for a fleet whose account closed/);
    expect(settleTo(m.did)).toEqual([]);
  });

  it('keeps the money held where no payout destination is on record, and writes nothing', () => {
    const m = fleet();
    owe(m.did, 12500);
    expect(() => service.propose(m.did, 'Closed', wanjiru, now)).toThrow(/No payout destination is on record for Kilima Logistics/);
    expect(service.held(undefined, null).items[0].settlement).toBeUndefined();
    // A destination taken away after it was proposed: refused at approval, nothing paid.
    payTo(m.did);
    const { settlementId } = service.propose(m.did, 'Closed', wanjiru, now);
    destinations.delete(m.did);
    expect(() => service.approve(m.did, settlementId, otieno, now)).toThrow(/No payout destination/);
    expect(settleTo(m.did)).toEqual([]);
    expect(steps).toEqual([]);
  });

  it('asks why, one at a time, nothing owed refused, and a declined one is never paid', () => {
    const m = fleet();
    owe(m.did, 12500);
    payTo(m.did);
    expect(() => service.propose(m.did, '  ', wanjiru, now)).toThrow(/Say why/);
    const { settlementId } = service.propose(m.did, 'Closed', wanjiru, now);
    expect(() => service.propose(m.did, 'Again', otieno, now)).toThrow(/already waiting/);
    expect(() => service.decline(m.did, settlementId, '', otieno, now)).toThrow(/Say why/);
    expect(service.decline(m.did, settlementId, 'Wrong week', otieno, now).status).toBe('declined');
    expect(service.decline(m.did, settlementId, 'Wrong week', otieno, now).status).toBe('declined'); // a second does nothing
    expect(() => service.approve(m.did, settlementId, otieno, now)).toThrow(/was declined/);
    expect(settleTo(m.did)).toEqual([]);
    expect(steps.map((s) => s.step.act)).toEqual(['finalSettlementDeclined']);
    expect(() => service.approve(m.did, 'fset_nobody', otieno, now)).toThrow(/no such final settlement/);
    expect(() => service.propose(fleet({ companyName: 'Empty Ltd' }).did, 'Closed', wanjiru, now)).toThrow(/Nothing is owed to Empty Ltd/);
  });

  it('keeps it held where the fleet’s country does not pay out', () => {
    const m = fleet();
    owe(m.did, 12500);
    payTo(m.did);
    const { settlementId } = service.propose(m.did, 'Closed', wanjiru, now);
    paysOut.delete('KE');
    expect(() => service.approve(m.did, settlementId, otieno, now)).toThrow(/We do not pay out in Kenya yet/);
    expect(() => service.propose(fleet().did, 'Closed', wanjiru, now)).toThrow(/Nothing is owed|We do not pay out/);
    expect(settleTo(m.did)).toEqual([]);
  });

  it('pays through the payout’s own checks: the rule of two, and never twice while one is on its way', () => {
    const m = fleet();
    owe(m.did, 12500);
    payTo(m.did);
    const ask = (approvedBy: { name: string; key?: string }) =>
      payouts.payFinal({ entityId: ke(), payeeDid: m.did, amount: 5000, settlementId: 'fset_direct', proposedBy: wanjiru, approvedBy }, now);
    expect(() => ask({ name: 'Another Name', key: wanjiru.key })).toThrow(/second member of staff/);
    expect(settleTo(m.did)).toEqual([]);
    ask(otieno);
    expect(() => ask(otieno)).toThrow(/already on its way/);
    expect(settleTo(m.did)).toHaveLength(1);
    expect(() => payouts.payFinal({ entityId: ke(), payeeDid: m.did, amount: 99999, settlementId: 'fset_more', proposedBy: wanjiru, approvedBy: otieno }, now)).toThrow(/already on its way|Less is owed/);
  });

  it('never lets the morning run pay a closed fleet', () => {
    const m = fleet();
    owe(m.did, 12500);
    payTo(m.did);
    const run = payouts.runFor(ke(), now);
    expect(settleTo(m.did)).toEqual([]);
    expect(run.skipped.find((s) => s.payeeDid === m.did)?.reason).toMatch(/closed its account/);
  });
});
