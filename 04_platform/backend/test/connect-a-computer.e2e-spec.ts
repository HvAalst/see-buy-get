import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OutboxMailSender } from '../src/foundation/mail/outbox-mail.sender';
import { AGREED } from './agreed';

/**
 * A COMPUTER CONNECTED FROM THE PHONE, over the wire (the owner, 2026-12-26: "a qr link to connect a computer with the mobile … like
 * WhatsApp connect a device"). The computer shows a code beside an app's sign-in; the phone, signed in, scans it and says yes with the
 * PIN or the password; the computer is signed in, with a session of its own that is ended on its own.
 */
describe('a computer connected from the phone, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const tag = Math.random().toString(36).slice(2, 8);
  let seq = 0;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
  });

  const newPhone = () => `+2547${String(Math.floor(Math.random() * 9_000_000) + 1_000_000)}${(seq += 1)}`.slice(0, 13);
  const verified = async (phone: string) => {
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
  };
  async function aPerson(): Promise<{ phone: string; email: string; auth: Record<string, string>; device: string }> {
    const phone = newPhone();
    await verified(phone);
    const email = `pc-${tag}-${seq}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const enrolled = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body;
    return { phone, email, auth: bearer(enrolled.token.access_token), device: enrolled.device };
  }
  const computers = (what: string, body: Record<string, unknown>, auth: Record<string, string> = {}) => http().post(`/v1/sbg/computers/${what}`).set({ 'user-agent': WINDOWS, ...auth }).send(body);

  it('signs a person’s computer in to the business their phone has open, and out again on its own', async () => {
    const owner = await aPerson();
    const made = (await http().post('/v1/sbg/business').set(owner.auth).send({ name: `Mlima ${tag}`, country: 'KE', registrationNo: `PC-${tag}`, activities: ['shipper'], yourName: 'Mlima Owner' }).expect(201)).body;
    const onPhone = bearer(made.token.access_token);
    const { entityId } = made.business;

    const shown = (await computers('ask', { app: 'business' }).expect(201)).body;
    expect(shown).toEqual({ code: expect.stringMatching(/^[A-HJKMNP-Z2-9]{8}$/), secret: expect.any(String), seconds: 300 });
    expect((await computers('collect', { secret: shown.secret }).expect(200)).body).toEqual({ state: 'waiting' });
    // An app nobody signs in to with a phone, and nobody signed in on the phone: neither gets anywhere.
    await computers('ask', { app: 'tower' }).expect(400);
    await computers('look', { code: shown.code }).expect(401);
    await computers('connect', { code: shown.code, devices: [owner.device], secret: '48261' }).expect(401);

    // What the phone is shown before it says yes.
    expect((await computers('look', { code: shown.code, devices: ['dvc_x', owner.device] }, onPhone).expect(200)).body).toEqual({ app: 'business', name: 'Chrome, Windows', fits: true, which: 1 });
    expect((await computers('connect', { code: shown.code, devices: [owner.device], secret: '11223' }, onPhone).expect(403)).body.code).toBe('PIN_WRONG');
    expect((await computers('connect', { code: shown.code, devices: ['dvc_x'], secret: '48261' }, onPhone).expect(403)).body.code).toBe('DEVICE_NOT_KNOWN');
    expect((await computers('collect', { secret: shown.secret }).expect(200)).body.state).toBe('waiting');
    await computers('connect', { code: shown.code, devices: [owner.device], secret: '48261' }, onPhone).expect(200);

    const got = (await computers('collect', { secret: shown.secret }).expect(200)).body;
    expect(got).toMatchObject({ state: 'connected', openAt: entityId, signIn: { token: { access_token: expect.any(String) } } });
    // For this one time: no key is handed over.
    expect(got.device).toBeUndefined();
    expect((await computers('collect', { secret: shown.secret }).expect(200)).body).toEqual({ state: 'gone' });
    const onComputer = bearer(got.signIn.token.access_token);
    const inBusiness = bearer((await http().post(`/v1/sbg/business/${entityId}/session`).set(onComputer).expect(201)).body.token.access_token);
    await http().get('/v1/sbg/business/me/members').set(inBusiness).expect(200);

    // In the list on the phone, by what it is; its holder read an email about it.
    const list = (await http().post('/v1/sbg/account/pin-devices').set(owner.auth).send({ devices: [owner.device] }).expect(201)).body.devices as Array<{ here: boolean; computer?: { id: string; name: string; kept: boolean } }>;
    const computer = list.find((d) => d.computer)!.computer!;
    expect(computer).toMatchObject({ name: 'Chrome, Windows', kept: false });
    expect(app.get(OutboxMailSender).recent(owner.email).some((m) => /Chrome, Windows/.test(m.html))).toBe(true);

    // Somebody else ends nothing; whoever it is does, at once: the computer, and the business it had open — and not the phone.
    const other = await aPerson();
    expect((await computers('disconnect', { id: computer.id }, other.auth).expect(200)).body).toEqual({ disconnected: false });
    await http().get('/v1/sbg/business/me/members').set(inBusiness).expect(200);
    expect((await computers('disconnect', { id: computer.id }, onPhone).expect(200)).body).toEqual({ disconnected: true });
    await http().get('/v1/sbg/business/me/members').set(inBusiness).expect(401);
    await http().get('/v1/sbg/account/me').set(onComputer).expect(401);
    await http().get('/v1/sbg/business/me/members').set(onPhone).expect(200);
    await http().get('/v1/sbg/account/me').set(owner.auth).expect(200);
  });

  it('remembers a computer of one’s own: the PIN opens it, until it is disconnected — that sign-in too', async () => {
    const owner = await aPerson();
    const shown = (await computers('ask', { app: 'genesis' }).expect(201)).body;
    await computers('connect', { code: shown.code, devices: [owner.device], secret: '48261', keep: true, who: '712345678' }, owner.auth).expect(200);
    const got = (await computers('collect', { secret: shown.secret }).expect(200)).body;
    expect(got).toMatchObject({ state: 'connected', who: '712345678', device: expect.stringMatching(/^dvc_/) });
    const again = (await http().post('/v1/sbg/identity/login').send({ phone: owner.phone, pin: '48261', device: got.device }).expect(201)).body;
    const nextDay = bearer(again.token.access_token);
    await http().get('/v1/sbg/account/me').set(nextDay).expect(200);
    const list = (await http().post('/v1/sbg/account/pin-devices').set(owner.auth).send({ devices: [owner.device] }).expect(201)).body.devices as Array<{ computer?: { id: string } }>;
    await computers('disconnect', { id: list.find((d) => d.computer)!.computer!.id }, owner.auth).expect(200);
    await http().get('/v1/sbg/account/me').set(nextDay).expect(401);
    expect((await http().post('/v1/sbg/identity/login').send({ phone: owner.phone, pin: '48261', device: got.device }).expect(403)).body.code).toBe('DEVICE_NOT_KNOWN');
  });

  it('signs a shop’s computer in from the shop’s own phone, with its password; a person’s sign-in cannot', async () => {
    const HOURS = { open: '08:00', close: '18:00' };
    const phone = newPhone();
    await verified(phone);
    const email = `pc-shop-${tag}@shop.example`;
    const password = 'duka-la-kona-2026';
    const profile = { agent: { shopName: `Kona ${tag}`, zone: `Z${tag}`, location: { lat: -1.2, lng: 36.8 }, landmark: 'x', shelf: { rows: 3, cols: 3 }, openingHours: { mon: HOURS, tue: HOURS, wed: HOURS, thu: HOURS, fri: HOURS, sat: HOURS, sun: null }, fullName: 'Kona Shop', nationalId: `ID-${tag}`, mobile: phone, deviceImei: `IMEI-${tag}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true } } };
    const shop = (await http().post('/v1/sbg/auth/signup').send({ ...AGREED, role: 'pudo', email, password, phone, profile }).expect(201)).body;
    const onPhone = bearer((await http().post('/v1/sbg/auth/login').send({ email, password, device: shop.device, role: 'pudo' }).expect(201)).body.token.access_token);
    const shown = (await computers('ask', { app: 'agent' }).expect(201)).body;
    const person = await aPerson();
    expect((await computers('look', { code: shown.code, devices: [person.device] }, person.auth).expect(200)).body.fits).toBe(false);
    expect((await computers('connect', { code: shown.code, devices: [person.device], secret: '48261' }, person.auth).expect(400)).body.detail).toMatch(/another app/);
    expect((await computers('connect', { code: shown.code, devices: [shop.device], secret: 'not it' }, onPhone).expect(403)).body.code).toBe('PASSWORD_WRONG');
    await computers('connect', { code: shown.code, devices: [shop.device], secret: password, keep: true }, onPhone).expect(200);
    const got = (await computers('collect', { secret: shown.secret }).expect(200)).body;
    expect(got).toMatchObject({ state: 'connected', device: expect.stringMatching(/^dvc_/), signIn: { did: shop.did, email, role: 'pudo' } });
    const onComputer = bearer(got.signIn.token.access_token);
    await http().get(`/v1/sbg/agents/${shop.did}`).set(onComputer).expect(200);
    const list = (await http().post('/v1/sbg/account/shop-devices').set(onPhone).send({ device: shop.device }).expect(201)).body.devices as Array<{ computer?: { id: string } }>;
    expect((await computers('disconnect', { id: list.find((d) => d.computer)!.computer!.id }, onPhone).expect(200)).body).toEqual({ disconnected: true });
    await http().get(`/v1/sbg/agents/${shop.did}`).set(onComputer).expect(401);
    await http().get(`/v1/sbg/agents/${shop.did}`).set(onPhone).expect(200);
  });

  it('is nobody’s to do for somebody: staff connect and disconnect no computer', async () => {
    const staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token);
    const shown = (await computers('ask', { app: 'business' }).expect(201)).body;
    for (const [what, body] of [['look', { code: shown.code }], ['connect', { code: shown.code, secret: '48261' }], ['disconnect', { id: 'cmp_x' }]] as const) expect([what, (await computers(what, body, staff)).status]).toEqual([what, 403]);
  });
});
