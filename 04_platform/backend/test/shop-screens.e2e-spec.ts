import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ParcelService } from '../src/modules/pudo/parcel.service';
import { shopPhotoOver } from './content-photo';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * 2026-12-24 — A SHOP'S SCREEN, over the wire (the owner: "What I am expecting to see also for a shop is parcels expected to come in,
 * to go out and shelves where to take from to handover and at take in the selected shelve row and column number/color"). A television
 * at the counter shows a code; the shop's owner scans it in the Shop app; from then on it shows, by itself, where the parcel just
 * taken in goes, where the one being handed out is taken from, and what waits — and no name, telephone, code or price, for a
 * customer stands before it.
 */
describe('a shop’s screen, connected from its phone', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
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
  async function aShop(): Promise<{ did: string; name: string; owner: Record<string, string> }> {
    const u = digits();
    const day = { open: '00:00', close: '23:59' };
    const name = `Skrini ${u}`;
    const reg = await staffOnboardsShop(() => http(), operator, { shopName: name, zone: `ZS${u}`, location: { lat: -1.2, lng: 36.8 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 }, openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day }, fullName: `Skrini ${u} owner`, nationalId: `ID-${u}`, mobile: `+2547${u}1`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true } });
    const did = reg.body.did as string;
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(owner).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(owner).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    const asked = await http().post(`/v1/sbg/agents/${did}/top-up`).set(owner).send({ amount: 50 }).expect(201);
    await http().post(`/v1/rails/funding/${asked.body.fundingId}/simulate`).set(operator).send({ providerRef: `MPX${digits()}`, amount: 50 }).expect(201);
    return { did, name, owner };
  }

  it('shows where a parcel goes and where it is taken from, what waits — and nothing a customer may not read', async () => {
    const shop = await aShop();
    const ask = () => http().post('/v1/sbg/tv/ask').expect(201).then((r) => r.body as { code: string; secret: string });
    const shown = await ask();

    // The television shows a code. The shop's owner connects it: not SeeBuyGet's staff, and nobody without a sign-in.
    expect((await http().post('/v1/sbg/shop/screens').set(operator).send({ code: shown.code, name: 'Counter' }).expect(403)).body.detail).toMatch(/the shop’s own/);
    await http().post('/v1/sbg/shop/screens').send({ code: shown.code, name: 'Counter' }).expect(401);
    await http().post('/v1/sbg/shop/screens').set(shop.owner).send({ code: shown.code, name: 'x' }).expect(400);
    const screen = (await http().post('/v1/sbg/shop/screens').set(shop.owner).send({ code: shown.code, name: 'Counter' }).expect(201)).body;
    expect(screen).toMatchObject({ name: 'Counter', on: false });
    // Spent: the same code connects nothing more.
    await http().post('/v1/sbg/shop/screens').set(shop.owner).send({ code: shown.code, name: 'Again' }).expect(404);

    // The television asks after itself, keeps its key, and reads its board.
    const mine = (await http().post('/v1/sbg/tv/collect').send({ secret: shown.secret }).expect(200)).body;
    expect(mine).toEqual({ state: 'connected', kind: 'shop', key: `${screen.screenId}.${shown.secret}`, place: shop.name, screenName: 'Counter' });
    const board = async () => (await http().post('/v1/sbg/tv/shop-board').send({ key: mine.key }).expect(200)).body;
    expect(await board()).toMatchObject({ shopName: shop.name, screenName: 'Counter', clock: 'Africa/Nairobi', shelf: { rows: 3, cols: 3, places: 9, free: 9 }, doing: [], doingMore: 0, in: { rows: [], onTheWay: 0, booked: 0 }, out: { rows: [], drivers: 0, receivers: 0 } });
    // A business's door does not open with a shop's key, nor a shop's with a made-up one.
    await http().post('/v1/sbg/tv/board').send({ key: mine.key }).expect(401);
    await http().post('/v1/sbg/tv/shop-board').send({ key: `${screen.screenId}.${'0'.repeat(shown.secret.length)}` }).expect(401);

    // A PARCEL IS TAKEN IN at the counter: the place chosen for it goes large on the screen — the place the Shop app was told.
    const parcelId = `SKRINI-${digits()}`;
    const taken = (await http().post('/v1/sbg/parcels/accept').set(shop.owner).send({ agentDid: shop.did, parcelId, size: 'S', destZone: 'FarTown', nothingForbidden: true, senderMobile: '+254700111222', receiverMobile: '+254711333444', dropoffPhotoRef: await shopPhotoOver(app.getHttpServer(), shop.did) }).expect(201)).body;
    const stored = app.get(ParcelService).get(parcelId);
    expect(stored.originSlot).toEqual(expect.stringMatching(/^[A-Z][a-z]+-[1-3]$/));
    const ref = parcelId.slice(-6);
    const afterTakeIn = await board();
    expect(afterTakeIn.doing).toEqual([{ kind: 'put', ref, slot: stored.originSlot, at: expect.any(String) }]);
    expect(afterTakeIn.out).toMatchObject({ rows: [{ ref, for: 'driver', size: 'S', slot: stored.originSlot }], drivers: 1, receivers: 0 });
    expect(afterTakeIn.shelf.free).toBe(8);
    expect(taken.parcelId ?? taken.parcel?.parcelId).toBe(parcelId);

    // A PARCEL WAITS ON THE SHELF for its receiver, as one that came off a bus an hour ago: listed with its place, nothing large.
    const store = (app.get(ParcelService) as unknown as { parcels: { set(id: string, p: Record<string, unknown>): void } }).parcels;
    const waits = (id: string, over: Record<string, unknown>) => {
      const { originSlot: _slot, ...rest } = stored as unknown as Record<string, unknown>;
      store.set(id, { ...rest, parcelId: id, status: 'Ready_For_Pickup', originAgentDid: 'did:glos:another-shop', destAgentDid: shop.did, readyAt: new Date(Date.now() - 3_600_000).toISOString(), receiverName: 'Wanjiru Kamau', ...over });
    };
    const byCode = `SKRINI-${digits()}`;
    waits(byCode, { binSlot: 'Green-2', collectionCode: '654321' });
    const waiting = await board();
    expect(waiting.out.rows).toEqual([expect.objectContaining({ ref, for: 'driver' }), { ref: byCode.slice(-6), for: 'receiver', size: 'S', slot: 'Green-2', since: expect.any(String) }]);
    expect(waiting.doing.map((d: { kind: string }) => d.kind)).toEqual(['put']);

    // ITS RECEIVER IS AT THE COUNTER: looked up by the code, its place goes large — and is gone once it is handed out.
    await http().post('/v1/sbg/parcels/collect').set(shop.owner).send({ agentDid: shop.did, collectionCode: '654321' }).expect(201);
    const fetching = await board();
    expect(fetching.doing[0]).toEqual({ kind: 'take', ref: byCode.slice(-6), slot: 'Green-2', at: expect.any(String) });
    // Nothing of people, codes or money on a wall a customer reads; never the whole number on a sticker.
    expect(JSON.stringify(fetching)).not.toMatch(/Wanjiru|Kamau|700111222|711333444|654321|SKRINI-|did:|otp|price|amount/);
    await http().post(`/v1/sbg/parcels/${byCode}/collect-confirm`).set(shop.owner).send({ agentDid: shop.did, collectionCode: '654321' }).expect(201);
    const handed = await board();
    expect(handed.doing.map((d: { kind: string }) => d.kind)).toEqual(['put']);
    expect(handed.out.rows.map((r: { ref: string }) => r.ref)).toEqual([ref]);

    // Handed out by its 4-digit code instead: read at the counter to fetch it, and its place goes large the same way. A plain
    // read of a parcel — its history, opened from a list — shows nothing.
    const byOtp = `SKRINI-${digits()}`;
    waits(byOtp, { binSlot: 'Blue-1' });
    await http().get(`/v1/sbg/parcels/${byOtp}`).set(shop.owner).expect(200);
    expect((await board()).doing.map((d: { kind: string }) => d.kind)).toEqual(['put']);
    await http().get(`/v1/sbg/parcels/${byOtp}?fetching=1`).set(shop.owner).expect(200);
    expect((await board()).doing[0]).toEqual({ kind: 'take', ref: byOtp.slice(-6), slot: 'Blue-1', at: expect.any(String) });

    // The owner's list: on, and never its key. Staff read none of it — a shop's screens are the shop's own.
    const listed = (await http().get('/v1/sbg/shop/screens').set(shop.owner).expect(200)).body;
    expect(listed).toMatchObject({ connected: 1, most: 3, items: [{ screenId: screen.screenId, name: 'Counter', on: true }] });
    expect(JSON.stringify(listed)).not.toContain(shown.secret);
    await http().get('/v1/sbg/shop/screens').set(operator).expect(403);

    // Another shop's owner takes nothing off here; its own screen shows its own, empty, board.
    const other = await aShop();
    await http().post(`/v1/sbg/shop/screens/${screen.screenId}/remove`).set(other.owner).expect(404);
    const theirs = await ask();
    const theirScreen = (await http().post('/v1/sbg/shop/screens').set(other.owner).send({ code: theirs.code, name: 'Shelves' }).expect(201)).body;
    expect((await http().post('/v1/sbg/tv/shop-board').send({ key: `${theirScreen.screenId}.${theirs.secret}` }).expect(200)).body).toMatchObject({ shopName: other.name, doing: [], out: { rows: [] } });

    // Taken off: its board is gone at the next reading, and it is told to show a new code. Kept in the list.
    await http().post(`/v1/sbg/shop/screens/${screen.screenId}/remove`).set(operator).expect(403);
    await http().post(`/v1/sbg/shop/screens/${screen.screenId}/remove`).set(shop.owner).expect(201);
    expect((await http().post('/v1/sbg/tv/shop-board').send({ key: mine.key }).expect(401)).body.detail).toMatch(/taken off/);
    expect((await http().post('/v1/sbg/tv/collect').send({ secret: shown.secret }).expect(200)).body).toEqual({ state: 'gone' });
    expect((await http().get('/v1/sbg/shop/screens').set(shop.owner).expect(200)).body).toMatchObject({ connected: 0, items: [{ screenId: screen.screenId, removedAt: expect.any(String) }] });
  });
});
