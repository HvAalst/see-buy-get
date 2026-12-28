/**
 * EVERY APP STARTS FROM WHAT IT SAVED ON THE FIRST VISIT — checked on what was built.
 *
 * An app with a service worker copies a list of its files on the first visit, so the next opening works without signal,
 * on a phone in a place with thin data. Two ways that broke without any test seeing it (2026-10-23): a file
 * the page starts from was left off that list (the list leaves some files to be fetched when needed — vite.config.ts
 * ROOT_ON_DEMAND — and named the prerender entry among them), and the front page started from the prerender entry at
 * all — the build-time script, with the help's words and the page heads — because the prerender plugin chunks it with
 * the page on Linux and not on Windows.
 *
 * So this reads each built app's page and its service worker: every script and stylesheet the page starts from is on
 * the first visit's list; and the front page starts from nothing of the prerender entry's.
 *
 * 2026-12-10 — AND THE FRONT PAGE'S FIRST DOWNLOAD HAS A LIMIT (the coordinator's round 7, after the front page took on the
 * shared navigation: "the loading time of the homepage should be short for a low quality phone with poor connection", the
 * user, 2026-10-23). Every script and stylesheet the front page starts from, compressed as a phone receives it (gzip), is at
 * most FIRST_DOWNLOAD_LIMIT_KIB. On 2026-12-10 it was 159.4 KiB (163,203 bytes, built on Windows); the limit sits just above that, so growth is a
 * decision somebody makes — raise the number here, in the same commit, saying why — never something that happens unseen.
 * Fonts and pictures are not counted: the page is readable without them.
 *
 * 2026-12-10 — and one parcel's journey, the front page's animation (the owner, round 12), is in a file of its own that no
 * file the page starts from carries: it is fetched when its section comes near the screen.
 *
 *   node scripts/check-start.mjs              # every app
 *   node scripts/check-start.mjs home agent   # some
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { unanswered, wordsIn } from './words-in-js.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The front page's first download, scripts and stylesheets gzipped, at most (KiB). See the header. */
const FIRST_DOWNLOAD_LIMIT_KIB = 164;

/** Where each app is built to (the APPS registry in vite.config.ts: its `base`, the console to dist-console/). */
const DIRS = { home: 'dist', tower: 'dist-console', genesis: 'dist/send' };
const dirOf = (app) => join(ROOT, DIRS[app] ?? `dist/${app}`);

const discovered = readdirSync(join(ROOT, 'src/apps'), { withFileTypes: true })
  .filter((e) => e.isDirectory() && existsSync(join(ROOT, 'src/apps', e.name, 'index.html')))
  .map((e) => e.name);
const apps = process.argv.slice(2).length ? process.argv.slice(2) : discovered;

let failed = false;
let checked = 0;
for (const app of apps) {
  const dir = dirOf(app);
  const page = join(dir, 'index.html');
  if (!existsSync(page)) {
    console.error(`check-start: ${app} — nothing built at ${page}`);
    failed = true;
    continue;
  }
  const html = readFileSync(page, 'utf8');
  // What the page starts from: its scripts, the modules it preloads, its stylesheets — as paths below the app's base.
  const base = app === 'home' || app === 'tower' ? '/' : `/${dir.slice(join(ROOT, 'dist').length + 1).replace(/\\/g, '/')}/`;
  const starts = [...html.matchAll(/<(?:script[^>]*\ssrc|link[^>]*\shref)="([^"]+\.(?:js|css))"/g)]
    .map((m) => m[1])
    .filter((u) => u.startsWith(base))
    .map((u) => u.slice(base.length));
  if (!starts.some((u) => u.endsWith('.js'))) {
    console.error(`check-start: ${app} — read no script from ${page}; did its page change shape?`);
    failed = true;
    continue;
  }
  const problems = [];
  if (app === 'home') {
    // The prerender entry is the build-time script: a visitor never needs it.
    for (const u of starts) if (/(^|\/)prerenderEntry-/.test(u)) problems.push(`starts from the prerender entry ${u} — build-time code in every visitor's download`);
    // The first download, as a phone receives it: over the limit is a problem until somebody decides it (the header).
    const bytes = starts.reduce((n, u) => n + (existsSync(join(dir, u)) ? gzipSync(readFileSync(join(dir, u)), { level: 9 }).length : 0), 0);
    const kib = (bytes / 1024).toFixed(1);
    if (bytes > FIRST_DOWNLOAD_LIMIT_KIB * 1024) problems.push(`the first download is too heavy: ${kib} KiB gzipped, over the limit of ${FIRST_DOWNLOAD_LIMIT_KIB} KiB — make it lighter, or raise FIRST_DOWNLOAD_LIMIT_KIB in this script saying why`);
    else console.log(`check-start: home's first download is ${kib} KiB gzipped, within ${FIRST_DOWNLOAD_LIMIT_KIB} KiB`);
    // 2026-12-10 — one parcel's journey (screens/ParcelJourney.tsx, the owner's animation) is fetched near the screen, never
    // in the first download: built into a file of its own, and nothing the page starts from carries it.
    const assets = existsSync(join(dir, 'assets')) ? readdirSync(join(dir, 'assets')) : [];
    const journey = assets.filter((f) => /^ParcelJourney-[\w-]+\.js$/.test(f));
    const carried = starts.filter((u) => /(^|\/)ParcelJourney-/.test(u) || (existsSync(join(dir, u)) && readFileSync(join(dir, u), 'utf8').includes('jr__stop')));
    if (!journey.length) problems.push('built no assets/ParcelJourney-*.js of its own — has one parcel’s journey been drawn into the first download?');
    for (const u of carried) problems.push(`starts from ${u}, which carries one parcel’s journey — it is fetched near the screen, never in the first download`);
    if (journey.length && !carried.length) console.log(`check-start: one parcel's journey is in assets/${journey[0]}, not in the first download`);
    // 2026-12-10 (round 15) — of installing, only the part that keeps the browser's offer (shared/installOffer.ts) is in
    // the first download; the install check and the call (shared/install.ts, which alone writes 'sbg.installed:') come
    // later, and only where installing could be offered: a computer with no offer never fetches them.
    const install = starts.filter((u) => existsSync(join(dir, u)) && readFileSync(join(dir, u), 'utf8').includes('sbg.installed:'));
    for (const u of install) problems.push(`starts from ${u}, which carries the install check (shared/install.ts) — only the offer's keeper (installOffer.ts) belongs in the first download`);
    if (!install.length) console.log("check-start: of installing, only the offer's keeper is in the first download");
    // 2026-12-21 — the help articles' list (shared/guide/articles.ts, ~40 KB) is fetched with the help screens, never in the
    // first download: reaching it from the front page's help addresses cost 4.4 KiB gzipped (shared/guide/helpGroups.ts).
    const help = starts.filter((u) => existsSync(join(dir, u)) && readFileSync(join(dir, u), 'utf8').includes('shop-place-hours-photo'));
    for (const u of help) problems.push(`starts from ${u}, which carries the help articles' list (shared/guide/articles.ts) — it belongs with the help screens, never in the first download`);
    if (!help.length) console.log('check-start: the help articles are not in the first download');
    // 2026-12-21 — the first download carries only the English its first screen shows (src/apps/home/startWords.ts), the rest
    // comes straight after: every word it names must be among the words it carries, or the front page shows a key.
    const named = new Set();
    const words = new Set();
    for (const u of starts.filter((f) => f.endsWith('.js') && existsSync(join(dir, f)))) {
      const w = wordsIn(readFileSync(join(dir, u), 'utf8'));
      w.named.forEach((k) => named.add(k));
      w.carried.forEach((k) => words.add(k));
    }
    // The help's words come with the help, before a help sheet or page is drawn (shared/i18n loadHelpWords): never first.
    for (const f of ['en.help.ts', 'en.abbr.ts']) {
      for (const m of readFileSync(join(ROOT, 'src/shared/i18n/catalogs', f), 'utf8').matchAll(/^\s*'([^']+)':/gm)) words.add(m[1]);
    }
    const missing = unanswered(named, words);
    if (named.size < 50) problems.push(`read ${named.size} word keys in the first download — did the build change shape?`);
    else if (missing.length) problems.push(`the first download names ${missing.length} word(s) it does not carry (${missing.slice(0, 12).join(', ')}${missing.length > 12 ? ', …' : ''}) — they would show as keys: run npm run start-words and build again`);
    else console.log(`check-start: the first download carries every word it names (${named.size} named, ${words.size} carried)`);
  }
  const sw = join(dir, 'sw.js');
  if (existsSync(sw)) {
    const saved = new Set([...readFileSync(sw, 'utf8').matchAll(/url:"([^"]+)"/g)].map((m) => m[1]));
    if (saved.size < 5) problems.push(`its service worker lists ${saved.size} files — did sw.js change shape?`);
    for (const u of starts) if (!saved.has(u)) problems.push(`starts from ${u}, which the first visit does not save — without signal the next opening fails`);
    // 2026-12-28 — the front page's worker throws nothing away: its address begins every other app's, and Workbox's clean-up goes by that (vite.config.ts).
    if (app === 'home' && readFileSync(sw, 'utf8').includes('cleanupOutdatedCaches')) problems.push("its service worker cleans up kept files by address, and so removes every other app's: without signal those no longer open (vite.config.ts cleanupOutdatedCaches)");
  }
  checked++;
  if (problems.length) {
    failed = true;
    console.error(`\ncheck-start: the ${app} app —`);
    for (const p of problems) console.error(`  ${p}`);
  } else {
    console.log(`check-start: ${app} starts from ${starts.length} file(s)${existsSync(sw) ? ', every one saved on the first visit' : ' (no service worker)'}`);
  }
}
if (!checked && !failed) {
  console.error('check-start: no app checked');
  failed = true;
}
if (failed) process.exit(1);
