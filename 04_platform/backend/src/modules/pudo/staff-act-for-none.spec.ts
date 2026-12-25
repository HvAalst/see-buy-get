import { CarriageContractController } from './carriage-contract.controller';
import { FleetOverflowController } from './fleet-overflow.controller';
import { FleetRosterController } from './fleet-roster.controller';
import { HubArrivalController } from './hub-arrival.controller';
import { SbgController } from './pudo.controller';
import { TrailerController } from './trailer.controller';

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
      // 2026-12-09 — and its name (P3).
      ['name', (who) => c.renameShop(SHOP, { shopName: 'New Name Stores' } as never, who)],
    ];
    await staffRefusedOwnerNot(doors, /A shop sets its own name, hours/, shop);
  });

  it('S2 — a hub chooses its own name (hubs as shops, 2026-12-09)', async () => {
    const c = bare(SbgController);
    const hubs = { require: () => ({ mdpId: 'mdp_1', did: HUB_DID, name: 'Own Hub' }) };
    const withHub = new Proxy(c, { get: (t, key) => (key === 'mdps' ? hubs : (t as unknown as Record<string | symbol, unknown>)[key]) }) as typeof c;
    await staffRefusedOwnerNot([['hub-name', (who) => withHub.renameHub('mdp_1', { name: 'New Hub Name' } as never, who)]], /A hub chooses its own name/, hub);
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

  /*
   * 2026-12-09, later — THE REST OF WHAT A COMPANY DOES (the brief after S5): a fleet's runs, its drivers and its tracking; a
   * fleet's vehicles; the prices on a load; a company's own card and places; a yard's register and a haulier's visits; a shop's
   * "online"; and what staff may say when they put a shop on the network.
   */
  it('S5 — a fleet puts up its runs, keeps its drivers and its tracking as itself; staff read them', async () => {
    const c = bare(SbgController);
    await staffRefusedOwnerNot(
      [
        ['departure', (who) => c.declareDeparture(FLEET, { lineId: 'ln_1' } as never, who)],
        ['own load', (who) => c.addOwnLoad(FLEET, 'dep_1', { weightKg: 10 } as never, who)],
        ['run truck', (who) => c.swapDepartureVehicle(FLEET, 'dep_1', { vehicleId: 'veh_1' } as never, who)],
        ['run status', (who) => c.setDepartureStatus(FLEET, 'dep_1', { status: 'closed' } as never, who)],
        ['claim answer', (who) => c.answerDepartureClaim(FLEET, 'dep_1', 'bk_1', { answer: 'accepted' } as never, who)],
        ['waiting let go', (who) => c.waiveDepartureWaiting(FLEET, 'dep_1', 'bk_1', { where: 'pickup', reason: 'Our fault' } as never, who)],
      ],
      /puts up its runs and their loads/,
      office,
    );
    await staffRefusedOwnerNot(
      [
        ['offer a place', (who) => c.makeFleetOffer(FLEET, { phone: '+254700000001' } as never, who)],
        ['offer back', (who) => c.withdrawFleetOffer(FLEET, 'fo_1', who)],
        ['driver off', (who) => c.removeFleetDriver(FLEET, 'did:drv', { reason: 'left' } as never, who)],
      ],
      /offers a place to a driver/,
      office,
    );
    await staffRefusedOwnerNot([['tracking', (who) => c.setFleetTelematics(FLEET, { provider: 'none' } as never, who)]], /which system sends its positions/, office);
    await staffStillRead([
      ['runs', (who) => c.fleetDepartures(FLEET, who)],
      ['offers', (who) => c.fleetOffersMade(FLEET, who)],
      ['the tracking', (who) => c.fleetTelematics(FLEET, who)],
    ]);
  });

  /*
   * 2026-12-09 — S7 (the owner: "refuse staff as recommended. Only a sender can declare what's on their CMR with a driver carrying
   * the note"): the sender's word on its codes — its certification, or a reason why none is needed — is the sender's own. Staff
   * booking at a counter give none of it, and give no new code after: the sender's door alone.
   */
  it('S7 — only the sender gives its word on the codes of a CMR', async () => {
    const c = bare(SbgController);
    await staffRefusedOwnerNot([['codes after', (who) => c.setFreightFiscalCodes('frt_1', { indemnity: true } as never, who)]], /The sender gives its own word on what it sends/, shop);
  });

  // 2026-12-09, later — the gaps after S7: a load, its instructions and its rating are the sender's; a counter's booking the shop's.
  it('S7 — a load is posted by its sender, and its instructions and its rating of the carrier are its own', async () => {
    const c = bare(SbgController);
    await staffRefusedOwnerNot([['post a load', (who) => c.registerFreight({ description: 'Tiles' } as never, who)]], /A load is posted by its sender/, business);
    await staffRefusedOwnerNot([['instructions', (who) => c.setFreightInstructions('frt_1', { text: 'Ring at the gate' } as never, who)]], /instructions on a consignment note are the sender’s to write/, business);
    await staffRefusedOwnerNot([['rating', (who) => c.rateFreight('frt_1', { stars: 4 } as never, who)]], /A carrier is rated by the sender/, business);
  });

  it('S9 — a shop’s own people book freight at its counter; staff stand in for none', async () => {
    const c = bare(SbgController);
    await staffRefusedOwnerNot(
      [['book freight', (who) => c.bookFreight({ agentDid: SHOP, destPudoDid: 'did:sbg:shop-there', dimensionsCm: { l: 120, w: 100, h: 100 }, weightKg: 200 } as never, who)]],
      /A shop’s own people book freight at its counter/,
      shop,
    );
  });

  it('S5 — a fleet’s vehicle is the fleet’s to say; a courier’s own and every vehicle’s papers stay with staff', async () => {
    const vehicleOf = (managerDid?: string) => new Proxy({}, { get: (_t, key) => (key === 'get' ? () => ({ vehicleId: 'veh_1', plate: 'KAA 001A', managerDid }) : ANY) });
    const withVehicle = <T extends object>(ctl: T, managerDid?: string): T =>
      new Proxy(ctl, { get: (t, key) => (key === 'vehicles' ? vehicleOf(managerDid) : (t as unknown as Record<string | symbol, unknown>)[key]) }) as T;
    const fleets = withVehicle(bare(SbgController), FLEET);
    const towing = withVehicle(bare(TrailerController), FLEET);
    const doors: Door[] = [
      ['register into a fleet', (who) => fleets.registerVehicle({ plate: 'KAA 001A', vehicleClass: 'van', managerDid: FLEET } as never, who)],
      ['load space', (who) => fleets.setVehicleLoadSpace('veh_1', { capacityKg: 900 } as never, who)],
      ['equipment', (who) => fleets.setVehicleEquipment('veh_1', { equipment: [] } as never, who)],
      ['rate', (who) => fleets.setVehiclePrice('veh_1', { price: 1 } as never, who)],
      ['retire', (who) => fleets.retireVehicle('veh_1', who)],
      ['tow limits', (who) => towing.towLimits('veh_1', { brakedKg: 750, unbrakedKg: 500 } as never, who)],
    ];
    for (const [name, call] of doors) expect(`${name}: ${await thrown(() => call(staff))}`).toMatch(new RegExp(`^${name}: .*A fleet’s vehicles are its own`));
    // The fleet's own office is not refused as staff (the register door takes the fleet from its sign-in, so it sends none).
    for (const [name, call] of doors.slice(1)) expect(`${name}: ${await thrown(() => call(office))}`).not.toMatch(/A fleet’s vehicles are its own|not yours|Only the fleet/);
    // A courier's own vehicle belongs to no company: staff are not refused as acting for one; nor at its papers or a grounding.
    const courier = withVehicle(bare(SbgController));
    expect(await thrown(() => courier.setVehicleLoadSpace('veh_1', { capacityKg: 300 } as never, staff))).not.toMatch(/vehicles are its own/);
    expect(await thrown(() => courier.registerVehicle({ plate: 'KBB 002B', vehicleClass: 'bike', energy: 'pedal' } as never, staff))).not.toMatch(/vehicles are its own/);
    expect(await thrown(() => fleets.updateVehicleDocs('veh_1', {} as never, staff))).not.toMatch(/vehicles are its own/);
    // 2026-12-09 — and taking one out of service is staff's own order, never acting for the fleet (w2-fleet 1).
    expect(await thrown(() => fleets.vehicleOutOfService('veh_1', { reason: 'Brakes failed the roadside check' } as never, staff))).not.toMatch(/vehicles are its own/);
  });

  it('S5 — the prices on a load are the poster’s to answer; a load nobody owns stays the network’s', async () => {
    const posted = (postedByDid?: string) => {
      const dispatch = new Proxy({}, { get: (_t, key) => (key === 'requireProposalPublic' ? () => ({ freightId: 'frt_1' }) : key === 'requireFreightPublic' ? () => ({ freightId: 'frt_1', postedByDid }) : ANY) });
      const c = bare(SbgController);
      return new Proxy(c, { get: (t, key) => (key === 'dispatch' ? dispatch : (t as unknown as Record<string | symbol, unknown>)[key]) }) as typeof c;
    };
    const poster = { active: true, role: 'agent', did: 'did:sbg:poster' } as never;
    const c = posted('did:sbg:poster');
    await staffRefusedOwnerNot(
      [
        ['accept', (who) => c.acceptFreightProposal('prp_1', who)],
        ['counter', (who) => c.counterFreightProposal('prp_1', { price: 10 } as never, who)],
        ['decline', (who) => c.declineFreightProposal('prp_1', who)],
      ],
      /are the poster’s to take, answer or turn down/,
      poster,
    );
    await staffStillRead([['the prices', (who) => c.listFreightProposals('frt_1', who)]]);
    const bulletin = posted(undefined);
    expect(await thrown(() => bulletin.declineFreightProposal('prp_1', staff))).not.toMatch(/poster’s to take/);
  });

  it('S5 — a company writes its own card and saves its own places; staff read them', async () => {
    const c = bare(SbgController);
    await staffRefusedOwnerNot(
      [
        ['contact card', (who) => c.setContactCard(COMPANY, { phone: '+254700000002' } as never, who)],
        ['a place', (who) => c.declareSite(COMPANY, { kind: 'port', name: 'Mombasa' } as never, who)],
      ],
      /writes its own contact card and saves its own places/,
      business,
    );
    await staffStillRead([
      ['the card', (who) => c.contactCard(COMPANY, who)],
      ['the places', (who) => c.sitesOf(COMPANY, {} as never, who)],
    ]);
  });

  it('S5 — a yard keeps its own register and a haulier its own visits; staff read the yard', async () => {
    const c = bare(SbgController);
    const doors: Door[] = [
      ['declare', (who) => c.declareDepot({ entityId: COMPANY, placeLabel: 'Yard', country: 'KE' } as never, who)],
      ['close', (who) => c.closeDepot(COMPANY, {} as never, who)],
      ['box said', (who) => c.depotSays(COMPANY, { containerNo: 'MSCU1234565' } as never, who)],
      ['gate in', (who) => c.depotGateIn(COMPANY, { containerNo: 'MSCU1234565' } as never, who)],
      ['gate out', (who) => c.depotGateOut(COMPANY, { containerNo: 'MSCU1234565' } as never, who)],
      ['offer', (who) => c.depotProfile(COMPANY, {} as never, who)],
      ['visit answered', (who) => c.answerArrival(COMPANY, 'arr_1', { accept: true } as never, who)],
      ['visit done', (who) => c.arrivalDone(COMPANY, 'arr_1', who)],
      ['box gone', (who) => c.depotGone(COMPANY, 'MSCU1234565', who)],
      ['last word', (who) => c.depotConfirm(COMPANY, {} as never, who)],
      ['visit announced', (who) => c.announceArrival('ent_yard', { entityId: COMPANY } as never, who)],
      ['visit called off', (who) => c.cancelArrival('arr_1', { entityId: COMPANY } as never, who)],
      ['what was found', (who) => c.depotVisit('ent_yard', { entityId: COMPANY, found: 'empties' } as never, who)],
    ];
    await staffRefusedOwnerNot(doors, /keeps its own register, gate book and answers/, business);
    await staffStillRead([
      ['the register', (who) => c.depotRegister(COMPANY, who)],
      ['the visits', (who) => c.yardArrivals(COMPANY, who)],
      ['the gate book', (who) => c.depotGate(COMPANY, who)],
    ]);
  });

  it('S5 — only the shop’s own phone says it is online', async () => {
    const c = bare(SbgController);
    await staffRefusedOwnerNot([['ping', (who) => c.ping(SHOP, who)]], /Only the shop’s own phone says it is online/, shop);
  });

  /*
   * 2026-12-09 — S9 (the owner's rule: common practice): staff do not stand in at a counter. A shop takes its own bags in, and a
   * counter's bags and tags — a new tag at a hub, a bag opened, filled, sealed, addressed, put on a driver or offered to drivers —
   * are worked by the people of the shop or hub where they stand. Staff read them (the bag's record, the hub's bags) still.
   */
  it('S9 — a shop takes its own bags in, and a counter works its own bags and tags', async () => {
    const c = bare(SbgController);
    await staffRefusedOwnerNot([['receive-bag', (who) => c.receiveBag(SHOP, { code: 'BAG-1' } as never, who)]], /A shop’s own people take a bag in at its counter/, shop);
    const why = /Bags and their tags are worked by the people of the shop or hub where they stand/;
    await staffRefusedOwnerNot(
      [
        ['open a bag', (who) => c.registerAgentTote(SHOP, {} as never, who)],
        ['fill a shop bag', (who) => c.fillShopBag(SHOP, 'BAG-1', { parcelId: 'P1' } as never, who)],
        ['seal a shop bag', (who) => c.sealShopBag(SHOP, 'BAG-1', {} as never, who)],
        ['address a bag', (who) => c.assignTote('BAG-1', { destinationNodeId: 'mdp_1' } as never, who)],
        ['fill a bag', (who) => c.fillTote('BAG-1', { parcelId: 'P1' } as never, who)],
        ['release a bag', (who) => c.releaseTote('BAG-1', who)],
      ],
      why,
      shop,
    );
    // The hub the stand-in finds is the hub signed in (as S4).
    const hubs = { require: () => ({ mdpId: 'mdp_1', did: HUB_DID, name: 'Own Hub' }), find: () => ({ mdpId: 'mdp_1', did: HUB_DID, name: 'Own Hub' }) };
    const withHub = new Proxy(c, { get: (t, key) => (key === 'mdps' ? hubs : (t as unknown as Record<string | symbol, unknown>)[key]) }) as typeof c;
    await staffRefusedOwnerNot(
      [
        ['register a tag', (who) => withHub.registerTote('mdp_1', who)],
        ['load a bag', (who) => c.loadBag('BAG-1', { driverBadgeId: 'B-1' } as never, who)],
      ],
      why,
      hub,
    );
    await staffStillRead([['the bags at a hub', (who) => c.listTotes(who, 'mdp_1')]]);
  });

  it('S5 — staff put a shop on the network without its hours, shelf or map pin, refused whole if they send one', async () => {
    const c = bare(SbgController);
    const form = { shopName: 'Duka', zone: 'Z', landmark: 'by the market', physicalAddress: 'Moi Avenue', fullName: 'A Owner', nationalId: 'ID-10417', mobile: '+254700000003', deviceImei: 'IMEI-1', requirements: {} };
    for (const typed of [{ openingHours: {} }, { shelf: { rows: 3, cols: 3 } }, { location: { lat: -1.28, lng: 36.82 } }]) {
      expect(await thrown(() => c.register({ ...form, ...typed } as never))).toMatch(/hours, shelf and map pin are the shop’s to set after it signs in/);
    }
    expect(await thrown(() => c.register(form as never))).not.toMatch(/the shop’s to set/);
  });

  /*
   * 2026-12-09 — THE HANDS NO LONGER HELD BY STAFF (brief step 3): importHand, yardHand (SbgController), fleetPerson
   * (CarriageContractController) and person (FleetOverflowController) lost their staff branch. That is safe only while every door
   * that writes with one refuses staff first — so each such door is found in the source and asked as staff, every argument staff.
   */
  it('every door that writes with a company’s hand refuses staff before it', async () => {
    const helpers: Array<[cls: { prototype: object; name: string }, hand: string]> = [
      [SbgController, 'this.importHand('],
      [SbgController, 'this.yardHand('],
      [CarriageContractController, 'this.fleetPerson('],
      [FleetOverflowController, 'this.person('],
    ];
    let asked = 0;
    for (const [cls, hand] of helpers) {
      const proto = cls.prototype as Record<string, unknown>;
      const ctl = bare(cls) as Record<string, (...args: unknown[]) => unknown>;
      for (const name of Object.getOwnPropertyNames(proto)) {
        const fn = Object.getOwnPropertyDescriptor(proto, name)?.value;
        if (typeof fn !== 'function' || name === 'constructor' || !fn.toString().includes(hand)) continue;
        if (/^(importHand|yardHand|fleetPerson|person)$/.test(name)) continue; // the hand itself
        asked += 1;
        expect(`${cls.name}.${name}: ${await thrown(() => ctl[name](staff, staff, staff, staff, staff, staff))}`).toMatch(new RegExp(`^${cls.name}\\.${name}: .*\\bStaff\\b`));
      }
    }
    // Read at all: the imports' writers, the yard's, the fleet's contracts and its partners.
    expect(asked).toBeGreaterThan(30);
  });
});
