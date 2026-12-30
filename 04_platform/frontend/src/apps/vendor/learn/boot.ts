import { startPractice } from '../../../shared/learn/practice-boot';

/**
 * 2026-12-30 — THE STORE APP OF SOMEBODY WHO SELLS IN A CHAT, AS A PRACTICE ROUND (`?practice=first-sale`; shared/learn/practice-boot.ts
 * says what that is). The owner: "build the store app as recommended. Also put in the learning curve."
 *
 * The FIRST import of this app's entry file, before its words and before anything that reads what the phone keeps: once this has run,
 * the app that follows finds an example seller signed in, and every call it makes is answered by the lesson's own example world
 * (./world.ts, fetched only now). In the app as it is every day this does nothing at all.
 *
 * It imports nothing of the app, so the names below are written out here; ./practice-runs.test.tsx holds them to the app's own
 * (apps/vendor/seller/api.ts), so a renamed key cannot leave a practice round reading the real seller.
 */
export const PRACTICE_SELLER = 'did:practice:seller';
export const SELLER_KEPT_AS = 'glos-seller-did';
export const SELLER_TOKEN_PREFIX = 'sbg:seller:';

/** The rounds of the Store app: a seller's first sale, from the number they are paid on to goods that come back. */
export const STORE_LESSONS = ['first-sale'] as const;

/** The example sign-in: an example seller, and a token that is not a sign-in anywhere. No phone number is kept. */
export function seedSeller(local: Storage, session: Storage): void {
  local.setItem(SELLER_KEPT_AS, PRACTICE_SELLER);
  session.setItem(SELLER_TOKEN_PREFIX + PRACTICE_SELLER, 'practice');
}

export const practice = startPractice({
  lessons: STORE_LESSONS,
  seed: seedSeller,
  world: (lesson, asked) => import('./world').then((m) => m.wordsFirst().then(() => m.storeLesson(lesson, asked))),
});
