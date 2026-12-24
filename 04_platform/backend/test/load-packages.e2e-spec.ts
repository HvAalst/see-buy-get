import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { AGREED } from './agreed';
import { approved } from './approved';

/**
 * 2026-12-24 — ONE CONSIGNMENT, SEVERAL PACKAGES OF DIFFERENT KINDS, over the wire (the owner: "when a freight is booked it may consist of
 * different pallets etc under one consignment … Our freight booking takes only one while one delivery could exist of 3 or whatever
 * colli"). Two pallets and a roll cage are posted as one load; the board reads how many and how big, never what is in them; each label,
 * the note and the packing list say which is which; and the driver's count at taking over goes on the note and to the sender.
 */
describe('one load, several packages, over the wire', () => {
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
    const email = `packages-${tag}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const person = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token;
    biz = (await http().post('/v1/sbg/business').set(bearer(person)).send({ name: `Rift Tiles ${tag}`, country: 'KE', registrationNo: `PKG-${tag}`, activities: ['shipper'], yourName: 'Owner' }).expect(201)).body.token.access_token as string;
    const onboarded = await http().post('/v1/sbg/drivers/onboard').set(bearer(setupKey)).send({ displayName: 'Wanjiru', fullName: 'Wanjiru Truck', nationalId: `DRV-P-${tag}`, mobile: `+2547${String(Date.now()).slice(-6)}9`, licenceClasses: ['truck'], licenceNumber: `DL-P-${tag}`, licenceExpiresAt: '2030-01-01' }).expect(201);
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
  const pickUp = async (id: string, countedPieces?: number) => {
    const claim = await claimed(id);
    return http().post(`/v1/sbg/dispatch/freight/${id}/pickup`).set(bearer(driver.token)).send({ confirmed: claim.loadChecklist.map((x) => x.key), securementPhotoId: await photo(), ...(countedPieces !== undefined ? { countedPieces } : {}) });
  };

  it('posts two pallets and a roll cage as one load; the board says how many and how big, never what is in them', async () => {
    const made = (await post(load()).expect(201)).body;
    expect(await mine(made.freightId)).toMatchObject({ packages: 3, weightKg: 640, loadingMetres: 1.1, packageLines: [pallets, cage] });
    const board = (await http().get('/v1/sbg/dispatch/board').query({ lat: -1.31, lng: 36.84 }).set(bearer(driver.token)).expect(200)).body.items as Array<{ freightId: string }>;
    const row = board.find((r) => r.freightId === made.freightId);
    const { contents: _contents, marks: _marks, ...brief } = pallets;
    expect(row).toMatchObject({ packages: 3, loadingMetres: 1.1, packageLines: [brief, cage] });
    expect(JSON.stringify(board)).not.toMatch(/Red tiles|P-001/);
    // …nor on the public tracking page, where whoever waits for it reads what to count.
    const track = (await http().get(`/v1/sbg/track/${made.trackingKey}`).expect(200)).body;
    expect(track).toMatchObject({ packages: 3, packageLines: [brief, cage] });
    expect(JSON.stringify(track)).not.toMatch(/Red tiles|P-001/);
  });

  it('refuses lines that do not add up, by the field that is wrong', async () => {
    const refusedBy = async (over: Record<string, unknown>) => {
      const r = await post(load(over));
      expect(r.status).toBe(400);
      return r.body.params?.field as string | undefined;
    };
    expect(await refusedBy({ packages: 4 })).toBe('packages');
    expect(await refusedBy({ weightKg: 900 })).toBe('weightKg');
    expect(await refusedBy({ packaging: 'loose' })).toBe('packageLines');
    expect(await refusedBy({ packageLines: [{ ...cage, widthCm: undefined, heightCm: undefined }], weightKg: 160 })).toBe('packageLines');
    await post(load({ packageLines: [{ ...cage, kind: 'sofa' }], weightKg: 160 })).expect(400);
  });

  it('each label says which package it is on; the note a line for each kind; the packing list what is in them, and no price', async () => {
    const { freightId, code } = (await post(load()).expect(201)).body;
    const labels = (await paper(freightId, 'package-labels.html')).text.split('<svg class="label"').slice(1);
    expect(labels).toHaveLength(3);
    expect(labels[1]).toContain('Euro pallet, 240 kg of 640 kg');
    expect(labels[1]).toContain('Red tiles');
    expect(labels[2]).toContain('Roll cage, 160 kg of 640 kg');
    const note = (await paper(freightId, 'consignment-note')).body;
    expect(note.goods).toMatchObject({ packages: 3, grossKg: 640, lines: [{ count: 2, kind: 'Euro pallet', kg: 480 }, { count: 1, kind: 'Roll cage', kg: 160 }] });
    expect(note.documents).toContain('Packing list, 3 packages');
    const list = await paper(freightId, 'packing-list.html');
    expect(list.headers['content-type']).toMatch(/text\/html/);
    for (const words of [code, '1–2', 'Red tiles', 'P-001 to P-002', '640 kg', 'Noor Bakker']) expect(list.text).toContain(words);
    expect(list.text).not.toMatch(/KES|carriage paid/i);
    // The parties' own: nobody else's, and a load booked without lines has none.
    await http().get(`/v1/sbg/dispatch/freight/${freightId}/packing-list.html`).set(bearer(driver.token)).expect(404);
    await http().get(`/v1/sbg/dispatch/freight/${freightId}/packing-list.html`).expect(401);
    const plain = (await post(load({ packageLines: undefined, packages: 3 })).expect(201)).body;
    const none = await http().get(`/v1/sbg/dispatch/freight/${plain.freightId}/packing-list.html`).set(bearer(biz)).expect(404);
    expect(none.text).toMatch(/no packing list/);
  });

  it('how they are told apart is the sender’s to say, one way of three: on the note, and to the driver', async () => {
    const { freightId } = (await post(load({ packageLines: [cage], weightKg: 160 })).expect(201)).body;
    const say = (body: object) => http().post(`/v1/sbg/dispatch/freight/${freightId}/labels`).set(bearer(biz)).send(body);
    expect((await say({ on: true, how: 'name' }).expect(201)).body).toMatchObject({ labelled: false, marking: 'name' });
    expect((await paper(freightId, 'consignment-note')).body.goods.marks).toContain('“Noor Bakker” on each package');
    expect((await mine(freightId)).marking).toBe('name');
    expect(await claimed(freightId)).toMatchObject({ marking: 'name', packages: 1 });
    // One way at a time.
    expect((await say({ on: true }).expect(201)).body).toMatchObject({ labelled: true, marking: 'labels' });
    expect((await paper(freightId, 'consignment-note')).body.goods.marks).not.toContain('“Noor Bakker” on each package');
    expect((await say({ on: false }).expect(201)).body.marking).toBeUndefined();
    await say({ on: true, how: 'paint' }).expect(400);
    // Nobody named: no name to write.
    const nameless = (await post(load({ receiverName: undefined })).expect(201)).body;
    const r = await http().post(`/v1/sbg/dispatch/freight/${nameless.freightId}/labels`).set(bearer(biz)).send({ on: true, how: 'name' });
    expect(r.status).toBe(400);
    expect(r.body.detail).toMatch(/receiver/i);
  });

  it('the driver counts them at taking over: the same number is confirmed; another is on the note, and told to the sender at once', async () => {
    const inbox = async () => ((await http().get('/v1/sbg/notifications/inbox').set(bearer(biz)).expect(200)).body.items as Array<{ kind: string; link?: string; title: string; body: string }>).filter((n) => /count/i.test(n.title + n.body));
    const all = (await post(load()).expect(201)).body.freightId as string;
    expect((await pickUp(all, 0)).status).toBe(400);
    expect((await pickUp(all, 3)).status).toBe(201);
    const whole = (await paper(all, 'consignment-note')).body;
    expect(whole.reservations).toEqual([]);
    expect(whole.confirmations.carrier.how).toContain('3 packages counted');
    expect(await inbox()).toHaveLength(0);

    const short = (await post(load()).expect(201)).body as { freightId: string; code: string };
    expect((await pickUp(short.freightId, 2)).status).toBe(201);
    expect((await paper(short.freightId, 'consignment-note')).body.reservations.join()).toContain('Counted 2 packages; this note says 3.');
    await new Promise((r) => setTimeout(r, 50));
    const [told] = await inbox();
    expect(told).toMatchObject({ kind: 'freight_problem' });
    expect(told.title).toContain(short.code);
    expect(told.link).toContain(short.freightId);

    // A phone whose app does not ask it yet: taken over, and nothing said of a count.
    const older = (await post(load()).expect(201)).body.freightId as string;
    expect((await pickUp(older)).status).toBe(201);
    expect((await paper(older, 'consignment-note')).body.confirmations.carrier.how).not.toContain('counted');
  });
});
