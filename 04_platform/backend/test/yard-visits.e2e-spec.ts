import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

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
    expect(found).toMatchObject({ status: 'questioned' });

    // The yard's last word.
    const after = (await http().post(`/v1/sbg/depots/${yard}/confirm`).set(operator).send({ by: 'Gate' }).expect(201)).body;
    expect(after.status).toBe('confirmed');
    expect(after.visits).toEqual([expect.objectContaining({ byName: 'Kilindini Hauliers', found: 'nothing', answeredBy: 'Gate' })]);
    expect(after.said).toHaveLength(1);
    const again = (await http().get('/v1/sbg/depots').query({ q: 'Athi River empty yard' }).set(operator).expect(200)).body.items.find((d: { entityId: string }) => d.entityId === yard);
    expect(again.status).toBe('confirmed');

    // A yard that took itself off the list has no entry left to question, and cannot "confirm" its way back.
    await http().post(`/v1/sbg/depots/${yard}/close`).set(operator).send({ by: 'Gate' }).expect(201);
    const noEntry = await http().post(`/v1/sbg/depots/${yard}/visits`).set(operator).send({ found: 'closed', entityId: haulier });
    expect(noEntry.body).toMatchObject({ code: 'INVALID_STATE', detail: 'That yard has said it no longer holds empties' });
    const noWayBack = await http().post(`/v1/sbg/depots/${yard}/confirm`).set(operator).send({ by: 'Gate' });
    expect(noWayBack.body).toMatchObject({ code: 'INVALID_STATE' });
  });
});
