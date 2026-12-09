import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { OutboxMailSender } from '../src/foundation/mail/outbox-mail.sender';
import { ContactCardService } from '../src/modules/pudo/contact-card.service';

/**
 * WHO A COMPANY SIGN-IN IS, ASKED BY ITS TOKEN (the user, 2026-10-22: "the browser password manager should ask if the
 * user wants to save the login credentials"). The console no longer keeps a company administrator's password to sign
 * itself back in with; when a tab comes back it holds only the session, and asks the server whose it is. Proven over
 * the wire: the answer comes from the token, a changed password ends it, and nobody else is answered as a company.
 */
describe('a company sign-in says who it is, from its token alone', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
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

  it('answers the administrator’s name and company; refuses staff and nobody; ends with a changed password', async () => {
    const email = `amani.${digits()}@sbg.co.ke`;
    const made = await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(operator)).send({ email, name: 'Amani Njoroge' }).expect(201);
    const password = made.body.temporaryPassword as string;
    const token = (await http().post('/v1/sbg/entities/admins/login').send({ email, password }).expect(201)).body.token.access_token as string;

    const me = await http().get('/v1/sbg/entities/admins/me').set(bearer(token)).expect(200);
    expect(me.body).toEqual({ name: 'Amani Njoroge', entityId: 'sbg-ke' });

    // Staff pass every labelled route; they are still not a company's administrator.
    await http().get('/v1/sbg/entities/admins/me').set(bearer(operator)).expect(403);
    await http().get('/v1/sbg/entities/admins/me').expect(401);

    // A changed password ends this administrator's sessions: the console's held token is no longer anybody.
    await http().post('/v1/sbg/entities/admins/password').send({ email, password, newPassword: `Kilima-${digits()}-ridge` }).expect(201);
    await http().get('/v1/sbg/entities/admins/me').set(bearer(token)).expect(401);
  });

  /*
   * 2026-12-09 (the owner, S6) — THE MAIL SAYS "SEEBUYGET STAFF", WITH THE OFFICE OF THE COUNTRY: an administrator added or
   * taken away by our staff reads who to reach — the country's own card, read when the mail is written — never a staff
   * member's name. One added by the company's own administrator reads that administrator's name, as before.
   */
  it('added and taken away by SeeBuyGet staff: the mail says so, with the country’s office — never a staff name', async () => {
    app.get(ContactCardService).set('sbg-ke', { phone: '+254 20 765 4321', email: 'office@sbg-ke.example', address: 'Mombasa Road, Nairobi' }, 'Amina Otieno');
    // A member of staff signed in by name: the name the console records, and the one the mail must never carry.
    const tag = digits();
    const account = (await http().post('/v1/sbg/operators').set(bearer(operator)).send({ email: `brian-${tag}@sbg.test`, name: `Brian Ouma ${tag}` }).expect(201)).body;
    const brian = (await http().post('/v1/sbg/operators/login').send({ email: account.email, password: account.temporaryPassword }).expect(201)).body.token.access_token as string;
    const email = `wanjiru.${digits()}@sbg.co.ke`;
    const made = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(brian)).send({ email, name: 'Wanjiru Kamau' }).expect(201)).body;
    const [added] = app.get(OutboxMailSender).recent(email);
    expect(added.template).toBe('company-admin-added');
    expect(added.text).toContain('SeeBuyGet staff added you, Wanjiru Kamau, as an administrator of SeeBuyGet Kenya.');
    expect(added.text).toContain('+254 20 765 4321');
    expect(added.text).toContain('office@sbg-ke.example');
    expect(added.text).toContain('Mombasa Road, Nairobi');
    expect(`${added.subject}\n${added.text}\n${added.html}`).not.toMatch(/Amina|Brian/);

    // The company's own administrator adds a colleague: the colleague reads that administrator's name.
    const password = made.temporaryPassword as string;
    const own = (await http().post('/v1/sbg/entities/admins/login').send({ email, password }).expect(201)).body.token.access_token as string;
    const colleague = `otieno.${digits()}@sbg.co.ke`;
    const second = (await http().post('/v1/sbg/entities/sbg-ke/admins').set(bearer(own)).send({ email: colleague, name: 'Otieno Odhiambo' }).expect(201)).body;
    expect(app.get(OutboxMailSender).recent(colleague)[0].text).toContain('Wanjiru Kamau added you, Otieno Odhiambo');

    // Staff take the colleague's login away: "SeeBuyGet staff", and the office.
    await http().delete(`/v1/sbg/entities/sbg-ke/admins/${second.adminId}`).set(bearer(brian)).expect(200);
    const [removed] = app.get(OutboxMailSender).recent(colleague);
    expect(removed.template).toBe('access-removed');
    expect(removed.text).toContain('SeeBuyGet staff removed your administrator login for SeeBuyGet Kenya');
    expect(removed.text).toContain('+254 20 765 4321');
    expect(`${removed.subject}\n${removed.text}\n${removed.html}`).not.toMatch(/Amina|Brian/);

    // 2026-12-09 (the owner, weakness 5) — who made and who took away each login is kept, and SeeBuyGet staff alone read it.
    const forStaff = (await http().get('/v1/sbg/entities/sbg-ke/admins').set(bearer(brian)).expect(200)).body.items as Array<Record<string, unknown>>;
    expect(forStaff.find((a) => a.adminId === made.adminId)).toMatchObject({ createdBy: { name: `Brian Ouma ${tag}`, byStaff: true } });
    // 2026-12-09 (w2-fleet 4) — the working logins in one list; the ones taken away read apart, searched and a page at a time.
    expect(forStaff.some((a) => a.adminId === second.adminId)).toBe(false);
    const gone = (await http().get('/v1/sbg/entities/sbg-ke/admins/taken-away?q=Otieno&limit=10').set(bearer(brian)).expect(200)).body as { items: Array<Record<string, unknown>>; total: number };
    expect(gone.total).toBeGreaterThanOrEqual(1);
    expect(gone.items.find((a) => a.adminId === second.adminId)).toMatchObject({ createdBy: { name: 'Wanjiru Kamau' }, revokedBy: { name: `Brian Ouma ${tag}`, byStaff: true } });
    // Staff's alone: the company's own administrator is refused as if there were no such list.
    await http().get('/v1/sbg/entities/sbg-ke/admins/taken-away').set(bearer(own)).expect((r) => expect([403, 404]).toContain(r.status));
    expect(made).toMatchObject({ createdBy: { name: `Brian Ouma ${tag}`, byStaff: true } });
    // The company reads its working logins, and nobody's name for who made or removed them — not even its own.
    const forCompany = (await http().get('/v1/sbg/entities/sbg-ke/admins').set(bearer(own)).expect(200)).body.items as Array<Record<string, unknown>>;
    expect(forCompany.some((a) => a.adminId === second.adminId)).toBe(false);
    expect(JSON.stringify(forCompany)).not.toMatch(/createdBy|revokedBy|Brian/);
    expect(second).not.toHaveProperty('createdBy');
  });
});
