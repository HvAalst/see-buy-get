import { startPractice } from '../../../shared/learn/practice-boot';

/**
 * 2026-12-25 — THE BUSINESS APP AS A PRACTICE ROUND (`?practice=loads`; shared/learn/practice-boot.ts says what that is). The
 * owner, 2026-12-25: "We need training for business like how it is integrated in hubs."
 *
 * The FIRST import of this app's entry file, before its words and before anything that reads what the phone keeps: once this
 * has run, the app that follows finds an example business signed in, its reader as the owner, and every call it makes is
 * answered by the lesson's own example world (./world.ts, fetched only now). In the app as it is every day this does nothing at all.
 *
 * It imports nothing of the app, so the names below are written out here; ./practice-runs.test.ts holds them to the app's own
 * (apps/business/api.ts), so a renamed key cannot leave a practice round reading the real business.
 */
export const PRACTICE_BUSINESS_ID = 'ent_practice';
/** The two tokens the app keeps in sessionStorage: the person's, and the one that acts as the business. */
export const PERSON_TOKEN_KEPT_AS = 'sbg:business:person';
export const BUSINESS_TOKEN_KEPT_AS = 'sbg:business:session';
/** The business the person last opened, in localStorage. */
export const LAST_KEPT_AS = 'glos-business-last';

/** The lessons of the Business app that have a practice round: "Sending a load in the country". */
export const BUSINESS_LESSONS = ['loads'] as const;

/**
 * The example sign-in: an example business, its reader as the owner, and tokens that are not a sign-in anywhere. The business is
 * set as the one last opened, so the app goes straight in; no phone number and no person's name is kept.
 */
export function seedBusiness(local: Storage, session: Storage): void {
  local.setItem(LAST_KEPT_AS, PRACTICE_BUSINESS_ID);
  session.setItem(PERSON_TOKEN_KEPT_AS, 'practice');
  session.setItem(BUSINESS_TOKEN_KEPT_AS, 'practice');
}

export const practice = startPractice({
  lessons: BUSINESS_LESSONS,
  seed: seedBusiness,
  world: (lesson, asked) => import('./world').then((m) => m.wordsFirst().then(() => m.businessLesson(lesson, asked))),
});
