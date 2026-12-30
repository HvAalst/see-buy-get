import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clockSaid, lessonHref, lessonMark, markPart, nextPart, openQuestions, practiceHere, practiceHref, progressOf, secondsLeft, stepPieces, testWaitsForPages } from './learn';
import { MemoryStorage } from './practice-boot';

/*
 * 2026-12-14 — What a lesson works out without a screen: which part comes next, what its mark says, how long a clock has
 * left, and the addresses a practice round opens at and comes back to.
 */

const g = globalThis as unknown as Record<string, unknown>;
const TAKE_IN = { id: 'shop.take-in', version: 3, pages: 0, scenes: 4, practice: { app: 'agent', lesson: 'take-in' } };

describe('a lesson', () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  beforeEach(() => Object.defineProperty(globalThis, 'localStorage', { value: new MemoryStorage(), configurable: true }));
  afterEach(() => {
    if (was) Object.defineProperty(globalThis, 'localStorage', was);
    else delete g.localStorage;
  });

  it('starts with its practice round where this app has it, then the situations, then the test', () => {
    const fresh = progressOf('shop:1', TAKE_IN);
    expect(fresh).toEqual({ v: 3 });
    expect(nextPart(TAKE_IN, fresh, 'agent')).toBe('practice');
    // The round runs on the Shop app's own screens: in the console the same lesson starts at its situations.
    expect(practiceHere(TAKE_IN, 'tower')).toBeNull();
    expect(nextPart(TAKE_IN, fresh, 'tower')).toBe('scenes');
    expect(nextPart(TAKE_IN, { v: 3, practice: true }, 'agent')).toBe('scenes');
    expect(nextPart(TAKE_IN, { v: 3, practice: true, scenes: true }, 'agent')).toBe('test');
    // No round and no situations: the test at once.
    expect(nextPart({ pages: 0, scenes: 0 }, { v: 1 }, 'agent')).toBe('test');
  });

  // 2026-12-14 — the owner: "the actual training material is missing which we need before the test".
  it('starts with its pages, before the practice round, the situations and the test', () => {
    const read = { ...TAKE_IN, pages: 6 };
    expect(nextPart(read, { v: 3 }, 'agent')).toBe('read');
    expect(nextPart(read, { v: 3 }, 'driver')).toBe('read');
    expect(nextPart(read, { v: 3, read: true }, 'agent')).toBe('practice');
    expect(nextPart(read, { v: 3, read: true }, 'driver')).toBe('scenes');
    // Read on this phone is kept, per person, until the lesson changes.
    expect(markPart('shop:1', read, 'read')).toEqual({ v: 3, read: true });
    expect(progressOf('shop:1', read)).toEqual({ v: 3, read: true });
    expect(progressOf('shop:2', read)).toEqual({ v: 3 });
    expect(progressOf('shop:1', { ...read, version: 4 })).toEqual({ v: 4 });
  });

  it('opens its test only once its pages were read, the first time; a pass or a lesson asked again goes straight to it', () => {
    const read = { pages: 6, state: 'new' as const };
    expect(testWaitsForPages(read, { v: 1 })).toBe(true);
    expect(testWaitsForPages(read, { v: 1, read: true })).toBe(false);
    expect(testWaitsForPages({ ...read, state: 'again' }, { v: 1 })).toBe(false);
    expect(testWaitsForPages({ ...read, state: 'passed' }, { v: 1 })).toBe(false);
    expect(testWaitsForPages({ ...read, pages: 0 }, { v: 1 })).toBe(false);
  });

  it('draws the app’s names of buttons in a step as buttons, and says the rest as it is', () => {
    expect(stepPieces('Tap “Scan the seal” and read the number.')).toEqual([{ text: 'Tap ' }, { text: 'Scan the seal', button: true }, { text: ' and read the number.' }]);
    expect(stepPieces('“Receive” then “Hand it over”')).toEqual([{ text: 'Receive', button: true }, { text: ' then ' }, { text: 'Hand it over', button: true }]);
    expect(stepPieces('Докоснете „Приеми“ и претеглете.')).toEqual([{ text: 'Докоснете ' }, { text: 'Приеми', button: true }, { text: ' и претеглете.' }]);
    expect(stepPieces('Nothing to tap.')).toEqual([{ text: 'Nothing to tap.' }]);
    // A quote opened and never closed is words, not a button.
    expect(stepPieces('Tap “Scan')).toEqual([{ text: 'Tap “Scan' }]);
  });

  it('keeps which parts were walked through on this phone, per person, and forgets them at a new version', () => {
    expect(markPart('shop:1', TAKE_IN, 'practice')).toEqual({ v: 3, practice: true });
    expect(markPart('shop:1', TAKE_IN, 'scenes')).toEqual({ v: 3, practice: true, scenes: true });
    expect(progressOf('shop:1', TAKE_IN)).toEqual({ v: 3, practice: true, scenes: true });
    // Somebody else at the same counter starts at the start.
    expect(progressOf('member:7', TAKE_IN)).toEqual({ v: 3 });
    // Another lesson of the same person is its own.
    expect(markPart('shop:1', { id: 'shop.hand-out', version: 1 }, 'scenes')).toEqual({ v: 1, scenes: true });
    expect(progressOf('shop:1', TAKE_IN)).toEqual({ v: 3, practice: true, scenes: true });
    // The lesson changed: what was walked through was the old one.
    expect(progressOf('shop:1', { ...TAKE_IN, version: 4 })).toEqual({ v: 4 });
  });

  it('only forgets which part came next on a phone that keeps nothing', () => {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('storage is off');
      },
    });
    expect(progressOf('shop:1', TAKE_IN)).toEqual({ v: 3 });
    expect(markPart('shop:1', TAKE_IN, 'practice')).toEqual({ v: 3, practice: true });
    expect(progressOf('shop:1', TAKE_IN)).toEqual({ v: 3 });
  });

  it('survives what is kept being something else', () => {
    globalThis.localStorage.setItem('sbg-learn:shop:1', 'not json');
    expect(progressOf('shop:1', TAKE_IN)).toEqual({ v: 3 });
    globalThis.localStorage.setItem('sbg-learn:shop:1', 'null');
    expect(markPart('shop:1', TAKE_IN, 'scenes')).toEqual({ v: 3, scenes: true });
  });

  it('says a lesson’s mark in words, each with its own tone', () => {
    expect(lessonMark({ state: 'new', open: true, checking: false })).toEqual({ key: 'learn.state.new', tone: 'info' });
    expect(lessonMark({ state: 'passed', open: true, checking: false })).toEqual({ key: 'learn.state.passed', tone: 'ok' });
    expect(lessonMark({ state: 'again', open: true, checking: false })).toEqual({ key: 'learn.state.again', tone: 'warn' });
    // Waiting to be checked says so, whatever came before.
    expect(lessonMark({ state: 'passed', open: false, checking: true })).toEqual({ key: 'learn.state.checking', tone: 'idle' });
  });

  it('counts a clock down to none, and shows it as a clock does', () => {
    const now = Date.parse('2026-12-14T10:00:00Z');
    expect(secondsLeft('2026-12-14T10:09:05Z', now)).toBe(545);
    expect(secondsLeft('2026-12-14T10:00:00.400Z', now)).toBe(1);
    expect(secondsLeft('2026-12-14T09:59:00Z', now)).toBe(0);
    expect(secondsLeft(undefined, now)).toBeNull();
    expect(secondsLeft('soon', now)).toBeNull();
    expect(clockSaid(545)).toBe('9:05');
    expect(clockSaid(60)).toBe('1:00');
    expect(clockSaid(7)).toBe('0:07');
    expect(clockSaid(-3)).toBe('0:00');
  });

  it('counts the questions that have no answer yet', () => {
    const test = { questions: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] } as never;
    expect(openQuestions(test, {})).toBe(3);
    expect(openQuestions(test, { a: 'x', c: 'y' })).toBe(1);
    expect(openQuestions(test, { a: 'x', b: '', c: 'y' })).toBe(1);
  });

  it('opens a practice round at the app’s own address, with the country and the money and never a name', () => {
    expect(practiceHref('take-in', 'shop.take-in', { country: 'KE', currency: 'KES' }, '/agent/')).toBe('/agent/?practice=take-in&of=shop.take-in&country=KE&currency=KES');
    expect(practiceHref('take-in', 'shop.take-in', {}, '/agent/')).toBe('/agent/?practice=take-in&of=shop.take-in');
    // 2026-12-30 — a round on its own, with no lesson behind it.
    expect(practiceHref('manager', null, { country: 'UG', currency: 'UGX' }, '/fleet/')).toBe('/fleet/?practice=manager&country=UG&currency=UGX');
    // Anything that is not a country's or a money's code is left out.
    expect(practiceHref('take-in', 'shop.take-in', { country: 'Kenya', currency: 'kes' }, '/agent/')).toBe('/agent/?practice=take-in&of=shop.take-in');
  });

  it('comes back to the lesson, and to the plain app for anything that is not a lesson’s name', () => {
    expect(lessonHref('shop.take-in', true, '/agent/')).toBe('/agent/?lesson=shop.take-in&practised=1');
    expect(lessonHref('shop.take-in', false, '/agent/')).toBe('/agent/?lesson=shop.take-in');
    expect(lessonHref(null, true, '/agent/')).toBe('/agent/');
    expect(lessonHref('', true, '/agent/')).toBe('/agent/');
    expect(lessonHref('x&go=wallet', true, '/agent/')).toBe('/agent/');
    expect(lessonHref('https://elsewhere.test/', true, '/agent/')).toBe('/agent/');
  });
});
