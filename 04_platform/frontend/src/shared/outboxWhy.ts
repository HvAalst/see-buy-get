import { toSbgError } from '../lib/sbg';
import { t, type MessageKey } from './i18n';
import { queueableWord, type OutboxItem } from './outbox';
import { refusalWords } from './upload';
import { refusalSentence } from './ui/ErrorNote';

/** What this phone found itself, by the code the queue keeps it under (outbox.ts, status 0). */
const FOUND: Partial<Record<string, MessageKey>> = {
  PHOTO_GONE: 'common.outbox.photoGone',
  PHOTO_NOT_TAKEN: 'common.outbox.photoNotTaken',
};

/** The same, as an older version of the app kept it: an English sentence (before 2026-12-08), said in the reader's language now. */
const KEPT_IN_ENGLISH: Readonly<Record<string, MessageKey>> = {
  'The photo kept on this phone for it is gone. Take it again and do this once more.': 'common.outbox.photoGone',
  'The photo was not taken by the server. Take it again and do this once more.': 'common.outbox.photoNotTaken',
};

/**
 * WHAT A KEPT STEP IS, in the reader's language (2026-12-08): "Parcel shelved", "Bag closed" — found by what it asks of the
 * server (`queueableWord`), so a step an older version kept is named so too. A step no version of this list knows any more
 * is named as it was kept.
 */
export function stepSaid(item: Pick<OutboxItem, 'method' | 'path' | 'label'>): string {
  const word = queueableWord(item.method, item.path);
  return word ? t(word) : item.label;
}

/**
 * WHY A KEPT STEP STOPPED, IN THE READER'S LANGUAGE (2026-12-08; the second review of W1, the owner: "Still many weaknesses,
 * fix them as well"). The queue keeps a refusal as the server answered it (outbox.ts), and it is said here, where it is shown
 * — under the waiting steps, and beside a message or a photo in a chat that did not go: the server's own sentence where it
 * wrote one for the person, in their language where it was made as a phrase, else the app's line for its code
 * (`refusalSentence`). Never the server's English title or "Error 409", as before. What this phone found itself is said in
 * its own words; a photo the step held, refused for its size or its kind, is said as a photo, with the numbers where the
 * server gave them. A reason an older version of the app kept as a sentence is said as it was kept — except its own English
 * for a photo, and its "Error 409", which are said as now.
 *
 * Not in outbox.ts itself: the client the queue wraps imports it, and the refusal's words import the client.
 */
export function whyStuck(item: Pick<OutboxItem, 'refusal' | 'error'>): string {
  const r = item.refusal;
  // This version never keeps both: a sentence beside a refusal was written after it, by an older version of another app on
  // the same phone (every app shares the queue, and each updates on its own) — it is the newer reason, and is said.
  if (r && !item.error?.trim()) {
    const found = r.code ? FOUND[r.code] : undefined;
    if (found) return t(found);
    const error = toSbgError({ ...(r.code ? { code: r.code } : {}), detail: r.detail ?? '', ...(r.params ? { params: r.params } : {}) }, r.status);
    return (r.of === 'photo' ? refusalWords(error, 'photo') : null) ?? refusalSentence(error);
  }
  const kept = item.error?.trim();
  if (!kept) return t('common.outbox.unknown');
  const english = KEPT_IN_ENGLISH[kept];
  if (english) return t(english);
  const bare = /^Error (\d{3})$/.exec(kept);
  return bare ? refusalSentence(toSbgError({}, Number(bare[1]))) : kept;
}
