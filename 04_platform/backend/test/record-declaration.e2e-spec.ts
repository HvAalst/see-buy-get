import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { ruleBookOf, useCountryRuleBook } from '../src/modules/pudo/country-checklist';
import { CountryChecklistService } from '../src/modules/pudo/country-checklist.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { RecordDeclarationService } from '../src/modules/pudo/record-declaration.service';
import { declared } from './declared';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * 2026-12-16 — A DECLARATION MISSING, over the wire (E5). A shop let in where its country's law asked no criminal record; the country's
 * tick list turns it on. The shop keeps working; vetting staff read it on their queue; its owner is asked once, reads it from their own
 * sign-in and declares it there; nobody else declares for it — not its counter, not another shop, not staff.
 */
describe('a declaration missing, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  let operator: Record<string, string> = {};

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    operator = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  });

  afterAll(async () => {
    // The server's own book again, for whatever runs after.
    useCountryRuleBook(app?.get(CountryChecklistService));
    await app?.close();
  });

  async function aShop(): Promise<{ did: string; owner: Record<string, string> }> {
    const u = digits();
    const name = `Duka Rekodi ${u}`;
    const day = { open: '08:00', close: '18:00' };
    const reg = await staffOnboardsShop(() => http(), operator, { shopName: name, zone: `ZR${u}`, location: { lat: -1.2, lng: 36.8 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 }, openingHours: { mon: day, tue: day, wed: day, thu: day, fri: day, sat: day, sun: null }, fullName: `${name} owner`, nationalId: `ID-${u}`, mobile: `+2547${u}3`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1' } });
    const did = reg.body.did as string;
    const owner = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
    const photo = async (kind: string) => (await http().post('/v1/sbg/media').set(owner).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
    await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(owner).send({ idCopyRef: await photo('kyc_id'), tradingLicenceRef: await photo('kyc_licence'), shopPhotoRefs: [await photo('shop')] }).expect(201);
    await http().post(`/v1/sbg/agents/${did}/kyc-decision`).set(operator).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    declared(app, 'shop', did);
    return { did, owner };
  }

  it('let in where nothing was asked; asked now: listed for vetting, asked once, declared by its owner alone — and never stopped', async () => {
    useCountryRuleBook(ruleBookOf({}));
    const { did, owner } = await aShop();
    const other = await aShop();
    const door = `/v1/sbg/agents/${did}/record-declaration`;
    expect((await http().get(door).set(owner).expect(200)).body).toEqual({ missing: false });
    // Nothing asked: nothing to declare, and nothing kept.
    expect((await http().post(door).set(owner).send({ declare: true }).expect(400)).body).toMatchObject({ code: 'INVALID_STATE', detail: expect.stringMatching(/asks no criminal record/) });

    const before = (await http().get(`/v1/sbg/agents/${did}`).set(owner).expect(200)).body.status as string;
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'] } } as never }));
    expect((await http().get(door).set(owner).expect(200)).body).toEqual({ missing: true });
    const rows = (await http().get('/v1/sbg/record-declarations/missing').query({ q: did }).set(operator).expect(200)).body;
    expect(rows.items).toEqual([expect.objectContaining({ kind: 'shop', id: did, country: 'KE' })]);
    app.get(RecordDeclarationService).ask();
    const asked = (await http().get('/v1/sbg/record-declarations/missing').query({ q: did }).set(operator).expect(200)).body.items[0];
    expect(asked.askedAt).toEqual(expect.any(String));
    // Still taking parcels in: the shop is not stopped by it.
    expect((await http().get(`/v1/sbg/agents/${did}`).set(owner).expect(200)).body.status).toBe(before);

    // Another shop, and staff: never for it. Only a tick, never anything else.
    await http().get(door).set(other.owner).expect(403);
    await http().post(door).set(other.owner).send({ declare: true }).expect(403);
    await http().post(door).set(operator).send({ declare: true }).expect(403);
    await http().post(door).set(owner).send({ declare: false }).expect(400);

    expect((await http().post(door).set(owner).send({ declare: true }).expect(201)).body).toEqual({ missing: false });
    expect((await http().get('/v1/sbg/record-declarations/missing').query({ q: did }).set(operator).expect(200)).body.items).toEqual([]);
    useCountryRuleBook(ruleBookOf({}));
  });

  /** A fleet, approved, and its office signed in. */
  async function aFleet(): Promise<{ did: string; office: Record<string, string> }> {
    const managers = app.get(FleetManagerService);
    const n = digits();
    const m = managers.register({
      companyName: `Rekodi Haulage ${n}`, contactPhone: `+2548${n}6`, contactEmail: `rekodi-${n}@example.com`, ownerFullName: 'O O', ownerNationalId: `MGR-REC-${n}`, location: { lat: -1.2, lng: 36.8 },
      requirements: { businessRegistrationNo: `BRN-REC-${n}`, transportOperatorLicence: `TOL-REC-${n}`, taxId: `TAX-REC-${n}` },
    });
    managers.submitKyc(m.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(m.did, true);
    managers.recordBond(m.did);
    return { did: m.did, office: bearer((await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: m.did, tenant: m.did, type: 'client_credentials' }).expect(201)).body.access_token) };
  }

  /** A rider on a bicycle (let in at once): in a fleet, or a courier on their own in Kenya. */
  async function aRider(fleetDid?: string): Promise<{ did: string; token: Record<string, string> }> {
    const n = digits();
    const r = await http().post('/v1/sbg/drivers/onboard').set(operator).send({ displayName: `Rekodi ${n}`, fullName: `Rekodi Rider ${n}`, nationalId: `ID-REC-${n}`, mobile: `+2547${n}8`, licenceClasses: ['bike'], ...(fleetDid ? { managerDid: fleetDid } : { jurisdiction: 'KE' }) });
    expect({ status: r.status, refused: r.status === 201 ? undefined : r.body }).toEqual({ status: 201, refused: undefined });
    return { did: r.body.did as string, token: bearer((await http().post('/v1/auth/token').send({ role: 'driver', did: r.body.did, type: 'client_credentials' }).expect(201)).body.access_token) };
  }

  it('2026-12-16 (E12) — a fleet’s driver is ticked by its own office in the Fleet app; staff tick only a courier’s; neither the other’s', async () => {
    useCountryRuleBook(ruleBookOf({}));
    const fleet = await aFleet();
    const other = await aFleet();
    const rider = await aRider(fleet.did);
    const courier = await aRider();
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['driver'] } } as never }));

    // The office reads it on its drivers; staff's list keeps the courier only.
    const pool = async () => ((await http().get('/v1/sbg/fleet/drivers').set(fleet.office).expect(200)).body as Array<{ did: string; recordMissing?: boolean }>).find((d) => d.did === rider.did);
    expect((await pool())?.recordMissing).toBe(true);
    expect((await http().get('/v1/sbg/record-declarations/missing').query({ q: rider.did }).set(operator).expect(200)).body.items).toEqual([]);
    expect((await http().get('/v1/sbg/record-declarations/missing').query({ q: courier.did }).set(operator).expect(200)).body.items).toEqual([expect.objectContaining({ kind: 'driver', id: courier.did })]);

    // Each refused the other's, before anything is written; a driver never ticks their own; another office never.
    const tick = (did: string, who: Record<string, string>) => http().post(`/v1/sbg/fleet/drivers/${did}/record-checked`).set(who).send({});
    expect((await tick(rider.did, operator).expect(403)).body.detail).toMatch(/fleet office checks their record/);
    await tick(courier.did, fleet.office).expect(403);
    await tick(rider.did, other.office).expect(403);
    await tick(rider.did, rider.token).expect(403);
    expect((await pool())?.recordMissing).toBe(true);

    await tick(rider.did, fleet.office).expect(201);
    expect((await pool())?.recordMissing).toBeUndefined();
    await tick(courier.did, operator).expect(201);
    expect((await http().get('/v1/sbg/record-declarations/missing').query({ q: courier.did }).set(operator).expect(200)).body.items).toEqual([]);
    // The courier reads that it was checked, never by which member of staff.
    const own = (await http().get(`/v1/sbg/fleet/drivers/${courier.did}`).set(courier.token).expect(200)).body;
    expect(own.recordCheckedBy).toEqual({ at: expect.any(String), byRole: 'staff' });
    useCountryRuleBook(ruleBookOf({}));
  });

  it('2026-12-17 (round 4) — a fleet office silent past its country’s limit is a line on vetting staff’s list, naming it; staff still never tick its driver', async () => {
    useCountryRuleBook(ruleBookOf({}));
    const fleet = await aFleet();
    const rider = await aRider(fleet.did);
    const drivers = app.get(DriverService);
    const country = drivers.homeCountryOf(rider.did)!;
    // The country asks it, and set its own limit: staff told 20 days after the office was asked.
    const limits = { recordRemindDays: 10, recordOverdueDays: 20, boxAtShopDays: 7, boxWithDriverDays: 2 };
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'] }, waiting_limits: limits } as never }));
    const list = async () => (await http().get('/v1/sbg/record-declarations/missing').query({ q: fleet.did }).set(operator).expect(200)).body.items;
    // Asked 19 days ago: still the office's to answer.
    drivers.noteRecordAsked(rider.did, Date.now() - 19 * 86_400_000);
    expect(await list()).toEqual([]);
    // Asked 21 days ago: past the country's 20 — the office is a line, with how many drivers and its number.
    drivers.noteRecordAsked(rider.did, Date.now() - 21 * 86_400_000);
    expect(await list()).toEqual([expect.objectContaining({ kind: 'fleet', id: fleet.did, name: expect.stringContaining('Rekodi Haulage'), country, drivers: 1, phone: expect.stringMatching(/^\+2548/) })]);
    expect(app.get(RecordDeclarationService).overdue().filter((r) => r.id === fleet.did)).toHaveLength(1);
    // Staff chase the office; the tick stays the office's.
    await http().post(`/v1/sbg/fleet/drivers/${rider.did}/record-checked`).set(operator).send({}).expect(403);
    await http().post(`/v1/sbg/fleet/drivers/${rider.did}/record-checked`).set(fleet.office).send({}).expect(201);
    expect(await list()).toEqual([]);
    useCountryRuleBook(ruleBookOf({}));
  });

  it('2026-12-17 (round 5) — escalated, the office is told once on its bell, opening the driver; lower figures say what they would raise at once', async () => {
    useCountryRuleBook(ruleBookOf({}));
    const fleet = await aFleet();
    const rider = await aRider(fleet.did);
    const drivers = app.get(DriverService);
    const declarations = app.get(RecordDeclarationService);
    const country = drivers.homeCountryOf(rider.did)!;
    const limits = { recordRemindDays: 10, recordOverdueDays: 25, boxAtShopDays: 7, boxWithDriverDays: 2 };
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'] }, waiting_limits: limits } as never }));
    drivers.noteRecordAsked(rider.did, Date.now() - 21 * 86_400_000);
    drivers.noteRecordReminded(rider.did, Date.now() - 11 * 86_400_000);

    // V3 — read only: staff told after 20 days instead of 25 would raise this driver at once; the figures in force are unchanged.
    const impact = async (query: Record<string, string>) => (await http().get(`/v1/sbg/country-checklists/${country}/waiting-limits/impact`).query(query).set(operator).expect(200)).body;
    const lower = await impact({ recordOverdueDays: '20' });
    expect(lower).toMatchObject({ country, current: limits, next: { ...limits, recordOverdueDays: 20 } });
    expect(lower.raised.recordOverdueDays).toBeGreaterThanOrEqual(1);
    // Round 6 (Z1) — and whom it reaches: this fleet's office among them, never more offices than cases.
    expect(lower.told.recordOverdueDays.offices).toBeGreaterThanOrEqual(1);
    expect(lower.told.recordOverdueDays.offices).toBeLessThanOrEqual(lower.raised.recordOverdueDays);
    expect(Object.keys(lower.told).sort()).toEqual(Object.keys(limits).sort());
    expect((await impact({ recordOverdueDays: '30' })).raised.recordOverdueDays).toBe(0);
    expect((await impact({ recordOverdueDays: '30' })).told.recordOverdueDays).toEqual({ shops: 0, hubs: 0, offices: 0, drivers: 0 });
    // Out of bounds, or not a whole number: refused, as a tick refuses it.
    await http().get(`/v1/sbg/country-checklists/${country}/waiting-limits/impact`).query({ recordOverdueDays: '3' }).set(operator).expect(400);
    await http().get(`/v1/sbg/country-checklists/${country}/waiting-limits/impact`).query({ boxAtShopDays: 'x' }).set(operator).expect(400);
    // An office never reads it.
    await http().get(`/v1/sbg/country-checklists/${country}/waiting-limits/impact`).set(fleet.office).expect(403);
    expect(declarations.overdue().filter((r) => r.id === fleet.did)).toEqual([]);

    // V1 — past the limit: told to staff, and the office told once, on its bell, opening that driver's record check.
    drivers.noteRecordAsked(rider.did, Date.now() - 26 * 86_400_000);
    const bell = async () =>
      ((await http().get('/v1/sbg/notifications/inbox').set(fleet.office).expect(200)).body.items as Array<{ title: string; link?: string }>).filter((n) => n.link?.includes('record='));
    declarations.ask();
    declarations.ask();
    expect(await bell()).toEqual([expect.objectContaining({ title: expect.stringContaining('Rekodi'), link: `/?go=drivers&record=${encodeURIComponent(rider.did)}` })]);
    // The office reads from when staff know, on its driver.
    const pool = ((await http().get('/v1/sbg/fleet/drivers').set(fleet.office).expect(200)).body as Array<{ did: string; recordEscalatedAt?: string }>).find((d) => d.did === rider.did);
    expect(pool?.recordEscalatedAt).toEqual(expect.any(String));
    // Ticked: the escalation is gone with the ask.
    await http().post(`/v1/sbg/fleet/drivers/${rider.did}/record-checked`).set(fleet.office).send({}).expect(201);
    expect(drivers.get(rider.did).recordEscalatedAt).toBeUndefined();
    useCountryRuleBook(ruleBookOf({}));
  });

  it('2026-12-18 (L95) — switched per country: the office’s tick not counted, staff tick it; outstanding keeps a driver off the road and a shop from new work; due again after the months set', async () => {
    useCountryRuleBook(ruleBookOf({}));
    const fleet = await aFleet();
    const rider = await aRider(fleet.did);
    const drivers = app.get(DriverService);
    const country = drivers.homeCountryOf(rider.did)!;
    const pool = async () => ((await http().get('/v1/sbg/fleet/drivers').set(fleet.office).expect(200)).body as Array<{ did: string; recordMissing?: boolean; recordHolds?: string }>).find((d) => d.did === rider.did);
    const tick = (who: Record<string, string>) => http().post(`/v1/sbg/fleet/drivers/${rider.did}/record-checked`).set(who).send({});

    // The office's tick not counted: staff's list has the fleet's driver, the office is refused and its list asks nothing of it.
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'], fleetTickCounts: false } } as never }));
    expect((await http().get('/v1/sbg/record-declarations/missing').query({ q: rider.did }).set(operator).expect(200)).body.items).toEqual([expect.objectContaining({ kind: 'driver', id: rider.did })]);
    expect((await pool())?.recordMissing).toBeUndefined();
    expect((await tick(fleet.office).expect(403)).body.detail).toMatch(/SeeBuyGet staff check a driver’s criminal record/);
    // Working meanwhile on (the default): still on the road.
    expect(drivers.canOperate(rider.did)).toBe(true);

    // Working meanwhile off: off the road, said to the office by who clears it; staff's tick lets them drive again.
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'], fleetTickCounts: false, keepWorkingWhileOutstanding: false } } as never }));
    expect(drivers.canOperate(rider.did)).toBe(false);
    expect(drivers.offRoadReasons(rider.did).join(' ')).toMatch(/SeeBuyGet staff check it/);
    expect((await pool())?.recordHolds).toBe('staff');
    await tick(operator).expect(201);
    expect(drivers.canOperate(rider.did)).toBe(true);

    // A mark an office made counts only where the country counts the office's tick.
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'], keepWorkingWhileOutstanding: false } } as never }));
    const office = await aRider(fleet.did);
    await http().post(`/v1/sbg/fleet/drivers/${office.did}/record-checked`).set(fleet.office).send({}).expect(201);
    expect(drivers.canOperate(office.did)).toBe(true);
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'], keepWorkingWhileOutstanding: false, fleetTickCounts: false } } as never }));
    expect(drivers.canOperate(office.did)).toBe(false);

    // Due again: the staff tick older than the months set is outstanding again, the driver off the road until it is ticked again.
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'], keepWorkingWhileOutstanding: false, fleetTickCounts: false, checkAgainMonths: 12 } } as never }));
    expect(drivers.canOperate(rider.did)).toBe(true);
    expect(drivers.canOperate(rider.did, Date.now() + 366 * 86_400_000)).toBe(false);
    expect(drivers.recordMissing(drivers.get(rider.did), Date.now() + 366 * 86_400_000)).toBe(true);

    // A shop held for its declaration: refused new work at its counter, told how to clear it; its owner reads that it holds.
    useCountryRuleBook(ruleBookOf({}));
    const { did, owner } = await aShop();
    useCountryRuleBook(ruleBookOf({ KE: { criminal_record: { asked: ['shop'], keepWorkingWhileOutstanding: false } } as never }));
    expect((await http().get(`/v1/sbg/agents/${did}/record-declaration`).set(owner).expect(200)).body).toEqual({ missing: true, holds: true });
    expect((await http().post(`/v1/sbg/agents/${did}/record-declaration`).set(owner).send({ declare: true }).expect(201)).body).toEqual({ missing: false });
    useCountryRuleBook(ruleBookOf({}));
  });

  it('2026-12-18 (L95) — switched off with parties already asked: each told at once that new work waits; an office asked again is told it is again', async () => {
    useCountryRuleBook(ruleBookOf({}));
    const fleet = await aFleet();
    const rider = await aRider(fleet.did);
    const drivers = app.get(DriverService);
    const declarations = app.get(RecordDeclarationService);
    const country = drivers.homeCountryOf(rider.did)!;
    const inbox = async (who: Record<string, string>) => ((await http().get('/v1/sbg/notifications/inbox').set(who).expect(200)).body.items as Array<{ kind?: string; title: string; link?: string }>).filter((n) => n.kind === 'record_declaration');
    const settle = () => new Promise((r) => setTimeout(r, 50));
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'] } } } as never));
    drivers.noteRecordAsked(rider.did, Date.now());
    // Working meanwhile on: nobody is held, nobody told.
    expect(declarations.tellHeldNow(country)).toBe(0);
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'], keepWorkingWhileOutstanding: false } } } as never));
    expect(declarations.tellHeldNow('XX')).toBe(0);
    expect(declarations.tellHeldNow(country)).toBe(2);
    await settle();
    expect((await inbox(rider.token)).map((n) => n.link)).toContain('/');
    expect((await inbox(fleet.office)).filter((n) => n.link === '/?go=drivers')).toHaveLength(1);
    // Ticked by the office, then asked again a year on: the office's notice says it is again.
    await http().post(`/v1/sbg/fleet/drivers/${rider.did}/record-checked`).set(fleet.office).send({}).expect(201);
    useCountryRuleBook(ruleBookOf({ [country]: { criminal_record: { asked: ['driver'], checkAgainMonths: 12 } } } as never));
    const before = (await inbox(fleet.office)).length;
    declarations.ask(Date.now() + 366 * 86_400_000);
    await settle();
    const after = await inbox(fleet.office);
    expect(after.length).toBe(before + 1);
    expect(after.map((n) => n.title).join(' | ')).toMatch(/again|tena|opnieuw|отново|እንደገና/);
    useCountryRuleBook(ruleBookOf({}));
  });
});
