import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { MediaService } from '../src/modules/pudo/media.service';
import { CONTENTS_PNG } from './content-photo';
import { declared } from './declared';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { VehicleCareService } from '../src/modules/pudo/vehicle-care.service';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { VehicleBreakdownService } from '../src/modules/pudo/vehicle-breakdown.service';
import { RateLimitGuard } from '../src/foundation/http/rate-limit.guard';
import { requiredLoadKeys } from '../src/modules/pudo/heavy-cargo';
import { AGREED } from './agreed';
import { STICKER_ALPHABET } from '../src/modules/pudo/sticker-proof';

/** 2026-12-05 — a wrong check code with every character moved on by `k`: never a slip of the right one, another for each `k`. */
const shiftedCheck = (right: string, k: number) => [...right].map((c) => STICKER_ALPHABET[(STICKER_ALPHABET.indexOf(c) + k) % STICKER_ALPHABET.length]).join('');


/**
 * A VEHICLE'S UPKEEP — through the booted application, over HTTP. The unit spec proves the rules on the real services;
 * this proves what it cannot: that the routes are mounted and refuse whoever does not own the vehicle, and that the
 * odometer is read at the driver's own shift start and end — refused before a shift starts, and never in the way of
 * one ending.
 */
describe('a vehicle’s upkeep, over the wire', () => {
  let app: INestApplication;
  /** 2026-12-03 — what a scan of a vehicle's sticker hands over: its QR code, with the vehicle's secret in it. A vehicle not on
   *  the driver's own list is scanned, not named. */
  const stickerOf = (vehicleId: string) => {
    const vehicles = app.get(VehicleService);
    return vehicles.sticker(vehicles.get(vehicleId)).qr;
  };
  /** 2026-12-05 — the check code under it, read only to make wrong ones surely not a slip of it. */
  const stickerCheckOf = (vehicleId: string) => {
    const vehicles = app.get(VehicleService);
    return vehicles.sticker(vehicles.get(vehicleId)).check;
  };
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  // 2026-12-04 — a truck's plate is typed to find it, so no two trucks here share one: three random digits did, now and
  // then, and another fleet's truck was found (CANNOT_COUPLE where a wrong check code was meant).
  let platesMade = 0;
  const plateNo = () => String(++platesMade).padStart(3, '0');
  const PIN = '48261';
  let operator = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = (await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token;
  });

  afterAll(async () => {
    await app?.close();
  });

  /** A courier who rides for themselves, signed in to the driver app, with a bike of their own. */
  async function aCourier(): Promise<{ did: string; token: string; vehicleId: string }> {
    const phone = `+2547${digits()}1`;
    const onboarded = await http().post('/v1/sbg/drivers/onboard').set(bearer(operator)).send({ displayName: 'Njeri', fullName: 'Njeri Rider', nationalId: `ID-CARE-${digits()}`, mobile: phone, licenceClasses: ['bike'], jurisdiction: 'KE' }).expect(201);
    const did = onboarded.body.did as string;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `care${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    const session = await http().post('/v1/sbg/drivers/session').send({ phone, pin: PIN, device: enrolled.body.device }).expect(201);
    const bike = app.get(VehicleService).register({ plate: `CARE-${digits()}`, vehicleClass: 'bike', capacityKg: 30, ownerName: 'Njeri Rider', ownerDriverDid: did } as never);
    return { did, token: session.body.token.access_token as string, vehicleId: bike.vehicleId };
  }
  async function aFleetOffice(): Promise<string> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const m = managers.register({
      companyName: `Care Fleet ${n}`, contactPhone: `+2548${n}0`, ownerFullName: 'O O', ownerNationalId: `MGR-CARE-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-CARE-${n}`, transportOperatorLicence: `TOL-CARE-${n}`, taxId: `TAX-CARE-${n}` },
    });
    return (await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
  }

  it('is the owner’s to read and change: the owner-driver yes, another driver and another fleet no', async () => {
    const njeri = await aCourier();
    const other = await aCourier();
    const office = await aFleetOffice();
    await http().get(`/v1/sbg/vehicles/${njeri.vehicleId}/care`).set(bearer(njeri.token)).expect(200);
    await http().get(`/v1/sbg/vehicles/${njeri.vehicleId}/care`).set(bearer(other.token)).expect(403);
    await http().get(`/v1/sbg/vehicles/${njeri.vehicleId}/care`).set(bearer(office)).expect(403);
    await http().get(`/v1/sbg/vehicles/${njeri.vehicleId}/care`).expect(401);
    await http().post(`/v1/sbg/vehicles/${njeri.vehicleId}/off-road`).set(bearer(other.token)).send({ reason: 'repair' }).expect(403);
    // Her own bike, in the workshop: her next shift does not start, and says why.
    const off = await http().post(`/v1/sbg/vehicles/${njeri.vehicleId}/off-road`).set(bearer(njeri.token)).send({ reason: 'repair', note: 'chain' }).expect(201);
    expect(off.body).toMatchObject({ usable: false, offRoad: ['In the workshop: chain'] });
    const refused = await http().post(`/v1/sbg/fleet/drivers/${njeri.did}/start-session`).set(bearer(njeri.token)).send({ vehicleQr: stickerOf(njeri.vehicleId), pin: PIN });
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect(refused.body.message).toMatch(/off the road: In the workshop: chain/);
    await http().post(`/v1/sbg/vehicles/${njeri.vehicleId}/back-on-road`).set(bearer(njeri.token)).expect(201);
  });

  it('reads the odometer as a shift starts — refusing a low one before the shift starts — and as it ends, never in the way', async () => {
    const njeri = await aCourier();
    const start = (km: number) => http().post(`/v1/sbg/fleet/drivers/${njeri.did}/start-session`).set(bearer(njeri.token)).send({ vehicleQr: stickerOf(njeri.vehicleId), pin: PIN, odometerKm: km });
    await start(4_200).expect(201);
    const ended = await http().post(`/v1/sbg/fleet/drivers/${njeri.did}/end-session`).set(bearer(njeri.token)).send({ odometerKm: 4_260 }).expect(201);
    expect(ended.body.odometer).toEqual({ kept: true });
    // Lower than the last: refused, and no shift was started.
    const low = await start(4_100);
    expect(low.status).toBe(400);
    expect(low.body.message).toMatch(/last reading was 4,260 km: a reading cannot go back/);
    const care = await http().get(`/v1/sbg/vehicles/${njeri.vehicleId}/care`).set(bearer(njeri.token)).expect(200);
    expect(care.body).toMatchObject({ inUse: false, odometer: { km: 4_260, source: 'shift_end' } });
    // A slip at the end of a shift: the shift ends all the same, and the reading is not kept.
    await start(4_300).expect(201);
    const slip = await http().post(`/v1/sbg/fleet/drivers/${njeri.did}/end-session`).set(bearer(njeri.token)).send({ odometerKm: 430 }).expect(201);
    expect(slip.body.odometer).toMatchObject({ kept: false, why: expect.stringMatching(/last reading was 4,300 km/) });
    expect((await http().get(`/v1/sbg/vehicles/${njeri.vehicleId}/care`).set(bearer(njeri.token))).body).toMatchObject({ inUse: false, odometer: { km: 4_300 } });
    // With no reading at all, nothing changes for anybody.
    await http().post(`/v1/sbg/fleet/drivers/${njeri.did}/start-session`).set(bearer(njeri.token)).send({ vehicleQr: stickerOf(njeri.vehicleId), pin: PIN }).expect(201);
    expect((await http().post(`/v1/sbg/fleet/drivers/${njeri.did}/end-session`).set(bearer(njeri.token)).expect(201)).body).not.toHaveProperty('odometer');
  });

  /** A fleet's office, one of its drivers signed in to the driver app, and one of its trucks. */
  async function aFleetDriver(): Promise<{ fleetDid: string; office: string; did: string; token: string; truckId: string; plate: string }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const m = managers.register({
      companyName: `Check Fleet ${n}`, contactPhone: `+2548${n}1`, ownerFullName: 'O O', ownerNationalId: `MGR-CHK-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-CHK-${n}`, transportOperatorLicence: `TOL-CHK-${n}`, taxId: `TAX-CHK-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    declared(app, 'fleet', m.did); // the fleet's office signs its security declaration, as at joining
    const office = (await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    const phone = `+2547${digits()}2`;
    const onboarded = await http().post('/v1/sbg/drivers/onboard').set(bearer(operator)).send({ displayName: 'Baraka', fullName: 'Baraka Driver', nationalId: `ID-CHK-${n}`, mobile: phone, licenceClasses: ['truck'], licenceNumber: `L-CHK-${n}`, licenceExpiresAt: new Date(Date.now() + 400 * 86_400_000).toISOString(), criminalRecordClear: true, managerDid: m.did }).expect(201);
    const did = onboarded.body.did as string;
    await http().post(`/v1/sbg/fleet/drivers/${did}/submit-kyc`).set(bearer(operator)).send({ idCopyRef: 'id.jpg', licenceCopyRef: 'licence.jpg' }).expect(201);
    await http().post(`/v1/sbg/fleet/drivers/${did}/kyc-decision`).set(bearer(operator)).send({ approve: true, by: 'Test' }).expect(201);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `chk${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    const session = await http().post('/v1/sbg/drivers/session').send({ phone, pin: PIN, device: enrolled.body.device }).expect(201);
    const plate = `CHK ${plateNo()}T`;
    const truck = app.get(VehicleService).register({ plate, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'Check Fleet', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: m.did } as never);
    return { fleetDid: m.did, office, did, token: session.body.token.access_token as string, truckId: truck.vehicleId, plate };
  }

  /** Another driver of a fleet, signed in to the driver app, with a truck of that fleet's to be out in. */
  async function aDriverIn(fleetDid: string): Promise<{ did: string; token: string; truckId: string; plate: string }> {
    const n = digits();
    const phone = `+2547${digits()}3`;
    const onboarded = await http().post('/v1/sbg/drivers/onboard').set(bearer(operator)).send({ displayName: 'Wanjiru', fullName: 'Wanjiru Driver', nationalId: `ID-RSC-${n}`, mobile: phone, licenceClasses: ['truck'], licenceNumber: `L-RSC-${n}`, licenceExpiresAt: new Date(Date.now() + 400 * 86_400_000).toISOString(), criminalRecordClear: true, managerDid: fleetDid }).expect(201);
    const did = onboarded.body.did as string;
    await http().post(`/v1/sbg/fleet/drivers/${did}/submit-kyc`).set(bearer(operator)).send({ idCopyRef: 'id.jpg', licenceCopyRef: 'licence.jpg' }).expect(201);
    await http().post(`/v1/sbg/fleet/drivers/${did}/kyc-decision`).set(bearer(operator)).send({ approve: true, by: 'Test' }).expect(201);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `rsc${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    const session = await http().post('/v1/sbg/drivers/session').send({ phone, pin: PIN, device: enrolled.body.device }).expect(201);
    const plate = `RSC ${plateNo()}T`;
    const truck = app.get(VehicleService).register({ plate, vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'Check Fleet', equipment: ['TLT', 'FLT'], baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5, managerDid: fleetDid } as never);
    return { did, token: session.body.token.access_token as string, truckId: truck.vehicleId, plate };
  }

  it('asks for the daily check where the fleet does, takes the vehicle off the road for an unsafe defect, and tells the office and then the driver', async () => {
    const x = await aFleetDriver();
    const other = await aFleetDriver();
    const start = () => http().post(`/v1/sbg/fleet/drivers/${x.did}/start-session`).set(bearer(x.token)).send({ vehicleQr: stickerOf(x.truckId), pin: PIN });
    // The fleet asks for a check: a shift without one is refused with its own code, and nothing starts.
    await http().post(`/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`).set(bearer(other.office)).send({ requireDailyCheck: true }).expect(403);
    await http().post(`/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`).set(bearer(x.office)).send({ requireDailyCheck: true }).expect(201);
    const unchecked = await start();
    expect(unchecked.status).toBe(409);
    expect(unchecked.body.code).toBe('VEHICLE_CHECK_NEEDED');
    expect(unchecked.body.message).toMatch(new RegExp(`^Check ${x.plate} first: Check Fleet \\d+ asks for a daily check before a shift$`));
    // 2026-12-04 — another fleet's driver with its sticker is told whose vehicle it is, and nothing about its company's rules
    // or its last reading (the review of 12-04).
    const notTheirs = await http().post(`/v1/sbg/fleet/drivers/${other.did}/start-session`).set(bearer(other.token)).send({ vehicleQr: stickerOf(x.truckId), pin: PIN, odometerKm: 1 }).expect(400);
    expect(notTheirs.body.code).toBe('CANNOT_COUPLE');
    expect(notTheirs.body.message).not.toMatch(/Check Fleet|daily check|reading/);
    // The check: another fleet's driver may not; this one answers every item.
    const sheet = await http().get(`/v1/sbg/fleet/drivers/${x.did}/vehicle-check`).query({ vehicleId: x.truckId }).set(bearer(x.token)).expect(200);
    expect(sheet.body).toMatchObject({ plate: x.plate, required: true });
    await http().get(`/v1/sbg/fleet/drivers/${other.did}/vehicle-check`).query({ vehicleId: x.truckId }).set(bearer(other.token)).expect(403);
    await http().get(`/v1/sbg/fleet/drivers/${x.did}/vehicle-check`).query({ vehicleId: x.truckId }).set(bearer(other.token)).expect(403);
    const answers = (sheet.body.items as Array<{ item: string }>).map((i) => ({ item: i.item, ok: true }));
    expect((await http().post(`/v1/sbg/fleet/drivers/${x.did}/vehicle-check`).set(bearer(x.token)).send({ vehicleId: x.truckId, answers }).expect(201)).body).toMatchObject({ clean: true, usable: true });
    await start().expect(201);
    // On the road, the brakes go: reported not safe, on the vehicle they are out in.
    const defect = await http().post(`/v1/sbg/fleet/drivers/${x.did}/defects`).set(bearer(x.token)).send({ item: 'brakes', note: 'pedal goes soft', safe: false }).expect(201);
    expect(defect.body).toMatchObject({ item: 'brakes', safety: true, status: 'open' });
    const officeInbox = (await http().get('/v1/sbg/notifications/inbox').set(bearer(x.office)).expect(200)).body;
    expect((officeInbox.items ?? officeInbox).find((n: { kind: string }) => n.kind === 'vehicle_defect')).toMatchObject({ title: `${x.plate} is off the road: brakes reported unsafe` });
    // Another fleet's office sees none of it.
    await http().get(`/v1/sbg/vehicles/${x.truckId}/care`).set(bearer(other.office)).expect(403);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/defects/${defect.body.defectId}/decide`).set(bearer(other.office)).send({ decision: 'fixed', note: 'no' }).expect(403);
    // The office's word: fixed. The driver hears it.
    const after = await http().post(`/v1/sbg/vehicles/${x.truckId}/defects/${defect.body.defectId}/decide`).set(bearer(x.office)).send({ decision: 'fixed', note: 'Brake fluid topped up, line replaced' }).expect(201);
    expect(after.body).toMatchObject({ defects: [], decided: [{ status: 'fixed', decisionNote: 'Brake fluid topped up, line replaced' }] });
    const driverInbox = (await http().get('/v1/sbg/notifications/inbox').set(bearer(x.token)).expect(200)).body;
    expect((driverInbox.items ?? driverInbox).find((n: { kind: string }) => n.kind === 'vehicle_defect')).toMatchObject({ title: `${x.plate}: brakes — fixed` });
  });

  it('keeps a vehicle’s services and job cards for its office alone — never a price — and tells the office when the next comes due', async () => {
    const x = await aFleetDriver();
    const other = await aFleetDriver();
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    // The schedule: the office's own, refused to anybody else and to nonsense.
    const planned = await http().post(`/v1/sbg/vehicles/${x.truckId}/service-plan`).set(bearer(x.office)).send({ everyKm: 10_000, everyMonths: 3 }).expect(201);
    expect(planned.body.service.plan).toEqual({ everyKm: 10_000, everyMonths: 3, source: 'office' });
    await http().post(`/v1/sbg/vehicles/${x.truckId}/service-plan`).set(bearer(other.office)).send({ everyMonths: 3 }).expect(403);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/service-plan`).set(bearer(x.token)).send({ everyMonths: 3 }).expect(403);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/service-plan`).set(bearer(x.office)).send({ everyKm: 10 }).expect(400);
    // A service, with the workshop's job card. Whatever is said about money is not kept: there is nowhere for it.
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const card = await http().post('/v1/sbg/media').set(bearer(x.office)).send({ kind: 'job_card', dataUrl: png }).expect(201);
    const service = { day: yesterday, what: 'service', km: 88_000, workshop: 'Mombasa Road Motors', photoRef: card.body.mediaId, cost: 25_000 };
    await http().post(`/v1/sbg/vehicles/${x.truckId}/services`).set(bearer(other.office)).send(service).expect(403);
    const kept = await http().post(`/v1/sbg/vehicles/${x.truckId}/services`).set(bearer(x.office)).send(service).expect(201);
    expect(kept.body.services[0]).toMatchObject({ day: yesterday, what: 'service', km: 88_000, workshop: 'Mombasa Road Motors', hasPhoto: true });
    expect(kept.body.services[0]).not.toHaveProperty('cost');
    expect(kept.body.services[0]).not.toHaveProperty('photoRef');
    expect(kept.body.service).toMatchObject({ from: 'service', dueKm: 98_000, state: 'ok' });
    const recordId = kept.body.services[0].recordId as string;
    const photo = await http().get(`/v1/sbg/vehicles/${x.truckId}/services/${recordId}/photo`).set(bearer(x.office)).expect(200);
    expect(photo.headers['content-type']).toMatch(/^image\/png/);
    await http().get(`/v1/sbg/vehicles/${x.truckId}/services/${recordId}/photo`).set(bearer(other.office)).expect(403);
    // Overdue keeps it off the road only where the fleet says so — its own rule, and nobody else's.
    await http().post(`/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`).set(bearer(x.office)).send({ serviceOverdue: 'never' }).expect(400);
    await http().post(`/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`).set(bearer(other.office)).send({ serviceOverdue: 'off_road' }).expect(403);
    expect((await http().post(`/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`).set(bearer(x.office)).send({ serviceOverdue: 'off_road' }).expect(201)).body).toEqual({ requireDailyCheck: false, serviceOverdue: 'off_road', stickerStarts: true });
    // Ten days before it is due, the hourly look tells the office — and nobody else.
    const dueDay = kept.body.service.dueDay as string;
    app.get(VehicleCareService).sweepServiceDue(Date.parse(`${dueDay}T09:00:00Z`) - 10 * 86_400_000);
    await new Promise((r) => setTimeout(r, 50));
    const inbox = (await http().get('/v1/sbg/notifications/inbox').set(bearer(x.office)).expect(200)).body;
    expect((inbox.items ?? inbox).find((n: { kind: string }) => n.kind === 'vehicle_service')).toMatchObject({ title: `${x.plate}: service due soon` });
    const driverInbox = (await http().get('/v1/sbg/notifications/inbox').set(bearer(x.token)).expect(200)).body;
    expect((driverInbox.items ?? driverInbox).some((n: { kind: string }) => n.kind === 'vehicle_service')).toBe(false);
    const otherInbox = (await http().get('/v1/sbg/notifications/inbox').set(bearer(other.office)).expect(200)).body;
    expect((otherInbox.items ?? otherInbox).some((n: { kind: string; title: string }) => n.kind === 'vehicle_service' && n.title.startsWith(x.plate))).toBe(false);
  });

  it('takes a breakdown from the driver out in the vehicle, tells the office and the shipper at once, and the driver how it ended', async () => {
    const x = await aFleetDriver();
    const other = await aFleetDriver();
    const report = (did: string, token: string, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${did}/breakdown`).set(bearer(token)).send(body);
    // Not out in a vehicle: nothing to report from.
    expect((await report(x.did, x.token, { cause: 'engine', note: 'Steam' })).body.message).toMatch(/^You are not on a shift/);
    await http().post(`/v1/sbg/fleet/drivers/${x.did}/start-session`).set(bearer(x.token)).send({ vehicleQr: stickerOf(x.truckId), pin: PIN }).expect(201);
    // A load aboard, placed by somebody else under this fleet's contract: the other office stands in for that shipper.
    const dispatch = app.get(DispatchService);
    const load = dispatch.registerFreight({
      description: 'Cement, 40 bags', pickupLocation: { lat: -1.3, lng: 36.85 }, pickupLabel: 'Bamburi depot', destLabel: 'Site 7', destLocation: { lat: -1.25, lng: 36.9 },
      weightKg: 2000, packaging: 'palletised', postedByDid: other.fleetDid, postedByName: 'Wanjiku',
      contract: { contractId: 'ctr_brk', fleetDid: x.fleetDid, fleetName: 'Check Fleet', shipperName: 'Wanjiku Builders' }, deliverOn: new Date().toISOString().slice(0, 10), orderRef: `BRK-${digits()}`,
    } as never);
    dispatch.assign(load.freightId, x.did, { managerDid: x.fleetDid, name: 'Office' });
    dispatch.pickupFreight(load.freightId, x.did, { confirmed: requiredLoadKeys(dispatch.requireFreightPublic(load.freightId)), securementPhotoId: app.get(MediaService).upload({ ownerDid: x.did, kind: 'securement', dataUrl: CONTENTS_PNG }).mediaId });
    // Somebody else's driver may not report for this one; a position is both halves or neither.
    expect((await report(x.did, other.token, { cause: 'engine', note: 'Steam' })).status).toBe(403);
    expect((await report(x.did, x.token, { cause: 'engine', note: 'Steam', lat: 200, lng: 36.8 })).status).toBe(400);
    const broke = await report(x.did, x.token, { cause: 'engine', note: 'Steam from the bonnet', lat: -1.31, lng: 36.84 }).expect(201);
    expect(broke.body).toMatchObject({ plate: x.plate, status: 'open', locationFrom: 'phone', location: { lat: -1.31, lng: 36.84 }, aboard: [{ kind: 'freight', label: load.code, state: 'aboard', shipperTold: true }] });
    expect((await report(x.did, x.token, { cause: 'engine', note: 'Again' })).body).toMatchObject({ code: 'INVALID_STATE', message: expect.stringMatching(new RegExp(`^${x.plate} is already reported broken down`)) });
    await new Promise((r) => setTimeout(r, 50));
    const inboxOf = async (token: string) => {
      const body = (await http().get('/v1/sbg/notifications/inbox').set(bearer(token)).expect(200)).body;
      return (body.items ?? body) as Array<{ kind: string; title: string; body: string }>;
    };
    // The office, at once, with where.
    const officeNotice = (await inboxOf(x.office)).find((n) => n.kind === 'vehicle_breakdown');
    expect(officeNotice).toMatchObject({ title: `${x.plate} has broken down — Baraka` });
    expect(officeNotice!.body).toMatch(/^Engine: “Steam from the bonnet”\. Where the phone was: -1\.31000, 36\.84000\. One load aboard or to collect: their shippers have been told\./);
    // The shipper: by its load, never by the plate.
    const shipperNotice = (await inboxOf(other.office)).find((n) => n.kind === 'freight_problem' && n.title.startsWith(`Load ${load.code}`));
    expect(shipperNotice).toMatchObject({ title: `Load ${load.code}: the vehicle carrying it broke down` });
    expect(shipperNotice!.body).not.toContain(x.plate);
    // The office's list, and nobody else's.
    expect((await http().get(`/v1/sbg/fleet/managers/${x.fleetDid}/breakdowns`).set(bearer(x.office)).expect(200)).body.map((b: { plate: string }) => b.plate)).toEqual([x.plate]);
    await http().get(`/v1/sbg/fleet/managers/${x.fleetDid}/breakdowns`).set(bearer(other.office)).expect(403);
    // How it ended: the office's to say, with what was done. The driver hears, and so does the shipper.
    const id = broke.body.breakdownId as string;
    await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/resolve`).set(bearer(other.office)).send({ outcome: 'back_on_road', note: 'no' }).expect(403);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/resolve`).set(bearer(x.token)).send({ outcome: 'back_on_road', note: 'no' }).expect(403);
    const resolved = await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/resolve`).set(bearer(x.office)).send({ outcome: 'back_on_road', note: 'Fan belt replaced at the roadside' }).expect(201);
    expect(resolved.body).toMatchObject({ usable: true, breakdowns: [{ breakdownId: id, status: 'resolved', outcome: 'back_on_road' }] });
    await new Promise((r) => setTimeout(r, 50));
    expect((await inboxOf(x.token)).find((n) => n.kind === 'vehicle_breakdown')).toMatchObject({ title: `${x.plate} is back on the road` });
    expect((await inboxOf(other.office)).some((n) => n.title === `Load ${load.code}: the vehicle is back on the road`)).toBe(true);
    // The office records one it heard of by telephone.
    const phoned = await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns`).set(bearer(x.office)).send({ cause: 'tyre', note: 'Baraka rang: a blow-out near Mlolongo' }).expect(201);
    expect(phoned.body).toMatchObject({ usable: false, breakdowns: [{ status: 'open', cause: 'tyre', reportedBy: expect.any(String) }, { status: 'resolved' }] });
    await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns`).set(bearer(other.office)).send({ cause: 'tyre', note: 'x' }).expect(403);
  });

  it('tells the office of a shift started by the sticker on a vehicle not on that driver’s list, and of typing closed by five wrong check codes', async () => {
    const x = await aFleetDriver();
    const other = await aFleetDriver();
    const inboxOf = async (token: string) => {
      const body = (await http().get('/v1/sbg/notifications/inbox').set(bearer(token)).expect(200)).body;
      return ((body.items ?? body) as Array<{ kind: string; title: string; body: string; link?: string }>).filter((n) => n.kind === 'vehicle_sticker');
    };
    const settle = () => new Promise((r) => setTimeout(r, 50));
    const start = (who: { did: string; token: string }, body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${who.did}/start-session`).set(bearer(who.token)).send({ pin: PIN, ...body });
    const end = (who: { did: string; token: string }) => http().post(`/v1/sbg/fleet/drivers/${who.did}/end-session`).set(bearer(who.token)).send({}).expect(201);

    // Scanned, on a truck Baraka never drove and the office did not give him: the office hears who, which and how.
    await start(x, { vehicleQr: stickerOf(x.truckId) }).expect(201);
    await settle();
    const started = await inboxOf(x.office);
    expect(started).toHaveLength(1);
    expect(started[0]).toMatchObject({ title: `Baraka started a shift on ${x.plate} by its sticker`, link: '/?go=vehicles' });
    expect(started[0].body).toMatch(new RegExp(`^They scanned the QR code on its sticker\\. ${x.plate} was not on their list: .* make a new sticker for ${x.plate} under Vehicles`));
    // Nobody else's office, and never the driver.
    expect(await inboxOf(other.office)).toHaveLength(0);
    expect(await inboxOf(x.token)).toHaveLength(0);
    // Driven now, it is on his list: the next shift on it by the sticker tells nobody.
    await end(x);
    await start(x, { vehicleQr: stickerOf(x.truckId) }).expect(201);
    await end(x);
    await settle();
    expect(await inboxOf(x.office)).toHaveLength(1);
    // 2026-12-04 — A NEW STICKER TAKES IT OFF HIS LIST AGAIN (the review of 12-04): on it, he starts it from his list with
    // no sticker; the office, told of the start, makes a new sticker, and his list no longer starts it. The new sticker's
    // QR code does, and the office hears of it as before.
    await start(x, { vehicleId: x.truckId }).expect(201);
    await end(x);
    const old = stickerOf(x.truckId);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/sticker/renew`).set(bearer(x.office)).expect(201);
    expect((await start(x, { vehicleId: x.truckId }).expect(400)).body.code).toBe('CANNOT_COUPLE');
    expect((await start(x, { vehicleQr: old }).expect(400)).body.code).toBe('INVALID_INPUT');
    await start(x, { vehicleQr: stickerOf(x.truckId) }).expect(201);
    await end(x);
    await settle();
    expect((await inboxOf(x.office)).filter((n) => n.title === `Baraka started a shift on ${x.plate} by its sticker`)).toHaveLength(2);
    // …but once the office itself puts the truck on his list (“Which vehicle today”), a new sticker leaves it there: the
    // office chose it (2026-12-04).
    await http().post(`/v1/sbg/fleet/drivers/${x.did}/vehicle-for-today`).set(bearer(x.office)).send({ vehicleId: x.truckId }).expect(201);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/sticker/renew`).set(bearer(x.office)).expect(201);
    await start(x, { vehicleId: x.truckId }).expect(201);
    await end(x);

    // Put on a driver's list by the office: started on by its sticker, nobody is told — the office chose it.
    const wanjiru = await aDriverIn(x.fleetDid);
    await http().post(`/v1/sbg/fleet/drivers/${wanjiru.did}/vehicle-for-today`).set(bearer(x.office)).send({ vehicleId: wanjiru.truckId }).expect(201);
    await start(wanjiru, { vehicleQr: stickerOf(wanjiru.truckId) }).expect(201);
    await end(wanjiru);
    await settle();
    expect((await inboxOf(x.office)).filter((n) => n.title.includes(wanjiru.plate))).toHaveLength(0);

    // FIVE WRONG CHECK CODES for Baraka's truck, typed by Wanjiru: the fifth closes typing, and the office is told who typed it.
    // Five DIFFERENT wrong ones (2026-12-05: a slip, or the same one again, is not counted). The right one is read off the
    // sticker only to make codes that are surely not a slip of it.
    const right = stickerCheckOf(x.truckId);
    let k = 0;
    const wrong = () => start(wanjiru, { vehicleQr: x.plate, check: shiftedCheck(right, ++k) });
    for (let i = 0; i < 4; i++) expect((await wrong().expect(400)).body.code).toBe('CHECK_CODE_WRONG');
    await settle();
    expect((await inboxOf(x.office)).filter((n) => n.title.startsWith('Typing'))).toHaveLength(0);
    expect((await wrong()).body.code).toBe('CODE_LOCKED');
    await settle();
    const closed = (await inboxOf(x.office)).filter((n) => n.title.startsWith('Typing'));
    expect(closed).toHaveLength(1);
    expect(closed[0]).toMatchObject({ title: `Typing ${x.plate} closed after five wrong check codes`, link: '/?go=vehicles' });
    expect(closed[0].body).toMatch(new RegExp(`^The fifth wrong check code for ${x.plate} was typed by Wanjiru\\.`));
    // Closed already: more tries are refused and tell nobody again.
    expect((await wrong()).body.code).toBe('CODE_LOCKED');
    await settle();
    expect((await inboxOf(x.office)).filter((n) => n.title.startsWith('Typing'))).toHaveLength(1);
    expect(await inboxOf(other.office)).toHaveLength(0);
    // 2026-12-04 — a QR code that is not the sticker's now (an old sticker, or a copy) closing typing is said as scanned,
    // never as a check code typed (the review of 12-04).
    // Five different ones: the same QR code again is counted once (2026-12-05).
    const madeUp = (i: number) => stickerOf(wanjiru.truckId).replace(/:[^:]+$/, `:${STICKER_ALPHABET[i].repeat(24)}`);
    for (let i = 0; i < 5; i++) await start(x, { vehicleQr: madeUp(i) }).expect(400);
    await settle();
    const scanned = (await inboxOf(x.office)).filter((n) => n.title === `Typing ${wanjiru.plate} closed after five wrong check codes`);
    expect(scanned).toHaveLength(1);
    expect(scanned[0].body).toMatch(new RegExp(`^The fifth wrong code for ${wanjiru.plate} was a QR code scanned by Baraka that is not the one on its sticker now`));

    // 2026-12-03 — THE OFFICE'S OWN SWITCH: on unless it turns it off, under its upkeep rules; another office cannot.
    const settings = `/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`;
    expect((await http().get(settings).set(bearer(x.office)).expect(200)).body).toMatchObject({ stickerStarts: true });
    await http().post(settings).set(bearer(other.office)).send({ stickerStarts: false }).expect(403);
    await http().post(settings).set(bearer(x.office)).send({ stickerStarts: 'no' }).expect(400);
    expect((await http().post(settings).set(bearer(x.office)).send({ stickerStarts: false }).expect(201)).body).toMatchObject({ stickerStarts: false });
    // Off: a shift started by the sticker on a truck not on that driver's list tells nobody.
    const startedOnes = async () => (await inboxOf(x.office)).filter((n) => n.title.includes('started a shift')).length;
    const before = await startedOnes();
    const amina = await aDriverIn(x.fleetDid);
    await start(amina, { vehicleQr: stickerOf(wanjiru.truckId) }).expect(201);
    await end(amina);
    await settle();
    expect(await startedOnes()).toBe(before);
  });

  it('moves a broken-down truck’s loads to another of the fleet’s trucks over the wire: by the other driver’s code, or by the office', async () => {
    const x = await aFleetDriver();
    const other = await aFleetDriver();
    await http().post(`/v1/sbg/fleet/drivers/${x.did}/start-session`).set(bearer(x.token)).send({ vehicleQr: stickerOf(x.truckId), pin: PIN }).expect(201);
    const dispatch = app.get(DispatchService);
    const load = dispatch.registerFreight({
      description: 'Cement, 40 bags', pickupLocation: { lat: -1.3, lng: 36.85 }, pickupLabel: 'Bamburi depot', destLabel: 'Site 9', destLocation: { lat: -1.25, lng: 36.9 },
      weightKg: 2000, packaging: 'palletised', postedByDid: other.fleetDid, postedByName: 'Wanjiku',
      contract: { contractId: 'ctr_tko', fleetDid: x.fleetDid, fleetName: 'Check Fleet', shipperName: 'Wanjiku Builders' }, deliverOn: new Date().toISOString().slice(0, 10), orderRef: `TKO-${digits()}`,
    } as never);
    dispatch.assign(load.freightId, x.did, { managerDid: x.fleetDid, name: 'Office' });
    dispatch.pickupFreight(load.freightId, x.did, { confirmed: requiredLoadKeys(dispatch.requireFreightPublic(load.freightId)), securementPhotoId: app.get(MediaService).upload({ ownerDid: x.did, kind: 'securement', dataUrl: CONTENTS_PNG }).mediaId });
    // Made with no signal twenty minutes ago and sent now: dated when it happened, the arrival kept beside it.
    const seen = new Date(Date.now() - 20 * 60_000).toISOString();
    const broke = await http().post(`/v1/sbg/fleet/drivers/${x.did}/breakdown`).set(bearer(x.token)).send({ cause: 'engine', note: 'Head gasket', observedAt: seen }).expect(201);
    expect(broke.body).toMatchObject({ reportedAt: seen, receivedAt: expect.any(String) });
    const id = broke.body.breakdownId as string;
    // A second driver of the same fleet, out in a second truck.
    const rescuer = await aDriverIn(x.fleetDid);
    await http().post(`/v1/sbg/fleet/drivers/${rescuer.did}/start-session`).set(bearer(rescuer.token)).send({ vehicleQr: stickerOf(rescuer.truckId), pin: PIN }).expect(201);
    const list = await http().get(`/v1/sbg/fleet/drivers/${rescuer.did}/breakdowns`).set(bearer(rescuer.token)).expect(200);
    expect(list.body).toEqual([expect.objectContaining({ breakdownId: id, plate: x.plate, driverName: 'Baraka', totalKg: 2000 })]);
    await http().get(`/v1/sbg/fleet/drivers/${rescuer.did}/breakdowns`).set(bearer(x.token)).expect(403);
    // The office's view of who could take them; nobody else's.
    const takers = await http().get(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/takers`).set(bearer(x.office)).expect(200);
    expect(takers.body).toEqual([expect.objectContaining({ driverDid: rescuer.did, plate: rescuer.plate, roomKg: 8000 })]);
    await http().get(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/takers`).set(bearer(other.office)).expect(403);
    await http().get(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/takers`).set(bearer(rescuer.token)).expect(403);
    // The code on the broken-down driver's phone: only their own sign-in gets it.
    const session = (await http().get(`/v1/sbg/fleet/drivers/${x.did}/session`).set(bearer(x.token)).expect(200)).body as { handoverPass: string; handoverQr: string };
    const pass = session.handoverPass;
    const code = pass.split('-').pop()!;
    const takeOver = (body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${rescuer.did}/take-over`).set(bearer(rescuer.token)).send({ breakdownId: id, ...body });
    // 2026-12-09 — THE DRIVER HANDING OVER READS THE RESCUER'S BADGE FIRST (F7): until then the take-over is refused, with no try at the code.
    const notRead = (await takeOver({ pass: session.handoverQr, lat: -1.33, lng: 36.87 })).body;
    expect(notRead).toMatchObject({ code: 'INVALID_STATE', params: expect.objectContaining({ reason: 'badge_not_read' }) });
    expect(notRead.message).toBe('Baraka reads your badge first: show them “Show my badge” to scan, then take the loads over');
    const rescuerQr = ((await http().get(`/v1/sbg/fleet/drivers/${rescuer.did}/session`).set(bearer(rescuer.token)).expect(200)).body as { handoverQr: string }).handoverQr;
    const readIt = (body: Record<string, unknown>, token = x.token) => http().post(`/v1/sbg/fleet/drivers/${x.did}/hand-over/read`).set(bearer(token)).send(body);
    // Who it is, to compare the face: nothing kept, nothing on a phone.
    const who = await readIt({ pass: rescuerQr }).expect(201);
    expect(who.body).toEqual({ badgeId: expect.any(String), name: 'Wanjiru', plate: rescuer.plate });
    expect(String(who.headers['cache-control'])).toContain('no-store');
    expect((await takeOver({ pass: session.handoverQr, lat: -1.33, lng: 36.87 })).body.params).toMatchObject({ reason: 'badge_not_read' });
    // Only the driver handing over reads it, from their own sign-in.
    await readIt({ pass: rescuerQr, confirmed: true }, rescuer.token).expect(403);
    // Said to be them: from now, the rescuer may take the loads over.
    expect((await readIt({ pass: rescuerQr, confirmed: true }).expect(201)).body).toMatchObject({ name: 'Wanjiru', readAt: expect.any(String) });
    // 2026-12-03 — six digits typed, where nobody knows the truck stands, are not taken: the pass's QR code is scanned.
    expect((await takeOver({ pass: code }).expect(409)).body.code).toBe('NOT_NEAR');
    expect(session.handoverQr.startsWith(`${pass}:`)).toBe(true);
    // 2026-12-04 — every digit changed: a slip of one digit is refused but not counted (FleetService slipOf); and a new one
    // each time: the same wrong code again is counted once (FleetService countedWrong).
    const wrongN = (n: number) => `${pass.slice(0, -6)}${code.replace(/\d/g, (c) => String((Number(c) + n) % 10))}${session.handoverQr.slice(pass.length)}`;
    expect((await takeOver({ pass: wrongN(1) })).body.code).toBe('DRIVER_PASS_WRONG');
    // 2026-12-03 — FIVE WRONG CODES GIVE THE BADGE A NEW ONE, AND THAT IS SAID: to the driver, and to their office, naming
    // who typed the fifth. Four tell nobody.
    const passNotices = async (token: string) => {
      const body = (await http().get('/v1/sbg/notifications/inbox').set(bearer(token)).expect(200)).body;
      return ((body.items ?? body) as Array<{ kind: string; title: string; body: string; link?: string }>).filter((n) => n.kind === 'driver_pass');
    };
    for (let i = 2; i <= 4; i++) expect((await takeOver({ pass: wrongN(i) })).body.code).toBe('DRIVER_PASS_WRONG');
    // The first again: no new guess, so not a fifth.
    expect((await takeOver({ pass: wrongN(1) })).body.code).toBe('DRIVER_PASS_WRONG');
    await new Promise((r) => setTimeout(r, 50));
    expect(await passNotices(x.token)).toHaveLength(0);
    expect((await takeOver({ pass: wrongN(5) })).body.code).toBe('DRIVER_PASS_WRONG');
    await new Promise((r) => setTimeout(r, 50));
    const toDriver = await passNotices(x.token);
    // 2026-12-04 — it opens “Show my badge” itself, where the new code is (one tap; the review of 12-04).
    expect(toDriver).toEqual([expect.objectContaining({ title: 'Your badge has a new code', link: '/?go=badge' })]);
    expect(toDriver[0].body).toContain('by Wanjiru, taking over loads after a breakdown');
    expect(await passNotices(x.office)).toEqual([expect.objectContaining({ title: 'Baraka’s badge has a new code', link: '/?go=drivers' })]);
    expect(await passNotices(other.office)).toHaveLength(0);
    // The QR code scanned before takes nothing now: its secret is gone, so it is no scan, only digits from anywhere; the one
    // the phone shows again does.
    expect((await takeOver({ pass: session.handoverQr, lat: -1.33, lng: 36.87 }).expect(409)).body.code).toBe('NOT_NEAR');
    const renewed = (await http().get(`/v1/sbg/fleet/drivers/${x.did}/session`).set(bearer(x.token)).expect(200)).body as { handoverPass: string; handoverQr: string };
    expect(renewed.handoverQr).not.toBe(session.handoverQr);
    await http().post(`/v1/sbg/fleet/drivers/${rescuer.did}/take-over`).set(bearer(x.token)).send({ breakdownId: id, pass: renewed.handoverQr }).expect(403);
    const taken = await takeOver({ pass: renewed.handoverQr, lat: -1.33, lng: 36.87 }).expect(201);
    expect(taken.body).toEqual({ breakdownId: id, fromPlate: x.plate, toPlate: rescuer.plate, moved: [load.code] });
    await new Promise((r) => setTimeout(r, 50));
    const inboxOf = async (token: string) => {
      const body = (await http().get('/v1/sbg/notifications/inbox').set(bearer(token)).expect(200)).body;
      return (body.items ?? body) as Array<{ kind: string; title: string; body: string }>;
    };
    expect((await inboxOf(x.office)).find((n) => n.title === `${x.plate}'s loads are on ${rescuer.plate} now`)).toBeDefined();
    const moving = (await inboxOf(other.office)).find((n) => n.title === `Load ${load.code} is moving again`);
    expect(moving).toBeDefined();
    expect(moving!.body).not.toContain(x.plate);
    expect(moving!.body).not.toContain(rescuer.plate);
    // The shipper's own view says who carries it now.
    expect(dispatch.requireFreightPublic(load.freightId)).toMatchObject({ claimedBy: rescuer.did, reloads: [expect.objectContaining({ toPlate: rescuer.plate })] });
    // THE NOTE the parties read says it — and it is the copy frozen at the reload, kept in the archive.
    await new Promise((r) => setTimeout(r, 50));
    const note = (await http().get(`/v1/sbg/dispatch/freight/${load.freightId}/consignment-note`).set(bearer(other.office)).expect(200)).body;
    expect(note.carrier).toMatchObject({ plate: x.plate });
    expect(note.reservations).toEqual([expect.stringMatching(new RegExp(`onto ${rescuer.plate} \\(Wanjiru\\) after ${x.plate} broke down at -1\\.33000, 36\\.87000: handed over at the vehicle`))]);
    const copies = (await http().get('/v1/sbg/consignment-notes').query({ stage: 'reloaded' }).set(bearer(other.office)).expect(200)).body;
    expect(JSON.stringify(copies)).toContain(`CMR-${load.code}`);
    // Nothing left for the office to move.
    const again = await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/hand-over`).set(bearer(x.office)).send({ toDriverDid: rescuer.did });
    expect(again.status).toBe(400);
    expect(again.body.message).toBe(`Nothing of ${x.plate}'s is left to hand over`);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/hand-over`).set(bearer(other.office)).send({ toDriverDid: rescuer.did }).expect(403);
  });

  /*
   * 2026-12-09 — THE OFFICE MOVED THE LOADS, AND THE HAND AT THE MEETING IS READ (F7, the coordinator: "the giver reads the taker's
   * badge when they meet, through the same door"). The driver handing over is told who comes, and the notice opens the sheet;
   * another driver's badge is refused with both names; the read is kept on the hand-over.
   */
  it('the office moves the loads: the driver handing over is told and the notice opens the sheet; they read the named driver’s badge as they meet — another’s refused — and the read is kept', async () => {
    // Every call here comes from one address: this file signs up more fleets than the email-code door lets one address ask for in
    // fifteen minutes, so its count starts again here (as person-loads does).
    (app.get(RateLimitGuard) as unknown as { hits: Map<string, unknown> }).hits.clear();
    const x = await aFleetDriver();
    const other = await aFleetDriver();
    await http().post(`/v1/sbg/fleet/drivers/${x.did}/start-session`).set(bearer(x.token)).send({ vehicleQr: stickerOf(x.truckId), pin: PIN }).expect(201);
    const dispatch = app.get(DispatchService);
    const load = dispatch.registerFreight({
      description: 'Cement, 20 bags', pickupLocation: { lat: -1.3, lng: 36.85 }, pickupLabel: 'Bamburi depot', destLabel: 'Site 10', destLocation: { lat: -1.25, lng: 36.9 },
      weightKg: 1000, packaging: 'palletised', postedByDid: other.fleetDid, postedByName: 'Wanjiku',
      contract: { contractId: 'ctr_meet', fleetDid: x.fleetDid, fleetName: 'Check Fleet', shipperName: 'Wanjiku Builders' }, deliverOn: new Date().toISOString().slice(0, 10), orderRef: `MEET-${digits()}`,
    } as never);
    dispatch.assign(load.freightId, x.did, { managerDid: x.fleetDid, name: 'Office' });
    dispatch.pickupFreight(load.freightId, x.did, { confirmed: requiredLoadKeys(dispatch.requireFreightPublic(load.freightId)), securementPhotoId: app.get(MediaService).upload({ ownerDid: x.did, kind: 'securement', dataUrl: CONTENTS_PNG }).mediaId });
    const id = (await http().post(`/v1/sbg/fleet/drivers/${x.did}/breakdown`).set(bearer(x.token)).send({ cause: 'engine', note: 'Head gasket' }).expect(201)).body.breakdownId as string;
    const rescuer = await aDriverIn(x.fleetDid);
    await http().post(`/v1/sbg/fleet/drivers/${rescuer.did}/start-session`).set(bearer(rescuer.token)).send({ vehicleQr: stickerOf(rescuer.truckId), pin: PIN }).expect(201);
    const third = await aDriverIn(x.fleetDid);
    await http().post(`/v1/sbg/fleet/drivers/${third.did}/start-session`).set(bearer(third.token)).send({ vehicleQr: stickerOf(third.truckId), pin: PIN }).expect(201);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/hand-over`).set(bearer(x.office)).send({ toDriverDid: rescuer.did }).expect(201);
    await new Promise((r) => setTimeout(r, 50));
    // Told who comes, and to read their badge first; the notice opens the sheet to read it, in one tap.
    const inbox = (await http().get('/v1/sbg/notifications/inbox').set(bearer(x.token)).expect(200)).body;
    const told = ((inbox.items ?? inbox) as Array<{ body: string; link?: string }>).find((n) => n.link === '/?go=hand-over');
    expect(told?.body).toContain('When Wanjiru arrives, read their badge first, then hand them over.');
    const qrOf = async (who: { did: string; token: string }) => ((await http().get(`/v1/sbg/fleet/drivers/${who.did}/session`).set(bearer(who.token)).expect(200)).body as { handoverQr: string }).handoverQr;
    const readIt = (body: Record<string, unknown>) => http().post(`/v1/sbg/fleet/drivers/${x.did}/hand-over/read`).set(bearer(x.token)).send(body);
    // Another driver of the fleet: refused with both names, nothing kept.
    const wrong = (await readIt({ pass: await qrOf(third), confirmed: true }).expect(400)).body;
    expect(wrong).toMatchObject({ code: 'INVALID_STATE', params: expect.objectContaining({ reason: 'office_named_another' }) });
    expect(wrong.message).toBe('The office handed your loads to Wanjiru: that badge is Wanjiru’s. Hand nothing over');
    expect(app.get(VehicleBreakdownService).of(x.truckId)[0].handovers[0].badgeReadAt).toBeUndefined();
    // 2026-12-09 (w4-console gap 2) — the office's list says the hand-over waits for the read, until it is read.
    type Listed = Array<{ breakdownId: string; handovers: Array<{ proof: string; badgeAwaited?: boolean; badgeReadAt?: string }> }>;
    const listed = async () => ((await http().get(`/v1/sbg/fleet/managers/${x.fleetDid}/breakdowns`).set(bearer(x.office)).expect(200)).body as Listed).find((b) => b.breakdownId === id)?.handovers;
    expect(await listed()).toEqual([expect.objectContaining({ proof: 'office', badgeAwaited: true })]);
    // The one the office named: who it is, then "It is them" — kept on the hand-over.
    expect((await readIt({ pass: await qrOf(rescuer) }).expect(201)).body).toMatchObject({ name: 'Wanjiru', plate: rescuer.plate, office: true });
    const said = (await readIt({ pass: await qrOf(rescuer), confirmed: true }).expect(201)).body;
    expect(said).toMatchObject({ office: true, readAt: expect.any(String) });
    expect(app.get(VehicleBreakdownService).of(x.truckId)[0].handovers[0]).toMatchObject({ proof: 'office', badgeReadAt: said.readAt });
    const after = await listed();
    expect(after?.[0]).toMatchObject({ proof: 'office', badgeReadAt: said.readAt });
    expect(after?.[0].badgeAwaited).toBeUndefined();
  });

  /*
   * 2026-12-09 (w4-console round 3) — CONFIRMED BY PHONE. When no badge could be read at the meeting, the fleet's own office says
   * it was confirmed by phone: kept with when and who on the fleet's record, shown as its own kind of proof. Staff, the driver and
   * another fleet are refused. The driver handing over sees "Read {taker}'s badge when you meet" on Home until it is settled.
   */
  it('the office confirms an unread hand-over by phone: kept with when and who, only by the fleet’s own office, and the driver’s Home line clears', async () => {
    (app.get(RateLimitGuard) as unknown as { hits: Map<string, unknown> }).hits.clear();
    const x = await aFleetDriver();
    const other = await aFleetDriver();
    await http().post(`/v1/sbg/fleet/drivers/${x.did}/start-session`).set(bearer(x.token)).send({ vehicleQr: stickerOf(x.truckId), pin: PIN }).expect(201);
    const dispatch = app.get(DispatchService);
    const load = dispatch.registerFreight({
      description: 'Cement, 20 bags', pickupLocation: { lat: -1.3, lng: 36.85 }, pickupLabel: 'Bamburi depot', destLabel: 'Site 11', destLocation: { lat: -1.25, lng: 36.9 },
      weightKg: 1000, packaging: 'palletised', postedByDid: other.fleetDid, postedByName: 'Wanjiku',
      contract: { contractId: 'ctr_phone', fleetDid: x.fleetDid, fleetName: 'Check Fleet', shipperName: 'Wanjiku Builders' }, deliverOn: new Date().toISOString().slice(0, 10), orderRef: `PHONE-${digits()}`,
    } as never);
    dispatch.assign(load.freightId, x.did, { managerDid: x.fleetDid, name: 'Office' });
    dispatch.pickupFreight(load.freightId, x.did, { confirmed: requiredLoadKeys(dispatch.requireFreightPublic(load.freightId)), securementPhotoId: app.get(MediaService).upload({ ownerDid: x.did, kind: 'securement', dataUrl: CONTENTS_PNG }).mediaId });
    const id = (await http().post(`/v1/sbg/fleet/drivers/${x.did}/breakdown`).set(bearer(x.token)).send({ cause: 'engine', note: 'Head gasket' }).expect(201)).body.breakdownId as string;
    const rescuer = await aDriverIn(x.fleetDid);
    await http().post(`/v1/sbg/fleet/drivers/${rescuer.did}/start-session`).set(bearer(rescuer.token)).send({ vehicleQr: stickerOf(rescuer.truckId), pin: PIN }).expect(201);
    await http().post(`/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/hand-over`).set(bearer(x.office)).send({ toDriverDid: rescuer.did }).expect(201);
    // The driver handing over: their own list names who comes; nobody else reads it.
    const waiting = `/v1/sbg/fleet/drivers/${x.did}/hand-over/waiting`;
    expect((await http().get(waiting).set(bearer(x.token)).expect(200)).body).toEqual([expect.objectContaining({ breakdownId: id, takerName: 'Wanjiru', plate: x.plate })]);
    await http().get(waiting).set(bearer(rescuer.token)).expect(403);
    await http().get(waiting).set(bearer(operator)).expect(403);
    type Listed = Array<{ breakdownId: string; handovers: Array<{ at: string; proof: string; badgeAwaited?: boolean; phonedAt?: string; phonedBy?: string }> }>;
    const listed = async () => ((await http().get(`/v1/sbg/fleet/managers/${x.fleetDid}/breakdowns`).set(bearer(x.office)).expect(200)).body as Listed).find((b) => b.breakdownId === id)?.handovers;
    const at = (await listed())![0].at;
    const byPhone = `/v1/sbg/vehicles/${x.truckId}/breakdowns/${id}/hand-over/by-phone`;
    // Another fleet, the driver, and staff: refused, nothing kept.
    await http().post(byPhone).set(bearer(other.office)).send({ at }).expect(403);
    await http().post(byPhone).set(bearer(x.token)).send({ at }).expect(403);
    const staff = await http().post(byPhone).set(bearer(operator)).send({ at });
    expect(staff.status).toBe(403);
    expect(staff.body.message).toMatch(/staff/i);
    expect((await listed())![0]).toMatchObject({ proof: 'office', badgeAwaited: true });
    expect((await listed())![0].phonedAt).toBeUndefined();
    // A moment the office made no hand-over at: refused by name.
    const wrong = await http().post(byPhone).set(bearer(x.office)).send({ at: new Date(Date.parse(at) - 60_000).toISOString() });
    expect(wrong.status).toBe(404);
    expect(wrong.body.message).toBe('The office made no hand-over at that time on this breakdown');
    // The fleet's own office: kept with when and who, its own kind of proof, and no longer awaited.
    await http().post(byPhone).set(bearer(x.office)).send({ at }).expect(201);
    const after = (await listed())![0];
    expect(after).toMatchObject({ proof: 'office', phonedAt: expect.any(String), phonedBy: expect.any(String) });
    expect(after.badgeAwaited).toBeUndefined();
    expect((await http().get(waiting).set(bearer(x.token)).expect(200)).body).toEqual([]);
    // 2026-12-09 (round 4) — the driver handing over is told, quietly, in their bell: Home one tap away.
    await new Promise((r) => setTimeout(r, 50));
    const inbox = (await http().get('/v1/sbg/notifications/inbox').set(bearer(x.token)).expect(200)).body;
    const phoned = ((inbox.items ?? inbox) as Array<{ title: string; link?: string }>).filter((n) => n.title === 'The office confirmed your hand-over to Wanjiru by phone');
    expect(phoned).toEqual([expect.objectContaining({ link: '/?go=home' })]);
  });

  it('is staff’s to read and never to change: every upkeep write refused, and the shift doors take no reading from them', async () => {
    const x = await aFleetDriver();
    const staff = bearer(operator);
    await http().get(`/v1/sbg/vehicles/${x.truckId}/care`).set(staff).expect(200);
    await http().get(`/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`).set(staff).expect(200);
    await http().get(`/v1/sbg/fleet/managers/${x.fleetDid}/breakdowns`).set(staff).expect(200);
    await http().get(`/v1/sbg/fleet/drivers/${x.did}/vehicle-check`).query({ vehicleId: x.truckId }).set(staff).expect(200);
    await http().get(`/v1/sbg/fleet/drivers/${x.did}/breakdowns`).set(staff).expect(200);
    const writes: Array<[string, Record<string, unknown>]> = [
      [`/v1/sbg/vehicles/${x.truckId}/off-road`, { reason: 'repair' }],
      [`/v1/sbg/vehicles/${x.truckId}/off-road/ofr_x/end`, {}],
      [`/v1/sbg/vehicles/${x.truckId}/back-on-road`, {}],
      [`/v1/sbg/vehicles/${x.truckId}/readings`, { km: 1000 }],
      [`/v1/sbg/vehicles/${x.truckId}/service-plan`, { everyMonths: 3 }],
      [`/v1/sbg/vehicles/${x.truckId}/services`, { day: '2026-10-01', what: 'service' }],
      [`/v1/sbg/vehicles/${x.truckId}/defects`, { item: 'body', note: 'dent', safe: true }],
      [`/v1/sbg/vehicles/${x.truckId}/defects/dft_x/decide`, { decision: 'fixed', note: 'x' }],
      [`/v1/sbg/vehicles/${x.truckId}/breakdowns`, { cause: 'engine', note: 'x' }],
      [`/v1/sbg/vehicles/${x.truckId}/breakdowns/brk_x/resolve`, { outcome: 'back_on_road', note: 'x' }],
      [`/v1/sbg/vehicles/${x.truckId}/breakdowns/brk_x/hand-over`, { toDriverDid: x.did }],
      [`/v1/sbg/vehicles/${x.truckId}/breakdowns/brk_x/hand-over/by-phone`, { at: new Date().toISOString() }],
      [`/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`, { requireDailyCheck: true }],
      [`/v1/sbg/fleet/drivers/${x.did}/vehicle-check`, { vehicleId: x.truckId, answers: [] }],
      [`/v1/sbg/fleet/drivers/${x.did}/defects`, { vehicleId: x.truckId, item: 'body', note: 'dent', safe: true }],
      [`/v1/sbg/fleet/drivers/${x.did}/breakdown`, { cause: 'engine', note: 'x' }],
      [`/v1/sbg/fleet/drivers/${x.did}/take-over`, { breakdownId: 'brk_x', pass: '123456' }],
      [`/v1/sbg/fleet/drivers/${x.did}/hand-over/read`, { pass: '123456' }],
    ];
    for (const [path, body] of writes) expect([path, (await http().post(path).set(staff).send(body)).status]).toEqual([path, 403]);
    // And nothing changed.
    expect((await http().get(`/v1/sbg/vehicles/${x.truckId}/care`).set(staff)).body).toMatchObject({ usable: true, spells: [], readings: [], defects: [], services: [], breakdowns: [] });
    expect((await http().get(`/v1/sbg/fleet/managers/${x.fleetDid}/care-settings`).set(staff)).body).toEqual({ requireDailyCheck: false, serviceOverdue: 'warn', stickerStarts: true });
    // The shift's own doors: staff standing in may start and end a driver's shift, but give no reading.
    const refused = await http().post(`/v1/sbg/fleet/drivers/${x.did}/start-session`).set(staff).send({ vehicleId: x.truckId, odometerKm: 5000 });
    expect(refused.status).toBe(403);
    expect(refused.body.message).toBe('Staff standing in give no odometer reading: the driver does, from their own phone');
    await http().post(`/v1/sbg/fleet/drivers/${x.did}/start-session`).set(staff).send({ vehicleId: x.truckId }).expect(201);
    const ended = await http().post(`/v1/sbg/fleet/drivers/${x.did}/end-session`).set(staff).send({ odometerKm: 5000 }).expect(201);
    expect(ended.body.odometer).toEqual({ kept: false, why: 'Staff standing in give no odometer reading: the driver does, from their own phone' });
    expect((await http().get(`/v1/sbg/vehicles/${x.truckId}/care`).set(staff)).body.readings).toEqual([]);
  });

  /** 2026-11-03 — what a vehicle runs on (ISO 14083 groundwork): asked at the fleet's door, added later by its owner only. */
  it('asks a fleet office what a vehicle runs on, and lets only its owner add it later: staff and another fleet refused', async () => {
    const x = await aFleetDriver();
    const y = await aFleetDriver();
    const plate = `NRG ${digits().slice(-4)}`;
    const refused = await http().post('/v1/sbg/vehicles').set(bearer(x.office)).send({ plate, vehicleClass: 'van', ownerName: 'Energy Fleet' }).expect(400);
    expect(refused.body).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'energy' } });
    await http().post('/v1/sbg/vehicles').set(bearer(x.office)).send({ plate, vehicleClass: 'van', ownerName: 'Energy Fleet', energy: 'pedal' }).expect(400);
    const van = (await http().post('/v1/sbg/vehicles').set(bearer(x.office)).send({ plate, vehicleClass: 'van', ownerName: 'Energy Fleet', energy: 'electric' }).expect(201)).body;
    expect(van).toMatchObject({ plate, energy: 'electric' });
    // Its truck was registered before it was asked: its own office adds it; nobody else may.
    expect(app.get(VehicleService).get(x.truckId).energy).toBeUndefined();
    const energy = (token: string, body: object) => http().post(`/v1/sbg/vehicles/${x.truckId}/energy`).set(bearer(token)).send(body);
    await energy(y.office, { energy: 'diesel' }).expect(403);
    await energy(x.token, { energy: 'diesel' }).expect(403);
    await energy(operator, { energy: 'diesel' }).expect(403);
    await energy(x.office, { energy: 'coal' }).expect(400);
    await energy(x.office, { energy: 'pedal' }).expect(400);
    expect((await energy(x.office, { energy: 'diesel' }).expect(201)).body).toEqual({ vehicleId: x.truckId, energy: 'diesel' });
    expect(app.get(VehicleService).get(x.truckId).energy).toBe('diesel');
    // A courier's own bicycle: theirs to say, not a fleet's.
    const njeri = await aCourier();
    await http().post(`/v1/sbg/vehicles/${njeri.vehicleId}/energy`).set(bearer(x.office)).send({ energy: 'electric' }).expect(403);
    await http().post(`/v1/sbg/vehicles/${njeri.vehicleId}/energy`).set(bearer(njeri.token)).send({ energy: 'electric' }).expect(201);
  });
});
