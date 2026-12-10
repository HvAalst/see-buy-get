import { useEffect, useState } from 'preact/hooks';

/**
 * 2026-12-10 — THE TOP BAR MAKES ROOM TO READ (the owner: the front page's native feel, part 2).
 *
 * As a phone's browser does with its own address bar, and as reading apps do: scrolling down to read, the top bar slides
 * away; a scroll back up, however small a page from the top, brings it back, and at the top it is always there. It never
 * goes while something in it has the focus (a field being typed in, a link reached by keyboard), and on a phone set to
 * reduce motion it simply stays. Small wobbles of a thumb move nothing: the bar answers a movement of NUDGE pixels or more.
 */

/** What the bar did last, and from which scroll position it is measured. */
export interface BarSeen {
  away: boolean;
  y: number;
}

/** Pixels a scroll must travel before the bar answers it. */
export const NUDGE = 12;

/** Above this the bar is always shown: the page is at, or near, its top. */
export const NEAR_TOP = 64;

/** The bar after the page is scrolled to `y`. Pure: the scroll, the focus and the phone's setting say everything. */
export function barAfter(prev: BarSeen, y: number, o: { focusIn: boolean; reduced: boolean }): BarSeen {
  if (o.reduced || o.focusIn || y <= NEAR_TOP) return { away: false, y };
  const moved = y - prev.y;
  if (Math.abs(moved) < NUDGE) return prev;
  return { away: moved > 0, y };
}

/** The top bars this app draws: the public site's and the app screens'. */
const BARS = '.pub__top, .topbar';

function focusInBar(): boolean {
  const el = typeof document === 'undefined' ? null : document.activeElement;
  return Boolean(el && typeof (el as Element).closest === 'function' && (el as Element).closest(BARS));
}

function reducedMotion(): boolean {
  try {
    return Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  } catch {
    return false;
  }
}

/** Whether the top bar is out of the way now. Every new screen starts with it shown. */
export function useBarAway(screen: string): boolean {
  const [away, setAway] = useState(false);
  useEffect(() => {
    setAway(false);
    if (typeof window === 'undefined') return;
    let seen: BarSeen = { away: false, y: window.scrollY };
    const look = () => {
      seen = barAfter(seen, window.scrollY, { focusIn: focusInBar(), reduced: reducedMotion() });
      setAway(seen.away);
    };
    window.addEventListener('scroll', look, { passive: true });
    document.addEventListener('focusin', look);
    return () => {
      window.removeEventListener('scroll', look);
      document.removeEventListener('focusin', look);
    };
  }, [screen]);
  return away;
}
