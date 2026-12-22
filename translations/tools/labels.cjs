// Quoted button names in a translation: does each “label” read as that button itself is translated?
//   node tools/labels.cjs <lang>          audit: writes <lang>/label-misses.json and prints the count
//   node tools/labels.cjs <lang> --fix    then puts the button's own translation in each quote that does not match it, where
//                                         the button has ONE translation and the phrase quotes as many labels as its English,
//                                         matched by position. The rest is left in label-misses.json for a reader.
// (From translations/bg/audit-labels.cjs and fix-labels.cjs, for any language.)
const fs = require('fs');
const path = require('path');
const lang = process.argv[2];
if (!lang) throw new Error('usage: node tools/labels.cjs <lang> [--fix]');
const DIR = path.join(__dirname, '..', lang);
const manifest = JSON.parse(fs.readFileSync(path.join(DIR, 'manifest.json'), 'utf8'));
const ids = manifest.filter((p) => p.kind !== 'trn').map((p) => p.id);
const en = {}, tr = {}, where = {};
for (const id of ids) {
  Object.assign(en, JSON.parse(fs.readFileSync(path.join(DIR, 'parts', id + '.json'), 'utf8')));
  const o = JSON.parse(fs.readFileSync(path.join(DIR, 'out', id + '.json'), 'utf8'));
  Object.assign(tr, o);
  for (const k of Object.keys(o)) where[k] = id;
}
function audit() {
  const byEnglish = {};
  for (const [k, v] of Object.entries(en)) if (v.length < 60 && !/[{“]/.test(v)) (byEnglish[v] = byEnglish[v] || new Set()).add(tr[k]);
  let checked = 0, matched = 0;
  const misses = [];
  for (const [k, v] of Object.entries(en)) {
    for (const m of v.matchAll(/“([^”]+)”/g)) {
      for (const p of m[1].split(' › ')) {
        const cands = byEnglish[p];
        if (!cands) continue;
        checked += 1;
        if ([...cands].some((t) => t && tr[k].includes(t))) matched += 1;
        else misses.push({ key: k, part: where[k], label: p, want: [...cands], english: v, now: tr[k] });
      }
    }
  }
  return { checked, matched, misses };
}
let { checked, matched, misses } = audit();
console.log(`${lang}: quoted labels checked ${checked}, matched ${matched}, not matched ${misses.length}`);
if (process.argv.includes('--fix')) {
  let fixed = 0;
  for (const m of misses) {
    if (m.want.length !== 1) continue;
    const file = path.join(DIR, 'out', m.part + '.json');
    const o = JSON.parse(fs.readFileSync(file, 'utf8'));
    const enLabels = [...en[m.key].matchAll(/“([^”]+)”/g)].map((x) => x[1]);
    const quotes = [...o[m.key].matchAll(/“([^”]+)”/g)];
    if (enLabels.length !== quotes.length) continue;
    const i = enLabels.findIndex((l) => l.split(' › ').includes(m.label));
    const enParts = enLabels[i].split(' › ');
    const parts = quotes[i][1].split(' › ');
    if (enParts.length !== parts.length) continue;
    parts[enParts.indexOf(m.label)] = m.want[0];
    const q = quotes[i];
    o[m.key] = o[m.key].slice(0, q.index) + '“' + parts.join(' › ') + '”' + o[m.key].slice(q.index + q[0].length);
    tr[m.key] = o[m.key];
    fs.writeFileSync(file, JSON.stringify(o, null, 2) + '\n');
    fixed += 1;
  }
  ({ checked, matched, misses } = audit());
  console.log(`${lang}: fixed ${fixed}; left ${misses.length}`);
}
fs.writeFileSync(path.join(DIR, 'label-misses.json'), JSON.stringify(misses, null, 2) + '\n');
