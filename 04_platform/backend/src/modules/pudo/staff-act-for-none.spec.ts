import { CarriageContractController } from './carriage-contract.controller';
import { FleetOverflowController } from './fleet-overflow.controller';
import { FleetRosterController } from './fleet-roster.controller';
import { HubArrivalController } from './hub-arrival.controller';
import { SbgController } from './pudo.controller';

/**
 * 2026-12-09 — THE OWNER'S ANSWERS: SeeBuyGet staff act in nobody's name at these doors (the open questions, S1 S2 S4 S5).
 *  - S1 "staff cannot answer" a carrier's reservations for the sender;
 *  - S2 "the shop changes its own" settings;
 *  - S4 "the SeeBuyGet office doesn't receive bags" — nor sorts them, nor takes a store's arrival in on a hub's floor;
 *  - S5 "refuse staff acting for a company" — a fleet's plan, drivers, orders, contracts, loads split or rejoined, partners and
 *    orders handed on, and an import's every step.
 *
 * Each door is asked as staff, and must refuse by name — the reason staff read, never "not yours"; and as the company, shop or
 * hub itself, which must get past the refusal (whatever its own rules then say). Staff's reads beside them stay open. Every
 * service is a stand-in that answers anything: what is held here is who may knock, door by door.
 */

/** A stand-in for any service: every property and every call is itself, so nothing is refused but by the door. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const ANY: any = new Proxy(function stand() {}, {
  get: (_t, key) => (key === 'then' ? undefined : key === Symbol.toPrimitive ? () => 'x' : ANY),
  apply: () => ANY,
});

/** A controller with no constructor run: its own methods, and a stand-in for every service it reaches for. */
function bare<T extends object>(cls: { prototype: T }): T {
  const self = Object.create(cls.prototype) as T;
  return new Proxy(self, { get: (t, key) => (key in t ? (t as Record<string | symbol, unknown>)[key] : ANY) }) as T;
}

const FLEET = 'did:sbg:fleet-own';
const HUB_DID = 'did:sbg:hub-own';
const SHOP = 'did:sbg:shop-own';
const COMPANY = 'ent_own';

const staff = { active: true, role: 'operator', sub: 'operator:opr_x', actorName: 'Amina Otieno', revocationKey: 'operator:opr_x' } as never;
const office = { active: true, role: 'fleet_manager', did: FLEET, tenant: FLEET } as never;
const hub = { active: true, role: 'mdp', did: HUB_DID } as never;
const shop = { active: true, role: 'agent', did: SHOP } as never;
const business = { active: true, role: 'business', did: 'did:sbg:biz-person', tenant: COMPANY, actorName: 'Hana Importer' } as never;

/** What a call threw, sync or async — or nothing. */
async function thrown(call: () => unknown): Promise<string> {
  try {
    await call();
    return '';
  } catch (e) {
    return (e as Error)?.message ?? String(e);
  }
}

type Door = [name: string, call: (who: never) => unknown];

/** Staff are refused with the door's reason; the party itself is not refused as staff, nor told it is not its own. */
async function staffRefusedOwnerNot(doors: Door[], why: RegExp, owner: never): Promise<void> {
  for (const [name, call] of doors) {
    expect(`${name}: ${await thrown(() => call(staff))}`).toMatch(new RegExp(`^${name}: .*${why.source}`));
    const own = await thrown(() => call(owner));
    expect(`${name}: ${own}`).not.toMatch(why);
    expect(`${name}: ${own}`).not.toMatch(/not yours|Only the (shop|hub)|cannot do this|carries no company/i);
  }
}

/** Staff still read: none of these refuses them. */
async function staffStillRead(doors: Door[]): Promise<void> {
  for (const [name, call] of doors) expect(`${name}: ${await thrown(() => call(staff))}`).not.toMatch(/staff|not yours|Only the/i);
}

describe('staff act in nobody’s name (the owner’s answers, 2026-12-09)', () => {
  it('S1 — a carrier’s reservations are the sender’s to answer', async () => {
    const c = bare(SbgController);
    await staffRefusedOwnerNot([['reservations', (who) => c.answerFreightReservations('frt_1', { agreed: true } as never, who)]], /reservations are the sender’s to answer/, business);
  });

  it('S2 — a shop sets its own hours, open or closed, shelf, bag room, pin and photo', async () => {
    const c = bare(SbgController);
    const doors: Door[] = [
      ['availability', (who) => c.setAvailability(SHOP, { open: false } as never, who)],
      ['hours', (who) => c.setHours(SHOP, { openingHours: {} } as never, who)],
      ['shelf', (who) => c.setShelf(SHOP, { rows: 2, cols: 2 } as never, who)],
      ['bag-bays', (who) => c.setBagBays(SHOP, { bays: 2 } as never, who)],
      ['location', (who) => c.setLocation(SHOP, { lat: -1.28, lng: 36.82 } as never, who)],
      ['shopfront', (who) => c.setShopfront(SHOP, { mediaId: '' } as never, who)],
    ];
    await staffRefusedOwnerNot(doors, /A shop sets its own hours/, shop);
  });

  it('S4 — the hub’s own people receive, sort and take a store’s arrival in; staff read the arrivals', async () => {
    const c = bare(SbgController);
    // The hub the stand-in finds is the hub signed in.
    const hubs = { require: () => ({ mdpId: 'mdp_1', did: HUB_DID, name: 'Own Hub' }) };
    const withHub = new Proxy(c, { get: (t, key) => (key === 'mdps' ? hubs : (t as unknown as Record<string | symbol, unknown>)[key]) }) as typeof c;
    await staffRefusedOwnerNot([['drop-bag', (who) => withHub.dropBag('mdp_1', { code: 'BAG-1' } as never, who)]], /receive a bag on its floor/, hub);
    await staffRefusedOwnerNot([['sort', (who) => withHub.sortParcel('mdp_1', { parcelId: 'P1' } as never, who)]], /sort on its floor/, hub);

    const a = bare(HubArrivalController);
    const floor = new Proxy(a, { get: (t, key) => (key === 'mdps' ? hubs : (t as unknown as Record<string | symbol, unknown>)[key]) }) as typeof a;
    const doors: Door[] = [
      ['receive', (who) => floor.receiveArrival('mdp_1', 'arr_1', { units: 1 } as never, who)],
      ['scan', (who) => floor.scanArrival('mdp_1', 'arr_1', { code: 'P1' } as never, who)],
      ['finish', (who) => floor.finishArrival('mdp_1', 'arr_1', who)],
      ['missed', (who) => floor.missedArrival('mdp_1', 'arr_1', who)],
      ['empties', (who) => floor.emptiesBack('mdp_1', 'arr_1', { units: 1 } as never, who)],
    ];
    await staffRefusedOwnerNot(doors, /take a store’s arrival in on its floor/, hub);
    await staffStillRead([['arrivals', (who) => floor.hubArrivals('mdp_1', who)]]);
  });

  it('S5 — a fleet plans, assigns, contracts, orders and splits as itself; staff read its desk', async () => {
    const cc = bare(CarriageContractController);
    const doors: Door[] = [
      ['contract', (who) => cc.create(FLEET, { shipperName: 'Jenga', reference: 'K-1' } as never, who)],
      ['invite', (who) => cc.invite(FLEET, 'ctr_1', who)],
      ['end', (who) => cc.fleetEnd(FLEET, 'ctr_1', { reason: 'Over' } as never, who)],
      ['import', (who) => cc.importOrders(FLEET, 'ctr_1', { text: 'a;b' } as never, who)],
      ['pin', (who) => cc.pinOrder(FLEET, 'frt_1', { lat: -1.2, lng: 36.8 } as never, who)],
      ['withdraw', (who) => cc.withdrawOrder(FLEET, 'frt_1', { reason: 'Mistake' } as never, who)],
      ['split', (who) => cc.splitOrder(FLEET, 'frt_1', { loadsKg: [1, 1] } as never, who)],
      ['rejoin', (who) => cc.rejoinOrder(FLEET, 'frt_1', who)],
      ['accept', (who) => cc.acceptPlan(FLEET, { day: '2099-01-01' } as never, who)],
      ['send', (who) => cc.sendPlan(FLEET, { day: '2099-01-01' } as never, who)],
      ['clock', (who) => cc.setClock(FLEET, { timeZone: 'Africa/Nairobi' } as never, who)],
    ];
    await staffRefusedOwnerNot(doors, /The fleet’s own office does this/, office);
    await staffStillRead([
      ['contracts', (who) => cc.fleetList(FLEET, who)],
      ['orders', (who) => cc.orders(FLEET, {} as never, who)],
      ['plan', (who) => cc.planState(FLEET, { day: '2099-01-01' } as never, who)],
      ['propose', (who) => cc.proposePlan(FLEET, { day: '2099-01-01' } as never, who)],
      ['the clock', (who) => cc.clock(FLEET, who)],
    ]);

    const c = bare(SbgController);
    await staffRefusedOwnerNot(
      [
        ['assign', (who) => c.fleetAssign(FLEET, { freightId: 'frt_1', driverDid: 'did:drv' } as never, who)],
        ['run driver', (who) => c.assignDepartureDriver(FLEET, 'dep_1', { driverDid: 'did:drv' } as never, who)],
      ],
      /gives a load or a run to its driver/,
      office,
    );
    await staffStillRead([['dispatch desk', (who) => c.fleetDispatch(FLEET, {} as never, who)]]);

    const r = bare(FleetRosterController);
    await staffRefusedOwnerNot([['roster', (who) => r.setDayRoster(FLEET, { day: '2099-01-01', driverDids: [] } as never, who)]], /says who drives on which day/, office);
    await staffStillRead([['the roster', (who) => r.dayRoster(FLEET, {} as never, who)]]);
  });

  it('S5 — a fleet keeps its partners and hands its orders on as itself', async () => {
    const o = bare(FleetOverflowController);
    const doors: Door[] = [
      ['invite', (who) => o.invite(FLEET, { partnerName: 'Pwani' } as never, who)],
      ['link', (who) => o.link(FLEET, { code: 'ABCDE-FGHJK' } as never, who)],
      ['reissue', (who) => o.reissue(FLEET, 'fp_1', who)],
      ['end', (who) => o.end(FLEET, 'fp_1', who)],
      ['pass-on switch', (who) => o.setPassOn(FLEET, 'fp_1', { allowed: true } as never, who)],
      ['offer', (who) => o.offer(FLEET, { freightIds: ['frt_1'] } as never, who)],
      ['pass on', (who) => o.passOn(FLEET, { freightIds: ['frt_1'] } as never, who)],
      ['withdraw offer', (who) => o.withdrawOffer(FLEET, 'frt_1', who)],
      ['take', (who) => o.take(FLEET, 'frt_1', who)],
      ['leave', (who) => o.leave(FLEET, 'frt_1', who)],
      ['hand back', (who) => o.handBack(FLEET, 'frt_1', { reason: 'No truck' } as never, who)],
      ['release', (who) => o.release(FLEET, { freightIds: ['frt_1'] } as never, who)],
      ['take back', (who) => o.takeBack(FLEET, 'frt_1', who)],
    ];
    await staffRefusedOwnerNot(doors, /keeps its partners and hands its orders on/, office);
    await staffStillRead([['partners', (who) => o.list(FLEET, who)]]);
  });

  it('S5 — an import’s every step is its importer’s or its clearing agent’s', async () => {
    const c = bare(SbgController);
    const I = 'imp_1';
    const doors: Door[] = [
      ['register', (who) => c.registerImport({ goodsDescription: 'Pumps', originCountry: 'NL', destCountry: 'ET', destPort: 'Modjo', importerEntityId: COMPANY } as never, who)],
      ['appoint', (who) => c.appointClearingAgent(I, { agentEntityId: 'ent_agent', entityId: COMPANY } as never, who)],
      ['revoke', (who) => c.revokeClearingAgent(I, { entityId: COMPANY } as never, who)],
      ['released', (who) => c.recordImportRelease(I, { entityId: COMPANY } as never, who)],
      ['required', (who) => c.publishRequiredPapers(I, { items: [], entityId: COMPANY } as never, who)],
      ['supply', (who) => c.supplyRequiredPaper(I, { key: 'k', documentId: 'd', entityId: COMPANY } as never, who)],
      ['accept paper', (who) => c.acceptRequiredPaper(I, 'k', { entityId: COMPANY } as never, who)],
      ['reject paper', (who) => c.rejectRequiredPaper(I, 'k', { entityId: COMPANY, reason: 'Blurred' } as never, who)],
      ['fee', (who) => c.quoteClearanceFee(I, { amount: 1, entityId: COMPANY } as never, who)],
      ['fee accept', (who) => c.acceptClearanceFee(I, { entityId: COMPANY } as never, who)],
      ['fee status', (who) => c.setClearanceFeeStatus(I, { status: 'paid', entityId: COMPANY } as never, who)],
      ['customs hold', (who) => c.recordCustomsHold(I, { kind: 'queue', entityId: COMPANY } as never, who)],
      ['hold answer', (who) => c.answerCustomsHold(I, 'h_1', { stance: 'happened', entityId: COMPANY } as never, who)],
      ['hold release', (who) => c.releaseCustomsHold(I, 'h_1', { entityId: COMPANY } as never, who)],
      ['cargo', (who) => c.declareImportCargo(I, { entityId: COMPANY } as never, who)],
      ['box arrived', (who) => c.recordBoxArrival(I, { at: '2099-01-01', entityId: COMPANY } as never, who)],
      ['free days', (who) => c.claimBoxFreeDays(I, { kind: 'detention', days: 5, entityId: COMPANY } as never, who)],
      ['box ending', (who) => c.endBox(I, { kind: 'returned', entityId: COMPANY } as never, who)],
      ['return leg', (who) => c.mintReturnLeg(I, { depotLabel: 'Yard', weightKg: 3000, entityId: COMPANY } as never, who)],
      ['interchange', (who) => c.recordInterchange(I, { side: 'out', stance: 'sound', entityId: COMPANY } as never, who)],
      ['road leg', (who) => c.mintImportRoadLeg(I, { entityId: COMPANY } as never, who)],
      ['clearance offer', (who) => c.setClearanceOffer(COMPANY, { specialisms: ['vehicles'], places: ['Djibouti'], entityId: COMPANY } as never, who)],
    ];
    await staffRefusedOwnerNot(doors, /An import’s steps are the importer’s or its clearing agent’s/, business);
    await staffStillRead([
      ['the list', (who) => c.listImports(who)],
      ['one', (who) => c.importDetail(I, who)],
    ]);
  });
});
