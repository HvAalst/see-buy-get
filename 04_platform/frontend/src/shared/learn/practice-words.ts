import { wordsReady } from '../i18n';

/** How long an example world waits for the reader's words before it answers without them, in milliseconds. */
export const WORDS_WAIT_MS = 10_000;

/**
 * 2026-12-30 — THE READER'S WORDS BEFORE THE FIRST ANSWER. An example world names its people in the reader's language ("Driver
 * A"), and an app keeps an answer as it came: a world that answered before the language was here left English names on every
 * screen for the rest of the round. So a round's world is waited for together with its words. With no signal for the words the
 * round goes on in English, and never waits longer than `WORDS_WAIT_MS`.
 */
export function wordsFirst(ready: () => Promise<void> = wordsReady): Promise<void> {
  return new Promise((done) => {
    const timer = setTimeout(done, WORDS_WAIT_MS);
    const go = (): void => {
      clearTimeout(timer);
      done();
    };
    ready().then(go, go);
  });
}
