import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { totpCode, totpStep } from '../src/foundation/auth/totp';

/**
 * 2026-12-25 — A MEMBER OF STAFF FORGOT THEIR PASSWORD, over the wire (the owner: "Staff also get a forgot link").
 *
 * The door answers everybody the same and never with the link; the link changes the password and nothing else, so the
 * authenticator is still asked. In a file of its own: the staff sign-in takes twenty tries a quarter of an hour from one
 * address, and staff-entrance.e2e-spec.ts uses them.
 */
describe('a member of staff who forgot their password', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let setupKey = '';
  const tag = Math.random().toString(36).slice(2, 8);
  const make = async (name: string) =>
    (await http().post('/v1/sbg/operators').set('authorization', `Bearer ${setupKey}`).send({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}` }).expect(201)).body as {
      operatorId: string;
      email: string;
      temporaryPassword: string;
    };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    setupKey = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('“Forgot your password?”: one answer whatever is typed, the link only in the email, and the authenticator is still asked', async () => {
    const mailsTo = async (to: string, template: string) =>
      ((await http().get('/v1/mail/outbox').query({ to }).expect(200)).body.items as Array<{ template: string; text: string }>).filter((m) => m.template === template);
    const forgot = async (email: string) => expect((await http().post('/v1/sbg/operators/forgot').send({ email }).expect(201)).body).toEqual({ ok: true });
    const login = (body: object) => http().post('/v1/sbg/operators/login').send(body);
    const mina = await make('mina');
    const session = (await login({ email: mina.email, password: mina.temporaryPassword }).expect(201)).body.token.access_token as string;
    const setup = await http().post('/v1/sbg/operators/me/two-step').set('authorization', `Bearer ${session}`).expect(201);
    await http().post('/v1/sbg/operators/me/two-step/confirm').set('authorization', `Bearer ${session}`).send({ code: totpCode(setup.body.secret, totpStep()) }).expect(201);

    await forgot(`nobody-${tag}@sbg.test`);
    await forgot(mina.email);
    // Asked again at once: nothing new is sent.
    await forgot(mina.email);
    expect(await mailsTo(`nobody-${tag}@sbg.test`, 'staff-password-link')).toHaveLength(0);
    const letters = await mailsTo(mina.email, 'staff-password-link');
    expect(letters).toHaveLength(1);
    const token = /#welcome=([\w-]{16,200})/.exec(letters[0].text)![1];
    expect((await http().post('/v1/sbg/operators/welcome/check').send({ token }).expect(201)).body).toEqual({ email: mina.email, name: `mina ${tag}`, first: false, code: false });
    expect((await http().post('/v1/sbg/operators/welcome').send({ token, password: 'mina-chose-this-one' }).expect(201)).body).toEqual({ ok: true, email: mina.email });

    // The old password and the old session are gone; the new password alone is not enough.
    await login({ email: mina.email, password: mina.temporaryPassword }).expect(401);
    await http().get('/v1/sbg/operators/me').set('authorization', `Bearer ${session}`).expect(401);
    expect((await login({ email: mina.email, password: 'mina-chose-this-one' }).expect(400)).body.params?.field).toBe('code');
    await login({ email: mina.email, password: 'mina-chose-this-one', code: totpCode(setup.body.secret, totpStep() + 1) }).expect(201);
    expect((await http().post('/v1/sbg/operators/welcome').send({ token, password: 'somebody-elses-choice' }).expect(400)).body.code).toBe('WINDOW_EXPIRED');
  });
});
