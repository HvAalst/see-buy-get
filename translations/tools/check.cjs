// The gate for a translated part:  node check.cjs <lang> <part id> [<part id> …]   e.g. node check.cjs fr base.01 send.02
// Reads translations/<lang>/parts/<id>.json (English) and translations/<lang>/out/<id>.json (the translation).
// FAILS on: a key missing or added; an empty phrase; a {placeholder} or counted word that differs from the English (the
// apps' and the server's own guard); a counted form the language does not have (Intl.PluralRules). WARNS on: a phrase
// left as its English; a phrase without the language's script; quoted labels (“…”) whose count differs from the English.
const fs = require('fs');
const path = require('path');

function closing(s, open) {
  let depth = 0;
  for (let i = open; i < s.length; i += 1) {
    if (s[i] === '{') depth += 1;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}
function placeholdersOf(msg) {
  const found = new Set();
  const walk = (s) => {
    for (let open = s.indexOf('{'); open >= 0; ) {
      const end = closing(s, open);
      if (end < 0) return;
      const inner = s.slice(open + 1, end);
      const plural = /^(\w+),\s*(plural|select|selectordinal),([\s\S]*)$/.exec(inner);
      if (plural) {
        found.add(`${plural[1]}#`);
        let rest = plural[3].trim();
        for (let m = /^(=\d+|\w+)\s*\{/.exec(rest); m; m = /^(=\d+|\w+)\s*\{/.exec(rest)) {
          const e = closing(rest, m[0].length - 1);
          if (e < 0) break;
          walk(rest.slice(m[0].length, e));
          rest = rest.slice(e + 1).trim();
        }
      } else if (/^\w+$/.test(inner)) found.add(inner);
      open = s.indexOf('{', end + 1);
    }
  };
  walk(msg);
  return [...found].sort().join(',');
}
const pluralForms = (msg) => [...msg.matchAll(/\{\s*\w+\s*,\s*plural\s*,([\s\S]*)/g)].length ? [...msg.matchAll(/(?:^|[\s}])(=\d+|zero|one|two|few|many|other)\s*\{/g)].map((m) => m[1]) : [];
const quotes = (s) => (s.match(/“/g) || []).length;
// Words that stay as they are in any language: names, codes and units.
const KEEP = /^(SeeBuyGet|M-Pesa|Mollie|iDEAL|telebirr|Chapa|WhatsApp|Telegram|Google|OK|PIN|QR|GS1|GLN|SSCC|GTIN|CMR|e-CMR|ADR|IATA|VAT|ID|SMS|API|URL|PDF|CSV|ZPL|NFC|GPS|HS|km|kg|m³|cm|EUR|KES|ETB|USD|\W|\d|\s)+$/i;
const SCRIPT = { ar: /[\u0600-\u06FF]/, fr: /[A-Za-zÀ-ÿ]/, pl: /[A-Za-zĄąĆćĘęŁłŃńÓóŚśŹźŻż]/, ru: /[А-Яа-яЁё]/ };
// 2026-12-30 — two languages that count in four forms: a counted phrase has all four, or a count of five reads as a count of one and a half.
const EVERY_FORM = { pl: ['one', 'few', 'many', 'other'], ru: ['one', 'few', 'many', 'other'] };
// Letters that do not belong: a Latin letter inside a Cyrillic word (they look alike and are not found by a search), a letter of another
// Cyrillic language, a Cyrillic letter in Polish, the sign of a lost letter.
const STRAY = {
  ru: [/[А-Яа-яЁё][A-Za-z]|[A-Za-z][А-Яа-яЁё]/, /[ІіЇїЄєҐґЎў]/, /\uFFFD/],
  pl: [/[\u0400-\u04FF]/, /\uFFFD/, /[„«»]/],
};
const numbersOf = (s) => (s.replace(/\{[^}]*\}/g, ' ').match(/\d+/g) || []).sort().join(' ');

const [lang, ...ids] = process.argv.slice(2);
if (!/^[a-z]{2}$/.test(lang || '') || !ids.length) { console.error('usage: node check.cjs <lang> <part id> …'); process.exit(2); }
const HERE = path.join(__dirname, '..', lang);
const forms = new Set(new Intl.PluralRules(lang).resolvedOptions().pluralCategories);
let failed = 0;
for (const id of ids) {
  const en = JSON.parse(fs.readFileSync(path.join(HERE, 'parts', id + '.json'), 'utf8'));
  const outPath = path.join(HERE, 'out', id + '.json');
  if (!fs.existsSync(outPath)) { console.log(`FAIL ${id}: out/${id}.json is missing`); failed += 1; continue; }
  let tr;
  try { tr = JSON.parse(fs.readFileSync(outPath, 'utf8')); } catch (e) { console.log(`FAIL ${id}: not valid JSON — ${e.message}`); failed += 1; continue; }
  // Answered by number (extract --driver): the keys are given back, in the English's order, and the file is written again with them.
  const byNumber = Object.keys(tr).length && Object.keys(tr).every((k) => /^\d+$/.test(k));
  if (byNumber) {
    const keys = Object.keys(en);
    const named = {};
    const odd = Object.keys(tr).filter((n) => !keys[Number(n) - 1]);
    const none = keys.map((_, i) => String(i + 1)).filter((n) => !(n in tr));
    if (odd.length || none.length) { console.log(`FAIL ${id}: ${none.length ? `numbers not there: ${none.slice(0, 40).join(' ')}` : ''} ${odd.length ? `numbers the English does not have: ${odd.slice(0, 40).join(' ')}` : ''}`); failed += 1; continue; }
    keys.forEach((k, i) => { named[k] = tr[String(i + 1)]; });
    tr = named;
  }
  const at = new Map(Object.keys(en).map((k, i) => [k, i + 1]));
  const problems = [];
  const warnings = [];
  for (const k of Object.keys(en)) if (!(k in tr)) problems.push(`missing ${k}`);
  for (const k of Object.keys(tr)) if (!(k in en)) problems.push(`not in the English: ${k}`);
  for (const [k, text] of Object.entries(tr)) {
    const base = en[k];
    if (base === undefined) continue;
    if (typeof text !== 'string' || (!text.trim() && base.trim())) { problems.push(`empty ${k}`); continue; }
    if (placeholdersOf(base) !== placeholdersOf(text)) problems.push(`${k} has {${placeholdersOf(text)}}, English {${placeholdersOf(base)}}`);
    for (const f of pluralForms(text)) if (!f.startsWith('=') && !forms.has(f)) problems.push(`${k} counts in "${f}", which ${lang} does not have (${[...forms].join(', ')})`);
    if (pluralForms(text).length && !pluralForms(text).includes('other')) problems.push(`${k} counts without "other"`);
    if (EVERY_FORM[lang] && pluralForms(base).length) {
      const lacks = EVERY_FORM[lang].filter((f) => !pluralForms(text).includes(f));
      if (lacks.length) problems.push(`${k} counts without ${lacks.join(', ')}: ${lang} needs one, few, many and other`);
    }
    for (const re of STRAY[lang] ?? []) if (re.test(text.replace(/\{[^}]*\}/g, ' '))) problems.push(`${k} has a letter or sign that does not belong (${re.exec(text.replace(/\{[^}]*\}/g, ' '))?.[0]})`);
    if (EVERY_FORM[lang] && !pluralForms(base).length && numbersOf(base) !== numbersOf(text)) warnings.push(`numbers ${numbersOf(text) || 'none'} ≠ English ${numbersOf(base) || 'none'}: ${k}`);
    const plain = base.replace(/\{[^}]*\}/g, '');
    if (!KEEP.test(plain) && /[A-Za-z]{3,}/.test(plain)) {
      if (text === base) warnings.push(`left as its English: ${k}`);
      else if (SCRIPT[lang] && !SCRIPT[lang].test(text.replace(/\{[^}]*\}/g, ''))) warnings.push(`no ${lang} script: ${k}`);
    }
    if (quotes(base) !== quotes(text)) warnings.push(`quoted labels ${quotes(text)} ≠ English ${quotes(base)}: ${k}`);
  }
  const numbered = (p) => p.replace(/[a-zA-Z][\w-]*(?:\.[\w-]+)+/, (k) => (at.has(k) ? `${at.get(k)} (${k})` : k));
  if (byNumber && !problems.length) fs.writeFileSync(outPath, JSON.stringify(tr, null, 1));
  if (problems.length) {
    failed += 1;
    console.log(`FAIL ${id}: ${problems.length} problem(s)`);
    for (const p of problems.slice(0, 40)) console.log('  ' + (byNumber ? numbered(p) : p));
  } else {
    console.log(`PASS ${id}: ${Object.keys(tr).length} phrases${warnings.length ? `, ${warnings.length} warning(s)` : ''}`);
  }
  for (const w of warnings.slice(0, 20)) console.log('  warn ' + (byNumber ? numbered(w) : w));
}
process.exit(failed ? 1 : 0);
