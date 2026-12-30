import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { join } from 'path';
import { mayGrant, reaches } from '../../foundation/auth/staff-countries';
import { isCatalogued } from '../../foundation/countries/catalogue';
import { appUrl } from '../../foundation/mail/mail.kit';
import { MailService } from '../../foundation/mail/mail.service';
import { type BlobStore, FsBlobStore } from '../../foundation/media/blob-store';
import { decodeDocument } from '../../foundation/media/decode-document';
import { UPLOAD_LIMITS } from '../../foundation/media/upload-limits';
import { PresenceService } from '../../foundation/presence/presence.service';
import { DATA_DIR, PersistentMap, ifNotKept } from '../../foundation/store/persistent-map';
import { EmailCodeService, isPlausibleEmail, normalizeEmail } from './email-code.service';
import { countriesOfNations, coveredBy, legalBook, type LegalBook } from './legal-book';
import {
  EVERY_NATION,
  LEGAL_ADDRESS_KEPT_DAYS,
  LEGAL_SESSIONS_MOST,
  LEGAL_SESSION_DAYS,
  UNION,
  type AdviceEntryView,
  type AdviceLinkView,
  type AdviceQuestionView,
  type AdviceSession,
  type AdviceView,
  type LegalAct,
  type LegalAdviser,
  type LegalAdviserView,
  type LegalAnswerDto,
  type LegalBoardView,
  type LegalBookQuestion,
  type LegalChange,
  type LegalEntry,
  type LegalEntryView,
  type LegalFile,
  type LegalLinkState,
  type LegalMark,
  type LegalQuestionDto,
  type LegalQuestionRecord,
  type LegalQuestionRow,
  type LegalQuestionView,
  type LegalShareChangeDto,
  type LegalShareDto,
  type LegalState,
} from './legal.types';
import { formatLinkCode, newLinkCode, normaliseLinkCode } from './link-code';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { screenLanguage, type ScreenLanguage } from './reader-language.service';

const DAY = 86_400_000;
const iso = (ms: number): string => new Date(ms).toISOString();
const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');
/** Words as typed: lines are kept (an advice has paragraphs), never more than one empty one between them. */
const words = (raw: string | undefined): string =>
  (raw ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
const line = (raw: string | undefined): string => (raw ?? '').replace(/\s+/g, ' ').trim();

/** What a question says now: the book's text with what staff changed, or a question of their own. */
interface Question extends Omit<LegalBookQuestion, 'status' | 'answer'> {
  mark: LegalMark;
  own: boolean;
  record?: LegalQuestionRecord;
  bookAnswer?: string;
  /** The book's answer is to some of its points only. */
  bookPart?: true;
}

/** One answer that stands. */
interface Answer {
  words: string;
  nations: string[];
  at?: string;
  part?: true;
}
/** The countries of the answers to the whole question: an answer to some points leaves it open. */
const wholly = (answers: readonly Answer[]): string[][] => answers.filter((a) => !a.part).map((a) => a.nations);

/** Who on staff is acting: a name for the record, and the countries they may write for. */
export interface LegalStaff {
  name: string;
  /** Absent: every country. */
  held?: readonly string[];
  /** Holds administration: gives out links, and reads them. */
  admin: boolean;
}

/**
 * 2026-12-30 — THE LEGAL QUESTIONS, AND WHO MAY SEE WHICH (legal.types.ts says how it goes).
 *
 * WHAT AN ADVISER IS SHOWN is made here and nowhere else (`adviceQuestion`): the questions of their own link, what we do meanwhile, what we
 * go by today, and their own thread. Not where a question came from (our own files), not our notes, not that another adviser was asked.
 *
 * WHAT THEY WRITE CHANGES NOTHING BY ITSELF. A proposal waits until staff take it over, with their own changes, or decline it with a
 * reason. An answer changes no rule either: each country's switches are turned where they stand, by that country's administrators.
 */
@Injectable()
export class LegalService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(LegalService.name);
  private readonly records = new PersistentMap<string, LegalQuestionRecord>('legal-questions');
  private readonly entries = new PersistentMap<string, LegalEntry>('legal-entries');
  private readonly entriesOf = this.entries.indexBy('question', (e) => e.questionId);
  private readonly advisers = new PersistentMap<string, LegalAdviser>('legal-advisers');
  /** Apart from people's photos and papers: a memorandum is nobody's identity paper, and no media grid lists it. */
  private readonly blobs: BlobStore = new FsBlobStore(join(DATA_DIR, 'legal-files'));
  private readonly book: LegalBook = legalBook();
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly codes: EmailCodeService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly presence?: PresenceService,
  ) {}

  onApplicationBootstrap(): void {
    if (process.env.JEST_WORKER_ID) return;
    this.timer = setInterval(() => {
      try {
        this.settle();
      } catch (err) {
        this.logger.warn(`the legal links were not looked at: ${(err as Error).message}`);
      }
    }, 6 * 3_600_000);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* ------------------------------------------------------------------------------------------------ the questions -- */

  board(staff: LegalStaff, now: number = Date.now()): LegalBoardView {
    return {
      areas: this.book.areas,
      questions: this.all().map((q) => this.rowOf(q, now)),
      advisers: [...this.advisers.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((a) => this.adviserView(a, staff, now)),
      mails: Boolean(this.mail?.connection().sends),
    };
  }

  question(id: string, now: number = Date.now()): LegalQuestionView {
    return this.questionView(this.require(id), now);
  }

  /** The countries a question touches, for staff kept to theirs; null when there is none. */
  countriesOf(id: string): string[] | null {
    const q = this.find(id);
    return q ? countriesOfNations(q.nations) : null;
  }

  countriesOfAdviser(adviserId: string): string[] | null {
    const a = this.advisers.get(adviserId);
    return a ? this.adviserCountries(a) : null;
  }

  countriesOfEntry(entryId: string): string[] | null {
    const e = this.entries.get(entryId);
    return e ? this.countriesOf(e.questionId) : null;
  }

  add(dto: LegalQuestionDto, staff: LegalStaff, now: number = Date.now()): LegalQuestionView {
    const text = this.textOf(dto, staff);
    if (!text.q) throw refused('VALIDATION_FAILED', said('refuse.legal.noQuestion'), { field: 'q' });
    if (!text.area) throw refused('VALIDATION_FAILED', said('refuse.legal.noArea'), { field: 'area' });
    if (!text.nations?.length) throw refused('VALIDATION_FAILED', said('refuse.legal.noNations'), { field: 'nations' });
    const last = [...this.records.values()].filter((r) => r.own).reduce((most, r) => Math.max(most, Number(r.id.slice(1))), 0);
    const id = `S${String(last + 1).padStart(2, '0')}`;
    this.records.set(id, { id, own: { at: iso(now), by: staff.name }, text: { when: 'before-country', ...text }, ...(dto.mark ? { mark: dto.mark } : {}) });
    return this.question(id, now);
  }

  change(id: string, dto: LegalQuestionDto, staff: LegalStaff, now: number = Date.now()): LegalQuestionView {
    const q = this.require(id);
    const text = this.textOf(dto, staff);
    if (dto.q !== undefined && !text.q) throw refused('VALIDATION_FAILED', said('refuse.legal.noQuestion'), { field: 'q' });
    if (dto.nations && !text.nations?.length) throw refused('VALIDATION_FAILED', said('refuse.legal.noNations'), { field: 'nations' });
    const before = q.record ?? { id };
    this.records.set(id, { ...before, text: { ...before.text, ...text }, ...(dto.mark ? { mark: dto.mark } : {}), changed: { at: iso(now), by: staff.name } });
    return this.question(id, now);
  }

  /** A note our staff read, or a word to one adviser: the remarks they wrote before it are then dealt with. */
  say(id: string, raw: string, adviserId: string | undefined, staff: LegalStaff, now: number = Date.now()): LegalQuestionView {
    this.require(id);
    const text = words(raw);
    if (!text) throw refused('VALIDATION_FAILED', said('refuse.legal.noWords'), { field: 'words' });
    const adviser = adviserId ? this.requireAdviser(adviserId) : undefined;
    if (adviser && !adviser.questionIds.includes(id)) throw refused('INVALID_STATE', said('refuse.legal.notShared', { name: adviser.name }));
    if (adviser && this.stateOfLink(adviser, now) !== 'open') throw refused('INVALID_STATE', said('refuse.legal.linkOver', { name: adviser.name }));
    if (adviser) this.readBy(id, adviser.adviserId, staff.name, now);
    this.write({ questionId: id, kind: adviser ? 'message' : 'note', side: 'staff', by: staff.name, words: text, ...(adviser ? { adviserId: adviser.adviserId } : {}) }, now);
    if (adviser) this.tell(adviser, 'wrote', id, now);
    return this.question(id, now);
  }

  /** What this adviser remarked is read, and asks nothing more of us. A proposal is decided on instead. */
  markRead(id: string, adviserId: string, staff: LegalStaff, now: number = Date.now()): LegalQuestionView {
    this.require(id);
    this.readBy(id, adviserId, staff.name, now);
    return this.question(id, now);
  }

  answer(id: string, dto: LegalAnswerDto, staff: LegalStaff, now: number = Date.now()): LegalQuestionView {
    const q = this.require(id);
    const text = words(dto.words);
    if (!text) throw refused('VALIDATION_FAILED', said('refuse.legal.noWords'), { field: 'words' });
    const nations = this.nationsFor(q, dto.nations);
    this.mayWriteFor(nations, staff);
    const proposal = dto.proposalId ? this.requireProposal(id, dto.proposalId) : undefined;
    const adviser = proposal?.adviserId ? this.advisers.get(proposal.adviserId) : undefined;
    const from = line(dto.from) || (adviser ? nameOf(adviser) : '');
    if (!from) throw refused('VALIDATION_FAILED', said('refuse.legal.noFrom'), { field: 'from' });
    const made = this.write(
      { questionId: id, kind: 'answer', side: 'staff', by: staff.name, words: text, nations, from, ...(dto.part ? { part: true } : {}), ...(proposal?.adviserId ? { adviserId: proposal.adviserId } : {}), ...(proposal?.file ? { file: proposal.file } : {}) },
      now,
    );
    if (proposal) {
      this.entries.set(proposal.entryId, { ...proposal, done: { at: iso(now), by: staff.name, as: 'taken', answerId: made.entryId } });
      if (adviser) {
        this.readBy(id, adviser.adviserId, staff.name, now);
        this.tell(adviser, 'decided', id, now);
      }
    }
    return this.question(id, now);
  }

  decline(id: string, proposalId: string, why: string, staff: LegalStaff, now: number = Date.now()): LegalQuestionView {
    const proposal = this.requireProposal(id, proposalId);
    const reason = words(why);
    if (!reason) throw refused('VALIDATION_FAILED', said('refuse.legal.noWhy'), { field: 'why' });
    this.entries.set(proposalId, { ...proposal, done: { at: iso(now), by: staff.name, as: 'declined', why: reason } });
    const adviser = this.advisers.get(proposal.adviserId!);
    if (adviser) this.tell(adviser, 'decided', id, now);
    return this.question(id, now);
  }

  /** An answer that is no longer right: kept, with why, and the question is open again where nothing else answers it. */
  takeBack(id: string, answerId: string, why: string, staff: LegalStaff, now: number = Date.now()): LegalQuestionView {
    const q = this.require(id);
    const reason = words(why);
    if (!reason) throw refused('VALIDATION_FAILED', said('refuse.legal.noWhy'), { field: 'why' });
    if (answerId === bookAnswerId(id) && q.bookAnswer && !q.record?.bookAnswerBack) {
      this.mayWriteFor(q.nations, staff);
      this.records.set(id, { ...(q.record ?? { id }), bookAnswerBack: { at: iso(now), by: staff.name, why: reason } });
      return this.question(id, now);
    }
    const answer = this.entries.get(answerId);
    if (!answer || answer.questionId !== id || answer.kind !== 'answer' || answer.back) throw refused('NOT_FOUND', said('refuse.legal.noSuchAnswer'));
    this.mayWriteFor(answer.nations ?? [], staff);
    this.entries.set(answerId, { ...answer, back: { at: iso(now), by: staff.name, why: reason } });
    return this.question(id, now);
  }

  /** A document an adviser sent, for staff. */
  fileFor(entryId: string): { file: LegalFile; bytes: Buffer } {
    return this.bytesOf(this.entries.get(entryId));
  }

  /* ------------------------------------------------------------------------------------------------ the links -- */

  share(dto: LegalShareDto, staff: LegalStaff, now: number = Date.now()): LegalAdviserView {
    const name = line(dto.name);
    const email = normalizeEmail(dto.email);
    if (name.length < 2) throw refused('VALIDATION_FAILED', said('refuse.legal.noName'), { field: 'name' });
    if (!isPlausibleEmail(email)) throw refused('VALIDATION_FAILED', said('refuse.emailCode.emailInvalid'), { field: 'email' });
    const questionIds = this.shareable(dto.questionIds, staff);
    const adviserId = `adv_${randomBytes(6).toString('hex')}`;
    this.advisers.set(adviserId, {
      adviserId,
      code: newLinkCode(),
      name,
      ...(line(dto.firm) ? { firm: line(dto.firm) } : {}),
      email,
      level: dto.level,
      questionIds,
      nations: this.known(dto.nations ?? []),
      createdAt: iso(now),
      createdBy: staff.name,
      until: iso(now + dto.days * DAY),
      read: {},
      sessions: [],
      changes: [{ at: iso(now), by: staff.name, act: 'made', now: questionIds.join(', ') }],
    });
    if (dto.mail) return this.mailLink(adviserId, staff, now);
    return this.adviserView(this.requireAdviser(adviserId), staff, now);
  }

  changeShare(adviserId: string, dto: LegalShareChangeDto, staff: LegalStaff, now: number = Date.now()): LegalAdviserView {
    const before = this.requireAdviser(adviserId);
    if (before.withdrawn) throw refused('INVALID_STATE', said('refuse.legal.withdrawn'));
    if (!before.email) throw refused('INVALID_STATE', said('refuse.legal.addressGone', { name: before.name }));
    const changes: LegalChange[] = [...before.changes];
    const note = (act: LegalAct, what: string) => changes.push({ at: iso(now), by: staff.name, act, now: what });
    let next = before;
    let added: string[] = [];
    if (dto.level && dto.level !== before.level) {
      next = { ...next, level: dto.level };
      note('level', dto.level);
    }
    if (dto.questionIds) {
      const ids = this.shareable(dto.questionIds, staff, before.questionIds);
      added = ids.filter((id) => !before.questionIds.includes(id));
      const gone = before.questionIds.filter((id) => !ids.includes(id));
      if (added.length || gone.length) {
        next = { ...next, questionIds: ids };
        note('questions', [...added.map((id) => `+${id}`), ...gone.map((id) => `−${id}`)].join(' '));
      }
    }
    if (dto.days) {
      next = { ...next, until: iso(now + dto.days * DAY) };
      note('until', next.until);
    }
    if (next !== before) this.advisers.set(adviserId, { ...next, changes });
    if (added.length) this.tell(this.requireAdviser(adviserId), 'added', added.join(', '), now);
    return this.adviserView(this.requireAdviser(adviserId), staff, now);
  }

  /** It opens nothing from now on, not in a browser where it is open either. */
  withdraw(adviserId: string, staff: LegalStaff, now: number = Date.now()): LegalAdviserView {
    const a = this.requireAdviser(adviserId);
    if (!a.withdrawn) this.advisers.set(adviserId, { ...a, withdrawn: { at: iso(now), by: staff.name }, sessions: [], changes: [...a.changes, { at: iso(now), by: staff.name, act: 'withdrawn' }] });
    return this.adviserView(this.requireAdviser(adviserId), staff, now);
  }

  /** The link by email, where somebody would rather have us send it. */
  mailLink(adviserId: string, staff: LegalStaff, now: number = Date.now()): LegalAdviserView {
    const a = this.requireAdviser(adviserId);
    if (this.stateOfLink(a, now) !== 'open') throw refused('INVALID_STATE', said('refuse.legal.linkOver', { name: a.name }));
    if (!a.email || !this.mail) throw refused('INVALID_STATE', said('refuse.legal.noMail'));
    this.send(a, 'invited', '', now);
    this.advisers.set(adviserId, { ...a, changes: [...a.changes, { at: iso(now), by: staff.name, act: 'mailed' }] });
    return this.adviserView(this.requireAdviser(adviserId), staff, now);
  }

  /** What advisers wrote and nobody dealt with, for the bell of the staff it is for (staff-notice.sources.ts). */
  staffWaiting(): Array<{ entryId: string; questionId: string; countries: string[] }> {
    return [...this.entries.values()]
      .filter(waits)
      .map((e) => ({ entryId: e.entryId, questionId: e.questionId, countries: this.countriesOf(e.questionId) ?? [] }))
      .filter((w) => w.countries.length);
  }

  /** An address is kept no longer than it is of use; a browser's sign-in goes with its day. */
  settle(now: number = Date.now()): void {
    for (const a of [...this.advisers.values()]) {
      const ended = Math.min(Date.parse(a.withdrawn?.at ?? a.until), Date.parse(a.until));
      const sessions = a.sessions.filter((s) => Date.parse(s.until) > now);
      const forget = Boolean(a.email) && ended + LEGAL_ADDRESS_KEPT_DAYS * DAY <= now;
      if (!forget && sessions.length === a.sessions.length) continue;
      const { email, ...rest } = a;
      this.advisers.set(a.adviserId, { ...rest, ...(email && !forget ? { email } : {}), sessions });
    }
  }

  /* ------------------------------------------------------------------------------------------------ the adviser -- */

  /** What a link says before the code: who it is for, how many questions, and which inbox the code goes to. Never a question. */
  look(rawCode: string, session: string | undefined, now: number = Date.now()): AdviceLinkView {
    const a = this.byCode(rawCode);
    const state = this.stateOfLink(a, now);
    return {
      state,
      name: a.name,
      ...(a.firm ? { firm: a.firm } : {}),
      level: a.level,
      questions: this.questionsOf(a).length,
      until: a.until,
      email: a.email ? masked(a.email) : '',
      inside: state === 'open' && this.holds(a, session, now),
    };
  }

  /** A code to the address staff wrote down. Nobody types an address here, and nobody is shown one. */
  sendCode(rawCode: string, screen: ScreenLanguage | undefined, now: number = Date.now()): { code: string } {
    const a = this.openByCode(rawCode, now);
    if (!a.email) throw refused('INVALID_STATE', said('refuse.legal.over'));
    const { code, minutes } = this.codes.request(a.email, now);
    if (screen?.lang && screen.lang !== a.lang) this.advisers.set(a.adviserId, { ...a, lang: screen.lang });
    void this.mail?.send('email-code', { address: a.email, ...screenLanguage(screen) }, { code, minutes, why: 'legal' });
    return { code };
  }

  enter(rawCode: string, otp: string, now: number = Date.now()): AdviceSession {
    const a = this.openByCode(rawCode, now);
    if (!a.email) throw refused('INVALID_STATE', said('refuse.legal.over'));
    this.codes.verify(a.email, otp, now);
    // The code let them in here and proves nothing elsewhere: the address is not left standing as confirmed for an account.
    this.codes.consume(a.email);
    const session = randomBytes(32).toString('base64url');
    const until = iso(Math.min(now + LEGAL_SESSION_DAYS * DAY, Date.parse(a.until)));
    const sessions = [...a.sessions.filter((s) => Date.parse(s.until) > now), { hash: hashOf(session), until }].slice(-LEGAL_SESSIONS_MOST);
    const changes: LegalChange[] = a.openedAt ? a.changes : [...a.changes, { at: iso(now), act: 'opened' }];
    this.advisers.set(a.adviserId, { ...a, sessions, changes, openedAt: a.openedAt ?? iso(now), seenAt: iso(now) });
    return { session, until };
  }

  read(rawCode: string, session: string, now: number = Date.now()): AdviceView {
    const a = this.inside(rawCode, session, now);
    this.advisers.set(a.adviserId, { ...a, seenAt: iso(now) });
    const questions = this.questionsOf(a).map((q) => this.adviceQuestion(a, q));
    const used = new Set(questions.map((q) => q.area));
    return { name: a.name, ...(a.firm ? { firm: a.firm } : {}), level: a.level, until: a.until, nations: a.nations, areas: this.book.areas.filter((x) => used.has(x.key)), questions };
  }

  /** They opened this question: what we wrote about it is no longer new to them. */
  opened(rawCode: string, session: string, questionId: string, now: number = Date.now()): AdviceQuestionView {
    const a = this.inside(rawCode, session, now);
    const q = this.sharedQuestion(a, questionId);
    return this.adviceQuestion(this.wasHere(a, questionId, now), q);
  }

  advise(rawCode: string, session: string, input: { questionId: string; words: string; nations?: string[]; file?: string; fileName?: string }, now: number = Date.now()): AdviceQuestionView {
    const a = this.inside(rawCode, session, now);
    const q = this.sharedQuestion(a, input.questionId);
    const proposes = input.nations !== undefined;
    if (a.level === 'view') throw refused('FORBIDDEN', said('refuse.legal.viewOnly'));
    if ((proposes || input.file) && a.level !== 'collaborate') throw refused('FORBIDDEN', said('refuse.legal.commentOnly'));
    const text = words(input.words);
    if (!text) throw refused('VALIDATION_FAILED', said('refuse.legal.noWords'), { field: 'words' });
    const nations = proposes ? this.nationsFor(q, input.nations!) : undefined;
    const file = input.file ? this.keep(input.file, input.fileName) : undefined;
    this.write({ questionId: q.id, kind: proposes ? 'proposal' : 'message', side: 'adviser', by: nameOf(a), adviserId: a.adviserId, words: text, ...(nations ? { nations } : {}), ...(file ? { file } : {}) }, now);
    return this.adviceQuestion(this.wasHere(a, q.id, now), q);
  }

  /** Their own document again; nobody else's. */
  adviceFile(rawCode: string, session: string, entryId: string, now: number = Date.now()): { file: LegalFile; bytes: Buffer } {
    const a = this.inside(rawCode, session, now);
    const e = this.entries.get(entryId);
    if (!e || e.adviserId !== a.adviserId || e.side !== 'adviser' || !a.questionIds.includes(e.questionId)) throw refused('NOT_FOUND', said('refuse.legal.noSuchFile'));
    return this.bytesOf(e);
  }

  /* ------------------------------------------------------------------------------------------------ inside -- */

  private all(): Question[] {
    const own = [...this.records.values()].filter((r) => r.own).sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
    return [...this.book.questions.map((b) => this.withRecord(b, this.records.get(b.id))), ...own.map((r) => this.withRecord(blank(r.id), r))];
  }

  private find(id: string): Question | undefined {
    const book = this.book.questions.find((b) => b.id === id);
    const record = this.records.get(id);
    if (book) return this.withRecord(book, record);
    return record?.own ? this.withRecord(blank(id), record) : undefined;
  }

  private withRecord(book: LegalBookQuestion, record: LegalQuestionRecord | undefined): Question {
    const { status, answer, ...text } = book;
    return { ...text, ...record?.text, mark: record?.mark ?? (status === 'watch' ? 'watch' : 'asked'), own: Boolean(record?.own), ...(record ? { record } : {}), ...(answer ? { bookAnswer: answer } : {}), ...(answer && status === 'open' ? { bookPart: true } : {}) };
  }

  private require(id: string): Question {
    const q = this.find(id);
    if (!q) throw refused('NOT_FOUND', said('refuse.legal.noSuchQuestion'));
    return q;
  }

  private requireAdviser(adviserId: string): LegalAdviser {
    const a = this.advisers.get(adviserId);
    if (!a) throw refused('NOT_FOUND', said('refuse.legal.noSuchAdviser'));
    return a;
  }

  private requireProposal(questionId: string, entryId: string): LegalEntry {
    const e = this.entries.get(entryId);
    if (!e || e.questionId !== questionId || e.kind !== 'proposal') throw refused('NOT_FOUND', said('refuse.legal.noSuchProposal'));
    if (e.done) throw refused('INVALID_STATE', said('refuse.legal.decidedAlready', { by: e.done.by }));
    return e;
  }

  private thread(id: string): LegalEntry[] {
    return [...this.entriesOf.of(id)].sort((a, b) => a.at.localeCompare(b.at));
  }

  /** Every answer that stands: the book's own, and what staff recorded. */
  private answersOf(q: Question): Answer[] {
    const book: Answer[] = q.bookAnswer && !q.record?.bookAnswerBack ? [{ words: q.bookAnswer, nations: q.nations, ...(q.bookPart ? { part: true } : {}) }] : [];
    return [
      ...book,
      ...this.thread(q.id)
        .filter((e) => e.kind === 'answer' && !e.back)
        .map((e) => ({ words: e.words, nations: e.nations ?? [], at: e.at, ...(e.part ? { part: true as const } : {}) })),
    ];
  }

  private stateOf(q: Question, answers: readonly Answer[]): LegalState {
    if (q.mark !== 'asked') return q.mark;
    if (!answers.length) return 'open';
    return coveredBy(q.nations, wholly(answers)).length === q.nations.length ? 'answered' : 'partly';
  }

  private rowOf(q: Question, now: number): LegalQuestionRow {
    const thread = this.thread(q.id);
    const answers = this.answersOf(q);
    const last = thread[thread.length - 1]?.at ?? q.record?.changed?.at ?? q.record?.own?.at;
    return {
      id: q.id,
      area: q.area,
      when: q.when,
      state: this.stateOf(q, answers),
      nations: q.nations,
      countries: countriesOfNations(q.nations),
      answeredFor: [...new Set(wholly(answers).flat())],
      q: q.q,
      advisers: [...this.advisers.values()].filter((a) => a.questionIds.includes(q.id) && this.stateOfLink(a, now) === 'open').map((a) => a.adviserId),
      waiting: thread.filter(waits).length,
      ...(q.own ? { own: true } : {}),
      ...(last ? { lastAt: last } : {}),
    };
  }

  private questionView(q: Question, now: number): LegalQuestionView {
    const back = q.record?.bookAnswerBack;
    const book: LegalEntryView[] = q.bookAnswer
      ? [{ entryId: bookAnswerId(q.id), kind: 'answer', at: '', side: 'staff', by: '', words: q.bookAnswer, nations: q.nations, ...(q.bookPart ? { part: true } : {}), ...(back ? { backAt: back.at, backBy: back.by, backWhy: back.why } : {}) }]
      : [];
    return {
      ...this.rowOf(q, now),
      moment: q.moment,
      ...(q.case ? { case: q.case } : {}),
      ...(q.meanwhile ? { meanwhile: q.meanwhile } : {}),
      ...(q.source ? { source: q.source } : {}),
      mark: q.mark,
      choices: this.choicesOf(q),
      entries: [...book, ...this.thread(q.id).map(entryView)],
      ...(q.record?.changed ? { changedAt: q.record.changed.at, changedBy: q.record.changed.by } : {}),
    };
  }

  /** What an answer can be for: the question's own countries; for one about every country, each country we are in as well. */
  private choicesOf(q: Question): string[] {
    if (!q.nations.includes(EVERY_NATION)) return q.nations;
    const ours = (this.presence?.list() ?? []).filter((p) => p.level !== 'observed').map((p) => p.jurisdiction);
    return [...new Set([EVERY_NATION, ...q.nations, ...ours])];
  }

  private nationsFor(q: Question, asked: readonly string[]): string[] {
    const choices = this.choicesOf(q);
    const nations = [...new Set(asked)];
    if (!nations.length || nations.some((n) => !choices.includes(n))) throw refused('VALIDATION_FAILED', said('refuse.legal.noNations'), { field: 'nations' });
    // Every country says all of them.
    return nations.includes(EVERY_NATION) ? [EVERY_NATION] : nations;
  }

  /** What is written for a country is written by somebody who works there. */
  private mayWriteFor(nations: readonly string[], staff: LegalStaff): void {
    if (!mayGrant(staff.held, countriesOfNations(nations))) throw refused('FORBIDDEN', said('refuse.legal.notYourCountry'));
  }

  private known(nations: readonly string[]): string[] {
    return [...new Set(nations.map((n) => (n === EVERY_NATION ? n : n.trim().toUpperCase())))].filter((n) => n === EVERY_NATION || n === UNION || isCatalogued(n));
  }

  private textOf(dto: LegalQuestionDto, staff: LegalStaff): NonNullable<LegalQuestionRecord['text']> {
    const nations = dto.nations ? this.known(dto.nations) : undefined;
    if (nations?.length) this.mayWriteFor(nations, staff);
    if (dto.area !== undefined && !this.book.areas.some((a) => a.key === dto.area)) throw refused('VALIDATION_FAILED', said('refuse.legal.noArea'), { field: 'area' });
    return {
      ...(dto.area !== undefined ? { area: dto.area } : {}),
      ...(dto.when ? { when: dto.when } : {}),
      ...(nations ? { nations } : {}),
      ...(dto.q !== undefined ? { q: words(dto.q) } : {}),
      ...(dto.moment !== undefined ? { moment: words(dto.moment) } : {}),
      ...(dto.case !== undefined ? { case: words(dto.case) } : {}),
      ...(dto.meanwhile !== undefined ? { meanwhile: words(dto.meanwhile) } : {}),
      ...(dto.source !== undefined ? { source: words(dto.source) } : {}),
    };
  }

  /** The questions as asked, each once, in the book's order: ones that exist, and that whoever shares them may read. What was shared before stays. */
  private shareable(ids: readonly string[], staff: LegalStaff, had: readonly string[] = []): string[] {
    const asked = new Set(ids);
    const found = this.all().filter((q) => asked.has(q.id));
    if (!found.length || found.length !== asked.size) throw refused('VALIDATION_FAILED', said('refuse.legal.noQuestions'), { field: 'questionIds' });
    if (found.some((q) => !had.includes(q.id) && !reaches(staff.held, countriesOfNations(q.nations)))) throw refused('FORBIDDEN', said('refuse.legal.notYourCountry'));
    return found.map((q) => q.id);
  }

  private write(e: Omit<LegalEntry, 'entryId' | 'at'>, now: number): LegalEntry {
    // Two written in one moment keep their order.
    const last = this.thread(e.questionId).pop()?.at;
    const at = last && Date.parse(last) >= now ? iso(Date.parse(last) + 1) : iso(now);
    const made: LegalEntry = { entryId: `leg_${randomBytes(6).toString('hex')}`, at, ...e };
    this.entries.set(made.entryId, made);
    return made;
  }

  /** Remarks alone: a proposal waits for a decision, never for somebody to have read it. */
  private readBy(questionId: string, adviserId: string, by: string, now: number): void {
    for (const e of this.thread(questionId)) if (e.adviserId === adviserId && e.kind === 'message' && waits(e)) this.entries.set(e.entryId, { ...e, done: { at: iso(now), by, as: 'read' } });
  }

  private keep(dataUrl: string, name: string | undefined): LegalFile {
    const { bytes, contentType } = decodeDocument(dataUrl, UPLOAD_LIMITS.document);
    const blob = `legal-${randomBytes(12).toString('hex')}`;
    this.blobs.put(blob, bytes);
    ifNotKept(() => this.blobs.delete(blob));
    const ext = contentType === 'application/pdf' ? 'pdf' : contentType === 'image/png' ? 'png' : 'jpg';
    const given = line(name)
      .replace(/[\\/:*?"<>|]/g, '')
      .replace(/\.(pdf|png|jpe?g)$/i, '')
      .slice(0, 100);
    return { blob, name: `${given || 'document'}.${ext}`, contentType, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  }

  private bytesOf(e: LegalEntry | undefined): { file: LegalFile; bytes: Buffer } {
    const bytes = e?.file ? this.blobs.get(e.file.blob) : undefined;
    if (!e?.file || !bytes) throw refused('NOT_FOUND', said('refuse.legal.noSuchFile'));
    return { file: e.file, bytes };
  }

  private stateOfLink(a: LegalAdviser, now: number): LegalLinkState {
    return a.withdrawn ? 'withdrawn' : Date.parse(a.until) > now ? 'open' : 'ended';
  }

  private adviserCountries(a: LegalAdviser): string[] {
    const all = new Set(a.questionIds.flatMap((id) => this.countriesOf(id) ?? []));
    return all.has('*') ? ['*'] : [...all];
  }

  private adviserView(a: LegalAdviser, staff: LegalStaff, now: number): LegalAdviserView {
    const state = this.stateOfLink(a, now);
    return {
      adviserId: a.adviserId,
      name: a.name,
      ...(a.firm ? { firm: a.firm } : {}),
      ...(a.email ? { email: a.email } : {}),
      level: a.level,
      questionIds: a.questionIds,
      nations: a.nations,
      countries: this.adviserCountries(a),
      state,
      ...(state === 'open' && staff.admin ? { link: adviceUrl(a.code) } : {}),
      until: a.until,
      createdAt: a.createdAt,
      createdBy: a.createdBy,
      ...(a.openedAt ? { openedAt: a.openedAt } : {}),
      ...(a.seenAt ? { seenAt: a.seenAt } : {}),
      read: a.questionIds.filter((id) => a.read[id]),
      waiting: [...this.entries.values()].filter((e) => e.adviserId === a.adviserId && waits(e)).length,
      changes: a.changes,
    };
  }

  private byCode(rawCode: string): LegalAdviser {
    const code = normaliseLinkCode(rawCode);
    const a = code ? [...this.advisers.values()].find((x) => x.code === code) : undefined;
    if (!a) throw refused('NOT_FOUND', said('refuse.legal.noSuchLink'), { field: 'code' });
    return a;
  }

  private openByCode(rawCode: string, now: number): LegalAdviser {
    const a = this.byCode(rawCode);
    if (this.stateOfLink(a, now) !== 'open') throw refused('INVALID_STATE', said('refuse.legal.over'));
    return a;
  }

  private holds(a: LegalAdviser, session: string | undefined, now: number): boolean {
    if (!session) return false;
    const given = hashOf(session);
    return a.sessions.some((s) => Date.parse(s.until) > now && s.hash === given);
  }

  private inside(rawCode: string, session: string, now: number): LegalAdviser {
    const a = this.openByCode(rawCode, now);
    if (!this.holds(a, session, now)) throw refused('FORBIDDEN', said('refuse.legal.codeAgain'));
    return a;
  }

  private wasHere(a: LegalAdviser, questionId: string, now: number): LegalAdviser {
    const next = { ...a, seenAt: iso(now), read: { ...a.read, [questionId]: iso(now) } };
    this.advisers.set(a.adviserId, next);
    return next;
  }

  /** What is no longer asked is not shown to them either. */
  private questionsOf(a: LegalAdviser): Question[] {
    return a.questionIds.map((id) => this.find(id)).filter((q): q is Question => q !== undefined && q.mark !== 'dropped');
  }

  private sharedQuestion(a: LegalAdviser, id: string): Question {
    const q = this.questionsOf(a).find((x) => x.id === id);
    if (!q) throw refused('NOT_FOUND', said('refuse.legal.noSuchQuestion'));
    return q;
  }

  private adviceQuestion(a: LegalAdviser, q: Question): AdviceQuestionView {
    const answers = this.answersOf(q);
    const seen = a.read[q.id];
    const mine = this.thread(q.id).filter((e) => e.adviserId === a.adviserId && (e.kind === 'message' || e.kind === 'proposal'));
    return {
      id: q.id,
      area: q.area,
      when: q.when,
      state: this.stateOf(q, answers),
      nations: q.nations,
      q: q.q,
      moment: q.moment,
      ...(q.case ? { case: q.case } : {}),
      ...(q.meanwhile ? { meanwhile: q.meanwhile } : {}),
      choices: this.choicesOf(q),
      answers,
      entries: mine.map(adviceEntry),
      read: Boolean(seen),
      fresh: mine.some((e) => {
        const ours = e.side === 'staff' ? e.at : e.done && e.done.as !== 'read' ? e.done.at : undefined;
        return Boolean(ours && (!seen || ours > seen));
      }),
    };
  }

  /** Told once, until they have been here again: an adviser who gets ten answers on one afternoon gets one email. */
  private tell(a: LegalAdviser, why: 'wrote' | 'decided' | 'added', what: string, now: number): void {
    if (!a.email || !a.openedAt || this.stateOfLink(a, now) !== 'open') return;
    if (a.toldAt && (!a.seenAt || a.seenAt <= a.toldAt)) return;
    this.advisers.set(a.adviserId, { ...a, toldAt: iso(now) });
    this.send(a, why, what, now);
  }

  private send(a: LegalAdviser, why: 'invited' | 'wrote' | 'decided' | 'added', what: string, now: number): void {
    const to = { address: a.email!, name: a.name, ...(a.lang ? { lang: a.lang } : {}) };
    void this.mail?.send('legal-advice', to, { why, name: a.name, questions: what, count: this.questionsOf(a).length, link: adviceUrl(a.code), until: a.until }, now);
  }
}

/** Written by an adviser, and nobody of ours dealt with it yet. */
const waits = (e: LegalEntry): boolean => e.side === 'adviser' && !e.done;
const bookAnswerId = (id: string): string => `${id}-book`;
const nameOf = (a: Pick<LegalAdviser, 'name' | 'firm'>): string => (a.firm ? `${a.name}, ${a.firm}` : a.name);
/** A question of staff's own has no book behind it: all of it is in its record. */
const blank = (id: string): LegalBookQuestion => ({ id, area: '', when: 'before-country', status: 'open', nations: [], q: '', moment: '' });

/** The code stands after the `#`: a browser keeps that part to itself, so it is in no server's log on the way. */
export const adviceUrl = (code: string): string => `${appUrl('home').replace(/\/+$/, '')}/legal-advice/#${formatLinkCode(code)}`;

/** a…@firm.example — enough to know which inbox to look in, not enough to write to it. */
export function masked(email: string): string {
  const [who, where] = email.split('@');
  return `${who.slice(0, 1)}…@${where}`;
}

function entryView(e: LegalEntry): LegalEntryView {
  return {
    entryId: e.entryId,
    kind: e.kind,
    at: e.at,
    side: e.side,
    by: e.by,
    ...(e.adviserId ? { adviserId: e.adviserId } : {}),
    words: e.words,
    ...(e.nations ? { nations: e.nations } : {}),
    ...(e.from ? { from: e.from } : {}),
    ...(e.part ? { part: true } : {}),
    ...(e.file ? { file: { name: e.file.name, contentType: e.file.contentType, bytes: e.file.bytes } } : {}),
    ...(e.done ? { done: { at: e.done.at, by: e.done.by, as: e.done.as, ...(e.done.why ? { why: e.done.why } : {}) } } : {}),
    ...(e.back ? { backAt: e.back.at, backBy: e.back.by, backWhy: e.back.why } : {}),
  };
}

/** Never which of our staff wrote it, or decided. */
function adviceEntry(e: LegalEntry): AdviceEntryView {
  return {
    entryId: e.entryId,
    kind: e.kind,
    at: e.at,
    mine: e.side === 'adviser',
    words: e.words,
    ...(e.nations ? { nations: e.nations } : {}),
    ...(e.file ? { file: { name: e.file.name, contentType: e.file.contentType, bytes: e.file.bytes } } : {}),
    ...(e.done && e.done.as !== 'read' ? { became: e.done.as, ...(e.done.why ? { why: e.done.why } : {}) } : {}),
  };
}
