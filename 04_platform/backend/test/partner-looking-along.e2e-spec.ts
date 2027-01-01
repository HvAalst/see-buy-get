import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { EntityService } from '../src/foundation/entity/entity.service';
import { NotificationService } from '../src/modules/pudo/notification.service';
import { PartnerMemberService } from '../src/modules/pudo/partner-member.service';
import { PersonService } from '../src/modules/pudo/person.service';

/**
 * 2026-12-29 — A MEMBER OF OUR STAFF FOR EVERY PARTNER, WHO SEES ITS APP AS THE PARTNER DOES, over the wire (the owner: "signing in in the
 * partner app via the console would allow them to see everything first hand"). Opened from the console for one partner, to read: every door
 * that changes something is refused in the guard, whoever is no contact any more reads nothing from their next tap, and a contact never
 * approves the partner they look after.
 */
describe('a partner’s contact, and looking along in its app, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const tag = Math.random().toString(36).slice(2, 8);
  const V = '/v1/sbg';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  type Staff = { token: Record<string, string>; id: string; name: string };
  const staff: Record<string, Staff> = {};
  let setupKey: Record<string, string>;
  let partnerId = '';
  let partnerDid = '';

  let asks: Record<string, string>;
  let approves: Record<string, string>;
  const signIn = async (email: string, password: string) => bearer((await http().post(`${V}/operators/login`).send({ email, password }).expect(201)).body.token.access_token);
  /** Asked for by one member of staff, approved by another, and signed in with a password of their own. */
  const aStaff = async (name: string, roles: string[], countries: string[]): Promise<Staff> => {
    const email = `${name.toLowerCase()}-${tag}@sbg.test`;
    const asked = (await http().post(`${V}/operators/proposals`).set(asks).send({ email, name: `${name} ${tag}`, roles, countries }).expect(201)).body;
    const invited = (await http().post(`${V}/operators/proposals/${asked.proposalId}/approve`).set(approves).expect(201)).body;
    await http().post(`${V}/operators/welcome`).send({ token: String(invited.link).split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${email}-pw-9` }).expect(201);
    return { token: await signIn(email, `${email}-pw-9`), id: invited.operatorId, name: `${name} ${tag}` };
  };
  const contactAt = () => `${V}/entities/${partnerId}/partner-contact`;
  const look = async (who: Staff): Promise<{ status: number; body: { code?: string; detail?: string } }> => http().post(`${V}/entities/${partnerId}/partner-look`).set(who.token).send({});
  const opened = async (who: Staff) => {
    const { body } = await look(who);
    const taken = await http().post(`${V}/partner/look`).send({ code: body.code }).expect(201);
    return { as: bearer(taken.body.token.access_token), partner: taken.body.partner };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    setupKey = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    // The first of all works everywhere, and the setup key approves while they are alone.
    const first = (await http().post(`${V}/operators`).set(setupKey).send({ email: `first-${tag}@sbg.test`, name: `First ${tag}` }).expect(201)).body;
    asks = await signIn(first.email, first.temporaryPassword);
    approves = setupKey;
    approves = (await aStaff('Second', ['admin'], ['*'])).token;
    staff.ada = await aStaff('Ada', ['admin'], ['UG', 'KE']);
    staff.vera = await aStaff('Vera', ['vetting'], ['UG']);
    staff.sam = await aStaff('Sam', ['support'], ['UG']);
    staff.mo = await aStaff('Mo', ['money'], ['UG']);
    staff.kim = await aStaff('Kim', ['admin'], ['KE']);
    const company = app.get(EntityService).createCompany({ kind: 'partner', jurisdiction: 'UG', name: `Nile Parcels ${tag}` }, 'Ada');
    partnerId = company.entityId;
    partnerDid = company.did;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('chosen by an administrator among staff of its country, and read by every working role there', async () => {
    const none = (await http().get(contactAt()).set(staff.vera.token).expect(200)).body;
    expect(none).toMatchObject({ others: [], mine: false, mayLook: false });
    expect(none).not.toHaveProperty('choices');
    const choices = ((await http().get(contactAt()).set(staff.ada.token).expect(200)).body.choices as Array<{ staffId: string }>).map((p) => p.staffId);
    expect(choices).toEqual(expect.arrayContaining([staff.vera.id, staff.sam.id, staff.mo.id]));
    expect(choices).not.toContain(staff.kim.id);
    await http().put(contactAt()).set(staff.vera.token).send({ leadId: staff.vera.id }).expect(403);
    // Of another country: a record that does not exist.
    await http().put(contactAt()).set(staff.kim.token).send({ leadId: staff.vera.id }).expect(404);
    expect((await http().put(contactAt()).set(staff.ada.token).send({ leadId: staff.kim.id })).status).toBe(400);
    expect((await http().put(contactAt()).set(staff.ada.token).send({ leadId: staff.vera.id, otherIds: [staff.sam.id] }).expect(200)).body).toMatchObject({ lead: { staffId: staff.vera.id, name: staff.vera.name }, others: [{ staffId: staff.sam.id }], setBy: staff.ada.name });
  });

  it('the partner reads who it is, by name, in its app and its bell; and of nobody else of ours', async () => {
    const phone = `+25675${Math.random().toString().slice(2, 9)}`;
    const owner = app.get(PersonService).ensurePerson(phone);
    const members = app.get(PartnerMemberService);
    members.accept(owner.personDid, members.invite(partnerId, { phone, name: 'Chantal' }, staff.ada.name).memberId);
    const partner = bearer(members.session(owner.personDid, partnerId).token.access_token);
    const me = (await http().get(`${V}/partner/me`).set(partner).expect(200)).body;
    expect(me).toMatchObject({ contact: staff.vera.name, memberName: 'Chantal' });
    expect(me).not.toHaveProperty('looking');
    const bell = (await http().get(`${V}/notifications/inbox`).set(partner).expect(200)).body;
    expect(bell.items.map((n: { title: string }) => n.title)).toContain(`${staff.vera.name} is your contact at SeeBuyGet`);
    expect(JSON.stringify([me, bell])).not.toContain(staff.ada.name);
    expect(JSON.stringify([me, bell])).not.toContain(staff.sam.name);
  });

  it('opened from the console by its contacts and the money role there: once, with one code; by nobody else', async () => {
    expect((await look(staff.kim)).status).toBe(404);
    const otto = await aStaff('Otto', ['vetting'], ['UG']);
    expect((await look(otto)).body.detail).toMatch(/Only this partner’s contacts/);
    expect((await http().post(`${V}/entities/${partnerId}/partner-look`).set(setupKey).send({})).body.detail).toMatch(/under your own name/);
    const { body } = await look(staff.vera);
    const taken = (await http().post(`${V}/partner/look`).send({ code: body.code }).expect(201)).body;
    expect(taken.partner).toMatchObject({ entityId: partnerId, memberName: staff.vera.name, looking: true, contact: staff.vera.name });
    expect((await http().post(`${V}/partner/look`).send({ code: body.code })).status).toBe(404);
    expect((await http().post(`${V}/partner/look`).send({ code: 'pl_nothing-of-the-kind' })).status).toBe(404);
    // On record with who looked.
    const log = (await http().get(`${V}/staff-reads`).query({ record: partnerId }).set(asks).expect(200)).body.items as Array<{ byName: string; route: string }>;
    expect(log).toEqual(expect.arrayContaining([expect.objectContaining({ byName: staff.vera.name, route: 'GET /v1/sbg/partner/me' })]));
  });

  it('reads what the partner reads, marks nothing read, and is let through no other door', async () => {
    const { as } = await opened(staff.sam);
    for (const path of ['partner/me', 'partner/me/owed', 'partner/me/payouts', 'partner/me/money', 'partner/me/statements', 'partner/me/permit', 'partner/me/prices', 'partner/me/accounts', 'partner/me/fee', 'partner/me/mollie', `self-billing/partner/${partnerId}`]) {
      expect([path, (await http().get(`${V}/${path}`).set(as)).status]).toEqual([path, 200]);
    }
    const unread = app.get(NotificationService).unreadCount(partnerDid);
    expect(unread).toBeGreaterThan(0);
    expect((await http().get(`${V}/notifications/inbox`).set(as).expect(200)).body.unread).toBe(unread);

    const shut: Array<['get' | 'post' | 'put' | 'delete', string]> = [
      ['post', 'notifications/inbox/read-all'],
      ['post', 'notifications/subscribe'],
      ['put', 'partner/me/prices'],
      ['put', 'partner/me/pay-way'],
      ['post', 'partner/me/permit/ask'],
      ['post', 'partner/me/accounts/anybody/paid'],
      ['post', 'partner/me/payments/any/again'],
      ['post', 'partner/me/payments/any/answer'],
      ['post', 'partner/me/mollie/connect'],
      ['delete', 'partner/me/mollie'],
      ['get', 'partner/mine'],
      ['post', `partner/${partnerId}/session`],
      ['get', 'account/me'],
      ['get', `entities/${partnerId}/partner-members`],
      ['get', 'partners/standing'],
      ['post', `entities/${partnerId}/partner-look`],
    ];
    for (const [verb, path] of shut) {
      const r = await http()[verb](`${V}/${path}`).set(as).send({});
      expect([path, r.status]).toEqual([path, 403]);
      expect([path, r.body.detail]).toEqual([path, expect.stringMatching(/looking along as SeeBuyGet staff/)]);
    }
    expect(app.get(NotificationService).unreadCount(partnerDid)).toBe(unread);
  });

  it('its contacts prepare it and approve nothing of it; somebody else does', async () => {
    const decision = (who: Staff, give: boolean) => http().post(`${V}/entities/${partnerId}/carrier-permit/decision`).set(who.token).send({ give, note: 'Looked at together' });
    const own = await decision(staff.vera, true);
    expect(own.status).toBe(403);
    expect(own.body.detail).toMatch(/a different member of staff approves it/);
    expect((await http().post(`${V}/entities/${partnerId}/documents/doc_1/verify`).set(staff.vera.token).send({})).body.detail).toMatch(/a different member of staff approves it/);
    // Another who vets gets as far as the permission itself.
    const other = await aStaff('Olive', ['vetting'], ['UG']);
    expect((await decision(other, true)).body.detail).not.toMatch(/a different member of staff approves it/);
  });

  it('no contact any more: the look that is open reads nothing from the next tap', async () => {
    const { as } = await opened(staff.sam);
    await http().get(`${V}/partner/me`).set(as).expect(200);
    await http().put(contactAt()).set(staff.ada.token).send({ leadId: staff.vera.id }).expect(200);
    expect((await http().get(`${V}/partner/me`).set(as)).status).toBe(403);
    expect((await http().get(`${V}/partner/me/prices`).set(as)).body.detail).toMatch(/has ended/);
    expect((await look(staff.sam)).status).toBe(403);
  });

  it('where each stands, for staff of its country; and a request taken on has its contact from the start', async () => {
    const rows = async (who: Staff) => (await http().get(`${V}/partners/standing`).set(who.token).expect(200)).body.items as Array<{ entityId: string; next?: string; mine: boolean; contact?: { name: string } }>;
    expect((await rows(staff.vera)).find((r) => r.entityId === partnerId)).toMatchObject({ mine: true, contact: { name: staff.vera.name }, steps: expect.arrayContaining([expect.objectContaining({ step: 'joined', done: true })]) });
    expect((await rows(staff.kim)).some((r) => r.entityId === partnerId)).toBe(false);

    const apply = async (company: string) =>
      (await http().post(`${V}/partner-applications`).send({ company: `${company} ${tag}`, country: 'UG', contact: 'Sarah', email: `${company}-${tag}@lake.example`, phone: `+25677${Math.random().toString().slice(2, 9)}`, about: 'We bring parcels from Kampala to Jinja with six vans.' }).expect(201)).body.reference as string;
    const decide = (reference: string, more: Record<string, unknown>) => http().post(`${V}/partner-applications/${reference}/decision`).set(staff.ada.token).send({ takeOn: true, ...more });
    const lake = await apply('lake');
    // Who can be its contact comes with the request, for whoever decides: staff who work in its country, the reader marked.
    const asked = async (who: Staff) => ((await http().get(`${V}/partner-applications`).set(who.token).expect(200)).body.items as Array<{ reference: string; choices?: Array<{ staffId: string; you?: boolean }> }>).find((a) => a.reference === lake)?.choices;
    expect(await asked(staff.ada)).toEqual(expect.arrayContaining([expect.objectContaining({ staffId: staff.ada.id, you: true }), { staffId: staff.mo.id, name: staff.mo.name }]));
    expect((await asked(staff.ada))?.some((p) => p.staffId === staff.kim.id)).toBe(false);
    expect(await asked(staff.vera)).toBeUndefined();
    // Somebody who cannot be its contact: nothing is made, and the request still waits.
    expect((await decide(lake, { leadId: staff.kim.id })).status).toBe(400);
    const made = (await decide(lake, { leadId: staff.mo.id }).expect(201)).body.entityId as string;
    expect((await http().get(`${V}/entities/${made}/partner-contact`).set(staff.ada.token).expect(200)).body.lead).toEqual({ staffId: staff.mo.id, name: staff.mo.name });
    const hill = (await decide(await apply('hill'), {}).expect(201)).body.entityId as string;
    expect((await http().get(`${V}/entities/${hill}/partner-contact`).set(staff.ada.token).expect(200)).body.lead).toEqual({ staffId: staff.ada.id, name: staff.ada.name });
  });
});
