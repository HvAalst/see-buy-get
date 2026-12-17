import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * 2026-12-15 — A SHOP'S HOURS AND THE DAYS IT PLANS TO BE CLOSED, over the wire (the owner, E6: "8 working hours for 5 days is also
 * common but it should not drop below it. Better practice would also be to plan vacation period in advance. never close
 * automatically."). An approved shop cannot save hours below the least, and is told what is needed; it plans a closure from its own
 * sign-in — sooner than 14 days marked short notice — which senders see as days only, and vetting staff read with its reason.
 */
describe('a shop’s hours and its planned closures, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  // 2026-12-17 — days on the shop's own clock (Nairobi), as closures are now read: late in a European evening it is tomorrow there.
  const ymd = (days: number) => new Date(Date.now() + days * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'Africa/Nairobi' });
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

  /** An approved shop, open six days of ten hours, and its owner's sign-in. */
  async function aShop(): Promise<{ did: string; name: string; owner: Record<string, string> }> {
    const u = digits();
    const name = `Duka Likizo ${u}`;
    const day = { open: '08:00', close: '18:00' };
    const reg = await staffOnboardsShop(() => http(), operator, { shopName: name, zone: `ZL${u}`, location: { lat: -1.2, lng: 36.8 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 }, openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: null }, fullName: `${name} owner`, nationalId: `ID-${u}`, mobile: `+2547${u}2`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true } });
    const did = reg.body.did as string;
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(owner).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(owner).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    return { did, name, owner };
  }

  it('approved, hours below 5 days of 8 are refused with what is needed; a closure is planned, seen as days by senders and with why by staff, shortened and called off', async () => {
    const { did, name, owner } = await aShop();
    const day = { open: '08:00', close: '18:00' };

    // Three long days and a short one: refused before anything is written, in words the shopkeeper can act on.
    const low = await http().post(`/v1/sbg/agents/${did}/hours`).set(owner).send({ openingHours: { mon: day, tue: day, wed: day, thu: { open: '08:00', close: '12:00' } } }).expect(400);
    expect(low.body.detail).toBe('Your shop must stay open at least 5 days a week, at least 8 hours on each of them. These hours have 3 such days: open 2 more days for 8 hours or more. To close for a holiday, plan a closure in Shop settings instead.');
    const kept = (await http().get(`/v1/sbg/agents/${did}`).set(owner).expect(200)).body;
    expect(kept.openingHours.sat).toEqual(day);
    // 2026-12-17 — its record carries its own clock: the Shop app reads its closure days on it, as the server does.
    expect(kept.clock).toBe('Africa/Nairobi');

    // A day that is not one, refused at the door.
    await http().post(`/v1/sbg/agents/${did}/closures`).set(owner).send({ from: 'next week', to: ymd(3) }).expect(400);

    // Tomorrow for three days: fewer than 14 days ahead, taken all the same, marked short notice.
    const planned = (await http().post(`/v1/sbg/agents/${did}/closures`).set(owner).send({ from: ymd(1), to: ymd(3), reason: 'A burial in the family' }).expect(201)).body;
    const closure = planned.closures.find((c: { from: string }) => c.from === ymd(1));
    expect(closure).toMatchObject({ to: ymd(3), reason: 'A burial in the family', shortNotice: true });

    // Senders see its days and that it takes nothing new now — never why.
    const points = (await http().get('/v1/sbg/network/points').expect(200)).body as Array<{ did: string; closures?: unknown; takesNew?: boolean }>;
    const card = points.find((p) => p.did === did);
    expect(card).toMatchObject({ closures: [{ from: ymd(1), to: ymd(3) }], takesNew: false });
    expect(JSON.stringify(card)).not.toContain('burial');

    // Vetting staff read it on their list, with why and the short-notice mark.
    const watch = (await http().get('/v1/sbg/shop-hours-watch').set(operator).expect(200)).body.items as Array<{ did: string; closures: unknown[] }>;
    expect(watch.find((r) => r.did === did)).toMatchObject({ shopName: name, closures: [{ from: ymd(1), to: ymd(3), reason: 'A burial in the family', shortNotice: true }] });

    // Overlapping, refused; made shorter, never longer; called off.
    const twice = await http().post(`/v1/sbg/agents/${did}/closures`).set(owner).send({ from: ymd(2), to: ymd(5) }).expect(400);
    expect(twice.body.detail).toMatch(/cannot overlap it or follow straight on from it/);
    await http().post(`/v1/sbg/agents/${did}/closures/${closure.closureId}/shorten`).set(owner).send({ to: ymd(4) }).expect(400);
    const shorter = (await http().post(`/v1/sbg/agents/${did}/closures/${closure.closureId}/shorten`).set(owner).send({ to: ymd(2) }).expect(201)).body;
    expect(shorter.closures.find((c: { closureId: string }) => c.closureId === closure.closureId).to).toBe(ymd(2));
    const off = (await http().post(`/v1/sbg/agents/${did}/closures/${closure.closureId}/call-off`).set(owner).expect(201)).body;
    expect(off.closures.find((c: { closureId: string }) => c.closureId === closure.closureId).cancelledAt).toBeDefined();
    const again = (await http().get('/v1/sbg/network/points').expect(200)).body as Array<{ did: string; closures?: unknown; takesNew?: boolean }>;
    expect(again.find((p) => p.did === did)).toMatchObject({ takesNew: true });
    expect(again.find((p) => p.did === did)?.closures).toBeUndefined();
  });
});
