import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { EntityService } from '../src/foundation/entity/entity.service';
import { signIncoming } from '../src/foundation/mail/mail-incoming';
import { INCOMING_MAIL_PATH, readIncomingMailRaw } from '../src/foundation/mail/mail-incoming.raw';
import { PresenceService } from '../src/foundation/presence/presence.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { PartnerLedgerService } from '../src/modules/pudo/partner-ledger.service';
import { PartnerMemberService } from '../src/modules/pudo/partner-member.service';
import { PersonService } from '../src/modules/pudo/person.service';

/**
 * 2026-12-29 — A COUNTRY'S OWN MAIL ADDRESSES, over the wire (the owner: "messages from the partner come with the SBG branding and are
 * dedicated via us"): tried and switched on by an administrator, written to by anybody, answered by the partner that stands in for us
 * there, read by our support in that country. What time and other people do to it: country-mail.spec.ts.
 */
describe('a country’s own mail, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const tag = Math.random().toString(36).slice(2, 8);
  const V = '/v1/sbg';
  const M = `${V}/partner/me/messages`;
  const C = `${V}/connections/country-mail`;
  const SUPPORT = 'support@uganda.seebuyget.example';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  type Staff = { token: Record<string, string>; id: string; email: string };
  const staff: Record<string, Staff> = {};
  let asks: Record<string, string>;
  let approves: Record<string, string>;
  let setupKey: Record<string, string>;
  let partner: Record<string, string>;
  let partnerId = '';
  let fleetDid = '';
  let before: string | undefined;
  let n = 0;

  const signIn = async (email: string, password: string) => bearer((await http().post(`${V}/operators/login`).send({ email, password }).expect(201)).body.token.access_token);
  const aStaff = async (name: string, roles: string[], countries: string[]): Promise<Staff> => {
    const email = `${name.toLowerCase()}-${tag}@sbg.test`;
    const asked = (await http().post(`${V}/operators/proposals`).set(asks).send({ email, name: `${name} ${tag}`, roles, countries }).expect(201)).body;
    const invited = (await http().post(`${V}/operators/proposals/${asked.proposalId}/approve`).set(approves).expect(201)).body;
    await http().post(`${V}/operators/welcome`).send({ token: String(invited.link).split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${email}-pw-9` }).expect(201);
    return { token: await signIn(email, `${email}-pw-9`), id: invited.operatorId, email };
  };
  const arrives = (m: { to?: string; from: string; subject: string; text: string }, tamper?: string) => {
    const to = m.to ?? SUPPORT;
    const raw = Buffer.from(['Authentication-Results: mx.cloudflare.net; spf=pass; dkim=pass; dmarc=pass', `From: Selam <${m.from}>`, `To: ${to}`, `Subject: ${m.subject}`, `Message-ID: <${tag}-${(n += 1)}@x.example>`, '', m.text].join('\r\n'), 'utf8');
    const e = { to: encodeURIComponent(to), from: encodeURIComponent(m.from), at: String(Date.now()) };
    return http().post(INCOMING_MAIL_PATH).set({ 'content-type': 'message/rfc822', 'x-sbg-mail-to': e.to, 'x-sbg-mail-from': e.from, 'x-sbg-mail-at': e.at, 'x-sbg-mail-sign': tamper ?? signIncoming(raw, e, 'sandbox-mail-in') }).send(raw);
  };
  const outbox = async (to: string) => (await http().get(`/v1/mail/outbox?to=${encodeURIComponent(to)}`).expect(200)).body.items as Array<{ template: string; subject: string; text: string; from?: { address: string; name: string } }>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    // As the server does (main.ts): the signature is over the bytes.
    readIncomingMailRaw(app as never);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    setupKey = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    const first = (await http().post(`${V}/operators`).set(setupKey).send({ email: `first-${tag}@sbg.test`, name: `First ${tag}` }).expect(201)).body;
    asks = await signIn(first.email, first.temporaryPassword);
    approves = setupKey;
    approves = (await aStaff('Second', ['admin'], ['*'])).token;
    staff.sam = await aStaff('Sam', ['support'], ['UG']);
    staff.kim = await aStaff('Kim', ['support'], ['KE']);
    staff.ada = await aStaff('Ada', ['admin'], ['UG']);
    const presence = app.get(PresenceService);
    before = presence.resolve('UG').level;
    const entities = app.get(EntityService);
    partnerId = entities.createCompany({ kind: 'partner', jurisdiction: 'UG', name: `Nile Parcels ${tag}` }, 'Ada').entityId;
    entities.activate(partnerId, 'Ada');
    presence.set({ jurisdiction: 'UG', level: 'partnered', by: 'a test', approvedBy: 'another' });
    // The partner that stands in for us is the first of its country: another test's may be there.
    partnerId = app.get(PartnerLedgerService).partnerAt('UG')!.entityId;
    const phone = `+2567${Math.random().toString().slice(2, 10)}`;
    const owner = app.get(PersonService).ensurePerson(phone);
    const members = app.get(PartnerMemberService);
    members.accept(owner.personDid, members.invite(partnerId, { phone, name: 'Chantal' }, 'Ada').memberId);
    partner = bearer(members.session(owner.personDid, partnerId).token.access_token);
    fleetDid = app.get(FleetManagerService).register({
      companyName: `Kampala Haulage ${tag}`, contactPhone: `+2567${Math.random().toString().slice(2, 10)}`, contactEmail: `fleet-${tag}@fleets.example`, ownerFullName: 'Musa', ownerNationalId: `MGR-${tag}`, location: { lat: 0.31, lng: 32.58 }, jurisdiction: 'UG',
      requirements: { businessRegistrationNo: `BRN-${tag}`, transportOperatorLicence: `TOL-${tag}`, taxId: `TAX-${tag}` },
    } as never).did;
  });

  afterAll(async () => {
    if (before) app?.get(PresenceService).set({ jurisdiction: 'UG', level: before as never, by: 'a test, putting it back' });
    await app?.close();
  });

  it('is an administrator’s, and tried both ways before it is used', async () => {
    await http().get(C).set(staff.sam.token).expect(403);
    await http().get(C).set(partner).expect(403);
    const page = (await http().get(C).set(asks).expect(200)).body;
    expect(page).toMatchObject({ domain: 'seebuyget.example', placeholder: true, listening: true });
    expect(page.items.find((i: { country: string }) => i.country === 'UG')).toMatchObject({ state: 'off', support: SUPPORT, automatic: 0 });
    // The setup key is nobody's own account: there is no address to send the test to.
    await http().post(`${C}/UG/test`).set(setupKey).expect(403);
    await http().post(`${C}/UG`).set(asks).send({ on: true }).expect(400);
    await http().post(`${C}/KE/test`).set(staff.ada.token).expect(404);
    const tried = (await http().post(`${C}/UG/test`).set(staff.ada.token).expect(200)).body.items;
    // An administrator of one country reads that one.
    expect(tried.find((i: { country: string }) => i.country === 'UG')).toMatchObject({ state: 'testing', testedBy: `Ada ${tag}` });
    const tests = (await outbox(staff.ada.email)).filter((m) => m.template === 'country-mail-test');
    expect(tests.map((m) => m.from!.address).sort()).toEqual(['finance@uganda.seebuyget.example', SUPPORT]);
    for (const t of tests) expect((await arrives({ to: t.from!.address, from: staff.ada.email, subject: `Re: ${t.subject}`, text: 'Yes' }).expect(200)).body).toEqual({ ok: true });
    expect((await http().post(`${C}/UG`).set(staff.ada.token).send({ on: true }).expect(200)).body.items.find((i: { country: string }) => i.country === 'UG')).toMatchObject({ state: 'on' });
  });

  it('takes in nothing that our own program did not sign, and turns away what is for nobody', async () => {
    await arrives({ from: 'a@b.example', subject: 'x', text: 'y' }, 'f'.repeat(64)).expect(403);
    await http().post(INCOMING_MAIL_PATH).send({ to: SUPPORT }).expect(403);
    expect((await arrives({ to: 'support@kenya.seebuyget.example', from: 'a@b.example', subject: 'x', text: 'y' }).expect(200)).body).toEqual({ ok: false, refuse: 'nobody' });
  });

  it('is told to the partner, answered from the country’s address, and read by our support in that country alone', async () => {
    const from = `selam-${tag}@people.example`;
    await arrives({ from, subject: 'Where is my parcel?', text: 'It should be here.' }).expect(200);
    const bell = (await http().get(`${V}/notifications/inbox`).set(partner).expect(200)).body.items as Array<{ title: string; link: string; kind: string }>;
    expect(bell).toEqual(expect.arrayContaining([expect.objectContaining({ title: 'New email: Where is my parcel?', link: '/?go=mail' })]));
    const page = (await http().get(M).set(partner).expect(200)).body;
    const mine = page.items.find((m: { subject: string }) => m.subject === 'Where is my parcel?');
    expect(mine).toMatchObject({ yours: true, status: 'open', address: 's…@people.example' });
    const inbox = async (who: Record<string, string>) => (await http().get(`${V}/ops/support`).set(who).expect(200)).body.items.map((m: { reference: string }) => m.reference);
    expect(await inbox(staff.sam.token)).toContain(mine.reference);
    expect(await inbox(staff.kim.token)).not.toContain(mine.reference);
    await http().post(`${V}/ops/support/${mine.reference}/answer`).set(staff.kim.token).send({ text: 'Not mine.' }).expect(404);
    await http().post(`${M}/${mine.reference}/answer`).set(staff.sam.token).send({ text: 'As staff.' }).expect(403);
    const after = (await http().post(`${M}/${mine.reference}/answer`).set(partner).send({ text: 'It is in Kampala.' }).expect(200)).body;
    expect(after.items.find((m: { reference: string }) => m.reference === mine.reference)).toMatchObject({ status: 'answered', parts: [{ who: 'them' }, { who: 'you', by: 'Chantal' }] });
    const [answer] = await outbox(from);
    expect(answer).toMatchObject({ template: 'support-answer', from: { address: SUPPORT, name: 'SeeBuyGet Uganda' } });
    expect(answer.text).toContain('answers you for SeeBuyGet in Uganda');
    expect(answer.text).not.toContain('Chantal');
    await http().post(`${M}/${mine.reference}/close`).set(partner).expect(200);
  });

  it('is passed on to us with why, and from then ours', async () => {
    await arrives({ from: `abel-${tag}@people.example`, subject: 'A complaint', text: 'About your partner.' }).expect(200);
    const of = async () => (await http().get(M).set(partner).expect(200)).body.items.find((m: { subject: string }) => m.subject === 'A complaint');
    const { reference } = await of();
    await http().post(`${M}/${reference}/pass-on`).set(partner).send({ why: '' }).expect(400);
    await http().post(`${M}/${reference}/pass-on`).set(partner).send({ why: 'It is about us' }).expect(200);
    await http().post(`${M}/${reference}/answer`).set(partner).send({ text: 'Sorry.' }).expect(400);
    expect((await http().post(`${V}/ops/support/${reference}/answer`).set(staff.sam.token).send({ text: 'We look into it.' }).expect(201)).body.turn).toEqual({ kind: 'staff' });
    expect(JSON.stringify(await of())).not.toContain(`Sam ${tag}`);
  });

  it('is written first by the partner, to those it pays and nobody else', async () => {
    const words = { desk: 'finance', subject: 'Your payout number', text: 'The bank sent it back. Is the number right?' };
    await http().post(M).set(partner).send({ to: fleetDid, ...words }).expect(404);
    app.get(PartnerLedgerService).owe({ country: 'UG', payeeId: fleetDid, payeeKind: 'fleet', amount: 5000, reference: `P-${tag}`, refType: 'parcel', step: 'collect' as never });
    const page = (await http().get(M).set(partner).expect(200)).body;
    expect(page.people).toEqual(expect.arrayContaining([{ id: fleetDid, kind: 'fleet', name: `Kampala Haulage ${tag}` }]));
    await http().post(M).set(partner).send({ to: fleetDid, ...words, desk: 'sales' }).expect(400);
    const after = (await http().post(M).set(partner).send({ to: fleetDid, ...words }).expect(200)).body;
    expect(after.items.find((m: { subject: string }) => m.subject === 'Your payout number')).toMatchObject({ status: 'answered', desk: 'finance' });
    const [sent] = await outbox(`fleet-${tag}@fleets.example`);
    expect(sent).toMatchObject({ template: 'support-first', from: { address: 'finance@uganda.seebuyget.example' } });
  });
});
