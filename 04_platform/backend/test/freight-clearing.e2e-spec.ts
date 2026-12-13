import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { DispatchService } from '../src/modules/pudo/dispatch.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { FleetService } from '../src/modules/pudo/fleet.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';
import { declared } from './declared';
import { AGREED } from './agreed';
import { keepsConduct, licensed } from './licensed';

/**
 * 2026-12-12 — A CLEARING AGENT ON A ROAD LOAD ACROSS A BORDER, over the wire (the clearing-agent plan, part 7, D7: "appointed
 * by the shipper, for customs references and the border release"). Nairobi to Addis Ababa through Moyale: the sender appoints
 * an agent for each side, checked as an import's is; each reads the load and gives its own side's numbers on the manifest; the
 * import side's agent records the release, which the sender reads and the consignment note prints. Staff read and act on none.
 */
describe('a clearing agent on a road load across a border, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator = '';
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const authorise = { representation: 'direct', declare: true };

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

  async function aBusiness(name: string, activities: string[]): Promise<{ token: string; entityId: string; name: string }> {
    const n = digits();
    const phone = `+2547${n}3`.slice(0, 13);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone });
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `moyale-${n}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email });
    const person = (await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: '48261', email, emailCode: mailed.body.code }).expect(201)).body.token.access_token as string;
    const made = (await http().post('/v1/sbg/business').set(bearer(person)).send({ name: `${name} ${n}`, country: 'KE', registrationNo: `REG-MOY-${n}`, activities, yourName: 'Achieng' }).expect(201)).body;
    return { token: made.token.access_token, entityId: made.business.entityId, name: made.business.name };
  }

  it('appoints an agent per side, lets each give its own numbers, and records the release the sender reads and the note prints', async () => {
    const sender = await aBusiness('Sidamo Coffee', ['shipper']);
    const exportAgent = await aBusiness('Moyale Clearing', ['clearing_agent']);
    const importAgent = await aBusiness('Addis Customs', ['clearing_agent']);
    const other = await aBusiness('Other Goods', ['shipper']);

    const posted = await http()
      .post('/v1/sbg/dispatch/freight')
      .set(bearer(sender.token))
      .send({ description: 'Roasted coffee, 40 bags', pickupLocation: { lat: -1.29, lng: 36.82 }, pickupLabel: 'Nairobi warehouse', destLabel: 'Addis Ababa depot', destLocation: { lat: 9.03, lng: 38.74 }, weightKg: 2400, packaging: 'bagged', pickupCountry: 'KE', destCountry: 'ET' })
      .expect(201);
    const id = posted.body.freightId as string;
    const at = (p = '') => `/v1/sbg/dispatch/freight/${id}${p}`;

    // Before any appointment: an agent reads nothing of the load; the sender reads who clears it, and may appoint.
    expect((await http().get(at('/clearing')).set(bearer(exportAgent.token))).status).toBe(404);
    expect((await http().get(at('/clearing')).set(bearer(sender.token)).expect(200)).body).toMatchObject({ crosses: true, from: 'KE', to: 'ET', agents: [], mayAppoint: true, manifest: true });

    // The sender's decision alone: staff are refused by name, another business is told there is no such load.
    const staff = await http().post(at('/agent')).set(bearer(operator)).send({ side: 'export', agentEntityId: exportAgent.entityId, authorise });
    expect(staff.status).toBe(403);
    expect(staff.body.detail).toMatch(/Only the business that sent the load/);
    expect((await http().post(at('/agent')).set(bearer(other.token)).send({ side: 'export', agentEntityId: exportAgent.entityId, authorise })).status).toBe(404);
    // As on an import: the licence where the side's country asks it, the code of conduct, the signed authorisation — each refused by name.
    const unlicensed = await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'export', agentEntityId: exportAgent.entityId, authorise }).expect(400);
    expect(unlicensed.body.detail).toMatch(/has recorded no licence from Kenya Revenue Authority/);
    licensed(app, exportAgent.entityId);
    const unagreed = await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'export', agentEntityId: exportAgent.entityId, authorise }).expect(400);
    expect(unagreed.body.detail).toMatch(/has not agreed to the code of conduct/);
    keepsConduct(app, exportAgent.entityId);
    const unsigned = await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'export', agentEntityId: exportAgent.entityId }).expect(400);
    expect(unsigned.body).toMatchObject({ code: 'FIELD_REQUIRED', params: { field: 'authorise' } });
    const appointed = (await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'export', agentEntityId: exportAgent.entityId, authorise }).expect(201)).body;
    expect(appointed.agents).toEqual([expect.objectContaining({ side: 'export', entityId: exportAgent.entityId, country: 'KE' })]);
    // Appointed, its Business app shows the Clearing desk whatever the company said it does; the sender's own is unchanged.
    expect((await http().get('/v1/sbg/business/me').set(bearer(exportAgent.token)).expect(200)).body.appointedOn).toEqual(['freight']);
    expect((await http().get('/v1/sbg/business/me').set(bearer(sender.token)).expect(200)).body.appointedOn).toBeUndefined();
    expect((await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'sideways', agentEntityId: exportAgent.entityId, authorise })).status).toBe(400);

    // The export side's agent reads the load and its manifest, and gives the export side's numbers — never the import side's.
    expect((await http().get(at('/clearing')).set(bearer(exportAgent.token)).expect(200)).body).toMatchObject({ yourSides: ['export'], mayAppoint: false, mayRelease: false });
    const manifest = (await http().get(at('/border-manifest')).set(bearer(exportAgent.token)).expect(200)).body;
    expect(manifest).toMatchObject({ mayWrite: true, mayWriteKeys: ['exportEntry', 'etimsInvoice'] });
    expect(manifest.withheld).toBeFalsy();
    expect((await http().get(at('/commercial-invoice')).set(bearer(exportAgent.token)).expect(200)).body.withheld).toBeFalsy();
    const wrongSide = await http().post(at('/border-manifest/references')).set(bearer(exportAgent.token)).send({ importDeclaration: 'ET-D-1' }).expect(403);
    expect(wrongSide.body).toMatchObject({ params: { field: 'importDeclaration' } });
    expect(wrongSide.body.detail).toMatch(/give that side’s numbers only/);
    const given = (await http().post(at('/border-manifest/references')).set(bearer(exportAgent.token)).send({ exportEntry: 'ke-ex-77' }).expect(201)).body;
    expect(given.exportEntry).toMatchObject({ number: 'KE-EX-77' });
    expect(given.importDeclaration).toBeUndefined();
    // The sender gives every number still; another business none.
    expect((await http().get(at('/border-manifest')).set(bearer(sender.token)).expect(200)).body.mayWriteKeys).toEqual(['exportEntry', 'importDeclaration', 'etimsInvoice']);
    expect((await http().post(at('/border-manifest/references')).set(bearer(other.token)).send({ exportEntry: 'X' })).status).toBe(404);

    // The import side: its own agent. The release waits for the declaration, and only the import side's agent records it.
    licensed(app, importAgent.entityId);
    keepsConduct(app, importAgent.entityId);
    await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'import', agentEntityId: importAgent.entityId, authorise }).expect(201);
    const taken = await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'import', agentEntityId: exportAgent.entityId, authorise }).expect(400);
    expect(taken.body.detail).toMatch(/is already the clearing agent for the import side/);
    expect((await http().post(at('/border-release')).set(bearer(exportAgent.token)).send({ reference: 'R-1' }).expect(403)).body.detail).toMatch(/Only the clearing agent for the side/);
    expect((await http().post(at('/border-release')).set(bearer(importAgent.token)).send({ reference: 'R-1' }).expect(400)).body.detail).toMatch(/import declaration’s number on the manifest first/);
    expect((await http().post(at('/border-release')).set(bearer(operator)).send({ reference: 'R-1' })).status).toBe(403);
    await http().post(at('/border-manifest/references')).set(bearer(importAgent.token)).send({ importDeclaration: 'et-d-9' }).expect(201);
    const desk = (who: { token: string }) => http().get('/v1/sbg/business/me/clearing/desk').set(bearer(who.token)).expect(200);
    expect((await desk(importAgent)).body.rows.find((r: { id: string }) => r.id === id)).toMatchObject({ kind: 'freight', waiting: 'customs', step: 'awaiting_release', country: 'ET' });
    expect((await desk(exportAgent)).body.rows.find((r: { id: string }) => r.id === id)).toMatchObject({ kind: 'freight', step: 'on_the_way', country: 'KE' });

    const released = (await http().post(at('/border-release')).set(bearer(importAgent.token)).send({ reference: 'ec-rel-3', place: 'Moyale' }).expect(201)).body;
    expect(released).toMatchObject({ reference: 'EC-REL-3', place: 'Moyale', entityId: importAgent.entityId });
    expect((await http().post(at('/border-release')).set(bearer(importAgent.token)).send({ reference: 'EC-REL-3' }).expect(201)).body.at).toBe(released.at);
    expect((await http().post(at('/border-release')).set(bearer(importAgent.token)).send({ reference: 'EC-REL-4' }).expect(409)).body.detail).toMatch(/under release EC-REL-3/);
    const seen = (await http().get(at('/clearing')).set(bearer(sender.token)).expect(200)).body;
    expect(seen.release).toMatchObject({ reference: 'EC-REL-3', place: 'Moyale' });
    expect(seen.release.by).toBeUndefined();
    expect((await http().get(at('/clearing')).set(bearer(operator)).expect(200)).body.release.by).toBe('Achieng');
    expect((await http().get(at('/consignment-note.html')).set(bearer(sender.token)).expect(200)).text).toContain(`Released by customs at Moyale, release EC-REL-3, ${released.at.slice(0, 10)} (recorded by ${importAgent.name}, clearing agent)`);
    expect((await desk(importAgent)).body.rows.find((r: { id: string }) => r.id === id)).toMatchObject({ waiting: 'done', step: 'released' });

    // Ended: the agent reads the load no more, and is told.
    await http().post(at('/agent/end')).set(bearer(sender.token)).send({ side: 'export', reason: 'Changed forwarder' }).expect(201);
    // …and the load stays on its record, not in flight: it had given its side's export entry on the manifest, so its side counts as cleared (2026-12-13).
    expect((await http().get(`/v1/sbg/entities/${exportAgent.entityId}/clearance-record`).set(bearer(exportAgent.token)).expect(200)).body.record).toMatchObject({ appointed: 1, ended: 0, inFlight: 0, cleared: 1 });
    expect((await http().get(at('/clearing')).set(bearer(exportAgent.token))).status).toBe(404);
    expect((await desk(exportAgent)).body.rows.some((r: { id: string }) => r.id === id)).toBe(false);
    expect((await http().post(at('/agent/end')).set(bearer(sender.token)).send({ side: 'export' })).status).toBe(400);
  });

  /*
   * 2026-12-12 — OFF MOYALE, AS ON AN IMPORT (part 7's weaknesses W1, W2; part 8). Nairobi to Kampala has no shared manifest:
   * each side's agent records its own declaration, duty assessed and duty paid; the release waits for the import declaration;
   * its fee goes line by line and the sender agrees; a payment asked for with no receipt is reported on the side's own file;
   * box 13 prints each side's number; and the load counts in the agent's record, counted, never timed.
   */
  it('lets each side’s agent declare, quote and be reported on a road load with no shared manifest, and counts it in its record', async () => {
    const sender = await aBusiness('Busia Grains', ['shipper']);
    const exportAgent = await aBusiness('Malaba Clearing', ['clearing_agent']);
    const importAgent = await aBusiness('Kampala Customs', ['clearing_agent']);
    for (const a of [exportAgent, importAgent]) {
      licensed(app, a.entityId);
      keepsConduct(app, a.entityId);
    }
    const id = (await http().post('/v1/sbg/dispatch/freight').set(bearer(sender.token)).send({ description: 'Maize, 200 bags', pickupLocation: { lat: 0.46, lng: 34.11 }, pickupLabel: 'Busia store', destLabel: 'Kampala depot', destLocation: { lat: 0.31, lng: 32.58 }, weightKg: 10000, packaging: 'bagged', pickupCountry: 'KE', destCountry: 'UG' }).expect(201)).body.freightId as string;
    const at = (p = '') => `/v1/sbg/dispatch/freight/${id}${p}`;
    await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'export', agentEntityId: exportAgent.entityId, authorise }).expect(201);
    await http().post(at('/agent')).set(bearer(sender.token)).send({ side: 'import', agentEntityId: importAgent.entityId, authorise }).expect(201);

    // Each reads its own side only; the sender both.
    const mine = (await http().get(at('/clearing')).set(bearer(importAgent.token)).expect(200)).body;
    expect(mine).toMatchObject({ manifest: false });
    expect(mine.sides.map((s: { side: string }) => s.side)).toEqual(['import']);
    expect(mine.sides[0]).toMatchObject({ mayRecord: true, reportFileId: `${id}:import` });
    expect((await http().get(at('/clearing')).set(bearer(sender.token)).expect(200)).body.sides.map((s: { side: string }) => s.side)).toEqual(['export', 'import']);

    // The release waits for the declaration; the declaration is the side's own agent's step, with its entry number.
    expect((await http().post(at('/border-release')).set(bearer(importAgent.token)).send({ reference: 'UG-REL-1' }).expect(400)).body.detail).toMatch(/Record the import declaration with its entry number first/);
    expect((await http().post(at('/clearing/steps')).set(bearer(exportAgent.token)).send({ side: 'import', key: 'declared', reference: 'UG-X' }).expect(403)).body.detail).toMatch(/Only the clearing agent for the import side/);
    expect((await http().post(at('/clearing/steps')).set(bearer(sender.token)).send({ side: 'import', key: 'declared', reference: 'UG-X' })).status).toBe(403);
    expect((await http().post(at('/clearing/steps')).set(bearer(operator)).send({ side: 'import', key: 'declared', reference: 'UG-X' })).status).toBe(403);
    await http().post(at('/clearing/steps')).set(bearer(exportAgent.token)).send({ side: 'export', key: 'declared', reference: 'ke-ex-5' }).expect(201);
    await http().post(at('/clearing/steps')).set(bearer(importAgent.token)).send({ side: 'import', key: 'declared', reference: 'ug-d-11' }).expect(201);
    await http().post(at('/clearing/steps')).set(bearer(importAgent.token)).send({ side: 'import', key: 'assessed' }).expect(201);
    const side = (await http().get(at('/clearing')).set(bearer(sender.token)).expect(200)).body.sides.find((s: { side: string }) => s.side === 'import');
    expect(side.declared).toMatchObject({ from: 'step' });
    expect(side.clearance.entries.map((e: { kind: string }) => e.kind)).toEqual(expect.arrayContaining(['declared', 'assessed']));

    // The fee, line by line, from the side's agent; the sender agrees; the agent cannot agree its own.
    expect((await http().post(at('/clearing/fee/agree')).set(bearer(sender.token)).send({ side: 'import' }).expect(400)).body.detail).toMatch(/No fee is quoted for the import side/);
    const quoted = await http().post(at('/clearing/fee')).set(bearer(importAgent.token)).send({ side: 'import', lines: [{ kind: 'agent_fee', amount: 150000 }, { kind: 'duty_tax', label: 'Import duty', amount: 900000 }], currency: 'UGX' }).expect(201);
    expect(quoted.body.sides.find((s: { side: string }) => s.side === 'import').fee).toMatchObject({ amount: 1050000, currency: 'UGX', status: 'open', issuer: { entityId: importAgent.entityId }, payer: { entityId: sender.entityId } });
    expect((await http().get(at('/clearing')).set(bearer(sender.token)).expect(200)).body.sides.find((s: { side: string }) => s.side === 'import').mayAgree).toBe(true);
    expect((await http().get(at('/clearing')).set(bearer(importAgent.token)).expect(200)).body.sides.find((s: { side: string }) => s.side === 'import').mayAgree).toBe(false);
    expect((await http().post(at('/clearing/fee/agree')).set(bearer(importAgent.token)).send({ side: 'import' })).status).toBe(403);
    const agreed = (await http().post(at('/clearing/fee/agree')).set(bearer(sender.token)).send({ side: 'import' }).expect(201)).body;
    expect(agreed.sides.find((s: { side: string }) => s.side === 'import').fee.agreedAt).toBeTruthy();

    // A payment asked for with no receipt: reported on the side's own file, by the sender; another business cannot.
    const report = { fileKind: 'freight', fileId: `${id}:import`, about: 'official', askedOn: new Date().toISOString().slice(0, 10), amount: 50000, currency: 'UGX', words: 'Asked at the gate for a fee with no receipt' };
    const made = (await http().post('/v1/sbg/business/me/clearing/reports').set(bearer(sender.token)).send(report).expect(201)).body;
    expect(made).toMatchObject({ fileKind: 'freight', fileId: `${id}:import` });
    const other = await aBusiness('Other Grains', ['shipper']);
    expect((await http().post('/v1/sbg/business/me/clearing/reports').set(bearer(other.token)).send(report)).status).toBeGreaterThanOrEqual(400);

    // The driver on the road with it: its card says nothing of a release until the agent records one, then says it (W3).
    const drivers = app.get(DriverService);
    const driver = drivers.register({ displayName: 'Wekesa', fullName: 'Wekesa Driver', nationalId: `ID-MB-${digits()}`, mobile: `+2547${digits()}7`, licenceClasses: ['truck'], licenceNumber: `L-${digits()}`, licenceExpiresAt: new Date(Date.now() + 365 * 86_400_000).toISOString(), criminalRecordClear: true });
    drivers.submitKyc(driver.did, { idCopyRef: 'i', licenceCopyRef: 'l' });
    drivers.decideKyc(driver.did, true);
    app.get(FleetService).couple(driver.did, app.get(VehicleService).register({ plate: `KDM ${digits().slice(0, 3)}M`, vehicleClass: 'truck', truckSubtype: 'box', capacityKg: 12_000, ownerName: 'X', baseFee: 0.5, pricePerKm: 0.1 } as never).vehicleId);
    declared(app, 'driver', driver.did);
    const driverToken = (await http().post('/v1/auth/token').send({ role: 'driver', did: driver.did, type: 'client_credentials' }).expect(201)).body.access_token as string;
    const store = (app.get(DispatchService) as unknown as { freights: { get(id: string): Record<string, unknown>; set(id: string, f: Record<string, unknown>): void } }).freights;
    store.set(id, { ...store.get(id), status: 'in_transit', claimedBy: driver.did, pickedUpAt: new Date().toISOString() });
    const card = async () => (await http().get(`/v1/sbg/fleet/drivers/${encodeURIComponent(driver.did)}/claims`).set(bearer(driverToken)).expect(200)).body.claims.find((c: { ref: string }) => c.ref === id);
    expect((await card()).borderRelease).toBeUndefined();

    // Released, box 13 prints each side's number and who recorded it, and the release.
    await http().post(at('/border-release')).set(bearer(importAgent.token)).send({ reference: 'ug-rel-1', place: 'Malaba' }).expect(201);
    expect((await card()).borderRelease).toMatchObject({ reference: 'UG-REL-1', place: 'Malaba', agent: importAgent.name });
    const note = (await http().get(at('/consignment-note.html')).set(bearer(sender.token)).expect(200)).text;
    expect(note).toContain(`Export entry KE-EX-5`);
    expect(note).toContain(`Import declaration UG-D-11`);
    expect(note).toContain(`(recorded by ${importAgent.name}, clearing agent)`);
    expect(note).toContain('release UG-REL-1');

    // Its record counts the road load as cleared, apart from imports, and times nothing of it.
    const record = (await http().get(`/v1/sbg/entities/${importAgent.entityId}/clearance-record`).set(bearer(importAgent.token)).expect(200)).body.record;
    expect(record).toMatchObject({ appointed: 1, listable: 0, cleared: 1 });
    expect(record.kinds).toEqual([expect.objectContaining({ key: 'road', appointed: 1, cleared: 1 })]);
    expect(record.declareHours ?? null).toBeNull();
  });

  it('names nobody on a load that crosses no customs border, and nobody on a load delivered', async () => {
    const sender = await aBusiness('Rift Flowers', ['shipper']);
    const agent = await aBusiness('Rift Clearing', ['clearing_agent']);
    licensed(app, agent.entityId);
    keepsConduct(app, agent.entityId);
    const home = (await http().post('/v1/sbg/dispatch/freight').set(bearer(sender.token)).send({ description: 'Roses', pickupLocation: { lat: -0.72, lng: 36.43 }, pickupLabel: 'Naivasha', destLabel: 'Nairobi', destLocation: { lat: -1.29, lng: 36.82 }, weightKg: 300, pickupCountry: 'KE', destCountry: 'KE' }).expect(201)).body.freightId as string;
    expect((await http().get(`/v1/sbg/dispatch/freight/${home}/clearing`).set(bearer(sender.token)).expect(200)).body).toMatchObject({ crosses: false, mayAppoint: false });
    expect((await http().post(`/v1/sbg/dispatch/freight/${home}/agent`).set(bearer(sender.token)).send({ side: 'import', agentEntityId: agent.entityId, authorise }).expect(400)).body.detail).toMatch(/crosses no customs border/);

    const across = (await http().post('/v1/sbg/dispatch/freight').set(bearer(sender.token)).send({ description: 'Roses', pickupLocation: { lat: -0.72, lng: 36.43 }, pickupLabel: 'Naivasha', destLabel: 'Kampala', destLocation: { lat: 0.31, lng: 32.58 }, weightKg: 300, pickupCountry: 'KE', destCountry: 'UG' }).expect(201)).body.freightId as string;
    Object.assign(app.get(DispatchService).requireFreightPublic(across), { status: 'delivered' });
    expect((await http().post(`/v1/sbg/dispatch/freight/${across}/agent`).set(bearer(sender.token)).send({ side: 'import', agentEntityId: agent.entityId, authorise }).expect(400)).body.detail).toMatch(/no clearing agent is appointed or released on it now/);
  });
});
