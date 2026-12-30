import { startPractice } from '../../../shared/learn/practice-boot';

/**
 * 2026-12-29 — THE PARTNER APP AS A PRACTICE ROUND (`?practice=carrier` or `?practice=partner`; shared/learn/practice-boot.ts says
 * what that is). The owner, 2026-12-29: "as developer I can't see how it behaves because I don't have the right papers." Our staff
 * open it from the console and go the whole way a partner goes, from the invitation on, with nobody's papers and nobody's money.
 *
 * The FIRST import of this app's entry file, before its words and before anything that reads what the phone keeps: once this has
 * run, every call the app makes is answered by the lesson's own example world (./world.ts, fetched only now). In the app as it is
 * every day this does nothing at all.
 *
 * It imports nothing of the app, so the name below is written out here; ./practice-runs.test.ts holds it to the app's own
 * (apps/partner/api.ts), so a renamed key cannot leave a practice round reading the real partner.
 */
export const PRACTICE_PARTNER_ID = 'ent_practice';
/** The person's token, in sessionStorage. The partner's own is made by the round itself, once the invitation is answered. */
export const PERSON_TOKEN_KEPT_AS = 'sbg:partner:person';

/** A carrier that sells its own trips, where we only match; and a partner that does the work for companies of ours. */
export const PARTNER_LESSONS = ['carrier', 'partner'] as const;

/**
 * The example sign-in: somebody with a phone and a PIN who is in no partner company yet, so the round opens where a partner's own
 * people begin, on the invitation. The token is not a sign-in anywhere; no phone number and no person's name is kept.
 */
export function seedPartner(_local: Storage, session: Storage): void {
  session.setItem(PERSON_TOKEN_KEPT_AS, 'practice');
}

export const practice = startPractice({
  lessons: PARTNER_LESSONS,
  seed: seedPartner,
  world: (lesson, asked) => import('./world').then((m) => m.wordsFirst().then(() => m.partnerLesson(lesson, asked))),
});
