// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { tap } from '../taps';
import { TopBar } from './TopBar';

/**
 * 2026-12-23 — THE LINE UNDER THE APP'S NAME, IN FULL ON A TAP (the owner: "there is a short text with ... But clicking the text doesn't
 * open the remaining characters"). In every app: the bar is one part.
 */
const LINE = 'To Kisumu, the bus station by the market · 15 bags free';
describe('the name and its line in the top bar', () => {
  let host: HTMLElement;
  const mount = (bar: preact.ComponentChildren) => {
    host = document.createElement('div');
    document.body.appendChild(host);
    return act(async () => render(<>{bar}<main id="under">under it</main></>, host));
  };
  afterEach(async () => {
    await act(async () => render(null, host));
    document.body.innerHTML = '';
  });
  const line = () => host.querySelector<HTMLElement>('.topbar__idbtn')!;
  const full = () => host.querySelector('.topbar__full');

  it('a tap shows the whole of it, with who is signed in; the next tap on it puts it away', async () => {
    await mount(<TopBar title="Driver" subtitle={LINE} subtitleHint="Amos" />);
    expect(full()).toBeNull();
    expect(line().getAttribute('aria-expanded')).toBe('false');
    await tap(line());
    expect([...full()!.children].map((c) => c.textContent)).toEqual(['Driver', LINE, 'Amos']);
    expect(line().getAttribute('aria-expanded')).toBe('true');
    await tap(line());
    expect(full()).toBeNull();
  });

  it('a tap anywhere else, or Escape, puts it away', async () => {
    await mount(<TopBar title="Driver" subtitle={LINE} />);
    await tap(line());
    await act(async () => void document.getElementById('under')!.dispatchEvent(new Event('pointerdown', { bubbles: true })));
    expect(full()).toBeNull();
    await tap(line());
    await act(async () => void window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })));
    expect(full()).toBeNull();
  });

  it('with no line there is nothing to open: the name is words', async () => {
    await mount(<TopBar title="Send" />);
    expect(host.querySelector('.topbar__id button')).toBeNull();
    expect(host.querySelector('.topbar__brand')?.textContent).toBe('Send');
  });
});
