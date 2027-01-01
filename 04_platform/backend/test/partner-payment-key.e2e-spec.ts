import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { pdfDataUrl } from '../src/foundation/entity/company.test-util';
import { EntityService } from '../src/foundation/entity/entity.service';
import { PartnerMemberService } from '../src/modules/pudo/partner-member.service';
import { PersonService } from '../src/modules/pudo/person.service';

/**
 * 2027-01-01 — A PARTNER'S PAYMENT KEY, over the wire (the owner: "continue with partner bank account and payment key"): put in by the
 * partner's own people or beside one of us, never read back, switched on by somebody else, a newer one beside the one in use, and taken away
 * by either side. With practice keys, that open the account named in them (revolut.practice.ts). What the hub does with one:
 * payment-hub.service.spec.ts.
 */
describe('a partner’s payment key, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const tag = Math.random().toString(36).slice(2, 8);
  const V = '/v1/sbg';
  const IBAN = 'BG80BNBG96611020345678';
  const OTHER = 'BG18RZBB91550123456789';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  type Staff = { token: Record<string, string>; id: string; name: string };
  const staff: Record<string, Staff> = {};
  let asks: Record<string, string>;
  let approves: Record<string, string>;
  let partnerId = '';
  let partner: Record<string, string>;
  let theirs = '';

  const signIn = async (email: string, password: string) => bearer((await http().post(`${V}/operators/login`).send({ email, password }).expect(201)).body.token.access_token);
  const aStaff = async (name: string, roles: string[], countries: string[]): Promise<Staff> => {
    const email = `${name.toLowerCase()}-${tag}@sbg.test`;
    const asked = (await http().post(`${V}/operators/proposals`).set(asks).send({ email, name: `${name} ${tag}`, roles, countries }).expect(201)).body;
    const invited = (await http().post(`${V}/operators/proposals/${asked.proposalId}/approve`).set(approves).expect(201)).body;
    await http().post(`${V}/operators/welcome`).send({ token: String(invited.link).split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${email}-pw-9` }).expect(201);
    return { token: await signIn(email, `${email}-pw-9`), id: invited.operatorId, name: `${name} ${tag}` };
  };
  const mine = () => `${V}/partner/me/payout-key`;
  const pay = () => `${V}/entities/${partnerId}/payment-account`;
  const seen = async (who: Staff) => (await http().get(pay()).set(who.token).expect(200)).body.account;
  const bell = async () => ((await http().get(`${V}/notifications/inbox`).set(partner).expect(200)).body.items as Array<{ title: string; body: string }>).map((n) => n.title).join(' | ');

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
    staff.mo = await aStaff('Mo', ['money'], ['BG']);
    staff.lee = await aStaff('Lee', ['money'], ['BG']);
    staff.vera = await aStaff('Vera', ['vetting'], ['BG']);
    staff.uma = await aStaff('Uma', ['money'], ['UG']);
    partnerId = app.get(EntityService).createCompany({ kind: 'partner', jurisdiction: 'BG', name: `Sofia Parcels ${tag}` }, 'Ada').entityId;
    await http().put(`${V}/entities/${partnerId}/partner-contact`).set(asks).send({ leadId: staff.vera.id }).expect(200);
    const phone = `+35988${Math.random().toString().slice(2, 9)}`;
    theirs = phone;
    const owner = app.get(PersonService).ensurePerson(phone);
    const members = app.get(PartnerMemberService);
    members.accept(owner.personDid, members.invite(partnerId, { phone, name: 'Ivana' }, 'Ada').memberId);
    partner = bearer(members.session(owner.personDid, partnerId).token.access_token);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('the partner puts it in itself: kept, never read back, and told to everybody there', async () => {
    expect((await http().get(mine()).set(partner).expect(200)).body).toMatchObject({ asked: true, provider: 'revolut', state: 'none', publicKey: expect.stringContaining('BEGIN PUBLIC KEY') });
    expect((await http().post(mine()).set(partner).send({ key: 'too short', test: false })).status).toBe(400);
    const put = (await http().post(mine()).set(partner).send({ key: `practice-${IBAN}`, test: false }).expect(201)).body;
    expect(put).toMatchObject({ state: 'waits', ends: '5678', opensEnds: '5678', by: 'Ivana' });
    expect(JSON.stringify(put)).not.toContain(IBAN);
    expect(await bell()).toContain('a payment key was put in');
    // Nothing real moves before it is switched on; whoever switches it on reads what its own account holds, not the stand-in's.
    expect((await http().get(`${V}/partner/me/money`).set(partner).expect(200)).body).toMatchObject({ test: true, balance: 0 });
    expect(await seen(staff.mo)).toMatchObject({ waitingHolds: 1000, payoutBalance: 0 });
    await http().post(mine()).set(staff.mo.token).send({ key: `practice-${IBAN}`, test: false }).expect(403);
  });

  it('staff who keep the money of its country read whose it is and what it opens; its account given and confirmed, that it is the same', async () => {
    await http().get(pay()).set(staff.uma.token).expect(404);
    const at = await seen(staff.mo);
    expect(at).toMatchObject({ keyEnds: '5678', keyFrom: 'partner', keyBy: 'Ivana', opensEnds: '5678', opensSame: 'unknown' });
    expect(at).not.toHaveProperty('keyMine');
    const given = (await http().post(`${V}/partner/me/bank/account`).set(partner).send({ bankName: 'Revolut Business', holder: 'Sofia Parcels', number: IBAN, letter: pdfDataUrl(`letter:${tag}`), agreed: true, signedName: 'Ivana Dimitrova', signedPhone: theirs, terms: '2027-01-01' }).expect(201)).body;
    expect(given.account.waiting.ends).toBe('5678');
    const bank = `${V}/entities/${partnerId}/partner-bank`;
    const page = (await http().get(bank).set(staff.mo.token).expect(200)).body;
    expect(page.colleagues.map((p: { name: string }) => p.name)).toContain(staff.lee.name);
    expect(page.colleagues.map((p: { name: string }) => p.name)).not.toContain(staff.mo.name);
    for (const who of [staff.mo, staff.lee]) await http().post(`${bank}/decision`).set(who.token).send({ accountId: page.account.waiting.accountId, right: true }).expect(200);
    expect(await seen(staff.mo)).toMatchObject({ opensSame: 'yes' });
  });

  it('one that a member of staff puts in is switched on by somebody else; the partner has a notice', async () => {
    const put = (await http().post(`${pay()}/key`).set(staff.mo.token).send({ key: `practice-${IBAN}`, test: false }).expect(201)).body;
    expect(put).toMatchObject({ keyFrom: 'staff', keyMine: true });
    expect((await http().post(`${pay()}/live`).set(staff.mo.token)).status).toBeGreaterThanOrEqual(400);
    await http().post(`${pay()}/live`).set(staff.uma.token).expect(404);
    expect((await http().post(`${pay()}/live`).set(staff.lee.token).expect(201)).body).toMatchObject({ liveBy: staff.lee.name });
    const own = (await http().get(mine()).set(partner).expect(200)).body;
    expect(own).toMatchObject({ state: 'live', byStaff: true });
    // Its page "Money" says what the account holds that pays them now, and no longer calls it test money.
    expect((await http().get(`${V}/partner/me/money`).set(partner).expect(200)).body).toMatchObject({ test: false, balance: 1000 });
    // Who of ours put it in or switched it on is not the partner's to read.
    expect(JSON.stringify(own)).not.toMatch(new RegExp(`${staff.mo.name}|${staff.lee.name}`));
    expect(await bell()).toContain('now paid from your account');
  });

  it('a newer one waits beside the one in use, says that it opens another account, and either side takes it away', async () => {
    expect((await http().post(mine()).set(partner).send({ key: `practice-${OTHER}`, test: false }).expect(201)).body).toMatchObject({ state: 'live', ends: '5678', nextEnds: '6789' });
    expect(await seen(staff.lee)).toMatchObject({ keyEnds: '5678', liveBy: staff.lee.name, next: { ends: '6789', by: 'Ivana', from: 'partner', opensSame: 'no' } });
    const row = (await http().get(`${V}/partner-accounts`).set(staff.lee.token).expect(200)).body.items.find((r: { entityId: string }) => r.entityId === partnerId);
    expect(row).toMatchObject({ keyWaits: true });
    expect((await http().delete(`${pay()}/key?next=1`).set(staff.lee.token).expect(200)).body).not.toHaveProperty('next');
    expect((await http().delete(mine()).set(partner).expect(200)).body).toMatchObject({ state: 'none' });
    expect((await http().delete(mine()).set(partner)).status).toBeGreaterThanOrEqual(400);
    expect(await bell()).toContain('the payment key was taken away');
  });

  it('its contact reads the same in its app and changes nothing there', async () => {
    const { code } = (await http().post(`${V}/entities/${partnerId}/partner-look`).set(staff.vera.token).send({}).expect(201)).body;
    const as = bearer((await http().post(`${V}/partner/look`).send({ code }).expect(201)).body.token.access_token);
    expect((await http().get(mine()).set(as).expect(200)).body).toMatchObject({ asked: true, state: 'none' });
    expect((await http().post(mine()).set(as).send({ key: `practice-${IBAN}`, test: false })).status).toBe(403);
    expect((await http().delete(mine()).set(as)).status).toBe(403);
  });
});
