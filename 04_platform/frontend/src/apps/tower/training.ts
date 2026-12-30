import type { components } from '../../lib/sbg';
import type { MessageKey } from '../../shared/i18n';
import type { CtagTone } from '../../shared/ui/ctag';

/**
 * 2026-12-14 — TRAINING, IN THE CONSOLE (screens/TrainingScreen.tsx): what the screen works out, with no screen in it. Which
 * countries a member of staff may read the board of, what a cell of the board says, where a lesson's check stands.
 */
export type BoardView = components['schemas']['TrainingBoard'];
export type BoardCell = components['schemas']['TrainingCell'];
export type BoardStaffRow = components['schemas']['TrainingStaffRow'];
export type BoardHard = components['schemas']['TrainingHardQuestion'];
export type CheckRow = components['schemas']['TrainingCheckRow'];
export type CheckView = components['schemas']['TrainingCheckView'];
export type CheckItem = components['schemas']['TrainingCheckItem'];
export type MyLessonRow = components['schemas']['TrainingModuleRow'];

/** Every country at once, as the server reads it. */
export const EVERY = '*';

/**
 * The countries whose board this member of staff may ask for, the first being the one shown first: the country picked at
 * the top of the console where they work in it, then their own. Somebody who works in every country reads all of them
 * together, and the one they picked.
 */
export function boardCountries(countries: readonly string[] | undefined, picked: string | null): string[] {
  const own = countries?.length ? [...countries] : [EVERY];
  const everywhere = own.includes(EVERY);
  const list = everywhere ? [EVERY, ...own.filter((c) => c !== EVERY)] : own;
  if (picked && (everywhere || own.includes(picked))) return [picked, ...list.filter((c) => c !== picked)];
  return list;
}

/**
 * Does this member of staff work in every country? As the server reads it (staff-countries.ts `holdsEvery`): no list at all,
 * an account from before countries, does; a list without `*` does not.
 */
export function everywhere(countries: readonly string[] | undefined): boolean {
  return !countries || countries.includes(EVERY);
}

export type TrainingView = 'mine' | 'board' | 'check';

/**
 * What the screen offers whom. Everybody: their own lessons. An administrator: who passed, in their countries. To check:
 * only an administrator who works in every country, because a lesson is the same in every country, so that the server
 * refuses anybody else (staff-country-sources.ts); a view that could only answer "not for you" is not offered.
 */
export function trainingViews(admin: boolean, countries: readonly string[] | undefined): TrainingView[] {
  if (!admin) return ['mine'];
  return everywhere(countries) ? ['mine', 'board', 'check'] : ['mine', 'board'];
}

/** What one cell of the board says: where a member of staff stands in one lesson. Words and a tone, never the tone alone. */
export function cellSaid(cell: Pick<BoardCell, 'state' | 'required' | 'pass' | 'dueBy' | 'overdue' | 'gates'>): { key: MessageKey; tone: CtagTone; date?: string } {
  if (cell.state === 'passed' && cell.pass) return { key: 'tower.training.cell.passed', tone: 'ok', date: cell.pass.at };
  // A role's screens (vetting, money) wait for this lesson: said first, because it is what stops their work.
  if (cell.gates) return { key: 'tower.training.cell.gates', tone: 'danger' };
  if (cell.required && cell.overdue && cell.dueBy) return { key: 'tower.training.cell.overdue', tone: 'danger', date: cell.dueBy };
  if (cell.state === 'again') return { key: 'tower.training.cell.again', tone: 'warn', ...(cell.dueBy ? { date: cell.dueBy } : {}) };
  if (cell.required && cell.dueBy) return { key: 'tower.training.cell.due', tone: 'warn', date: cell.dueBy };
  return { key: 'tower.training.cell.open', tone: 'quiet' };
}

/**
 * 2026-12-14 (slice 2) — the lessons an administrator may give a member of staff more time for: asked of them and not passed.
 * Never on their own row (the server refuses it too).
 */
export function owedCells(row: Pick<BoardStaffRow, 'modules' | 'own'>): BoardCell[] {
  if (row.own) return [];
  return row.modules.filter((c) => c.required && c.state !== 'passed');
}

/**
 * The roles whose console screens stay closed until their lesson is passed (the server's `GATED_AREAS`, staff-gate.ts). The
 * console asks about the lessons only of somebody who holds one.
 */
export const GATED_ROLES = ['vetting', 'money'] as const;

/** The titles of one's own lessons that keep screens closed now. */
export function gatedLessons(rows: readonly Pick<MyLessonRow, 'title' | 'gates'>[]): string[] {
  return rows.filter((r) => r.gates).map((r) => r.title);
}

/** How many days of more time can be given: from today, one to thirty (the server's limit). */
export const TIME_DAYS: readonly number[] = [3, 7, 14, 30];

/** Where a lesson's check stands, as a tag. */
export const CHECK_SAID: Record<CheckRow['state'], { key: MessageKey; tone: CtagTone }> = {
  to_check: { key: 'tower.training.check.state.to_check', tone: 'warn' },
  released: { key: 'tower.training.check.state.released', tone: 'ok' },
  changed: { key: 'tower.training.check.state.changed', tone: 'warn' },
  withdrawn: { key: 'tower.training.check.state.withdrawn', tone: 'quiet' },
};

/** Whose lesson it is, in words. */
export const AUDIENCE_SAID: Record<CheckRow['audience'], MessageKey> = {
  shop: 'tower.training.aud.shop',
  hub: 'tower.training.aud.hub',
  driver: 'tower.training.aud.driver',
  fleet: 'tower.training.aud.fleet',
  business: 'tower.training.aud.business',
  store: 'tower.training.aud.store',
  staff: 'tower.training.aud.staff',
};

/** The lessons that wait for an administrator: never released, or changed since. First in the list. */
export function waitingFirst(rows: readonly CheckRow[]): CheckRow[] {
  const waits = (r: CheckRow) => (r.state === 'to_check' || r.state === 'changed' ? 0 : 1);
  return [...rows].sort((a, b) => waits(a) - waits(b));
}

/** How often a question was answered wrong, in whole percent. */
export function wrongPercent(q: Pick<BoardHard, 'asked' | 'wrong'>): number {
  return q.asked > 0 ? Math.round((q.wrong / q.asked) * 100) : 0;
}

/** Where a lesson's practice round opens from the console: the app it is of, as a practice round, in a tab of its own. */
export function practiceLink(row: Pick<CheckRow, 'id' | 'practice'>, frontDoor: string): string | null {
  if (!row.practice || !/^[a-z]{2,12}$/.test(row.practice.app) || !/^[a-z][a-z0-9-]{0,39}$/.test(row.practice.lesson)) return null;
  // `from=console`: the round is in a tab of its own, and closes it at its end (shared/learn/PracticeCoach.tsx).
  return `${frontDoor}${row.practice.app}/?practice=${row.practice.lesson}&of=${encodeURIComponent(row.id)}&from=console`;
}
