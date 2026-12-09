import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { CarriageContractService } from '../src/modules/pudo/carriage-contract.service';
import { FleetOverflowService } from '../src/modules/pudo/fleet-overflow.service';
import { NotificationDispatcher } from '../src/modules/pudo/notification-dispatcher.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { PersonService } from '../src/modules/pudo/person.service';
import { OutboxMailSender } from '../src/foundation/mail/outbox-mail.sender';
import { OutboxSmsSender } from '../src/foundation/sms/outbox-sms.sender';

/**
 * 2026-12-07 — A FLEET STOPPED BY SEEBUYGET STAFF, OVER THE WIRE (the owner: "Still many weaknesses, fix them as well", W5). It
 * was `fleet/managers/:did/suspend`: no reason, nobody named, nobody told, no way back, and the fleet marked as a closed
 * account. Now staff alone stop it, with why and their name; it stays active — its office signs in and reads why at the top of
 * its dashboard, its drivers that it is stopped; nothing new is taken; who did it is kept where only staff read it; and the way
 * back takes why as well.
 */
describe('a fleet stopped by SeeBuyGet staff — over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let staff: { authorization: string };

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

  /** A fleet, active unless said, and its office signed in. */
  /** `signedUp`: the fleet filled in the front page's form itself, so its contact address is its own (round 3). */
  async function aFleet(active = true, signedUp = false): Promise<{ did: string; company: string; office: { authorization: string } }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const company = `Stop Haulage ${n}`;
    const m = managers.register({
      companyName: company, contactPhone: `+2548${n}7`, contactEmail: `stop-${n}@example.com`, ownerFullName: 'S S', ownerNationalId: `MGR-STOP-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-STOP-${n}`, transportOperatorLicence: `TOL-STOP-${n}`, taxId: `TAX-STOP-${n}` },
    }, { signedUp });
    if (active) {
      managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
      managers.decideKyc(m.did, true);
      managers.recordBond(m.did);
    }
    const office = (await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: m.did, company, office: bearer(office) };
  }

  /** An approved driver of that fleet, and their sign-in. */
  async function aDriver(fleetDid: string): Promise<{ did: string; token: { authorization: string } }> {
    const drivers = app.get(DriverService);
    const n = digits();
    const d = drivers.register({ displayName: `Stop ${n}`, fullName: `Stop Driver ${n}`, nationalId: `ID-STOP-${n}`, mobile: `+2547${n}3`, licenceClasses: ['truck'], licenceNumber: `L-STOP-${n}`, licenceExpiresAt: '2031-01-01', criminalRecordClear: true, managerDid: fleetDid } as never);
    drivers.submitKyc(d.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(d.did, true);
    const token = (await http().post('/v1/auth/token').send({ role: 'driver', did: d.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: d.did, token: bearer(token) };
  }

  const stop = (who: { authorization: string }, did: string, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/managers/${did}/stop`).set(who).send(body);
  const again = (who: { authorization: string }, did: string, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/managers/${did}/work-again`).set(who).send(body);
  const history = (who: { authorization: string }, did: string) => http().get(`/v1/sbg/fleet/managers/${did}/staff-history`).set(who);
  const inbox = async (who: { authorization: string }) => JSON.stringify((await http().get('/v1/sbg/notifications/inbox').set(who).expect(200)).body);

  it('the services that refuse a stopped fleet’s new work are given what they ask it with (no door left open by a missing service)', () => {
    expect((app.get(CarriageContractService) as unknown as { managers?: unknown }).managers).toBeInstanceOf(FleetManagerService);
    expect((app.get(FleetOverflowService) as unknown as { managers?: unknown }).managers).toBeInstanceOf(FleetManagerService);
    expect((app.get(NotificationDispatcher) as unknown as { drivers?: unknown }).drivers).toBeInstanceOf(DriverService);
  });

  it('staff alone stop a fleet, with why and their name: still active, its office reads why, its drivers that it is stopped — never who; the way back the same', async () => {
    const f = await aFleet();
    const other = await aFleet();
    const d = await aDriver(f.did);

    // Staff's alone: not its own office's, not its driver's, not another fleet's. With no reason, or a fleet nobody holds: nothing.
    await stop(f.office, f.did, { reason: 'Ours.' }).expect(403);
    await stop(d.token, f.did, { reason: 'Mine.' }).expect(403);
    await stop(other.office, f.did, { reason: 'Theirs.' }).expect(403);
    expect((await stop(staff, f.did, { reason: '   ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    await stop(staff, 'did:glos:nobody-here', { reason: 'Who?', by: 'Amina' }).expect(404);
    // A fleet not working yet has nothing to stop.
    const draft = await aFleet(false);
    expect((await stop(staff, draft.did, { reason: 'Early.', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    expect((await history(staff, f.did).expect(200)).body).toEqual({ did: f.did, items: [] });

    // Stopped: why and when in the answer, never who.
    const stopped = (await stop(staff, f.did, { reason: 'Two parcels went missing on its runs this week.', by: 'Amina' }).expect(201)).body;
    expect(stopped).toEqual({ did: f.did, stoppedByStaff: { reason: 'Two parcels went missing on its runs this week.', at: expect.any(String) } });
    expect((await stop(staff, f.did, { reason: 'Again.', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });

    // Its office: still signed in, still ACTIVE; why at the top of its dashboard and on its own record; the bell says why — never who.
    const dash = (await http().get('/v1/sbg/fleet/dashboard').set(f.office).expect(200)).body;
    expect(dash.stopped).toEqual({ reason: 'Two parcels went missing on its runs this week.', at: stopped.stoppedByStaff.at });
    const own = (await http().get(`/v1/sbg/fleet/managers/${f.did}`).set(f.office).expect(200)).body;
    expect(own).toMatchObject({ status: 'ACTIVE', stoppedByStaff: { reason: 'Two parcels went missing on its runs this week.' } });
    expect(JSON.stringify(own)).not.toContain('Amina');
    const officeBell = await inbox(f.office);
    expect(officeBell).toContain('SeeBuyGet staff stopped your fleet from taking new work');
    expect(officeBell).toContain('Staff wrote: “Two parcels went missing on its runs this week.”');
    expect(officeBell).not.toContain('Amina');
    // No new line offered while stopped.
    // 2026-12-07 — said as a carrier not taking new work, with its sentence, as declaring a run is (the review of W5).
    // 2026-12-07 — and with its own name in the sentence, so a reader of several fleets knows which (the second review of W5).
    expect((await http().post('/v1/sbg/fleet/lines').set(f.office).send({ originZone: 'NBO', destZone: 'MSA' }).expect(409)).body).toMatchObject({
      code: 'CARRIER_NOT_TRADING',
      detail: expect.stringContaining(`SeeBuyGet staff stopped ${f.company}, so it cannot propose a line`),
    });

    // Its driver: the company, never staff's words or name.
    const mine = (await http().get(`/v1/sbg/fleet/drivers/${d.did}`).set(d.token).expect(200)).body;
    expect(mine.fleetStopped).toEqual({ company: f.company });
    const driverBell = await inbox(d.token);
    expect(driverBell).toContain(`${f.company} is stopped by SeeBuyGet staff`);
    expect(driverBell).not.toContain('Two parcels went missing');
    expect(driverBell).not.toContain('Amina');

    // Anybody else reads no stop and no words; staff read it whole, with who in the history.
    const outside = (await http().get(`/v1/sbg/fleet/managers/${f.did}`).set(other.office).expect(200)).body;
    expect(outside).not.toHaveProperty('stoppedByStaff');
    expect(JSON.stringify(outside)).not.toContain('Two parcels went missing');
    const listed = ((await http().get('/v1/sbg/fleet/managers').set(other.office).expect(200)).body as Array<Record<string, unknown>>).find((r) => r.did === f.did);
    expect(listed).toBeDefined();
    expect(listed).not.toHaveProperty('stoppedByStaff');
    await history(f.office, f.did).expect(403);
    const read = await history(staff, f.did).expect(200);
    expect(read.headers['cache-control']).toMatch(/no-store/);
    expect(read.body.items).toEqual([{ act: 'stopped', at: stopped.stoppedByStaff.at, by: 'Amina', reason: 'Two parcels went missing on its runs this week.' }]);

    // The way back: staff's alone, with why.
    await again(f.office, f.did, { reason: 'Ours.' }).expect(403);
    expect((await again(staff, f.did, { reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    // 2026-12-07 — only the stop staff read: a lift sent with another stop's time is refused, and the stop stands (the second review of W5).
    expect((await again(staff, f.did, { reason: 'Both found at its depot.', by: 'Juma', stoppedAt: '2026-01-01T00:00:00.000Z' }).expect(400)).body).toMatchObject({
      code: 'INVALID_STATE',
      detail: expect.stringContaining('stopped again since you read its record'),
    });
    expect((await http().get('/v1/sbg/fleet/dashboard').set(f.office).expect(200)).body).toHaveProperty('stopped');
    expect((await again(staff, f.did, { reason: 'Both found at its depot.', by: 'Juma', stoppedAt: stopped.stoppedByStaff.at }).expect(201)).body).toEqual({ did: f.did, stopped: false });
    expect((await again(staff, f.did, { reason: 'Again.', by: 'Juma' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    expect((await http().get('/v1/sbg/fleet/dashboard').set(f.office).expect(200)).body).not.toHaveProperty('stopped');
    expect((await http().get(`/v1/sbg/fleet/drivers/${d.did}`).set(d.token).expect(200)).body).not.toHaveProperty('fleetStopped');
    expect(await inbox(f.office)).toContain('SeeBuyGet staff lifted the stop. They wrote: “Both found at its depot.”');
    expect(await inbox(d.token)).toContain(`${f.company} can take new work again`);
    expect((await history(staff, f.did).expect(200)).body.items.map((s: { act: string; by: string }) => [s.act, s.by])).toEqual([
      ['workAgain', 'Juma'],
      ['stopped', 'Amina'],
    ]);
    // A new line again.
    await http().post('/v1/sbg/fleet/lines').set(f.office).send({ originZone: 'NBO', destZone: 'MSA' }).expect(201);

    // The door that marked a fleet as a closed account, with no reason, is gone.
    await http().post(`/v1/sbg/fleet/managers/${f.did}/suspend`).set(staff).send({}).expect(404);
  });

  /*
   * 2026-12-09 — ONE VEHICLE OUT OF SERVICE BY STAFF'S ORDER (w2-fleet 1), over the wire. It was `vehicles/:id/ground`: no reason, nobody
   * named, nobody told, not even kept, and a fleet's office could call it. Now staff alone, with why; the way back with why.
   */
  it('staff alone take one vehicle out of service, with why: its fleet reads why and since when, never who; the old door is gone', async () => {
    const f = await aFleet();
    const other = await aFleet();
    const d = await aDriver(f.did);
    const n = digits();
    const v = app.get(VehicleService).register({ plate: `OOS ${n}`, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: f.did } as never);
    const out = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/vehicles/${v.vehicleId}/out-of-service`).set(who).send(body);
    const back = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/vehicles/${v.vehicleId}/back-in-service`).set(who).send(body);

    await out(f.office, { reason: 'Ours.' }).expect(403);
    await out(d.token, { reason: 'Mine.' }).expect(403);
    await out(other.office, { reason: 'Theirs.' }).expect(403);
    expect((await out(staff, { reason: '  ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    const ordered = (await out(staff, { reason: 'Brakes failed the roadside check', by: 'Amina' }).expect(201)).body;
    expect(ordered).toMatchObject({ vehicleId: v.vehicleId, outOfService: { reason: 'Brakes failed the roadside check', at: expect.any(String), by: 'Amina' } });

    // Its fleet reads why and since when on the vehicle, and in its bell — never who. Another fleet reads no order.
    const own = (await http().get(`/v1/sbg/vehicles/${v.vehicleId}`).set(f.office).expect(200)).body;
    expect(own).toMatchObject({ outOfService: { reason: 'Brakes failed the roadside check', at: ordered.outOfService.at } });
    expect(JSON.stringify(own)).not.toContain('Amina');
    expect((await http().get(`/v1/sbg/vehicles/${v.vehicleId}`).set(other.office).expect(200)).body).not.toHaveProperty('outOfService');
    const bell = await inbox(f.office);
    expect(bell).toContain(`SeeBuyGet staff took OOS ${n} out of service`);
    expect(bell).not.toContain('Amina');
    // Staff find it in the fleet's vehicles, out of service first, searched and by page; and read who in its history.
    const listed = (await http().get(`/v1/sbg/fleet/managers/${f.did}/vehicles?q=OOS&limit=10`).set(staff).expect(200)).body;
    expect(listed.items[0]).toMatchObject({ vehicleId: v.vehicleId, outOfService: { by: 'Amina' } });
    await http().get(`/v1/sbg/fleet/managers/${f.did}/vehicles`).set(f.office).expect(403);
    await http().get(`/v1/sbg/vehicles/${v.vehicleId}/staff-history`).set(f.office).expect(403);
    expect((await http().get(`/v1/sbg/vehicles/${v.vehicleId}/staff-history`).set(staff).expect(200)).body.items).toEqual([{ act: 'outOfService', at: ordered.outOfService.at, by: 'Amina', reason: 'Brakes failed the roadside check' }]);

    // The way back: staff's alone, with why, and only from the order staff read.
    await back(f.office, { reason: 'Fixed.' }).expect(403);
    expect((await back(staff, { reason: 'Fixed.', by: 'Juma', since: '2026-01-01T00:00:00.000Z' }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE' });
    expect((await back(staff, { reason: 'Brakes replaced', by: 'Juma', since: ordered.outOfService.at }).expect(201)).body).toEqual({ vehicleId: v.vehicleId, outOfService: false });
    expect((await http().get(`/v1/sbg/vehicles/${v.vehicleId}`).set(f.office).expect(200)).body).not.toHaveProperty('outOfService');
    expect(await inbox(f.office)).toContain(`OOS ${n} is back in service`);

    // The door that grounded a vehicle with no reason is gone.
    await http().post(`/v1/sbg/vehicles/${v.vehicleId}/ground`).set(staff).send({}).expect(404);
  });

  /* 2026-12-09 — A FLEET'S CODE REPLACED BY STAFF (w2-fleet 2), over the wire: the new code goes to the fleet alone. */
  it('staff replace a fleet’s code with why, and are never answered with it; the fleet reads it in its own app and is told why', async () => {
    const f = await aFleet();
    const rotate = (who: { authorization: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/managers/${f.did}/code/rotate`).set(who).send(body);
    expect((await rotate(staff, { reason: ' ', by: 'Amina' }).expect(400)).body).toMatchObject({ code: 'REASON_REQUIRED' });
    const done = (await rotate(staff, { reason: 'The code was posted in a public group', by: 'Amina' }).expect(201)).body;
    // Nobody of it has signed in through a door yet, its manager proved no phone, and staff typed its address: nothing could be sent
    // (gap 1 and round 3, below) — it signs in with its phone and PIN through "Forgot the code".
    expect(done).toEqual({ codeRotatedAt: expect.any(String), codeSentBy: 'none' });
    const asStaff = (await http().get(`/v1/sbg/fleet/managers/${f.did}`).set(staff).expect(200)).body;
    expect(asStaff).not.toHaveProperty('loginCode');
    const asOffice = (await http().get(`/v1/sbg/fleet/managers/${f.did}`).set(f.office).expect(200)).body;
    expect(asOffice.loginCode).toMatch(/^FM-/);
    const bell = await inbox(f.office);
    expect(bell).toContain('SeeBuyGet staff gave your fleet a new sign-in code');
    expect(bell).toContain('The code was posted in a public group');
    expect(bell).not.toContain('Amina');
    expect(bell).not.toContain(asOffice.loginCode);
    // The fleet replacing its own: answered with the code, as before.
    expect((await rotate(f.office, {}).expect(201)).body.loginCode).toMatch(/^FM-/);
  });

  /*
   * 2026-12-09 — BEFORE ANYBODY OF THE FLEET EVER SIGNED IN (the coordinator's gap 1): there is no app to read the new code in, so it
   * goes to the fleet's first manager — texted to their verified phone (the text carries only the code), else emailed to the fleet's
   * contact address. Staff are told which way, never the code. Once its office has signed in — by the Fleet app's sign-in or by the
   * switch from a person's own sign-in — a replaced code is read in the app again, and handed to nobody.
   */
  it('a code replaced before the fleet ever signed in goes to its first manager by text, or by email — never to staff; signed in, it stays in the app', async () => {
    const persons = app.get(PersonService);
    const rotate = (did: string) => http().post(`/v1/sbg/fleet/managers/${did}/code/rotate`).set(staff).send({ reason: 'The first code went to the wrong person', by: 'Amina' });
    const mailTo = async (address: string, n: number) => {
      for (let i = 0; i < 50; i += 1) {
        const got = app.get(OutboxMailSender).recent(address).filter((m) => m.template === 'fleet-code-issued');
        if (got.length >= n) return got[n - 1];
        await new Promise((r) => setTimeout(r, 10));
      }
      throw new Error(`no fleet-code-issued email number ${n} to ${address}`);
    };
    const fleetOf = (did: string) => app.get(FleetManagerService).get(did);

    // A fleet whose first manager proved their phone (a PIN is chosen only after a code): texted, the code alone.
    const texted = await aFleet();
    const phone = fleetOf(texted.did).contactPhone;
    const person = persons.attachRole(phone, 'fleet_manager', texted.did, texted.did);
    persons.setPin(person.personDid, '48261');
    const textedAnswer = (await rotate(texted.did).expect(201)).body;
    expect(textedAnswer).toEqual({ codeRotatedAt: expect.any(String), codeSentBy: 'text' });
    const code = fleetOf(texted.did).loginCode!;
    const [text] = app.get(OutboxSmsSender).recent(phone).slice(-1);
    expect(text.body).toBe(`${code} is your new SeeBuyGet fleet sign-in code. Nobody from SeeBuyGet will ask you for it.`);
    expect(text.body).not.toMatch(/wrong person|Amina/);
    const textedMail = await mailTo(fleetOf(texted.did).contactEmail!, 1);
    expect(textedMail.text).toContain('sent by text message to the phone of the manager who signed the fleet up');
    expect(textedMail.text).not.toContain(code);
    expect(JSON.stringify((await http().get(`/v1/sbg/fleet/managers/${texted.did}`).set(staff).expect(200)).body)).not.toContain(code);

    // 2026-12-09 (round 3) — A CODE IS NEVER EMAILED TO AN ADDRESS STAFF COULD HAVE TYPED. Registered by staff over the console's own
    // door, with an address staff typed, and a manager who proved no phone and no email: nothing could be sent; staff told so.
    const n = digits();
    const viaStaff = (await http().post('/v1/sbg/fleet/managers').set(staff).send({
      companyName: `Typed Haulage ${n}`, contactPhone: `+2548${n}6`, contactEmail: `typed-${n}@example.com`, ownerFullName: 'T T', ownerNationalId: `MGR-TYPED-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-TYPED-${n}`, transportOperatorLicence: `TOL-TYPED-${n}`, taxId: `TAX-TYPED-${n}` },
    }).expect(201)).body as { did: string };
    const managers = app.get(FleetManagerService);
    managers.submitKyc(viaStaff.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(viaStaff.did, true);
    managers.recordBond(viaStaff.did);
    expect(fleetOf(viaStaff.did).contactEmailSetBy).toBe('staff');
    expect(managers.contactEmailIsTheFleets(fleetOf(viaStaff.did))).toBe(false);
    expect((await rotate(viaStaff.did).expect(201)).body).toEqual({ codeRotatedAt: expect.any(String), codeSentBy: 'none' });
    expect((await mailTo(`typed-${n}@example.com`, 1)).text).not.toContain(fleetOf(viaStaff.did).loginCode!);
    // A record that never said who set it counts as staff's: closed.
    expect(managers.contactEmailIsTheFleets({ contactEmail: 'x@example.com' })).toBe(false);

    // The fleet signed itself up, so its contact address is its own: emailed there, with the code; staff told "email".
    const emailed = await aFleet(true, true);
    expect(fleetOf(emailed.did).contactEmailSetBy).toBe('fleet');
    persons.attachRole(fleetOf(emailed.did).contactPhone, 'fleet_manager', emailed.did, emailed.did);
    expect((await rotate(emailed.did).expect(201)).body).toEqual({ codeRotatedAt: expect.any(String), codeSentBy: 'email' });
    const emailedCode = fleetOf(emailed.did).loginCode!;
    const mail = await mailTo(fleetOf(emailed.did).contactEmail!, 1);
    expect(mail.text).toContain(emailedCode);
    expect(mail.text).toContain('Your new fleet code');
    expect(mail.text).not.toContain('Amina');
    expect(app.get(OutboxSmsSender).recent(fleetOf(emailed.did).contactPhone)).toEqual([]);

    // Registered by staff, but its first manager confirmed their own email by a code: emailed to THAT address, never the one staff typed.
    const proved = await aFleet();
    const provedPerson = persons.attachRole(fleetOf(proved.did).contactPhone, 'fleet_manager', proved.did, proved.did);
    persons.setEmail(provedPerson.personDid, `own-${n}@example.com`);
    expect((await rotate(proved.did).expect(201)).body).toEqual({ codeRotatedAt: expect.any(String), codeSentBy: 'email' });
    expect((await mailTo(`own-${n}@example.com`, 1)).text).toContain(fleetOf(proved.did).loginCode!);
    expect((await mailTo(fleetOf(proved.did).contactEmail!, 1)).text).not.toContain(fleetOf(proved.did).loginCode!);

    // Its office signs in, by the Fleet app's sign-in: from then a replaced code is read in the app, handed to nobody.
    const device = (persons as unknown as { devices: { add(personDid: string): string } }).devices.add(person.personDid);
    await http().post('/v1/sbg/fleet/managers/session').send({ did: texted.did, phone, pin: '48261', device }).expect(201);
    const textsBefore = app.get(OutboxSmsSender).recent(phone).length;
    expect((await rotate(texted.did).expect(201)).body).toEqual({ codeRotatedAt: expect.any(String) });
    expect(app.get(OutboxSmsSender).recent(phone)).toHaveLength(textsBefore);
    expect((await mailTo(fleetOf(texted.did).contactEmail!, 2)).text).not.toContain(fleetOf(texted.did).loginCode!);

    // Or by the switch from a person's own sign-in: the same.
    const switched = await aFleet();
    const owner = persons.attachRole(fleetOf(switched.did).contactPhone, 'fleet_manager', switched.did, switched.did);
    await http().post('/v1/sbg/identity/switch').set(bearer(persons.mintConsumerToken(owner).access_token)).send({ role: 'fleet_manager' }).expect(201);
    expect((await rotate(switched.did).expect(201)).body).toEqual({ codeRotatedAt: expect.any(String) });
    expect((await mailTo(fleetOf(switched.did).contactEmail!, 1)).text).not.toContain(fleetOf(switched.did).loginCode!);
  });

  /**
   * 2026-12-09 — F3, F5, F6 over the wire (the owner: "settle them the same way"): a fleet not approved names no partner, links to
   * none and takes no order; another company reads only a fleet's public card, and no fleet not approved; a driver of a closed
   * fleet is told why on their own record.
   */
  it('a fleet not approved names no partner and links to none, refused by its name; another company reads only the public card; a closed fleet’s driver reads why', async () => {
    const working = await aFleet();
    const draft = await aFleet(false);
    const notYet = `${draft.company} is not approved on the network yet: links and orders wait until SeeBuyGet has checked its papers`;
    // F5 — naming a partner, linking as one, and taking an order offered: each refused by name, before anything is kept.
    expect((await http().post(`/v1/sbg/fleet/managers/${draft.did}/partners`).set(draft.office).send({ partnerName: working.company }).expect(409)).body).toMatchObject({ code: 'CARRIER_NOT_TRADING', detail: notYet });
    const code = (await http().post(`/v1/sbg/fleet/managers/${working.did}/partners`).set(working.office).send({ partnerName: draft.company }).expect(201)).body.code as string;
    expect((await http().post(`/v1/sbg/fleet/managers/${draft.did}/partners/link`).set(draft.office).send({ code }).expect(409)).body).toMatchObject({ code: 'CARRIER_NOT_TRADING', detail: notYet });
    expect((await http().post(`/v1/sbg/fleet/managers/${draft.did}/orders/frt_none/offer/take`).set(draft.office).send({}).expect(409)).body).toMatchObject({ code: 'CARRIER_NOT_TRADING', detail: notYet });
    expect((await http().get(`/v1/sbg/fleet/managers/${draft.did}/partners`).set(draft.office).expect(200)).body).toEqual({ offeringTo: [], offeredBy: [] });
    // The code was not used up by the refused link: still pending with the fleet that issued it.
    expect((await http().get(`/v1/sbg/fleet/managers/${working.did}/partners`).set(working.office).expect(200)).body.offeringTo).toEqual([expect.objectContaining({ status: 'invited' })]);

    // F6 — another company: the card, and nothing else; the fleet not approved not listed, and not shown its record.
    const d = await aDriver(working.did);
    const card = (await http().get(`/v1/sbg/fleet/managers/${working.did}`).set(draft.office).expect(200)).body as Record<string, unknown>;
    expect(Object.keys(card).sort()).toEqual(expect.arrayContaining(['companyName', 'did', 'vehicleKinds']));
    expect(Object.keys(card).every((k) => ['did', 'companyName', 'tradingName', 'country', 'vehicleKinds'].includes(k))).toBe(true);
    expect(JSON.stringify(card)).not.toMatch(/@example\.com|ACTIVE|BRN-STOP|TOL-STOP|TAX-STOP|MGR-STOP|\+2548/);
    const rows = (await http().get('/v1/sbg/fleet/managers').set(working.office).expect(200)).body as Array<Record<string, unknown>>;
    expect(rows.map((r) => r.did)).not.toContain(draft.did);
    for (const r of rows.filter((x) => x.did !== working.did)) expect(Object.keys(r).every((k) => ['did', 'companyName', 'tradingName', 'country', 'vehicleKinds'].includes(k))).toBe(true);
    // Its own office and staff still read the whole record.
    expect((await http().get(`/v1/sbg/fleet/managers/${working.did}`).set(working.office).expect(200)).body).toMatchObject({ status: 'ACTIVE', contactEmail: expect.stringContaining('@example.com') });
    expect((await http().get(`/v1/sbg/fleet/managers/${draft.did}`).set(staff).expect(200)).body).toMatchObject({ status: 'DRAFT' });

    // F3 — its owner closes the account. 2026-12-09 — and with nothing of its in their hands, its driver is released at once (common
    // practice: when the company account closes, the affiliation ends): between fleets on their own record, the fleet by name, told
    // in their bell. Their sign-in followed them off the fleet, as leaving one does: they sign in again.
    expect((await http().get(`/v1/sbg/fleet/drivers/${d.did}`).set(d.token).expect(200)).body).not.toHaveProperty('fleetBlocked');
    app.get(FleetManagerService).forgetOwner(working.did);
    for (let i = 0; i < 50 && !app.get(DriverService).get(d.did).removedFrom; i += 1) await new Promise((r) => setTimeout(r, 10));
    const fresh = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: d.did, type: 'client_credentials' }).expect(201)).body.access_token);
    const mine = (await http().get(`/v1/sbg/fleet/drivers/${d.did}`).set(fresh).expect(200)).body;
    expect(mine.managerDid).toBeUndefined();
    expect(mine.removedFrom).toMatchObject({ fleetDid: working.did, companyName: working.company, reason: 'closed' });
    expect(mine).not.toHaveProperty('fleetBlocked');
    expect(mine).not.toHaveProperty('fleetStopped');
    const bell = await inbox(fresh);
    expect(bell).toContain(`${working.company} closed its account: you no longer drive for it`);
    expect(bell).not.toMatch(/took you off/);
  });
});
