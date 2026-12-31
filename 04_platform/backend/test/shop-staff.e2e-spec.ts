import { Test } from '@nestjs/testing';
import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import { ModulesContainer } from '@nestjs/core';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { shopPhotoOver } from './content-photo';
import { AT_THE_COUNTER_KEY } from '../src/foundation/auth/at-the-counter';
import { COUNTER_ACTS } from '../src/modules/pudo/shop-staff.service';
import { declared } from './declared';
import { AGREED } from './agreed';
import { staffOnboardsShop } from './staff-onboards-a-shop';
import { TrainingService } from '../src/modules/pudo/training.service';

/**
 * THE PEOPLE AT A SHOP'S COUNTER, over the wire (the user, 2026-10-18: "who is at the counter" → staff sign in with their
 * own phone + PIN). The owner adds a person by number; they accept from their own sign-in and open a session at the
 * counter under their name; they work the counter and are refused the owner's doors; every act is kept under who did it,
 * for the owner, never on the parcel; taking them out ends their session at once.
 */
describe('the people at a shop’s counter, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const PIN = '48261';
  let operator: Record<string, string> = {};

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

  /** A working shop — registered, its papers sent, approved, its float paid in — and its owner's sign-in. */
  async function aShop(): Promise<{ did: string; owner: Record<string, string> }> {
    const u = digits();
    const day = { open: '08:00', close: '18:00' };
    const reg = await staffOnboardsShop(() => http(), operator, { shopName: `Kaunta ${u}`, zone: `ZK${u}`, location: { lat: -1.2, lng: 36.8 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 }, openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: null }, fullName: `Kaunta ${u} owner`, nationalId: `ID-${u}`, mobile: `+2547${u}1`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true } });
    const did = reg.body.did as string;
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(owner).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(owner).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did); // the shop's owner signs its security declaration, as at joining
    const asked = await http().post(`/v1/sbg/agents/${did}/top-up`).set(owner).send({ amount: 50 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 50 }).expect(201);
    return { did, owner };
  }

  /** A person with their own phone and PIN, signed in as themselves. */
  async function aPerson(phone: string): Promise<Record<string, string>> {
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `kaunta${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    return bearer(enrolled.body.token.access_token as string);
  }

  const take = async (shop: string, as: Record<string, string>) => {
    const parcelId = `KAUNTA-${digits()}`;
    return http().post('/v1/sbg/parcels/accept').set(as).send({ agentDid: shop, parcelId, size: 'S', destZone: 'FarTown', nothingForbidden: true, senderMobile: '+254700', receiverMobile: '+254711', dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), shop) }).then((r) => ({ r, parcelId }));
  };

  it('is added by the owner, says yes from its own sign-in, works the counter under its own name — and is out at once', async () => {
    const shop = await aShop();
    const phone = `+2547${digits()}2`;

    // The owner adds a person by number. SeeBuyGet's staff see none of a shop's people.
    const added = (await http().post('/v1/sbg/shop/staff').set(shop.owner).send({ phone, name: 'Wanjiru' }).expect(201)).body;
    expect(added).toMatchObject({ name: 'Wanjiru', state: 'invited', phoneEnds: phone.slice(-3) });
    expect((await http().get('/v1/sbg/shop/staff').set(operator).expect(403)).body.detail).toMatch(/the shop’s own/);

    // They say yes from their own phone + PIN sign-in, and open a session at this counter.
    const person = await aPerson(phone);
    const invited = (await http().get('/v1/sbg/shop-invitations').set(person).expect(200)).body;
    expect(invited).toEqual([expect.objectContaining({ shopDid: shop.did, name: 'Wanjiru', state: 'invited' })]);
    await http().post(`/v1/sbg/shops/${shop.did}/staff-session`).set(person).expect(403); // not before saying yes
    await http().post(`/v1/sbg/shop-invitations/${added.memberId}/accept`).set(person).expect(201);
    const session = (await http().post(`/v1/sbg/shops/${shop.did}/staff-session`).set(person).expect(201)).body;
    expect(session).toMatchObject({ shopDid: shop.did, name: 'Wanjiru', memberId: added.memberId });
    const staff = bearer(session.token.access_token as string);

    // The counter is theirs to work — opening the shop in the morning included; the owner's doors are refused by name.
    await http().get(`/v1/sbg/agents/${shop.did}`).set(staff).expect(200);
    const theirs = await take(shop.did, staff);
    expect(theirs.r.status).toBe(201);
    await http().post(`/v1/sbg/agents/${shop.did}/availability`).set(staff).send({ open: true }).expect(201);
    // Every door the shop's sign-in opens and the counter does not use: money, prices, hours, people — and the shop's
    // ACCOUNT, which a staff sign-in reached until the guard let staff through counter doors only. A recovery email set
    // from there is the whole shop.
    for (const [method, path, body] of [
      ['post', `/v1/sbg/agents/${shop.did}/top-up`, { amount: 50 }],
      ['get', `/v1/sbg/agents/${shop.did}/ledger`, undefined],
      ['get', `/v1/sbg/agents/${shop.did}/parcels/export`, undefined],
      ['post', `/v1/sbg/agents/${shop.did}/hours`, { openingHours: {} }],
      // 2026-12-15 (E6) — and the days it plans to be closed: the owner's, as its hours are.
      ['post', `/v1/sbg/agents/${shop.did}/closures`, { from: '2099-01-01', to: '2099-01-02' }],
      ['patch', `/v1/sbg/agents/${shop.did}/pricing`, { pricePerParcel: 1 }],
      // 2026-12-09 — and its name (P3): the owner's alone.
      ['post', `/v1/sbg/agents/${shop.did}/name`, { shopName: 'Named By Staff' }],
      ['get', '/v1/sbg/shop/staff', undefined],
      ['post', '/v1/sbg/shop/staff', { phone: '+254700000999', name: 'Someone' }],
      // 2026-12-24 — and the shop's screens: connected and taken off by its owner, as the shelves are set up.
      ['get', '/v1/sbg/shop/screens', undefined],
      ['post', '/v1/sbg/shop/screens', { code: 'ABC234', name: 'Counter' }],
      ['post', '/v1/sbg/account/shop-devices', {}],
      ['get', '/v1/sbg/account/me', undefined],
      ['post', '/v1/sbg/account/email', { email: 'taken@example.com', code: '000000', pin: PIN }],
      ['get', '/v1/sbg/payout-number', undefined],
      ['get', '/v1/sbg/consignment-notes/destination/secret', undefined],
      ['post', '/v1/sbg/conversations/any/proposals', { amount: 1 }],
    ] as Array<['get' | 'post' | 'patch', string, Record<string, unknown> | undefined]>) {
      const refused = await http()[method](path).set(staff).send(body ?? {});
      expect([path, refused.status, refused.body.detail]).toEqual([path, 403, expect.stringMatching(/owner/)]);
    }

    // Who did what: the owner's record, under each name — and nothing of it on the parcel, which other shops read.
    const own = await take(shop.did, shop.owner);
    expect(own.r.status).toBe(201);
    const log = (await http().get('/v1/sbg/shop/counter-log').set(shop.owner).expect(200)).body;
    expect(log.slice(0, 3)).toEqual([
      expect.objectContaining({ act: 'took a parcel in', ref: own.parcelId, by: 'the owner', staff: false }),
      expect.objectContaining({ act: 'opened the shop', by: 'Wanjiru', staff: true }),
      expect.objectContaining({ act: 'took a parcel in', ref: theirs.parcelId, by: 'Wanjiru', staff: true }),
    ]);
    // 2026-12-16 — and in the language the app asks in: what was done said in Kiswahili, the names and numbers as they are.
    const inSwahili = (await http().get('/v1/sbg/shop/counter-log').set(shop.owner).set('x-sbg-lang', 'sw').expect(200)).body;
    expect(inSwahili.slice(0, 2)).toEqual([
      expect.objectContaining({ act: 'alipokea kifurushi', ref: own.parcelId, by: 'the owner', staff: false }),
      expect.objectContaining({ act: 'alifungua duka', by: 'Wanjiru', staff: true }),
    ]);
    const parcel = (await http().get(`/v1/sbg/parcels/${theirs.parcelId}`).set(operator).expect(200)).body;
    expect(JSON.stringify(parcel)).not.toContain('Wanjiru');

    // 2026-12-24 — TODAY'S CLOSING TIME MOVED LATER (open-longer.ts): by whoever works the counter, as "close for now" is; never
    // SeeBuyGet staff in the shop's name; kept in "Who did what". Its days end at 21:59 here, so two hours later is still ahead
    // whenever this runs.
    const longer = (who: Record<string, string>, minutes: number) => http().post(`/v1/sbg/agents/${shop.did}/open-longer`).set(who).send({ minutes });
    const late = { open: '12:00', close: '21:59' };
    await http().post(`/v1/sbg/agents/${shop.did}/hours`).set(shop.owner).send({ openingHours: { sun: late, mon: late, tue: late, wed: late, thu: late, fri: late, sat: late } }).expect(201);
    expect((await longer(operator, 120).expect(403)).body.detail).toMatch(/A shop sets its own/);
    await longer(staff, 45).expect(400);
    expect((await longer(staff, 120).expect(201)).body.longer).toMatchObject({ usual: '21:59', until: '23:59' });
    expect((await http().get(`/v1/sbg/agents/${shop.did}`).set(staff).expect(200)).body.longer).toMatchObject({ until: '23:59' });
    expect((await longer(shop.owner, 0).expect(201)).body.longer?.until).toBeUndefined();
    expect((await http().get('/v1/sbg/shop/counter-log').set(shop.owner).expect(200)).body.slice(0, 2)).toEqual([
      expect.objectContaining({ act: 'set today’s closing time back to the usual one', by: 'the owner', staff: false }),
      expect.objectContaining({ act: 'moved today’s closing time later', by: 'Wanjiru', staff: true }),
    ]);

    // Taken out: their session ends on its next request, and they cannot open another; what they took and passed of a
    // lesson at this shop goes with them (2026-12-14, training slice 2).
    // “Trained” beside them on the owner's sheet: the lessons they passed here, in the sheet's language; only while working.
    const passed = jest.spyOn(app.get(TrainingService), 'passedOf').mockReturnValue([{ moduleId: 'shop.take-in', title: 'Kupokea kifurushi' }]);
    const sheet = (await http().get('/v1/sbg/shop/staff').set(shop.owner).set('x-sbg-lang', 'sw').expect(200)).body as Array<{ memberId: string; trained?: unknown }>;
    expect(sheet.find((m) => m.memberId === added.memberId)?.trained).toEqual([{ moduleId: 'shop.take-in', title: 'Kupokea kifurushi' }]);
    expect(passed).toHaveBeenCalledWith(`shopstaff:${added.memberId}`, 'sw');
    passed.mockRestore();
    const forgot = jest.spyOn(app.get(TrainingService), 'forget');
    expect((await http().post(`/v1/sbg/shop/staff/${added.memberId}/remove`).set(shop.owner).expect(201)).body.state).toBe('removed');
    expect(forgot).toHaveBeenCalledWith(`shopstaff:${added.memberId}`);
    forgot.mockRestore();
    await http().get(`/v1/sbg/agents/${shop.did}`).set(staff).expect(401);
    await http().post(`/v1/sbg/shops/${shop.did}/staff-session`).set(person).expect(403);

    // 2026-12-09 — THE OWNER RENAMES THE SHOP (P3): never SeeBuyGet staff. Staff find it by the name it had, its new name first.
    const was = (await http().get(`/v1/sbg/agents/${shop.did}`).set(shop.owner).expect(200)).body.shopName as string;
    expect((await http().post(`/v1/sbg/agents/${shop.did}/name`).set(operator).send({ shopName: 'Named By Staff' })).status).toBe(403);
    const renamed = (await http().post(`/v1/sbg/agents/${shop.did}/name`).set(shop.owner).send({ shopName: 'Riverside Parcel Point' }).expect(201)).body;
    expect(renamed).toMatchObject({ shopName: 'Riverside Parcel Point', formerly: was });
    expect((await http().get(`/v1/sbg/agents/${shop.did}`).set(shop.owner).expect(200)).body).toMatchObject({ shopName: 'Riverside Parcel Point', formerly: was });
    const found = (await http().get('/v1/sbg/fleet/counters/find').query({ q: was }).set(operator).expect(200)).body.items as Array<{ did: string; name: string; formerly?: string }>;
    expect(found.find((r) => r.did === shop.did)).toMatchObject({ name: 'Riverside Parcel Point', formerly: was });
    // 2026-12-09 — once every 30 days: the next is refused with the day; the shop reads from when.
    expect(renamed.renameFrom).toEqual(expect.any(String));
    const soon = (await http().post(`/v1/sbg/agents/${shop.did}/name`).set(shop.owner).send({ shopName: 'Riverside Corner' }).expect(400)).body;
    expect(soon).toMatchObject({ code: 'INVALID_STATE', params: expect.objectContaining({ reason: 'rename_too_soon', from: renamed.renameFrom }) });
    expect(soon.message).toMatch(/^The name was changed less than 30 days ago: it can be changed again from \d{1,2} [A-Z][a-z]{2} \d{4}$/);
    // Staff who vet places refuse a name with why: back to the one before, at once; the shop, and its own people, may not.
    await http().post(`/v1/sbg/agents/${shop.did}/name/refuse`).set(shop.owner).send({ reason: 'Mine.' }).expect(403);
    expect((await http().post(`/v1/sbg/agents/${shop.did}/name/refuse`).set(operator).send({ reason: 'Misleading: it is not by a river.', by: 'Amina' }).expect(201)).body).toMatchObject({ shopName: was, nameRefused: { name: 'Riverside Parcel Point' } });
    expect((await http().post(`/v1/sbg/agents/${shop.did}/name`).set(shop.owner).send({ shopName: 'Riverside Parcel Point' }).expect(400)).body.message).toBe('SeeBuyGet refused that name: choose another');
    expect((await http().post(`/v1/sbg/agents/${shop.did}/name`).set(shop.owner).send({ shopName: 'Market Parcel Point' }).expect(201)).body).toMatchObject({ shopName: 'Market Parcel Point', formerly: was });
  });

  it('a hub’s people work its floor the same way — added by the hub, in under their own name, never at the owner’s doors', async () => {
    const hub = (await http().post('/v1/sbg/mdps').set(operator).send({ name: `Sort Hub ${digits()}`, zones: [`ZH${digits()}`], location: { lat: -1.25, lng: 36.9 } }).expect(201)).body;
    declared(app, 'hub', hub.did); // the hub's owner signs its security declaration, as at joining
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token);
    const phone = `+2547${digits()}3`;
    const added = (await http().post('/v1/sbg/hub/staff').set(owner).send({ phone, name: 'Otieno' }).expect(201)).body;
    expect(added).toMatchObject({ name: 'Otieno', state: 'invited' });
    expect((await http().get('/v1/sbg/hub/staff').set(operator).expect(403)).body.detail).toMatch(/the hub’s own/);

    // Yes from their own sign-in; the invitation says it is a hub's floor; a session on it acts as the hub, by name.
    const person = await aPerson(phone);
    expect((await http().get('/v1/sbg/shop-invitations').set(person).expect(200)).body).toEqual([expect.objectContaining({ shopDid: hub.did, shopName: hub.name, kind: 'hub', state: 'invited' })]);
    await http().post(`/v1/sbg/shop-invitations/${added.memberId}/accept`).set(person).expect(201);
    const session = (await http().post(`/v1/sbg/hubs/${hub.did}/staff-session`).set(person).expect(201)).body;
    const staff = bearer(session.token.access_token as string);

    // The floor is theirs: the bags standing here, a new bag opened. The owner's doors are refused by name.
    await http().get('/v1/sbg/totes').query({ location: hub.mdpId }).set(staff).expect(200);
    const bag = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/totes`).set(staff).expect(201)).body;
    for (const [method, path, body] of [
      ['patch', `/v1/sbg/mdps/${hub.mdpId}/pricing`, { pricePerParcel: 1 }],
      ['get', '/v1/sbg/hub/staff', undefined],
      ['get', '/v1/sbg/hub/floor-log', undefined],
      ['get', '/v1/sbg/payout-number', undefined],
      ['post', `/v1/sbg/mdps/${hub.mdpId}/papers`, { idCopyRef: 'id', licenceRef: 'licence', photoRefs: ['front'] }],
    ] as Array<['get' | 'post' | 'patch', string, Record<string, unknown> | undefined]>) {
      const refused = await http()[method](path).set(staff).send(body ?? {});
      expect([path, refused.status, refused.body.detail]).toEqual([path, 403, expect.stringMatching(/owner/)]);
    }

    // The owner's record of the floor, under each name; taken out, their session ends at once.
    expect((await http().get('/v1/sbg/hub/floor-log').set(owner).expect(200)).body[0]).toMatchObject({ act: 'added a new tote', by: 'Otieno', staff: true, ref: bag.code });
    await http().post(`/v1/sbg/hub/staff/${added.memberId}/remove`).set(owner).expect(201);
    await http().get('/v1/sbg/totes').query({ location: hub.mdpId }).set(staff).expect(401);
  });

  /**
   * 2026-12-08 — A HUB'S PEOPLE IN ROLES, HOW MANY, AND WHO DID HOW MUCH (hub plan part 7; the owner: D6, D7 and D8 "a"): the owner
   * makes a supervisor; a supervisor adds and takes out clerks, never a supervisor; a small hub adds three; the counts per person
   * are the owner's and the supervisors' to read, a clerk's own to them, and never SeeBuyGet staff's.
   */
  it('a hub’s people have roles: a supervisor manages clerks, the counts are the hub’s own, and a small hub adds three', async () => {
    const hub = (await http().post('/v1/sbg/mdps').set(operator).send({ name: `Role Hub ${digits()}`, zones: [`ZR${digits()}`], location: { lat: -1.26, lng: 36.91 } }).expect(201)).body;
    declared(app, 'hub', hub.did);
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token);
    const join = async (memberId: string, phone: string) => {
      const person = await aPerson(phone);
      await http().post(`/v1/sbg/shop-invitations/${memberId}/accept`).set(person).expect(201);
      return (await http().post(`/v1/sbg/hubs/${hub.did}/staff-session`).set(person).expect(201)).body;
    };

    // The owner adds a supervisor; somebody added with no role is a clerk.
    const boss = (await http().post('/v1/sbg/hub/staff').set(owner).send({ phone: `+2547${digits()}4`, name: 'Achieng', role: 'supervisor' }).expect(201)).body;
    expect(boss).toMatchObject({ name: 'Achieng', role: 'supervisor', state: 'invited' });
    const bossPhone = `+2547${digits()}5`;
    const boss2 = (await http().post('/v1/sbg/hub/staff').set(owner).send({ phone: bossPhone, name: 'Baraka', role: 'supervisor' }).expect(201)).body;
    const session = await join(boss2.memberId, bossPhone);
    expect(session).toMatchObject({ name: 'Baraka', role: 'supervisor' });
    const supervisor = bearer(session.token.access_token as string);

    // The supervisor reads the people and adds a clerk — never a supervisor — and takes out a clerk, never a supervisor.
    expect((await http().get('/v1/sbg/hub/staff').set(supervisor).expect(200)).body.map((r: { name: string }) => r.name).sort()).toEqual(['Achieng', 'Baraka']);
    expect((await http().post('/v1/sbg/hub/staff').set(supervisor).send({ phone: `+2547${digits()}6`, name: 'Chebet', role: 'supervisor' }).expect(403)).body.detail).toMatch(/A supervisor adds clerks/);
    const clerkPhone = `+2547${digits()}7`;
    const clerk = (await http().post('/v1/sbg/hub/staff').set(supervisor).send({ phone: clerkPhone, name: 'Chebet' }).expect(201)).body;
    expect(clerk).toMatchObject({ role: 'clerk' });
    expect((await http().post(`/v1/sbg/hub/staff/${boss.memberId}/remove`).set(supervisor).expect(403)).body.detail).toMatch(/Only the hub’s owner takes out a supervisor/);

    // A small hub has added three: a fourth is refused, said with the number (its level moves up once they are on its floor).
    expect((await http().post('/v1/sbg/hub/staff').set(owner).send({ phone: `+2547${digits()}8`, name: 'Daudi' }).expect(400)).body.detail).toMatch(/can add 3 people/);

    // Roles are the owner's to change: a supervisor's sign-in is refused that door; the owner makes Achieng a clerk.
    await http().post(`/v1/sbg/hub/staff/${boss.memberId}/role`).set(supervisor).send({ role: 'clerk' }).expect(403);
    expect((await http().post(`/v1/sbg/hub/staff/${boss.memberId}/role`).set(owner).send({ role: 'clerk' }).expect(201)).body).toMatchObject({ role: 'clerk' });
    await http().post(`/v1/sbg/hub/staff/${boss.memberId}/role`).set(owner).send({ role: 'boss' }).expect(400);

    // A clerk works the floor and reads their own counts; the people are refused them by name.
    const clerkSession = bearer((await join(clerk.memberId, clerkPhone)).token.access_token as string);
    expect((await http().get('/v1/sbg/hub/staff').set(clerkSession).expect(403)).body.detail).toMatch(/owner or a supervisor/);
    const counts = (who: Record<string, string>) => http().get(`/v1/sbg/mdps/${hub.mdpId}/people-counts`).set(who);
    expect((await counts(clerkSession).expect(200)).body).toMatchObject({ mdpId: hub.mdpId, onlyYours: true, people: [] });
    expect((await counts(supervisor).expect(200)).body).toMatchObject({ onlyYours: false, detail: expect.stringMatching(/^(day|hour)$/) });
    expect((await counts(owner).expect(200)).body).toMatchObject({ onlyYours: false });
    await counts(owner).query({ day: '2999-01-01' }).expect(400);
    expect((await counts(operator).expect(403)).body.detail).toMatch(/SeeBuyGet staff do not read it/);

    // 2026-12-09 — "Who did what" (the owner's answer H4): the owner reads every line; a supervisor the clerks' lines only — not their
    // own, another supervisor's or the owner's; a clerk and SeeBuyGet staff are refused by name.
    const opened = async (who: Record<string, string>) => (await http().post(`/v1/sbg/mdps/${hub.mdpId}/totes`).set(who).expect(201)).body.code as string;
    const byClerk = await opened(clerkSession);
    const bySupervisor = await opened(supervisor);
    const byOwner = await opened(owner);
    const log = (who: Record<string, string>) => http().get('/v1/sbg/hub/floor-log').set(who);
    const refs = (rows: Array<{ ref?: string }>) => rows.map((r) => r.ref);
    expect(refs((await log(owner).expect(200)).body)).toEqual(expect.arrayContaining([byClerk, bySupervisor, byOwner]));
    const read = (await log(supervisor).expect(200)).body as Array<{ ref?: string; by: string; staff: boolean }>;
    expect(refs(read)).toContain(byClerk);
    expect(refs(read)).not.toContain(bySupervisor);
    expect(refs(read)).not.toContain(byOwner);
    expect(read.every((r) => r.staff && r.by === 'Chebet')).toBe(true);
    expect((await log(clerkSession).expect(403)).body.detail).toMatch(/a supervisor the clerks’ lines/);
    expect((await log(operator).expect(403)).body.detail).toMatch(/the hub’s own/);

    // 2026-12-24 — TODAY'S CLOSING TIME MOVED LATER (open-longer.ts): the owner's and a supervisor's — never a clerk's, and never
    // SeeBuyGet staff in the hub's name; kept in "Who did what" under who did it. Nothing to move until the hub has said its hours.
    const longer = (who: Record<string, string>, minutes: number) => http().post(`/v1/sbg/mdps/${hub.mdpId}/open-longer`).set(who).send({ minutes });
    expect((await longer(owner, 120).expect(400)).body.detail).toMatch(/cannot be moved to that/);
    const late = { open: '12:00', close: '21:59' };
    await http().put(`/v1/sbg/mdps/${hub.mdpId}/contact`).set(owner).send({ openingHours: { sun: late, mon: late, tue: late, wed: late, thu: late, fri: late, sat: late } }).expect(200);
    expect((await longer(operator, 120).expect(403)).body.detail).toMatch(/A hub writes its own hours/);
    expect((await longer(clerkSession, 120).expect(403)).body.detail).toMatch(/owner or a supervisor keeps the hub open longer/);
    await longer(supervisor, 45).expect(400);
    expect((await longer(supervisor, 120).expect(201)).body.longer).toMatchObject({ usual: '21:59', until: '23:59' });
    expect((await http().get(`/v1/sbg/mdps/${hub.mdpId}/contact`).set(clerkSession).expect(200)).body.longer).toMatchObject({ until: '23:59' });
    expect((await longer(owner, 0).expect(201)).body.longer?.until).toBeUndefined();
    const moved = ((await log(owner).expect(200)).body as Array<{ act: string; by: string }>).filter((r) => /closing time/.test(r.act)).map((r) => `${r.by} ${r.act}`);
    expect(moved.sort()).toEqual(['Baraka moved today’s closing time later', 'the owner set today’s closing time back to the usual one']);

    // 2026-12-09 — who is signed in, read again by the phone when the hub's live view names them (weakness A): the owner as the
    // owner, a person in their role as it stands now — a role changed counts at once — and somebody taken out is signed out.
    const me = (who: Record<string, string>) => http().get('/v1/sbg/hub/me').set(who);
    expect((await me(owner).expect(200)).body).toEqual({ hubDid: hub.did, hand: 'owner' });
    expect((await me(supervisor).expect(200)).body).toEqual({ hubDid: hub.did, hand: 'supervisor', memberId: boss2.memberId });
    await http().post(`/v1/sbg/hub/staff/${boss2.memberId}/role`).set(owner).send({ role: 'clerk' }).expect(201);
    expect((await me(supervisor).expect(200)).body).toEqual({ hubDid: hub.did, hand: 'clerk', memberId: boss2.memberId });
    expect((await me(operator).expect(403)).body.detail).toMatch(/the hub’s own/);
    await http().post(`/v1/sbg/hub/staff/${clerk.memberId}/remove`).set(owner).expect(201);
    await me(clerkSession).expect(401);
  });

  /**
   * THE DOORS A SHOP'S OWN PEOPLE MAY USE, read off the running application. A member of staff signs in as the shop, so
   * the guard lets them through a door marked `@AtTheCounter()` and no other. A door added to this list is a decision
   * — somebody at a shop's counter can now do it under the shop's name — so the list is written out here in full.
   */
  it('lets a shop’s own people through the counter’s doors only — these, by name, and never a whole controller', () => {
    const VERB: Record<number, string> = { [RequestMethod.GET]: 'GET', [RequestMethod.POST]: 'POST', [RequestMethod.DELETE]: 'DELETE', [RequestMethod.PUT]: 'PUT', [RequestMethod.PATCH]: 'PATCH' };
    const marked: string[] = [];
    const handlers = new Set<string>();
    let routes = 0;
    for (const module of app.get(ModulesContainer).values()) {
      for (const controller of module.controllers.values()) {
        const type = controller.metatype as { name: string; prototype: Record<string, unknown> };
        expect([type.name, Reflect.getMetadata(AT_THE_COUNTER_KEY, type)]).toEqual([type.name, undefined]);
        const base = String(Reflect.getMetadata(PATH_METADATA, type) ?? '');
        for (const name of Object.getOwnPropertyNames(type.prototype)) {
          const h = type.prototype[name] as object;
          if (typeof h !== 'function' || Reflect.getMetadata(METHOD_METADATA, h) === undefined) continue;
          routes += 1;
          if (Reflect.getMetadata(AT_THE_COUNTER_KEY, h) !== true) continue;
          marked.push(`${VERB[Reflect.getMetadata(METHOD_METADATA, h) as number]} ${base}/${String(Reflect.getMetadata(PATH_METADATA, h))}`);
          // The controllers whose acts the counter's own record keeps (CounterLogInterceptor).
          if (['SbgController', 'BagClosureController', 'TamperController', 'HubArrivalController', 'BusinessDoorController', 'ClosedBoxController', 'HubContactController'].includes(type.name)) handlers.add(name);
        }
      }
    }
    expect(routes).toBeGreaterThan(600);
    // Every act the counter's own record keeps is an act the counter may do.
    expect(Object.keys(COUNTER_ACTS).filter((h) => !handlers.has(h))).toEqual([]);
    expect(marked.sort()).toEqual(
      [
        // parcels at the counter
        'POST sbg/parcels/accept', 'POST sbg/parcels/:id/intake', 'GET sbg/parcels/:id/intake-preview', 'POST sbg/parcels/:id/arrive', 'POST sbg/parcels/:id/shelve',
        'POST sbg/parcels/:id/pickup', 'POST sbg/parcels/collect', 'POST sbg/parcels/:id/collect-confirm', 'POST sbg/parcels/:id/void', 'POST sbg/parcels/:id/dispute',
        // 2026-12-13 — a booked parcel refused at the counter, with why and a photo (the counter, round B)
        'POST sbg/parcels/:id/refuse',
        // 2026-12-13 — the shop's hand-over sheets, with each driver's answer, and its own answer to a short one (round C, item 8)
        'GET sbg/agents/:did/handovers', 'POST sbg/agents/:did/handovers/:manifestId/answer',
        // 2026-12-13 — the posters and hand-outs SeeBuyGet approved for shops: read and opened at the counter too
        'GET sbg/agents/:did/materials', 'GET sbg/agents/:did/materials/:fileId/content',
        'POST sbg/parcels/handover', 'POST sbg/parcels/handover/manifest', 'POST sbg/parcels/:id/rate', 'POST sbg/drivers/:did/rate', 'POST sbg/parcels/book-freight',
        // 2026-12-04 — who a badge is: the driver's photo, name and plate, read with their pass where it is scanned
        'POST sbg/fleet/badges/read',
        // 2026-12-06 — the number on a driver's card, checked where no badge photo is shown: matches or not, nothing kept
        'POST sbg/fleet/badges/check-id',
        'GET sbg/parcels/:id', 'GET sbg/parcels', 'GET sbg/agents/:did/parcels',
        // round 27 — the label of a parcel taken in at this counter, for its thermal label printer
        'GET sbg/agents/:did/parcels/:id/label.zpl',
        // the shop as the counter sees it, and open or closed now
        'GET sbg/agents/:did', 'GET sbg/custody-cap', 'GET sbg/agents/:did/shelf', 'GET sbg/agents/:did/bag-plan', 'GET sbg/agents/:did/can-transact', 'GET sbg/agents/:did/take-in-terms',
        // 2026-11-08 — the price list the counter keeps to price a walk-up with no signal (zone pricing, step 3b)
        'GET sbg/agents/:did/counter-prices',
        // 2026-11-20 — a walk-up paid by phone in a partner's country: asked at the counter, and read until it is paid (step 4b)
        'POST sbg/parcels/phone-payment', 'GET sbg/parcels/phone-payment/:paymentId',
        // 2026-12-27 — …and given back there before the parcel is taken in
        'POST sbg/parcels/phone-payment/:paymentId/give-back',
        // 2026-12-30 — an order made with a link in a chat: shown, looked at, paid to the seller or left; each only for a parcel on this shop's shelf
        'GET sbg/sales/at/:parcelId', 'POST sbg/sales/at/:parcelId/code', 'POST sbg/sales/at/:parcelId/paid', 'POST sbg/sales/at/:parcelId/unwanted',
        // 2026-11-18 — where this counter can send a parcel abroad (parcels across a border, step 2b)
        'GET sbg/agents/:did/abroad',
        'POST sbg/agents/:did/ping', 'POST sbg/agents/:did/availability',
        // 2026-12-24 — today's closing time moved later: the counter's, as "close for now" is; at a hub the door asks the role inside
        'POST sbg/agents/:did/open-longer', 'POST sbg/mdps/:id/open-longer',
        // 2026-12-27 — a hub's own numbers: its owner's and its supervisors' (readAllCounts), a clerk refused inside; a shop's stay its owner's
        'GET sbg/mdps/:id/numbers',
        // bags
        'POST sbg/totes/:code/assign', 'POST sbg/totes/:code/fill', 'POST sbg/totes/:code/load', 'POST sbg/totes/:code/release', 'GET sbg/totes/:code', 'GET sbg/totes/:code/tag',
        // 2026-12-03 — a bag's QR code and check code, shown on the screen of the place it stands at; a hub prints a new tag
        'GET sbg/totes/:code/sticker', 'POST sbg/totes/:code/sticker/renew',
        'POST sbg/agents/:did/totes', 'POST sbg/agents/:did/totes/:code/fill', 'POST sbg/agents/:did/totes/:code/seal', 'POST sbg/agents/:did/receive-bag',
        'POST sbg/consignments', 'POST sbg/consignments/:code/deposit', 'POST sbg/consignments/:code/send', 'GET sbg/consignments',
        // the papers of a load booked at the counter, printed there
        'GET sbg/dispatch/freight/:id/consignment-note', 'GET sbg/dispatch/freight/:id/consignment-note.html',
        'GET sbg/dispatch/freight/:id/commercial-invoice', 'GET sbg/dispatch/freight/:id/commercial-invoice.html',
        // 2026-12-23 — the photographs that note names, of a load the shop posted.
        'GET sbg/dispatch/freight/:id/photos/:mediaId',
        'GET sbg/dispatch/freight/:id/package-labels', 'GET sbg/dispatch/freight/:id/package-labels.html', 'GET sbg/dispatch/freight/:id/package-labels.zpl',
        // 2026-12-24 — and its packing list, which goes in the pouch on the first package.
        'GET sbg/dispatch/freight/:id/packing-list.html',
        // 2026-12-24 — …and the packing list its sender attached: read at the counter, attached and taken off by the shop's own account.
        'GET sbg/dispatch/freight/:id/packing-list/own',
        // round 19 — a load's package scanned into a counter's box: its load, if the shop may open it
        'GET sbg/dispatch/find-load',
        // round 32 — a store parcel's GS1 barcode scanned into a parcel's box: the parcel, if this shop handles it
        'GET sbg/scan/parcel',
        // round 35 — a parcel in the shop's hands found with its wrap cut: held, and operations told (the tamper protocol)
        'POST sbg/parcels/:id/tamper',
        // round 36 — a bag closed for the road on its coded seal, and one found tampered with: held
        'POST sbg/totes/:code/close', 'POST sbg/totes/:code/tamper',
        // 2026-12-14 — training: a person at the counter learns under their own name, their record kept with the place
        'GET sbg/training/modules', 'GET sbg/training/modules/:moduleId', 'POST sbg/training/modules/:moduleId/tests', 'POST sbg/training/modules/:moduleId/tests/:attemptId/answers',
        // a hub's floor, worked by its own people (the ISO 28000 check: "a hub's own people by name")
        'POST sbg/mdps/:id/drop-bag', 'POST sbg/mdps/:id/sort', 'POST sbg/mdps/:id/totes', 'GET sbg/totes', 'POST sbg/mdps/:id/parcels/:parcelId/tamper', 'POST sbg/mdps/:id/parcels/:parcelId/weight',
        // 2026-11-18 — parcels abroad at a hub: handed to the route's carrier, received from it, customs' decision (step 2c)
        'GET sbg/mdps/:id/abroad', 'POST sbg/mdps/:id/abroad/hand', 'POST sbg/mdps/:id/abroad/:parcelId/receive', 'POST sbg/mdps/:id/abroad/:parcelId/customs', 'POST sbg/mdps/:id/abroad/:parcelId/paid', 'POST sbg/mdps/:id/abroad/:parcelId/dispose',
        // reading B — a store's parcels handed in at the hub's door in bulk: what is coming, counted, scanned off, finished
        'GET sbg/mdps/:id/arrivals', 'POST sbg/mdps/:id/arrivals/:arrivalId/receive', 'POST sbg/mdps/:id/arrivals/:arrivalId/scan', 'POST sbg/mdps/:id/arrivals/:arrivalId/finish', 'POST sbg/mdps/:id/arrivals/:arrivalId/missed', 'POST sbg/mdps/:id/arrivals/:arrivalId/empties', 'GET sbg/mdps/:id/contact', 'GET sbg/mdps/:id/carriers', 'GET sbg/mdps/:id/carrier-moves', 'POST sbg/mdps/:id/carrier-moves', 'POST sbg/mdps/:id/carrier-moves/:moveId/done',
        // 2026-11-02 — what the hub's floor holds against its space: its people read it; its owner says it
        'GET sbg/mdps/:id/space',
        // 2026-12-08 — the hub's floor in one read (hub plan part 1)
        'GET sbg/mdps/:id/floor',
        // 2026-12-08 — its bays by next stop: its people read them; its owner names them
        'GET sbg/mdps/:id/bays',
        'GET sbg/mdps/:id/sort-table',
        'GET sbg/mdps/:id/moves',
        'POST sbg/mdps/:id/moves/:moveId/done',
        // 2026-12-08 — its level (hub plan part 3): its people read it; its owner says its doors and bag size
        'GET sbg/mdps/:id/level',
        // 2026-12-08 — bags checked in parcel by parcel, and the bags on their way (hub plan part 4): the floor's own work
        'GET sbg/mdps/:id/check-ins', 'POST sbg/mdps/:id/check-ins/:code/scan', 'POST sbg/mdps/:id/check-ins/:code/close', 'GET sbg/mdps/:id/coming',
        // 2026-12-08 — its cut-off times read, and a vehicle's load-out list finished and read, by its people (hub plan part 5)
        'GET sbg/mdps/:id/cut-offs', 'GET sbg/mdps/:id/load-outs', 'POST sbg/mdps/:id/load-outs',
        // 2026-12-08 — what needs attention on its floor read, and a short or extra parcel said seen to, by its people (hub plan part 6)
        'GET sbg/mdps/:id/attention', 'POST sbg/mdps/:id/attention/seen',
        // 2026-12-09 — weakness A: the hub's live view, heard by its people on its phones; and who is signed in, read again when it
        // names them (a role changed by the owner reaches their screens at once)
        'GET sbg/live', 'GET sbg/hub/me',
        // 2026-12-09 — weakness A2: a supervisor pairs, lists and takes off the hub's wall screens (a clerk is refused by name
        // inside); the floor prints its bags' tags in one read
        'GET sbg/hub/wall-screens', 'POST sbg/hub/wall-screens', 'POST sbg/hub/wall-screens/:screenId/remove', 'GET sbg/mdps/:id/bag-tags',
        // 2026-12-25 — what one wall screen says the moment it happens: a supervisor's too, as connecting one is.
        'PUT sbg/hub/wall-screens/:screenId/through',
        // 2026-12-08 — hub plan part 7: its supervisors set the cut-off times and add and take out clerks (a clerk is refused by
        // name inside); who did how much is read by its owner and supervisors, and by each person for their own
        'PUT sbg/mdps/:id/cut-offs', 'GET sbg/hub/staff', 'POST sbg/hub/staff', 'POST sbg/hub/staff/:memberId/remove', 'GET sbg/mdps/:id/people-counts',
        // 2026-12-09 — the owner's answer H4: a supervisor reads the clerks' lines of "Who did what" (a clerk is refused by name inside)
        'GET sbg/hub/floor-log',
        // 2026-12-15 — E9: what the hub earned and was paid, read by a supervisor its owner let in (a clerk, and a supervisor not let in,
        // refused by name inside)
        'GET sbg/mdps/:id/earnings', 'GET sbg/mdps/:id/earnings/lines',
        // 2026-12-22 — every payment to the hub, behind its last one: the same people (money slice 2)
        'GET sbg/mdps/:id/payouts',
        // 2026-12-22 — the day's cash at a shop's counter: a person at it reads their own lines (inside), the owner everybody's (money slice 3)
        'GET sbg/shop/cash-up',
        // 2026-11-09 — the zones a hub serves: its floor people read them.
        'GET sbg/mdps/:id/zones-served',
        'GET sbg/mdps/:id/road',
        // 2026-11-09 — whether the hub sorts only or hands out too: its floor people read it.
        'GET sbg/mdps/:id/counter',
        // 2026-10-27 — a store's parcel called off at the hub: its new label, printed by the floor and put over the old one
        'GET sbg/mdps/:id/parcels/:parcelId/label', 'GET sbg/mdps/:id/parcels/:parcelId/label.zpl',
        // …or going to its store's own door as a load: kept aside, and handed to that load's driver by their pass
        'GET sbg/mdps/:id/handovers', 'POST sbg/mdps/:id/handovers/:parcelId',
        // 2026-11-24 — the bags handed over at the hub from another country: its floor people took them over, by name
        'GET sbg/mdps/:id/transfers',
        // 2026-10-29 — a business’s parcel on the shelf for its own door: handed to its last leg’s driver by their pass
        'GET sbg/agents/:did/door-handovers', 'POST sbg/agents/:did/door-handovers/:parcelId',
        // 2026-12-15 — a return a buyer asked for and the store accepted: read from its code and taken in at the counter
        'GET sbg/agents/:did/buyer-returns/:code', 'POST sbg/agents/:did/buyer-returns/:code/take-in',
        // 2026-12-16 — a box staff closed, going to the hub (E8): handed by the shop's counter to the driver for the hub, by their
        // pass, and scanned in by the hub's floor people — counter work, as every hand-over to or from a driver is
        'GET sbg/agents/:did/closed-boxes', 'POST sbg/agents/:did/closed-boxes/hand', 'GET sbg/mdps/:id/closed-boxes', 'POST sbg/mdps/:id/closed-boxes/take-in',
        // photographs, a parcel's damage report, a word with the receiver, the shop's inbox
        'POST sbg/media//', 'POST sbg/media/paper', 'GET sbg/media/:id',
        'GET sbg/parcels/:id/damage-report', 'GET sbg/parcels/:id/damage-report/file', 'GET sbg/parcels/:id/damage-report/links', 'POST sbg/parcels/:id/damage-report/links',
        'POST sbg/parcels/:id/damage-report/links/:linkId/cancel', 'POST sbg/parcels/:id/damage-report/notes',
        'GET sbg/conversations//', 'POST sbg/conversations//', 'GET sbg/conversations/:id/messages', 'POST sbg/conversations/:id/messages', 'GET sbg/conversations/:id/voice/:voiceId',
        'POST sbg/conversations/:id/voice', 'POST sbg/conversations/:id/read', 'POST sbg/conversations/:id/messages/:seq/report', 'POST sbg/conversations/:id/dispute-reports',
        // 2026-11-02 — a photo filed to the parcel a chat is about, as a voice note is sent: under the colleague's own name
        'POST sbg/conversations/:id/photos', 'GET sbg/conversations/:id/photos', 'GET sbg/conversations/:id/photos/:filingId',
        // 2026-12-25 — one notice shown on the place's own screens, and taken back off: the wall is where the counter works.
        'POST sbg/notifications/inbox/:id/show', 'DELETE sbg/notifications/inbox/:id/show',
        'GET sbg/notifications/inbox', 'POST sbg/notifications/inbox/:id/read', 'POST sbg/notifications/inbox/read-all', 'POST sbg/notifications/subscribe', 'DELETE sbg/notifications/subscribe', 'POST sbg/notifications/test',
        // 2026-10-25 — what a colleague at the counter agreed to is their own, read and agreed to under their own name
        'GET sbg/agreement/mine', 'POST sbg/agreement/mine',
        // what everybody reads
        'GET sbg/border-rules', 'GET sbg/corridors', 'GET sbg/module-info', 'GET sbg/agents/:did/rating', 'GET sbg/agents', 'GET sbg/mdps', 'GET sbg/presence', 'GET sbg/presence/:jurisdiction',
        'GET sbg/route-constraints', 'GET sbg/route-constraints/route', 'GET sbg/field-observations/notice', 'GET sbg/field-observations', 'POST sbg/field-observations',
      ].sort(),
    );
  });

  it('answers the owner the same whoever holds the number, and lets nobody else answer the invitation', async () => {
    const shop = await aShop();
    const nobodysPhone = `+2547${digits()}3`;
    const somebodysPhone = `+2547${digits()}4`;
    const somebody = await aPerson(somebodysPhone);
    const a = (await http().post('/v1/sbg/shop/staff').set(shop.owner).send({ phone: nobodysPhone, name: 'Baraka' }).expect(201)).body;
    const b = (await http().post('/v1/sbg/shop/staff').set(shop.owner).send({ phone: somebodysPhone, name: 'Atieno' }).expect(201)).body;
    expect(Object.keys(a).sort()).toEqual(Object.keys(b).sort());
    expect([a.state, b.state]).toEqual(['invited', 'invited']);
    // Added under a number that already had an account: still nobody at the counter until they say yes themselves.
    await http().post(`/v1/sbg/shops/${shop.did}/staff-session`).set(somebody).expect(403);
    // Somebody else's invitation is not theirs to answer.
    await http().post(`/v1/sbg/shop-invitations/${a.memberId}/accept`).set(somebody).expect(404);
  });
});
