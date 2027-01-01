import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { StaffNoticeService } from '../src/modules/pudo/staff-notice.service';

/**
 * 2026-12-05 — STAFF NOTICES, OVER THE WIRE (the owner: "We need notification of staff when they do not have their console
 * open"). A member of staff turns notices on on a computer, says when they are off duty and quiet, tries it, and reads
 * their own bell; somebody writes about their safety, and the staff it is for are told at once — a colleague who works
 * in one country is not, since messages are not split by country yet. The setup key has no notices.
 */
describe('staff notices, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const ALL = ['support', 'vetting', 'money', 'admin'];
  const person = (name: string, countries?: string[]) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles: ALL, ...(countries ? { countries } : {}) });
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
  const tokenOf = (link: string) => link.split('#welcome=')[1];
  const keys = { p256dh: 'BPk_p256dh_key', auth: 'auth_secret' };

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

  it('a member of staff’s own notices: on, quiet, tried, read — and told what is theirs, nothing else', async () => {
    const setupKey = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const first = person('first');
    const made = (await http().post('/v1/sbg/operators').set(bearer(setupKey)).send(first).expect(201)).body;
    const firstToken = await signIn(first.email, made.temporaryPassword);
    const join = async (who: ReturnType<typeof person>, approver: string) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(bearer(firstToken)).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(bearer(approver)).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: tokenOf(invited.link), code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return signIn(who.email, `${who.email}-pw-9`);
    };
    const second = await join(person('second', ['*']), setupKey);
    const zara = await join(person('zara', ['ZM']), second);

    // The setup key is nobody in particular.
    await http().get('/v1/sbg/operators/me/notices/settings').set(bearer(setupKey)).expect(403);

    // On, on this computer, on its clock; quiet hours both or neither; tried.
    await http().post('/v1/sbg/operators/me/notices/subscribe').set(bearer(firstToken)).send({ endpoint: `https://push/first-${tag}`, keys, zone: 'Africa/Lusaka' }).expect(201);
    expect((await http().get('/v1/sbg/operators/me/notices/settings').set(bearer(firstToken)).expect(200)).body).toMatchObject({ offDuty: false, zone: 'Africa/Lusaka', devices: 1 });
    const half = await http().put('/v1/sbg/operators/me/notices/settings').set(bearer(firstToken)).send({ quietFrom: '22:00' }).expect(400);
    expect(JSON.stringify(half.body)).toContain('quietTo');
    expect((await http().put('/v1/sbg/operators/me/notices/settings').set(bearer(firstToken)).send({ quietFrom: '03:00', quietTo: '03:01' }).expect(200)).body).toMatchObject({ quietFrom: '03:00', quietTo: '03:01' });
    expect((await http().put('/v1/sbg/operators/me/notices/settings').set(bearer(firstToken)).send({ quietFrom: '', quietTo: '' }).expect(200)).body).not.toHaveProperty('quietFrom');
    expect((await http().post('/v1/sbg/operators/me/notices/test').set(bearer(firstToken)).expect(201)).body).toEqual({ sent: 1 });

    // Somebody writes about their safety: the staff it is for are told at once.
    await http().post('/v1/sbg/support/messages').send({ category: 'safety', email: `rider-${tag}@example.com`, message: 'A man followed me from the hub to my house.' }).expect(201);
    await app.get(StaffNoticeService).sweep();
    const bell = (await http().get('/v1/sbg/operators/me/notices').set(bearer(firstToken)).expect(200)).body as { items: Array<{ id: string; tag?: string; title: string; link?: string }>; unread: number };
    const safety = bell.items.find((n) => n.tag === 'staff:safety');
    expect(safety).toMatchObject({ title: expect.stringMatching(/wrote to us about their safety/), link: '/?go=messages' });
    expect(JSON.stringify(bell)).not.toContain('followed me');
    // Messages are not split by country yet: a colleague who works in Zambia only is not told.
    const zaras = (await http().get('/v1/sbg/operators/me/notices').set(bearer(zara)).expect(200)).body as { items: Array<{ tag?: string }> };
    expect(zaras.items.some((n) => n.tag === 'staff:safety')).toBe(false);

    // Read; the screen opened.
    await http().post(`/v1/sbg/operators/me/notices/${safety!.id}/read`).set(bearer(firstToken)).expect(201);
    expect((await http().get('/v1/sbg/operators/me/notices').set(bearer(firstToken)).expect(200)).body.unread).toBe(bell.unread - 1);
    await http().post('/v1/sbg/operators/me/notices/read-all').set(bearer(firstToken)).expect(201);
    expect((await http().get('/v1/sbg/operators/me/notices').set(bearer(firstToken)).expect(200)).body.unread).toBe(0);
    expect((await http().post('/v1/sbg/operators/me/notices/seen').set(bearer(firstToken)).send({ screen: 'messages' }).expect(201)).body.opened).toBeGreaterThanOrEqual(1);
    await http().post('/v1/sbg/operators/me/notices/seen').set(bearer(firstToken)).send({ screen: 'somewhere' }).expect(400);

    // Off, on this computer.
    await http().delete('/v1/sbg/operators/me/notices/subscribe').set(bearer(firstToken)).send({ endpoint: `https://push/first-${tag}` }).expect(200);
    expect((await http().get('/v1/sbg/operators/me/notices/settings').set(bearer(firstToken)).expect(200)).body.devices).toBe(0);
  });
});
