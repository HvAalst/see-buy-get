// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { followLink, onLaunch, resetLaunchForTests } from '../launch';
import { forgetPractice, leavesRound, onOutside, stayInRound } from './practice-boot';

/*
 * 2026-12-16 — A LINK OUT OF A PRACTICE ROUND IS NOT FOLLOWED (practice-boot.ts stayInRound): another page or app, a window opened on
 * an address, a notice's link the app has no place for — none opens the real thing outside the round, and the coach is told so it can
 * say it is not part of this practice. A link to one of the app's own screens opens it in the round, as on any day.
 */

const HERE = 'https://app.test/hub/?practice=hub-paid&of=hub.paid';

afterEach(() => {
  forgetPractice();
  resetLaunchForTests();
  document.body.innerHTML = '';
});

/** A link on the page, tapped: whether the page itself would have followed it. */
function tapLink(href: string): boolean {
  const a = document.createElement('a');
  a.setAttribute('href', href);
  a.textContent = 'link';
  document.body.appendChild(a);
  const e = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
  a.dispatchEvent(e);
  return !e.defaultPrevented;
}

describe('what leaves a practice round', () => {
  it('another app, another site, a call or an email leave it; the app’s own page and a file it made do not', () => {
    expect(leavesRound('/agent/', HERE)).toBe(true);
    expect(leavesRound('https://elsewhere.test/', HERE)).toBe(true);
    expect(leavesRound('tel:+254700000000', HERE)).toBe(true);
    expect(leavesRound('mailto:help@example.test', HERE)).toBe(true);
    expect(leavesRound('/hub/?settings=payout', HERE)).toBe(false);
    expect(leavesRound('?go=money', HERE)).toBe(false);
    expect(leavesRound('blob:https://app.test/1234', HERE)).toBe(false);
  });
});

describe('a link in a practice round', () => {
  it('to another page or app is not followed, and the coach is told', () => {
    stayInRound();
    const told: string[] = [];
    const stop = onOutside((href) => told.push(href));
    expect(tapLink('https://elsewhere.test/help')).toBe(false);
    expect(told).toEqual(['https://elsewhere.test/help']);
    stop();
  });

  it('to one of the app’s own screens opens it in the round, without loading the page again', () => {
    stayInRound();
    const told: string[] = [];
    const stop = onOutside((href) => told.push(href));
    const opened: string[] = [];
    const quit = onLaunch('settings', (page) => opened.push(page));
    // Same page: not loaded again (that would be the app without its round), opened inside it.
    expect(tapLink(`${location.pathname}?settings=payout`)).toBe(false);
    expect(opened).toEqual(['payout']);
    expect(told).toEqual([]);
    quit();
    stop();
  });

  it('a window opened on an address is not opened; an empty one (a label to print) is', () => {
    const real = vi.fn(() => null);
    Object.defineProperty(globalThis, 'open', { value: real, configurable: true, writable: true });
    stayInRound();
    const told: string[] = [];
    const stop = onOutside((href) => told.push(href));
    expect(globalThis.open('https://wa.me/254700000000', '_blank')).toBeNull();
    expect(real).not.toHaveBeenCalled();
    expect(told).toEqual(['https://wa.me/254700000000']);
    globalThis.open('', '_blank');
    expect(real).toHaveBeenCalledTimes(1);
    stop();
  });

  it('a notice’s link this app has no place for is not followed (outside a round, nothing is said)', () => {
    const told: string[] = [];
    const stop = onOutside((href) => told.push(href));
    expect(followLink('/?settings=payout')).toBe(false);
    // Not in a round: nothing to tell.
    expect(told).toEqual([]);
    stop();
  });
});
