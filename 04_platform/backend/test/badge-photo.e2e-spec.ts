import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { AgentService } from '../src/modules/pudo/agent.service';
import { IdentityVault } from '../src/foundation/data-firewall/identity-vault.service';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';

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
  async function aDriver(nationalId: string, fleetDid?: string): Promise<{ did: string; token: { authorization: string }; mobile: string }> {
    const n = digits();
    const mobile = `+2547${n}2`;
    const r = await http()
      .post('/v1/sbg/drivers/onboard')
      .set(staff)
      .send({ displayName: `Face ${n}`, fullName: `Face Rider ${n}`, nationalId, mobile, licenceClasses: fleetDid ? ['truck'] : ['bike'], licenceNumber: `L-FACE-${n}`, licenceExpiresAt: '2031-01-01', ...(fleetDid ? { managerDid: fleetDid } : { jurisdiction: 'KE' }) });
    // Said with the server's answer when it is not made, so a refusal names its reason.
    expect({ status: r.status, refused: r.status === 201 ? undefined : r.body }).toEqual({ status: 201, refused: undefined });
    const token = (await http().post('/v1/auth/token').send({ role: 'driver', did: r.body.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: r.body.did as string, token: bearer(token), mobile };
  }

  /** A fleet, approved, and its office signed in. */
  async function aFleet(): Promise<{ did: string; office: { authorization: string }; phone: string }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const phone = `+2548${n}5`;
    const m = managers.register({
      companyName: `Uso Haulage ${n}`, contactPhone: phone, contactEmail: `uso-${n}@example.com`, ownerFullName: 'O O', ownerNationalId: `MGR-FACE-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-FACE-${n}`, transportOperatorLicence: `TOL-FACE-${n}`, taxId: `TAX-FACE-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    const office =(await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: m.did, office: bearer(office), phone };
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

  // 2026-12-05 — "THIS IS NOT ME", and a badge photo staff put back or take off (the owner: "build in the order as
  // recommended", the fourth of the five).
  it('a driver says “This is not me”: off every counter at once, their office told; staff put it back with a reason, then take it off', async () => {
    const fleet = await aFleet();
    const idNo = `ID-NOTME-${digits()}`;
    const driver = await aDriver(idNo, fleet.did);
    const other = await aDriver(`ID-NOTME-${digits()}`);
    await send(driver.did, fleet.office, { photoRef: await upload(fleet.office, 'avatar'), idPhotoRef: await upload(fleet.office, 'kyc_id') }).expect(201);
    await decide(driver.did, { accepted: true, idNumber: idNo }).expect(201);
    expect((await shown(driver.did, driver.token).expect(200)).body.photo).toEqual(expect.stringMatching(/^data:image\/png;base64,/));

    const notMe = (who: { authorization: string }) => http().post(`/v1/sbg/fleet/drivers/${driver.did}/badge-photo/not-me`).set(who).send({});
    // Only the driver says it, from their own sign-in: not another driver, not their office, not staff.
    await notMe(other.token).expect(403);
    await notMe(fleet.office).expect(403);
    await notMe(staff).expect(403);
    const said = (await notMe(driver.token).expect(201)).body;
    expect(said.portraitDisputed).toMatchObject({ photoRef: expect.any(String), saidAt: expect.any(String) });
    // Off every counter at once: the driver and their office see no photo; the office is told.
    expect((await shown(driver.did, driver.token).expect(200)).body).toEqual({});
    expect((await shown(driver.did, fleet.office).expect(200)).body).toEqual({});
    expect(await inbox(fleet.office)).toMatch(/says the badge photo is not them/);
    // In front of staff, with the photo for them to look at.
    const list = (await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body as { disputed: Array<{ did: string }> };
    expect(list.disputed.find((r) => r.did === driver.did)).toMatchObject({ fleetName: expect.stringMatching(/^Uso Haulage/), workCountry: 'KE', disputed: { photoRef: said.portraitDisputed.photoRef, saidAt: said.portraitDisputed.saidAt } });
    // Said again: there is nothing on the counters to take off.
    await notMe(driver.token).expect(400);

    // Put back: staff only, with a reason the driver and their office are shown.
    const putBack = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${driver.did}/badge-photo/put-back`).set(who).send(body);
    await putBack(staff, {}).expect(400);
    await putBack(fleet.office, { reason: 'It is them.' }).expect(403);
    expect((await putBack(staff, { reason: 'Their office says it is them, taken last month.', by: 'Amina' }).expect(201)).body.portrait).toMatchObject({ photoRef: said.portraitDisputed.photoRef, upheld: { reason: 'Their office says it is them, taken last month.' } });
    expect((await shown(driver.did, driver.token).expect(200)).body.photo).toEqual(expect.stringMatching(/^data:image\/png;base64,/));
    expect(await inbox(driver.token)).toMatch(/Your badge photo is shown again/);
    expect(await inbox(fleet.office)).toMatch(/is shown again/);
    expect(((await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body as { disputed: Array<{ did: string }> }).disputed.find((r) => r.did === driver.did)).toBeUndefined();
    // A driver who still says so writes to us: “This is not me” no longer takes this one off.
    expect(JSON.stringify((await notMe(driver.token).expect(400)).body)).toMatch(/and kept it/);

    // Taken off by staff: a reason needed, staff only; deleted, and the driver and their office told why.
    const takeOff = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${driver.did}/badge-photo/take-off`).set(who).send(body);
    await takeOff(staff, { reason: '   ' }).expect(400);
    await takeOff(driver.token, { reason: 'Not me.' }).expect(403);
    expect((await takeOff(staff, { reason: 'The driver wrote to us with their ID.', by: 'Brian' }).expect(201)).body.portraitTakenOff).toMatchObject({ reason: 'The driver wrote to us with their ID.', at: expect.any(String) });
    expect((await shown(driver.did, driver.token).expect(200)).body).toEqual({});
    expect(await inbox(driver.token)).toMatch(/Your badge photo was taken off/);
    expect(await inbox(fleet.office)).toMatch(/was taken off/);
    // Their own record says why, for the app to show.
    expect((await http().get(`/v1/sbg/fleet/drivers/${driver.did}`).set(driver.token).expect(200)).body.portraitTakenOff).toMatchObject({ reason: 'The driver wrote to us with their ID.' });
    await takeOff(staff, { reason: 'Again.' }).expect(400);
  });

  // 2026-12-06 — the call button on a badge photo a driver said is not them (the owner: "fixthe recommended weaknesses", the
  // third of the five).
  it('staff call about a photo said not to be the driver: a courier themselves, a fleet’s driver their office, the number for the call button alone', async () => {
    const reach = (did: string, who: { authorization: string }) => http().get(`/v1/sbg/fleet/drivers/${did}/badge-photo/reach`).set(who);
    const disputedRow = async (did: string) => ((await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body as { disputed: Array<Record<string, unknown>> }).disputed.find((r) => r.did === did);

    // A courier, their own photo accepted.
    const idNo = `ID-REACH-${digits()}`;
    const courier = await aDriver(idNo);
    await send(courier.did, courier.token, { photoRef: await upload(courier.token, 'avatar'), idPhotoRef: await upload(courier.token, 'kyc_id') }).expect(201);
    await decide(courier.did, { accepted: true, idNumber: idNo }).expect(201);
    // Nothing said yet: nobody to call about it.
    expect(JSON.stringify((await reach(courier.did, staff).expect(400)).body)).toMatch(/nobody to call about it/);
    await http().post(`/v1/sbg/fleet/drivers/${courier.did}/badge-photo/not-me`).set(courier.token).send({}).expect(201);
    // The row says who the button rings before it is pressed, and carries no number.
    const row = await disputedRow(courier.did);
    expect(row).toMatchObject({ reach: 'driver' });
    expect(JSON.stringify(row)).not.toContain(courier.mobile.slice(1));
    // Pressed: the courier's own phone, kept by no cache; staff's alone.
    const rung = await reach(courier.did, staff).expect(200);
    expect(rung.body).toEqual({ who: 'driver', held: true, phone: courier.mobile });
    expect(rung.headers['cache-control']).toMatch(/no-store/);
    await reach(courier.did, courier.token).expect(403);
    // The look is recorded against whoever asked: here the shared staff key, by its own name.
    const vaultRef = app.get(DriverService).get(courier.did).vaultRef!;
    expect(app.get(IdentityVault).getAccessLog().filter((r) => r.vaultRef === vaultRef && r.purpose === 'badge-photo-dispute')).toEqual([expect.objectContaining({ requesterDid: 'glos-operator' })]);

    // A fleet's driver: their office's number, never the driver's own.
    const fleet = await aFleet();
    const fleetIdNo = `ID-REACH-${digits()}`;
    const driver = await aDriver(fleetIdNo, fleet.did);
    await send(driver.did, fleet.office, { photoRef: await upload(fleet.office, 'avatar'), idPhotoRef: await upload(fleet.office, 'kyc_id') }).expect(201);
    await decide(driver.did, { accepted: true, idNumber: fleetIdNo }).expect(201);
    await http().post(`/v1/sbg/fleet/drivers/${driver.did}/badge-photo/not-me`).set(driver.token).send({}).expect(201);
    expect(await disputedRow(driver.did)).toMatchObject({ reach: 'office' });
    expect((await reach(driver.did, staff).expect(200)).body).toEqual({ who: 'office', held: true, phone: fleet.phone });
    await reach(driver.did, fleet.office).expect(403);
    await reach(driver.did, driver.token).expect(403);
    // Decided: nobody to call about it any more.
    await http().post(`/v1/sbg/fleet/drivers/${driver.did}/badge-photo/take-off`).set(staff).send({ reason: 'We called their office: it is somebody else.' }).expect(201);
    await reach(driver.did, staff).expect(400);
  });

  it('staff find a driver by badge number, and a renewed card’s number is read by two of them before a photo is accepted with it', async () => {
    const idNo = `ID-RENEW-${digits()}`;
    const courier = await aDriver(idNo);
    const badge = (await http().get(`/v1/sbg/fleet/drivers/${courier.did}`).set(courier.token).expect(200)).body.badgeId as string;
    expect(badge).toMatch(/^DRV-[0-9A-F]{8}$/);
    const find = (typed: string, who: { authorization: string } = staff) => http().get('/v1/sbg/fleet/drivers/badge-photos/find').query({ badge: typed }).set(who);
    await find('').expect(400);
    await find(badge, courier.token).expect(403);
    expect((await find('NOBODY-1').expect(200)).body.items).toEqual([]);
    // The number on the badge, with or without its first letters, in any case.
    expect((await find(badge.slice(4).toLowerCase()).expect(200)).body.items).toEqual([expect.objectContaining({ did: courier.did, badgeId: badge, workCountry: 'KE' })]);
    expect((await find(badge).expect(200)).body.items[0]).not.toHaveProperty('portrait');

    // A new photo with a photo of their renewed card, whose number is new.
    const face = await upload(courier.token, 'avatar');
    await send(courier.did, courier.token, { photoRef: face, idPhotoRef: await upload(courier.token, 'kyc_id') }).expect(201);
    expect((await find(badge).expect(200)).body.items[0]).toMatchObject({ waiting: true });
    const newNo = `ID-RENEW-${digits()}`;
    await decide(courier.did, { accepted: true, idNumber: newNo }).expect(400);

    const readIt = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${courier.did}/renewed-id`).set(who).send(body);
    const confirm = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${courier.did}/renewed-id/confirm`).set(who).send(body);
    await readIt(courier.token, { idNumber: newNo }).expect(403);
    await readIt(staff, { idNumber: idNo, by: 'Amina' }).expect(400);
    expect((await readIt(staff, { idNumber: newNo, by: 'Amina' }).expect(201)).body.renewedId).toMatchObject({ by: 'Amina', mine: true, at: expect.any(String) });
    // In the queue: who read it and when, never the number.
    const row = ((await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body.items as Array<{ did: string }>).find((r) => r.did === courier.did);
    expect(row).toMatchObject({ renewedId: { by: 'Amina', at: expect.any(String) } });
    expect(JSON.stringify(row)).not.toContain(newNo);
    // Not by the same person twice; somebody else reading another number is told so.
    await confirm(staff, { idNumber: newNo, by: 'Amina' }).expect(403);
    expect(JSON.stringify((await confirm(staff, { idNumber: `${newNo}9`, by: 'Brian' }).expect(400)).body)).toMatch(/not the number the first member of staff read/);
    expect((await confirm(staff, { idNumber: newNo, by: 'Brian' }).expect(201)).body).toEqual({ did: courier.did, recorded: true });
    expect(await inbox(courier.token)).toMatch(/Your renewed ID card is on record/);
    // The old number no longer accepts the photo; the renewed card's does.
    await decide(courier.did, { accepted: true, idNumber: idNo }).expect(400);
    await decide(courier.did, { accepted: true, idNumber: newNo }).expect(201);
    expect((await find(badge).expect(200)).body.items[0].portrait).toMatchObject({ photoRef: face });
    // Nothing waits any more.
    await confirm(staff, { idNumber: newNo, by: 'Amina' }).expect(400);
  });

  // 2026-12-06 — a driver's badge photo history, for staff alone (the owner: "fixthe recommended weaknesses", the fifth of the
  // five).
  it('a driver’s badge photo history: each step with who did it and why, newest first, for staff alone; never a number, a phone or a photo', async () => {
    const history = (did: string, who: { authorization: string } = staff) => http().get(`/v1/sbg/fleet/drivers/${did}/badge-photo/history`).set(who);
    const idNo = `ID-HIST-${digits()}`;
    const courier = await aDriver(idNo);
    const first = await history(courier.did).expect(200);
    expect(first.body).toEqual({ did: courier.did, items: [] });
    expect(first.headers['cache-control']).toMatch(/no-store/);

    const photoRef = await upload(courier.token, 'avatar');
    const idPhotoRef = await upload(courier.token, 'kyc_id');
    await send(courier.did, courier.token, { photoRef, idPhotoRef }).expect(201);
    await decide(courier.did, { accepted: true, idNumber: idNo, by: 'Amina' }).expect(201);
    await http().post(`/v1/sbg/fleet/drivers/${courier.did}/badge-photo/not-me`).set(courier.token).send({}).expect(201);
    await http().get(`/v1/sbg/fleet/drivers/${courier.did}/badge-photo/reach`).set(staff).expect(200);
    await http().post(`/v1/sbg/fleet/drivers/${courier.did}/badge-photo/take-off`).set(staff).send({ reason: 'We called them: it is somebody else.', by: 'Brian' }).expect(201);
    const read = await history(courier.did).expect(200);
    expect(read.body.items).toEqual([
      { act: 'takenOff', at: expect.any(String), who: 'staff', by: 'Brian', reason: 'We called them: it is somebody else.', disputed: true },
      // The number looked up by the shared staff key, by its own name: who asked, never the number.
      { act: 'called', at: expect.any(String), who: 'staff', by: 'glos-operator', reach: 'driver' },
      { act: 'notMe', at: expect.any(String), who: 'driver' },
      { act: 'accepted', at: expect.any(String), who: 'staff', by: 'Amina' },
      { act: 'sent', at: expect.any(String), who: 'driver' },
    ]);
    const said = JSON.stringify(read.body);
    for (const kept of [idNo, courier.mobile, courier.mobile.slice(1), photoRef, idPhotoRef]) expect(said).not.toContain(kept);
    expect(read.headers['cache-control']).toMatch(/no-store/);

    // Staff's alone: not the driver themselves, not a fleet's office.
    const fleet = await aFleet();
    await history(courier.did, courier.token).expect(403);
    await history(courier.did, fleet.office).expect(403);
    // A driver nobody holds.
    await history('did:glos:nobody-here').expect(404);
  });

  // 2026-12-06 — ID NUMBERS TYPED AT COUNTERS THAT WERE NOT THE DRIVER'S (the owner: "fix 3 and 4", the third): counted with
  // where they were typed, never the number; the third in a day tells the driver and their office, and waits for staff.
  it('numbers typed at counters that were not the driver’s: the third in a day tells the driver and waits for staff, who say what they found; never a number', async () => {
    const drivers = app.get(DriverService);
    const idNo = `ID-MISS-${digits()}`;
    const rider = drivers.register({ displayName: `Miss ${digits()}`, fullName: 'Miss Rider', nationalId: idNo, mobile: `+2547${digits()}3`.slice(0, 13), licenceClasses: ['bike'], jurisdiction: 'KE' } as never);
    const bike = app.get(VehicleService).register({ plate: `KMI ${digits().slice(0, 3)}M`, vehicleClass: 'bike', ownerName: 'Miss' } as never);
    app.get(FleetService).couple(rider.did, bike.vehicleId);
    declared(app, 'driver', rider.did);
    const pass = app.get(FleetService).handoverQrFor(rider.did)!;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: rider.did, type: 'client_credentials' }).expect(201)).body.access_token);
    const check = (idNumber: string) => http().post('/v1/sbg/fleet/badges/check-id').set(staff).send({ driverBadgeId: pass, idNumber });
    type Row = { did: string; badgeId?: string; misses: { count: number; since: string; toldAt: string; places: Array<{ at?: string; staff?: boolean; name?: string }> } };
    const listed = async () => (await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body.idMisses as Row[];
    const seen = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${rider.did}/badge-id-misses/seen`).set(who).send(body);
    const wrong = [1, 2, 3].map((n) => `ID-WRONG-${n}-${digits()}`);

    expect((await check(wrong[0]).expect(201)).body).toEqual({ matches: false });
    expect((await check(wrong[1]).expect(201)).body).toEqual({ matches: false });
    expect((await listed()).find((r) => r.did === rider.did)).toBeUndefined();
    expect(await inbox(token)).not.toMatch(/A counter could not match your ID/);
    expect((await check(wrong[2]).expect(201)).body).toEqual({ matches: false });
    const row = (await listed()).find((r) => r.did === rider.did)!;
    expect(row).toMatchObject({ badgeId: drivers.get(rider.did).badgeId, reach: 'driver', misses: { count: 3, since: expect.any(String), toldAt: expect.any(String), places: [{ at: expect.any(String), staff: true }, { at: expect.any(String), staff: true }, { at: expect.any(String), staff: true }] } });
    // Told, in the driver's own bell, how often and where the last was typed.
    const bell = await inbox(token);
    expect(bell).toMatch(/A counter could not match your ID/);
    expect(bell).toMatch(/3 times within a day, .*the last one by SeeBuyGet staff in the console\./);
    // Never a number typed: not on staff's list, not in the bell.
    const list = JSON.stringify(await listed());
    for (const n of [...wrong, idNo]) {
      expect(list).not.toContain(n);
      expect(bell).not.toContain(n);
    }

    // 2026-12-06 — called while it waits (the owner: "fix as recommended", the fourth): a courier on their own phone, the
    // number asked by staff alone and handed to the call button, never kept on the list.
    const reach = (who: { authorization: string }) => http().get(`/v1/sbg/fleet/drivers/${rider.did}/badge-photo/reach`).set(who);
    await reach(token).expect(403);
    expect((await reach(staff).expect(200)).body).toEqual({ who: 'driver', held: true, phone: expect.stringMatching(/^\+2547\d+$/) });
    expect(JSON.stringify(await listed())).not.toMatch(/"phone"/);

    // Looked into: staff's alone, with what they found; then off the list, and the steps in the history.
    const fleet = await aFleet();
    await seen(token, { reason: 'It was me.' }).expect(403);
    await seen(fleet.office, { reason: 'Our driver.' }).expect(403);
    expect((await seen(staff, { reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    expect((await seen(staff, { reason: 'The shop had another driver in front of them.', by: 'Amina' }).expect(201)).body).toEqual({ did: rider.did });
    expect((await listed()).find((r) => r.did === rider.did)).toBeUndefined();
    expect((await seen(staff, { reason: 'Again.', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    // Nothing waits now: nobody to call about it.
    expect(JSON.stringify((await reach(staff).expect(400)).body)).toMatch(/nobody to call about it/);
    const steps = (await http().get(`/v1/sbg/fleet/drivers/${rider.did}/badge-photo/history`).set(staff).expect(200)).body.items;
    expect(steps).toEqual([
      { act: 'idMissesSeen', at: expect.any(String), who: 'staff', by: 'Amina', reason: 'The shop had another driver in front of them.', count: 3 },
      { act: 'called', at: expect.any(String), who: 'staff', by: expect.any(String), reach: 'driver' },
      { act: 'idMisses', at: expect.any(String), count: 3, where: [{ staff: true }] },
    ]);
    for (const n of wrong) expect(JSON.stringify(steps)).not.toContain(n);
    // The right number after all that: theirs, as ever.
    expect((await check(idNo).expect(201)).body).toEqual({ matches: true });
  });

  // 2026-12-06 — AND FOR THE SHOP OR HUB (the owner: "fix as recommended", the fifth): numbers typed at one shop that were not
  // the driver's, for five different drivers in a day, put the shop before staff by its name and how many — never a number or
  // a driver — until one of them says what they found.
  it('a shop that typed numbers that were not the driver’s for five drivers in a day is before staff by its name and how many; looked into with what was found', async () => {
    const drivers = app.get(DriverService);
    const shifts = app.get(FleetService);
    const u = digits();
    const shopName = `Five Shop ${u}`;
    const hours = { open: '00:00', close: '23:59' };
    const reg = await staffOnboardsShop(() => http(), staff, {
        shopName, zone: `Five${u}`, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours },
        fullName: `${shopName} owner`, nationalId: `ID-FIVE-SHOP-${u}`, mobile: `+2547${u}7`, deviceImei: `IMEI-FIVE-${u}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      });
    expect({ status: reg.status, refused: reg.status === 201 ? undefined : reg.body }).toEqual({ status: 201, refused: undefined });
    const shopDid = reg.body.did as string;
    declared(app, 'shop', shopDid);
    const shop = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did: shopDid }).expect(201)).body.access_token);
    // Five couriers on shift, each with their badge.
    const riders: Array<{ did: string; idNo: string; pass: string }> = [];
    for (let i = 0; i < 5; i += 1) {
      const idNo = `ID-FIVE-${i}-${digits()}`;
      const r = drivers.register({ displayName: `Five ${digits()}`, fullName: 'Five Rider', nationalId: idNo, mobile: `+2547${digits()}6`.slice(0, 13), licenceClasses: ['bike'], jurisdiction: 'KE' } as never);
      const bike = app.get(VehicleService).register({ plate: `KFV ${digits().slice(0, 3)}${'ABCDE'[i]}`, vehicleClass: 'bike', ownerName: 'Five' } as never);
      shifts.couple(r.did, bike.vehicleId);
      declared(app, 'driver', r.did);
      riders.push({ did: r.did, idNo, pass: shifts.handoverQrFor(r.did)! });
    }
    const check = (who: { authorization: string }, pass: string) => http().post('/v1/sbg/fleet/badges/check-id').set(who).send({ driverBadgeId: pass, idNumber: `ID-NOT-${digits()}` });
    type CounterRow = { did: string; name?: string; kind?: string; country?: string; drivers: number; since: string; toldAt: string; share?: { missed: number; checked: number } };
    const listed = async () => ((await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body.idMissCounters as CounterRow[]).filter((r) => r.did === shopDid);
    const seen = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/counters/${shopDid}/badge-id-misses/seen`).set(who).send(body);

    // Four drivers: nothing before staff.
    for (const r of riders.slice(0, 4)) expect((await check(shop, r.pass).expect(201)).body).toEqual({ matches: false });
    expect(await listed()).toEqual([]);
    // Staff typing for the fifth is no counter's.
    expect((await check(staff, riders[4].pass).expect(201)).body).toEqual({ matches: false });
    expect(await listed()).toEqual([]);
    // The fifth at the shop: before staff by the shop's name, which it is, where, and how many drivers — of how many checked
    // there that day: staff's typing is no counter's (the owner: "fix all as recommended", the third).
    expect((await check(shop, riders[4].pass).expect(201)).body).toEqual({ matches: false });
    expect(await listed()).toEqual([{ did: shopDid, name: shopName, kind: 'shop', country: 'KE', drivers: 5, since: expect.any(String), toldAt: expect.any(String), share: { missed: 5, checked: 5 } }]);
    const list = JSON.stringify(await listed());
    for (const r of riders) {
      expect(list).not.toContain(r.did);
      expect(list).not.toContain(r.idNo);
    }
    // 2026-12-06 — call the shop (the owner: "fix all as recommended", the second): staff's alone, while it waits, asked when
    // the button is pressed and kept by no cache. The shop's own mobile, for the console to dial.
    const reach = (who: { authorization: string }, did = shopDid) => http().get(`/v1/sbg/fleet/counters/${did}/reach`).set(who);
    const shopRef = app.get(AgentService).find(shopDid)!.vaultRef;
    const looks = () => app.get(IdentityVault).getAccessLog().filter((r) => r.vaultRef === shopRef && r.purpose === 'badge-id-miss-counter');
    await reach(shop).expect(403);
    expect(looks()).toHaveLength(0);
    const called = await reach(staff).expect(200);
    expect(called.body).toEqual({ who: 'shop', held: true, phone: `+2547${u}7` });
    expect(called.headers['cache-control']).toMatch(/no-store/);
    // The shop's vault opened once, with a receipt saying why.
    expect(looks()).toHaveLength(1);
    // Looked into: staff's alone, with what was found; then off the list.
    await seen(shop, { reason: 'All fine here.' }).expect(403);
    expect((await seen(staff, { reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    expect((await seen(staff, { reason: 'A new clerk typed the number on the wrong line; shown how.', by: 'Amina' }).expect(201)).body).toEqual({ did: shopDid });
    expect(await listed()).toEqual([]);
    expect((await seen(staff, { reason: 'Again.', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    // Once looked into, nobody can look its number up about that any more: refused before the vault is opened.
    expect((await reach(staff).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    expect(looks()).toHaveLength(1);
    // 2026-12-06 — its history (the owner: "fix all as recommended", the fourth): staff's alone, newest first, kept by no cache —
    // what was found and by whom, the call and by whom, staff told and of how many; never a driver, never a number.
    const history = (who: { authorization: string }, did = shopDid) => http().get(`/v1/sbg/fleet/counters/${did}/badge-id-misses/history`).set(who);
    await history(shop).expect(403);
    const read = await history(staff).expect(200);
    expect(read.headers['cache-control']).toMatch(/no-store/);
    expect(read.body).toEqual({
      did: shopDid,
      items: [
        { act: 'seen', at: expect.any(String), drivers: 5, by: 'Amina', reason: 'A new clerk typed the number on the wrong line; shown how.' },
        { act: 'called', at: expect.any(String), drivers: 5, by: expect.any(String), reach: 'shop' },
        { act: 'told', at: expect.any(String), drivers: 5, checked: 5 },
      ],
    });
    const steps = JSON.stringify(read.body);
    for (const r of riders) {
      expect(steps).not.toContain(r.did);
      expect(steps).not.toContain(r.idNo);
    }
    expect(steps).not.toContain(`+2547${u}7`);
    expect((await history(staff, 'did:glos:nobody-here').expect(200)).body).toEqual({ did: 'did:glos:nobody-here', items: [] });
    // A counter nobody holds has nothing waiting.
    await http().post('/v1/sbg/fleet/counters/did:glos:nobody-here/badge-id-misses/seen').set(staff).send({ reason: 'Looked.', by: 'Amina' }).expect(400);
    await reach(staff, 'did:glos:nobody-here').expect(400);
    // 2026-12-07 — found again by part of its name once it left the list (the owner: "Still many weaknesses, fix them as well",
    // W1): staff's alone, kept by no cache, matched on its name alone, what is kept said in a count and a date; paged after the
    // reader's countries are kept; never a step's words, a driver, a number or a phone.
    const find = (who: { authorization: string }, q: string, page: Record<string, string> = {}) => http().get('/v1/sbg/fleet/counters/find').query({ q, ...page }).set(who);
    await find(shop, `five shop ${u}`).expect(403);
    expect((await find(staff, '   ').expect(400)).body).toMatchObject({ code: 'FIELD_REQUIRED' });
    const found = await find(staff, `shop ${u} FIVE`).expect(200);
    expect(found.headers['cache-control']).toMatch(/no-store/);
    expect(found.body).toEqual({ items: [{ did: shopDid, name: shopName, kind: 'shop', country: 'KE', steps: 3, lastAt: read.body.items[0].at, waiting: false }] });
    expect((await find(staff, `shop ${u} FIVE`, { limit: '1', offset: '0' }).expect(200)).body).toEqual({ items: found.body.items, total: 1 });
    // Its owner, their ID number and the shop's mobile find nothing: the name alone is looked in.
    for (const q of [`${shopName} owner`, `ID-FIVE-SHOP-${u}`, `+2547${u}7`]) expect((await find(staff, q).expect(200)).body).toEqual({ items: [] });
    const kept = JSON.stringify(found.body);
    for (const r of riders) {
      expect(kept).not.toContain(r.did);
      expect(kept).not.toContain(r.idNo);
    }
    expect(kept).not.toContain(`+2547${u}7`);
    expect(kept).not.toContain('A new clerk');
  });

  // 2026-12-06 — GIVE THE BADGE A NEW CODE (the owner: "fix as recommended", the third): staff's alone, with why, while the
  // numbers wait; the old code and QR code stop at once, the phone's new ones work, and the driver is told — never why.
  it('a badge given a new code by staff while numbers wait: the old one stops, the new one works, the list says when and by whom', async () => {
    const drivers = app.get(DriverService);
    const shifts = app.get(FleetService);
    const idNo = `ID-NEW-${digits()}`;
    const rider = drivers.register({ displayName: `New ${digits()}`, fullName: 'New Code Rider', nationalId: idNo, mobile: `+2547${digits()}4`.slice(0, 13), licenceClasses: ['bike'], jurisdiction: 'KE' } as never);
    const bike = app.get(VehicleService).register({ plate: `KNC ${digits().slice(0, 3)}N`, vehicleClass: 'bike', ownerName: 'New' } as never);
    shifts.couple(rider.did, bike.vehicleId);
    declared(app, 'driver', rider.did);
    const oldQr = shifts.handoverQrFor(rider.did)!;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: rider.did, type: 'client_credentials' }).expect(201)).body.access_token);
    const check = (shown: string, idNumber: string) => http().post('/v1/sbg/fleet/badges/check-id').set(staff).send({ driverBadgeId: shown, idNumber });
    for (let n = 1; n <= 3; n += 1) expect((await check(oldQr, `ID-WRONG-${n}-${digits()}`).expect(201)).body).toEqual({ matches: false });
    type Row = { did: string; misses: { count: number; newCode?: { at: string; by?: string } } };
    const listed = async () => ((await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body.idMisses as Row[]).find((r) => r.did === rider.did);
    expect((await listed())?.misses).not.toHaveProperty('newCode');
    const newCode = (who: { authorization: string }, body: Record<string, unknown>, did = rider.did) => http().post(`/v1/sbg/fleet/drivers/${did}/badge-pass/new-code`).set(who).send(body);

    // Staff's alone: not the driver's, not an office's. Refused with no reason, and for a driver nobody holds: nothing changes.
    const fleet = await aFleet();
    await newCode(token, { reason: 'Mine.' }).expect(403);
    await newCode(fleet.office, { reason: 'Ours.' }).expect(403);
    expect((await newCode(staff, { reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    await newCode(staff, { reason: 'Not ours.', by: 'Amina' }, 'did:glos:nobody-here').expect(404);
    expect(shifts.handoverQrFor(rider.did)).toBe(oldQr);

    // Given: the list says when and by whom, so nobody gives it another unknowing.
    expect((await newCode(staff, { reason: 'Three numbers at counters were not theirs.', by: 'Amina' }).expect(201)).body).toEqual({ did: rider.did, at: expect.any(String) });
    expect((await listed())?.misses).toMatchObject({ count: 3, newCode: { at: expect.any(String), by: 'Amina' } });
    // The old QR code is refused at a counter; the one the driver's phone shows now works.
    const session = (await http().get(`/v1/sbg/fleet/drivers/${rider.did}/session`).set(token).expect(200)).body as { handoverQr?: string };
    expect(session.handoverQr).toEqual(expect.any(String));
    expect(session.handoverQr).not.toBe(oldQr);
    expect((await check(oldQr, idNo).expect(403)).body).toMatchObject({ code: 'DRIVER_PASS_WRONG' });
    expect((await check(session.handoverQr!, idNo).expect(201)).body).toEqual({ matches: true });
    // The driver is told, in one tap where the new code is — never why.
    const bell = await inbox(token);
    expect(bell).toMatch(/SeeBuyGet staff gave your badge a new code and a new QR code/);
    expect(bell).toMatch(/\?go=badge/);
    expect(bell).not.toMatch(/Three numbers at counters were not theirs/);
    // Kept in the history with who and why; never a code.
    const steps = (await http().get(`/v1/sbg/fleet/drivers/${rider.did}/badge-photo/history`).set(staff).expect(200)).body.items as Array<Record<string, unknown>>;
    expect(steps[0]).toEqual({ act: 'newCode', at: expect.any(String), who: 'staff', by: 'Amina', reason: 'Three numbers at counters were not theirs.' });
    expect(JSON.stringify(steps)).not.toContain(oldQr.split(':')[0].slice(-6));
    expect(JSON.stringify(steps)).not.toContain(session.handoverQr!.split(':')[0].slice(-6));

    // Looked into: off the list, the new code with it. Off shift, no code runs: refused, and said so.
    await http().post(`/v1/sbg/fleet/drivers/${rider.did}/badge-id-misses/seen`).set(staff).send({ reason: 'Their phone had been lent out; it is back.', by: 'Amina' }).expect(201);
    expect(await listed()).toBeUndefined();
    shifts.uncouple(rider.did);
    expect((await newCode(staff, { reason: 'Again.', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
  });

  // 2026-12-06 — the owner: "fix all as recommended", the first. It was `fleet/drivers/:did/suspend`: no reason, nobody named,
  // nobody told, no way back.
  it('a driver stopped by staff, with why: the shift ends, no counter hands them anything, and they are let drive again the same way', async () => {
    const drivers = app.get(DriverService);
    const shifts = app.get(FleetService);
    const idNo = `ID-STOP-${digits()}`;
    const rider = drivers.register({ displayName: `Stop ${digits()}`, fullName: 'Stopped Rider', nationalId: idNo, mobile: `+2547${digits()}5`.slice(0, 13), licenceClasses: ['bike'], jurisdiction: 'KE' } as never);
    const bike = app.get(VehicleService).register({ plate: `KST ${digits().slice(0, 3)}S`, vehicleClass: 'bike', ownerName: 'Stop' } as never);
    shifts.couple(rider.did, bike.vehicleId);
    declared(app, 'driver', rider.did);
    const qr = shifts.handoverQrFor(rider.did)!;
    const token = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: rider.did, type: 'client_credentials' }).expect(201)).body.access_token);
    const stop = (who: { authorization: string }, body: Record<string, unknown>, did = rider.did) => http().post(`/v1/sbg/fleet/drivers/${did}/stop`).set(who).send(body);
    const again = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${rider.did}/drive-again`).set(who).send(body);
    type Row = { did: string; stopped?: { reason: string; at: string; by?: string }; reach?: string };
    const listed = async () => ((await http().get('/v1/sbg/fleet/drivers/badge-photos').set(staff).expect(200)).body.stopped as Row[]).find((r) => r.did === rider.did);

    // Staff's alone: not the driver's, not an office's. Refused with no reason, and for a driver nobody holds: nothing changes.
    const fleet = await aFleet();
    await stop(token, { reason: 'Me.' }).expect(403);
    await stop(fleet.office, { reason: 'Ours.' }).expect(403);
    expect((await stop(staff, { reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    await stop(staff, { reason: 'Who?', by: 'Amina' }, 'did:glos:nobody-here').expect(404);
    expect(shifts.activeForDriver(rider.did)).toBeDefined();
    expect(await listed()).toBeUndefined();

    // Stopped: the shift under way ends, so its pass is refused at every counter.
    expect((await stop(staff, { reason: 'The ID shown at two shops was not theirs.', by: 'Amina' }).expect(201)).body).toEqual({
      did: rider.did,
      stoppedByStaff: { reason: 'The ID shown at two shops was not theirs.', at: expect.any(String) },
      shiftEnded: true,
    });
    expect(shifts.activeForDriver(rider.did)).toBeUndefined();
    await http().post('/v1/sbg/fleet/badges/check-id').set(staff).send({ driverBadgeId: qr, idNumber: idNo }).expect(403);
    // No new shift, saying why to the driver.
    expect(() => shifts.couple(rider.did, bike.vehicleId)).toThrow(/SeeBuyGet staff stopped you from driving on .+: The ID shown at two shops was not theirs\./);
    // The driver's own view: why and when, never who. Their bell says why.
    const mine = (await http().get(`/v1/sbg/fleet/drivers/${rider.did}`).set(token).expect(200)).body;
    expect(mine.stoppedByStaff).toEqual({ reason: 'The ID shown at two shops was not theirs.', at: expect.any(String) });
    const bell = await inbox(token);
    expect(bell).toMatch(/SeeBuyGet staff stopped you from driving/);
    expect(bell).toMatch(/The ID shown at two shops was not theirs/);
    expect(bell).not.toMatch(/Amina/);
    // Staff's list: who, when and why, and who the call button rings.
    expect(await listed()).toMatchObject({ did: rider.did, stopped: { reason: 'The ID shown at two shops was not theirs.', at: expect.any(String), by: 'Amina' }, reach: 'driver' });
    expect((await stop(staff, { reason: 'Again.', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });

    // Let drive again: staff's alone, with why.
    await again(token, { reason: 'Me.' }).expect(403);
    expect((await again(staff, { reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    // 2026-12-07 — only the stop staff read, by the time on staff's list as the console sends it: another stop's time is refused,
    // and the stop stands (the second review of W5).
    const readAt = (await listed())!.stopped!.at;
    expect((await again(staff, { reason: 'Their office showed us the renewed card.', by: 'Amina', stoppedAt: '2026-01-01T00:00:00.000Z' }).expect(400)).body).toMatchObject({
      code: 'INVALID_STATE',
      detail: expect.stringContaining('stopped again since you read their record'),
    });
    expect(await listed()).toBeDefined();
    expect((await again(staff, { reason: 'Their office showed us the renewed card.', by: 'Amina', stoppedAt: readAt }).expect(201)).body).toEqual({ did: rider.did, stopped: false });
    expect(await listed()).toBeUndefined();
    expect((await http().get(`/v1/sbg/fleet/drivers/${rider.did}`).set(token).expect(200)).body).not.toHaveProperty('stoppedByStaff');
    expect(await inbox(token)).toMatch(/You can drive again/);
    expect(shifts.couple(rider.did, bike.vehicleId)).toMatchObject({ driverDid: rider.did });
    await again(staff, { reason: 'Again.', by: 'Amina' }).expect(400);
    // Both kept in the history, with who and why.
    const steps = (await http().get(`/v1/sbg/fleet/drivers/${rider.did}/badge-photo/history`).set(staff).expect(200)).body.items as Array<Record<string, unknown>>;
    expect(steps.slice(0, 2)).toEqual([
      { act: 'driveAgain', at: expect.any(String), who: 'staff', by: 'Amina', reason: 'Their office showed us the renewed card.' },
      { act: 'stopped', at: expect.any(String), who: 'staff', by: 'Amina', reason: 'The ID shown at two shops was not theirs.' },
    ]);
    // A driver with no shift under way is stopped all the same, and the answer says no shift was ended.
    shifts.uncouple(rider.did);
    expect((await stop(staff, { reason: 'Stopped again while we look into a new report.', by: 'Amina' }).expect(201)).body).toMatchObject({ shiftEnded: false });
    // The door that set an account's status as a closed one's, with no reason, is gone.
    await http().post(`/v1/sbg/fleet/drivers/${rider.did}/suspend`).set(staff).send({}).expect(404);
  });
});
