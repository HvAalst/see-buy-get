// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { followLink, resetLaunchForTests } from './launch';
import { useScreenNav } from './nav';

/*
 * 2026-12-04 — A `?go=` THAT IS A SHEET, NOT A SCREEN (the review of 12-04): a driver's badge given a new code is told in the
 * bell with `/?go=badge`, and one tap must open "Show my badge" — a sheet on the home screen, not a screen of its own. The
 * shared navigation opens the screens it knows and hands anything else to the app; before, it dropped it, and the tap
 * went nowhere.
 */
type S = 'home' | 'loads';

function Shell({ seen, opened }: { seen: string[]; opened: string[] }) {
  useScreenNav<S>({ screen: 'home', home: 'home', tabs: ['loads'], ready: true, go: (to) => void opened.push(to), launch: ['home', 'loads'], other: (key) => void seen.push(key) });
  return null;
}

afterEach(() => resetLaunchForTests());

describe('a notice’s link to a sheet on a screen', () => {
  it('a screen opens as before; a key that is no screen is handed to the app, once', async () => {
    const seen: string[] = [];
    const opened: string[] = [];
    const host = document.createElement('div');
    await act(() => render(<Shell seen={seen} opened={opened} />, host));
    expect(followLink('/?go=badge')).toBe(true);
    expect(seen).toEqual(['badge']);
    expect(opened).toEqual([]);
    expect(followLink('/?go=loads')).toBe(true);
    await act(() => undefined);
    expect(opened).toContain('loads');
    expect(seen).toEqual(['badge']);
    await act(() => render(null, host));
  });
});
