import { faultSeen, waitFor } from './steps';

/**
 * 2026-12-27 — AN ERROR IN OUR OWN CODE, COUNTED (slice 5 of analytics.html). A screen that stops reaches no server: the tests were all well, and the
 * person it stopped for writes to nobody. So the app says that it happened, what kind of error it was, and where in our own files: `TypeError`,
 * `driver:1:20345`. `npm run fault -- driver driver:1:20345` says which line of ours that is.
 *
 * NEVER THE MESSAGE. "Cannot read … of Amina Otieno" is how a name leaves a phone. Never the address of the page either: it can hold a parcel's code.
 *
 * ONLY OURS. A browser's own extensions, and what a messaging app puts into a page it opens, fail in our page too: what does not begin in a file of
 * ours is not counted.
 */

/** A part of the app that did not come: the connection fell away, or a release replaced it. */
const NOT_LOADED = /dynamically imported module|importing a module script failed|unable to preload css/i;
/** A request without signal, that a screen did not catch: the lack of signal is counted where it stopped somebody. */
const NO_SIGNAL = /failed to fetch|load failed|networkerror/i;
/** Every place named in a stack, first the one it happened at: `https://seebuyget.com/driver/assets/driver-PZsKXbKA.js:1:20345`. */
const FRAME = /([a-z][a-z-]*:\/\/[^\s()]*?):(\d+):(\d+)/i;
/** A file of ours as it is built: the name, and the mark of eight that changes with it. */
const OURS = /\/assets\/([^/?#]+)-[\w-]{8}\.js$/;

/** What was counted already: one error can come by two ways (a screen that stopped, and a part of it that did not come). */
let known = new WeakSet<object>();

/** Its place in our own files; nothing where a stack names none at all; null where it began in a file that is not ours. */
export function placeOf(stack: string | undefined): string | undefined | null {
  if (!stack?.trim()) return undefined;
  const frame = FRAME.exec(stack);
  const file = frame && OURS.exec(frame[1]);
  return file ? `${file[1].replace(/[^\w-]/g, '-').slice(0, 40)}:${frame[2]}:${frame[3]}` : null;
}

/** An error, counted once: from the window (startFaults) or from a screen that stopped (ui/Safe.tsx). */
export function countFault(e: unknown): void {
  if (!e || typeof e !== 'object' || known.has(e)) return;
  known.add(e);
  const { name, message, stack } = e as { name?: unknown; message?: unknown; stack?: unknown };
  const words = String(message ?? '');
  if (NOT_LOADED.test(words)) return faultSeen('NotLoaded');
  if (typeof name !== 'string' || !/^[A-Z][A-Za-z]{2,30}$/.test(name) || name === 'AbortError' || NO_SIGNAL.test(words)) return;
  const at = placeOf(typeof stack === 'string' ? stack : undefined);
  if (at !== null) faultSeen(name, at);
}

/** Once, as an app opens (lib/sbg/client.ts countSteps), and before it is drawn: what fails while it opens is counted too, and how long opening took. */
export function startFaults(): void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
  window.addEventListener('error', (e) => countFault(e.error));
  window.addEventListener('unhandledrejection', (e) => countFault(e.reason));
  // Vite's own word that a part of the app did not come: also where the screen that asked for it caught it.
  window.addEventListener('vite:preloadError', (e) => countFault((e as Event & { payload?: unknown }).payload));
  if (typeof requestAnimationFrame !== 'function') return;
  // From when the page was asked for to when its first screen stands: the first frame is about to be drawn, the second comes after it was.
  const opened = waitFor('open', 0);
  requestAnimationFrame(() => requestAnimationFrame(() => opened()));
}

/** For a test: as when the app was just opened. */
export function forgetFaults(): void {
  known = new WeakSet();
}
