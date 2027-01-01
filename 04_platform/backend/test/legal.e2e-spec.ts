import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';

/**
 * 2026-12-30 — THE LEGAL QUESTIONS, over the wire (the owner: "Legal should be run from within the console and staff grants access to the
 * information, to view / to give comments / to collaborate. Access is by sharing an invitation link with legal advisors for specific
 * questions"): an administrator shares two questions, the adviser opens them with the code from their email and proposes an answer, and it
 * is taken over. What each reader may never see is asked at every door. How it is decided and what time does to it: legal.spec.ts.
 */
describe('the legal questions, over the wire', () => {
  let app: INestApplication;
  let http: () => ReturnType<typeof request>;
  const tag = Math.random().toString(36).slice(2, 8);
  const V = '/v1/sbg';
  const A = `${V}/legal-advice`;
  const LAWYER = `lawyer-${tag}@firm.example`;
  const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF').toString('base64')}`;
  const bearer = (token: string) => ({ authorization: `Bearer ${token}` });
  let asks: Record<string, string>;
  let approves: Record<string, string>;
  let all: Record<string, string>;
  let uganda: Record<string, string>;
  let support: Record<string, string>;
  let code = '';
  let session = '';
  let adviserId = '';

  const signIn = async (email: string, password: string) => bearer((await http().post(`${V}/operators/login`).send({ email, password }).expect(201)).body.token.access_token);
  const aStaff = async (name: string, roles: string[], countries: string[]) => {
    const email = `${name.toLowerCase()}-${tag}@sbg.test`;
    const asked = (await http().post(`${V}/operators/proposals`).set(asks).send({ email, name: `${name} ${tag}`, roles, countries }).expect(201)).body;
    const invited = (await http().post(`${V}/operators/proposals/${asked.proposalId}/approve`).set(approves).expect(201)).body;
    await http().post(`${V}/operators/welcome`).send({ token: String(invited.link).split('#welcome=')[1], code: invited.joinCode, signedAs: 'Typed by themselves', password: `${email}-pw-9` }).expect(201);
    return signIn(email, `${email}-pw-9`);
  };
  const outbox = async (to: string) => (await http().get(`/v1/mail/outbox?to=${encodeURIComponent(to)}`).expect(200)).body.items as Array<{ template: string; subject: string; text: string }>;
  /** Asks for the code, unless it was asked for already, and opens the questions with the one in the email. */
  const enter = async (link: string, email: string, sent = false) => {
    const at = String(link).split('#')[1]!;
    if (!sent) await http().post(`${A}/code`).send({ code: at }).expect(200);
    const otp = (await outbox(email)).map((m) => /\b\d{6}\b/.exec(m.text)?.[0]).find(Boolean)!;
    return { code: at, session: (await http().post(`${A}/enter`).send({ code: at, otp }).expect(200)).body.session as string };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.setGlobalPrefix('v1');
    await app.init();
    http = () => request(app.getHttpServer());
    const setupKey = bearer((await http().post('/v1/auth/token').send({ role: 'operator', type: 'client_credentials' }).expect(201)).body.access_token);
    const first = (await http().post(`${V}/operators`).set(setupKey).send({ email: `first-${tag}@sbg.test`, name: `First ${tag}` }).expect(201)).body;
    asks = await signIn(first.email, first.temporaryPassword);
    approves = setupKey;
    all = await aStaff('Ruth', ['admin'], ['*']);
    approves = all;
    uganda = await aStaff('Ada', ['admin'], ['UG']);
    support = await aStaff('Sam', ['support'], ['KE']);
  });
  afterAll(async () => app?.close());

  it('staff read the questions of the countries they work in; sharing and deciding is for administration', async () => {
    const board = (await http().get(`${V}/legal`).set(all).expect(200)).body;
    expect(board.questions.length).toBeGreaterThan(100);
    const kenya = (await http().get(`${V}/legal`).set(support).expect(200)).body;
    expect(kenya.questions.length).toBeGreaterThan(0);
    expect(kenya.questions.length).toBeLessThan(board.questions.length);
    expect(kenya.questions.every((q: { countries: string[] }) => q.countries.includes('*') || q.countries.includes('KE'))).toBe(true);
    await http().post(`${V}/legal/advisers`).set(support).send({ name: 'X', email: LAWYER, level: 'view', days: 30, questionIds: ['L01'] }).expect(403);
    await http().post(`${V}/legal/questions/L01/words`).set(support).send({ words: 'a note' }).expect(403);
    await http().get(`${V}/legal`).expect(401);
  });

  it('a link with two questions, emailed: before the code it says for whom it is and nothing of what is asked', async () => {
    const made = (await http().post(`${V}/legal/advisers`).set(all).send({ name: 'Wanjiru Kamau', firm: 'Kamau Advocates', email: LAWYER, level: 'collaborate', days: 30, questionIds: ['L01', 'L02'], nations: ['KE'], mail: true }).expect(201)).body;
    adviserId = made.adviserId;
    code = String(made.link).split('#')[1]!;
    expect(made.link).toContain('/legal-advice/#');
    expect((await outbox(LAWYER)).some((m) => m.text.includes(code))).toBe(true);
    // Whoever may not give it out does not read the link.
    expect(JSON.stringify((await http().get(`${V}/legal`).set(support).expect(200)).body)).not.toContain(code);
    const look = (await http().post(`${A}/look`).send({ code }).expect(200)).body;
    expect(look).toMatchObject({ state: 'open', name: 'Wanjiru Kamau', questions: 2, level: 'collaborate', inside: false });
    expect(JSON.stringify(look)).not.toContain(LAWYER);
    await http().post(`${A}/look`).send({ code: 'AAAAA-BBBBB' }).expect(404);
    await http().post(`${A}/read`).send({ code, session: 'made-up' }).expect(403);
  });

  it('with the code from their email they read those two, and never where a question came from, our notes or who we are', async () => {
    await http().post(`${V}/legal/questions/L01/words`).set(all).send({ words: `Ask the insurer first ${tag}` }).expect(201);
    await http().post(`${A}/code`).send({ code }).expect(200);
    await http().post(`${A}/enter`).send({ code, otp: '000001' }).expect(400);
    ({ session } = await enter(`#${code}`, LAWYER, true));
    const read = await http().post(`${A}/read`).send({ code, session }).expect(200);
    expect(read.body.questions.map((q: { id: string }) => q.id)).toEqual(['L01', 'L02']);
    expect(read.headers['cache-control']).toContain('no-store');
    expect(read.body.questions[0]).not.toHaveProperty('source');
    expect(read.text).not.toContain(`insurer first ${tag}`);
    expect(read.text).not.toContain(`Ruth ${tag}`);
    await http().post(`${A}/opened`).send({ code, session, questionId: 'L03' }).expect(404);
    await http().post(`${A}/say`).send({ code, session, questionId: 'L03', words: 'About another' }).expect(404);
  });

  it('they propose an answer with a document; it is taken over for its country, and they read that and not by whom', async () => {
    const said = (await http().post(`${A}/say`).send({ code, session, questionId: 'L02', words: 'The carrier answers for it.', nations: ['KE'], file: PDF, fileName: 'opinion.pdf' }).expect(200)).body;
    const mine = said.entries[0];
    expect(mine).toMatchObject({ kind: 'proposal', mine: true, nations: ['KE'], file: { name: 'opinion.pdf' } });
    expect(Buffer.from((await http().post(`${A}/file`).send({ code, session, entryId: mine.entryId }).buffer(true).expect(200)).body).subarray(0, 4).toString()).toBe('%PDF');

    const q = (await http().get(`${V}/legal/questions/L02`).set(all).expect(200)).body;
    expect(q.waiting).toBe(1);
    const file = await http().get(`${V}/legal/files/${mine.entryId}`).set(all).expect(200);
    expect(file.headers['content-disposition']).toContain('attachment');
    // An administrator of Uganda does not decide what holds in Kenya.
    await http().post(`${V}/legal/questions/L02/answers`).set(uganda).send({ words: 'Agreed', nations: ['KE'], proposalId: mine.entryId }).expect(403);
    const taken = (await http().post(`${V}/legal/questions/L02/answers`).set(all).send({ words: 'The carrier answers for it, and we say so in the terms.', nations: ['KE'], proposalId: mine.entryId }).expect(201)).body;
    expect(taken).toMatchObject({ state: 'partly', answeredFor: ['KE'], waiting: 0 });

    const after = await http().post(`${A}/opened`).send({ code, session, questionId: 'L02' }).expect(200);
    expect(after.body.entries[0]).toMatchObject({ became: 'taken' });
    expect(after.body.answers).toMatchObject([{ nations: ['KE'], words: 'The carrier answers for it, and we say so in the terms.' }]);
    expect(after.text).not.toContain(`Ruth ${tag}`);
  });

  it('a second adviser with the same question reads the answer we go by and nothing of the first; reading only, they cannot write', async () => {
    const email = `second-${tag}@firm.example`;
    const made = (await http().post(`${V}/legal/advisers`).set(uganda).send({ name: 'Peter Okello', email, level: 'view', days: 14, questionIds: ['L02'] }).expect(201)).body;
    const two = await enter(made.link, email);
    const read = await http().post(`${A}/read`).send(two).expect(200);
    expect(read.body.questions[0].entries).toEqual([]);
    expect(read.text).not.toContain('Wanjiru');
    await http().post(`${A}/say`).send({ ...two, questionId: 'L02', words: 'May I?' }).expect(403);
  });

  it('withdrawn, it stops at once where it was open; what was advised stays with us', async () => {
    await http().post(`${V}/legal/advisers/${adviserId}/withdraw`).set(all).send({}).expect(200);
    await http().post(`${A}/read`).send({ code, session }).expect(400);
    expect((await http().post(`${A}/look`).send({ code, session }).expect(200)).body).toMatchObject({ state: 'withdrawn', inside: false });
    expect((await http().get(`${V}/legal/questions/L02`).set(all).expect(200)).body.entries.some((e: { kind: string }) => e.kind === 'proposal')).toBe(true);
  });
});
