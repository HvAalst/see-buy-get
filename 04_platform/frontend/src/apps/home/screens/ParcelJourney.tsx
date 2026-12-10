import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../../../shared/ui';
import { useT, type MessageKey } from '../../../shared/i18n';
import { JOURNEY_STOPS, STOP_ICON, STOP_MS, stopByKey, stopNearest } from '../journeySteps';
import '../journey.css';

/**
 * 2026-12-10 — ONE PARCEL'S JOURNEY, AS AN ANIMATION (the owner: "Instead of it I would have an interactive animation").
 * Fetched near the screen, never in the first download (WelcomeScreen.tsx, check-start.mjs). An illustration of how it
 * works, and it says so: one example parcel, invented names in one country, no live data and no position.
 *
 *  - It plays once, the first time it is in view: the parcel goes from stop to stop, the route behind it drawn solid.
 *  - Then it is the visitor's: tap any stop, drag along the route, or move with the arrow keys; Home and End go to the
 *    ends. Round 14 — a finger's scroll is never trapped: a finger drags only from a stop's circle, and a swipe that starts
 *    on a name scrolls the page (a tap on it still chooses the stop); a mouse or a pen drags from anywhere on a stop's row.
 *  - It says how (round 13): "Tap a stop, or slide along the route" — and where nothing moves, only "Tap a stop".
 *  - Each stop says what the tracking shows there (the time, the photo, the seal, the code — the example lines) and who did
 *    the work there, in words, never figures: the shop, the driver, the hub. That carries "who earns what".
 *  - Where the phone asks for less motion ("Remove animations"), nothing moves and nothing plays: the same stops, a tap to
 *    each. The parcel's place never rests on colour: a done stop shows a tick, the current one the parcel and is named
 *    as the current step to a screen reader, the route ahead is dashed.
 */
export function ParcelJourney() {
  const t = useT();
  const root = useRef<HTMLDivElement>(null);
  const stops = useRef<Array<HTMLButtonElement | null>>([]);
  const [at, setAt] = useState(0);
  const [played, setPlayed] = useState(false);
  // Said to a screen reader only once the visitor moves the parcel: while it plays itself, it would talk every second.
  const [told, setTold] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragging = useRef(false);
  const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const stopPlaying = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  // Plays once, the first time at least half of it is in view — and never where the phone asks for less motion.
  useEffect(() => {
    const el = root.current;
    if (!el || still || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(
      (seen) => {
        if (!seen.some((s) => s.isIntersecting)) return;
        io.disconnect();
        play();
      },
      { threshold: 0.5 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      stopPlaying();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const play = () => {
    stopPlaying();
    setPlayed(true);
    setAt(0);
    const step = (i: number) => {
      timer.current = setTimeout(() => {
        setAt(i);
        if (i < JOURNEY_STOPS.length - 1) step(i + 1);
        else timer.current = null;
      }, STOP_MS);
    };
    step(1);
  };

  /** The visitor takes over: the playing stops, the stop they chose is shown. */
  const choose = (i: number, focus = false) => {
    stopPlaying();
    setTold(true);
    setAt(i);
    if (focus) stops.current[i]?.focus();
  };

  const onKey = (e: JSX.TargetedKeyboardEvent<HTMLButtonElement>) => {
    const next = stopByKey(at, e.key);
    if (next === null) return;
    e.preventDefault();
    choose(next, true);
  };

  /** A stop's circle under a finger, or a stop's row under a mouse or a pen, moved along the route: the stop under it follows. */
  const middles = () => stops.current.map((b) => {
    const r = b?.getBoundingClientRect();
    return r ? r.top + r.height / 2 : 0;
  });
  const onDown = (e: JSX.TargetedPointerEvent<HTMLOListElement>) => {
    const from = e.pointerType === 'touch' ? '.jr__dot' : '.jr__stop';
    if (!(e.target as Element | null)?.closest?.(from)) return;
    dragging.current = true;
    stopPlaying();
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: JSX.TargetedPointerEvent<HTMLOListElement>) => {
    if (!dragging.current) return;
    const i = stopNearest(e.clientY, middles());
    if (i === at) return;
    setTold(true);
    setAt(i);
  };
  const onUp = () => {
    dragging.current = false;
  };

  const k = JOURNEY_STOPS[at];
  const name = (s: string) => t(`front.ladder.${s}` as MessageKey);
  const when = k === 'collected' ? '' : t(`front.ladder.${k}When` as MessageKey);
  const body = t(`front.ladder.${k}Body` as MessageKey);
  const who = t(`front.journey.who.${k}` as MessageKey);

  return (
    <div class={`jr${still ? ' jr--still' : ''}`} ref={root}>
      <p class="jr__how">{t(still ? 'front.journey.tapStill' : 'front.journey.tap')}</p>
      <ol class="jr__route" aria-label={t('front.journey.route')} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {JOURNEY_STOPS.map((s, i) => {
          const state = i < at ? 'done' : i === at ? 'now' : 'ahead';
          return (
            <li key={s} class={`jr__item jr__item--${state}`}>
              <button
                type="button"
                class="jr__stop"
                ref={(b) => void (stops.current[i] = b)}
                aria-current={i === at ? 'step' : undefined}
                onClick={() => choose(i)}
                onKeyDown={onKey}
              >
                <span class="jr__dot" aria-hidden="true">
                  {/* A new key each time the parcel arrives, so it arrives again (journey.css). */}
                  <Icon key={i === at ? `here-${at}` : s} name={state === 'done' ? 'check' : state === 'now' ? 'parcel' : STOP_ICON[s]} size={20} class={state === 'now' ? 'jr__parcel' : undefined} />
                </span>
                <span class="jr__name">{name(s)}</span>
              </button>
              {i === at ? (
                <div class="jr__detail">
                  <span class="jr__example">{t('front.journey.example')}</span>
                  {when ? <span class="jr__when">{when}</span> : null}
                  <p class="jr__body">{body}</p>
                  <p class="jr__who">{who}</p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {/* Said once for a screen reader each time the parcel moves: where it is, and who is doing the work. */}
      <p class="sr-only" aria-live="polite">
        {told ? `${name(k)}. ${body} ${who}` : ''}
      </p>
      {!still && played ? (
        <button type="button" class="jr__again" onClick={play}>
          <Icon name="repeat" size={18} />
          {t('front.journey.again')}
        </button>
      ) : null}
    </div>
  );
}
