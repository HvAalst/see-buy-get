import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { staffOnboardsShop } from './staff-onboards-a-shop';
import { FleetManagerService } from '../src/modules/pudo/fleet-manager.service';
import { DriverService } from '../src/modules/pudo/driver.service';
import { VehicleService } from '../src/modules/pudo/vehicle.service';

/**
 * STAFF SEPARATED BY COUNTRY (the owner, 2026-11-01: "everything needs to be separated by country … those assigned to a
 * country can not login to any other country without the right credentials") — through the booted application. A
 * colleague who works in Zambia reads Zambia's early sign-ups and companies and nothing of Malawi's; a Malawi record
 * answers as one that does not exist; the figures across every country are for somebody who works in every country,
 * whose own lists the console's picker can narrow to one.
 */
describe('staff separated by country, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
  const person = (name: string, countries?: string[]) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles: ALL, ...(countries ? { countries } : {}) });
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
  const tokenOf = (link: string) => link.split('#welcome=')[1];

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

  it('shows a colleague the countries they work in, and nothing of the others', async () => {
    const setupKey = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const first = person('first');
    const made = (await http().post('/v1/sbg/operators').set(bearer(setupKey)).send(first).expect(201)).body;
    expect(made.countries).toEqual(['*']);
    const firstToken = await signIn(first.email, made.temporaryPassword);
    const join = async (who: ReturnType<typeof person>, approver: string) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(bearer(firstToken)).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(bearer(approver)).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: tokenOf(invited.link), code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return { token: await signIn(who.email, `${who.email}-pw-9`), operatorId: invited.operatorId as string };
    };
    // A second with every country (the setup key approves while the first is alone), then one who works in Zambia only.
    const second = await join(person('second', ['*']), setupKey);
    const zara = await join(person('zara', ['ZM']), second.token);
    expect((await http().get('/v1/sbg/operators/me').set(bearer(zara.token)).expect(200)).body.countries).toEqual(['ZM']);

    // Early sign-ups in Zambia and in Malawi (the owner's first example).
    await http().post('/v1/sbg/countries/ZM/interest').send({ kind: 'shop', email: `chanda-${tag}@example.com`, message: 'A shop on Cairo Road' }).expect(201);
    await http().post('/v1/sbg/countries/MW/interest').send({ kind: 'carrier', email: `kondwani-${tag}@example.com`, message: 'Two lorries, Lilongwe to Blantyre' }).expect(201);
    const countriesIn = (body: { items: Array<{ country: string }> }) => body.items.map((g) => g.country).sort();
    expect(countriesIn((await http().get('/v1/sbg/interest').set(bearer(zara.token)).expect(200)).body)).toEqual(['ZM']);
    const everywhere = countriesIn((await http().get('/v1/sbg/interest').set(bearer(firstToken)).expect(200)).body);
    expect(everywhere).toEqual(expect.arrayContaining(['MW', 'ZM']));
    // The picker narrows the lists of somebody who works in every country — and picks nothing outside a colleague's own.
    expect(countriesIn((await http().get('/v1/sbg/interest').set(bearer(firstToken)).set('x-sbg-country', 'mw').expect(200)).body)).toEqual(['MW']);
    expect(countriesIn((await http().get('/v1/sbg/interest').set(bearer(zara.token)).set('x-sbg-country', 'MW').expect(200)).body)).toEqual(['ZM']);
    // 2026-12-28 — THE GENERAL TEXTS NAME NO COUNTRY: whoever works in every country reads them with one picked too (none was listed,
    // so none could be changed or published); a colleague of one country, who cannot change them, is not handed them.
    const generalTexts = async (token: string, picked?: string) =>
      ((await http().get('/v1/sbg/documents').set(bearer(token)).set(picked ? { 'x-sbg-country': picked } : {}).expect(200)).body.items as Array<{ kind: string; country?: string }>).filter((l) => !l.country).map((l) => l.kind);
    expect(await generalTexts(firstToken)).toEqual(['terms', 'privacy', 'cookies', 'conduct']);
    expect(await generalTexts(firstToken, 'ZM')).toEqual(['terms', 'privacy', 'cookies', 'conduct']);
    expect(await generalTexts(zara.token)).toEqual([]);
    expect(await generalTexts(zara.token, 'ZM')).toEqual([]);
    // 2026-11-30 — by page: the page and its total are of HER countries (the page is cut after the others are taken out).
    const hers = (await http().get('/v1/sbg/interest').set(bearer(zara.token)).expect(200)).body.items.length as number;
    const paged = (await http().get('/v1/sbg/interest').query({ limit: 1 }).set(bearer(zara.token)).expect(200)).body as { items: Array<{ country: string }>; total: number };
    expect(paged.items.map((g) => g.country)).toEqual(['ZM']);
    expect(paged.total).toBe(hers);
    expect((await http().get('/v1/sbg/interest').query({ limit: 1 }).set(bearer(firstToken)).expect(200)).body.total).toBeGreaterThan(hers);

    // 2026-11-30 — NATIONAL RULES: each is one country's own. She is shown none of another country's and cannot set one
    // aside; a colleague of every country sets Bulgaria's aside at once, cannot confirm it alone, and a second does.
    const rulesOf = async (token: string) => (await http().get('/v1/sbg/national-rules').set(bearer(token)).expect(200)).body.rules as Array<{ id: string; country: string; state: string }>;
    const askedOf = async () => ((await http().get('/v1/sbg/national-rules/asked').set(bearer(zara.token)).expect(200)).body.fiscalCodes as Array<{ country: string }>).map((c) => c.country);
    expect(await rulesOf(zara.token)).toEqual([]);
    expect((await rulesOf(firstToken)).map((r) => r.id)).toEqual(expect.arrayContaining(['bg-utn', 'ro-uit', 'ro-gps-watch', 'ke-etims', 'nl-fee-vat']));
    const aside = { state: 'hold', reason: 'The Minister withdrew the list this morning.', source: 'State Gazette 99/2026', reviewOn: new Date(Date.now() + 10 * 86_400_000).toISOString().slice(0, 10) };
    const refusedHer = await http().post('/v1/sbg/national-rules/BG/bg-utn/hold').set(bearer(zara.token)).send(aside);
    expect([403, 404]).toContain(refusedHer.status);
    expect(await askedOf()).toEqual(['RO', 'BG']);
    // A rule that is changed in a release is never held, by anybody.
    expect(JSON.stringify((await http().post('/v1/sbg/national-rules/NL/nl-fee-vat/hold').set(bearer(firstToken)).send(aside).expect(400)).body)).toMatch(/cannot be set aside/);
    const held = (await http().post('/v1/sbg/national-rules/BG/bg-utn/hold').set(bearer(firstToken)).send(aside).expect(201)).body;
    expect(held).toMatchObject({ state: 'hold', hold: { mine: true, reason: aside.reason } });
    // What a screen asks before it asks a sender: Bulgaria's code is no longer among them.
    expect(await askedOf()).toEqual(['RO']);
    await http().post('/v1/sbg/national-rules/BG/bg-utn/confirm').set(bearer(firstToken)).send({}).expect(403);
    const confirmed = (await http().post('/v1/sbg/national-rules/BG/bg-utn/confirm').set(bearer(second.token)).send({}).expect(201)).body;
    expect(confirmed.hold.confirmedBy).toBe(`second ${tag}`);
    // Going back to the law waits for nobody: one administrator, a reason.
    await http().post('/v1/sbg/national-rules/BG/bg-utn/enforce').set(bearer(second.token)).send({ reason: 'no' }).expect(400);
    expect((await http().post('/v1/sbg/national-rules/BG/bg-utn/enforce').set(bearer(second.token)).send({ reason: 'The list is back in force today.' }).expect(201)).body.state).toBe('enforced');
    expect(await askedOf()).toEqual(['RO', 'BG']);

    // Companies: Zambia's is hers to read; Malawi's answers as one that does not exist.
    const zm = (await http().post('/v1/sbg/entities').set(bearer(firstToken)).send({ kind: 'sister', jurisdiction: 'ZM', name: `SeeBuyGet Zambia ${tag}` }).expect(201)).body;
    const mw = (await http().post('/v1/sbg/entities').set(bearer(firstToken)).send({ kind: 'sister', jurisdiction: 'MW', name: `SeeBuyGet Malawi ${tag}` }).expect(201)).body;
    const theirs = (await http().get('/v1/sbg/entities').set(bearer(zara.token)).expect(200)).body as Array<{ entityId: string; jurisdiction?: string }>;
    expect(theirs.map((e) => e.entityId)).toContain(zm.entityId);
    expect(theirs.map((e) => e.entityId)).not.toContain(mw.entityId);
    expect(theirs.every((e) => e.jurisdiction === 'ZM')).toBe(true);
    await http().get(`/v1/sbg/entities/${zm.entityId}/record`).set(bearer(zara.token)).expect(200);
    const hidden = await http().get(`/v1/sbg/entities/${mw.entityId}/record`).set(bearer(zara.token)).expect(404);
    expect(hidden.body.detail).toBe('Not found');
    await http().get(`/v1/sbg/entities/${mw.entityId}/record`).set(bearer(firstToken)).expect(200);
    // What staff opened says in which country — and can be read for one country.
    const opened = (await http().get('/v1/sbg/staff-reads').query({ country: 'ZM' }).set(bearer(firstToken)).expect(200)).body.items as Array<{ byName: string; record: string; countries?: string[] }>;
    expect(opened.find((r) => r.byName === `zara ${tag}` && r.record === zm.entityId)?.countries).toEqual(['ZM']);
    expect(opened.some((r) => r.record === mw.entityId)).toBe(false);
    // Making a company is not yet split by country, so it is for somebody who works in every country.
    await http().post('/v1/sbg/entities').set(bearer(zara.token)).send({ kind: 'sister', jurisdiction: 'ZM', name: `Another ${tag}` }).expect(403);

    // A country's standing, by its code.
    await http().get('/v1/sbg/presence/ZM').set(bearer(zara.token)).expect(200);
    await http().get('/v1/sbg/presence/MW').set(bearer(zara.token)).expect(404);

    // 2026-12-23 — the Overview, the ledger, the map and the lanes are worked out over her country (another-countrys-money.e2e-spec.ts);
    // what is still added up across every country is for somebody who works in every country.
    for (const path of ['/v1/sbg/dashboard', '/v1/sbg/finance', '/v1/sbg/heatmap', '/v1/sbg/network/plan-vs-actual']) await http().get(path).set(bearer(zara.token)).expect(200);
    expect((await http().get('/v1/sbg/pilot').set(bearer(zara.token)).expect(403)).body.detail).toMatch(/work in every country/);
    await http().get('/v1/sbg/pilot').set(bearer(firstToken)).expect(200);

    // 2026-11-03 — the console's daily screens, split (the owner: "Daily screens now"): she opens each, and sees her
    // country's rows only; a record of no country she can tell answers as one that does not exist.
    for (const path of ['/v1/sbg/totes', '/v1/sbg/flags', '/v1/sbg/flag-cases', '/v1/sbg/paper-reports', '/v1/sbg/consignment-notes', '/v1/sbg/documents', '/v1/sbg/fleet/assignments']) {
      const res = await http().get(path).set(bearer(zara.token));
      expect({ path, status: res.status }).toEqual({ path, status: 200 });
    }
    const texts = (await http().get('/v1/sbg/documents').set(bearer(zara.token)).expect(200)).body.items as Array<{ country?: string }>;
    expect(texts.every((line) => line.country === 'ZM')).toBe(true);
    const textsEverywhere = (await http().get('/v1/sbg/documents').set(bearer(firstToken)).expect(200)).body.items as Array<{ country?: string }>;
    expect(textsEverywhere.some((line) => line.country !== 'ZM')).toBe(true);
    const cases = (await http().get('/v1/sbg/flag-cases').set(bearer(zara.token)).expect(200)).body as { items: unknown[]; waiting: number };
    expect(cases.waiting).toBeLessThanOrEqual((await http().get('/v1/sbg/flag-cases').set(bearer(firstToken)).expect(200)).body.waiting);
    await http().get('/v1/sbg/totes/NO-SUCH-BAG').set(bearer(zara.token)).expect(404);
    // A country's texts: her own country's draft, and no other.
    await http().get('/v1/sbg/documents/terms/draft').query({ country: 'MW' }).set(bearer(zara.token)).expect(404);
    // A file of every country's notes stays with somebody who works in every country.
    await http().get('/v1/sbg/consignment-notes/export').set(bearer(zara.token)).expect(403);

    // 2026-12-07 — a shop found by part of its name on Badge photos (the owner: "Still many weaknesses, fix them as well", W1):
    // Kenya's is found by a colleague of every country, whose picker narrows it; she, of Zambia, finds nothing of it — the page
    // and its total cut after the others are taken out — and its history answers her as a record that does not exist.
    const hours = { open: '00:00', close: '23:59' };
    const shopName = `Zara Find ${tag}`;
    const shopReg = await staffOnboardsShop(() => http(), bearer(setupKey), {
        shopName, zone: `ZaraFind${tag}`, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
        openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: hours },
        fullName: `${shopName} owner`, nationalId: `ID-ZARA-FIND-${tag}`, mobile: `+2547${tag}8`, deviceImei: `IMEI-ZARA-FIND-${tag}`,
        requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true },
      });
    expect({ status: shopReg.status, refused: shopReg.status === 201 ? undefined : shopReg.body }).toEqual({ status: 201, refused: undefined });
    const shopDid = shopReg.body.did as string;
    const findShop = (token: string, page: Record<string, string> = {}) => http().get('/v1/sbg/fleet/counters/find').query({ q: `zara find ${tag}`, ...page }).set(bearer(token));
    const shopRow = { did: shopDid, name: shopName, kind: 'shop', country: 'KE', steps: 0, waiting: false };
    expect((await findShop(firstToken).expect(200)).body).toEqual({ items: [shopRow] });
    expect((await findShop(zara.token).expect(200)).body).toEqual({ items: [] });
    expect((await findShop(zara.token, { limit: '1' }).expect(200)).body).toEqual({ items: [], total: 0 });
    expect((await findShop(firstToken).set('x-sbg-country', 'ZM').expect(200)).body).toEqual({ items: [] });
    expect((await findShop(firstToken).set('x-sbg-country', 'KE').expect(200)).body).toEqual({ items: [shopRow] });
    await http().get(`/v1/sbg/fleet/counters/${shopDid}/badge-id-misses/history`).set(bearer(zara.token)).expect(404);
    expect((await http().get(`/v1/sbg/fleet/counters/${shopDid}/badge-id-misses/history`).set(bearer(firstToken)).expect(200)).body).toEqual({ did: shopDid, items: [] });

    // 2026-11-03 — a language reviewed per country (the owner: "languages are reviewed per country sbg company"): she writes
    // Zambia's version 2, the apps read it without signing in, and Kenya's is not hers to write.
    await http().put('/v1/sbg/words/sw/ZM/common.save').set(bearer(zara.token)).send({ text: 'Hifadhi hapa' }).expect(200);
    expect((await http().get('/v1/sbg/words/sw').query({ country: 'ZM' }).expect(200)).body.words).toMatchObject({ 'common.save': 'Hifadhi hapa' });
    expect((await http().get('/v1/sbg/words/sw').query({ country: 'KE' }).expect(200)).body.words['common.save']).toBeUndefined();
    await http().put('/v1/sbg/words/sw/KE/common.save').set(bearer(zara.token)).send({ text: 'Hifadhi' }).expect(404);
    expect((await http().get('/v1/sbg/words/sw/ZM/reviews').set(bearer(zara.token)).expect(200)).body.items[0]).toMatchObject({ key: 'common.save', by: `zara ${tag}`, history: [{ text: 'Hifadhi hapa' }] });

    // 2026-11-03 — a proofreader (the owner: "we have credits for the proofreader accounts"): the languages role, Ethiopia
    // only. She signs in, sees her own account, reviews Amharic for Ethiopia — and nothing else opens to her.
    const tsehay = await join({ ...person('tsehay', ['ET']), roles: ['languages'] }, second.token);
    expect((await http().get('/v1/sbg/operators/me').set(bearer(tsehay.token)).expect(200)).body).toMatchObject({ roles: ['languages'], countries: ['ET'] });
    await http().put('/v1/sbg/words/am/ET/common.save').set(bearer(tsehay.token)).send({ text: 'ያስቀምጡ' }).expect(200);
    await http().get('/v1/sbg/words/am/ET/reviews').set(bearer(tsehay.token)).expect(200);
    await http().put('/v1/sbg/words/am/KE/common.save').set(bearer(tsehay.token)).send({ text: 'x' }).expect(404);
    for (const path of ['/v1/sbg/documents', '/v1/sbg/totes', '/v1/sbg/flag-cases', '/v1/sbg/interest', '/v1/sbg/fleet/counters/find']) {
      const res = await http().get(path).set(bearer(tsehay.token));
      expect({ path, status: res.status }).toEqual({ path, status: 403 });
    }

    // 2026-12-09 — staff's orders on a fleet, its vehicles and a company's people (w2-fleet): a Kenya fleet's vehicle, a Kenya
    // courier's own, the fleet's vehicles and code, Malawi's logins taken away and partner people — each answers her, of Zambia,
    // as a record that does not exist, and nothing is changed; a colleague of every country reaches them.
    const managers = app.get(FleetManagerService);
    const fleet = managers.register({
      companyName: `Order Haulage ${tag}`, contactPhone: `+2548${tag}7`, contactEmail: `order-${tag}@example.com`, ownerFullName: 'O O', ownerNationalId: `MGR-ORDER-${tag}`, location: { lat: -1.2, lng: 36.8 }, jurisdiction: 'KE',
      requirements: { businessRegistrationNo: `BRN-ORDER-${tag}`, transportOperatorLicence: `TOL-ORDER-${tag}`, taxId: `TAX-ORDER-${tag}` },
    });
    managers.submitKyc(fleet.did, { businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'lic.pdf', ownerIdRef: 'id.pdf', proofOfAddressRef: 'addr.pdf' });
    managers.decideKyc(fleet.did, true);
    managers.recordBond(fleet.did);
    const courier = app.get(DriverService).register({ displayName: `Order ${tag}`, fullName: `Order Courier ${tag}`, nationalId: `ID-ORDER-${tag}`, mobile: `+2547${tag}5`, licenceClasses: ['van'], licenceNumber: `DL-ORDER-${tag}`, licenceExpiresAt: '2031-01-01', criminalRecordClear: true, jurisdiction: 'KE' } as never);
    const truck = { vehicleClass: 'truck', truckSubtype: 'flatbed', capacityKg: 8000, ownerName: 'X', baseFee: 10, pricePerKm: 0.5, minMultiplier: 0.8, maxMultiplier: 1.5 };
    const fleets = app.get(VehicleService).register({ ...truck, plate: `ORD ${tag}`, managerDid: fleet.did } as never);
    const couriers = app.get(VehicleService).register({ ...truck, plate: `ORC ${tag}`, ownerDriverDid: courier.did } as never);
    const order = { reason: 'Brakes failed the roadside check', by: 'Zara' };
    for (const v of [fleets, couriers]) {
      await http().post(`/v1/sbg/vehicles/${v.vehicleId}/out-of-service`).set(bearer(zara.token)).send(order).expect(404);
      await http().post(`/v1/sbg/vehicles/${v.vehicleId}/back-in-service`).set(bearer(zara.token)).send(order).expect(404);
      await http().get(`/v1/sbg/vehicles/${v.vehicleId}/staff-history`).set(bearer(zara.token)).expect(404);
      expect(app.get(VehicleService).get(v.vehicleId)).not.toHaveProperty('outOfService');
    }
    await http().get(`/v1/sbg/fleet/managers/${fleet.did}/vehicles`).set(bearer(zara.token)).expect(404);
    await http().post(`/v1/sbg/fleet/managers/${fleet.did}/code/rotate`).set(bearer(zara.token)).send(order).expect(404);
    expect(managers.get(fleet.did).codeRotatedAt).toBeUndefined();
    await http().get(`/v1/sbg/entities/${mw.entityId}/admins/taken-away`).set(bearer(zara.token)).expect(404);
    await http().get(`/v1/sbg/entities/${mw.entityId}/partner-members`).set(bearer(zara.token)).expect(404);
    // Her own country's company opens to her; every door opens to a colleague of every country.
    await http().get(`/v1/sbg/entities/${zm.entityId}/admins/taken-away`).set(bearer(zara.token)).expect(200);
    await http().get(`/v1/sbg/vehicles/${couriers.vehicleId}/staff-history`).set(bearer(firstToken)).expect(200);
    await http().get(`/v1/sbg/fleet/managers/${fleet.did}/vehicles`).set(bearer(firstToken)).expect(200);
    await http().get(`/v1/sbg/entities/${mw.entityId}/admins/taken-away`).set(bearer(firstToken)).expect(200);
    await http().post(`/v1/sbg/vehicles/${couriers.vehicleId}/out-of-service`).set(bearer(firstToken)).send({ reason: 'Brakes failed the roadside check' }).expect(201);

    // Colleagues: she sees those who work in Zambia, and those who work everywhere — and gives only Zambia.
    const staff = (await http().get('/v1/sbg/operators').set(bearer(zara.token)).expect(200)).body.items as Array<{ operatorId: string; countries: string[] }>;
    expect(staff.every((a) => a.countries.includes('ZM') || a.countries.includes('*'))).toBe(true);
    await http().post('/v1/sbg/operators/proposals').set(bearer(zara.token)).send(person('nina', ['MW'])).expect(403);
  });
});
