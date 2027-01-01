import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 2027-01-01 — THE CONSOLE IS DEPLOYED ON AN ADDRESS OF ITS OWN (ops.…), and every page it does not know is the console again. A link there to a
 * page of the site that started with “/”, or with the address of the page itself, opened the console once more: “Open the Partner app”, a
 * practice round, the terms, and the invitation staff sent to a hub. None of it showed in development, where each app has a server of its own.
 * A link out of the console goes through shared/frontDoor.ts (frontDoorUrl, sitePage, siteOrigin).
 */
const HERE = resolve(__dirname);
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n)) : /\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n) ? [join(dir, n)] : []));
/** The link to a file: its whole address comes from the server, and the page's own is only asked where neither is known. */
const KNOWN = ['FileSheet.tsx'];

describe('a link out of the console', () => {
  const read = files(HERE).map((f) => ({ f, text: readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '') }));

  it('never starts at the console’s own root, and never takes the console’s address for the site’s', () => {
    expect(read.length).toBeGreaterThan(100);
    const own = /href=(?:"|\{["'`])\/(?!\/)|location\??\.(?:origin|host)\b|href=\{\w+\.path\}/;
    // It has to see what it looks for.
    for (const wrong of ['<a href="/terms/">', '<a href={`/@${h}`}>', 'globalThis.location?.origin', '<a href={e.path} target']) expect(own.test(wrong), wrong).toBe(true);
    expect(read.filter(({ f, text }) => own.test(text) && !KNOWN.some((k) => f.endsWith(k))).map(({ f }) => f.slice(HERE.length + 1))).toEqual([]);
  });
});
