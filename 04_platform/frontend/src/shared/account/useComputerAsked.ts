import { useEffect, useState } from 'preact/hooks';
import { onLaunch } from '../launch';

/*
 * 2026-12-26 — A COMPUTER'S CODE, SCANNED WITH THE PHONE'S OWN CAMERA (`/business/?computer=K7M2P9QX`, shared/launch.ts): kept until the
 * person is signed in on this phone, then Settings opens on "Connect a computer" with the code filled in.
 *
 * One code for the whole app, whoever listens: a store's Settings open from its menu, or — a store with no person behind it — from
 * the app itself, and only one of the two is there to open.
 */
let held: string | null = null;
const lookers = new Set<(code: string | null) => void>();
const put = (code: string | null): void => {
  held = code;
  lookers.forEach((look) => look(code));
};

/** `open` opens Settings on it once `ready`; `done` lets the code go. */
export function useComputerAsked(open: () => void, ready: boolean): { code: string | null; done: () => void } {
  const [code, setCode] = useState<string | null>(held);
  useEffect(() => {
    lookers.add(setCode);
    const off = onLaunch('computer', put);
    setCode(held);
    return () => {
      off();
      lookers.delete(setCode);
    };
  }, []);
  useEffect(() => {
    if (code && ready) open();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, ready]);
  return { code, done: () => put(null) };
}
