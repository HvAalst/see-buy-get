// Writes a language's files from translations/<lang>/out — only once EVERY part in manifest.json is there and passes:
// a partial words folder would tell a draft company's readiness that the apps speak the language (app-languages.test).
//   node build.cjs <lang> --status   → how far it is, per kind
//   node build.cjs <lang>            → writes:
//     apps      frontend/src/shared/i18n/words/<lang>/<file>.ts
//     server    backend/src/modules/pudo/notice-words/<lang>/<file>.ts     (<LANG>_<NAME>, keyed as the English)
//     training  backend/src/modules/pudo/training-content/<lesson>.<lang>.ts (the English lesson, each text replaced)
// It does not switch the language on (registration is switch-on.cjs).
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { FE, BE, DRIVER_LANGS, srvSources, trnSources } = require('./sources.cjs');

const lang = process.argv[2];
if (!/^[a-z]{2}$/.test(lang || '')) { console.error('usage: node build.cjs <lang> [--status]'); process.exit(2); }
const HERE = path.join(__dirname, '..', lang);
const NAME = { fr: 'Français', ar: 'العربية', pl: 'Polski', ru: 'Русский' }[lang] ?? lang;
/** 2026-12-30 — a language written only for whoever drives (extract --driver): its files hold part of the English, and it has a list of them. */
const DRIVER = DRIVER_LANGS.includes(lang);
const TODAY = new Date().toISOString().slice(0, 10);
const manifest = JSON.parse(fs.readFileSync(path.join(HERE, 'manifest.json'), 'utf8'));
const has = (p) => fs.existsSync(path.join(HERE, 'out', p.id + '.json'));
const line = (kind) => {
  const all = manifest.filter((p) => !kind || p.kind === kind);
  const done = all.filter(has);
  return `${kind ?? 'all'}: ${done.length} of ${all.length} parts, ${done.reduce((a, p) => a + p.phrases, 0)} of ${all.reduce((a, p) => a + p.phrases, 0)} phrases`;
};
if (process.argv.includes('--status')) { for (const k of ['app', 'srv', 'trn', null]) console.log(line(k)); process.exit(0); }
const missing = manifest.filter((p) => !has(p));
if (missing.length) { console.log(`Not yet — ${line(null)}. Missing: ${missing.map((p) => p.id).join(' ')}`); process.exit(1); }
execFileSync(process.execPath, [path.join(__dirname, 'check.cjs'), lang, ...manifest.map((p) => p.id)], { stdio: ['ignore', 'ignore', 'inherit'] });

// French puts a non-breaking space before : ; ? ! — translators type a plain one; it is made non-breaking here, so the
// mark never starts a line on a narrow phone. Only a single plain space between a non-space and the mark is touched.
const typeset = lang === 'fr' ? (s) => s.replace(/(\S) ([:;?!])(?=\s|$|[»”)])/g, '$1\u00a0$2') : (s) => s;
const read = (dir, id) => {
  const o = JSON.parse(fs.readFileSync(path.join(HERE, dir, id + '.json'), 'utf8'));
  return dir === 'out' ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'string' ? typeset(v) : v])) : o;
};
const byTarget = (kind) => {
  const out = {};
  for (const p of manifest.filter((x) => x.kind === kind)) {
    const en = read('parts', p.id);
    const tr = read('out', p.id);
    out[p.target] = out[p.target] ?? [];
    for (const k of Object.keys(en)) out[p.target].push([k, tr[k]]);
  }
  return out;
};
const sq = (s) => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r')}'`;

// The apps.
const WORDS = `${FE}/src/shared/i18n/words/${lang}`;
fs.mkdirSync(WORDS, { recursive: true });
const app = byTarget('app');
for (const [file, pairs] of Object.entries(app)) {
  const head = `// ${NAME} — version 1, written in for en.${file === 'base' ? '' : file + '.'}ts (${TODAY}). Fetched only when the language is chosen\n// (shared/i18n/index.ts); a country's own review is laid over it, and this stays as written. Generated: edit the review, not this.\n`;
  fs.writeFileSync(path.join(WORDS, file + '.ts'), `${head}export const words: Record<string, string> = {\n${pairs.map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)},`).join('\n')}\n};\n`);
}

// The server.
const SRV = `${BE}/notice-words/${lang}`;
fs.mkdirSync(SRV, { recursive: true });
const srv = byTarget('srv');
for (const s of srvSources()) {
  const pairs = srv[s.file];
  if (!pairs && DRIVER) continue;
  if (!pairs) throw new Error(`no server part for ${s.file}`);
  const own = s.constName.replace(/^EN_/, `${lang.toUpperCase()}_`);
  fs.writeFileSync(
    path.join(SRV, s.file + '.ts'),
    `import type { ${s.constName} } from '../en/${s.file}';\n\n/** ${NAME} — version 1 of en/${s.file}.ts (${TODAY}), ${DRIVER ? 'what a driver reads of it (driver-phrases.ts)' : 'key for key'}. Generated from translations/${lang}: edit there, not here. */\nexport const ${own}: ${DRIVER ? `Partial<Record<keyof typeof ${s.constName}, string>>` : `Record<keyof typeof ${s.constName}, string>`} = {\n${pairs.map(([k, v]) => `  ${sq(k)}: ${sq(v)},`).join('\n')}\n};\n`,
  );
}

if (DRIVER) {
  const mine = srvSources().filter((s) => srv[s.file]);
  const own = (s) => s.constName.replace(/^EN_/, `${lang.toUpperCase()}_`);
  fs.writeFileSync(
    path.join(SRV, 'index.ts'),
    `${mine.map((s) => `import { ${own(s)} } from './${s.file}';`).join('\n')}\n\n/** ${NAME}: what a driver reads (driver-phrases.ts), by the file its English is in. Generated from translations/${lang}. */\nexport const ${lang.toUpperCase()}_AREAS = {\n${mine.map((s) => `  '${s.file}': ${own(s)},`).join('\n')}\n};\n`,
  );
}

// The training lessons.
const trn = byTarget('trn');
for (const s of trnSources()) {
  // Staff lessons are English only, as staff help is: a lesson with no part in the manifest is not written.
  if (!trn[s.lesson]) continue;
  const pairs = new Map(trn[s.lesson] ?? []);
  const fill = (v, at) => {
    if (typeof v === 'string') {
      if (!pairs.has(at)) throw new Error(`training ${s.lesson}: no translation for ${at}`);
      return pairs.get(at);
    }
    if (Array.isArray(v)) return v.map((x, i) => fill(x, at ? `${at}.${i}` : String(i)));
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x, at ? `${at}.${k}` : k)]));
    return v;
  };
  const words = fill(s.words, '');
  fs.writeFileSync(
    `${BE}/training-content/${s.lesson}.${lang}.ts`,
    `import type { TrainingWords } from '../training.types';\n\n/** ${s.lesson}, in ${NAME}: a translation of ${s.lesson}.en.ts, key for key (${TODAY}). Generated from translations/${lang}. */\nexport const ${lang}: TrainingWords = ${JSON.stringify(words, null, 2)};\n`,
  );
}
console.log(`wrote ${Object.keys(app).length} app files, ${Object.keys(srv).length} server files, ${Object.keys(trn).length} lessons (${line(null)})`);
