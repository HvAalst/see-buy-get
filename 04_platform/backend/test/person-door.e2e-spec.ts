import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { BooksService } from '../src/foundation/books/books.service';
import { ACCOUNT_CODES } from '../src/foundation/books/books.types';
import { EntityService } from '../src/foundation/entity/entity.service';
import { EventBus } from '../src/foundation/events/event-bus.service';
import { GlosEvent } from '../src/foundation/events/glos-events';
import { FundingService } from '../src/foundation/funding/funding.service';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { MdpService } from '../src/modules/pudo/mdp.service';
import { ParcelService } from '../src/modules/pudo/parcel.service';
import { PersonDoorService } from '../src/modules/pudo/person-door.service';
import { MorningPayoutRun } from '../src/modules/pudo/morning-payout.run';
import { PayoutService } from '../src/foundation/payouts/payout.service';
import { PersonService } from '../src/modules/pudo/person.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { AddressSearchService } from '../src/modules/pudo/geocoder';
import { ZoneMapService } from '../src/modules/pudo/zone-map.service';
import { ToteService } from '../src/modules/pudo/tote.service';
import { armedForTests, failNextCommitForTests, watchTogetherForTests } from '../src/foundation/store/persistent-map';
import { shopPhotoOver } from './content-photo';
import { declared } from './declared';
import { AGREED } from './agreed';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * A PERSON'S OWN DOOR, PAID FIRST BY MOBILE MONEY, over the wire (the user, 2026-10-27: "Mobile money first"). Their goods,
 * withdrawn at a hub and coming back to them, may come to their door instead of the shop: they are asked by M-Pesa for the
 * most they allow; once it is paid the load is posted; a driver takes it at their price, billed out of what was paid; once
 * delivered what was not used is owed back, and the payout run pays it to the number it came from. A payment that comes
 * too late goes back whole; a load no driver took goes to the shop instead, all of it back. Never a balance.
 */
describe('a person’s own door, paid first by mobile money, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const PIN = '48261';
  let operator: Record<string, string> = {};
  const near = { lat: -1.27, lng: 36.86 };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  });

  afterAll(async () => {
    await app?.close();
  });

  async function aShop(zone: string): Promise<{ did: string; owner: Record<string, string>; name: string }> {
    const u = digits();
    const day = { open: '00:00', close: '23:59' };
    const name = `Duka ${u}`;
    const reg = await staffOnboardsShop(() => http(), operator, { shopName: name, zone, location: { lat: -1.28, lng: 36.83 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 }, openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day }, fullName: `Duka ${u} owner`, nationalId: `ID-${u}`, mobile: `+2547${u}1`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true } });
    const did = reg.body.did as string;
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(owner).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(owner).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    const asked = await http().post(`/v1/sbg/agents/${did}/top-up`).set(owner).send({ amount: 50 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 50 }).expect(201);
    return { did, owner, name };
  }

  async function aPerson(phone: string): Promise<Record<string, string>> {
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `door${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    return bearer(enrolled.body.token.access_token as string);
  }

  /** Their goods, handed in at a shop, withdrawn by staff at a hub: coming back to them, at the hub. */
  async function goodsComingBack(): Promise<{ sender: Record<string, string>; senderPhone: string; personDid: string; receiver: Record<string, string>; backId: string; hubId: string; shop: { name: string } }> {
    const zone = `ZD${digits()}`;
    const shop = await aShop(zone);
    const hub = app.get(MdpService).register({ name: `Ghala ${digits()}`, zones: [zone, 'FarTown'], location: { lat: -1.25, lng: 36.85 } }, { approvedBy: 'staff' });
    const senderPhone = `+2547${digits()}5`;
    const receiverPhone = `+2547${digits()}6`;
    const sender = await aPerson(senderPhone);
    const receiver = await aPerson(receiverPhone);
    const id = `DOOR-${digits()}`;
    await http().post('/v1/sbg/parcels/accept').set(shop.owner).send({ agentDid: shop.did, parcelId: id, size: 'S', destZone: 'FarTown', nothingForbidden: true, senderMobile: senderPhone, receiverMobile: receiverPhone, dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), shop.did) }).expect(201);
    Object.assign(app.get(ParcelService).get(id), { status: 'At_MDP', atMdpId: hub.mdpId });
    const done = (await http().post(`/v1/sbg/parcels/${id}/withdraw`).set(operator).send({ reason: 'The sender asked, by phone', by: 'Achieng' }).expect(201)).body;
    return { sender, senderPhone, personDid: app.get(PersonService).findByPhone(senderPhone)!.personDid, receiver, backId: done.returnParcelId, hubId: hub.mdpId, shop };
  }

  const fundingOf = (personDid: string) => app.get(FundingService).list({ payerDid: personDid, purpose: 'door' }).sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1))[0];
  const pay = async (personDid: string, amount: number) => {
    const f = fundingOf(personDid);
    await http().post(`/v1/rails/funding/${f.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount }).expect(201);
  };
  const owed = (code: string, personDid: string) => {
    const entityId = app.get(EntityService).requireForJurisdiction('KE').entityId;
    return -app.get(BooksService).balance(entityId, code as never, 'KES', personDid);
  };
  const inbox = async (who: Record<string, string>) => ((await http().get('/v1/sbg/notifications/inbox').set(who).expect(200)).body.items ?? []) as Array<{ kind: string; title: string; body: string }>;
  const settle = () => new Promise((r) => setTimeout(r, 50));

  it('asked, paid, taken, delivered — and what it did not use paid back to the number it came from', async () => {
    const { sender, senderPhone, personDid, receiver, backId, hubId } = await goodsComingBack();

    // Said first, with the most to allow suggested — and not for anybody else, nor somewhere too far.
    const said = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body;
    expect(said).toMatchObject({ outcome: 'door', currency: 'KES', maxKm: 100, suggestedMax: expect.any(Number) });
    expect((await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query({ lat: 0.5, lng: 34.5 }).set(sender).expect(200)).body).toMatchObject({ outcome: 'no', why: expect.stringMatching(/no further than 100 km/) });
    await http().get(`/v1/sbg/identity/parcels/${backId}/door`).set(receiver).expect(404);
    await http().get(`/v1/sbg/identity/parcels/${backId}/door`).set(operator).expect(403);

    // Asked: the box is held at the hub, and M-Pesa asks them — nothing is posted before the money comes.
    await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 4, Riverside Drive', maxSpend: said.suggestedMax, phone: 'nope' }).expect(400);
    const asked = (await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 4, Riverside Drive', maxSpend: said.suggestedMax, phone: senderPhone }).expect(201)).body;
    expect(asked).toMatchObject({ state: 'awaiting', label: 'Gate 4, Riverside Drive', maxSpend: said.suggestedMax, currency: 'KES', until: expect.any(String), reference: expect.any(String) });
    expect(app.get(ParcelService).get(backId).doorHold).toBeDefined();
    expect(() => app.get(MdpService).sortParcel(hubId, backId)).toThrow(/waits for its sender to pay for a load to their door/);
    expect((await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 4', maxSpend: said.suggestedMax, phone: senderPhone })).body.detail).toMatch(/paying for its door already/);
    expect(app.get(DispatchService).bringsBackLoads().some((f) => f.bringsBack?.parcelId === backId)).toBe(false);

    // Paid: the load is posted, nobody's id on it, sold by the company of the hub's country, at most what was paid.
    await pay(personDid, said.suggestedMax);
    await settle();
    const posted = (await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door;
    expect(posted).toMatchObject({ state: 'posted', paid: said.suggestedMax, loadCode: expect.stringMatching(/^FRT-/), canSendToShop: true });
    // Their own goods, coming to them: never told they will not come.
    expect((await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.wentBack).toBeUndefined();
    const load = app.get(DispatchService).bringsBackLoads().find((f) => f.bringsBack?.parcelId === backId)!;
    expect(load).toMatchObject({ status: 'available', maxSpend: said.suggestedMax, sellerEntityId: app.get(EntityService).requireForJurisdiction('KE').entityId, instructions: expect.objectContaining({ contactPhone: senderPhone }) });
    expect(load.shipperDid).toBeUndefined();
    expect(load.settlement).toBeUndefined(); // billed through us: not a match
    expect(JSON.stringify(load)).not.toContain(personDid);
    expect(app.get(ParcelService).get(backId)).toMatchObject({ status: 'Returned', returnLoad: { freightId: load.freightId } });
    expect(app.get(ParcelService).get(backId).payAtCollection).toBeUndefined();
    expect(owed(ACCOUNT_CODES.DEPOSIT_PERSON, personDid)).toBeCloseTo(said.suggestedMax, 2);
    expect(await inbox(sender)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'door_delivery', title: 'Paid: a driver brings it to your door' })]));

    // A driver takes it at their price: billed out of what was paid — a sale of carriage, the rest still held.
    const driver = app.get(DriverService).register({ displayName: 'Door', fullName: 'Door Driver', nationalId: `ID-DD-${digits()}`, mobile: `+2547${digits()}7`, licenceClasses: ['truck'], licenceNumber: `L-${digits()}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), criminalRecordClear: true });
    app.get(DriverService).submitKyc(driver.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    app.get(DriverService).decideKyc(driver.did, true);
    app.get(FleetService).couple(driver.did, app.get(VehicleService).register({ plate: `KDD ${digits().slice(0, 3)}D`, vehicleClass: 'truck', truckSubtype: 'tipper', capacityKg: 10_000, ownerName: 'X', baseFee: 0.5, pricePerKm: 0.1 }).vehicleId);
    declared(app, 'driver', driver.did);
    const dispatch = app.get(DispatchService);
    const offer = dispatch.suggest(driver.did, { from: load.pickupLocation, to: load.pickupLocation }).find((o) => o.ref === load.freightId)!;
    expect(offer.paidByShipper).toBeUndefined(); // SeeBuyGet pays this driver
    dispatch.claim(offer.offerId);
    const taken = dispatch.requireFreightPublic(load.freightId);
    expect(taken).toMatchObject({ status: 'claimed', paidStatus: 'billed' });
    const billed = taken.billed!.gross;
    expect(billed).toBeLessThanOrEqual(said.suggestedMax);
    expect((await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door).toMatchObject({ state: 'taken', billed });
    expect(owed(ACCOUNT_CODES.DEPOSIT_PERSON, personDid)).toBeCloseTo(said.suggestedMax - billed, 2);

    // Delivered at their door: the rest owed back, rounded up to the shilling in their favour.
    await app.get(EventBus).publish(GlosEvent.Pudo.FreightDelivered, { freightId: load.freightId }, { source: 'test' });
    await settle();
    const back = Math.ceil(said.suggestedMax - billed - 1e-9);
    const delivered = (await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door;
    expect(delivered).toMatchObject({ state: 'delivered', owedBack: back });
    expect(owed(ACCOUNT_CODES.DEPOSIT_PERSON, personDid)).toBeCloseTo(0, 2);
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(back, 2);

    // The payout run pays it to the number it came from — raised by one member of staff, approved by another.
    if (back >= 1) {
      const entityId = app.get(EntityService).requireForJurisdiction('KE').entityId;
      const run = (await http().post(`/v1/sbg/entities/${entityId}/payouts/run`).set(operator).send({ by: 'Achieng' }).expect(201)).body;
      const mine = (run.raised as Array<{ payoutId: string; payeeDid: string; owed?: string; amount: number; destination?: { masked: string } }>).find((p) => p.payeeDid === personDid)!;
      expect(mine).toMatchObject({ owed: 'payable.person', amount: back });
      await http().post(`/v1/sbg/payouts/${mine.payoutId}/submit`).set(operator).send({ by: 'Baraka' }).expect(201);
      await http().post(`/v1/sbg/payouts/${mine.payoutId}/settle`).set(operator).send({ providerRef: `SBX${digits()}` }).expect(201);
      expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(0, 2);
    }
    expect(app.get(BooksService).balances(app.get(EntityService).requireForJurisdiction('KE').entityId)).toEqual({ balanced: true, drift: 0 });

    // 2026-11-15 — the hold: delivered with a dent noted at the door and nothing at pickup; the person reports it in the hold
    // with a photo; step 3 gives the carriage price back to their number, and the books still balance.
    const store = (dispatch as unknown as { freights: { get(id: string): Record<string, unknown>; set(id: string, f: Record<string, unknown>): void } }).freights;
    store.set(load.freightId, { ...store.get(load.freightId), status: 'delivered', deliveredAt: new Date().toISOString(), proofOfDelivery: { receiverName: 'Wanjiku', photoRef: 'pod-1', exceptions: [{ kind: 'damaged', count: 1 }] }, heldPay: { until: new Date(Date.now() + 24 * 3_600_000).toISOString() } });
    expect((await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door).toMatchObject({ freightId: load.freightId, heldUntil: expect.any(String), canReport: true });
    const dataUrl = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`dent:${digits()}`)]).toString('base64')}`;
    const photoRef = (await http().post('/v1/sbg/media').set(sender).send({ kind: 'dispute', dataUrl }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/dispatch/freight/${load.freightId}/claim`).set(sender).send({ kind: 'damaged', description: 'Dented on one side', photoRef }).expect(201);
    expect((await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door).toMatchObject({ reported: true });
    expect(dispatch.readHold(load.freightId)).toMatchObject({ step: 'arose_in_carriage', outcome: 'refund' });
    await http().post(`/v1/sbg/holds/${load.freightId}/apply`).set(operator).send({ by: 'Achieng' }).expect(201);
    const refunded = (await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door;
    expect(refunded.owedBack).toBe(back + Math.ceil(billed - 1e-9));
    expect(refunded.holdWords).toMatch(/^Step 3/);
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(Math.ceil(billed - 1e-9), 2);
    expect(dispatch.requireFreightPublic(load.freightId).driverPaid).toBeFalsy();
    expect(app.get(BooksService).balances(app.get(EntityService).requireForJurisdiction('KE').entityId)).toEqual({ balanced: true, drift: 0 });
  });

  // 2026-12-09 — sorted into a bag already: taken out of it as it is held for the door — the bag and the box in ONE write (B2).
  it('sorted into a bag already: out of the bag as it is held, the bag and the box written in one write', async () => {
    const { sender, senderPhone, personDid, backId, hubId } = await goodsComingBack();
    const sorted = app.get(MdpService).sortParcel(hubId, backId);
    expect(app.get(ToteService).byCodeMaybe(sorted.toteCode)!.parcels).toContain(backId);
    const said = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body;
    // 2026-12-10 — ONE ACT, ONE WRITE: asked, and its write failing — still in its bag, not held for a door, and the payment just
    // opened closed again: nobody is asked to pay for a door that was not kept. The request stays, lapsed, with its number.
    failNextCommitForTests(undefined, 'pudo-parcels');
    try {
      await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 9, Riverside Drive', maxSpend: said.suggestedMax, phone: senderPhone }).expect(500);
      expect(armedForTests()).toBe(false);
    } finally {
      failNextCommitForTests(false);
    }
    expect(app.get(ToteService).byCodeMaybe(sorted.toteCode)!.parcels).toContain(backId);
    expect(app.get(ParcelService).get(backId)).toMatchObject({ toteId: sorted.toteId });
    expect(app.get(ParcelService).get(backId).doorHold).toBeUndefined();
    expect(app.get(PersonDoorService).viewFor(personDid, backId)).toMatchObject({ state: 'lapsed' });
    const notKept = fundingOf(personDid);
    expect(notKept).toMatchObject({ status: 'expired' });
    // M-Pesa had asked them already, and they pay all the same, late: owed back whole, told in the bell in their own language,
    // and the next payout run sends it to the number it came from — the sweeps between forget nothing.
    app.get(PersonDoorService).sweep(Date.now() + 16 * 60_000);
    app.get(PersonDoorService).sweep(Date.now() + 3 * 86_400_000);
    await http().post(`/v1/rails/funding/${notKept.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: said.suggestedMax }).expect(201);
    await settle();
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(said.suggestedMax, 2);
    expect(app.get(DispatchService).bringsBackLoads().some((f) => f.bringsBack?.parcelId === backId)).toBe(false);
    const bell = ((await http().get('/v1/sbg/notifications/inbox').set(sender).set('x-sbg-lang', 'sw').expect(200)).body.items ?? []) as Array<{ title: string }>;
    expect(bell.map((n) => n.title)).toContain('Malipo yako yanarudi kwako');
    const entityId = app.get(EntityService).requireForJurisdiction('KE').entityId;
    const run = (await http().post(`/v1/sbg/entities/${entityId}/payouts/run`).set(operator).send({ by: 'Achieng' }).expect(201)).body;
    const back = (run.raised as Array<{ payeeDid: string; owed?: string; amount: number; destination?: { masked: string } }>).find((p) => p.payeeDid === personDid);
    expect(back).toMatchObject({ owed: 'payable.person', amount: Math.floor(said.suggestedMax), destination: { masked: expect.stringContaining(senderPhone.slice(-3)) } });
    // Past the days a late payment may take, and nothing owed: the number is forgotten.
    await http().post(`/v1/sbg/payouts/${(back as unknown as { payoutId: string }).payoutId}/submit`).set(operator).send({ by: 'Baraka' }).expect(201);
    await http().post(`/v1/sbg/payouts/${(back as unknown as { payoutId: string }).payoutId}/settle`).set(operator).send({ providerRef: `SBX${digits()}` }).expect(201);
    app.get(PersonDoorService).sweep(Date.now() + 8 * 86_400_000);
    expect(app.get(PersonDoorService).viewFor(personDid, backId)).toMatchObject({ state: 'lapsed' });
    expect((app.get(PersonDoorService) as unknown as { refundDestination(did: string): unknown }).refundDestination(personDid)).toBeUndefined();
    const blocks: string[][] = [];
    watchTogetherForTests((written) => blocks.push(written));
    try {
      await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 9, Riverside Drive', maxSpend: said.suggestedMax, phone: senderPhone }).expect(201);
    } finally {
      watchTogetherForTests(undefined);
    }
    expect(app.get(ToteService).byCodeMaybe(sorted.toteCode)!.parcels).not.toContain(backId);
    expect(app.get(ParcelService).get(backId).toteId).toBeUndefined();
    expect(blocks.some((b) => b.includes(`pudo-totes:${sorted.toteId}`) && b.includes(`pudo-parcels:${backId}`))).toBe(true);
  });

  it('a door in a zone its company delivers no doors in is refused, by name — the shop offered instead (zone flags, 2026-11-09)', async () => {
    const { sender, backId, shop } = await goodsComingBack();
    // Kenya’s company keeps one zone round the door, marked no door delivery, published from now.
    const zones = app.get(ZoneMapService);
    const square = [[36.84, -1.29], [36.88, -1.29], [36.88, -1.25], [36.84, -1.25], [36.84, -1.29]];
    const entityId = app.get(EntityService).requireForJurisdiction('KE').entityId;
    zones.importAreas(entityId, { geojson: JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { shapeName: 'Gatehouse' }, geometry: { type: 'Polygon', coordinates: [square] } }] }), source: 'A test survey', licence: 'CC BY 4.0', attribution: 'Its contributors' }, 'N');
    zones.changeZone(entityId, zones.setup(entityId).draft!.zones[0].code, { flags: ['noDoor'] }, 'N');
    zones.publish(entityId, undefined, 'N');
    const said = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body;
    expect(said).toEqual({ outcome: 'no', why: `We do not deliver to doors in Gatehouse: have it collected at a shop there. Collect it at ${shop.name} instead.` });
    const refused = await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 1', maxSpend: 900, phone: '+254712345678' });
    expect(refused.status).toBe(400);
    expect(app.get(ParcelService).get(backId).doorHold).toBeUndefined();
    // Taken off again, on a new map: the doors of the tests after this one are delivered.
    zones.startDraft(entityId, 'N');
    zones.changeZone(entityId, zones.setup(entityId).draft!.zones[0].code, { flags: [] }, 'N');
    zones.publish(entityId, undefined, 'N');
    expect((await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body).toMatchObject({ outcome: 'door' });
  });

  it('a door in another country is refused, as the map service reads the pin; where it cannot say, no further than 100 km', async () => {
    const { sender, backId, shop, hubId } = await goodsComingBack();
    const places = app.get(AddressSearchService);
    const fetcher = places.fetcher;
    const before = process.env.GLOS_GEOCODER_URL;
    // The service answers by the pin: Arusha is in Tanzania, everything else here in Kenya — unless it is out of reach.
    let reachable = true;
    const asked: string[] = [];
    places.fetcher = async (url) => {
      asked.push(url);
      if (!reachable) throw new Error('offline');
      const lat = Number(new URL(url).searchParams.get('lat'));
      return { ok: true, status: 200, json: async () => ({ address: { country_code: lat < -3 ? 'tz' : 'ke' } }) };
    };
    process.env.GLOS_GEOCODER_URL = 'https://geo.example.org';
    try {
      const arusha = { lat: -3.3869, lng: 36.683 };
      const nakuru = { lat: -0.3031, lng: 36.08 };
      // Across the border: refused, by name, before anything is held or asked.
      const across = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(arusha).set(sender).expect(200)).body;
      const hubName = app.get(MdpService).require(hubId).name;
      expect(across).toEqual({ outcome: 'no', why: `Your door is in Tanzania, and ${hubName} is in Kenya: a driver brings it only within Kenya. Collect it at ${shop.name} instead.` });
      const refused = await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...arusha, label: 'Gate 1', maxSpend: 900, phone: '+254712345678' });
      expect([refused.status, refused.body.code]).toEqual([400, 'INVALID_INPUT']);
      expect(app.get(ParcelService).get(backId).doorHold).toBeUndefined();
      expect(asked.some((u) => u.startsWith('https://geo.example.org/reverse?'))).toBe(true);
      // In the hub's country, beyond 100 km: the country decides, so it is offered.
      expect((await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(nakuru).set(sender).expect(200)).body).toMatchObject({ outcome: 'door', suggestedMax: expect.any(Number) });
      // The service out of reach: the older rule stands — no further than 100 km from the hub.
      reachable = false;
      const far = { lat: -0.3032, lng: 36.0801 };
      expect((await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(far).set(sender).expect(200)).body).toMatchObject({ outcome: 'no', why: expect.stringContaining('no further than 100 km') });
      expect((await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body).toMatchObject({ outcome: 'door' });
    } finally {
      places.fetcher = fetcher;
      if (before === undefined) delete process.env.GLOS_GEOCODER_URL;
      else process.env.GLOS_GEOCODER_URL = before;
    }
  });

  it('no driver yet: the most raised by a second M-Pesa ask, drivers told again; not paid in time it stays as it was, paid late it goes back; a driver who takes it fixes the price', async () => {
    const { sender, senderPhone, personDid, backId } = await goodsComingBack();
    const entityId = app.get(EntityService).requireForJurisdiction('KE').entityId;
    const said = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body;
    await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 5', maxSpend: said.suggestedMax, phone: senderPhone }).expect(201);
    await pay(personDid, said.suggestedMax);
    await settle();
    const load = app.get(DispatchService).bringsBackLoads().find((f) => f.bringsBack?.parcelId === backId)!;
    const view = async () => (await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door;
    const raise = (maxSpend: number) => http().post(`/v1/sbg/identity/parcels/${backId}/door/raise`).set(sender).send({ maxSpend });
    expect(await view()).toMatchObject({ state: 'posted', canRaise: true });

    // Only up; and staff ask nothing in a person's name.
    const lower = await raise(said.suggestedMax);
    expect([lower.status, lower.body.code]).toEqual([400, 'INVALID_INPUT']);
    expect((await http().post(`/v1/sbg/identity/parcels/${backId}/door/raise`).set(operator).send({ maxSpend: 99_999 })).status).toBe(403);

    // Asked: the difference, by M-Pesa — nothing raised until it is paid, and not two at once.
    const to = Math.ceil(said.suggestedMax) + 200;
    const diff = to - said.suggestedMax;
    const asked = (await raise(to).expect(201)).body;
    expect(asked).toMatchObject({ state: 'posted', raise: { to, amount: diff, state: 'awaiting', until: expect.any(String) } });
    expect(asked.canRaise).toBeUndefined();
    expect(fundingOf(personDid)).toMatchObject({ purpose: 'door', amount: diff, status: 'awaiting' });
    expect(app.get(DispatchService).requireFreightPublic(load.freightId).maxSpend).toBe(said.suggestedMax);
    expect((await raise(to + 50)).status).toBe(400);

    // Paid: the load's most rises, drivers near the hub are told again, and it is held for this one load like the rest.
    const told: string[] = [];
    const off = app.get(EventBus).subscribe<{ freightId: string }>(GlosEvent.Pudo.FreightPosted, (e) => {
      told.push(e.payload.freightId);
    });
    await pay(personDid, diff);
    await settle();
    off();
    expect(app.get(DispatchService).requireFreightPublic(load.freightId).maxSpend).toBe(to);
    expect(told).toContain(load.freightId);
    expect(await view()).toMatchObject({ state: 'posted', paid: to, maxSpend: to, raise: { state: 'paid', to }, canRaise: true });
    expect(owed(ACCOUNT_CODES.DEPOSIT_PERSON, personDid)).toBeCloseTo(to, 2);
    expect(await inbox(sender)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'door_delivery', title: 'Raised: drivers are told again' })]));

    // A raise not paid in time: the most stays as it was — and its payment, coming late, goes back.
    await raise(to + 100).expect(201);
    const late = fundingOf(personDid);
    app.get(PersonDoorService).sweep(Date.now() + 16 * 60_000);
    expect(app.get(FundingService).get(late.fundingId).status).toBe('expired');
    expect(await view()).toMatchObject({ state: 'posted', paid: to, raise: { state: 'lapsed', why: 'the time to pay ran out' }, canRaise: true });
    await http().post(`/v1/rails/funding/${late.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 100 }).expect(201);
    await settle();
    expect(app.get(DispatchService).requireFreightPublic(load.freightId).maxSpend).toBe(to);
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(100, 2);
    expect(owed(ACCOUNT_CODES.DEPOSIT_PERSON, personDid)).toBeCloseTo(to, 2);

    // Asked again, and a driver takes the load meanwhile: its price is fixed, the raise closed, nothing more raised.
    await raise(to + 300).expect(201);
    const open = fundingOf(personDid);
    const driver = app.get(DriverService).register({ displayName: 'Raise', fullName: 'Raise Driver', nationalId: `ID-RD-${digits()}`, mobile: `+2547${digits()}8`, licenceClasses: ['truck'], licenceNumber: `L-${digits()}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), criminalRecordClear: true });
    app.get(DriverService).submitKyc(driver.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    app.get(DriverService).decideKyc(driver.did, true);
    app.get(FleetService).couple(driver.did, app.get(VehicleService).register({ plate: `KDR ${digits().slice(0, 3)}R`, vehicleClass: 'truck', truckSubtype: 'tipper', capacityKg: 10_000, ownerName: 'X', baseFee: 0.5, pricePerKm: 0.1 }).vehicleId);
    declared(app, 'driver', driver.did);
    const dispatch = app.get(DispatchService);
    const offer = dispatch.suggest(driver.did, { from: load.pickupLocation, to: load.pickupLocation }).find((o) => o.ref === load.freightId)!;
    dispatch.claim(offer.offerId);
    expect(app.get(FundingService).get(open.fundingId).status).toBe('expired');
    // Taken: the price is fixed, and nothing about a raise is shown any more.
    const taken = await view();
    expect(taken.state).toBe('taken');
    expect(taken.raise).toBeUndefined();
    expect(taken.canRaise).toBeUndefined();
    const fixed = await raise(to + 400);
    expect([fixed.status, fixed.body.detail]).toEqual([400, `A driver has taken load ${load.code}: its price is fixed.`]);
    expect(app.get(BooksService).balances(entityId)).toEqual({ balanced: true, drift: 0 });
  });

  it('a raise M-Pesa takes back: a load nobody has taken goes to the shop, and what goes back is what is left', async () => {
    const { sender, senderPhone, personDid, backId } = await goodsComingBack();
    const entityId = app.get(EntityService).requireForJurisdiction('KE').entityId;
    const said = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body;
    await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 6', maxSpend: said.suggestedMax, phone: senderPhone }).expect(201);
    await pay(personDid, said.suggestedMax);
    await settle();
    const to = Math.ceil(said.suggestedMax) + 150;
    await http().post(`/v1/sbg/identity/parcels/${backId}/door/raise`).set(sender).send({ maxSpend: to }).expect(201);
    const raised = fundingOf(personDid);
    await pay(personDid, to - said.suggestedMax);
    await settle();
    await http().post(`/v1/rails/funding/${raised.fundingId}/reverse`).set(operator).send({ reason: 'the payer disputed it' }).expect(201);
    await settle();
    const door = (await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door;
    expect(door).toMatchObject({ state: 'to_shop', owedBack: said.suggestedMax });
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(said.suggestedMax, 2);
    expect(owed(ACCOUNT_CODES.DEPOSIT_PERSON, personDid)).toBeCloseTo(0, 2);
    expect(app.get(BooksService).balances(entityId)).toEqual({ balanced: true, drift: 0 });
  });

  it('paid too late: the box went on to the shop, and the payment goes back whole', async () => {
    const { sender, senderPhone, personDid, backId } = await goodsComingBack();
    const said = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body;
    await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 9', maxSpend: said.suggestedMax, phone: senderPhone }).expect(201);
    const funding = fundingOf(personDid);
    // The window runs out: it carries on to the shop as its label says, and the request is closed.
    app.get(PersonDoorService).sweep(Date.now() + 16 * 60_000);
    expect(app.get(ParcelService).get(backId).doorHold).toBeUndefined();
    expect(app.get(FundingService).get(funding.fundingId).status).toBe('expired');
    expect((await http().get(`/v1/sbg/identity/parcels/${backId}`).set(sender).expect(200)).body.door).toMatchObject({ state: 'lapsed' });
    // The money comes after all: credited, and owed back whole — no load posted for it.
    await http().post(`/v1/rails/funding/${funding.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: said.suggestedMax }).expect(201);
    await settle();
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(said.suggestedMax, 2);
    expect(app.get(DispatchService).bringsBackLoads().some((f) => f.bringsBack?.parcelId === backId)).toBe(false);
    expect(await inbox(sender)).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'door_delivery', title: 'Your payment goes back to you' })]));
  });

  it('no driver has taken it: to the shop instead — a new parcel paid there in cash, all of it back', async () => {
    const { sender, senderPhone, personDid, backId, shop } = await goodsComingBack();
    const said = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body;
    await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 2', maxSpend: said.suggestedMax, phone: senderPhone }).expect(201);
    await pay(personDid, said.suggestedMax);
    await settle();
    const load = app.get(DispatchService).bringsBackLoads().find((f) => f.bringsBack?.parcelId === backId)!;
    const sent = (await http().post(`/v1/sbg/identity/parcels/${backId}/door/cancel`).set(sender).expect(201)).body;
    expect(sent).toMatchObject({ state: 'to_shop', shopName: shop.name, owedBack: said.suggestedMax, shopParcelId: expect.stringMatching(/^PUD-/) });
    expect(app.get(DispatchService).requireFreightPublic(load.freightId).status).toBe('cancelled');
    expect(app.get(ParcelService).get(sent.shopParcelId)).toMatchObject({ status: 'At_MDP', payAtCollection: expect.objectContaining({ amount: expect.any(Number) }) });
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(said.suggestedMax, 2);
    expect(owed(ACCOUNT_CODES.DEPOSIT_PERSON, personDid)).toBeCloseTo(0, 2);
    // Not twice.
    expect((await http().post(`/v1/sbg/identity/parcels/${backId}/door/cancel`).set(sender)).status).toBeGreaterThanOrEqual(400);
  });

  it('a raise asked days later: its number kept for the days a late payment may take from that ask, not from the first — and the morning run sends it back by itself', async () => {
    const { sender, senderPhone, personDid, backId } = await goodsComingBack();
    const entityId = app.get(EntityService).requireForJurisdiction('KE').entityId;
    const doors = app.get(PersonDoorService);
    const numberOf = (did: string) => (doors as unknown as { refundDestination(d: string): { masked: string } | undefined }).refundDestination(did);
    const said = (await http().get(`/v1/sbg/identity/parcels/${backId}/door`).query(near).set(sender).expect(200)).body;
    await http().post(`/v1/sbg/identity/parcels/${backId}/door`).set(sender).send({ ...near, label: 'Gate 4', maxSpend: said.suggestedMax, phone: senderPhone }).expect(201);
    await pay(personDid, said.suggestedMax);
    await settle();
    const day = 86_400_000;
    const t0 = Date.now();
    // Five days on and no driver yet: the most raised by a second ask — not paid in time.
    const to = Math.ceil(said.suggestedMax) + 120;
    const diff = to - said.suggestedMax;
    await doors.raise(personDid, backId, { maxSpend: to }, t0 + 5 * day);
    const raised = fundingOf(personDid);
    expect(raised).toMatchObject({ amount: diff, status: 'awaiting' });
    doors.sweep(t0 + 5 * day + 16 * 60_000);
    expect(app.get(FundingService).get(raised.fundingId).status).toBe('expired');
    // Sent to the shop instead: all of it owed back, and paid back to the number it came from.
    await http().post(`/v1/sbg/identity/parcels/${backId}/door/cancel`).set(sender).expect(201);
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(said.suggestedMax, 2);
    const run = (await http().post(`/v1/sbg/entities/${entityId}/payouts/run`).set(operator).send({ by: 'Achieng' }).expect(201)).body;
    const first = (run.raised as Array<{ payeeDid: string; payoutId: string }>).find((p) => p.payeeDid === personDid)!;
    await http().post(`/v1/sbg/payouts/${first.payoutId}/submit`).set(operator).send({ by: 'Baraka' }).expect(201);
    await http().post(`/v1/sbg/payouts/${first.payoutId}/settle`).set(operator).send({ providerRef: `SBX${digits()}` }).expect(201);
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(0, 2);
    // Eight days after the first ask, three after the raise: nothing owed, and the number still kept — the raise may yet be paid.
    doors.sweep(t0 + 8 * day);
    expect(numberOf(personDid)).toMatchObject({ masked: expect.stringContaining(senderPhone.slice(-3)) });
    // Paid after all: owed back, told, and the next morning's run raises it to that number by itself; one member of staff sends it.
    await http().post(`/v1/rails/funding/${raised.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: diff }).expect(201);
    await settle();
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(Math.ceil(diff), 2); // whole shillings, rounded their way
    expect((await inbox(sender)).filter((n) => n.title === 'Your payment goes back to you')).toHaveLength(1);
    const ninth = new Date(t0 + 9 * day);
    const morning = Date.UTC(ninth.getUTCFullYear(), ninth.getUTCMonth(), ninth.getUTCDate(), 9, 0); // 12:00 in Nairobi
    expect(app.get(MorningPayoutRun).tick(morning).map((r) => r.entityId)).toContain(entityId);
    const back = app.get(PayoutService).list({ payeeDid: personDid }).find((p) => p.status === 'requested')!;
    expect(back).toMatchObject({ owed: 'payable.person', amount: Math.ceil(diff), requestedBy: { name: 'SeeBuyGet morning run' }, destination: { masked: expect.stringContaining(senderPhone.slice(-3)) } });
    await http().post(`/v1/sbg/payouts/${back.payoutId}/submit`).set(operator).send({ by: 'Achieng' }).expect(201);
    await http().post(`/v1/sbg/payouts/${back.payoutId}/settle`).set(operator).send({ providerRef: `SBX${digits()}` }).expect(201);
    expect(owed(ACCOUNT_CODES.PAYABLE_PERSON, personDid)).toBeCloseTo(0, 2);
    // Past the days a late payment may take from the raise, and nothing owed: the number is forgotten.
    doors.sweep(t0 + 5 * day + 8 * day);
    expect(numberOf(personDid)).toBeUndefined();
  });
});
