/**
 * WORDS TO CHECK — every sentence a release adds or changes, in the five languages side by side (2026-12-08; the owner:
 * "the testing of translations takes quite some time, see to simplify that").
 *
 * A release that changes words is checked by reading them, not by walking the apps: this writes one page with each new or
 * changed sentence in English, Dutch, Kiswahili, Amharic and Bulgarian, and the file that says it. The apps' words
 * (frontend catalogs and words/<lang>/) and the server's (backend notice-words/<lang>/) both.
 *
 *   node scripts/words-to-check.mjs [base] [out.html]
 *
 * `base` is what the release is measured against (default origin/main: what is live). The text is version 1, as shipped;
 * a country's own review, kept on the server, lays over it there.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import ts from 'typescript';

const FRONT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const REPO = resolve(FRONT, '../..');
const BACK = resolve(FRONT, '../backend');
const base = process.argv[2] ?? 'origin/main';
const out = process.argv[3] ?? join(tmpdir(), 'words-to-check.html'); // never in the repository
const LANGS = ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'];
const NAMES = { en: 'English', nl: 'Nederlands', sw: 'Kiswahili', am: 'አማርኛ', bg: 'Български', fr: 'Français', ar: 'العربية' };

const CAT = join(FRONT, 'src/shared/i18n/catalogs');
const WORDS = join(FRONT, 'src/shared/i18n/words');
const NOTICE = join(BACK, 'src/modules/pudo/notice-words');

/** The files that hold one language's words, now. */
function filesOf(lang) {
  const files = [];
  if (lang === 'en') files.push(...readdirSync(CAT).filter((f) => /^en(\..+)?\.ts$/.test(f)).map((f) => join(CAT, f)));
  else {
    if (existsSync(join(CAT, `${lang}.ts`))) files.push(join(CAT, `${lang}.ts`));
    if (existsSync(join(WORDS, lang))) files.push(...readdirSync(join(WORDS, lang)).filter((f) => f.endsWith('.ts')).map((f) => join(WORDS, lang, f)));
  }
  if (existsSync(join(NOTICE, lang))) files.push(...readdirSync(join(NOTICE, lang)).filter((f) => f.endsWith('.ts')).map((f) => join(NOTICE, lang, f)));
  return files;
}

/** key → text in a file's source: string entries, and a function's or template's source as written. */
function entries(text, name) {
  const found = new Map();
  if (!text) return found;
  const source = ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const visit = (n) => {
    if (ts.isPropertyAssignment(n) && (ts.isStringLiteral(n.name) || ts.isIdentifier(n.name)) && /^[a-z][A-Za-z]*\.[\w.-]+$/.test(n.name.text)) {
      const v = n.initializer;
      found.set(n.name.text, ts.isStringLiteralLike(v) ? v.text : v.getText(source));
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(source);
  return found;
}

const git = (...args) => {
  try {
    return execFileSync('git', args, { cwd: REPO, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
};
const atBase = (file) => git('show', `${base}:${relative(REPO, file).replace(/\\/g, '/')}`);

const now = {};
const before = {};
for (const lang of LANGS) {
  now[lang] = new Map();
  before[lang] = new Map();
  for (const f of filesOf(lang)) {
    for (const [k, v] of entries(readFileSync(f, 'utf8'), f)) now[lang].set(k, v);
    for (const [k, v] of entries(atBase(f), f)) before[lang].set(k, v);
  }
}
// A file that existed at the base and is gone now still counts for what was there.
const gone = git('diff', '--name-only', '--diff-filter=D', base, '--', relative(REPO, CAT), relative(REPO, WORDS), relative(REPO, NOTICE)).split('\n').filter(Boolean);
for (const rel of gone) {
  const lang = LANGS.find((l) => rel.includes(`/words/${l}/`) || rel.includes(`/notice-words/${l}/`) || rel.endsWith(`/catalogs/${l}.ts`) || (l === 'en' && /\/catalogs\/en(\..+)?\.ts$/.test(rel)));
  if (lang) for (const [k, v] of entries(git('show', `${base}:${rel}`), rel)) before[lang].set(k, v);
}

const changed = [...now.en.keys()].filter((k) => LANGS.some((l) => now[l].get(k) !== before[l].get(k)));
const removed = [...before.en.keys()].filter((k) => !now.en.has(k));

// Where each changed word is said: the first source file outside the word files that names it.
const where = new Map(changed.map((k) => [k, '']));
const walk = (dir) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (!['node_modules', 'dist', 'words', 'catalogs', 'notice-words'].includes(e.name)) walk(p);
    } else if (/\.tsx?$/.test(e.name) && !/\.(test|spec)\.tsx?$/.test(e.name)) {
      const text = readFileSync(p, 'utf8');
      for (const k of changed) if (!where.get(k) && (text.includes(`'${k}'`) || text.includes(`"${k}"`) || text.includes(`\`${k}`))) where.set(k, relative(REPO, p).replace(/\\/g, '/'));
    }
  }
};
walk(join(FRONT, 'src'));
walk(join(BACK, 'src'));

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const cell = (k, l) => {
  const v = now[l].get(k);
  if (v == null) return '<td class="miss">—</td>';
  const was = before[l].get(k);
  const fresh = was === undefined ? ' class="new"' : was !== v ? ' class="changed"' : '';
  return `<td${fresh} lang="${l}">${esc(v)}${was !== undefined && was !== v ? `<div class="was">was: ${esc(was)}</div>` : ''}</td>`;
};
const rows = changed
  .sort((a, b) => a.localeCompare(b))
  .map((k) => `<tr><th scope="row"><code>${esc(k)}</code><div class="where">${esc(where.get(k) || 'not named in code')}</div></th>${LANGS.map((l) => cell(k, l)).join('')}</tr>`)
  .join('\n');
const head = git('log', '-1', '--format=%h %s').trim();
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Words to check</title>
<meta name="claude:search" content="A table of the app sentences that are new or changed in one release, each in English, Dutch, Swahili, Amharic and Bulgarian side by side, with where it is shown. A translator reads across each row to check every language says the same as the English. A translation review sheet.">
<style>
:root{color-scheme:light dark;--bg:light-dark(#ffffff,#121417);--ink:light-dark(#1b1b1b,#e8e8e8);--line:light-dark(#c9c9c9,#3a3d42);--head:light-dark(#f2f2f2,#1e2126);--soft:light-dark(#555555,#a9adb3)}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{font:15px/1.45 system-ui,sans-serif;margin:0;padding:24px max(4vw,12px);background:var(--bg);color:var(--ink)}
.scroll{overflow-x:auto}
table{border-collapse:collapse;width:100%;min-width:900px}
th,td{border:1px solid var(--line);padding:6px 8px;vertical-align:top;text-align:left}
thead th{position:sticky;top:0;background:var(--head)}
th[scope=row]{width:16%;font-weight:normal}
code{font-size:12px;overflow-wrap:anywhere}
.where,.was{font-size:12px;color:var(--soft);margin-top:4px}
.new::before{content:"NEW ";font-weight:bold;font-size:11px}
.changed::before{content:"CHANGED ";font-weight:bold;font-size:11px}
.miss{color:var(--soft)}
</style></head><body>
<h1>Words to check</h1>
<p>${changed.length} sentence(s) new or changed since <code>${esc(base)}</code>, up to <code>${esc(head)}</code>. Read across each row: every language should say the same thing as the English. A cell marked NEW is a new sentence; CHANGED shows what it was under it. A dash means that language falls back to English.</p>
<div class="scroll"><table><thead><tr><th>Sentence and where it shows</th>${LANGS.map((l) => `<th>${NAMES[l]}</th>`).join('')}</tr></thead>
<tbody>
${rows}
</tbody></table></div>
${removed.length ? `<h2>Removed</h2><p>${removed.length} sentence(s) no screen says any more: ${removed.map((k) => `<code>${esc(k)}</code>`).join(', ')}</p>` : ''}
</body></html>
`;
writeFileSync(out, html);
console.log(`words-to-check: ${changed.length} new or changed, ${removed.length} removed, since ${base} → ${out}`);
