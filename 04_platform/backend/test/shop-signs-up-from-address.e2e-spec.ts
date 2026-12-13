import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AddressSearchService } from '../src/modules/pudo/geocoder';
import { StaffNoticeService } from '../src/modules/pudo/staff-notice.service';
import { AGREED } from './agreed';

/**
 * 2026-12-09 (w6-hub) — A SHOP SIGNS ITSELF UP FROM ITS TYPED ADDRESS, OVER THE WIRE. Where the map cannot load or the phone gives
 * no position, a shop finishes signing up with its typed address (offline-first: a sign-up is never held on a map tile). The address
 * is placed as at the staff door — the address search (the outside geocoder where one is set, the offline gazetteer where not) —
 * and an address neither finds is refused NOT_FOUND before anything is written. Placed so, it stands where its address places it
 * until it drops its own pin, and staff see how far that pin is from the address.
 */
describe('a shop that signs itself up from its typed address', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  let staff: { authorization: string };
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const HOURS = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, { open: '08:00', close: '19:00' }]));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
  });

  afterAll(async () => {
    delete process.env.GLOS_GEOCODER_URL;
    await app?.close();
  });

  /** A phone proved by its code, and the sign-up the Shop's join page sends with an address and no pin. */
  async function signUp(u: string, physicalAddress: string, extra: Record<string, unknown> = {}, proved = false) {
    const phone = `+2547${u}4`;
    if (!proved) {
      const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
      await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    }
    return http()
      .post('/v1/sbg/auth/signup')
      .send({
        ...AGREED,
        role: 'pudo',
        email: `duka.${u}@shops.example`,
        password: 'chai-na-mandazi-7',
        phone,
        profile: {
          agent: {
            shopName: `Duka Anwani ${u}`, fullName: 'Shopkeeper', nationalId: `ID-ADR-${u}`, mobile: phone, deviceImei: `IMEI-ADR-${u}`, country: 'KE',
            zone: 'Nairobi', landmark: 'by the road', physicalAddress, shelf: { rows: 4, cols: 5 }, openingHours: HOURS,
            requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-ADR-${u}`, criminalRecordClear: true },
            ...extra,
          },
        },
      });
  }

  it('is refused, with nothing written, where no search finds its address — and goes through, placed from its address, where one does', async () => {
    const u = digits();
    const refused = await signUp(u, 'Behind the blue kiosk');
    expect([refused.status, refused.body.code, refused.body.params?.field]).toEqual([404, 'NOT_FOUND', 'physicalAddress']);
    expect(JSON.stringify(refused.body)).toMatch(/No place on the map was found for “Behind the blue kiosk”/);

    // Nothing was written, and the phone's proof was not spent: the same phone, ID and email sign up once the address is typed so it
    // is found, without asking a new code.
    const signed = await signUp(u, 'Moi Avenue, Nairobi', {}, true);
    expect(signed.status).toBe(201);
    const shop = bearer(signed.body.token.access_token as string);
    const own = `/v1/sbg/agents/${encodeURIComponent(signed.body.did)}`;
    const mine = (await http().get(own).set(shop).expect(200)).body;
    expect(mine.locatedBy).toBe('address');
    expect(mine.setUpLeft).toContain('pin');
  });

  it('is placed by the same outside address search as the staff door, where one is set', async () => {
    const places = app.get(AddressSearchService);
    const before = places.fetcher;
    process.env.GLOS_GEOCODER_URL = 'https://geocoder.test';
    // An address the offline list does not know: only the outside search can place it.
    places.fetcher = async (url) => ({ ok: true, status: 200, json: async () => (url.includes('/search?') ? [{ lat: '-1.2921', lon: '36.7853', display_name: 'Ngong Lane 14, Kilimani', address: { house_number: '14' } }] : {}) });
    try {
      const u = digits();
      const signed = await signUp(u, 'Ngong Lane 14, Kilimani');
      expect(signed.status).toBe(201);
      const mine = (await http().get(`/v1/sbg/agents/${encodeURIComponent(signed.body.did)}`).set(bearer(signed.body.token.access_token as string)).expect(200)).body;
      expect([mine.locatedBy, mine.location]).toEqual(['address', { lat: -1.2921, lng: 36.7853 }]);
    } finally {
      places.fetcher = before;
      delete process.env.GLOS_GEOCODER_URL;
    }
  });

  /** A photograph of one of a site's papers, taken by whoever holds `token`. */
  const paper = async (token: { authorization: string }, kind: string, tag: string) =>
    (await http().post('/v1/sbg/media').set(token).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${tag}:${digits()}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
  /** The outside address search, answering every address with one place, a house number on it (found to the street). */
  async function withStreetSearch<T>(at: { lat: string; lon: string }, run: () => Promise<T>): Promise<T> {
    const places = app.get(AddressSearchService);
    const before = places.fetcher;
    process.env.GLOS_GEOCODER_URL = 'https://geocoder.test';
    places.fetcher = async (url) => ({ ok: true, status: 200, json: async () => (url.includes('/search?') ? [{ ...at, display_name: 'Moi Avenue 22, Nairobi', address: { house_number: '22' } }] : {}) });
    try {
      return await run();
    } finally {
      places.fetcher = before;
      delete process.env.GLOS_GEOCODER_URL;
    }
  }

  it('staff see how far its own pin, once dropped, is from where its address places it — on the vetting row and the network row', async () => {
    const u = digits();
    // Found to the street by the outside search: a place a pin can be measured against.
    const signed = await withStreetSearch({ lat: '-1.2833', lon: '36.8233' }, () => signUp(u, 'Moi Avenue 22, Nairobi'));
    expect(signed.status).toBe(201);
    const did = signed.body.did as string;
    const shop = bearer(signed.body.token.access_token as string);
    const own = `/v1/sbg/agents/${encodeURIComponent(did)}`;
    await http().post(`${own}/submit-kyc`).set(shop).send({ idCopyRef: await paper(shop, 'kyc_id', did), tradingLicenceRef: await paper(shop, 'kyc_licence', did), shopPhotoRefs: [await paper(shop, 'shop', did)] }).expect(201);
    type Row = { did: string; pinFromAddressKm?: number; addressFoundTo?: string; addressPlace?: unknown; location?: unknown };
    const row = async () => ((await http().get('/v1/sbg/agents/kyc-queue').set(staff).expect(200)).body as Row[]).find((a) => a.did === did);
    const light = async () => ((await http().get('/v1/sbg/agents?view=light').set(staff).expect(200)).body as Row[]).find((a) => a.did === did);
    // No pin of its own yet: nothing to measure.
    expect((await row())?.pinFromAddressKm).toBeUndefined();

    // Its pin dropped in Westlands, some kilometres from Moi Avenue: said on both rows, with both places for the map preview.
    await http().post(`${own}/location`).set(shop).send({ lat: -1.2676, lng: 36.8108 }).expect(201);
    const seen = await row();
    expect(seen?.pinFromAddressKm).toBeGreaterThan(1);
    expect([seen?.addressFoundTo, seen?.addressPlace, seen?.location]).toEqual(['street', { lat: -1.2833, lng: 36.8233 }, { lat: -1.2676, lng: 36.8108 }]);
    expect((await light())?.pinFromAddressKm).toBe(seen?.pinFromAddressKm);
    // Advice, never a gate: it is let in all the same.
    await http().post(`${own}/kyc-decision`).set(staff).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
  });

  // 2026-12-09 (w6-hub round 2) — a town's middle is no place to measure a pin from: said as such, never as a distance.
  it('an address found to its town only is said so, with no distance', async () => {
    const u = digits();
    const signed = await signUp(u, 'Moi Avenue, Nairobi');
    const did = signed.body.did as string;
    const shop = bearer(signed.body.token.access_token as string);
    await http().post(`/v1/sbg/agents/${encodeURIComponent(did)}/location`).set(shop).send({ lat: -1.2676, lng: 36.8108 }).expect(201);
    const light = ((await http().get('/v1/sbg/agents?view=light').set(staff).expect(200)).body as Array<{ did: string; pinFromAddressKm?: number; addressFoundTo?: string }>).find((a) => a.did === did);
    expect([light?.addressFoundTo, light?.pinFromAddressKm]).toEqual(['town', undefined]);
  });

  // 2026-12-09 (w6-hub round 2) — one notice when its papers go in while it stands where its address placed it: one tap to its pin.
  it('sending its papers placed from its address puts one notice in its bell that opens its pin', async () => {
    const u = digits();
    const signed = await signUp(u, 'Moi Avenue, Nairobi');
    const did = signed.body.did as string;
    const shop = bearer(signed.body.token.access_token as string);
    await http().post(`/v1/sbg/agents/${encodeURIComponent(did)}/submit-kyc`).set(shop).send({ idCopyRef: await paper(shop, 'kyc_id', did), tradingLicenceRef: await paper(shop, 'kyc_licence', did), shopPhotoRefs: [await paper(shop, 'shop', did)] }).expect(201);
    await new Promise((r) => setImmediate(r));
    const items = (await http().get('/v1/sbg/notifications/inbox').set(shop).expect(200)).body.items as Array<{ kind: string; title: string; link?: string }>;
    const asked = items.filter((n) => n.kind === 'site_pin');
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ link: '/?go=pin', title: expect.stringMatching(/pin/i) });
  });

  // 2026-12-09 (w6-hub round 2) — the address is placed again whenever the shop changes it, by the same search as at sign-up.
  it('a shop changing its address is placed again — refused with nothing written where no search finds it — and only from its own sign-in', async () => {
    const u = digits();
    const signed = await signUp(u, 'Moi Avenue, Nairobi');
    const did = signed.body.did as string;
    const shop = bearer(signed.body.token.access_token as string);
    const own = `/v1/sbg/agents/${encodeURIComponent(did)}`;
    const before = (await http().get(own).set(shop).expect(200)).body;
    const refused = await http().post(`${own}/address`).set(shop).send({ physicalAddress: 'Behind the blue kiosk' });
    expect([refused.status, refused.body.code, refused.body.params?.field]).toEqual([404, 'NOT_FOUND', 'physicalAddress']);
    const still = (await http().get(own).set(shop).expect(200)).body;
    expect([still.physicalAddress, still.location]).toEqual([before.physicalAddress, before.location]);
    // Not staff's to change, and not another shop's.
    await http().post(`${own}/address`).set(staff).send({ physicalAddress: 'Nakuru' }).expect(403);
    // Found: placed there — still from its address, so it moves with it.
    const moved = (await http().post(`${own}/address`).set(shop).send({ physicalAddress: 'Nakuru' }).expect(201)).body;
    expect([moved.physicalAddress, moved.locatedBy, moved.location]).toEqual(['Nakuru', 'address', { lat: -0.3031, lng: 36.08 }]);
    // Found to the street by the outside search: how precisely is kept.
    const street = await withStreetSearch({ lat: '-0.2827', lon: '36.0712' }, async () => (await http().post(`${own}/address`).set(shop).send({ physicalAddress: 'Kenyatta Avenue 22, Nakuru' }).expect(201)).body);
    expect([street.location, street.addressFoundTo]).toEqual([{ lat: -0.2827, lng: 36.0712 }, 'street']);
  });

  // 2026-12-10 (w6-hub round 3) — an approved shop's new address: it keeps working, and its country's staff look at it after the fact.
  it('an approved shop changing its address is listed for staff, from the address they last saw; looked at, it goes off the list, who in its history', async () => {
    const u = digits();
    const signed = await signUp(u, 'Moi Avenue, Nairobi');
    const did = signed.body.did as string;
    const shop = bearer(signed.body.token.access_token as string);
    const own = `/v1/sbg/agents/${encodeURIComponent(did)}`;
    await http().post(`${own}/location`).set(shop).send({ lat: -1.2833, lng: 36.8233 }).expect(201);
    await http().post(`${own}/submit-kyc`).set(shop).send({ idCopyRef: await paper(shop, 'kyc_id', did), tradingLicenceRef: await paper(shop, 'kyc_licence', did), shopPhotoRefs: [await paper(shop, 'shop', did)] }).expect(201);
    type Change = { kind: string; id: string; from?: string; to?: string; country: string; locatedBy: string };
    const listed = async () => ((await http().get('/v1/sbg/address-changes').set(staff).expect(200)).body.items as Change[]).find((c) => c.id === did);
    // Still joining: staff read its address with its papers; nothing is listed.
    await http().post(`${own}/address`).set(shop).send({ physicalAddress: 'Nairobi' }).expect(201);
    expect(await listed()).toBeUndefined();
    await http().post(`${own}/kyc-decision`).set(staff).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    await http().post(`${own}/address`).set(shop).send({ physicalAddress: 'Nakuru' }).expect(201);
    expect(await listed()).toMatchObject({ kind: 'shop', from: 'Nairobi', to: 'Nakuru', country: 'KE', locatedBy: 'pin' });
    // It keeps working: never a hold.
    expect((await http().get(own).set(shop).expect(200)).body.status).not.toBe('KYC_PENDING');
    // 2026-12-10 (w6-hub round 4) — from its row, staff ask it to drop its own pin: the one-tap pin notice in its bell, its words
    // speaking of the new address; staff's to ask, not the shop's.
    await http().post(`${own}/ask-pin`).set(shop).send({}).expect(403);
    expect((await http().post(`${own}/ask-pin`).set(staff).send({ by: 'Amina Otieno' }).expect(201)).body).toEqual({ did, asked: true });
    await new Promise((r) => setImmediate(r));
    const bell = (await http().get('/v1/sbg/notifications/inbox').set(shop).expect(200)).body.items as Array<{ kind: string; body?: string; link?: string }>;
    const pinNotice = bell.find((n) => n.kind === 'site_pin' && /address changed/.test(n.body ?? ''));
    expect(pinNotice).toMatchObject({ link: '/?go=pin' });
    expect(pinNotice?.body).not.toMatch(/approved/);
    expect((await listed()) as Change & { pinAskedAt?: string; pinnedAt?: string }).toMatchObject({ pinAskedAt: expect.any(String) });
    // 2026-12-10 (w6-hub round 5) — asked again within a day: refused, saying when it was last asked, in the reader's language; the
    // shop is not told twice.
    const askedAt = ((await listed()) as Change & { pinAskedAt: string }).pinAskedAt;
    const tooSoon = await http().post(`${own}/ask-pin`).set(staff).send({ by: 'Juma' });
    expect([tooSoon.body.code, tooSoon.body.detail, tooSoon.body.params?.askedAt]).toEqual(['INVALID_STATE', expect.stringMatching(/One of us asked this place for its own pin at .*: it can be asked again once a day has passed/), askedAt]);
    const inDutch = await http().post(`${own}/ask-pin`).set(staff).set('x-sbg-lang', 'nl').send({ by: 'Juma' });
    expect(inDutch.body.detail).toMatch(/^Een van ons vroeg deze plek om .* om zijn eigen pin/);
    await new Promise((r) => setImmediate(r));
    const bellAgain = (await http().get('/v1/sbg/notifications/inbox').set(shop).expect(200)).body.items as Array<{ kind: string }>;
    expect(bellAgain.filter((n) => n.kind === 'site_pin')).toHaveLength(bell.filter((n) => n.kind === 'site_pin').length);
    // 2026-12-10 (w6-hub round 5) — what staff are told of it: one row, for vetting staff of Kenya, on Joining the network.
    const toldOf = () => app.get(StaffNoticeService).waiting().filter((i) => i.id.startsWith(`address:shop:${did}:`));
    expect(toldOf()).toEqual([expect.objectContaining({ id: expect.not.stringMatching(/:pinned$/), area: 'vetting', countries: ['KE'], screen: 'approvals', group: 'joining' })]);
    // It drops its own pin at its new door: the row says so, and asking again is refused.
    await http().post(`${own}/location`).set(shop).send({ lat: -0.3031, lng: 36.08 }).expect(201);
    expect((await listed()) as Change & { pinnedAt?: string }).toMatchObject({ pinnedAt: expect.any(String) });
    // Dropped after one of us asked: the same one row, new to staff, so the next hourly notice tells it — quietly, never at once.
    expect(toldOf()).toEqual([expect.objectContaining({ id: expect.stringMatching(/:pinned$/), area: 'vetting', countries: ['KE'], group: 'joining' })]);
    const pinnedSince = await http().post(`${own}/ask-pin`).set(staff).send({ by: 'Juma' });
    expect([pinnedSince.body.code, pinnedSince.body.detail]).toEqual(['INVALID_STATE', expect.stringMatching(/dropped its own pin after its address changed/)]);
    // Staff's to look at, not the shop's.
    await http().post(`${own}/address-seen`).set(shop).send({}).expect(403);
    await http().post(`${own}/address-seen`).set(staff).send({ by: 'Amina Otieno' }).expect(201);
    expect(await listed()).toBeUndefined();
    const again = await http().post(`${own}/address-seen`).set(staff).send({ by: 'Juma' });
    expect(again.body.code).toBe('INVALID_STATE');
    // Nothing waits any more: no pin to ask for either.
    expect((await http().post(`${own}/ask-pin`).set(staff).send({ by: 'Juma' })).body.code).toBe('INVALID_STATE');
    const history = (await http().get(`${own}/staff-history`).set(staff).expect(200)).body.items as Array<{ act: string; by?: string; address?: string; previous?: string }>;
    expect(history.slice(0, 3)).toEqual([
      expect.objectContaining({ act: 'addressSeen', by: 'Amina Otieno', address: 'Nakuru' }),
      expect.objectContaining({ act: 'pinAsked', by: 'Amina Otieno', address: 'Nakuru' }),
      expect.objectContaining({ act: 'addressChanged', address: 'Nakuru', previous: 'Nairobi' }),
    ]);
    expect(history[2].by).toBeUndefined();
  });

  // 2026-12-09 (w6-hub round 2) — a hub signing itself up takes the shop's address-alone path, under the same hold.
  describe('a hub that signs itself up from its typed address', () => {
    async function hubSignUp(u: string, address: string, proved = false) {
      const phone = `+2547${u}6`;
      if (!proved) {
        const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
        await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
      }
      return http()
        .post('/v1/sbg/auth/signup')
        .send({ ...AGREED, role: 'mdp', email: `ghala.${u}@depot.example`, password: 'mabati-na-misumari-4', phone, profile: { mdp: { name: `Ghala Anwani ${u}`, zones: [`HA${u}`], country: 'KE', address } } });
    }

    it('is refused with nothing written where no search finds it; placed, it asks for its pin with its papers and is approved only once it has dropped it', async () => {
      const u = digits();
      const refused = await hubSignUp(u, 'Behind the blue kiosk');
      expect([refused.status, refused.body.code, refused.body.params?.field]).toEqual([404, 'NOT_FOUND', 'address']);
      const signed = await hubSignUp(u, 'Moi Avenue, Nairobi', true);
      expect(signed.status).toBe(201);
      const hub = bearer(signed.body.token.access_token as string);
      const mine = ((await http().get('/v1/sbg/mdps').set(hub).expect(200)).body as Array<{ did: string; mdpId: string; locatedBy?: string; address?: string }>).find((m) => m.did === signed.body.did)!;
      expect([mine.locatedBy, mine.address]).toEqual(['address', 'Moi Avenue, Nairobi']);

      // Its papers: one notice, opening its pin in one tap.
      const papers = { idCopyRef: await paper(hub, 'kyc_id', u), licenceRef: await paper(hub, 'kyc_licence', u), photoRefs: [await paper(hub, 'shop', u)] };
      await http().post(`/v1/sbg/mdps/${mine.mdpId}/papers`).set(hub).send(papers).expect(201);
      await new Promise((r) => setImmediate(r));
      const bell = (await http().get('/v1/sbg/notifications/inbox').set(hub).expect(200)).body.items as Array<{ kind: string; link?: string }>;
      expect(bell.filter((n) => n.kind === 'site_pin')).toEqual([expect.objectContaining({ link: '/?go=pin' })]);

      // Staff see it placed from its address; approval waits for its own pin, with nothing written.
      const queued = async () => ((await http().get('/v1/sbg/hub-papers').set(staff).expect(200)).body as Array<{ mdpId: string; locatedBy?: string; addressFoundTo?: string; pinFromAddressKm?: number }>).find((r) => r.mdpId === mine.mdpId);
      expect((await queued())?.locatedBy).toBe('address');
      const held = await http().post(`/v1/sbg/mdps/${mine.mdpId}/papers-decision`).set(staff).send({ approve: true });
      expect([held.body.code, held.body.params?.field]).toEqual(['APPROVAL_BLOCKED', 'location']);
      expect((await queued())?.locatedBy).toBe('address');

      // Its pin is its own word: not staff's.
      await http().post(`/v1/sbg/mdps/${mine.mdpId}/location`).set(staff).send({ lat: -1.2676, lng: 36.8108 }).expect(403);
      expect((await http().post(`/v1/sbg/mdps/${mine.mdpId}/location`).set(hub).send({ lat: -1.2676, lng: 36.8108 }).expect(201)).body.locatedBy).toBe('pin');
      // Found to its town only: said so, never as a distance.
      expect(await queued()).toMatchObject({ locatedBy: 'pin', addressFoundTo: 'town' });
      expect((await queued())?.pinFromAddressKm).toBeUndefined();
      expect((await http().post(`/v1/sbg/mdps/${mine.mdpId}/papers-decision`).set(staff).send({ approve: true }).expect(201)).body.vetting.state).toBe('approved');

      // 2026-12-10 (w6-hub round 3) — it changes its typed address as a shop does: the same search, the same refusal, its own word.
      const at = `/v1/sbg/mdps/${mine.mdpId}`;
      const notFound = await http().post(`${at}/address`).set(hub).send({ physicalAddress: 'Behind the blue kiosk' });
      expect([notFound.status, notFound.body.code, notFound.body.params?.field]).toEqual([404, 'NOT_FOUND', 'address']);
      await http().post(`${at}/address`).set(staff).send({ physicalAddress: 'Nakuru' }).expect(403);
      const moved = (await http().post(`${at}/address`).set(hub).send({ physicalAddress: 'Nakuru' }).expect(201)).body;
      // Its own pin stays: the new address is placed beside it.
      expect([moved.address, moved.locatedBy, moved.location, moved.addressPlace]).toEqual(['Nakuru', 'pin', { lat: -1.2676, lng: 36.8108 }, { lat: -0.3031, lng: 36.08 }]);
      // Approved: listed for its country's staff, and it keeps working.
      const change = ((await http().get('/v1/sbg/address-changes').set(staff).expect(200)).body.items as Array<{ kind: string; id: string; from?: string; to?: string }>).find((c) => c.id === mine.mdpId);
      expect(change).toMatchObject({ kind: 'hub', from: 'Moi Avenue, Nairobi', to: 'Nakuru' });
      // 2026-12-10 (w6-hub round 4) — its pin was dropped before the change: staff may ask for it at the new door, the hub may not ask itself.
      await http().post(`${at}/ask-pin`).set(hub).send({}).expect(403);
      expect((await http().post(`${at}/ask-pin`).set(staff).send({ by: 'Amina Otieno' }).expect(201)).body).toEqual({ mdpId: mine.mdpId, asked: true });
      await new Promise((r) => setImmediate(r));
      const hubBell = (await http().get('/v1/sbg/notifications/inbox').set(hub).expect(200)).body.items as Array<{ kind: string; body?: string; link?: string }>;
      expect(hubBell.find((n) => n.kind === 'site_pin' && /hub’s address changed/.test(n.body ?? ''))).toMatchObject({ link: '/?go=pin' });
      await http().post(`${at}/address-seen`).set(hub).send({}).expect(403);
      await http().post(`${at}/address-seen`).set(staff).send({ by: 'Amina Otieno' }).expect(201);
      expect(((await http().get('/v1/sbg/address-changes').set(staff).expect(200)).body.items as Array<{ id: string }>).some((c) => c.id === mine.mdpId)).toBe(false);
      expect((await http().get(`${at}/staff-history`).set(staff).expect(200)).body.items[0]).toMatchObject({ act: 'addressSeen', by: 'Amina Otieno', address: 'Nakuru' });

      // 2026-12-13 — the town it stands in, changed with its address by its own route: said with its name on a parcel's way, so its
      // staff look at it as at an address, said with its town before and now. Cleared, it is refused with nothing written.
      const town0 = moved.town as string;
      expect(town0).toBeTruthy();
      const empty = await http().post(`${at}/address`).set(hub).send({ physicalAddress: 'Nakuru', town: '  ' });
      expect([empty.status, empty.body.params?.field]).toEqual([400, 'town']);
      const retowned = (await http().post(`${at}/address`).set(hub).send({ physicalAddress: 'Nakuru', town: ' Nakuru  Town ' }).expect(201)).body;
      expect(retowned.town).toBe('Nakuru Town');
      const townChange = ((await http().get('/v1/sbg/address-changes').set(staff).expect(200)).body.items as Array<{ id: string; from?: string; to?: string }>).find((c) => c.id === mine.mdpId);
      expect(townChange).toMatchObject({ from: `Nakuru · ${town0}`, to: 'Nakuru · Nakuru Town' });
    });
  });
});
