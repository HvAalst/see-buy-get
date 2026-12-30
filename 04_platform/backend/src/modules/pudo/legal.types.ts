import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * 2026-12-30 — THE LEGAL QUESTIONS, RUN FROM THE CONSOLE (the owner: "Legal should be run from within the console and staff grants access
 * to the information, to view / to give comments / to collaborate. Access is by sharing an invitation link with legal advisors for
 * specific questions").
 *
 * The questions were a page in the repository (legal.html) that a lawyer could only be sent whole. Now they are records on the server:
 *  - THE BOOK (assets/legal/questions.json): the questions we wrote ourselves while building, numbered L01 and on. What staff change is
 *    kept beside it, so a new release adds questions and never overwrites what somebody wrote in the console. A question added in the
 *    console is numbered S01 and on: the two series never meet.
 *  - AN ANSWER is for named countries, or for every country, and only staff record one: what a lawyer writes is advice until then.
 *  - AN ADVISER is given a link for the questions somebody ticked, with one of three levels, until a day. The link alone opens nothing:
 *    a code goes to the email address staff wrote down for them (the common practice for guests in a data room). An adviser never reads
 *    what another adviser wrote, nor our own notes, nor where a question came from.
 */

/** What an adviser may do: read; also write remarks; also write proposed answers, with a document. */
export const LEGAL_LEVELS = ['view', 'comment', 'collaborate'] as const;
export type LegalLevel = (typeof LEGAL_LEVELS)[number];

/** For how many days a link works, as staff choose it. */
export const LEGAL_DAYS = [14, 30, 90, 180] as const;
export type LegalDays = (typeof LEGAL_DAYS)[number];

/** A browser the code was typed in stays open this long, never longer than the link itself. */
export const LEGAL_SESSION_DAYS = 7;
/** How many browsers of one adviser stay open at a time; the oldest goes first. */
export const LEGAL_SESSIONS_MOST = 5;
/** This long after a link ended, the adviser's email address is deleted. Their name and firm stay beside what they advised. */
export const LEGAL_ADDRESS_KEPT_DAYS = 90;
export const LEGAL_WORDS_MOST = 6000;
/** Questions in one link: the whole book, and room for more. */
export const LEGAL_SHARE_MOST = 400;

export const LEGAL_WHENS = ['before-test', 'before-country', 'later'] as const;
export type LegalWhen = (typeof LEGAL_WHENS)[number];

/** What staff say of a question; whether it is answered follows from its answers. */
export const LEGAL_MARKS = ['asked', 'watch', 'dropped'] as const;
export type LegalMark = (typeof LEGAL_MARKS)[number];

/** `open` nobody answered · `partly` for some of its countries, or some of its points · `answered` · `watch` a law that is on its way · `dropped` no longer asked. */
export const LEGAL_STATES = ['open', 'partly', 'answered', 'watch', 'dropped'] as const;
export type LegalState = (typeof LEGAL_STATES)[number];

/** Every country, as a question or an answer says it. */
export const EVERY_NATION = 'all';
/** The European Union, as a question or an answer says it: each of its members. */
export const UNION = 'EU';

export interface LegalArea {
  key: string;
  title: string;
  lede: string;
}

/** One question as the book holds it. */
export interface LegalBookQuestion {
  id: string;
  area: string;
  when: LegalWhen;
  status: 'open' | 'answered' | 'watch';
  nations: string[];
  q: string;
  moment: string;
  case?: string;
  meanwhile?: string;
  /** While the status is `open`, an answer to some of its points only. */
  answer?: string;
  source?: string;
}

/** What staff wrote about one question: a change to the book's text, or a question of their own. */
export interface LegalQuestionRecord {
  id: string;
  /** Added in the console; the text below is then all of it. */
  own?: { at: string; by: string };
  text?: Partial<Pick<LegalBookQuestion, 'area' | 'when' | 'nations' | 'q' | 'moment' | 'case' | 'meanwhile' | 'source'>>;
  mark?: LegalMark;
  /** The answer the book came with, taken back by staff. */
  bookAnswerBack?: { at: string; by: string; why: string };
  changed?: { at: string; by: string };
}

/**
 * `note` staff to staff · `message` between staff and one adviser, either way · `proposal` an adviser's proposed answer ·
 * `answer` what we go by, recorded by staff.
 */
export const LEGAL_ENTRY_KINDS = ['note', 'message', 'proposal', 'answer'] as const;
export type LegalEntryKind = (typeof LEGAL_ENTRY_KINDS)[number];

export interface LegalFile {
  blob: string;
  name: string;
  contentType: string;
  bytes: number;
  sha256: string;
}

export interface LegalEntry {
  entryId: string;
  questionId: string;
  kind: LegalEntryKind;
  at: string;
  /** Whose words: a member of staff, or the adviser. */
  side: 'staff' | 'adviser';
  by: string;
  /** Whose thread it stands in. An answer that came from an adviser's proposal names them here too. */
  adviserId?: string;
  words: string;
  /** A proposal and an answer: for which countries. */
  nations?: string[];
  /** An answer: on whose word (an adviser and their firm, or what staff wrote). */
  from?: string;
  /** An answer to some of its points only: the question stays open for the rest. */
  part?: true;
  file?: LegalFile;
  /** An adviser's words that staff dealt with: read, or for a proposal what became of it. */
  done?: { at: string; by: string; as: 'read' | 'taken' | 'declined'; why?: string; answerId?: string };
  /** An answer taken back. It is kept, and is no answer any more. */
  back?: { at: string; by: string; why: string };
}

export const LEGAL_ACTS = ['made', 'opened', 'level', 'questions', 'until', 'withdrawn', 'mailed'] as const;
export type LegalAct = (typeof LEGAL_ACTS)[number];

export interface LegalChange {
  at: string;
  /** Absent: the adviser. */
  by?: string;
  act: LegalAct;
  /** A level, a day, or the questions added and removed. */
  now?: string;
}

export interface LegalAdviser {
  adviserId: string;
  code: string;
  name: string;
  firm?: string;
  email?: string;
  level: LegalLevel;
  questionIds: string[];
  /** The countries they advise on: ticked beforehand when they propose an answer. */
  nations: string[];
  createdAt: string;
  createdBy: string;
  until: string;
  withdrawn?: { at: string; by: string };
  openedAt?: string;
  seenAt?: string;
  /** Which questions they opened, and when last. */
  read: Record<string, string>;
  /** The language of the page they read it in: our emails to them are in it. */
  lang?: string;
  /** When we last told them by email that something was written: told again only once they have been here since. */
  toldAt?: string;
  sessions: Array<{ hash: string; until: string }>;
  changes: LegalChange[];
}

/* ------------------------------------------------------------------------------------------------ what staff read -- */

export class LegalAreaView {
  key: string;
  title: string;
  lede: string;
}

export class LegalFileView {
  name: string;
  contentType: string;
  bytes: number;
}

export class LegalDoneView {
  at: string;
  by: string;
  @ApiProperty({ enum: ['read', 'taken', 'declined'] }) as: 'read' | 'taken' | 'declined';
  @ApiPropertyOptional() why?: string;
}

export class LegalEntryView {
  entryId: string;
  @ApiProperty({ enum: LEGAL_ENTRY_KINDS }) kind: LegalEntryKind;
  at: string;
  @ApiProperty({ enum: ['staff', 'adviser'] }) side: 'staff' | 'adviser';
  by: string;
  @ApiPropertyOptional() adviserId?: string;
  words: string;
  @ApiPropertyOptional({ type: [String] }) nations?: string[];
  @ApiPropertyOptional() from?: string;
  /** An answer to some of its points only. */
  @ApiPropertyOptional() part?: boolean;
  @ApiPropertyOptional({ type: LegalFileView }) file?: LegalFileView;
  @ApiPropertyOptional({ type: LegalDoneView }) done?: LegalDoneView;
  /** An answer taken back: when, by whom and why. */
  @ApiPropertyOptional() backAt?: string;
  @ApiPropertyOptional() backBy?: string;
  @ApiPropertyOptional() backWhy?: string;
}

/** One question in the list. `countries` says whose it is, for staff kept to their countries: `*` for every country. */
export class LegalQuestionRow {
  id: string;
  area: string;
  @ApiProperty({ enum: LEGAL_WHENS }) when: LegalWhen;
  @ApiProperty({ enum: LEGAL_STATES }) state: LegalState;
  nations: string[];
  countries: string[];
  /** For which of its countries there is an answer to all of it. */
  answeredFor: string[];
  q: string;
  /** Which advisers have it now. */
  advisers: string[];
  /** What advisers wrote that nobody of ours dealt with yet. */
  waiting: number;
  /** Written in the console, not in the book. */
  @ApiPropertyOptional() own?: boolean;
  @ApiPropertyOptional() lastAt?: string;
}

export class LegalQuestionView extends LegalQuestionRow {
  moment: string;
  @ApiPropertyOptional() case?: string;
  @ApiPropertyOptional() meanwhile?: string;
  @ApiPropertyOptional() source?: string;
  @ApiProperty({ enum: LEGAL_MARKS }) mark: LegalMark;
  /** The countries an answer to it can be for. */
  choices: string[];
  /** The whole conversation, the oldest first: our notes, each adviser's thread, and the answers. */
  @ApiProperty({ type: [LegalEntryView] }) entries: LegalEntryView[];
  @ApiPropertyOptional() changedAt?: string;
  @ApiPropertyOptional() changedBy?: string;
}

export const LEGAL_LINK_STATES = ['open', 'ended', 'withdrawn'] as const;
export type LegalLinkState = (typeof LEGAL_LINK_STATES)[number];

export class LegalChangeView {
  at: string;
  @ApiPropertyOptional() by?: string;
  @ApiProperty({ enum: LEGAL_ACTS }) act: LegalAct;
  @ApiPropertyOptional() now?: string;
}

export class LegalAdviserView {
  adviserId: string;
  name: string;
  @ApiPropertyOptional() firm?: string;
  /** Deleted some months after the link ended. */
  @ApiPropertyOptional() email?: string;
  @ApiProperty({ enum: LEGAL_LEVELS }) level: LegalLevel;
  questionIds: string[];
  nations: string[];
  countries: string[];
  @ApiProperty({ enum: LEGAL_LINK_STATES }) state: LegalLinkState;
  /** The address to send. Only while it opens something, and only to those who may give it out. */
  @ApiPropertyOptional() link?: string;
  until: string;
  createdAt: string;
  createdBy: string;
  @ApiPropertyOptional() openedAt?: string;
  @ApiPropertyOptional() seenAt?: string;
  /** Which of its questions they opened. */
  read: string[];
  waiting: number;
  @ApiProperty({ type: [LegalChangeView] }) changes: LegalChangeView[];
}

export class LegalBoardView {
  @ApiProperty({ type: [LegalAreaView] }) areas: LegalAreaView[];
  @ApiProperty({ type: [LegalQuestionRow] }) questions: LegalQuestionRow[];
  @ApiProperty({ type: [LegalAdviserView] }) advisers: LegalAdviserView[];
  /** Whether an email can leave this server: without it a code reaches nobody, and the link is still theirs to send. */
  mails: boolean;
}

/* ------------------------------------------------------------------------------------------------ what staff write -- */

class ByStaffDto {
  /** Who is at the keyboard, where the sign-in cannot say (a laptop's shared key). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class LegalQuestionDto extends ByStaffDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) area?: string;
  @ApiPropertyOptional({ enum: LEGAL_WHENS }) @IsOptional() @IsIn(LEGAL_WHENS) when?: LegalWhen;
  @ApiPropertyOptional({ enum: LEGAL_MARKS }) @IsOptional() @IsIn(LEGAL_MARKS) mark?: LegalMark;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) nations?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LEGAL_WORDS_MOST) q?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LEGAL_WORDS_MOST) moment?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LEGAL_WORDS_MOST) case?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LEGAL_WORDS_MOST) meanwhile?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LEGAL_WORDS_MOST) source?: string;
}

export class LegalSayDto extends ByStaffDto {
  @IsString() @MaxLength(LEGAL_WORDS_MOST) words!: string;
  /** To this adviser, who reads it; without one it is a note our staff alone read. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) adviserId?: string;
}

export class LegalAnswerDto extends ByStaffDto {
  @IsString() @MaxLength(LEGAL_WORDS_MOST) words!: string;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) nations!: string[];
  /** On whose word, where no adviser wrote it here: a letter, a ministry, a decision of our own. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) from?: string;
  /** It answers some of the points only; the question stays open for the rest. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() part?: boolean;
  /** The adviser's proposal it is made of: that one is then taken over. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) proposalId?: string;
}

export class LegalWhyDto extends ByStaffDto {
  @IsString() @MaxLength(1000) why!: string;
}

export class LegalReadDto extends ByStaffDto {}

export class LegalShareDto extends ByStaffDto {
  @IsString() @MaxLength(120) name!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) firm?: string;
  @IsString() @MaxLength(200) email!: string;
  @ApiProperty({ enum: LEGAL_LEVELS }) @IsIn(LEGAL_LEVELS) level!: LegalLevel;
  @ApiProperty({ enum: LEGAL_DAYS }) @IsIn(LEGAL_DAYS as unknown as number[]) days!: LegalDays;
  @ApiProperty({ type: [String] }) @IsArray() @ArrayMaxSize(LEGAL_SHARE_MOST) @IsString({ each: true }) questionIds!: string[];
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) nations?: string[];
  /** Email the link to them now. Left out, staff send it themselves. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() mail?: boolean;
}

/** A change to what an adviser was given: only what is said changes. */
export class LegalShareChangeDto extends ByStaffDto {
  @ApiPropertyOptional({ enum: LEGAL_LEVELS }) @IsOptional() @IsIn(LEGAL_LEVELS) level?: LegalLevel;
  /** From today. A link that ended works again. */
  @ApiPropertyOptional({ enum: LEGAL_DAYS }) @IsOptional() @IsIn(LEGAL_DAYS as unknown as number[]) days?: LegalDays;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(LEGAL_SHARE_MOST) @IsString({ each: true }) questionIds?: string[];
}

/* ------------------------------------------------------------------------------------------------ what an adviser reads -- */

/** The link and nothing more: who asks for whom, how many questions, and where the code will go. Never a question. */
export class AdviceLinkView {
  @ApiProperty({ enum: LEGAL_LINK_STATES }) state: LegalLinkState;
  name: string;
  @ApiPropertyOptional() firm?: string;
  @ApiProperty({ enum: LEGAL_LEVELS }) level: LegalLevel;
  questions: number;
  until: string;
  /** Enough of the address to know which inbox it is. */
  email: string;
  /** Whether this browser typed a code already that still holds. */
  inside: boolean;
}

export class AdviceCodeSent {
  sent: boolean;
  /** On a developer's machine only: the code itself. */
  @ApiPropertyOptional() code?: string;
}

export class AdviceSession {
  session: string;
  until: string;
}

export class AdviceEntryView {
  entryId: string;
  @ApiProperty({ enum: LEGAL_ENTRY_KINDS }) kind: LegalEntryKind;
  at: string;
  /** Theirs, or ours: never which of our staff. */
  mine: boolean;
  words: string;
  @ApiPropertyOptional({ type: [String] }) nations?: string[];
  @ApiPropertyOptional({ type: LegalFileView }) file?: LegalFileView;
  /** What became of their proposal. */
  @ApiPropertyOptional({ enum: ['taken', 'declined'] }) became?: 'taken' | 'declined';
  @ApiPropertyOptional() why?: string;
}

export class AdviceAnswerView {
  nations: string[];
  words: string;
  /** To some of its points only. */
  @ApiPropertyOptional() part?: boolean;
  @ApiPropertyOptional() at?: string;
}

export class AdviceQuestionView {
  id: string;
  area: string;
  @ApiProperty({ enum: LEGAL_WHENS }) when: LegalWhen;
  @ApiProperty({ enum: LEGAL_STATES }) state: LegalState;
  nations: string[];
  q: string;
  moment: string;
  @ApiPropertyOptional() case?: string;
  @ApiPropertyOptional() meanwhile?: string;
  choices: string[];
  /** What we go by today, for which countries. Never on whose word: another adviser's name is not theirs to read. */
  @ApiProperty({ type: [AdviceAnswerView] }) answers: AdviceAnswerView[];
  @ApiProperty({ type: [AdviceEntryView] }) entries: AdviceEntryView[];
  /** Opened by them before. */
  read: boolean;
  /** Something of ours was written since they opened it last. */
  fresh: boolean;
}

export class AdviceView {
  name: string;
  @ApiPropertyOptional() firm?: string;
  @ApiProperty({ enum: LEGAL_LEVELS }) level: LegalLevel;
  until: string;
  nations: string[];
  @ApiProperty({ type: [LegalAreaView] }) areas: LegalAreaView[];
  @ApiProperty({ type: [AdviceQuestionView] }) questions: AdviceQuestionView[];
}

/** The code of the link travels in the request's body, never in an address: an address is written down along the way. */
export class AdviceLinkDto {
  @IsString() @MaxLength(40) code!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(100) session?: string;
}

export class AdviceSessionDto {
  @IsString() @MaxLength(40) code!: string;
  @IsString() @MaxLength(100) session!: string;
}

export class AdviceEnterDto {
  @IsString() @MaxLength(40) code!: string;
  @IsString() @MaxLength(12) otp!: string;
}

export class AdviceQuestionDto extends AdviceSessionDto {
  @IsString() @MaxLength(20) questionId!: string;
}

export class AdviceSayDto extends AdviceQuestionDto {
  @IsString() @MaxLength(LEGAL_WORDS_MOST) words!: string;
  /** Asked as an answer: for these countries. Without them it is a remark. */
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(60) @IsString({ each: true }) nations?: string[];
  /** A PDF or a photo of a page, as a data URL, with the name it has on their computer. */
  @ApiPropertyOptional() @IsOptional() @IsString() file?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) fileName?: string;
}

export class AdviceFileDto extends AdviceSessionDto {
  @IsString() @MaxLength(60) entryId!: string;
}
