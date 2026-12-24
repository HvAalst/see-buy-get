import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { intentOf } from './launch';
import { readDeepLink } from '../apps/home/logic';

/*
 * 2026-11-02 — WHAT THE PHONE KNOWS ABOUT EACH APP (the owner: "make it as native as today can be"), held to what each
 * app's web manifest promises — the manifest the build really writes, from vite.config.ts's manifestFor:
 *
 * - SHORTCUTS, from holding the icon: each opens `?go=<key>`, and the key is a screen of THAT app (its Screen type, read
 *   from its source here; the front page's, the deep links it already follows). Each has its picture, at the size it says.
 * - THE INSTALL WINDOW's pictures of the real app: there, at the size the manifest says, a phone's shape, small enough.
 * - ONE WINDOW: every app brings the open one forward rather than opening a second copy.
 * - THE SHARE LIST: the apps with conversations take a text, a link or photos (2026-11-02), answered by the app's own worker
 *   and handed on at the address shared/launch.ts reads.
 */

type Icon = { src: string; sizes: string; type?: string; purpose?: string };
type Manifest = {
  name?: string;
  short_name?: string;
  start_url?: string;
  scope?: string;
  display?: string;
  orientation?: string;
  icons?: Icon[];
  description?: string;
  shortcuts?: Array<{ name: string; short_name?: string; description?: string; url: string; icons?: Icon[] }>;
  screenshots?: Array<Icon & { form_factor?: string; label?: string }>;
  launch_handler?: { client_mode: string | string[] };
  share_target?: { action: string; method?: string; enctype?: string; params: Record<string, string | Array<{ name: string; accept: string[] }>> };
};

/**
 * The apps that install as phone apps (an offline worker, shortcuts, install pictures): every app's folder but the console's,
 * which since 2026-12-05 installs on a desk for its notices only (vite.config.ts: installable 'notices'). The Business app
 * since 2026-11-02.
 */
const INSTALLABLE = ['agent', 'business', 'driver', 'fleet', 'genesis', 'home', 'mdp', 'partner', 'vendor'];
/** The apps with conversations, which the phone's share list offers. */
const CHATS = ['agent', 'driver', 'fleet', 'genesis', 'vendor'];
/** Where each app's Screen type is written — the Business app's are its sections. */
const SCREENS: Record<string, string> = {
  agent: 'agent/useAgentApp.ts',
  business: 'business/logic.ts',
  driver: 'driver/useDriverApp.ts',
  fleet: 'fleet/useFleetApp.ts',
  genesis: 'genesis/useSendApp.ts',
  home: 'home/useHomeApp.ts',
  mdp: 'mdp/useMdpApp.ts',
  // 2026-11-20 — the Partner app's are its sections, as the Business app's are.
  partner: 'partner/logic.ts',
  vendor: 'vendor/useVendorApp.ts',
};

/** The keys of an app's `export type Screen = 'a' | 'b' …;` (the Business app's `Section`), read from its source. */
function screensOf(app: string): string[] {
  const src = readFileSync(join('src', 'apps', ...SCREENS[app].split('/')), 'utf8');
  const decl = /export type (?:Screen|Section)\s*=([^;]+);/.exec(src);
  return decl ? [...decl[1].matchAll(/'([a-z]+)'/g)].map((m) => m[1]) : [];
}

/** A PNG's width and height from its header, or null when the file is missing or is not a PNG. */
function pngSize(app: string, src: string): { width: number; height: number; bytes: number } | null {
  let png: Uint8Array;
  try {
    png = readFileSync(join('src', 'apps', app, 'public', ...src.split('/')));
  } catch {
    return null;
  }
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.byteLength < 24 || sig.some((b, i) => png[i] !== b) || String.fromCharCode(...png.subarray(12, 16)) !== 'IHDR') return null;
  const head = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: head.getUint32(16), height: head.getUint32(20), bytes: png.byteLength };
}

const sizeOf = (sizes: string) => {
  const [width, height] = sizes.split('x').map(Number);
  return { width, height };
};

let manifests: Record<string, Manifest> = {};
let towerManifest: Manifest = {};

beforeAll(async () => {
  // Through a variable on purpose: the config is Node code outside the type-checked tree, and a literal import would pull
  // it (and the Node types it needs) into the browser code's compile.
  const CONFIG = '../../vite.config.ts';
  const config = (await import(/* @vite-ignore */ CONFIG)) as { manifestFor(id: string): Manifest };
  manifests = Object.fromEntries(INSTALLABLE.map((id) => [id, config.manifestFor(id)]));
  towerManifest = config.manifestFor('tower');
}, 60_000);

describe('the apps that install', () => {
  it('are every app but the console, which installs for its notices only, and a television’s page — the Business app among them, since 2026-11-02', () => {
    const apps = readdirSync(join('src', 'apps'), { withFileTypes: true })
      .filter((e) => e.isDirectory() && e.name !== 'tower')
      .map((e) => e.name)
      .sort();
    // 2026-12-24 — a television's page is a bookmark on the television, never installed.
    expect(apps.filter((a) => a !== 'tv')).toEqual(INSTALLABLE);
    const config = readFileSync('vite.config.ts', 'utf8');
    // Read from each app's own entry: the console's says it installs for its notices; the Business app's installs whole.
    const entry = (id: string) => new RegExp(`\\n  ${id}: \\{([\\s\\S]*?)\\n  \\},`).exec(config)?.[1] ?? '';
    expect(entry('tower')).toMatch(/installable: 'notices'/);
    expect(entry('tower')).toMatch(/desk: true/);
    expect(entry('tv')).toMatch(/installable: false/);
    expect(entry('business')).toMatch(/base: '\/business\/'/);
    expect(entry('business')).not.toMatch(/installable: (false|'notices')/);
  });
});

describe('the console (2026-12-05: installed on a desk, for its notices)', () => {
  it('has its name and its icons, at the sizes it says, and opens in the window already open', () => {
    const m = towerManifest;
    expect(m.name?.trim()).toBeTruthy();
    expect(m.short_name?.length ?? 99).toBeLessThanOrEqual(12);
    expect(m.description?.length ?? 0).toBeGreaterThan(40);
    expect(m).toMatchObject({ start_url: '/', scope: '/', display: 'standalone' });
    const icons = m.icons ?? [];
    expect(icons.map((i) => `${i.sizes}${i.purpose ? ` ${i.purpose}` : ''}`).sort()).toEqual(['192x192', '512x512', '512x512 maskable']);
    for (const icon of icons) expect({ src: icon.src, ...pngSize('tower', icon.src) }).toMatchObject({ src: icon.src, ...sizeOf(icon.sizes) });
    const mode = m.launch_handler?.client_mode;
    expect(Array.isArray(mode) ? mode[0] : mode).toBe('focus-existing');
  });

  it('has nothing a phone app has: a desk turns no screen, and there are no shortcuts, install pictures or share list', () => {
    const m = towerManifest;
    expect(m.orientation).toBeUndefined();
    expect(m.shortcuts ?? []).toEqual([]);
    expect(m.screenshots ?? []).toEqual([]);
    expect(m.share_target).toBeUndefined();
  });

  it('is linked from its page with the sign-in of the gate in front of it, so the browser may read it there', () => {
    // The console stands behind its own entrance (an access gate or an address list): a manifest fetched without it is refused.
    const page = readFileSync(join('src', 'apps', 'tower', 'index.html'), 'utf8');
    expect(page).toMatch(/<link rel="manifest" href="manifest\.webmanifest" crossorigin="use-credentials" \/>/);
    expect(page).toMatch(/<link rel="apple-touch-icon" href="icons\/apple-touch-icon\.png" \/>/);
    expect(pngSize('tower', 'icons/apple-touch-icon.png')).not.toBeNull();
  });
});

describe.each(INSTALLABLE)('the %s app', (app) => {
  it('offers its most common jobs from its icon, each a screen of its own', () => {
    const screens = screensOf(app);
    // Proof the Screen type was read: a screen every reader of the app knows is among them.
    const known: Record<string, string> = { agent: 'accept', business: 'exports', driver: 'board', fleet: 'runs', genesis: 'track', home: 'market', mdp: 'sort', partner: 'hands', vendor: 'mint' };
    expect(screens).toContain(known[app]);

    const shortcuts = manifests[app].shortcuts ?? [];
    expect(shortcuts.length).toBeGreaterThanOrEqual(2);
    expect(shortcuts.length).toBeLessThanOrEqual(4);
    const keys = shortcuts.map((s) => {
      const go = intentOf(s.url)?.go;
      expect(s.url).toBe(`./?go=${go}`);
      expect(screens).toContain(go);
      // The front page follows its own deep links (logic.ts), and only those.
      if (app === 'home') expect(readDeepLink(`?go=${go}`)).toEqual({ go });
      expect(s.name.trim()).not.toBe('');
      expect(s.description?.trim()).toBeTruthy();
      // The label under a shortcut is cut at about twelve characters, as an app's own is.
      expect(s.short_name?.length ?? 99).toBeLessThanOrEqual(12);
      return go;
    });
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('has a picture for every shortcut, at the size it says', () => {
    for (const s of manifests[app].shortcuts ?? []) {
      const icons = s.icons ?? [];
      expect(icons.map((i) => i.sizes).sort()).toEqual(['192x192', '96x96']);
      for (const icon of icons) {
        expect(icon.type).toBe('image/png');
        expect({ src: icon.src, ...pngSize(app, icon.src) }).toMatchObject({ src: icon.src, ...sizeOf(icon.sizes) });
      }
    }
  });

  it('shows the install window pictures of the real app, a phone’s shape and small enough to fetch', () => {
    const m = manifests[app];
    expect(m.description?.length ?? 0).toBeGreaterThan(40);
    const shots = m.screenshots ?? [];
    expect(shots.length).toBeGreaterThanOrEqual(2);
    expect(shots.length).toBeLessThanOrEqual(3);
    for (const shot of shots) {
      expect(shot.form_factor).toBe('narrow');
      expect(shot.label?.trim()).toBeTruthy();
      expect(shot.type).toBe('image/png');
      const want = sizeOf(shot.sizes);
      const got = pngSize(app, shot.src);
      expect({ src: shot.src, ...got }).toMatchObject({ src: shot.src, ...want });
      // Chrome's rules for the richer install window: each side 320–3840 px, the long side at most 2.3 times the short.
      expect(Math.min(want.width, want.height)).toBeGreaterThanOrEqual(320);
      expect(Math.max(want.width, want.height)).toBeLessThanOrEqual(3840);
      expect(Math.max(want.width, want.height) / Math.min(want.width, want.height)).toBeLessThanOrEqual(2.3);
      expect(got!.bytes).toBeLessThan(300 * 1024);
    }
  });

  it('brings the window already open forward instead of opening a second one', () => {
    const mode = manifests[app].launch_handler?.client_mode;
    expect(Array.isArray(mode) ? mode[0] : mode).toBe('focus-existing');
  });

  it(CHATS.includes(app) ? 'is in the phone’s share list, for a text, a link or photos' : 'is not in the share list: it has no conversations', () => {
    const target = manifests[app].share_target;
    if (!CHATS.includes(app)) {
      expect(target).toBeUndefined();
      return;
    }
    // 2026-11-02 — photos too: a POST the app's own worker answers on the phone (scripts/push-sw.js), at an address of its own.
    expect(target).toEqual({
      action: './share-target',
      method: 'POST',
      enctype: 'multipart/form-data',
      params: { title: 'share_title', text: 'share_text', url: 'share_url', files: [{ name: 'share_files', accept: ['image/*'] }] },
    });
    // The worker reads the fields by these names, and opens the app where shared/launch.ts reads them: the words as the GET
    // share left them, the photos by the name they wait under.
    const worker = readFileSync(join('scripts', 'push-sw.js'), 'utf8');
    for (const name of ['share_title', 'share_text', 'share_url', 'share_files']) expect(worker).toContain(`'${name}'`);
    expect(worker).toContain(`var SHARE_ACTION = '${target!.action.replace('./', '')}'`);
    const words = Object.entries(target!.params as Record<string, unknown>).filter(([, name]) => typeof name === 'string');
    const q = words.map(([k, name]) => `${name}=${encodeURIComponent(`a ${k}`)}`).join('&');
    expect(intentOf(`./?${q}`)?.share).toEqual({ title: 'a title', text: 'a text', url: 'a url' });
    expect(intentOf('./?share_files=k3x9a1')?.files).toBe('k3x9a1');
  });
});

describe('what a first visit downloads', () => {
  it('leaves out the install pictures and the shortcuts’ icons: only the phone fetches them, at install', () => {
    const config = readFileSync('vite.config.ts', 'utf8');
    const ignores = /globIgnores:\s*\[([\s\S]*?)\],\s*\n/.exec(config)?.[1] ?? '';
    expect(ignores).toContain("'**/PlaceMapLeaflet-*.js'");
    expect(ignores).toContain("'screenshots/**'");
    expect(ignores).toContain("'icons/shortcuts/**'");
  });
});
