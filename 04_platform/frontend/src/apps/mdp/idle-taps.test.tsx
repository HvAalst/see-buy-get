// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { IDLE_LOOK_MS, IDLE_MS, idleGoesNow, useIdleReturn } from './idle';

/*
 * 2026-12-09 — A SHARED PHONE LEFT ALONE, ON A CLOCK (the owner's answer H7). The watch the Hub app runs (app.tsx), on fake time:
 * after 30 minutes with no tap the phone goes back to "Who is working?"; a tap starts the 30 minutes again; never while something
 * sent waits for its answer, and once answered not at once; not when nobody of the hub's people is on the floor, or on a wall board.
 */

let host: HTMLElement;
let idled = 0;

function Watch({ on, inFlight }: { on: boolean; inFlight: boolean }) {
  useIdleReturn({ on, inFlight, onIdle: () => void idled++ });
  return null;
}

const draw = (on: boolean, inFlight = false) => act(async () => render(<Watch on={on} inFlight={inFlight} />, host));
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));
const tapPhone = () => act(async () => void window.dispatchEvent(new Event('pointerdown')));
const typeOnPhone = () => act(async () => void window.dispatchEvent(new Event('keydown')));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-09T08:00:00Z'));
  idled = 0;
  host = document.createElement('div');
  document.body.appendChild(host);
});
afterEach(async () => {
  await act(async () => render(null, host));
  host.remove();
  vi.useRealTimers();
});

describe('a shared phone left alone (the owner’s answer H7)', () => {
  it('is 30 minutes, said once', () => {
    expect(IDLE_MS).toBe(30 * 60_000);
    expect(idleGoesNow({ person: true, wall: false, inFlight: false, lastTap: 0, now: IDLE_MS })).toBe(true);
    expect(idleGoesNow({ person: true, wall: false, inFlight: false, lastTap: 0, now: IDLE_MS - 1 })).toBe(false);
    // Nobody of the hub's people on the floor, a wall board, or something sent waiting for its answer: it stays.
    expect(idleGoesNow({ person: false, wall: false, inFlight: false, lastTap: 0, now: IDLE_MS * 4 })).toBe(false);
    expect(idleGoesNow({ person: true, wall: true, inFlight: false, lastTap: 0, now: IDLE_MS * 4 })).toBe(false);
    expect(idleGoesNow({ person: true, wall: false, inFlight: true, lastTap: 0, now: IDLE_MS * 4 })).toBe(false);
  });

  it('goes back after 30 minutes with no tap, and not before', async () => {
    await draw(true);
    await wait(IDLE_MS - IDLE_LOOK_MS);
    expect(idled).toBe(0);
    await wait(IDLE_LOOK_MS);
    expect(idled).toBe(1);
  });

  it('a tap, or a scanner typing a code, starts the 30 minutes again', async () => {
    await draw(true);
    await wait(20 * 60_000);
    await tapPhone();
    await wait(20 * 60_000);
    expect(idled).toBe(0);
    await typeOnPhone();
    await wait(IDLE_MS - IDLE_LOOK_MS);
    expect(idled).toBe(0);
    await wait(IDLE_LOOK_MS);
    expect(idled).toBe(1);
  });

  it('never while something sent waits for its answer; once answered, not at once', async () => {
    await draw(true, true);
    await wait(IDLE_MS * 2);
    expect(idled).toBe(0);
    await draw(true, false);
    // Answered after an hour: one more look's grace before it goes, so the answer is seen.
    expect(idled).toBe(0);
    await wait(IDLE_LOOK_MS);
    expect(idled).toBe(1);
  });

  it('not when nobody of the hub’s people is on the floor (the hub’s own sign-in, or a wall board)', async () => {
    await draw(false);
    await wait(IDLE_MS * 3);
    expect(idled).toBe(0);
  });

  it('a phone woken after an hour asleep goes back as soon as it is looked at', async () => {
    await draw(true);
    // Asleep: no timer ran, but the clock went on.
    vi.setSystemTime(Date.now() + IDLE_MS + 60_000);
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(idled).toBe(1);
  });
});
