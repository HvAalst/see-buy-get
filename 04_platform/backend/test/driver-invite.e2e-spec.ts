import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { BusinessService } from '../src/modules/pudo/business.service';
import { DriverInviteService, DRIVER_INVITE_DAYS } from '../src/modules/pudo/driver-invite.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { OtpService } from '../src/modules/pudo/otp.service';
import { PersonService } from '../src/modules/pudo/person.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';

/**
 * 2026-12-30 — A DRIVER INVITED BY THEIR OWN FLEET, OVER THE WIRE (the owner: "We must keep the onboarding friction low for them since they
 * might be less literate"; "build as recommended"). The office makes one link for one driver; it opens the Driver app, which sends a code to
 * the number the office registered and asks for five digits, no address. What stood in for that address where a PIN is lost is the office.
 */
describe('a driver invited by their own fleet — over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);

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

  async function aFleet(): Promise<{ did: string; company: string; office: { authorization: string } }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const company = `Invite Haulage ${n}`;
    const m = managers.register({
      companyName: company, contactPhone: `+2548${n}5`, contactEmail: `invite-${n}@example.com`, ownerFullName: 'I I', ownerNationalId: `MGR-INV-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-INV-${n}`, transportOperatorLicence: `TOL-INV-${n}`, taxId: `TAX-INV-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    const office = (await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    return { did: m.did, company, office: bearer(office) };
  }

  /** A driver the office added through its own door, on a bicycle: active at once. */
  async function added(fleet: { office: { authorization: string } }): Promise<{ did: string; phone: string }> {
    const n = digits();
    const phone = `+2547${n}4`;
    const r = await http().post('/v1/sbg/drivers/onboard').set(fleet.office).send({ displayName: `Amina ${n}`, fullName: `Amina Example ${n}`, nationalId: `ID-INV-${n}`, mobile: phone, licenceClasses: ['bike'] }).expect(201);
    return { did: r.body.did, phone };
  }

  const invite = (who: { authorization: string }, did: string, body: Record<string, unknown> = {}) => http().post(`/v1/sbg/fleet/drivers/${did}/invite`).set(who).send(body);
  const startOf = async (fleet: { office: { authorization: string } }, did: string) => ((await http().get('/v1/sbg/fleet/drivers').set(fleet.office).expect(200)).body as Array<{ did: string; start?: { state: string; until?: string } }>).find((d) => d.did === did)?.start;
  const enroll = (body: Record<string, unknown>) => http().post('/v1/sbg/identity/enroll').send(body);
  /** The number counts as proven, as after a code typed (a second code to one number waits a minute). */
  const proven = (phone: string) => app.get(OtpService).vouch(phone);

  it('the whole way: invited, opened, the code to the number on record, five digits, signed in, a first shift — and no email asked', async () => {
    const fleet = await aFleet();
    const driver = await added(fleet);
    expect(await startOf(fleet, driver.did)).toEqual({ state: 'none' });

    const made = (await invite(fleet.office, driver.did, { lang: 'sw' }).expect(201)).body;
    expect(made).toMatchObject({ lang: 'sw', phoneEnding: driver.phone.slice(-3), again: false });
    expect(made.code).toMatch(/^[A-Z0-9]{5}-[A-Z0-9]{5}$/);
    expect(await startOf(fleet, driver.did)).toMatchObject({ state: 'sent' });
    // Asked again: the link that was sent keeps working.
    expect((await invite(fleet.office, driver.did, { lang: 'am' }).expect(201)).body.code).toBe(made.code);

    const link = `/v1/sbg/driver-invites/${made.code}`;
    const seen = (await http().get(link).expect(200)).body;
    expect(seen).toMatchObject({ state: 'open', fleet: fleet.company, phoneEnding: driver.phone.slice(-3), lang: 'am' });
    // Whoever only has the link never reads the number.
    expect(JSON.stringify(seen)).not.toContain(driver.phone.slice(-9));
    expect(await startOf(fleet, driver.did)).toMatchObject({ state: 'opened' });

    const sent = (await http().post(`${link}/code`).send({}).expect(200)).body;
    expect(JSON.stringify(sent)).not.toContain(driver.phone.slice(-9));
    await http().post(`${link}/confirm`).send({ otp: sent.code === '111111' ? '222222' : '111111' }).expect(400);
    const known = (await http().post(`${link}/confirm`).send({ otp: sent.code }).expect(200)).body;
    expect(known).toEqual({ phone: driver.phone, hasPin: false, again: false });

    const joined = (await enroll({ phone: known.phone, pin: '52739', driverInvite: made.code }).expect(201)).body;
    const session = (await http().post('/v1/sbg/drivers/session').send({ phone: known.phone, pin: '52739', device: joined.device }).expect(201)).body;
    expect(session.did).toBe(driver.did);
    expect(await startOf(fleet, driver.did)).toMatchObject({ state: 'signed_in' });

    // The link did its work: it says so, and sends no more codes.
    expect((await http().get(link).expect(200)).body.state).toBe('used');
    expect((await http().post(`${link}/code`).send({}).expect(400)).body.code).toBe('INVALID_STATE');

    const bike = app.get(VehicleService).register({ managerDid: fleet.did, plate: `INV${digits()}`, vehicleClass: 'bike' } as never);
    await http().post(`/v1/sbg/fleet/drivers/${driver.did}/vehicle-for-today`).set(fleet.office).send({ vehicleId: bike.vehicleId }).expect(201);
    await http().post(`/v1/sbg/fleet/drivers/${driver.did}/start-session`).set(bearer(session.token.access_token)).send({ vehicleId: bike.vehicleId, pin: '52739' }).expect(201);
    expect(await startOf(fleet, driver.did)).toBeUndefined();
    // Invited once more they are let in AGAIN — and so is a driver whose shift is from before it was kept when they first signed in.
    expect((await invite(fleet.office, driver.did).expect(201)).body.again).toBe(true);
    delete app.get(DriverService).get(driver.did).appStart;
    expect((await invite(fleet.office, driver.did).expect(201)).body.again).toBe(true);
  }, 60_000);

  it('only the office of the driver’s own fleet invites them, and an unknown or ended link opens nothing', async () => {
    const [fleet, other] = [await aFleet(), await aFleet()];
    const driver = await added(fleet);
    await invite(other.office, driver.did).expect(403);
    const staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    await invite(staff, driver.did).expect(403);
    const colleague = bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: driver.did, tenant: fleet.did, type: 'client_credentials' }).expect(201)).body.access_token);
    await invite(colleague, driver.did).expect(403);
    await invite(fleet.office, driver.did, { lang: 'xx' }).expect(400);

    await http().get('/v1/sbg/driver-invites/AAAAA-AAAAA').expect(404);
    const { code } = (await invite(fleet.office, driver.did).expect(201)).body;
    const invites = app.get(DriverInviteService);
    const later = Date.now() + (DRIVER_INVITE_DAYS + 1) * 86_400_000;
    expect(invites.read(code, later).state).toBe('ended');
    expect(() => invites.phoneOf(code, later)).toThrow();
    // Staff read no invitation on the list: it is the office's own.
    const rows = (await http().get('/v1/sbg/fleet/drivers').set(staff).expect(200)).body as Array<{ did: string; start?: unknown }>;
    expect(rows.find((d) => d.did === driver.did)?.start).toBeUndefined();
    // Taken off the fleet: its invitation goes along.
    app.get(DriverService).leaveFleet(driver.did, { fleetDid: fleet.did, companyName: fleet.company, reason: 'left', at: new Date().toISOString(), by: 'x' } as never);
    await http().get(`/v1/sbg/driver-invites/${code}`).expect(404);
  }, 60_000);

  it('a PIN lost on another phone: a code to the number is not enough, an invitation of their office is — and their own phone needs neither', async () => {
    const fleet = await aFleet();
    const driver = await added(fleet);
    proven(driver.phone);
    // The ordinary way, without a link: their fleet added them, so no email is asked here either.
    const first = (await enroll({ phone: driver.phone, pin: '52739' }).expect(201)).body;

    proven(driver.phone);
    const refusedElsewhere = (await enroll({ phone: driver.phone, pin: '61842' }).expect(403)).body;
    expect(refusedElsewhere).toMatchObject({ code: 'FORBIDDEN', params: { why: 'ask-fleet' } });
    expect(refusedElsewhere.detail).toContain(fleet.company);
    // An address of whoever holds the phone proves nothing about whose account it is.
    await enroll({ phone: driver.phone, pin: '61842', email: 'somebody@example.com', emailCode: '000000' }).expect(403);
    // The PIN they have is no new PIN: it signs them in on this phone.
    await enroll({ phone: driver.phone, pin: '52739' }).expect(201);

    // Somebody else's invitation does nothing for them.
    const colleague = await added(fleet);
    const theirs = (await invite(fleet.office, colleague.did).expect(201)).body.code;
    proven(driver.phone);
    await enroll({ phone: driver.phone, pin: '61842', driverInvite: theirs }).expect(403);

    const mine = (await invite(fleet.office, driver.did).expect(201)).body.code;
    const again = (await enroll({ phone: driver.phone, pin: '61842', driverInvite: mine }).expect(201)).body;
    await http().post('/v1/sbg/drivers/session').send({ phone: driver.phone, pin: '61842', device: again.device }).expect(201);
    // Used: it lets nobody in a second time.
    proven(driver.phone);
    await enroll({ phone: driver.phone, pin: '70915', driverInvite: mine }).expect(403);
    // On the phone the PIN works on, the code is enough.
    await enroll({ phone: driver.phone, pin: '70915', device: again.device }).expect(201);
    expect(first.device).toBeTruthy();
  }, 60_000);

  it('whoever does more than drive for a fleet needs the email, as everybody does', async () => {
    const fleet = await aFleet();
    const persons = app.get(PersonService);
    const invites = app.get(DriverInviteService);

    // Also a shop's.
    const shopToo = await added(fleet);
    persons.attachRole(shopToo.phone, 'agent', 'did:sbg:pudo:somewhere');
    proven(shopToo.phone);
    expect((await enroll({ phone: shopToo.phone, pin: '52739' }).expect(400)).body.params).toMatchObject({ field: 'email' });

    // Taken off the fleet: nobody vouches for them any more.
    const left = await added(fleet);
    expect(invites.fleetOf(persons.findByPhone(left.phone)!)).toEqual({ did: fleet.did, name: fleet.company });
    app.get(DriverService).leaveFleet(left.did, { fleetDid: fleet.did, companyName: fleet.company, reason: 'left', at: new Date().toISOString(), by: 'x' } as never);
    expect(invites.fleetOf(persons.findByPhone(left.phone)!)).toBeUndefined();
    proven(left.phone);
    expect((await enroll({ phone: left.phone, pin: '52739' }).expect(400)).body.params).toMatchObject({ field: 'email' });

    // In a company as well: their address first.
    const driver = await added(fleet);
    proven(driver.phone);
    await enroll({ phone: driver.phone, pin: '52739' }).expect(201);
    const person = persons.findByPhone(driver.phone)!;
    const businesses = app.get(BusinessService);
    jest.spyOn(businesses as unknown as { invitationFor: () => unknown }, 'invitationFor').mockReturnValueOnce({ memberId: 'm', entityId: 'e' });
    expect(() => businesses.accept(person.personDid, 'm')).toThrow(/email address first/);
    jest.restoreAllMocks();
  }, 60_000);
});
