/**
 * WORD KEYS IN BUILT CODE — the reading check-words.mjs does, for one file (2026-12-21: shared by check-start.mjs and
 * start-words.mjs, which ask it of the front page's first download alone).
 *
 * A quoted dotted string under a catalogue's namespace is a word: an ENTRY where it stands in an object (after "{" or ","
 * and before ":"), NAMED anywhere else. A named key with a variable end (`agent.status.${s}`, or a prefix ending in ".")
 * stands for every entry under it. A tip's id (src/shared/tips.ts) looks like a key and is not one.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CATALOGS = join(ROOT, 'src/shared/i18n/catalogs');

const namespaces = new Set();
for (const f of readdirSync(CATALOGS).filter((f) => /^en.*\.ts$/.test(f) && !f.includes('.test.'))) {
  for (const m of readFileSync(join(CATALOGS, f), 'utf8').matchAll(/^\s*'([a-z][A-Za-z]*)\.[^']+':/gm)) namespaces.add(m[1]);
}
const tips = new Set([...readFileSync(join(ROOT, 'src/shared/tips.ts'), 'utf8').matchAll(/\|\s*'([a-z][\w.-]+)'/g)].map((m) => m[1]));
if (namespaces.size < 20 || tips.size < 5) throw new Error(`words-in-js: read ${namespaces.size} namespaces and ${tips.size} tip ids — the catalogs or tips.ts moved`);

const QUOTED = /(["'`])([a-z][A-Za-z]*\.[A-Za-z0-9_.-]+(?:\$\{)?)(?:\1|(?<=\$\{))(\s*:)?/g;

/** Another language's word file (`export { x as words }`): not English the app carries. */
export const isLocaleFile = (js) => /export\s*\{\s*\w+\s+as\s+words\s*\}\s*;?\s*$/.test(js.trimEnd());

/** The keys a file's code names, and the entries it carries. */
export function wordsIn(js) {
  const named = new Set();
  const carried = new Set();
  if (isLocaleFile(js)) return { named, carried };
  for (const m of js.matchAll(QUOTED)) {
    if (!namespaces.has(m[2].split('.')[0]) || tips.has(m[2])) continue;
    let before = m.index - 1;
    while (before >= 0 && /\s/.test(js[before])) before -= 1;
    if (m[3] && (js[before] === '{' || js[before] === ',')) carried.add(m[2]);
    else named.add(m[2]);
  }
  return { named, carried };
}

export const namedWords = (js) => wordsIn(js).named;

/** The named keys no carried entry answers. */
export function unanswered(named, carried) {
  const keys = [...carried];
  const under = (stem) => keys.some((k) => k.startsWith(stem));
  return [...named].filter((k) => {
    if (carried.has(k)) return false;
    if (k.endsWith('${')) return !under(k.slice(0, -2));
    if (k.endsWith('.')) return !under(k);
    return !under(`${k}.`);
  });
}

/** The scripts and stylesheets a built page starts from, as paths below its base (check-start.mjs). */
export function startFiles(dir, base) {
  const page = join(dir, 'index.html');
  if (!existsSync(page)) return [];
  return [...readFileSync(page, 'utf8').matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"]+\.(?:js|css))"/g)]
    .map((m) => m[1])
    .filter((u) => u.startsWith(base))
    .map((u) => u.slice(base.length));
}
