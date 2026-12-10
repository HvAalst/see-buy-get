/**
 * 2026-12-10 — A SCREEN ARRIVES AS AN APP'S DOES, ON THE FRONT PAGE TOO (the owner: the front page's native feel, part 2).
 *
 * Common practice for a web page that feels like an app: where the browser can (`document.startViewTransition`), the page
 * as it was is held on screen while the next one is drawn, then the next slides in over it — from the right going forward,
 * from the left coming back — in a fifth of a second (home.css). The old page stays until the new one is ready, so there
 * is never a white frame between the two. Where the browser cannot, the screen simply changes. And where the phone is set
 * to reduce motion, nothing moves at all: no transition is asked for, and the sheet's own rule stills one that is.
 */

/** Which way a screen comes: forward (from the right) or back (from the left). */
export type Way = 'push' | 'pop';

/** How a change of screen is shown: slid in a view transition, switched plainly, or switched with motion turned off. */
export type Motion = 'view' | 'plain' | 'still';

/** As much of the page as a move needs — a seam, so a test can be the browser. */
export interface MotionEnv {
  /** The phone asks for reduced motion. */
  reduced: boolean;
  /** `document.startViewTransition`, where the browser has it. */
  start?: (update: () => Promise<void>) => { finished?: Promise<unknown> } | unknown;
  /** `<html>`: the way is written on it for the sheet to read (`data-move`). */
  root?: { dataset: DOMStringMap } | null;
  /** A timer: a change the browser never asks for is made anyway. */
  later: (fn: () => void, ms: number) => void;
}

/** How a move is shown here. Reduced motion first: it wins over everything. */
export function motionOf(env: Pick<MotionEnv, 'reduced' | 'start'>): Motion {
  if (env.reduced) return 'still';
  return typeof env.start === 'function' ? 'view' : 'plain';
}

/** How long the new screen may take to be drawn before the transition goes on without it. */
export const DRAWN_WITHIN_MS = 300;

/** The page, as it is in the browser; nothing at all where there is none (the build's prerender, a test). */
export function browserMotion(): MotionEnv {
  const doc = typeof document === 'undefined' ? null : (document as Document & { startViewTransition?: (cb: () => Promise<void>) => { finished?: Promise<unknown> } });
  let reduced = false;
  try {
    reduced = Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    reduced = false;
  }
  const start = doc && typeof doc.startViewTransition === 'function' ? (cb: () => Promise<void>) => doc.startViewTransition!(cb) : undefined;
  return { reduced, start, root: doc?.documentElement ?? null, later: (fn, ms) => void setTimeout(fn, ms) };
}

/**
 * Change the screen (`change`), shown as this page can: inside a view transition that waits for the new screen to be
 * drawn (`drawn`, or DRAWN_WITHIN_MS at most), or at once. The change is made exactly once, whatever the browser does —
 * a transition it skips still calls back, and one it never calls back (a page hidden mid-move) is made by the timer.
 */
export function changeScreen(change: () => void, way: Way, drawn: () => Promise<void>, env: MotionEnv = browserMotion()): Motion {
  const how = motionOf(env);
  if (how !== 'view') {
    change();
    return how;
  }
  let made = false;
  const make = (): Promise<void> => {
    if (made) return Promise.resolve();
    made = true;
    change();
    return Promise.race([drawn(), new Promise<void>((done) => env.later(done, DRAWN_WITHIN_MS))]);
  };
  const root = env.root;
  if (root) root.dataset.move = way;
  try {
    const vt = env.start!(make) as { finished?: Promise<unknown> } | undefined;
    void vt?.finished?.then(
      () => undefined,
      () => undefined,
    ).then(() => {
      if (root && root.dataset.move === way) delete root.dataset.move;
    });
  } catch {
    void make();
  }
  env.later(() => void make(), DRAWN_WITHIN_MS + 100);
  return how;
}
