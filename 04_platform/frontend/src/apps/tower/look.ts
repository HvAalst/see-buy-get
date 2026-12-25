import { useEffect, useState } from 'preact/hooks';
import { PALETTE } from '../../shared/palette';

/**
 * 2026-12-25 — THE CONSOLE, LIGHT OR DARK (the owner: "for the staff console, make sure there is a dark modus"). dark.css holds the
 * dark's values and says why the console has one and the phone apps do not. This file decides WHICH look stands, and says so on
 * <html data-look="light|dark">, the one place every sheet reads it from.
 *
 * Three choices, as a desk computer's own settings offer them: as this computer is set (the start), light, dark. "As this computer"
 * follows the computer while the console is open: a screen that turns dark at sunset takes the console with it. Kept on this
 * computer, like the text size and the language: it is how a person reads in the room they sit in, not a fact about their account. A
 * storage that cannot be read (a private window, a full disk) gives "as this computer", never an error.
 */
export type LookChoice = 'auto' | 'light' | 'dark';
export type Look = 'light' | 'dark';

export const LOOK_KEY = 'sbg.console.look';
const EVENT = 'sbg-console-look';
const ASKS_DARK = '(prefers-color-scheme: dark)';

export function readLook(): LookChoice {
  try {
    const kept = localStorage.getItem(LOOK_KEY);
    return kept === 'light' || kept === 'dark' ? kept : 'auto';
  } catch {
    return 'auto';
  }
}

/** Whether this computer is set to dark. A browser that cannot say is taken as light. */
export function computerIsDark(): boolean {
  try {
    return typeof window.matchMedia === 'function' && window.matchMedia(ASKS_DARK).matches;
  } catch {
    return false;
  }
}

/** The look a choice gives on a computer set this way. */
export function lookOf(choice: LookChoice, computerDark: boolean): Look {
  if (choice === 'auto') return computerDark ? 'dark' : 'light';
  return choice;
}

/** Puts the look on the page, and on the browser's own bar around it. */
export function showLook(choice: LookChoice = readLook()): Look {
  const look = lookOf(choice, computerIsDark());
  document.documentElement.dataset.look = look;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', look === 'dark' ? PALETTE.night : '#ffffff');
  return look;
}

export function setLook(choice: LookChoice): void {
  try {
    if (choice === 'auto') localStorage.removeItem(LOOK_KEY);
    else localStorage.setItem(LOOK_KEY, choice);
  } catch {
    // Not kept, but still shown for this visit.
  }
  showLook(choice);
  window.dispatchEvent(new CustomEvent(EVENT, { detail: choice }));
}

/**
 * Called once, before the console is drawn: shows the look, then follows the computer when it changes, and another window of the
 * console when the choice is changed there.
 */
export function startLook(): void {
  showLook();
  try {
    const asks = window.matchMedia(ASKS_DARK);
    const follow = () => showLook();
    if (typeof asks.addEventListener === 'function') asks.addEventListener('change', follow);
    else asks.addListener?.(follow);
  } catch {
    // A browser that cannot tell: the look stays as shown.
  }
  window.addEventListener('storage', (e) => {
    if (e.key !== null && e.key !== LOOK_KEY) return;
    showLook();
    window.dispatchEvent(new CustomEvent(EVENT, { detail: readLook() }));
  });
}

/** The choice now, drawn again when it is changed anywhere in the console. */
export function useLook(): LookChoice {
  const [choice, setChoice] = useState<LookChoice>(readLook);
  useEffect(() => {
    const on = (e: Event) => setChoice(((e as CustomEvent).detail as LookChoice) ?? readLook());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return choice;
}
