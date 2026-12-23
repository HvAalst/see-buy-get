import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OtpService } from '../src/modules/pudo/otp.service';
import { EmailCodeService } from '../src/modules/pudo/email-code.service';
import { PersonService } from '../src/modules/pudo/person.service';
import { AGREED } from './agreed';

/**
 * A NUMBER THAT HAS ITS ACCOUNT, SIGNING UP FOR ANOTHER APP OR ON ANOTHER PHONE, WHILE NO TEXT CAN GO — over the wire, as the live
 * server answers (the owner, 2026-12-23: "I wanted to sign up for fleet myself, but with my phone number I can't sign up now").
 *
 * What is proved: a code that cannot be texted is refused with what works meanwhile; a code typed says whether the number opens with
 * a PIN; a code staff make at the console for a tester who has an account confirms ONE phone or browser, once, where the tester's own
 * PIN is still asked; and it puts no new PIN in place of the old one without the code to the account's own email.
 */
describe('a tester’s code for a number that has its account, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: Record<string, string> = {};
  const env = { ...process.env };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const PIN = '48261';

  /** One call as the live server answers it: no text and no stand-in, no review code. */
  const live = async <T>(calling: () => PromiseLike<T>): Promise<T> => {
    process.env.GLOS_ENV = 'production';
    delete process.env.GLOS_REVIEW_CODE_UNTIL;
    delete process.env.GLOS_STANDIN_CODES;
    try {
      return await calling();
    } finally {
      process.env = { ...env };
    }
  };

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

  /** One code a minute to a number, and to an address, is not what is proved here. */
  const aMinuteLater = () => {
    for (const codes of [app.get(OtpService), app.get(EmailCodeService)]) (codes as unknown as { rates: Map<string, unknown> }).rates.clear();
  };
  const ask = (phone: string) => http().post('/v1/sbg/auth/phone/request').send({ phone });
  const type = (phone: string, code: string) => http().post('/v1/sbg/auth/phone/verify').send({ phone, code });
  const login = (phone: string, pin: string, device?: string) => http().post('/v1/sbg/identity/login').send({ phone, pin, ...(device ? { device } : {}) });
  const mailCode = async (email: string) => (await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201)).body.code as string;
  /** Somebody with an account: a code to the phone, a PIN, a confirmed email. */
  const aPerson = async () => {
    const phone = `+2547${digits()}4`;
    aMinuteLater();
    const asked = await ask(phone).expect(201);
    await type(phone, asked.body.code).expect(201, { verified: true });
    const email = `tac${digits()}@example.com`;
    const made = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: await mailCode(email) }).expect(201);
    return { phone, email, device: made.body.device as string };
  };
  /** On Kenya's test list, and a sign-in code made for them at the console. */
  const codeFor = async (phone: string) => {
    const tester = (await http().post('/v1/sbg/presence/KE/testers').set(operator).send({ phone, name: 'Chanda', role: 'fleet' }).expect(201)).body as { phoneHash: string };
    return (await http().post(`/v1/sbg/presence/KE/testers/${tester.phoneHash}/code`).set(operator).expect(201)).body as { code: string; until: string; hasPin?: boolean };
  };

  it('a code that cannot be texted is refused with what works meanwhile, the same to a number with an account and one without', async () => {
    const person = await aPerson();
    const answers = [];
    for (const phone of [person.phone, `+2547${digits()}5`]) {
      aMinuteLater();
      const refused = await live(() => ask(phone));
      expect([refused.status, refused.body.code, refused.body.params?.reason]).toEqual([503, 'SMS_NOT_SENT', 'no_texts']);
      answers.push(refused.body.detail);
    }
    expect(answers[0]).toBe(answers[1]);
    expect(answers[0]).toMatch(/All SeeBuyGet apps/);
    expect(answers[0]).not.toMatch(/try again/i);
  });

  it('a code typed says the number opens with a PIN — only to whoever typed it, and not of a number with none', async () => {
    const person = await aPerson();
    aMinuteLater();
    const asked = await ask(person.phone).expect(201);
    expect(asked.body.hasPin).toBeUndefined();
    const wrong = await type(person.phone, asked.body.code === '111111' ? '222222' : '111111').expect(400);
    expect(JSON.stringify(wrong.body)).not.toContain('hasPin');
    await type(person.phone, asked.body.code).expect(201, { verified: true, hasPin: true });
  });

  it('confirms one phone, once: their own PIN is still asked there, and a wrong one is refused', async () => {
    const person = await aPerson();
    const made = await codeFor(person.phone);
    expect(made.hasPin).toBe(true);
    aMinuteLater();
    expect((await live(() => ask(person.phone))).body).toEqual({ sent: true });
    // The code alone signs nobody in: before it is typed the new phone has no key, and after it the PIN decides.
    expect((await live(() => http().post('/v1/sbg/identity/device').send({ phone: person.phone }))).body.code).toBe('PHONE_NOT_VERIFIED');
    await live(() => type(person.phone, made.code).expect(201, { verified: true, hasPin: true }));
    const { device } = (await live(() => http().post('/v1/sbg/identity/device').send({ phone: person.phone }).expect(201))).body as { device: string };
    expect(device).toMatch(/^dvc_/);
    expect((await live(() => login(person.phone, '59372', device))).body.code).toBe('AUTH_FAILED');
    expect((await live(() => login(person.phone, PIN, device))).status).toBe(201);
    // The phone they had still works.
    expect((await live(() => login(person.phone, PIN, person.device))).status).toBe(201);
    // Taken once: the confirmation is spent, and the code answers no other phone.
    expect((await live(() => http().post('/v1/sbg/identity/device').send({ phone: person.phone }))).body.code).toBe('PHONE_NOT_VERIFIED');
    aMinuteLater();
    expect((await live(() => ask(person.phone))).body.code).toBe('SMS_NOT_SENT');
  });

  it('puts no new PIN in the old one’s place without the code to the account’s own email — on the phone it always worked on too', async () => {
    const person = await aPerson();
    const made = await codeFor(person.phone);
    aMinuteLater();
    await live(() => ask(person.phone).expect(201));
    await live(() => type(person.phone, made.code).expect(201));
    const enroll = (more: Record<string, unknown>) => http().post('/v1/sbg/identity/enroll').send({ phone: person.phone, pin: '59372', device: person.device, ...more });
    const bare = await live(() => enroll({}));
    expect([bare.body.code, bare.body.params?.field, bare.body.params?.why]).toEqual(['FIELD_REQUIRED', 'email', 'pin-reset']);
    // Somebody else's inbox proves somebody else.
    const other = `other${digits()}@example.com`;
    const otherCode = await mailCode(other);
    expect((await live(() => enroll({ email: other, emailCode: otherCode }))).body.code).toBe('FORBIDDEN');
    expect((await live(() => login(person.phone, PIN, person.device))).status).toBe(201);
    // With the code to their own address, it is them.
    aMinuteLater();
    const own = await mailCode(person.email);
    const chosen = await live(() => enroll({ email: person.email, emailCode: own }));
    expect(chosen.status).toBe(201);
    expect((await live(() => login(person.phone, '59372', chosen.body.device))).status).toBe(201);
    expect((await live(() => login(person.phone, PIN, chosen.body.device))).body.code).toBe('AUTH_FAILED');
  });

  it('and where the account has no confirmed email, puts no new PIN in place at all: an address given now proves nobody', async () => {
    // Made before an email was asked for: a number and a PIN, and nothing else to know them by.
    const phone = `+2547${digits()}7`;
    const { device } = app.get(PersonService).enroll(phone, true, PIN);
    const made = await codeFor(phone);
    aMinuteLater();
    await live(() => ask(phone).expect(201));
    await live(() => type(phone, made.code).expect(201, { verified: true, hasPin: true }));
    const email = `tac${digits()}@example.com`;
    const emailCode = await mailCode(email);
    const chosen = await live(() => http().post('/v1/sbg/identity/enroll').send({ phone, pin: '59372', email, emailCode }));
    expect(chosen.body.code).toBe('PHONE_NOT_VERIFIED');
    expect((await live(() => login(phone, PIN, device))).status).toBe(201);
  });

  it('opens no other door: a code staff made does not pass for one that was texted', async () => {
    const person = await aPerson();
    const made = await codeFor(person.phone);
    aMinuteLater();
    await live(() => ask(person.phone).expect(201));
    await live(() => type(person.phone, made.code).expect(201));
    const otp = app.get(OtpService);
    expect([otp.testerConfirms(person.phone), otp.isVerified(person.phone)]).toEqual([true, false]);
  });

  it('a code made before the account was there is done with once it is', async () => {
    const phone = `+2547${digits()}6`;
    const made = await codeFor(phone);
    expect(made.hasPin).toBeUndefined();
    aMinuteLater();
    await live(() => ask(phone).expect(201, { sent: true }));
    await live(() => type(phone, made.code).expect(201, { verified: true }));
    const email = `tac${digits()}@example.com`;
    const emailCode = await mailCode(email);
    await live(() => http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode }).expect(201));
    aMinuteLater();
    expect((await live(() => ask(phone))).body.code).toBe('SMS_NOT_SENT');
  });
});
