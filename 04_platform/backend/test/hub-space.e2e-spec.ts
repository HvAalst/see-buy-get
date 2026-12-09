import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { contentPhotoOver, CONTENTS_PNG } from './content-photo';
import { declared } from './declared';
import { AGREED } from './agreed';
import { ToteService } from '../src/modules/pudo/tote.service';
import { MdpService } from '../src/modules/pudo/mdp.service';
import { VendorService } from '../src/modules/pudo/vendor.service';
import { NotificationService } from '../src/modules/pudo/notification.service';
import { aBus } from './a-bus';
import { AuthService } from '../src/foundation/auth/auth.service';
import { sayWhyFor } from '../src/foundation/http/problem.filter';
import { staffOnboardsShop } from './staff-onboards-a-shop';

type Auth = Record<string, string>;
interface Hub {
  mdpId: string;
  did: string;
  name: string;
  token: Auth;
}
interface Shop {
  did: string;
  token: Auth;
}

/**
 * 2026-11-02 — A HUB DECLARES ITS SPACE, AND A FULL ONE IS ROUTED AROUND, over the wire (the owner: "shouldn't a hub also
 * declare its space?"). Its owner says how many bags its floor holds and how many parcels it sorts a day — at sign-up or on
 * its start screen; its people read it, and neither they nor staff say it. What stands on the floor is counted: bags waiting
 * to be sorted and bags going out, never a flat empty one. A full floor sends the next bag to another approved hub for the
 * zone; with none, the bag waits where it is, offered to nobody, and its holder is told once; room freed, it goes on by
 * itself and the holder is told. A driver dropping bags is never turned away: the floor shows over-full. A full day goes to
 * another hub with room today, or goes on. A hub that never said is never full, and is asked.
 */
describe('a hub declares its space, and a full hub is routed around, over the wire', () => {
  let app: INestApplication;
  /** 2026-12-03 — what a scan of a bag's tag hands over: its QR code, with the bag's secret in it. */
  const qrOf = (code: string) => {
    const totes = app.get(ToteService);
    return totes.sticker(totes.requireByCode(code)).qr;
  };
  let http: () => ReturnType<typeof request>;
  let operator: Auth;
  const bearer = (token: string): Auth => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tag = digits();
  let seq = 0;
  let store: { vendorId: string; token: Auth };
  /** Two buses on staff's corridor list, the bags of these tests loaded onto them. */
  let busOne = '';
  let busTwo = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    const made = (await http().post('/v1/sbg/vendors').set(operator).send({ ...AGREED, name: `Space Store ${tag}`, callbackUrl: 'https://store.example/hook' }).expect(201)).body;
    const token = bearer((await http().post('/v1/sbg/vendors/login').send({ vendorId: made.vendorId, secret: made.secret }).expect(201)).body.token.access_token);
    const funded = await http().post(`/v1/sbg/vendors/${made.vendorId}/top-up`).set(token).send({ amount: 20000 }).expect(201);
    await http().post(`/v1/rails/funding/${funded.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 20000 }).expect(201);
    store = { vendorId: made.vendorId, token };
    busOne = await aBus(app, operator, 'Space bus one');
    busTwo = await aBus(app, operator, 'Space bus two');
  });

  afterAll(async () => {
    await app?.close();
  });

  const photo = async (who: Auth, kind: string) => {
    seq += 1;
    const dataUrl = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${tag}:${seq}`)]).toString('base64')}`;
    return (await http().post('/v1/sbg/media').set(who).send({ kind, dataUrl }).expect(201)).body.mediaId as string;
  };

  /** 2026-12-09 — each shop's and hub's own sign-in, by where a bag stands (its shop's did, or its hub's id). */
  const holders = new Map<string, Auth>();

  async function aShop(shopName: string, zone: string): Promise<Shop> {
    const u = digits();
    const hours = { open: '00:00', close: '23:59' };
    const reg = await staffOnboardsShop(() => http(), operator, {
        shopName, zone, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours },
        fullName: `${shopName} owner`, nationalId: `ID-SPC-${u}`, mobile: `+2547${u}9`, deviceImei: `IMEI-SPC-${u}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      });
    const did = reg.body.did as string;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const shopPhoto = async (kind: string) => (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(token).send({ idCopyRef: await shopPhoto('kyc_id'), tradingLicenceRef: await shopPhoto('kyc_licence'), shopPhotoRefs: [await shopPhoto('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    const asked = await http().post(`/v1/sbg/agents/${did}/top-up`).set(operator).send({ amount: 50 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 50 }).expect(201);
    // Room at the counter for every bag these tests close there: the hub's floor is what is under test, not the shop's.
    await http().post(`/v1/sbg/agents/${did}/bag-bays`).set(token).send({ bays: 10 }).expect(201);
    holders.set(did, token);
    return { did, token };
  }

  /** A hub staff register, approved by them: with its space said, or not. */
  async function aHub(name: string, zones: string[], space?: { bagPlaces: number; sortPerDay: number }): Promise<Hub> {
    const hub = (await http().post('/v1/sbg/mdps').set(operator).send({ name, zones, location: { lat: -1.25, lng: 36.9 }, ...(space ?? {}) }).expect(201)).body;
    declared(app, 'hub', hub.did);
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token);
    holders.set(hub.mdpId, token);
    return { mdpId: hub.mdpId, did: hub.did, name: hub.name, token };
  }

  /** A store's parcel taken in at `from`, for `to`. */
  async function aParcel(from: Shop, to: Shop): Promise<string> {
    const order = (await http().post('/v1/sbg/inbound/orders').set(store.token).send({ vendorId: store.vendorId, originPudoDid: from.did, destPudoDid: to.did, buyerMobile: `+2547${digits()}1`, size: 'M', weightKg: 2, contentPhotoRef: await contentPhotoOver(app.getHttpServer(), store.token) }).expect(201)).body;
    await http().post(`/v1/sbg/parcels/${order.parcel.parcelId}/intake`).set(from.token).send({ agentDid: from.did }).expect(201);
    return order.parcel.parcelId as string;
  }

  /** A bag at `from` for `zone`, with one new parcel for `to` in it, closed on a photograph — and so offered, or held. */
  async function aClosedBag(from: Shop, to: Shop, zone: string): Promise<{ code: string; parcelId: string }> {
    const parcelId = await aParcel(from, to);
    const code = (await http().post(`/v1/sbg/agents/${from.did}/totes`).set(from.token).send({ destZone: zone }).expect(201)).body.code as string;
    await http().post(`/v1/sbg/agents/${from.did}/totes/${code}/fill`).set(from.token).send({ parcelId }).expect(201);
    await http().post(`/v1/sbg/agents/${from.did}/totes/${code}/seal`).set(from.token).send({ acknowledgeShortShip: true, shortShipReason: 'in a bag of its own', closure: { photoRef: await photo(from.token, 'seal') } }).expect(201);
    return { code, parcelId };
  }

  const bag = async (code: string) => (await http().get(`/v1/sbg/totes/${code}`).set(operator).expect(200)).body;
  const spaceOf = async (hub: Hub) => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/space`).set(hub.token).expect(200)).body;
  const told = async (who: Auth, title: RegExp) =>
    ((await http().get('/v1/sbg/notifications/inbox').set(who).expect(200)).body.items as Array<{ kind: string; title: string; body: string; link?: string }>).filter((n) => n.kind === 'hub_space' && title.test(n.title));
  /**
   * A bag put on the bus, by the shop or hub it stands at (2026-12-09, S9: staff do not stand in at a counter). Answers as a request
   * does: awaited for its answer, or `.expect(status)` for an answer with that status.
   */
  const load = (code: string, badge = busOne): PromiseLike<request.Response> & { expect(status: number): Promise<request.Response> } => {
    const go = async (): Promise<request.Response> => {
      const at = (await bag(code)).locationId as string;
      const holder = holders.get(at);
      if (!holder) throw new Error(`no sign-in kept for ${at}, where bag ${code} stands`);
      return http().post(`/v1/sbg/totes/${code}/load`).set(holder).send({ driverBadgeId: badge });
    };
    return {
      then: (ok, ko) => go().then(ok, ko),
      expect: async (status: number) => {
        const res = await go();
        if (res.status !== status) throw new Error(`expected ${status}, got ${res.status}: ${JSON.stringify(res.body)}`);
        return res;
      },
    };
  };
  /** A bag dropped at a hub: taken, whatever its floor holds. */
  const drop = async (hub: Hub, code: string) => (await http().post(`/v1/sbg/mdps/${hub.mdpId}/drop-bag`).set(hub.token).send({ code, bagQr: qrOf(code), receipt: { photoRef: await photo(hub.token, 'seal'), asClosed: true } }).expect(201)).body;

  /** A motorcycle courier on shift at the shops, and what they are offered around them. */
  async function aRider(): Promise<() => Promise<string[]>> {
    seq += 1;
    const u = `${tag}${seq}`;
    const d = (await http().post('/v1/sbg/drivers/onboard').set(operator).send({ displayName: 'Juma', fullName: 'Juma Rider', nationalId: `DRV-SPC-${u}`, mobile: `+2547${digits().slice(-6)}${seq}`, licenceClasses: ['bike'] }).expect(201)).body;
    declared(app, 'driver', d.did);
    const moto = (await http().post('/v1/sbg/vehicles').set(operator).send({ plate: `SP-${u}`, vehicleClass: 'bike', energy: 'pedal', ownerName: 'Juma' }).expect(201)).body;
    await http().post(`/v1/sbg/fleet/drivers/${d.did}/start-session`).set(operator).send({ vehicleId: moto.vehicleId }).expect(201);
    return async () =>
      ((await http().post(`/v1/sbg/fleet/drivers/${d.did}/suggest-nearby`).set(operator).send({ at: { lat: -1.286, lng: 36.817 }, radiusKm: 5 }).expect(201)).body.offers as Array<{ ref: string }>).map((o) => o.ref);
  }

  it('is said by the hub’s owner — at sign-up or on its start screen — read by its people, and said by neither them nor staff; one that never said is never full, and is asked', async () => {
    // AT SIGN-UP ("About your hub"): two numbers, or neither; a number out of bounds is refused before anything is made.
    const signUp = async (u: string, space: Record<string, unknown>, status: number) => {
      const phone = `+2547${u}5`;
      const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
      await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
      return (await http().post('/v1/sbg/auth/signup').send({ ...AGREED, role: 'mdp', email: `ghala.${u}@depot.example`, password: 'mabati-na-misumari-4', phone, profile: { mdp: { name: `Ghala ${u}`, zones: [`SU${u}`], country: 'KE', location: { lat: -1.3, lng: 36.9 }, ...space } } }).expect(status)).body;
    };
    const refused = await signUp(digits(), { bagPlaces: 0, sortPerDay: 600 }, 400);
    expect(refused).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'bagPlaces' } });
    expect(await signUp(digits(), { bagPlaces: 40 }, 400)).toMatchObject({ params: { field: 'sortPerDay' } });
    const said = await signUp(digits(), { bagPlaces: 40, sortPerDay: 600 }, 201);
    const saidToken = bearer(said.token.access_token as string);
    const own = ((await http().get('/v1/sbg/mdps').set(saidToken).expect(200)).body as Array<{ did: string; bagPlaces?: number; space?: Record<string, unknown> }>).find((m) => m.did === said.did);
    expect(own).toMatchObject({ bagPlaces: 40, sortPerDay: 600, space: { declared: true, bagPlaces: 40, sortPerDay: 600, free: 40, onFloor: 0, sortedToday: 0, floorFull: false, dayFull: false } });
    const silent = await signUp(digits(), {}, 201);
    const silentRow = ((await http().get('/v1/sbg/mdps').set(bearer(silent.token.access_token as string)).expect(200)).body as Array<{ did: string; space?: Record<string, unknown> }>).find((m) => m.did === silent.did);
    expect(silentRow?.space).toMatchObject({ declared: false, floorFull: false, dayFull: false, noRoom: false });

    // ON ITS START SCREEN: the owner says it; staff are refused by name; a number out of bounds is refused.
    const hub = await aHub(`Space Hub ${tag}`, [`SpaceZ${tag}`]);
    expect(await spaceOf(hub)).toMatchObject({ declared: false, onFloor: 0, floorFull: false, noRoom: false });
    expect((await http().put(`/v1/sbg/mdps/${hub.mdpId}/space`).set(operator).send({ bagPlaces: 10, sortPerDay: 100 }).expect(403)).body.detail).toMatch(/Staff change nothing in its name/);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/space`).set(hub.token).send({ bagPlaces: 0, sortPerDay: 100 }).expect(400);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/space`).set(hub.token).send({ bagPlaces: 10.5, sortPerDay: 100 }).expect(400);
    expect((await http().put(`/v1/sbg/mdps/${hub.mdpId}/space`).set(hub.token).send({ bagPlaces: 10, sortPerDay: 100 }).expect(200)).body).toMatchObject({ declared: true, bagPlaces: 10, sortPerDay: 100, free: 10, saidAt: expect.any(String) });
    // Another hub reads nothing of it; staff read it.
    const other = await aHub(`Other Space Hub ${tag}`, [`OtherZ${tag}`]);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/space`).set(other.token).expect(403);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/space`).set(other.token).send({ bagPlaces: 1, sortPerDay: 1 }).expect(403);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/space`).set(operator).expect(200)).body).toMatchObject({ bagPlaces: 10 });

    // ITS PEOPLE read it, and are refused its saying — the owner's door.
    const phone = `+2547${digits()}3`;
    const added = (await http().post('/v1/sbg/hub/staff').set(hub.token).send({ phone, name: 'Otieno' }).expect(201)).body;
    // 2026-12-08 — invited is nobody yet: the hub's level counts the people working its floor.
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).expect(200)).body.people).toBe(1);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `sakafu${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const person = bearer((await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token as string);
    await http().post(`/v1/sbg/shop-invitations/${added.memberId}/accept`).set(person).expect(201);
    const staff = bearer((await http().post(`/v1/sbg/hubs/${hub.did}/staff-session`).set(person).expect(201)).body.token.access_token as string);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/space`).set(staff).expect(200)).body).toMatchObject({ bagPlaces: 10, sortPerDay: 100 });
    expect((await http().put(`/v1/sbg/mdps/${hub.mdpId}/space`).set(staff).send({ bagPlaces: 99, sortPerDay: 999 }).expect(403)).body.detail).toMatch(/owner/);
    // Joined, they count, and read the level; its doors and bag size are the owner's to say.
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/level`).set(staff).expect(200)).body).toMatchObject({ people: 2 });
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(staff).send({ doors: 2, bagUnits: 10 }).expect(403);
    expect(await spaceOf(hub)).toMatchObject({ bagPlaces: 10, sortPerDay: 100 });

    // ONE THAT NEVER SAID IS NEVER FULL: a bag on its floor, and the next bag for it is offered all the same.
    const zone = `NeverZ${tag}`;
    const never = await aHub(`Never Said Hub ${tag}`, [zone]);
    const from = await aShop(`Never From ${tag}`, `NeverFrom${tag}`);
    const to = await aShop(`Never To ${tag}`, zone);
    const first = await aClosedBag(from, to, zone);
    expect(await bag(first.code)).toMatchObject({ status: 'available', toHubId: never.mdpId });
    await load(first.code).expect(201);
    await drop(never, first.code);
    expect(await spaceOf(never)).toMatchObject({ declared: false, inbound: 1, onFloor: 1, floorFull: false, noRoom: false });
    const second = await aClosedBag(from, to, zone);
    expect((await bag(second.code)).waitsForRoom).toBeUndefined();
  });

  it('2026-12-08 — has a level worked out from what it declares and its people, never typed; its owner says its doors and bag size, within what its country allows', async () => {
    const hub = await aHub(`Level Hub ${tag}`, [`LevelZ${tag}`]);
    const levelOf = async (who: Auth = hub.token) => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/level`).set(who).expect(200)).body;
    // A new hub of one person, one door, no day said: thin, with a standard bag.
    expect(await levelOf()).toMatchObject({ mdpId: hub.mdpId, level: 'thin', people: 1, doors: 1, bagUnits: 10, bagUnitsMin: 10, bagUnitsMax: 40 });
    expect((await levelOf()).sortPerDay).toBeUndefined();
    // Saying it sorts 500 a day makes it standard; staff read the same.
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/space`).set(hub.token).send({ bagPlaces: 20, sortPerDay: 500 }).expect(200);
    expect(await levelOf(operator)).toMatchObject({ level: 'standard', sortPerDay: 500 });
    // Another hub reads nothing of it and says nothing for it; staff say nothing in its name.
    const other = await aHub(`Level Other ${tag}`, [`LevelOtherZ${tag}`]);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/level`).set(other.token).expect(403);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(other.token).send({ doors: 2, bagUnits: 10 }).expect(403);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(operator).send({ doors: 2, bagUnits: 10 }).expect(403);
    // Out of bounds is refused before anything is written: no door, half a door, a bag smaller than standard, a bag above the country's most.
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 0, bagUnits: 10 }).expect(400);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 1.5, bagUnits: 10 }).expect(400);
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 1, bagUnits: 9 }).expect(400);
    expect((await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 1, bagUnits: 50 }).expect(400)).body).toMatchObject({ code: 'VALIDATION_FAILED', params: { field: 'bagUnits' } });
    expect(await levelOf()).toMatchObject({ level: 'standard', doors: 1, bagUnits: 10 });
    // Two doors make it a sort centre; its bags hold 40 units from now.
    expect((await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 2, bagUnits: 40 }).expect(200)).body).toMatchObject({ level: 'sort_centre', doors: 2, bagUnits: 40 });
    const opened = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/totes`).set(hub.token).expect(201)).body;
    expect(app.get(ToteService).requireByCode(opened.code).capacityUnits).toBe(40);
    // Its country allows more: 50 is taken. Lowered again, the hub's bags never exceed what the country allows now.
    const entityId = 'sbg-ke';
    try {
      await http().post(`/v1/sbg/entities/${entityId}/hub-bag-units-max`).set(operator).send({ units: 60 }).expect(201);
      expect((await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 2, bagUnits: 50 }).expect(200)).body).toMatchObject({ bagUnits: 50, bagUnitsMax: 60 });
      await http().post(`/v1/sbg/entities/${entityId}/hub-bag-units-max`).set(operator).send({ units: 30 }).expect(201);
      expect(await levelOf()).toMatchObject({ bagUnits: 30, bagUnitsMax: 30 });
      // The country's knob has its own bounds.
      await http().post(`/v1/sbg/entities/${entityId}/hub-bag-units-max`).set(operator).send({ units: 9 }).expect(400);
      await http().post(`/v1/sbg/entities/${entityId}/hub-bag-units-max`).set(operator).send({ units: 201 }).expect(400);
    } finally {
      await http().post(`/v1/sbg/entities/${entityId}/hub-bag-units-max`).set(operator).send({ units: 40 });
    }
    // Back to one door and a standard bag: it is standard again (500 a day), and a bag opened now is standard.
    expect((await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 1, bagUnits: 10 }).expect(200)).body).toMatchObject({ level: 'standard', doors: 1, bagUnits: 10 });
    const plain = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/totes`).set(hub.token).expect(201)).body;
    expect(app.get(ToteService).requireByCode(plain.code).capacityUnits).toBeUndefined();
  });

  it('counts what stands on the floor — bags waiting to be sorted and bags going out, never a flat empty one — and sends the next bag to another hub for the zone when it is full; with none, it waits, is offered to nobody, and its holder is told once — and goes on when the owner raises the places', async () => {
    const zone = `RouteZ${tag}`;
    const first = await aHub(`First Hub ${tag}`, [zone], { bagPlaces: 1, sortPerDay: 500 });
    const second = await aHub(`Second Hub ${tag}`, [zone], { bagPlaces: 2, sortPerDay: 500 });
    const from = await aShop(`Route From ${tag}`, `RouteFrom${tag}`);
    const to = await aShop(`Route To ${tag}`, zone);
    const offered = await aRider();

    // A flat empty bag takes no place; a bag opened for a destination does.
    const flat = (await http().post(`/v1/sbg/mdps/${first.mdpId}/totes`).set(first.token).expect(201)).body.code as string;
    expect(await spaceOf(first)).toMatchObject({ onFloor: 0, free: 1, floorFull: false });
    await http().post(`/v1/sbg/totes/${flat}/assign`).set(first.token).send({ destinationNodeId: to.did, destinationLabel: 'Route To' }).expect(201);
    await http().post(`/v1/sbg/mdps/${first.mdpId}/totes`).set(first.token).expect(201); // another flat one
    expect(await spaceOf(first)).toMatchObject({ inbound: 0, outbound: 1, onFloor: 1, free: 0, floorFull: true, noRoom: true });

    // The first hub is full: the next bag goes to the second, which serves the zone too.
    const one = await aClosedBag(from, to, zone);
    expect(await bag(one.code)).toMatchObject({ status: 'available', toHubId: second.mdpId });
    expect((await bag(one.code)).waitsForRoom).toBeUndefined();
    const two = await aClosedBag(from, to, zone);
    expect(await bag(two.code)).toMatchObject({ toHubId: second.mdpId });
    expect(await spaceOf(second)).toMatchObject({ onFloor: 0, comingIn: 2, floorFull: false, noRoom: true });

    // Neither has room: it waits at the shop, offered to nobody, handed to no driver, and the shop is told — once.
    const three = await aClosedBag(from, to, zone);
    expect(await bag(three.code)).toMatchObject({ status: 'available', waitsForRoom: { hubId: first.mdpId, hubName: first.name } });
    expect(await offered()).toEqual(expect.arrayContaining([one.code, two.code]));
    expect(await offered()).not.toContain(three.code);
    expect((await load(three.code).expect(409)).body).toMatchObject({ code: 'BAG_WAITS_FOR_ROOM' });
    const waits = await told(from.token, new RegExp(`Bag ${three.code} waits for room`));
    expect(waits).toHaveLength(1);
    expect(waits[0]).toMatchObject({ link: '/?go=bag' });
    expect(waits[0].body).toMatch(/no room on its floor .* it is offered to drivers again by itself when there is room/);
    expect(((await http().get(`/v1/sbg/agents/${from.did}/bag-plan`).set(from.token).expect(200)).body.bags as Array<{ code: string; waitsFor?: string }>).find((b) => b.code === three.code)).toMatchObject({ waitsFor: first.name });
    expect(await spaceOf(first)).toMatchObject({ waiting: 1 });
    await http().post('/v1/sbg/dispatch/publish-ready').set(operator).expect(201);
    expect(await told(from.token, new RegExp(`Bag ${three.code} waits for room`))).toHaveLength(1);

    // The first hub's owner raises its places: the bag goes on by itself, to it, and the shop is told.
    await http().put(`/v1/sbg/mdps/${first.mdpId}/space`).set(first.token).send({ bagPlaces: 3, sortPerDay: 500 }).expect(200);
    const gone = await bag(three.code);
    expect(gone.waitsForRoom).toBeUndefined();
    expect(gone).toMatchObject({ toHubId: first.mdpId });
    expect(await told(from.token, new RegExp(`Bag ${three.code} can go on`))).toHaveLength(1);
    expect(await offered()).toContain(three.code);
  });

  it('takes every bag a driver drops, a full floor shown over-full; a bag for the only hub of its zone waits at its shop, and goes on by itself once a bag is collected off that floor', async () => {
    const zone = `FloorZ${tag}`;
    const hub = await aHub(`Floor Hub ${tag}`, [zone], { bagPlaces: 2, sortPerDay: 500 });
    const north = await aShop(`Floor North ${tag}`, `FloorNorth${tag}`);
    const waitingShop = await aShop(`Floor East ${tag}`, `FloorEast${tag}`);
    const south = await aShop(`Floor South ${tag}`, zone);
    const one = await aClosedBag(north, south, zone);
    const two = await aClosedBag(north, south, zone);
    expect([(await bag(one.code)).toHubId, (await bag(two.code)).toHubId]).toEqual([hub.mdpId, hub.mdpId]);
    // Its owner says fewer places while both are on their way: both are taken all the same.
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/space`).set(hub.token).send({ bagPlaces: 1, sortPerDay: 500 }).expect(200);
    await load(one.code).expect(201);
    await load(two.code).expect(201);
    await drop(hub, one.code);
    expect(await spaceOf(hub)).toMatchObject({ inbound: 1, onFloor: 1, free: 0, floorFull: true });
    await drop(hub, two.code);
    expect(await spaceOf(hub)).toMatchObject({ inbound: 2, onFloor: 2, free: 0, overBy: 1, floorFull: true });

    // 2026-12-08 — THE HUB'S FLOOR IN ONE READ (hub plan part 1): what waits to be sorted, in the order it came, a page of the
    // parcels standing here, and its bags — and no other hub reads it.
    const floor = (await http().get(`/v1/sbg/mdps/${hub.mdpId}/floor`).set(hub.token).expect(200)).body;
    // (Both came in within the same moment here, so their order is only checked to be the queue's, page by page.)
    expect(floor).toMatchObject({ mdpId: hub.mdpId, total: 2 });
    expect([...floor.queue].sort()).toEqual([one.parcelId, two.parcelId].sort());
    expect(floor.parcels.map((p: { parcelId: string }) => p.parcelId)).toEqual(floor.queue);
    // The counter's view of a parcel, as its list gives: no phone number, no hash of one.
    expect(floor.parcels[0].receiverPhoneHash).toBeUndefined();
    expect(Array.isArray(floor.bags)).toBe(true);
    const page = (await http().get(`/v1/sbg/mdps/${hub.mdpId}/floor?limit=1`).set(hub.token).expect(200)).body;
    expect(page).toMatchObject({ parcels: [{ parcelId: floor.queue[0] }], next: floor.queue[0], total: 2 });
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/floor?limit=1&after=${page.next}`).set(hub.token).expect(200)).body).toMatchObject({ parcels: [{ parcelId: floor.queue[1] }] });
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/floor?limit=1&after=${page.next}`).set(hub.token).expect(200)).body.next).toBeUndefined();
    const elsewhere = await aHub(`Floor Other ${tag}`, [`FloorOtherZ${tag}`], { bagPlaces: 2, sortPerDay: 500 });
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/floor`).set(elsewhere.token).expect(403);

    // The zone's only hub is full: the next bag waits at its shop, and the shop is told.
    const three = await aClosedBag(waitingShop, south, zone);
    expect(await bag(three.code)).toMatchObject({ waitsForRoom: { hubId: hub.mdpId } });
    expect(await told(waitingShop.token, new RegExp(`Bag ${three.code} waits for room at ${hub.name}`))).toHaveLength(1);

    // Sorting turns the bags that came in into one going out: still a bag on the floor, so it still waits.
    const sorted = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(hub.token).send({ parcelId: one.parcelId }).expect(201)).body;
    expect(await spaceOf(hub)).toMatchObject({ inbound: 1, outbound: 1, onFloor: 2, sortedToday: 1 });
    // Sorted into a bag: off the queue, still standing here, its bag among the hub's.
    const after = (await http().get(`/v1/sbg/mdps/${hub.mdpId}/floor`).set(hub.token).expect(200)).body;
    expect(after).toMatchObject({ queue: [two.parcelId], total: 2 });
    expect(after.bags.map((b: { code: string }) => b.code)).toContain(sorted.toteCode);

    // 2026-12-08 — BAY NAMES (hub plan part 1): the hub's owner names the bay where the bags for a next stop stand; the sort
    // answer and the floor's bags say it. Numbers and words, never two stops in one bay; staff read them and name none.
    const bays = async () => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/bays`).set(hub.token).expect(200)).body as { stops: Array<{ nextStopId: string; label: string; bay?: string; bags: number }> };
    const [stop] = (await bays()).stops;
    expect(stop).toMatchObject({ nextStopId: sorted.nextDestination.id, bags: 1 });
    expect(stop.bay).toBeUndefined();
    const nameBay = (nextStopId: string, name: string, who: Auth = hub.token) => http().put(`/v1/sbg/mdps/${hub.mdpId}/bays`).set(who).send({ nextStopId, name });
    expect((await nameBay(stop.nextStopId, 'Bay 4', operator).expect(403)).body.detail).toMatch(/A hub names its own bays/);
    await nameBay(stop.nextStopId, 'Bay 4', elsewhere.token).expect(403);
    expect((await nameBay(stop.nextStopId, '  Bay   4 ').expect(200)).body.stops[0]).toMatchObject({ nextStopId: stop.nextStopId, bay: 'Bay 4' });
    expect((await nameBay(stop.nextStopId, 'Bay 4!').expect(400)).body).toMatchObject({ params: { field: 'name' } });
    expect((await nameBay('no-such-stop', 'Bay 9').expect(404)).body).toMatchObject({ params: { field: 'nextStopId' } });
    await nameBay(hub.mdpId, 'Bay 9').expect(404);
    expect((await nameBay(elsewhere.mdpId, 'bay 4').expect(409)).body.detail).toMatch(/is already the bay for/);
    // A second stop named: in the order said, the stop with no bag here listed with none.
    expect((await nameBay(elsewhere.mdpId, 'Bay 10').expect(200)).body.stops.map((s: { bay?: string; bags: number }) => [s.bay, s.bags])).toEqual([['Bay 4', 1], ['Bay 10', 0]]);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/bays`).set(operator).expect(200)).body.stops).toHaveLength(2);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/bays`).set(elsewhere.token).expect(403);
    // Its name taken away: the stop is no longer listed, as it has no bag here.
    expect((await nameBay(elsewhere.mdpId, '').expect(200)).body.stops.map((s: { nextStopId: string }) => s.nextStopId)).toEqual([stop.nextStopId]);
    const second = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(hub.token).send({ parcelId: two.parcelId }).expect(201)).body;
    expect(second).toMatchObject({ toteCode: sorted.toteCode, bay: 'Bay 4' });
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/floor`).set(hub.token).expect(200)).body.bags.find((b: { code: string }) => b.code === sorted.toteCode)).toMatchObject({ bay: 'Bay 4' });
    expect(await spaceOf(hub)).toMatchObject({ inbound: 0, outbound: 1, onFloor: 1, sortedToday: 2, floorFull: true });
    expect((await bag(three.code)).waitsForRoom).toMatchObject({ hubId: hub.mdpId });

    // Its bag closed and collected: its place is free, and the waiting bag goes on by itself — the shop told.
    await http().post(`/v1/sbg/totes/${sorted.toteCode}/close`).set(hub.token).send({ photoRef: await photo(hub.token, 'seal') }).expect(201);
    await load(sorted.toteCode, busTwo).expect(201);
    expect(await spaceOf(hub)).toMatchObject({ onFloor: 0, comingIn: 1, free: 1 });
    expect((await bag(three.code)).waitsForRoom).toBeUndefined();
    expect(await told(waitingShop.token, new RegExp(`Bag ${three.code} can go on`))).toHaveLength(1);
    await load(three.code).expect(201);
  });

  it('2026-12-08 — hands a hub its sort table to keep, and checks what was sorted and received with no signal: a move asked where it went in another bag, a parcel it cannot sort set aside rather than refused, and a bag whose seal was read wrong held at once', async () => {
    const zone = `KeptZ${tag}`;
    const hub = await aHub(`Kept Hub ${tag}`, [zone], { bagPlaces: 20, sortPerDay: 500 });
    const north = await aShop(`Kept North ${tag}`, `KeptNorth${tag}`);
    const south = await aShop(`Kept South ${tag}`, zone);
    const one = await aClosedBag(north, south, zone);
    const two = await aClosedBag(north, south, zone);
    await load(one.code).expect(201);
    await load(two.code).expect(201);
    await drop(hub, one.code);
    const kept = (body: Record<string, unknown>, at = new Date(Date.now() - 5 * 60_000).toISOString()) => http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(hub.token).set('sbg-queued-at', at).send(body);
    const tableOf = async () => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/sort-table`).set(hub.token).expect(200)).body;

    // THE TABLE: the parcel on the floor and the one in the bag coming in, each with its next stop; the bag coming in; its stop.
    const table = await tableOf();
    expect(table).toMatchObject({ mdpId: hub.mdpId, capacity: expect.any(Number), at: expect.any(String) });
    expect(table.parcels).toEqual(expect.arrayContaining([expect.objectContaining({ parcelId: one.parcelId, to: south.did }), expect.objectContaining({ parcelId: two.parcelId, to: south.did })]));
    expect(table.coming).toEqual([expect.objectContaining({ code: two.code, closedWith: 'photo', parcels: [two.parcelId] })]);
    expect(table.stops).toEqual([expect.objectContaining({ id: south.did, kind: 'pudo' })]);
    expect(table.bags).toEqual([]);
    // Its people's and staff's; no other hub's.
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/sort-table`).set(operator).expect(200);
    const elsewhere = await aHub(`Kept Other ${tag}`, [`KeptOtherZ${tag}`]);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/sort-table`).set(elsewhere.token).expect(403);

    // SORTED ASIDE WITH NO SIGNAL (no bag for its stop was known): put in the bag the server opened, now.
    const first = (await kept({ parcelId: one.parcelId, kept: {} }).expect(201)).body;
    expect(first).toMatchObject({ parcelId: one.parcelId, fromAside: true, toteCode: expect.any(String), nextDestination: { id: south.did } });
    expect(first.moveFrom).toBeUndefined();
    expect((await tableOf()).bags).toEqual([expect.objectContaining({ code: first.toteCode, to: south.did })]);
    // The same kept again, into that bag: sorted already, nothing asked.
    const again = (await kept({ parcelId: one.parcelId, kept: { bag: first.toteCode } }).expect(201)).body;
    expect(again).toMatchObject({ toteCode: first.toteCode });
    expect(again.moveFrom).toBeUndefined();
    expect((await tableOf()).parcels).toEqual(expect.arrayContaining([expect.objectContaining({ parcelId: one.parcelId, inBag: first.toteCode })]));

    // RECEIVED WITH NO SIGNAL: dated when it was received, with when it reached us.
    const at = new Date(Date.now() - 10 * 60_000).toISOString();
    const received = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/drop-bag`).set(hub.token).set('sbg-queued-at', at).send({ code: two.code, bagQr: qrOf(two.code), receipt: { photoRef: await photo(hub.token, 'seal'), asClosed: true } }).expect(201)).body;
    expect(received).toMatchObject({ emptied: [two.parcelId] });
    // …and sorted with no signal into a bag that is not for its stop: sorted where the server puts it, the move asked.
    const flat = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/totes`).set(hub.token).expect(201)).body.code as string;
    const moved = (await kept({ parcelId: two.parcelId, kept: { bag: flat } }).expect(201)).body;
    expect(moved).toMatchObject({ toteCode: first.toteCode, moveFrom: flat });
    // …and into a bag filling here for ANOTHER stop: never left in it, however much room it has — sorted to its own stop's bag,
    // the move asked.
    const otherStop = await aShop(`Kept Other Stop ${tag}`, zone);
    const three = await aClosedBag(north, otherStop, zone);
    const four = await aClosedBag(north, south, zone);
    await load(three.code).expect(201);
    await load(four.code).expect(201);
    await drop(hub, three.code);
    await drop(hub, four.code);
    const otherBag = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(hub.token).send({ parcelId: three.parcelId }).expect(201)).body.toteCode as string;
    expect(otherBag).not.toBe(first.toteCode);
    const wrongStop = (await kept({ parcelId: four.parcelId, kept: { bag: otherBag } }).expect(201)).body;
    expect(wrongStop).toMatchObject({ toteCode: first.toteCode, moveFrom: otherBag, nextDestination: { id: south.did } });

    // A PARCEL IT CANNOT SORT is never refused when kept — that would stop every step kept behind it — but set aside, and why.
    const unknown = (await kept({ parcelId: `PX-NONE-${tag}`, kept: { bag: first.toteCode } }).expect(201)).body;
    expect(unknown).toMatchObject({ parcelId: `PX-NONE-${tag}`, aside: { code: 'NOT_FOUND', why: expect.any(String) }, moveFrom: first.toteCode });
    // Sorted with signal, it is refused, as always.
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(hub.token).send({ parcelId: `PX-NONE-${tag}` }).expect(404);

    // A BAG RECEIVED WITH NO SIGNAL WHOSE SEAL WAS READ WRONG: held at once — not on the third try — and answered, not refused.
    const SEAL = `KE ${String(Date.now()).slice(-7)}`;
    const sealedParcel = await aParcel(north, south);
    const sealed = (await http().post(`/v1/sbg/agents/${north.did}/totes`).set(north.token).send({ destZone: zone }).expect(201)).body.code as string;
    await http().post(`/v1/sbg/agents/${north.did}/totes/${sealed}/fill`).set(north.token).send({ parcelId: sealedParcel }).expect(201);
    await http().post(`/v1/sbg/agents/${north.did}/totes/${sealed}/seal`).set(north.token).send({ acknowledgeShortShip: true, shortShipReason: 'in a bag of its own', closure: { seal: SEAL, photoRef: await photo(north.token, 'seal') } }).expect(201);
    expect((await tableOf()).coming).toEqual([expect.objectContaining({ code: sealed, closedWith: 'seal', parcels: [sealedParcel] })]);
    await load(sealed).expect(201);
    const held = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/drop-bag`).set(hub.token).set('sbg-queued-at', at).send({ code: sealed, bagQr: qrOf(sealed), receipt: { sealNumber: 'KE 0000000', photoRef: await photo(hub.token, 'seal'), asClosed: true } }).expect(201)).body;
    expect(held).toMatchObject({ code: sealed, emptied: [], held: { why: expect.stringMatching(/with no signal was not the one it was closed with/) } });
    expect((await bag(sealed)).held).toBeTruthy();
    // Here now, held with its parcels in it: no longer coming, on the table or on "Coming in".
    expect((await tableOf()).coming.map((c: { code: string }) => c.code)).not.toContain(sealed);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/coming`).set(hub.token).expect(200)).body.items.map((c: { code: string }) => c.code)).not.toContain(sealed);
    // Its parcel, sorted with no signal from the table, is set aside: its bag is held.
    const sealedAside = (await kept({ parcelId: sealedParcel, kept: { bag: first.toteCode } }).expect(201)).body;
    expect(sealedAside).toMatchObject({ aside: { why: expect.any(String) }, moveFrom: first.toteCode });

    // THE MOVES, KEPT FOR THE HUB: the same on every phone, oldest first, each with the id its answer gave; none where a kept
    // step went where the server put it (the first parcel, kept again into its bag); staff read them; no other hub does.
    const ids = [moved.moveId, wrongStop.moveId, unknown.moveId, held.moveId, sealedAside.moveId];
    expect(ids.every((x) => typeof x === 'string')).toBe(true);
    const owed = (await http().get(`/v1/sbg/mdps/${hub.mdpId}/moves`).set(hub.token).expect(200)).body;
    expect(owed.items.map((m: { moveId: string }) => m.moveId)).toEqual(ids);
    expect(owed.items).toEqual([
      expect.objectContaining({ kind: 'move', parcelId: two.parcelId, from: flat, to: first.toteCode }),
      expect.objectContaining({ kind: 'move', parcelId: four.parcelId, from: otherBag, to: first.toteCode }),
      expect.objectContaining({ kind: 'out', parcelId: `PX-NONE-${tag}`, from: first.toteCode, why: expect.any(String) }),
      expect.objectContaining({ kind: 'held', bag: sealed, why: expect.stringMatching(/with no signal was not the one it was closed with/) }),
      expect.objectContaining({ kind: 'out', parcelId: sealedParcel, from: first.toteCode }),
    ]);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/moves`).set(operator).expect(200);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/moves`).set(elsewhere.token).expect(403);
    // A bag a move is still owed into or out of is not loaded, from whichever phone.
    const owedLoad = await load(first.toteCode);
    expect(owedLoad.status).toBe(400);
    expect(owedLoad.body.detail).toMatch(/make the moves asked for it first \(4\)/);
    // Done is the hub's people's word, never staff's; said twice, nothing more; then gone from every phone, and the bag goes on
    // to its next check.
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/moves/${moved.moveId}/done`).set(operator).expect(403);
    // Another hub cannot clear this hub's move: not at this hub's door, nor by naming the move at its own.
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/moves/${moved.moveId}/done`).set(elsewhere.token).expect(403);
    await http().post(`/v1/sbg/mdps/${elsewhere.mdpId}/moves/${moved.moveId}/done`).set(elsewhere.token).expect(201);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/moves`).set(hub.token).expect(200)).body.items).toHaveLength(ids.length);
    // Released by operations, the bag held for its seal is off the list on every phone: there is nothing left to keep apart.
    await http().post(`/v1/sbg/ops/tamper/${sealed}/release`).set(operator).send({ reason: 'The hub read the seal again with signal: it was the right one', by: 'Halima at operations' }).expect(201);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/moves`).set(hub.token).expect(200)).body.items.map((m: { moveId: string }) => m.moveId)).toEqual(ids.filter((x) => x !== held.moveId));
    for (const id of [...ids, moved.moveId]) await http().post(`/v1/sbg/mdps/${hub.mdpId}/moves/${id}/done`).set(hub.token).expect(201);
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/moves`).set(hub.token).expect(200)).body.items).toEqual([]);
    expect((await load(first.toteCode)).body.detail ?? '').not.toMatch(/make the moves asked/);
  });

  it('2026-12-08 — a sort centre checks each received bag in parcel by parcel, short and extra told to whoever closed it, confirms each sort by the bag it went in, and sees the bags on their way to it', async () => {
    const zone = `CheckZ${tag}`;
    const hub = await aHub(`Check Hub ${tag}`, [zone], { bagPlaces: 20, sortPerDay: 500 });
    expect((await http().put(`/v1/sbg/mdps/${hub.mdpId}/level`).set(hub.token).send({ doors: 2, bagUnits: 10, checkIn: false, putToBag: false }).expect(200)).body)
      // A sort centre checks in and confirms whatever its owner says: required at its level.
      .toMatchObject({ level: 'sort_centre', checkIn: true, checkInRequired: true, putToBag: true, putToBagRequired: true });
    const north = await aShop(`Check North ${tag}`, `CheckNorth${tag}`);
    const south = await aShop(`Check South ${tag}`, zone);
    const elsewhere = await aHub(`Check Other ${tag}`, [`CheckOtherZ${tag}`]);

    // A bag of two closed at the north shop, on its way to the hub.
    const a = await aParcel(north, south);
    const b = await aParcel(north, south);
    const code = (await http().post(`/v1/sbg/agents/${north.did}/totes`).set(north.token).send({ destZone: zone }).expect(201)).body.code as string;
    for (const p of [a, b]) await http().post(`/v1/sbg/agents/${north.did}/totes/${code}/fill`).set(north.token).send({ parcelId: p }).expect(201);
    await http().post(`/v1/sbg/agents/${north.did}/totes/${code}/seal`).set(north.token).send({ acknowledgeShortShip: true, shortShipReason: 'two of them', closure: { photoRef: await photo(north.token, 'seal') } }).expect(201);
    await load(code).expect(201);

    // COMING IN: the bag addressed to it, where it was closed, how many parcels; read by the hub and staff, no other hub.
    const coming = (await http().get(`/v1/sbg/mdps/${hub.mdpId}/coming`).set(hub.token).expect(200)).body;
    expect(coming.items).toEqual([expect.objectContaining({ code, parcels: 2, closedWith: 'photo', fromPlace: expect.any(String) })]);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/coming`).set(operator).expect(200);
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/coming`).set(elsewhere.token).expect(403);

    // RECEIVED: opened for check-in with its list; gone from what is coming.
    expect((await drop(hub, code)).checkIn).toEqual({ code, listed: 2 });
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/coming`).set(hub.token).expect(200)).body.items).toEqual([]);
    const checkIns = async (who: Auth = hub.token) => (await http().get(`/v1/sbg/mdps/${hub.mdpId}/check-ins`).set(who).expect(200)).body;
    expect((await checkIns()).open).toEqual([expect.objectContaining({ code, listed: expect.arrayContaining([a, b]), scanned: [], extra: [], closedWith: 'photo', fromPlace: expect.any(String) })]);
    // 2026-12-08 — the hub reads where the bag was closed, never the person who closed it there; staff read both (the staff-names sweep).
    expect((await checkIns()).open[0]).not.toHaveProperty('fromName');
    expect((await checkIns(operator)).open.find((c: { code: string }) => c.code === code)).toMatchObject({ fromPlace: expect.any(String), fromName: expect.any(String) });
    await http().get(`/v1/sbg/mdps/${hub.mdpId}/check-ins`).set(elsewhere.token).expect(403);

    // SCANNED OUT: listed, again, and one that is not on its list. Staff and another hub do not scan or close.
    const scan = (parcelId: string, who: Auth = hub.token) => http().post(`/v1/sbg/mdps/${hub.mdpId}/check-ins/${code}/scan`).set(who).send({ parcelId });
    expect((await scan(a).expect(201)).body).toMatchObject({ found: 'listed', checkIn: { scanned: [a] } });
    expect((await scan(a.toLowerCase()).expect(201)).body).toMatchObject({ found: 'again', checkIn: { scanned: [a] } });
    const stray = `PX-STRAY-${tag}`;
    expect((await scan(stray).expect(201)).body).toMatchObject({ found: 'extra', checkIn: { extra: [stray] } });
    // Staff are told the floor's work is the hub's own; another hub is not this hub.
    expect((await scan(b, operator).expect(403)).body.detail).toMatch(/staff read the check-ins and change nothing/);
    await scan(b, elsewhere.token).expect(403);
    expect((await http().post(`/v1/sbg/mdps/${hub.mdpId}/check-ins/${code}/close`).set(operator).expect(403)).body.detail).toMatch(/staff read the check-ins/);
    await http().post(`/v1/sbg/mdps/${elsewhere.mdpId}/check-ins/${code}/scan`).set(elsewhere.token).send({ parcelId: b }).expect(404);

    // A BAG WHOSE EVERY PARCEL IS SORTED, nothing extra, closes by itself — and nobody is told anything. Its parcel, for
    // another stop, is sorted into a bag of that stop's, confirmed by its tag.
    const sort = (body: Record<string, unknown>, who: Auth = hub.token) => http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(who).send(body);
    const otherStop = await aShop(`Check Other Stop ${tag}`, zone);
    const one = await aClosedBag(north, otherStop, zone);
    await load(one.code).expect(201);
    expect((await drop(hub, one.code)).checkIn).toEqual({ code: one.code, listed: 1 });
    const next = (await sort({ parcelId: one.parcelId }).expect(201)).body;
    expect(next).toMatchObject({ confirm: true, nextDestination: { id: otherStop.did } });
    // 2026-12-09 — the owner: staff no longer stand in on a hub's floor. A named member of staff is refused at the door, the setup
    // key by name, and nothing is sorted.
    const sam = bearer(app.get(AuthService).mintOperatorSession({ name: 'Sam Staffer', revocationKey: `operator:opr_sam_${tag}`, staffRoles: ['support'] }).access_token);
    expect((await sort({ parcelId: one.parcelId, put: next.toteCode }, sam).expect(403)).body.detail).toMatch(/not a door for network staff/);
    expect((await sort({ parcelId: one.parcelId, put: next.toteCode }, operator).expect(403)).body.detail).toMatch(/The hub’s own people sort on its floor/);
    expect((await checkIns()).closed).toEqual([]);
    // 2026-12-08 — sorted by SeeBuyGet staff standing in on the floor before then, which closed its check-in: staff read who; the
    // hub reads that staff did, never who (checkInShown; the staff-names sweep). Written as it was then, through the service.
    app.get(MdpService).sortParcel(hub.mdpId, one.parcelId, Date.now(), undefined, next.toteCode, { name: 'Sam Staffer', byStaff: true });
    expect((await checkIns()).closed).toEqual([expect.objectContaining({ code: one.code, complete: true, short: [], checkedByStaff: true })]);
    expect((await checkIns()).closed[0]).not.toHaveProperty('checkedBy');
    expect(JSON.stringify(await checkIns())).not.toContain('Sam Staffer');
    expect((await checkIns(sam)).closed.find((c: { code: string }) => c.code === one.code)).toMatchObject({ checkedBy: 'Sam Staffer', checkedByStaff: true });
    expect((await checkIns()).open).toEqual([expect.objectContaining({ code })]);

    // EACH SORT CONFIRMED: asked, the bag it goes in is named and nothing is sorted; a wrong bag — another stop's, filling here,
    // or one for no stop — refused, unsorted; the right bag sorts it.
    const asked = (await sort({ parcelId: a }).expect(201)).body;
    expect(asked).toMatchObject({ parcelId: a, confirm: true, toteCode: expect.any(String), nextDestination: { id: south.did } });
    expect(asked.toteCode).not.toBe(next.toteCode);
    expect((await sort({ parcelId: a }).expect(201)).body).toMatchObject({ confirm: true, toteCode: asked.toteCode });
    expect((await bag(asked.toteCode)).parcels ?? []).toEqual([]);
    const wrong = await sort({ parcelId: a, put: next.toteCode }).expect(409);
    expect(wrong.body).toMatchObject({ code: 'CONFLICT', params: { parcelId: a, bag: asked.toteCode, field: 'put' } });
    expect(wrong.body.detail).toContain(asked.toteCode);
    expect((await bag(next.toteCode)).parcels).toEqual([one.parcelId]);
    const flat = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/totes`).set(hub.token).expect(201)).body.code as string;
    await sort({ parcelId: a, put: flat }).expect(409);
    expect((await bag(asked.toteCode)).parcels ?? []).toEqual([]);
    const put = (await sort({ parcelId: a, put: qrOf(asked.toteCode) }).expect(201)).body;
    expect(put).toMatchObject({ parcelId: a, toteCode: asked.toteCode });
    expect(put.confirm).toBeUndefined();
    expect((await bag(asked.toteCode)).parcels).toEqual([a]);

    // CLOSED: the parcel never scanned is short, the stray extra; the shop that closed the bag is told, once, what was found.
    const closed = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/check-ins/${code}/close`).set(hub.token).expect(201)).body;
    expect(closed).toMatchObject({ code, short: [b], extra: [stray], checkedAt: expect.any(String), checkedBy: expect.any(String) });
    expect(closed.complete).toBeUndefined();
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/check-ins/${code}/close`).set(hub.token).expect(404);
    expect(await checkIns()).toMatchObject({ open: [], closed: [expect.objectContaining({ code, short: [b] }), expect.objectContaining({ code: one.code, complete: true })] });
    // Told once — for this bag, not the one that closed by itself with nothing off.
    const bell = ((await http().get('/v1/sbg/notifications/inbox').set(north.token).expect(200)).body.items as Array<{ kind: string; title: string; body: string }>).filter((n) => n.kind === 'bag_check_in');
    expect(bell).toHaveLength(1);
    expect(bell[0].title).toContain(code);
    expect(bell[0].body).toContain(b);

    // 2026-12-08 — …and sorted by staff from a phone with no signal (a kept sort): marked as staff's all the same, never named to
    // the hub (the staff-names sweep). Staff are refused a kept sort too (2026-12-09); before then, written through the service.
    const late = await aClosedBag(north, otherStop, zone);
    await load(late.code).expect(201);
    await drop(hub, late.code);
    await http().post(`/v1/sbg/mdps/${hub.mdpId}/sort`).set(sam).set('sbg-queued-at', new Date(Date.now() - 5 * 60_000).toISOString()).send({ parcelId: late.parcelId, kept: {} }).expect(403);
    app.get(MdpService).sortKept(hub.mdpId, late.parcelId, {}, sayWhyFor(undefined), Date.now(), { name: 'Sam Staffer', byStaff: true });
    const lateClosed = (await checkIns()).closed.find((c: { code: string }) => c.code === late.code);
    expect(lateClosed).toMatchObject({ complete: true, checkedByStaff: true });
    expect(lateClosed).not.toHaveProperty('checkedBy');
    expect((await checkIns(sam)).closed.find((c: { code: string }) => c.code === late.code)).toMatchObject({ checkedBy: 'Sam Staffer' });

    // BELOW A SORT CENTRE, its owner switches either on; off, a sort is not asked to be confirmed and a bag is not checked in.
    const small = await aHub(`Check Small ${tag}`, [`CheckSmallZ${tag}`], { bagPlaces: 20, sortPerDay: 500 });
    expect((await http().put(`/v1/sbg/mdps/${small.mdpId}/level`).set(small.token).send({ doors: 1, bagUnits: 10, checkIn: true }).expect(200)).body)
      .toMatchObject({ level: 'standard', checkIn: true, checkInRequired: false, putToBag: false, putToBagRequired: false });
    expect((await http().put(`/v1/sbg/mdps/${small.mdpId}/level`).set(small.token).send({ doors: 1, bagUnits: 10, checkIn: false, putToBag: true }).expect(200)).body)
      .toMatchObject({ checkIn: false, putToBag: true });
  });

  it('sends a bag to another hub with room today when a hub’s day is full, and on to it all the same where it is the only one — the hub told its day is full', async () => {
    const both = `DayZ${tag}`;
    const onlyFirst = `DayOnly${tag}`;
    const full = await aHub(`Day Hub ${tag}`, [both, onlyFirst], { bagPlaces: 50, sortPerDay: 1 });
    const room = await aHub(`Day Room Hub ${tag}`, [both], { bagPlaces: 50, sortPerDay: 100 });
    const from = await aShop(`Day From ${tag}`, `DayFrom${tag}`);
    const to = await aShop(`Day To ${tag}`, both);
    const toOnly = await aShop(`Day Only To ${tag}`, onlyFirst);

    const first = await aClosedBag(from, to, both);
    expect(await bag(first.code)).toMatchObject({ toHubId: full.mdpId });
    await load(first.code).expect(201);
    await drop(full, first.code);
    await http().post(`/v1/sbg/mdps/${full.mdpId}/sort`).set(full.token).send({ parcelId: first.parcelId }).expect(201);
    expect(await spaceOf(full)).toMatchObject({ sortedToday: 1, dayFull: true, floorFull: false });
    const dayTold = await told(full.token, /Today’s sorting is full/);
    expect(dayTold).toHaveLength(1);
    expect(dayTold[0].body).toMatch(/Bags are still taken from every driver/);

    // Another hub has room today: the next bag goes there. The only hub for its zone: it goes on, to be sorted tomorrow.
    expect(await bag((await aClosedBag(from, to, both)).code)).toMatchObject({ toHubId: room.mdpId });
    const onward = await bag((await aClosedBag(from, toOnly, onlyFirst)).code);
    expect(onward).toMatchObject({ status: 'available', toHubId: full.mdpId });
    expect(onward.waitsForRoom).toBeUndefined();
  });

  it('2026-12-03 — tells a business of its own bag waiting for room in its own bell, opened on its parcels: never the store record nobody reads', async () => {
    // A business's parcel account is a store record of its own, which nobody signs in to (bag-holder.ts).
    const business = { entityId: `ent_room_${tag}`, did: `did:glos:business-room-${tag}`, name: `Room Business ${tag}`, country: 'KE' };
    const account = app.get(VendorService).openForBusiness(business);
    const hubs = app.get(MdpService) as unknown as { tellHolder(tote: unknown, what: 'waits' | 'goes', hub: unknown, areas: string[], since: string): void };
    const code = `BAG-ROOM-${tag}`;
    hubs.tellHolder({ locationId: account.did, code }, 'waits', { mdpId: 'mdp_room', name: `Room Hub ${tag}` }, ['Ruiru'], new Date().toISOString());
    await new Promise((r) => setTimeout(r, 50));
    const inbox = app.get(NotificationService);
    const told = inbox.inboxFor(business.did).filter((n) => n.title.startsWith(`Bag ${code} waits for room`));
    expect(told.map((n) => n.link)).toEqual(['/?go=parcels']);
    expect(inbox.inboxFor(account.did)).toEqual([]);
  });
});
