// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { useState } from 'preact/hooks';
import { runHook } from '../../shared/hookHarness';
import { followLink, linkLeadsTo, onLaunch, resetLaunchForTests } from '../../shared/launch';
import { useOpenFromLink } from './openFromLink';

/*
 * 2026-12-05 — A STAFF NOTICE OPENS THE CONSOLE AT ITS SCREEN (the owner: "We need notification of staff when they do not
 * have their console open"): "Open" in the bell, with no page loaded again; a notice tapped on the computer, which opens the
 * console at the screen it names, kept through the sign-in; only a screen this person is offered; and nothing at all once
 * the console is closed. Run with the real launch module (shared/launch.ts), as the console runs it.
 */
describe('a staff notice’s link', () => {
  const clean = () => {
    resetLaunchForTests();
    window.history.replaceState(null, '', '/');
  };
  beforeEach(clean);
  afterEach(clean);

  it('“Open” in the bell opens the screen it names, with no page loaded again', async () => {
    const go = vi.fn();
    const run = await runHook(() => useOpenFromLink(['network', 'cases', 'approvals'], go));
    // The bell offers "Open" only for a link that leads somewhere here.
    expect(linkLeadsTo('/?go=cases')).toBe('go');
    expect(followLink('/?go=cases')).toBe(true);
    expect(go).toHaveBeenCalledTimes(1);
    expect(go).toHaveBeenCalledWith('cases');
    await run.stop();
  });

  it('never opens a screen this person is not offered, and opens nothing in its place', async () => {
    const go = vi.fn();
    const run = await runHook(() => useOpenFromLink(['network', 'cases'], go));
    followLink('/?go=rates');
    followLink('/?go=approvals');
    expect(go).not.toHaveBeenCalled();
    await run.stop();
  });

  it('a console a tapped notice opened before anybody signed in opens that screen once they have — and the address forgets it', async () => {
    window.history.replaceState(null, '', '/?go=approvals');
    // The sign-in screen's own help reads how the console was opened before anybody is signed in.
    const stopHelp = onLaunch('guide', () => undefined);
    expect(window.location.search).toBe('');
    // Signed in: the console's screens are drawn, and with them the link is listened for.
    const go = vi.fn();
    const run = await runHook(() => useOpenFromLink(['network', 'approvals'], go));
    expect(go).toHaveBeenCalledWith('approvals');
    expect(go).toHaveBeenCalledTimes(1);
    stopHelp();
    await run.stop();
  });

  it('with no help read first, the address itself is read once signed in', async () => {
    window.history.replaceState(null, '', '/?go=cases');
    const go = vi.fn();
    const run = await runHook(() => useOpenFromLink(['network', 'cases'], go));
    expect(go).toHaveBeenCalledWith('cases');
    // A reload opens the console where it is, not at the notice's screen again.
    expect(window.location.search).toBe('');
    await run.stop();
  });

  it('follows what the person is offered as it changes, and the latest way to go; closed, it opens nothing', async () => {
    const first = vi.fn();
    const second = vi.fn();
    let offer!: (screens: string[]) => void;
    let swap!: () => void;
    const run = await runHook(() => {
      const [screens, setScreens] = useState<string[]>(['network']);
      const [which, setWhich] = useState(0);
      offer = setScreens;
      swap = () => setWhich(1);
      useOpenFromLink(screens, which === 0 ? first : second);
    });
    followLink('/?go=cases');
    expect(first).not.toHaveBeenCalled();
    // A role given while the console is open: the screen it opens is offered at once.
    await run.act(() => offer(['network', 'cases']));
    followLink('/?go=cases');
    expect(first).toHaveBeenCalledWith('cases');
    // Drawn again with another way to go, what is offered unchanged: the newest is the one used.
    await run.act(() => swap());
    followLink('/?go=network');
    expect(second).toHaveBeenCalledWith('network');
    expect(first).toHaveBeenCalledTimes(1);
    // Closed: nothing listens, and the bell offers no "Open" that would go nowhere.
    await run.stop();
    expect(linkLeadsTo('/?go=cases')).toBeNull();
    expect(followLink('/?go=cases')).toBe(false);
  });

  it('is what the console listens with, for the screens it offers this person', () => {
    const app = readFileSync(join(__dirname, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');
    expect(app).toMatch(/\n {2}useOpenFromLink\(available, actions\.go\);\n/);
    // One listener for the console's screens, and it is this one.
    expect(app).not.toMatch(/onLaunch\(/);
    // The bell is in the masthead, for whoever has notices: a member of staff, and nobody else.
    expect(app).toMatch(/\n {2}const notices = actions\.notices\(\);\n/);
    expect(app).toMatch(/<div class="twr-mast__end">\s*(\{\/\*[\s\S]*?\*\/\}\s*)?\{notices \? <NotificationBell api=\{notices\} \/> : null\}/);
  });
});
