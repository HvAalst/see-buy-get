import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { MediaService } from '../src/modules/pudo/media.service';
import { AGREED } from './agreed';
import { approved } from './approved';

/**
 * 2026-12-24 — EACH LABEL SCANNED, AND THE SENDER'S OWN PACKING LIST, over the wire (the owner: "Fix both weaknesses"). Each label's code
 * says which package it is on; the driver scans them at the pickup and at the delivery, and the note says which; a label that cannot be
 * read never stops the goods. And a business that already has a packing list attaches it: the driver and the receiver open it, the board
 * never knows of it, and it can change only until the goods are taken over.
 */
describe('labels scanned, and the sender’s own packing list, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let setupKey = '';
  let biz = '';
  let driver = { did: '', token: '' };
  let seq = 0;
  const tag = Math.random().toString(36).slice(2, 8);
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const pallets = { count: 2, kind: 'euro_pallet', weightKg: 240, lengthCm: 120, widthCm: 80, heightCm: 145, contents: 'Red tiles', marks: 'P-001 to P-002' };
  const cage = { count: 1, kind: 'roll_cage', weightKg: 160, lengthCm: 80, widthCm: 70, heightCm: 180 };
  const load = (over: Record<string, unknown> = {}) => ({ description: 'Tiles and tools', pickupLocation: { lat: -1.31, lng: 36.84 }, pickupLabel: 'Rift yard', destLabel: 'Nakuru depot', destLocation: { lat: -0.3, lng: 36.08 }, weightKg: 640, packageLines: [pallets, cage], receiverName: 'Noor Bakker', ...over });
  const post = (body: object) => http().post('/v1/sbg/dispatch/freight').set(bearer(biz)).send(body);
  const paper = async (id: string, which: string, token = biz) => (await http().get(`/v1/sbg/dispatch/freight/${id}/${which}`).set(bearer(token)).expect(200));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    setupKey = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token;
    const phone = `+2547${String(Math.floor(Math.random() * 9_000_000) + 1_000_000)}8`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone });
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `scans-${tag}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const person = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token;
    biz = (await http().post('/v1/sbg/business').set(bearer(person)).send({ name: `Rift Scans ${tag}`, country: 'KE', registrationNo: `SCN-${tag}`, activities: ['shipper'], yourName: 'Owner' }).expect(201)).body.token.access_token as string;
    const onboarded = await http().post('/v1/sbg/drivers/onboard').set(bearer(setupKey)).send({ displayName: 'Wanjiru', fullName: 'Wanjiru Truck', nationalId: `DRV-S-${tag}`, mobile: `+2547${String(Date.now()).slice(-6)}9`, licenceClasses: ['truck'], licenceNumber: `DL-P-${tag}`, licenceExpiresAt: '2030-01-01' }).expect(201);
    approved(app, onboarded.body.did);
    driver = { did: onboarded.body.did as string, token: (await http().post('/v1/auth/token').send({ role: 'driver', did: onboarded.body.did, type: 'client_credentials' }).expect(201)).body.access_token as string };
  });

  afterAll(async () => {
    await app?.close();
  });

  const photo = async () => {
    seq += 1;
    const dataUrl = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`securement:${tag}:${seq}`)]).toString('base64')}`;
    return (await http().post('/v1/sbg/media').set(bearer(driver.token)).send({ kind: 'securement', dataUrl }).expect(201)).body.mediaId as string;
  };
  const mine = async (id: string) => (await http().get('/v1/sbg/dispatch/posted').set(bearer(biz)).expect(200)).body.items.find((r: { freightId: string }) => r.freightId === id);
  const claims = async () => (await http().get(`/v1/sbg/fleet/drivers/${driver.did}/claims`).set(bearer(driver.token)).expect(200)).body.claims as Array<Record<string, unknown> & { ref: string; loadChecklist: Array<{ key: string }> }>;
  /** This driver's: as the board's own claiming would leave it. */
  const claimed = async (id: string) => {
    const store = (app.get(DispatchService) as unknown as { freights: { get(id: string): Record<string, unknown>; set(id: string, f: Record<string, unknown>): void } }).freights;
    store.set(id, { ...store.get(id), status: 'claimed', claimedBy: driver.did, claimedAt: new Date().toISOString() });
    return (await claims()).find((c) => c.ref === id)!;
  };
  const pickUp = async (id: string, over: Record<string, unknown> = {}) => {
    const claim = await claimed(id);
    return http().post(`/v1/sbg/dispatch/freight/${id}/pickup`).set(bearer(driver.token)).send({ confirmed: claim.loadChecklist.map((x) => x.key), securementPhotoId: await photo(), ...over });
  };
  const deliver = async (id: string, over: Record<string, unknown> = {}) => {
    const claim = (await claims()).find((c) => c.ref === id)! as unknown as { unloadChecklist: Array<{ key: string }> };
    return http().post(`/v1/sbg/dispatch/freight/${id}/deliver`).set(bearer(driver.token)).send({ confirmed: claim.unloadChecklist.map((x) => x.key), receiverName: 'Noor Bakker', podPhotoId: await photo(), ...over });
  };
  const labelled = async (over: Record<string, unknown> = {}) => {
    const made = (await post(load(over)).expect(201)).body as { freightId: string; code: string; trackingKey: string };
    await http().post(`/v1/sbg/dispatch/freight/${made.freightId}/labels`).set(bearer(biz)).send({ on: true }).expect(201);
    return made;
  };
  const note = async (id: string) => (await paper(id, 'consignment-note')).body;
  const OWN = (id: string) => `/v1/sbg/dispatch/freight/${id}/packing-list/own`;
  const PDF = (words: string) => `data:application/pdf;base64,${Buffer.from(`%PDF-1.4\n% ${words}\n%%EOF\n`).toString('base64')}`;

  it('each label’s code says which package it is on, on paper and from a label printer, and a scan of it finds that package', async () => {
    const { freightId, code, trackingKey } = await labelled();
    const printed = (await paper(freightId, 'package-labels.zpl')).text;
    for (const no of [1, 2, 3]) expect(printed).toContain(`track=${trackingKey}&p=${no}`);
    const found = (await http().get('/v1/sbg/dispatch/find-load').query({ scanned: `https://seebuyget.com/send/?track=${trackingKey}&p=2` }).set(bearer(biz)).expect(200)).body;
    expect(found).toMatchObject({ code, package: 2, packages: 3 });
    // A number the load does not have names the load alone.
    expect((await http().get('/v1/sbg/dispatch/find-load').query({ scanned: `https://seebuyget.com/send/?track=${trackingKey}&p=9` }).set(bearer(biz)).expect(200)).body).not.toHaveProperty('package');
  });

  it('the driver’s phone knows the labels from the moment the load is theirs, and only where ours are on it', async () => {
    const { freightId, trackingKey } = await labelled();
    expect((await claimed(freightId)).labels).toEqual({ key: trackingKey, of: 3, expected: 3 });
    const plain = (await post(load()).expect(201)).body.freightId as string;
    expect(await claimed(plain)).not.toHaveProperty('labels');
  });

  it('every label scanned at the pickup and at the delivery is on the note, and the sender reads it', async () => {
    const { freightId } = await labelled();
    expect((await pickUp(freightId, { scannedPackages: [2, 1, 3] })).status).toBe(201);
    expect((await note(freightId)).confirmations.carrier.how).toContain('; 3 packages counted; the label of each scanned');
    expect((await deliver(freightId, { scannedPackages: [1, 2, 3] })).status).toBe(201);
    expect((await note(freightId)).confirmations.consignee.how).toContain('the label of each of the 3 packages scanned as they were handed over');
    expect(await mine(freightId)).toMatchObject({ countedAtPickup: 3, scans: { pickup: { scanned: [1, 2, 3], of: 3 }, delivery: { scanned: [1, 2, 3], of: 3 } } });
  });

  it('a package that was not there is named: on the note, to the sender, and to the driver at the door', async () => {
    const { freightId } = await labelled();
    expect((await pickUp(freightId, { scannedPackages: [1, 3], countedPieces: 2 })).status).toBe(201);
    expect((await note(freightId)).reservations.join()).toContain('Counted 2 packages; this note says 3. Not there, by the labels scanned: 2.');
    await new Promise((r) => setTimeout(r, 50));
    const inbox = (await http().get('/v1/sbg/notifications/inbox').set(bearer(biz)).expect(200)).body.items as Array<{ body: string }>;
    expect(inbox.some((n) => n.body.includes('Not there, by the labels scanned: 2.'))).toBe(true);
    expect((await claims()).find((c) => c.ref === freightId)!.labels).toMatchObject({ of: 3, expected: 2, missing: [2] });
    expect((await deliver(freightId, { scannedPackages: [1], packagesByHand: true })).status).toBe(201);
    expect((await note(freightId)).confirmations.consignee.how).toContain('label 1 of 3 scanned as they were handed over, the rest checked by hand');
  });

  it('refuses a label of another load and more labels than packages; a phone that sends none is not stopped', async () => {
    const { freightId } = await labelled();
    const other = await pickUp(freightId, { scannedPackages: [1, 7] });
    expect(other.status).toBe(400);
    expect(other.body.params.field).toBe('scannedPackages');
    expect((await pickUp(freightId, { scannedPackages: [1, 2, 3], countedPieces: 2 })).status).toBe(400);
    expect((await pickUp(freightId)).status).toBe(201);
    expect((await deliver(freightId)).status).toBe(201);
    const row = await mine(freightId);
    expect(row).not.toHaveProperty('scans');
    expect((await note(freightId)).confirmations.consignee.how).not.toMatch(/scanned|by hand/);
  });

  it('a business attaches the packing list it already has: read by the driver who has the load, never known on the board', async () => {
    const { freightId } = (await post(load()).expect(201)).body;
    expect((await http().post(OWN(freightId)).set(bearer(biz)).send({ dataUrl: PDF('first') }).expect(201)).body.ownPackingList).toMatchObject({ pdf: true });
    expect((await mine(freightId)).ownPackingList).toMatchObject({ pdf: true });
    expect((await note(freightId)).documents).toEqual(expect.arrayContaining(['Packing list, 3 packages', 'The sender’s own packing list (a PDF)']));
    const board = (await http().get('/v1/sbg/dispatch/board').query({ lat: -1.31, lng: 36.84 }).set(bearer(driver.token)).expect(200)).body;
    expect(JSON.stringify(board)).not.toMatch(/ownPackingList/);
    // Nobody's before it is theirs; nobody's without a sign-in; never staff's.
    await http().get(OWN(freightId)).set(bearer(driver.token)).expect(404);
    await http().get(OWN(freightId)).expect(401);
    await http().get(OWN(freightId)).set(bearer(setupKey)).expect(404);
    expect((await claimed(freightId)).ownPackingList).toMatchObject({ pdf: true });
    const file = await http().get(OWN(freightId)).set(bearer(driver.token)).expect(200);
    expect(file.headers['content-type']).toMatch(/application\/pdf/);
    expect(Buffer.from(file.body).toString()).toContain('first');
  });

  it('it is the sender’s alone, changed or taken off until the goods are taken over, and the old file is gone', async () => {
    const { freightId } = (await post(load()).expect(201)).body;
    const media = app.get(MediaService);
    const kept = () => media.listForOwner((app.get(DispatchService).requireFreightPublic(freightId) as unknown as { postedByDid: string }).postedByDid).filter((m) => m.link?.id === freightId).length;
    await http().post(OWN(freightId)).set(bearer(driver.token)).send({ dataUrl: PDF('x') }).expect(404);
    await http().post(OWN(freightId)).set(bearer(setupKey)).send({ dataUrl: PDF('x') }).expect(403);
    await http().post(OWN(freightId)).set(bearer(biz)).send({ dataUrl: 'data:text/html;base64,PGI+' }).expect(415);
    await http().post(OWN(freightId)).set(bearer(biz)).send({ dataUrl: PDF('one') }).expect(201);
    await http().post(OWN(freightId)).set(bearer(biz)).send({ dataUrl: PDF('two') }).expect(201);
    expect(kept()).toBe(1);
    expect(Buffer.from((await http().get(OWN(freightId)).set(bearer(biz)).expect(200)).body).toString()).toContain('two');
    await http().delete(OWN(freightId)).set(bearer(biz)).expect(200);
    expect(kept()).toBe(0);
    expect((await http().get(OWN(freightId)).set(bearer(biz)).expect(404)).body.detail).toMatch(/no packing list/);
    expect((await note(freightId)).documents.join()).not.toContain('own packing list');
    await http().post(OWN(freightId)).set(bearer(biz)).send({ dataUrl: PDF('three') }).expect(201);
    expect((await pickUp(freightId)).status).toBe(201);
    // It travelled with the goods: a paper of the load now, not the sender's to change.
    expect((await http().post(OWN(freightId)).set(bearer(biz)).send({ dataUrl: PDF('four') })).status).toBe(400);
    expect((await http().delete(OWN(freightId)).set(bearer(biz))).status).toBe(400);
    expect(kept()).toBe(1);
    // A driver who took it is a reader of the note, not its sender.
    await http().post(OWN(freightId)).set(bearer(driver.token)).send({ dataUrl: PDF('x') }).expect(403);
  });

  it('a load withdrawn starts the clock of the list attached to it', async () => {
    const { freightId } = (await post(load()).expect(201)).body;
    await http().post(OWN(freightId)).set(bearer(biz)).send({ dataUrl: PDF('w') }).expect(201);
    const mediaId = (app.get(DispatchService).requireFreightPublic(freightId) as unknown as { ownPackingList: { mediaId: string } }).ownPackingList.mediaId;
    expect(app.get(MediaService).get(mediaId)?.expiresAt).toBeUndefined();
    await http().post(`/v1/sbg/dispatch/freight/${freightId}/cancel`).set(bearer(biz)).send({ reason: 'Not going after all' }).expect(201);
    expect(app.get(MediaService).get(mediaId)?.expiresAt).toBeDefined();
  });
});
