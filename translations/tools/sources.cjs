// What a language translates, read from the English as it stands now. Shared by extract.cjs and build.cjs.
//   app  — the apps' words: catalogs/en.ts (→ words/<lang>/base.ts) and catalogs/en.<file>.ts (→ words/<lang>/<file>.ts)
//   srv  — the server's notices, mails and refusals: notice-words/en/<file>.ts (→ notice-words/<lang>/<file>.ts)
//   trn  — the training lessons: training-content/<lesson>.en.ts (→ training-content/<lesson>.<lang>.ts), each text a leaf
// English is read by bundling each file with esbuild (no TypeScript run, no server, no test): light on the machine.
const fs = require('fs');
const path = require('path');
const ROOT = 'C:/Users/yukel/Documents/Projects/GLOS/04_platform';
const FE = ROOT + '/frontend';
const BE = ROOT + '/backend/src/modules/pudo';
const esbuild = require(FE + '/node_modules/esbuild');
const TMP = path.join(__dirname, '.bundles');

function load(file) {
  fs.mkdirSync(TMP, { recursive: true });
  const out = path.join(TMP, path.basename(file).replace(/\.ts$/, '') + '-' + Buffer.from(file).toString('base64url').slice(-12) + '.cjs');
  esbuild.buildSync({ entryPoints: [file], bundle: true, platform: 'node', format: 'cjs', outfile: out, logLevel: 'error' });
  delete require.cache[require.resolve(out)];
  return require(out);
}

/**
 * The apps' words, by words file: [{ file, english: { key: text } }]. Each file's KEY SET is a complete language's
 * (words/bg/<file>.ts — the guard holds every language to the English, so its keys are exactly the phrases that file
 * carries); the English is the catalogues' as they stand now. A catalogue that imports another carries both, so the
 * catalogues alone cannot say which file a key belongs to.
 */
const KEYS_FROM = FE + '/src/shared/i18n/words/bg';
function appSources() {
  const dir = FE + '/src/shared/i18n/catalogs';
  const english = {};
  for (const f of fs.readdirSync(dir).filter((x) => /^en(\.[a-z-]+)?\.ts$/.test(x))) {
    const mod = load(path.join(dir, f));
    for (const v of Object.values(mod)) if (v && typeof v === 'object' && !Array.isArray(v)) for (const [k, s] of Object.entries(v)) if (typeof s === 'string') english[k] = s;
  }
  return fs
    .readdirSync(KEYS_FROM)
    .filter((f) => f.endsWith('.ts'))
    .sort()
    .map((f) => {
      const src = fs.readFileSync(path.join(KEYS_FROM, f), 'utf8');
      const keys = [...src.matchAll(/^\s*("(?:[^"\\]|\\.)*"):/gm)].map((m) => JSON.parse(m[1]));
      const own = {};
      for (const k of keys) {
        if (english[k] == null) throw new Error(`words/bg/${f}: ${k} has no English now`);
        own[k] = english[k];
      }
      return { file: f.replace(/\.ts$/, ''), english: own };
    });
}

/** The server's words, by file: [{ file, constName, english }]. */
function srvSources() {
  const dir = BE + '/notice-words/en';
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .sort()
    .map((f) => {
      const src = fs.readFileSync(path.join(dir, f), 'utf8');
      const names = [...src.matchAll(/^export const (EN_[A-Z0-9_]+)\b/gm)].map((m) => m[1]);
      if (names.length !== 1) throw new Error(`notice-words/en/${f}: expected one EN_ export, found ${names.join(',') || 'none'}`);
      const mod = load(path.join(dir, f));
      const english = {};
      for (const [k, s] of Object.entries(mod[names[0]])) {
        if (typeof s !== 'string') throw new Error(`notice-words/en/${f}: ${k} is not a string`);
        english[k] = s;
      }
      return { file: f.replace(/\.ts$/, ''), constName: names[0], english };
    });
}

/** Every text leaf of an object, by its path ("pages.balance.title", "questions.q1.options.0"). */
function leaves(obj, at = '', out = {}) {
  if (typeof obj === 'string') out[at] = obj;
  else if (Array.isArray(obj)) obj.forEach((v, i) => leaves(v, at ? `${at}.${i}` : String(i), out));
  else if (obj && typeof obj === 'object') for (const [k, v] of Object.entries(obj)) leaves(v, at ? `${at}.${k}` : k, out);
  return out;
}

/** The training lessons: [{ lesson, words (the English object), english: { path: text } }]. */
function trnSources() {
  const dir = BE + '/training-content';
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.en.ts'))
    .sort()
    .map((f) => {
      const mod = load(path.join(dir, f));
      if (!mod.en) throw new Error(`training-content/${f}: no export "en"`);
      return { lesson: f.replace(/\.en\.ts$/, ''), words: mod.en, english: leaves(mod.en) };
    });
}

/**
 * 2026-12-30 — WHAT A DRIVER READS, for a language written only for whoever drives (Polish, Russian: frontend shared/i18n/locales.ts,
 * DRIVER_LOCALES). The apps' part is every word the Driver app can show, its help and the message that invites a driver
 * (frontend/scripts/check-words-source.mjs driver --list); the server's is the families of notice-words/driver-phrases.ts; and the lesson
 * for drivers. The same two lists the guards hold those languages to.
 */
const DRIVER_LANGS = ['pl', 'ru'];
const DRIVER_LESSONS = ['driver-handover'];
function driverPart() {
  const list = require('child_process').execFileSync(process.execPath, [path.join(FE, 'scripts/check-words-source.mjs'), 'driver', '--list'], { cwd: FE, maxBuffer: 1 << 26 });
  const app = new Set(JSON.parse(String(list)));
  const { driverReads } = load(BE + '/notice-words/driver-phrases.ts');
  const only = (sources, keep) =>
    sources.map((s) => ({ ...s, english: Object.fromEntries(Object.entries(s.english).filter(([k]) => keep(k))) })).filter((s) => Object.keys(s.english).length);
  return { app: only(appSources(), (k) => app.has(k)), srv: only(srvSources(), driverReads), trn: trnSources().filter((s) => DRIVER_LESSONS.includes(s.lesson)) };
}

module.exports = { DRIVER_LANGS, driverPart, ROOT, FE, BE, appSources, srvSources, trnSources, leaves };
