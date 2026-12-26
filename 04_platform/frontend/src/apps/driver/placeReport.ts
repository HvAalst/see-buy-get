import { useEffect, useRef, useState } from 'preact/hooks';
import { askEvery, canLocate, currentPosition, readingSaid, watchPosition } from '../../shared/position';
import type { GeoPoint } from '../../shared/geo';
import { useWakeLock } from '../../shared/wakeLock';
import type { DriverClient } from './api';

/*
 * WHERE THE DRIVER IS, SENT WHILE THEIR SHIFT LASTS and never a moment longer: the watch is released the instant the shift ends or the
 * app closes. A driver on shift is the one person whose position is operational. A refusal is a normal outcome: they can still name a
 * place and still find work.
 *
 * 2026-12-26 — AND WHAT THE OFFICE'S LIVE MAP NEEDS (the owner: "a screen where the vehicle/driver is at realtime when they have
 * connections"). With the place: the speed, the direction, how sure the phone was and how long ago it took the reading. While the office
 * is looking at its map the server says so with each answer, and the phone reports every few seconds until it looks away. And what the
 * app is doing: in front, put away, or refused the phone's location — a page of the web gets no position once another app is over it,
 * and the office is told that, rather than left to think the driver has no signal.
 */

/** A phone standing still may call no watch at all: asked this often, a vehicle parked for an hour is heard standing there. */
export const ASK_EVERY_MS = 4 * 60_000;
/** While the office looks at its map. */
export const LOOKED_ASK_MS = 30_000;
const LOOKED = { minMs: 10_000, minKm: 0.03 };
/** Said at least this often while the app is in front: "I am here", where no position said it already. */
export const HERE_EVERY_MS = 60_000;
/** On the move within this long: the screen stays on, since a phone that sleeps sends nothing. */
export const MOVED_MS = 10 * 60_000;

/** How often the app checks whether it should say that it is here. */
const CHECK_MS = 20_000;

export function usePlaceReport<A>({ client, did, active, everyMinute, onPlace, onAnswer }: {
  client: DriverClient | null;
  did: string | null;
  /** On a shift. */
  active: boolean;
  /** The run is watched for RO e-Transport: a position every minute, whoever looks (2026-11-24). */
  everyMinute: boolean;
  /** A place the phone gave, before it is sent: signal or not. */
  onPlace: (p: GeoPoint) => void;
  /** What the server answered to it. */
  onAnswer: (said: A | null) => void;
}): void {
  const [looked, setLooked] = useState(false);
  const [moving, setMoving] = useState(false);
  /** Location allowed after it was refused: the phone's watch ended with the refusal, and is started again. */
  const [allowed, setAllowed] = useState(0);
  const refused = useRef(false);
  const lastSaid = useRef(0);
  const movedAt = useRef(0);
  const to = useRef({ onPlace, onAnswer });
  to.current = { onPlace, onAnswer };
  useWakeLock(active && moving);

  useEffect(() => {
    if (!client || !did || !active) return;
    let over = false;
    const send = (p: GeoPoint) => {
      if (refused.current) setAllowed((n) => n + 1);
      refused.current = false;
      lastSaid.current = Date.now();
      const reading = readingSaid();
      if ((reading.speedKmh ?? 0) >= MOVING_KMH) movedAt.current = Date.now();
      setMoving(Date.now() - movedAt.current < MOVED_MS);
      to.current.onPlace(p);
      void client.api.locate(did, { ...p, ...reading }).then((r) => {
        if (over || r.error) return;
        const said = r.data as unknown as (A & { looking?: boolean }) | null;
        setLooked(Boolean(said?.looking));
        to.current.onAnswer(said);
      });
    };
    const say = (app: 'open' | 'away' | 'no_location') => {
      lastSaid.current = Date.now();
      return client.api.ping(did, app).then((r) => {
        if (!over && app === 'open' && !r.error) setLooked(Boolean((r.data as unknown as { looking?: boolean } | null)?.looking));
      });
    };
    const noLocation = () => {
      if (refused.current) return;
      refused.current = true;
      void say('no_location');
    };
    if (!canLocate()) noLocation();
    const stop = watchPosition(send, { ...(looked ? LOOKED : {}), onRefused: noLocation });
    // 2026-11-24 — every minute in Romania or near it: ANAF wants positions at most 2 minutes apart.
    const stopAsking = askEvery(send, looked ? LOOKED_ASK_MS : everyMinute ? 60_000 : ASK_EVERY_MS);
    const inFront = () => document.visibilityState !== 'hidden';
    const here = setInterval(() => {
      if (inFront() && Date.now() - lastSaid.current >= HERE_EVERY_MS) void say(refused.current ? 'no_location' : 'open');
      if (Date.now() - movedAt.current >= MOVED_MS) setMoving(false);
    }, CHECK_MS);
    // Put away: said as it goes. Back, or with signal again: where the vehicle is now, without waiting for the next turn.
    const back = () => {
      if (!inFront()) return;
      void currentPosition().then((p) => {
        if (over) return;
        if (p) send(p);
        else void say(refused.current ? 'no_location' : 'open');
      });
    };
    const turned = () => (inFront() ? back() : void say('away'));
    document.addEventListener('visibilitychange', turned);
    window.addEventListener('online', back);
    return () => {
      over = true;
      stop();
      stopAsking();
      clearInterval(here);
      document.removeEventListener('visibilitychange', turned);
      window.removeEventListener('online', back);
    };
  }, [client, did, active, everyMinute, looked, allowed]);

  useEffect(() => {
    if (active) return;
    setLooked(false);
    setMoving(false);
  }, [active]);
}

/** Faster than a walk. */
const MOVING_KMH = 11;
