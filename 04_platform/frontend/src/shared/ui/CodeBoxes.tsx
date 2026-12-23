import { useRef } from 'preact/hooks';

export interface CodeBoxesProps {
  /** Current digits, 0–`length` of them. */
  value: string;
  onInput: (value: string) => void;
  length?: number;
  /** Labels the group for AT; the visual is the boxes. */
  label: string;
  id: string;
  disabled?: boolean;
  /**
   * A PIN, not a one-time code: the digits are drawn as dots. A code read off a text message is used once; a PIN
   * typed in a cab with a colleague in the next seat is how the colleague learns it.
   */
  mask?: boolean;
}

/**
 * The rev-5 segmented code entry: one box per digit, filled boxes solid, the next one
 * dashed — a non-reader can SEE how many digits are still missing. One real input carries
 * focus, keyboard, paste and autofill (`one-time-code`); it sits invisibly over the boxes
 * so a tap anywhere lands in it and the caret logic stays the browser's.
 *
 * 2026-12-23 (the owner, on an Android phone: "It should also open the digit keyboard") — NEVER `type="password"`, a PIN
 * included. Some phones open their own letter keyboard for a password field whatever `inputMode` asks. The dots are drawn
 * here, so nothing is lost on the screen; what a password field did besides is done by hand: the text under the boxes is
 * drawn as dots too (a long press magnifies it), it cannot be copied out, and the browser is told not to keep it.
 */
export function CodeBoxes({ value, onInput, length = 4, label, id, disabled, mask }: CodeBoxesProps) {
  const input = useRef<HTMLInputElement>(null);
  const notOut = mask ? (e: Event) => e.preventDefault() : undefined;
  const digits = value.replace(/\D/g, '').slice(0, length);

  return (
    <div class="codeboxes" data-disabled={disabled ? 'true' : undefined}>
      <input
        ref={input}
        id={id}
        class={`codeboxes__input${mask ? ' codeboxes__input--mask' : ''}`}
        value={digits}
        onInput={(e) => onInput(e.currentTarget.value.replace(/\D/g, '').slice(0, length))}
        onCopy={notOut}
        onCut={notOut}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        spellcheck={false}
        autocomplete={mask ? 'off' : 'one-time-code'}
        maxLength={length}
        aria-label={label}
        disabled={disabled}
      />
      <div class="codeboxes__row" aria-hidden="true" onClick={() => input.current?.focus()}>
        {Array.from({ length }, (_, i) => {
          const d = digits[i];
          const next = i === digits.length;
          return (
            <span key={i} class={`codebox${d ? ' codebox--filled' : ''}${next && !disabled ? ' codebox--next' : ''}`}>
              {d ? (mask ? '•' : d) : ''}
            </span>
          );
        })}
      </div>
    </div>
  );
}
