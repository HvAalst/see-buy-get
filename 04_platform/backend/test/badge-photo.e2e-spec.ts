import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';

/**
 * 2026-12-05 — A BADGE PHOTO ANY TIME, SHOWN AT THE COUNTERS ONLY ONCE STAFF COMPARED IT WITH THE DRIVER'S ID (the owner:
 * "Improve as recommended"). Over the wire: a courier sends their own, a fleet's driver's comes from their office, the two
 * photos are uploaded under the sender's own sign-in, staff accept it only with the number read off the ID, and the driver
 * and the office see the photo the counters show — the office still, once the accepted photo is the driver's own.
 */
describe('a badge photo, compared with the ID before any counter shows it — over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let staff: { authorization: string };
  const png = (label: string) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${label}:${digits()}:${Math.random()}`)]).toString('base64')}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  });

  afterAll(async () => {
    await app?.close();
  });

  /** A driver registered by staff — a courier on a bicycle in no fleet, or a fleet's truck driver — and their sign-in. */
  async function aDriver(nationalId: string, fleetDid?: string): Promise<{ did: string; token: { authorization: string } }> {
    const n = digits();
    const r = await http()
      .post('/v1/sbg/drivers/onboard')
      .set(staff)
      .send({ displayName: `Face ${n}`, fullName: `Face Rider ${n}`, nationalId, mobile: `+2547${n}2`, licenceClasses: fleetDid ? ['truck'] : ['bike'], licenceNumber: `L-FACE-${n}`, licenceExpiresAt: '2031-01-01', ...(fleetDid ? { managerDid: fleetDid } : { jurisdiction: 'KE' }) });
    // Said with the server's answer when it is not made, so a refusal names its reason.
    expect({ status: r.status, refused: r.status === 201 ? undefined : r.body }).toEqual({ status: 201, refused: undefined });
    const token = (await http().post('/v1/auth/token').send({ role: 'driver', did: r.body.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: r.body.did as string, token: bearer(token) };
  }

  /** A fleet, approved, and its office signed in. */
  async function aFleet(): Promise<{ did: string; office: { authorization: string } }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const m = managers.register({
      companyName: `Uso Haulage ${n}`, contactPhone: `+2548${n}5`, contactEmail: `uso-${n}@example.com`, ownerFullName: 'O O', ownerNationalId: `MGR-FACE-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-FACE-${n}`, transportOperatorLicence: `TOL-FACE-${n}`, taxId: `TAX-FACE-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    const office =(await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: m.did, office: bearer(office) };
  }

  const upload = async (who: { authorization: string }, kind: 'avatar' | 'kyc_id') => (await http().post('/v1/sbg/media').set(who).send({ kind, dataUrl: png(kind), ...(kind === 'avatar' ? { thumbDataUrl: png('thumb') } : {}) }).expect(201)).body.mediaId as string;
  const send = (did: string, who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${did}/badge-photo`).set(who).send(body);
  const decide = (did: string, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${did}/badge-photo-decision`).set(staff).send(body);
  const shown = (did: string, who: { authorization: string }) => http().get(`/v1/sbg/fleet/drivers/${did}/badge-photo`).set(who);
  const queue = async () => (await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body.items as Array<{ did: string; country?: string; workCountry?: string; fleetName?: string; sent: { sentBy: string; photoRef: string; idPhotoRef: string } }>;
  const inbox = async (who: { authorization: string }) => JSON.stringify((await http().get('/v1/sbg/notifications/inbox').set(who).expect(200)).body);

  it('a courier sends their own: compared with the ID number they signed up with, then shown to them as counters show it', async () => {
    const idNo = `ID-FACE-${digits()}`;
    const courier = await aDriver(idNo);
    const other = await aDriver(`ID-FACE-${digits()}`);
    const face = await upload(courier.token, 'avatar');
    const id = await upload(courier.token, 'kyc_id');

    // Both photos asked for; their own only, from their own sign-in; staff send nothing for them.
    await send(courier.did, courier.token, { photoRef: face }).expect(400);
    await send(courier.did, other.token, { photoRef: face, idPhotoRef: id }).expect(403);
    await send(courier.did, staff, { photoRef: face, idPhotoRef: id }).expect(403);
    await send(courier.did, courier.token, { photoRef: face, idPhotoRef: await upload(other.token, 'kyc_id') }).expect(400);
    const sent = (await send(courier.did, courier.token, { photoRef: face, idPhotoRef: id }).expect(201)).body;
    expect(sent.portraitSent).toMatchObject({ photoRef: face, idPhotoRef: id, sentBy: 'driver', senderDid: courier.did });

    // Waiting: in staff's queue with its country, and the country they work in — what the number read off the ID is asked
    // under (2026-12-05: in the Netherlands never a BSN); the courier's own view shows nothing yet, and is never kept on a phone.
    expect((await queue()).find((r) => r.did === courier.did)).toMatchObject({ country: 'KE', workCountry: 'KE', sent: { sentBy: 'driver', photoRef: face, idPhotoRef: id } });
    // Their own record says it too: the app asks a photo of an ID under that country's law.
    expect((await http().get(`/v1/sbg/fleet/drivers/${courier.did}`).set(courier.token).expect(200)).body.workCountry).toBe('KE');
    // Staff's queue — other people's IDs — is staff's alone.
    await http().get('/v1/sbg/fleet/drivers/badge-photos').set(courier.token).expect(403);
    const before = await shown(courier.did, courier.token).expect(200);
    expect(before.body).toEqual({});
    expect(before.headers['cache-control']).toMatch(/no-store/);
    await shown(courier.did, other.token).expect(403);

    // Accepted only with the number read off the ID, and only the one they signed up with.
    await decide(courier.did, { accepted: true }).expect(400);
    await decide(courier.did, { accepted: true, idNumber: 'NOT-THEIRS-1' }).expect(400);
    await http().post(`/v1/sbg/fleet/drivers/${courier.did}/badge-photo-decision`).set(courier.token).send({ accepted: true, idNumber: idNo }).expect(403);
    const accepted = (await decide(courier.did, { accepted: true, idNumber: idNo }).expect(201)).body;
    expect(accepted.portrait).toMatchObject({ photoRef: face, checkedAt: expect.any(String) });
    expect((await queue()).find((r) => r.did === courier.did)).toBeUndefined();

    // Shown to them now as the counters show it, with the day it was compared; told in their bell.
    expect((await shown(courier.did, courier.token).expect(200)).body).toEqual({ photo: expect.stringMatching(/^data:image\/png;base64,/), checkedAt: accepted.portrait.checkedAt });
    expect(await inbox(courier.token)).toMatch(/The new badge photo is accepted/);
  });

  it('a fleet’s driver’s comes from their office: sent back with a reason, sent again, accepted — the driver told their face changed', async () => {
    const fleet = await aFleet();
    const idNo = `ID-FLEETFACE-${digits()}`;
    const driver = await aDriver(idNo, fleet.did);
    const rival = await aFleet();

    // Never the driver themselves, and never another fleet's office.
    await send(driver.did, driver.token, { photoRef: await upload(driver.token, 'avatar'), idPhotoRef: await upload(driver.token, 'kyc_id') }).expect(403);
    await send(driver.did, rival.office, { photoRef: await upload(rival.office, 'avatar'), idPhotoRef: await upload(rival.office, 'kyc_id') }).expect(403);

    // The office's photos, uploaded under its own sign-in.
    const first = await upload(fleet.office, 'avatar');
    expect((await send(driver.did, fleet.office, { photoRef: first, idPhotoRef: await upload(fleet.office, 'kyc_id') }).expect(201)).body.portraitSent).toMatchObject({ sentBy: 'office', senderDid: fleet.did });
    expect((await queue()).find((r) => r.did === driver.did)).toMatchObject({ fleetName: expect.stringMatching(/^Uso Haulage/), sent: { sentBy: 'office' } });
    await http().get('/v1/sbg/fleet/drivers/badge-photos').set(fleet.office).expect(403);

    // Sent back: a reason is needed, the office is told it, the driver hears nothing.
    await decide(driver.did, { accepted: false }).expect(400);
    expect((await decide(driver.did, { accepted: false, reason: 'The face is not the face on the ID.' }).expect(201)).body.portraitRefusal).toMatchObject({ reason: 'The face is not the face on the ID.' });
    expect(await inbox(fleet.office)).toMatch(/The badge photo was not accepted/);
    expect(await inbox(driver.token)).not.toMatch(/The badge photo was not accepted|Your badge photo was changed/);

    // Sent again and accepted: the driver is told their face changed; the office still sees what the counters show.
    const again = await upload(fleet.office, 'avatar');
    await send(driver.did, fleet.office, { photoRef: again, idPhotoRef: await upload(fleet.office, 'kyc_id') }).expect(201);
    await decide(driver.did, { accepted: true, idNumber: idNo }).expect(201);
    expect(await inbox(fleet.office)).toMatch(/The new badge photo is accepted/);
    expect(await inbox(driver.token)).toMatch(/Your badge photo was changed/);
    expect((await shown(driver.did, fleet.office).expect(200)).body).toEqual({ photo: expect.stringMatching(/^data:image\/png;base64,/), checkedAt: expect.any(String) });
    expect((await shown(driver.did, driver.token).expect(200)).body.photo).toEqual(expect.stringMatching(/^data:image\/png;base64,/));
    await shown(driver.did, rival.office).expect(403);
  });
});
