import { startPractice } from '../../../shared/learn/practice-boot';

/**
 * 2026-12-15 — THE FLEET APP AS A PRACTICE ROUND (`?practice=manager`; shared/learn/practice-boot.ts says what that is). The
 * owner, 2026-12-15: "build the practice round for hub and fleet".
 *
 * The FIRST import of this app's entry file, before its words and before anything that reads what the computer keeps: once this
 * has run, the app that follows finds an example fleet office signed in, and every call it makes is answered by the lesson's own
 * example world (./world.ts, fetched only now). In the app as it is every day this does nothing at all.
 *
 * It imports nothing of the app, so the names below are written out here; ./practice-runs.test.ts holds them to the app's own
 * (apps/fleet/api.ts), so a renamed key cannot leave a practice round reading the real office. The company's name is not kept:
 * the app then says the fleet's name in the reader's own words ("My fleet").
 */
export const PRACTICE_FLEET = 'did:sbg:fleet:practice';
export const FLEET_KEPT_AS = 'glos-fleet-did';
export const FLEET_TOKEN_PREFIX = 'sbg:fleet:';

/** The lessons of the Fleet app that have a practice round: "Running the fleet office". */
export const FLEET_LESSONS = ['manager'] as const;

/** The example sign-in: an example fleet office, and a token that is not a sign-in anywhere. */
export function seedFleet(local: Storage, session: Storage): void {
  local.setItem(FLEET_KEPT_AS, PRACTICE_FLEET);
  session.setItem(FLEET_TOKEN_PREFIX + PRACTICE_FLEET, 'practice');
}

export const practice = startPractice({
  lessons: FLEET_LESSONS,
  seed: seedFleet,
  world: (lesson, asked) => import('./world').then((m) => m.wordsFirst().then(() => m.fleetLesson(lesson, asked))),
});
