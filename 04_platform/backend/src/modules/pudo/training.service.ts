import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import type { StaffArea } from '../../foundation/auth/staff-areas.table';
import { holdsEvery } from '../../foundation/auth/staff-countries';
import { GATED_AREAS, useStaffGate, type GateHeld } from '../../foundation/auth/staff-gate';
import { staffMay } from '../../foundation/auth/staff-roles';
import { operatorKey, OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';
import { NotificationService } from './notification.service';
import { TRAINING_MODULES } from './training-content';
import {
  TRAINING_ASKED_AT_LEAST,
  TRAINING_DUE_DAYS,
  TRAINING_GRACE_SECONDS,
  TRAINING_LANGS,
  type Learner,
  type TrainingAttempt,
  type TrainingBoard,
  type TrainingCell,
  type TrainingCheckItem,
  type TrainingCheckList,
  type TrainingCheckRow,
  type TrainingCheckState,
  type TrainingCheckView,
  type TrainingHardQuestion,
  type TrainingLang,
  type TrainingModule,
  type TrainingModuleDef,
  type TrainingModuleList,
  type TrainingModuleRow,
  type TrainingModuleView,
  type TrainingMoreTime,
  type TrainingMoreTimeView,
  type TrainingOutsideRow,
  type TrainingAudience,
  type TrainingPageView,
  type TrainingQuestionCount,
  type TrainingRecord,
  type TrainingRelease,
  type TrainingResult,
  type TrainingStaffRow,
  type TrainingState,
  type TrainingTestView,
  type TrainingWords,
  type TrainingWrong,
} from './training.types';

const DAY_MS = 24 * 60 * 60 * 1000;
/** A reminder before a required lesson's day: this many days before it. */
export const TRAINING_REMIND_BEFORE_DAYS = 3;
/** What a member of staff took and passed is kept this long after their sign-in was taken away, then deleted. */
export const TRAINING_KEPT_AFTER_LEAVING_DAYS = 365;
/** Where a reminder opens the console. */
const TRAINING_LINK = '/?go=training';
const iso = (ms: number): string => new Date(ms).toISOString();

/** How the board's staff list is asked for: searched by name, a page at a time. */
export interface BoardAsk {
  q?: string;
  offset?: number;
  limit?: number;
  /** Who asks (their sign-in key): their own row says so, and is offered no more time (an administrator gives none to themselves). */
  me?: string;
}

/**
 * 2026-12-14 — TRAINING: WHAT IS OFFERED, THE TEST, THE RECORD, AND THE CHECK BEFORE RELEASE (training.types.ts says what a
 * module is; training-content/ holds the modules).
 *
 * - OFFERED to a person: the modules of their app that an administrator released. While a changed version waits to be
 *   checked the module is shown and cannot be taken; a pass already made still stands.
 * - THE TEST is drawn here, from the pool, the questions answered wrong last time first; its choices are shuffled; the
 *   answers stay here. It is marked in one go. For staff it runs against the clock: answers that come after the time (and a
 *   little more, for a slow line) do not pass.
 * - THE RECORD is one per person and module: how often, the last result, and the pass that counts. A pass stops counting
 *   when the module asks again (the feature changed) or when its year is over.
 * - REQUIRED OF STAFF: due fourteen days after the module opened for them. What follows a day that is missed is the
 *   console's and the doors' to decide (the gate); here it is said, never hidden.
 * - A PLACE'S PEOPLE ARE COUNTED: the board gives staff by name, and everybody else as numbers per module and country.
 */
@Injectable()
export class TrainingService {
  /** A test that was started and not yet answered: one per person and module, replaced by the next one started. */
  private readonly attempts = new PersistentMap<string, TrainingAttempt>('training-attempts');
  private readonly records = new PersistentMap<string, TrainingRecord>('training-records');
  private readonly recordsFor = this.records.indexBy('module', (r) => r.moduleId);
  private readonly releases = new PersistentMap<string, TrainingRelease>('training-releases');
  private readonly counts = new PersistentMap<string, TrainingQuestionCount>('training-question-counts');
  private readonly countsFor = this.counts.indexBy('module', (c) => c.moduleId);
  /** More time given to one member of staff for one lesson, with why (giveTime). */
  private readonly moreTime = new PersistentMap<string, TrainingMoreTime>('training-more-time');
  /** Which reminders went: one per lesson, person, due day and stage, never twice. */
  private readonly reminded = new PersistentMap<string, { id: string; at: string }>('training-reminded');
  /** The modules there are: the written ones; a test puts its own in their place. */
  private modules: readonly TrainingModule[] = TRAINING_MODULES;

  constructor(
    @Optional() private readonly accounts?: OperatorAccountService,
    @Optional() private readonly notifications?: NotificationService,
  ) {
    // A role's screens open once its lesson is passed: the one global guard asks here (staff-gate.ts).
    useStaffGate((auth, area, now) => this.gateFor(auth, area, now));
  }

  /** For a test: other modules than the written ones. */
  useModules(modules: readonly TrainingModule[]): void {
    this.modules = modules;
  }

  /* ----------------------------------------------------------------- reading -- */

  /** The modules of this person's app, as they stand for them. */
  modulesFor(learner: Learner, lang: TrainingLang | undefined, now: number = Date.now()): TrainingModuleList {
    return { items: this.modules.filter((m) => this.shownTo(m.def, learner)).map((m) => this.rowFor(m, learner, lang, now)) };
  }

  /**
   * 2026-12-14 (slice 2, part 2) — "TRAINED" BESIDE A PERSON ON THEIR PLACE'S PEOPLE SHEET: the lessons whose pass counts for
   * them now (released, passed at a version still asked), titled in the reader's language. The place's own record of its own
   * people (a company keeps its own record): staff see these only as counts.
   */
  passedOf(learnerKey: string, lang: TrainingLang | undefined, now: number = Date.now()): Array<{ moduleId: string; title: string }> {
    return this.modules
      .filter((m) => m.def.audience !== 'staff' && this.released(m.def))
      .filter((m) => this.stateOf(m.def, this.records.get(recordId(learnerKey, m.def.id)), now) === 'passed')
      .map((m) => ({ moduleId: m.def.id, title: wordsOf(m, lang).words.title }));
  }

  /**
   * 2026-12-24 — what the released lessons of an app teach, page by page: a question in the help is answered from them too (ask.service.ts).
   * The pages alone, never a situation's best choice or a test's answer; a lesson not checked yet, or changed since, is not read from.
   */
  readable(audience: TrainingAudience, lang: TrainingLang | undefined): Array<{ moduleId: string; title: string; pages: TrainingPageView[] }> {
    return this.modules
      .filter((m) => m.def.audience === audience && this.current(m.def))
      .map((m) => {
        const { words } = wordsOf(m, lang);
        return { moduleId: m.def.id, title: words.title, pages: pagesOf(m, words) };
      });
  }

  /** One module with its scenes, in the reader's language. */
  moduleFor(learner: Learner, moduleId: string, lang: TrainingLang | undefined, now: number = Date.now()): TrainingModuleView {
    const mod = this.shown(moduleId, learner);
    const { words } = wordsOf(mod, lang);
    // A changed version waiting to be checked is shown by its title alone: its pages and situations are read by its checker
    // first, never by the people it is for.
    if (!this.current(mod.def) && !learner.checker) return { module: this.rowFor(mod, learner, lang, now), pages: [], scenes: [] };
    return {
      module: this.rowFor(mod, learner, lang, now),
      pages: pagesOf(mod, words),
      scenes: mod.def.scenes.map((s) => ({
        id: s.id,
        situation: words.scenes[s.id].situation,
        options: s.options.map((o) => ({ id: o, say: words.scenes[s.id].options[o].say, then: words.scenes[s.id].options[o].then })),
        best: s.best,
        rule: words.scenes[s.id].rule,
        ...(s.help ? { help: s.help } : {}),
      })),
    };
  }

  /* ---------------------------------------------------------------- the test -- */

  /** A test started: its questions, drawn and shuffled here, without their answers. */
  start(learner: Learner, moduleId: string, lang: TrainingLang | undefined, now: number = Date.now()): TrainingTestView {
    const mod = this.shown(moduleId, learner);
    if (!this.opens(mod.def, learner)) throw refused('CONFLICT', said('refuse.training.notOpen'));
    const { lang: spoken, words } = wordsOf(mod, lang);
    const record = this.records.get(recordId(learner.key, moduleId));
    const questions = this.draw(mod.def, record).map((id) => ({ id, options: this.shuffle([...mod.def.pool.find((q) => q.id === id)!.options]) }));
    const seconds = mod.def.secondsEach ? mod.def.secondsEach * questions.length : undefined;
    const attempt: TrainingAttempt = {
      attemptId: `tt_${randomBytes(12).toString('hex')}`,
      learner: learner.key,
      moduleId,
      version: mod.def.version,
      lang: spoken,
      questions,
      startedAt: iso(now),
      ...(seconds ? { deadline: iso(now + seconds * 1000) } : {}),
    };
    this.attempts.set(recordId(learner.key, moduleId), attempt);
    return {
      attemptId: attempt.attemptId,
      moduleId,
      version: attempt.version,
      questions: questions.map((q) => ({ id: q.id, ask: words.questions[q.id].ask, options: q.options.map((o) => ({ id: o, say: words.questions[q.id].options[o] })) })),
      passPercent: mod.def.passPercent,
      ...(mod.def.secondsEach ? { secondsEach: mod.def.secondsEach, deadline: attempt.deadline } : {}),
    };
  }

  /** A test answered: marked here, the record kept, what was wrong said with why. A test is answered once. */
  answer(learner: Learner, moduleId: string, attemptId: string, answers: Record<string, string>, lang: TrainingLang | undefined, now: number = Date.now()): TrainingResult {
    const open = this.attempts.get(recordId(learner.key, moduleId));
    const attempt = open && open.attemptId === attemptId ? open : undefined;
    const mod = attempt ? this.modules.find((m) => m.def.id === attempt.moduleId) : undefined;
    // A test of a version that was replaced meanwhile is not marked against the new one's answers.
    if (!attempt || !mod || mod.def.version !== attempt.version) throw refused('NOT_FOUND', said('refuse.training.noSuchTest'));
    const { words } = wordsOf(mod, lang ?? attempt.lang);
    const given = answers && typeof answers === 'object' ? answers : {};
    const timedOut = attempt.deadline ? now > Date.parse(attempt.deadline) + TRAINING_GRACE_SECONDS * 1000 : false;

    const wrong: TrainingWrong[] = [];
    for (const asked of attempt.questions) {
      const def = mod.def.pool.find((q) => q.id === asked.id)!;
      const picked = typeof given[asked.id] === 'string' && asked.options.includes(given[asked.id]) ? given[asked.id] : undefined;
      const text = words.questions[asked.id];
      if (picked !== def.right) wrong.push({ id: asked.id, ask: text.ask, ...(picked ? { chosen: text.options[picked] } : {}), right: text.options[def.right], why: text.why });
      this.count(mod.def, asked.id, picked !== def.right);
    }
    const of = attempt.questions.length;
    const right = of - wrong.length;
    const percent = of ? Math.round((right / of) * 100) : 0;
    const passed = !timedOut && percent >= mod.def.passPercent;

    const id = recordId(learner.key, mod.def.id);
    const before = this.records.get(id);
    const at = iso(now);
    this.records.set(id, {
      id,
      learner: learner.key,
      moduleId: mod.def.id,
      audience: learner.audience,
      ...(learner.place ? { place: learner.place } : {}),
      ...(learner.country ? { country: learner.country } : {}),
      tests: (before?.tests ?? 0) + 1,
      last: { version: attempt.version, right, of, passed, at, ...(timedOut ? { timedOut: true } : {}) },
      ...(passed ? { pass: { version: attempt.version, right, of, at } } : before?.pass ? { pass: before.pass } : {}),
      lastWrong: wrong.map((w) => w.id),
    });
    this.attempts.delete(id);
    return { right, of, percent, passed, ...(timedOut ? { timedOut: true } : {}), wrong, module: this.rowFor(mod, learner, lang ?? attempt.lang, now) };
  }

  /**
   * AN ACCOUNT CLOSED BY ITS OWNER (account-closing.service.ts): what it took and passed goes with it, and a test it had
   * open; and with a shop's or a hub's account, what the people at its counter took and passed there (their records are kept
   * with the place). How often a question was answered wrong stays: that count names nobody. Answers how many records went.
   */
  forget(learnerKey: string): number {
    let gone = 0;
    for (const record of [...this.records.values()]) {
      if (record.learner !== learnerKey && record.place !== learnerKey) continue;
      this.records.delete(record.id);
      this.attempts.delete(record.id);
      gone += 1;
    }
    // A test started and never sent has no record yet.
    for (const [id, attempt] of [...this.attempts.entries()]) if (attempt.learner === learnerKey) this.attempts.delete(id);
    for (const [id, more] of [...this.moreTime.entries()]) if (more.learner === learnerKey) this.moreTime.delete(id);
    for (const id of [...this.reminded.keys()]) if (id.startsWith(`${learnerKey}|`)) this.reminded.delete(id);
    return gone;
  }

  /* ------------------------------------------------------------------- staff -- */

  /** Who passed what, in one country: staff by name, everybody else counted; and the questions most often answered wrong. */
  board(country: string, ask: BoardAsk = {}, now: number = Date.now()): TrainingBoard {
    const here = (code: string | undefined): boolean => country === '*' || code === country;
    const staffModules = this.modules.filter((m) => m.def.audience === 'staff' && this.released(m.def));
    const q = (ask.q ?? '').trim().toLowerCase();
    const people = (this.accounts?.list(now) ?? [])
      .filter((a) => country === '*' || a.countries.includes('*') || a.countries.includes(country))
      .filter((a) => !q || a.name.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
    const offset = Math.max(0, Math.floor(ask.offset ?? 0));
    const limit = Math.min(100, Math.max(1, Math.floor(ask.limit ?? 50)));
    const staff: TrainingStaffRow[] = people.slice(offset, offset + limit).map((a) => this.staffRow(a, staffModules, now, ask.me));

    const outside: TrainingOutsideRow[] = this.modules
      .filter((m) => m.def.audience !== 'staff' && this.released(m.def))
      .map((m) => {
        const records = this.recordsFor.of(m.def.id).filter((r) => here(r.country));
        const passed = records.filter((r) => this.stateOf(m.def, r, now) === 'passed');
        return {
          moduleId: m.def.id,
          title: m.words.en.title,
          audience: m.def.audience,
          people: passed.length,
          places: new Set(passed.map((r) => r.place ?? r.learner)).size,
          tests: records.reduce((sum, r) => sum + r.tests, 0),
        };
      });

    const hard: TrainingHardQuestion[] = this.modules
      .flatMap((m) =>
        this.countsFor
          .of(m.def.id)
          .filter((c) => c.version === m.def.version && c.asked >= TRAINING_ASKED_AT_LEAST && c.wrong > 0 && m.words.en.questions[c.questionId])
          .map((c) => ({ moduleId: m.def.id, title: m.words.en.title, questionId: c.questionId, ask: m.words.en.questions[c.questionId].ask, asked: c.asked, wrong: c.wrong })),
      )
      .sort((a, b) => b.wrong / b.asked - a.wrong / a.asked || b.asked - a.asked)
      .slice(0, 10);

    return {
      country,
      staffModules: staffModules.map((m) => ({ id: m.def.id, title: m.words.en.title, audience: m.def.audience, ...(m.def.staffRole ? { staffRole: m.def.staffRole } : {}) })),
      staff,
      staffTotal: people.length,
      outside,
      hard,
    };
  }

  /** Every module, with where its check stands. */
  checkList(): TrainingCheckList {
    return { items: this.modules.map((m) => this.checkRow(m)) };
  }

  /** A module as its checker reads it: every word, with the answers, in one of its languages. */
  checkOne(moduleId: string, lang: TrainingLang | undefined): TrainingCheckView {
    const mod = this.modules.find((m) => m.def.id === moduleId);
    if (!mod) throw refused('NOT_FOUND', said('refuse.training.noSuchModule'));
    const { lang: spoken, words } = wordsOf(mod, lang);
    const scenes: TrainingCheckItem[] = mod.def.scenes.map((s) => ({
      id: s.id,
      ask: words.scenes[s.id].situation,
      options: s.options.map((o) => ({ id: o, say: words.scenes[s.id].options[o].say, then: words.scenes[s.id].options[o].then, right: o === s.best })),
      why: words.scenes[s.id].rule,
    }));
    const questions: TrainingCheckItem[] = mod.def.pool.map((p) => ({
      id: p.id,
      ask: words.questions[p.id].ask,
      options: p.options.map((o) => ({ id: o, say: words.questions[p.id].options[o], right: o === p.right })),
      why: words.questions[p.id].why,
    }));
    return { module: { ...this.checkRow(mod), title: words.title }, lang: spoken, summary: words.summary, pages: pagesOf(mod, words), scenes, questions };
  }

  /** Released: read and found right by an administrator. The version written now opens for whom it is for. */
  release(moduleId: string, by: string, now: number = Date.now()): TrainingCheckRow {
    const mod = this.modules.find((m) => m.def.id === moduleId);
    if (!mod) throw refused('NOT_FOUND', said('refuse.training.noSuchModule'));
    const before = this.releases.get(moduleId);
    if (before && !before.withdrawn && before.version === mod.def.version) throw refused('CONFLICT', said('refuse.training.releasedAlready'));
    const at = iso(now);
    const v = String(mod.def.version);
    this.releases.set(moduleId, {
      moduleId,
      version: mod.def.version,
      by,
      at,
      firstAt: { ...(before?.firstAt ?? {}), [v]: before?.firstAt?.[v] ?? at },
      history: [...(before?.history ?? []), { what: 'released', version: mod.def.version, by, at }],
    });
    return this.checkRow(mod);
  }

  /** Taken away, with why: nobody is offered it until it is released again. What people passed stays on record. */
  withdraw(moduleId: string, by: string, why: string, now: number = Date.now()): TrainingCheckRow {
    const mod = this.modules.find((m) => m.def.id === moduleId);
    if (!mod) throw refused('NOT_FOUND', said('refuse.training.noSuchModule'));
    const reason = (why ?? '').trim();
    if (!reason) throw refused('BAD_REQUEST', said('refuse.training.whyTakenAway'));
    const before = this.releases.get(moduleId);
    if (!before || before.withdrawn) throw refused('CONFLICT', said('refuse.training.notReleased'));
    const at = iso(now);
    this.releases.set(moduleId, { ...before, withdrawn: { by, at, why: reason }, history: [...before.history, { what: 'withdrawn', version: before.version, by, at, why: reason }] });
    return this.checkRow(mod);
  }

  /** Staff: the required modules somebody has not passed, with the day each is due. What a gate, a reminder and the board read. */
  owedBy(learner: Learner, now: number = Date.now()): Array<{ moduleId: string; dueBy: string; overdue: boolean }> {
    if (learner.audience !== 'staff') return [];
    return this.modules
      .filter((m) => m.def.audience === 'staff' && this.released(m.def))
      .map((m) => this.cellFor(m.def, learner, now))
      .filter((c) => c.required && c.state !== 'passed' && c.dueBy)
      .map((c) => ({ moduleId: c.moduleId, dueBy: c.dueBy!, overdue: Boolean(c.overdue) }));
  }

  /* ---------------------------------------------------------------- the gate -- */

  /**
   * THE GATE (staff-gate.ts): the lesson a named member of staff owes before a door of this role opens, or null. Only the
   * gated roles (vetting, money), only a lesson released at the version written now (a changed one waiting to be checked
   * closes nothing), and never what more time keeps open.
   */
  gateFor(auth: IntrospectionResult, area: StaffArea, now: number = Date.now()): GateHeld | null {
    const key = auth.revocationKey;
    if (!key || !key.startsWith('operator:')) return null;
    const mod = this.modules.find((m) => m.def.audience === 'staff' && m.def.staffRole === area);
    if (!mod) return null;
    const account = this.accounts?.list(now).find((a) => operatorKey(a.operatorId) === key);
    const learner: Learner = { key, audience: 'staff', roles: auth.staffRoles ?? [], ...(account ? { since: account.createdAt } : {}) };
    return this.gates(mod.def, learner, now) ? { moduleId: mod.def.id, title: mod.words.en.title, minutes: mod.def.minutes } : null;
  }

  /**
   * MORE TIME, BY AN ADMINISTRATOR, WITH WHY: one member of staff, one lesson asked of them, so many days from today (one to
   * thirty). Never to oneself. The person is told on their bell.
   */
  giveTime(operatorId: string, moduleId: string, days: number, why: string, by: { name: string; key?: string }, now: number = Date.now()): TrainingStaffRow {
    const account = this.accounts?.list(now).find((a) => a.operatorId === operatorId);
    if (!account) throw refused('NOT_FOUND', said('refuse.training.noSuchStaff'));
    const key = operatorKey(account.operatorId);
    if (by.key === key) throw refused('FORBIDDEN', said('refuse.training.notYourOwn'));
    const mod = this.modules.find((m) => m.def.id === moduleId && m.def.audience === 'staff' && this.released(m.def));
    if (!mod) throw refused('NOT_FOUND', said('refuse.training.noSuchModule'));
    const learner = staffLearner(account);
    if (!this.requiredOf(mod.def, learner)) throw refused('CONFLICT', said('refuse.training.notAsked'));
    const n = Math.floor(Number(days));
    if (!Number.isFinite(n) || n < 1 || n > 30) throw refused('BAD_REQUEST', said('refuse.training.howLong'));
    const reason = String(why ?? '').trim();
    if (!reason) throw refused('BAD_REQUEST', said('refuse.training.whyMoreTime'));
    const id = recordId(key, mod.def.id);
    this.moreTime.set(id, { id, learner: key, moduleId: mod.def.id, until: iso(now + n * DAY_MS), why: reason, by: by.name, ...(by.key ? { byKey: by.key } : {}), at: iso(now) });
    void this.notifications
      ?.notify(key, { kind: 'training_due', ...noticeOf(said('training.moreTime.title', { lesson: mod.words.en.title }), said('training.moreTime.body', { days: n, why: reason })), link: TRAINING_LINK, tag: `training:${mod.def.id}` }, { replaces: true })
      .catch(() => undefined);
    return this.staffRow(account, this.modules.filter((m) => m.def.audience === 'staff' && this.released(m.def)), now);
  }

  /**
   * REMINDERS ON THE BELL, for each member of staff and each lesson asked of them and not passed: once when it is asked
   * (or, for a role whose screens wait for it, that they wait), once a few days before its day, once when the day passed.
   * Each goes once for its day: more time, or a lesson asked again, makes a new day and so new reminders. Answers how many.
   */
  async remind(now: number = Date.now()): Promise<number> {
    if (!this.notifications || !this.accounts) return 0;
    const open = this.modules.filter((m) => m.def.audience === 'staff' && this.current(m.def));
    let told = 0;
    for (const account of this.accounts.list(now)) {
      const learner = staffLearner(account);
      for (const m of open) {
        const cell = this.cellFor(m.def, learner, now);
        if (!cell.required || cell.state === 'passed' || !cell.dueBy) continue;
        const stage = cell.gates ? 'gates' : cell.overdue ? 'overdue' : Date.parse(cell.dueBy) - now <= TRAINING_REMIND_BEFORE_DAYS * DAY_MS ? 'soon' : 'asked';
        const id = `${learner.key}|${m.def.id}|${cell.dueBy}|${stage}`;
        if (this.reminded.has(id)) continue;
        this.reminded.set(id, { id, at: iso(now) });
        const lesson = m.words.en.title;
        const days = Math.max(1, Math.ceil((Date.parse(cell.dueBy) - now) / DAY_MS));
        const [title, body] =
          stage === 'gates'
            ? [said('training.gates.title', { lesson }), said('training.gates.body', { minutes: m.def.minutes })]
            : stage === 'overdue'
              ? [said('training.overdue.title', { lesson }), said('training.overdue.body')]
              : [said(stage === 'soon' ? 'training.soon.title' : 'training.asked.title', { lesson }), said('training.asked.body', { days, minutes: m.def.minutes })];
        await this.notifications
          .notify(learner.key, { kind: 'training_due', ...noticeOf(title, body), link: TRAINING_LINK, tag: `training:${m.def.id}` }, { replaces: true })
          .catch(() => undefined);
        told += 1;
      }
    }
    return told;
  }

  /**
   * WHO LEFT: a member of staff whose sign-in was taken away a year ago has what they took and passed deleted (kept that long
   * as the record that they were trained while they worked). Reminders older than that are let go too. Answers how many.
   */
  forgetDeparted(now: number = Date.now()): number {
    let gone = 0;
    for (const d of this.accounts?.departed() ?? []) {
      if (now - Date.parse(d.revokedAt) >= TRAINING_KEPT_AFTER_LEAVING_DAYS * DAY_MS) gone += this.forget(d.key);
    }
    for (const [id, r] of [...this.reminded.entries()]) if (now - Date.parse(r.at) > TRAINING_KEPT_AFTER_LEAVING_DAYS * DAY_MS) this.reminded.delete(id);
    return gone;
  }

  /* ------------------------------------------------------------------ inside -- */

  /** Whether this lesson keeps the screens of its role closed to this person now (staff-gate.ts). */
  private gates(def: TrainingModuleDef, learner: Learner, now: number): boolean {
    if (def.audience !== 'staff' || !def.staffRole || !GATED_AREAS.includes(def.staffRole as StaffArea)) return false;
    if (!this.requiredOf(def, learner) || !this.current(def)) return false;
    const record = this.records.get(recordId(learner.key, def.id));
    const state = this.stateOf(def, record, now);
    if (state === 'passed' || this.moreTimeOf(learner.key, def.id, now)) return false;
    // A pass that stopped counting (a changed lesson, a year gone): the days every required lesson is given, to pass it again.
    if (state === 'again') {
      const due = this.dueBy(def, learner, record);
      return !due || now > Date.parse(due);
    }
    return true;
  }

  /** More time still running for this person and lesson. */
  private moreTimeOf(learnerKey: string, moduleId: string, now: number): TrainingMoreTimeView | undefined {
    const more = this.moreTime.get(recordId(learnerKey, moduleId));
    return more && now < Date.parse(more.until) ? { until: more.until, why: more.why, by: more.by, at: more.at } : undefined;
  }

  /** One member of staff on the board: their name, roles, and where they stand in each staff lesson. */
  private staffRow(a: { operatorId: string; name: string; roles: readonly string[]; countries: readonly string[]; createdAt: string }, staffModules: readonly TrainingModule[], now: number, me?: string): TrainingStaffRow {
    const learner = staffLearner(a);
    return { operatorId: a.operatorId, name: a.name, roles: [...a.roles], modules: staffModules.map((m) => this.cellFor(m.def, learner, now)), ...(me && learner.key === me ? { own: true } : {}) };
  }

  /** Released, and not taken away: at whichever version. */
  private released(def: TrainingModuleDef): boolean {
    const r = this.releases.get(def.id);
    return Boolean(r && !r.withdrawn);
  }

  /** Whether the version written now is the one released. */
  private current(def: TrainingModuleDef): boolean {
    const r = this.releases.get(def.id);
    return Boolean(r && !r.withdrawn && r.version === def.version);
  }

  /** A module is shown to the people of its app once released; before that to whoever checks it (`checksLessons`). */
  private shownTo(def: TrainingModuleDef, learner: Learner): boolean {
    if (def.audience !== learner.audience) return false;
    return this.released(def) || Boolean(learner.checker);
  }

  /** A test of it can be started: the version written is released — or its checker is trying it. */
  private opens(def: TrainingModuleDef, learner: Learner): boolean {
    return this.current(def) || Boolean(learner.checker);
  }

  private shown(moduleId: string, learner: Learner): TrainingModule {
    const mod = this.modules.find((m) => m.def.id === moduleId);
    // A module of another app, or one not released, answers as one that does not exist.
    if (!mod || !this.shownTo(mod.def, learner)) throw refused('NOT_FOUND', said('refuse.training.noSuchModule'));
    return mod;
  }

  /** Where a record stands today: its pass counts, or it is asked again, or there is none. */
  private stateOf(def: TrainingModuleDef, record: TrainingRecord | undefined, now: number): TrainingState {
    const pass = record?.pass;
    if (!pass) return 'new';
    if (pass.version < def.asksAgainFrom) return 'again';
    if (def.validDays && now >= Date.parse(pass.at) + def.validDays * DAY_MS) return 'again';
    return 'passed';
  }

  /** Whether a staff module is asked of this member of staff: of everybody, or of whoever holds its role. */
  private requiredOf(def: TrainingModuleDef, learner: Learner): boolean {
    if (def.audience !== 'staff' || !def.staffRole) return false;
    return def.staffRole === 'everyone' || Boolean(learner.roles?.includes(def.staffRole));
  }

  /**
   * The day a required module is due: fourteen days after it opened for this person — the day the version that asks was
   * first released, the day they joined, or the day their last pass stopped counting, whichever is latest.
   */
  private dueBy(def: TrainingModuleDef, learner: Learner, record: TrainingRecord | undefined): string | undefined {
    const release = this.releases.get(def.id);
    if (!release || release.withdrawn) return undefined;
    const opened = Object.entries(release.firstAt)
      .filter(([v]) => Number(v) >= def.asksAgainFrom)
      .map(([, at]) => Date.parse(at))
      .sort((a, b) => a - b)[0];
    if (opened === undefined) return undefined;
    const from = [opened];
    if (learner.since) from.push(Date.parse(learner.since));
    if (record?.pass && def.validDays && record.pass.version >= def.asksAgainFrom) from.push(Date.parse(record.pass.at) + def.validDays * DAY_MS);
    return iso(Math.max(...from.filter((n) => Number.isFinite(n))) + TRAINING_DUE_DAYS * DAY_MS);
  }

  private cellFor(def: TrainingModuleDef, learner: Learner, now: number): TrainingCell {
    const record = this.records.get(recordId(learner.key, def.id));
    const state = this.stateOf(def, record, now);
    const required = this.requiredOf(def, learner);
    const more = this.moreTimeOf(learner.key, def.id, now);
    let dueBy = required && state !== 'passed' ? this.dueBy(def, learner, record) : undefined;
    // More time given moves the day on, never back.
    if (dueBy && more && Date.parse(more.until) > Date.parse(dueBy)) dueBy = more.until;
    return {
      moduleId: def.id,
      state,
      required,
      ...(record?.pass ? { pass: { ...record.pass } } : {}),
      ...(dueBy ? { dueBy, overdue: now > Date.parse(dueBy) } : {}),
      tests: record?.tests ?? 0,
      ...(this.gates(def, learner, now) ? { gates: true } : {}),
      ...(more && state !== 'passed' ? { moreTime: more } : {}),
    };
  }

  private rowFor(mod: TrainingModule, learner: Learner, lang: TrainingLang | undefined, now: number): TrainingModuleRow {
    const { def } = mod;
    const { lang: spoken, words } = wordsOf(mod, lang);
    const cell = this.cellFor(def, learner, now);
    const current = this.current(def);
    return {
      id: def.id,
      audience: def.audience,
      title: words.title,
      summary: words.summary,
      minutes: def.minutes,
      version: def.version,
      lang: spoken,
      ...(def.practice ? { practice: { ...def.practice } } : {}),
      pages: def.pages.length,
      scenes: def.scenes.length,
      questions: def.draw,
      passPercent: def.passPercent,
      ...(def.secondsEach ? { seconds: def.secondsEach * def.draw } : {}),
      state: cell.state,
      ...(cell.pass ? { pass: cell.pass } : {}),
      open: this.opens(def, learner),
      ...(current ? {} : { checking: true }),
      // Nothing is due of a module nobody can take yet.
      ...(cell.required && current ? { required: true, ...(cell.dueBy ? { dueBy: cell.dueBy, overdue: cell.overdue } : {}) } : {}),
      ...(cell.gates ? { gates: true } : {}),
      ...(cell.moreTime && current ? { moreTime: cell.moreTime } : {}),
    };
  }

  private checkRow(mod: TrainingModule): TrainingCheckRow {
    const { def } = mod;
    const release = this.releases.get(def.id);
    const state: TrainingCheckState = !release ? 'to_check' : release.withdrawn ? 'withdrawn' : release.version === def.version ? 'released' : 'changed';
    return {
      id: def.id,
      title: mod.words.en.title,
      audience: def.audience,
      ...(def.staffRole ? { staffRole: def.staffRole } : {}),
      minutes: def.minutes,
      version: def.version,
      ...(release ? { released: release.version } : {}),
      state,
      langs: [...def.langs],
      ...(def.practice ? { practice: { ...def.practice } } : {}),
      pages: def.pages.length,
      scenes: def.scenes.length,
      questions: def.pool.length,
      draw: def.draw,
      passPercent: def.passPercent,
      ...(def.secondsEach ? { secondsEach: def.secondsEach } : {}),
      history: [...(release?.history ?? [])].reverse().map((h) => ({ ...h })),
    };
  }

  /** The questions of one test: what was answered wrong last time first, then others, in an order of their own. */
  private draw(def: TrainingModuleDef, record: TrainingRecord | undefined): string[] {
    const ids = def.pool.map((q) => q.id);
    const again = this.shuffle((record?.lastWrong ?? []).filter((id) => ids.includes(id)));
    const rest = this.shuffle(ids.filter((id) => !again.includes(id)));
    return this.shuffle([...again, ...rest].slice(0, Math.min(def.draw, ids.length)));
  }

  private shuffle<T>(list: T[]): T[] {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  private count(def: TrainingModuleDef, questionId: string, wrong: boolean): void {
    const id = `${def.id}|${def.version}|${questionId}`;
    const before = this.counts.get(id);
    this.counts.set(id, { id, moduleId: def.id, version: def.version, questionId, asked: (before?.asked ?? 0) + 1, wrong: (before?.wrong ?? 0) + (wrong ? 1 : 0) });
  }
}

/**
 * WHO CHECKS A LESSON, and so reads it and may try its test before it is released: an administrator who works in every
 * country. A lesson is the same in every country, so that the doors of its check are for nobody else
 * (staff-country-sources.ts); a country’s own administrator is offered a lesson when everybody is, and not before.
 */
export function checksLessons(roles: readonly string[] | undefined, countries: readonly string[] | undefined): boolean {
  return staffMay(roles, 'admin') && holdsEvery(countries);
}

/** A member of staff as a learner: their own account, roles, countries and the day they joined. */
function staffLearner(a: { operatorId: string; name: string; roles: readonly string[]; countries: readonly string[]; createdAt: string }): Learner {
  return { key: operatorKey(a.operatorId), audience: 'staff', name: a.name, roles: a.roles, countries: a.countries, since: a.createdAt };
}

function recordId(learner: string, moduleId: string): string {
  return `${learner}|${moduleId}`;
}

/** A module's words in the language asked for, where it is written in it; else its English. Never half and half. */
/** A lesson's pages in the words given. */
function pagesOf(mod: TrainingModule, words: TrainingWords): TrainingPageView[] {
  return mod.def.pages.map((p) => {
    const w = words.pages[p.id];
    return { id: p.id, icon: p.icon, title: w.title, body: w.body, ...(w.steps?.length ? { steps: [...w.steps] } : {}), remember: w.remember, ...(p.help ? { help: p.help } : {}), ...(p.picture ? { picture: p.picture } : {}) };
  });
}

export function wordsOf(mod: TrainingModule, lang: TrainingLang | undefined): { lang: TrainingLang; words: TrainingWords } {
  const asked = lang && TRAINING_LANGS.includes(lang) && mod.def.langs.includes(lang) ? mod.words[lang] : undefined;
  return asked ? { lang: lang as TrainingLang, words: asked } : { lang: 'en', words: mod.words.en };
}
