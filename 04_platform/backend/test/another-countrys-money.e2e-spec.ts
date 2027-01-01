import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { STAFF_AREAS } from '../src/foundation/auth/staff-areas.table';
import { EntityService } from '../src/foundation/entity/entity.service';
import { PresenceService } from '../src/foundation/presence/presence.service';
import { AgentService } from '../src/modules/pudo/agent.service';
import { WalletGateService } from '../src/modules/pudo/wallet-gate.service';

/**
 * 2026-12-23 — STAFF OF ONE COUNTRY SEE NO OTHER COUNTRY'S MONEY (the owner, whose console said KES under the Netherlands: "that should
 * not be general but always specific per country. staff Operators of other countries need not see a currency that isn't theirs") —
 * through the booted application, with a shop in Kenya and one in the Netherlands, each with money.
 */
describe('a colleague of one country, and every other country’s money', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
  let everywhere = '';
  let dutch = '';
  let before: string | undefined;

  const shopIn = (country: string, name: string, location: { lat: number; lng: number }, mobile: string, float: number) => {
    const h = { open: '08:00', close: '18:00' };
    const agents = app.get(AgentService);
    const shop = agents.register({
      shopName: `${name} ${tag}`, zone: `${country}-${tag}`, country, location, landmark: 'by the market', openingHours: { mon: h, tue: h, wed: h, thu: h, fri: h, sat: h, sun: null }, shelf: { rows: 3, cols: 3 },
      fullName: `${name} Owner`, nationalId: `NP${tag}${country}`, mobile, deviceImei: `IMEI-${country}-${tag}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `L-${tag}`, criminalRecordClear: true },
    } as never);
    agents.submitKyc(shop.did, { idCopyRef: 'id.jpg', tradingLicenceRef: 'tl.jpg', shopPhotoRefs: ['shop.jpg'] });
    agents.decideKyc(shop.did, true, undefined, undefined, '2099-12-31');
    const gate = app.get(WalletGateService);
    gate.topUp(shop.did, float);
    gate.chargeShipping(shop.did, 5, `FEE-${country}-${tag}`);
    return shop;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    const setup = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
    const first = `first-${tag}@sbg.test`;
    everywhere = await signIn(first, (await http().post('/v1/sbg/operators').set(bearer(setup)).send({ email: first, name: `First ${tag}`, roles: ALL }).expect(201)).body.temporaryPassword);
    const email = `saskia-${tag}@sbg.test`;
    const asked = (await http().post('/v1/sbg/operators/proposals').set(bearer(everywhere)).send({ email, name: `Saskia ${tag}`, roles: ALL, countries: ['NL'] }).expect(201)).body;
    const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(bearer(setup)).expect(201)).body;
    await http().post('/v1/sbg/operators/welcome').send({ token: invited.link.split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${email}-pw-9` }).expect(201);
    dutch = await signIn(email, `${email}-pw-9`);
    if (!app.get(EntityService).forJurisdiction('NL')) await http().post('/v1/sbg/entities').set(bearer(everywhere)).send({ kind: 'sister', jurisdiction: 'NL', name: `SeeBuyGet Nederland ${tag}` }).expect(201);
    const ours = app.get(EntityService);
    if (!ours.forJurisdiction('NL')) ours.activate(ours.sisterRecordFor('NL')!.entityId, 'another country’s money test');
    before = app.get(PresenceService).resolve('NL').level;
    app.get(PresenceService).set({ jurisdiction: 'NL', level: 'established', by: 'another country’s money test' });
    shopIn('KE', 'Duka', { lat: -1.28, lng: 36.82 }, `+25471${tag}`, 1200);
    shopIn('NL', 'Winkel', { lat: 52.09, lng: 5.12 }, `+316${tag}1`, 40);
  }, 60_000);

  afterAll(async () => {
    if (before) app?.get(PresenceService).set({ jurisdiction: 'NL', level: before as never, by: 'another country’s money test, putting it back' });
    await app?.close();
  });

  const read = async (path: string, token: string, picked?: string) => (await http().get(path).set(bearer(token)).set(picked ? { 'x-sbg-country': picked } : {}).expect(200)).body;
  const countriesOf = (rows: Array<{ country?: string }>) => [...new Set(rows.map((r) => r.country))].sort();

  it.each([
    ['who works there only', () => dutch, undefined],
    ['who works everywhere and picked it', () => everywhere, 'NL'],
  ] as const)('the Overview and the ledger of the Netherlands are in euros, for somebody %s', async (_, token, picked) => {
    const d = await read('/v1/sbg/dashboard', token(), picked);
    expect(countriesOf(d.floats)).toEqual(['NL']);
    expect(d.floats[0]).toMatchObject({ currency: 'EUR' });
    expect(d.floats[0].amount).toBeGreaterThan(0);
    const f = await read('/v1/sbg/finance', token(), picked);
    expect(f.todayFees).toEqual([{ country: 'NL', currency: 'EUR', amount: expect.any(Number) }]);
    expect(countriesOf(f.recentLedger)).toEqual(['NL']);
    const map = await read('/v1/sbg/heatmap', token(), picked);
    expect(map.points.map((p: { shopName: string }) => p.shopName)).toContain(`Winkel ${tag}`);
    expect(map.points.map((p: { shopName: string }) => p.shopName)).not.toContain(`Duka ${tag}`);
    expect((await read('/v1/sbg/network/plan-vs-actual', token(), picked)).lanes).toEqual(expect.any(Array));
    expect(JSON.stringify([d, f])).not.toMatch(/KES/);
  });

  it('a pick outside a colleague’s own countries changes nothing for them', async () => {
    expect(countriesOf((await read('/v1/sbg/dashboard', dutch, 'KE')).floats)).toEqual(['NL']);
  });

  it('somebody who works everywhere and picked none reads each country’s, by its name', async () => {
    const d = await read('/v1/sbg/dashboard', everywhere);
    expect(countriesOf(d.floats)).toEqual(expect.arrayContaining(['KE', 'NL']));
    const f = await read('/v1/sbg/finance', everywhere);
    expect(f.todayFees.map((x: { country: string; currency: string }) => `${x.country} ${x.currency}`)).toEqual(expect.arrayContaining(['KE KES', 'NL EUR']));
  });

  /** The same for everybody, and on no screen of the console: the public map, each shop with its own price. */
  const SAME_FOR_EVERYBODY = ['GET sbg/network/points/mine'];
  /** Text and no figures: a legal question about several countries may be told with a sum from one of them. Whose they are is asked below. */
  const TOLD_WITH_AN_EXAMPLE = ['GET sbg/legal'];

  // 2026-12-24 — the exchange rates (the owner: "need not see a currency that isn't theirs"): each to staff of the countries that pay with it.
  it('the exchange rates: a colleague of the Netherlands reads and sets the euro’s, and the shilling’s does not exist for them', async () => {
    const seen = (await read('/v1/sbg/fx', dutch)).items.map((x: { currency: string }) => x.currency);
    expect(seen).toEqual(['EUR']);
    const all = (await read('/v1/sbg/fx', everywhere)).items.map((x: { currency: string }) => x.currency);
    expect(all).toEqual(expect.arrayContaining(['EUR', 'KES', 'ETB']));
    const theirs = await http().post('/v1/sbg/fx/KES/hand').set(bearer(dutch)).send({ perBase: 140, reason: 'Not theirs to set' });
    expect(theirs.status).toBe(404);
    // 2027-01-01 — as a bank in Europe writes it, with where it stands and its last day.
    const until = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const own = await http().post('/v1/sbg/fx/EUR/hand').set(bearer(dutch)).send({ quoted: { one: 'EUR', is: 1.0526315789, in: 'USD' }, source: 'Our bank', link: 'https://bank.example/rates', until, reason: 'Our bank’s own rate' });
    expect([own.status, own.body.proposal.perBase, own.body.proposal.until]).toEqual([201, expect.closeTo(0.95, 6), until]);
    // Who can approve it is said by name: somebody who works there, and never the one who asked.
    expect(own.body.seconds.length).toBeGreaterThan(0);
    // The one who asked never approves it; somebody else does, and it is in use from then on.
    expect((await http().post('/v1/sbg/fx/EUR/hand/approve').set(bearer(dutch)).send({})).status).toBe(403);
    // Another one than the rate that was looked at is not approved in its place.
    expect((await http().post('/v1/sbg/fx/EUR/hand/approve').set(bearer(everywhere)).send({ askedAt: '2026-01-01T00:00:00.000Z' })).body.code).toBe('INVALID_STATE');
    const done = await http().post('/v1/sbg/fx/EUR/hand/approve').set(bearer(everywhere)).send({ askedAt: own.body.proposal.at });
    expect([done.status, done.body.perBase, done.body.from]).toEqual([201, expect.closeTo(0.95, 6), 'hand']);
  });

  it('no staff door that asks for nothing more answers a colleague of the Netherlands with shillings', async () => {
    const doors = Object.entries(STAFF_AREAS).filter(([key, area]) => key.startsWith('GET ') && area !== 'none' && !key.includes(':') && !/live|zip/.test(key)).map(([key]) => key);
    expect(doors.length).toBeGreaterThan(80);
    const said: string[] = [];
    let answered = 0;
    for (const key of doors) {
      const r = await http().get(`/v1/${key.slice(4)}`).set(bearer(dutch));
      if (r.status !== 200) continue;
      answered += 1;
      if (/\b(KES|KSh)\b/.test(r.text ?? JSON.stringify(r.body)) && ![...SAME_FOR_EVERYBODY, ...TOLD_WITH_AN_EXAMPLE].includes(key)) said.push(key);
    }
    expect(answered).toBeGreaterThan(40);
    expect(said).toEqual([]);
  }, 120_000);

  it('a legal question that is about Kenya alone does not exist for a colleague of the Netherlands; one about both does', async () => {
    const rows: Array<{ id: string; countries: string[] }> = (await read('/v1/sbg/legal', dutch)).questions;
    const all: Array<{ id: string; countries: string[] }> = (await read('/v1/sbg/legal', everywhere)).questions;
    expect(rows.length).toBeGreaterThan(50);
    expect(rows.filter((q) => !q.countries.includes('NL') && !q.countries.includes('*'))).toEqual([]);
    expect(all.filter((q) => q.countries.length === 1 && q.countries[0] === 'KE').length).toBeGreaterThan(0);
  });
});
