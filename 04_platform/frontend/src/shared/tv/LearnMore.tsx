import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useT } from '../i18n';
import { Button, Sheet } from '../ui';
import './connect.css';

/*
 * 2026-12-09 — "LEARN MORE", ONE STEP-THROUGH FOR EVERY HUB SETTINGS CARD THAT NEEDS ONE (the owner: "The information on hub
 * settings is abstract. … make the 'learn more' informative and visual, preferably even interactive"). A card passes only its own
 * steps: each a title, a drawing made of the design system's shapes and colours (no picture downloaded), what it says, and — where
 * the reader can try something — the "Example" mark with what the example does not do. This sheet does the rest, the same for all:
 * the step said in words ("Step 2 of 4") beside dots that differ in shape and fill as well as colour (the one here larger and
 * filled), Back and Next, and the card's own last action on the last step.
 * 2026-12-24 — moved from the Hub app (apps/mdp/screens/): the Business app's "Learn more about screens" is one too.
 */

export interface LearnStep {
  id: string;
  title: string;
  drawing: ComponentChildren;
  body: ComponentChildren;
  /** An example the reader can try on this step: what it does not do ("nothing is saved"), said beside the "Example" mark. */
  example?: string;
}

/** Has the reader asked for less motion? Then an example goes straight to its end. */
export function lessMotion(): boolean {
  try {
    return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/** "Step 2 of 4" in words, then the dots: the one here filled and larger, the rest an outline — shape and fill, not colour. */
function StepSaid({ at, total, ids }: { at: number; total: number; ids: readonly string[] }) {
  const t = useT();
  return (
    <div class="learn__where">
      <p class="learn__stepof">{t('screens.learn.stepOf', { at: at + 1, total })}</p>
      <span class="learn__dots" aria-hidden="true">
        {ids.map((id, i) => (
          <span key={id} class={i === at ? 'learn__dot learn__dot--here' : 'learn__dot'} />
        ))}
      </span>
    </div>
  );
}

/** A number the reader changes in an example, with − and + beside it, each said in words for a screen reader. */
export function LearnStepper({ label, value, lessLabel, moreLabel, onLess, onMore, atLeast, atMost }: { label: string; value: string; lessLabel: string; moreLabel: string; onLess: () => void; onMore: () => void; atLeast: boolean; atMost: boolean }) {
  return (
    <div class="learn__stepper">
      <span class="learn__steplabel">{label}</span>
      <span class="learn__stepctl">
        <button type="button" class="learn__stepbtn" aria-label={lessLabel} disabled={atLeast} onClick={onLess}>
          −
        </button>
        <b class="learn__stepval mono" aria-live="polite">
          {value}
        </b>
        <button type="button" class="learn__stepbtn" aria-label={moreLabel} disabled={atMost} onClick={onMore}>
          +
        </button>
      </span>
    </div>
  );
}

/** The step-through. `final` — the card's own action, or why there is none — shows on the last step only. */
export function LearnMoreSheet({ title, steps, final, onClose }: { title: string; steps: readonly LearnStep[]; final?: ComponentChildren; onClose: () => void }) {
  const t = useT();
  const [at, setAt] = useState(0);
  const step = steps[at];
  const last = at === steps.length - 1;
  return (
    <Sheet open onClose={onClose} title={title}>
      <StepSaid at={at} total={steps.length} ids={steps.map((s) => s.id)} />
      {step.example ? (
        <p class="learn__example">
          <b class="learn__tag">{t('screens.learn.example')}</b> {step.example}
        </p>
      ) : null}
      <div class="learn__stage">{step.drawing}</div>
      <h3 class="learn__h">{step.title}</h3>
      {step.body}
      {last && final ? <div class="learn__final">{final}</div> : null}
      <div class="learn__nav">
        {at > 0 ? (
          <Button variant="outline" full={false} chevron={false} onClick={() => setAt(at - 1)}>
            {t('common.back')}
          </Button>
        ) : (
          <span />
        )}
        {!last ? (
          <Button variant="outline" full={false} chevron={false} onClick={() => setAt(at + 1)}>
            {t('common.next')}
          </Button>
        ) : null}
      </div>
    </Sheet>
  );
}
