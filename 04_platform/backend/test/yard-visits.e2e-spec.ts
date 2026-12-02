import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';

/**
 * A YARD'S ENTRY, QUESTIONED AND ANSWERED — through the booted application, over HTTP (2026-12-02; the owner: "Both can
 * correct it. However the status can be overriden by the Yard").
 *
 * The unit spec proves the rule. This proves the doors: a visitor's account goes on the entry under the visiting
 * company's own name, the visitor is answered with the finder's row and never the yard's list of boxes, the yard is not
 * a visitor to itself, and the yard's own statement stands over what was found.
 */
describe('a yard’s entry, questioned and answered, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let operator: Record<string, string>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    const token = (await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token;
    operator = { authorization: `Bearer ${token}` };
  });

  afterAll(async () => {
    await app?.close();
  });

  const company = async (name: string): Promise<string> => (await http().post('/v1/sbg/entities').set(operator).send({ kind: 'partner', jurisdiction: 'KE', name, by: 'Amina Otieno' }).expect(201)).body.entityId;

  it('a fleet finds yards and says what it found, under its own name — and cannot answer for the yard', async () => {
    const yard = await company('Embakasi Empties');
    await http().post('/v1/sbg/depots').set(operator).send({ entityId: yard, placeLabel: 'Embakasi empty yard', country: 'KE', by: 'Amina Otieno' }).expect(201);
    const fleet = app.get(FleetManagerService).register({
      companyName: 'Rift Valley Hauliers', contactPhone: '+254711000991', ownerFullName: 'O O', ownerNationalId: 'MGR-YARD-1', location: { lat: -1.28, lng: 36.82 },
      requirements: { businessRegistrationNo: 'BRN-YARD-1', transportOperatorLicence: 'TOL-YARD-1', taxId: 'TAX-YARD-1' },
    });
    const office = { authorization: `Bearer ${(await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: fleet.did, tenant: fleet.did, type: 'client_credentials' }).expect(201)).body.access_token}` };

    // The finder answers a fleet: hauliers are the ones who drive there.
    const listed = (await http().get('/v1/sbg/depots').query({ q: 'Embakasi empty yard' }).set(office).expect(200)).body.items;
    expect(listed.map((d: { entityId: string }) => d.entityId)).toContain(yard);

    const told = (await http().post(`/v1/sbg/depots/${yard}/visits`).set(office).send({ found: 'closed' }).expect(201)).body;
    expect(told.status).toBe('questioned');
    expect(told.visits).toEqual([expect.objectContaining({ byId: fleet.did, byName: 'Rift Valley Hauliers', found: 'closed' })]);
    // A name typed in the body is not the fleet's name: the sign-in is.
    const again = (await http().post(`/v1/sbg/depots/${yard}/visits`).set(office).send({ found: 'nothing', entityId: yard }).expect(201)).body;
    expect(again.visits).toEqual([expect.objectContaining({ byId: fleet.did, byName: 'Rift Valley Hauliers', found: 'nothing' })]);

    // The yard's register and its last word are the yard's: not a fleet's.
    await http().get(`/v1/sbg/depots/${yard}/register`).set(office).expect(403);
    await http().post(`/v1/sbg/depots/${yard}/confirm`).set(office).send({}).expect(403);
  });

  it('a visitor says what they found; the yard says again; both stay on the record', async () => {
    const yard = await company('Athi River Empties');
    const haulier = await company('Kilindini Hauliers');
    await http().post('/v1/sbg/depots').set(operator).send({ entityId: yard, placeLabel: 'Athi River empty yard', country: 'KE', by: 'Amina Otieno' }).expect(201);
    await http().post(`/v1/sbg/depots/${yard}/boxes`).set(operator).send({ containerNo: 'CSQU3054383', position: 'C-12', by: 'Gate' }).expect(201);

    // Nobody signed in, an unknown finding, and the yard itself are each refused.
    await http().post(`/v1/sbg/depots/${yard}/visits`).send({ found: 'nothing', entityId: haulier }).expect(401);
    await http().post(`/v1/sbg/depots/${yard}/visits`).set(operator).send({ found: 'plenty', entityId: haulier }).expect(400);
    await http().post(`/v1/sbg/depots/${yard}/visits`).set(operator).send({ found: 'nothing', entityId: yard }).expect(403);
    // Staff hold no company: they name the one they act for, or are refused.
    await http().post(`/v1/sbg/depots/${yard}/visits`).set(operator).send({ found: 'nothing' }).expect(400);

    const told = (await http().post(`/v1/sbg/depots/${yard}/visits`).set(operator).send({ found: 'nothing', note: 'Gate man said none since Friday', entityId: haulier }).expect(201)).body;
    expect(told.status).toBe('questioned');
    expect(told.visits).toEqual([expect.objectContaining({ byId: haulier, byName: 'Kilindini Hauliers', found: 'nothing', note: 'Gate man said none since Friday' })]);
    // The visitor is handed the finder's row: counts, never the yard's own list of container numbers.
    expect(told.saidCount).toBe(1);
    expect(told.said).toBeUndefined();
    expect(JSON.stringify(told)).not.toContain('CSQU3054383');

    // The finder shows it to everybody who looks for a yard.
    const found = (await http().get('/v1/sbg/depots').query({ q: 'Athi River empty yard' }).set(operator).expect(200)).body.items.find((d: { entityId: string }) => d.entityId === yard);
    expect(found).toMatchObject({ status: 'questioned', answered90: 0 });

    // The yard's last word.
    const after = (await http().post(`/v1/sbg/depots/${yard}/confirm`).set(operator).send({ by: 'Gate' }).expect(201)).body;
    expect(after.status).toBe('confirmed');
    expect(after.visits).toEqual([expect.objectContaining({ byName: 'Kilindini Hauliers', found: 'nothing', answeredBy: 'Gate' })]);
    expect(after.said).toHaveLength(1);
    // How often the yard answered travels as a count, on its register and on the finder.
    expect(after.answered90).toBe(1);
    const again = (await http().get('/v1/sbg/depots').query({ q: 'Athi River empty yard' }).set(operator).expect(200)).body.items.find((d: { entityId: string }) => d.entityId === yard);
    expect(again).toMatchObject({ status: 'confirmed', answered90: 1 });

    // A yard that took itself off the list has no entry left to question, and cannot "confirm" its way back.
    await http().post(`/v1/sbg/depots/${yard}/close`).set(operator).send({ by: 'Gate' }).expect(201);
    const noEntry = await http().post(`/v1/sbg/depots/${yard}/visits`).set(operator).send({ found: 'closed', entityId: haulier });
    expect(noEntry.body).toMatchObject({ code: 'INVALID_STATE', detail: 'That yard has said it no longer holds empties' });
    const noWayBack = await http().post(`/v1/sbg/depots/${yard}/confirm`).set(operator).send({ by: 'Gate' });
    expect(noWayBack.body).toMatchObject({ code: 'INVALID_STATE' });
  });
});
