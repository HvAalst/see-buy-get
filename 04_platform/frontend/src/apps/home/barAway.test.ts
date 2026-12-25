import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { NEAR_TOP, NUDGE, barAfter, type BarSeen } from './barAway';

/*
 * 2026-12-10 — THE TOP BAR MAKES ROOM TO READ (the owner: the front page's native feel, part 2). A pure function of where the
 * page is scrolled, which way it went, and whether something in the bar has the focus — and nothing moves under reduced motion.
 */
const free = { focusIn: false, reduced: false };
const walk = (ys: number[], o = free): BarSeen[] => {
  let seen: BarSeen = { away: false, y: 0 };
  return ys.map((y) => (seen = barAfter(seen, y, o)));
};

describe('the top bar, as the page is scrolled', () => {
  it('slides away reading downwards, and comes back on the way up', () => {
    expect(walk([200, 400, 600, 560]).map((s) => s.away)).toEqual([true, true, true, false]);
  });

  it('at the top, or near it, it is always there', () => {
    expect(walk([600, NEAR_TOP]).map((s) => s.away)).toEqual([true, false]);
    expect(barAfter({ away: true, y: 900 }, 0, free).away).toBe(false);
  });

  it('a thumb’s wobble moves nothing; small moves add up until they count', () => {
    const away: BarSeen = { away: true, y: 800 };
    expect(barAfter(away, 800 - (NUDGE - 1), free)).toBe(away);
    // Three small steps up from where it went away: the first two are kept against the same point, the third reaches it.
    const a = barAfter(away, 795, free);
    const b = barAfter(a, 790, free);
    const c = barAfter(b, 785, free);
    expect([a.away, b.away, c.away]).toEqual([true, true, false]);
  });

  it('never away while something in it has the focus', () => {
    expect(walk([300, 700], { focusIn: true, reduced: false }).map((s) => s.away)).toEqual([false, false]);
  });

  it('under reduced motion it simply stays', () => {
    expect(walk([300, 700, 1200], { focusIn: false, reduced: true }).map((s) => s.away)).toEqual([false, false, false]);
  });

  it('the sheets slide it only where motion is wanted, and the whole bar goes', () => {
    const home = readFileSync('src/apps/home/home.css', 'utf8');
    const pub = readFileSync('src/apps/home/public.css', 'utf8');
    expect(home).toMatch(/\.app--baraway \.topbar \{\s*transform: translateY\(-100%\);/);
    expect(pub).toMatch(/\.pub--baraway \.pub__top \{\s*transform: translateY\(-100%\);/);
    expect(pub).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.pub__top \{\s*transition: transform 0\.2s/);
  });

  it('what is pinned under the bar goes up with it — nothing is read through a gap above the sign-up’s steps', () => {
    const home = readFileSync('src/apps/home/home.css', 'utf8');
    const ui = readFileSync('src/shared/ui/ui.css', 'utf8');
    // Both are pinned one bar’s height down while the bar is there…
    for (const pinned of ['steps--pinned', 'installbar']) expect(ui).toMatch(new RegExp(`\\.${pinned} \\{\\s*position: sticky;\\s*top: calc\\(var\\(--topbar-h\\) \\+ var\\(--sa-t\\)\\);`));
    // …and at the top of the screen while it is away.
    expect(home).toMatch(/\.app--baraway \.steps--pinned,\s*\.app--baraway \.installbar \{\s*top: var\(--sa-t\);/);
  });
});
