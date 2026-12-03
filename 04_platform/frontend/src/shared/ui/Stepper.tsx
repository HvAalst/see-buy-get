import { Icon } from './Icon';

/**
 * 2026-12-03 — A NUMBER SET WITH TWO BUTTONS: how far a driver looks for loads, how many bags a shop works on at once.
 *
 * Was two: the Agent app's, with small square "−" and "+" signs, and the Driver app's — which first borrowed the Agent
 * app's classes, drawn only in the Agent app's sheet, so on a driver's phone the two signs stood bare and did not look
 * like buttons at all (the owner: "It doesn't look like an actionable km in/decreaser"). Now one, drawn in the shared
 * sheet: two round buttons a gloved thumb finds, with icons, and the number large between them, said as it changes.
 * A button at its end is off, never a tap that does nothing.
 */
export interface StepperProps {
  /** Ties the label to the group: `${id}-l`. */
  id: string;
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (n: number) => void;
  /** What each button does, said to a screen reader: "Look less far", "One bag fewer". */
  lessLabel: string;
  moreLabel: string;
  /** How the number is said — "5 km". The bare number when absent. */
  said?: (n: number) => string;
  /** A line under it: the range, or what the number means. */
  hint?: string;
}

export function Stepper({ id, label, value, min, max, onChange, lessLabel, moreLabel, said, hint }: StepperProps) {
  return (
    <div class="field">
      <span class="field__label" id={`${id}-l`}>
        {label}
      </span>
      <div class="stepper" role="group" aria-labelledby={`${id}-l`}>
        <button type="button" class="stepper__btn" data-step-less aria-label={lessLabel} disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
          <Icon name="minus" size={28} />
        </button>
        <span class="stepper__val" aria-live="polite">
          {said ? said(value) : value}
        </span>
        <button type="button" class="stepper__btn" data-step-more aria-label={moreLabel} disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
          <Icon name="plus" size={28} />
        </button>
      </div>
      {hint ? <span class="hint">{hint}</span> : null}
    </div>
  );
}
