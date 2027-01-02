import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { BooksService } from '../src/foundation/books/books.service';
import { ACCOUNT_CODES } from '../src/foundation/books/books.types';
import { EntityService } from '../src/foundation/entity/entity.service';
import { PayoutService } from '../src/foundation/payouts/payout.service';
import { MorningPayoutRun } from '../src/modules/pudo/morning-payout.run';
import { WalletGateService } from '../src/modules/pudo/wallet-gate.service';
import { AGREED } from './agreed';

/**
 * 2026-12-10 — A PAYOUT IS ITS COMPANY'S COUNTRY'S, AND TAKES TWO (the coordinator, 12-10: "raising, submitting and settling a
 * payout run … each limited to staff of the payout company's own country … and the one who submits is not the one who raised").
 * Through the booted application, with named staff sign-ins: a Kenyan colleague raises Kenya's run, a second Kenyan colleague
 * sends it, and settles it; a colleague who works in Ethiopia only finds none of it — each door answers as for a record that
 * does not exist (the owner, 2026-11-01: never "it exists, and it is not yours"). The run the system raises at six is sent by
 * one colleague of that country; a partner's payouts are paid now only by staff of the partner's country.
 */
describe('a payout run is its company’s country’s, and takes two, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const tag = digits();
  const PIN = '48261';
  const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
  let operator = '';
  let ke = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = (await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token;
    ke = app.get(EntityService).requireForJurisdiction('KE').entityId;
    // Cash held in Kenya's account, so the run can cover what it owes.
    app.get(BooksService).post({
      entityId: ke,
      kind: 'top-up',
      ref: 'funding',
      lines: [
        { code: ACCOUNT_CODES.CASH_CUSTODY, amount: 50_000 },
        { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: 'did:glos:shop', amount: -50_000 },
      ],
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  /** Colleagues, made once: two of every country to let the others in, two who work in Kenya, one who works in Ethiopia. */
  let made: Promise<{ first: string; kioko: string; wanjiru: string; abebe: string }> | undefined;
  const colleagues = () => (made ??= makeColleagues());
  async function makeColleagues(): Promise<{ first: string; kioko: string; wanjiru: string; abebe: string }> {
    const person = (name: string, countries?: string[]) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles: ALL, ...(countries ? { countries } : {}) });
    const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
    const setupKey = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const firstOne = person('first');
    const account = (await http().post('/v1/sbg/operators').set(bearer(setupKey)).send(firstOne).expect(201)).body;
    const first = await signIn(firstOne.email, account.temporaryPassword);
    const join = async (who: ReturnType<typeof person>, approver: string) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(bearer(first)).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(bearer(approver)).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: String(invited.link).split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return signIn(who.email, `${who.email}-pw-9`);
    };
    const second = await join(person('second', ['*']), setupKey);
    return { first, kioko: await join(person('kioko', ['KE']), second), wanjiru: await join(person('wanjiru', ['KE']), second), abebe: await join(person('abebe', ['ET']), second) };
  }

  /** A Kenyan courier with a payout number of its own, owed `amount` by Kenya's company. */
  async function aCourierOwed(amount: number): Promise<string> {
    const phone = `+2547${digits()}1`;
    const onboarded = await http().post('/v1/sbg/drivers/onboard').set(bearer(operator)).send({ displayName: 'Otieno', fullName: 'Otieno Rider', nationalId: `ID-PC-${digits()}`, mobile: phone, licenceClasses: ['bike'], jurisdiction: 'KE' }).expect(201);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `pc${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    const token = (await http().post('/v1/sbg/drivers/session').send({ phone, pin: PIN, device: enrolled.body.device }).expect(201)).body.token.access_token as string;
    const sent = (await http().post('/v1/sbg/payout-number/code').set(bearer(token)).send({ phone: `07${digits()}2` }).expect(201)).body;
    await http().post('/v1/sbg/payout-number').set(bearer(token)).send({ code: sent.code }).expect(201);
    const did = onboarded.body.did as string;
    app.get(WalletGateService).driverPayout(did, amount);
    return did;
  }

  const notFound = (res: request.Response) => {
    expect([res.status, res.body.detail]).toEqual([404, 'Not found']);
  };

  it('raised, sent and settled by staff of the company’s own country, sent by a second person; another country’s staff find none of it', async () => {
    const { kioko, wanjiru, abebe } = await colleagues();
    const courier = await aCourierOwed(320);
    const run = (who: string) => http().post(`/v1/sbg/entities/${ke}/payouts/run`).set(bearer(who)).send({});

    // Raising Kenya's run: not by a colleague of Ethiopia — nothing raised — and by one of Kenya.
    notFound(await run(abebe));
    expect(app.get(PayoutService).list({ payeeDid: courier })).toEqual([]);
    notFound(await http().get(`/v1/sbg/entities/${ke}/payouts`).set(bearer(abebe)));
    const raised = ((await run(kioko).expect(201)).body.raised as Array<{ payeeDid: string; payoutId: string; requestedBy?: { name: string } }>).find((p) => p.payeeDid === courier)!;
    expect(raised).toMatchObject({ amount: 320, requestedBy: { name: `kioko ${tag}` } });
    expect(((await http().get(`/v1/sbg/entities/${ke}/payouts`).set(bearer(kioko)).expect(200)).body.items as Array<{ payoutId: string }>).map((p) => p.payoutId)).toContain(raised.payoutId);

    // Sending it: not by Ethiopia's colleague, not by the one who raised it; by a second colleague of Kenya.
    const submit = (who: string) => http().post(`/v1/sbg/payouts/${raised.payoutId}/submit`).set(bearer(who)).send({});
    notFound(await submit(abebe));
    const own = await submit(kioko);
    expect([own.status, own.body.code]).toEqual([409, 'CONFLICT']);
    expect(own.body.detail).toMatch(/different member of staff|second/i);
    expect(app.get(PayoutService).list({ payeeDid: courier })[0].status).toBe('requested');
    expect((await submit(wanjiru).expect(201)).body).toMatchObject({ payoutId: raised.payoutId });
    expect(app.get(PayoutService).list({ payeeDid: courier })[0]).toMatchObject({ approvedBy: { name: `wanjiru ${tag}` } });

    // Settling, failing or reversing it: none of them by Ethiopia's colleague; settled by Kenya's.
    notFound(await http().post(`/v1/sbg/payouts/${raised.payoutId}/settle`).set(bearer(abebe)).send({ providerRef: `SBX${digits()}` }));
    notFound(await http().post(`/v1/sbg/payouts/${raised.payoutId}/fail`).set(bearer(abebe)).send({ reason: 'The number did not answer' }));
    notFound(await http().post(`/v1/sbg/payouts/${raised.payoutId}/reverse`).set(bearer(abebe)).send({ reason: 'It came back' }));
    expect(app.get(PayoutService).list({ payeeDid: courier })[0].status).toBe('submitted');
    await http().post(`/v1/sbg/payouts/${raised.payoutId}/settle`).set(bearer(kioko)).send({ providerRef: `SBX${digits()}` }).expect(201);
    expect(app.get(PayoutService).list({ payeeDid: courier })[0].status).toBe('settled');
  });

  it('2027-01-02 — what became of one is said from the statement, by two of us where the money can go out again; another country’s staff find none of it', async () => {
    const { kioko, wanjiru, abebe } = await colleagues();
    const sent = async (amount: number): Promise<{ courier: string; id: string }> => {
      const courier = await aCourierOwed(amount);
      const raised = (await http().post(`/v1/sbg/entities/${ke}/payouts/run`).set(bearer(kioko)).send({}).expect(201)).body.raised as Array<{ payeeDid: string; payoutId: string }>;
      const id = raised.find((p) => p.payeeDid === courier)!.payoutId;
      await http().post(`/v1/sbg/payouts/${id}/submit`).set(bearer(wanjiru)).send({}).expect(201);
      return { courier, id };
    };
    const answer = (who: string, id: string, body: object, part = '') => http().post(`/v1/sbg/payouts/${id}/answer${part}`).set(bearer(who)).send(body);
    const status = (id: string) => app.get(PayoutService).get(id).status;
    const ref = `SJK${digits()}QP`;

    const paid = await sent(260);
    notFound(await http().get(`/v1/sbg/payouts/${paid.id}/answer`).set(bearer(abebe)));
    notFound(await answer(abebe, paid.id, { became: 'paid', ref, amount: 260 }));
    expect((await http().get(`/v1/sbg/payouts/${paid.id}/answer`).set(bearer(kioko)).expect(200)).body).toMatchObject({ payee: 'Otieno', kind: 'driver', amount: 260, status: 'submitted', raisedBy: `kioko ${tag}` });
    // The list names who each one is for.
    const listed = (await http().get(`/v1/sbg/entities/${ke}/payouts`).set(bearer(kioko)).expect(200)).body.items as Array<{ payoutId: string; payeeName?: string }>;
    expect(listed.find((p) => p.payoutId === paid.id)?.payeeName).toBe('Otieno');
    expect((await answer(kioko, paid.id, { became: 'paid', ref, amount: 2600 })).body.code).toBe('AMOUNT_INVALID');
    expect(status(paid.id)).toBe('submitted');
    expect((await answer(kioko, paid.id, { became: 'paid', ref, amount: 260 }).expect(200)).body.state).toBe('done');
    expect(status(paid.id)).toBe('settled');

    // The same number closes no other payment. This one did not go: a second person looks, and is never the first.
    const gone = await sent(270);
    expect((await answer(kioko, gone.id, { became: 'paid', ref, amount: 270 })).body.code).toBe('CONFLICT');
    const asked = (await answer(kioko, gone.id, { became: 'failed', why: 'nothing', nothingLeft: true }).expect(200)).body;
    expect([asked.state, status(gone.id)]).toEqual(['waits', 'submitted']);
    const waits = async (who: string) => ((await http().get('/v1/sbg/payout-answers').set(bearer(who)).expect(200)).body.waits as Array<{ payoutId: string }>).map((w) => w.payoutId);
    expect(await waits(wanjiru)).toContain(gone.id);
    expect(await waits(abebe)).toEqual([]);
    const at = asked.sheet.ask.at as string;
    notFound(await answer(abebe, gone.id, { at, nothingLeft: true }, '/second'));
    expect((await answer(kioko, gone.id, { at, nothingLeft: true }, '/second')).body.code).toBe('FORBIDDEN');
    expect((await answer(wanjiru, gone.id, { at, nothingLeft: true }, '/second').expect(200)).body.sheet).toMatchObject({ status: 'failed', last: { by: `kioko ${tag}`, second: `wanjiru ${tag}` } });

    // And the one that was paid came back, with a number of its own.
    const back = (await answer(wanjiru, paid.id, { became: 'back', ref: `BACK${digits()}`, amount: 260, why: 'closed' }).expect(200)).body;
    const no = (await answer(kioko, paid.id, { at: back.sheet.ask.at, why: 'notThere' }, '/not').expect(200)).body;
    expect([no.state, status(paid.id)]).toEqual(['again', 'settled']);
  });

  it('the run the system raises at six is sent by one colleague of that country — never by another country’s', async () => {
    const { kioko, abebe } = await colleagues();
    const courier = await aCourierOwed(140);
    const tomorrow = new Date(Date.now() + 86_400_000);
    const nine = Date.UTC(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth(), tomorrow.getUTCDate(), 9, 0); // 12:00 in Nairobi
    expect(app.get(MorningPayoutRun).tick(nine).map((r) => r.entityId)).toContain(ke);
    const raised = app.get(PayoutService).list({ payeeDid: courier }).find((p) => p.status === 'requested')!;
    expect(raised).toMatchObject({ amount: 140, requestedBy: { name: 'SeeBuyGet morning run' } });
    notFound(await http().post(`/v1/sbg/payouts/${raised.payoutId}/submit`).set(bearer(abebe)).send({}));
    await http().post(`/v1/sbg/payouts/${raised.payoutId}/submit`).set(bearer(kioko)).send({}).expect(201);
    await http().post(`/v1/sbg/payouts/${raised.payoutId}/settle`).set(bearer(kioko)).send({ providerRef: `SBX${digits()}` }).expect(201);
  });

  it('a partner’s payouts to its hands are read and paid now only by staff of the partner’s country', async () => {
    const { first, kioko, abebe } = await colleagues();
    const partner = (await http().post('/v1/sbg/entities').set(bearer(first)).send({ kind: 'partner', jurisdiction: 'KE', name: `Kilima Couriers ${tag}` }).expect(201)).body as { entityId: string };
    notFound(await http().get(`/v1/sbg/entities/${partner.entityId}/partner-payouts`).set(bearer(abebe)));
    notFound(await http().post(`/v1/sbg/entities/${partner.entityId}/partner-payouts/run`).set(bearer(abebe)).send({}));
    await http().get(`/v1/sbg/entities/${partner.entityId}/partner-payouts`).set(bearer(kioko)).expect(200);
    const paid = await http().post(`/v1/sbg/entities/${partner.entityId}/partner-payouts/run`).set(bearer(kioko)).send({});
    // Past the country: the door's own answer (paid now, or why it cannot be), never "Not found".
    expect(paid.body.detail).not.toBe('Not found');
    expect(paid.status).not.toBe(404);
  });
});
