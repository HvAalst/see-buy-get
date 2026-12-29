import { CarrierFeeService } from './carrier-fee.service';
import { CarrierPermitService } from './carrier-permit.service';
import { CarrierSettleService, stateOf, sumOf } from './carrier-settle.service';
import { ruleBookOf, useCountryRuleBook } from './country-checklist';
import { HOLD_LOOK_AGAIN_DAYS, PartnerHoldService } from './partner-hold.service';
import { PartnerLedgerService } from './partner-ledger.service';
import { WalletGateService } from './wallet-gate.service';

/**
 * 2026-12-26 — CARRIERS THAT SELL TRIPS WHERE WE ONLY MATCH (carrier.types.ts): who pays which step of a bag with parcels of several
 * sellers, one figure per hand and week with the shop's cash taken off, what stops a carrier, and our monthly fee. The doors, the
 * counter and the permission's two members of staff are tested over the wire (test/carriers-sell.e2e-spec.ts).
 */
const DAY = 86_400_000;
/** A Wednesday. */
const WED = Date.parse('2026-12-16T10:00:00Z');
const NILE = { entityId: 'nile', did: 'did:glos:nile', name: 'Nile Parcels', kind: 'partner', jurisdiction: 'UG', currency: 'UGX', status: 'active' };
const LAKE = { entityId: 'lake', did: 'did:glos:lake', name: 'Lake Couriers', kind: 'partner', jurisdiction: 'UG', currency: 'UGX', status: 'active' };
const OURS = { entityId: 'sbg-ke', did: 'did:glos:ke', name: 'SeeBuyGet Kenya', kind: 'sister', jurisdiction: 'KE', currency: 'KES', status: 'active', record: { legalName: 'SeeBuyGet Kenya Ltd', registeredAddress: { line1: 'Moi Avenue 1', city: 'Nairobi', country: 'KE' }, taxRegistrations: [{ kind: 'vat', number: 'P0512' }] } };
const SHOP = 'did:glos:shop-kampala';
const DRIVER = 'did:glos:driver-1';
const row = (n: number) => ({ S: n, M: n * 2, L: n * 3, HEAVY: n * 6 });
const INPUT = { near: row(1500), far: row(2500), pays: { takeIn: 200, handover: 90, shelving: 150, release: 150, bagLoad: 60 } };

function aWorld(numbers?: unknown) {
  const list = [NILE, LAKE, OURS].map((e) => ({ ...e })) as Array<Record<string, unknown> & { entityId: string; amounts?: Record<string, number>; jurisdiction: string }>;
  const lapsed = new Set<string>();
  const country = { level: 'matched' };
  const told: Array<{ did: string; title: string; body: string }> = [];
  const entities = {
    find: (id: string) => list.find((e) => e.entityId === id),
    get: (id: string) => list.find((e) => e.entityId === id) ?? (() => { throw new Error('none'); })(),
    partnerFor: () => undefined,
    amountsFor: (id?: string) => ({ currency: list.find((e) => e.entityId === id)?.currency ?? 'KES', labourFee: 0, handoverFee: 0, shelvingFee: 0, releaseFee: 0, toteLoadFee: 0, ...(list.find((e) => e.entityId === id)?.amounts ?? {}) }),
    setAmounts: (id: string, a: Record<string, number>) => void (list.find((e) => e.entityId === id)!.amounts = a),
    lapsesFor: () => [...lapsed].map((entityId) => ({ entityId })),
    activate: () => undefined,
    setCarrier: () => undefined,
    list: () => list,
    setHold: (id: string, hold: { reason: string } | undefined, by: { name: string }, _note?: string, now = Date.now()) => void (list.find((e) => e.entityId === id)!.hold = hold ? { at: new Date(now).toISOString(), by: by.name, reason: hold.reason } : undefined),
  };
  /** Booked in the Send app with a carrier, and not handed in yet. */
  const booked: Array<{ parcelId: string; carrier: string; senderDid?: string }> = [];
  const presence = { resolve: (c: string) => ({ level: c === 'UG' ? country.level : 'established' }) };
  const notices = { notify: async (did: string, n: { title: string; body: string }) => void told.push({ did, title: n.title, body: n.body }) };
  const posted: Array<{ entityId: string; kind: string; lines: Array<{ code: string; amount: number }> }> = [];
  const books = { post: (e: (typeof posted)[number]) => (posted.push(e), { entryId: `je_${posted.length}` }), entry: () => ({ currency: 'KES' }) };
  const ledger = new PartnerLedgerService(presence as never, entities as never);
  const permits = new CarrierPermitService(entities as never, presence as never, undefined, { membersPage: () => ({ joined: 1 }) } as never, notices as never, ledger);
  const fees = new CarrierFeeService(entities as never, permits, books as never, { convert: (n: number) => n / 30 } as never, notices as never);
  const agents = { get: (did: string) => ({ did, shopName: 'Nakasero Shop' }), entityIdOrNone: () => undefined, countryOf: () => 'UG' };
  const drivers = { get: (did: string) => ({ did, displayName: 'Okello' }), payeeOrNone: (id: string) => ({ payeeDid: id }), countryOfWork: () => 'UG' };
  const weeks = new CarrierSettleService(ledger, permits, fees, { registerCarrierDesk: () => undefined, bookedWith: (id: string) => booked.filter((b) => b.carrier === id) } as never, entities as never, agents as never, {} as never, drivers as never, {} as never, numbers as never, notices as never);
  const gate = new WalletGateService({} as never, agents as never, { publish: async () => undefined } as never, books as never, entities as never, {} as never, drivers as never, ledger);
  const give = (id: string, terms: { feePct?: number; arrivals?: boolean; feeEntityId?: string } = {}, at = WED - 30 * DAY) => {
    permits.setPrices(id, INPUT, 'Chantal', at);
    permits.ask(id, true, 'Chantal', at);
    permits.putForward(id, { feePct: terms.feePct ?? 5, arrivals: terms.arrivals ?? false, ...(terms.feeEntityId ? { feeEntityId: terms.feeEntityId } : {}) }, { name: 'Ada', key: 'a' }, at);
    permits.decide(id, true, undefined, { name: 'Ben', key: 'b' }, at);
  };
  const parcel = (parcelId: string, entityId: string, price: number, more: Record<string, unknown> = {}) => ({ parcelId, originAgentDid: SHOP, acceptedAt: new Date(WED).toISOString(), carrier: { entityId, name: entityId, price, currency: 'UGX', paid: 'cash', ...more } }) as never;
  const heldTold: Array<{ entityId: string; on: boolean; reason?: string }> = [];
  const holds = new PartnerHoldService(entities as never, { tellHold: (entityId: string, c: { on: boolean; reason?: string }) => void heldTold.push({ entityId, on: c.on, ...(c.reason ? { reason: c.reason } : {}) }) } as never, weeks);
  return { list, lapsed, country, told, posted, ledger, permits, fees, weeks, gate, give, parcel, booked, holds, heldTold };
}

describe('who pays each step of a parcel a carrier sold', () => {
  it('a hand-over of parcels of two carriers and of one of ours: each carrier its own, by its own list; the rest as before', () => {
    const w = aWorld();
    w.give('nile');
    w.give('lake');
    w.gate.payLabour(SHOP, 40, 'MAN-1', 'manifest', undefined, 'handover', ['nile', 'nile', 'lake', undefined]);
    const owed = (id: string) => w.ledger.openCarrierLines({ carrierEntityId: id }).map((l) => [l.work, l.amount, l.carrier]);
    // Its list says 90 for a hand-over sheet: half of it for two of the four, a quarter for one.
    expect(owed('nile')).toEqual([['handover', 45, true]]);
    expect(owed('lake')).toEqual([['handover', 22.5, true]]);
    // Nothing of ours is booked for the fourth, where no company of ours works and nobody promised it.
    expect(w.posted).toEqual([]);
  });

  it('a driver’s road is shared by the bag’s parcels, and a hub’s sort is the seller’s; nothing of either is ours', () => {
    const w = aWorld();
    w.give('nile');
    w.gate.driverPayout(DRIVER, 1200, { work: 'road', reference: 'BAG-1', sellers: ['nile', 'nile', undefined, undefined] });
    w.gate.sortLabour('mdp-1', 80, 'P-1', undefined, 'nile', 'UG');
    expect(w.ledger.openCarrierLines({ carrierEntityId: 'nile' }).map((l) => [l.payeeId, l.payeeKind, l.work, l.amount])).toEqual([
      [DRIVER, 'driver', 'road', 600],
      ['mdp-1', 'hub', 'sort', 80],
    ]);
    expect(w.posted).toEqual([]);
  });

  it('a step undone comes off the carrier’s record, and is never booked back at a company of ours', () => {
    const w = aWorld();
    w.give('nile');
    w.gate.payLabour(SHOP, 200, 'P-1', 'parcel', 'nile', 'take_in');
    expect(w.gate.clawbackLabour(SHOP, 200, 'P-1', 'nile', 'take_in')).not.toBeNull();
    // …once, not twice.
    expect(w.gate.clawbackLabour(SHOP, 200, 'P-1', 'nile', 'take_in')).toBeNull();
    expect(sumOf(w.ledger.openCarrierLines({ carrierEntityId: 'nile' }))).toMatchObject({ amount: 0, steps: 0 });
    expect(w.posted).toEqual([]);
  });

  it('what it sold stays its own to pay after its permission was taken back, and when its country is no longer only matched', () => {
    const w = aWorld();
    w.give('nile');
    w.permits.end('nile', 'Its policy was withdrawn', { name: 'Ada', key: 'a' }, WED);
    w.country.level = 'partnered';
    w.gate.payLabour(SHOP, 150, 'P-1', 'parcel', 'nile', 'release');
    expect(w.ledger.openCarrierLines({ carrierEntityId: 'nile' })).toHaveLength(1);
  });

  it('the one that does the work on our own parcels in a country: one per country, and it is owed nothing by nobody', () => {
    const w = aWorld();
    w.give('nile', { arrivals: true });
    expect(w.permits.arrivalsIn('UG')?.entityId).toBe('nile');
    w.give('lake', { arrivals: true });
    expect(w.permits.arrivalsIn('UG')?.entityId).toBe('lake');
    expect(w.permits.termsOf('nile')).toMatchObject({ arrivals: false });
    // A company of ours sold it: the carrier pays the shop, and that company owes the carrier for it.
    w.gate.payLabour(SHOP, 150, 'P-9', 'parcel', 'sbg-ke', 'release');
    expect(w.ledger.openCarrierLines({ carrierEntityId: 'lake' })).toEqual([expect.objectContaining({ payeeId: SHOP, amount: 150, boughtBy: [{ entityId: 'sbg-ke', amount: 150 }] })]);
  });
});

describe('where a sender pays the carrier itself (2026-12-26)', () => {
  const HOUR = 3_600_000;
  const CODE = 'WALLET:NILE:0772000111';
  const aCarrier = () => {
    const w = aWorld();
    w.give('nile');
    w.told.length = 0;
    return { ...w, shows: (ms: number) => w.permits.straightOf('nile', ms) };
  };

  it('the first one is shown at once; its prices are saved without touching it, and the counter reads it with them', () => {
    const w = aCarrier();
    expect(w.shows(WED)).toEqual({});
    w.permits.setPayWay('nile', { payTo: '  Till 4455 ' }, 'Chantal', WED);
    expect(w.shows(WED)).toEqual({ payTo: 'Till 4455' });
    expect(w.told).toEqual([]);
    w.permits.setPrices('nile', INPUT, 'Chantal', WED);
    expect(w.permits.pricesView('nile').payWay).toEqual({ payTo: 'Till 4455', setAt: new Date(WED).toISOString(), setBy: 'Chantal' });
    expect(w.weeks.choicesFor(SHOP, 'UG', undefined, WED).find((c) => c.entityId === 'nile')).toMatchObject({ payTo: 'Till 4455' });
  });

  it('a change waits a day at every counter and its people are told at once; the day over, it is shown by itself', () => {
    const w = aCarrier();
    w.permits.setPayWay('nile', { payTo: 'Till 4455' }, 'Chantal', WED);
    const until = new Date(WED + 25 * HOUR).toISOString();
    const view = w.permits.setPayWay('nile', { code: CODE }, 'Somebody', WED + HOUR);
    expect(view.payWay).toMatchObject({ payTo: 'Till 4455', code: CODE, setBy: 'Somebody', pausedUntil: until });
    expect(w.told).toEqual([{ did: NILE.did, title: 'Somebody changed where senders pay you', body: expect.stringMatching(/from 17 Dec 2026, 14:00\. Until then senders pay in cash/) }]);
    // Neither the new code nor the old number: cash only.
    expect(w.shows(WED + 24 * HOUR)).toEqual({ payPausedUntil: until });
    expect(w.shows(WED + 25 * HOUR)).toEqual({ payTo: 'Till 4455', payCode: CODE });
    // Our staff read the same on the company's record; the company's own page of its permission does not carry it twice.
    expect(w.permits.viewFor('nile', { staffKey: 'a' }, WED + 2 * HOUR).payWay).toMatchObject({ code: CODE, pausedUntil: until });
    expect(w.permits.viewFor('nile', 'company', WED + 2 * HOUR).payWay).toBeUndefined();
  });

  it('put back to what the shops showed: at once, whoever changed it — and changing it again while it waits does not shorten the wait', () => {
    const w = aCarrier();
    w.permits.setPayWay('nile', { payTo: 'Till 4455' }, 'Chantal', WED);
    w.permits.setPayWay('nile', { payTo: 'Till 9999' }, 'Thief', WED + HOUR);
    w.permits.setPayWay('nile', { payTo: 'Till 8888' }, 'Thief', WED + 2 * HOUR);
    expect(w.shows(WED + 25.5 * HOUR)).toEqual({ payPausedUntil: new Date(WED + 26 * HOUR).toISOString() });
    w.permits.setPayWay('nile', { payTo: 'Till 4455' }, 'Chantal', WED + 3 * HOUR);
    expect(w.shows(WED + 3 * HOUR)).toEqual({ payTo: 'Till 4455' });
    expect(w.told).toHaveLength(2);
  });

  it('taken off, senders pay in cash at once; another one after that is a change like any other', () => {
    const w = aCarrier();
    w.permits.setPayWay('nile', { payTo: 'Till 4455', code: CODE }, 'Chantal', WED);
    w.permits.setPayWay('nile', { payTo: '', code: '' }, 'Thief', WED + HOUR);
    expect(w.shows(WED + HOUR)).toEqual({});
    expect(w.told).toEqual([]);
    w.permits.setPayWay('nile', { payTo: 'Till 9999' }, 'Thief', WED + 2 * HOUR);
    expect(w.shows(WED + 3 * HOUR)).toHaveProperty('payPausedUntil');
    expect(w.told).toHaveLength(1);
  });

  it('a code for another country or one payment is refused, and nothing of what came with it is kept', () => {
    const w = aCarrier();
    expect(() => w.permits.setPayWay('nile', { payTo: 'Till 1', code: 'sbg:parcel:PUD-1' }, 'Chantal', WED)).toThrow(/not a way to pay you/);
    expect(w.shows(WED)).toEqual({});
    expect(() => w.permits.setPayWay('sbg-ke', { payTo: 'Till 1' }, 'Chantal', WED)).toThrow();
  });
});

describe('a carrier’s weeks', () => {
  const aWeek = () => {
    const w = aWorld();
    w.give('nile');
    return w;
  };

  it('one figure per hand: what it earned less the cash it holds — due when the Saturday is past, late a week after', () => {
    const w = aWeek();
    const hold = (id: string, amount: number, ms: number) => w.ledger.holdCash({ carrierEntityId: 'nile', payeeId: SHOP, amount, reference: id, country: 'UG' }, ms);
    hold('P-1', 1500, WED);
    w.ledger.oweCarriers({ country: 'UG', payeeId: SHOP, payeeKind: 'shop', amount: 200, reference: 'P-1', refType: 'parcel', step: 'labour', work: 'take_in' }, ['nile'], WED);
    w.ledger.oweCarriers({ country: 'UG', payeeId: DRIVER, payeeKind: 'driver', amount: 600, reference: 'BAG-1', refType: 'bag', step: 'haul', work: 'road' }, ['nile'], WED);
    // Still running.
    expect(w.weeks.accounts('nile', WED)).toMatchObject({ toPay: 0, cashOut: 1500 });
    const sunday = Date.parse('2026-12-20T00:00:00Z');
    const a = w.weeks.accounts('nile', sunday);
    expect(a).toMatchObject({ toPay: 600, toPayHands: 1, overdue: 0, overdueHands: 0 });
    // Past its day: the money that is late, and to how many — never the one read as the other.
    expect(w.weeks.accounts('nile', Date.parse('2026-12-27T00:00:00Z'))).toMatchObject({ toPay: 600, overdue: 600, overdueHands: 1 });
    expect(a.hands.find((h) => h.payeeId === SHOP)).toMatchObject({ due: { amount: -1300, earned: 200, cash: 1500, steps: 1 }, payBy: '2026-12-26', overdue: false });
    expect(a.hands.find((h) => h.payeeId === DRIVER)).toMatchObject({ name: 'Okello', due: { amount: 600 }, payBy: '2026-12-26', stopsOn: '2027-01-03' });
    // The last day to pay is still in time; the day after is late; a week after that it takes no new parcel.
    expect(w.weeks.lateOf('nile', Date.parse('2026-12-26T23:00:00Z')).overdueHands).toBe(0);
    expect(w.weeks.lateOf('nile', Date.parse('2026-12-27T00:00:00Z'))).toMatchObject({ overdue: 600, overdueHands: 1 });
    expect(w.permits.standing('nile', Date.parse('2027-01-02T23:00:00Z')).pauses).toEqual([]);
    expect(w.permits.standing('nile', Date.parse('2027-01-03T00:00:00Z')).pauses).toEqual(['unpaid']);
    expect(w.permits.sellingIn('UG', undefined, Date.parse('2027-01-03T00:00:00Z'))).toEqual([]);
    // The shop that keeps the carrier's cash past the day takes no more of it — and is told once.
    expect(w.weeks.choicesFor(SHOP, 'UG', undefined, Date.parse('2026-12-27T00:00:00Z'))[0]).toMatchObject({ youHold: 1300, cashStop: 'overdue' });
    w.told.length = 0;
    w.weeks.look(sunday);
    w.weeks.look(sunday + 3_600_000);
    expect(w.told).toEqual([
      { did: 'did:glos:nile', title: 'Pay UGX 600 by 2026-12-26', body: expect.stringContaining('to be paid: 1.') },
      { did: SHOP, title: 'Hand over UGX 1,300 to Nile Parcels', body: expect.stringContaining('by 2026-12-26') },
    ]);
  });

  it('2026-12-29 — a week to be paid and nowhere to send it: the driver is asked where, and the carrier reads when it was', () => {
    const asked = new Map<string, string>();
    const set = new Map<string, string>();
    const calls: Array<[string, string, string]> = [];
    const w = aWorld({
      noneSet: (id: string) => !set.has(id),
      saidWhereAt: (id: string) => set.get(id),
      shownToCarrier: (id: string) => (set.has(id) ? '+256700000001' : undefined),
      askedAt: (id: string) => asked.get(id),
      askFor: (h: { payeeId: string }, by: { name: string }, amount: { en: string }, now: number) => (calls.push([h.payeeId, by.name, amount.en]), asked.set(h.payeeId, new Date(now).toISOString())),
    });
    w.give('nile');
    w.ledger.oweCarriers({ country: 'UG', payeeId: DRIVER, payeeKind: 'driver', amount: 600, reference: 'BAG-1', refType: 'bag', step: 'haul', work: 'road' }, ['nile'], WED);
    // This week still runs: nobody is asked yet.
    w.weeks.look(WED + 3_600_000);
    expect(calls).toEqual([]);
    const sunday = Date.parse('2026-12-20T00:00:00Z');
    w.weeks.look(sunday);
    expect(calls).toEqual([[DRIVER, 'Nile Parcels', 'UGX 600']]);
    expect(w.weeks.accounts('nile', sunday).hands[0]).toMatchObject({ payeeId: DRIVER, numberAskedAt: '2026-12-20T00:00:00.000Z' });
    // Set: the number stands there, and nothing about asking; and nobody is asked again.
    set.set(DRIVER, new Date(sunday + 1_800_000).toISOString());
    w.weeks.look(sunday + 3_600_000);
    expect(calls).toHaveLength(1);
    const hand = w.weeks.accounts('nile', sunday + 3_600_000).hands[0];
    expect(hand).toMatchObject({ payOn: '+256700000001' });
    expect(hand).not.toHaveProperty('numberAskedAt');
  });

  describe('2026-12-29 (E14) — nobody is late with money that has nowhere to go', () => {
    const OTHER = 'did:glos:driver-2';
    const at = (d: string, time = '09:00') => Date.parse(`${d}T${time}:00Z`);
    const aHand = (known: Array<[string, string]> = []) => {
      const set = new Map(known);
      const asked = new Map<string, string>();
      const w = aWorld({
        noneSet: (id: string) => !set.has(id),
        saidWhereAt: (id: string) => set.get(id),
        shownToCarrier: (id: string) => (set.has(id) ? '+256700000001' : undefined),
        askedAt: (id: string) => asked.get(id),
        askFor: (h: { payeeId: string }, _by: unknown, _amount: unknown, now: number) => void asked.set(h.payeeId, new Date(now).toISOString()),
      });
      w.give('nile');
      const owe = (payeeId: string, amount: number, ms = WED) => w.ledger.oweCarriers({ country: 'UG', payeeId, payeeKind: 'driver', amount, reference: `BAG-${payeeId.slice(-1)}-${ms}`, refType: 'bag', step: 'haul', work: 'road' }, ['nile'], ms);
      return { w, set, asked, owe };
    };
    const titles = (w: ReturnType<typeof aWorld>) => w.told.filter((n) => n.did === 'did:glos:nile').map((n) => n.title);

    it('none said: owed on every list, with no day to pay, never late, and the carrier keeps selling', () => {
      const { w, owe } = aHand();
      owe(DRIVER, 600);
      const march = at('2027-03-01');
      const a = w.weeks.accounts('nile', march);
      expect(a).toMatchObject({ toPay: 600, toPayHands: 1, overdue: 0, overdueHands: 0 });
      expect(a.hands[0]).toMatchObject({ waitsForNumber: true, overdue: false });
      expect([a.hands[0].payBy, a.hands[0].stopsOn]).toEqual([undefined, undefined]);
      // The driver reads the same of its own money.
      expect(w.weeks.mine([DRIVER], march).items[0]).toMatchObject({ due: { amount: 600 }, waitsForNumber: true, overdue: false });
      expect(w.weeks.lateOf('nile', march)).toMatchObject({ overdue: 0, overdueHands: 0 });
      expect(w.permits.standing('nile', march).pauses).toEqual([]);
    });

    it('said later: the days this country gives run from that day, and then it is late, and stops, as for everybody', () => {
      const { w, set, owe } = aHand();
      owe(DRIVER, 600);
      set.set(DRIVER, '2027-01-10T15:00:00.000Z');
      const hand = w.weeks.accounts('nile', at('2027-01-10', '16:00')).hands[0];
      expect(hand).toMatchObject({ payBy: '2027-01-17', overdue: false, stopsOn: '2027-01-25', payOn: '+256700000001' });
      expect(hand).not.toHaveProperty('waitsForNumber');
      expect(w.weeks.lateOf('nile', at('2027-01-17', '23:00')).overdueHands).toBe(0);
      expect(w.weeks.lateOf('nile', at('2027-01-18', '00:00'))).toMatchObject({ overdue: 600, overdueHands: 1 });
      expect(w.permits.standing('nile', at('2027-01-24')).pauses).toEqual([]);
      expect(w.permits.standing('nile', at('2027-01-25')).pauses).toEqual(['unpaid']);
    });

    it('said before the week was over: its Saturday counts, as before — and one who said nothing excuses nobody else', () => {
      const { w, owe } = aHand([[OTHER, '2026-12-01T09:00:00.000Z']]);
      owe(DRIVER, 600);
      owe(OTHER, 400);
      const a = w.weeks.accounts('nile', at('2026-12-27'));
      expect(a).toMatchObject({ toPay: 1000, overdue: 400, overdueHands: 1 });
      expect(a.hands.find((h) => h.payeeId === OTHER)).toMatchObject({ payBy: '2026-12-26', overdue: true, stopsOn: '2027-01-03' });
      expect(w.permits.standing('nile', at('2027-01-03')).pauses).toEqual(['unpaid']);
    });

    it('cash a shop holds for the carrier waits for no number: its day stays', () => {
      const { w } = aHand();
      w.ledger.holdCash({ carrierEntityId: 'nile', payeeId: SHOP, amount: 1500, reference: 'GLOS-9', country: 'UG' }, WED);
      const shop = w.weeks.accounts('nile', at('2026-12-27')).hands.find((h) => h.payeeId === SHOP);
      expect(shop).toMatchObject({ due: { amount: -1500 }, payBy: '2026-12-26', overdue: true });
      expect(shop).not.toHaveProperty('waitsForNumber');
    });

    it('the carrier is told a day only for whom it can pay, and once more when somebody who was asked says where', () => {
      const { w, set, owe } = aHand([[OTHER, '2026-12-01T09:00:00.000Z']]);
      owe(DRIVER, 600);
      owe(OTHER, 400);
      w.told.length = 0;
      w.weeks.look(at('2026-12-20', '00:30'));
      expect(w.told).toEqual([{ did: 'did:glos:nile', title: 'Pay UGX 400 by 2026-12-26', body: expect.stringContaining('Not said yet where they want their money: 1.') }]);
      set.set(DRIVER, '2026-12-22T09:00:00.000Z');
      w.weeks.look(at('2026-12-22', '09:30'));
      w.weeks.look(at('2026-12-22', '10:30'));
      expect(titles(w)).toEqual(['Pay UGX 400 by 2026-12-26', 'You can send UGX 600 now: pay it by 2026-12-29']);
      expect(w.told[1].body).toContain('Okello');
    });

    it('nobody said where: the week is told without a day, and nothing late follows it', () => {
      const { w, owe } = aHand();
      owe(DRIVER, 600);
      w.told.length = 0;
      w.weeks.look(at('2026-12-20', '00:30'));
      w.weeks.look(at('2026-12-26'));
      expect(titles(w)).toEqual(['UGX 600 waits until they say where they want it']);
      w.weeks.look(at('2027-01-05'));
      expect(titles(w).filter((x) => /late|no new trips/.test(x))).toEqual([]);
    });
  });

  it('2026-12-27 — a country that takes no cash at its counters: none for a carrier that is paid itself, and still for one with no way to be', () => {
    const w = aWeek();
    const nile = () => w.weeks.choicesFor(SHOP, 'UG', undefined, WED).find((c) => c.entityId === 'nile')!;
    try {
      useCountryRuleBook(ruleBookOf({ UG: { counter_cash: { on: false } } }));
      expect(nile()).not.toHaveProperty('cashStop');
      w.permits.setPayWay('nile', { payTo: 'Till 4455' }, 'Chantal', WED);
      expect(nile()).toMatchObject({ payTo: 'Till 4455', cashStop: 'country' });
      useCountryRuleBook(ruleBookOf({ KE: { counter_cash: { on: false } } }));
      expect(nile()).not.toHaveProperty('cashStop');
    } finally {
      useCountryRuleBook(undefined);
    }
  });

  it('“paid” buys no time where nothing came: a week after the no without a new word, no new parcel — until it is said paid again', () => {
    const w = aWeek();
    w.ledger.oweCarriers({ country: 'UG', payeeId: DRIVER, payeeKind: 'driver', amount: 600, reference: 'BAG-1', refType: 'bag', step: 'haul', work: 'road' }, ['nile'], WED);
    const at = (d: string) => Date.parse(`${d}T09:00:00Z`);
    // Late already, and stopped; its word that it paid lets it sell again.
    expect(w.permits.standing('nile', at('2027-01-04')).pauses).toEqual(['unpaid']);
    const s = w.weeks.sayPaid('carrier', 'nile', DRIVER, { way: 'phone', reference: 'MP1', expected: 600 }, 'Chantal', at('2027-01-04'));
    expect(w.permits.standing('nile', at('2027-01-04')).pauses).toEqual([]);
    expect(w.weeks.answer('hand', { payeeIds: [DRIVER] }, s.settlementId, false, 'Nothing came', DRIVER, at('2027-01-05')).stopsOn).toBe('2027-01-12');
    expect(w.permits.standing('nile', at('2027-01-11')).pauses).toEqual([]);
    expect(w.permits.standing('nile', at('2027-01-12')).pauses).toEqual(['unpaid']);
    w.told.length = 0;
    w.weeks.look(at('2027-01-11'));
    expect(w.told).toEqual([]);
    w.weeks.look(at('2027-01-12'));
    w.weeks.look(at('2027-01-13'));
    expect(w.told).toEqual([{ did: 'did:glos:nile', title: 'Your company sells no new trips until UGX 600 is paid', body: expect.any(String) }]);
    expect(w.weeks.sayAgain('carrier', { carrierEntityId: 'nile' }, s.settlementId, { way: 'phone', reference: 'MP2' }, 'Chantal', at('2027-01-13')).stopsOn).toBeUndefined();
    expect(w.permits.standing('nile', at('2027-01-13')).pauses).toEqual([]);
  });

  it('paid by the figure on the screen, with the reference; a no opens it again, a week of silence lets it stand', () => {
    const w = aWeek();
    const owe = (reference: string, amount: number, ms: number) => w.ledger.oweCarriers({ country: 'UG', payeeId: DRIVER, payeeKind: 'driver', amount, reference, refType: 'bag', step: 'haul', work: 'road' }, ['nile'], ms);
    owe('BAG-1', 600, WED);
    const sunday = Date.parse('2026-12-20T09:00:00Z');
    owe('BAG-2', 400, sunday);
    const pay = (expected: number, more: Record<string, unknown> = {}) => w.weeks.sayPaid('carrier', 'nile', DRIVER, { way: 'phone', reference: 'MP1', expected, ...more }, 'Chantal', sunday);
    expect(() => pay(1000)).toThrow('The amount changed while you looked: it is UGX 600 now');
    expect(() => pay(600, { reference: ' ' })).toThrow('Give the reference of the payment');
    expect(() => w.weeks.sayPaid('hand', 'nile', DRIVER, { way: 'cash', expected: 600 }, 'x', sunday)).toThrow('There is nothing to pay now');
    const s = pay(600);
    expect(s).toMatchObject({ state: 'said', steps: 1, amount: 600, firstDay: '2026-12-16' });
    // The week it did not cover is still open; the one it did is not asked twice.
    expect(w.weeks.accounts('nile', sunday).hands[0]).toMatchObject({ due: { amount: 0 }, running: { amount: 400 }, open: { settlementId: s.settlementId } });
    expect(() => pay(600)).toThrow('There is nothing to pay between you');
    expect(() => w.weeks.answer('hand', { payeeIds: ['did:glos:else'] }, s.settlementId, true, undefined, 'x', sunday)).toThrow('There is no such payment');
    w.weeks.answer('hand', { payeeIds: [DRIVER] }, s.settlementId, false, 'Nothing came', DRIVER, sunday);
    expect(w.ledger.openCarrierLines({ carrierEntityId: 'nile' }).map((l) => l.reference)).toEqual(['BAG-2']);
    expect(w.weeks.lateOf('nile', sunday).notReceived).toBe(1);
    w.weeks.sayAgain('carrier', { carrierEntityId: 'nile' }, s.settlementId, { way: 'bank', reference: 'TRX2' }, 'Chantal', sunday);
    const mine = () => w.weeks.mine([DRIVER], sunday + 8 * DAY).history[0];
    expect(mine()).toMatchObject({ state: 'silent', way: 'bank', reference: 'TRX2' });
    // Silence is no yes: it can still be said that it never came. A yes ends it.
    expect(w.weeks.answer('hand', { payeeIds: [DRIVER] }, s.settlementId, false, undefined, DRIVER, sunday + 8 * DAY).state).toBe('not_received');
    expect(w.weeks.answer('hand', { payeeIds: [DRIVER] }, s.settlementId, true, undefined, DRIVER, sunday + 9 * DAY).state).toBe('received');
    expect(() => w.weeks.answer('hand', { payeeIds: [DRIVER] }, s.settlementId, false, undefined, DRIVER, sunday + 9 * DAY)).toThrow('answered already');
    expect(stateOf({ state: 'said', saidAt: new Date(sunday).toISOString() }, sunday + 7 * DAY - 1)).toBe('said');
  });
});

describe('what stops a carrier by itself', () => {
  it('a licence or policy that lapsed, its country no longer only matched, no prices — and each says which', () => {
    const w = aWorld();
    w.give('nile');
    expect(w.permits.standing('nile')).toEqual({ given: true, pauses: [] });
    w.lapsed.add('nile');
    w.country.level = 'established';
    expect(w.permits.standing('nile').pauses).toEqual(['paper', 'country']);
    expect(w.permits.viewFor('nile', 'company')).toMatchObject({ state: 'given', sells: false, pauses: ['paper', 'country'] });
  });

  it('one member of staff puts it forward and another confirms; never the same one, and never without the company’s own yes', () => {
    const w = aWorld();
    expect(() => w.permits.putForward('nile', { feePct: 5, arrivals: false }, { name: 'Ada', key: 'a' })).toThrow('Nile Parcels is not ready yet: 2 things are missing');
    // Its lowest price never lies under what its own shops earn on one parcel.
    expect(() => w.permits.setPrices('nile', { ...INPUT, near: { ...INPUT.near, S: 1 } }, 'Chantal')).toThrow('You would pay out');
    w.permits.setPrices('nile', INPUT, 'Chantal');
    w.permits.ask('nile', true, 'Chantal');
    expect(() => w.permits.putForward('nile', { feePct: 51, arrivals: false }, { name: 'Ada', key: 'a' })).toThrow('from 0 to 50');
    w.permits.putForward('nile', { feePct: 5, arrivals: false }, { name: 'Ada', key: 'a' });
    expect(() => w.permits.decide('nile', true, undefined, { name: 'Ada', key: 'a' })).toThrow('a different member of staff confirms it');
    expect(() => w.permits.decide('nile', false, ' ', { name: 'Ada', key: 'a' })).toThrow('Say why not');
    expect(w.permits.standing('nile').given).toBe(false);
    w.permits.decide('nile', true, undefined, { name: 'Ben', key: 'b' });
    // A change to the terms takes two again, and leaves it selling meanwhile.
    w.permits.putForward('nile', { feePct: 7, arrivals: false }, { name: 'Ben', key: 'b' });
    expect(w.permits.termsOf('nile')?.feePct).toBe(5);
    expect(w.permits.sellingIn('UG').map((e) => e.name)).toEqual(['Nile Parcels']);
    w.permits.decide('nile', true, undefined, { name: 'Ada', key: 'a' });
    expect(w.permits.termsOf('nile')?.feePct).toBe(7);
  });

  it('a new price is for parcels taken in from then on: one kept with no signal since before is at the price of then', () => {
    const w = aWorld();
    w.give('nile');
    w.permits.setPrices('nile', { ...INPUT, near: row(1800) }, 'Chantal', WED);
    expect(w.permits.priceFor('nile', 'S', true)).toBe(1800);
    expect(w.permits.priceFor('nile', 'S', true, new Date(WED - 3_600_000).toISOString())).toBe(1500);
  });
});

describe('“paid” that buys no time (2026-12-26)', () => {
  const at = (d: string) => Date.parse(`${d}T09:00:00Z`);
  const world = () => {
    const w = aWorld();
    w.give('nile');
    const owe = (hand: string, reference: string, ms: number) => w.ledger.oweCarriers({ country: 'UG', payeeId: hand, payeeKind: 'driver', amount: 600, reference, refType: 'bag', step: 'haul', work: 'road' }, ['nile'], ms);
    const pay = (hand: string, reference: string, ms: number) => w.weeks.sayPaid('carrier', 'nile', hand, { way: 'phone', reference, expected: 600 }, 'Chantal', ms).settlementId;
    const no = (hand: string, id: string, ms: number) => w.weeks.answer('hand', { payeeIds: [hand] }, id, false, 'Nothing came', hand, ms);
    const pauses = (ms: number) => w.permits.standing('nile', ms).pauses;
    return { w, owe, pay, no, pauses };
  };

  it('denied, said again and denied again: no new parcel from that moment, told once, and a third “paid” does not start it', () => {
    const { w, owe, pay, no, pauses } = world();
    owe(DRIVER, 'BAG-1', WED);
    const id = pay(DRIVER, 'MP1', at('2026-12-21'));
    no(DRIVER, id, at('2026-12-21'));
    // One no: a week to put it right, as before — a payment can take a day, and a number can be typed wrong.
    expect(pauses(at('2026-12-22'))).toEqual([]);
    expect(w.weeks.staffWaiting(at('2026-12-22'))).toEqual([]);
    w.weeks.sayAgain('carrier', { carrierEntityId: 'nile' }, id, { way: 'phone', reference: 'MP2' }, 'Chantal', at('2026-12-22'));
    expect(pauses(at('2026-12-22'))).toEqual([]);
    w.told.length = 0;
    no(DRIVER, id, at('2026-12-23'));
    expect(pauses(at('2026-12-23'))).toEqual(['denied']);
    expect(w.permits.sellingIn('UG', undefined, at('2026-12-23'))).toEqual([]);
    expect(w.told).toEqual([{ did: 'did:glos:nile', title: 'Okello did not get UGX 600', body: expect.stringContaining('sells no new trips until it came') }]);
    w.weeks.sayAgain('carrier', { carrierEntityId: 'nile' }, id, { way: 'phone', reference: 'MP3' }, 'Chantal', at('2026-12-24'));
    expect(pauses(at('2026-12-24'))).toEqual(['denied']);
    // Nor is it told a week later that saying “paid” starts it.
    w.told.length = 0;
    w.weeks.look(at('2027-01-04'));
    expect(w.told.map((t) => t.title).filter((t) => t.includes('sells no new trips'))).toEqual([]);
    // Our staff read it once, and again only when something new was denied.
    expect(w.weeks.staffWaiting(at('2026-12-24')).map((s) => [s.entityId, s.country])).toEqual([['nile', 'UG']]);
    // The money came after all: the driver says so, and it sells again.
    w.weeks.answer('hand', { payeeIds: [DRIVER] }, id, true, undefined, DRIVER, at('2026-12-25'));
    expect(pauses(at('2026-12-25'))).toEqual([]);
  });

  it('three hands within a month say it never came: stopped at the third; two do not stop it, nor three spread over more than a month', () => {
    const three = (days: string[]) => {
      const { owe, pay, no, pauses } = world();
      days.forEach((day, i) => {
        const hand = `did:glos:hand-${i}`;
        owe(hand, `BAG-${i}`, WED);
        no(hand, pay(hand, `MP${i}`, at(day)), at(day));
      });
      return pauses(at(days[days.length - 1])).includes('denied');
    };
    expect(three(['2026-12-21', '2026-12-22'])).toBe(false);
    expect(three(['2026-12-21', '2026-12-22', '2026-12-23'])).toBe(true);
    expect(three(['2026-12-21', '2026-12-22', '2027-01-25'])).toBe(false);
  });

  it('the proof seen by our staff: the payment stands, both sides read why, and it sells again — never for one nobody denied', () => {
    const { w, owe, pay, no, pauses } = world();
    owe(DRIVER, 'BAG-1', WED);
    const id = pay(DRIVER, 'MP1', at('2026-12-21'));
    expect(() => w.weeks.prove('nile', id, 'The statement of its bank', 'Ada', at('2026-12-21'))).toThrow('Only a payment that the other side says did not come');
    no(DRIVER, id, at('2026-12-21'));
    w.weeks.sayAgain('carrier', { carrierEntityId: 'nile' }, id, { way: 'phone', reference: 'MP2' }, 'Chantal', at('2026-12-22'));
    no(DRIVER, id, at('2026-12-22'));
    expect(pauses(at('2026-12-22'))).toEqual(['denied']);
    expect(() => w.weeks.prove('lake', id, 'The statement of its bank', 'Ada', at('2026-12-22'))).toThrow('There is no such payment');
    w.told.length = 0;
    expect(w.weeks.prove('nile', id, 'The statement of its bank shows it', 'Ada', at('2026-12-22'))).toMatchObject({ state: 'proven' });
    expect(pauses(at('2026-12-22'))).toEqual([]);
    expect(w.told).toEqual([
      { did: 'did:glos:nile', title: 'SeeBuyGet saw the proof that you paid Okello UGX 600', body: 'SeeBuyGet staff wrote: “The statement of its bank shows it”' },
      { did: DRIVER, title: 'SeeBuyGet saw the proof that Nile Parcels paid you UGX 600', body: 'SeeBuyGet staff wrote: “The statement of its bank shows it”' },
    ]);
    // It is over: it cannot be denied once more, and nobody of staff is named to either side.
    expect(() => no(DRIVER, id, at('2026-12-23'))).toThrow('answered already');
    expect(JSON.stringify(w.weeks.mine([DRIVER], at('2026-12-23')))).not.toContain('Ada');
    expect(JSON.stringify(w.weeks.accounts('nile', at('2026-12-23')))).not.toContain('Ada');
  });
});

describe('a partner put on hold by our staff (2026-12-26)', () => {
  it('no new parcel from that moment, with why; everything it owes stays; lifted by one of staff, and nothing else changed', () => {
    const w = aWorld();
    w.give('nile');
    w.give('lake');
    expect(() => w.holds.hold('sbg-ke', 'Not a partner at all', 'Ada', WED)).toThrow('There is no such partner');
    expect(w.holds.hold('nile', '  Three shops wrote to us ', 'Ada', WED)).toMatchObject({ held: true, by: 'Ada', reason: 'Three shops wrote to us' });
    expect(w.heldTold).toEqual([{ entityId: 'nile', on: true, reason: 'Three shops wrote to us' }]);
    expect(w.permits.standing('nile', WED)).toEqual({ given: true, pauses: ['hold'] });
    // That one alone: the other carrier of the country goes on.
    expect(w.permits.sellingIn('UG', undefined, WED).map((e) => e.name)).toEqual(['Lake Couriers']);
    expect(() => w.holds.hold('nile', 'Another reason here', 'Ben', WED)).toThrow('Nile Parcels is on hold already');
    expect(w.permits.viewFor('nile', 'company', WED)).toMatchObject({ state: 'given', sells: false, heldReason: 'Three shops wrote to us' });
    // While it is on hold its terms are not changed.
    expect(() => w.permits.putForward('nile', { feePct: 7, arrivals: false }, { name: 'Ada', key: 'a' }, WED)).toThrow('lift the hold first');
    // What its parcels cost others is still its to pay.
    w.gate.payLabour(SHOP, 150, 'P-1', 'parcel', 'nile', 'release');
    expect(w.ledger.openCarrierLines({ carrierEntityId: 'nile' })).toHaveLength(1);
    w.holds.lift('nile', undefined, 'Ben', WED + DAY);
    expect(w.permits.standing('nile', WED + DAY).pauses).toEqual([]);
    expect(() => w.holds.lift('nile', undefined, 'Ben', WED + DAY)).toThrow('Nile Parcels is not on hold');
    expect(w.permits.termsOf('nile')).toMatchObject({ feePct: 5 });
  });

  it('whoever booked with it and has not handed the parcel in is told at once, and once; told again only if it stops again', () => {
    const w = aWorld();
    w.give('nile');
    w.give('lake');
    w.booked.push({ parcelId: 'PUD-1', carrier: 'nile', senderDid: 'did:glos:sender' }, { parcelId: 'PUD-2', carrier: 'lake', senderDid: 'did:glos:other' });
    w.told.length = 0;
    w.holds.hold('nile', 'Three shops wrote to us', 'Ada', WED);
    w.weeks.look(WED);
    expect(w.told).toEqual([{ did: 'did:glos:sender', title: 'Nile Parcels takes no new parcels now', body: expect.stringContaining('Do not bring parcel PUD-1 to the shop') }]);
    w.holds.lift('nile', undefined, 'Ada', WED);
    expect(w.told).toHaveLength(1);
    w.holds.hold('nile', 'It happened once more', 'Ada', WED + DAY);
    expect(w.told).toHaveLength(2);
  });

  it('a hold is for now: after two weeks our staff are asked to look again, and every two weeks after', () => {
    const w = aWorld();
    w.give('nile');
    w.holds.hold('nile', 'Three shops wrote to us', 'Ada', WED);
    expect(w.holds.staffWaiting(WED + HOLD_LOOK_AGAIN_DAYS * DAY - 1)).toEqual([]);
    const once = w.holds.staffWaiting(WED + HOLD_LOOK_AGAIN_DAYS * DAY);
    expect(once).toEqual([expect.objectContaining({ entityId: 'nile', country: 'UG' })]);
    expect(w.holds.staffWaiting(WED + 20 * DAY)).toEqual(once);
    expect(w.holds.staffWaiting(WED + 28 * DAY)[0].id).not.toBe(once[0].id);
  });
});

describe('our fee to a carrier', () => {
  const JAN_2 = Date.parse('2027-01-02T09:00:00Z');

  it('a month’s trips on one invoice of the company named, in a series of its own; test parcels apart; paid by its reference', () => {
    const w = aWorld();
    w.give('nile', { feeEntityId: 'sbg-ke' });
    w.fees.sold(w.parcel('P-1', 'nile', 1500), 5, WED);
    w.fees.sold(w.parcel('P-2', 'nile', 2500), 5, WED);
    w.fees.sold(w.parcel('P-3', 'nile', 9000), 5, WED);
    w.fees.undone('P-3', WED);
    w.fees.sold({ ...(w.parcel('P-4', 'nile', 1000) as object), test: true } as never, 5, WED);
    expect(w.fees.issueDue(WED)).toEqual([]);
    const made = w.fees.issueDue(JAN_2);
    expect(made.map((i) => [i.test, i.amount, i.parcels, i.month, i.payBy, i.sellerName]).sort()).toEqual([
      [false, 200, 2, '2026-12', '2027-01-16', 'SeeBuyGet Kenya Ltd'],
      [true, 50, 1, '2026-12', '2027-01-16', 'SeeBuyGet Kenya Ltd'],
    ]);
    expect(w.fees.issueDue(JAN_2)).toEqual([]);
    // One that reached us after its month was invoiced goes on the next.
    w.fees.sold(w.parcel('P-5', 'nile', 2000), 5, JAN_2);
    expect(w.fees.viewFor('nile', JAN_2)).toMatchObject({ counting: 100, parcels: 1, unpaid: 200 });
    const real = made.find((i) => !i.test)!;
    expect(() => w.fees.markPaid('nile', made.find((i) => i.test)!.invoiceId, 'TRX', 'Ada', JAN_2)).toThrow('test invoice');
    expect(() => w.fees.markPaid('lake', real.invoiceId, 'TRX', 'Ada', JAN_2)).toThrow('No such invoice');
    expect(w.fees.markPaid('nile', real.invoiceId, 'TRX', 'Ada', JAN_2)).toMatchObject({ unpaid: 0 });
    expect(w.posted).toEqual([expect.objectContaining({ entityId: 'sbg-ke', kind: 'carrier-fee-paid', lines: [expect.objectContaining({ amount: 6.67 }), expect.objectContaining({ amount: -6.67 })] })]);
    expect(() => w.fees.markPaid('nile', real.invoiceId, 'TRX', 'Ada', JAN_2)).toThrow('marked as paid on 2027-01-02');
    const page = w.fees.html('nile', real.invoiceId);
    expect(page).toContain(real.number);
    expect(page).toContain('Nile Parcels');
    expect(page).toMatch(/reverse/i);
    expect(() => w.fees.html('lake', real.invoiceId)).toThrow('No such invoice');
  });

  it('it waits where no company of ours is named, and says so', () => {
    const w = aWorld();
    w.give('nile');
    w.fees.sold(w.parcel('P-1', 'nile', 1500), 5, WED);
    expect(w.fees.issueDue(JAN_2)).toEqual([]);
    expect(w.fees.viewFor('nile', JAN_2)).toMatchObject({ waiting: 75, waitsFor: 'no_company', invoices: [] });
  });
});
