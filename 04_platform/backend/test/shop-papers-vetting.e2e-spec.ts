import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { AgentService } from '../src/modules/pudo/agent.service';
import { MediaService } from '../src/modules/pudo/media.service';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * 2026-12-14 — A JOINING SHOP'S PAPERS, ON ITS ROW (the owner: "fix weaknesses as recommended"). The row counted three papers
 * and showed one: the owner's ID and the photo of the shop's front were never shown, and the ID photo was deleted unseen, while
 * the help told the shop that staff see them. Now each of the three opens for staff who check papers in the shop's own country,
 * through the door of that shop's papers: not for another country's, not for another role, not for the shop, not a picture it
 * did not send, and none once staff have decided — the owner's ID photo is deleted with the decision, either way.
 */
describe('a joining shop’s papers, read by staff who check papers in its country, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const person = (name: string, roles: string[], countries: string[]) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles, countries });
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

  it('opens each of the three for vetting staff of the shop’s country, and none of them once they have decided', async () => {
    const setupKey = bearer((await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string);
    const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
    const first = person('first', ALL, ['*']);
    const made = (await http().post('/v1/sbg/operators').set(setupKey).send(first).expect(201)).body;
    const firstToken = await signIn(first.email, made.temporaryPassword);
    const join = async (who: ReturnType<typeof person>, approver: Record<string, string>) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(bearer(firstToken)).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(approver).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: tokenOf(invited.link), code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return bearer(await signIn(who.email, `${who.email}-pw-9`));
    };
    // A second who works everywhere (the setup key approves while the first is alone); then a vetter in Kenya, one in Zambia,
    // and a colleague in Kenya who answers people (support) and does not check papers.
    const second = await join(person('second', ALL, ['*']), setupKey);
    const vera = await join(person('vera', ['vetting'], ['KE']), second);
    const zola = await join(person('zola', ['vetting'], ['ZM']), second);
    const sam = await join(person('sam', ['support'], ['KE']), second);

    /** A Kenyan shop that sent its three papers, and one more picture it took and did not send. */
    const aShop = async (n: number) => {
      const hours = { open: '07:00', close: '19:00' };
      const name = `Duka la Karatasi ${tag}-${n}`;
      const did = (
        await staffOnboardsShop(() => http(), setupKey, {
          shopName: name, zone: `Papers${tag}${n}`, country: 'KE', location: { lat: -1.286, lng: 36.817 }, landmark: 'by the market', shelf: { rows: 3, cols: 3 },
          openingHours: { mon: hours, tue: hours, wed: hours, thu: hours, fri: hours, sat: hours, sun: null },
          fullName: `${name} owner`, nationalId: `ID-PAPERS-${tag}-${n}`, mobile: `+2547${tag}${n}`, deviceImei: `IMEI-PAPERS-${tag}-${n}`,
          requirements: { androidVersion: 13, reliablePower: true, tradingLicence: `TL-${tag}`, criminalRecordClear: true },
        })
      ).body.did as string;
      const shop = bearer((await http().post('/v1/auth/token').send({ role: 'agent', did }).expect(201)).body.access_token);
      const photo = async (kind: string) =>
        (await http().post('/v1/sbg/media').set(shop).send({ kind, dataUrl: `data:image/png;base64,${Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from(`${kind}:${did}:${n}`)]).toString('base64')}` }).expect(201)).body.mediaId as string;
      const papers = { tradingLicenceRef: await photo('kyc_licence'), idCopyRef: await photo('kyc_id'), shopPhotoRefs: [await photo('shop')] };
      const notSent = await photo('shop');
      await http().post(`/v1/sbg/agents/${did}/submit-kyc`).set(shop).send(papers).expect(201);
      return { did, shop, papers, notSent, all: [papers.tradingLicenceRef, papers.idCopyRef, ...papers.shopPhotoRefs] };
    };
    const paper = (who: Record<string, string>, did: string, ref: string, variant?: 'thumb') => http().get(`/v1/sbg/agents/${did}/papers/${ref}`).query(variant ? { variant } : {}).set(who);

    const a = await aShop(1);
    // The row is hers to read, in Kenya, with the three; not his, in Zambia.
    const queueOf = async (who: Record<string, string>) => ((await http().get('/v1/sbg/agents/kyc-queue').set(who).expect(200)).body as Array<{ did: string; kyc?: Record<string, unknown> }>).find((r) => r.did === a.did);
    expect((await queueOf(vera))?.kyc).toMatchObject({ tradingLicenceRef: a.papers.tradingLicenceRef, idCopyRef: a.papers.idCopyRef, shopPhotoRefs: a.papers.shopPhotoRefs });
    expect(await queueOf(zola)).toBeUndefined();

    // Each of the three opens for her, full size and small, never to be kept by the browser.
    for (const ref of a.all) {
      const full = await paper(vera, a.did, ref).expect(200);
      expect(full.headers['cache-control']).toBe('private, no-store');
      expect(full.headers['content-type']).toMatch(/^image\/png/);
      await paper(vera, a.did, ref, 'thumb').expect(200);
    }
    // And for a colleague who works everywhere.
    await paper(bearer(firstToken), a.did, a.papers.idCopyRef).expect(200);
    // Not for Zambia's vetter: the shop answers as one that does not exist.
    expect((await paper(zola, a.did, a.papers.idCopyRef).expect(404)).body.detail).toBe('Not found');
    // Not for a Kenyan colleague who does not check papers.
    expect((await paper(sam, a.did, a.papers.idCopyRef).expect(403)).body.detail).toMatch(/vetting/);
    // Not for the shop itself: it sent them; staff read them.
    await paper(a.shop, a.did, a.papers.idCopyRef).expect(403);
    // Only what it sent: a picture it took and did not send is not one of its papers, nor is another shop's.
    await paper(vera, a.did, a.notSent).expect(404);
    const b = await aShop(2);
    await paper(vera, a.did, b.papers.idCopyRef).expect(404);
    // What staff opened: each look is kept, with who looked and the shop's country.
    const opened = (await http().get('/v1/sbg/staff-reads').query({ country: 'KE' }).set(bearer(firstToken)).expect(200)).body.items as Array<{ byName: string; record: string; countries?: string[] }>;
    expect(opened.find((r) => r.byName === `vera ${tag}` && r.record === `${a.did} · ${a.papers.idCopyRef}`)?.countries).toEqual(['KE']);

    // She lets it in: the owner's ID photo is deleted now; the licence and the front are kept as the shop's record, with her name.
    await http().post(`/v1/sbg/agents/${a.did}/kyc-decision`).set(vera).send({ approve: true, licenceExpiresAt: '2099-12-31' }).expect(201);
    const media = app.get(MediaService);
    expect(media.get(a.papers.idCopyRef)).toBeUndefined();
    expect([media.get(a.papers.tradingLicenceRef)?.status, media.get(a.papers.shopPhotoRefs[0])?.status]).toEqual(['active', 'active']);
    const approved = app.get(AgentService).get(a.did);
    expect(approved.kyc?.idCopyRef).toBeUndefined();
    expect(approved.kyc).toMatchObject({ idPhotoDeletedAt: expect.any(String) });
    expect(approved.licence).toMatchObject({ copyRef: a.papers.tradingLicenceRef, recordedBy: `vera ${tag}` });
    // Decided, its papers no longer open through its row's door.
    for (const ref of a.all) await paper(vera, a.did, ref).expect(404);

    // She refuses the other, with why: every paper it sent is deleted — the owner's ID, and (2026-12-14) the licence and the front
    // too, nothing having been decided on them — and it sends all three again. What stays is the reason and who refused.
    await http().post(`/v1/sbg/agents/${b.did}/kyc-decision`).set(vera).send({ approve: false, reason: 'The licence photo is blurred' }).expect(201);
    for (const ref of b.all) expect(media.get(ref)).toBeUndefined();
    // A picture it took and never sent is not a paper of the refused application: it waits for the shop, as before.
    expect(media.get(b.notSent)?.status).toBe('active');
    expect(app.get(AgentService).get(b.did).kycRejection).toMatchObject({ reason: 'The licence photo is blurred', by: `vera ${tag}` });
    for (const ref of b.all) await paper(vera, b.did, ref).expect(404);
  });
});
