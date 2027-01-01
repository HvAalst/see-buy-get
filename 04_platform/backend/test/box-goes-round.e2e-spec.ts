import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { allTheSame, joiningAt } from './let-in';
import { MAIL_SENDER, OutgoingMail } from '../src/foundation/mail/mail.types';
import { OutgoingSms, SMS_SENDER } from '../src/foundation/sms/sms.types';
import { totpCode, totpStep } from '../src/foundation/auth/totp';
import { pdfDataUrl } from '../src/foundation/entity/company.test-util';
import { AGREED } from './agreed';

/**
 * 2026-12-31 — A BOX GOES ROUND, AS LIVE (the owner: "yes, start the rehearsal and repair what you find"; the mystery box plan). One box
 * sold in a chat walks the whole chain through the doors the apps use: ordered on the seller's link → handed in at a home that plays shop →
 * a rider by bike → a hub → another rider → the shop it is collected at → the four digits. In the Netherlands, open to testers only, on a
 * server with the live rules (GLOS_ENV=production), with every sign-in code made by staff in the console: not one text is sent.
 *
 * Nothing is moved by hand here. sale.e2e-spec.ts puts its parcel on the last shelf itself; this file is what stands between.
 */
describe('a box sold in a chat goes round, as live, in a country open to testers only', () => {
  const before = { ...process.env };
  const texts: OutgoingSms[] = [];
  const mails: OutgoingMail[] = [];
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const secret = () => randomBytes(32).toString('hex');
  const CLIENT_SECRET = secret();
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  type Auth = { authorization: string };

  /** The answer, or a failure that says which call it was and what the server said: this file is read when it breaks. */
  const must = async (call: request.Test, status = 201): Promise<any> => {
    const r = await call;
    const asked = (r as unknown as { request: { method: string; url: string } }).request;
    if (r.status !== status) throw new Error(`${asked.method} ${asked.url.replace(/^https?:\/\/[^/]+/, '')} answered ${r.status}, wanted ${status}: ${JSON.stringify(r.body).slice(0, 700)}`);
    return r.body;
  };

  beforeAll(async () => {
    Object.assign(process.env, {
      GLOS_ENV: 'production',
      GLOS_CLIENT_SECRET: CLIENT_SECRET,
      GLOS_AUTH_SECRET: secret(),
      GLOS_VAULT_KEY: secret(),
      GLOS_PHONE_PEPPER: secret(),
      GLOS_IDENTITY_PEPPER: secret(),
      GLOS_FUNDING_SECRET: secret(),
      GLOS_LABEL_KEY: secret(),
      GLOS_DISCLOSURE_KEY: secret(),
      GLOS_VAPID_PRIVATE: secret(),
      SBG_CONSOLE_URL: 'https://console.box-rehearsal.org',
    });
    // Loaded only now: whatever the server reads from its environment as it starts, it reads as a live one.
    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_SENDER)
      .useValue({ send: async (sms: OutgoingSms) => void texts.push(sms) })
      .overrideProvider(MAIL_SENDER)
      .useValue({ send: async (mail: OutgoingMail) => void mails.push(mail) })
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
  }, 60_000);

  afterAll(async () => {
    await app?.close();
    process.env = { ...before };
  });

  const mailTo = (address: string, template: string) => [...mails].reverse().find((m) => m.to.address === address && m.template === template);
  let shots = 0;
  /** Somebody takes a picture in their app: a real picture file, never the same twice. */
  const photograph = async (who: Auth, kind: string) => {
    shots += 1;
    const dataUrl = `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind} ${shots}`)]).toString('base64')}`;
    return (await must(http().post('/v1/sbg/media').set(who).send({ kind, dataUrl }))).mediaId as string;
  };
  const inbox = async (who: Auth) => (await must(http().get('/v1/sbg/notifications/inbox').set(who), 200)).items as Array<{ kind: string; title: string; body: string; link?: string }>;

  /* ----------------------------------------------------------- staff, and the country -- */

  const authenticator = new Map<string, string>();
  const staffSignIn = async (email: string, password: string): Promise<Auth> => {
    const login = (code?: string) => http().post('/v1/sbg/operators/login').send({ email, password, ...(code ? { code } : {}) });
    if (!authenticator.has(email)) authenticator.set(email, (await must(login())).setup.secret as string);
    return bearer((await must(login(totpCode(authenticator.get(email)!, totpStep())))).token.access_token as string);
  };
  let amina: Auth;
  let brian: Auth;
  let nl = '';

  it('1 · two of our staff, the Dutch company with its papers, and the Netherlands open to testers only', async () => {
    const setupKey = bearer((await must(http().post('/v1/auth/token').send({ role: 'operator', clientSecret: CLIENT_SECRET }))).access_token as string);
    const first = { email: 'amina@staff.box-rehearsal.org', name: 'Amina Otieno' };
    const made = await must(http().post('/v1/sbg/operators').set(setupKey).send(first));
    amina = await staffSignIn(first.email, made.temporaryPassword);
    const second = { email: 'brian@staff.box-rehearsal.org', name: 'Brian Kamau', roles: ['support', 'vetting', 'money', 'admin'] };
    const asked = await must(http().post('/v1/sbg/operators/proposals').set(amina).send(second));
    await must(http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(setupKey));
    const token = JSON.stringify(mailTo(second.email, 'staff-account-welcome')).match(/#welcome=([A-Za-z0-9_-]+)/)?.[1];
    // The six digits the link asks for are not in the email: Amina reads them in the console, and tells Brian.
    const code = (await must(http().get('/v1/sbg/operators').set(amina), 200)).items.find((a: { email: string }) => a.email === second.email).joinCode as string;
    expect(code).toMatch(/^\d{6}$/);
    await must(http().post('/v1/sbg/operators/welcome').send({ token, code, signedAs: second.name, password: 'brian-chose-this-himself-9' }));
    brian = await staffSignIn(second.email, 'brian-chose-this-himself-9');

    nl = (await must(http().post('/v1/sbg/entities').set(amina).send({ kind: 'sister', jurisdiction: 'NL', name: 'SeeBuyGet Nederland' }))).entityId;
    const missing = async () => ((await must(http().get(`/v1/sbg/entities/${nl}/record`).set(amina), 200)).readiness.items as Array<{ key: string; met: boolean }>).filter((i) => !i.met).map((i) => i.key);
    const obligations = (await missing()).filter((k) => k.startsWith('obligation:')).map((k) => k.slice('obligation:'.length));
    await must(
      http()
        .post(`/v1/sbg/entities/${nl}/record`)
        .set(amina)
        .send({
          legalName: 'SeeBuyGet Nederland B.V.',
          legalForm: 'private_limited',
          registrationNumber: '12345678',
          registeredAddress: { line1: 'Stationsplein 1', city: 'Amersfoort', country: 'NL' },
          representatives: [{ name: 'Grace Wanjiku', role: 'Managing director', signing: 'alone' }],
          beneficialOwners: [{ name: 'SeeBuyGet Group', sharePct: 100 }],
          taxRegistrations: [{ kind: 'vat', number: 'NL123456782B90' }],
          bankAccounts: [{ bankName: 'ABN AMRO', accountName: 'SeeBuyGet Nederland B.V.', accountNumber: 'NL91ABNA0417164300', currency: 'EUR', purpose: 'payouts' }],
          obligations: obligations.map((key) => ({ key, reference: `REF-${key}` })),
        }),
    );
    const papers: Array<[string, string?]> = [['certificate_of_incorporation'], ['tax_registration_certificate'], ['bank_confirmation'], ...obligations.map((key): [string, string] => ['obligation_registration', key])];
    for (const [kind, relatesTo] of papers) {
      const put = await must(http().post(`/v1/sbg/entities/${nl}/documents`).set(amina).send({ kind, title: kind.replace(/_/g, ' '), ...(relatesTo ? { relatesTo } : {}), dataUrl: pdfDataUrl(`box:${kind}:${relatesTo ?? ''}`) }));
      await must(http().post(`/v1/sbg/entities/${nl}/documents/${put.documentId}/verify`).set(brian).send({}));
    }
    const law = { source: 'The law of the country, as the lawyer read it (rehearsal)' };
    await must(http().post('/v1/sbg/country-checklists/NL/unclaimed_goods/tick').set(amina).send({ value: { keptDays: 30, notice: 'app', after: 'charity', shopDoes: 'to_hub' }, ...law }));
    await must(http().post('/v1/sbg/country-checklists/NL/criminal_record/tick').set(amina).send({ value: { asked: [] }, ...law }));
    for (const item of ['unclaimed_goods', 'criminal_record']) await must(http().post(`/v1/sbg/country-checklists/NL/${item}/confirm`).set(brian).send({}));
    const admin = await must(http().post(`/v1/sbg/entities/${nl}/admins`).set(amina).send({ email: 'wanjiru@nl.box-rehearsal.org', name: 'Wanjiru Kamau' }));
    const wanjiru = bearer((await must(http().post('/v1/sbg/entities/admins/login').send({ email: 'wanjiru@nl.box-rehearsal.org', password: admin.temporaryPassword ?? admin.password }))).token.access_token as string);
    await must(
      http()
        .post(`/v1/sbg/entities/${nl}/contact`)
        .set(wanjiru)
        .send({ contactName: 'Front desk', phone: '+31331234567', deskPhone: '+31331234568', address: 'Stationsplein 1, Amersfoort', visitDays: ['mon', 'tue'], visitFrom: '09:00', visitTo: '16:00', visitorsPerHour: 6 }),
    );
    const draft = await must(http().get('/v1/sbg/documents/terms/draft?country=NL').set(amina), 200);
    await must(http().post('/v1/sbg/documents/terms/versions').set(amina).send({ country: 'NL', title: draft.title, body: draft.body, changeNote: draft.changeNote, askAgain: true }));
    expect(await missing()).toEqual([]);

    // Kept to its testers with nobody on the list is refused: nobody at all could use the apps there.
    const nobody = await http().post('/v1/sbg/presence/NL').set(amina).send({ level: 'established', testersOnly: true, note: 'The mystery box' });
    expect([nobody.status, nobody.body.code]).toEqual([400, 'INVALID_STATE']);
    await must(http().post('/v1/sbg/presence/NL/testers').set(amina).send({ phone: '+31600000001', name: 'Amina', role: 'staff' }));
    await must(http().post('/v1/sbg/presence/NL').set(amina).send({ level: 'established', testersOnly: true, note: 'The mystery box' }));
    const proposal = ((await must(http().get('/v1/sbg/presence/proposals').set(brian), 200)).items as Array<{ proposalId: string; jurisdiction: string }>).find((p) => p.jurisdiction === 'NL')!;
    await must(http().post(`/v1/sbg/presence/proposals/${proposal.proposalId}/approve`).set(brian).send({}));
    expect(await must(http().get('/v1/sbg/presence/NL').set(amina), 200)).toMatchObject({ level: 'established', testersOnly: true });

    // The country's zones: the map proposed for the Netherlands, as it is. A hub serves the zone its pin stands in.
    await must(http().post(`/v1/sbg/entities/${nl}/zones/proposal`).set(amina).send({}));
    await must(http().post(`/v1/sbg/entities/${nl}/zones/draft/publish`).set(amina).send({}));
  }, 60_000);

  /* ----------------------------------------------------------------- the family -- */

  const PIN = '48261';
  const AGREED_NL = { agreement: { versions: { ...AGREED.agreement.versions, 'terms@NL': 1 } } };
  /** Staff put a number on the test list and make its sign-in code; the tester types it where the app asks for the code of a text. */
  const aTester = async (phone: string, name: string, role: string) => {
    const listed = await must(http().post('/v1/sbg/presence/NL/testers').set(amina).send({ phone, name, role }));
    const { code } = await must(http().post(`/v1/sbg/presence/NL/testers/${listed.phoneHash}/code`).set(amina).send({}));
    return code as string;
  };
  /** …and the number confirmed with it in the app they sign up in: asked for as any code is, and nothing is texted. */
  const confirms = async (phone: string, code: string) => {
    expect(await must(http().post('/v1/sbg/auth/phone/request').send({ phone }))).toEqual({ sent: true });
    await must(http().post('/v1/sbg/auth/phone/verify').send({ phone, code }));
  };
  /** A person with a phone, a PIN and a recovery email: how a seller and a rider sign in. */
  const aPerson = async (phone: string, name: string, role: string) => {
    await confirms(phone, await aTester(phone, name, role));
    const email = `${name.toLowerCase().replace(/[^a-z]+/g, '-')}@family.box-rehearsal.org`;
    await must(http().post('/v1/sbg/identity/email/request').send({ email }));
    const emailCode = mailTo(email, 'email-code')?.subject.match(/^(\d{6}) /)?.[1] ?? '';
    const enrolled = await must(http().post('/v1/sbg/identity/enroll').send({ ...AGREED_NL, phone, pin: PIN, email, emailCode }));
    return { phone, name, device: enrolled.device as string, auth: bearer(enrolled.token.access_token as string) };
  };
  const signsDeclaration = async (who: Auth) => {
    const d = await must(http().get('/v1/sbg/declarations/mine').set(who), 200);
    await must(http().post('/v1/sbg/declarations/mine/sign').set(who).send({ version: d.version, confirmed: d.lines.map((_: string, i: number) => i) }));
  };
  const HOURS = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, { open: '09:00', close: '20:00' }]));

  interface Home {
    name: string;
    did: string;
    auth: Auth;
    at: { lat: number; lng: number };
  }
  /** A home that plays shop, as the front page signs it up in the Netherlands: a pin, an address with a postcode, no area typed. */
  const aShop = async (name: string, phone: string, postcode: string, street: string, town: string, at: { lat: number; lng: number }): Promise<Home> => {
    await confirms(phone, await aTester(phone, name, 'shop'));
    const slug = name.toLowerCase().replace(/[^a-z]+/g, '-');
    const account = await must(
      http()
        .post('/v1/sbg/auth/signup')
        .send({
          ...AGREED_NL,
          role: 'pudo',
          email: `${slug}@shops.box-rehearsal.org`,
          password: `${slug}-keeps-this-7`,
          phone,
          profile: {
            agent: {
              shopName: name, fullName: `${name} Keeper`, nationalId: `NL-${phone.slice(-7)}`, mobile: phone, deviceImei: `web-${slug}`, country: 'NL',
              zone: postcode.slice(0, 4), landmark: 'Pin dropped on the map', location: at, physicalAddress: `${street}, ${postcode}, ${town}`,
              shelf: { rows: 4, cols: 5 }, openingHours: HOURS, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `KVK-${phone.slice(-8)}` },
            },
          },
        }),
    );
    const did = account.did as string;
    const auth = bearer(account.token.access_token as string);
    const own = `/v1/sbg/agents/${encodeURIComponent(did)}`;
    const details = await must(http().get(`/v1/sbg/self-billing/shop/${encodeURIComponent(did)}`).set(auth), 200);
    if (details.details?.needed) await must(http().post(`/v1/sbg/self-billing/shop/${encodeURIComponent(did)}/details`).set(auth).send({ vatNumber: '' }));
    await must(http().post(`${own}/submit-kyc`).set(auth).send({ idCopyRef: await photograph(auth, 'kyc_id'), tradingLicenceRef: await photograph(auth, 'kyc_licence'), shopPhotoRefs: [await photograph(auth, 'shop')] }));
    await must(http().post(joiningAt('shop', did)).set(amina).send(allTheSame(phone.slice(-7))), 200);
    await signsDeclaration(auth);
    const asked = await must(http().post(`${own}/top-up`).set(auth).send({ amount: 90 }));
    await must(http().post(`/v1/rails/funding/${asked.fundingId}/confirm`).set(amina).send({ providerRef: `STMT-${asked.reference}`, amount: 90 }));
    expect(await must(http().get(`${own}/can-transact`).set(auth), 200)).toMatchObject({ canTransact: true });
    return { name, did, auth, at };
  };
  interface Hub extends Home {
    mdpId: string;
  }
  /** A home that plays hub, as the front page signs it up: in the Netherlands the area is the first part of its postcode. */
  const aHub = async (name: string, phone: string, postcode: string, street: string, town: string, at: { lat: number; lng: number }): Promise<Hub> => {
    await confirms(phone, await aTester(phone, name, 'hub'));
    const slug = name.toLowerCase().replace(/[^a-z]+/g, '-');
    const account = await must(
      http()
        .post('/v1/sbg/auth/signup')
        .send({ ...AGREED_NL, role: 'mdp', email: `${slug}@hubs.box-rehearsal.org`, password: `${slug}-keeps-this-7`, phone, profile: { mdp: { name, zones: [postcode.slice(0, 4)], town, country: 'NL', location: at, address: `${street}, ${postcode}, ${town}`, bagPlaces: 4, sortPerDay: 20 } } }),
    );
    const auth = bearer(account.token.access_token as string);
    const row = ((await must(http().get('/v1/sbg/mdps').set(auth), 200)) as Array<{ did: string; mdpId: string; zones: string[] }>).find((m) => m.did === account.did)!;
    const details = await must(http().get(`/v1/sbg/self-billing/hub/${row.mdpId}`).set(auth), 200);
    if (details.details?.needed) await must(http().post(`/v1/sbg/self-billing/hub/${row.mdpId}/details`).set(auth).send({ vatNumber: '' }));
    await must(http().post(`/v1/sbg/mdps/${row.mdpId}/papers`).set(auth).send({ idCopyRef: await photograph(auth, 'kyc_id'), licenceRef: await photograph(auth, 'kyc_licence'), photoRefs: [await photograph(auth, 'shop')] }));
    await must(http().post(joiningAt('hub', row.mdpId)).set(amina).send(allTheSame()), 200);
    await signsDeclaration(auth);
    return { name, did: account.did, mdpId: row.mdpId, auth, at };
  };
  interface Rider {
    name: string;
    did: string;
    auth: Auth;
    vehicleId?: string;
  }
  /** Somebody on their own bike. */
  const aRider = async (name: string, phone: string): Promise<Rider> => {
    const person = await aPerson(phone, name, 'driver');
    const made = await must(
      http()
        .post('/v1/sbg/drivers/signups')
        .set(person.auth)
        .send({ phone, profile: { driver: { displayName: name, fullName: `${name} Rider`, nationalId: `NL-${phone.slice(-7)}`, mobile: phone, licenceClasses: ['bike'], jurisdiction: 'NL', homeZone: 'Amersfoort' }, vehicle: { plate: `FIETS ${name}`, vehicleClass: 'bike', energy: 'pedal' } } }),
    );
    const session = await must(http().post('/v1/sbg/drivers/session').send({ phone, pin: PIN, device: person.device }));
    const auth = bearer(session.token.access_token as string);
    await signsDeclaration(auth);
    return { name, did: made.did, auth };
  };

  const NOOR_PHONE = '+31612000001';
  const LOTTE_PHONE = '+31612000002';
  let noor: { auth: Auth; vendorId: string; phone: string };
  let bakker: Home;
  let devries: Home;
  let hub: Hub;
  let daan: Rider;
  let mila: Rider;

  it('2 · everybody signs up with a code from our staff: a seller, two homes that play shop, one that plays hub, two riders', async () => {
    const person = await aPerson(NOOR_PHONE, 'Noor', 'store');
    const signed = await must(http().post('/v1/sbg/vendors/signups').set(person.auth).send({ ...AGREED_NL, phone: NOOR_PHONE, name: 'Noor Cadeaus', country: 'NL' }));
    const back = await must(http().post('/v1/sbg/identity/login').send({ phone: NOOR_PHONE, pin: PIN, device: person.device }));
    const store = await must(http().post('/v1/sbg/identity/switch').set(bearer(back.token.access_token)).send({ role: 'vendor' }));
    noor = { auth: bearer((store.token ?? store).access_token), vendorId: signed.vendorId, phone: NOOR_PHONE };
    await must(http().put('/v1/sbg/seller/me/pay-way').set(noor.auth).send({ payTo: 'NL91ABNA0417164300' }), 200);
    const photoRef = await photograph(noor.auth, 'kyc_id');
    await must(http().post('/v1/sbg/seller/me/id-photo').set(noor.auth).send({ photoRef }), 200);
    await must(http().post(`/v1/sbg/sellers/${noor.vendorId}/id-photo-decision`).set(amina).send({ photoRef, ok: true }), 200);

    bakker = await aShop('Bij Bakker', '+31612000011', '3811 AB', 'Langestraat 10', 'Amersfoort', { lat: 52.1561, lng: 5.3878 });
    devries = await aShop('Bij De Vries', '+31612000012', '3823 CD', 'Zeldertsedreef 20', 'Amersfoort', { lat: 52.2, lng: 5.38 });
    hub = await aHub('Sorteerplek Smit', '+31612000013', '3817 EF', 'Leusderweg 30', 'Amersfoort', { lat: 52.145, lng: 5.383 });
    daan = await aRider('Daan', '+31612000021');
    mila = await aRider('Mila', '+31612000022');
    expect(texts).toEqual([]);
  }, 120_000);

  /* ----------------------------------------------------------------- the way of a box -- */

  interface Box {
    orderId: string;
    parcelId: string;
    /** The buyer's: the link, and what their phone keeps of their order. */
    code: string;
    session: string;
    trackingKey: string;
    /** The bag it is in now. */
    bag: string;
  }
  const links = (path: string, body: Record<string, unknown>) => http().post(`/v1/sbg/order-links/${path}`).send(body);
  const mine = (b: Box) => must(links('mine', { code: b.code, session: b.session }), 200);
  const told = async (who: Auth, kind: string) => (await inbox(who)).filter((n) => n.kind === kind).map((n) => [n.title, n.body, n.link]);
  const track = (b: Box) => must(http().get(`/v1/sbg/track/${b.trackingKey}`), 200);

  /** Noor makes a link for a box; Lotte opens it in the chat, chooses a shop, and types the code our staff gave her. */
  const isOrdered = async (to: Home, otp: string): Promise<Box> => {
    const link = await must(
      http().post('/v1/sbg/seller/me/links').set(noor.auth).send({ what: 'A box with a surprise', photoRef: await photograph(noor.auth, 'goods'), price: 10, size: 'S', pieces: 1, deliveryBy: 'buyer', lookFirst: true, dropOffDid: bakker.did, days: 7, nothingForbidden: true }),
    );
    expect(await must(links('look', { code: link.code }), 200)).toMatchObject({ seller: 'Noor Cadeaus', country: 'NL', state: 'open' });
    const price = await must(links('price', { code: link.code, shopDid: to.did }), 200);
    const placed = await must(links('place', { code: link.code, phone: LOTTE_PHONE, otp, name: 'Lotte', shopDid: to.did, total: price.total }), 200);
    return { orderId: placed.order.orderId, parcelId: placed.order.parcelId, code: link.code, session: placed.session, trackingKey: '', bag: '' };
  };

  /** Handed in at a home that plays shop, put in the bag its screen says, and the bag closed with a photo. */
  const isHandedIn = async (b: Box, shop: Home) => {
    await must(http().get(`/v1/sbg/parcels/${b.parcelId}/intake-preview`).set(shop.auth), 200);
    const taken = await must(http().post(`/v1/sbg/parcels/${b.parcelId}/intake`).set(shop.auth).send({ dropoffPhotoRef: await photograph(shop.auth, 'dropoff'), takeInSeconds: 20, entry: 'scanned' }));
    b.trackingKey = taken.trackingKey;
    const plan = await must(http().get(`/v1/sbg/agents/${shop.did}/bag-plan`).set(shop.auth), 200);
    const group = (plan.groups as Array<{ key: string; label: string; parcelIds: string[] }>).find((g) => g.parcelIds.includes(b.parcelId))!;
    const bag = await must(http().post(`/v1/sbg/agents/${shop.did}/totes`).set(shop.auth).send({ destZone: group.key }));
    await must(http().post(`/v1/sbg/agents/${shop.did}/totes/${bag.code}/fill`).set(shop.auth).send({ parcelId: b.parcelId }));
    await must(http().post(`/v1/sbg/agents/${shop.did}/totes/${bag.code}/seal`).set(shop.auth).send({ closure: { photoRef: await photograph(shop.auth, 'seal') } }));
    b.bag = bag.code;
    return { taken, group };
  };

  /** On shift, on their own bike, standing somewhere: the check of the bike and what their invoices carry come first. */
  const onShift = new Set<string>();
  const stands = async (r: Rider, at: { lat: number; lng: number }) => {
    const own = `/v1/sbg/fleet/drivers/${encodeURIComponent(r.did)}`;
    if (!onShift.has(r.did)) {
      const vehicleId = (await must(http().get(`${own}/vehicles`).set(r.auth), 200)).vehicles[0].vehicleId as string;
      await must(http().get(`${own}/vehicle-check`).query({ vehicleId }).set(r.auth), 200);
      const bill = `/v1/sbg/self-billing/courier/${encodeURIComponent(r.did)}`;
      if ((await must(http().get(bill).set(r.auth), 200)).details?.needed) await must(http().post(`${bill}/details`).set(r.auth).send({ address: 'Kerkstraat 1, 3811 AA Amersfoort', vatNumber: '' }));
      await must(http().post(`${own}/start-session`).set(r.auth).send({ vehicleId, pin: PIN }));
      onShift.add(r.did);
    }
    await must(http().post(`${own}/locate`).set(r.auth).send({ ...at, accuracyM: 12, ageS: 1 }));
    return own;
  };
  /** The bag is offered to a rider standing near it, claimed, and taken aboard with the code on the screen of whoever has it. */
  const rides = async (b: Box, r: Rider, from: Home) => {
    const own = await stands(r, from.at);
    type Offered = { offerId: string; ref: string; earn: number; pickupLabel: string; destLabel: string };
    const asked = ((await must(http().get(`${own}/offers`).set(r.auth), 200)) as Offered[]).find((o) => o.ref === b.bag);
    // Asked on their phone; or, asked something else less than ten minutes ago, found with "Loads near me".
    const offer = asked ?? ((await must(http().post(`${own}/suggest-nearby`).set(r.auth).send({ at: from.at, radiusKm: 5 }))).offers as Offered[]).find((o) => o.ref === b.bag);
    if (!offer) throw new Error(`${r.name} is not offered ${b.bag} at ${from.name}`);
    await must(http().post(`/v1/sbg/dispatch/offers/${offer.offerId}/claim`).set(r.auth));
    const shown = await must(http().get(`/v1/sbg/totes/${b.bag}/sticker`).set(from.auth), 200);
    await must(http().post(`/v1/sbg/totes/${b.bag}/load`).set(r.auth).send({ bagQr: shown.qr, take: { photoRef: await photograph(r.auth, 'seal'), asClosed: true }, position: { ...from.at, accuracyM: 12 } }));
    return offer;
  };
  /** The hub takes the bag in with the code on the rider's phone, sorts the box into the bag for its next stop, and closes that. */
  const isSorted = async (b: Box, at: Hub, by: Rider) => {
    const shown = await must(http().get(`/v1/sbg/totes/${b.bag}/sticker`).set(by.auth), 200);
    expect(await must(http().post(`/v1/sbg/mdps/${at.mdpId}/drop-bag`).set(at.auth).send({ code: b.bag, bagQr: shown.qr, receipt: { photoRef: await photograph(at.auth, 'seal'), asClosed: true } }))).toMatchObject({ emptied: [b.parcelId] });
    const sorted = await must(http().post(`/v1/sbg/mdps/${at.mdpId}/sort`).set(at.auth).send({ parcelId: b.parcelId }));
    await must(http().post(`/v1/sbg/totes/${sorted.toteCode}/close`).set(at.auth).send({ photoRef: await photograph(at.auth, 'seal'), observedAt: new Date().toISOString() }));
    b.bag = sorted.toteCode;
    return sorted.nextDestination as { type: string; id: string; label: string };
  };
  const isOnTheShelf = async (b: Box, shop: Home, by: Rider) => {
    const shown = await must(http().get(`/v1/sbg/totes/${b.bag}/sticker`).set(by.auth), 200);
    return must(http().post(`/v1/sbg/agents/${shop.did}/receive-bag`).set(shop.auth).send({ code: b.bag, bagQr: shown.qr, receipt: { photoRef: await photograph(shop.auth, 'seal'), asClosed: true } }));
  };
  /** At the counter: the four digits on the buyer's phone, a look at it, the money straight to the seller, and it is theirs. */
  const isCollected = async (b: Box, shop: Home) => {
    const { code: otp } = await mine(b);
    expect(otp).toMatch(/^\d{4}$/);
    expect(await must(http().post(`/v1/sbg/sales/at/${b.parcelId}/code`).set(shop.auth).send({ otp }), 200)).toMatchObject({ shown: true });
    expect(await must(links('paid', { code: b.code, session: b.session, reference: 'box' }), 200)).toMatchObject({ state: 'said_paid' });
    await must(http().post(`/v1/sbg/seller/me/orders/${b.orderId}/money`).set(noor.auth).send({ here: true }), 200);
    expect(await must(http().post(`/v1/sbg/parcels/${b.parcelId}/pickup`).set(shop.auth).send({ otp, deliveredPhotoRef: await photograph(shop.auth, 'pod') }))).toMatchObject({ status: 'Delivered' });
  };

  let box: Box;
  let lotteTypes = '';

  it('3 · the order: the buyer and the seller see the shops, the public map does not', async () => {
    expect(await must(http().get('/v1/sbg/network/points'), 200)).toEqual([]);
    const seen = await must(http().get('/v1/sbg/network/points/mine').set(noor.auth), 200);
    expect(seen.map((s: { did: string }) => s.did).sort()).toEqual([bakker.did, devries.did].sort());

    lotteTypes = await aTester(LOTTE_PHONE, 'Lotte', 'sender');
    const link = await must(
      http().post('/v1/sbg/seller/me/links').set(noor.auth).send({ what: 'Not this one', photoRef: await photograph(noor.auth, 'goods'), price: 10, size: 'S', pieces: 1, deliveryBy: 'buyer', lookFirst: true, dropOffDid: bakker.did, days: 7, nothingForbidden: true }),
    );
    const shops = await must(links('shops', { code: link.code }), 200);
    expect(shops.map((s: { did: string }) => s.did).sort()).toEqual([bakker.did, devries.did].sort());
    expect(shops.find((s: { did: string }) => s.did === devries.did)).toEqual({ did: devries.did, shopName: 'Bij De Vries', zone: '3823', country: 'NL', landmark: 'Pin dropped on the map', location: devries.at, openState: 'open', openNow: expect.any(Boolean), takesNew: true, week: expect.any(Array), clock: 'Europe/Amsterdam' });
    await must(links('shops', { code: 'NOLINK99' }), 404);
    // Somebody with the link who is not on the list of testers is told so before a code is asked.
    expect((await links('code', { code: link.code, phone: '+31612000099' })).body.code).toBe('NOT_A_TESTER');
    expect(await must(links('code', { code: link.code, phone: LOTTE_PHONE }), 200)).toMatchObject({ sent: true });

    box = await isOrdered(devries, lotteTypes);
    expect(await told(noor.auth, 'sale_order')).toEqual([['New order: A box with a surprise', 'Lotte collects it at Bij De Vries. Hand it in at Bij Bakker.', expect.any(String)]]);
  });

  it('4 · the first shop takes it in and bags it for the hub, and is given neither the four digits nor a number', async () => {
    const { taken, group } = await isHandedIn(box, bakker);
    expect(taken).toMatchObject({ parcelId: box.parcelId, status: 'At_PUDO', test: true });
    expect(JSON.stringify(taken)).not.toMatch(/"(otp|collectionCode|senderMobile|receiverMobile|receiverPhoneHash|senderPhoneHash)"/);
    expect(JSON.stringify(taken)).not.toContain(LOTTE_PHONE.slice(-8));
    expect(group.label).toBe('Sorteerplek Smit');
  });

  it('5 · the first rider is offered it, takes it, and the hub hears that it comes', async () => {
    const offer = await rides(box, daan, bakker);
    expect(offer).toMatchObject({ pickupLabel: 'Bij Bakker', destLabel: 'Sorteerplek Smit' });
    expect(offer.earn).toBeGreaterThan(0);
    expect((await told(daan.auth, 'load_nearby'))[0][0]).toMatch(/^Bag to Sorteerplek Smit · you earn EUR /);
    expect(await told(hub.auth, 'bus_inbound')).toEqual([['A bag is on its way to you', 'Daan is bringing a bag from Bij Bakker, with 1 parcel. Scan it on “Drop a bag” when it is here.', '/?go=drop']]);
    expect(await track(box)).toMatchObject({ status: 'On_Bus', way: { moving: true, stops: [{ label: 'Bij Bakker', state: 'passed' }, { label: 'Sorteerplek Smit', state: 'next' }, { label: 'Bij De Vries', state: 'later' }] } });
    expect(await mine(box)).toMatchObject({ state: 'on_way' });
    expect((await mine(box)).code).toBeUndefined();
  });

  it('6 · the hub sorts it for the last shop', async () => {
    expect(await isSorted(box, hub, daan)).toMatchObject({ type: 'pudo', id: devries.did, label: 'Bij De Vries' });
    const unread = (await must(http().get('/v1/sbg/notifications/inbox').set(hub.auth), 200)).items.filter((n: { kind: string; readAt?: string }) => n.kind === 'bus_inbound' && !n.readAt);
    expect(unread).toEqual([]);
  });

  it('7 · the second rider brings it to the last shop', async () => {
    expect(await rides(box, mila, hub)).toMatchObject({ pickupLabel: 'Sorteerplek Smit', destLabel: 'Bij De Vries' });
    expect(await told(devries.auth, 'bus_inbound')).toHaveLength(1);
    expect(await isOnTheShelf(box, devries, mila)).toMatchObject({ delivered: [box.parcelId], shelved: [{ parcelId: box.parcelId }] });
    expect(await mine(box)).toMatchObject({ state: 'at_shop', code: expect.stringMatching(/^\d{4}$/), pay: { payTo: 'NL91ABNA0417164300' } });
    expect((await told(noor.auth, 'sale_order'))[0][0]).toBe('A box with a surprise is at Bij De Vries');
  });

  it('8 · the four digits, a look, the money to the seller, and the box is theirs', async () => {
    await isCollected(box, devries);
    expect(await mine(box)).toMatchObject({ state: 'done' });
    expect(await track(box)).toMatchObject({ status: 'Delivered' });
    expect((await must(http().get(`/v1/sbg/entities/${nl}/books`).set(amina), 200)).integrity).toEqual({ balanced: true, drift: 0 });
    expect(texts).toEqual([]);
  });

  /* ------------------------------------------------------------ a longer round: two towns -- */

  it('9 · a longer round: a second town with a hub and a shop of its own, and the same two riders', async () => {
    const visser = await aShop('Bij Visser', '+31612000014', '3511 GH', 'Oudegracht 40', 'Utrecht', { lat: 52.0907, lng: 5.1214 });
    const jansen = await aHub('Sorteerplek Jansen', '+31612000015', '3512 JK', 'Nachtegaalstraat 50', 'Utrecht', { lat: 52.0915, lng: 5.131 });
    const far = await isOrdered(visser, lotteTypes);
    expect((await isHandedIn(far, bakker)).group.label).toBe('Sorteerplek Smit');
    await rides(far, daan, bakker);
    expect(await isSorted(far, hub, daan)).toMatchObject({ type: 'mdp', label: 'Sorteerplek Jansen' });
    expect(await rides(far, mila, hub)).toMatchObject({ destLabel: 'Sorteerplek Jansen' });
    expect((await told(jansen.auth, 'bus_inbound')).map((n) => n[1])).toEqual(['Mila is bringing a bag from Sorteerplek Smit, with 1 parcel. Scan it on “Drop a bag” when it is here.']);
    expect(await isSorted(far, jansen, mila)).toMatchObject({ type: 'pudo', id: visser.did });
    await rides(far, daan, jansen);
    await isOnTheShelf(far, visser, daan);
    expect((await track(far)).way.stops.map((s: { label: string; state: string }) => [s.label, s.state])).toEqual([['Bij Bakker', 'passed'], ['Sorteerplek Smit', 'passed'], ['Sorteerplek Jansen', 'passed'], ['Bij Visser', 'here']]);
    await isCollected(far, visser);
    expect((await must(http().get(`/v1/sbg/entities/${nl}/books`).set(amina), 200)).integrity).toEqual({ balanced: true, drift: 0 });
    expect(texts).toEqual([]);
  }, 60_000);
});
