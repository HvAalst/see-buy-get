/** @vitest-environment happy-dom */
import { readFileSync, readdirSync } from 'node:fs';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n/base';
import { countFault } from '../faults';
import { Safe } from './Safe';

vi.mock('../faults', () => ({ countFault: vi.fn() }));

/*
 * 2026-12-27 — A SCREEN THAT STOPPED SAYS SO (Safe.tsx): in place of a white page, what happened and one button; counted; and a screen on a wall, at
 * which nobody presses, opens again by itself.
 */
describe('a screen that stopped', () => {
  let host: HTMLElement;
  let reload: ReturnType<typeof vi.fn>;
  const Breaks = ({ on }: { on: boolean }) => {
    if (on) throw new TypeError('x');
    return <p>the app</p>;
  };
  beforeEach(() => {
    vi.useFakeTimers();
    host = document.body.appendChild(document.createElement('div'));
    reload = vi.fn();
    vi.spyOn(globalThis.location, 'reload').mockImplementation(reload as never);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.mocked(countFault).mockClear();
  });
  afterEach(() => {
    act(() => render(null, host));
    host.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });
  const draw = (on: boolean, byItself?: number) => act(() => render(<Safe byItself={byItself}><Breaks on={on} /></Safe>, host));

  it('shows the app as it is while nothing is wrong', () => {
    draw(false);
    expect(host.innerHTML).toBe('<p>the app</p>');
    expect(countFault).not.toHaveBeenCalled();
  });

  it('counts the error, says what happened, and the button opens the app again at its start', () => {
    history.replaceState(null, '', '/somewhere?parcel=1');
    draw(false);
    draw(true);
    expect(countFault).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[role="alert"]')?.textContent).toMatch(/This screen stopped.*What you had already sent us is safe.*Open again/);
    act(() => host.querySelector('button')!.click());
    expect(reload).toHaveBeenCalledTimes(1);
    expect(location.pathname + location.search).toBe('/');
    vi.advanceTimersByTime(10 * 60_000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('a screen on a wall opens again by itself', () => {
    draw(true, 60);
    vi.advanceTimersByTime(59_000);
    expect(reload).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2_000);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('stands around every app there is', () => {
    const apps = readdirSync('src/apps', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(apps.length).toBeGreaterThanOrEqual(11);
    for (const a of apps) {
      const main = readFileSync(`src/apps/${a}/main.tsx`, 'utf8');
      const drawn = main.match(/(?:render|hydrate)\(<(?!m\.PracticeBlocked)[^,]+,/g) ?? [];
      expect(drawn.length, a).toBeGreaterThan(0);
      for (const d of drawn) expect(d, a).toMatch(/\(<Safe[ >]/);
    }
  });
});
