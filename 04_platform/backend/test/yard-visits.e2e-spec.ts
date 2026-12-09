import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { EntityService } from '../src/foundation/entity/entity.service';
import { AuthService } from '../src/foundation/auth/auth.service';
import { AppModule } from '../src/app.module';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { EmptyDepotService } from '../src/modules/pudo/empty-depot.service';
import { DepotArrivalService } from '../src/modules/pudo/depot-arrival.service';

/**
 * A YARD'S ENTRY, QUESTIONED AND ANSWERED — through the booted application, over HTTP (2026-12-02; the owner: "Both can
 * correct it. However the status can be overriden by the Yard").
 *
 * The unit spec proves the rule. This proves the doors: a visitor's account goes on the entry under the visiting
 * company's own name, the visitor is answered with the finder's row and never the yard's list of boxes, the yard is not
 * a visitor to itself, and the yard's own statement stands over what was found.
 *
 * 2026-12-09 — STAFF ACT FOR NO COMPANY (the owner: "refuse staff acting for a company"): every write here is the yard's own or the
 * haulier's own, from its sign-in; staff read and are refused by name. What staff wrote before is written through the services.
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
  /** A company signed in as itself, by one of its own people. */
  const as = (id: string, name: string) => ({ authorization: `Bearer ${app.get(AuthService).mintActorToken({ role: 'entity_admin', did: app.get(EntityService).get(id).did, tenant: id, actorName: name }).access_token}` });
  /** The yard says it holds empties, signed in as itself. */
  const opens = async (yard: string, placeLabel: string) => http().post('/v1/sbg/depots').set(as(yard, 'Amina Otieno')).send({ placeLabel, country: 'KE' }).expect(201);

  it('a fleet finds yards and says what it found, under its own name — and cannot answer for the yard', async () => {
    const yard = await company('Embakasi Empties');
    // Staff do not put a yard on the list for it: refused by who does it, and nothing is written.
    expect((await http().post('/v1/sbg/depots').set(operator).send({ entityId: yard, placeLabel: 'Embakasi empty yard', country: 'KE', by: 'Amina Otieno' }).expect(403)).body.detail).toMatch(/A yard keeps its own register/);
    await opens(yard, 'Embakasi empty yard');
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
    const [own, hauls] = [as(yard, 'Gate'), as(haulier, 'Wanjiru')];
    await opens(yard, 'Athi River empty yard');
    await http().post(`/v1/sbg/depots/${yard}/boxes`).set(own).send({ containerNo: 'CSQU3054383', position: 'C-12' }).expect(201);

    // Nobody signed in, an unknown finding, and the yard itself are each refused.
    await http().post(`/v1/sbg/depots/${yard}/visits`).send({ found: 'nothing', entityId: haulier }).expect(401);
    await http().post(`/v1/sbg/depots/${yard}/visits`).set(hauls).send({ found: 'plenty' }).expect(400);
    await http().post(`/v1/sbg/depots/${yard}/visits`).set(own).send({ found: 'nothing' }).expect(403);
    // Staff hold no company and say no visit for one, named or not (2026-12-09): refused by who does it.
    await http().post(`/v1/sbg/depots/${yard}/visits`).set(operator).send({ found: 'nothing' }).expect(403);
    expect((await http().post(`/v1/sbg/depots/${yard}/visits`).set(operator).send({ found: 'nothing', entityId: haulier }).expect(403)).body.detail).toMatch(/A yard keeps its own register/);

    const told = (await http().post(`/v1/sbg/depots/${yard}/visits`).set(hauls).send({ found: 'nothing', note: 'Gate man said none since Friday' }).expect(201)).body;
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
    await http().post(`/v1/sbg/depots/${yard}/confirm`).set(operator).send({ by: 'Gate' }).expect(403);
    const after = (await http().post(`/v1/sbg/depots/${yard}/confirm`).set(own).send({}).expect(201)).body;
    expect(after.status).toBe('confirmed');
    expect(after.visits).toEqual([expect.objectContaining({ byName: 'Kilindini Hauliers', found: 'nothing', answeredBy: 'Gate' })]);
    expect(after.said).toHaveLength(1);
    // How often the yard answered travels as a count, on its register and on the finder.
    expect(after.answered90).toBe(1);
    const again = (await http().get('/v1/sbg/depots').query({ q: 'Athi River empty yard' }).set(operator).expect(200)).body.items.find((d: { entityId: string }) => d.entityId === yard);
    expect(again).toMatchObject({ status: 'confirmed', answered90: 1 });

    // A yard that took itself off the list has no entry left to question, and cannot "confirm" its way back.
    await http().post(`/v1/sbg/depots/${yard}/close`).set(own).send({}).expect(201);
    const noEntry = await http().post(`/v1/sbg/depots/${yard}/visits`).set(hauls).send({ found: 'closed' });
    expect(noEntry.body).toMatchObject({ code: 'INVALID_STATE', detail: 'That yard has said it no longer holds empties' });
    const noWayBack = await http().post(`/v1/sbg/depots/${yard}/confirm`).set(own).send({});
    expect(noWayBack.body).toMatchObject({ code: 'INVALID_STATE' });
  });

  it('a yard gates a box in and out; its book is its own; the finder carries counts by type and never a number', async () => {
    const yard = await company('Ruiru Empties');
    const other = await company('Thika Road Hauliers');
    await opens(yard, 'Ruiru empty yard');
    // The yard's own person at its gate: a photograph belongs to whoever sent it, and the book is the yard's.
    const own = as(yard, 'Gate');
    const gate = (dir: string, body: Record<string, unknown>) => http().post(`/v1/sbg/depots/${yard}/gate/${dir}`).set(own).send(body);
    // Staff gate nothing for it (2026-12-09): refused by who does it.
    expect((await http().post(`/v1/sbg/depots/${yard}/gate/in`).set(operator).send({ containerNo: 'CSQU3054383', condition: 'sound', by: 'Gate' }).expect(403)).body.detail).toMatch(/A yard keeps its own register/);

    // Refused whole: no state, an unknown type, a bad number, a photograph we do not hold.
    expect((await gate('in', { containerNo: 'CSQU3054383' }).expect(400)).body).toBeDefined();
    expect((await gate('in', { containerNo: 'CSQU3054383', condition: 'fine' })).body.detail).toMatch(/what state/);
    expect((await gate('in', { containerNo: 'CSQU3054383', condition: 'sound', typeCode: '45GI' })).body.detail).toMatch(/container type 45GI/);
    expect((await gate('in', { containerNo: 'CSQU3054384', condition: 'sound' })).body.detail).toMatch(/check digit/);
    expect((await gate('in', { containerNo: 'CSQU3054383', condition: 'sound', photoIds: ['med_nobody_sent'] })).status).toBeGreaterThanOrEqual(400);
    expect((await http().get(`/v1/sbg/depots/${yard}/register`).set(operator).expect(200)).body).toMatchObject({ said: [], gate: [], stock: [] });

    const inn = (await gate('in', { containerNo: 'CSQU3054383', typeCode: '45G1', line: 'Maersk', condition: 'sound', position: 'C-12', truckPlate: 'kca 123x', party: 'Thika Road Hauliers' }).expect(201)).body;
    expect(inn.said).toEqual([expect.objectContaining({ containerNo: 'CSQU3054383', typeCode: '45G1', line: 'Maersk', condition: 'sound', position: 'C-12', by: 'Gate' })]);
    expect(inn.stock).toEqual([expect.objectContaining({ typeCode: '45G1', line: 'Maersk', sound: 1, damaged: 0, repair: 0, unstated: 0 })]);
    expect(inn.gate).toEqual([expect.objectContaining({ dir: 'in', truckPlate: 'KCA 123X', party: 'Thika Road Hauliers' })]);
    expect((await gate('in', { containerNo: 'CSQU3054383', condition: 'sound' })).body.detail).toMatch(/already listed as standing/);

    // The finder: who has a 45G1 — counts, and never the container number.
    const found = (await http().get('/v1/sbg/depots').query({ type: '45G1', line: 'maersk' }).set(operator).expect(200)).body.items;
    const mine = found.find((d: { entityId: string }) => d.entityId === yard);
    expect(mine.stock).toEqual(inn.stock);
    expect(JSON.stringify(found)).not.toContain('CSQU3054383');
    const none = (await http().get('/v1/sbg/depots').query({ type: '22G1' }).set(operator).expect(200)).body.items;
    expect(none.find((d: { entityId: string }) => d.entityId === yard)).toBeUndefined();

    // The gate book is the yard's own: no caller without a sign-in, and no photograph it does not cite.
    await http().get(`/v1/sbg/depots/${yard}/gate`).expect(401);
    await http().get(`/v1/sbg/depots/${yard}/gate/photos/med_nobody_sent`).set(operator).expect(404);
    await http().get(`/v1/sbg/depots/${other}/gate`).set(operator).expect(404);

    // Another company, signed in as itself, reads neither this yard's gate book nor gates anything through it.
    const theirs = as(other, 'Wanjiru');
    await http().get(`/v1/sbg/depots/${yard}/gate`).set(theirs).expect(403);
    await http().post(`/v1/sbg/depots/${yard}/gate/out`).set(theirs).send({ containerNo: 'CSQU3054383', condition: 'sound' }).expect(403);

    // A real photograph, cited by THIS yard's book, is read through this yard's book and through no other yard's.
    const png = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('a box at the gate')]).toString('base64')}`;
    // Taken by the yard's own person, signed in as the yard: a photograph belongs to whoever sent it.
    const mediaId = (await http().post('/v1/sbg/media').set(own).send({ kind: 'interchange', dataUrl: png }).expect(201)).body.mediaId as string;
    const second = await company('Juja Empties');
    await opens(second, 'Juja empty yard');
    const shot = (await http().post(`/v1/sbg/depots/${yard}/gate/in`).set(own).send({ containerNo: 'TGHU7654320', condition: 'sound', photoIds: [mediaId] }).expect(201)).body;
    expect(shot.gate[0].photoRefs).toEqual([mediaId]);
    await http().get(`/v1/sbg/depots/${yard}/gate/photos/${mediaId}`).set(own).expect(200);
    await http().get(`/v1/sbg/depots/${yard}/gate/photos/${mediaId}`).set(theirs).expect(403);
    await http().get(`/v1/sbg/depots/${second}/gate/photos/${mediaId}`).set(operator).expect(404);
    await gate('out', { containerNo: 'TGHU7654320', condition: 'sound' }).expect(201);

    // What the yard offers: its own to say, refused for a word on no list, and searched on the finder.
    await http().post(`/v1/sbg/depots/${yard}/profile`).set(theirs).send({ services: ['repair'] }).expect(403);
    expect((await http().post(`/v1/sbg/depots/${yard}/profile`).set(own).send({ services: ['welding'] }).expect(400)).body.detail).toMatch(/do not know welding/);
    const offered = (await http().post(`/v1/sbg/depots/${yard}/profile`).set(own).send({ lines: ['Maersk', 'maersk'], services: ['repair'], lifting: ['forklift'], trade: ['sells'] }).expect(201)).body;
    expect(offered.profile).toMatchObject({ lines: ['Maersk'], services: ['repair'], lifting: ['forklift'], trade: ['sells'], saidBy: 'Gate' });
    const repairers = (await http().get('/v1/sbg/depots').query({ service: 'repair' }).set(theirs).expect(200)).body.items;
    expect(repairers.find((d: { entityId: string }) => d.entityId === yard).profile).toMatchObject({ services: ['repair'] });
    expect(repairers.find((d: { entityId: string }) => d.entityId === second)).toBeUndefined();

    // Out: only a box standing there, with its state at the gate.
    expect((await gate('out', { containerNo: 'TGHU7654320', condition: 'sound' }).expect(404)).body.detail).toMatch(/not listed as standing/);
    const out = (await gate('out', { containerNo: 'CSQU3054383', condition: 'damaged', party: 'Thika Road Hauliers', note: 'Dent, left door' }).expect(201)).body;
    expect(out.said).toEqual([]);
    expect(out.stock).toEqual([]);
    const book = (await http().get(`/v1/sbg/depots/${yard}/gate`).set(operator).expect(200)).body;
    expect(book.moves.map((m: { dir: string; typeCode?: string; condition: string }) => [m.dir, m.typeCode, m.condition])).toEqual([
      ['out', '45G1', 'damaged'],
      ['out', undefined, 'sound'],
      ['in', undefined, 'sound'],
      ['in', '45G1', 'sound'],
    ]);
    expect(book.months).toEqual([book.month]);
  });

  it('a haulier announces a visit, the yard answers and ticks it off; each side reads only its own list', async () => {
    const yard = await company('Limuru Empties');
    const haulier = await company('Naivasha Hauliers');
    const stranger = await company('Kisumu Hauliers');
    await opens(yard, 'Limuru empty yard');
    const [gate, office, other] = [as(yard, 'Gate'), as(haulier, 'Wanjiru'), as(stranger, 'Otieno')];
    const at = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const visit = { purpose: 'collect', typeCode: '45G1', releaseRef: 'REL-7781', truckPlate: 'kca 123x', driverName: 'Juma', at };

    // Refused whole: no sign-in, the yard to itself, an unknown purpose, a time that has passed.
    await http().post(`/v1/sbg/depots/${yard}/arrivals`).send(visit).expect(401);
    await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(gate).send(visit).expect(403);
    expect((await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(office).send({ ...visit, purpose: 'look' }).expect(400)).body.detail).toMatch(/why the truck is coming/);
    expect((await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(office).send({ ...visit, at: '2020-01-01T00:00:00.000Z' }).expect(400)).body.detail).toMatch(/already passed/);
    expect((await http().get(`/v1/sbg/depots/${yard}/arrivals`).set(gate).expect(200)).body.items).toEqual([]);

    const asked = (await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(office).send(visit).expect(201)).body;
    expect(asked).toMatchObject({ yardId: yard, byId: haulier, byName: 'Naivasha Hauliers', purpose: 'collect', typeCode: '45G1', releaseRef: 'REL-7781', truckPlate: 'KCA 123X', state: 'asked' });

    // The yard reads who is coming; the haulier reads what it announced; nobody else reads either, or answers, or cancels.
    expect((await http().get(`/v1/sbg/depots/${yard}/arrivals`).set(gate).expect(200)).body.items.map((a: { id: string }) => a.id)).toEqual([asked.id]);
    expect((await http().get('/v1/sbg/depot-arrivals/mine').set(office).expect(200)).body.items.map((a: { id: string }) => a.id)).toEqual([asked.id]);
    expect((await http().get('/v1/sbg/depot-arrivals/mine').set(other).expect(200)).body.items).toEqual([]);
    await http().get(`/v1/sbg/depots/${yard}/arrivals`).set(office).expect(403);
    await http().post(`/v1/sbg/depots/${yard}/arrivals/${asked.id}/answer`).set(office).send({ accept: true }).expect(403);
    await http().post(`/v1/sbg/depot-arrivals/${asked.id}/cancel`).set(other).send({}).expect(404);
    await http().post(`/v1/sbg/depots/${yard}/arrivals/${asked.id}/done`).set(gate).expect(400);
    // Staff announce, answer, tick off and call off nothing for either side (2026-12-09): refused by who does it.
    for (const [path, body] of [
      [`/v1/sbg/depots/${yard}/arrivals`, { ...visit, entityId: haulier }],
      [`/v1/sbg/depots/${yard}/arrivals/${asked.id}/answer`, { accept: true, by: 'Gate' }],
      [`/v1/sbg/depots/${yard}/arrivals/${asked.id}/done`, {}],
      [`/v1/sbg/depot-arrivals/${asked.id}/cancel`, { entityId: haulier }],
    ] as Array<[string, Record<string, unknown>]>) {
      expect((await http().post(path).set(operator).send(body).expect(403)).body.detail).toMatch(/A yard keeps its own register/);
    }
    expect((await http().get(`/v1/sbg/depots/${yard}/arrivals`).set(operator).expect(200)).body.items).toEqual([expect.objectContaining({ id: asked.id, state: 'asked' })]);

    // The yard says yes, once; its gate ticks the visit off; after that it cannot be called off.
    const yes = (await http().post(`/v1/sbg/depots/${yard}/arrivals/${asked.id}/answer`).set(gate).send({ accept: true }).expect(201)).body;
    expect(yes).toMatchObject({ state: 'accepted', answeredBy: 'Gate' });
    expect((await http().post(`/v1/sbg/depots/${yard}/arrivals/${asked.id}/answer`).set(gate).send({ accept: false }).expect(400)).body.detail).toMatch(/already answered/);
    expect((await http().post(`/v1/sbg/depots/${yard}/arrivals/${asked.id}/done`).set(gate).expect(201)).body.state).toBe('done');
    expect((await http().post(`/v1/sbg/depot-arrivals/${asked.id}/cancel`).set(office).send({}).expect(400)).body.detail).toMatch(/already over/);
    // Ticking a visit off moved no box: the gate book is where boxes move.
    expect((await http().get(`/v1/sbg/depots/${yard}/register`).set(gate).expect(200)).body).toMatchObject({ said: [], gate: [] });

    // A second visit, declined with the yard's reason, then nothing left for the haulier to call off.
    const second = (await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(office).send({ ...visit, purpose: 'return', truckPlate: 'KBZ 9' }).expect(201)).body;
    const no = (await http().post(`/v1/sbg/depots/${yard}/arrivals/${second.id}/answer`).set(gate).send({ accept: false, reason: 'Gate shut that day' }).expect(201)).body;
    expect(no).toMatchObject({ state: 'declined', reason: 'Gate shut that day' });
    // A third, called off by the haulier while it is ahead.
    const third = (await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(office).send({ ...visit, truckPlate: 'KCC 3' }).expect(201)).body;
    expect((await http().post(`/v1/sbg/depot-arrivals/${third.id}/cancel`).set(office).send({}).expect(201)).body.state).toBe('cancelled');

    // A fourth, to return a box: the gate move made for it ticks it off — refused whole while the yard has not accepted it.
    const fourth = (await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(office).send({ ...visit, purpose: 'return', truckPlate: 'KDD 4' }).expect(201)).body;
    const gateIn = (body: Record<string, unknown>) => http().post(`/v1/sbg/depots/${yard}/gate/in`).set(gate).send({ containerNo: 'MSCU1234566', condition: 'sound', ...body });
    expect((await gateIn({ arrivalId: fourth.id }).expect(400)).body.detail).toMatch(/accepted can be ticked off/);
    await gateIn({ arrivalId: 'arr_nothing' }).expect(404);
    expect((await http().get(`/v1/sbg/depots/${yard}/register`).set(gate).expect(200)).body).toMatchObject({ said: [], gate: [] });
    await http().post(`/v1/sbg/depots/${yard}/arrivals/${fourth.id}/answer`).set(gate).send({ accept: true }).expect(201);
    const moved = (await gateIn({ arrivalId: fourth.id, truckPlate: 'KDD 4' }).expect(201)).body;
    expect(moved.gate[0]).toMatchObject({ dir: 'in', containerNo: 'MSCU1234566', truckPlate: 'KDD 4', arrivalId: fourth.id });
    const mineNow = (await http().get('/v1/sbg/depot-arrivals/mine').set(office).expect(200)).body.items;
    expect(mineNow.find((a: { id: string }) => a.id === fourth.id).state).toBe('done');
    // Ticked off once: the same visit cannot carry a second move.
    expect((await http().post(`/v1/sbg/depots/${yard}/gate/out`).set(gate).send({ containerNo: 'MSCU1234566', condition: 'sound', arrivalId: fourth.id }).expect(400)).body.detail).toMatch(/accepted can be ticked off/);
    expect((await http().get(`/v1/sbg/depots/${yard}/register`).set(gate).expect(200)).body.said).toHaveLength(1);
  });

  /*
   * 2026-12-08 — THE STAFF-NAMES SWEEP, YARDS: staff acting for a yard are named to staff alone. The yard reads its own people and
   * "SeeBuyGet staff" (a side, never a name); another company or a fleet reads no person's name at all — not staff's, and not the
   * yard's own people's.
   */
  it('what staff did for a yard before is named to staff alone; the yard reads its own people; nobody else reads a name', async () => {
    const yard = await company('Kitengela Empties');
    const haulier = await company('Machakos Hauliers');
    const [own, office] = [as(yard, 'Gate Keeper'), as(haulier, 'Wanjiru')];
    const fleet = app.get(FleetManagerService).register({
      companyName: 'Kajiado Hauliers', contactPhone: '+254711000992', ownerFullName: 'K K', ownerNationalId: 'MGR-YARD-2', location: { lat: -1.28, lng: 36.82 },
      requirements: { businessRegistrationNo: 'BRN-YARD-2', transportOperatorLicence: 'TOL-YARD-2', taxId: 'TAX-YARD-2' },
    });
    const fleetOffice = { authorization: `Bearer ${(await http().post('/v1/auth/token').send({ role: 'fleet_manager', did: fleet.did, tenant: fleet.did, type: 'client_credentials' }).expect(201)).body.access_token}` };
    const STAFF = 'Amina Staffmember';

    // Before 2026-12-09 staff listed the yard, said a box, gated one in and said what it offers, with the staff's hand; written
    // here as it was then, through the services — the doors refuse staff now (below).
    const depots = app.get(EmptyDepotService);
    const hand = { name: STAFF, byStaff: true };
    expect(depots.declare(yard, { placeLabel: 'Kitengela empty yard', country: 'KE' }, hand)).toMatchObject({ saidBy: STAFF, saidByStaff: true });
    depots.say(yard, 'CSQU3054383', {}, hand);
    depots.gateIn(yard, { containerNo: 'TGHU7654320', condition: 'sound' } as never, hand);
    depots.setProfile(yard, { services: ['repair'] }, hand);
    // A haulier says it found nothing; staff answered for the yard. A visit announced, and staff accepted it for the yard.
    await http().post(`/v1/sbg/depots/${yard}/visits`).set(office).send({ found: 'nothing' }).expect(201);
    depots.confirm(yard, hand);
    const staffSees = (await http().get(`/v1/sbg/depots/${yard}/register`).set(operator).expect(200)).body;
    const at = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const asked = (await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(office).send({ purpose: 'collect', truckPlate: 'KCA 1', at }).expect(201)).body;
    expect(app.get(DepotArrivalService).answer(yard, asked.id, { accept: true }, hand)).toMatchObject({ answeredBy: STAFF, answeredByStaff: true });
    // Today each of those doors refuses staff by who does it, and writes nothing.
    for (const [path, body] of [
      [`/v1/sbg/depots/${yard}/boxes`, { containerNo: 'MSCU1234566', by: STAFF }],
      [`/v1/sbg/depots/${yard}/gate/out`, { containerNo: 'TGHU7654320', condition: 'sound', by: STAFF }],
      [`/v1/sbg/depots/${yard}/profile`, { services: ['storage'], by: STAFF }],
      [`/v1/sbg/depots/${yard}/confirm`, { by: STAFF }],
      [`/v1/sbg/depots/${yard}/close`, { by: STAFF }],
    ] as Array<[string, Record<string, unknown>]>) {
      expect((await http().post(path).set(operator).send(body).expect(403)).body.detail).toMatch(/A yard keeps its own register/);
    }
    expect((await http().delete(`/v1/sbg/depots/${yard}/boxes/CSQU3054383`).set(operator).expect(403)).body.detail).toMatch(/A yard keeps its own register/);

    // Staff read it whole.
    expect(staffSees).toMatchObject({ confirmedBy: STAFF, said: [expect.objectContaining({ by: STAFF, byStaff: true }), expect.objectContaining({ by: STAFF, byStaff: true })], profile: { saidBy: STAFF }, visits: [expect.objectContaining({ answeredBy: STAFF })] });
    expect(JSON.stringify((await http().get('/v1/sbg/depots').query({ q: 'Kitengela empty yard' }).set(operator).expect(200)).body.items)).toContain(STAFF);

    // The yard reads "SeeBuyGet staff" — the side — wherever staff stood in, and never the name.
    const register = (await http().get(`/v1/sbg/depots/${yard}/register`).set(own).expect(200)).body;
    expect(JSON.stringify(register)).not.toContain(STAFF);
    expect(register).toMatchObject({ confirmedByStaff: true, profile: { saidByStaff: true }, visits: [expect.objectContaining({ answeredByStaff: true })] });
    expect(register.said.every((s: { byStaff?: boolean }) => s.byStaff)).toBe(true);
    expect(register.gate).toEqual([expect.objectContaining({ dir: 'in', byStaff: true })]);
    expect(JSON.stringify((await http().get(`/v1/sbg/depots/${yard}/gate`).set(own).expect(200)).body)).not.toContain(STAFF);
    // A second visit, answered by the yard's own person: the yard reads that name back; staff's stays out.
    const later = new Date(Date.now() + 3 * 86_400_000).toISOString();
    const asked2 = (await http().post(`/v1/sbg/depots/${yard}/arrivals`).set(office).send({ purpose: 'return', truckPlate: 'KCA 2', at: later }).expect(201)).body;
    expect((await http().post(`/v1/sbg/depots/${yard}/arrivals/${asked2.id}/answer`).set(own).send({ accept: true }).expect(201)).body).toMatchObject({ answeredBy: 'Gate Keeper' });
    const yardList = (await http().get(`/v1/sbg/depots/${yard}/arrivals`).set(own).expect(200)).body.items;
    expect(yardList).toEqual([expect.objectContaining({ id: asked.id, answeredByStaff: true }), expect.objectContaining({ id: asked2.id, answeredBy: 'Gate Keeper' })]);
    expect(JSON.stringify(yardList)).not.toContain(STAFF);
    const ownRow = (await http().get('/v1/sbg/depots').query({ q: 'Kitengela empty yard' }).set(own).expect(200)).body.items[0];
    expect(ownRow).toMatchObject({ saidByStaff: true });
    expect(JSON.stringify(ownRow)).not.toContain(STAFF);

    // The yard's own person says what it offers: the yard reads its own name back.
    expect((await http().post(`/v1/sbg/depots/${yard}/profile`).set(own).send({ services: ['repair', 'storage'] }).expect(201)).body.profile).toMatchObject({ saidBy: 'Gate Keeper' });
    expect((await http().get('/v1/sbg/depots').query({ q: 'Kitengela empty yard' }).set(own).expect(200)).body.items[0].profile).toMatchObject({ saidBy: 'Gate Keeper' });

    // Another company and a fleet read the finder without any person's name: not staff's, not the yard's own people's.
    for (const reader of [office, fleetOffice]) {
      const row = (await http().get('/v1/sbg/depots').query({ q: 'Kitengela empty yard' }).set(reader).expect(200)).body.items[0];
      expect(row).toMatchObject({ entityId: yard, saidByStaff: true, confirmedByStaff: true, status: 'confirmed' });
      expect(row).not.toHaveProperty('saidBy');
      expect(row).not.toHaveProperty('confirmedBy');
      expect(row.profile).not.toHaveProperty('saidBy');
      expect(row.visits[0]).not.toHaveProperty('answeredBy');
      expect(JSON.stringify(row)).not.toContain(STAFF);
      expect(JSON.stringify(row)).not.toContain('Gate Keeper');
    }
    // The answer to what a visitor found is the finder's row, as the finder hands it.
    const told = (await http().post(`/v1/sbg/depots/${yard}/visits`).set(fleetOffice).send({ found: 'empties' }).expect(201)).body;
    expect(told).not.toHaveProperty('saidBy');
    expect(JSON.stringify(told)).not.toContain(STAFF);

    // The haulier reads the yard's answer to its visit, never who gave it: not staff, not the yard's own person.
    const mine = (await http().get('/v1/sbg/depot-arrivals/mine').set(office).expect(200)).body.items;
    expect(mine).toEqual([expect.objectContaining({ id: asked.id, state: 'accepted', answeredByStaff: true }), expect.objectContaining({ id: asked2.id, state: 'accepted' })]);
    expect(mine[0]).not.toHaveProperty('answeredBy');
    expect(mine[1]).not.toHaveProperty('answeredBy');
    expect(JSON.stringify(mine)).not.toContain('Gate Keeper');
    // Called off by the haulier: the answer it is handed names nobody either.
    const off = (await http().post(`/v1/sbg/depot-arrivals/${asked2.id}/cancel`).set(office).send({}).expect(201)).body;
    expect(off).toMatchObject({ state: 'cancelled' });
    expect(off).not.toHaveProperty('answeredBy');

    // Closed by staff before 2026-12-09: marked too, and its own register reads closed, never the name.
    expect(depots.close(yard, hand)).toMatchObject({ closedBy: STAFF, closedByStaff: true });
    const closed = (await http().get(`/v1/sbg/depots/${yard}/register`).set(own).expect(200)).body;
    expect(closed.closed).toBe(true);
    expect(JSON.stringify(closed)).not.toContain(STAFF);
  });
});
