import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MediaService } from '../src/modules/pudo/media.service';
import { AGREED } from './agreed';

/**
 * 2026-12-14 — EACH PICTURE STAFF DECIDE ON, THROUGH ITS OWN RECORD'S DOOR (least privilege; staff-papers.controller.ts). The general
 * media door opened every picture to staff who work in every country, of any role, and to no other member of staff: a vetter of one
 * country saw every hub's, driver's and rider's papers as missing, and anybody of staff who works everywhere could open an ID photo
 * whose id they knew. Now a hub's, a driver's (and a rider's) and a fleet's papers open for staff who check papers in the record's own
 * country, only while they wait for a decision — as a joining shop's do (shop-papers-vetting.e2e-spec.ts) — each look kept in "What
 * staff opened"; an ID photo never opens for staff through the general door; and a refused application's papers are all deleted.
 */
describe('papers through their own record’s door, read by staff who check papers in its country, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let seq = 0;
  const person = (name: string, roles: string[], countries: string[]) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles, countries });
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
  const tokenOf = (link: string) => link.split('#welcome=')[1];
  /** A photograph uploaded by whoever holds `token`: its id. */
  const photo = async (token: Record<string, string>, kind: string) =>
    (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${digits()}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;

  let setupKey: Record<string, string>;
  let first: Record<string, string>;
  let vera: Record<string, string>;
  let zola: Record<string, string>;
  let sam: Record<string, string>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    setupKey = bearer((await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string);
    const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
    const firstOne = person('first', ALL, ['*']);
    const made = (await http().post('/v1/sbg/operators').set(setupKey).send(firstOne).expect(201)).body;
    first = bearer(await signIn(firstOne.email, made.temporaryPassword));
    const join = async (who: ReturnType<typeof person>, approver: Record<string, string>) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(first).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(approver).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: tokenOf(invited.link), code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return bearer(await signIn(who.email, `${who.email}-pw-9`));
    };
    // A second who works everywhere; then a vetter in Kenya, one in Zambia, and a Kenyan colleague who answers people (support).
    const second = await join(person('second', ALL, ['*']), setupKey);
    vera = await join(person('vera', ['vetting'], ['KE']), second);
    zola = await join(person('zola', ['vetting'], ['ZM']), second);
    sam = await join(person('sam', ['support'], ['KE']), second);
  });

  afterAll(async () => {
    await app?.close();
  });

  /** What staff opened, in Kenya: the look of `byName` at `record`, and the countries it was kept with. */
  const lookOf = async (byName: string, record: string) =>
    ((await http().get('/v1/sbg/staff-reads').query({ country: 'KE' }).set(first).expect(200)).body.items as Array<{ byName: string; record: string; countries?: string[] }>).find((r) => r.byName === byName && r.record === record);

  it('a hub’s papers: its country’s vetter reads them while they wait; not Zambia’s, not support, not the hub; all deleted at a refusal', async () => {
    const u = digits();
    const phone = `+2547${u}5`;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const signed = (
      await http()
        .post('/v1/sbg/auth/signup')
        .send({ ...AGREED, role: 'mdp', email: `ghala.doors.${u}@depot.example`, password: 'mabati-na-misumari-4', phone, profile: { mdp: { name: `Ghala ${u}`, zones: [`PD${u}`], country: 'KE', location: { lat: -1.3, lng: 36.9 } } } })
        .expect(201)
    ).body;
    const hub = bearer(signed.token.access_token as string);
    const mdpId = ((await http().get('/v1/sbg/mdps').set(hub).expect(200)).body as Array<{ did: string; mdpId: string }>).find((m) => m.did === signed.did)!.mdpId;
    const papers = { idCopyRef: await photo(hub, 'kyc_id'), licenceRef: await photo(hub, 'kyc_licence'), photoRefs: [await photo(hub, 'shop')] };
    const notSent = await photo(hub, 'shop');
    await http().post(`/v1/sbg/mdps/${mdpId}/papers`).set(hub).send(papers).expect(201);
    const all = [papers.licenceRef, papers.idCopyRef, ...papers.photoRefs];
    const paper = (who: Record<string, string>, ref: string, variant?: 'thumb') => http().get(`/v1/sbg/mdps/${mdpId}/papers/${ref}`).query(variant ? { variant } : {}).set(who);

    for (const ref of all) {
      const full = await paper(vera, ref).expect(200);
      expect(full.headers['cache-control']).toBe('private, no-store');
      expect(full.headers['content-type']).toMatch(/^image\/png/);
      await paper(vera, ref, 'thumb').expect(200);
    }
    await paper(first, papers.idCopyRef).expect(200);
    expect((await paper(zola, papers.idCopyRef).expect(404)).body.detail).toBe('Not found');
    expect((await paper(sam, papers.idCopyRef).expect(403)).body.detail).toMatch(/vetting/);
    await paper(hub, papers.idCopyRef).expect(403);
    await paper(vera, notSent).expect(404);
    // The general door: no picture to staff, not even to those who work everywhere — 2026-12-15, the licence no more either.
    await http().get(`/v1/sbg/media/${papers.idCopyRef}`).set(first).expect(404);
    await http().get(`/v1/sbg/media/${papers.idCopyRef}`).set(setupKey).expect(404);
    await http().get(`/v1/sbg/media/${papers.licenceRef}`).set(first).expect(404);
    // …and the hub itself still opens what it took.
    await http().get(`/v1/sbg/media/${papers.idCopyRef}`).set(hub).expect(200);
    expect((await lookOf(`vera ${tag}`, `${mdpId} · ${papers.idCopyRef}`))?.countries).toEqual(['KE']);

    // Refused, with why: every paper it sent is deleted, and its door serves none of them. What stays is the reason and who.
    await http().post(`/v1/sbg/mdps/${mdpId}/papers-decision`).set(vera).send({ approve: false, reason: 'The licence is out of date' }).expect(201);
    const media = app.get(MediaService);
    for (const ref of all) expect(media.get(ref)).toBeUndefined();
    for (const ref of all) await paper(vera, ref).expect(404);
    expect(media.get(notSent)?.status).toBe('active');

    // Sent again and approved: the licence and the premises are the hub's record and are kept, but the door that showed them
    // for the decision serves nothing once it is made — staff decided, the row is gone, and so is the reason to look.
    const again = { idCopyRef: await photo(hub, 'kyc_id'), licenceRef: await photo(hub, 'kyc_licence'), photoRefs: [await photo(hub, 'shop')] };
    await http().post(`/v1/sbg/mdps/${mdpId}/papers`).set(hub).send(again).expect(201);
    await paper(vera, again.licenceRef).expect(200);
    await http().post(`/v1/sbg/mdps/${mdpId}/papers-decision`).set(vera).send({ approve: true }).expect(201);
    expect(media.get(again.licenceRef)?.status).toBe('active');
    expect(media.get(again.idCopyRef)).toBeUndefined();
    for (const ref of [again.licenceRef, ...again.photoRefs]) await paper(vera, ref).expect(404);
  });

  /** The front page's first steps for a driver: a code to the phone, then a PIN and a confirmed recovery email. */
  async function aPerson(): Promise<{ phone: string; auth: Record<string, string>; device: string }> {
    seq += 1;
    const phone = `+2547${digits()}${seq}`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `driver-doors-${tag}-${seq}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const enrolled = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body;
    return { phone, auth: bearer(enrolled.token.access_token as string), device: enrolled.device as string };
  }

  it('a driver’s licence and ID, and a rider’s ID photo: read by their country’s vetter while they wait, deleted with the decision', async () => {
    const juma = await aPerson();
    const u = digits();
    const id = await photo(juma.auth, 'kyc_id');
    const licence = await photo(juma.auth, 'kyc_licence');
    const made = (
      await http()
        .post('/v1/sbg/drivers/signups')
        .set(juma.auth)
        .send({
          phone: juma.phone,
          profile: {
            kyc: { idCopyRef: id, licenceCopyRef: licence },
            driver: { displayName: `Juma ${u}`, fullName: 'Juma Boda', nationalId: `DRV-D-${u}`, mobile: juma.phone, licenceClasses: ['motorcycle'], licenceNumber: `DL-${u}`, licenceExpiresAt: '2031-06-30', jurisdiction: 'KE', homeZone: 'Z-A' },
            vehicle: { plate: `KMD ${u}`, vehicleClass: 'motorcycle', energy: 'petrol' },
          },
        })
        .expect(201)
    ).body;
    expect(made.entityStatus).toBe('KYC_PENDING');
    const paper = (who: Record<string, string>, did: string, ref: string, variant?: 'thumb') => http().get(`/v1/sbg/fleet/drivers/${did}/papers/${ref}`).query(variant ? { variant } : {}).set(who);

    for (const ref of [licence, id]) {
      expect((await paper(vera, made.did, ref).expect(200)).headers['cache-control']).toBe('private, no-store');
      await paper(vera, made.did, ref, 'thumb').expect(200);
    }
    expect((await paper(zola, made.did, id).expect(404)).body.detail).toBe('Not found');
    expect((await paper(sam, made.did, id).expect(403)).body.detail).toMatch(/vetting/);
    await paper(juma.auth, made.did, id).expect(403);
    await http().get(`/v1/sbg/media/${id}`).set(first).expect(404);
    expect((await lookOf(`vera ${tag}`, `${made.did} · ${id}`))?.countries).toEqual(['KE']);

    // Refused, with why: both photographs go, and the door serves neither.
    await http().post(`/v1/sbg/fleet/drivers/${made.did}/kyc-decision`).set(vera).send({ approve: false, reason: 'The licence photo is blurred' }).expect(201);
    const media = app.get(MediaService);
    for (const ref of [licence, id]) {
      expect(media.get(ref)).toBeUndefined();
      await paper(vera, made.did, ref).expect(404);
    }

    // A rider on a bicycle sends a photo of their ID from their own sign-in: hers to read, in Kenya, until she has seen it.
    const amos = await aPerson();
    const bike = (
      await http()
        .post('/v1/sbg/drivers/signups')
        .set(amos.auth)
        .send({
          phone: amos.phone,
          profile: {
            driver: { displayName: `Amos ${u}`, fullName: 'Amos Kiprono', nationalId: `DRV-B-${u}`, mobile: amos.phone, licenceClasses: ['bike'], jurisdiction: 'KE', homeZone: 'Z-A' },
            vehicle: { plate: `BK ${u}`, vehicleClass: 'bike', energy: 'pedal' },
          },
        })
        .expect(201)
    ).body;
    const rider = bearer((await http().post('/v1/sbg/drivers/session').send({ phone: amos.phone, pin: '48261', device: amos.device }).expect(201)).body.token.access_token as string);
    const card = await photo(rider, 'kyc_id');
    await http().post(`/v1/sbg/fleet/drivers/${bike.did}/id-photo`).set(rider).send({ photoRef: card }).expect(201);
    await paper(vera, bike.did, card).expect(200);
    await paper(zola, bike.did, card).expect(404);
    await http().get(`/v1/sbg/media/${card}`).set(first).expect(404);
    await http().post(`/v1/sbg/fleet/drivers/${bike.did}/id-photo-decision`).set(vera).send({ seen: true }).expect(201);
    await paper(vera, bike.did, card).expect(404);
  });

  it('a fleet’s papers: read by its country’s vetter while they wait; all deleted when they are sent back', async () => {
    const u = digits();
    const fleet = (
      await http()
        .post('/v1/sbg/fleet/managers')
        .set(first)
        .send({ companyName: `Doors Haulage ${u}`, contactPhone: `+2547${u}`, ownerFullName: 'Owner', ownerNationalId: `MGR-D-${u}`, jurisdiction: 'KE', location: { lat: -1.3, lng: 36.8 }, requirements: { businessRegistrationNo: `BRN-${u}`, transportOperatorLicence: `TOL-${u}`, taxId: `TAX-${u}` } })
        .expect(201)
    ).body;
    const papers = { businessRegCertRef: await photo(first, 'kyc_registration'), operatorLicenceRef: await photo(first, 'kyc_licence'), ownerIdRef: await photo(first, 'kyc_id'), proofOfAddressRef: await photo(first, 'kyc_address') };
    await http().post(`/v1/sbg/fleet/managers/${fleet.did}/submit-kyc`).set(first).send(papers).expect(201);
    const all = Object.values(papers);
    const paper = (who: Record<string, string>, ref: string) => http().get(`/v1/sbg/fleet/managers/${fleet.did}/papers/${ref}`).set(who);

    for (const ref of all) expect((await paper(vera, ref).expect(200)).headers['cache-control']).toBe('private, no-store');
    await paper(zola, papers.ownerIdRef).expect(404);
    await paper(sam, papers.ownerIdRef).expect(403);
    // Not even the colleague who put them on record reads the owner's ID through the general door.
    await http().get(`/v1/sbg/media/${papers.ownerIdRef}`).set(first).expect(404);

    await http().post(`/v1/sbg/fleet/managers/${fleet.did}/kyc-decision`).set(vera).send({ approve: false, reason: 'The registration is unreadable' }).expect(201);
    const media = app.get(MediaService);
    for (const ref of all) {
      expect(media.get(ref)).toBeUndefined();
      await paper(vera, ref).expect(404);
    }
  });
});
