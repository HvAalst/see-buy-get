// @vitest-environment happy-dom
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { useState } from 'preact/hooks';
import { act } from 'preact/test-utils';
import { SignInScreen as FleetSignIn } from '../../apps/fleet/screens/SignInScreen';
import { CodeBoxes } from './CodeBoxes';

/**
 * 2026-12-23 — A PIN IS TYPED IN DIGIT BOXES, ON THE DIGIT KEYBOARD, IN EVERY APP (the owner, on the Fleet app's sign-in: "The your
 * pin input field is incorrect. It should also open the digit keyboard").
 */
let host: HTMLElement;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  document.body.innerHTML = '';
});
const type = (input: HTMLInputElement, text: string) =>
  act(async () => {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
const boxes = () => [...host.querySelectorAll('.codebox')].map((b) => b.textContent);

describe('the digit boxes', () => {
  let given = '';
  function Pin({ mask }: { mask?: boolean }) {
    const [pin, setPin] = useState('');
    given = pin;
    return <CodeBoxes id="p" label="PIN" length={5} value={pin} onInput={setPin} mask={mask} />;
  }
  const field = () => host.querySelector<HTMLInputElement>('#p')!;

  it('a hidden PIN asks for the digit keyboard, and is not a password field: some phones open their letters for one', async () => {
    await act(async () => render(<Pin mask />, host));
    expect(field().getAttribute('type')).toBe('text');
    expect(field().getAttribute('inputmode')).toBe('numeric');
    expect(field().getAttribute('autocomplete')).toBe('off');
  });

  it('a hidden PIN shows a dot for each digit, never the digit; letters are left out', async () => {
    await act(async () => render(<Pin mask />, host));
    await type(field(), '4a8');
    expect(boxes()).toEqual(['•', '•', '', '', '']);
    expect(given).toBe('48');
    expect(host.querySelector('.codeboxes__row')!.textContent).not.toMatch(/\d/);
    // The text under the boxes is dots too: a long press on a phone magnifies it.
    expect(field().className).toContain('codeboxes__input--mask');
    expect(readFileSync('src/shared/ui/ui.css', 'utf8')).toMatch(/\.codeboxes__input--mask\s*\{\s*-webkit-text-security: disc;/);
  });

  it('the digits run left to right in Arabic too, against the side the page starts on', () => {
    const css = readFileSync('src/shared/ui/ui.css', 'utf8');
    expect(css).toMatch(/\n\.codeboxes__row \{[^}]*direction: ltr;/);
    expect(css).toMatch(/\[dir='rtl'\] \.codeboxes__row \{[^}]*justify-content: flex-end;/);
  });

  it('a hidden PIN cannot be copied out; a code that is shown can', async () => {
    const out = (kind: string) => {
      const e = new Event(kind, { bubbles: true, cancelable: true });
      field().dispatchEvent(e);
      return !e.defaultPrevented;
    };
    await act(async () => render(<Pin mask />, host));
    expect([out('copy'), out('cut')]).toEqual([false, false]);
    await act(async () => render(null, host));
    await act(async () => render(<Pin />, host));
    expect([out('copy'), out('cut')]).toEqual([true, true]);
    await type(field(), '48');
    expect(boxes().slice(0, 2)).toEqual(['4', '8']);
    expect(field().className).not.toContain('--mask');
  });
});

describe('the Fleet app’s sign-in', () => {
  it('asks for the PIN in five boxes, and signs in with the five digits', async () => {
    const findMyFleets = vi.fn(async () => []);
    await act(async () => render(<FleetSignIn actions={{ findMyFleets } as never} error={null} busy={false} company={null} />, host));
    const pin = host.querySelector<HTMLInputElement>('#mgr-pin')!;
    expect(boxes()).toHaveLength(5);
    const phone = host.querySelector<HTMLInputElement>('#mgr-phone')!;
    await type(phone, '0712000111');
    const go = host.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await type(pin, '4826');
    expect(go.disabled).toBe(true);
    await type(pin, '48261');
    expect(go.disabled).toBe(false);
    await act(async () => void host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(findMyFleets).toHaveBeenCalledWith(expect.stringContaining('712000111'), '48261');
  });
});

describe('every app', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.tsx$/.test(e.name) && !/\.test\.tsx$/.test(e.name) ? [join(dir, e.name)] : []));

  it('no field of digits is a password field: a PIN goes in the digit boxes', () => {
    const wrong: string[] = [];
    for (const f of files('src')) {
      for (const [tag] of readFileSync(f, 'utf8').matchAll(/<input\b[\s\S]*?\/>/g)) {
        if (/password/.test(tag) && /inputMode="(numeric|tel|decimal)"|PIN_LENGTH/i.test(tag)) wrong.push(`${f}: ${tag.slice(0, 80)}`);
      }
    }
    expect(wrong).toEqual([]);
  });
});
