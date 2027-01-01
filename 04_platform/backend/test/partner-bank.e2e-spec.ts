import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { pdfDataUrl } from '../src/foundation/entity/company.test-util';
import { EntityService } from '../src/foundation/entity/entity.service';
import { PartnerMemberService } from '../src/modules/pudo/partner-member.service';
import { PersonService } from '../src/modules/pudo/person.service';

/**
 * 2026-12-29 — A PARTNER'S OWN ACCOUNT FOR SEEBUYGET MONEY, over the wire (the owner: "a dedicated bank account so we can track on the
 * payments"; read only). Given by the partner with its bank's letter, checked by two of our staff who keep the money of its country and are
 * not both its contacts (2027-01-01: two of us of whom one was its contact blocked each other for good); then a file of the bank a week, each line said by the partner. What time does to it: partner-bank.spec.ts.
 */
describe('a partner’s account, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const tag = Math.random().toString(36).slice(2, 8);
  const V = '/v1/sbg';
  const NUMBER = '0110223344556677';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  type Staff = { token: Record<string, string>; id: string; name: string };
  const staff: Record<string, Staff> = {};
  let asks: Record<string, string>;
  let approves: Record<string, string>;
  let partnerId = '';
  let partner: Record<string, string>;
  /** The number the one who gives the account signs in with: written under what they agree to. */
  let theirs = '';

  const signIn = async (email: string, password: string) => bearer((await http().post(`${V}/operators/login`).send({ email, password }).expect(201)).body.token.access_token);
  const aStaff = async (name: string, roles: string[], countries: string[]): Promise<Staff> => {
    const email = `${name.toLowerCase()}-${tag}@sbg.test`;
    const asked = (await http().post(`${V}/operators/proposals`).set(asks).send({ email, name: `${name} ${tag}`, roles, countries }).expect(201)).body;
    const invited = (await http().post(`${V}/operators/proposals/${asked.proposalId}/approve`).set(approves).expect(201)).body;
    await http().post(`${V}/operators/welcome`).send({ token: String(invited.link).split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${email}-pw-9` }).expect(201);
    return { token: await signIn(email, `${email}-pw-9`), id: invited.operatorId, name: `${name} ${tag}` };
  };
  const ready = async () => (await http().get(`${V}/entities/${partnerId}/record`).set(staff.vera.token).expect(200)).body.readiness;
  const at = () => `${V}/entities/${partnerId}/partner-bank`;
  const give = (more: Record<string, unknown> = {}) => http().post(`${V}/partner/me/bank/account`).set(partner).send({ bankName: 'Harbour Bank', holder: 'Kilima Parcels Limited', number: '0110 2233 4455 6677', letter: pdfDataUrl(`letter:${tag}:${Math.random()}`), agreed: true, signedName: 'Chantal Wafula', signedPhone: theirs, terms: '2027-01-01', ...more });
  const file = (rows: string[], more: Record<string, unknown> = {}) => http().post(`${V}/partner/me/bank/files`).set(partner).send({ name: 'december.csv', file: Buffer.from(['Date,Description,Amount', ...rows].join('\n')).toString('base64'), ...more });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    const setupKey = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    const first = (await http().post(`${V}/operators`).set(setupKey).send({ email: `first-${tag}@sbg.test`, name: `First ${tag}` }).expect(201)).body;
    asks = await signIn(first.email, first.temporaryPassword);
    approves = setupKey;
    approves = (await aStaff('Second', ['admin'], ['*'])).token;
    staff.mo = await aStaff('Mo', ['money'], ['KE']);
    staff.lee = await aStaff('Lee', ['money'], ['KE']);
    staff.cora = await aStaff('Cora', ['money'], ['KE']);
    staff.vera = await aStaff('Vera', ['vetting'], ['KE']);
    staff.uma = await aStaff('Uma', ['money'], ['UG']);
    partnerId = app.get(EntityService).createCompany({ kind: 'partner', jurisdiction: 'KE', name: `Kilima Parcels ${tag}` }, 'Ada').entityId;
    await http().put(`${V}/entities/${partnerId}/partner-contact`).set(asks).send({ leadId: staff.cora.id, otherIds: [staff.lee.id] }).expect(200);
    const phone = `+2547${Math.random().toString().slice(2, 10)}`;
    theirs = phone;
    const owner = app.get(PersonService).ensurePerson(phone);
    const members = app.get(PartnerMemberService);
    members.accept(owner.personDid, members.invite(partnerId, { phone, name: 'Chantal' }, 'Ada').memberId);
    partner = bearer(members.session(owner.personDid, partnerId).token.access_token);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('is wanted before the partner starts: said to the partner, on its list of what is missing, and where it stands', async () => {
    expect((await http().get(`${V}/partner/me/bank`).set(partner).expect(200)).body).toEqual({ account: { wanted: 'needed', currency: 'KES' } });
    expect((await ready()).items).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'partner_account', met: false })]));
    const row = (await http().get(`${V}/partners/standing`).set(staff.vera.token).expect(200)).body.items.find((r: { entityId: string }) => r.entityId === partnerId);
    expect(row.steps.map((s: { step: string }) => s.step)).toContain('bank');
  });

  it('is given by the partner alone; its own app shows the end of the number and never the rest', async () => {
    expect((await give({ agreed: false })).status).toBe(400);
    expect((await file(['2026-12-21,Cash,10.00'])).body.detail).toMatch(/First the account itself/);
    const page = (await give().expect(201)).body;
    expect(page.account.waiting).toMatchObject({ ends: '6677', bankName: 'Harbour Bank', givenBy: 'Chantal' });
    expect(JSON.stringify(page)).not.toContain('2233');
    await http().post(`${V}/partner/me/bank/account`).set(staff.mo.token).send({}).expect(403);
  });

  it('is checked by the money role of its country: one, then a different one, and not two who both look after it', async () => {
    await http().get(at()).set(staff.vera.token).expect(403);
    await http().get(at()).set(staff.uma.token).expect(404);
    const seen = (await http().get(at()).set(staff.mo.token).expect(200)).body.account;
    expect(seen.waiting).toMatchObject({ number: NUMBER, holder: 'Kilima Parcels Limited' });
    const accountId = seen.waiting.accountId as string;
    // The letter it is checked against, for whoever checks it: they need not be the ones who check papers.
    const letter = (who: Staff, id = accountId) => http().get(`${at()}/${id}/letter`).set(who.token);
    expect((await letter(staff.mo).expect(200)).headers['content-type']).toMatch(/pdf/);
    expect([(await letter(staff.vera)).status, (await letter(staff.uma)).status, (await letter(staff.mo, 'pa_none')).status]).toEqual([403, 404, 404]);
    const right = (who: Staff) => http().post(`${at()}/decision`).set(who.token).send({ accountId, right: true });
    expect((await right(staff.cora).expect(200)).body.account.waiting).toMatchObject({ firstBy: staff.cora.name, firstMine: true });
    expect((await right(staff.cora)).body.detail).toMatch(/a different member of staff confirms it/);
    // Lee looks after it as Cora does, and reads so before pressing.
    expect((await http().get(at()).set(staff.lee.token).expect(200)).body).toMatchObject({ readerIsContact: true, account: { waiting: { bothContacts: true } } });
    expect((await right(staff.lee)).status).toBe(403);
    expect((await right(staff.uma)).status).toBe(404);
    expect((await right(staff.mo).expect(200)).body.account).toMatchObject({ current: { number: NUMBER }, history: expect.arrayContaining([expect.objectContaining({ what: 'confirmed', by: staff.mo.name })]) });
    expect((await ready()).items).toEqual(expect.arrayContaining([expect.objectContaining({ key: 'partner_account', met: true })]));
    const bell = (await http().get(`${V}/notifications/inbox`).set(partner).expect(200)).body.items as Array<{ title: string; body: string }>;
    expect(bell.map((n) => n.title)).toContain('Your account for SeeBuyGet money is confirmed');
    // Which of our staff checked it is not the partner's to read.
    expect(JSON.stringify([bell, (await http().get(`${V}/partner/me/bank`).set(partner).expect(200)).body])).not.toContain(staff.mo.name);
  });

  it('a file is looked at, then kept; a line said by the partner, asked about by staff, and read by both', async () => {
    const rows = ['2026-12-21,Mollie settlement 81,5000.00', '2026-12-22,Counter deposit,900.00', '2026-12-23,Transfer,-60.00'];
    expect((await file(rows).expect(200)).body).toMatchObject({ kept: false, lines: 3, fresh: 3, in: 5900, out: -60 });
    expect((await http().get(`${V}/partner/me/bank`).set(partner).expect(200)).body.bank.files).toEqual([]);
    expect((await file(rows, { keep: true }).expect(200)).body.kept).toBe(true);
    expect((await file(rows, { keep: true })).status).toBe(409);
    let bank = (await http().get(`${V}/partner/me/bank`).set(partner).expect(200)).body.bank;
    expect(bank.open.map((l: { looksLike?: string }) => l.looksLike)).toEqual(['provider', undefined, undefined]);
    const [provider, deposit, transfer] = bank.open.map((l: { lineId: string }) => l.lineId);
    bank = (await http().post(`${V}/partner/me/bank/lines`).set(partner).send({ lineIds: [provider], as: 'provider' }).expect(200)).body.bank;
    bank = (await http().post(`${V}/partner/me/bank/lines`).set(partner).send({ lineIds: [deposit], as: 'cash' }).expect(200)).body.bank;
    expect(bank.totals).toMatchObject({ said: 2, open: 1, fromProvider: 5000 });
    expect((await http().post(`${V}/partner/me/bank/lines`).set(partner).send({ lineIds: [transfer], as: 'nothing' })).status).toBe(400);
    // Staff say nothing for the partner: they ask.
    await http().post(`${V}/partner/me/bank/lines`).set(staff.mo.token).send({ lineIds: [transfer], as: 'own' }).expect(403);
    const asked = (await http().post(`${at()}/lines/${transfer}/question`).set(staff.mo.token).send({ question: 'Who was this paid to?' }).expect(200)).body.bank;
    expect(asked.open[0].asked).toMatchObject({ question: 'Who was this paid to?', by: staff.mo.name });
    const own = (await http().get(`${V}/partner/me/bank`).set(partner).expect(200)).body.bank;
    expect(own.open[0].asked).toMatchObject({ question: 'Who was this paid to?' });
    expect(own.open[0].asked).not.toHaveProperty('by');
    const row = (await http().get(`${V}/partner-accounts`).set(staff.mo.token).expect(200)).body.items.find((r: { entityId: string }) => r.entityId === partnerId);
    expect(row).toMatchObject({ state: 'confirmed', ends: '6677', open: 1, to: '2026-12-23' });
    expect((await http().get(`${V}/partner-accounts`).set(staff.uma.token).expect(200)).body.items.some((r: { entityId: string }) => r.entityId === partnerId)).toBe(false);
  });

  it('its contact reads the same in its app and changes nothing there', async () => {
    const { code } = (await http().post(`${V}/entities/${partnerId}/partner-look`).set(staff.cora.token).send({}).expect(201)).body;
    const as = bearer((await http().post(`${V}/partner/look`).send({ code }).expect(201)).body.token.access_token);
    expect((await http().get(`${V}/partner/me/bank`).set(as).expect(200)).body.account.current.ends).toBe('6677');
    for (const path of ['account', 'files', 'lines']) expect([path, (await http().post(`${V}/partner/me/bank/${path}`).set(as).send({})).status]).toEqual([path, 403]);
  });
});
