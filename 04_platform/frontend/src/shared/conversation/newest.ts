import { useCallback, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { RefObject } from 'preact';

/**
 * 2026-12-23 — A LONG CHAT IS READ FROM ITS END (the owner: "make the title and details sticky … in case the text messages get
 * extended"). What every chat does, and what a sheet that scrolls as a page did not:
 *
 *  - it opens at the newest message, just above the field;
 *  - it stays there while messages arrive, a photo card is drawn, the field grows or the keyboard comes up;
 *  - somebody who has scrolled up to read is left where they are: what arrives is counted, and one tap goes down to it;
 *  - your own message always takes you to it.
 */

/** This close to the end is at the end: a hair of a finger's travel is not reading back. In pixels. */
export const NEAR = 80;
/** The air kept between the newest message and what is written under it. Less than the sheet's own gap, so that nothing moves where all fits. */
const AIR = 8;

export interface Edges {
  top: number;
  bottom: number;
}

/**
 * How far the sheet must scroll to show the newest message whole and, under it, where a message is written. The foot is stuck to
 * the sheet's lower edge or standing after the messages; one taller than what is seen (a photo being filed) is shown from its top.
 */
export function hiddenBelow(log: Edges, foot: Edges, panel: Edges, headBottom: number): number {
  const newest = log.bottom + AIR - Math.min(foot.top, panel.bottom);
  const writing = Math.min(foot.bottom - panel.bottom, foot.top - headBottom);
  return Math.max(0, Math.round(newest), Math.round(writing));
}

export function useNewest({ id, count, mine, logRef, footRef }: { id: string | null; count: number; mine: number; logRef: RefObject<HTMLElement>; footRef: RefObject<HTMLElement> }): {
  /** Scrolled up, away from the newest message. */
  away: boolean;
  /** What arrived below while away. */
  unseen: number;
  toNewest: () => void;
} {
  const atEnd = useRef(true);
  const had = useRef({ count: 0, mine: 0 });
  const [away, setAway] = useState(false);
  const [unseen, setUnseen] = useState(0);

  const hidden = useCallback((): { panel: HTMLElement; by: number } | null => {
    const log = logRef.current;
    const foot = footRef.current;
    const panel = log?.closest<HTMLElement>('.sheet');
    if (!log || !foot || !panel) return null;
    const box = panel.getBoundingClientRect();
    const head = panel.querySelector('.sheet__head')?.getBoundingClientRect().bottom ?? box.top;
    return { panel, by: hiddenBelow(log.getBoundingClientRect(), foot.getBoundingClientRect(), box, head) };
  }, [logRef, footRef]);

  const toNewest = useCallback(() => {
    const now = hidden();
    if (now && now.by > 0) now.panel.scrollTop += now.by;
    atEnd.current = true;
    setAway(false);
    setUnseen(0);
  }, [hidden]);

  // Another chat opens at its own end, and is followed from there.
  useLayoutEffect(() => {
    atEnd.current = true;
    setAway(false);
    setUnseen(0);
    const now = hidden();
    if (!id || !now) return undefined;
    const { panel } = now;
    const onScroll = () => {
      const near = (hidden()?.by ?? 0) <= NEAR;
      atEnd.current = near;
      setAway(!near);
      if (near) setUnseen(0);
    };
    panel.addEventListener('scroll', onScroll, { passive: true });
    // The keyboard makes the sheet shorter, a line more makes the field taller, a picture makes a card taller: still at the end.
    const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => void (atEnd.current && toNewest()));
    for (const part of [panel, panel.querySelector('.sheet__head'), logRef.current, footRef.current]) if (part) sizes?.observe(part);
    return () => {
      panel.removeEventListener('scroll', onScroll);
      sizes?.disconnect();
    };
  }, [id]);

  useLayoutEffect(() => {
    const more = count - had.current.count;
    const said = mine > had.current.mine;
    had.current = { count, mine };
    if (atEnd.current || said) toNewest();
    else if (more > 0) setUnseen((n) => n + more);
  }, [count, mine]);

  return { away, unseen, toNewest };
}
