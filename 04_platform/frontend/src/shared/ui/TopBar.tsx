import type { ComponentChildren } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { BrandMark } from './BrandMark';
import { Icon } from './Icon';
import { frontDoorLink } from '../frontDoor';
import { useT } from '../i18n';

export interface TopBarProps {
  /** App/brand name, or the screen name once you are inside one. */
  title: string;
  /**
   * THE LIVE LINE: what is on this person's plate right now, and it changes as that changes.
   *
   * It used to hold who you are — the shop's name, the driver's name, the company. That is fixed for
   * the whole session, so the one slot in the bar that could move was spent on the one thing that
   * never did. Identity moved to `subtitleHint`, where a pointer can still reach it.
   *
   * It reflects COMMITTED state — my shift, my shelf, my orders — and never an incoming event. A
   * header that changes because an offer just arrived pulls a driver's eyes off the road and competes
   * with the nudge, which this product deliberately restrains to one pop-up and one decision.
   */
  subtitle?: string;
  /** What hovering the live line reveals, and a tap on it shows under the whole line — normally who you are. */
  subtitleHint?: string;
  /** Renders a 48px back target in the leading slot. */
  onBack?: () => void;
  backLabel?: string;
  /** Status pill, sync state — chrome only, never a call to action. */
  end?: ComponentChildren;
  /** Set false on a screen that must not carry the mark. See the note below for why it is otherwise
   *  automatic rather than something every app remembers to pass. */
  mark?: boolean;
}

/**
 * Fixed 60px bar, extended upward by the top safe-area inset so it clears a notch.
 *
 * THE LEADING SLOT ANSWERS "WHERE AM I". Deeper in, that answer is a way back, so it holds the back
 * arrow. At the root there is no way back and the answer is whose app this is, so it holds the mark.
 * They are never both right at once, which is why this is one slot and not two — and why the mark
 * needs no per-app opt-in: every app is at its own root on its first screen, sign-in included, and
 * that is exactly where identity is worth spending space on.
 *
 * THE MARK GOES HOME (the user, 2026-10-22: "can't return to homepage when I am in the browser except through the
 * chrome back arrow"): the front page, in the same tab in a browser, in a tab of its own from an installed app.
 */
export function TopBar({ title, subtitle, subtitleHint, onBack, backLabel = 'Back', end, mark = true }: TopBarProps) {
  const t = useT();
  return (
    <header class="topbar">
      {onBack ? (
        <button type="button" class="topbar__lead" onClick={onBack} aria-label={backLabel}>
          <Icon name="arrowLeft" size={24} />
        </button>
      ) : mark ? (
        <a class="topbar__mark" {...frontDoorLink()} aria-label={t('common.frontDoor')} title={t('common.frontDoor')}>
          <BrandMark />
        </a>
      ) : null}
      {/* Both lines are nowrap + ellipsis, so on a narrow screen either can be cut. `title` makes the
          cut RECOVERABLE: a pointer reveals the whole string. Truncating is acceptable, losing is not —
          and the full text is in the DOM either way, so a screen reader was never the one missing it.
          A phone has no pointer: a tap on the name opens the whole of it (TitleInFull below). */}
      {subtitle ? (
        <TitleInFull title={title} subtitle={subtitle} hint={subtitleHint} />
      ) : (
        <div class="topbar__id">
          <p class="topbar__brand" title={title}>
            {title}
          </p>
        </div>
      )}
      {end ? <div class="topbar__end">{end}</div> : null}
    </header>
  );
}

/**
 * 2026-12-23 — THE NAME AND ITS LINE, IN FULL ON A TAP (the owner: "there is a short text with ... But clicking the text doesn't open the
 * remaining characters"). Shown under the bar, whole, with who is signed in; a tap anywhere, Escape, or the line itself puts it away.
 */
function TitleInFull({ title, subtitle, hint }: { title: string; subtitle: string; hint?: string }) {
  const id = useId();
  const wrap = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', esc, true);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', esc, true);
    };
  }, [open]);
  return (
    <div class="topbar__id" ref={wrap}>
      <button type="button" class="topbar__idbtn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span class="topbar__brand" title={title}>
          {title}
        </span>
        <span class="topbar__sub" title={hint ?? subtitle}>
          {subtitle}
        </span>
      </button>
      {open ? (
        <div id={id} class="topbar__full" role="note" onClick={() => setOpen(false)}>
          <b>{title}</b>
          <span>{subtitle}</span>
          {hint && hint !== subtitle ? <span>{hint}</span> : null}
        </div>
      ) : null}
    </div>
  );
}
