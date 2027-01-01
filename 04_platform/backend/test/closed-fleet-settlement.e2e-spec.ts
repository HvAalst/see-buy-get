import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { BooksService } from '../src/foundation/books/books.service';
import { ACCOUNT_CODES } from '../src/foundation/books/books.types';
import { EntityService } from '../src/foundation/entity/entity.service';
import { PayoutService } from '../src/foundation/payouts/payout.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { NotificationService } from '../src/modules/pudo/notification.service';

/**
 * 2026-12-09 — A CLOSED FLEET'S FINAL SETTLEMENT, BY HAND, OVER THE WIRE (w4-fleet 1 and 2). Through the booted application, with
 * staff signed in as themselves: the list of closed fleets still owed, searched and paged and kept to the reader's countries; proposed
 * by one with why, refused to the same one as approver, approved by another and paid once through the payout rail; a second approval
 * does nothing; the fleet's staff history says who and why; the fleet's bell says what, never who. A destination of the fleet's own
 * on record is stood in for by a destinations source registered as the payout-number service registers its own.
 */
describe('a closed fleet’s final settlement by hand, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let ke = '';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
  const person = (name: string, countries?: string[], roles = ALL) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles, ...(countries ? { countries } : {}) });
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
  const tokenOf = (link: string) => link.split('#welcome=')[1];
  const paidTo = new Set<string>();
  let first: { authorization: string };
  let second: { authorization: string };
  let zara: { authorization: string };
  let support: { authorization: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    ke = app.get(EntityService).requireForJurisdiction('KE').entityId;
    app.get(BooksService).post({ entityId: ke, kind: 'top-up', ref: 'funding', lines: [{ code: ACCOUNT_CODES.CASH_CUSTODY, amount: 500_000 }, { code: ACCOUNT_CODES.DEPOSIT_AGENT, counterparty: 'did:glos:shop', amount: -500_000 }] });
    app.get(PayoutService).registerDestinations({ of: (did) => (paidTo.has(did) ? { numberId: `num-${did}`, masked: '254712***678' } : undefined), full: () => '254712345678' });

    // Staff, each signed in as themselves: one of every country, a second of every country, one of Zambia only, and one without money.
    const setupKey = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const one = person('first');
    const made = (await http().post('/v1/sbg/operators').set(bearer(setupKey)).send(one).expect(201)).body;
    const firstToken = await signIn(one.email, made.temporaryPassword);
    const join = async (who: ReturnType<typeof person>, approver: string) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(bearer(firstToken)).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(bearer(approver)).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: tokenOf(invited.link), code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return signIn(who.email, `${who.email}-pw-9`);
    };
    const secondToken = await join(person('second', ['*']), setupKey);
    first = bearer(firstToken);
    second = bearer(secondToken);
    zara = bearer(await join(person('zara', ['ZM']), secondToken));
    support = bearer(await join(person('vera', ['*'], ['support']), secondToken));
  });

  afterAll(async () => {
    await app?.close();
  });

  /** A Kenyan fleet that did work, was not paid for it, and closed its account; with a payout destination of its own unless said. */
  async function aClosedFleet(owed: number, opts: { destination?: boolean; closed?: boolean } = {}): Promise<{ did: string; company: string; office: { authorization: string } }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const company = `Final Haulage ${tag}-${n}`;
    const m = managers.register({
      companyName: company, contactPhone: `+2548${n}7`, contactEmail: `final-${n}@example.com`, ownerFullName: 'F F', ownerNationalId: `MGR-FIN-${n}`, location: { lat: -1.2, lng: 36.8 }, jurisdiction: 'KE',
      requirements: { businessRegistrationNo: `BRN-FIN-${n}`, transportOperatorLicence: `TOL-FIN-${n}`, taxId: `TAX-FIN-${n}` },
    } as never);
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    const office = (await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    app.get(BooksService).post({ entityId: ke, kind: 'driver-payout', ref: m.did, lines: [{ code: ACCOUNT_CODES.EXPENSE_PROVIDER_FEES, amount: owed }, { code: ACCOUNT_CODES.PAYABLE_PROVIDER, counterparty: m.did, amount: -owed }] });
    if (opts.destination !== false) paidTo.add(m.did);
    if (opts.closed !== false) managers.forgetOwner(m.did);
    return { did: m.did, company, office: bearer(office) };
  }

  const held = async (who: { authorization: string }, query: Record<string, string | number> = {}) =>
    (await http().get('/v1/sbg/closed-fleets/held').query(query).set(who).expect(200)).body as { items: Array<Record<string, unknown> & { fleetDid: string; settlement?: Record<string, unknown> }>; total: number };
  const propose = (who: { authorization: string }, did: string, body: Record<string, unknown>) => http().post(`/v1/sbg/closed-fleets/${did}/final-settlement`).set(who).send(body);
  const approve = (who: { authorization: string }, did: string, settlementId: string) => http().post(`/v1/sbg/closed-fleets/${did}/final-settlement/approve`).set(who).send({ settlementId });
  const decline = (who: { authorization: string }, did: string, settlementId: string, reason: string) => http().post(`/v1/sbg/closed-fleets/${did}/final-settlement/decline`).set(who).send({ settlementId, reason });

  it('lists the closed fleets still owed — searched, paged, of the reader’s countries, for staff who keep the money', async () => {
    const f = await aClosedFleet(12_500);
    const mine = await held(first, { q: f.company });
    expect(mine.total).toBe(1);
    expect(mine.items[0]).toMatchObject({ fleetDid: f.did, company: f.company, country: 'KE', amount: 12_500, currency: 'KES', closedSince: expect.any(String) });
    expect((await held(first, { q: `nobody-${tag}` })).total).toBe(0);
    const paged = await held(first, { limit: 1 });
    expect(paged.items).toHaveLength(1);
    expect(paged.total).toBeGreaterThanOrEqual(1);
    // Another country's colleague reads none of it, and its fleet answers as one that does not exist.
    expect((await held(zara, { q: f.company })).total).toBe(0);
    await propose(zara, f.did, { reason: 'Closed' }).expect(404);
    // Staff without the money role, and anybody not staff, are refused.
    await http().get('/v1/sbg/closed-fleets/held').set(support).expect(403);
    await http().get('/v1/sbg/closed-fleets/held').set(f.office).expect(403);
    await propose(f.office, f.did, { reason: 'Pay me' }).expect(403);
  });

  it('is proposed by one with why, approved by another, paid once, and kept in the fleet’s history; the fleet told without a name', async () => {
    const f = await aClosedFleet(12_500);
    await propose(first, f.did, {}).expect(400);
    const proposed = (await propose(first, f.did, { reason: 'Account closed; its last week of trips' }).expect(201)).body;
    expect(proposed).toMatchObject({ status: 'proposed', amount: 12_500, currency: 'KES', proposedBy: `first ${tag}`, mine: true });
    await propose(second, f.did, { reason: 'Again' }).expect(409);

    // The one who proposed it can never approve it.
    expect((await approve(first, f.did, proposed.settlementId).expect(409)).body.detail).toMatch(/second member of staff/);
    const approved = (await approve(second, f.did, proposed.settlementId).expect(201)).body;
    expect(approved).toMatchObject({ status: 'approved', approvedBy: `second ${tag}`, payoutId: expect.any(String), payoutStatus: 'submitted', mine: false });
    // A second approval does nothing.
    expect((await approve(second, f.did, proposed.settlementId).expect(201)).body.payoutId).toBe(approved.payoutId);
    const payouts = app.get(PayoutService).list({ payeeDid: f.did });
    expect(payouts).toHaveLength(1);
    expect(payouts[0]).toMatchObject({ finalSettlementId: proposed.settlementId, requestedBy: { name: `first ${tag}` }, approvedBy: { name: `second ${tag}` } });

    // Paid by the rail: the books move once, and it is no longer held.
    await http().post(`/v1/sbg/payouts/${approved.payoutId}/settle`).set(second).send({}).expect(201);
    expect(app.get(BooksService).journal({ entityId: ke, ref: approved.payoutId })).toHaveLength(1);
    expect((await held(first, { q: f.company })).total).toBe(0);

    const history = (await http().get(`/v1/sbg/fleet/managers/${f.did}/staff-history`).set(first).expect(200)).body.items as Array<Record<string, unknown>>;
    expect(history.filter((s) => s.act === 'finalSettlement')).toEqual([
      expect.objectContaining({ by: `second ${tag}`, proposedBy: `first ${tag}`, reason: 'Account closed; its last week of trips', amount: 12_500, currency: 'KES', payoutId: approved.payoutId }),
    ]);
    const bell = JSON.stringify(app.get(NotificationService).inboxFor(f.did));
    expect(bell).toContain(`${f.company}: your final settlement is on its way`);
    expect(bell).not.toContain(`first ${tag}`);
    expect(bell).not.toContain(`second ${tag}`);
  });

  it('refuses before it writes: an active fleet, no destination on record, and a declined one', async () => {
    const active = await aClosedFleet(900, { closed: false });
    expect((await propose(first, active.did, { reason: 'Pay now' }).expect(400)).body.detail).toMatch(/has not closed its account/);
    const nowhere = await aClosedFleet(700, { destination: false });
    expect((await propose(first, nowhere.did, { reason: 'Closed' }).expect(400)).body.detail).toMatch(/No payout destination is on record/);
    expect((await held(first, { q: nowhere.company })).items[0].settlement).toBeUndefined();

    const f = await aClosedFleet(500);
    const proposed = (await propose(second, f.did, { reason: 'Closed' }).expect(201)).body;
    await decline(first, f.did, proposed.settlementId, '').expect(400);
    expect((await decline(first, f.did, proposed.settlementId, 'Wrong week').expect(201)).body).toMatchObject({ status: 'declined', declinedBy: `first ${tag}` });
    await approve(first, f.did, proposed.settlementId).expect(400);
    expect(app.get(PayoutService).list({ payeeDid: f.did })).toEqual([]);
    // The morning run never pays a closed fleet.
    const run = (await http().post(`/v1/sbg/entities/${ke}/payouts/run`).set(first).send({}).expect(201)).body as { raised: Array<{ payeeDid: string }> };
    expect(run.raised.map((p) => p.payeeDid)).not.toContain(f.did);
  });
});
