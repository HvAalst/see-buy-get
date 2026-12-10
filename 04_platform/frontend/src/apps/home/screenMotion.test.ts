// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetLaunchForTests } from '../../shared/launch';
import { setBackStackForTests } from '../../shared/nav';
import { runHomeApp, settle, standInFetch } from './hookHarness';
import { changeScreen, motionOf, type MotionEnv } from './screenMotion';

/*
 * 2026-12-10 — SCREENS SLIDE INSTEAD OF JUMPING (the owner: the front page's native feel, part 2). Where the browser has view
 * transitions the move is made inside one, the way it goes written on the page for the sheet; under reduced motion none is
 * asked for; where there are none the screen simply changes — and the change is made once, whatever the browser does.
 */

function env(over: Partial<MotionEnv> = {}) {
  const timers: Array<() => void> = [];
  const root = { dataset: {} as DOMStringMap };
  const e: MotionEnv = { reduced: false, root, later: (fn) => void timers.push(fn), ...over };
  return { e, root, timers };
}

describe('how a change of screen is shown', () => {
  it('reduced motion first, then a view transition where there is one, else a plain switch', () => {
    const start = () => undefined;
    expect(motionOf({ reduced: true, start })).toBe('still');
    expect(motionOf({ reduced: false, start })).toBe('view');
    expect(motionOf({ reduced: false })).toBe('plain');
  });

  it('under reduced motion no transition is asked for: the screen changes at once', () => {
    const start = vi.fn();
    const { e, root } = env({ reduced: true, start });
    const change = vi.fn();
    expect(changeScreen(change, 'push', () => Promise.resolve(), e)).toBe('still');
    expect(change).toHaveBeenCalledTimes(1);
    expect(start).not.toHaveBeenCalled();
    expect(root.dataset.move).toBeUndefined();
  });

  it('with no view transitions, a plain switch at once', () => {
    const { e } = env();
    const change = vi.fn();
    expect(changeScreen(change, 'pop', () => Promise.resolve(), e)).toBe('plain');
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('with them, the change is made inside the transition, the way written for the sheet, and made once only', async () => {
    let update: (() => Promise<void>) | null = null;
    const start = vi.fn((u: () => Promise<void>) => {
      update = u;
      return { finished: Promise.resolve() };
    });
    const { e, root, timers } = env({ start });
    const change = vi.fn();
    expect(changeScreen(change, 'pop', () => Promise.resolve(), e)).toBe('view');
    // Not yet: the browser holds the old page first, then calls back.
    expect(change).not.toHaveBeenCalled();
    expect(root.dataset.move).toBe('pop');
    await update!();
    expect(change).toHaveBeenCalledTimes(1);
    // The timer that makes a change the browser never asked for finds it made.
    timers.forEach((t) => t());
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('a browser that never calls back still gets its screen changed', () => {
    const { e, timers } = env({ start: () => ({}) });
    const change = vi.fn();
    changeScreen(change, 'push', () => new Promise(() => undefined), e);
    expect(change).not.toHaveBeenCalled();
    timers.forEach((t) => t());
    expect(change).toHaveBeenCalledTimes(1);
  });

  it('the sheet slides only where motion is wanted, in a fifth of a second, and stills it under reduced motion', () => {
    const css = readFileSync('src/apps/home/home.css', 'utf8');
    const wanted = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'));
    expect(wanted).toMatch(/::view-transition-new\(root\) \{\s*animation-duration: 0\.2s;/);
    expect(css).toMatch(/html\[data-move='push'\]::view-transition-new\(root\) \{\s*animation-name: home-come-right;/);
    expect(css).toMatch(/html\[data-move='pop'\]::view-transition-new\(root\) \{\s*animation-name: home-come-left;/);
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*::view-transition-group\(\*\),\s*::view-transition-old\(\*\),\s*::view-transition-new\(\*\) \{\s*animation: none;/);
  });
});

describe('the front door’s moves, in a browser with view transitions', () => {
  let reduced = false;
  // As a browser does: the page as it is held first, the update called a frame later — after a quick answer has come.
  const start = vi.fn((update: () => Promise<void>) => ({ finished: new Promise((frame) => setTimeout(frame, 5)).then(update) }));

  beforeEach(() => {
    reduced = false;
    start.mockClear();
    localStorage.clear();
    resetLaunchForTests();
    setBackStackForTests(null);
    (document as unknown as { startViewTransition?: unknown }).startViewTransition = start;
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: reduced && q.includes('reduce'), media: q, addEventListener: () => undefined, removeEventListener: () => undefined }));
  });
  afterEach(() => {
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
    vi.unstubAllGlobals();
    resetLaunchForTests();
    history.replaceState(null, '', '/');
  });

  it('a screen opened slides in; a quick answer to the call it made is never overwritten by the move', async () => {
    const server = standInFetch([['/reputation', { body: { vendorId: 'v1', shipments: 0 } }]]);
    vi.stubGlobal('fetch', server.fetch);
    const app = await runHomeApp();
    expect(start).not.toHaveBeenCalled();
    await app.act((a) => void a.openStore('v1'));
    await settle();
    expect(start).toHaveBeenCalledTimes(1);
    // The answer came before the frame did; it waited behind the move, and was not undone by it.
    expect(server.asked('/reputation')).toHaveLength(1);
    expect(app.state.screen).toBe('store');
    expect(app.state.reputationState).toBe('ready');
    await app.stop();
  });

  it('under reduced motion, the same move asks for no transition', async () => {
    reduced = true;
    vi.stubGlobal('fetch', standInFetch().fetch);
    const app = await runHomeApp();
    await app.act((a) => a.go('agents'));
    expect(app.state.screen).toBe('agents');
    expect(start).not.toHaveBeenCalled();
    await app.stop();
  });

  it('the first screen, opened from an address, just appears', async () => {
    vi.stubGlobal('fetch', standInFetch().fetch);
    history.replaceState(null, '', '/?go=market');
    const app = await runHomeApp();
    expect(app.state.screen).toBe('market');
    expect(start).not.toHaveBeenCalled();
    await app.stop();
  });
});

describe('from page to page of the site', () => {
  it('the help, a town and the about pages fade across where the browser can — asked for only where motion is wanted', () => {
    const css = readFileSync('src/apps/home/home.css', 'utf8');
    // Asked for once, and only inside the media query that wants motion.
    expect(css.match(/@view-transition/g)).toHaveLength(1);
    expect(css).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*@view-transition \{\s*navigation: auto;\s*\}\s*\}/);
    // Every page of the front door loads this sheet — the help, a town and the about pages are drawn by the same shell.
    expect(readFileSync('src/apps/home/app.tsx', 'utf8')).toMatch(/^import '\.\/home\.css';\r?$/m);
  });
});
