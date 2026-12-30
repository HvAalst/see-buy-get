import { startPractice } from '../../../shared/learn/practice-boot';

/**
 * 2026-12-14 — THE SHOP APP AS A PRACTICE ROUND (`?practice=take-in`; shared/learn/practice-boot.ts says what that is).
 *
 * The FIRST import of this app's entry file, before its words and before anything that reads what the phone keeps: once this
 * has run, the app that follows finds an example shop signed in, and every call it makes is answered by the lesson's own
 * example world (./world.ts, fetched only now). In the app as it is every day this does nothing at all.
 *
 * It imports nothing of the app, so the two names below are written out here; ./boot.test.ts holds them to the app's own
 * (apps/agent/api.ts), so a renamed key cannot leave a practice round reading the real shop.
 */
export const PRACTICE_SHOP = 'did:sbg:pudo:practice';
export const SHOP_KEPT_AS = 'glos-agent-did';
export const SHOP_TOKEN_PREFIX = 'sbg:agent:';

/** The lessons of the Shop app that have a practice round. */
export const SHOP_LESSONS = ['take-in'] as const;

/** The example sign-in: an example shop, and a token that is not a sign-in anywhere (the example world answers whatever it is sent with). */
export function seedShop(local: Storage, session: Storage): void {
  local.setItem(SHOP_KEPT_AS, PRACTICE_SHOP);
  session.setItem(SHOP_TOKEN_PREFIX + PRACTICE_SHOP, 'practice');
}

export const practice = startPractice({
  lessons: SHOP_LESSONS,
  seed: seedShop,
  world: (lesson, asked) => import('./world').then((m) => m.wordsFirst().then(() => m.shopLesson(lesson, asked))),
});
