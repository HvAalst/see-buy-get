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
import { JourneyPlanService } from './journey-plan.service';
import { RoutePlanService } from './route-plan.service';
import { CounterPayService, PAY_WINDOW_MS, PHONE_KEPT_MS, PROMPT_WINDOW_MS, UNUSED_BACK_MS } from './counter-pay.service';
import type { CounterPayAsk } from './counter-pay.types';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import { GazetteerGeocoder, GEOCODER } from './geocoder';
import { HeuristicRouter, ROUTER } from './router';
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
import { CountryFundingRail } from '../../foundation/funding/country-funding-rail';
import { MollieFundingRail } from '../../foundation/funding/mollie-funding-rail.adapter';
import { FUNDING_RAIL, type FundingInstruction, type FundingRail } from '../../foundation/funding/funding.types';
import { MollieConnectService } from '../../foundation/mollie/mollie-connect.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { SandboxPayoutRail } from '../../foundation/payouts/sandbox-rail.adapter';
import { PAYOUT_RAIL } from '../../foundation/payouts/payout.types';
import { evidencePhotos } from '../../../test/content-photo';

/*
 * 2026-12-27 — PAID BY PHONE OR QR CODE AT A SHOP'S COUNTER, TO OUR OWN COMPANY ("Build these 4", 3 and 4). The real take-in, balance and
 * books, with a Mollie that answers as Mollie does and an M-Pesa rail that rings a phone. What each test guards is money: a parcel paid
 * so costs the shop nothing and is priced, taxed and undone exactly as one paid in cash; nothing is taken in on a payment that is not
 * there; and what was paid for no parcel goes back to whoever paid it, once.
 */
type AcceptInput = Parameters<ParcelService['accept']>[0];
type Paid = { status: string; value: string; reference?: string };

function aMollie() {
  const payments = new Map<string, Paid>();
  const refunds: Array<{ payment: string; id: string; value: string; mark?: string }> = [];
  const bodies: Array<Record<string, unknown>> = [];
  let down = false;
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  const fetchImpl = async (url: string, init?: RequestInit): Promise<Response> => {
    const method = init?.method ?? 'GET';
    const path = new URL(url).pathname;
    const body = init?.body ? (JSON.parse(init.body as string) as Record<string, unknown>) : {};
    if (method === 'POST' && path === '/v2/payments') {
      const id = `tr_c${payments.size + 1}`;
      bodies.push(body);
      payments.set(id, { status: 'open', value: (body.amount as { value: string }).value, reference: (body.metadata as { reference?: string }).reference });
      return json(201, { id, status: 'open', _links: { checkout: { href: `https://pay.example/${id}` } } });
    }
    const one = /^\/v2\/payments\/(tr_c\d+)$/.exec(path);
    if (method === 'GET' && one) {
      const p = payments.get(one[1])!;
      return json(200, { id: one[1], status: p.status, amount: { currency: 'EUR', value: p.value }, metadata: { reference: p.reference }, ...(p.status === 'paid' ? { paidAt: new Date().toISOString() } : {}) });
    }
    const back = /^\/v2\/payments\/(tr_c\d+)\/refunds$/.exec(path);
    if (back && down) return json(503, { status: 503, title: 'Service Unavailable' });
    if (back && method === 'GET') return json(200, { _embedded: { refunds: refunds.filter((r) => r.payment === back[1]).map((r) => ({ id: r.id, metadata: { mark: r.mark } })) } });
    if (back && method === 'POST') {
      const r = { payment: back[1], id: `re_${refunds.length + 1}`, value: (body.amount as { value: string }).value, mark: (body.metadata as { mark?: string }).mark };
      refunds.push(r);
      return json(201, { id: r.id, status: 'queued', metadata: { mark: r.mark } });
    }
    return json(404, { status: 404, title: 'Not Found' });
  };
  return {
    fetchImpl,
    bodies,
    refunds,
    /** Whoever stood at the counter paid that page: all of it, or another amount. */
    pay: (id: string, value?: string) => Object.assign(payments.get(id)!, { status: 'paid', ...(value ? { value } : {}) }),
    say: (id: string, status: string) => Object.assign(payments.get(id)!, { status }),
    isDown: (is: boolean) => (down = is),
  };
}

/** M-Pesa's rail, as far as a counter meets it: it rings the phone, and answers later. */
function aPhoneRail() {
  const opened: FundingInstruction[] = [];
  const rail: FundingRail = {
    provider: 'mpesa',
    open: async (i) => (opened.push(i), { reference: `MP-${opened.length}`, instructions: 'Paybill 174379', pushed: true, railRef: `ws_${opened.length}` }),
    verify: async () => {
      throw new Error('not used');
    },
  };
  return { rail, opened };
}

/** What is asked of Mollie after an act is done is asked in the next turn of the loop, and answers a few turns later. */
const settled = async () => {
  for (let i = 0; i < 12; i += 1) await new Promise((done) => setImmediate(done));
};

describe('paid by phone or QR code at a shop’s counter, to our own company', () => {
  let agents: AgentService;
  let gate: WalletGateService;
  let parcels: ParcelService;
  let routing: RoutingService;
  let books: BooksService;
  let entities: EntityService;
  let funding: FundingService;
  let payouts: PayoutService;
  let pay: CounterPayService;
  let mollie: ReturnType<typeof aMollie>;
  let phones: ReturnType<typeof aPhoneRail>;
  let ownKey: string | undefined;
  let photoBy: (ownerDid: string) => string;
  const wasEnv = process.env.GLOS_ENV;

  beforeEach(async () => {
    mollie = aMollie();
    phones = aPhoneRail();
    ownKey = 'live_ours';
    const crypt = { encrypt: (s: string) => s, decrypt: (s: string) => s } as unknown as FieldEncryption;
    const connect = new MollieConnectService(crypt, { testmode: false, publicBase: 'https://seebuyget.test', host: 'https://mollie.stand-in' }, mollie.fetchImpl);
    connect.ownToken = () => (ownKey ? { bearer: ownKey, testmode: ownKey.startsWith('test_') } : null);
    const moduleRef = await Test.createTestingModule({
      providers: [
        AgentService, WalletGateService, CorridorService, ParcelService, MonitorService, RatingService,
        GraduationService, VendorService, VendorCallbackService, ShelfService, RoutingService, MdpService, BagClosureService,
        BagPlanService, ForthcomingService, DockService, ToteService, ConsignmentService, VehicleService,
        DriverService, FleetService, DispatchService, RouteConstraintService, MarketPulseStore, MarketPulseService, FleetManagerService,
        MediaService, CargoService, DigitalTwinService, TrackingService, TrackingContextService, NormalizationService,
        ConnectorRegistry, RestCarrierConnector, MobileSdkConnector, JourneyPlanService, RoutePlanService,
        WalletService, DidService, IdentityVault, OperationalStore, FieldEncryption, LedgerService, EventBus,
        EntityService, PresenceService, BooksService, FxService, CounterPayService, FundingService, PayoutService, SandboxPayoutRail,
        { provide: PAYOUT_RAIL, useExisting: SandboxPayoutRail },
        { provide: MollieConnectService, useValue: connect },
        { provide: FUNDING_RAIL, useValue: new CountryFundingRail({ EUR: new MollieFundingRail(connect) }, phones.rail) },
        { provide: LEDGER_ADAPTER, useClass: InMemoryLedgerAdapter },
        GazetteerGeocoder, { provide: GEOCODER, useExisting: GazetteerGeocoder },
        HeuristicRouter, { provide: ROUTER, useExisting: HeuristicRouter },
      ],
    }).compile();
    photoBy = evidencePhotos(moduleRef);
    entities = moduleRef.get(EntityService);
    entities.seed();
    moduleRef.get(FxService).seed();
    books = moduleRef.get(BooksService);
    books.reset();
    entities.createCompany({ kind: 'sister', jurisdiction: 'NL', name: 'SeeBuyGet Nederland' }, 'Owner');
    entities.activate('sbg-nl', 'Owner');
    moduleRef.get(PresenceService).set({ jurisdiction: 'NL', level: 'established' });
    agents = moduleRef.get(AgentService);
    gate = moduleRef.get(WalletGateService);
    parcels = moduleRef.get(ParcelService);
    routing = moduleRef.get(RoutingService);
    funding = moduleRef.get(FundingService);
    payouts = moduleRef.get(PayoutService);
    pay = moduleRef.get(CounterPayService);
    pay.onModuleInit();
  });

  afterEach(() => {
    pay.onModuleDestroy();
    useCountryRuleBook(undefined);
    if (wasEnv === undefined) delete process.env.GLOS_ENV;
    else process.env.GLOS_ENV = wasEnv;
  });

  let seq = 0;
  const day = { open: '08:00', close: '18:00' };
  const hours = { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day };
  function shop(shopName: string, country: string, pricePerParcel: number, location: { lat: number; lng: number }, zone: string) {
    seq += 1;
    const a = agents.register({
      shopName, zone, country, location, pricePerParcel, landmark: 'by the bridge', openingHours: hours, shelf: { rows: 3, cols: 3 },
      fullName: `${shopName} owner`, nationalId: `CP-${seq}`, mobile: `+2547200${seq}`, deviceImei: `IMEI-CP-${seq}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
    });
    agents.submitKyc(a.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] });
    agents.decideKyc(a.did, true, undefined, undefined, '2099-12-31');
    return agents.get(a.did);
  }
  const dutch = () => shop(`Winkel ${seq + 1}`, 'NL', 6, { lat: 52.37, lng: 4.9 }, 'Amsterdam');
  const kenyan = () => shop(`Duka ${seq + 1}`, 'KE', 300, { lat: -1.286, lng: 36.817 }, 'Nairobi');
  /** The country turned cash off at its counters, by two of its staff. */
  const cashOff = (country: string) => useCountryRuleBook(ruleBookOf({ [country]: { counter_cash: { on: false } } }));

  const walkUp = (agentDid: string, parcelId: string, over: Record<string, unknown> = {}): AcceptInput =>
    ({ parcelId, agentDid, destZone: 'Z', size: 'M', senderMobile: '+31612345678', receiverMobile: '+31687654321', dropoffPhotoRef: photoBy(agentDid), ...over }) as AcceptInput;
  const askFor = (agentDid: string, ref: string, over: Partial<CounterPayAsk> = {}): CounterPayAsk => ({ for: 'take_in', ref, ...parcels.walkUpToPay({ agentDid, parcelId: ref, size: 'M' }), ...over });
  /** Mollie's number of the last page asked for. */
  const last = () => `tr_c${mollie.bodies.length}`;
  const soon = () => Date.now() + 5_000;
  const held = (entityId: string, paymentId: string) => -books.balance(entityId, ACCOUNT_CODES.DEPOSIT_PERSON, undefined, paymentId) || 0;
  const even = (entityId = 'sbg-nl') => expect(books.balances(entityId)).toEqual({ balanced: true, drift: 0 });

  /** Asked at the counter from a QR code, and paid. */
  async function paidByQr(agentDid: string, ref: string) {
    const asked = await pay.ask(agentDid, askFor(agentDid, ref), undefined);
    mollie.pay(last());
    expect((await pay.state(agentDid, asked.paymentId, soon())).state).toBe('paid');
    return asked;
  }
  /** The payer's phone answered: M-Pesa says so. */
  let mpesa = 0;
  const phonePaid = (amount: number) => funding.confirm({ provider: 'mpesa', providerRef: `QX${(mpesa += 1)}`, reference: `MP-${phones.opened.length}`, amount, currency: 'KES' });

  describe('offered', () => {
    it('by a QR code where our Mollie account is set up, by a prompt where a phone is rung, and by neither where nothing can take the money', () => {
      const nl = dutch();
      const ke = kenyan();
      expect(pay.offerAt(nl.did)).toEqual({ by: 'qr', currency: 'EUR' });
      expect(pay.offerAt(ke.did)).toEqual({ by: 'phone', currency: 'KES', test: true });
      ownKey = 'test_ours';
      expect(pay.offerAt(nl.did)).toEqual({ by: 'qr', currency: 'EUR', test: true });
      ownKey = undefined;
      expect(pay.offerAt(nl.did)).toBeUndefined();
      process.env.GLOS_ENV = 'production';
      expect(pay.offerAt(ke.did)).toEqual({ by: 'phone', currency: 'KES' });
      expect(pay.offerAt('did:glos:nobody')).toBeUndefined();
    });

    it('the stand-in counts in the sandbox and never on a live server', async () => {
      const ke = kenyan();
      jest.spyOn(funding, 'providerFor').mockReturnValue('sandbox');
      expect(pay.offerAt(ke.did)).toEqual({ by: 'phone', currency: 'KES', test: true });
      process.env.GLOS_ENV = 'production';
      expect(pay.offerAt(ke.did)).toBeUndefined();
      expect(parcels.takeInTerms(ke.did)).not.toHaveProperty('counterPay');
      await expect(pay.ask(ke.did, askFor(ke.did, 'PUD-LIVE1'), '+254711222333')).rejects.toThrow(/Nobody can pay by phone or QR code/);
    });

    it('is said on what the counter reads before it asks anything', () => {
      expect(parcels.takeInTerms(dutch().did)).toMatchObject({ promise: 'ours', cashAccepted: true, counterPay: { by: 'qr', currency: 'EUR' } });
    });
  });

  describe('a parcel handed in with no booking', () => {
    it('paid from the QR code, with nothing on the shop’s balance: taken in, and the shop pays nothing', async () => {
      const nl = dutch();
      expect(gate.canTransact(nl.did)).toMatchObject({ ok: false, paidOk: true, balance: 0 });
      const asked = await pay.ask(nl.did, askFor(nl.did, 'PUD-CP1'), undefined);
      expect(asked).toMatchObject({ state: 'asked', kind: 'in', byQr: true, amount: 6, currency: 'EUR', reference: 'PUD-CP1', link: 'https://pay.example/tr_c1', test: false });
      expect(asked.qrSvg).toContain('<svg');
      expect(mollie.bodies[0]).toMatchObject({ amount: { currency: 'EUR', value: '6.00' }, redirectUrl: `https://seebuyget.test/v1/sbg/payment-hub/paid/${asked.paymentId}`, webhookUrl: expect.stringContaining('/v1/rails/funding/mollie/callback') });
      expect(mollie.bodies[0].description).toContain('PUD-CP1');
      // Not paid yet: nothing is taken in on it.
      expect(() => parcels.accept(walkUp(nl.did, 'PUD-CP1', { paymentId: asked.paymentId }))).toThrow(/still open/);
      expect(parcels.list().filter((p) => p.parcelId === 'PUD-CP1')).toEqual([]);

      mollie.pay('tr_c1');
      const paid = await pay.state(nl.did, asked.paymentId, soon());
      expect(paid).toMatchObject({ state: 'paid', settledAt: expect.any(String) });
      expect(paid).not.toHaveProperty('link');
      // The payer's own money, held under this payment: on nobody's balance.
      expect(held('sbg-nl', asked.paymentId)).toBe(6);
      expect(gate.canTransact(nl.did).balance).toBe(0);

      const p = parcels.accept(walkUp(nl.did, 'PUD-CP1', { paymentId: asked.paymentId }));
      expect(p).toMatchObject({ status: 'At_PUDO', paidStatus: 'ParcelPaid', paidAtCounter: { paymentId: asked.paymentId, amount: 6, currency: 'EUR', by: 'qr', test: false } });
      const rows = gate.entries({ did: nl.did }).filter((e) => e.reference === 'PUD-CP1');
      expect(rows.find((e) => e.type === 'COUNTER_PAID')).toMatchObject({ sign: '+', amount: 6 });
      const charged = rows.find((e) => e.type === 'FEE' && e.sign === '-')!.amount;
      expect(charged).toBeGreaterThan(0);
      expect(charged).toBeLessThan(6);
      // What is above the network's price is the shop's own: on its balance now, not in a till.
      expect(gate.canTransact(nl.did).balance).toBeGreaterThanOrEqual(Math.round((6 - charged) * 100) / 100);
      expect(held('sbg-nl', asked.paymentId)).toBe(0);
      even();

      // Once only, and for that parcel alone.
      expect((await pay.state(nl.did, asked.paymentId)).usedFor).toBe('PUD-CP1');
      expect(() => parcels.accept(walkUp(nl.did, 'PUD-CP1B', { paymentId: asked.paymentId }))).toThrow(/No payment for PUD-CP1B/);
      expect(() => pay.paidFor(asked.paymentId, { agentDid: nl.did, for: 'take_in', ref: 'PUD-CP1', due: 6 })).toThrow(/PUD-CP1/);
    });

    it('is charged the very same as one paid in cash', async () => {
      const cash = dutch();
      gate.topUp(cash.did, 50);
      const start = gate.canTransact(cash.did).balance;
      parcels.accept(walkUp(cash.did, 'PUD-CASH1'));
      const cost = Math.round((start - gate.canTransact(cash.did).balance) * 100) / 100;
      const nl = dutch();
      const asked = await paidByQr(nl.did, 'PUD-CP2');
      parcels.accept(walkUp(nl.did, 'PUD-CP2', { paymentId: asked.paymentId }));
      expect(gate.canTransact(nl.did).balance).toBe(Math.round((6 - cost) * 100) / 100);
      const [a, b] = [parcels.get('PUD-CASH1'), parcels.get('PUD-CP2')];
      expect([b.intakeCharge, b.intakeLabour, b.shipmentCost, b.shipmentTax]).toEqual([a.intakeCharge, a.intakeLabour, a.shipmentCost, a.shipmentTax]);
      expect(a).not.toHaveProperty('paidAtCounter');
    });

    it('undone at the counter: the charge comes back, the payment leaves the shop’s balance, and the payer gets all of it from Mollie, once', async () => {
      const nl = dutch();
      const asked = await paidByQr(nl.did, 'PUD-CP3');
      parcels.accept(walkUp(nl.did, 'PUD-CP3', { paymentId: asked.paymentId }));
      parcels.void('PUD-CP3', nl.did, photoBy(nl.did));
      await settled();
      expect(gate.canTransact(nl.did).balance).toBe(0);
      expect(mollie.refunds).toEqual([expect.objectContaining({ payment: 'tr_c1', value: '6.00' })]);
      expect(await pay.state(nl.did, asked.paymentId)).toMatchObject({ givenBack: 6, backState: 'sent' });
      expect(held('sbg-nl', asked.paymentId)).toBe(0);
      even();
      pay.giveBack(asked.paymentId, 'again');
      await settled();
      expect(mollie.refunds).toHaveLength(1);
      expect(gate.canTransact(nl.did).balance).toBe(0);
    });

    it('a trade credit the shop had drawn is as it was after the parcel: the payment is not swallowed by it', async () => {
      const ke = kenyan();
      const list = gate.canTransact(ke.did);
      const drawn = list.credit.limit;
      expect(drawn).toBeGreaterThan(0);
      gate.chargeShipping(ke.did, drawn, 'PUD-BEFORE');
      expect(gate.canTransact(ke.did)).toMatchObject({ balance: -drawn, ok: false, paidOk: true });
      const asked = await pay.ask(ke.did, askFor(ke.did, 'PUD-CRED'), '+254711222333');
      phonePaid(asked.amount);
      const p = parcels.accept(walkUp(ke.did, 'PUD-CRED', { paymentId: asked.paymentId }));
      const charged = gate.entries({ did: ke.did }).filter((e) => e.reference === 'PUD-CRED' && e.type === 'FEE' && e.sign === '-').reduce((s, e) => s + e.amount, 0);
      expect(gate.canTransact(ke.did).balance).toBe(Math.round((-drawn + asked.amount - charged + (p.intakeLabour ?? 0)) * 100) / 100);
      even('sbg-ke');
    });

    it('is refused before anybody pays where the counter could not take it in: its number is taken, it is too large, or the shop is closed to new parcels', () => {
      const nl = dutch();
      gate.topUp(nl.did, 50);
      parcels.accept(walkUp(nl.did, 'PUD-TAKEN'));
      expect(() => parcels.walkUpToPay({ agentDid: nl.did, parcelId: 'PUD-TAKEN', size: 'M' })).toThrow(/already exists/);
      expect(() => parcels.walkUpToPay({ agentDid: nl.did, parcelId: 'PUD-BIG', size: 'M', weightKg: 900, dimensionsCm: { l: 200, w: 150, h: 150 } })).toThrow(/too large/);
      jest.spyOn(agents, 'stopNow').mockReturnValue({ at: 'x' } as never);
      expect(gate.canTransact(nl.did).paidOk).toBe(false);
      expect(() => parcels.walkUpToPay({ agentDid: nl.did, parcelId: 'PUD-SHUT', size: 'M' })).toThrow();
    });

    it('a shop our staff stopped takes nothing in on a payment made before', async () => {
      const nl = dutch();
      const asked = await paidByQr(nl.did, 'PUD-STOP');
      jest.spyOn(gate, 'canTransact').mockReturnValue({ ...gate.canTransact(nl.did), ok: false, paidOk: false });
      expect(() => parcels.accept(walkUp(nl.did, 'PUD-STOP', { paymentId: asked.paymentId }))).toThrow();
      jest.restoreAllMocks();
      expect(await pay.state(nl.did, asked.paymentId)).not.toHaveProperty('usedFor');
    });
  });

  describe('asked', () => {
    it('once: the same page while it can be paid, a new one where the price moved, and the first goes back if it was paid', async () => {
      const nl = dutch();
      const what = askFor(nl.did, 'PUD-ASK1');
      const first = await pay.ask(nl.did, what, undefined);
      expect((await pay.ask(nl.did, what, undefined)).paymentId).toBe(first.paymentId);
      expect(mollie.bodies).toHaveLength(1);
      const second = await pay.ask(nl.did, { ...what, amount: 7 }, undefined);
      expect(second.paymentId).not.toBe(first.paymentId);
      expect(await pay.state(nl.did, first.paymentId)).toMatchObject({ state: 'failed', why: 'expired' });
      // The first page was still open on somebody's phone, and they paid it: it is not the one that counts, so it goes back whole.
      funding.confirm({ provider: 'mollie', providerRef: 'tr_c1', reference: funding.list().find((f) => f.railRef === 'tr_c1')!.reference, amount: 6, currency: 'EUR' });
      await settled();
      expect(mollie.refunds).toEqual([expect.objectContaining({ payment: 'tr_c1', value: '6.00' })]);
      // The second, paid: asked again, it is answered as paid. The price moves again: back too, and a third asked.
      mollie.pay('tr_c2');
      expect(await pay.state(nl.did, second.paymentId, soon())).toMatchObject({ state: 'paid' });
      expect((await pay.ask(nl.did, { ...what, amount: 7 }, undefined)).paymentId).toBe(second.paymentId);
      const third = await pay.ask(nl.did, { ...what, amount: 8 }, undefined);
      await settled();
      expect(third).toMatchObject({ state: 'asked', amount: 8 });
      expect(mollie.refunds.map((r) => [r.payment, r.value])).toEqual([['tr_c1', '6.00'], ['tr_c2', '7.00']]);
      expect(() => parcels.accept(walkUp(nl.did, 'PUD-ASK1', { paymentId: second.paymentId }))).toThrow(/given back/);
      even();
    });

    it('refuses a price that is not the one the counter showed, saying the one it is now', async () => {
      const nl = dutch();
      const what = askFor(nl.did, 'PUD-ASK2');
      await expect(pay.ask(nl.did, { ...what, expected: 5 }, undefined)).rejects.toMatchObject({ code: 'PRICE_CHANGED' });
      expect(mollie.bodies).toHaveLength(0);
      await expect(pay.ask(nl.did, { ...what, expected: 6 }, undefined)).resolves.toMatchObject({ amount: 6 });
    });

    it('in the shop company’s own money alone, for something, and with a phone to ring where one is rung', async () => {
      const nl = dutch();
      const ke = kenyan();
      await expect(pay.ask(nl.did, askFor(nl.did, 'PUD-ASK3', { currency: 'KES' }), undefined)).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(pay.ask(nl.did, askFor(nl.did, 'PUD-ASK3', { amount: 0 }), undefined)).rejects.toThrow(/nothing to pay here for PUD-ASK3/);
      for (const phone of [undefined, '  ', '12']) await expect(pay.ask(ke.did, askFor(ke.did, 'PUD-ASK4'), phone)).rejects.toMatchObject({ code: 'FIELD_REQUIRED' });
      const asked = await pay.ask(ke.did, askFor(ke.did, 'PUD-ASK4', { amount: 299.4 }), '+254 711 222 333');
      // Shillings are not paid in parts: rounded up, as a till does.
      expect(asked).toMatchObject({ amount: 300, currency: 'KES', phoneEnds: '333', state: 'asked' });
      expect(phones.opened[0]).toMatchObject({ amount: 300, currency: 'KES', payerPhone: '+254 711 222 333' });
      expect(asked).not.toHaveProperty('payRef');
      expect(JSON.stringify(asked)).not.toContain('711');
    });

    it('another phone is given: the first prompt is closed and that one is rung', async () => {
      const ke = kenyan();
      const what = askFor(ke.did, 'PUD-ASK5');
      const first = await pay.ask(ke.did, what, '+254711222333');
      expect((await pay.ask(ke.did, what, '+254711222333')).paymentId).toBe(first.paymentId);
      const second = await pay.ask(ke.did, what, '+254711222444');
      expect(second).toMatchObject({ phoneEnds: '444', state: 'asked' });
      expect((await pay.state(ke.did, first.paymentId)).state).toBe('failed');
      expect(phones.opened).toHaveLength(2);
    });

    it('is read, given back and used by the counter that asked it alone', async () => {
      const nl = dutch();
      const other = dutch();
      const asked = await pay.ask(nl.did, askFor(nl.did, 'PUD-MINE'), undefined);
      await expect(pay.state(other.did, asked.paymentId)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      mollie.pay(last());
      await pay.state(nl.did, asked.paymentId, soon());
      expect(() => pay.backAtTheCounter(other.did, asked.paymentId)).toThrow();
      expect(() => parcels.accept(walkUp(other.did, 'PUD-MINE', { paymentId: asked.paymentId }))).toThrow(/No payment for PUD-MINE/);
      expect((await pay.state(nl.did, asked.paymentId)).state).toBe('paid');
    });

    it('leaves nothing behind where the provider did not open it', async () => {
      const nl = dutch();
      jest.spyOn(funding, 'open').mockRejectedValueOnce(new Error('Mollie is down'));
      await expect(pay.ask(nl.did, askFor(nl.did, 'PUD-DOWN'), undefined)).rejects.toThrow('Mollie is down');
      await expect(pay.ask(nl.did, askFor(nl.did, 'PUD-DOWN'), undefined)).resolves.toMatchObject({ state: 'asked' });
    });

    it('called off on the payer’s phone: said at once, and asked again as a new one', async () => {
      const nl = dutch();
      const asked = await pay.ask(nl.did, askFor(nl.did, 'PUD-NO'), undefined);
      mollie.say('tr_c1', 'canceled');
      expect(await pay.state(nl.did, asked.paymentId, soon())).toMatchObject({ state: 'failed', why: 'declined' });
      expect(() => parcels.accept(walkUp(nl.did, 'PUD-NO', { paymentId: asked.paymentId }))).toThrow(/did not go through/);
      expect((await pay.ask(nl.did, askFor(nl.did, 'PUD-NO'), undefined)).paymentId).not.toBe(asked.paymentId);
    });
  });

  describe('time', () => {
    it('not paid in time: closed; and paid a moment later, with nothing newer asked, it still counts', async () => {
      const ke = kenyan();
      const t = Date.now();
      const asked = await pay.ask(ke.did, askFor(ke.did, 'PUD-LATE'), '+254711222333', t);
      await pay.sweep(t + PROMPT_WINDOW_MS - 1_000);
      expect((await pay.state(ke.did, asked.paymentId, t + PROMPT_WINDOW_MS - 1_000)).state).toBe('asked');
      await pay.sweep(t + PROMPT_WINDOW_MS);
      expect(await pay.state(ke.did, asked.paymentId, t + PROMPT_WINDOW_MS)).toMatchObject({ state: 'failed', why: 'expired' });
      phonePaid(300);
      expect((await pay.state(ke.did, asked.paymentId)).state).toBe('paid');
      expect(parcels.accept(walkUp(ke.did, 'PUD-LATE', { paymentId: asked.paymentId })).paidAtCounter).toMatchObject({ amount: 300, by: 'phone' });
    });

    it('a page has longer than a prompt', async () => {
      const nl = dutch();
      const t = Date.now();
      const asked = await pay.ask(nl.did, askFor(nl.did, 'PUD-PAGE'), undefined, t);
      await pay.sweep(t + PROMPT_WINDOW_MS);
      expect((await pay.state(nl.did, asked.paymentId, t + PROMPT_WINDOW_MS)).state).toBe('asked');
      await pay.sweep(t + PAY_WINDOW_MS);
      expect((await pay.state(nl.did, asked.paymentId, t + PAY_WINDOW_MS)).state).toBe('failed');
    });

    it('paid, and nobody took a parcel in for it: back to the payer by itself after four hours, not before', async () => {
      const nl = dutch();
      const asked = await paidByQr(nl.did, 'PUD-UNUSED');
      await pay.sweep(Date.now() + UNUSED_BACK_MS - 60_000);
      expect((await pay.state(nl.did, asked.paymentId)).state).toBe('paid');
      await pay.sweep(Date.now() + UNUSED_BACK_MS + 10_000);
      await settled();
      expect(await pay.state(nl.did, asked.paymentId)).toMatchObject({ state: 'failed', givenBack: 6, backState: 'sent' });
      expect(mollie.refunds).toHaveLength(1);
    });

    it('a refund Mollie does not take is asked again, and never made twice', async () => {
      const nl = dutch();
      const asked = await paidByQr(nl.did, 'PUD-RETRY');
      mollie.isDown(true);
      expect(pay.backAtTheCounter(nl.did, asked.paymentId)).toEqual({ paymentId: asked.paymentId, givenBack: 6, currency: 'EUR' });
      await settled();
      expect(await pay.state(nl.did, asked.paymentId)).toMatchObject({ backState: 'waiting' });
      expect(held('sbg-nl', asked.paymentId)).toBe(6);
      mollie.isDown(false);
      await pay.sweep(Date.now() + 60_000);
      expect(mollie.refunds).toHaveLength(0);
      await pay.sweep(Date.now() + 6 * 60_000);
      expect(mollie.refunds).toHaveLength(1);
      expect(await pay.state(nl.did, asked.paymentId)).toMatchObject({ backState: 'sent' });
      expect(held('sbg-nl', asked.paymentId)).toBe(0);
      await pay.askMollieBack(asked.paymentId, 1);
      expect(mollie.refunds).toHaveLength(1);
      even();
    });

    it('a refund Mollie made while its answer was lost is found by its mark, not made again', async () => {
      const nl = dutch();
      const asked = await paidByQr(nl.did, 'PUD-FOUND');
      mollie.refunds.push({ payment: 'tr_c1', id: 're_lost', value: '6.00', mark: `${asked.paymentId}:1` });
      pay.backAtTheCounter(nl.did, asked.paymentId);
      await settled();
      expect(mollie.refunds).toHaveLength(1);
      expect(await pay.state(nl.did, asked.paymentId)).toMatchObject({ backState: 'sent' });
    });

    it('the payer’s phone number is not kept once no money can go back to it', async () => {
      const ke = kenyan();
      const t = Date.now();
      const asked = await pay.ask(ke.did, askFor(ke.did, 'PUD-PHONE'), '+254711222333', t);
      const kept = () => (pay as unknown as { payments: Map<string, { phone?: string }> }).payments.get(asked.paymentId)!.phone;
      await pay.sweep(t + PROMPT_WINDOW_MS);
      expect(kept()).toBe('+254711222333');
      await pay.sweep(t + PHONE_KEPT_MS + 1_000);
      expect(kept()).toBeUndefined();
    });

    it('…but stays while something is still owed back to it', async () => {
      const ke = kenyan();
      const t = Date.now();
      const asked = await pay.ask(ke.did, askFor(ke.did, 'PUD-OWED'), '+254711222333', t);
      const inside = pay as unknown as { payments: Map<string, { phone?: string }>; books: { balance: (...a: unknown[]) => number }; phonesTidied: number };
      const books = jest.spyOn(inside.books, 'balance').mockReturnValue(-300);
      await pay.sweep(t + PHONE_KEPT_MS + 1_000);
      expect(inside.payments.get(asked.paymentId)!.phone).toBe('+254711222333');
      books.mockRestore();
      await pay.sweep(t + PHONE_KEPT_MS + 2 * 86_400_000);
      expect(inside.payments.get(asked.paymentId)!.phone).toBeUndefined();
    });
  });

  describe('given back', () => {
    it('by the counter with one tap before the parcel is taken in, and not after', async () => {
      const nl = dutch();
      const first = await pay.ask(nl.did, askFor(nl.did, 'PUD-BACK'), undefined);
      expect(() => pay.backAtTheCounter(nl.did, first.paymentId)).toThrow(/was not made/);
      mollie.pay(last());
      await pay.state(nl.did, first.paymentId, soon());
      pay.backAtTheCounter(nl.did, first.paymentId);
      expect(() => pay.backAtTheCounter(nl.did, first.paymentId)).toThrow(/given back/);
      const again = await paidByQr(nl.did, 'PUD-BACK');
      expect(again.paymentId).not.toBe(first.paymentId);
      parcels.accept(walkUp(nl.did, 'PUD-BACK', { paymentId: again.paymentId }));
      expect(() => pay.backAtTheCounter(nl.did, again.paymentId)).toThrow(/used for PUD-BACK/);
    });

    it('to the phone it came from, on our company’s payout run, never the shop’s', async () => {
      const ke = kenyan();
      const asked = await pay.ask(ke.did, askFor(ke.did, 'PUD-KEBACK'), '+254711222333');
      phonePaid(300);
      pay.backAtTheCounter(ke.did, asked.paymentId);
      expect(await pay.state(ke.did, asked.paymentId)).toMatchObject({ givenBack: 300, backState: 'owed' });
      expect(-books.balance('sbg-ke', ACCOUNT_CODES.PAYABLE_PERSON, undefined, asked.paymentId)).toBe(300);
      expect(held('sbg-ke', asked.paymentId)).toBe(0);
      const [dest] = (payouts as unknown as { destinations: Array<{ of(id: string): { masked: string; numberId: string } | undefined; full(id: string, n: string): string | undefined }> }).destinations;
      expect(dest.of(asked.paymentId)?.masked).not.toContain('711222');
      expect(dest.full(asked.paymentId, dest.of(asked.paymentId)!.numberId)).toBe('254711222333');
      expect(dest.of(ke.did)).toBeUndefined();
      even('sbg-ke');
    });

    it('where less was paid than was asked, all of it at once; where more was, what is over', async () => {
      const nl = dutch();
      const short = await pay.ask(nl.did, askFor(nl.did, 'PUD-SHORT'), undefined);
      mollie.pay(last(), '4.00');
      expect(await pay.state(nl.did, short.paymentId, soon())).toMatchObject({ state: 'failed', givenBack: 4 });
      const over = await pay.ask(nl.did, askFor(nl.did, 'PUD-OVER'), undefined);
      mollie.pay(last(), '9.00');
      await pay.state(nl.did, over.paymentId, soon());
      parcels.accept(walkUp(nl.did, 'PUD-OVER', { paymentId: over.paymentId }));
      await settled();
      expect(gate.entries({ did: nl.did }).find((e) => e.type === 'COUNTER_PAID')).toMatchObject({ amount: 6 });
      expect(mollie.refunds.map((r) => r.value)).toEqual(['4.00', '3.00']);
      expect(held('sbg-nl', over.paymentId)).toBe(0);
      even();
    });

    it('the price grew after it was paid: the parcel is not taken in on it', async () => {
      const nl = dutch();
      const asked = await paidByQr(nl.did, 'PUD-GREW');
      const want = { agentDid: nl.did, for: 'take_in' as const, ref: 'PUD-GREW', due: 6 };
      expect(() => pay.paidFor(asked.paymentId, { ...want, due: 8 })).toThrow(/6/);
      expect(() => pay.paidFor(asked.paymentId, { ...want, for: 'booked' })).toThrow(/No payment/);
      expect(pay.paidFor(asked.paymentId, want)).toMatchObject({ amount: 6 });
    });
  });

  describe('a parcel booked in the Send app, and one collected with something to pay', () => {
    const booked = (from: string, to: string, tag: string) =>
      parcels.createConsumerSend({
        senderPersonDid: `did:person:${tag}`, senderPhoneHash: `h-${tag}`, receiverMobile: '+254700561', originAgentDid: from, destAgentDid: to,
        dimensionsCm: { l: 10, w: 10, h: 10 }, weightKg: 1, quote: routing.quoteShipment(from, to),
      }).parcel;

    it('paid at the counter by the sender’s phone: taken in for a shop with an empty balance, and the sender reads that it was paid so', async () => {
      const from = kenyan();
      const to = kenyan();
      const sent = booked(from.did, to.did, 'cp1');
      const due = parcels.bookingToPay(sent.parcelId, from.did);
      expect(due).toEqual({ amount: sent.shipmentCost, currency: 'KES' });
      expect(() => parcels.bookingToPay(sent.parcelId, to.did)).toThrow();
      expect(() => parcels.intakeConsumerSend(sent.parcelId, from.did, photoBy(from.did))).toThrow();
      const asked = await pay.ask(from.did, { for: 'booked', ref: sent.parcelId, ...due }, '+254711222333');
      phonePaid(asked.amount);
      parcels.intakeConsumerSend(sent.parcelId, from.did, photoBy(from.did), undefined, undefined, { paymentId: asked.paymentId });
      expect(parcels.get(sent.parcelId)).toMatchObject({ status: 'At_PUDO', paidAtCounter: { paymentId: asked.paymentId, by: 'phone' } });
      expect(gate.entries({ did: from.did }).filter((e) => e.type === 'FEE' && e.sign === '-')).toEqual([expect.objectContaining({ amount: sent.shipmentCost })]);
      expect(gate.canTransact(from.did).balance).toBeGreaterThanOrEqual(0);
      expect(parcels.consumerParcel(sent.parcelId, { personDid: 'did:person:cp1', phoneHash: 'h-cp1' }).paid).toMatchObject({ way: 'phone', amount: sent.shipmentCost });
      expect(() => parcels.bookingToPay(sent.parcelId, from.did)).toThrow();
      even('sbg-ke');
    });

    it('undone while it stands at the shop: back to whoever paid', async () => {
      const from = kenyan();
      const to = kenyan();
      const sent = booked(from.did, to.did, 'cp2');
      const asked = await pay.ask(from.did, { for: 'booked', ref: sent.parcelId, ...parcels.bookingToPay(sent.parcelId, from.did) }, '+254711222333');
      phonePaid(asked.amount);
      parcels.intakeConsumerSend(sent.parcelId, from.did, photoBy(from.did), undefined, undefined, { paymentId: asked.paymentId });
      parcels.void(sent.parcelId, from.did, photoBy(from.did));
      expect(gate.canTransact(from.did).balance).toBe(0);
      expect(await pay.state(from.did, asked.paymentId)).toMatchObject({ givenBack: asked.amount, backState: 'owed' });
      even('sbg-ke');
    });

    it('collected: what is left to pay is asked of the receiver’s phone, and the shop needs no balance for it', async () => {
      const from = kenyan();
      const to = kenyan();
      gate.topUp(from.did, 5000);
      const sent = booked(from.did, to.did, 'cp3');
      parcels.intakeConsumerSend(sent.parcelId, from.did, photoBy(from.did));
      expect(() => parcels.collectionToPay(sent.parcelId, to.did)).toThrow();
      parcels.setTransit(sent.parcelId, 'On_Bus', 'BADGE-1', 'onto the bus');
      parcels.arrive(sent.parcelId, to.did);
      expect(() => parcels.collectionToPay(sent.parcelId, to.did)).toThrow(/nothing to pay here/);
      const p = parcels.get(sent.parcelId);
      Object.assign(p, { payAtCollection: { amount: 2500, currency: 'KES', tax: 300, provision: 5 } });
      expect(() => parcels.pickup(sent.parcelId, to.did, 'wrong')).toThrow(/Top up first/);
      expect(parcels.collectionToPay(sent.parcelId, to.did)).toEqual({ amount: 2500, currency: 'KES' });
      expect(() => parcels.collectionToPay(sent.parcelId, from.did)).toThrow();
      const asked = await pay.ask(to.did, { for: 'collection', ref: sent.parcelId, amount: 2500, currency: 'KES' }, '+254711222333');
      // Not paid yet: said before the code is looked at, so it costs nobody a try.
      expect(() => parcels.pickup(sent.parcelId, to.did, 'wrong', undefined, asked.paymentId)).toThrow(/still waiting on the phone/);
      expect(parcels.get(sent.parcelId).otpAttempts ?? 0).toBe(0);
      phonePaid(2500);
      const before = gate.canTransact(to.did).balance;
      expect(() => parcels.pickup(sent.parcelId, to.did, 'wrong', photoBy(to.did), asked.paymentId)).toThrow();
      expect(await pay.state(to.did, asked.paymentId)).not.toHaveProperty('usedFor');
      parcels.pickup(sent.parcelId, to.did, p.otp!, photoBy(to.did), asked.paymentId);
      expect(parcels.get(sent.parcelId)).toMatchObject({ status: 'Delivered', collectionPaid: { paymentId: asked.paymentId, amount: 2500 }, payAtCollection: { paidAt: expect.any(String) } });
      const rows = gate.entries({ did: to.did }).filter((e) => e.reference === sent.parcelId);
      expect(rows.filter((e) => e.type === 'COUNTER_PAID' || (e.type === 'FEE' && e.sign === '-')).map((e) => `${e.sign}${e.amount}`).sort()).toEqual(['+2500', '-2500']);
      expect(gate.canTransact(to.did).balance).toBeGreaterThanOrEqual(before);
      even('sbg-ke');
    });
  });

  describe('where a country takes no cash at its counters', () => {
    it('the sender pays by QR code first: cash is refused by name, and only where the other way works', async () => {
      const nl = dutch();
      gate.topUp(nl.did, 50);
      cashOff('NL');
      expect(parcels.takeInTerms(nl.did)).toMatchObject({ cashAccepted: false, counterPay: { by: 'qr' } });
      expect(() => parcels.accept(walkUp(nl.did, 'PUD-NOCASH'))).toThrow(/takes no cash/);
      expect(parcels.list().some((p) => p.parcelId === 'PUD-NOCASH')).toBe(false);
      const asked = await paidByQr(nl.did, 'PUD-NOCASH');
      expect(parcels.accept(walkUp(nl.did, 'PUD-NOCASH', { paymentId: asked.paymentId })).status).toBe('At_PUDO');
      // Our Mollie account is off: no counter is closed by the switch.
      ownKey = undefined;
      expect(parcels.takeInTerms(nl.did).cashAccepted).toBe(true);
      expect(parcels.accept(walkUp(nl.did, 'PUD-CASHOK')).status).toBe('At_PUDO');
      // And it is that country's alone.
      const ke = kenyan();
      gate.topUp(ke.did, 5000);
      expect(parcels.accept(walkUp(ke.did, 'PUD-KECASH')).status).toBe('At_PUDO');
    });

    it('what was taken in while there was no signal is not refused afterwards: it happened', () => {
      const nl = dutch();
      gate.topUp(nl.did, 50);
      cashOff('NL');
      const seen = new Date(Date.now() - 2 * 3_600_000).toISOString();
      expect(parcels.accept(walkUp(nl.did, 'PUD-OFFLINE', { observedAt: seen })).status).toBe('At_PUDO');
    });
  });

  it('whoever paid reads on their own phone how it went, with the parcel it was for and nothing about anybody', async () => {
    const nl = dutch();
    const asked = await pay.ask(nl.did, askFor(nl.did, 'PUD-PAGE2'), undefined);
    const waiting = await pay.paidPage(asked.paymentId);
    mollie.pay(last());
    const paid = await pay.paidPage(asked.paymentId, soon());
    expect(paid).toContain('PUD-PAGE2');
    expect(paid).not.toBe(waiting);
    expect(paid).not.toContain(nl.shopName);
    expect(await pay.paidPage('cp_nobody')).not.toContain('PUD-');
  });

  it('recalled by the payer’s bank before it was used: nothing is taken in on it, and nothing of it is left on our books', async () => {
    const ke = kenyan();
    const asked = await pay.ask(ke.did, askFor(ke.did, 'PUD-RECALL'), '+254711222333');
    const { funding: f } = phonePaid(300);
    funding.reverse(f!.fundingId, 'recalled');
    expect((await pay.state(ke.did, asked.paymentId)).state).toBe('failed');
    expect(() => parcels.accept(walkUp(ke.did, 'PUD-RECALL', { paymentId: asked.paymentId }))).toThrow(/did not go through/);
    expect(held('sbg-ke', asked.paymentId)).toBe(0);
    even('sbg-ke');
  });
});
