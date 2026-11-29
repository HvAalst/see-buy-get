// REFUSALS TO PHRASES (2026-11-29): turns a file's refusals written as English text into phrases of the notice catalogue, so
// the app is told them in its language (notice-words/refuse.ts). Run from backend/:
//   node scripts/refusals-to-phrases.cjs src/modules/pudo/<file>.ts <area, e.g. export> <entries-out> [--dry]
// It writes the English entries to <entries-out> (paste them into notice-words/en/<area-file>.ts, translate in the four
// languages, add the area with the catalogue) and lists in <entries-out>.manual the refusals a person must do by hand.
// Afterwards: look for a local named `said` or `refused` in a block with a converted call (it hides the import), and add the
// file to notice-words/refusals-guard.spec.ts.
const fs = require('fs');
const [file, area, out, dry] = process.argv.slice(2);
if (!file || !area || !out) throw new Error('usage: node scripts/refusals-to-phrases.cjs <file> <area> <entries-out> [--dry]');
let src = fs.readFileSync(file, 'utf8');
const P = `refuse.${area}.`;

function skipString(s, i) {
  const q = s[i];
  i++;
  while (i < s.length && s[i] !== q) { if (s[i] === '\\') i++; i++; }
  return i + 1;
}
function skipTemplate(s, i) {
  i++;
  while (i < s.length && s[i] !== '`') {
    if (s[i] === '\\') { i += 2; continue; }
    if (s[i] === '$' && s[i + 1] === '{') { i = skipBraces(s, i + 1); continue; }
    i++;
  }
  return i + 1;
}
function skipBraces(s, i) {
  let d = 0;
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"') { i = skipString(s, i); continue; }
    if (c === '`') { i = skipTemplate(s, i); continue; }
    if (c === '{') d++;
    if (c === '}') { d--; if (d === 0) return i + 1; }
    i++;
  }
  return i;
}
function parseArgs(s, start) {
  const args = [];
  let i = start, d = 0, a = start;
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"') { i = skipString(s, i); continue; }
    if (c === '`') { i = skipTemplate(s, i); continue; }
    if (c === '(' || c === '[' || c === '{') d++;
    else if (c === ')' || c === ']' || c === '}') {
      if (d === 0) { args.push([a, i]); return { args, end: i }; }
      d--;
    } else if (c === ',' && d === 0) { args.push([a, i]); a = i + 1; }
    i++;
  }
  throw new Error('unbalanced');
}

const phrases = new Map();
const keys = new Set();
const entries = [];
const manual = [];
function camel(text) {
  const words = text.replace(/\{[^}]*\}/g, ' ').replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 5);
  let k = words.map((w, n) => (n === 0 ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase())).join('');
  return k || 'refusal';
}
function keyFor(english) {
  if (phrases.has(english)) return phrases.get(english);
  let base = P + camel(english), k = base, n = 2;
  while (keys.has(k)) k = base + n++;
  keys.add(k); phrases.set(english, k); entries.push([k, english]);
  return k;
}
const lineOf = (pos) => src.slice(0, pos).split('\n').length;

const edits = [];
let from = 0;
for (;;) {
  const p = src.indexOf('new GlosError(', from);
  if (p < 0) break;
  from = p + 5;
  const { args } = parseArgs(src, p + 'new GlosError('.length);
  if (args.length < 2) continue;
  const [s2, e2] = args[1];
  const raw = src.slice(s2, e2);
  const trimmed = raw.trim();
  const lead = raw.length - raw.trimStart().length;
  const L = lineOf(p);
  let english;
  const vars = [];
  const bad = (why) => manual.push(`${L}: ${why}: ${trimmed.slice(0, 160).replace(/\s+/g, ' ')}`);
  if (/^['"]/.test(trimmed)) {
    const end = skipString(trimmed, 0);
    if (end !== trimmed.length) { bad('not a single literal'); continue; }
    const body = trimmed.slice(1, -1);
    if (/\\[^'"]/.test(body)) { bad('escape'); continue; }
    english = body.replace(/\\(['"])/g, '$1');
  } else if (trimmed[0] === '`') {
    const end = skipTemplate(trimmed, 0);
    if (end !== trimmed.length) { bad('not a single template'); continue; }
    const body = trimmed.slice(1, -1);
    if (body.includes('\\')) { bad('escape'); continue; }
    let i = 0, text = '', ok = true;
    const used = new Set();
    while (i < body.length) {
      if (body[i] === '$' && body[i + 1] === '{') {
        const e = skipBraces(body, i + 1);
        const expr = body.slice(i + 2, e - 1).trim();
        if (!/^[A-Za-z_$][\w$]*(\??\.[A-Za-z_$][\w$]*)*!?$/.test(expr)) { ok = false; bad('expr ' + expr); break; }
        const name = expr.replace(/!$/, '').split(/\??\./).pop();
        let nm = name, n = 2;
        const already = vars.find((v) => v[1] === expr);
        if (already) nm = already[0];
        else { while (used.has(nm)) nm = name + n++; used.add(nm); vars.push([nm, expr]); }
        text += '{' + nm + '}';
        i = e;
      } else { text += body[i]; i++; }
    }
    if (!ok) continue;
    english = text;
  } else { bad('not literal'); continue; }
  if (/[{}]/.test(english.replace(/\{[A-Za-z_]\w*\}/g, ''))) { bad('braces'); continue; }
  if (english !== english.trim()) { bad('edge space'); continue; }
  if (!english) { bad('empty'); continue; }
  const key = keyFor(english);
  const v = vars.length ? `, { ${vars.map(([n, e]) => (n === e ? n : `${n}: ${e}`)).join(', ')} }` : '';
  edits.push({ p, s2: s2 + lead, e2: s2 + lead + trimmed.length, rep: `said('${key}'${v})` });
}
edits.sort((a, b) => b.p - a.p);
for (const e of edits) src = src.slice(0, e.p) + 'refused(' + src.slice(e.p + 'new GlosError('.length, e.s2) + e.rep + src.slice(e.e2);

// Imports: refused and said beside the file's other imports of the catalogue, or after its last import.
if (edits.length) {
  const nl = src.includes('\r\n') ? '\r\n' : '\n';
  const add = (name, mod) => {
    const re = new RegExp(`import \\{([^}]*)\\} from '${mod.replace(/[./]/g, (c) => '\\' + c)}';`);
    const m = re.exec(src);
    if (m) {
      const names = m[1].split(',').map((s) => s.trim()).filter(Boolean);
      if (!names.includes(name)) src = src.replace(m[0], `import { ${[...names, name].sort().join(', ')} } from '${mod}';`);
      return;
    }
    const lines = src.split(nl);
    let last = -1;
    for (let i = 0; i < lines.length; i++) if (/^import .* from '.*';$/.test(lines[i])) last = i;
    lines.splice(last + 1, 0, `import { ${name} } from '${mod}';`);
    src = lines.join(nl);
  };
  const base = file.split(String.fromCharCode(92)).join('/').includes('/modules/pudo/') ? './notice-words/' : '../../modules/pudo/notice-words/';
  add('refused', base + 'refuse');
  add('said', base + 'say');
}
if (dry !== '--dry') fs.writeFileSync(file, src, 'utf8');
const esc = (s) => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
fs.writeFileSync(out, entries.map(([k, e]) => `  '${k}': '${esc(e)}',`).join('\n') + (entries.length ? '\n' : ''), 'utf8');
fs.writeFileSync(out + '.manual', manual.join('\n') + (manual.length ? '\n' : ''), 'utf8');
console.log(`${file.split('/').pop()}: converted ${edits.length}, phrases ${entries.length}, left ${manual.length}`);
