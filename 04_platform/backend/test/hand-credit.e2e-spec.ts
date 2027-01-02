import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AGREED } from './agreed';
import { CONTENTS_PNG } from './content-photo';
import { staffOnboardsShop } from './staff-onboards-a-shop';

type Auth = Record<string, string>;

/**
 * 2027-01-01 — MONEY CREDITED ON OUR WORD, OVER THE WIRE (hand-credit.types.ts): staff who work with money, in the countries whose money it is,
 * step by step and by two of them where it has to be; the shop that paid is credited and told, and its own request waits no more. The rules
 * themselves: src/modules/pudo/hand-credit.spec.ts.
 */
describe('money credited on our word — over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string): Auth => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;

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

  it('a payment with a slip in its reference, one that two people name, one taken back, and one that goes back to whoever paid', async () => {
    const setup = bearer((await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string);
    const amina = { email: `amina-${tag}@sbg.test`, name: `Amina ${tag}`, roles: ['support', 'vetting', 'money', 'admin', 'languages'] };
    const first = bearer(await signIn(amina.email, (await http().post('/v1/sbg/operators').set(setup).send(amina).expect(201)).body.temporaryPassword));
    const join = async (name: string, roles: string[], countries: string[], approver: Auth): Promise<Auth> => {
      const who = { email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles, countries };
      const asked = (await http().post('/v1/sbg/operators/proposals').set(first).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(approver).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: invited.link.split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return bearer(await signIn(who.email, `${who.email}-pw-9`));
    };
    const brian = await join('brian', ['admin', 'money'], ['*'], setup);
    const zara = await join('zara', ['money'], ['ZM'], brian);
    const sara = await join('sara', ['support'], ['*'], brian);

    const day = { open: '07:00', close: '20:00' };
    const shop = (
      await staffOnboardsShop(() => http(), first, {
        shopName: `Naming ${tag}`, zone: `ZN${tag}`, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: day },
        fullName: 'Sarah Wanjiku', nationalId: `27${tag}`, mobile: `+2547${tag}4`, deviceImei: `IMEI-HC-${tag}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      })
    ).body;
    const own = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did: shop.did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(own).send({ kind, dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${shop.did}/submit-kyc`).set(own).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${shop.did}/kyc-decision`).set(setup).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);

    const asks = async (amount: number) => (await http().post(`/v1/sbg/agents/${shop.did}/top-up`).set(own).send({ amount }).expect(201)).body as { fundingId: string; reference: string };
    /** It came, and its reference named nobody. */
    const came = async (from: { fundingId: string }, receipt: string, amount: number, reference: string) => {
      await http().post(`/v1/rails/funding/${from.fundingId}/simulate`).set(setup).send({ providerRef: receipt, amount, reference }).expect(201);
      const mine = (await http().get('/v1/sbg/hand-credits').set(first).expect(200)).body.items as Array<{ id: string; amount: number; reference?: string }>;
      return mine.find((u) => u.amount === amount && (u.reference ?? '') === reference)!;
    };
    const funding = async () => (await http().get(`/v1/sbg/agents/${shop.did}/funding`).set(own).expect(200)).body as { items: Array<{ fundingId: string; status: string }> };

    // 1. A slip of the thumb in their own reference, and the very sum they asked to pay.
    const asked = await asks(401);
    const slip = `${asked.reference.slice(0, -1)}${asked.reference.endsWith('A') ? 'B' : 'A'}`;
    const one = await came(asked, `RJA${tag}`, 401, slip);
    const at = `/v1/sbg/hand-credits/${one.id}`;
    const sheet = (await http().get(at).set(first).expect(200)).body;
    expect(sheet.likely[0]).toMatchObject({ id: shop.did, fundingId: asked.fundingId, signsApart: 1, sameSum: true, callHeld: true });
    expect(JSON.stringify(sheet)).not.toContain(`RJA${tag}`);
    // Who may: staff who work with money, where that money is paid.
    await http().get(at).set(sara).expect(403);
    await http().get(at).set(own).expect(403);
    expect([403, 404]).toContain((await http().get(at).set(zara)).status);
    expect((await http().get('/v1/sbg/hand-credits').set(zara).expect(200)).body.items).toEqual([]);
    expect((await http().get(`${at}/reach`).query({ shop: shop.did }).set(first).expect(200)).body).toMatchObject({ held: true });
    expect((await http().post(`${at}/receipt`).set(first).send({ receipt: 'RJB0000000' }).expect(200)).body).toEqual({ same: false });
    expect((await http().post(`${at}/receipt`).set(first).send({ receipt: `rja ${tag}` }).expect(200)).body).toEqual({ same: true });
    const near = { kind: 'agent', payee: shop.did, fundingId: asked.fundingId, proof: 'near' };
    expect((await http().post(`${at}/credit`).set(first).send(near).expect(200)).body).toMatchObject({ state: 'credited' });
    expect((await funding()).items.find((f) => f.fundingId === asked.fundingId)?.status).toBe('confirmed');
    await http().post(`${at}/credit`).set(first).send(near).expect(400);
    // “It came back” would take it from the shop and lose the payment: it is taken back where it was named.
    await http().post(`/v1/rails/funding/${asked.fundingId}/reverse`).set(setup).send({ reason: 'it came back' }).expect(400);

    // 2. A word of somebody: two of us.
    const again = await asks(402);
    const two = await came(again, `RJC${tag}`, 402, '');
    const there = `/v1/sbg/hand-credits/${two.id}`;
    expect((await http().get(`${there}/find`).query({ q: `Naming ${tag}` }).set(first).expect(200)).body.items).toEqual([expect.objectContaining({ kind: 'agent', id: shop.did })]);
    await http().post(`${there}/credit`).set(first).send({ kind: 'agent', payee: shop.did, proof: 'word' }).expect(400);
    const waits = (await http().post(`${there}/credit`).set(first).send({ kind: 'agent', payee: shop.did, fundingId: again.fundingId, proof: 'word', why: 'They showed us the message from M-Pesa on a video call.' }).expect(200)).body;
    expect(waits).toMatchObject({ state: 'waits', row: { because: ['word'] } });
    await http().post(`${there}/second`).set(first).send({ at: waits.row.at }).expect(403);
    expect((await http().post(`${there}/second`).set(brian).send({ at: waits.row.at }).expect(200)).body).toMatchObject({ state: 'credited', row: { second: `brian ${tag}` } });

    // 3. Taken back: the shop reads that it was not theirs, and the payment waits for a name again.
    expect((await http().post(`${there}/back`).set(brian).send({ reason: 'The shop next door called with the same receipt.' }).expect(200)).body).toMatchObject({ state: 'again' });
    expect((await funding()).items.find((f) => f.fundingId === again.fundingId)?.status).toBe('reversed');
    const bell = (await http().get('/v1/sbg/notifications/inbox').set(own).expect(200)).body;
    expect(JSON.stringify(bell)).toContain('by mistake: somebody else had paid it');

    // 4. Nobody's of ours: it goes back, by two.
    const back = (await http().post(`${there}/return`).set(first).send({ receipt: `RKB${tag}`, why: 'They paid us by mistake and asked for it back.' }).expect(200)).body;
    expect(back).toMatchObject({ state: 'waits', row: { because: ['back'] } });
    expect((await http().post(`${there}/second`).set(brian).send({ at: back.row.at }).expect(200)).body).toMatchObject({ state: 'returned' });
    const list = (await http().get('/v1/sbg/hand-credits').set(first).expect(200)).body;
    expect(list.items.filter((u: { id: string }) => [one.id, two.id].includes(u.id))).toEqual([]);
    expect(list.past.map((p: { id: string; state: string }) => [p.id, p.state])).toEqual(expect.arrayContaining([[one.id, 'credited'], [two.id, 'returned']]));

    // 4b. The shop types the number on its own receipt (own-receipt.controller.ts): in its wallet, by nobody of ours; never for it by staff.
    const fifth = await asks(405);
    await came(fifth, `RJE${tag}`, 405, '');
    const receipts = `/v1/sbg/agents/${shop.did}/receipts`;
    await http().post(receipts).set(first).send({ receipt: `RJE${tag}` }).expect(403);
    expect((await http().post(receipts).set(own).send({ receipt: `RJF${tag}` }).expect(200)).body).toMatchObject({ state: 'notYet' });
    expect(((await funding()) as unknown as { receipts: unknown[] }).receipts).toEqual([expect.objectContaining({ receipt: `RJF${tag}`, state: 'notYet' })]);
    expect((await http().post(`${receipts}/forget`).set(own).send({ receipt: `RJF${tag}` }).expect(200)).body).toEqual([]);
    expect((await http().post(receipts).set(own).send({ receipt: `rje ${tag}` }).expect(200)).body).toMatchObject({ state: 'here', found: true, amount: 405 });
    expect((await funding()).items.find((f) => f.fundingId === fifth.fundingId)?.status).toBe('confirmed');

    // 4c. A store the same, and a picture of the message beside a number nothing came for: for who works with money in its country, every look noted;
    // it is not on the statement, and the store reads what it can do.
    const store = (await http().post('/v1/sbg/vendors').send({ ...AGREED, name: `Hana ${tag}`, country: 'KE', address: 'Biashara Street 12, Nairobi', ownerPhone: `+2547${tag}7` }).expect(201)).body as { vendorId: string; secret: string };
    const hers = bearer((await http().post('/v1/sbg/vendors/login').send(store).expect(201)).body.token.access_token);
    const typing = `/v1/sbg/vendors/${store.vendorId}/receipts`;
    await came(await asks(406), `RJH${tag}`, 406, '');
    await http().post(typing).set(first).send({ receipt: `RJH${tag}` }).expect(403);
    await http().post(typing).set(own).send({ receipt: `RJH${tag}` }).expect(403);
    expect((await http().post(typing).set(hers).send({ receipt: `RJH${tag}` }).expect(200)).body).toMatchObject({ state: 'here', found: true, amount: 406 });
    expect((await http().post(typing).set(hers).send({ receipt: `RJL${tag}` }).expect(200)).body).toMatchObject({ state: 'notYet' });
    const shot = (await http().post('/v1/sbg/media').set(hers).send({ kind: 'payment_picture', dataUrl: CONTENTS_PNG }).expect(201)).body.mediaId as string;
    expect((await http().post(`${typing}/picture`).set(hers).send({ receipt: `RJL${tag}`, photoRef: shot }).expect(200)).body).toEqual([expect.objectContaining({ state: 'notYet', picture: shot })]);
    const who = `vendor~${store.vendorId}`;
    const typedRows = async (as: Auth) => ((await http().get('/v1/sbg/hand-credits').set(as).expect(200)).body.typed as Array<{ who: string }>).filter((x) => x.who === who);
    expect(await typedRows(first)).toEqual([expect.objectContaining({ kind: 'vendor', receipt: `RJL${tag}`, picture: shot })]);
    expect(await typedRows(zara)).toEqual([]);
    const door = `/v1/sbg/typed-receipts/${who}`;
    await http().get(`${door}/pictures/${shot}`).set(first).expect(200);
    for (const not of [zara, sara, own, hers]) expect((await http().get(`${door}/pictures/${shot}`).set(not)).status).toBeGreaterThanOrEqual(403);
    await http().get(`/v1/sbg/media/${shot}`).set(first).expect(404);
    await http().get(`/v1/sbg/media/${shot}`).set(hers).expect(200);
    expect((await http().post(`${door}/not-found`).set(zara).send({ receipt: `RJL${tag}`, why: 'elsewhere' })).status).toBeGreaterThanOrEqual(403);
    await http().post(`${door}/not-found`).set(first).send({ receipt: `RJL${tag}`, why: 'elsewhere' }).expect(200);
    expect(await typedRows(first)).toEqual([]);
    expect((await http().get(`/v1/sbg/vendors/${store.vendorId}/funding`).set(hers).expect(200)).body.receipts).toEqual([expect.objectContaining({ state: 'notFound', why: 'elsewhere', picture: shot })]);

    // 5. Read on a statement, above what one of us may credit alone: two of us.
    const large = await asks(900_000);
    const typed = (await http().post(`/v1/sbg/hand-credits/${large.fundingId}/statement`).set(first).send({ receipt: `BANK${tag}`, amount: 900_000 }).expect(200)).body;
    expect(typed).toMatchObject({ state: 'waits', row: { kind: 'statement', because: ['sum'] } });
    expect((await http().post(`/v1/sbg/hand-credits/${large.fundingId}/second`).set(brian).send({ at: typed.row.at }).expect(200)).body).toMatchObject({ state: 'credited' });
  });
});
