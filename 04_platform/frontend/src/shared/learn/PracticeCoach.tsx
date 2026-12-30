import { render } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useT, type Translate } from '../i18n';
import { Button, Icon, ReadAloud } from '../ui';
import { lessonHref } from './learn';
import { onOutside, type PracticeCall, type PracticeRun } from './practice-boot';

/*
 * 2026-12-14 — THE STRIP OVER A PRACTICE ROUND (shared/learn/practice-boot.ts): the app underneath is the real one, on example
 * parcels; this says, one step at a time, what to do on it. It is marked "Practice" in words and by its dashed edge (the
 * mark every example in the apps has), never by a colour alone, and it says on every step that nothing is saved or sent.
 *
 * A step is done by itself when the app did what it asks (it called the example server, or the screen it names is showing);
 * a step that asks the reader to read something is done by their own tap. The strip stands above the app and moves the
 * app's top down by its own height, so it never covers what it explains; a sheet opens under it.
 */

export interface PracticeStep {
  id: string;
  /** What to do, in the reader's words as they are when it is shown. */
  say: (t: Translate) => string;
  /** Done by itself once this holds: what the app has asked the example server so far. Absent: done by the reader's tap. */
  done?: (calls: readonly PracticeCall[]) => boolean;
}

/** How long a tab is given to close before the app is opened in it instead. */
export const CLOSE_WAIT_MS = 400;

/** 2026-12-16 — how long the line that a link is not part of this practice stays, unless the round moves on first. */
export const OUTSIDE_SHOWN_MS = 8000;

/** The step the round is at, given where it was: every step already done is passed, a step done by a tap is waited at. */
export function stepAfter(steps: readonly PracticeStep[], at: number, calls: readonly PracticeCall[]): number {
  let i = at;
  while (i < steps.length && steps[i].done?.(calls)) i++;
  return i;
}

export function PracticeCoach({ run, steps }: { run: PracticeRun; steps: readonly PracticeStep[] }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const moduleId = run.asked.get('of');
  // 2026-12-16 — a link to another page or app was not followed (practice-boot.ts): said here, in words, until the round moves on.
  const [outside, setOutside] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stop = onOutside(() => {
      setOutside(true);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setOutside(false), OUTSIDE_SHOWN_MS);
    });
    return () => {
      stop();
      if (timer) clearTimeout(timer);
    };
  }, []);
  useEffect(() => setOutside(false), [at]);

  // Looked at after every answer of the example server, and a few times a second for a step the screen itself shows done.
  useEffect(() => {
    const look = () => setAt((now) => stepAfter(steps, now, run.calls));
    const stop = run.listen(look);
    const timer = setInterval(look, 400);
    look();
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [run, steps]);

  // The app's top moves down by the strip's height, whatever the words make it.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.add('practice-on');
    const measure = () => root.style.setProperty('--practice-h', `${strip.current?.offsetHeight ?? 0}px`);
    measure();
    const seen = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    if (strip.current) seen?.observe(strip.current);
    return () => {
      seen?.disconnect();
      root.classList.remove('practice-on');
      root.style.removeProperty('--practice-h');
    };
  }, []);

  const done = at >= steps.length;
  const step = done ? null : steps[at];
  // Opened from the console's check, in a tab of its own: at the end the tab is closed, and the console is where it was.
  const ownTab = run.asked.get('from') === 'console';
  const leave = (practised: boolean) => {
    if (!ownTab) return globalThis.location?.assign(lessonHref(moduleId, practised));
    globalThis.close?.();
    // A browser that will not let a page close its own tab: the app as it is every day.
    setTimeout(() => globalThis.location?.assign(globalThis.location.pathname), CLOSE_WAIT_MS);
  };

  const says = step ? step.say(t) : t(moduleId ? 'learn.practice.done' : 'learn.practice.doneAlone');

  return (
    <div class="practice" ref={strip} role="region" aria-label={t('learn.practice.tag')}>
      <div class="practice__head">
        <b class="practice__tag">{t('learn.practice.tag')}</b>
        <span class="practice__stepof">{done ? t('common.done') : t('learn.practice.step', { at: at + 1, total: steps.length })}</span>
        <button type="button" class="practice__stop" onClick={() => leave(false)}>
          <Icon name="close" size={16} />
          <span>{t('learn.practice.stop')}</span>
        </button>
      </div>
      {/* 2026-12-30 — read out as well, for whoever reads little: a new driver practises their first day with it. */}
      <div class="practice__words">
        <p class="practice__say" aria-live="polite">
          {/* 2026-12-30 — with no lesson behind the round there are no situations next (a fleet that waits, a partner's example). */}
          {says}
        </p>
        <ReadAloud compact text={() => says} />
      </div>
      {outside ? (
        <p class="practice__note" role="status">
          {t('learn.practice.outside')}
        </p>
      ) : null}
      {step && !step.done ? (
        <Button full={false} chevron={false} onClick={() => setAt((now) => stepAfter(steps, now + 1, run.calls))}>
          {t('learn.practice.didIt')}
        </Button>
      ) : null}
      {/* Said as the round opens, and not again: the strip is kept short, the screen under it is the lesson. */}
      {done ? <Button chevron={!ownTab} onClick={() => leave(true)}>{t(ownTab ? 'learn.practice.closeTab' : moduleId ? 'learn.practice.goOn' : 'learn.practice.back')}</Button> : at === 0 ? <p class="practice__note">{t('learn.practice.nothingSaved')}</p> : null}
    </div>
  );
}

/** Put the strip on the page, beside the app. */
export function mountCoach(run: PracticeRun, steps: readonly PracticeStep[]): void {
  const host = document.createElement('div');
  document.body.appendChild(host);
  render(<PracticeCoach run={run} steps={steps} />, host);
}

/** Said in place of the app where a browser would not let the practice round stand in for what the phone keeps. */
export function PracticeBlocked() {
  const t = useT();
  return (
    <div class="practice practice--blocked" role="alert">
      <p class="practice__say">{t('learn.practice.cannot')}</p>
      <Button chevron={false} onClick={() => globalThis.location?.assign(globalThis.location.pathname)}>
        {t('learn.practice.back')}
      </Button>
    </div>
  );
}
