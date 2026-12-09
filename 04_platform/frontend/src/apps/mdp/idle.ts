import { useEffect, useRef } from 'preact/hooks';

/*
 * 2026-12-09 — A SHARED PHONE LEFT ALONE (the owner's answer H7: "after 30 minutes without a tap, the phone goes back to 'Who is
 * working?'"). One of the hub's people signed in on the floor, and nobody has tapped or typed on the phone for 30 minutes: they are
 * signed out, and the phone asks who is working, nothing of theirs left on the screen (useMdpApp idleOut).
 *
 * Never while something they sent still waits for its answer (a sort, a bag received, a bag loaded): the phone goes back once it is
 * answered, so nothing sent is cut off half-way. What was half-done on the screen and never sent is put down — the safe choice:
 * nothing of it was written, the parcel stays in the line to sort, the bag waits to be received. Not on a wall board, which nobody
 * taps; not for the hub's own sign-in, kept on the phone behind its lock as before.
 */

/** How long a shared phone may be left alone before it asks who is working. */
export const IDLE_MS = 30 * 60_000;
/** How often the phone looks whether it has been left alone that long. */
export const IDLE_LOOK_MS = 30_000;
/** What counts as a tap: a touch, a click, a key — a hand scanner types its codes, so a scan counts too. */
export const TAP_EVENTS = ['pointerdown', 'keydown', 'touchstart'] as const;

/** Whether the phone goes back now: a person on the floor, no wall board, nothing in flight, and IDLE_MS since the last tap. */
export function idleGoesNow(at: { person: boolean; wall: boolean; inFlight: boolean; lastTap: number; now: number }): boolean {
  return at.person && !at.wall && !at.inFlight && at.now - at.lastTap >= IDLE_MS;
}

/**
 * The phone's watch: the last tap kept, looked at every IDLE_LOOK_MS and as soon as the phone wakes (a phone asleep for an hour goes
 * back the moment it is looked at again). `on`: one of the hub's people is on the floor and no wall board is up.
 */
export function useIdleReturn({ on, inFlight, onIdle }: { on: boolean; inFlight: boolean; onIdle: () => void }): void {
  const lastTap = useRef(Date.now());
  const said = useRef({ on, inFlight, onIdle });
  said.current = { on, inFlight, onIdle };
  // Signed in, or back from a wall board: the 30 minutes start now.
  useEffect(() => {
    if (on) lastTap.current = Date.now();
  }, [on]);
  // Answered after a long wait: counted from the answer, not from the tap that sent it.
  useEffect(() => {
    if (!inFlight) lastTap.current = Math.max(lastTap.current, Date.now() - IDLE_MS + IDLE_LOOK_MS);
  }, [inFlight]);
  useEffect(() => {
    if (!on || typeof window === 'undefined') return;
    const tapped = () => {
      lastTap.current = Date.now();
    };
    const look = () => {
      const now = Date.now();
      if (idleGoesNow({ person: said.current.on, wall: false, inFlight: said.current.inFlight, lastTap: lastTap.current, now })) said.current.onIdle();
    };
    for (const e of TAP_EVENTS) window.addEventListener(e, tapped, { capture: true, passive: true });
    const timer = window.setInterval(look, IDLE_LOOK_MS);
    const woke = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') look();
    };
    document.addEventListener('visibilitychange', woke);
    return () => {
      for (const e of TAP_EVENTS) window.removeEventListener(e, tapped, { capture: true });
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', woke);
    };
  }, [on]);
}
