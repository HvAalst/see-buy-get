import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

/**
 * 2026-12-25 — A COMPANY'S ADMINISTRATOR CHOOSES THEIR OWN PASSWORD BY A LINK, over the wire (the owner made a login for
 * themselves in the console, saw no password, took the login away to make it again and was refused: "the password can stay
 * until it has been changed by the new member and a forgot password link should be emailed").
 *
 * Walked as the owner did: staff make a login; the answer carries the first password by the name the console reads; the
 * new person's email carries a link; the link sets their own password; "Forgot your password?" sends another, and answers
 * the same for an address that is nobody's; the login taken away is made again.
 */
describe('a company administrator’s password, by a link in their email', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tokenOf = (link: string) => String(link).split('#password=')[1];
  const mailsTo = async (email: string, template: string) =>
    ((await http().get('/v1/mail/outbox').query({ to: email }).expect(200)).body.items as Array<{ template: string; text: string }>).filter((m) => m.template === template);
  const linkIn = (text: string) => /#password=([\w-]{16,200})/.exec(text)?.[1] ?? '';
  let operator = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = (await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('a new login: the first password under the name the console reads, and a link in the email that sets their own', async () => {
    const email = `amani.${digits()}@sbg.co.ke`;
    const made = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email, name: 'Amani Njoroge' }).expect(201)).body;
    // What the console's box shows: `temporaryPassword`. (It read `password`, which no answer ever carries.)
    expect(made.temporaryPassword).toHaveLength(12);
    expect(made).not.toHaveProperty('password');
    expect(made).toMatchObject({ email, passwordNotChosen: true });
    expect(Date.parse(made.passwordLinkUntil) - Date.now()).toBeGreaterThan(47 * 3_600_000);
    // The email carries the link, and it is the one the answer hands back where no email leaves.
    const [letter] = await mailsTo(email, 'company-admin-added');
    expect(linkIn(letter.text)).toBe(tokenOf(made.link));
    expect(letter.text).toContain('The link works once, for 48 hours.');

    const token = tokenOf(made.link);
    expect((await http().post('/v1/sbg/entities/admins/password-link/check').send({ token }).expect(201)).body).toEqual({ email, name: 'Amani Njoroge', company: 'SeeBuyGet Kenya', first: true });
    // The first password works beside the link, until their own is chosen.
    await http().post('/v1/sbg/entities/admins/login').send({ email, password: made.temporaryPassword }).expect(201);
    const own = `Kilima-${digits()}-ridge`;
    expect((await http().post('/v1/sbg/entities/admins/password-link').send({ token, password: 'short' }).expect(400)).body).toMatchObject({ code: 'VALIDATION_FAILED' });
    expect((await http().post('/v1/sbg/entities/admins/password-link').send({ token, password: own }).expect(201)).body).toEqual({ ok: true, email });
    await http().post('/v1/sbg/entities/admins/login').send({ email, password: made.temporaryPassword }).expect(401);
    await http().post('/v1/sbg/entities/admins/login').send({ email, password: own }).expect(201);
    // Used: the link opens nothing more, and the list no longer says a password is to be chosen.
    expect((await http().post('/v1/sbg/entities/admins/password-link/check').send({ token }).expect(400)).body).toMatchObject({ code: 'WINDOW_EXPIRED' });
    expect((await http().post('/v1/sbg/entities/admins/password-link').send({ token, password: `Other-${digits()}-ridge` }).expect(400)).body).toMatchObject({ code: 'WINDOW_EXPIRED' });
    const listed = (await http().get('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).expect(200)).body.items as Array<Record<string, unknown>>;
    const mine = listed.find((a) => a.email === email)!;
    expect(mine).not.toHaveProperty('passwordNotChosen');
    expect(JSON.stringify(listed)).not.toMatch(/"link"|"hash"|"salt"/);
  });

  it('“Send a new link”: to the login’s own address, the one before stops working; refused once a password is chosen; never for anybody not signed in', async () => {
    const email = `baraka.${digits()}@sbg.co.ke`;
    const made = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email, name: 'Baraka Otieno' }).expect(201)).body;
    await http().post(`/v1/sbg/entities/sbg-ke/admins/${made.adminId}/password-link`).expect(401);
    const again = (await http().post(`/v1/sbg/entities/sbg-ke/admins/${made.adminId}/password-link`).set(bearer(operator)).expect(201)).body;
    expect(again).toMatchObject({ adminId: made.adminId, email, passwordNotChosen: true });
    expect(tokenOf(again.link)).not.toBe(tokenOf(made.link));
    const [letter] = await mailsTo(email, 'company-password-link');
    expect(linkIn(letter.text)).toBe(tokenOf(again.link));
    expect(letter.text).toContain('The link sent before no longer works.');
    await http().post('/v1/sbg/entities/admins/password-link/check').send({ token: tokenOf(made.link) }).expect(400);
    await http().post('/v1/sbg/entities/admins/password-link').send({ token: tokenOf(again.link), password: `Baraka-${digits()}-hill` }).expect(201);
    // Chosen: whoever forgets it asks for themselves.
    expect((await http().post(`/v1/sbg/entities/sbg-ke/admins/${made.adminId}/password-link`).set(bearer(operator)).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    // Another company's login is nobody here.
    await http().post(`/v1/sbg/entities/sbg-et/admins/${made.adminId}/password-link`).set(bearer(operator)).expect(404);
  });

  it('“Forgot your password?”: one answer whatever is typed, the link only in the email, and it opens a locked sign-in', async () => {
    const email = `chiku.${digits()}@sbg.co.ke`;
    const made = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email, name: 'Chiku Wambui' }).expect(201)).body;
    const first = `Chiku-${digits()}-river`;
    await http().post('/v1/sbg/entities/admins/password-link').send({ token: tokenOf(made.link), password: first }).expect(201);
    const session = (await http().post('/v1/sbg/entities/admins/login').send({ email, password: first }).expect(201)).body.token.access_token as string;

    // Nobody's address and a real one: the same answer, and never the link.
    const nobody = `nobody.${digits()}@sbg.co.ke`;
    expect((await http().post('/v1/sbg/entities/admins/forgot').send({ email: nobody }).expect(201)).body).toEqual({ ok: true });
    expect(await mailsTo(nobody, 'company-password-link')).toHaveLength(0);
    expect((await http().post('/v1/sbg/entities/admins/forgot').send({ email }).expect(201)).body).toEqual({ ok: true });
    // Asked again at once: nothing new is sent.
    expect((await http().post('/v1/sbg/entities/admins/forgot').send({ email }).expect(201)).body).toEqual({ ok: true });
    const letters = await mailsTo(email, 'company-password-link');
    expect(letters).toHaveLength(1);
    expect(letters[0].text).toContain('The link works once, for 60 minutes.');
    const token = linkIn(letters[0].text);
    expect((await http().post('/v1/sbg/entities/admins/password-link/check').send({ token }).expect(201)).body).toEqual({ email, name: 'Chiku Wambui', company: 'SeeBuyGet Kenya', first: false });

    // Five wrong passwords lock the sign-in; the link in the mailbox opens it at once.
    for (let i = 0; i < 4; i += 1) await http().post('/v1/sbg/entities/admins/login').send({ email, password: `wrong-${i}` }).expect(401);
    await http().post('/v1/sbg/entities/admins/login').send({ email, password: 'wrong-4' }).expect(403);
    expect((await http().post('/v1/sbg/entities/admins/login').send({ email, password: first }).expect(403)).body).toMatchObject({ code: 'PASSWORD_LOCKED' });
    const next = `Chiku-${digits()}-valley`;
    await http().post('/v1/sbg/entities/admins/password-link').send({ token, password: next }).expect(201);
    await http().post('/v1/sbg/entities/admins/login').send({ email, password: first }).expect(401);
    await http().post('/v1/sbg/entities/admins/login').send({ email, password: next }).expect(201);
    // Every session of that sign-in ended with the old password.
    await http().get('/v1/sbg/entities/admins/me').set(bearer(session)).expect(401);
  });

  it('a login taken away leaves its address free: it is made again at once, and the old one opens nothing', async () => {
    const email = `daudi.${digits()}@sbg.co.ke`;
    const first = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email, name: 'Daudi Kariuki' }).expect(201)).body;
    // While it works, the address is taken.
    await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email, name: 'Daudi Kariuki' }).expect(409);
    await http().delete(`/v1/sbg/entities/sbg-ke/admins/${first.adminId}`).set(bearer(operator)).expect(200);
    // What the owner ran into: made again, with a password and a link of its own.
    const second = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email, name: 'Daudi Kariuki' }).expect(201)).body;
    expect(second.adminId).not.toBe(first.adminId);
    await http().post('/v1/sbg/entities/admins/login').send({ email, password: first.temporaryPassword }).expect(401);
    await http().post('/v1/sbg/entities/admins/password-link/check').send({ token: tokenOf(first.link) }).expect(400);
    await http().post('/v1/sbg/entities/admins/login').send({ email, password: second.temporaryPassword }).expect(201);
    // Both are on record: the one that works in the list, the one taken away among those taken away.
    const working = (await http().get('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).expect(200)).body.items as Array<{ adminId: string; email: string }>;
    expect(working.filter((a) => a.email === email).map((a) => a.adminId)).toEqual([second.adminId]);
    const gone = (await http().get('/v1/sbg/entities/sbg-ke/admins/taken-away').query({ q: email }).set(bearer(operator)).expect(200)).body.items as Array<{ adminId: string }>;
    expect(gone.map((a) => a.adminId)).toEqual([first.adminId]);
    // A forgot link asked for the address goes to the login that works, never the one taken away.
    await http().post('/v1/sbg/entities/admins/forgot').send({ email }).expect(201);
    const [letter] = await mailsTo(email, 'company-password-link');
    const own = `Daudi-${digits()}-plain`;
    await http().post('/v1/sbg/entities/admins/password-link').send({ token: linkIn(letter.text), password: own }).expect(201);
    expect((await http().post('/v1/sbg/entities/admins/login').send({ email, password: own }).expect(201)).body.adminId).toBe(second.adminId);
  });

  it('a company’s own administrator sends a colleague a new link — and never reaches a login of another company', async () => {
    const emailOf = (who: string) => `${who}.${digits()}@sbg.co.ke`;
    const eshe = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email: emailOf('eshe'), name: 'Eshe Mwangi' }).expect(201)).body;
    const faraji = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email: emailOf('faraji'), name: 'Faraji Odhiambo' }).expect(201)).body;
    const abroad = (await http().post('/v1/sbg/entities/sbg-et/admins').set(bearer(operator)).send({ email: emailOf('genet'), name: 'Genet Tadesse' }).expect(201)).body;
    const asEshe = (await http().post('/v1/sbg/entities/admins/login').send({ email: eshe.email, password: eshe.temporaryPassword }).expect(201)).body.token.access_token as string;

    // Their own company: the colleague's link is sent again, to the colleague's own address.
    const again = (await http().post(`/v1/sbg/entities/sbg-ke/admins/${faraji.adminId}/password-link`).set(bearer(asEshe)).expect(201)).body;
    expect(again).toMatchObject({ adminId: faraji.adminId, email: faraji.email });
    expect(await mailsTo(faraji.email, 'company-password-link')).toHaveLength(1);
    expect(await mailsTo(eshe.email, 'company-password-link')).toHaveLength(0);

    // Another company's login: nobody there, under its own company's name and under theirs — and its link keeps working.
    await http().post(`/v1/sbg/entities/sbg-et/admins/${abroad.adminId}/password-link`).set(bearer(asEshe)).expect(404);
    await http().post(`/v1/sbg/entities/sbg-ke/admins/${abroad.adminId}/password-link`).set(bearer(asEshe)).expect(404);
    expect(await mailsTo(abroad.email, 'company-password-link')).toHaveLength(0);
    await http().post('/v1/sbg/entities/admins/password-link/check').send({ token: tokenOf(abroad.link) }).expect(201);
  });
});
