import { startPractice } from '../../../shared/learn/practice-boot';

/**
 * 2026-12-30 — THE DRIVER APP AS A PRACTICE ROUND (`?practice=first-day`; shared/learn/practice-boot.ts says what that is). A driver their
 * fleet invited meets the app here first, with examples: the owner, "to actualy start using the app".
 *
 * The FIRST import of this app's entry file, before its words and before anything that reads what the phone keeps: once this has run, the
 * app that follows finds an example driver signed in, and every call it makes is answered by the round's own example world (./world.ts,
 * fetched only now). In the app as it is every day this does nothing at all.
 *
 * It imports nothing of the app, so the names below are written out here; ./practice-runs.test.ts holds them to the app's own
 * (apps/driver/storage.ts, apps/driver/api.ts), so a renamed key cannot leave a practice round reading the real driver.
 */
export const PRACTICE_DRIVER = 'did:sbg:driver:practice';
export const DRIVER_KEPT_AS = 'glos-driver-did';
export const DRIVER_TOKEN_PREFIX = 'sbg:driver:';

/** The practice rounds of the Driver app: a first day, from the start of the shift to its end. */
export const DRIVER_LESSONS = ['first-day'] as const;

/** The example sign-in: an example driver, and a token that is not a sign-in anywhere. */
export function seedDriver(local: Storage, session: Storage): void {
  local.setItem(DRIVER_KEPT_AS, PRACTICE_DRIVER);
  session.setItem(DRIVER_TOKEN_PREFIX + PRACTICE_DRIVER, 'practice');
}

export const practice = startPractice({
  lessons: DRIVER_LESSONS,
  seed: seedDriver,
  world: (lesson, asked) => import('./world').then((m) => m.wordsFirst().then(() => m.driverLesson(lesson, asked))),
});
