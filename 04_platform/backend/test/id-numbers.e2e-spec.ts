import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PresenceService } from '../src/foundation/presence/presence.service';
import { AGREED } from './agreed';

/**
 * 2026-12-05 — A DUTCH ID NUMBER IS THE CARD'S OWN, NEVER THE BSN, OVER THE WIRE (the owner: "In the Netherlands it is
 * recommended not to share bsn as it is used for identity fraud"). Every door that takes an ID number answers a number
 * shaped like a BSN the same way (INVALID_INPUT, params.bsn), and every door carries "this is the number of a card or
 * passport from another country" through to the check: a body that dropped it would refuse a foreign card's nine digits
 * for ever, and the services' own tests would never see it.
 */
describe('a Dutch ID number is never the BSN, at every door, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let staff: { authorization: string };
  const tag = Math.random().toString(36).slice(2, 8);
  let seq = 0;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  /** Shaped like a BSN (the eleven-test passes): refused in the Netherlands unless said to be another country's card. */
  const BSN = '111222333';
  const BSN_2 = '123456782';
  const card = () => `NX${digits()}`;
  const kenyan = () => `+2547${digits()}${(seq += 1) % 10}`;
  const dutch = () => `+316${digits()}${(seq += 1) % 10}`;
  const PNG = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`id-numbers:${tag}`)]).toString('base64')}`;
  /** The refusal every door gives, naming the field it was typed in. */
  const bsnRefused = (field: string) => ({ code: 'INVALID_INPUT', params: { field, bsn: true } });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    // The Netherlands takes sign-ups, as where we only match.
    app.get(PresenceService).set({ jurisdiction: 'NL', level: 'matched' });
    staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  async function aVerifiedNumber(phone: string): Promise<string> {
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    return phone;
  }
  /** A person with a PIN who drives in the Netherlands, registered with a card's own number. */
  async function aDutchDriver(nationalId: string): Promise<{ phone: string; token: { authorization: string }; did: string }> {
    const phone = await aVerifiedNumber(kenyan());
    const email = `bsn-${tag}-${(seq += 1)}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201);
    const driver = await http().post('/v1/sbg/drivers/onboard').set(staff).send({ displayName: `Daan ${seq}`, fullName: `Daan de Vries ${seq}`, nationalId, mobile: phone, licenceClasses: ['bike'], jurisdiction: 'NL' });
    expect({ status: driver.status, refused: driver.status === 201 ? undefined : driver.body }).toEqual({ status: 201, refused: undefined });
    return { phone, token: bearer(enrolled.body.token.access_token), did: driver.body.did };
  }
  const upload = async (who: { authorization: string }, kind: string) =>
    (await http().post('/v1/sbg/media').set(who).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${tag}:${digits()}`)]).toString('base64')}`, ...(kind === 'avatar' ? { thumbDataUrl: PNG } : {}) }).expect(201)).body.mediaId as string;

  it('says where, to anybody, before any sign-in', async () => {
    expect((await http().get('/v1/sbg/national-rules/asked').expect(200)).body.noBsn).toEqual(['NL']);
  });

  it('a courier staff register in the Netherlands, and the number staff read off the ID sent with their badge photo', async () => {
    const onboard = (nationalId: string, more: Record<string, unknown> = {}) =>
      http().post('/v1/sbg/drivers/onboard').set(staff).send({ displayName: `Bram ${seq}`, fullName: `Bram Bakker ${seq}`, nationalId, mobile: dutch(), licenceClasses: ['bike'], jurisdiction: 'NL', ...more });
    expect((await onboard(BSN).expect(400)).body).toMatchObject(bsnRefused('nationalId'));
    // Said to be another country's card: the body carries it to the check, and it is taken.
    await onboard(BSN_2, { foreignDocument: true }).expect(201);
    const number = card();
    const courier = (await onboard(number).expect(201)).body as { did: string };
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: courier.did, type: 'client_credentials' }).expect(201)).body.access_token);
    // Their own record, and staff's queue, say where they work: a photo of an ID is asked under that country's law.
    expect((await http().get(`/v1/sbg/fleet/drivers/${courier.did}`).set(token).expect(200)).body.workCountry).toBe('NL');
    await http().post(`/v1/sbg/fleet/drivers/${courier.did}/badge-photo`).set(token).send({ photoRef: await upload(token, 'avatar'), idPhotoRef: await upload(token, 'kyc_id') }).expect(201);
    const queue = (await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body.items as Array<{ did: string; workCountry?: string }>;
    expect(queue.find((r) => r.did === courier.did)).toMatchObject({ workCountry: 'NL' });

    const decide = (body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${courier.did}/badge-photo-decision`).set(staff).send(body);
    expect((await decide({ accepted: true, idNumber: BSN }).expect(400)).body).toMatchObject(bsnRefused('idNumber'));
    // Said to be another country's card, it is compared, and it is not this driver's: refused as such, not as a BSN.
    const foreign = (await decide({ accepted: true, idNumber: BSN, foreignDocument: true }).expect(400)).body;
    expect(foreign).toMatchObject({ code: 'INVALID_INPUT', params: { field: 'idNumber' } });
    expect(foreign.params.bsn).toBeUndefined();
    await decide({ accepted: true, idNumber: number }).expect(201);
  });

  it('a fleet in the Netherlands: its owner’s number, typed by staff or by the owner signing the fleet up', async () => {
    const u = digits();
    const fleet = (ownerNationalId: string, more: Record<string, unknown> = {}) =>
      http().post('/v1/sbg/fleet/managers').set(staff).send({
        companyName: `Polder Transport ${u}-${(seq += 1)}`, jurisdiction: 'NL', contactPhone: dutch(), ownerFullName: 'Pieter Polder', ownerNationalId, location: { lat: 52.37, lng: 4.9 },
        requirements: { businessRegistrationNo: `KVK-${u}-${seq}`, transportOperatorLicence: `NIWO-${u}-${seq}`, taxId: `NL-BTW-${u}-${seq}` }, ...more,
      });
    expect((await fleet(BSN).expect(400)).body).toMatchObject(bsnRefused('ownerNationalId'));
    await fleet(BSN, { ownerForeignDocument: true }).expect(201);
    await fleet(card()).expect(201);

    // The owner signs the fleet up themselves, signed in as themselves.
    const phone = await aVerifiedNumber(kenyan());
    const email = `bsn-fleet-${tag}-${(seq += 1)}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const owner = bearer((await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token);
    const papers = { businessRegCertRef: await upload(owner, 'kyc_registration'), operatorLicenceRef: await upload(owner, 'kyc_licence'), ownerIdRef: await upload(owner, 'kyc_id'), proofOfAddressRef: await upload(owner, 'kyc_address') };
    const signUp = (ownerNationalId: string, more: Record<string, unknown> = {}) =>
      http().post('/v1/sbg/fleet/signups').set(owner).send({
        phone, companyName: `Grachten ${u} Logistiek`, jurisdiction: 'nl', contactEmail: `office-${tag}-${u}@grachten.example`, ownerFullName: 'Sanne Grachten', ownerNationalId,
        depotAddress: 'Havenweg 1, Amsterdam', location: { lat: 52.38, lng: 4.9 }, requirements: { businessRegistrationNo: `KVK-S-${u}`, transportOperatorLicence: `NIWO-S-${u}`, taxId: `NL-S-${u}` }, papers, ...more,
      });
    expect((await signUp(BSN).expect(400)).body).toMatchObject(bsnRefused('ownerNationalId'));
    const said = await signUp(BSN, { ownerForeignDocument: true });
    expect({ status: said.status, refused: said.status === 201 ? undefined : said.body }).toEqual({ status: 201, refused: undefined });
  });

  it('an account moved off a Dutch number: the same answer whether or not it has an account', async () => {
    const ask = (more: Record<string, unknown>) => http().post('/v1/sbg/identity/move-requests').send({ oldPhone: dutch(), ...more });
    expect((await ask({ newPhone: await aVerifiedNumber(kenyan()), nationalId: BSN }).expect(400)).body).toMatchObject(bsnRefused('nationalId'));
    expect((await ask({ newPhone: await aVerifiedNumber(kenyan()), nationalId: BSN, foreignDocument: true }).expect(201)).body.reference).toBeDefined();
  });

  it('an ID dispute: opened from a Dutch number, the holder’s own number, and the card staff read', async () => {
    // Opened from a Dutch number: a BSN is never looked up; said to be another country's, it is, and nobody holds it.
    const stranger = await aVerifiedNumber(dutch());
    expect((await http().post('/v1/sbg/identity/id-disputes').send({ register: 'driver', nationalId: BSN, phone: stranger }).expect(400)).body).toMatchObject(bsnRefused('nationalId'));
    await http().post('/v1/sbg/identity/id-disputes').send({ register: 'driver', nationalId: BSN, phone: stranger, foreignDocument: true }).expect(404);

    // A driver in the Netherlands says the number on their record is not theirs: never a BSN in its place. Said to be
    // another country's card, it gets past that check to the next answer (there is nothing of theirs to end).
    const holderNumber = card();
    const holder = await aDutchDriver(holderNumber);
    const own = (more: Record<string, unknown>) => http().post('/v1/sbg/account/id-disputes/own-id').set(holder.token).send({ nationalId: BSN, ...more });
    expect((await own({}).expect(400)).body).toMatchObject(bsnRefused('nationalId'));
    expect((await own({ foreignDocument: true }).expect(400)).body.params?.bsn).toBeUndefined();

    // Somebody opens a dispute over the holder's card number, both send their photos, and staff read the cards.
    const claimant = await aVerifiedNumber(dutch());
    const opened = (await http().post('/v1/sbg/identity/id-disputes').send({ register: 'driver', nationalId: holderNumber, phone: claimant }).expect(201)).body as { reference: string };
    const sendAll = async (reference: string) => {
      for (const which of ['face', 'front', 'back']) await http().post('/v1/sbg/identity/id-disputes/photo').send({ reference, which, dataUrl: PNG }).expect(200);
      return (await http().post('/v1/sbg/identity/id-disputes/send').send({ reference }).expect(200)).body;
    };
    await sendAll(opened.reference);
    const mine = (await http().get('/v1/sbg/account/me').set(holder.token).expect(200)).body.idDispute as { reference: string };
    expect(await sendAll(mine.reference)).toMatchObject({ side: 'holder', state: 'ready' });
    // Each side's own page asks under its own country: the claimant's phone, the holder's registration.
    const status = async (reference: string) => (await http().post('/v1/sbg/identity/id-disputes/status').send({ reference }).expect(200)).body;
    expect((await status(opened.reference)).idCountry).toBe('NL');
    expect((await status(mine.reference)).idCountry).toBe('NL');
    const rows = (await http().get('/v1/sbg/id-disputes').set(staff).expect(200)).body.items as Array<{ reference: string; disputeId: string }>;
    const disputeId = rows.find((d) => d.reference === opened.reference)!.disputeId;
    const read = (more: Record<string, unknown>) => http().post(`/v1/sbg/id-disputes/${disputeId}/card`).set(staff).send({ side: 'holder', number: BSN, by: 'Amina Otieno', ...more });
    expect((await read({}).expect(400)).body).toMatchObject(bsnRefused('number'));
    expect((await read({ foreignDocument: true }).expect(200)).body.holder.card).toBe('differs');
  });
});
