import { useEffect, useState } from 'preact/hooks';

/** A computer: a mouse, and room for a square code beside the form. A phone is what scans it, and is not shown one. */
const COMPUTER = '(hover: hover) and (pointer: fine) and (min-width: 700px)';

/** Whether this is a computer rather than a phone or a tablet, kept up to date (a window made narrow, a mouse taken away). */
export function useIsComputer(): boolean {
  const read = () => typeof globalThis.matchMedia === 'function' && globalThis.matchMedia(COMPUTER).matches;
  const [is, setIs] = useState(read);
  useEffect(() => {
    if (typeof globalThis.matchMedia !== 'function') return;
    const mq = globalThis.matchMedia(COMPUTER);
    const on = () => setIs(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return is;
}
