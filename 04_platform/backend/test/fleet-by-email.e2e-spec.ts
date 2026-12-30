import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AGREED } from './agreed';
import { EmailCodeService } from '../src/modules/pudo/email-code.service';
import { OtpService } from '../src/modules/pudo/otp.service';

/**
 * A FLEET SIGNS UP, AND SIGNS IN, WITH AN EMAIL ADDRESS AND A PASSWORD — over the wire (the owner, 2026-12-23: "Yes, we give both Sign up
 * and Sign In options"). The phone number and its PIN stay the first way; this is the second, for an office with a shared computer and an
 * inbox. The inbox is proved by a code before an account is made, every new phone or browser by another, and an office's number that no code
 * went to opens nothing for whoever holds it.
 */
describe('a fleet signs up and in with an email address and a password, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: Record<string, string> = {};
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tag = Math.random().toString(36).slice(2, 8);
  const PASSWORD = 'maple lantern 47';
  const agreement = { ...AGREED.agreement, country: 'KE' };
  let seq = 0;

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

  /** A minute passes between two codes to one address or number, as the server asks: its count of askings, forgotten, instead of waiting it out. */
  const aMinuteLater = () => {
    for (const service of [EmailCodeService, OtpService]) (app.get(service as never) as unknown as { rates: Map<string, unknown> }).rates.clear();
  };
  const id = (path: string, body: Record<string, unknown>) => http().post(`/v1/sbg/identity/${path}`).send(body);
  const newAddress = () => `office-${tag}-${(seq += 1)}@example.com`;
  /** A code to an address nobody has to have an account at. */
  const codeTo = async (email: string) => {
    aMinuteLater();
    return (await id('email/request', { email }).expect(201)).body.code as string;
  };
  /** A code to an account's own address. */
  const accountCode = async (email: string, why: 'device' | 'password') => {
    aMinuteLater();
    return (await id('account-code', { email, why }).expect(201)).body as { sent: boolean; code?: string };
  };

  /** Signed up with an email address: the inbox confirmed, a password chosen, the terms agreed to. */
  async function byEmail(): Promise<{ email: string; auth: Record<string, string>; device: string; did: string }> {
    const email = newAddress();
    const code = await codeTo(email);
    await id('email/verify', { email, code }).expect(201);
    const made = (await id('email/enroll', { email, emailCode: code, password: PASSWORD, agreement }).expect(201)).body;
    return { email, auth: bearer(made.token.access_token), device: made.device, did: made.personDid };
  }
  /** Signed up as before: a number, its code, a PIN and a recovery email. */
  async function byPhone(): Promise<{ phone: string; email: string; auth: Record<string, string>; device: string }> {
    const phone = `+2547${digits()}${(seq += 1)}`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = newAddress();
    const enrolled = (await id('enroll', { ...AGREED, phone, pin: '48261', email, emailCode: await codeTo(email) }).expect(201)).body;
    return { phone, email, auth: bearer(enrolled.token.access_token), device: enrolled.device };
  }
  const me = async (auth: Record<string, string>) => (await http().get('/v1/sbg/account/me').set(auth)).body as Record<string, unknown>;
  const photo = async (auth: Record<string, string>, kind: string) =>
    (await http().post('/v1/sbg/media').set(auth).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${tag}:${digits()}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
  const fleetBody = async (auth: Record<string, string>, phone: string) => {
    const u = digits();
    return {
      phone,
      companyName: `Baobab ${u} Haulage`,
      jurisdiction: 'KE',
      contactEmail: `baobab-${tag}-${u}@example.com`,
      ownerFullName: 'Wanjiru Baobab',
      ownerNationalId: `ID-${u}`,
      depotAddress: 'Enterprise Road, Nairobi',
      location: { lat: -1.3, lng: 36.85 },
      requirements: { businessRegistrationNo: `BR-${u}`, transportOperatorLicence: `TOL-${u}`, taxId: `P0${u}` },
      papers: { businessRegCertRef: await photo(auth, 'kyc_registration'), operatorLicenceRef: await photo(auth, 'kyc_licence'), ownerIdRef: await photo(auth, 'kyc_id'), proofOfAddressRef: await photo(auth, 'kyc_address') },
    };
  };
  const templates = async (to: string) => ((await http().get('/v1/mail/outbox').query({ to }).expect(200)).body.items as Array<{ template: string }>).map((m) => m.template);

  it('the inbox first, the terms agreed to, a password that is not easy to guess — and then an account with no number and no PIN', async () => {
    const email = newAddress();
    const code = await codeTo(email);
    // Nothing is made on an address nobody has shown they read, however good the rest is.
    expect((await id('email/enroll', { email, emailCode: '000001', password: PASSWORD, agreement })).body.code).toBe('OTP_INVALID');
    expect((await id('email/verify', { email, code: '000001' })).body.code).toBe('OTP_INVALID');
    expect((await id('email/verify', { email, code }).expect(201)).body).toEqual({ verified: true });
    // …nor by somebody who was not there when the code was typed: the code comes again with the password.
    expect((await id('email/enroll', { email, emailCode: '000001', password: PASSWORD, agreement })).body.code).toBe('OTP_INVALID');
    expect((await id('email/enroll', { email, emailCode: code, password: 'password1', agreement })).body.code).toBe('PASSWORD_GUESSABLE');
    expect((await id('email/enroll', { email, emailCode: code, password: PASSWORD })).status).toBeGreaterThanOrEqual(400);
    const made = (await id('email/enroll', { email, emailCode: code, password: PASSWORD, agreement }).expect(201)).body;
    expect(made).toMatchObject({ isNew: true, hasPin: false, hasPassword: true, noPhone: true, device: expect.any(String), token: { access_token: expect.any(String) } });
    // No hash, no salt and no key of where it is kept leaves the server.
    expect(JSON.stringify(made)).not.toMatch(/passwordHash|passwordSalt|phoneHash|email:did/);
    // The code is good once.
    expect((await id('email/enroll', { email, emailCode: code, password: PASSWORD, agreement })).body.code).toBe('OTP_INVALID');
    // On the browser it was made on, the address and the password open it; a wrong password does not.
    expect((await id('email/login', { email: ` ${email.toUpperCase()} `, password: PASSWORD, device: made.device }).expect(201)).body.personDid).toBe(made.personDid);
    expect((await id('email/login', { email, password: 'maple lantern 48', device: made.device })).body.code).toBe('AUTH_FAILED');
  });

  it('a phone or browser it was never used on is confirmed by a code to the inbox, and nobody is told who has an account', async () => {
    const { email } = await byEmail();
    // The right password, a wrong one, and an address nobody has: one answer, for the password is not looked at.
    const nobody = newAddress();
    const answers = await Promise.all([id('email/login', { email, password: PASSWORD }), id('email/login', { email, password: 'wrong wrong wrong' }), id('email/login', { email: nobody, password: PASSWORD })]);
    expect(answers.map((r) => [r.status, r.body.code, r.body.detail])).toEqual([0, 1, 2].map(() => [answers[0].status, 'DEVICE_NOT_KNOWN', answers[0].body.detail]));
    expect((await accountCode(nobody, 'device')).sent).toBe(true);
    // Asked again at once, each is told to wait: an address with no account no less than one with.
    const waits = async (e: string) => (await id('account-code', { email: e, why: 'device' })).body.code as string;
    expect(await waits(nobody)).toBe('RATE_LIMITED');
    const { code } = await accountCode(email, 'device');
    expect(await waits(email)).toBe('RATE_LIMITED');
    // The inbox alone opens nothing, and a wrong password does not use the code up.
    expect((await id('email/device', { email, emailCode: '000001', password: PASSWORD })).body.code).toBe('OTP_INVALID');
    expect((await id('email/device', { email, emailCode: code, password: 'wrong wrong wrong' })).body.code).toBe('AUTH_FAILED');
    const { device } = (await id('email/device', { email, emailCode: code, password: PASSWORD }).expect(201)).body;
    await id('email/login', { email, password: PASSWORD, device }).expect(201);
    expect((await id('email/device', { email, emailCode: code, password: PASSWORD })).body.code).toBe('OTP_INVALID');
  });

  it('five wrong passwords lock the address for a while, and its holder is told by email', async () => {
    const { email, device } = await byEmail();
    const codes: string[] = [];
    for (let i = 0; i < 6; i += 1) codes.push((await id('email/login', { email, password: `not this ${i}`, device })).body.code as string);
    expect(codes[0]).toBe('AUTH_FAILED');
    expect(codes[5]).toBe('PASSWORD_LOCKED');
    // The right one too, for as long as it lasts.
    expect((await id('email/login', { email, password: PASSWORD, device })).body.code).toBe('PASSWORD_LOCKED');
    expect(await templates(email)).toContain('password-locked');
    // The inbox opens it: a new password, on this browser.
    const { code } = await accountCode(email, 'password');
    await id('email/reset', { email, emailCode: code, password: 'river stone 83', device }).expect(201);
    await id('email/login', { email, password: 'river stone 83', device }).expect(201);
  });

  it('forgotten: a new password by a code to the inbox, everybody signed out and every other phone and browser forgotten', async () => {
    const { email, auth, device } = await byEmail();
    const { code } = await accountCode(email, 'password');
    expect((await id('email/reset', { email, emailCode: '000001', password: 'river stone 83' })).body.code).toBe('OTP_INVALID');
    expect((await id('email/reset', { email, emailCode: code, password: 'password1' })).body.code).toBe('PASSWORD_GUESSABLE');
    const done = (await id('email/reset', { email, emailCode: code, password: 'river stone 83' }).expect(201)).body;
    expect(done).toEqual({ reset: true, device: expect.any(String) });
    await http().get('/v1/sbg/account/me').set(auth).expect(401);
    expect((await id('email/login', { email, password: 'river stone 83', device })).body.code).toBe('DEVICE_NOT_KNOWN');
    expect((await id('email/login', { email, password: PASSWORD, device: done.device })).body.code).toBe('AUTH_FAILED');
    await id('email/login', { email, password: 'river stone 83', device: done.device }).expect(201);
  });

  it('signs a fleet up with the office’s number: kept as told, said to staff, and it opens nothing for whoever holds that number', async () => {
    const owner = await byEmail();
    // The number the office gives is on somebody else's account.
    const stranger = await byPhone();
    const body = await fleetBody(owner.auth, stranger.phone);
    const signUp = (b: Record<string, unknown>) => http().post('/v1/sbg/fleet/signups').set(owner.auth).send(b);
    expect((await signUp({ ...body, phone: '12' })).body.code).toBe('PHONE_INVALID');
    const signed = (await signUp(body).expect(201)).body;
    expect(signed).toMatchObject({ status: 'KYC_PENDING', companyName: body.companyName });
    const row = ((await http().get('/v1/sbg/fleet/managers/setting-up').set(operator).expect(200)).body.items as Array<Record<string, unknown>>).find((r) => r.did === signed.did)!;
    expect(row).toMatchObject({ contactPhone: stranger.phone, contactPhoneAsTold: true });

    // The Fleet app by email: its fleet named, not open yet.
    const who = { email: owner.email, password: PASSWORD, device: owner.device };
    const mine = async (b: Record<string, unknown>) => (await http().post('/v1/sbg/fleet/managers/mine').send(b)).body as { fleets?: Array<{ did: string }>; code?: string };
    expect((await mine(who)).fleets).toEqual([{ did: signed.did, companyName: body.companyName, status: 'KYC_PENDING', country: 'KE', currency: 'KES' }]);
    expect((await http().post('/v1/sbg/fleet/managers/session').send({ ...who, did: signed.did })).body.code).toBe('AUTH_NOT_ACTIVE');

    await http().post(`/v1/sbg/fleet/managers/${signed.did}/kyc-decision`).set(operator).send({ approve: true }).expect(201);
    const active = (await http().post(`/v1/sbg/fleet/managers/${signed.did}/bond`).set(operator).expect(201)).body;
    expect(active.status).toBe('ACTIVE');
    // The old way in names the fleet by its code, and makes nobody its manager by the number.
    expect((await http().post('/v1/sbg/fleet/managers/login').send({ code: active.loginCode }).expect(201)).body.did).toBe(signed.did);
    // Active, and still nobody's for holding the office's number.
    const theirs = { phone: stranger.phone, pin: '48261', device: stranger.device };
    expect((await mine(theirs)).fleets).toEqual([]);
    await http().post('/v1/sbg/fleet/managers/session').send({ ...theirs, did: signed.did }).expect(401);

    // Its own person opens it, with the address and the password and with nothing less.
    const session = (await http().post('/v1/sbg/fleet/managers/session').send({ ...who, did: signed.did }).expect(201)).body;
    expect(session).toMatchObject({ did: signed.did, status: 'ACTIVE', token: { access_token: expect.any(String) } });
    expect((await mine({ ...who, password: 'wrong wrong wrong' })).code).toBe('AUTH_FAILED');
    expect((await mine({ email: owner.email, password: PASSWORD })).code).toBe('DEVICE_NOT_KNOWN');
    expect((await mine({ email: owner.email, device: owner.device })).fleets).toBeUndefined();
    // Another fleet's is not opened with it.
    const other = await byEmail();
    await http().post('/v1/sbg/fleet/managers/session').send({ did: signed.did, email: other.email, password: PASSWORD, device: other.device }).expect(401);
  });

  it('somebody who signs in with a number is told so by the inbox, chooses a password under Settings, and has both ways in', async () => {
    const p = await byPhone();
    const code = await codeTo(p.email);
    expect((await id('email/verify', { email: p.email, code }).expect(201)).body).toEqual({ verified: true, account: 'phone' });
    // Not given a password on the strength of the inbox: that account has a number and a PIN.
    expect((await id('email/enroll', { email: p.email, emailCode: code, password: PASSWORD, agreement })).body.code).toBe('AUTH_FAILED');
    expect((await id('email/reset', { email: p.email, emailCode: code, password: PASSWORD })).body.code).toBe('INVALID_STATE');

    const choose = (auth: Record<string, string>, b: Record<string, unknown>) => http().post('/v1/sbg/account/password').set(auth).send(b);
    expect((await choose(p.auth, { secret: '11111', newPassword: PASSWORD })).status).toBeGreaterThanOrEqual(400);
    expect((await me(p.auth)).hasPassword).toBeUndefined();
    // The first one opens a second door and signs nobody out.
    expect((await choose(p.auth, { secret: '48261', newPassword: PASSWORD }).expect(201)).body).toMatchObject({ hasPassword: true, hasPin: true, signedOutEverywhere: false });
    expect((await me(p.auth)).hasPassword).toBe(true);
    // The browser the number works on is one the password works on.
    await id('email/login', { email: p.email, password: PASSWORD, device: p.device }).expect(201);
    await id('login', { phone: p.phone, pin: '48261', device: p.device }).expect(201);
    // On a browser it never used, a forgotten password is not chosen from the inbox alone: there is another way in.
    const { code: forgot } = await accountCode(p.email, 'password');
    expect((await id('email/reset', { email: p.email, emailCode: forgot, password: 'river stone 83' })).body.code).toBe('INVALID_STATE');
    // Changed, everybody is signed out.
    expect((await choose(p.auth, { secret: '48261', newPassword: 'river stone 83' }).expect(201)).body.signedOutEverywhere).toBe(true);
    await http().get('/v1/sbg/account/me').set(p.auth).expect(401);
  });

  it('adds a phone number later, with the password where a PIN was asked, and goes on signing in as before', async () => {
    const owner = await byEmail();
    const taken = await byPhone();
    const change = (b: Record<string, unknown>) => http().post('/v1/sbg/account/phone/change').set(owner.auth).send(b);
    const confirmed = async (phone: string) => {
      aMinuteLater();
      const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
      await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    };
    const phone = `+2547${digits()}${(seq += 1)}`.slice(0, 13);
    expect((await change({ pin: PASSWORD, newPhone: phone })).body.code).toBe('PHONE_NOT_VERIFIED');
    await confirmed(phone);
    // Wrong, it is refused as a wrong password by somebody signed in: not a 401, which an app reads as signed out.
    expect((await change({ pin: 'wrong wrong wrong', newPhone: phone })).body).toMatchObject({ code: 'PASSWORD_WRONG' });
    expect((await change({ pin: PASSWORD, newPhone: phone }).expect(201)).body).toEqual({ changed: true, signedOutEverywhere: false, device: expect.any(String) });
    expect((await me(owner.auth)).noPhone).toBeUndefined();
    await id('email/login', { email: owner.email, password: PASSWORD, device: owner.device }).expect(201);
    // Somebody else's number is not added.
    const another = await byEmail();
    await confirmed(taken.phone);
    expect((await http().post('/v1/sbg/account/phone/change').set(another.auth).send({ pin: PASSWORD, newPhone: taken.phone })).body.code).toBe('DUPLICATE');
    expect((await me(another.auth)).noPhone).toBe(true);
    // A first PIN on the number, from a browser that never signed in here, asks the inbox too: that account has a door already.
    await confirmed(phone);
    expect((await id('enroll', { ...AGREED, phone, pin: '73914' })).status).toBeGreaterThanOrEqual(400);
    expect((await me(owner.auth)).hasPin).toBe(false);
  });
});
