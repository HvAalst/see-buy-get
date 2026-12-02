// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { useState } from 'preact/hooks';
import { tap } from '../taps';
import { Sheet, pageScroll } from './Sheet';

/*
 * 2026-12-01 — A PAGE THAT WOULD NOT SCROLL (the owner: "the scroll of the truck icon page in the store app is not
 * working"). Two sheets open, the first closed first: the second, closing, put the page's scrolling back to "held" —
 * what it had found when it opened — and the page stayed held until the app was opened again.
 */
function Two() {
  const [a, setA] = useState(false);
  const [b, setB] = useState(false);
  return (
    <>
      <button type="button" id="open-a" onClick={() => setA(true)}>a</button>
      <Sheet open={a} onClose={() => setA(false)} title="First">
        <button type="button" id="open-b" onClick={() => setB(true)}>b</button>
        <button type="button" id="close-a" onClick={() => setA(false)}>close a</button>
      </Sheet>
      <Sheet open={b} onClose={() => setB(false)} title="Second">
        <button type="button" id="close-a-from-b" onClick={() => setA(false)}>close a</button>
        <button type="button" id="close-b" onClick={() => setB(false)}>close b</button>
      </Sheet>
    </>
  );
}

describe('the page behind a sheet', () => {
  let host: HTMLElement;
  const mount = async () => {
    host = document.createElement('div');
    document.body.appendChild(host);
    await act(async () => {
      render(<Two />, host);
    });
  };
  afterEach(async () => {
    await act(async () => {
      render(null, host);
    });
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });
  const page = () => document.body.style.overflow;

  it('is held while a sheet is open, and scrolls again when it closes', async () => {
    await mount();
    expect(page()).toBe('');
    await tap(document.querySelector('#open-a'));
    expect(page()).toBe('hidden');
    await tap(document.querySelector('#close-a'));
    expect(page()).toBe('');
    expect(pageScroll.held()).toBe(0);
  });

  it('scrolls again after two sheets close in the order they opened — the first one first', async () => {
    await mount();
    await tap(document.querySelector('#open-a'));
    await tap(document.querySelector('#open-b'));
    expect(pageScroll.held()).toBe(2);
    await tap(document.querySelector('#close-a-from-b'));
    // One is still open: the page stays held under it.
    expect(page()).toBe('hidden');
    await tap(document.querySelector('#close-b'));
    expect(page(), 'the page was left unable to scroll').toBe('');
  });

  it('and after they close the other way round', async () => {
    await mount();
    await tap(document.querySelector('#open-a'));
    await tap(document.querySelector('#open-b'));
    await tap(document.querySelector('#close-b'));
    expect(page()).toBe('hidden');
    await tap(document.querySelector('#close-a'));
    expect(page()).toBe('');
  });

  it('a screen that goes away with its sheet still open lets the page go', async () => {
    await mount();
    await tap(document.querySelector('#open-a'));
    expect(page()).toBe('hidden');
    await act(async () => {
      render(null, host);
    });
    expect(page()).toBe('');
    expect(pageScroll.held()).toBe(0);
  });

  it('a page that was already held by something else is given back as it was found', async () => {
    document.body.style.overflow = 'clip';
    await mount();
    await tap(document.querySelector('#open-a'));
    expect(page()).toBe('hidden');
    await tap(document.querySelector('#close-a'));
    expect(page()).toBe('clip');
  });
});
