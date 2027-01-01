import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { useBackLayer } from '../nav';
import { useSheetDrag } from './sheetDrag';
import { useKeyboardFit } from './sheetKeyboard';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ComponentChildren;
  /** Set false when a confirmation must be answered by a button, not by a tap-away. */
  dismissible?: boolean;
  /** 2026-11-12 — the whole screen, for a map (the owner: "a full screen slide up sheet"). */
  full?: boolean;
  /**
   * 2026-12-21 — a map from edge to edge (the owner: "make the map full filling the header space with the text search bar
   * in the map like G maps"): the whole screen, no handle and no title on show; the title still names the dialog for a
   * screen reader, and what the sheet holds draws its own way back.
   */
  map?: boolean;
  /**
   * 2026-12-23 — what stays at the top with the title while the rest scrolls under it (the owner, of a chat: "make the title and
   * details sticky"). For a sheet that gets long and is read from its end; one that fits needs none.
   */
  head?: ComponentChildren;
}

/** The sheets open now, the last on top: a key belongs to the top one only. */
const openSheets: object[] = [];

/** Which open sheet a key belongs to. A sheet opened from a sheet (a picker in a filter sheet, a currency over a
 *  load's details) is on top: Escape closes it alone, and the focus stays in it. Both used to answer. */
export const sheetStack = {
  open(me: object): void {
    openSheets.push(me);
  },
  isTop(me: object): boolean {
    return openSheets[openSheets.length - 1] === me;
  },
  close(me: object): void {
    const at = openSheets.indexOf(me);
    if (at >= 0) openSheets.splice(at, 1);
  },
};

/**
 * 2026-12-01 — THE PAGE BEHIND IS HELD STILL ONCE, AND LET GO ONCE (the owner: "the scroll of the truck icon page in the
 * store app is not working").
 *
 * Each sheet remembered what the page's scrolling was when IT opened and put that back when it closed. With two open —
 * a sheet opened from a sheet — the second remembered "held"; if the first then closed first, the page was let go under
 * the second, and when the second closed it put "held" back for good: a page that would not scroll until the app was
 * opened again. So the hold is counted: taken when the first sheet opens, given back when the last one closes, in
 * whatever order they go.
 */
let pageHolds = 0;
let pageWas = '';
export const pageScroll = {
  hold(): void {
    if (pageHolds === 0) {
      pageWas = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    pageHolds += 1;
  },
  release(): void {
    if (pageHolds === 0) return;
    pageHolds -= 1;
    if (pageHolds === 0) document.body.style.overflow = pageWas;
  },
  /** How many sheets hold the page now. */
  held(): number {
    return pageHolds;
  },
};

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * The slide-up sheet: detail and confirmation live here, never in a browser dialog.
 * Bottom-anchored so it lands under the thumb, 22px top corners, a 44x5 grabber that
 * says "this came from below", and a navy-tinted backdrop.
 *
 * Behaviour that makes it a real dialog rather than a floating div: the page behind is
 * scroll-locked, focus moves in and is trapped for the whole lifetime, Escape closes,
 * and focus returns to whatever opened it. The travel animation is CSS, so
 * prefers-reduced-motion (in ui.css) removes the motion without removing the sheet.
 */
export function Sheet({ open, onClose, title, children, dismissible = true, full = false, map = false, head }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreTo = useRef<HTMLElement | null>(null);

  // `onClose` is almost always an inline arrow, so it has a new identity on every parent
  // render. Kept in a ref rather than in the dependency list: otherwise the effect tears
  // down and re-runs whenever the parent re-renders (a busy flag flipping, a countdown
  // ticking), and the teardown's focus-restore would yank focus straight back out of the
  // open sheet mid-interaction.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const backdropRef = useRef<HTMLDivElement>(null);

  // 2026-11-02 — as an app's sheet (the owner: "make it as native as today can be"): the phone's Back closes this
  // sheet alone, the top one first when one is opened over another (shared/nav.ts); and a thumb pulls it down to close
  // it (sheetDrag.ts). One that must be answered is neither closed by Back — nor left by it, the app staying open
  // under it — nor moved by a pull.
  useBackLayer(open, () => onCloseRef.current(), dismissible);
  useSheetDrag(panelRef, backdropRef, open && dismissible, () => onCloseRef.current());
  // 2026-11-19 — above the keyboard while a field in it is typed in (sheetKeyboard.ts; the owner: the keyboard hid its foot).
  useKeyboardFit(panelRef, open);

  useEffect(() => {
    if (!open) return;

    restoreTo.current = document.activeElement as HTMLElement | null;
    const me = {};
    sheetStack.open(me);

    // Scroll-lock the page behind: a sheet that lets the body scroll under it reads as
    // a broken overlay on a phone.
    pageScroll.hold();

    const panel = panelRef.current;
    // Its first control — not an underlined term in its sentences (shared/ui/Abbr.tsx), which a reader would hear first; nor a field
    // marked data-waits, or in a box that is (a chat's, 2026-12-23): the cursor in it brings up the keyboard, over what somebody came to read.
    const first = Array.from(panel?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).find((n) => !n.classList.contains('abbr__term') && !n.closest('[data-waits]'));
    // 2026-12-30 — without scrolling to it: a sheet whose first button stands far down (a code to show, a map under it) opened half-way.
    (first ?? panel)?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      // A sheet opened over this one answers its own keys: Escape closes it alone, and the focus stays in it.
      if (!sheetStack.isTop(me)) return;
      if (e.key === 'Escape' && dismissible) {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
        (n) => n.offsetParent !== null || n === document.activeElement,
      );
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const firstItem = items[0];
      const lastItem = items[items.length - 1];
      if (e.shiftKey && document.activeElement === firstItem) {
        e.preventDefault();
        lastItem.focus();
      } else if (!e.shiftKey && document.activeElement === lastItem) {
        e.preventDefault();
        firstItem.focus();
      }
    };

    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      sheetStack.close(me);
      pageScroll.release();
      restoreTo.current?.focus?.();
    };
  }, [open, dismissible]);

  if (!open) return null;

  const stop = (e: JSX.TargetedMouseEvent<HTMLDivElement>) => e.stopPropagation();

  return (
    <>
      <div
        class="sheet__backdrop"
        ref={backdropRef}
        onClick={dismissible ? onClose : undefined}
        aria-hidden="true"
      />
      <div
        class={map ? 'sheet sheet--full sheet--map' : full ? 'sheet sheet--full' : 'sheet'}
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        onClick={stop}
      >
        {map ? null : head ? (
          <div class="sheet__head">
            <div class="sheet__grab" aria-hidden="true" />
            <h2 class="sheet__title">{title}</h2>
            {head}
          </div>
        ) : (
          <>
            <div class="sheet__grab" aria-hidden="true" />
            <h2 class="sheet__title">{title}</h2>
          </>
        )}
        <div class="sheet__body">{children}</div>
      </div>
    </>
  );
}
