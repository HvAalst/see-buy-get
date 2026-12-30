// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../i18n';
import { tap } from '../taps';
import '../../apps/agent/english';
import { CLOSE_WAIT_MS, PracticeBlocked, PracticeCoach, stepAfter, type PracticeStep } from './PracticeCoach';
import { tellOutside, type PracticeCall, type PracticeRun } from './practice-boot';

/*
 * 2026-12-14 — THE STRIP OVER A PRACTICE ROUND, TAPPED THROUGH. It moves on by itself when the app did what a step asks,
 * waits for the reader's own tap where a step asks them to read, and leaves by the lesson's own address.
 */

const call = (method: string, path: string): PracticeCall => ({ method, path, query: new URLSearchParams(), body: undefined });
const asked = (calls: readonly PracticeCall[], path: string) => calls.some((c) => c.path === path);

const STEPS: PracticeStep[] = [
  { id: 'look', say: () => 'Type the number.', done: (calls) => asked(calls, '/v1/look') },
  { id: 'read', say: () => 'Read the screen.' },
  { id: 'take', say: () => 'Take it in.', done: (calls) => asked(calls, '/v1/take') },
];

function round(search = 'practice=take-in&of=shop.take-in') {
  const told = new Set<() => void>();
  const run: PracticeRun = {
    lesson: 'take-in',
    asked: new URLSearchParams(search),
    calls: [],
    listen: (fn) => {
      told.add(fn);
      return () => void told.delete(fn);
    },
    safe: true,
  };
  /** The app asked the example server something, and the strip is told. */
  const did = (method: string, path: string) => {
    run.calls.push(call(method, path));
    told.forEach((fn) => fn());
  };
  return { run, did, listening: () => told.size };
}

describe('which step a round is at', () => {
  it('passes every step the app already did, and waits at one that is the reader’s own tap', () => {
    expect(stepAfter(STEPS, 0, [])).toBe(0);
    expect(stepAfter(STEPS, 0, [call('GET', '/v1/look')])).toBe(1);
    // The take-in already asked for does not skip the reading.
    expect(stepAfter(STEPS, 0, [call('GET', '/v1/look'), call('POST', '/v1/take')])).toBe(1);
    // After the reader's tap, what was already done is passed at once.
    expect(stepAfter(STEPS, 2, [call('GET', '/v1/look'), call('POST', '/v1/take')])).toBe(3);
    expect(stepAfter(STEPS, 2, [call('GET', '/v1/look')])).toBe(2);
    expect(stepAfter(STEPS, 3, [])).toBe(3);
  });
});

describe('the strip over a practice round', () => {
  let host: HTMLElement;
  const went: string[] = [];
  beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    went.length = 0;
    vi.spyOn(window.location, 'assign').mockImplementation((url) => void went.push(String(url)));
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    vi.restoreAllMocks();
  });
  const draw = (run: PracticeRun) => act(async () => render(<PracticeCoach run={run} steps={STEPS} />, host));
  const text = () => host.textContent ?? '';
  const button = (label: string) => [...host.querySelectorAll('button')].find((b) => (b.textContent ?? '').trim() === label);

  it('says it is a practice and that nothing is saved, and names the step', async () => {
    const { run } = round();
    await draw(run);
    expect(host.querySelector('.practice__tag')?.textContent).toBe(t('learn.practice.tag'));
    expect(text()).toContain(t('learn.practice.step', { at: 1, total: 3 }));
    expect(text()).toContain('Type the number.');
    expect(text()).toContain(t('learn.practice.nothingSaved'));
    // A step the app does is not done by a tap on the strip.
    expect(button(t('learn.practice.didIt'))).toBeUndefined();
    // The app's top starts under the strip.
    expect(document.documentElement.classList.contains('practice-on')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--practice-h')).toMatch(/px$/);
  });

  it('moves on when the app did what the step asks, and waits for the reader’s tap where it asks them to read', async () => {
    const { run, did } = round();
    await draw(run);
    await act(async () => did('GET', '/v1/other'));
    expect(text()).toContain('Type the number.');
    await act(async () => did('GET', '/v1/look'));
    expect(text()).toContain(t('learn.practice.step', { at: 2, total: 3 }));
    expect(text()).toContain('Read the screen.');
    await act(async () => did('POST', '/v1/take'));
    expect(text()).toContain('Read the screen.');
    // Read, by their own tap: the take-in that was already done is passed with it.
    await act(async () => tap(button(t('learn.practice.didIt'))!));
    expect(text()).toContain(t('learn.practice.done'));
    expect(text()).toContain(t('common.done'));
    expect(went).toEqual([]);
    await act(async () => tap(button(t('learn.practice.goOn'))!));
    expect(went).toEqual([`${window.location.pathname}?lesson=shop.take-in&practised=1`]);
  });

  it('says, in words, that a link to another page or app is not part of this practice — and stops saying it as the round moves on', async () => {
    const { run, did } = round();
    await draw(run);
    expect(text()).not.toContain(t('learn.practice.outside'));
    await act(async () => tellOutside('https://elsewhere.test/'));
    expect(text()).toContain(t('learn.practice.outside'));
    await act(async () => did('GET', '/v1/look'));
    expect(text()).not.toContain(t('learn.practice.outside'));
  });

  it('can be stopped at any step: back to the lesson, not marked as practised', async () => {
    const { run, listening } = round();
    await draw(run);
    expect(listening()).toBe(1);
    await act(async () => tap(button(t('learn.practice.stop'))!));
    expect(went).toEqual([`${window.location.pathname}?lesson=shop.take-in`]);
    await act(async () => render(null, host));
    expect(listening()).toBe(0);
    expect(document.documentElement.classList.contains('practice-on')).toBe(false);
  });

  it('goes back to the plain app when the address names no lesson', async () => {
    const { run } = round('practice=take-in&of=x%26go%3Dwallet');
    await draw(run);
    await act(async () => tap(button(t('learn.practice.stop'))!));
    expect(went).toEqual([window.location.pathname]);
  });

  it('with no lesson behind it (a fleet that waits): the end speaks of no situations, and leads back to the app', async () => {
    const { run, did } = round('practice=take-in');
    await draw(run);
    await act(async () => did('GET', '/v1/look'));
    await act(async () => tap(button(t('learn.practice.didIt'))!));
    await act(async () => did('POST', '/v1/take'));
    expect(text()).toContain(t('learn.practice.doneAlone'));
    expect(text()).not.toContain(t('learn.practice.done'));
    expect(button(t('learn.practice.goOn'))).toBeUndefined();
    await act(async () => tap(button(t('learn.practice.back'))!));
    expect(went).toEqual([window.location.pathname]);
  });

  it('closes its own tab when it was opened from the console’s check, and opens the plain app where a tab cannot be closed', async () => {
    const closed = vi.spyOn(window, 'close').mockImplementation(() => undefined);
    const { run, did } = round('practice=take-in&of=shop.take-in&from=console');
    await draw(run);
    await act(async () => did('GET', '/v1/look'));
    await act(async () => tap(button(t('learn.practice.didIt'))!));
    await act(async () => did('POST', '/v1/take'));
    expect(button(t('learn.practice.goOn'))).toBeUndefined();
    await act(async () => tap(button(t('learn.practice.closeTab'))!));
    expect(closed).toHaveBeenCalledTimes(1);
    expect(went).toEqual([]);
    await act(async () => void (await new Promise((done) => setTimeout(done, CLOSE_WAIT_MS + 60))));
    expect(went).toEqual([window.location.pathname]);
  });

  it('says, in place of the app, that a round cannot be opened here', async () => {
    await act(async () => render(<PracticeBlocked />, host));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain(t('learn.practice.cannot'));
    await act(async () => tap(button(t('learn.practice.back'))!));
    expect(went).toEqual([window.location.pathname]);
  });
});
