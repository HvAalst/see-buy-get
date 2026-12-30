import { describe, expect, it } from 'vitest';
import { AUDIENCE_SAID, CHECK_SAID, EVERY, GATED_ROLES, TIME_DAYS, boardCountries, cellSaid, everywhere, gatedLessons, owedCells, practiceLink, trainingViews, waitingFirst, wrongPercent, type BoardCell, type CheckRow } from './training';
import { lessonAsked } from '../../shared/learn/practice-boot';

/*
 * 2026-12-14 — TRAINING IN THE CONSOLE, what the screen works out: whose board a member of staff may read, what a cell says,
 * which lessons wait for an administrator, and where a lesson's practice round opens.
 */

describe('the board’s countries', () => {
  it('are the member of staff’s own, the one picked at the top of the console first', () => {
    expect(boardCountries(['KE', 'ET'], null)).toEqual(['KE', 'ET']);
    expect(boardCountries(['KE', 'ET'], 'ET')).toEqual(['ET', 'KE']);
    // A country they do not work in is not asked for, whatever is picked.
    expect(boardCountries(['KE', 'ET'], 'NL')).toEqual(['KE', 'ET']);
  });

  it('are every country together for somebody who works in all of them, and the one they picked', () => {
    expect(boardCountries(undefined, null)).toEqual([EVERY]);
    expect(boardCountries([], null)).toEqual([EVERY]);
    expect(boardCountries([EVERY], 'KE')).toEqual(['KE', EVERY]);
    expect(boardCountries([EVERY, 'KE'], null)).toEqual([EVERY, 'KE']);
  });
});

describe('what the screen offers', () => {
  it('is their own lessons for everybody, and who passed for an administrator', () => {
    expect(trainingViews(false, ['*'])).toEqual(['mine']);
    expect(trainingViews(false, undefined)).toEqual(['mine']);
    expect(trainingViews(true, ['KE'])).toEqual(['mine', 'board']);
  });

  it('is the lessons to check only for an administrator who works in every country, as the server reads it', () => {
    expect(trainingViews(true, ['*'])).toEqual(['mine', 'board', 'check']);
    // No list at all is an account from before countries: every country.
    expect(trainingViews(true, undefined)).toEqual(['mine', 'board', 'check']);
    expect(everywhere(undefined)).toBe(true);
    // A list that names countries, however many, is not every country; an empty one is none.
    expect(trainingViews(true, ['KE', 'ET', 'NL', 'BG'])).toEqual(['mine', 'board']);
    expect(everywhere([])).toBe(false);
    expect(trainingViews(true, [])).toEqual(['mine', 'board']);
  });
});

describe('a cell of the board', () => {
  const cell = (over: Record<string, unknown>) => ({ state: 'new', required: false, overdue: false, ...over }) as never;

  it('says where a member of staff stands in a lesson, in words with a tone', () => {
    expect(cellSaid(cell({ state: 'passed', pass: { at: '2026-12-01T09:00:00Z', version: 1, score: 9, of: 10 } }))).toEqual({ key: 'tower.training.cell.passed', tone: 'ok', date: '2026-12-01T09:00:00Z' });
    expect(cellSaid(cell({ required: true, dueBy: '2026-12-28T00:00:00Z' }))).toEqual({ key: 'tower.training.cell.due', tone: 'warn', date: '2026-12-28T00:00:00Z' });
    expect(cellSaid(cell({ required: true, overdue: true, dueBy: '2026-12-01T00:00:00Z' }))).toEqual({ key: 'tower.training.cell.overdue', tone: 'danger', date: '2026-12-01T00:00:00Z' });
    expect(cellSaid(cell({ state: 'again' }))).toEqual({ key: 'tower.training.cell.again', tone: 'warn' });
    expect(cellSaid(cell({ state: 'again', dueBy: '2026-12-28T00:00:00Z' }))).toEqual({ key: 'tower.training.cell.again', tone: 'warn', date: '2026-12-28T00:00:00Z' });
    expect(cellSaid(cell({}))).toEqual({ key: 'tower.training.cell.open', tone: 'quiet' });
  });

  it('says late before asked again, and passed only with a pass', () => {
    expect(cellSaid(cell({ state: 'again', required: true, overdue: true, dueBy: '2026-12-01T00:00:00Z' })).key).toBe('tower.training.cell.overdue');
    // A lesson not asked of them is never late.
    expect(cellSaid(cell({ required: false, overdue: true, dueBy: '2026-12-01T00:00:00Z' })).key).toBe('tower.training.cell.open');
    expect(cellSaid(cell({ state: 'passed' })).key).toBe('tower.training.cell.open');
  });
});

describe('the lessons to check', () => {
  const row = (id: string, state: CheckRow['state'], practice?: { app: string; lesson: string }) => ({ id, state, ...(practice ? { practice } : {}) }) as CheckRow;

  it('put what waits for an administrator first, in the order given', () => {
    const rows = [row('a', 'released'), row('b', 'to_check'), row('c', 'withdrawn'), row('d', 'changed'), row('e', 'released')];
    expect(waitingFirst(rows).map((r) => r.id)).toEqual(['b', 'd', 'a', 'c', 'e']);
    expect(rows.map((r) => r.id)).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('have a tag in words for every state, and a word for every audience', () => {
    expect(Object.keys(CHECK_SAID).sort()).toEqual(['changed', 'released', 'to_check', 'withdrawn']);
    expect(new Set(Object.values(CHECK_SAID).map((s) => s.key)).size).toBe(4);
    expect(Object.keys(AUDIENCE_SAID).sort()).toEqual(['business', 'driver', 'fleet', 'hub', 'shop', 'staff', 'store']);
  });

  it('say how often a question went wrong, in whole percent', () => {
    expect(wrongPercent({ asked: 8, wrong: 3 })).toBe(38);
    expect(wrongPercent({ asked: 3, wrong: 3 })).toBe(100);
    expect(wrongPercent({ asked: 0, wrong: 0 })).toBe(0);
  });

  it('open a lesson’s practice round in the app it is of, as one that closes its own tab', () => {
    const link = practiceLink(row('shop.take-in', 'to_check', { app: 'agent', lesson: 'take-in' }), 'https://seebuyget.com/');
    expect(link).toBe('https://seebuyget.com/agent/?practice=take-in&of=shop.take-in&from=console');
    // The app reads the same lesson out of it.
    expect(lessonAsked(new URL(link!).search)).toBe('take-in');
    expect(new URL(link!).searchParams.get('of')).toBe('shop.take-in');
    expect(practiceLink(row('staff.everyone', 'released'), 'https://seebuyget.com/')).toBeNull();
    // Nothing that is not an app's and a lesson's own name becomes part of an address.
    expect(practiceLink(row('x', 'to_check', { app: '../tower', lesson: 'take-in' }), 'https://seebuyget.com/')).toBeNull();
    expect(practiceLink(row('x', 'to_check', { app: 'agent', lesson: 'take-in&go=wallet' }), 'https://seebuyget.com/')).toBeNull();
    expect(practiceLink(row('a b&c', 'to_check', { app: 'agent', lesson: 'take-in' }), '/')).toBe('/agent/?practice=take-in&of=a%20b%26c&from=console');
    // The Hub app's and the Fleet app's rounds (2026-12-15) open where those apps are served.
    expect(practiceLink(row('hub.floor', 'to_check', { app: 'mdp', lesson: 'floor' }), '/')).toBe('/mdp/?practice=floor&of=hub.floor&from=console');
    expect(practiceLink(row('fleet.manager', 'to_check', { app: 'fleet', lesson: 'manager' }), '/')).toBe('/fleet/?practice=manager&of=fleet.manager&from=console');
  });
});

describe('a role’s screens, and more time (slice 2)', () => {
  const cell = (over: Partial<BoardCell>): BoardCell => ({ moduleId: 'staff.vetting', state: 'new', required: true, tests: 0, ...over }) as BoardCell;

  it('says first that a lesson keeps screens closed, in words, and passed still wins', () => {
    expect(cellSaid(cell({ gates: true, overdue: true, dueBy: '2026-12-01T00:00:00.000Z' }))).toEqual({ key: 'tower.training.cell.gates', tone: 'danger' });
    expect(cellSaid(cell({ state: 'passed', pass: { at: '2026-12-02T00:00:00.000Z', right: 9, of: 10, version: 1 } as BoardCell['pass'] })).key).toBe('tower.training.cell.passed');
  });

  it('offers more time only for lessons asked and not passed, and never on one’s own row', () => {
    const modules = [cell({ moduleId: 'a' }), cell({ moduleId: 'b', state: 'passed' }), cell({ moduleId: 'c', required: false }), cell({ moduleId: 'd', state: 'again' })];
    expect(owedCells({ modules }).map((c) => c.moduleId)).toEqual(['a', 'd']);
    expect(owedCells({ modules, own: true })).toEqual([]);
    // From one to thirty days, as the server takes them.
    expect(TIME_DAYS.every((n) => n >= 1 && n <= 30)).toBe(true);
  });

  it('names the lessons that keep one’s own screens closed, for the roles that wait for one', () => {
    expect(gatedLessons([{ title: 'Vetting', gates: true }, { title: 'Money' }, { title: 'Support', gates: false }])).toEqual(['Vetting']);
    expect([...GATED_ROLES]).toEqual(['vetting', 'money']);
  });
});
