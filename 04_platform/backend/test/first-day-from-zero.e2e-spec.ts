import { photoOver } from './content-photo';
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { randomBytes } from 'node:crypto';
import request from 'supertest';
import { allTheSame, joiningAt } from './let-in';
import { MAIL_SENDER, OutgoingMail } from '../src/foundation/mail/mail.types';
import { OutgoingSms, SMS_SENDER } from '../src/foundation/sms/sms.types';
import { totpCode, totpStep } from '../src/foundation/auth/totp';
import { pdfDataUrl } from '../src/foundation/entity/company.test-util';
import { HANDOVER_FEE, RELEASE_FEE, SHELVING_FEE, WHOLESALE } from '../src/modules/pudo/pudo.config';
import { WebPushSender } from '../src/modules/pudo/web-push';
import { publicKeyOf } from '../src/modules/pudo/vapid';
import { aDevice, openAsBrowser } from '../src/modules/pudo/push.test-util';
import { PilotService } from '../src/modules/pudo/pilot.service';
import { AGREED } from './agreed';

/** A sign-up in Kenya, once Kenya has terms of its own (published when its company was switched on): those too. */
const AGREED_KE = { agreement: { versions: { ...AGREED.agreement.versions, 'terms@KE': 1 } } };

/**
 * THE FIRST DAY OF A NEW INSTALLATION, AS IT WOULD BE LIVE — from an empty server to a parcel collected.
 *
 * The user, 2026-10-11: the first testing with real people runs on "a server, as it would be live". Such a server
 * starts with nothing on it, and nothing a laptop leans on is there: no code is handed back to whoever asked for it,
 * the client secret acts for nobody, and the seeder cannot run. So the only way in is the way a real first day goes.
 *
 * This walks that day under the live rules (GLOS_ENV=production, secrets of its own), with a sender standing where
 * the text provider's does and another where the mail provider's does: what they catch is what a phone and an inbox
 * would have received, and nothing else is used to get in anywhere. The steps run in order and each leans on the last.
 */
describe('the first day of a new installation, as it would be live', () => {
  const before = { ...process.env };
  const texts: OutgoingSms[] = [];
  const mails: OutgoingMail[] = [];
  /** What a browser maker's push service would have been sent: the address, the headers, and a body only the phone can open. */
  const pushes: Array<{ url: string; headers: Record<string, string>; body: Buffer }> = [];
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const secret = () => randomBytes(32).toString('hex');
  const CLIENT_SECRET = secret();
  /** The key every push is signed with: the eighth secret a live server will not start without. */
  const PUSH_KEY = secret();
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

  /** The answer, or a failure that says which call it was and what the server said: this file is read when it breaks. */
  const must = async (call: request.Test, status = 201): Promise<any> => {
    const r = await call;
    const asked = (r as unknown as { request: { method: string; url: string } }).request;
    if (r.status !== status) throw new Error(`${asked.method} ${asked.url.replace(/^https?:\/\/[^/]+/, '')} answered ${r.status}, wanted ${status}: ${JSON.stringify(r.body).slice(0, 500)}`);
    return r.body;
  };
  /** The newest mail to an address, by its template — what that person would find in their inbox. */
  const mailTo = (address: string, template: string) => [...mails].reverse().find((m) => m.to.address === address && m.template === template);
  /** The newest text to a number. */
  const textTo = (phone: string) => [...texts].reverse().find((t) => t.to === phone);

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
      GLOS_VAPID_PRIVATE: PUSH_KEY,
      SBG_CONSOLE_URL: 'https://console.rehearsal.example.org',
    });
    // Loaded only now: whatever the server reads from its environment as it starts, it reads as a live one.
    const { AppModule } = await import('../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(SMS_SENDER)
      .useValue({ send: async (sms: OutgoingSms) => void texts.push(sms) })
      .overrideProvider(MAIL_SENDER)
      .useValue({ send: async (mail: OutgoingMail) => void mails.push(mail) })
      // The REAL sender — it signs and seals as it will on the day — with only the last metre replaced: where it
      // would post to a push service, the request is kept here instead.
      .overrideProvider(WebPushSender)
      .useValue(
        new WebPushSender(undefined, async (url, init) => {
          pushes.push({ url, headers: init.headers, body: init.body });
          return { status: 201, text: async () => '' };
        }),
      )
      .compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    process.env = { ...before };
  });

  /* ------------------------------------------------------------------ staff -- */

  /**
   * A member of staff signs in as a live server asks: the password, and then a code from the authenticator app they
   * set up at their first sign-in. What the app would show is worked out here from the same secret it was given.
   */
  const authenticator = new Map<string, string>();
  const staffSignIn = async (email: string, password: string): Promise<string> => {
    const login = (code?: string) => http().post('/v1/sbg/operators/login').send({ email, password, ...(code ? { code } : {}) });
    if (!authenticator.has(email)) {
      const first = await must(login());
      expect(first).not.toHaveProperty('token');
      authenticator.set(email, first.setup.secret as string);
    }
    return (await must(login(totpCode(authenticator.get(email)!, totpStep())))).token.access_token as string;
  };
  const AMINA = { email: 'amina@staff.sbg-rehearsal.org', name: 'Amina Otieno' };
  const BRIAN = { email: 'brian@staff.sbg-rehearsal.org', name: 'Brian Kamau', roles: ['support', 'vetting', 'money', 'admin'] };
  let amina = '';
  let brian = '';

  it('1 · nobody is on staff: the setup key makes the first account and seconds the second, who gets in by a link sent to them', async () => {
    // An empty server: no country open, nobody able to sign up, one company — the group itself.
    const countries = await must(http().get('/v1/sbg/countries'), 200);
    expect(countries.filter((c: { joinable: boolean }) => c.joinable)).toEqual([]);

    const setupKey = (await must(http().post('/v1/auth/token').send({ role: 'operator', clientSecret: CLIENT_SECRET }))).access_token as string;
    const made = await must(http().post('/v1/sbg/operators').set(bearer(setupKey)).send(AMINA));
    amina = await staffSignIn(AMINA.email, made.temporaryPassword);
    expect((await must(http().get('/v1/sbg/entities').set(bearer(amina)), 200)).map((e: { kind: string }) => e.kind)).toEqual(['group']);

    // The second: asked for by the first, approved by the setup key (there is nobody else), and never shown a password.
    const asked = await must(http().post('/v1/sbg/operators/proposals').set(bearer(amina)).send(BRIAN));
    const invited = await must(http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(bearer(setupKey)));
    expect(invited).toMatchObject({ email: BRIAN.email, sent: true });
    expect(invited).not.toHaveProperty('link');
    expect(invited).not.toHaveProperty('temporaryPassword');
    expect(invited).not.toHaveProperty('joinCode');
    // What Brian finds in his inbox is the only way in.
    const letter = mailTo(BRIAN.email, 'staff-account-welcome');
    const token = JSON.stringify(letter).match(/#welcome=([A-Za-z0-9_-]+)/)?.[1];
    expect(token).toBeTruthy();
    // The six digits the link asks for are not in the email: Amina reads them in the console, and tells Brian.
    const code = (await must(http().get('/v1/sbg/operators').set(bearer(amina)), 200)).items.find((a: { email: string }) => a.email === BRIAN.email).joinCode as string;
    expect(code).toMatch(/^\d{6}$/);
    expect(JSON.stringify(letter)).not.toContain(code);
    await must(http().post('/v1/sbg/operators/welcome').send({ token, code, signedAs: BRIAN.name, password: 'brian-chose-this-himself-9' }));
    brian = await staffSignIn(BRIAN.email, 'brian-chose-this-himself-9');
    expect((await must(http().get('/v1/sbg/operators/me').set(bearer(brian)), 200)).email).toBe(BRIAN.email);
  });

  /* -------------------------------------------------------- the first country -- */

  let kenya = '';
  /** The Kenyan company's own administrator. */
  let wanjiru = '';

  it('2 · the company for Kenya: made as a draft, its record entered, and every paper checked by a second person', async () => {
    const draft = await must(http().post('/v1/sbg/entities').set(bearer(amina)).send({ kind: 'sister', jurisdiction: 'KE', name: 'SeeBuyGet Kenya' }));
    kenya = draft.entityId;
    expect(draft).toMatchObject({ status: 'draft', currency: 'KES' });

    const record = async () => (await must(http().get(`/v1/sbg/entities/${kenya}/record`).set(bearer(amina)), 200)) as { readiness: { ready: boolean; items: Array<{ key: string; met: boolean; label: string }> } };
    const missing = async () => (await record()).readiness.items.filter((i) => !i.met).map((i) => i.key);
    const obligations = (await missing()).filter((k) => k.startsWith('obligation:')).map((k) => k.slice('obligation:'.length));
    expect(obligations.length).toBeGreaterThan(0);

    await must(
      http()
        .post(`/v1/sbg/entities/${kenya}/record`)
        .set(bearer(amina))
        .send({
          legalName: 'SeeBuyGet Kenya Limited',
          legalForm: 'private_limited',
          registrationNumber: 'PVT-REHEARSAL-1',
          registeredAddress: { line1: '1 Kenyatta Avenue', city: 'Nairobi', country: 'KE' },
          representatives: [{ name: 'Grace Wanjiku', role: 'Managing director', signing: 'alone' }],
          beneficialOwners: [{ name: 'SeeBuyGet Group', sharePct: 100 }],
          taxRegistrations: [{ kind: 'vat', number: 'P051REHEARSAL' }],
          bankAccounts: [{ bankName: 'National Bank of Kenya', accountName: 'SeeBuyGet Kenya Limited', accountNumber: '0001', currency: 'KES', purpose: 'payouts' }],
          obligations: obligations.map((key) => ({ key, reference: `REF-${key}` })),
        }),
    );
    // What is left is paper: each one put on record by one person and verified by ANOTHER.
    const papers: Array<[string, string?]> = [['certificate_of_incorporation'], ['tax_registration_certificate'], ['bank_confirmation'], ...obligations.map((key): [string, string] => ['obligation_registration', key])];
    for (const [kind, relatesTo] of papers) {
      const put = await must(http().post(`/v1/sbg/entities/${kenya}/documents`).set(bearer(amina)).send({ kind, title: kind.replace(/_/g, ' '), ...(relatesTo ? { relatesTo } : {}), dataUrl: pdfDataUrl(`rehearsal:${kind}:${relatesTo ?? ''}`) }));
      // Not by the person who put it there.
      await must(http().post(`/v1/sbg/entities/${kenya}/documents/${put.documentId}/verify`).set(bearer(amina)).send({}), 403);
      await must(http().post(`/v1/sbg/entities/${kenya}/documents/${put.documentId}/verify`).set(bearer(brian)).send({}));
    }
    // What is left is the company's OWN to say, and staff cannot say it for them: where people come in person, and when —
    // and (round 39) the number a driver held at a checkpoint in Kenya rings. And (2026-10-25) Kenya's terms naming it.
    expect((await missing()).sort()).toEqual(['checklist:criminal_record', 'checklist:unclaimed_goods', 'country_terms', 'desk_phone', 'visiting_days', 'visitors_address']);
    // 2026-12-15 (E8) — Kenya's tick list: what its law says of goods nobody collects, and whose criminal record it asks.
    // Ticked by one of staff with where the law is written, confirmed by the other; the one who ticked cannot confirm it.
    const law = { source: 'The law of the country, as the lawyer read it (rehearsal)' };
    await must(http().post('/v1/sbg/country-checklists/KE/unclaimed_goods/tick').set(bearer(amina)).send({ value: { keptDays: 30, notice: 'app', after: 'charity', shopDoes: 'to_hub' }, ...law }));
    await must(http().post('/v1/sbg/country-checklists/KE/criminal_record/tick').set(bearer(amina)).send({ value: { asked: ['shop'] }, ...law }));
    await must(http().post('/v1/sbg/country-checklists/KE/unclaimed_goods/confirm').set(bearer(amina)).send({}), 403);
    for (const item of ['unclaimed_goods', 'criminal_record']) await must(http().post(`/v1/sbg/country-checklists/KE/${item}/confirm`).set(bearer(brian)).send({}));
    expect((await must(http().get('/v1/sbg/country-checklists/KE').set(bearer(brian)), 200)).complete).toBe(true);
    const admin = await must(http().post(`/v1/sbg/entities/${kenya}/admins`).set(bearer(amina)).send({ email: 'wanjiru@kenya.sbg-rehearsal.org', name: 'Wanjiru Kamau' }));
    wanjiru = (await must(http().post('/v1/sbg/entities/admins/login').send({ email: 'wanjiru@kenya.sbg-rehearsal.org', password: admin.temporaryPassword ?? admin.password }))).token.access_token as string;
    await must(
      http()
        .post(`/v1/sbg/entities/${kenya}/contact`)
        .set(bearer(wanjiru))
        .send({ contactName: 'Front desk', phone: '+254700100200', deskPhone: '+254700100300', address: '1 Kenyatta Avenue, Nairobi', visitDays: ['mon', 'tue', 'wed', 'thu', 'fri'], visitFrom: '09:00', visitTo: '16:00', visitorsPerHour: 6 }),
    );
    expect(await missing()).toEqual(['country_terms']);

    // KENYA'S TERMS NAMING IT (the user, 2026-10-25): written by one of staff from what the company's record says, and
    // published by the approval that switches it on — not before: nobody is asked to agree to a company that is not on.
    const termsDraft = await must(http().get('/v1/sbg/documents/terms/draft?country=KE').set(bearer(amina)), 200);
    expect(termsDraft.body).toContain('you agree with SeeBuyGet Kenya Limited, registered under number PVT-REHEARSAL-1');
    const written = await must(http().post('/v1/sbg/documents/terms/versions').set(bearer(amina)).send({ country: 'KE', title: termsDraft.title, body: termsDraft.body, changeNote: termsDraft.changeNote, askAgain: true }));
    const early = await must(http().post(`/v1/sbg/documents/versions/${written.versionId}/publish`).set(bearer(brian)).send({}), 400);
    expect(early).toMatchObject({ code: 'INVALID_STATE', params: { reason: 'held_for_switch_on' } });
    expect(await missing()).toEqual([]);
    expect((await record()).readiness.ready).toBe(true);
  });

  it('3 · Kenya is switched on: asked for by one member of staff, approved by another — and only then can anybody join there', async () => {
    const asked = await must(http().post('/v1/sbg/presence/KE').set(bearer(amina)).send({ level: 'established', note: 'The company is ready' }));
    const proposals = (await must(http().get('/v1/sbg/presence/proposals').set(bearer(brian)), 200)).items as Array<{ proposalId: string; jurisdiction: string }>;
    const proposal = proposals.find((p) => p.jurisdiction === 'KE')!;
    expect(proposal).toBeTruthy();
    expect(asked).toBeTruthy();
    // Not yet: asking changes nothing.
    expect((await must(http().get('/v1/sbg/presence/KE').set(bearer(amina)), 200)).level).toBe('observed');
    await must(http().post(`/v1/sbg/presence/proposals/${proposal.proposalId}/approve`).set(bearer(amina)).send({}), 403);
    await must(http().post(`/v1/sbg/presence/proposals/${proposal.proposalId}/approve`).set(bearer(brian)).send({}));

    const now = await must(http().get('/v1/sbg/presence/KE').set(bearer(amina)), 200);
    expect(now).toMatchObject({ level: 'established', capabilities: { takeIn: true, holdFloat: true } });
    // Kenya's terms, published by the same approval — and from now on everybody signing up in Kenya agrees to them too.
    expect(await must(http().get('/v1/sbg/documents/terms?country=KE'), 200)).toMatchObject({ key: 'terms@KE', number: 1, title: 'Terms of use — Kenya' });
    expect(((await must(http().get('/v1/sbg/agreement?country=KE'), 200)).documents as Array<{ key: string }>).map((d) => d.key)).toEqual(['terms', 'privacy', 'cookies', 'terms@KE']);
    const countries = await must(http().get('/v1/sbg/countries'), 200);
    expect(countries.find((c: { country: string }) => c.country === 'KE')).toMatchObject({ joinable: true, settles: true, currency: 'KES' });
    // And a code may now be texted there: the list of countries a text goes to is the list of countries switched on.
    expect((await must(http().get('/v1/sbg/connections').set(bearer(amina)), 200)).sms).toMatchObject({ sends: true, countries: ['KE +254'] });
    expect(texts).toEqual([]);
  });

  /* ------------------------------------------------------------------ shops -- */

  /** A photograph, as a phone's camera hands it over: a real picture file, different for each label. */
  const shot = (label: string) => `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(label)]).toString('base64')}`;
  /** Somebody takes a picture in their app: it is uploaded as theirs, and what comes back is its id. */
  const photograph = async (token: string, kind: string, label: string) => (await must(http().post('/v1/sbg/media').set(bearer(token)).send({ kind, dataUrl: shot(label) }))).mediaId as string;
  /** The code a text carries: its first six digits, as the person reads them off their phone. */
  const codeIn = (sms: OutgoingSms | undefined) => sms?.body.match(/^(\d{6}) /)?.[1] ?? '';
  const HOURS = Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => [d, { open: '07:30', close: '20:30' }]));
  interface Shop {
    did: string;
    token: string;
    phone: string;
    nationalId: string;
  }
  /**
   * A shop joins the way a shopkeeper does: a code texted to their phone, then the form. Nothing hands the code back —
   * it is read off the text, as on a counter in Nairobi.
   */
  const joinAsShop = async (shopName: string, zone: string, phone: string, at: { lat: number; lng: number }): Promise<Shop> => {
    const asked = await must(http().post('/v1/sbg/auth/phone/request').send({ phone }));
    expect(asked).toEqual({ sent: true, via: 'sms' });
    await must(http().post('/v1/sbg/auth/phone/verify').send({ phone, code: codeIn(textTo(phone)) }));
    const slug = shopName.toLowerCase().replace(/[^a-z]+/g, '-');
    const account = await must(
      http()
        .post('/v1/sbg/auth/signup')
        .send({ ...AGREED_KE,
          role: 'pudo',
          email: `${slug}@shops.sbg-rehearsal.org`,
          password: `${slug}-keeps-this-to-itself-7`,
          phone,
          profile: {
            agent: {
              shopName,
              fullName: `${shopName} Keeper`,
              nationalId: `KE-ID-${slug}`,
              mobile: phone,
              deviceImei: `IMEI-${slug}`,
              zone,
              landmark: 'Next to the market',
              location: at,
              pricePerParcel: 1.5,
              shelf: { rows: 4, cols: 5 },
              openingHours: HOURS,
              requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-${slug}`, criminalRecordClear: true },
            },
          },
        }),
    );
    return { did: account.did, token: account.token.access_token, phone, nationalId: `KE-ID-${slug}` };
  };
  let mamaSarah: Shop;
  let riverside: Shop;
  /** The first shop's ID photograph: the second shop tries to send it as its own. */
  let papersOfTheFirst = '';

  it('4 · two shops join by a code texted to the shopkeeper’s phone, send their papers, and are approved by staff', async () => {
    mamaSarah = await joinAsShop('Mama Sarah Shop', 'Nairobi CBD', '+254711000101', { lat: -1.2864, lng: 36.8172 });
    riverside = await joinAsShop('Riverside Corner', 'Westlands', '+254711000102', { lat: -1.2676, lng: 36.8108 });
    expect(texts.map((t) => t.to)).toEqual(['+254711000101', '+254711000102']);

    for (const shop of [mamaSarah, riverside]) {
      const own = `/v1/sbg/agents/${encodeURIComponent(shop.did)}`;
      const joined = await must(http().get(own).set(bearer(shop.token)), 200);
      expect(joined.status).toBe('DRAFT');
      // 2026-12-09 (w5-hub) — the pin dropped on the sign-up's map is the shop's own: its approval waits for no other, and its
      // "Finish setting up your shop" card does not ask for one.
      expect([joined.locatedBy, joined.setUpLeft]).toEqual(['pin', []]);
      // Nothing for staff to look at yet: a shop that has sent no papers is not in their queue.
      expect((await must(http().get('/v1/sbg/agents/kyc-queue').set(bearer(amina)), 200)).map((a: { did: string }) => a.did)).not.toContain(shop.did);
      // ITS PAPERS ARE PHOTOGRAPHS IT TOOK. A file name with nothing behind it is not a paper…
      const refusedName = await http().post(`${own}/submit-kyc`).set(bearer(shop.token)).send({ idCopyRef: 'id.jpg', tradingLicenceRef: 'licence.jpg', shopPhotoRefs: ['shop-front.jpg'] });
      expect([refusedName.status, refusedName.body.code]).toEqual([400, 'PHOTO_REQUIRED']);
      const [idCopyRef, tradingLicenceRef, shopFront] = [await photograph(shop.token, 'kyc_id', `id of ${shop.did}`), await photograph(shop.token, 'kyc_licence', `licence of ${shop.did}`), await photograph(shop.token, 'shop', `front of ${shop.did}`)];
      // …nor is a photograph somebody else took.
      if (shop === riverside) {
        const borrowed = await http().post(`${own}/submit-kyc`).set(bearer(shop.token)).send({ idCopyRef: papersOfTheFirst, tradingLicenceRef, shopPhotoRefs: [shopFront] });
        expect([borrowed.status, borrowed.body.code]).toEqual([400, 'PHOTO_REQUIRED']);
      } else {
        papersOfTheFirst = idCopyRef;
      }
      // EACH of the three, not the first only: a good ID does not carry a licence or a shop front that is only a name.
      for (const papers of [
        { idCopyRef, tradingLicenceRef: 'licence.jpg', shopPhotoRefs: [shopFront] },
        { idCopyRef, tradingLicenceRef, shopPhotoRefs: ['shop-front.jpg'] },
        { idCopyRef, tradingLicenceRef, shopPhotoRefs: [shopFront, 'another-angle.jpg'] },
      ]) {
        const refused = await http().post(`${own}/submit-kyc`).set(bearer(shop.token)).send(papers);
        expect([refused.status, refused.body.code]).toEqual([400, 'PHOTO_REQUIRED']);
      }
      expect((await must(http().get(own).set(bearer(shop.token)), 200)).status).toBe('DRAFT');
      expect((await must(http().post(`${own}/submit-kyc`).set(bearer(shop.token)).send({ idCopyRef, tradingLicenceRef, shopPhotoRefs: [shopFront] }))).status).toBe('KYC_PENDING');
      // Staff find it in their queue, with pictures they can open.
      const queued = (await must(http().get('/v1/sbg/agents/kyc-queue').set(bearer(amina)), 200)).find((a: { did: string }) => a.did === shop.did);
      expect(queued.kyc).toMatchObject({ idCopyRef, tradingLicenceRef, shopPhotoRefs: [shopFront] });
      // 2026-12-14 — through the shop's own door: an ID photo never opens for staff through the general one.
      await must(http().get(`/v1/sbg/agents/${shop.did}/papers/${idCopyRef}`).set(bearer(amina)), 200);
      await must(http().get(`/v1/sbg/media/${idCopyRef}`).set(bearer(amina)), 404);
      // Sent once: a second sending is refused, not queued twice — and it is told THAT, whatever it sends this time.
      for (const again of [{ idCopyRef, tradingLicenceRef, shopPhotoRefs: [shopFront] }, { idCopyRef: 'id.jpg', tradingLicenceRef: 'licence.jpg', shopPhotoRefs: ['shop-front.jpg'] }]) {
        const second = await http().post(`${own}/submit-kyc`).set(bearer(shop.token)).send(again);
        expect([second.status, second.body.code]).toEqual([400, 'INVALID_STATE']);
      }
      // A shop cannot let itself in, and nobody is let in with one press any more (2027-01-01): what the card, the licence and the place say
      // is held against what they told us.
      const same = allTheSame(shop.nationalId);
      await must(http().post(joiningAt('shop', shop.did)).set(bearer(shop.token)).send(same), 403);
      const pressed = await http().post(`${own}/kyc-decision`).set(bearer(amina)).send({ approve: true, licenceExpiresAt: '2099-12-31' });
      expect([pressed.status, pressed.body.code]).toEqual([400, 'INVALID_STATE']);
      // Round 40 — staff note the date its trading licence runs to, read off the licence: without it, no approval.
      const undated = await http().post(joiningAt('shop', shop.did)).set(bearer(amina)).send({ ...same, licenceUntil: undefined });
      expect([undated.status, undated.body.code, undated.body.params?.field]).toEqual([400, 'FIELD_REQUIRED', 'licenceUntil']);
      expect(await must(http().post(joiningAt('shop', shop.did)).set(bearer(amina)).send(same), 200)).toEqual({ state: 'in' });
      expect((await must(http().get(own).set(bearer(shop.token)), 200)).licence).toMatchObject({ expiresAt: '2099-12-31', copyRef: tradingLicenceRef });
      // Approved, it reads its security declaration and signs it from its own sign-in: nothing is taken in until it has.
      const declaration = await must(http().get('/v1/sbg/declarations/mine').set(bearer(shop.token)), 200);
      expect(declaration).toMatchObject({ required: true, kind: 'shop', state: 'missing' });
      await must(http().post('/v1/sbg/declarations/mine/sign').set(bearer(shop.token)).send({ version: declaration.version, confirmed: declaration.lines.map((_: string, i: number) => i) }));
      await must(http().post(`${own}/deposit`).set(bearer(amina)));
      // Approved, and still not able to take a parcel in: there is no money in its float.
      expect(await must(http().get(`${own}/can-transact`).set(bearer(shop.token)), 200)).toMatchObject({ canTransact: false, code: 'AGENT_LOCKED', balance: 0 });
    }
  });

  it('5 · a shop pays in: it asks, pays outside the system, and a member of staff confirms the line they see on the statement', async () => {
    // MAMA SARAH TURNS NOTIFICATIONS ON, first. Her browser asks this server for its key — the public half of the
    // secret it was started with — subscribes at its own maker's push service, and hands this server the address.
    const served = (await must(http().get('/v1/sbg/notifications/vapid-public-key'), 200)).key as string;
    expect(served).toBe(publicKeyOf(Buffer.from(PUSH_KEY, 'hex')));
    const phone = aDevice();
    const AT = 'https://fcm.googleapis.com/fcm/send/rehearsal-mama-sarah';
    // An address inside somebody's network is not a push service, and this server will not be made to post to it.
    await must(http().post('/v1/sbg/notifications/subscribe').set(bearer(mamaSarah.token)).send({ endpoint: 'http://169.254.169.254/latest/meta-data/', keys: phone.keys }), 400);
    await must(http().post('/v1/sbg/notifications/subscribe').set(bearer(mamaSarah.token)).send({ endpoint: AT, keys: phone.keys }));
    expect(pushes).toEqual([]);

    for (const shop of [mamaSarah, riverside]) {
      const own = `/v1/sbg/agents/${encodeURIComponent(shop.did)}`;
      const asked = await must(http().post(`${own}/top-up`).set(bearer(shop.token)).send({ amount: 60 }));
      expect(asked).toMatchObject({ fundingId: expect.any(String), reference: expect.any(String), currency: 'KES' });
      // Asking moves nothing.
      expect((await must(http().get(`${own}/can-transact`).set(bearer(shop.token)), 200)).balance).toBe(0);
      // Nobody stands in for a payment provider on a live server…
      await must(http().post(`/v1/rails/funding/${asked.fundingId}/simulate`).set(bearer(amina)).send({ providerRef: 'MPX-PRETEND', amount: 60 }), 404);
      // …and the shop cannot confirm its own payment.
      await must(http().post(`/v1/rails/funding/${asked.fundingId}/confirm`).set(bearer(shop.token)).send({ providerRef: 'STMT-1', amount: 60 }), 403);
      await must(http().post(`/v1/rails/funding/${asked.fundingId}/confirm`).set(bearer(amina)).send({ providerRef: `STMT-${asked.reference}`, amount: 60 }));
      expect(await must(http().get(`${own}/can-transact`).set(bearer(shop.token)), 200)).toMatchObject({ canTransact: true, balance: 60 });
    }
    // HER PHONE IS TOLD THE MONEY CAME IN, with the app closed: one request, to her browser's push service, signed
    // by this server and sealed to that phone. Riverside enrolled no device and reads it in the app's bell.
    for (let i = 0; i < 100 && pushes.length < 1; i += 1) await new Promise((r) => setTimeout(r, 20));
    expect(pushes.map((p) => p.url)).toEqual([AT]);
    const told = JSON.parse(openAsBrowser(pushes[0].body, phone).text);
    expect(told).toMatchObject({ kind: 'money_in', title: 'Your payment came through', body: 'KES 60.00 is in your wallet. You can scan again.' });
    expect(pushes[0].headers).toMatchObject({ 'Content-Encoding': 'aes128gcm', TTL: '86400', Urgency: 'normal' });
    expect(pushes[0].headers.Authorization).toMatch(new RegExp(`^vapid t=[A-Za-z0-9_.-]+, k=${served}$`));
    // What the push service itself could read of it: neither the words nor the amount.
    expect(pushes[0].body.toString('latin1')).not.toContain('payment');
    expect(pushes[0].body.toString('latin1')).not.toContain('60.00');

    // On the Kenyan company's books, as what it was: a statement line, and who read it.
    const paidIn = (await must(http().get(`/v1/rails/funding?entityId=${kenya}`).set(bearer(amina)), 200)).items as Array<{ status: string; provider: string; currency: string; payerName: string }>;
    expect(paidIn.map((p) => [p.payerName, p.status, p.provider, p.currency]).sort()).toEqual([
      ['Mama Sarah Shop', 'confirmed', 'statement', 'KES'],
      ['Riverside Corner', 'confirmed', 'statement', 'KES'],
    ]);
  });

  /* ------------------------------------------------------------ the carrier -- */

  /** The code a mail carries, as its subject line says it. */
  const codeMailedTo = (address: string) => mailTo(address, 'email-code')?.subject.match(/^(\d{6}) /)?.[1] ?? '';
  /**
   * A person makes their sign-in: their phone confirmed by a texted code, a recovery email confirmed by a mailed one,
   * and a PIN — which then belongs to the device they did it on. What comes back is that device's key.
   */
  const enrol = async (phone: string, email: string, pin: string): Promise<string> => {
    await must(http().post('/v1/sbg/auth/phone/request').send({ phone }));
    await must(http().post('/v1/sbg/auth/phone/verify').send({ phone, code: codeIn(textTo(phone)) }));
    await must(http().post('/v1/sbg/identity/email/request').send({ email }));
    const enrolled = await must(http().post('/v1/sbg/identity/enroll').send({ ...AGREED_KE, phone, pin, email, emailCode: codeMailedTo(email) }));
    expect(enrolled.device).toBeTruthy();
    return enrolled.device as string;
  };
  let fleetDid = '';
  let office = '';
  let amos: { did: string; token: string; badgeId?: string };
  let vehicleId = '';

  it('6 · a fleet is set up by staff: one member registers it and puts its papers on record, ANOTHER approves; then its office signs in', async () => {
    const phone = '+254711000201';
    const settingUp = async (token: string, did: string) => ((await must(http().get('/v1/sbg/fleet/managers/setting-up').set(bearer(token)), 200)).items as Array<Record<string, any>>).find((f) => f.did === did)!;
    const registered = await must(
      http()
        .post('/v1/sbg/fleet/managers')
        .set(bearer(amina))
        .send({ companyName: 'Kilima Logistics', contactPhone: phone, ownerFullName: 'Kilima Owner', ownerNationalId: 'KE-ID-KILIMA', depotAddress: 'Enterprise Road depot, Nairobi', requirements: { businessRegistrationNo: 'BR-KILIMA', transportOperatorLicence: 'TOL-KILIMA', taxId: 'TAX-KILIMA' } }),
    );
    fleetDid = registered.did;
    const own = `/v1/sbg/fleet/managers/${encodeURIComponent(fleetDid)}`;
    expect(await settingUp(amina, fleetDid)).toMatchObject({ companyName: 'Kilima Logistics', status: 'DRAFT' });
    expect(await settingUp(amina, fleetDid)).not.toHaveProperty('papers');

    // ITS PAPERS ARE PICTURES, put on record by the member of staff setting it up. A file name is not a paper…
    const names = await http().post(`${own}/submit-kyc`).set(bearer(amina)).send({ businessRegCertRef: 'reg.pdf', operatorLicenceRef: 'tol.pdf', ownerIdRef: 'id.jpg', proofOfAddressRef: 'poa.pdf' });
    expect([names.status, names.body.code]).toEqual([400, 'PHOTO_REQUIRED']);
    const scan = async (token: string, kind: string) => photograph(token, kind, `${kind} of Kilima`);
    const papers = { businessRegCertRef: await scan(amina, 'kyc_registration'), operatorLicenceRef: await scan(amina, 'kyc_licence'), ownerIdRef: await scan(amina, 'kyc_id'), proofOfAddressRef: await scan(amina, 'kyc_address') };
    // …and neither is a picture a colleague uploaded: whoever puts them on record answers for all four.
    const mixed = await http().post(`${own}/submit-kyc`).set(bearer(amina)).send({ ...papers, proofOfAddressRef: await scan(brian, 'kyc_address') });
    expect([mixed.status, mixed.body.code]).toEqual([400, 'PHOTO_REQUIRED']);
    // EACH of the four is held to it: three real pictures do not carry a fourth that is only a name.
    for (const key of ['businessRegCertRef', 'operatorLicenceRef', 'ownerIdRef', 'proofOfAddressRef']) {
      const one = await http().post(`${own}/submit-kyc`).set(bearer(amina)).send({ ...papers, [key]: 'scan.pdf' });
      expect([key, one.status, one.body.code]).toEqual([key, 400, 'PHOTO_REQUIRED']);
    }
    expect(await settingUp(amina, fleetDid)).toMatchObject({ status: 'DRAFT' });
    expect((await must(http().post(`${own}/submit-kyc`).set(bearer(amina)).send(papers))).status).toBe('KYC_PENDING');

    // TWO PEOPLE. Amina put them on record, so Amina is not the one to approve them — and each is told which they are.
    expect((await settingUp(amina, fleetDid)).papers).toMatchObject({ ...papers, enteredBy: AMINA.name, enteredByMe: true });
    expect((await settingUp(brian, fleetDid)).papers).toMatchObject({ enteredBy: AMINA.name, enteredByMe: false });
    const self = await http().post(`${own}/kyc-decision`).set(bearer(amina)).send({ approve: true });
    expect([self.status, self.body.detail]).toEqual([403, 'You put these papers on record — a different person must approve them']);
    // The pictures open for the colleague who has to look at them.
    // 2026-12-15 — through the fleet's own door while they wait, never through the general media door.
    await must(http().get(`/v1/sbg/fleet/managers/${fleetDid}/papers/${papers.operatorLicenceRef}`).set(bearer(brian)), 200);
    await must(http().get(`/v1/sbg/media/${papers.operatorLicenceRef}`).set(bearer(brian)), 404);

    // A refusal says why, and sends it back to be put right.
    const silent = await http().post(`${own}/kyc-decision`).set(bearer(brian)).send({ approve: false });
    expect([silent.status, silent.body.code]).toEqual([400, 'REASON_REQUIRED']);
    await must(http().post(`${own}/kyc-decision`).set(bearer(brian)).send({ approve: false, reason: 'The operator’s licence is last year’s' }));
    expect(await settingUp(amina, fleetDid)).toMatchObject({ status: 'DRAFT', refused: { reason: 'The operator’s licence is last year’s', by: BRIAN.name } });
    expect(await settingUp(amina, fleetDid)).not.toHaveProperty('papers');
    // Put on record again — by Brian this time, so now it is Amina who approves.
    const again = { businessRegCertRef: await scan(brian, 'kyc_registration'), operatorLicenceRef: await scan(brian, 'kyc_licence'), ownerIdRef: await scan(brian, 'kyc_id'), proofOfAddressRef: await scan(brian, 'kyc_address') };
    await must(http().post(`${own}/submit-kyc`).set(bearer(brian)).send(again));
    expect(await settingUp(brian, fleetDid)).not.toHaveProperty('refused');
    await must(http().post(`${own}/kyc-decision`).set(bearer(brian)).send({ approve: true }), 403);
    expect((await must(http().post(`${own}/kyc-decision`).set(bearer(amina)).send({ approve: true }))).status).toBe('APPROVED');

    // Its bond is recorded, and only then is it active and has a code — which staff read here and pass on.
    expect(await settingUp(amina, fleetDid)).not.toHaveProperty('loginCode');
    await must(http().post(`${own}/bond`).set(bearer(amina)).send({}));
    const code = (await settingUp(brian, fleetDid)).loginCode as string;
    expect(code).toMatch(/^FM-/);
    expect(await settingUp(brian, fleetDid)).toMatchObject({ status: 'ACTIVE' });
    // Nobody but staff reads that list.
    await must(http().get('/v1/sbg/fleet/managers/setting-up').set(bearer(mamaSarah.token)), 403);

    // The code names the fleet and admits nobody: the person signs in, with a PIN that lives on their own device.
    const device = await enrol(phone, 'office@kilima.sbg-rehearsal.org', '24689');
    await must(http().post('/v1/sbg/fleet/managers/session').send({ code, phone, pin: '24689' }), 403);
    const session = await must(http().post('/v1/sbg/fleet/managers/session').send({ code, phone, pin: '24689', device }));
    office = session.token.access_token as string;
    expect((await must(http().get('/v1/sbg/fleet/dashboard').set(bearer(office)), 200)).managerDid).toBe(fleetDid);
    // Its office signs the fleet's security declaration, from its own sign-in: it answers for every driver it puts on a load.
    const declaration = await must(http().get('/v1/sbg/declarations/mine').set(bearer(office)), 200);
    expect(declaration).toMatchObject({ required: true, kind: 'fleet', state: 'missing' });
    await must(http().post('/v1/sbg/declarations/mine/sign').set(bearer(office)).send({ version: declaration.version, confirmed: declaration.lines.map((_: string, i: number) => i) }));
  });

  it('7 · a vehicle, a driver who signs in for themselves and starts their own shift, and the corridor they run', async () => {
    const vehicle = await must(http().post('/v1/sbg/vehicles').set(bearer(office)).send({ plate: 'KMFA 001B', vehicleClass: 'bike', energy: 'pedal', ownerName: 'Kilima Logistics', ownerType: 'fleet_owned', pricePerKm: 0.5 }));
    vehicleId = vehicle.vehicleId;
    const phone = '+254711000301';
    const driver = await must(http().post('/v1/sbg/drivers/onboard').set(bearer(office)).send({ displayName: 'Amos K.', fullName: 'Amos Kariuki', nationalId: 'KE-ID-AMOS', mobile: phone, licenceClasses: ['bike'], managerDid: fleetDid }));
    expect(driver).toMatchObject({ status: 'ACTIVE', managerDid: fleetDid, badgeId: expect.stringMatching(/^DRV-/) });

    const device = await enrol(phone, 'amos@drivers.sbg-rehearsal.org', '13570');
    const session = await must(http().post('/v1/sbg/drivers/session').send({ phone, pin: '13570', device }));
    amos = { did: driver.did, token: session.token.access_token, badgeId: driver.badgeId };
    // A fleet's driver signs no security declaration of their own: Kilima's covers him.
    expect(await must(http().get('/v1/sbg/declarations/mine').set(bearer(amos.token)), 200)).toEqual({ required: false, coveredBy: 'Kilima Logistics' });
    const own = `/v1/sbg/fleet/drivers/${encodeURIComponent(amos.did)}`;
    // The office says which vehicle; it cannot start the shift. The driver does, with their PIN.
    await must(http().post(`${own}/start-session`).set(bearer(office)).send({ vehicleId }), 403);
    // 2026-12-03 — the office puts it on his list for today: a vehicle not on it is scanned at the vehicle, not named from home.
    await must(http().post(`${own}/vehicle-for-today`).set(bearer(office)).send({ vehicleId }));
    expect(await must(http().post(`${own}/start-session`).set(bearer(amos.token)).send({ vehicleId, pin: '13570' }))).toMatchObject({ status: 'active', driverDid: amos.did, vehicleId });

    const corridor = await must(http().post('/v1/sbg/corridors').set(bearer(amina)).send({ name: 'Nairobi CBD → Westlands', originZone: 'Nairobi CBD', destZone: 'Westlands' }));
    await must(http().post(`${own}/assign-corridor`).set(bearer(office)).send({ corridorId: corridor.corridorId }));
    expect(await must(http().get(`${own}/session`).set(bearer(amos.token)), 200)).toMatchObject({ active: true, assignment: { corridorId: corridor.corridorId, vehicleId } });
  });

  /* ------------------------------------------------------- the first parcel -- */

  /** What the driver's phone shows a counter: read from the driver's own session, as the app reads it. */
  const passOf = async (driver: { did: string; token: string }): Promise<string> =>
    (await must(http().get(`/v1/sbg/fleet/drivers/${encodeURIComponent(driver.did)}/session`).set(bearer(driver.token)), 200)).handoverPass as string;

  it('8 · the first parcel: taken in at one shop, handed to the driver, arrived at the other, and collected with the code', async () => {
    const sender = '+254722000001';
    const receiver = '+254722000002';
    const sent = texts.length;
    const taken = await must(
      // Timed at the counter by the shop's app: the pilot's take-in time (step 12).
      http().post('/v1/sbg/parcels/accept').set(bearer(mamaSarah.token)).send({ agentDid: mamaSarah.did, parcelId: 'QR-FIRST-0001', size: 'M', destZone: 'Westlands', nothingForbidden: true, senderMobile: sender, receiverMobile: receiver, dropoffPhotoRef: await photoOver(app.getHttpServer(), bearer(mamaSarah.token)), takeInSeconds: 24 }),
    );
    expect(taken).toMatchObject({ parcelId: 'QR-FIRST-0001', originZone: 'Nairobi CBD', destZone: 'Westlands', collectingEntityId: kenya, takeInPromise: 'ours' });
    // The code that will release it is given to the SENDER, at the counter, and to nobody else.
    const code = taken.otp as string;
    expect(code).toMatch(/^\d{4,8}$/);

    // Amos shows the badge on his own phone: its number alone hands over nothing — and shows nobody what is due.
    const bare = await http().post('/v1/sbg/parcels/handover').set(bearer(mamaSarah.token)).send({ agentDid: mamaSarah.did, driverBadgeId: amos.badgeId, parcelIds: ['QR-FIRST-0001'] });
    expect([bare.status, bare.body.code]).toEqual([403, 'DRIVER_PASS_NEEDED']);
    const peek = await http().post('/v1/sbg/parcels/handover/manifest').set(bearer(mamaSarah.token)).send({ agentDid: mamaSarah.did, driverBadgeId: amos.badgeId });
    expect([peek.status, peek.body.code]).toEqual([403, 'DRIVER_PASS_NEEDED']);
    // With the pass, the bus's list: what this shop must scan onto it — the parcel taken in for where the bus goes.
    const list = await must(http().post('/v1/sbg/parcels/handover/manifest').set(bearer(mamaSarah.token)).send({ agentDid: mamaSarah.did, driverBadgeId: await passOf(amos) }));
    expect(list).toMatchObject({ destZone: 'Westlands', driverDid: amos.did, parcels: [expect.objectContaining({ parcelId: 'QR-FIRST-0001', size: 'M', destZone: 'Westlands' })] });
    const handed = await must(http().post('/v1/sbg/parcels/handover').set(bearer(mamaSarah.token)).send({ agentDid: mamaSarah.did, driverBadgeId: await passOf(amos), parcelIds: ['QR-FIRST-0001'] }));
    expect(handed).toMatchObject({ driverDid: amos.did, handed: ['QR-FIRST-0001'], rejected: [], shortShipped: false });
    // 2026-12-13 — THE SHEET OF THE HAND-OVER (the counter, round C, item 8): kept, and Amos asked on his bell to confirm it.
    const inbox = async (token: string) => (await must(http().get('/v1/sbg/notifications/inbox').set(bearer(token)), 200)).items as Array<{ kind: string; title: string; body: string; link?: string }>;
    expect((await inbox(amos.token)).find((n) => n.kind === 'handed_loose')).toMatchObject({ title: 'Mama Sarah Shop handed you parcels', body: 'Parcels on the list: 1. Check they are all with you, and say so in one tap.', link: '/?go=handed-loose' });
    const mine = (await must(http().get('/v1/sbg/handed-loose/mine').set(bearer(amos.token)), 200)).items as Array<{ manifestId: string; parcels: string[]; shopName: string }>;
    expect(mine[0]).toMatchObject({ manifestId: handed.manifestId, parcels: ['QR-FIRST-0001'], shopName: 'Mama Sarah Shop' });
    // Only his: the shop cannot answer for him, and a parcel not on the sheet is refused before anything is kept.
    expect((await http().post(`/v1/sbg/handed-loose/${handed.manifestId}/answer`).set(bearer(mamaSarah.token)).send({})).status).toBe(403);
    const stranger = await http().post(`/v1/sbg/handed-loose/${handed.manifestId}/answer`).set(bearer(amos.token)).send({ missing: ['QR-NOT-ON-IT'] });
    expect([stranger.status, stranger.body.detail]).toEqual([400, 'Parcel QR-NOT-ON-IT is not on this hand-over list']);
    // He says it is with him: the sheet says so, once; a second answer changes nothing.
    expect(await must(http().post(`/v1/sbg/handed-loose/${handed.manifestId}/answer`).set(bearer(amos.token)).send({}))).toMatchObject({ answeredAt: expect.any(String) });
    const again = await must(http().post(`/v1/sbg/handed-loose/${handed.manifestId}/answer`).set(bearer(amos.token)).send({ missing: ['QR-FIRST-0001'] }));
    expect(again.missing).toBeUndefined();
    // The shop reads its sheet with his answer; with nothing missing, there is nothing for it to answer, and its bell is quiet.
    const sheets = (await must(http().get(`/v1/sbg/agents/${mamaSarah.did}/handovers`).set(bearer(mamaSarah.token)), 200)).items as Array<{ manifestId: string; answeredAt?: string; missing?: string[] }>;
    expect(sheets.find((s) => s.manifestId === handed.manifestId)).toMatchObject({ answeredAt: expect.any(String) });
    const nothing = await http().post(`/v1/sbg/agents/${mamaSarah.did}/handovers/${handed.manifestId}/answer`).set(bearer(mamaSarah.token)).send({ text: 'It left with him' });
    expect([nothing.status, nothing.body.detail]).toEqual([400, 'The driver said every parcel on this list is with them: there is nothing to answer']);
    expect((await inbox(mamaSarah.token)).some((n) => n.kind === 'handover_short')).toBe(false);
    // Another shop does not read Mama Sarah's sheets.
    expect((await http().get(`/v1/sbg/agents/${mamaSarah.did}/handovers`).set(bearer(riverside.token))).status).toBe(403);
    expect(await must(http().post('/v1/sbg/parcels/QR-FIRST-0001/arrive').set(bearer(riverside.token)).send({ destAgentDid: riverside.did }))).toMatchObject({ status: 'Ready_For_Pickup', binSlot: expect.any(String) });

    // The shop holding it never learns the code: what it reads back carries none. Looked for as a number of its own:
    // a random id in the record may hold the same digits by chance (the deploy of 66fdcd44 stopped at "1099" inside a DID).
    const held = await must(http().get('/v1/sbg/parcels/QR-FIRST-0001').set(bearer(riverside.token)), 200);
    expect(JSON.stringify(held)).not.toMatch(new RegExp(`(^|[^0-9A-Za-z_-])${code}($|[^0-9A-Za-z_-])`));
    // A wrong code leaves it on the shelf; the right one hands it over.
    const wrong = code === '0000' ? '1111' : '0000';
    const refused = await http().post('/v1/sbg/parcels/QR-FIRST-0001/pickup').set(bearer(riverside.token)).send({ agentDid: riverside.did, otp: wrong, deliveredPhotoRef: await photoOver(app.getHttpServer(), bearer(riverside.token)) });
    expect(refused.status).toBeGreaterThanOrEqual(400);
    expect((await must(http().get('/v1/sbg/parcels/QR-FIRST-0001').set(bearer(riverside.token)), 200)).status).toBe('Ready_For_Pickup');
    // Not by another shop, even with the right code in hand: it is on Riverside's shelf.
    const elsewhere = await http().post('/v1/sbg/parcels/QR-FIRST-0001/pickup').set(bearer(mamaSarah.token)).send({ agentDid: mamaSarah.did, otp: code, deliveredPhotoRef: await photoOver(app.getHttpServer(), bearer(mamaSarah.token)) });
    expect([elsewhere.status, elsewhere.body.code]).toEqual([403, 'WRONG_PUDO']);
    await must(http().post('/v1/sbg/parcels/QR-FIRST-0001/pickup').set(bearer(riverside.token)).send({ agentDid: riverside.did, otp: code, deliveredPhotoRef: await photoOver(app.getHttpServer(), bearer(riverside.token)) }));
    expect((await must(http().get('/v1/sbg/parcels/QR-FIRST-0001').set(bearer(riverside.token)), 200)).status).toBe('Delivered');

    // NOBODY WAS TEXTED about the parcel: on a live server a text carries a sign-in code and nothing else. A receiver
    // hears that it arrived only through the app, if they hold it — and learns the code from the sender.
    expect(texts.slice(sent)).toEqual([]);
  });

  it('9 · what the day left behind: each shop was paid for what it did, and the Kenyan company’s books balance to the shilling', async () => {
    const cents = (n: number) => Math.round(n * 100) / 100;
    const float = async (shop: Shop) => (await must(http().get(`/v1/sbg/agents/${encodeURIComponent(shop.did)}/can-transact`).set(bearer(shop.token)), 200)).balance as number;
    // The shop that took it in paid for the journey out of its float and was paid for handing the batch to the driver.
    expect(await float(mamaSarah)).toBe(cents(60 - WHOLESALE + HANDOVER_FEE));
    // The shop that received it was paid at least its own fee (1.50, set when it signed up) the moment the parcel was on its
    // shelf, and the release added only what its company's figures came to beyond that — here nothing (the user,
    // 2026-10-26: "shops are at minimum paid the fee they set").
    const ownFee = 1.5;
    const received = Math.max(ownFee, cents(SHELVING_FEE + RELEASE_FEE));
    expect(await float(riverside)).toBe(cents(60 + received));

    const books = await must(http().get(`/v1/sbg/entities/${kenya}/books`).set(bearer(amina)), 200);
    const account = (code: string) => (books.accounts as Array<{ code: string; balance: number; currency: string }>).filter((a) => a.code === code);
    expect(books.integrity).toEqual({ balanced: true, drift: 0 });
    expect(books.accounts.every((a: { currency: string }) => a.currency === 'KES')).toBe(true);
    // Held: the two payments in. Owed back: the two floats. Earned: the journey. Paid out: the three steps of work.
    expect(account('cash.custody').map((a) => a.balance)).toEqual([120]);
    expect(cents(-account('deposit.agent').reduce((sum, a) => sum + a.balance, 0))).toBe(cents((await float(mamaSarah)) + (await float(riverside))));
    expect(account('revenue').map((a) => cents(-a.balance))).toEqual([WHOLESALE]);
    expect(account('expense.provider_fees').map((a) => cents(a.balance))).toEqual([cents(HANDOVER_FEE + received)]);
  });

  /* ------------------------------------------- the second day: the shelf, and a dispute -- */

  /*
   * The user, 2026-10-12: returns are not part of the first test, "but dispute, chaos shelving etc is". Neither was
   * walked here: the first parcel was given a slot and collected, and nothing was ever reported broken.
   */
  const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  /** A parcel from Mama Sarah's counter to Riverside's shelf, carried by Amos. Returns the code the SENDER was given. */
  const toRiverside = async (parcelId: string, sender: string, receiver: string): Promise<{ code: string; slot: string }> => {
    const taken = await must(
      http().post('/v1/sbg/parcels/accept').set(bearer(mamaSarah.token)).send({ agentDid: mamaSarah.did, parcelId, size: 'M', destZone: 'Westlands', nothingForbidden: true, senderMobile: sender, receiverMobile: receiver, dropoffPhotoRef: await photoOver(app.getHttpServer(), bearer(mamaSarah.token)) }),
    );
    await must(http().post('/v1/sbg/parcels/handover').set(bearer(mamaSarah.token)).send({ agentDid: mamaSarah.did, driverBadgeId: await passOf(amos), parcelIds: [parcelId] }));
    const arrived = await must(http().post(`/v1/sbg/parcels/${parcelId}/arrive`).set(bearer(riverside.token)).send({ destAgentDid: riverside.did }));
    return { code: taken.otp as string, slot: arrived.binSlot as string };
  };
  type Slot = { label: string; occupiedBy?: string };
  const shelfOf = async (shop: Shop) => (await must(http().get(`/v1/sbg/agents/${encodeURIComponent(shop.did)}/shelf`).set(bearer(shop.token)), 200)) as { grid: Slot[]; capacity: number; available: number };
  const standing = (grid: Slot[]) => Object.fromEntries(grid.filter((s) => s.occupiedBy).map((s) => [s.label, s.occupiedBy]));
  /** A person with the Send app: their number confirmed by a texted code, a PIN of their own, signed in on that phone. */
  const aPerson = async (phone: string, email: string): Promise<string> => {
    const device = await enrol(phone, email, '48213');
    return (await must(http().post('/v1/sbg/identity/login').send({ phone, pin: '48213', device }))).token.access_token as string;
  };
  const inboxOf = async (token: string) => ((await must(http().get('/v1/sbg/notifications/inbox').set(bearer(token)), 200)).items as Array<{ kind: string; title: string; body: string }>);

  it('10 · the chaos shelf: every parcel has a slot of its own, the shop reads where each one stands, a slot comes back when its parcel goes — and a problem reported at the counter is recorded without stopping the hand-over', async () => {
    const empty = await shelfOf(riverside);
    expect(empty).toMatchObject({ capacity: 20, available: 20 });
    expect(standing(empty.grid)).toEqual({});

    const first = await toRiverside('QR-SHELF-0001', '+254722000011', '+254722000012');
    const second = await toRiverside('QR-SHELF-0002', '+254722000013', '+254722000014');
    // WHERE EACH ONE STANDS — two parcels, two places, and the shop's own screen says which is which.
    expect(first.slot).not.toBe(second.slot);
    const two = await shelfOf(riverside);
    expect(standing(two.grid)).toEqual({ [first.slot]: 'QR-SHELF-0001', [second.slot]: 'QR-SHELF-0002' });
    expect(two.available).toBe(18);
    // A shelf is its own shop's to read: the shop that sent them cannot see where they were put.
    await must(http().get(`/v1/sbg/agents/${encodeURIComponent(riverside.did)}/shelf`).set(bearer(mamaSarah.token)), 403);

    // THE SHOP MAY NOT RESHAPE ITS SHELF OUT FROM UNDER A PARCEL. Both stand in the first column; three rows of
    // it would take away the fourth, and a shelf of two rows would take away a slot something is standing in.
    const reshape = (rows: number, cols: number) => http().post(`/v1/sbg/agents/${encodeURIComponent(riverside.did)}/shelf`).set(bearer(riverside.token)).send({ rows, cols });
    const refused = await reshape(1, 6);
    expect(refused.status).toBeGreaterThanOrEqual(400);
    // Said as a person reads the place (2026-12-01): its colour and row, and the column's letter with the row beside it.
    expect(second.slot).toBe('Red-2');
    expect(refused.body.detail).toBe('Red-2 · A2 holds QR-SHELF-0002. Hand it over first, or keep the shelf large enough for that slot');
    expect((await reshape(1, 5)).body.detail).toBe('A shop keeps at least 6 slots (rows × columns)');
    expect((await reshape(2, 11)).body.detail).toMatch(/at most 10 columns/);
    expect(standing((await shelfOf(riverside)).grid)).toEqual({ [first.slot]: 'QR-SHELF-0001', [second.slot]: 'QR-SHELF-0002' });
    // Larger is always allowed, and nothing moves.
    await must(reshape(5, 5));
    expect(await shelfOf(riverside)).toMatchObject({ capacity: 25, available: 23 });

    // COLLECTED: its slot is free again, and the next parcel to arrive is put there — not on top of the one still waiting.
    await must(http().post('/v1/sbg/parcels/QR-SHELF-0001/pickup').set(bearer(riverside.token)).send({ agentDid: riverside.did, otp: first.code, deliveredPhotoRef: await photoOver(app.getHttpServer(), bearer(riverside.token)) }));
    expect(standing((await shelfOf(riverside)).grid)).toEqual({ [second.slot]: 'QR-SHELF-0002' });
    const third = await toRiverside('QR-SHELF-0003', '+254722000015', '+254722000016');
    expect(third.slot).toBe(first.slot);
    expect(standing((await shelfOf(riverside)).grid)).toEqual({ [first.slot]: 'QR-SHELF-0003', [second.slot]: 'QR-SHELF-0002' });

    // A PROBLEM REPORTED AT THE COUNTER — the customer is standing there. Nobody of ours decides anything: the Kenyan
    // company has stated no cover, so it pays nothing itself. The problem is recorded, a damage claim report is made on
    // the spot, and the parcel stays where it stands, collectable as it was.
    const proof = (await must(http().post('/v1/sbg/media').set(bearer(riverside.token)).send({ kind: 'dispute', dataUrl: PNG }))).mediaId as string;
    const reported = await must(http().post('/v1/sbg/parcels/QR-SHELF-0002/dispute').set(bearer(riverside.token)).send({ reason: 'The box is torn open at one corner', photoProofRef: proof }));
    expect(reported.status).toBe('Ready_For_Pickup');
    expect(reported.dispute).toMatchObject({ state: 'resolved', decision: 'report_only', origin: 'counter', award: 0 });
    expect(standing((await shelfOf(riverside)).grid)[second.slot]).toBe('QR-SHELF-0002');
    // Pressed again, it is one report to a parcel.
    const again = await http().post('/v1/sbg/parcels/QR-SHELF-0002/dispute').set(bearer(riverside.token)).send({ reason: 'And dented', photoProofRef: proof });
    expect([again.status >= 400, again.body.detail]).toEqual([true, expect.stringMatching(/already reported on this parcel/)]);

    // NOTHING WAITS FOR STAFF. Their queue of things to decide is empty; what they have is the list of reports made.
    expect((await must(http().get('/v1/sbg/disputes').set(bearer(amina)), 200)).disputes).toEqual([]);
    await must(http().get('/v1/sbg/disputes').set(bearer(riverside.token)), 403);
    const made = (await must(http().get('/v1/sbg/damage-reports').set(bearer(amina)), 200)).items as Array<Record<string, unknown>>;
    expect(made).toEqual([expect.objectContaining({ parcelId: 'QR-SHELF-0002', number: 'DCR-QR-SHELF-0002', origin: 'counter', reason: 'The box is torn open at one corner', heldBy: 'Riverside Corner' })]);
    await must(http().get('/v1/sbg/damage-reports').set(bearer(riverside.token)), 403);

    // THE SHOP THAT REPORTED IT reads the report it caused; the shop the parcel came from does not; nobody signed out does.
    const report = await must(http().get('/v1/sbg/parcels/QR-SHELF-0002/damage-report').set(bearer(riverside.token)), 200);
    expect(report.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(report.body.statement).toMatch(/does not judge a claim for damage or loss/);
    expect(report.body.terms).toMatchObject({ promise: 'ours', coverLimit: 0, currency: 'KES' });
    expect(report.body.problem).toMatchObject({ origin: 'counter', reason: 'The box is torn open at one corner', shop: 'Riverside Corner', heldBy: { kind: 'shop', name: 'Riverside Corner' } });
    expect((report.body.custody as Array<{ holder: { kind: string; name: string } }>).map((leg) => leg.holder.name)).toEqual(['Mama Sarah Shop', expect.any(String), 'Riverside Corner']);
    // Whoever carried it is named as who the network contracts with, and no person's number is in it.
    expect(JSON.stringify(report)).not.toMatch(/\+2547|did:glos:person/);
    await must(http().get('/v1/sbg/parcels/QR-SHELF-0002/damage-report').set(bearer(mamaSarah.token)), 404);
    await must(http().get('/v1/sbg/parcels/QR-SHELF-0002/damage-report'), 401);
    // A shop reads; it does not hand the report to anybody. That is for whoever the report is for.
    await must(http().post('/v1/sbg/parcels/QR-SHELF-0002/damage-report/links').set(bearer(riverside.token)), 403);

    // THE SHOP IS TOLD, with the slot; and the parcel is handed over like any other.
    const told = (await inboxOf(riverside.token)).find((n) => n.kind === 'claim_decided');
    expect(told).toMatchObject({ title: 'The damage claim report for parcel QR-SHELF-0002 is made', body: `The receiver has it in their app. It is on your shelf at ${second.slot} · A2, and can be handed over as any parcel.` });
    await must(http().post('/v1/sbg/parcels/QR-SHELF-0002/pickup').set(bearer(riverside.token)).send({ agentDid: riverside.did, otp: second.code, deliveredPhotoRef: await photoOver(app.getHttpServer(), bearer(riverside.token)) }));
    expect(standing((await shelfOf(riverside)).grid)).toEqual({ [first.slot]: 'QR-SHELF-0003' });
    // What happened afterwards is not in the report: it is as it was made.
    expect((await must(http().get('/v1/sbg/parcels/QR-SHELF-0002/damage-report').set(bearer(riverside.token)), 200)).sha256).toBe(report.sha256);
  });

  it('11 · a problem reported by the receiver, to its end: a damage claim report is made at once, nobody of ours decides anything, and the receiver hands it to whoever they choose', async () => {
    const SENDER = '+254722000021';
    const RECEIVER = '+254722000022';
    const sent = texts.length;
    const receiver = await aPerson(RECEIVER, 'wanjiku@people.sbg-rehearsal.org');
    const sender = await aPerson(SENDER, 'otieno@people.sbg-rehearsal.org');
    // The only texts of this whole step: the two sign-in codes. Nothing about a parcel is ever texted.
    const codes = texts.slice(sent);
    expect(codes.map((t) => t.to).sort()).toEqual([SENDER, RECEIVER].sort());

    const { code } = await toRiverside('QR-BROKEN-0001', SENDER, RECEIVER);
    const mine = `/v1/sbg/identity/parcels/QR-BROKEN-0001`;
    const itsReport = '/v1/sbg/parcels/QR-BROKEN-0001/damage-report';
    // It is theirs to follow the moment it exists: the number given at the counter is the whole of the link.
    expect(await must(http().get(mine).set(bearer(receiver)), 200)).toMatchObject({ relation: 'received', status: 'Ready_For_Pickup' });
    expect(await must(http().get(mine).set(bearer(sender)), 200)).toMatchObject({ relation: 'sent' });
    // A problem cannot be reported on a parcel nobody has opened yet — and there is no report on a parcel with no problem.
    const photo = (await must(http().post('/v1/sbg/media').set(bearer(receiver)).send({ kind: 'dispute', dataUrl: PNG }))).mediaId as string;
    const early = await http().post(`${mine}/dispute`).set(bearer(receiver)).send({ reason: 'Broken', photoRef: photo });
    expect(early.status).toBeGreaterThanOrEqual(400);
    await must(http().get(itsReport).set(bearer(receiver)), 404);
    await must(http().get(itsReport).set(bearer(amina)), 404);

    await must(http().post('/v1/sbg/parcels/QR-BROKEN-0001/pickup').set(bearer(riverside.token)).send({ agentDid: riverside.did, otp: code, deliveredPhotoRef: await photoOver(app.getHttpServer(), bearer(riverside.token)) }));
    // REPORTED, from the receiver's own app, with a photograph. Not by the sender, whose parcel it also is.
    await must(http().post(`${mine}/dispute`).set(bearer(sender)).send({ reason: 'Broken', photoRef: photo }), 404);
    const reported = await must(http().post(`${mine}/dispute`).set(bearer(receiver)).send({ reason: 'The screen is cracked from corner to corner', photoRef: photo }));
    // NOBODY OF OURS DECIDES IT. The parcel is what it factually is — delivered — and the answer is the report.
    expect(reported).toMatchObject({ status: 'Delivered', disputeOutcome: { origin: 'buyer', decision: 'report_only' }, damageReport: { number: 'DCR-QR-BROKEN-0001' } });
    expect(reported.disputeOutcome).not.toHaveProperty('award');
    // One report to a parcel.
    const twice = await http().post(`${mine}/dispute`).set(bearer(receiver)).send({ reason: 'And the back is scratched', photoRef: photo });
    expect([twice.status >= 400, twice.body.detail]).toEqual([true, expect.stringMatching(/already reported on this parcel/)]);

    // STAFF HAVE NOTHING TO DECIDE, and cannot decide it anyway: no award, by anybody, under any name.
    expect((await must(http().get('/v1/sbg/disputes').set(bearer(brian)), 200)).disputes).toEqual([]);
    const awarded = await http().post('/v1/sbg/disputes/QR-BROKEN-0001/resolve').set(bearer(brian)).send({ decision: 'upheld', award: 40, note: 'It broke in our hands.' });
    expect(awarded.status).toBeGreaterThanOrEqual(400);
    // NOR CAN A COMPANY BE MADE TO PAY by stating cover for it: that door is not open yet, and says why.
    const cover = await http().post(`/v1/sbg/entities/${kenya}/insurance`).set(bearer(amina)).send({ freeLimit: 5000 });
    expect([cover.status >= 400, cover.body.detail]).toEqual([true, expect.stringMatching(/A company cannot state cover yet/)]);
    // What staff do have: the list of reports made, both of today's, newest first.
    const made = (await must(http().get('/v1/sbg/damage-reports').set(bearer(brian)), 200)).items as Array<{ parcelId: string; origin: string }>;
    expect(made.map((r) => [r.parcelId, r.origin])).toEqual([['QR-BROKEN-0001', 'buyer'], ['QR-SHELF-0002', 'counter']]);

    // THE REPORT IS THE RECEIVER'S: what they wrote, their photograph, and the record of every hand before theirs.
    const report = await must(http().get(itsReport).set(bearer(receiver)), 200);
    expect(report.body.number).toBe('DCR-QR-BROKEN-0001');
    expect(report.body.problem).toMatchObject({ origin: 'buyer', reason: 'The screen is cracked from corner to corner', parcelWas: 'handed over to the receiver' });
    expect((report.body.photographs as Array<{ what: string; mediaId?: string }>).find((x) => x.what === 'problem')).toMatchObject({ mediaId: photo });
    expect((report.body.custody as Array<{ holder: { name: string } }>).slice(0, 3).map((leg) => leg.holder.name)).toEqual(['Mama Sarah Shop', expect.any(String), 'Riverside Corner']);
    expect(JSON.stringify(report)).not.toMatch(/\+2547|did:glos:person|Brian|Amina/);
    // THE SENDER HAS A RIGHT TO A COPY (the user, 2026-10-15): the same report, the same fingerprint. A shop that never
    // held the report's parcel is told nothing.
    expect((await must(http().get(itsReport).set(bearer(sender)), 200)).sha256).toBe(report.sha256);
    await must(http().get(itsReport).set(bearer(mamaSarah.token)), 404);
    // …and on their own view of the parcel: how it ended and where the report is — the view itself carries none of
    // what the receiver wrote or photographed; the report is where those are.
    const senderNow = await must(http().get(mine).set(bearer(sender)), 200);
    expect(senderNow).toMatchObject({ status: 'Delivered', disputeOutcome: { decision: 'report_only' }, damageReport: { number: 'DCR-QR-BROKEN-0001' } });
    expect(JSON.stringify(senderNow)).not.toContain('cracked');
    expect(JSON.stringify(senderNow)).not.toContain(photo);

    // AFTER HANDOVER THE REPORT DOES NOT CHANGE: what the receiver finds later is a NOTE beside it, outside our jurisdiction.
    await must(http().post(`${itsReport}/notes`).set(bearer(sender)).send({ text: 'Not mine to add' }), 403);
    const notePhoto = (await must(http().post('/v1/sbg/media').set(bearer(receiver)).send({ kind: 'dispute', dataUrl: PNG }))).mediaId as string;
    const note = await must(http().post(`${itsReport}/notes`).set(bearer(receiver)).send({ text: 'At home: the charger inside the box is melted too, the box itself unmarked.', photoRefs: [notePhoto] }));
    expect(note).toMatchObject({ by: 'receiver', text: 'At home: the charger inside the box is melted too, the box itself unmarked.', statement: expect.stringMatching(/outside SeeBuyGet’s jurisdiction/) });
    const withNote = await must(http().get(itsReport).set(bearer(sender)), 200);
    expect(withNote.sha256).toBe(report.sha256);
    expect(withNote.notes).toEqual([expect.objectContaining({ sha256: note.sha256 })]);
    expect((await inboxOf(sender)).map((n) => n.title)).toContain('The receiver added a note to the report on parcel QR-BROKEN-0001');

    // BOTH ARE TOLD, each in their own inbox — and neither is told anything was upheld, refused or owed.
    const toReceiver = (await inboxOf(receiver)).find((n) => n.kind === 'claim_decided');
    expect(toReceiver).toEqual(expect.objectContaining({ title: 'A damage claim report was made for parcel QR-BROKEN-0001', body: 'It holds the record of who held your parcel, and the photographs. Open the parcel to read it, or to pass it to an insurer.' }));
    const toSender = (await inboxOf(sender)).find((n) => n.kind === 'claim_decided' && n.title.startsWith('A problem was reported'));
    expect(toSender).toEqual(expect.objectContaining({ title: 'A problem was reported on parcel QR-BROKEN-0001', body: 'A damage claim report was made. A copy is yours: open the parcel in your app to read it, keep the file, or pass it to an insurer.' }));

    // HANDED ON BY A LINK THE RECEIVER MAKES — to an insurer, to whoever they choose. Not staff. (The sender may make links
    // of their own to their copy; those are theirs, and the receiver neither sees nor stops them.)
    await must(http().post(`${itsReport}/links`).set(bearer(brian)), 403);
    const link = await must(http().post(`${itsReport}/links`).set(bearer(receiver)));
    const key = String(link.url).split('#report=')[1];
    expect(key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Whoever holds it opens it with nobody signed in: first what it is, then the file.
    expect(await must(http().post('/v1/sbg/damage-report-links/look').send({ token: key }), 200)).toMatchObject({ state: 'ready', number: 'DCR-QR-BROKEN-0001', sha256: report.sha256 });
    const file = await http().post('/v1/sbg/damage-report-links/fetch').send({ token: key }).buffer(true).parse((res, done) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => done(null, Buffer.concat(chunks)));
    });
    expect([file.status, String(file.headers['content-type']), String(file.headers['content-disposition'])]).toEqual([200, 'application/zip', 'attachment; filename="damage-claim-report-QR-BROKEN-0001.zip"']);
    const inside = (file.body as Buffer).toString('latin1');
    for (const name of ['damage-claim-report.html', 'report.json', 'README.txt', `photographs/problem-${photo}.png`]) expect(inside).toContain(name);
    expect(inside).toContain(report.sha256);
    // The receiver sees that it was opened, and can stop it; after that it opens nothing.
    expect((await must(http().get(`${itsReport}/links`).set(bearer(receiver)), 200)).items).toEqual([expect.objectContaining({ linkId: link.link.linkId, state: 'ready', opened: 1 })]);
    await must(http().post(`${itsReport}/links/${link.link.linkId}/cancel`).set(bearer(receiver)), 200);
    expect(await must(http().post('/v1/sbg/damage-report-links/look').send({ token: key }), 200)).toEqual({ state: 'cancelled', expiresAt: expect.any(String) });
    expect((await http().post('/v1/sbg/damage-report-links/fetch').send({ token: key })).status).toBeGreaterThanOrEqual(400);
    await must(http().post('/v1/sbg/damage-report-links/look').send({ token: 'A'.repeat(43) }), 404);

    // NOBODY WAS TEXTED about any of it: a text carries a sign-in code and nothing else.
    expect(texts.slice(sent)).toEqual(codes);

    // NO MONEY MOVED: nothing was awarded and nothing is owed — and the Kenyan company's books still balance.
    const books = await must(http().get(`/v1/sbg/entities/${kenya}/books`).set(bearer(amina)), 200);
    expect(books.integrity).toEqual({ balanced: true, drift: 0 });
    const account = (code: string) => (books.accounts as Array<{ code: string; balance: number }>).filter((x) => x.code === code).reduce((sum, x) => sum + x.balance, 0);
    expect(account('expense.claims')).toBe(0);
    expect(account('payable.claim')).toBe(0);
  });

  it('12 · the pilot’s first week, as the day went: the four numbers the compendium judges it on — and a finished week is frozen', async () => {
    const board = await must(http().get('/v1/sbg/pilot').set(bearer(amina)), 200);
    const week = board.thisWeek;
    // A week runs Sunday to Saturday, named by its first day.
    expect(week).toMatchObject({ frozen: false, week: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/) });
    expect(new Date(week.from).getUTCDay()).toBe(0);
    // Every parcel due onto a bus was scanned onto it.
    expect(week.handshake).toMatchObject({ missed: 0, rate: 1 });
    expect(week.handshake.handed).toBeGreaterThan(0);
    // Nothing lost; the two problems reported (one at the counter, one by a receiver) count against it.
    expect(week.loss).toMatchObject({ lost: 0, damaged: 2 });
    expect(week.loss.rate).toBeCloseTo(2 / week.loss.takenIn, 4);
    // The one take-in the counter timed.
    expect(week.takeIn).toEqual({ timed: 1, medianSeconds: 24, p90Seconds: 24 });
    // Week 1 of the pilot: both shops worked a counter, and both are working it.
    expect(week.retention).toEqual({ pilotWeek: 1, original: 2, active: 2, rate: 1 });
    expect(board.weeks).toEqual([]);
    expect(board.targets).toMatchObject({ handshake: 0.95, loss: 0.01, takeInSeconds: 30, retention: 0.8, retentionAtWeek: 8 });
    // Not a shop's to read.
    await must(http().get('/v1/sbg/pilot').set(bearer(mamaSarah.token)), 403);

    // A week later the first week is over: frozen, with its fingerprint — and never counted again, whatever lands in it after.
    const pilot = app.get(PilotService);
    const nextWeek = Date.parse(week.to) + 3_600_000;
    const frozen = pilot.board(nextWeek).weeks[0];
    expect(frozen).toMatchObject({ week: week.week, frozen: true, sha256: expect.stringMatching(/^[0-9a-f]{64}$/), takeIn: { timed: 1, medianSeconds: 24, p90Seconds: 24 } });
    pilot.noteTakeIn('QR-LATE-TIMED', mamaSarah.did, 50, Date.parse(week.from) + 60_000);
    expect(pilot.board(nextWeek).weeks[0]).toEqual(frozen);
  });

  it('13 · evidence that lasts: every fingerprint the day handed out is kept, chained to the one before it — and a shop does not read it', async () => {
    const evidence = await must(http().get('/v1/sbg/evidence').set(bearer(amina)), 200);
    // A day of take-ins, handovers, arrivals, hand-outs and two reports: each a fingerprint, each kept.
    expect(evidence.ledger).toMatchObject({ whole: true });
    expect(evidence.ledger.anchors).toBeGreaterThan(10);
    // Nothing is kept on disk under a test, so there is no store to claim: said, not hidden.
    expect(evidence.store).toEqual({ engine: 'files', claimed: false });
    await must(http().get('/v1/sbg/evidence').set(bearer(mamaSarah.token)), 403);
  });
});
