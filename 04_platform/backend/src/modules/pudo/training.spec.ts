import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { staffGateHolds } from '../../foundation/auth/staff-gate';
import type { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { TrainingService, checksLessons, wordsOf } from './training.service';
import { TRAINING_DUE_DAYS, TRAINING_GRACE_SECONDS, type Learner, type TrainingModule, type TrainingModuleDef, type TrainingWords } from './training.types';

/**
 * 2026-12-14 — TRAINING (the owner: "they should (voluntary for non staff) take a test per module"; "I can check each of the
 * modules"; "training language English first always"): what is offered and to whom, a test drawn and marked on the server,
 * the record and when a pass stops counting, what is asked of staff and by when, the check before release, and the board
 * that names staff and only counts everybody else.
 */
describe('training', () => {
  const NOW = Date.parse('2026-12-14T09:00:00Z');
  const DAY = 86_400_000;

  /** Words made from ids, so a test reads what was asked without a second table. */
  const wordsFor = (def: TrainingModuleDef, tag = ''): TrainingWords => ({
    title: `${tag}title of ${def.id}`,
    summary: `${tag}summary of ${def.id}`,
    pages: Object.fromEntries(def.pages.map((p) => [p.id, { title: `${tag}page ${p.id}`, body: `${tag}body ${p.id}`, steps: [`${tag}tap “Go” on ${p.id}`], remember: `${tag}remember ${p.id}` }])),
    scenes: Object.fromEntries(def.scenes.map((s) => [s.id, { situation: `${tag}situation ${s.id}`, options: Object.fromEntries(s.options.map((o) => [o, { say: `${tag}say ${o}`, then: `${tag}then ${o}` }])), rule: `${tag}rule ${s.id}` }])),
    questions: Object.fromEntries(def.pool.map((q) => [q.id, { ask: `${tag}ask ${q.id}`, options: Object.fromEntries(q.options.map((o) => [o, `${tag}choice ${q.id}.${o}`])), why: `${tag}why ${q.id}` }])),
  });
  const pool = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `q${i + 1}`, options: ['a', 'b', 'c'], right: 'b' }));
  const made = (over: Partial<TrainingModuleDef> & { id: string }, langs: Array<'nl' | 'sw'> = []): TrainingModule => {
    const def: TrainingModuleDef = {
      audience: 'shop',
      version: 1,
      asksAgainFrom: 1,
      minutes: 5,
      pages: [
        { id: 'p1', icon: 'parcel', help: 'take-in-a-booked-parcel', picture: 'shop.booked' },
        { id: 'p2', icon: 'scale' },
      ],
      scenes: [{ id: 's1', options: ['x', 'y'], best: 'y', help: 'take-in-a-booked-parcel' }],
      pool: pool(8),
      draw: 5,
      passPercent: 80,
      langs: ['en', ...langs],
      ...over,
    };
    return { def, words: { en: wordsFor(def), ...Object.fromEntries(langs.map((l) => [l, wordsFor(def, `${l}:`)])) } };
  };

  const shopModule = () => made({ id: 'shop.one', practice: { app: 'agent', lesson: 'take-in' } }, ['nl']);
  const everyone = () => made({ id: 'staff.everyone', audience: 'staff', staffRole: 'everyone', validDays: 365, secondsEach: 60 });
  const forMoney = () => made({ id: 'staff.money', audience: 'staff', staffRole: 'money', secondsEach: 60 });

  const kilima: Learner = { key: 'did:sbg:pudo:kilima', audience: 'shop', place: 'did:sbg:pudo:kilima', country: 'KE' };
  /** One of Kilima's people at its counter: their own record, the shop's place. */
  const atKilima: Learner = { key: 'shopstaff:kilima:7', audience: 'shop', place: 'did:sbg:pudo:kilima', country: 'KE' };
  const abeba: Learner = { key: 'did:sbg:pudo:abeba', audience: 'shop', place: 'did:sbg:pudo:abeba', country: 'ET' };
  const hana: Learner = { key: 'operator:op_hana', audience: 'staff', name: 'Hana T.', roles: ['support'], countries: ['ET'], since: '2026-11-01T00:00:00.000Z' };
  const owner: Learner = { key: 'operator:op_owner', audience: 'staff', name: 'The owner', roles: ['admin', 'money'], countries: ['*'], checker: true, since: '2026-09-01T00:00:00.000Z' };

  const accounts = {
    list: () => [
      { operatorId: 'op_owner', name: 'The owner', email: 'o@x', createdAt: '2026-09-01T00:00:00.000Z', twoStep: true, roles: ['admin', 'money'], countries: ['*'] },
      { operatorId: 'op_hana', name: 'Hana T.', email: 'h@x', createdAt: '2026-11-01T00:00:00.000Z', twoStep: true, roles: ['support'], countries: ['ET'] },
      { operatorId: 'op_wanjiru', name: 'Wanjiru K.', email: 'w@x', createdAt: '2026-12-10T00:00:00.000Z', twoStep: true, roles: ['money'], countries: ['KE'] },
    ],
  } as unknown as OperatorAccountService;

  let training: TrainingService;
  beforeEach(() => {
    training = new TrainingService(accounts);
    training.useModules([shopModule(), everyone(), forMoney()]);
  });

  const refusal = (fn: () => unknown): { code?: string; message?: string } => {
    try {
      fn();
    } catch (err) {
      return err as { code?: string; message?: string };
    }
    return {};
  };
  /** Every question answered right, but the first `wrong` of them. */
  const answersFor = (test: { questions: Array<{ id: string }> }, wrong = 0): Record<string, string> => Object.fromEntries(test.questions.map((q, i) => [q.id, i < wrong ? 'a' : 'b']));
  const pass = (learner: Learner, moduleId: string, at = NOW) => {
    const test = training.start(learner, moduleId, undefined, at);
    return training.answer(learner, moduleId, test.attemptId, answersFor(test), undefined, at);
  };

  describe('what is offered', () => {
    it('nothing before an administrator released it; the administrator is shown it, marked as waiting to be checked', () => {
      expect(training.modulesFor(kilima, undefined, NOW).items).toEqual([]);
      expect(training.modulesFor(hana, undefined, NOW).items).toEqual([]);
      const seen = training.modulesFor(owner, undefined, NOW).items;
      expect(seen.map((m) => m.id)).toEqual(['staff.everyone', 'staff.money']);
      expect(seen.every((m) => m.checking === true && m.open === true)).toBe(true);
      // Nothing is due of a module nobody else can take yet.
      expect(seen.some((m) => m.required || m.dueBy)).toBe(false);
      expect(refusal(() => training.moduleFor(kilima, 'shop.one', undefined, NOW)).code).toBe('NOT_FOUND');
      expect(refusal(() => training.start(kilima, 'shop.one', undefined, NOW)).code).toBe('NOT_FOUND');
    });

    it('who checks a lesson is an administrator who works in every country; a country’s own administrator waits like everybody', () => {
      expect(checksLessons(['admin', 'money'], ['*'])).toBe(true);
      // A sign-in from before countries carries no list: every country.
      expect(checksLessons(['admin'], undefined)).toBe(true);
      expect(checksLessons(['admin'], ['ET'])).toBe(false);
      expect(checksLessons(['admin'], ['KE', 'ET', 'NL', 'BG'])).toBe(false);
      expect(checksLessons(['admin'], [])).toBe(false);
      expect(checksLessons(['support', 'money', 'vetting'], ['*'])).toBe(false);
      expect(checksLessons(undefined, ['*'])).toBe(false);
      // Ethiopia’s administrator: no lesson before its release, no test of one, and none read by its name.
      const dawit: Learner = { key: 'operator:op_dawit', audience: 'staff', name: 'Dawit A.', roles: ['admin'], countries: ['ET'], checker: checksLessons(['admin'], ['ET']), since: '2026-11-01T00:00:00.000Z' };
      expect(training.modulesFor(dawit, undefined, NOW).items).toEqual([]);
      expect(refusal(() => training.moduleFor(dawit, 'staff.everyone', undefined, NOW)).code).toBe('NOT_FOUND');
      expect(refusal(() => training.start(dawit, 'staff.everyone', undefined, NOW)).code).toBe('NOT_FOUND');
      // Released, it is theirs as it is everybody’s; the lesson for money is not asked of them, and is still shown.
      training.release('staff.everyone', 'The owner', NOW);
      training.release('staff.money', 'The owner', NOW);
      const theirs = training.modulesFor(dawit, undefined, NOW).items;
      expect(theirs.map((m) => [m.id, Boolean(m.required), Boolean(m.checking)])).toEqual([['staff.everyone', true, false], ['staff.money', false, false]]);
    });

    it('once released: the modules of a person’s own app, never another app’s', () => {
      training.release('shop.one', 'The owner', NOW);
      training.release('staff.everyone', 'The owner', NOW);
      expect(training.modulesFor(kilima, undefined, NOW).items.map((m) => m.id)).toEqual(['shop.one']);
      expect(training.modulesFor(hana, undefined, NOW).items.map((m) => m.id)).toEqual(['staff.everyone']);
      // A shop asking for a staff module is told what it is told of one that does not exist.
      expect(refusal(() => training.moduleFor(kilima, 'staff.everyone', undefined, NOW))).toMatchObject({ code: 'NOT_FOUND', message: refusal(() => training.moduleFor(kilima, 'no.such', undefined, NOW)).message });
      expect(refusal(() => training.start(hana, 'shop.one', undefined, NOW)).code).toBe('NOT_FOUND');
    });

    it('a row says what the module asks: the practice round, the scenes, the questions of one test, the pass mark', () => {
      training.release('shop.one', 'The owner', NOW);
      const [row] = training.modulesFor(kilima, undefined, NOW).items;
      expect(row).toMatchObject({ id: 'shop.one', audience: 'shop', title: 'title of shop.one', minutes: 5, version: 1, lang: 'en', practice: { app: 'agent', lesson: 'take-in' }, pages: 2, scenes: 1, questions: 5, passPercent: 80, state: 'new', open: true });
      expect(row.seconds).toBeUndefined();
      expect(row.required).toBeUndefined();
      expect(row.checking).toBeUndefined();
    });

    it('in the reader’s language where the module is written in it, else all of it in English', () => {
      training.release('shop.one', 'The owner', NOW);
      training.release('staff.everyone', 'The owner', NOW);
      expect(training.modulesFor(kilima, 'nl', NOW).items[0]).toMatchObject({ title: 'nl:title of shop.one', lang: 'nl' });
      expect(training.modulesFor(kilima, 'am', NOW).items[0]).toMatchObject({ title: 'title of shop.one', lang: 'en' });
      // A staff module is in English whatever the console speaks.
      expect(training.modulesFor(hana, 'nl', NOW).items[0]).toMatchObject({ title: 'title of staff.everyone', lang: 'en' });
      const view = training.moduleFor(kilima, 'shop.one', 'nl', NOW);
      expect(view.scenes).toEqual([{ id: 's1', situation: 'nl:situation s1', options: [{ id: 'x', say: 'nl:say x', then: 'nl:then x' }, { id: 'y', say: 'nl:say y', then: 'nl:then y' }], best: 'y', rule: 'nl:rule s1', help: 'take-in-a-booked-parcel' }]);
      expect(wordsOf(shopModule(), 'sw').lang).toBe('en');
    });
  });

  describe('a test', () => {
    beforeEach(() => training.release('shop.one', 'The owner', NOW));

    it('asks as many questions as the module draws, each once, with its choices and without its answer', () => {
      const test = training.start(kilima, 'shop.one', undefined, NOW);
      expect(test.questions).toHaveLength(5);
      expect(new Set(test.questions.map((q) => q.id)).size).toBe(5);
      for (const q of test.questions) {
        expect(q.options.map((o) => o.id).sort()).toEqual(['a', 'b', 'c']);
        expect(q.ask).toBe(`ask ${q.id}`);
      }
      expect(JSON.stringify(test)).not.toMatch(/right|why|"best"/);
      expect(test).toMatchObject({ moduleId: 'shop.one', version: 1, passPercent: 80 });
      expect(test.deadline).toBeUndefined();
    });

    it('two tests are not the same test: the pool is drawn from, and the choices change places', () => {
      const orders = new Set<string>();
      const asked = new Set<string>();
      for (let i = 0; i < 12; i++) {
        const test = training.start(kilima, 'shop.one', undefined, NOW);
        test.questions.forEach((q) => asked.add(q.id));
        orders.add(test.questions.map((q) => `${q.id}:${q.options.map((o) => o.id).join('')}`).join('|'));
      }
      expect(asked.size).toBe(8);
      expect(orders.size).toBeGreaterThan(1);
    });

    it('passed at the pass mark: the record keeps it, and the module says so', () => {
      const test = training.start(kilima, 'shop.one', undefined, NOW);
      const result = training.answer(kilima, 'shop.one', test.attemptId, answersFor(test, 1), undefined, NOW + 60_000);
      expect(result).toMatchObject({ right: 4, of: 5, percent: 80, passed: true });
      expect(result.wrong).toHaveLength(1);
      expect(result.module).toMatchObject({ state: 'passed', pass: { version: 1, right: 4, of: 5, at: new Date(NOW + 60_000).toISOString() } });
      expect(training.modulesFor(kilima, undefined, NOW + DAY).items[0].state).toBe('passed');
    });

    it('not passed under it: what was wrong is said with the right choice and why, and nothing is kept as a pass', () => {
      const test = training.start(kilima, 'shop.one', undefined, NOW);
      const result = training.answer(kilima, 'shop.one', test.attemptId, answersFor(test, 2), undefined, NOW);
      expect(result).toMatchObject({ right: 3, of: 5, percent: 60, passed: false });
      const first = test.questions[0].id;
      expect(result.wrong[0]).toEqual({ id: first, ask: `ask ${first}`, chosen: `choice ${first}.a`, right: `choice ${first}.b`, why: `why ${first}` });
      expect(result.module.state).toBe('new');
      expect(result.module.pass).toBeUndefined();
    });

    it('a question left open, or answered with a choice it did not have, is wrong; no words are put in its mouth', () => {
      const test = training.start(kilima, 'shop.one', undefined, NOW);
      const answers = answersFor(test);
      delete answers[test.questions[0].id];
      answers[test.questions[1].id] = 'z';
      const result = training.answer(kilima, 'shop.one', test.attemptId, answers, undefined, NOW);
      expect(result).toMatchObject({ right: 3, passed: false });
      expect(result.wrong.map((w) => w.chosen)).toEqual([undefined, undefined]);
    });

    it('the next test asks first what was answered wrong in the last one', () => {
      const first = training.start(kilima, 'shop.one', undefined, NOW);
      const result = training.answer(kilima, 'shop.one', first.attemptId, answersFor(first, 3), undefined, NOW);
      const missed = result.wrong.map((w) => w.id);
      for (let i = 0; i < 6; i++) {
        const next = training.start(kilima, 'shop.one', undefined, NOW).questions.map((q) => q.id);
        expect(missed.every((id) => next.includes(id))).toBe(true);
      }
    });

    it('is answered once, by whoever started it; a test started later puts the earlier one away', () => {
      const test = training.start(kilima, 'shop.one', undefined, NOW);
      expect(refusal(() => training.answer(atKilima, 'shop.one', test.attemptId, answersFor(test), undefined, NOW)).code).toBe('NOT_FOUND');
      training.answer(kilima, 'shop.one', test.attemptId, answersFor(test), undefined, NOW);
      expect(refusal(() => training.answer(kilima, 'shop.one', test.attemptId, answersFor(test), undefined, NOW)).code).toBe('NOT_FOUND');

      const one = training.start(atKilima, 'shop.one', undefined, NOW);
      const two = training.start(atKilima, 'shop.one', undefined, NOW);
      expect(refusal(() => training.answer(atKilima, 'shop.one', one.attemptId, answersFor(one), undefined, NOW)).code).toBe('NOT_FOUND');
      expect(training.answer(atKilima, 'shop.one', two.attemptId, answersFor(two), undefined, NOW).passed).toBe(true);
    });

    it('a failed test after a pass leaves the pass standing', () => {
      pass(kilima, 'shop.one');
      const again = training.start(kilima, 'shop.one', undefined, NOW + DAY);
      const result = training.answer(kilima, 'shop.one', again.attemptId, answersFor(again, 4), undefined, NOW + DAY);
      expect(result.passed).toBe(false);
      expect(result.module).toMatchObject({ state: 'passed', pass: { at: new Date(NOW).toISOString() } });
    });

    it('a place’s own sign-in and each of its people keep a record of their own', () => {
      pass(atKilima, 'shop.one');
      expect(training.modulesFor(atKilima, undefined, NOW).items[0].state).toBe('passed');
      expect(training.modulesFor(kilima, undefined, NOW).items[0].state).toBe('new');
    });
  });

  describe('against the clock (staff)', () => {
    beforeEach(() => training.release('staff.everyone', 'The owner', NOW));

    it('says how long the whole test is, and when it ends', () => {
      expect(training.modulesFor(hana, undefined, NOW).items[0].seconds).toBe(300);
      const test = training.start(hana, 'staff.everyone', undefined, NOW);
      expect(test).toMatchObject({ secondsEach: 60, deadline: new Date(NOW + 300_000).toISOString() });
    });

    it('answers that come in time pass; a little later for a slow line still counts; after that the clock ran out', () => {
      const inTime = training.start(hana, 'staff.everyone', undefined, NOW);
      expect(training.answer(hana, 'staff.everyone', inTime.attemptId, answersFor(inTime), undefined, NOW + 300_000 + TRAINING_GRACE_SECONDS * 1000)).toMatchObject({ passed: true });

      const late = training.start(owner, 'staff.everyone', undefined, NOW);
      const result = training.answer(owner, 'staff.everyone', late.attemptId, answersFor(late), undefined, NOW + 300_000 + TRAINING_GRACE_SECONDS * 1000 + 1);
      expect(result).toMatchObject({ right: 5, percent: 100, passed: false, timedOut: true });
      expect(result.module.state).toBe('new');
    });
  });

  describe('a pass that stops counting', () => {
    it('a changed version waits to be checked: the module is shown, cannot be taken, and the pass made stands', () => {
      training.release('shop.one', 'The owner', NOW);
      pass(kilima, 'shop.one');
      const open = training.start(atKilima, 'shop.one', undefined, NOW);
      training.useModules([made({ id: 'shop.one', version: 2 }), everyone(), forMoney()]);

      expect(training.modulesFor(kilima, undefined, NOW + DAY).items[0]).toMatchObject({ version: 2, open: false, checking: true, state: 'passed' });
      expect(refusal(() => training.start(kilima, 'shop.one', undefined, NOW + DAY)).code).toBe('CONFLICT');
      // A test started on the version before is not marked against the new one's answers.
      expect(refusal(() => training.answer(atKilima, 'shop.one', open.attemptId, answersFor(open), undefined, NOW + DAY)).code).toBe('NOT_FOUND');
      expect(training.checkList().items.find((m) => m.id === 'shop.one')).toMatchObject({ state: 'changed', version: 2, released: 1 });

      // What waits is read by its checker first: the people it is for see its title, never its new pages or situations.
      expect(training.moduleFor(kilima, 'shop.one', undefined, NOW + DAY)).toMatchObject({ module: { checking: true }, pages: [], scenes: [] });
      expect(training.checkOne('shop.one', undefined).pages).toHaveLength(2);

      training.release('shop.one', 'The owner', NOW + 2 * DAY);
      expect(training.moduleFor(kilima, 'shop.one', undefined, NOW + 2 * DAY).pages).toHaveLength(2);
      expect(training.modulesFor(kilima, undefined, NOW + 2 * DAY).items[0]).toMatchObject({ open: true, state: 'passed' });
      expect(training.modulesFor(kilima, undefined, NOW + 2 * DAY).items[0].checking).toBeUndefined();
    });

    it('a version that asks again: a pass of the one before no longer counts', () => {
      training.release('shop.one', 'The owner', NOW);
      pass(kilima, 'shop.one');
      training.useModules([made({ id: 'shop.one', version: 2, asksAgainFrom: 2 })]);
      training.release('shop.one', 'The owner', NOW + DAY);
      expect(training.modulesFor(kilima, undefined, NOW + DAY).items[0]).toMatchObject({ state: 'again', pass: { version: 1 } });
      expect(pass(kilima, 'shop.one', NOW + DAY).module).toMatchObject({ state: 'passed', pass: { version: 2 } });
    });

    it('a module passed again every year: the day after its year the pass no longer counts', () => {
      training.release('staff.everyone', 'The owner', NOW);
      pass(hana, 'staff.everyone');
      expect(training.modulesFor(hana, undefined, NOW + 365 * DAY - 1).items[0].state).toBe('passed');
      const after = training.modulesFor(hana, undefined, NOW + 365 * DAY).items[0];
      expect(after).toMatchObject({ state: 'again', required: true, dueBy: new Date(NOW + (365 + TRAINING_DUE_DAYS) * DAY).toISOString(), overdue: false });
    });
  });

  describe('asked of staff', () => {
    beforeEach(() => {
      training.release('staff.everyone', 'The owner', NOW);
      training.release('staff.money', 'The owner', NOW);
    });

    it('of everybody, or of whoever holds the role; others on staff may take it', () => {
      const forHana = training.modulesFor(hana, undefined, NOW).items;
      expect(forHana.map((m) => [m.id, m.required ?? false])).toEqual([['staff.everyone', true], ['staff.money', false]]);
      expect(training.modulesFor(owner, undefined, NOW).items.map((m) => m.required)).toEqual([true, true]);
      expect(training.start(hana, 'staff.money', undefined, NOW).questions).toHaveLength(5);
    });

    it('due fourteen days after it opened for them: from its release, or from the day they joined if that was later', () => {
      const due = (learner: Learner, at = NOW) => training.modulesFor(learner, undefined, at).items[0];
      expect(due(hana)).toMatchObject({ dueBy: new Date(NOW + TRAINING_DUE_DAYS * DAY).toISOString(), overdue: false });
      const joinedLater: Learner = { ...hana, key: 'operator:op_new', since: new Date(NOW + 20 * DAY).toISOString() };
      expect(due(joinedLater, NOW + 21 * DAY)).toMatchObject({ dueBy: new Date(NOW + (20 + TRAINING_DUE_DAYS) * DAY).toISOString(), overdue: false });
      expect(due(hana, NOW + TRAINING_DUE_DAYS * DAY + 1)).toMatchObject({ overdue: true });
    });

    it('passed: nothing is due any more; `owedBy` is what is still asked, with its day', () => {
      expect(training.owedBy(owner, NOW).map((o) => o.moduleId)).toEqual(['staff.everyone', 'staff.money']);
      pass(owner, 'staff.everyone');
      const [row] = training.modulesFor(owner, undefined, NOW).items;
      expect(row).toMatchObject({ state: 'passed', required: true });
      expect(row.dueBy).toBeUndefined();
      expect(training.owedBy(owner, NOW)).toEqual([{ moduleId: 'staff.money', dueBy: new Date(NOW + TRAINING_DUE_DAYS * DAY).toISOString(), overdue: false }]);
      expect(training.owedBy(owner, NOW + 15 * DAY)[0].overdue).toBe(true);
      expect(training.owedBy(kilima, NOW)).toEqual([]);
    });

    it('a version that asks again is due fourteen days from ITS release, not from the first', () => {
      pass(hana, 'staff.everyone');
      training.useModules([made({ id: 'staff.everyone', audience: 'staff', staffRole: 'everyone', version: 2, asksAgainFrom: 2, secondsEach: 60 })]);
      training.release('staff.everyone', 'The owner', NOW + 40 * DAY);
      expect(training.modulesFor(hana, undefined, NOW + 41 * DAY).items[0]).toMatchObject({ state: 'again', dueBy: new Date(NOW + (40 + TRAINING_DUE_DAYS) * DAY).toISOString(), overdue: false });
    });
  });

  describe('the check before release', () => {
    it('every module, with where its check stands; one read through with every answer marked', () => {
      expect(training.checkList().items.map((m) => [m.id, m.state])).toEqual([['shop.one', 'to_check'], ['staff.everyone', 'to_check'], ['staff.money', 'to_check']]);
      const read = training.checkOne('shop.one', 'nl');
      expect(read).toMatchObject({ lang: 'nl', summary: 'nl:summary of shop.one', module: { title: 'nl:title of shop.one', questions: 8, draw: 5, langs: ['en', 'nl'], practice: { app: 'agent', lesson: 'take-in' } } });
      expect(read.scenes[0]).toEqual({ id: 's1', ask: 'nl:situation s1', options: [{ id: 'x', say: 'nl:say x', then: 'nl:then x', right: false }, { id: 'y', say: 'nl:say y', then: 'nl:then y', right: true }], why: 'nl:rule s1' });
      expect(read.questions).toHaveLength(8);
      // The lesson's pages come first, in the language read, with the picture and help the page has.
      expect(read.pages).toEqual([
        { id: 'p1', icon: 'parcel', title: 'nl:page p1', body: 'nl:body p1', steps: ['nl:tap “Go” on p1'], remember: 'nl:remember p1', help: 'take-in-a-booked-parcel', picture: 'shop.booked' },
        { id: 'p2', icon: 'scale', title: 'nl:page p2', body: 'nl:body p2', steps: ['nl:tap “Go” on p2'], remember: 'nl:remember p2' },
      ]);
      expect(read.module.pages).toBe(2);
      expect(read.questions[0].options.map((o) => o.right)).toEqual([false, true, false]);
      expect(refusal(() => training.checkOne('no.such', undefined)).code).toBe('NOT_FOUND');
    });

    it('released once per version, under a name; taken away with why, and released again', () => {
      expect(training.release('shop.one', 'The owner', NOW)).toMatchObject({ state: 'released', released: 1, history: [{ what: 'released', version: 1, by: 'The owner' }] });
      expect(refusal(() => training.release('shop.one', 'Hana T.', NOW)).code).toBe('CONFLICT');
      expect(refusal(() => training.release('no.such', 'The owner', NOW)).code).toBe('NOT_FOUND');

      expect(refusal(() => training.withdraw('shop.one', 'The owner', '   ', NOW)).code).toBe('BAD_REQUEST');
      expect(refusal(() => training.withdraw('staff.money', 'The owner', 'never released', NOW)).code).toBe('CONFLICT');
      const gone = training.withdraw('shop.one', 'Hana T.', ' a rule in it is wrong ', NOW + DAY);
      expect(gone).toMatchObject({ state: 'withdrawn', history: [{ what: 'withdrawn', by: 'Hana T.', why: 'a rule in it is wrong' }, { what: 'released' }] });
      expect(training.modulesFor(kilima, undefined, NOW + DAY).items).toEqual([]);
      expect(refusal(() => training.withdraw('shop.one', 'The owner', 'twice', NOW + DAY)).code).toBe('CONFLICT');

      expect(training.release('shop.one', 'The owner', NOW + 2 * DAY).state).toBe('released');
      expect(training.modulesFor(kilima, undefined, NOW + 2 * DAY).items).toHaveLength(1);
    });

    it('what somebody passed stays on their record while the module is taken away', () => {
      training.release('shop.one', 'The owner', NOW);
      pass(kilima, 'shop.one');
      training.withdraw('shop.one', 'The owner', 'being rewritten', NOW + DAY);
      training.release('shop.one', 'The owner', NOW + 2 * DAY);
      expect(training.modulesFor(kilima, undefined, NOW + 2 * DAY).items[0].state).toBe('passed');
    });
  });

  describe('the board', () => {
    beforeEach(() => {
      training.release('shop.one', 'The owner', NOW);
      training.release('staff.everyone', 'The owner', NOW);
      training.release('staff.money', 'The owner', NOW);
    });

    it('staff by name, in the country asked for: who works there, or everywhere', () => {
      pass(hana, 'staff.everyone');
      const et = training.board('ET', {}, NOW + DAY);
      expect(et.staffModules.map((m) => [m.id, m.staffRole])).toEqual([['staff.everyone', 'everyone'], ['staff.money', 'money']]);
      expect(et.staff.map((s) => s.name)).toEqual(['Hana T.', 'The owner']);
      expect(et.staffTotal).toBe(2);
      const [hanaRow, ownerRow] = et.staff;
      expect(hanaRow.modules).toMatchObject([{ moduleId: 'staff.everyone', state: 'passed', required: true, tests: 1 }, { moduleId: 'staff.money', state: 'new', required: false, tests: 0 }]);
      expect(ownerRow.modules).toMatchObject([{ state: 'new', required: true, dueBy: new Date(NOW + TRAINING_DUE_DAYS * DAY).toISOString(), overdue: false }, { state: 'new', required: true }]);
      expect(training.board('KE', {}, NOW).staff.map((s) => s.name)).toEqual(['The owner', 'Wanjiru K.']);
      expect(training.board('*', {}, NOW).staffTotal).toBe(3);
    });

    it('somebody who joined after a module opened is due from the day they joined', () => {
      const wanjiru = training.board('KE', { q: 'wanj' }, NOW).staff[0];
      expect(wanjiru.modules[1]).toMatchObject({ moduleId: 'staff.money', required: true, dueBy: new Date(NOW + TRAINING_DUE_DAYS * DAY).toISOString() });
      // Joined on 10 December, the module released on the 14th: the later of the two counts.
      expect(Date.parse(wanjiru.modules[1].dueBy!)).toBeGreaterThan(Date.parse('2026-12-10T00:00:00Z') + TRAINING_DUE_DAYS * DAY);
    });

    it('searched by name and read a page at a time', () => {
      expect(training.board('*', { q: 'HANA' }, NOW)).toMatchObject({ staffTotal: 1, staff: [{ name: 'Hana T.' }] });
      const second = training.board('*', { offset: 1, limit: 1 }, NOW);
      expect(second.staff.map((s) => s.name)).toEqual(['The owner']);
      expect(second.staffTotal).toBe(3);
    });

    it('everybody else is counted, per country: people who passed and the places they work at, never who', () => {
      pass(kilima, 'shop.one');
      pass(atKilima, 'shop.one');
      pass(abeba, 'shop.one');
      const failing = training.start({ ...kilima, key: 'shopstaff:kilima:9' }, 'shop.one', undefined, NOW);
      training.answer({ ...kilima, key: 'shopstaff:kilima:9' }, 'shop.one', failing.attemptId, {}, undefined, NOW);

      const ke = training.board('KE', {}, NOW);
      expect(ke.outside).toEqual([{ moduleId: 'shop.one', title: 'title of shop.one', audience: 'shop', people: 2, places: 1, tests: 3 }]);
      expect(training.board('ET', {}, NOW).outside[0]).toMatchObject({ people: 1, places: 1, tests: 1 });
      expect(training.board('*', {}, NOW).outside[0]).toMatchObject({ people: 3, places: 2, tests: 4 });
      expect(JSON.stringify(ke.outside)).not.toMatch(/kilima|shopstaff|did:/);
    });

    it('the questions most often answered wrong, once each was asked often enough to say so', () => {
      const always = made({ id: 'shop.one', pool: pool(5) });
      training.useModules([always]);
      const sit = (wrongIds: string[], n: number) => {
        const learner: Learner = { ...kilima, key: `shopstaff:kilima:${n}` };
        const test = training.start(learner, 'shop.one', undefined, NOW);
        training.answer(learner, 'shop.one', test.attemptId, Object.fromEntries(test.questions.map((q) => [q.id, wrongIds.includes(q.id) ? 'a' : 'b'])), undefined, NOW);
      };
      for (let n = 0; n < 4; n++) sit(['q1', 'q2'], n);
      expect(training.board('KE', {}, NOW).hard).toEqual([]);
      sit(['q1'], 4);
      const hard = training.board('KE', {}, NOW).hard;
      expect(hard.map((h) => [h.questionId, h.asked, h.wrong])).toEqual([['q1', 5, 5], ['q2', 5, 4]]);
      expect(hard[0]).toMatchObject({ moduleId: 'shop.one', title: 'title of shop.one', ask: 'ask q1' });
    });
  });

  describe('an account closed by its owner', () => {
    beforeEach(() => training.release('shop.one', 'The owner', NOW));

    it('takes what it passed with it, and what the people at its counter passed there; another shop’s record stays', () => {
      pass(kilima, 'shop.one');
      pass(atKilima, 'shop.one');
      pass(abeba, 'shop.one');
      expect(training.modulesFor(kilima, undefined, NOW).items[0]).toMatchObject({ state: 'passed' });
      expect(training.board('KE', {}, NOW).outside[0]).toMatchObject({ people: 2, places: 1, tests: 2 });

      // The shop's own record, and the one of its person at the counter: both are kept with the shop.
      expect(training.forget(kilima.key)).toBe(2);
      const after = training.modulesFor(kilima, undefined, NOW).items[0];
      expect(after.state).toBe('new');
      expect(after.pass).toBeUndefined();
      expect(training.modulesFor(atKilima, undefined, NOW).items[0].state).toBe('new');
      expect(training.board('KE', {}, NOW).outside[0]).toMatchObject({ people: 0, places: 0, tests: 0 });
      // Another shop's stays.
      expect(training.modulesFor(abeba, undefined, NOW).items[0]).toMatchObject({ state: 'passed' });
      expect(training.board('ET', {}, NOW).outside[0]).toMatchObject({ people: 1, places: 1, tests: 1 });
      expect(training.forget(kilima.key)).toBe(0);
      expect(training.forget('did:sbg:pudo:nobody')).toBe(0);
    });

    it('takes a test it had open with it: answers sent afterwards are refused', () => {
      const open = training.start(abeba, 'shop.one', undefined, NOW);
      const kept = training.start(kilima, 'shop.one', undefined, NOW);
      // No record yet (nothing was sent), and still the open test goes.
      expect(training.forget(abeba.key)).toBe(0);
      expect(refusal(() => training.answer(abeba, 'shop.one', open.attemptId, answersFor(open), undefined, NOW)).code).toBe('NOT_FOUND');
      expect(training.answer(kilima, 'shop.one', kept.attemptId, answersFor(kept), undefined, NOW).passed).toBe(true);
    });
  });

  describe('“Trained” on a place’s people sheet', () => {
    it('lists the lessons a person passed whose pass counts now, in the reader’s language; never a staff lesson, a failed test or one asked again', () => {
      expect(training.passedOf(atKilima.key, undefined, NOW)).toEqual([]);
      training.release('shop.one', 'The owner', NOW);
      training.release('staff.everyone', 'The owner', NOW);
      // A test failed is not a pass.
      const failed = training.start(atKilima, 'shop.one', undefined, NOW);
      training.answer(atKilima, 'shop.one', failed.attemptId, answersFor(failed, 5), undefined, NOW);
      expect(training.passedOf(atKilima.key, undefined, NOW)).toEqual([]);
      pass(atKilima, 'shop.one');
      expect(training.passedOf(atKilima.key, undefined, NOW)).toEqual([{ moduleId: 'shop.one', title: 'title of shop.one' }]);
      expect(training.passedOf(atKilima.key, 'nl', NOW)).toEqual([{ moduleId: 'shop.one', title: 'nl:title of shop.one' }]);
      // A language it is not written in: its English, never half and half.
      expect(training.passedOf(atKilima.key, 'am', NOW)[0].title).toBe('title of shop.one');
      // Only their own: the shop's, and the person next to them, are their own rows.
      expect(training.passedOf(kilima.key, undefined, NOW)).toEqual([]);
      // A staff lesson is never shown on a place's sheet.
      pass(owner, 'staff.everyone');
      expect(training.passedOf(owner.key, undefined, NOW)).toEqual([]);
      // Changed so that the old pass no longer counts: not trained until passed again.
      training.useModules([made({ id: 'shop.one', practice: { app: 'agent', lesson: 'take-in' }, version: 2, asksAgainFrom: 2 }, ['nl']), everyone(), forMoney()]);
      training.release('shop.one', 'The owner', NOW);
      expect(training.passedOf(atKilima.key, undefined, NOW)).toEqual([]);
    });
  });

  describe('a role’s screens, and more time', () => {
    const DAY_MS = 86_400_000;
    /** A sign-in of a named member of staff, as the guard reads it. */
    const signIn = (who: string, roles: string[], countries: string[] = ['*']) => ({ active: true, role: 'operator', revocationKey: `operator:${who}`, staffRoles: roles, staffCountries: countries }) as unknown as IntrospectionResult;
    const wanjiru = signIn('op_wanjiru', ['money'], ['KE']);
    const wanjiruLearner: Learner = { key: 'operator:op_wanjiru', audience: 'staff', name: 'Wanjiru K.', roles: ['money'], countries: ['KE'], since: '2026-12-10T00:00:00.000Z' };
    const ownerBy = { name: 'The owner', key: 'operator:op_owner' };
    const told: Array<{ to: string; kind: string; title: string; body: string; link?: string }> = [];
    const notifications = {
      notify: async (to: string, p: { kind: string; title: string; body: string; link?: string }) => {
        told.push({ to, kind: p.kind, title: p.title, body: p.body, link: p.link });
        return {};
      },
    };
    const departed: Array<{ key: string; revokedAt: string }> = [];
    const withBell = { ...accounts, list: accounts.list, departed: () => departed } as unknown as OperatorAccountService;
    beforeEach(() => {
      told.length = 0;
      departed.length = 0;
      training = new TrainingService(withBell, notifications as never);
      training.useModules([shopModule(), everyone(), forMoney()]);
    });

    it('a money door waits for the money lesson once it is released, and opens once it is passed', () => {
      // Not released: nothing to pass, every door as it was.
      expect(training.gateFor(wanjiru, 'money', NOW)).toBeNull();
      training.release('staff.money', 'The owner', NOW);
      expect(training.gateFor(wanjiru, 'money', NOW)).toEqual({ moduleId: 'staff.money', title: 'title of staff.money', minutes: 5 });
      // The guard asks through the gate the service set up.
      expect(staffGateHolds(wanjiru, 'money', NOW)).toMatchObject({ moduleId: 'staff.money' });
      // Not a gated door; a role without a lesson; somebody who does not hold the role; the shared key, which names nobody.
      expect(staffGateHolds(wanjiru, 'support', NOW)).toBeNull();
      expect(training.gateFor(signIn('op_v', ['vetting']), 'vetting', NOW)).toBeNull();
      expect(training.gateFor(signIn('op_hana', ['support']), 'money', NOW)).toBeNull();
      expect(training.gateFor({ active: true, role: 'operator', staffRoles: ['money'] } as unknown as IntrospectionResult, 'money', NOW)).toBeNull();
      // The lesson is always theirs to take: the way back.
      expect(training.modulesFor(wanjiruLearner, undefined, NOW).items.find((m) => m.id === 'staff.money')).toMatchObject({ open: true, required: true, gates: true });
      pass(wanjiruLearner, 'staff.money');
      expect(training.gateFor(wanjiru, 'money', NOW)).toBeNull();
    });

    it('support’s and administration’s screens never wait for their lesson: asked by a date, closed by none', () => {
      training.useModules([shopModule(), everyone(), forMoney(), made({ id: 'staff.support', audience: 'staff', staffRole: 'support', secondsEach: 60 })]);
      training.release('staff.support', 'The owner', NOW);
      training.release('staff.everyone', 'The owner', NOW);
      const hana = signIn('op_hana', ['support', 'admin']);
      const hanaLearner: Learner = { key: 'operator:op_hana', audience: 'staff', name: 'Hana T.', roles: ['support', 'admin'], countries: ['*'], since: '2026-11-01T00:00:00.000Z' };
      // Long past the 14 days, and not passed: asked, late, and still nothing closed.
      const later = NOW + 60 * DAY_MS;
      expect(training.modulesFor(hanaLearner, undefined, later).items.find((m) => m.id === 'staff.support')).toMatchObject({ required: true, overdue: true });
      expect(training.modulesFor(hanaLearner, undefined, later).items.find((m) => m.id === 'staff.support')?.gates).toBeUndefined();
      expect(staffGateHolds(hana, 'support', later)).toBeNull();
      expect(staffGateHolds(hana, 'admin', later)).toBeNull();
      expect(training.gateFor(hana, 'support', later)).toBeNull();
    });

    it('a changed lesson waiting to be checked closes nothing; released, a pass of the one before has its days, then the door waits', () => {
      training.release('staff.money', 'The owner', NOW);
      pass(wanjiruLearner, 'staff.money');
      training.useModules([shopModule(), everyone(), made({ id: 'staff.money', audience: 'staff', staffRole: 'money', secondsEach: 60, version: 2, asksAgainFrom: 2 })]);
      expect(training.gateFor(wanjiru, 'money', NOW + DAY_MS)).toBeNull();
      training.release('staff.money', 'The owner', NOW + DAY_MS);
      expect(training.gateFor(wanjiru, 'money', NOW + 2 * DAY_MS)).toBeNull();
      expect(training.gateFor(wanjiru, 'money', NOW + (TRAINING_DUE_DAYS + 2) * DAY_MS)).toMatchObject({ moduleId: 'staff.money' });
    });

    it('more time is given by another administrator, with why, from one to thirty days, and opens the door until then', () => {
      training.release('staff.money', 'The owner', NOW);
      training.release('staff.everyone', 'The owner', NOW);
      const row = training.giveTime('op_wanjiru', 'staff.money', 7, 'on leave until Monday', ownerBy, NOW);
      const cell = row.modules.find((m) => m.moduleId === 'staff.money')!;
      expect(cell).toMatchObject({ moreTime: { why: 'on leave until Monday', by: 'The owner' } });
      expect(cell.gates).toBeUndefined();
      expect(row.operatorId).toBe('op_wanjiru');
      expect(training.gateFor(wanjiru, 'money', NOW + 6 * DAY_MS)).toBeNull();
      expect(training.gateFor(wanjiru, 'money', NOW + 7 * DAY_MS + 1)).toMatchObject({ moduleId: 'staff.money' });
      // They are told on their bell, with why.
      expect(told).toEqual([expect.objectContaining({ to: 'operator:op_wanjiru', kind: 'training_due', link: '/?go=training' })]);
      expect(told[0].body).toContain('on leave until Monday');
      // A lesson required of support and administration is due then at the latest, never earlier.
      const later = training.giveTime('op_hana', 'staff.everyone', 30, 'a long course', ownerBy, NOW);
      expect(later.modules.find((m) => m.moduleId === 'staff.everyone')!.dueBy).toBe(new Date(NOW + 30 * DAY_MS).toISOString());

      const code = (fn: () => unknown) => {
        try {
          fn();
        } catch (e) {
          return (e as { code?: string }).code;
        }
        return 'given';
      };
      expect(code(() => training.giveTime('op_owner', 'staff.money', 7, 'mine', ownerBy, NOW))).toBe('FORBIDDEN');
      expect(code(() => training.giveTime('op_hana', 'staff.money', 7, 'not hers', ownerBy, NOW))).toBe('CONFLICT');
      expect(code(() => training.giveTime('op_wanjiru', 'staff.money', 0, 'none', ownerBy, NOW))).toBe('BAD_REQUEST');
      expect(code(() => training.giveTime('op_wanjiru', 'staff.money', 31, 'a month', ownerBy, NOW))).toBe('BAD_REQUEST');
      expect(code(() => training.giveTime('op_wanjiru', 'staff.money', 7, '   ', ownerBy, NOW))).toBe('BAD_REQUEST');
      expect(code(() => training.giveTime('op_nobody', 'staff.money', 7, 'who', ownerBy, NOW))).toBe('NOT_FOUND');
      expect(code(() => training.giveTime('op_wanjiru', 'shop.one', 7, 'a shop lesson', ownerBy, NOW))).toBe('NOT_FOUND');
    });

    it('reminds each member of staff once when a lesson is asked, once before its day and once after it, never twice', async () => {
      training.release('staff.everyone', 'The owner', NOW);
      training.release('staff.money', 'The owner', NOW);
      // Asked: everyone of all three; the money lesson of the two who hold money, as screens that wait for it.
      expect(await training.remind(NOW)).toBe(5);
      expect(told.filter((t) => t.title === 'A lesson opens your screens: title of staff.money').map((t) => t.to).sort()).toEqual(['operator:op_owner', 'operator:op_wanjiru']);
      expect(told.every((t) => t.kind === 'training_due' && t.link === '/?go=training')).toBe(true);
      expect(await training.remind(NOW + 3_600_000)).toBe(0);
      // Three days before its day: the lesson for everyone again; the screens waiting are not said twice.
      told.length = 0;
      expect(await training.remind(NOW + (TRAINING_DUE_DAYS - 2) * DAY_MS)).toBe(3);
      expect(told.every((t) => t.title.startsWith('A lesson is due soon'))).toBe(true);
      told.length = 0;
      expect(await training.remind(NOW + (TRAINING_DUE_DAYS + 1) * DAY_MS)).toBe(3);
      expect(told.every((t) => t.title.startsWith('A lesson’s day has passed'))).toBe(true);
      // Passed: never reminded again.
      told.length = 0;
      pass(hana, 'staff.everyone', NOW + (TRAINING_DUE_DAYS + 1) * DAY_MS);
      expect(await training.remind(NOW + (TRAINING_DUE_DAYS + 2) * DAY_MS)).toBe(0);
    });

    it('what a member of staff who left took and passed is deleted a year after they left, not before', () => {
      training.release('staff.everyone', 'The owner', NOW);
      const gone: Learner = { key: 'operator:op_gone', audience: 'staff', roles: ['support'], since: '2026-01-01T00:00:00.000Z' };
      const recent: Learner = { key: 'operator:op_recent', audience: 'staff', roles: ['support'], since: '2026-01-01T00:00:00.000Z' };
      pass(gone, 'staff.everyone');
      pass(recent, 'staff.everyone');
      departed.push({ key: gone.key, revokedAt: new Date(NOW - 366 * DAY_MS).toISOString() }, { key: recent.key, revokedAt: new Date(NOW - 100 * DAY_MS).toISOString() });
      expect(training.forgetDeparted(NOW)).toBe(1);
      expect(training.forget(gone.key)).toBe(0);
      expect(training.forget(recent.key)).toBe(1);
    });
  });
});
