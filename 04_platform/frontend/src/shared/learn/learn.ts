import type { components } from '../../lib/sbg';
import type { MessageKey } from '../i18n';
import type { PillTone } from '../ui/Pill';

/**
 * 2026-12-14 — A LESSON, as the app reads it (shared/learn/LearnPlayer.tsx draws it; the server holds its words, its test
 * and who passed). What is worked out here is small and has no screen in it: which part comes next, what a lesson's mark
 * says, how long a clock has left, and the addresses a practice round opens at and comes back to.
 */
export type LessonRow = components['schemas']['TrainingModuleRow'];
export type LessonView = components['schemas']['TrainingModuleView'];
export type LessonScene = components['schemas']['TrainingSceneView'];
export type LessonTest = components['schemas']['TrainingTestView'];
export type LessonPage = components['schemas']['TrainingPageView'];
export type LessonResult = components['schemas']['TrainingResult'];

export type LessonPart = 'read' | 'practice' | 'scenes' | 'test';

/** Which parts of a lesson were walked through on this phone, by whom, and of which version. Never sent anywhere. */
export interface LessonProgress {
  v: number;
  read?: true;
  practice?: true;
  scenes?: true;
}

const KEPT = 'sbg-learn:';

function store(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function readAll(who: string): Record<string, LessonProgress> {
  try {
    const raw = store()?.getItem(KEPT + who);
    const all = raw ? (JSON.parse(raw) as Record<string, LessonProgress>) : {};
    return all && typeof all === 'object' ? all : {};
  } catch {
    return {};
  }
}

/** What this person walked through of a lesson on this phone; nothing once the lesson has a newer version. */
export function progressOf(who: string, row: Pick<LessonRow, 'id' | 'version'>): LessonProgress {
  const kept = readAll(who)[row.id];
  return kept && kept.v === row.version ? kept : { v: row.version };
}

/** A part walked through, kept on this phone. A phone that keeps nothing only forgets which part came next. */
export function markPart(who: string, row: Pick<LessonRow, 'id' | 'version'>, part: 'read' | 'practice' | 'scenes'): LessonProgress {
  const all = readAll(who);
  const next: LessonProgress = { ...progressOf(who, row), [part]: true };
  try {
    store()?.setItem(KEPT + who, JSON.stringify({ ...all, [row.id]: next }));
  } catch {
    /* nothing kept */
  }
  return next;
}

/** Whether this app has the lesson's practice round: it runs on the app's own screens, so only there. */
export function practiceHere(row: Pick<LessonRow, 'practice'>, app: string): string | null {
  return row.practice && row.practice.app === app ? row.practice.lesson : null;
}

/**
 * The part to do next: the lesson's pages first (2026-12-14, the owner: "the actual training material is missing which we
 * need before the test"), then the practice round where this app has it, then the situations, then the test.
 */
export function nextPart(row: Pick<LessonRow, 'practice' | 'scenes' | 'pages'>, progress: LessonProgress, app: string): LessonPart {
  if (row.pages > 0 && !progress.read) return 'read';
  if (practiceHere(row, app) && !progress.practice) return 'practice';
  if (row.scenes > 0 && !progress.scenes) return 'scenes';
  return 'test';
}

/**
 * Whether the test may be started yet: not before the lesson's pages were read on this phone, the first time. Who passed
 * it once, or is asked again, may go straight to it.
 */
export function testWaitsForPages(row: Pick<LessonRow, 'pages' | 'state'>, progress: LessonProgress): boolean {
  return row.pages > 0 && !progress.read && row.state === 'new';
}

/**
 * A step of a page in pieces: what is said, and the app's own names of buttons and screens (written in “…”), which are drawn
 * as the buttons they are; Bulgarian writes them „…“. A step without them is one piece.
 */
export function stepPieces(step: string): Array<{ text: string; button?: true }> {
  const pieces: Array<{ text: string; button?: true }> = [];
  const re = /“([^”]+)”|„([^“]+)“/g;
  let from = 0;
  for (let m = re.exec(step); m; m = re.exec(step)) {
    if (m.index > from) pieces.push({ text: step.slice(from, m.index) });
    pieces.push({ text: m[1] ?? m[2], button: true });
    from = m.index + m[0].length;
  }
  if (from < step.length) pieces.push({ text: step.slice(from) });
  return pieces;
}

/** A lesson's mark, in words and with a tone: never the tone alone. */
export function lessonMark(row: Pick<LessonRow, 'state' | 'open' | 'checking'>): { key: MessageKey; tone: PillTone } {
  if (row.checking) return { key: 'learn.state.checking', tone: 'idle' };
  if (row.state === 'passed') return { key: 'learn.state.passed', tone: 'ok' };
  if (row.state === 'again') return { key: 'learn.state.again', tone: 'warn' };
  return { key: 'learn.state.new', tone: 'info' };
}

/** Whole seconds left until a test's clock runs out; never less than none. */
export function secondsLeft(deadline: string | undefined, now: number): number | null {
  if (!deadline) return null;
  const at = Date.parse(deadline);
  return Number.isFinite(at) ? Math.max(0, Math.ceil((at - now) / 1000)) : null;
}

/** A clock as a clock shows it: 9:05. */
export function clockSaid(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** The questions of a test that have no answer yet. */
export function openQuestions(test: Pick<LessonTest, 'questions'>, answers: Record<string, string>): number {
  return test.questions.filter((q) => !answers[q.id]).length;
}

/* ---------------------------------------------------------------------------------------------- addresses -- */

/** What an example world is told beside its lesson: the country and the money of whoever practises. Never a name. */
export interface PracticeFacts {
  country?: string;
  currency?: string;
}

/** The app's own address, opened as a practice round of one lesson — or, 2026-12-30, of none: a round on its own, for a fleet that waits. */
export function practiceHref(lesson: string, moduleId: string | null, facts: PracticeFacts = {}, pathname: string = globalThis.location?.pathname ?? '/'): string {
  const q = new URLSearchParams({ practice: lesson, ...(moduleId ? { of: moduleId } : {}) });
  if (facts.country && /^[A-Z]{2}$/.test(facts.country)) q.set('country', facts.country);
  if (facts.currency && /^[A-Z]{3}$/.test(facts.currency)) q.set('currency', facts.currency);
  return `${pathname}?${q.toString()}`;
}

/** The app as it is every day, opened at a lesson: where a practice round goes back to. */
export function lessonHref(moduleId: string | null, practised: boolean, pathname: string = globalThis.location?.pathname ?? '/'): string {
  if (!moduleId || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,99}$/.test(moduleId)) return pathname;
  return `${pathname}?lesson=${encodeURIComponent(moduleId)}${practised ? '&practised=1' : ''}`;
}
