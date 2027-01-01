import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MediaService } from '../src/modules/pudo/media.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { RouteConstraintService } from '../src/modules/pudo/route-constraint.service';
import { BuyerReturnService } from '../src/modules/pudo/buyer-return.service';
import { MEDIA_KINDS } from '../src/modules/pudo/media.types';
import { AGREED } from './agreed';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * 2026-12-15 — THE CONSOLE'S OTHER PICTURES, EACH THROUGH ITS OWN RECORD'S DOOR (least privilege; staff-pictures.controller.ts), as
 * the papers staff decide on already are (papers-own-doors.e2e-spec.ts). A driver's own driving licence is a personal ID in many
 * countries: it is filed as `driving_licence`, counted with the ID photos, and the general media door never opens it for staff. A
 * courier's renewed licence and policy, a driver's badge photo, a shop's licence, a fleet's own papers and a disputed hazard's photos
 * each open for the role that decides on them, in the record's country, only while it waits (or, for a lasting record, while it is
 * the record's own) — each look kept in "What staff opened".
 *
 * Later the same day: the photographs of goods held for tampering through the held unit's own door; a hazard kept with the country
 * of the driver who reported it; and the general media door shut to staff for every kind of picture, its owner still opening it.
 */
describe('the console’s pictures through their own record’s door, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let seq = 0;
  const person = (name: string, roles: string[], countries: string[]) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles, countries });
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
  const tokenOf = (link: string) => link.split('#welcome=')[1];
  const png = (label: string) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${label}:${digits()}`)]).toString('base64')}`;
  /** A photograph uploaded by whoever holds `token`: its id. */
  const photo = async (token: Record<string, string>, kind: string) => (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: png(kind), ...(kind === 'avatar' ? { thumbDataUrl: png('thumb') } : {}) }).expect(201)).body.mediaId as string;

  let setupKey: Record<string, string>;
  let first: Record<string, string>;
  let vera: Record<string, string>;
  let zola: Record<string, string>;
  let sam: Record<string, string>;
  let zack: Record<string, string>;
  let stella: Record<string, string>;
  let wendy: Record<string, string>;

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
    // A second who works everywhere; a vetter in Kenya, one in Zambia, a Kenyan colleague who answers people (support); and,
    // working in every country, one who answers people and one who checks papers.
    const second = await join(person('second', ALL, ['*']), setupKey);
    vera = await join(person('vera', ['vetting'], ['KE']), second);
    zola = await join(person('zola', ['vetting'], ['ZM']), second);
    sam = await join(person('sam', ['support'], ['KE']), second);
    zack = await join(person('zack', ['support'], ['ZM']), second);
    stella = await join(person('stella', ['support'], ['*']), second);
    wendy = await join(person('wendy', ['vetting'], ['*']), second);
  });

  afterAll(async () => {
    await app?.close();
  });

  /** What staff opened: the look of `byName` at `record`, and the countries it was kept with. */
  const lookOf = async (byName: string, record: string, country?: string) =>
    ((await http().get('/v1/sbg/staff-reads').query(country ? { country } : {}).set(first).expect(200)).body.items as Array<{ byName: string; record: string; countries?: string[] }>).find((r) => r.byName === byName && r.record === record);

  /** Every answer a door gives that is a picture: kept by nobody, never sniffed. */
  const isPrivatePicture = (r: request.Response) => {
    expect(r.headers['cache-control']).toBe('private, no-store');
    expect(r.headers['x-content-type-options']).toBe('nosniff');
    expect(r.headers['content-type']).toMatch(/^image\/png/);
  };

  /** A courier on a motorcycle in Kenya, signed up with the two photographs, approved: their DID and their own sign-in. */
  async function aCourier(idCopyKind = 'kyc_id', licenceKind = 'kyc_licence') {
    seq += 1;
    const phone = `+2547${digits()}${seq}`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `pictures-doors-${tag}-${seq}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const enrolled = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body;
    const auth = bearer(enrolled.token.access_token as string);
    const u = digits();
    const nationalId = `DRV-P-${u}`;
    const id = await photo(auth, idCopyKind);
    const licence = await photo(auth, licenceKind);
    const made = (
      await http()
        .post('/v1/sbg/drivers/signups')
        .set(auth)
        .send({
          phone,
          profile: {
            kyc: { idCopyRef: id, licenceCopyRef: licence },
            driver: { displayName: `Peer ${u}`, fullName: 'Peer Dereva', nationalId, mobile: phone, licenceClasses: ['motorcycle'], licenceNumber: `DL-${u}`, licenceExpiresAt: '2031-06-30', jurisdiction: 'KE', homeZone: 'Z-A' },
            vehicle: { plate: `KMP ${u}`, vehicleClass: 'motorcycle', energy: 'petrol' },
          },
        })
        .expect(201)
    ).body;
    return { did: made.did as string, auth, phone, device: enrolled.device as string, nationalId, id, licence };
  }

  it('a driver’s licence is filed as a driving licence: the general door never opens it for staff; the renewed card opens only for its country’s vetter, while it waits', async () => {
    const media = app.get(MediaService);
    // Sent as the old clients did, as a "licence": filed as the driver's own driving licence the moment it is theirs.
    const peer = await aCourier();
    expect(media.get(peer.licence)?.kind).toBe('driving_licence');
    expect(MediaService.isIdDocument(media.get(peer.licence)!)).toBe(true);
    // Never through the general door for staff, not even those who work everywhere; the driver still opens their own.
    await http().get(`/v1/sbg/media/${peer.licence}`).set(first).expect(404);
    await http().get(`/v1/sbg/media/${peer.licence}`).set(setupKey).expect(404);
    await http().get(`/v1/sbg/media/${peer.licence}`).set(peer.auth).expect(200);
    // …and read through the driver's own door while the papers wait, as before.
    await http().get(`/v1/sbg/fleet/drivers/${peer.did}/papers/${peer.licence}`).set(vera).expect(200);
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/kyc-decision`).set(vera).send({ approve: true, criminalRecordClear: true }).expect(201);
    const driver = bearer((await http().post('/v1/sbg/drivers/session').send({ phone: peer.phone, pin: '48261', device: peer.device }).expect(201)).body.token.access_token as string);

    // The renewed card, uploaded as a driving licence (the upload takes the new kind), sent from their own sign-in.
    const card = await photo(driver, 'driving_licence');
    expect(media.get(card)?.kind).toBe('driving_licence');
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/licence-renewal`).set(driver).send({ copyRef: card, expiresAt: '2032-01-31' }).expect(201);
    const door = (who: Record<string, string>, ref: string, variant?: 'thumb') => http().get(`/v1/sbg/fleet/drivers/${peer.did}/licence-renewal/${ref}`).query(variant ? { variant } : {}).set(who);

    isPrivatePicture(await door(vera, card).expect(200));
    await door(vera, card, 'thumb').expect(200);
    await door(first, card).expect(200);
    expect((await door(zola, card).expect(404)).body.detail).toBe('Not found');
    expect((await door(sam, card).expect(403)).body.detail).toMatch(/vetting/);
    await door(driver, card).expect(403);
    // Only the renewal: no other picture of theirs comes through this door.
    await door(vera, peer.id).expect(404);
    await http().get(`/v1/sbg/media/${card}`).set(first).expect(404);
    expect((await lookOf(`vera ${tag}`, `${peer.did} · ${card}`, 'KE'))?.countries).toEqual(['KE']);

    // Read and recorded: the card is deleted with the decision, and the door serves it no more.
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/licence`).set(vera).send({ expiresAt: '2032-01-31' }).expect(201);
    await door(vera, card).expect(404);
    expect(media.get(card)).toBeUndefined();
  });

  it('a courier’s own policy while it waits, and the badge photo counters show while it is shown: their country’s vetter only', async () => {
    const peer = await aCourier('kyc_id', 'driving_licence');
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/kyc-decision`).set(vera).send({ approve: true, criminalRecordClear: true }).expect(201);
    const driver = bearer((await http().post('/v1/sbg/drivers/session').send({ phone: peer.phone, pin: '48261', device: peer.device }).expect(201)).body.token.access_token as string);

    // The policy: sent, read by Kenya's vetter; recorded, gone from the door.
    const policy = await photo(driver, 'kyc_insurance');
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/cover`).set(driver).send({ copyRef: policy, expiresAt: '2031-12-31', reference: 'POL-1' }).expect(201);
    const cover = (who: Record<string, string>, ref: string) => http().get(`/v1/sbg/fleet/drivers/${peer.did}/cover/${ref}`).set(who);
    isPrivatePicture(await cover(vera, policy).expect(200));
    await cover(zola, policy).expect(404);
    await cover(sam, policy).expect(403);
    expect((await lookOf(`vera ${tag}`, `${peer.did} · ${policy}`, 'KE'))?.countries).toEqual(['KE']);
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/cover/record`).set(vera).send({ expiresAt: '2031-12-31' }).expect(201);
    await cover(vera, policy).expect(404);

    // The badge photo: accepted against the ID number they signed up with, then shown — through its own door while it is shown.
    const face = await photo(driver, 'avatar');
    const idCard = await photo(driver, 'kyc_id');
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/badge-photo`).set(driver).send({ photoRef: face, idPhotoRef: idCard }).expect(201);
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/badge-photo-decision`).set(vera).send({ accepted: true, idNumber: peer.nationalId }).expect(201);
    const portrait = (who: Record<string, string>, ref: string) => http().get(`/v1/sbg/fleet/drivers/${peer.did}/portrait/${ref}`).set(who);
    isPrivatePicture(await portrait(vera, face).expect(200));
    await portrait(zola, face).expect(404);
    await portrait(sam, face).expect(403);
    await portrait(vera, idCard).expect(404);
    expect((await lookOf(`vera ${tag}`, `${peer.did} · ${face}`, 'KE'))?.countries).toEqual(['KE']);
    // Taken off: not the photo counters show any more, so not served.
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/badge-photo/take-off`).set(vera).send({ reason: 'We called them: it is somebody else.' }).expect(201);
    await portrait(vera, face).expect(404);
  });

  it('a shop’s licence: on record while it is, a renewed one while it waits — its country’s vetter only', async () => {
    const u = digits();
    const hours = { open: '08:00', close: '18:00' };
    const reg = await staffOnboardsShop(() => http(), setupKey, {
      shopName: `Duka ${u}`, zone: `Pic${u}`, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
      openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: null },
      fullName: `Duka ${u} owner`, nationalId: `ID-PIC-${u}`, mobile: `+2547${u}6`, deviceImei: `IMEI-PIC-${u}`,
      requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-${u}`, criminalRecordClear: true },
    });
    const did = reg.body.did as string;
    const shop = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token as string);
    const joining = await photo(shop, 'kyc_licence');
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(shop).send({ idCopyRef: await photo(shop, 'kyc_id'), tradingLicenceRef: joining, shopPhotoRefs: [await photo(shop, 'shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(vera).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    const door = (who: Record<string, string>, ref: string) => http().get(`/v1/sbg/agents/${did}/licence/${ref}`).set(who);

    // The licence the date on record was read from: a lasting record.
    isPrivatePicture(await door(vera, joining).expect(200));
    await door(zola, joining).expect(404);
    await door(sam, joining).expect(403);
    await door(shop, joining).expect(403);
    expect((await lookOf(`vera ${tag}`, `${did} · ${joining}`, 'KE'))?.countries).toEqual(['KE']);

    // A renewed one, sent: served while it waits; sent back, not.
    const renewed = await photo(shop, 'kyc_licence');
    await http().post(`/v1/sbg/agents/${did}/licence-renewal`).set(shop).send({ copyRef: renewed, expiresAt: '2100-06-30' }).expect(201);
    await door(vera, renewed).expect(200);
    await http().post(`/v1/sbg/agents/${did}/licence-renewal/refuse`).set(vera).send({ reason: 'The date cannot be read.' }).expect(201);
    await door(vera, renewed).expect(404);
    // Sent again and recorded: the new one is the record now, and the one it replaced is served no more.
    const again = await photo(shop, 'kyc_licence');
    await http().post(`/v1/sbg/agents/${did}/licence-renewal`).set(shop).send({ copyRef: again, expiresAt: '2100-06-30' }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/licence`).set(vera).send({ expiresAt: '2100-06-30' }).expect(201);
    await door(vera, again).expect(200);
    await door(vera, joining).expect(404);
  });

  it('a fleet’s own papers: one sent while it waits, the copy on record while it is — its country’s vetter only', async () => {
    const managers = app.get(FleetManagerService);
    const media = app.get(MediaService);
    const n = digits();
    const m = managers.register({
      companyName: `Picha Haulage ${n}`, contactPhone: `+2548${n}5`, contactEmail: `picha-${n}@example.com`, ownerFullName: 'O O', ownerNationalId: `MGR-PIC-${n}`, location: { lat: -1.2, lng: 36.8 }, jurisdiction: 'KE',
      requirements: { businessRegistrationNo: `BRN-PIC-${n}`, transportOperatorLicence: `TOL-PIC-${n}`, taxId: `TAX-PIC-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    const sent = media.upload({ ownerDid: m.did, kind: 'kyc_licence', dataUrl: png('operator-licence') }).mediaId;
    managers.sendPaper(m.did, { kind: 'operator_licence', copyRef: sent, expiresAt: '2031-01-31', reference: `TOL-PIC-${n}` }, { ownerDid: m.did, by: 'The office' });
    const door = (who: Record<string, string>, ref: string) => http().get(`/v1/sbg/fleet/managers/${m.did}/carrier-papers/${ref}`).set(who);

    isPrivatePicture(await door(vera, sent).expect(200));
    await door(zola, sent).expect(404);
    await door(sam, sent).expect(403);
    expect((await lookOf(`vera ${tag}`, `${m.did} · ${sent}`, 'KE'))?.countries).toEqual(['KE']);
    // Read and recorded: it is the copy on record now, a lasting record, still served.
    managers.recordPapers(m.did, { licenceExpiresAt: '2031-01-31' }, 'Vera');
    await door(vera, sent).expect(200);
    // A second one sent and turned down: served while it waited, not after.
    const second = media.upload({ ownerDid: m.did, kind: 'kyc_licence', dataUrl: png('operator-licence-2') }).mediaId;
    managers.sendPaper(m.did, { kind: 'operator_licence', copyRef: second, expiresAt: '2032-01-31' }, { ownerDid: m.did, by: 'The office' });
    await door(vera, second).expect(200);
    managers.refusePaper(m.did, 'operator_licence', 'Not readable', 'Vera');
    await door(vera, second).expect(404);
    await door(vera, sent).expect(200);
  });

  it('a disputed road hazard’s photos: for support, who clear it, while it waits; cleared, not served', async () => {
    const media = app.get(MediaService);
    const constraints = app.get(RouteConstraintService);
    const there = media.upload({ ownerDid: `did:glos:drv-a-${tag}`, kind: 'hazard', dataUrl: png('bridge') }).mediaId;
    const gone = media.upload({ ownerDid: `did:glos:drv-b-${tag}`, kind: 'hazard', dataUrl: png('no-bridge') }).mediaId;
    const reported = constraints.report({ kind: 'LOW_BRIDGE', at: { lat: -0.5 - Math.random(), lng: 36.1 }, value: 4.2, photoRef: there, by: `did:glos:drv-a-${tag}` });
    constraints.refute(reported.constraintId, `did:glos:drv-b-${tag}`, 'It was rebuilt', gone);
    const door = (who: Record<string, string>, ref: string) => http().get(`/v1/sbg/route-constraints/${reported.constraintId}/photos/${ref}`).set(who);

    for (const ref of [there, gone]) isPrivatePicture(await door(stella, ref).expect(200));
    expect((await door(wendy, there).expect(403)).body.detail).toMatch(/support/);
    // Kept with no country (reported here without one, as a hazard kept before the country was): only staff who work in every
    // country reach it, as the list it is shown on.
    await door(sam, there).expect(404);
    expect(((await http().get('/v1/sbg/route-constraints/disputed').set(sam).expect(200)).body.items as Array<{ constraintId: string }>).map((c) => c.constraintId)).not.toContain(reported.constraintId);
    await door(stella, `${there}x`).expect(404);
    expect(await lookOf(`stella ${tag}`, `${reported.constraintId} · ${there}`)).toBeDefined();
    constraints.clear(reported.constraintId, 'Stella', 'Two drivers say it was rebuilt, with photographs.');
    await door(stella, there).expect(404);
  });

  it('a hazard a driver reports keeps the driver’s country: listed, its photographs opened and cleared by support of that country only', async () => {
    const media = app.get(MediaService);
    const constraints = app.get(RouteConstraintService);
    const peer = await aCourier('kyc_id', 'driving_licence');
    await http().post(`/v1/sbg/fleet/drivers/${peer.did}/kyc-decision`).set(vera).send({ approve: true, criminalRecordClear: true }).expect(201);
    const driver = bearer((await http().post('/v1/sbg/drivers/session').send({ phone: peer.phone, pin: '48261', device: peer.device }).expect(201)).body.token.access_token as string);
    const there = await photo(driver, 'hazard');
    const reported = (await http().post('/v1/sbg/route-constraints').set(driver).send({ kind: 'LOW_BRIDGE', at: { lat: -0.5 - Math.random(), lng: 36.1 + Math.random() }, value: 4.1, photoRef: there }).expect(201)).body as { constraintId: string };
    // Kept with the reporting driver's country, never shown on the hazard itself.
    expect(constraints.get(reported.constraintId).country).toBe('KE');
    expect(reported).not.toHaveProperty('country');
    const gone = media.upload({ ownerDid: `did:glos:drv-c-${tag}`, kind: 'hazard', dataUrl: png('no-bridge') }).mediaId;
    constraints.refute(reported.constraintId, `did:glos:drv-c-${tag}`, 'It was rebuilt', gone);
    const door = (who: Record<string, string>, ref: string) => http().get(`/v1/sbg/route-constraints/${reported.constraintId}/photos/${ref}`).set(who);
    const listed = async (who: Record<string, string>) => ((await http().get('/v1/sbg/route-constraints/disputed').set(who).expect(200)).body.items as Array<{ constraintId: string }>).map((c) => c.constraintId);

    for (const ref of [there, gone]) isPrivatePicture(await door(sam, ref).expect(200));
    await door(stella, there).expect(200);
    expect((await door(zack, there).expect(404)).body.detail).toBe('Not found');
    expect((await door(vera, there).expect(403)).body.detail).toMatch(/support/);
    expect(await listed(sam)).toContain(reported.constraintId);
    expect(await listed(zack)).not.toContain(reported.constraintId);
    expect((await lookOf(`sam ${tag}`, `${reported.constraintId} · ${there}`, 'KE'))?.countries).toEqual(['KE']);
    // Cleared by support of its country; another country's is told there is no such hazard.
    const clear = (who: Record<string, string>) => http().post(`/v1/sbg/route-constraints/${reported.constraintId}/clear`).set(who).send({ reason: 'Two drivers say it was rebuilt, with photographs.' });
    await clear(zack).expect(404);
    await clear(sam).expect(201);
    await door(sam, there).expect(404);
  });

  it('goods held for tampering: their photographs through the unit’s own door — support of its country, held and after it is released', async () => {
    const hub = (await http().post('/v1/sbg/mdps').set(setupKey).send({ name: `Picha Hub ${tag}`, zones: [`PicHub${tag}`], location: { lat: -1.25, lng: 36.9 }, country: 'KE' }).expect(201)).body as { mdpId: string; did: string };
    declared(app, 'hub', hub.did);
    const hubToken = bearer((await http().post('/v1/auth/token').send({ role: 'mdp', did: hub.did }).expect(201)).body.access_token as string);
    const code = (await http().post(`/v1/sbg/mdps/${hub.mdpId}/totes`).set(hubToken).expect(201)).body.code as string;
    await http().post(`/v1/sbg/totes/${code}/assign`).set(hubToken).send({ destinationNodeId: hub.mdpId, destinationLabel: 'Picha Hub' }).expect(201);
    const cut = await photo(hubToken, 'tamper');
    await http().post(`/v1/sbg/totes/${code}/tamper`).set(hubToken).send({ finding: 'wrap_cut', photoRefs: [cut], note: 'Bag slit along the side' }).expect(201);
    const notOnIt = await photo(hubToken, 'tamper');
    const door = (who: Record<string, string>, ref: string, unit = code) => http().get(`/v1/sbg/ops/tamper/${encodeURIComponent(unit)}/photos/${ref}`).set(who);

    // Support of the bag's country, and support who work everywhere; another country's is told there is no such thing.
    isPrivatePicture(await door(sam, cut).expect(200));
    await door(stella, cut).expect(200);
    expect((await door(zack, cut).expect(404)).body.detail).toBe('Not found');
    expect((await door(vera, cut).expect(403)).body.detail).toMatch(/support/);
    await door(hubToken, cut).expect(403);
    // Only the unit's own photographs, and only under a unit that was held.
    await door(sam, notOnIt).expect(404);
    await door(stella, cut, `NO-SUCH-${tag}`).expect(404);
    expect((await lookOf(`sam ${tag}`, `${code} · ${cut}`, 'KE'))?.countries).toEqual(['KE']);
    // The unit itself, as the console opens it: its country's support.
    expect((await http().get(`/v1/sbg/ops/tamper/${code}`).set(sam).expect(200)).body.exceptions[0].photoRefs).toEqual([cut]);
    await http().get(`/v1/sbg/ops/tamper/${code}`).set(zack).expect(404);
    // …and its trail, shown under the case: the same country's support.
    expect((await http().get(`/v1/sbg/ops/trail/${encodeURIComponent(code)}`).set(sam).expect(200)).body.ref).toEqual(expect.any(String));
    await http().get(`/v1/sbg/ops/trail/${encodeURIComponent(code)}`).set(zack).expect(404);
    // Never through the general door for staff; the hub that took it still opens its own.
    await http().get(`/v1/sbg/media/${cut}`).set(first).expect(404);
    await http().get(`/v1/sbg/media/${cut}`).set(setupKey).expect(404);
    await http().get(`/v1/sbg/media/${cut}`).set(hubToken).expect(200);

    // Released by its country's support: a release judges nothing, the exception stays on the bag's record (a lasting record),
    // and its photographs with it, for the claim that may follow.
    await http().post(`/v1/sbg/ops/tamper/${code}/release`).set(zack).send({ reason: 'Resealed with our tape, weight matches' }).expect(404);
    await http().post(`/v1/sbg/ops/tamper/${code}/release`).set(sam).send({ reason: 'Resealed with our tape, weight matches' }).expect(201);
    await door(sam, cut).expect(200);
    await door(zack, cut).expect(404);
    await door(sam, notOnIt).expect(404);
  });

  it('the general media door opens no picture of any kind to staff — not to those who work everywhere, not to the setup key; its owner still opens their own', async () => {
    const peer = await aCourier();
    for (const kind of MEDIA_KINDS) {
      const mine = await photo(peer.auth, kind);
      for (const who of [first, stella, wendy, setupKey]) expect([kind, (await http().get(`/v1/sbg/media/${mine}`).set(who)).status]).toEqual([kind, 404]);
      expect([kind, (await http().get(`/v1/sbg/media/${mine}`).set(peer.auth)).status]).toEqual([kind, 200]);
    }
  });

  it('a buyer’s photos of a return they asked for: through the return’s own door — support of its parcel’s country', async () => {
    // The return as BuyerReturnService keeps it (its whole road is test/buyer-return.e2e-spec.ts): a Kenyan parcel's, with the
    // buyer's own photo; and one more photo of the buyer's that is not on it.
    const media = app.get(MediaService);
    const buyerDid = `did:person:brt-${tag}`;
    const zip = media.upload({ ownerDid: buyerDid, kind: 'pod', dataUrl: png('zip') }).mediaId;
    const notOnIt = media.upload({ ownerDid: buyerDid, kind: 'pod', dataUrl: png('other') }).mediaId;
    const returnId = `brt_doors_${tag}`;
    const kept = (app.get(BuyerReturnService) as unknown as { returns: { set(id: string, r: unknown): void } }).returns;
    kept.set(returnId, { returnId, parcelId: `PUD-BRT${tag}`, vendorId: `v_${tag}`, country: 'KE', buyerPersonDid: buyerDid, buyerPhoneHash: 'h', reason: 'The zip is broken', photoRefs: [zip], fromAgentDid: 'did:agent:none', paidBy: 'vendor', askedAt: new Date().toISOString(), windowEndsAt: new Date(Date.now() + 86_400_000).toISOString(), state: 'asked' });
    const door = (who: Record<string, string>, ref: string, id = returnId) => http().get(`/v1/sbg/buyer-returns/${id}/photos/${ref}`).set(who);

    // Support of the parcel's country, and support who work everywhere; another country's is told there is no such thing; a vetter
    // is not support.
    isPrivatePicture(await door(sam, zip).expect(200));
    await door(stella, zip).expect(200);
    expect((await door(zack, zip).expect(404)).body.detail).toBe('Not found');
    expect((await door(vera, zip).expect(403)).body.detail).toMatch(/support/);
    // Only the return's own photos, and only under a return that exists.
    await door(sam, notOnIt).expect(404);
    await door(stella, zip, `brt_none_${tag}`).expect(404);
    // Each look kept, with the return's country.
    expect((await lookOf(`sam ${tag}`, `${returnId} · ${zip}`, 'KE'))?.countries).toEqual(['KE']);
    // The list support opens it from names the photo, for its country's support alone.
    const rowOf = async (who: Record<string, string>) => ((await http().get('/v1/sbg/buyer-returns').set(who).expect(200)).body.items as Array<{ returnId: string; photoRefs: string[] }>).find((r) => r.returnId === returnId);
    expect((await rowOf(sam))?.photoRefs).toEqual([zip]);
    expect(await rowOf(zack)).toBeUndefined();
    // Never through the general door for staff.
    await http().get(`/v1/sbg/media/${zip}`).set(stella).expect(404);
    await http().get(`/v1/sbg/media/${zip}`).set(setupKey).expect(404);
  });
});
