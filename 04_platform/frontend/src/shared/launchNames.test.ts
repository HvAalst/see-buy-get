import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { intentOf, withoutIntent } from './launch';
import { LAUNCH_BESIDE, LAUNCH_NAMES, LAUNCH_QUERY } from './launchNames';

/*
 * 2026-12-17 (round 6, Z3) — THE QUERY NAMES A LAUNCH LINK RESERVES ARE ONE LIST (launchNames.ts), and the list drives the stripping.
 * launch.ts reads a link's names and puts the address back without them. A name it strips is not free for an app's own use: an app
 * reading `?record=` for something else would find it gone the moment the app starts (as `driver` would have been, had the record
 * check's line been named so — the Driver app's sign-in hand-over reads that one).
 */
const SRC = 'src';
const RESERVED = new Set([...LAUNCH_NAMES, ...Object.keys(LAUNCH_BESIDE)]);

/**
 * A reserved name an app reads itself — each for its reason, keyed by the file (from src/) and the name. Whoever adds one says why it is
 * the same thing launch.ts reads, or why launch.ts leaves it there; anything else is a name to change.
 */
const READ_ALSO: Record<string, string> = {
  'apps/home/homeNav.ts go': 'the front page’s screen by its key: the same `go` launch.ts reads, handed to the same screens (shared/nav.ts)',
  'apps/home/logic.ts go': 'the front page’s screen by its key, read with its choices (`?go=agents&country=KE`): the same `go`',
  'shared/visits.ts go': 'whether the front page was opened on one of its screens: the same `go`, only that it is there, to count the first page of a visit',
  'apps/home/screens/ContactScreen.tsx about': 'launch.ts takes `about` away only beside a `load` (LAUNCH_BESIDE): the contact form’s own is left',
};

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$|\.d\.ts$/.test(name) ? [path] : [];
  });
}

/** The query names a file reads from an address: `.get('x')`, `.has('x')`, `.getAll('x')` in a file that reads an address at all. */
function namesRead(src: string): string[] {
  if (!/URLSearchParams|searchParams|location\.search/.test(src)) return [];
  return [...src.matchAll(/\.(?:get|has|getAll)\(\s*['"`]([A-Za-z_][A-Za-z0-9_]*)['"`]\s*\)/g)].map((m) => m[1]);
}

describe('the query names a launch link reserves', () => {
  it('are listed once each, the names read beside another included, and each of those beside a listed name', () => {
    const all = [...LAUNCH_NAMES, ...Object.keys(LAUNCH_BESIDE)];
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
    for (const beside of Object.values(LAUNCH_BESIDE)) expect(LAUNCH_NAMES).toContain(beside);
    // Every kind of launch has a name of its own.
    for (const [kind, names] of Object.entries(LAUNCH_QUERY)) expect(names.length, kind).toBeGreaterThan(0);
  });

  it('drive the stripping: every listed name goes, a name beside another goes only with it, anything else stays', () => {
    const q = [...LAUNCH_NAMES, ...Object.keys(LAUNCH_BESIDE)].map((n) => `${n}=x1`).join('&');
    expect(withoutIntent(`https://x.test/app/?${q}&keep=1#top`)).toBe('/app/?keep=1#top');
    for (const [name, beside] of Object.entries(LAUNCH_BESIDE)) {
      expect(withoutIntent(`https://x.test/app/?${name}=x1&keep=1`)).toBe(`/app/?${name}=x1&keep=1`);
      expect(withoutIntent(`https://x.test/app/?${beside}=x1&${name}=x1&keep=1`)).toBe('/app/?keep=1');
    }
    // A link that asks for something by these names is read as asking for it (the list is what launch.ts reads).
    expect(intentOf('/?go=drivers&record=did:glos:d1')).toEqual({ go: 'drivers', record: 'did:glos:d1' });
  });

  it('cover every name launch.ts itself reads from an address', () => {
    const src = readFileSync(join(SRC, 'shared/launch.ts'), 'utf8');
    const read = new Set([...src.matchAll(/\bp\.get\('([a-z_]+)'\)|\bid\('([a-z_]+)'\)|\bfield\('([a-z_]+)'\)/g)].map((m) => m[1] ?? m[2] ?? m[3]));
    expect(read.size).toBeGreaterThan(15);
    expect([...read].filter((n) => !RESERVED.has(n))).toEqual([]);
  });

  it('are read by no app for another purpose: a reserved name read outside launch.ts is the same thing, and says so', () => {
    const found = new Set<string>();
    const stray: string[] = [];
    for (const path of sources(SRC)) {
      const rel = relative(SRC, path).replace(/\\/g, '/');
      if (rel === 'shared/launch.ts' || rel === 'shared/launchNames.ts') continue;
      for (const name of namesRead(readFileSync(path, 'utf8'))) {
        if (!RESERVED.has(name)) continue;
        const key = `${rel} ${name}`;
        if (READ_ALSO[key]) found.add(key);
        else stray.push(`${key}: launch.ts strips ?${name}= from the address — name it otherwise, or say in READ_ALSO why it is the same thing`);
      }
    }
    expect(stray).toEqual([]);
    // An exception no longer read is no longer an exception.
    expect(Object.keys(READ_ALSO).filter((k) => !found.has(k))).toEqual([]);
  });

  it('the guard itself: it finds a stray read, and passes a free one', () => {
    expect(namesRead("const v = new URLSearchParams(location.search).get('record');")).toEqual(['record']);
    expect(namesRead("const v = new URLSearchParams(location.search).get('driver');").filter((n) => RESERVED.has(n))).toEqual([]);
    // A file that reads no address is not one: a map's get is not a query.
    expect(namesRead("const m = new Map(); m.get('box');")).toEqual([]);
  });
});
