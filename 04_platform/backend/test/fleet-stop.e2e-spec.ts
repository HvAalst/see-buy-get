import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { CarriageContractService } from '../src/modules/pudo/carriage-contract.service';
import { FleetOverflowService } from '../src/modules/pudo/fleet-overflow.service';
import { NotificationDispatcher } from '../src/modules/pudo/notification-dispatcher.service';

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
  async function aFleet(active = true): Promise<{ did: string; company: string; office: { authorization: string } }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const company = `Stop Haulage ${n}`;
    const m = managers.register({
      companyName: company, contactPhone: `+2548${n}7`, contactEmail: `stop-${n}@example.com`, ownerFullName: 'S S', ownerNationalId: `MGR-STOP-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-STOP-${n}`, transportOperatorLicence: `TOL-STOP-${n}`, taxId: `TAX-STOP-${n}` },
    });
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
});
