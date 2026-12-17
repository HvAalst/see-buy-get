// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { afterEach, describe, expect, it } from 'vitest';
import { followLink, linkLeadsTo, resetLaunchForTests } from '../shared/launch';
import { useScreenNav } from '../shared/nav';

/*
 * 2026-12-16 (round 3, N1) — EVERY `?go=` A SHOP'S OR A HUB'S NOTICE CARRIES OPENS SOMETHING, IN ONE TAP. The Shop app and the Hub
 * app listen for `go` through the shared navigation (shared/nav.ts useScreenNav), as every phone app does: a screen in the app's
 * LAUNCH opens; any other key is handed to the app's own `other`, which opens a sheet on a screen. A second `onLaunch('go', …)` in the
 * app would run every link twice. What is held here: each `?go=` the server sends a shop or a hub is one or the other — `home` first,
 * the declaration's notice — and the bell offers "Open" for it; and an app's sheets are asked in one chain, so one tap opens one sheet
 * (the Hub app's `pin` fell through to its people sheet as well).
 */
const backend = (file: string) => readFileSync(join('..', 'backend', 'src', 'modules', 'pudo', file), 'utf8');
const shell = (folder: 'agent' | 'mdp') => readFileSync(join(__dirname, folder, 'app.tsx'), 'utf8').replace(/\r\n/g, '\n');

/** The screens a link may open, as the app lists them (`const LAUNCH = screensOf<Screen>({…})`, less any it filters out). */
function launchOf(src: string): string[] {
  const m = src.match(/const LAUNCH = screensOf<Screen>\(\{([^}]*)\}\)([^;\n]*)/);
  if (!m) return [];
  return [...m[1].matchAll(/(\w+): true/g)].map((k) => k[1]).filter((k) => !m[2].includes(`'${k}'`));
}

/** The body of an app's `other: (key) => { … }`, to its own closing brace. */
function otherOf(src: string): string {
  const at = src.indexOf('other: (key) =>');
  if (at < 0) return '';
  const open = src.indexOf('{', at);
  let depth = 0;
  for (let i = open; i < src.length; i += 1) {
    if (src[i] === '{') depth += 1;
    else if (src[i] === '}') {
      depth -= 1;
      if (depth === 0) return src.slice(open, i + 1);
    }
  }
  return '';
}

/** Each `?go=` the server puts on a notice to a shop or a hub, and a file that sends it. */
const SENT: Array<{ app: 'agent' | 'mdp'; key: string; file: string }> = [
  // The shop.
  { app: 'agent', key: 'home', file: 'record-declaration.service.ts' },
  { app: 'agent', key: 'takeout', file: 'shop-take-out.service.ts' },
  { app: 'agent', key: 'bag', file: 'pickup-ahead.service.ts' },
  { app: 'agent', key: 'shelf', file: 'notification-dispatcher.service.ts' },
  { app: 'agent', key: 'handover', file: 'notification-dispatcher.service.ts' },
  { app: 'agent', key: 'handovers', file: 'counter-handover.service.ts' },
  { app: 'agent', key: 'people', file: 'notification-dispatcher.service.ts' },
  { app: 'agent', key: 'name', file: 'notification-dispatcher.service.ts' },
  { app: 'agent', key: 'pin', file: 'notification-dispatcher.service.ts' },
  { app: 'agent', key: 'hours', file: 'shop-hours.service.ts' },
  // The hub.
  { app: 'mdp', key: 'home', file: 'record-declaration.service.ts' },
  { app: 'mdp', key: 'load', file: 'mdp.service.ts' },
  { app: 'mdp', key: 'newtote', file: 'notification-dispatcher.service.ts' },
  { app: 'mdp', key: 'sort', file: 'route-plan.service.ts' },
  { app: 'mdp', key: 'people', file: 'notification-dispatcher.service.ts' },
  { app: 'mdp', key: 'name', file: 'notification-dispatcher.service.ts' },
  { app: 'mdp', key: 'pin', file: 'notification-dispatcher.service.ts' },
  { app: 'mdp', key: 'clock', file: 'notification-dispatcher.service.ts' },
  { app: 'mdp', key: 'drop', file: 'closed-box.service.ts' },
];

/** The app's navigation as it runs, on a screen other than home: what it opened, and what it handed to the app. */
function Shell({ launch, opened, handed }: { launch: string[]; opened: string[]; handed: string[] }) {
  useScreenNav<string>({ screen: 'settings', home: 'home', tabs: [], ready: true, go: (to) => void opened.push(to), launch, other: (key) => void handed.push(key) });
  return null;
}

afterEach(() => resetLaunchForTests());

describe('a shop’s or a hub’s notice opens where its link says', () => {
  it('each link is one the server sends', () => {
    // As written, or with the boxes it names after it (`/?go=handover&box=…`, 2026-12-17).
    for (const { key, file } of SENT) expect(backend(file).includes(`'/?go=${key}'`) || backend(file).includes('`/?go=' + key + '&'), `${file}: ?go=${key}`).toBe(true);
  });

  it.each(SENT)('the $app app opens ?go=$key — a screen it lists, or a sheet its own hook names', ({ app, key }) => {
    const src = shell(app);
    const launch = launchOf(src);
    expect(launch.length, `${app} has no LAUNCH`).toBeGreaterThan(3);
    if (launch.includes(key)) return;
    expect(otherOf(src), `${app}: ?go=${key} opens nothing`).toContain(`'${key}'`);
  });

  it.each(['agent', 'mdp'] as const)('the %s app: “Open” on /?go=home goes home, through the listener its navigation keeps — once', async (app) => {
    const launch = launchOf(shell(app));
    const opened: string[] = [];
    const handed: string[] = [];
    const host = document.createElement('div');
    await act(() => render(<Shell launch={launch} opened={opened} handed={handed} />, host));
    // The bell offers "Open" only for a link that leads somewhere here.
    expect(linkLeadsTo('/?go=home')).toBe('go');
    expect(followLink('/?go=home')).toBe(true);
    await act(() => undefined);
    expect(opened).toEqual(['home']);
    // Every other key its notices carry: a screen opened, or handed to the app — never dropped.
    for (const { key } of SENT.filter((s) => s.app === app && s.key !== 'home')) {
      opened.length = 0;
      handed.length = 0;
      expect(followLink(`/?go=${key}`), key).toBe(true);
      await act(() => undefined);
      expect([...opened, ...handed], key).toEqual([key]);
    }
    await act(() => render(null, host));
  });

  it.each(['agent', 'mdp'] as const)('the %s app keeps one listener for `go`: its navigation’s, never a second that would open each link twice', (app) => {
    const src = shell(app);
    expect(src).toMatch(/useScreenNav<Screen>\(\{[\s\S]*?launch: LAUNCH,/);
    expect(src).not.toMatch(/onLaunch\('go'/);
  });

  it.each(['agent', 'mdp'] as const)('the %s app asks its sheets in one chain: one tap, one sheet', (app) => {
    const body = otherOf(shell(app));
    // From the screen the sheets are on: each key's own setter, every one after the first an `else`.
    const sheets = body.slice(body.lastIndexOf('actions.go('));
    expect(sheets.match(/^\s*if \(key ===/gm), `${app}: a key falls through to the next sheet`).toHaveLength(1);
    expect(sheets).toMatch(/else set\w+Ask\(Date\.now\(\)\);/);
  });

  it.each(['agent', 'mdp'] as const)('the %s app gives every sheet key it lets through its own branch: only one falls to the last sheet', (app) => {
    const body = otherOf(shell(app));
    // The keys let through to the sheets (`if (key !== 'a' && key !== 'b') return;`), and the keys with a sheet of their own.
    const gate = body.match(/if \((key !== '\w+'(?: && )?)+\) return;/)?.[0] ?? '';
    const through = [...gate.matchAll(/key !== '(\w+)'/g)].map((m) => m[1]);
    const own = [...body.matchAll(/key === '(\w+)'\) set\w+Ask\(/g)].map((m) => m[1]);
    expect(through.length, `${app}: no gate before its sheets`).toBeGreaterThan(1);
    // A branch for a key the gate never lets through is dead, and that key's link falls to the last sheet instead.
    for (const k of own) expect(through, `${app}: a sheet for '${k}', which never reaches it`).toContain(k);
    expect(through.filter((k) => !own.includes(k)), `${app}: keys falling to the last sheet`).toHaveLength(1);
  });
});
