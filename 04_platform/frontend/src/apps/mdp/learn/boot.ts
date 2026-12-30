import { startPractice } from '../../../shared/learn/practice-boot';

/**
 * 2026-12-15 — THE HUB APP AS A PRACTICE ROUND (`?practice=floor` or `?practice=fees`; shared/learn/practice-boot.ts says what
 * that is). The owner, 2026-12-15: "build the practice round for hub and fleet".
 *
 * The FIRST import of this app's entry file, before its words and before anything that reads what the phone keeps: once this
 * has run, the app that follows finds an example hub signed in as its owner, and every call it makes is answered by the lesson's
 * own example world (./world.ts, fetched only now). In the app as it is every day this does nothing at all.
 *
 * It imports nothing of the app, so the names below are written out here; ./practice-runs.test.ts holds them to the app's own
 * (apps/mdp/api.ts), so a renamed key cannot leave a practice round reading the real hub.
 */
export const PRACTICE_HUB = 'did:sbg:mdp:practice';
export const PRACTICE_HUB_ID = 'mdp_practice';
export const HUB_KEPT_AS = 'glos-mdp-did';
export const HUB_TOKEN_PREFIX = 'sbg:mdp:';

/** The lessons of the Hub app that have a practice round: "Receiving and sending bags on the floor", and "The hub's fees". */
export const HUB_LESSONS = ['floor', 'fees'] as const;

/** The example sign-in: an example hub, as its owner, and a token that is not a sign-in anywhere. */
export function seedHub(local: Storage, session: Storage): void {
  local.setItem(HUB_KEPT_AS, PRACTICE_HUB);
  session.setItem(HUB_TOKEN_PREFIX + PRACTICE_HUB, 'practice');
}

export const practice = startPractice({
  lessons: HUB_LESSONS,
  seed: seedHub,
  world: (lesson, asked) => import('./world').then((m) => m.wordsFirst().then(() => m.hubLesson(lesson, asked))),
});
