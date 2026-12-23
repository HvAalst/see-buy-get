import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { VehicleStandstillService } from '../src/modules/pudo/vehicle-standstill.service';
import { AGREED } from './agreed';

/**
 * A NIGHT'S REST ON A SHIFT THAT STAYED OPEN — through the booted application, over HTTP (the owner, 2026-12-23: "the warning message
 * didn't disappear while the shift is open again").
 *
 * What is proved: a position from where the vehicle stood all night starts the hours again in the same answer; heard again somewhere
 * else, or not at all, the driver is asked, their yes starts them again and their no does not; nobody else answers for them; and a
 * shorter silence, or one with work in it, changes nothing.
 */
describe('a night’s rest on an open shift, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const H = 3_600_000;
  const HOME = { lat: 52.1, lng: 4.5 };
  const AWAY = { lat: 52.3, lng: 4.9 };
  let operator = '';
  type Hours = { onDuty: number; over: boolean; restAsk?: { from: string; to: string } };
  type Driver = { did: string; token: string };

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

  /** A courier on a shift begun `began` hours ago, last heard at home `heard` hours ago (never, where not given). */
  async function onShift(began: number, heard?: number): Promise<Driver> {
    const phone = `+2547${digits()}1`;
    const did = (await http().post('/v1/sbg/drivers/onboard').set(bearer(operator)).send({ displayName: 'Njeri', fullName: 'Njeri Rider', nationalId: `ID-RST-${digits()}`, mobile: phone, licenceClasses: ['bike'], jurisdiction: 'KE' }).expect(201)).body.did as string;
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `rst${digits()}@example.com`;
    const emailCode = (await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201)).body.code;
    const { device } = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode }).expect(201)).body;
    const token = (await http().post('/v1/sbg/drivers/session').send({ phone, pin: '48261', device }).expect(201)).body.token.access_token as string;
    const bike = app.get(VehicleService).register({ plate: `RST-${digits()}`, vehicleClass: 'bike', capacityKg: 30, ownerName: 'Njeri Rider', ownerDriverDid: did } as never);
    const fleet = app.get(FleetService);
    fleet.couple(did, bike.vehicleId);
    fleet.activeForDriver(did)!.startedAt = new Date(Date.now() - began * H).toISOString();
    if (heard != null) app.get(VehicleStandstillService).track(did, HOME, Date.now() - heard * H);
    return { did, token };
  }
  const session = async (d: Driver, token = d.token) => (await http().get(`/v1/sbg/fleet/drivers/${d.did}/session`).set(bearer(token)).expect(200)).body.hours as Hours;
  const locate = async (d: Driver, where: { lat: number; lng: number }) => (await http().post(`/v1/sbg/fleet/drivers/${d.did}/locate`).set(bearer(d.token)).send(where).expect(201)).body.hours as Hours;
  const answer = (d: Driver, rested: boolean, token = d.token) => http().post(`/v1/sbg/fleet/drivers/${d.did}/rest/answer`).set(bearer(token)).send({ rested });

  it('heard again where the vehicle stood all night: the hours start again, in the same answer', async () => {
    const d = await onShift(16, 15);
    // Read by staff first: read, and nothing asked of the driver by it.
    const read = await session(d, operator);
    expect([read.over, read.restAsk]).toEqual([true, undefined]);
    const hours = await locate(d, HOME);
    expect(hours.over).toBe(false);
    expect(hours.onDuty).toBeLessThan(0.1);
    expect(await session(d)).toMatchObject({ over: false });
    // The rest is kept on the shift, as long as it was.
    const kept = app.get(FleetService).activeForDriver(d.did)!.breaks!;
    expect(kept).toHaveLength(1);
    expect(kept[0].rest).toBe('stood');
    expect((Date.parse(kept[0].endedAt!) - Date.parse(kept[0].from)) / H).toBeCloseTo(15, 1);
    // And the office reads the same hours.
    const seen = app.get(FleetService).overview().sessions.list.find((s) => s.driverDid === d.did)!;
    expect([seen.overLimit, seen.hoursOnDuty < 0.1]).toEqual([false, true]);
  });

  it('heard again somewhere else: they are asked; yes starts the hours again where the silence ended', async () => {
    const d = await onShift(16, 15);
    const hours = await locate(d, AWAY);
    expect(hours.over).toBe(true);
    expect((Date.now() - Date.parse(hours.restAsk!.from)) / H).toBeCloseTo(15, 1);
    // Asked as the app opens too, and once: the silence ended when it was first seen to.
    expect((await session(d)).restAsk).toEqual(hours.restAsk);
    // Their own word: not staff's.
    expect((await answer(d, true, operator)).status).toBe(403);
    const after = (await answer(d, true).expect(201)).body as Hours;
    expect(after).toMatchObject({ over: false });
    expect(after.restAsk).toBeUndefined();
    expect(app.get(FleetService).activeForDriver(d.did)!.breaks!.map((b) => b.rest)).toEqual(['said']);
    // Nothing aboard and no work since: the shift they just spoke for is not taken for one left running.
    expect(app.get(VehicleStandstillService).endForgottenShifts().map((a) => a.driverDid)).not.toContain(d.did);
  });

  it('with no position at all they are asked as the app opens; no leaves the hours as they are, and is not asked again', async () => {
    const d = await onShift(16);
    const hours = await session(d);
    expect(hours).toMatchObject({ over: true });
    expect((Date.now() - Date.parse(hours.restAsk!.from)) / H).toBeCloseTo(16, 1);
    const after = (await answer(d, false).expect(201)).body as Hours;
    expect(after.over).toBe(true);
    expect(after.restAsk).toBeUndefined();
    expect((await session(d)).restAsk).toBeUndefined();
    expect((await session(d)).over).toBe(true);
    // Answered again with nothing asked: nothing happens.
    expect(((await answer(d, true).expect(201)).body as Hours).over).toBe(true);
  });

  it('a silence shorter than the rest, or with work in it, is no rest and is not asked about', async () => {
    const short = await onShift(16, 8);
    expect(await locate(short, HOME)).toMatchObject({ over: true });
    expect((await session(short)).restAsk).toBeUndefined();
    const worked = await onShift(16, 15);
    app.get(FleetService).snooze(worked.did, 30, true, Date.now() - 5 * H);
    const hours = await locate(worked, HOME);
    expect(hours.over).toBe(true);
    expect(hours.restAsk).toBeUndefined();
    expect((await session(worked)).restAsk).toBeUndefined();
  });

  it('the notice at the limit comes again on the new day, and a rest is owed after a day, not after what is left of one', async () => {
    const fleet = app.get(FleetService);
    const d = await onShift(16, 15);
    const mine = () => fleet.takeHoursNotices().filter((n) => n.driverDid === d.did).map((n) => n.kind);
    expect(mine()).toEqual(['over']);
    await locate(d, HOME);
    expect(mine()).toEqual([]);
    const shift = fleet.activeForDriver(d.did)!;
    // Thirteen and a half hours into the new day.
    shift.breaks = shift.breaks!.map((b) => ({ ...b, from: new Date(Date.parse(b.from) - 13.5 * H).toISOString(), endedAt: new Date(Date.parse(b.endedAt!) - 13.5 * H).toISOString() }));
    shift.startedAt = new Date(Date.parse(shift.startedAt) - 13.5 * H).toISOString();
    expect(mine()).toEqual(['over']);
    // Another whose shift ends an hour into its new day: that hour owes no rest.
    const e = await onShift(16, 15);
    await locate(e, HOME);
    fleet.uncouple(e.did);
    expect((await session(e) as Hours & { restUntil?: string }).restUntil).toBeUndefined();
  });

  it('a shift left running with nothing aboard still ends at its last sign of work, however long the vehicle has stood', async () => {
    const d = await onShift(16, 15);
    await locate(d, HOME);
    const ended = app.get(VehicleStandstillService).endForgottenShifts().find((a) => a.driverDid === d.did)!;
    expect((Date.now() - Date.parse(ended.endedAt!)) / H).toBeCloseTo(15, 1);
    expect(ended.breaks ?? []).toEqual([]);
  });
});
