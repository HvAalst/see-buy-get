import { act } from 'preact/test-utils';

/**
 * A TAP, AS A PAGE GETS ONE — for the tests that tap through a real page (2026-12-01 — the owner: "ADD THE PAGE
 * SIMULATOR").
 *
 * The apps' tests drew a screen to text and read it; none of them ever pressed anything. So Help that closed the moment
 * an article was tapped passed every test for a month. A test that begins with `// @vitest-environment happy-dom` has a
 * page, and this is how it presses on it: the whole run of events a finger makes, in order and bubbling, because the
 * fault lived in a `pointerdown` listener on the document and a bare `click()` would never have reached it.
 *
 * Only tests import this. It is not part of any app.
 */
export async function tap(el: Element | null | undefined): Promise<void> {
  if (!el) throw new Error('nothing to tap: the element is not on the page');
  // A control that is switched off answers no tap in a browser; an event handed to it by a test would reach its
  // handler all the same, and a test would then "prove" that a disabled button acts.
  const control = el.closest('button, input, select, textarea') as { disabled?: boolean } | null;
  if (control?.disabled) return;
  await act(async () => {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      el.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));
    }
  });
  // Effects that follow the tap (a sheet taking the focus, a list asking for its rows) have run before the test reads.
  await act(async () => {
    await new Promise((done) => setTimeout(done, 0));
  });
}

/** 2026-12-27 — the link to what is over (shared/ui/PastLink.tsx): its name, with how many behind it. */
export function pastLink(root: ParentNode, title: string): Element | undefined {
  return [...root.querySelectorAll('button')].find((el) => {
    const said = (el.textContent ?? '').trim();
    return said === title || (said.startsWith(`${title} (`) && /\(\d+\)$/.test(said));
  });
}

/** The first element of these that shows exactly this text. */
export function withText(root: ParentNode, selector: string, text: string): Element | undefined {
  return [...root.querySelectorAll(selector)].find((el) => (el.textContent ?? '').trim() === text);
}
