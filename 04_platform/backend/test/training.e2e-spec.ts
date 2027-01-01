import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { applyBodyLimits } from '../src/body-limits';
import { readProviderEventsRaw } from '../src/foundation/mail/provider-events.raw';
import { LANG_HEADER } from '../src/modules/pudo/reader-language.service';
import { staffOnboardsShop } from './staff-onboards-a-shop';
import { AGREED } from './agreed';

/**
 * TRAINING, OVER THE WIRE (the owner, 2026-12-14: "I can check each of the modules"; "training language English first always
 * ... pass a stress test in English"; of non-staff, 2026-12-13: "voluntary") — through the booted application, started as
 * main.ts starts it, with the lessons as they are written. Nothing is offered before an administrator who works in every
 * country released it; a shop's test is put and marked by the server and its questions travel without their answers; staff
 * take theirs in English against a clock, under their own sign-in; the board names the staff of a country to that country's
 * administration and only counts everybody else.
 */
describe('training, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  const tag = String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
  const ALL = ['support', 'vetting', 'money', 'admin', 'languages'];
  const person = (name: string, countries: string[], roles: string[] = ALL) => ({ email: `${name}-${tag}@sbg.test`, name: `${name} ${tag}`, roles, countries });
  const signIn = async (email: string, password: string) => (await http().post('/v1/sbg/operators/login').send({ email, password }).expect(201)).body.token.access_token as string;
  const tokenOf = (link: string) => link.split('#welcome=')[1];

  type Asked = { id: string; ask: string; options: Array<{ id: string; say: string }> };
  type TestView = { attemptId: string; questions: Asked[]; secondsEach?: number; deadline?: string; passPercent: number };
  type CheckView = { lang: string; module: { id: string; state: string; draw: number; questions: number }; scenes: unknown[]; questions: Array<{ id: string; options: Array<{ id: string; right: boolean }>; why: string }> };

  let first = '';
  let hana = '';
  let dawit = '';
  let wanjiru = '';
  let selam = '';
  let tesfa = '';
  let addis = { did: '', token: '' };
  let nairobi = { did: '', token: '' };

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
    const second = await join(person('second', ['*']), setupKey);
    hana = await join(person('hana', ['ET'], ['support']), second);
    dawit = await join(person('dawit', ['ET'], ['support', 'admin']), second);
    wanjiru = await join(person('wanjiru', ['KE'], ['support', 'admin']), second);
    selam = await join(person('selam', ['ET'], ['vetting']), second);
    tesfa = await join(person('tesfa', ['ET'], ['vetting']), second);

    const staff = bearer(setupKey);
    const shopOf = async (country: string, name: string) => {
      const u = `${tag}${country === 'ET' ? 1 : 2}`;
      const reg = await staffOnboardsShop(() => http(), staff, { shopName: `${name} ${tag}`, country, zone: 'centre', landmark: 'by the market', fullName: `${name} owner`, nationalId: `ID-${u}`, mobile: country === 'ET' ? `+2519${u}` : `+2547${u}`, deviceImei: `IMEI-${u}`, requirements: { androidVersion: 13, reliablePower: true, tradingLicence: 'TL-1', criminalRecordClear: true } });
      const did = reg.body.did as string;
      return { did, token: (await http().post('/v1/auth/token').send({ role: 'agent', did })).body.access_token as string };
    };
    addis = await shopOf('ET', 'Merkato Suk');
    nairobi = await shopOf('KE', 'Duka la Mama');
  }, 180_000);

  afterAll(async () => {
    await app?.close();
  });

  const lessons = async (token: string, lang?: string) => {
    const ask = http().get('/v1/sbg/training/modules').set(bearer(token));
    return (await (lang ? ask.set(LANG_HEADER, lang) : ask).expect(200)).body.items as Array<Record<string, any>>;
  };
  const check = async (moduleId: string, lang?: string) => (await http().get(`/v1/sbg/training/check/${moduleId}`).query(lang ? { lang } : {}).set(bearer(first)).expect(200)).body as CheckView;
  /** The right answer to each question asked, read where only its checker reads it; the first `wrong` of them answered wrong. */
  const answersTo = async (moduleId: string, test: TestView, wrong = 0) => {
    const key = await check(moduleId);
    return Object.fromEntries(
      test.questions.map((q, i) => {
        const options = key.questions.find((k) => k.id === q.id)!.options;
        return [q.id, (i < wrong ? options.find((o) => !o.right) : options.find((o) => o.right))!.id];
      }),
    );
  };
  const start = async (token: string, moduleId: string, lang?: string) => {
    const ask = http().post(`/v1/sbg/training/modules/${moduleId}/tests`).set(bearer(token));
    return (await (lang ? ask.set(LANG_HEADER, lang) : ask).send({}).expect(201)).body as TestView;
  };
  const send = (token: string, moduleId: string, attemptId: string, answers: Record<string, string>) => http().post(`/v1/sbg/training/modules/${moduleId}/tests/${attemptId}/answers`).set(bearer(token)).send({ answers });

  it('nothing is offered until an administrator who works in every country released it; every word is read first, with its answers', async () => {
    expect(await lessons(addis.token)).toEqual([]);
    expect(await lessons(hana)).toEqual([]);
    await http().post('/v1/sbg/training/modules/shop.take-in/tests').set(bearer(addis.token)).send({}).expect(404);
    // Ethiopia's own administrator waits like everybody. Whoever checks the lessons is shown the staff ones, marked as waiting.
    expect(await lessons(dawit)).toEqual([]);
    await http().post('/v1/sbg/training/modules/staff.everyone/tests').set(bearer(dawit)).send({}).expect(404);
    expect((await lessons(first)).map((m) => [m.id, m.checking, m.open])).toEqual([['staff.everyone', true, true], ['staff.country', true, true], ['staff.vetting', true, true], ['staff.shop-record', true, true], ['staff.money', true, true], ['staff.support', true, true]]);

    const list = (await http().get('/v1/sbg/training/check').set(bearer(first)).expect(200)).body.items as Array<{ id: string; state: string; langs: string[]; practice?: { app: string; lesson: string } }>;
    expect(list.map((m) => [m.id, m.state])).toEqual([['shop.take-in', 'to_check'], ['staff.everyone', 'to_check'], ['staff.country', 'to_check'], ['staff.vetting', 'to_check'], ['staff.shop-record', 'to_check'], ['staff.money', 'to_check'], ['staff.support', 'to_check'], ['hub.floor', 'to_check'], ['driver.handover', 'to_check'], ['fleet.manager', 'to_check'], ['hub.fees', 'to_check'], ['shop.returns', 'to_check'], ['shop.float', 'to_check'], ['business.loads', 'to_check'], ['business.borders', 'to_check'], ['business.receiving', 'to_check'], ['store.selling', 'to_check']]);
    expect(list[0]).toMatchObject({ langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], practice: { app: 'agent', lesson: 'take-in' } });
    // The staff lessons are written in English and in nothing else.
    expect(list.slice(1, 7).map((m) => m.langs)).toEqual(list.slice(1, 7).map(() => ['en']));
    // The lessons are in the seven languages of the apps (French and Arabic since 2026-12-22), the Driver's in Polish and Russian too (2026-12-30). The Hub's and the Fleet's are practised on their app's
    // own screens (2026-12-15); the Driver's is not (it would need a made-up position of the phone), nor, yet, the Shop's later two.
    expect(list.slice(7).map((m) => [m.id, m.langs, m.practice])).toEqual([
      ['hub.floor', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], { app: 'mdp', lesson: 'floor' }],
      ['driver.handover', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar', 'pl', 'ru'], undefined],
      ['fleet.manager', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], { app: 'fleet', lesson: 'manager' }],
      ['hub.fees', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], { app: 'mdp', lesson: 'fees' }],
      ['shop.returns', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], undefined],
      ['shop.float', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], undefined],
      // 2026-12-25 — the Business app's first two: the first with a practice round on an example business.
      ['business.loads', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], { app: 'business', lesson: 'loads' }],
      ['business.borders', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], undefined],
      // …and a short third for a business that only receives: nothing to practise, what matters happens at the door.
      ['business.receiving', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], undefined],
      // 2026-12-30 — the Store app's, for somebody who sells in a chat, with a whole sale to practise.
      ['store.selling', ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'], { app: 'vendor', lesson: 'first-sale' }],
    ]);

    // A lesson is the same in every country: a country's own administrator does not release it, and support reads no check.
    const scoped = await http().get('/v1/sbg/training/check').set(bearer(dawit));
    expect([scoped.status, scoped.body.code]).toEqual([403, 'FORBIDDEN']);
    await http().post('/v1/sbg/training/check/shop.take-in/release').set(bearer(dawit)).send({}).expect(403);
    await http().get('/v1/sbg/training/check').set(bearer(hana)).expect(403);
    await http().get('/v1/sbg/training/check').set(bearer(addis.token)).expect(403);

    // Read through in Amharic, as a shop in Addis Ababa will read it: every question with exactly one right answer.
    const am = await check('shop.take-in', 'am');
    expect(am.lang).toBe('am');
    expect(am.scenes.length).toBeGreaterThan(0);
    expect(am.questions.length).toBe(am.module.questions);
    for (const q of am.questions) expect(q.options.filter((o) => o.right)).toHaveLength(1);
    expect(JSON.stringify(am)).toMatch(/[ሀ-፿]/);

    const released = (await http().post('/v1/sbg/training/check/shop.take-in/release').set(bearer(first)).send({}).expect(201)).body;
    expect(released).toMatchObject({ id: 'shop.take-in', state: 'released', released: 4 });
    expect(released.history[0]).toMatchObject({ what: 'released', by: `first ${tag}` });
    // Once per version.
    await http().post('/v1/sbg/training/check/shop.take-in/release').set(bearer(first)).send({}).expect(409);

    const offered = await lessons(addis.token, 'am');
    expect(offered).toHaveLength(1);
    expect(offered[0]).toMatchObject({ id: 'shop.take-in', audience: 'shop', lang: 'am', state: 'new', open: true, practice: { app: 'agent', lesson: 'take-in' } });
    expect(offered[0].required).toBeFalsy();
    // Staff are not offered a shop's lesson.
    expect(await lessons(hana)).toEqual([]);
  }, 60_000);

  it('a shop’s test is put and marked by the server: no answer travels with a question, a wrong one is explained, a pass is kept', async () => {
    const view = (await http().get('/v1/sbg/training/modules/shop.take-in').set(bearer(addis.token)).set(LANG_HEADER, 'sw').expect(200)).body;
    expect(view.module).toMatchObject({ id: 'shop.take-in', lang: 'sw' });
    expect(view.scenes.length).toBe(view.module.scenes);

    const test = await start(addis.token, 'shop.take-in');
    expect(test.questions).toHaveLength(8);
    expect(test.secondsEach).toBeUndefined();
    expect(test.deadline).toBeUndefined();
    for (const q of test.questions) for (const o of q.options) expect(Object.keys(o).sort()).toEqual(['id', 'say']);
    expect(JSON.stringify(test)).not.toMatch(/"right"|"why"|"best"/);

    // Another shop cannot answer it, and neither can staff.
    const right = await answersTo('shop.take-in', test);
    await send(nairobi.token, 'shop.take-in', test.attemptId, right).expect(404);
    await send(first, 'shop.take-in', test.attemptId, right).expect(404);
    // What is not a set of answers is refused at the door.
    await send(addis.token, 'shop.take-in', test.attemptId, 'all of them' as never).expect(400);

    // Three of eight wrong is under 80%: not passed, and each wrong one says the right answer and why.
    const failed = (await send(addis.token, 'shop.take-in', test.attemptId, await answersTo('shop.take-in', test, 3)).expect(201)).body;
    expect(failed).toMatchObject({ passed: false, right: 5, of: 8, percent: 63 });
    expect(failed.wrong).toHaveLength(3);
    for (const w of failed.wrong) expect([typeof w.ask, typeof w.chosen, typeof w.right, typeof w.why]).toEqual(['string', 'string', 'string', 'string']);
    expect(failed.module).toMatchObject({ state: 'new', open: true });
    // Sent once: the same test is not marked a second time.
    await send(addis.token, 'shop.take-in', test.attemptId, right).expect(404);

    // A retake is free, and a pass is kept.
    const again = await start(addis.token, 'shop.take-in');
    expect(again.attemptId).not.toBe(test.attemptId);
    const passed = (await send(addis.token, 'shop.take-in', again.attemptId, await answersTo('shop.take-in', again, 1)).expect(201)).body;
    expect(passed).toMatchObject({ passed: true, right: 7, of: 8, percent: 88 });
    expect(passed.module).toMatchObject({ state: 'passed', pass: { right: 7, of: 8, version: 4 } });
    expect((await lessons(addis.token))[0]).toMatchObject({ state: 'passed' });
    // The other shop's record is its own.
    expect((await lessons(nairobi.token))[0]).toMatchObject({ state: 'new' });
    // Nobody reads a lesson's list without a sign-in.
    await http().get('/v1/sbg/training/modules').expect(401);
  }, 60_000);

  it('staff take theirs in English against a clock; the board names a country’s staff to its administration and only counts shops', async () => {
    await http().post('/v1/sbg/training/check/staff.everyone/release').set(bearer(first)).send({}).expect(201);
    // Asked for in Dutch, a staff lesson is still English: it is written in nothing else.
    const [mine] = await lessons(hana, 'nl');
    const [inEnglish] = await lessons(hana, 'en');
    expect(mine).toMatchObject({ id: 'staff.everyone', audience: 'staff', lang: 'en', state: 'new', required: true, seconds: 600 });
    expect(mine.title).toBe(inEnglish.title);
    expect(typeof mine.dueBy).toBe('string');
    // The lesson for administration is not released, and would not be asked of support.
    expect((await lessons(hana)).map((m) => m.id)).toEqual(['staff.everyone']);

    const test = await start(hana, 'staff.everyone', 'nl');
    expect(test.questions).toHaveLength(10);
    expect(test.secondsEach).toBe(60);
    expect(Date.parse(test.deadline!) - Date.now()).toBeGreaterThan(9 * 60_000);
    expect(Date.parse(test.deadline!) - Date.now()).toBeLessThanOrEqual(10 * 60_000);
    const done = (await send(hana, 'staff.everyone', test.attemptId, await answersTo('staff.everyone', test)).expect(201)).body;
    expect(done).toMatchObject({ passed: true, right: 10, of: 10, percent: 100 });

    // Ethiopia's administration reads Ethiopia's board: its staff by name, the shops counted and never named.
    const board = (await http().get('/v1/sbg/training/board').query({ country: 'ET' }).set(bearer(dawit)).expect(200)).body;
    expect(board.country).toBe('ET');
    const row = (board.staff as Array<{ name: string; modules: Array<{ moduleId: string; state: string; tests: number }> }>).find((s) => s.name === `hana ${tag}`)!;
    expect(row.modules.find((m) => m.moduleId === 'staff.everyone')).toMatchObject({ state: 'passed', tests: 1 });
    expect((board.staff as Array<{ name: string }>).map((s) => s.name)).toEqual(expect.arrayContaining([`dawit ${tag}`, `first ${tag}`]));
    expect((board.staff as Array<{ name: string }>).map((s) => s.name)).not.toContain(`wanjiru ${tag}`);
    expect(board.outside).toEqual([{ moduleId: 'shop.take-in', title: expect.any(String), audience: 'shop', people: 1, places: 1, tests: 2 }]);
    expect(JSON.stringify(board)).not.toContain(addis.did);
    expect(JSON.stringify(board)).not.toContain(`Merkato Suk ${tag}`);
    // Searched by name.
    const found = (await http().get('/v1/sbg/training/board').query({ country: 'ET', q: `hana ${tag}` }).set(bearer(dawit)).expect(200)).body;
    expect(found.staff.map((s: { name: string }) => s.name)).toEqual([`hana ${tag}`]);

    // Another country's board is not there for them; every country's is for somebody who works in every country.
    await http().get('/v1/sbg/training/board').query({ country: 'KE' }).set(bearer(dawit)).expect(404);
    await http().get('/v1/sbg/training/board').query({ country: 'ET' }).set(bearer(wanjiru)).expect(404);
    const everywhere = await http().get('/v1/sbg/training/board').query({ country: '*' }).set(bearer(dawit));
    expect([everywhere.status, everywhere.body.code]).toEqual([403, 'FORBIDDEN']);
    expect(JSON.stringify(everywhere.body)).not.toContain(`wanjiru ${tag}`);
    expect((await http().get('/v1/sbg/training/board').query({ country: '*' }).set(bearer(first)).expect(200)).body.outside[0]).toMatchObject({ people: 1, tests: 2 });
    // Kenya's board counts nobody yet, and support reads no board.
    expect((await http().get('/v1/sbg/training/board').query({ country: 'KE' }).set(bearer(wanjiru)).expect(200)).body.outside[0]).toMatchObject({ people: 0, places: 0, tests: 0 });
    await http().get('/v1/sbg/training/board').query({ country: 'ET' }).set(bearer(hana)).expect(403);
    await http().get('/v1/sbg/training/board').query({ country: 'Ethiopia' }).set(bearer(first)).expect(400);
  }, 60_000);

  it('a lesson taken away is offered to nobody, with why kept; released again, what was passed still counts', async () => {
    await http().post('/v1/sbg/training/check/shop.take-in/withdraw').set(bearer(first)).send({}).expect(400);
    await http().post('/v1/sbg/training/check/shop.take-in/withdraw').set(bearer(dawit)).send({ why: 'not mine to take away' }).expect(403);
    const gone = (await http().post('/v1/sbg/training/check/shop.take-in/withdraw').set(bearer(first)).send({ why: `a price in it changed ${tag}` }).expect(201)).body;
    expect(gone).toMatchObject({ state: 'withdrawn' });
    expect(gone.history[0]).toMatchObject({ what: 'withdrawn', by: `first ${tag}`, why: `a price in it changed ${tag}` });
    expect(await lessons(addis.token)).toEqual([]);
    await http().post('/v1/sbg/training/modules/shop.take-in/tests').set(bearer(nairobi.token)).send({}).expect(404);

    await http().post('/v1/sbg/training/check/shop.take-in/release').set(bearer(first)).send({}).expect(201);
    expect((await lessons(addis.token))[0]).toMatchObject({ id: 'shop.take-in', state: 'passed' });
  }, 60_000);

  it('a vetting door opens once its lesson is passed, or an administrator of that country gave more time with why (slice 2)', async () => {
    const door = (token: string) => http().get('/v1/sbg/account-moves').set(bearer(token));
    // Before the lesson is released, nothing is closed.
    await door(selam).expect(200);
    await http().post('/v1/sbg/training/check/staff.vetting/release').set(bearer(first)).send({}).expect(201);

    // Released: the role's doors wait for it, saying which lesson and how long it takes; the lesson says so too.
    const shut = await door(selam);
    expect([shut.status, shut.body.code, shut.body.params]).toEqual([403, 'FORBIDDEN', { reason: 'training', moduleId: 'staff.vetting' }]);
    expect(shut.body.detail).toContain('Training');
    expect((await lessons(selam)).find((m) => m.id === 'staff.vetting')).toMatchObject({ required: true, gates: true, state: 'new' });
    await door(tesfa).expect(403);
    // A door of another role (support's) is not closed by it: hana holds no vetting.
    await http().get('/v1/sbg/training/modules').set(bearer(hana)).expect(200);

    // Passed: open at once.
    const test = await start(selam, 'staff.vetting');
    expect((await send(selam, 'staff.vetting', test.attemptId, await answersTo('staff.vetting', test)).expect(201)).body).toMatchObject({ passed: true });
    await door(selam).expect(200);

    // More time: given by Ethiopia's administration, to somebody else, one to thirty days, with why.
    const board = (await http().get('/v1/sbg/training/board').query({ country: 'ET' }).set(bearer(dawit)).expect(200)).body as { staff: Array<{ operatorId: string; name: string; own?: boolean; modules: Array<{ moduleId: string; gates?: boolean }> }> };
    const row = board.staff.find((r) => r.name === `tesfa ${tag}`)!;
    expect(row.modules.find((m) => m.moduleId === 'staff.vetting')).toMatchObject({ gates: true });
    const own = board.staff.find((r) => r.name === `dawit ${tag}`)!;
    expect(own.own).toBe(true);
    expect(row.own).toBeUndefined();
    const give = (token: string, operatorId: string, body: Record<string, unknown>) => http().post(`/v1/sbg/training/staff/${operatorId}/time`).set(bearer(token)).send(body);
    await give(dawit, own.operatorId, { moduleId: 'staff.everyone', days: 7, why: 'my own' }).expect(403);
    await give(dawit, row.operatorId, { moduleId: 'staff.vetting', days: 31, why: 'too long' }).expect(400);
    await give(dawit, row.operatorId, { moduleId: 'staff.vetting', days: 7, why: '  ' }).expect(400);
    await give(dawit, row.operatorId, { moduleId: 'staff.country', days: 7, why: 'not released' }).expect(404);
    // Support gives nobody time, and Kenya's administration does not reach an Ethiopian.
    await give(hana, row.operatorId, { moduleId: 'staff.vetting', days: 7, why: 'not mine' }).expect(403);
    await give(wanjiru, row.operatorId, { moduleId: 'staff.vetting', days: 7, why: 'not my country' }).expect(404);
    const given = (await give(dawit, row.operatorId, { moduleId: 'staff.vetting', days: 7, why: `back from leave ${tag}` }).expect(201)).body;
    expect(given.modules.find((m: { moduleId: string }) => m.moduleId === 'staff.vetting')).toMatchObject({ moreTime: { why: `back from leave ${tag}`, by: `dawit ${tag}` } });
    expect(given.modules.find((m: { moduleId: string }) => m.moduleId === 'staff.vetting').gates).toBeUndefined();
    await door(tesfa).expect(200);
    expect((await lessons(tesfa)).find((m) => m.id === 'staff.vetting')).toMatchObject({ moreTime: { why: `back from leave ${tag}` } });
  }, 90_000);

  // 2026-12-14 (slice 2, part 3) — the Driver app's lesson is offered to a driver signed in to it, in the language they read, once
  // released; a shop is never offered it, and the driver is never offered the shop's.
  it('a driver is offered the Driver app\'s lesson in their own language once released, and a shop is not (slice 2, part 3)', async () => {
    const digits = () => String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
    const PIN = '48261';
    const operator = (await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token as string;
    const phone = `+2547${digits()}1`;
    await http().post('/v1/sbg/drivers/onboard').set(bearer(operator)).send({ displayName: 'Achieng', fullName: 'Achieng Rider', nationalId: `ID-TRN-${digits()}`, mobile: phone, licenceClasses: ['bike'], jurisdiction: 'KE' }).expect(201);
    const asked = await http().post('/v1/sbg/auth/phone/request').send({ phone }).expect(201);
    await http().post('/v1/sbg/auth/phone/verify').send({ phone, code: asked.body.code }).expect(201);
    const email = `trn${digits()}@example.com`;
    const mailed = await http().post('/v1/sbg/identity/email/request').send({ email }).expect(201);
    const enrolled = await http().post('/v1/sbg/identity/enroll').send({ ...AGREED, phone, pin: PIN, email, emailCode: mailed.body.code }).expect(201);
    const driver = (await http().post('/v1/sbg/drivers/session').send({ phone, pin: PIN, device: enrolled.body.device }).expect(201)).body.token.access_token as string;

    // Waiting under To check, it is offered to nobody.
    expect((await lessons(driver)).map((m) => m.id)).not.toContain('driver.handover');
    await http().post('/v1/sbg/training/check/driver.handover/release').set(bearer(first)).send({}).expect(201);
    const offered = await lessons(driver, 'sw');
    expect(offered.map((m) => m.id)).toEqual(['driver.handover']);
    expect(offered[0]).toMatchObject({ title: 'Kuchukua na kukabidhi vifurushi, mifuko na mizigo' });
    expect(offered[0].practice).toBeUndefined();
    // Its test is put by the server, as a shop's is; a shop is never offered it, nor the driver the shop's.
    const test = (await http().post('/v1/sbg/training/modules/driver.handover/tests').set(bearer(driver)).set(LANG_HEADER, 'sw').send({}).expect(201)).body as TestView;
    expect(test.questions.length).toBeGreaterThan(0);
    expect(JSON.stringify(test)).not.toMatch(/"right"/);
    expect((await lessons(addis.token)).map((m) => m.id)).not.toContain('driver.handover');
    await http().post('/v1/sbg/training/modules/driver.handover/tests').set(bearer(addis.token)).send({}).expect(404);
    await http().post('/v1/sbg/training/modules/shop.take-in/tests').set(bearer(driver)).send({}).expect(404);
  }, 90_000);
});
