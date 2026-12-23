// @vitest-environment happy-dom
import { afterEach, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { setLocale, useLocale } from './index';

/**
 * 2026-12-23 — WORDS THAT ARRIVE JUST AFTER A SCREEN IS DRAWN ARE SHOWN. A part of the page began to listen for its language one frame
 * after it was drawn; words that came within that frame were told to nobody, and the strip over a practice round stayed in English.
 */
const Said = () => <p>{useLocale()}</p>;
let host: HTMLElement;
afterEach(async () => {
  await act(async () => render(null, host));
  setLocale('en');
});

it('a part that has just been drawn hears of its words at once', async () => {
  setLocale('en');
  host = document.createElement('div');
  render(<Said />, host); // not inside act(): the frame after it has not come yet, as on a phone
  expect(host.textContent).toBe('en');
  setLocale('nl');
  await new Promise((r) => setTimeout(r, 0));
  expect(host.textContent).toBe('nl');
});
