import { useEffect, useState } from 'preact/hooks';

/**
 * 2026-12-20 — THE CONSOLE'S TEXT SIZE, chosen by each person (the owner: "consider if the font and spacing is relaxed enough to look
 * at it for a prolonged period of time"). Standard is the console's own scale (14px text); Larger puts every size two steps up. Kept on
 * this computer, like the language: it is how a person reads, not a fact about their account. A storage that cannot be read (private
 * windows, a full disk) gives Standard and never an error.
 */
export type TextSize = 'standard' | 'larger';

export const TEXT_SIZE_KEY = 'sbg.console.textSize';
const EVENT = 'sbg-console-text-size';

export function readTextSize(): TextSize {
  try {
    return localStorage.getItem(TEXT_SIZE_KEY) === 'larger' ? 'larger' : 'standard';
  } catch {
    return 'standard';
  }
}

export function setTextSize(size: TextSize): void {
  try {
    if (size === 'larger') localStorage.setItem(TEXT_SIZE_KEY, 'larger');
    else localStorage.removeItem(TEXT_SIZE_KEY);
  } catch {
    // Not kept, but still shown for this visit.
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: size }));
}

/** The size now, drawn again when it is changed anywhere in the console. */
export function useTextSize(): TextSize {
  const [size, setSize] = useState<TextSize>(readTextSize);
  useEffect(() => {
    const on = (e: Event) => setSize(((e as CustomEvent).detail as TextSize) ?? readTextSize());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  return size;
}

/** The console's root class for that size. */
export function consClass(size: TextSize): string {
  return size === 'larger' ? 'cons cons--larger' : 'cons';
}
