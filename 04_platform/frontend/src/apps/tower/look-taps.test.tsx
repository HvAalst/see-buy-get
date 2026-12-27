// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { t } from '../../shared/i18n';
import { PALETTE } from '../../shared/palette';
import { tap } from '../../shared/taps';
import { LookPanel } from './screens/LookPanel';
import { LOOK_KEY, lookOf, readLook, setLook, showLook, startLook } from './look';

/*
 * 2026-12-25 — THE CONSOLE, LIGHT OR DARK, TAPPED THROUGH (the owner: "for the staff console, make sure there is a dark modus").
 * In Settings for staff and companies, beside the text size. Three choices: as this computer is set (the start), light, dark. A
 * choice changes the page at once — <html data-look> is what dark.css reads — and is remembered on this computer; "as this
 * computer" forgets it and follows the computer again, also while the console stays open. dark.test.ts measures what the dark
 * looks like; this file holds that the switch reaches it.
 */
const host = document.createElement('div');
document.body.appendChild(host);
const read = (file: string) => readFileSync(join(__dirname, file), 'utf8');
const look = () => document.documentElement.dataset.look;

/** A computer whose own setting the test turns, as a person turns it in their system's settings. */
let computerDark = false;
const followers = new Set<() => void>();
function turnComputer(dark: boolean) {
  computerDark = dark;
  for (const f of [...followers]) f();
}
const realMatch = window.matchMedia;

async function choose(word: string) {
  await tap(host.querySelector('button.cselect__btn'));
  await tap([...document.body.querySelectorAll('button.crow')].find((r) => r.querySelector('.crow__name')?.textContent === word));
}

beforeEach(() => {
  computerDark = false;
  followers.clear();
  window.matchMedia = ((query: string) =>
    ({
      media: query,
      get matches() {
        return /prefers-color-scheme:\s*dark/.test(query) && computerDark;
      },
      addEventListener: (_: string, f: () => void) => followers.add(f),
      removeEventListener: (_: string, f: () => void) => followers.delete(f),
    }) as unknown as MediaQueryList) as typeof window.matchMedia;
  localStorage.removeItem(LOOK_KEY);
  delete document.documentElement.dataset.look;
  document.head.querySelector('meta[name="theme-color"]')?.remove();
  const meta = document.createElement('meta');
  meta.setAttribute('name', 'theme-color');
  meta.setAttribute('content', '#ffffff');
  document.head.appendChild(meta);
});

afterEach(async () => {
  await act(() => render(null, host));
  window.matchMedia = realMatch;
  localStorage.removeItem(LOOK_KEY);
});

describe('the console, light or dark', () => {
  it('is on the settings of a member of staff and of a company, and said on the page before anything is drawn', () => {
    expect(read('screens/StaffSettings.tsx')).toContain('<LookPanel />');
    expect(read('screens/SettingsScreen.tsx')).toContain('<LookPanel />');
    const main = read('main.tsx');
    expect(main).toContain('startLook();');
    expect(main.indexOf('startLook();')).toBeLessThan(main.indexOf('render(<Safe><App />'));
  });

  it('follows the computer until the person chooses, and the choice wins over the computer', () => {
    expect(lookOf('auto', false)).toBe('light');
    expect(lookOf('auto', true)).toBe('dark');
    expect(lookOf('light', true)).toBe('light');
    expect(lookOf('dark', false)).toBe('dark');
    expect(readLook()).toBe('auto');
    localStorage.setItem(LOOK_KEY, 'sepia');
    expect(readLook()).toBe('auto');
  });

  it('Dark changes the page at once and is remembered; "as this computer" forgets it', async () => {
    startLook();
    expect(look()).toBe('light');
    await act(() => render(<LookPanel />, host));
    expect(host.querySelector('button.cselect__btn')?.textContent).toContain(t('tower.look.auto'));

    await choose(t('tower.look.dark'));
    expect(look()).toBe('dark');
    expect(localStorage.getItem(LOOK_KEY)).toBe('dark');
    expect(host.querySelector('button.cselect__btn')?.textContent).toContain(t('tower.look.dark'));
    // The browser's own bar around the page is the night too, not a white band over a dark page.
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe(PALETTE.night);

    await choose(t('tower.look.light'));
    expect(look()).toBe('light');
    expect(localStorage.getItem(LOOK_KEY)).toBe('light');
    expect(document.head.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#ffffff');

    await choose(t('tower.look.auto'));
    expect(localStorage.getItem(LOOK_KEY)).toBeNull();
    expect(look()).toBe('light');
  });

  it('goes dark with the computer while the console is open, unless the person chose', async () => {
    startLook();
    expect(look()).toBe('light');
    turnComputer(true);
    expect(look()).toBe('dark');
    turnComputer(false);
    expect(look()).toBe('light');

    await act(() => setLook('light'));
    turnComputer(true);
    expect(look()).toBe('light');
    await act(() => setLook('auto'));
    expect(look()).toBe('dark');
  });

  it('opens as it was left on this computer, and never fails on a browser that cannot say or keep', () => {
    localStorage.setItem(LOOK_KEY, 'dark');
    expect(showLook()).toBe('dark');
    expect(look()).toBe('dark');
    localStorage.removeItem(LOOK_KEY);
    // A browser with no such question: light, and no error.
    window.matchMedia = undefined as unknown as typeof window.matchMedia;
    expect(() => startLook()).not.toThrow();
    expect(look()).toBe('light');
  });

  it('keeps a picture of a light thing light: a street map, a place on a street, an app’s screen in a lesson', () => {
    const src = (file: string) => readFileSync(join(__dirname, '../..', file), 'utf8');
    expect(src('apps/tower/screens/ZoneAreaMapLeaflet.tsx')).toContain('class="twr-zonemap__map keeps-light"');
    expect(src('apps/tower/screens/TwoPlacesMap.tsx')).toContain('class="twr-places keeps-light"');
    expect(src('shared/ui/PlaceMapLeaflet.tsx')).toContain('class="pmap-leaflet keeps-light"');
    expect(src('shared/learn/pictures.tsx')).toContain('class="train__apart keeps-light"');
    // The day's names are given again on such a picture, the console's own with them, and its words are said dark again.
    expect(src('shared/tokens.css')).toMatch(/\n:root,\r?\n\.keeps-light \{/);
    expect(src('apps/tower/standard.css')).toMatch(/\n:root,\r?\n\.keeps-light \{/);
    expect(src('apps/tower/dark.css')).toMatch(/html\[data-look='dark'\] \.keeps-light \{\s*color: var\(--tx\);/);
    // A map's key shows a fill on the map's own land, not on the page's ground.
    const tower = src('apps/tower/tower.css');
    for (const sel of ['.twr-mapkey__fill {', '.twr-mapkey__pin {', '.twr-zonekey__swatch {']) {
      const at = tower.indexOf('\n' + sel);
      expect(tower.slice(at, tower.indexOf('}', at)), sel).toContain('background: var(--map-land);');
    }
  });
});
