import { Test } from '@nestjs/testing';
import { AgentService } from './agent.service';
import { MdpService } from './mdp.service';
import { BagClosureService } from './bag-closure.service';
import { RoutingService } from './routing.service';
import { CorridorService } from './corridor.service';
import { ShelfService } from './shelf.service';
import { VendorService } from './vendor.service';
import { ParcelService } from './parcel.service';
import { ToteService } from './tote.service';
import { VehicleService } from './vehicle.service';
import { DriverService } from './driver.service';
import { FleetService } from './fleet.service';
import { DispatchService } from './dispatch.service';
import { RouteConstraintService } from './route-constraint.service';
import { WalletGateService } from './wallet-gate.service';
import { CargoService } from './cargo.service';
import { MediaService } from './media.service';
import { MarketPulseStore } from './market-pulse.store';
import { MarketPulseService } from './market-pulse.service';
import { RatingService } from './rating.service';
import { MonitorService } from './monitor.service';
import { GraduationService } from './graduation.service';
import { VendorCallbackService } from './vendor-callback.service';
import { ConsignmentService } from './consignment.service';
import { BagPlanService } from './bag-plan.service';
import { ForthcomingService } from './forthcoming.service';
import { DockService } from './dock.service';
import { FleetManagerService } from './fleet-manager.service';
import { FundingPayerRegistrar } from './funding-payers';
import { NotificationService } from './notification.service';
import { OutboxPushSender } from './push-sender';
import { PUSH_SENDER } from './notification.types';
import { GazetteerGeocoder, GEOCODER } from './geocoder';
import { HeuristicRouter, ROUTER } from './router';
import { ShopTakeOutService } from './shop-take-out.service';
import { LiveService, type LiveTopic } from './live.service';
import { DigitalTwinService } from '../m7/digital-twin.service';
import { TrackingService } from '../m4/tracking.service';
import { TrackingContextService } from '../m4/tracking-context.service';
import { NormalizationService } from '../m4/normalization.service';
import { ConnectorRegistry, MobileSdkConnector, RestCarrierConnector } from '../m4/connectors/connectors';
import { WalletService } from '../m1/wallet/wallet.service';
import { DidService } from '../../foundation/did/did.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { FxService } from '../../foundation/money/fx.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { InMemoryLedgerAdapter } from '../../foundation/ledger/in-memory-ledger.adapter';
import { LEDGER_ADAPTER } from '../../foundation/ledger/ledger.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { FundingService } from '../../foundation/funding/funding.service';
import { SandboxFundingRail } from '../../foundation/funding/sandbox-funding-rail.adapter';
import { FUNDING_RAIL } from '../../foundation/funding/funding.types';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import { failNextCommitForTests } from '../../foundation/store/persistent-map';

/**
 * 2026-12-15 (E2) — A SHOP TAKES OUT WHAT IT EARNED.
 *
 * The country's setting: off until two administrators switch it on, off again by one at once, and never on where the country
 * has no way to pay a shop's own number. The shop's ask: what stands above zero, never the credit, once a day, to its own
 * confirmed number — the amount out of its balance at once, paid by the same run and staff check as every payout, and back in
 * its balance, said on its bell, when staff refuse it, the payment fails or it bounces.
 */
describe('a shop takes out what it earned', () => {
  let agents: AgentService;
  let gate: WalletGateService;
  let books: BooksService;
  let entities: EntityService;
  let funding: FundingService;
  let rail: SandboxFundingRail;
  let notifications: NotificationService;
  let payouts: PayoutService;
  let takeOuts: ShopTakeOutService;
  let live: LiveService;
  /** Payees with a confirmed number; a payee in `fresh` changed theirs less than a day ago. */
  let numbers: Set<string>;
  let fresh: Set<string>;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        MediaService, CargoService, DigitalTwinService, TrackingService, TrackingContextService, NormalizationService,
        ConnectorRegistry, RestCarrierConnector, MobileSdkConnector,
        WalletService, DidService, IdentityVault, OperationalStore, FieldEncryption, LedgerService, EventBus,
        EntityService, PresenceService, BooksService, FxService,
        FundingService, FundingPayerRegistrar, NotificationService, OutboxPushSender, { provide: PUSH_SENDER, useExisting: OutboxPushSender }, SandboxFundingRail, { provide: FUNDING_RAIL, useExisting: SandboxFundingRail },
        PayoutService, SandboxPayoutRail, { provide: PAYOUT_RAIL, useExisting: SandboxPayoutRail },
        ShopTakeOutService, LiveService,
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
        HeuristicRouter, { provide: ROUTER, useExisting: HeuristicRouter },
      ],
    }).compile();
    entities = moduleRef.get(EntityService);
    entities.seed();
    moduleRef.get(FxService).seed();
    books = moduleRef.get(BooksService);
    books.reset();
    agents = moduleRef.get(AgentService);
    gate = moduleRef.get(WalletGateService);
    funding = moduleRef.get(FundingService);
    rail = moduleRef.get(SandboxFundingRail);
    notifications = moduleRef.get(NotificationService);
    payouts = moduleRef.get(PayoutService);
    takeOuts = moduleRef.get(ShopTakeOutService);
    live = moduleRef.get(LiveService);
    moduleRef.get(FundingPayerRegistrar).onModuleInit();
    takeOuts.onModuleInit();
    numbers = new Set();
    fresh = new Set();
    // Who keeps payees' numbers (PayoutNumberService at boot): a confirmed number, or one changed less than a day ago.
    payouts.registerDestinations({
      of: (payeeId) =>
        fresh.has(payeeId)
          ? { reason: 'changed less than a day ago', code: 'number_new', until: '2026-12-16T07:00:00.000Z' }
          : numbers.has(payeeId)
            ? { numberId: `num-${payeeId}`, masked: '254712***678' }
            : undefined,
      full: () => undefined,
    });
  });

  let seq = 0;
  const ke = () => entities.requireForJurisdiction('KE').entityId;
  /** 10:00 in Nairobi on 15 December. */
  const NOW = Date.parse('2026-12-15T07:00:00Z');
  const LATER_TODAY = Date.parse('2026-12-15T18:00:00Z'); // 21:00 in Nairobi: the same day
  const TOMORROW = Date.parse('2026-12-15T21:30:00Z'); // 00:30 in Nairobi on the 16th: a new day there, not yet in UTC
  const amina = { name: 'Amina Otieno', key: 'staff:amina' };
  const brian = { name: 'Brian Kamau', key: 'staff:brian' };
  const run = { name: 'SeeBuyGet morning run' };
  const flush = () => new Promise((r) => setImmediate(r));

  function shop() {
    seq += 1;
    const a = agents.register({
      shopName: `Duka ${seq}`, zone: 'nairobi-west', location: { lat: -1.2, lng: 36.8 }, landmark: 'by the market',
      openingHours: { mon: { open: '08:00', close: '18:00' }, tue: { open: '08:00', close: '18:00' }, wed: { open: '08:00', close: '18:00' }, thu: { open: '08:00', close: '18:00' }, fri: { open: '08:00', close: '18:00' }, sat: null, sun: null },
      shelf: { rows: 3, cols: 3 }, fullName: `Owner ${seq}`, nationalId: `ID-${seq}`,
      mobile: `+25472${seq}`, deviceImei: `IMEI-T${seq}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-${seq}`, criminalRecordClear: true },
    });
    agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'licence.pdf', shopPhotoRefs: ['shop.jpg'] });
    agents.decideKyc(a.did, true, undefined, undefined, '2099-12-31');
    return agents.get(a.did);
  }

  async function topUp(did: string, amount: number) {
    const request = await funding.open({ payerKind: 'agent', payerDid: did, amount });
    const { headers, body } = rail.simulate({ providerRef: `MPX${(seq += 1)}`, reference: request.reference, amount, currency: 'KES', fee: 0 });
    await funding.confirm(await rail.verify(headers, body));
  }

  /** Switched on for Kenya, by two. */
  function switchedOn() {
    takeOuts.setSwitch(ke(), true, { ...amina, byStaff: true }, NOW);
    takeOuts.approve(ke(), { ...brian, byStaff: true }, NOW);
  }

  /** A Kenyan shop with 5,000 shillings, a confirmed number, the setting on. */
  async function ready(amount = 5000) {
    switchedOn();
    const a = shop();
    await topUp(a.did, amount);
    numbers.add(a.did);
    return a;
  }

  /** Raised by the morning run and approved by a member of staff: handed to the rail. */
  function raisedAndApproved(did: string) {
    const raised = payouts.runFor(ke(), NOW, run).raised.find((p) => p.payeeDid === did)!;
    expect(raised.owed).toBe(ACCOUNT_CODES.PAYABLE_AGENT);
    return payouts.submit(raised.payoutId, NOW, amina);
  }

  const rows = (did: string) => gate.entries({ did, type: 'TAKE_OUT' });

  describe("the country's setting", () => {
    it('is off until a second administrator approves the first one’s proposal', async () => {
      const a = shop();
      await topUp(a.did, 5000);
      numbers.add(a.did);
      const proposed = takeOuts.setSwitch(ke(), true, { ...amina, byStaff: true }, NOW);
      expect(proposed).toMatchObject({ on: false, waitingBy: 'Amina Otieno', waitingMine: true });
      expect(takeOuts.view(a.did, NOW).standing).toBe('off');
      expect(() => takeOuts.approve(ke(), { ...amina, byStaff: true }, NOW)).toThrow(/someone else|another|second|different/i);
      const approved = takeOuts.approve(ke(), { ...brian, byStaff: true }, NOW);
      expect(approved.on).toBe(true);
      expect(approved.history.map((h) => h.act)).toEqual(['approved', 'proposed']);
      expect(takeOuts.view(a.did, NOW)).toMatchObject({ standing: 'ready', available: 5000, whole: true, to: '254712***678' });
    });

    it('is switched off by one person, at once', () => {
      switchedOn();
      const off = takeOuts.setSwitch(ke(), false, { ...amina, byStaff: true }, NOW);
      expect(off.on).toBe(false);
      expect(off.history[0].act).toBe('off');
    });

    it('cannot be switched on where the country has no way to pay a shop’s own number', () => {
      expect(() => takeOuts.setSwitch('sbg-et', true, { ...amina, byStaff: true }, NOW)).toThrow();
      expect(takeOuts.settingView('sbg-et', { ...amina, byStaff: true }).canSwitchOn).toBe(false);
    });

    it('has a least and a most per take-out, M-Pesa’s own to start, changed by the same two people within them (G-4)', async () => {
      const a = await ready(200_000);
      expect(takeOuts.settingView(ke(), { ...amina, byStaff: true })).toMatchObject({ least: 10, most: 150_000, wayLeast: 10, wayMost: 150_000, currency: 'KES' });
      expect(takeOuts.view(a.did, NOW)).toMatchObject({ least: 10, most: 150_000 });
      expect(() => takeOuts.ask(a.did, 9, NOW)).toThrow(/at least 10/);
      expect(() => takeOuts.ask(a.did, 150_001, NOW)).toThrow(/at most 150,?000/);
      expect(agents.balance(a.did)).toBe(200_000);
      // Outside M-Pesa's own, the least above the most, or nothing changed: refused before anything is written.
      expect(() => takeOuts.proposeLimits(ke(), 5, 1000, { ...amina, byStaff: true }, NOW)).toThrow(/from 10/);
      expect(() => takeOuts.proposeLimits(ke(), 100, 200_000, { ...amina, byStaff: true }, NOW)).toThrow();
      expect(() => takeOuts.proposeLimits(ke(), 500, 100, { ...amina, byStaff: true }, NOW)).toThrow(/cannot be more/);
      expect(() => takeOuts.proposeLimits(ke(), 10, 150_000, { ...amina, byStaff: true }, NOW)).toThrow(/already/);
      const proposed = takeOuts.proposeLimits(ke(), 100, 50_000, { ...amina, byStaff: true }, NOW);
      expect(proposed).toMatchObject({ least: 10, most: 150_000, limitsWaitingLeast: 100, limitsWaitingMost: 50_000, limitsWaitingMine: true });
      expect(() => takeOuts.approveLimits(ke(), { ...amina, byStaff: true }, NOW)).toThrow(/second person/);
      const approved = takeOuts.approveLimits(ke(), { ...brian, byStaff: true }, NOW);
      expect(approved).toMatchObject({ least: 100, most: 50_000 });
      expect(approved.limitsWaitingLeast).toBeUndefined();
      expect(approved.history[0]).toMatchObject({ act: 'limits_approved', least: 100, most: 50_000 });
      expect(() => takeOuts.ask(a.did, 99, NOW)).toThrow(/at least 100/);
      expect(() => takeOuts.ask(a.did, 50_001, NOW)).toThrow(/at most 50,?000/);
      expect(takeOuts.ask(a.did, 50_000, NOW).latest?.amount).toBe(50_000);
      // Switched off and on again, the figures stay; a change declined by one person leaves them as they were.
      takeOuts.setSwitch(ke(), false, { ...amina, byStaff: true }, NOW);
      expect(takeOuts.limitsOf(ke())).toEqual({ least: 100, most: 50_000 });
      takeOuts.proposeLimits(ke(), 20, 1000, { ...brian, byStaff: true }, NOW);
      expect(takeOuts.declineLimits(ke(), { ...amina, byStaff: true }, NOW)).toMatchObject({ least: 100, most: 50_000 });
    });

    it('says a shop with less above zero than the least has nothing to take out yet (G-4)', async () => {
      const a = await ready(5);
      expect(takeOuts.view(a.did, NOW)).toMatchObject({ standing: 'below_least', available: 5, least: 10 });
      expect(() => takeOuts.ask(a.did, 5, NOW)).toThrow(/at least 10/);
      expect(agents.balance(a.did)).toBe(5);
    });

    it('shows a company’s own administrator “staff” where staff did it, never the name', () => {
      takeOuts.setSwitch(ke(), true, { ...amina, byStaff: true }, NOW);
      const read = takeOuts.settingView(ke(), { name: 'Wanjiru', key: 'acct:w', company: true } as never);
      expect(read.waitingBy).toBeUndefined();
      expect(read.waitingByStaff).toBe(true);
      expect(JSON.stringify(read)).not.toContain('Amina');
    });
  });

  describe('asking', () => {
    it('refuses before anything moves where the setting is off', async () => {
      const a = shop();
      await topUp(a.did, 5000);
      numbers.add(a.did);
      expect(() => takeOuts.ask(a.did, 1000, NOW)).toThrow();
      expect(agents.balance(a.did)).toBe(5000);
      expect(rows(a.did)).toHaveLength(0);
    });

    it('refuses a shop without a confirmed number, and one whose number changed less than a day ago', async () => {
      switchedOn();
      const a = shop();
      await topUp(a.did, 5000);
      expect(takeOuts.view(a.did, NOW).standing).toBe('no_number');
      expect(() => takeOuts.ask(a.did, 1000, NOW)).toThrow();
      fresh.add(a.did);
      expect(takeOuts.view(a.did, NOW)).toMatchObject({ standing: 'number_new', until: '2026-12-16T07:00:00.000Z' });
      expect(agents.balance(a.did)).toBe(5000);
    });

    it('takes the amount out of the balance at once, never more than stands above zero, and in whole shillings', async () => {
      const a = await ready();
      expect(() => takeOuts.ask(a.did, 5001, NOW)).toThrow();
      expect(() => takeOuts.ask(a.did, 100.5, NOW)).toThrow();
      expect(() => takeOuts.ask(a.did, 0, NOW)).toThrow();
      expect(agents.balance(a.did)).toBe(5000);
      const after = takeOuts.ask(a.did, 3000, NOW);
      expect(agents.balance(a.did)).toBe(2000);
      expect(after).toMatchObject({ standing: 'waiting', latest: { amount: 3000, state: 'asked' } });
      // In the books as owed to the shop, to be paid; in its register as taken out, with the entry that moved it.
      expect(books.outstanding(ke(), ACCOUNT_CODES.PAYABLE_AGENT, 'KES').find((o) => o.counterparty === a.did)?.amount).toBe(3000);
      expect(rows(a.did)).toEqual([expect.objectContaining({ sign: '-', amount: 3000 })]);
      expect(rows(a.did)[0].entryId).toBeTruthy();
    });

    it('never takes out the credit: a shop below zero has nothing to take out', async () => {
      const a = await ready(100);
      takeOuts.ask(a.did, 100, NOW);
      expect(agents.balance(a.did)).toBe(0);
      expect(() => takeOuts.ask(a.did, 1, NOW)).toThrow();
    });

    it('once a day on the shop’s own clock, the next day from its midnight', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 1000, NOW);
      const p = raisedAndApproved(a.did);
      payouts.settle(p.payoutId, 'MPX-1', NOW);
      expect(takeOuts.view(a.did, LATER_TODAY)).toMatchObject({ standing: 'asked_today', until: '2026-12-15T21:00:00.000Z' });
      expect(() => takeOuts.ask(a.did, 1000, LATER_TODAY)).toThrow();
      expect(takeOuts.view(a.did, TOMORROW).standing).toBe('ready');
    });
  });

  describe('what becomes of it', () => {
    it('is paid by the morning run and a member of staff, and said on the shop’s bell, one tap from its balance', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      expect(takeOuts.view(a.did, NOW).latest?.state).toBe('on_its_way');
      payouts.settle(p.payoutId, 'MPX-1', NOW);
      await flush();
      expect(agents.balance(a.did)).toBe(2000);
      expect(takeOuts.view(a.did, NOW).latest?.state).toBe('paid');
      const told = notifications.inboxFor(a.did).find((n) => n.title === 'The money you took out was paid')!;
      expect(told.link).toBe('/?go=takeout');
      expect(told.body).toContain('254712***678');
    });

    it('a refusal by staff puts it back in the balance at once, with its register row', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const raised = payouts.runFor(ke(), NOW, run).raised.find((p) => p.payeeDid === a.did)!;
      payouts.failByHand(raised.payoutId, 'Refused by staff', NOW);
      await flush();
      expect(agents.balance(a.did)).toBe(5000);
      expect(books.outstanding(ke(), ACCOUNT_CODES.PAYABLE_AGENT, 'KES').find((o) => o.counterparty === a.did)).toBeUndefined();
      expect(rows(a.did).map((r) => `${r.sign}${r.amount}`).sort()).toEqual(['+3000', '-3000']);
      expect(takeOuts.view(a.did, NOW).latest).toMatchObject({ state: 'back', backWhy: 'refused' });
      // Refused before it was sent: cancelled by staff, not failed (2026-12-16).
      expect(payouts.get(raised.payoutId)).toMatchObject({ status: 'cancelled', cancelledBy: 'staff', cancelReason: 'Refused by staff' });
      expect(() => payouts.failByHand(raised.payoutId, 'again', NOW)).toThrow(/cancelled/);
      expect(notifications.inboxFor(a.did).some((n) => n.title === 'The money you took out was not sent' && n.link === '/?go=takeout')).toBe(true);
      // One that came back was no withdrawal: the shop may ask again the same day.
      expect(takeOuts.view(a.did, NOW).standing).toBe('ready');
    });

    it('a failed payment puts it back; paid after all, it leaves the balance again — paid once, not twice', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      payouts.fromRail({ payoutId: p.payoutId, paid: false, reason: 'The number is not registered' }, NOW);
      await flush();
      expect(agents.balance(a.did)).toBe(5000);
      expect(takeOuts.view(a.did, NOW).latest).toMatchObject({ state: 'back', backWhy: 'failed' });
      payouts.fromRail({ payoutId: p.payoutId, paid: true, receipt: 'MPX-LATE' }, NOW);
      await flush();
      expect(agents.balance(a.did)).toBe(2000);
      expect(takeOuts.view(a.did, NOW).latest?.state).toBe('paid');
      expect(rows(a.did).reduce((sum, r) => sum + (r.sign === '+' ? r.amount : -r.amount), 0)).toBe(-3000);
      expect(books.balance(ke(), ACCOUNT_CODES.PAYABLE_AGENT)).toBe(0);
    });

    it('a payment that bounced after it was paid comes back into the balance', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      payouts.settle(p.payoutId, 'MPX-1', NOW);
      const heldBefore = books.balance(ke(), ACCOUNT_CODES.CASH_CUSTODY);
      payouts.reverse(p.payoutId, 'Recalled by the bank', NOW);
      await flush();
      expect(agents.balance(a.did)).toBe(5000);
      expect(books.balance(ke(), ACCOUNT_CODES.CASH_CUSTODY)).toBe(heldBefore + 3000);
      expect(takeOuts.view(a.did, NOW).latest).toMatchObject({ state: 'back', backWhy: 'reversed' });
    });

    it('the shop cancels it while it is only asked: back in its balance at once, with its register row and on its bell (G-2)', async () => {
      const a = await ready();
      const asked = takeOuts.ask(a.did, 3000, NOW);
      expect(asked.latest).toMatchObject({ state: 'asked', cancellable: true });
      const after = takeOuts.cancel(a.did, asked.latest!.takeOutId, NOW);
      await flush();
      expect(agents.balance(a.did)).toBe(5000);
      expect(books.outstanding(ke(), ACCOUNT_CODES.PAYABLE_AGENT, 'KES').find((o) => o.counterparty === a.did)).toBeUndefined();
      expect(rows(a.did).map((r) => `${r.sign}${r.amount}`).sort()).toEqual(['+3000', '-3000']);
      expect(after.latest).toMatchObject({ state: 'back', backWhy: 'cancelled' });
      expect(after.latest?.cancellable).toBeUndefined();
      expect(notifications.inboxFor(a.did).some((n) => n.title === 'You called back the money you took out' && n.link === '/?go=takeout')).toBe(true);
      // Nothing was raised for it, and nothing will be: the next run has nothing of it to raise.
      expect(payouts.runFor(ke(), NOW, run).raised.find((p) => p.payeeDid === a.did)).toBeUndefined();
      // A cancelled one was no withdrawal: the shop may ask again the same day. Cancelled twice: refused, nothing moves.
      expect(after.standing).toBe('ready');
      expect(() => takeOuts.cancel(a.did, asked.latest!.takeOutId, NOW)).toThrow(/already back/);
      expect(agents.balance(a.did)).toBe(5000);
    });

    it('the shop cancels it once raised and not yet sent: the payout is withdrawn and cannot be approved after (G-2)', async () => {
      const a = await ready();
      const asked = takeOuts.ask(a.did, 3000, NOW);
      const raised = payouts.runFor(ke(), NOW, run).raised.find((p) => p.payeeDid === a.did)!;
      expect(takeOuts.view(a.did, NOW).latest).toMatchObject({ state: 'asked', cancellable: true });
      takeOuts.cancel(a.did, asked.latest!.takeOutId, NOW);
      await flush();
      expect(agents.balance(a.did)).toBe(5000);
      // Cancelled, never failed: nothing was sent (2026-12-16). Not a payment on its way, nor one made.
      expect(payouts.get(raised.payoutId)).toMatchObject({ status: 'cancelled', cancelledBy: 'shop', cancelReason: expect.stringMatching(/Cancelled by the shop/) });
      expect(payouts.get(raised.payoutId).failedAt).toBeUndefined();
      expect(payouts.forPayee(a.did)).toMatchObject({ settled: 0, inFlight: 0 });
      expect(() => payouts.submit(raised.payoutId, NOW, amina)).toThrow();
      expect(agents.balance(a.did)).toBe(5000);
      // One bell, not two: the withdrawal tells nobody of its own.
      expect(notifications.inboxFor(a.did).filter((n) => /took out/.test(n.title))).toHaveLength(1);
    });

    it('2026-12-17 (s4) — a call-back and the approval of the payment run end one way, whichever comes first; the offer and the guard agree', async () => {
      // The shop calls it back first: the approval after it is refused in words that say so, and nothing moves.
      const a = await ready();
      const asked = takeOuts.ask(a.did, 3000, NOW);
      const raised = payouts.runFor(ke(), NOW, run).raised.find((p) => p.payeeDid === a.did)!;
      expect(payouts.stoppable(payouts.get(raised.payoutId))).toBe(true);
      expect(takeOuts.view(a.did, NOW).latest?.cancellable).toBe(true);
      takeOuts.cancel(a.did, asked.latest!.takeOutId, NOW);
      const held = books.balance(ke(), ACCOUNT_CODES.CASH_CUSTODY);
      expect(() => payouts.submit(raised.payoutId, NOW, amina)).toThrow(/cancelled before it was sent/);
      expect(payouts.get(raised.payoutId)).toMatchObject({ status: 'cancelled', cancelledBy: 'shop' });
      expect(payouts.get(raised.payoutId).submittedAt).toBeUndefined();
      expect(books.balance(ke(), ACCOUNT_CODES.CASH_CUSTODY)).toBe(held);
      expect(agents.balance(a.did)).toBe(5000);

      // Staff approve it first: the shop's call-back after it is refused, and nothing moves; the sheet no longer offers it.
      const b = shop();
      await topUp(b.did, 5000);
      numbers.add(b.did);
      const askedB = takeOuts.ask(b.did, 2000, NOW);
      const sent = raisedAndApproved(b.did);
      expect(payouts.stoppable(sent)).toBe(false);
      expect(takeOuts.view(b.did, NOW).latest).toMatchObject({ state: 'on_its_way' });
      expect(takeOuts.view(b.did, NOW).latest?.cancellable).toBeUndefined();
      expect(() => takeOuts.cancel(b.did, askedB.latest!.takeOutId, NOW)).toThrow(/already been sent/);
      expect(() => payouts.withdrawTakeOut(sent.payoutId, 'shop', 'late', NOW)).toThrow(/already been sent/);
      expect(payouts.get(sent.payoutId).status).toBe('submitted');
      expect(agents.balance(b.did)).toBe(3000);
      expect(rows(b.did)).toHaveLength(1);
    });

    it('once sent, it cannot be cancelled: refused, and nothing moves (G-2)', async () => {
      const a = await ready();
      const asked = takeOuts.ask(a.did, 3000, NOW);
      raisedAndApproved(a.did);
      expect(takeOuts.view(a.did, NOW).latest?.cancellable).toBeUndefined();
      expect(() => takeOuts.cancel(a.did, asked.latest!.takeOutId, NOW)).toThrow(/already been sent/);
      expect(agents.balance(a.did)).toBe(2000);
      expect(() => takeOuts.cancel(a.did, 'tko_nobody', NOW)).toThrow(/not found/);
    });

    it('a run that cannot raise it says why; passed by on three runs, it goes back into the balance by itself (G-3)', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      // Its number changed after it asked: paused, so each morning's run passes it by.
      fresh.add(a.did);
      const DAY = 86_400_000;
      payouts.runFor(ke(), NOW, run);
      expect(takeOuts.view(a.did, NOW).latest).toMatchObject({ state: 'asked', passedBy: { reason: 'number_new', runs: 1, backAfter: 3, until: '2026-12-16T07:00:00.000Z' } });
      // A second run the same day counts once.
      payouts.runFor(ke(), NOW + 60_000, run);
      expect(takeOuts.view(a.did, NOW).latest?.passedBy?.runs).toBe(1);
      payouts.runFor(ke(), NOW + DAY, run);
      expect(takeOuts.view(a.did, NOW + DAY).latest?.passedBy?.runs).toBe(2);
      expect(agents.balance(a.did)).toBe(2000);
      payouts.runFor(ke(), NOW + 2 * DAY, run);
      await flush();
      expect(agents.balance(a.did)).toBe(5000);
      expect(books.outstanding(ke(), ACCOUNT_CODES.PAYABLE_AGENT, 'KES').find((o) => o.counterparty === a.did)).toBeUndefined();
      expect(takeOuts.view(a.did, NOW + 2 * DAY).latest).toMatchObject({ state: 'back', backWhy: 'passed_by' });
      expect(rows(a.did).map((r) => `${r.sign}${r.amount}`).sort()).toEqual(['+3000', '-3000']);
      const told = notifications.inboxFor(a.did).find((n) => n.title === 'The money you took out is back in your balance')!;
      expect(told.body).toMatch(/3 mornings/);
      expect(told.link).toBe('/?go=takeout');
    });

    it('counts the runs that passed it by on the shop’s own days, not UTC days (2026-12-16)', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      fresh.add(a.did);
      // 01:30 and 06:00 in Nairobi on the 16th: one day of the shop's, though the first is still the 15th in UTC.
      payouts.runFor(ke(), Date.parse('2026-12-15T22:30:00Z'), run);
      payouts.runFor(ke(), Date.parse('2026-12-16T03:00:00Z'), run);
      expect(takeOuts.of(a.did)[0].passedDays).toEqual(['2026-12-16']);
      expect(takeOuts.view(a.did, Date.parse('2026-12-16T03:00:00Z')).latest?.passedBy?.runs).toBe(1);
      // 06:00 on the 17th and 06:00 on the 18th: the third of its days, and it goes back.
      payouts.runFor(ke(), Date.parse('2026-12-17T03:00:00Z'), run);
      expect(agents.balance(a.did)).toBe(2000);
      payouts.runFor(ke(), Date.parse('2026-12-18T03:00:00Z'), run);
      await flush();
      expect(agents.balance(a.did)).toBe(5000);
      expect(takeOuts.of(a.did)[0]).toMatchObject({ state: 'back', backWhy: 'passed_by' });
    });

    it('a raised take-out put back by staff is cancelled by staff, with their reason kept (2026-12-16)', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const raised = payouts.runFor(ke(), NOW, run).raised.find((p) => p.payeeDid === a.did)!;
      const waiting = takeOuts.waitingFor(ke()).find((w) => w.did === a.did)!;
      expect(waiting.payment).toBe('raised');
      takeOuts.putBack(ke(), waiting.takeOutId, 'Shop asked us by phone', { ...amina, byStaff: true }, NOW);
      expect(payouts.get(raised.payoutId)).toMatchObject({ status: 'cancelled', cancelledBy: 'staff', cancelReason: expect.stringMatching(/Shop asked us by phone/) });
      expect(takeOuts.view(a.did, NOW).latest).toMatchObject({ state: 'back', backWhy: 'put_back', putBackWhy: 'Shop asked us by phone' });
      expect(agents.balance(a.did)).toBe(5000);
    });

    it('staff who keep the money read those waiting and put one back with why, by one person; never one sent (G-3)', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      fresh.add(a.did);
      payouts.runFor(ke(), NOW, run);
      const waiting = takeOuts.waitingFor(ke()).find((w) => w.did === a.did)!;
      expect(waiting).toMatchObject({ amount: 3000, payment: 'not_raised', passedBy: { reason: 'number_new', runs: 1 } });
      expect(() => takeOuts.putBack(ke(), waiting.takeOutId, ' ', { ...amina, byStaff: true }, NOW)).toThrow();
      expect(() => takeOuts.putBack('sbg-et', waiting.takeOutId, 'Number keeps changing', { ...amina, byStaff: true }, NOW)).toThrow(/not found/);
      expect(agents.balance(a.did)).toBe(2000);
      const left = takeOuts.putBack(ke(), waiting.takeOutId, 'Number keeps changing', { ...amina, byStaff: true }, NOW);
      await flush();
      expect(left.find((w) => w.did === a.did)).toBeUndefined();
      expect(agents.balance(a.did)).toBe(5000);
      expect(takeOuts.of(a.did)[0]).toMatchObject({ state: 'back', backWhy: 'put_back', putBackWhy: 'Number keeps changing', putBackBy: { name: 'Amina Otieno' } });
      expect(notifications.inboxFor(a.did).some((n) => n.title === 'SeeBuyGet put the money you took out back')).toBe(true);
      // 2026-12-16 — the shop reads why, as staff wrote it, on that take-out; never who did it.
      const shown = takeOuts.view(a.did, NOW).latest!;
      expect(shown).toMatchObject({ backWhy: 'put_back', putBackWhy: 'Number keeps changing' });
      expect(JSON.stringify(shown)).not.toContain('Amina');
      // One sent is left to the rail's answer.
      const b = shop();
      await topUp(b.did, 5000);
      numbers.add(b.did);
      takeOuts.ask(b.did, 1000, NOW);
      raisedAndApproved(b.did);
      const sent = takeOuts.waitingFor(ke()).find((w) => w.did === b.did)!;
      expect(sent.payment).toBe('sent');
      expect(() => takeOuts.putBack(ke(), sent.takeOutId, 'Changed our mind', { ...amina, byStaff: true }, NOW)).toThrow(/already been sent/);
      expect(agents.balance(b.did)).toBe(4000);
    });

    it('switching it off stops new asks, never one already asked', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      takeOuts.setSwitch(ke(), false, { ...amina, byStaff: true }, NOW);
      const raised = payouts.runFor(ke(), NOW, run).raised.find((p) => p.payeeDid === a.did);
      expect(raised?.amount).toBe(3000);
      expect(takeOuts.view(a.did, TOMORROW).standing).toBe('off');
    });
  });

  /**
   * 2026-12-17 (w5) — THE TAKE-OUT IN LINE WITH ITS PAYOUT. The payout side moves the books and the payout, and the take-out follows in
   * a step of its own: where that step did not happen (a server that died between the two, a register row that could not be written),
   * the take-out is brought in line on start and once a night — the books first, nothing posted, the shop told as it would have been.
   */
  describe('brought in line with its payout (w5)', () => {
    it('paid while its take-out still said asked: brought in line as paid, the shop told once', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      // The step after the books did not happen.
      jest.spyOn(takeOuts as never as { turned: () => void }, 'turned').mockImplementationOnce(() => undefined);
      payouts.settle(p.payoutId, 'MPX-1', NOW);
      await flush();
      expect(takeOuts.of(a.did)[0].state).toBe('asked');
      expect(takeOuts.resolve(NOW)).toEqual([{ takeOutId: takeOuts.of(a.did)[0].takeOutId, was: 'asked', now: 'paid' }]);
      await flush();
      expect(takeOuts.of(a.did)[0]).toMatchObject({ state: 'paid', payoutId: p.payoutId });
      // 2026-12-17 (y6) — told that it was brought in line, and what became of it: once, opening its take-out on "My shop".
      const told = () => notifications.inboxFor(a.did).filter((n) => n.title === 'The money you took out was brought in line with its payment');
      expect(told()).toHaveLength(1);
      expect(told()[0]).toMatchObject({ link: '/?go=takeout', data: { takeOutId: takeOuts.of(a.did)[0].takeOutId, payoutId: p.payoutId } });
      expect(told()[0].body).toMatch(/was paid to your payout number while “My shop” still said it was asked\. It now says paid; your balance did not change\./);
      // Never also the plain notice its watcher would have sent.
      expect(notifications.inboxFor(a.did).filter((n) => n.title === 'The money you took out was paid')).toEqual([]);
      // In line now: nothing more, and the balance as the books say.
      expect(takeOuts.resolve(NOW)).toEqual([]);
      await flush();
      expect(told()).toHaveLength(1);
      expect(agents.balance(a.did)).toBe(2000);
    });

    it('failed while its register row could not be written: the row first, then the record, never twice', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      jest.spyOn(gate, 'takeOutRow').mockImplementationOnce(() => {
        throw new Error('the register could not be written');
      });
      payouts.fromRail({ payoutId: p.payoutId, paid: false, reason: 'The number is not registered' }, NOW);
      await flush();
      // The books put it back; the register and the take-out did not follow.
      expect(agents.balance(a.did)).toBe(5000);
      expect(rows(a.did).map((r) => `${r.sign}${r.amount}`)).toEqual(['-3000']);
      expect(takeOuts.of(a.did)[0].state).toBe('asked');
      expect(takeOuts.resolve(NOW).map((f) => f.now)).toEqual(['back']);
      await flush();
      expect(rows(a.did).map((r) => `${r.sign}${r.amount}`).sort()).toEqual(['+3000', '-3000']);
      expect(takeOuts.view(a.did, NOW).latest).toMatchObject({ state: 'back', backWhy: 'failed' });
      expect(notifications.inboxFor(a.did).filter((n) => n.title === 'The money you took out was brought in line with its payment' && n.link === '/?go=takeout' && /did not arrive, but “My shop” still said it was asked/.test(n.body ?? ''))).toHaveLength(1);
      expect(takeOuts.resolve(NOW)).toEqual([]);
      expect(rows(a.did)).toHaveLength(2);
    });

    it('paid, then the payment bounced while the take-out still said paid: back, with the reversal’s register row', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      payouts.settle(p.payoutId, 'MPX-1', NOW);
      await flush();
      jest.spyOn(takeOuts as never as { turned: () => void }, 'turned').mockImplementationOnce(() => undefined);
      payouts.reverse(p.payoutId, 'Recalled by the bank', NOW);
      expect(takeOuts.of(a.did)[0].state).toBe('paid');
      expect(takeOuts.resolve(NOW).map((f) => [f.was, f.now])).toEqual([['paid', 'back']]);
      expect(takeOuts.of(a.did)[0]).toMatchObject({ state: 'back', backWhy: 'reversed' });
      expect(rows(a.did).map((r) => `${r.sign}${r.amount}`).sort()).toEqual(['+3000', '-3000']);
      // 2026-12-17 (y6) — the shop told the payment came back, once: one notice a take-out put right.
      await flush();
      const told = notifications.inboxFor(a.did).filter((n) => n.title === 'The money you took out was brought in line with its payment');
      expect(told.map((n) => (n.data as { takeOutId?: string }).takeOutId)).toEqual([takeOuts.of(a.did)[0].takeOutId]);
      expect(told[0].body).toMatch(/was paid, then the payment came back\. “My shop” now says so, and the money is back in your balance\./);
    });

    it('2026-12-17 (y6) — its register row written while the take-out still said asked: brought in line, the row never twice', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      // The row was written and the record was not (a server of before y6, or one that died between the two).
      jest.spyOn(takeOuts as never as { turned: () => void }, 'turned').mockImplementationOnce(() => undefined);
      payouts.fromRail({ payoutId: p.payoutId, paid: false, reason: 'The number is not registered' }, NOW);
      await flush();
      const back = books.journal({ entityId: ke(), ref: p.payoutId }).find((e) => e.kind === 'shop-take-out-back')!;
      gate.takeOutRow(a.did, '+', 3000, takeOuts.of(a.did)[0].takeOutId, back.entryId);
      expect(takeOuts.of(a.did)[0].state).toBe('asked');
      expect(takeOuts.resolve(NOW).map((f) => [f.was, f.now])).toEqual([['asked', 'back']]);
      await flush();
      expect(rows(a.did).map((r) => `${r.sign}${r.amount}`).sort()).toEqual(['+3000', '-3000']);
      expect(takeOuts.of(a.did)[0]).toMatchObject({ state: 'back', backWhy: 'failed', payoutId: p.payoutId });
      expect(agents.balance(a.did)).toBe(5000);
      expect(takeOuts.resolve(NOW)).toEqual([]);
      expect(rows(a.did)).toHaveLength(2);
    });

    it('2026-12-17 (y6) — what a night brought in line is kept for staff: one row a company a night, how many, shown a week', async () => {
      const a = await ready();
      const b = shop();
      await topUp(b.did, 5000);
      numbers.add(b.did);
      takeOuts.ask(a.did, 3000, NOW);
      takeOuts.ask(b.did, 1000, NOW);
      const pa = raisedAndApproved(a.did);
      const pb = payouts.list({ payeeDid: b.did })[0];
      payouts.submit(pb.payoutId, NOW, amina);
      expect(takeOuts.broughtInLine(NOW)).toEqual([]);
      const skip = jest.spyOn(takeOuts as never as { turned: () => void }, 'turned').mockImplementation(() => undefined);
      payouts.settle(pa.payoutId, 'MPX-1', NOW);
      payouts.settle(pb.payoutId, 'MPX-2', NOW);
      skip.mockRestore();
      await flush();
      const night = Date.parse('2026-12-16T01:10:00Z');
      expect(takeOuts.resolve(night)).toHaveLength(2);
      expect(takeOuts.broughtInLine(night)).toEqual([{ entityId: ke(), country: 'KE', day: '2026-12-16', at: '2026-12-16T01:10:00.000Z', count: 2 }]);
      // In line now: a second look that night finds nothing, and keeps the one row as it was.
      expect(takeOuts.resolve(night + 60_000)).toEqual([]);
      expect(takeOuts.broughtInLine(night + 60_000).map((r) => r.count)).toEqual([2]);
      // Shown a week, then no longer.
      expect(takeOuts.broughtInLine(night + 6 * 86_400_000)).toHaveLength(1);
      expect(takeOuts.broughtInLine(night + 8 * 86_400_000)).toEqual([]);
    });

    it('leaves alone one still on its way, and looks once a night, from one in the morning UTC', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      raisedAndApproved(a.did);
      expect(takeOuts.resolve(NOW)).toEqual([]);
      const spy = jest.spyOn(takeOuts, 'resolve');
      expect(takeOuts.nightly(Date.parse('2026-12-16T00:30:00Z'))).toBe(0);
      expect(spy).not.toHaveBeenCalled();
      takeOuts.nightly(Date.parse('2026-12-16T01:10:00Z'));
      takeOuts.nightly(Date.parse('2026-12-16T05:10:00Z'));
      expect(spy).toHaveBeenCalledTimes(1);
      takeOuts.nightly(Date.parse('2026-12-17T01:10:00Z'));
      expect(spy).toHaveBeenCalledTimes(2);
    });
  });

  /**
   * 2026-12-17 (y6) — THE ENTRY AND THE PAYOUT IT EXPLAINS, IN ONE WRITE (a ledger entry and the state it explains, one transaction): a
   * write that could not be made keeps neither, tells nobody, and the act can be made again.
   */
  describe('one write (y6)', () => {
    const entries = (payoutId: string) => books.journal({ entityId: ke(), ref: payoutId }).map((e) => e.kind);

    afterEach(() => failNextCommitForTests(false));

    it('paid: neither the settlement nor the payout kept where the write fails; made again, both', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      const held = books.balance(ke(), ACCOUNT_CODES.CASH_CUSTODY);
      failNextCommitForTests();
      expect(() => payouts.settle(p.payoutId, 'MPX-1', NOW)).toThrow();
      await flush();
      expect(payouts.get(p.payoutId)).toMatchObject({ status: 'submitted' });
      expect(payouts.get(p.payoutId).entryId).toBeUndefined();
      expect(entries(p.payoutId)).not.toContain('shop-take-out');
      expect(books.balance(ke(), ACCOUNT_CODES.CASH_CUSTODY)).toBe(held);
      expect(takeOuts.of(a.did)[0].state).toBe('asked');
      expect(notifications.inboxFor(a.did).some((n) => n.title === 'The money you took out was paid')).toBe(false);
      payouts.settle(p.payoutId, 'MPX-1', NOW);
      await flush();
      expect(payouts.get(p.payoutId)).toMatchObject({ status: 'settled' });
      expect(entries(p.payoutId).filter((k) => k === 'shop-take-out')).toHaveLength(1);
      expect(takeOuts.of(a.did)[0].state).toBe('paid');
    });

    it('failed: neither the entry back into the balance nor the payout kept where the write fails', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      failNextCommitForTests();
      expect(() => payouts.fromRail({ payoutId: p.payoutId, paid: false, reason: 'The number is not registered' }, NOW)).toThrow();
      await flush();
      expect(payouts.get(p.payoutId).status).toBe('submitted');
      expect(entries(p.payoutId)).not.toContain('shop-take-out-back');
      expect(agents.balance(a.did)).toBe(2000);
      expect(rows(a.did)).toHaveLength(1);
      expect(takeOuts.of(a.did)[0].state).toBe('asked');
    });

    it('reversed: neither the reversal nor the payout kept where the write fails', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      payouts.settle(p.payoutId, 'MPX-1', NOW);
      await flush();
      const held = books.balance(ke(), ACCOUNT_CODES.CASH_CUSTODY);
      failNextCommitForTests();
      expect(() => payouts.reverse(p.payoutId, 'Recalled by the bank', NOW)).toThrow();
      await flush();
      expect(payouts.get(p.payoutId).status).toBe('settled');
      expect(entries(p.payoutId)).not.toContain('shop-take-out-reversal');
      expect(books.balance(ke(), ACCOUNT_CODES.CASH_CUSTODY)).toBe(held);
      expect(agents.balance(a.did)).toBe(2000);
      expect(takeOuts.of(a.did)[0].state).toBe('paid');
    });

    it('paid after it failed: the entry out of the balance again, the settlement and the payout, all or none', async () => {
      const a = await ready();
      takeOuts.ask(a.did, 3000, NOW);
      const p = raisedAndApproved(a.did);
      payouts.fromRail({ payoutId: p.payoutId, paid: false, reason: 'The number is not registered' }, NOW);
      await flush();
      failNextCommitForTests();
      expect(() => payouts.fromRail({ payoutId: p.payoutId, paid: true, receipt: 'MPX-LATE' }, NOW)).toThrow();
      await flush();
      expect(payouts.get(p.payoutId).status).toBe('failed');
      expect(entries(p.payoutId)).not.toContain('shop-take-out-again');
      expect(entries(p.payoutId)).not.toContain('shop-take-out');
      expect(agents.balance(a.did)).toBe(5000);
      payouts.fromRail({ payoutId: p.payoutId, paid: true, receipt: 'MPX-LATE' }, NOW);
      await flush();
      expect(payouts.get(p.payoutId).status).toBe('settled');
      expect(agents.balance(a.did)).toBe(2000);
    });
  });

  /** 2026-12-17 (w5) — the console's Money screen is told when a take-out or a payout changes: staff of its country, nobody else. */
  describe('the Money screen told (w5)', () => {
    const listen = (countries: string[]) => {
      const got: LiveTopic[][] = [];
      live.open({ kind: 'console', staffKey: `operator:op-${countries.join('')}`, countries, roles: ['money'] }, (topics) => got.push(topics));
      return got;
    };

    it('hears a take-out asked, called back, raised and paid — in its own country only', async () => {
      const a = await ready();
      let kenyan = listen(['KE']);
      let dutch = listen(['NL']);
      const asked = takeOuts.ask(a.did, 3000, NOW);
      expect(kenyan[0]).toEqual(['payouts']);
      expect(dutch).toEqual([]);
      kenyan = listen(['KE']);
      takeOuts.cancel(a.did, asked.latest!.takeOutId, NOW);
      expect(kenyan[0]).toEqual(['payouts']);
      takeOuts.ask(a.did, 1000, TOMORROW);
      kenyan = listen(['KE']);
      dutch = listen(['NL']);
      const p = payouts.runFor(ke(), TOMORROW, run).raised.find((x) => x.payeeDid === a.did)!;
      expect(kenyan[0]).toEqual(['payouts']);
      kenyan = listen(['KE']);
      payouts.submit(p.payoutId, TOMORROW, amina);
      expect(kenyan[0]).toEqual(['payouts']);
      expect(dutch).toEqual([]);
    });
  });
});
