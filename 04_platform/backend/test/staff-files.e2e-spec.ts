import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { applyBodyLimits, bodyLimitFor } from '../src/body-limits';
import { readProviderEventsRaw } from '../src/foundation/mail/provider-events.raw';
import { UPLOAD_LIMITS } from '../src/foundation/media/upload-limits';
import { StaffNoticeService } from '../src/modules/pudo/staff-notice.service';
import { staffOnboardsShop } from './staff-onboards-a-shop';

/**
 * THE STAFF LIBRARY, OVER THE WIRE (the owner, 2026-12-13: "a folder structure in the console for staff per country and I can
 * store these files in the marketing folder"; "All 3 as recommended") — through the booted application, started as main.ts
 * starts it. Staff of Ethiopia keep Ethiopia's shelf and read every country's; Kenya's staff reach nothing of Ethiopia's; one
 * folder is the administration role's; a proofreader is no working role; a file goes outside only once a second member of staff
 * approved it — by a link that ends, and to the shops of its country in their app.
 */
describe('the staff library, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
  const person = (name: string, countries: string[], roles: string[] = ALL) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles, countries });
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
  const tokenOf = (link: string) => link.split('#welcome=')[1];
  const pdf = (words: string, pad = 0) => `data:application/pdf;base64,${Buffer.concat([Buffer.from(`%PDF-1.4\n${words}`), Buffer.alloc(pad, 0x20)]).toString('base64')}`;
  const poster = (over: Record<string, unknown> = {}) => ({ folder: 'marketing', title: `Shop poster A3 ${tag}`, language: 'am', kind: 'poster', dataUrl: pdf(`the Amharic poster ${tag}`), originalName: 'seebuyget-shop-poster-a3-am.pdf', noPersonalData: true, ...over });

  let first = '';
  let hana = '';
  let dawit = '';
  let wanjiru = '';
  let proofreader = '';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    readProviderEventsRaw(app as never);
    applyBodyLimits(app);
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());

    const setupKey = (await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string;
    const one = person('first', ['*']);
    const made = (await http().post('/v1/sbg/operators').set(bearer(setupKey)).send({ email: one.email, name: one.name, roles: one.roles }).expect(201)).body;
    first = await signIn(one.email, made.temporaryPassword);
    const join = async (who: ReturnType<typeof person>, approver: string) => {
      const asked = (await http().post('/v1/sbg/operators/proposals').set(bearer(first)).send(who).expect(201)).body;
      const invited = (await http().post(`/v1/sbg/operators/proposals/${asked.proposalId}/approve`).set(bearer(approver)).expect(201)).body;
      await http().post('/v1/sbg/operators/welcome').send({ token: tokenOf(invited.link), code: invited.joinCode, signedAs: 'Typed by themselves', password: `${who.email}-pw-9` }).expect(201);
      return signIn(who.email, `${who.email}-pw-9`);
    };
    // A second with every country (the setup key approves while the first is alone); then the colleagues of one country.
    const second = await join(person('second', ['*']), setupKey);
    hana = await join(person('hana', ['ET'], ['support']), second);
    dawit = await join(person('dawit', ['ET'], ['support', 'admin']), second);
    wanjiru = await join(person('wanjiru', ['KE'], ['support', 'admin']), second);
    proofreader = await join(person('proof', ['ET'], ['languages']), second);
  }, 120_000);

  afterAll(async () => {
    await app?.close();
  });

  it('a file larger than every other form’s limit is taken here, up to the library’s own', async () => {
    // Three megabytes: over the 2 MB a form may be, so the door's own limit is what let it in.
    const big = (await http().post('/v1/sbg/staff-files/ET/files').set(bearer(hana)).send(poster({ title: `Print file ${tag}`, dataUrl: pdf(`print ${tag}`, 3 * 1024 * 1024) })).expect(201)).body;
    expect(big).toMatchObject({ country: 'ET', folder: 'marketing', version: 1, contentType: 'application/pdf' });
    expect(big.bytes).toBeGreaterThan(3 * 1024 * 1024);
    for (const path of ['/v1/sbg/staff-files/ET/files', '/v1/sbg/staff-files/*/files', '/v1/sbg/staff-files/%2A/files', '/v1/sbg/staff-files/ET/files/sf_1/versions']) {
      expect(`${path}: ${bodyLimitFor(path).most}`).toBe(`${path}: ${UPLOAD_LIMITS.staffFile}`);
    }
    // Words called a PDF are refused by what they are; a file with no word on personal data is not taken.
    const fake = await http().post('/v1/sbg/staff-files/ET/files').set(bearer(hana)).send(poster({ title: `Not a PDF ${tag}`, dataUrl: `data:application/pdf;base64,${Buffer.from('only words').toString('base64')}` }));
    expect([fake.status, fake.body.code]).toEqual([415, 'UNSUPPORTED_MEDIA']);
    const unsaid = await http().post('/v1/sbg/staff-files/ET/files').set(bearer(hana)).send(poster({ title: `Unsaid ${tag}`, dataUrl: pdf(`unsaid ${tag}`), noPersonalData: false }));
    expect([unsaid.status, unsaid.body.code, unsaid.body.params?.field]).toEqual([400, 'FIELD_REQUIRED', 'noPersonalData']);
    await http().post('/v1/sbg/staff-files/ET/files/' + big.fileId + '/remove').set(bearer(hana)).send({}).expect(201);
  }, 60_000);

  it('staff keep their country’s shelf and read every country’s; another country’s is not there; one folder is administration’s', async () => {
    const file = (await http().post('/v1/sbg/staff-files/ET/files').set(bearer(hana)).send(poster()).expect(201)).body;
    expect(file).toMatchObject({ addedBy: `hana ${tag}`, fileName: `seebuyget-shop-poster-a3-${tag}-am-v1.pdf` });
    const titles = async (token: string, query: Record<string, string> = {}, picked?: string) => {
      const ask = http().get('/v1/sbg/staff-files').query(query).set(bearer(token));
      const body = (await (picked ? ask.set('x-sbg-country', picked) : ask).expect(200)).body as { items: Array<{ title: string; country: string }>; total: number };
      expect(body.total).toBe(body.items.length);
      return body.items.map((f) => f.title);
    };
    // Every country's shelf: kept by somebody who works everywhere, read by all, written by nobody else.
    const logo = (await http().post('/v1/sbg/staff-files/*/files').set(bearer(first)).send(poster({ title: `Logo ${tag}`, language: 'none', kind: 'picture', dataUrl: pdf(`logo ${tag}`) })).expect(201)).body;
    expect((await http().post('/v1/sbg/staff-files/*/files').set(bearer(hana)).send(poster({ title: `Mine ${tag}`, dataUrl: pdf(`mine ${tag}`) })).expect(403)).body.detail).toMatch(/every country/);

    expect(await titles(hana, { q: tag })).toEqual([`Logo ${tag}`, `Shop poster A3 ${tag}`]);
    expect(await titles(wanjiru, { q: tag })).toEqual([`Logo ${tag}`]);
    expect(await titles(wanjiru, { q: tag, country: 'ET' })).toEqual([]);
    // Somebody who works everywhere sees both; the country picked at the top narrows the list to it and every country's.
    expect(await titles(first, { q: tag })).toEqual([`Logo ${tag}`, `Shop poster A3 ${tag}`]);
    expect(await titles(first, { q: tag }, 'KE')).toEqual([`Logo ${tag}`]);

    // Ethiopia's file, asked for by Kenya's staff: not found — to read, to open, to change, to add beside it.
    await http().get(`/v1/sbg/staff-files/ET/files/${file.fileId}`).set(bearer(wanjiru)).expect(404);
    await http().get(`/v1/sbg/staff-files/ET/files/${file.fileId}/content`).set(bearer(wanjiru)).expect(404);
    await http().post(`/v1/sbg/staff-files/ET/files/${file.fileId}/remove`).set(bearer(wanjiru)).send({}).expect(404);
    await http().post('/v1/sbg/staff-files/ET/files').set(bearer(wanjiru)).send(poster({ title: `Theirs ${tag}`, dataUrl: pdf(`theirs ${tag}`) })).expect(404);
    await http().get('/v1/sbg/staff-files/ET/changes').set(bearer(wanjiru)).expect(404);
    // Asked for under Kenya's shelf, Ethiopia's file is not Kenya's either.
    await http().get(`/v1/sbg/staff-files/KE/files/${file.fileId}`).set(bearer(wanjiru)).expect(404);
    const shelves = (await http().get('/v1/sbg/staff-files/shelves').set(bearer(wanjiru)).expect(200)).body as { shelves: Array<{ country: string; mayWrite: boolean }>; fileBytes: number };
    expect(shelves.shelves.map((s) => [s.country, s.mayWrite])).toEqual([
      ['*', false],
      ['KE', true],
    ]);
    expect(shelves.fileBytes).toBe(UPLOAD_LIMITS.staffFile);

    // The bytes, as they were checked, under the name made for them.
    const got = await http().get(`/v1/sbg/staff-files/ET/files/${file.fileId}/content`).set(bearer(hana)).expect(200);
    expect(got.headers['content-type']).toMatch(/^application\/pdf/);
    expect(got.headers['content-disposition']).toBe(`inline; filename="seebuyget-shop-poster-a3-${tag}-am-v1.pdf"`);
    expect(got.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.from(got.body).toString()).toContain(`the Amharic poster ${tag}`);
    await http().get(`/v1/sbg/staff-files/*/files/${logo.fileId}/content`).set(bearer(hana)).expect(200);

    // Company and legal: the administration role's alone.
    const paper = (await http().post('/v1/sbg/staff-files/ET/files').set(bearer(dawit)).send(poster({ folder: 'company', title: `Registration ${tag}`, kind: 'other', dataUrl: pdf(`registration ${tag}`) })).expect(201)).body;
    expect(await titles(dawit, { q: tag, folder: 'company' })).toEqual([`Registration ${tag}`]);
    expect(await titles(hana, { q: tag, folder: 'company' })).toEqual([]);
    await http().get(`/v1/sbg/staff-files/ET/files/${paper.fileId}`).set(bearer(hana)).expect(404);
    await http().get(`/v1/sbg/staff-files/ET/files/${paper.fileId}/content`).set(bearer(hana)).expect(404);
    await http().post('/v1/sbg/staff-files/ET/files').set(bearer(hana)).send(poster({ folder: 'company', title: `Slipped in ${tag}`, dataUrl: pdf(`slipped ${tag}`) })).expect(403);
    // Deleting at once is administration's door: said so to anybody else, and done for an administrator of that country.
    expect((await http().post(`/v1/sbg/staff-files/ET/files/${file.fileId}/delete-now`).set(bearer(hana)).send({ why: 'A customer list was in it' }).expect(403)).body.detail).toMatch(/administration/);
    await http().post(`/v1/sbg/staff-files/ET/files/${paper.fileId}/delete-now`).set(bearer(wanjiru)).send({ why: 'Not mine to delete' }).expect(404);
    await http().post(`/v1/sbg/staff-files/ET/files/${paper.fileId}/delete-now`).set(bearer(dawit)).send({ why: 'Put here by mistake' }).expect(201);

    // A proofreader holds no working role: the library is not theirs. Nobody signed out reads it at all.
    await http().get('/v1/sbg/staff-files').set(bearer(proofreader)).expect(403);
    await http().get('/v1/sbg/staff-files/shelves').set(bearer(proofreader)).expect(403);
    await http().get('/v1/sbg/staff-files').expect(401);
    await http().get(`/v1/sbg/staff-files/ET/files/${file.fileId}/content`).expect(401);
  }, 60_000);

  it('goes outside only by two; a link opens the approved file and ends; the shops of its country see it in their app', async () => {
    const file = (await http().post('/v1/sbg/staff-files/ET/files').set(bearer(hana)).send(poster({ title: `Counter hand-out ${tag}`, folder: 'training', kind: 'guide', dataUrl: pdf(`hand-out ${tag}`) })).expect(201)).body;
    const base = `/v1/sbg/staff-files/ET/files/${file.fileId}`;
    await http().post(`${base}/links`).set(bearer(hana)).send({}).expect(400);

    const asked = (await http().post(`${base}/outside/ask`).set(bearer(hana)).send({ shops: true }).expect(201)).body;
    expect(asked.ask).toMatchObject({ version: 1, shops: true, askedBy: `hana ${tag}`, mine: true });
    // The staff notices read it: for the working staff of Ethiopia, never for the one who asked.
    const waiting = app.get(StaffNoticeService).waiting().find((i) => i.id === `file:${file.fileId}:v1`);
    expect(waiting).toMatchObject({ group: 'second', screen: 'files', area: 'any', countries: ['ET'], notFor: [expect.objectContaining({ name: `hana ${tag}` })] });

    expect((await http().post(`${base}/outside/approve`).set(bearer(hana)).send({}).expect(403)).body.detail).toMatch(/Somebody else approves/);
    await http().post(`${base}/outside/approve`).set(bearer(wanjiru)).send({}).expect(404);
    const approved = (await http().post(`${base}/outside/approve`).set(bearer(dawit)).send({}).expect(201)).body;
    expect(approved.shared).toMatchObject({ version: 1, shops: true, askedBy: `hana ${tag}`, approvedBy: `dawit ${tag}` });
    expect(app.get(StaffNoticeService).waiting().some((i) => i.id.startsWith(`file:${file.fileId}`))).toBe(false);

    // The link: said once, opened by whoever holds it with no sign-in, never listed by its key.
    const made = (await http().post(`${base}/links`).set(bearer(dawit)).send({}).expect(201)).body as { path: string; link: { linkId: string; state: string } };
    expect(made.path).toMatch(/^\/v1\/sbg\/staff-files\/shared\/[A-Za-z0-9_-]{43}$/);
    const opened = await http().get(made.path).expect(200);
    expect(opened.headers['content-type']).toMatch(/^application\/pdf/);
    expect(opened.headers['x-robots-tag']).toBe('noindex, nofollow');
    expect(opened.headers['cache-control']).toBe('private, no-store');
    expect(Buffer.from(opened.body).toString()).toContain(`hand-out ${tag}`);
    const detail = (await http().get(base).set(bearer(hana)).expect(200)).body;
    expect(detail.links).toEqual([expect.objectContaining({ linkId: made.link.linkId, opened: 1, state: 'ready' })]);
    expect(JSON.stringify(detail)).not.toContain(made.path.split('/').pop());
    expect(detail.changes.map((c: { act: string }) => c.act)).toEqual(['link_made', 'approved', 'asked', 'added']);
    const never = await http().get(`/v1/sbg/staff-files/shared/${'x'.repeat(43)}`).expect(410);
    expect(never.body.code).toBe('LINK_EXPIRED');

    // A shop in Ethiopia is shown it, with nobody's name on it; a shop in Kenya is not; nobody reads another shop's list.
    const staff = bearer((await http().post('/v1/auth/token').send({ role: 'operator' })).body.access_token as string);
    const shopOf = async (country: string, name: string) => {
      const u = `${tag}${country === 'ET' ? 1 : 2}`;
      const reg = await staffOnboardsShop(() => http(), staff, { shopName: `${name} ${tag}`, country, zone: 'centre', landmark: 'by the market', fullName: `${name} owner`, nationalId: `ID-${u}`, mobile: country === 'ET' ? `+2519${u}` : `+2547${u}`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true } });
      const did = reg.body.did as string;
      return { did, token: (await http().post('/v1/auth/token').send({ role: 'agent', did })).body.access_token as string };
    };
    const addis = await shopOf('ET', 'Merkato Suk');
    const nairobi = await shopOf('KE', 'Duka la Mama');
    const mine = (await http().get(`/v1/sbg/agents/${encodeURIComponent(addis.did)}/materials`).set(bearer(addis.token)).expect(200)).body.items as Array<Record<string, unknown>>;
    const shown = mine.find((m) => m.fileId === file.fileId)!;
    expect(shown).toEqual({ fileId: file.fileId, folder: 'training', title: `Counter hand-out ${tag}`, language: 'am', kind: 'guide', contentType: 'application/pdf', bytes: expect.any(Number), fileName: `seebuyget-counter-hand-out-${tag}-am-v1.pdf`, at: approved.shared.approvedAt });
    expect(JSON.stringify(mine)).not.toContain(`hana ${tag}`);
    const bytes = await http().get(`/v1/sbg/agents/${encodeURIComponent(addis.did)}/materials/${file.fileId}/content`).set(bearer(addis.token)).expect(200);
    expect(Buffer.from(bytes.body).toString()).toContain(`hand-out ${tag}`);
    const theirs = (await http().get(`/v1/sbg/agents/${encodeURIComponent(nairobi.did)}/materials`).set(bearer(nairobi.token)).expect(200)).body.items as Array<{ fileId: string }>;
    expect(theirs.some((m) => m.fileId === file.fileId)).toBe(false);
    await http().get(`/v1/sbg/agents/${encodeURIComponent(nairobi.did)}/materials/${file.fileId}/content`).set(bearer(nairobi.token)).expect(404);
    await http().get(`/v1/sbg/agents/${encodeURIComponent(addis.did)}/materials`).set(bearer(nairobi.token)).expect(403);
    // Staff of the shop's country read what it is shown, as they read its other lists; another country's staff do not.
    await http().get(`/v1/sbg/agents/${encodeURIComponent(addis.did)}/materials`).set(bearer(hana)).expect(200);
    await http().get(`/v1/sbg/agents/${encodeURIComponent(addis.did)}/materials`).set(bearer(wanjiru)).expect(404);

    // Stopped by one member of staff, at once: the link opens nothing and the shop no longer has it.
    await http().post(`${base}/outside/stop`).set(bearer(hana)).send({ why: 'The address on it changed' }).expect(201);
    expect((await http().get(made.path).expect(410)).body.code).toBe('LINK_EXPIRED');
    const after = (await http().get(`/v1/sbg/agents/${encodeURIComponent(addis.did)}/materials`).set(bearer(addis.token)).expect(200)).body.items as Array<{ fileId: string }>;
    expect(after.some((m) => m.fileId === file.fileId)).toBe(false);
    await http().get(`/v1/sbg/agents/${encodeURIComponent(addis.did)}/materials/${file.fileId}/content`).set(bearer(addis.token)).expect(404);
  }, 90_000);
});
