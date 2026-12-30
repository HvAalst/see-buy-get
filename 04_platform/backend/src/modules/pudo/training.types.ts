import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsObject, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { StaffRole } from '../../foundation/auth/staff-roles';

/**
 * 2026-12-14 — TRAINING, A MODULE AT A TIME, INSIDE THE APP A PERSON ALREADY USES (the owner: "It should be interactive,
 * visual and they should (voluntary for non staff) take a test per module. The training should give real time examples and
 * training on edge cases as well."; then, on where the examples come from before anybody has started: "we initiate on
 * guided learning on real screens").
 *
 * A MODULE is, in the order a person meets it:
 * - a PRACTICE ROUND on the app's real screens, on example parcels, where nothing is saved or sent (the app's own part:
 *   frontend/src/shared/learn; the server only names which lesson it is);
 * - SCENES, "What would you do?": something goes wrong, a choice, what happens next, the rule in one line;
 * - a TEST: questions drawn from a larger pool, put and marked here, so the answers are never in the app.
 *
 * - FOR STAFF a module is required and in English only, its test against the clock (the owner: "training language English
 *   first always. As a global company key members should prove that they are able to communicate and pass a stress test in
 *   English"). For everybody else it is theirs to take or leave, in the five languages of the apps.
 * - CHECKED BEFORE ANYBODY SEES IT (the owner: "I can check each of the modules"): a module, and every changed version of
 *   it, waits until an administrator has read it and released it.
 * - A PLACE'S PEOPLE ARE COUNTED, NOT NAMED: staff read how many of a shop's people passed a module, never who. The shop's
 *   own people are its own record.
 */

/** 2026-12-30 — Polish and Russian for the lesson of whoever drives, and no other: a lesson not written in the reader's language is read in English. */
export const TRAINING_LANGS = ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar', 'pl', 'ru'] as const;
export type TrainingLang = (typeof TRAINING_LANGS)[number];

/** Whose module it is: the app it is taken in. 2026-12-25 — and the Business app (the owner: "We need training for business like how it is integrated in hubs"). 2026-12-30 — and the Store app, for somebody who sells in a chat. */
export const TRAINING_AUDIENCES = ['shop', 'hub', 'driver', 'fleet', 'business', 'store', 'staff'] as const;
export type TrainingAudience = (typeof TRAINING_AUDIENCES)[number];

/** Of staff: everybody, or whoever holds a role. */
export type TrainingStaffRole = 'everyone' | StaffRole;

/**
 * 2026-12-14 — A PAGE OF THE LESSON, read before its situations and its test (the owner, on the first lessons released:
 * "it goes straight to the situations and the test. That means that the actual training material is missing which we need
 * before the test"). Learn, then try, then be tested: a page says what to know, the steps with the app's own button names,
 * and one line to remember; its help article says more. Its words are in the module's words, in each of its languages.
 */
export interface TrainingPageDef {
  id: string;
  /** The app's own icon for it (shared/ui/Icon.tsx). */
  icon: string;
  /** The help article that says more, where there is one. */
  help?: string;
  /** A picture of the screen it is about, drawn by the app from its own parts in the reader's language (shared/learn/pictures). */
  picture?: string;
}

export interface TrainingSceneDef {
  id: string;
  /** The choices, in the order they are written; they are shown in this order, as a scene is read, not guessed. */
  options: readonly string[];
  /** The choice common practice makes. */
  best: string;
  /** The help article that says more (the app's own help), where there is one. */
  help?: string;
}

export interface TrainingQuestionDef {
  id: string;
  options: readonly string[];
  right: string;
}

export interface TrainingModuleDef {
  /** `shop.take-in`: the audience, then what it is about. Never renamed: records are kept under it. */
  id: string;
  audience: TrainingAudience;
  /** Staff modules: whom it is required of. Others on staff may take it. */
  staffRole?: TrainingStaffRole;
  /** Raised when what is taught changes; a correction of a word does not raise it. Each version is checked before it opens. */
  version: number;
  /** A pass of a version before this one no longer counts: the feature changed. */
  asksAgainFrom: number;
  /** A pass counts for this many days (data protection: a year); unset, for as long as the version stands. */
  validDays?: number;
  minutes: number;
  /** The practice round on the real screens: which app's, and which lesson of it. */
  practice?: { app: 'agent' | 'mdp' | 'driver' | 'fleet' | 'business' | 'vendor' | 'tower'; lesson: string };
  /** The lesson itself, page by page: read first, before the situations and the test. */
  pages: readonly TrainingPageDef[];
  scenes: readonly TrainingSceneDef[];
  pool: readonly TrainingQuestionDef[];
  /** How many questions one test asks, out of the pool. */
  draw: number;
  passPercent: number;
  /** Staff: seconds for each question; the test's own time is this by the questions asked. */
  secondsEach?: number;
  langs: readonly TrainingLang[];
}

export interface TrainingPageWords {
  title: string;
  /** What to know, in a few short sentences. */
  body: string;
  /** What to do, in order, each naming the app's buttons as the app says them (“…”). */
  steps?: readonly string[];
  /** The one line to keep. */
  remember: string;
}

export interface TrainingSceneWords {
  situation: string;
  /** Each choice as it is said, and what happens next when it is taken. */
  options: Record<string, { say: string; then: string }>;
  rule: string;
}

export interface TrainingQuestionWords {
  ask: string;
  options: Record<string, string>;
  why: string;
}

export interface TrainingWords {
  title: string;
  summary: string;
  pages: Record<string, TrainingPageWords>;
  scenes: Record<string, TrainingSceneWords>;
  questions: Record<string, TrainingQuestionWords>;
}

export interface TrainingModule {
  def: TrainingModuleDef;
  words: { en: TrainingWords } & Partial<Record<TrainingLang, TrainingWords>>;
}

/**
 * 2026-12-25 — WHO LEARNS IN A BUSINESS: one of its people, as a member of THAT business (a company keeps its own record). A
 * person in two businesses learns in each; taken out of one, what they took there goes with their place in it.
 */
export const BUSINESS_LEARNER_PREFIX = 'business-member:';
export function businessLearnerKey(memberId: string): string {
  return `${BUSINESS_LEARNER_PREFIX}${memberId}`;
}

/** A required module is due this long after it opens for somebody. */
export const TRAINING_DUE_DAYS = 14;
/** Beyond a timed test's own time, for a slow connection: answers that arrive later than this do not count. */
export const TRAINING_GRACE_SECONDS = 30;
/** A question is named as often wrong only once it was asked this many times. */
export const TRAINING_ASKED_AT_LEAST = 5;

/* ------------------------------------------------------------------ records -- */

/** Who learns: one person, or a place's own sign-in where nobody is named. */
export interface Learner {
  /** One per person: a staff account, a driver, one of a place's people, or the place's own sign-in. */
  key: string;
  audience: TrainingAudience;
  /** The place a shop's or a hub's person works at; a driver's or a fleet's own. Never set for staff. */
  place?: string;
  country?: string;
  /** Staff only: their name, their roles and the countries they work in. */
  name?: string;
  roles?: readonly string[];
  countries?: readonly string[];
  /**
   * Staff only: reads a lesson before it is released, to check it (training.service.ts `checksLessons`): an administrator
   * who works in every country, because a lesson is the same in each. A country’s own administrator is not one.
   */
  checker?: boolean;
  /** Staff only: the day their account was made. Nothing is due of somebody before they joined. */
  since?: string;
}

export interface TrainingAttempt {
  attemptId: string;
  learner: string;
  moduleId: string;
  version: number;
  lang: TrainingLang;
  /** The questions asked, each with its choices in the order they were shown. */
  questions: Array<{ id: string; options: string[] }>;
  startedAt: string;
  /** A timed test: answers count until then. */
  deadline?: string;
}

export interface TrainingPass {
  version: number;
  right: number;
  of: number;
  at: string;
}

export interface TrainingRecord {
  /** `<learner>|<moduleId>` */
  id: string;
  learner: string;
  moduleId: string;
  audience: TrainingAudience;
  place?: string;
  country?: string;
  tests: number;
  last?: { version: number; right: number; of: number; passed: boolean; at: string; timedOut?: boolean };
  /** The pass that counts, where one does: the latest. */
  pass?: TrainingPass;
  /** The questions answered wrong in the last test: asked again first. */
  lastWrong: string[];
}

/**
 * 2026-12-14 — MORE TIME, GIVEN BY AN ADMINISTRATOR WITH WHY (the owner: "an administrator can give more time with why"): one
 * member of staff, one lesson, until a day. Never given to oneself. A role's screens stay open until then (staff-gate.ts),
 * and a lesson required of them is due then at the latest.
 */
export interface TrainingMoreTime {
  /** `<learner>|<moduleId>` */
  id: string;
  learner: string;
  moduleId: string;
  until: string;
  why: string;
  by: string;
  byKey?: string;
  at: string;
}

export interface TrainingRelease {
  moduleId: string;
  /** The version released; the module is open while this is the version written. */
  version: number;
  by: string;
  at: string;
  /** The first time each version was released: what a due date counts from. */
  firstAt: Record<string, string>;
  withdrawn?: { by: string; at: string; why: string };
  history: Array<{ what: 'released' | 'withdrawn'; version: number; by: string; at: string; why?: string }>;
}

export interface TrainingQuestionCount {
  /** `<moduleId>|<version>|<questionId>` */
  id: string;
  moduleId: string;
  version: number;
  questionId: string;
  asked: number;
  wrong: number;
}

/* -------------------------------------------------------------------- views -- */

export const TRAINING_STATES = ['new', 'passed', 'again'] as const;
export type TrainingState = (typeof TRAINING_STATES)[number];

export class TrainingPassView {
  version!: number;
  right!: number;
  of!: number;
  at!: string;
}

export class TrainingPractice {
  app!: string;
  lesson!: string;
}

export class TrainingMoreTimeView {
  until!: string;
  why!: string;
  by!: string;
  at!: string;
}

export class TrainingModuleRow {
  id!: string;
  @ApiProperty({ enum: TRAINING_AUDIENCES }) audience!: TrainingAudience;
  title!: string;
  summary!: string;
  minutes!: number;
  version!: number;
  /** The language the words are in: the reader's, where the module is written in it. */
  @ApiProperty({ enum: TRAINING_LANGS }) lang!: TrainingLang;
  @ApiPropertyOptional({ type: TrainingPractice }) practice?: TrainingPractice;
  /** The lesson's pages, read first. */
  pages!: number;
  scenes!: number;
  questions!: number;
  passPercent!: number;
  /** A timed test: seconds for all of it. */
  seconds?: number;
  /** `new`: not passed yet; `passed`; `again`: passed once, and asked again (it changed, or a year went by). */
  @ApiProperty({ enum: TRAINING_STATES }) state!: TrainingState;
  @ApiPropertyOptional({ type: TrainingPassView }) pass?: TrainingPassView;
  /** Whether it can be taken now: false while a changed version waits to be checked. */
  open!: boolean;
  /** Only an administrator is shown it yet: it waits to be checked. */
  checking?: boolean;
  /** Staff: this reader is asked to pass it, by `dueBy`. */
  required?: boolean;
  dueBy?: string;
  overdue?: boolean;
  /** Staff: the screens of their role stay closed until it is passed (staff-gate.ts). */
  gates?: boolean;
  @ApiPropertyOptional({ type: TrainingMoreTimeView }) moreTime?: TrainingMoreTimeView;
}

export class TrainingModuleList {
  @ApiProperty({ type: [TrainingModuleRow] }) items!: TrainingModuleRow[];
}

export class TrainingChoiceView {
  id!: string;
  say!: string;
  /** What happens next, once it is chosen. */
  then!: string;
}

/** A page of the lesson, in the reader's language. */
export class TrainingPageView {
  id!: string;
  icon!: string;
  title!: string;
  body!: string;
  @ApiPropertyOptional({ type: [String] }) steps?: string[];
  remember!: string;
  help?: string;
  picture?: string;
}

export class TrainingSceneView {
  id!: string;
  situation!: string;
  @ApiProperty({ type: [TrainingChoiceView] }) options!: TrainingChoiceView[];
  best!: string;
  rule!: string;
  help?: string;
}

export class TrainingModuleView {
  @ApiProperty({ type: TrainingModuleRow }) module!: TrainingModuleRow;
  /** Shown once the version written is released (or to whoever checks it): what waits is not read by anybody else. */
  @ApiProperty({ type: [TrainingPageView] }) pages!: TrainingPageView[];
  @ApiProperty({ type: [TrainingSceneView] }) scenes!: TrainingSceneView[];
}

export class TrainingAskedOption {
  id!: string;
  say!: string;
}

export class TrainingAsked {
  id!: string;
  ask!: string;
  @ApiProperty({ type: [TrainingAskedOption] }) options!: TrainingAskedOption[];
}

export class TrainingTestView {
  attemptId!: string;
  moduleId!: string;
  version!: number;
  @ApiProperty({ type: [TrainingAsked] }) questions!: TrainingAsked[];
  passPercent!: number;
  /** A timed test: seconds for each question, and when the whole test ends. */
  secondsEach?: number;
  deadline?: string;
}

export class TrainingWrong {
  id!: string;
  ask!: string;
  /** What was chosen, in words; nothing where the question was left open. */
  chosen?: string;
  right!: string;
  why!: string;
}

export class TrainingResult {
  right!: number;
  of!: number;
  percent!: number;
  passed!: boolean;
  /** The clock ran out before the answers came. */
  timedOut?: boolean;
  @ApiProperty({ type: [TrainingWrong] }) wrong!: TrainingWrong[];
  @ApiProperty({ type: TrainingModuleRow }) module!: TrainingModuleRow;
}

export class TrainingAnswersDto {
  /** The choice made for each question asked, by the question's id. A question left open is left out. */
  @IsObject() answers!: Record<string, string>;
}

/* -------------------------------------------------------------- staff views -- */

export class TrainingCell {
  moduleId!: string;
  @ApiProperty({ enum: TRAINING_STATES }) state!: TrainingState;
  required!: boolean;
  @ApiPropertyOptional({ type: TrainingPassView }) pass?: TrainingPassView;
  dueBy?: string;
  overdue?: boolean;
  tests!: number;
  /** The screens of this role are closed to them now, until it is passed or more time is given. */
  gates?: boolean;
  @ApiPropertyOptional({ type: TrainingMoreTimeView }) moreTime?: TrainingMoreTimeView;
}

export class TrainingStaffRow {
  /** Whom more time is given to. */
  operatorId!: string;
  name!: string;
  roles!: string[];
  @ApiProperty({ type: [TrainingCell] }) modules!: TrainingCell[];
  /** The row of whoever asks: no more time is offered on it. */
  own?: boolean;
}

export class TrainingOutsideRow {
  moduleId!: string;
  title!: string;
  @ApiProperty({ enum: TRAINING_AUDIENCES }) audience!: TrainingAudience;
  /** People who passed it and whose pass counts, in this country. */
  people!: number;
  /** Places (shops, hubs) with at least one such person. */
  places!: number;
  /** Tests taken, passed or not. */
  tests!: number;
}

export class TrainingHardQuestion {
  moduleId!: string;
  title!: string;
  questionId!: string;
  ask!: string;
  asked!: number;
  wrong!: number;
}

export class TrainingModuleHead {
  id!: string;
  title!: string;
  @ApiProperty({ enum: TRAINING_AUDIENCES }) audience!: TrainingAudience;
  /** Staff modules: `everyone`, or the role it is required of. */
  staffRole?: string;
}

export class TrainingBoard {
  country!: string;
  @ApiProperty({ type: [TrainingModuleHead] }) staffModules!: TrainingModuleHead[];
  @ApiProperty({ type: [TrainingStaffRow] }) staff!: TrainingStaffRow[];
  staffTotal!: number;
  @ApiProperty({ type: [TrainingOutsideRow] }) outside!: TrainingOutsideRow[];
  @ApiProperty({ type: [TrainingHardQuestion] }) hard!: TrainingHardQuestion[];
}

export const TRAINING_CHECK_STATES = ['to_check', 'released', 'changed', 'withdrawn'] as const;
export type TrainingCheckState = (typeof TRAINING_CHECK_STATES)[number];

export class TrainingReleaseLine {
  what!: string;
  version!: number;
  by!: string;
  at!: string;
  why?: string;
}

export class TrainingCheckRow {
  id!: string;
  title!: string;
  @ApiProperty({ enum: TRAINING_AUDIENCES }) audience!: TrainingAudience;
  staffRole?: string;
  minutes!: number;
  /** The version written now, and the one released (where one was). */
  version!: number;
  released?: number;
  /** `to_check`: never released; `released`; `changed`: a newer version waits; `withdrawn`. */
  @ApiProperty({ enum: TRAINING_CHECK_STATES }) state!: TrainingCheckState;
  @ApiProperty({ type: [String] }) langs!: string[];
  @ApiPropertyOptional({ type: TrainingPractice }) practice?: TrainingPractice;
  pages!: number;
  scenes!: number;
  questions!: number;
  draw!: number;
  passPercent!: number;
  secondsEach?: number;
  @ApiProperty({ type: [TrainingReleaseLine] }) history!: TrainingReleaseLine[];
}

export class TrainingCheckList {
  @ApiProperty({ type: [TrainingCheckRow] }) items!: TrainingCheckRow[];
}

export class TrainingCheckOption {
  id!: string;
  say!: string;
  /** A scene's choice: what happens next. */
  then?: string;
  /** The right answer of a question; the choice common practice makes in a scene. */
  right!: boolean;
}

export class TrainingCheckItem {
  id!: string;
  /** A scene's situation, or a question as it is asked. */
  ask!: string;
  @ApiProperty({ type: [TrainingCheckOption] }) options!: TrainingCheckOption[];
  /** A scene's rule, or why a question's answer is right. */
  why!: string;
}

/** A module as its checker reads it: every word of it, with the answers. */
export class TrainingCheckView {
  @ApiProperty({ type: TrainingCheckRow }) module!: TrainingCheckRow;
  @ApiProperty({ enum: TRAINING_LANGS }) lang!: TrainingLang;
  summary!: string;
  @ApiProperty({ type: [TrainingPageView] }) pages!: TrainingPageView[];
  @ApiProperty({ type: [TrainingCheckItem] }) scenes!: TrainingCheckItem[];
  @ApiProperty({ type: [TrainingCheckItem] }) questions!: TrainingCheckItem[];
}

export class TrainingStaffDto {
  /** On a laptop the typed name stands in for a sign-in. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/** More time for one member of staff and one lesson: how many days from today, and why. */
export class TrainingTimeDto extends TrainingStaffDto {
  @IsString() @MaxLength(60) moduleId!: string;
  @IsInt() @Min(1) @Max(30) days!: number;
  @IsString() @MaxLength(300) why!: string;
}

export class TrainingWhyDto extends TrainingStaffDto {
  @IsString() @MaxLength(300) why!: string;
}

export class TrainingLangQuery {
  @ApiPropertyOptional({ enum: TRAINING_LANGS }) @IsOptional() @IsIn([...TRAINING_LANGS]) lang?: TrainingLang;
}
