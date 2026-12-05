import { useEffect, useRef } from 'preact/hooks';
import { onLaunch } from '../../shared/launch';

/**
 * 2026-12-05 — A NOTICE OPENS THE CONSOLE AT ITS SCREEN: tapped on the computer (the worker opens the console at
 * `?go=<screen>`, and a console opened signed out keeps it until somebody signs in), or "Open" in the bell
 * (shared/launch.ts followLink, no page loaded again). Only a screen this person is offered opens; any other is left
 * where it is, and nothing is said: a notice is never the way to a screen somebody does not reach.
 */
export function useOpenFromLink<S extends string>(offered: readonly S[], go: (screen: S) => void): void {
  // The latest way to go, whichever render it came from; the listener itself changes only with what is offered.
  const latest = useRef(go);
  latest.current = go;
  const offeredHere = offered.join(' ');
  useEffect(
    () =>
      onLaunch('go', (screen) => {
        if (offeredHere.split(' ').includes(screen)) latest.current(screen as S);
      }),
    [offeredHere],
  );
}
