/**
 * THE FRONT PAGE'S FIRST WORDS — written from what was built (2026-12-21).
 *
 * The front page's first download carries only the English its first screen shows (src/apps/home/startWords.ts); the
 * common catalogue and the front door's own come straight after (shared/i18n restOfEnglish). This reads the files the
 * built front page starts from (dist/index.html), takes every word key their code names — the way check-words.mjs does —
 * and writes those words, with their English, to startWords.ts.
 *
 *   npm run start-words              # builds the front door, then writes startWords.ts
 *   node scripts/start-words.mjs --built   # from the front door already built in dist/
 * Build the front door again afterwards: its first download then carries the new list.
 *
 * scripts/check-start.mjs fails a build whose first download names a word it does not carry, and
 * src/apps/home/start-words.test.ts fails when a word's English changed in its catalogue and not here.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { namedWords, startFiles } from './words-in-js.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/apps/home/startWords.ts');

/** The catalogues the front door adds (src/apps/home/english.ts) and their exports. */
const CATALOGUES = [
  ['en', 'en'],
  ['en.home', 'enHome'],
  ['en.front', 'enFront'],
  ['en.pages', 'enPages'],
  ['en.for-partners', 'enForPartners'],
  ['en.privacy', 'enPrivacy'],
  ['en.energy', 'enEnergy'],
];

if (!process.argv.includes('--built')) {
  const r = spawnSync(process.execPath, [join(ROOT, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: ROOT, env: { ...process.env, SBG_APP: 'home' }, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const dir = join(ROOT, 'dist');
if (!existsSync(join(dir, 'index.html'))) {
  console.error('start-words: build the front door first (SBG_APP=home vite build)');
  process.exit(1);
}
const named = new Set();
for (const f of startFiles(dir, '/').filter((u) => u.endsWith('.js'))) {
  for (const k of namedWords(readFileSync(join(dir, f), 'utf8'))) named.add(k);
}

const server = await createServer({ configFile: false, root: ROOT, logLevel: 'error', server: { middlewareMode: true }, appType: 'custom', optimizeDeps: { noDiscovery: true } });
const all = {};
try {
  for (const [file, name] of CATALOGUES) {
    const m = await server.ssrLoadModule(join(ROOT, 'src/shared/i18n/catalogs', `${file}.ts`));
    Object.assign(all, m[name]);
  }
} finally {
  await server.close();
}
const keys = Object.keys(all);
const picked = new Set();
for (const k of named) {
  if (k in all) picked.add(k);
  else {
    const stem = k.endsWith('${') ? k.slice(0, -2) : k.endsWith('.') ? k : `${k}.`;
    for (const key of keys) if (key.startsWith(stem)) picked.add(key);
  }
}
if (picked.size < 50) {
  console.error(`start-words: found ${picked.size} words in the first download — did the build or its page change shape?`);
  process.exit(1);
}

/** A string as prettier would quote it: the quote needing fewer escapes, single when even. */
function quote(s) {
  const singles = (s.match(/'/g) || []).length;
  const doubles = (s.match(/"/g) || []).length;
  const q = doubles < singles ? '"' : "'";
  return q + s.replace(/\\/g, '\\\\').replace(new RegExp(q, 'g'), `\\${q}`).replace(/\n/g, '\\n') + q;
}
const lines = [...picked].sort().map((k) => `  ${quote(k)}: ${quote(all[k])},`);
writeFileSync(
  OUT,
  `import type { Messages } from '../../shared/i18n';

/**
 * THE FRONT PAGE'S FIRST WORDS — WRITTEN BY \`npm run start-words\`, NOT BY HAND (scripts/start-words.mjs).
 *
 * Only the English the front page's first download names (2026-12-21: the whole catalogue was 182 KB of it); the rest comes
 * straight after (english.ts). A word changed in its catalogue is changed here by running the script again;
 * start-words.test.ts says which, and check-start.mjs fails a build that names a word missing here.
 */
export const enStart: Partial<Messages> = {
${lines.join('\n')}
};
`,
);
console.log(`start-words: ${picked.size} words of ${keys.length} written to src/apps/home/startWords.ts`);
