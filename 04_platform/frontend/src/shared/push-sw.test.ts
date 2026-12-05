import { beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

/*
 * A TAPPED NOTICE LANDS IN ITS OWN APP (2026-11-02): the push worker's own script, run in a sandbox. And (2026-12-05) the
 * operator console's worker, the same script as the build writes it for the console: notices, and nothing else.
 */
type Win = { url: string; focused?: boolean; navigatedTo?: string; failNavigate?: boolean };
type Handlers = Record<string, (e: unknown) => void>;

/** The worker loaded at a scope, with the windows the browser has open and what it is given to mark the icon with. */
function load(scope: string, windows: Win[], source = readFileSync('scripts/push-sw.js', 'utf8'), nav: Record<string, unknown> = {}) {
  const handlers: Handlers = {};
  const opened: string[] = [];
  const shown: Array<{ title: string; options: Record<string, unknown> }> = [];
  const clients = windows.map((w) => ({
    url: w.url,
    focus: async () => void (w.focused = true),
    navigate: async (to: string) => {
      if (w.failNavigate) throw new Error('not controlled');
      w.navigatedTo = to;
    },
  }));
  const self = {
    navigator: nav,
    registration: { scope, showNotification: (title: string, options: Record<string, unknown>) => (shown.push({ title, options }), Promise.resolve()) },
    addEventListener: (type: string, fn: (e: unknown) => void) => (handlers[type] = fn),
    clients: { matchAll: async () => clients, openWindow: async (u: string) => void opened.push(u) },
    location: { origin: new URL(scope).origin },
  };
  runInNewContext(source, { self, URL, Promise, fetch: () => Promise.resolve(), console });
  return { handlers, opened, shown, windows };
}

async function tap(scope: string, windows: Win[], link = 'parcels', source?: string) {
  const worker = load(scope, windows, source);
  let waited: Promise<unknown> = Promise.resolve();
  worker.handlers.notificationclick({ notification: { close: () => undefined, data: { link } }, action: '', waitUntil: (p: Promise<unknown>) => (waited = p) });
  await waited;
  return worker;
}

describe('a tapped notice', () => {
  it('brings its own app’s open window forward, at the notice’s place', async () => {
    const { opened, windows } = await tap('https://x.test/driver/', [{ url: 'https://x.test/agent/' }, { url: 'https://x.test/driver/' }]);
    expect(windows[0].focused).toBeUndefined();
    expect(windows[1]).toMatchObject({ focused: true, navigatedTo: 'https://x.test/driver/parcels' });
    expect(opened).toEqual([]);
  });

  it('on the front page, never takes over another app’s window (its scope is the root every app starts with)', async () => {
    const { opened, windows } = await tap('https://x.test/', [{ url: 'https://x.test/driver/' }]);
    expect(windows[0].focused).toBeUndefined();
    expect(opened).toEqual(['https://x.test/parcels']);
  });

  it('opens the link when the open window cannot be sent there, rather than dropping it', async () => {
    const { opened } = await tap('https://x.test/send/', [{ url: 'https://x.test/send/', failNavigate: true }]);
    expect(opened).toEqual(['https://x.test/send/parcels']);
  });
});

describe('the console’s worker (2026-12-05): its notices, and nothing else', () => {
  type Build = (raw: string, opts: { apiBase: string; takesShares: boolean }) => string;
  let build: Build;
  let consoleWorker = '';
  let phoneWorker = '';

  beforeAll(async () => {
    // Through a variable on purpose, as manifest.test.ts does: the config is Node code outside the type-checked tree.
    const CONFIG = '../../vite.config.ts';
    build = ((await import(/* @vite-ignore */ CONFIG)) as { pushWorkerSource: Build }).pushWorkerSource;
    const raw = readFileSync('scripts/push-sw.js', 'utf8');
    consoleWorker = build(raw, { apiBase: 'https://api.x.test', takesShares: false });
    phoneWorker = build(raw, { apiBase: 'https://api.x.test', takesShares: true });
  }, 60_000);

  it('answers no request — what the console shows always comes from the server — where a phone app’s takes what is shared to it', () => {
    expect(Object.keys(load('https://ops.x.test/', [], consoleWorker).handlers).sort()).toEqual(['notificationclick', 'push']);
    expect(Object.keys(load('https://x.test/driver/', [], phoneWorker).handlers).sort()).toEqual(['fetch', 'notificationclick', 'push']);
  });

  it('a tapped notice brings the open console forward, on the screen it names; with none open, it opens one there', async () => {
    const open = await tap('https://ops.x.test/', [{ url: 'https://ops.x.test/' }], '/?go=cases', consoleWorker);
    expect(open.windows[0]).toMatchObject({ focused: true, navigatedTo: 'https://ops.x.test/?go=cases' });
    expect(open.opened).toEqual([]);
    const closed = await tap('https://ops.x.test/', [], '/?go=cases', consoleWorker);
    expect(closed.opened).toEqual(['https://ops.x.test/?go=cases']);
  });

  it('a notice marks the console’s icon with the number it carries: the notices unread in the bell', async () => {
    const marked: unknown[] = [];
    const worker = load('https://ops.x.test/', [], consoleWorker, { setAppBadge: async (n?: number) => void marked.push(n) });
    let waited: Promise<unknown> = Promise.resolve();
    const payload = { kind: 'staff_waiting', title: '2 critical cases nobody has taken', body: 'Open the console and take them.', link: '/?go=cases', tag: 'staff:held', unread: 2 };
    worker.handlers.push({ data: { json: () => payload }, waitUntil: (p: Promise<unknown>) => (waited = p) });
    await waited;
    expect(marked).toEqual([2]);
    expect(worker.shown[0]).toMatchObject({ title: payload.title, options: { tag: 'staff:held', icon: 'https://ops.x.test/icons/icon-192.png', data: { link: '/?go=cases' } } });
  });

  it('is the one the console’s build writes: its worker takes no share, and nothing else is built into it', () => {
    const vite = readFileSync('vite.config.ts', 'utf8').replace(/\r\n/g, '\n');
    const own = vite.slice(vite.indexOf('function noticesOnlyPlugins('), vite.indexOf('\n}\n', vite.indexOf('function noticesOnlyPlugins(')));
    expect(own).toMatch(/\n {4}pushSwPlugin\(\{ takesShares: false \}\),\n/);
    expect(own).not.toMatch(/VitePWA|workbox|injectManifest/i);
  });

  it('a build that cannot say either stops, rather than ship a worker that calls nowhere or answers requests', () => {
    const raw = readFileSync('scripts/push-sw.js', 'utf8');
    expect(() => build(raw.replace("'__SBG_TAKES_SHARES__'", "'yes'"), { apiBase: 'https://api.x.test', takesShares: false })).toThrow(/shares placeholder/);
    expect(() => build(raw.replace("'__SBG_API_BASE__'", "'x'"), { apiBase: 'https://api.x.test', takesShares: false })).toThrow(/API base placeholder/);
  });
});
