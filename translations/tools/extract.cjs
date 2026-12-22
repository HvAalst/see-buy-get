// Splits the English of every app, the server and the training lessons into parts for translators.
//   node extract.cjs <lang>     → translations/<lang>/parts/<id>.json ({ key: english }) and manifest.json
// Part ids: app "<file>.<nn>", server "srv.<file>.<nn>", training "trn.<lesson>.<nn>". About 30,000 characters a part.
// A part already translated (out/<id>.json) is never rewritten: run it once, before translators start.
const fs = require('fs');
const path = require('path');
const { appSources, srvSources, trnSources } = require('./sources.cjs');

const lang = process.argv[2];
if (!/^[a-z]{2}$/.test(lang || '')) { console.error('usage: node extract.cjs <lang>'); process.exit(2); }
const HERE = path.join(__dirname, '..', lang);
if (fs.existsSync(path.join(HERE, 'out')) && fs.readdirSync(path.join(HERE, 'out')).some((f) => f.endsWith('.json'))) {
  console.error(`${lang}/out already holds translations: extracting again would move keys between parts. Stop.`);
  process.exit(1);
}
const PART_CHARS = 30000;
fs.rmSync(path.join(HERE, 'parts'), { recursive: true, force: true });
fs.mkdirSync(path.join(HERE, 'parts'), { recursive: true });
fs.mkdirSync(path.join(HERE, 'out'), { recursive: true });
const manifest = [];

function split(prefix, kind, target, english) {
  let part = {};
  let size = 0;
  let n = 0;
  const flush = () => {
    if (!Object.keys(part).length) return;
    n += 1;
    const id = `${prefix}.${String(n).padStart(2, '0')}`;
    fs.writeFileSync(path.join(HERE, 'parts', id + '.json'), JSON.stringify(part, null, 1));
    manifest.push({ id, kind, target, phrases: Object.keys(part).length, chars: size });
    part = {};
    size = 0;
  };
  for (const [k, en] of Object.entries(english)) {
    part[k] = en;
    size += k.length + en.length;
    if (size >= PART_CHARS) flush();
  }
  flush();
}

for (const s of appSources()) split(s.file, 'app', s.file, s.english);
for (const s of srvSources()) split(`srv.${s.file}`, 'srv', s.file, s.english);
for (const s of trnSources()) split(`trn.${s.lesson}`, 'trn', s.lesson, s.english);

fs.writeFileSync(path.join(HERE, 'manifest.json'), JSON.stringify(manifest, null, 1));
const sum = (kind) => manifest.filter((p) => !kind || p.kind === kind).reduce((a, p) => ({ parts: a.parts + 1, phrases: a.phrases + p.phrases, chars: a.chars + p.chars }), { parts: 0, phrases: 0, chars: 0 });
for (const k of ['app', 'srv', 'trn', null]) { const t = sum(k); console.log(`${k ?? 'all'}: ${t.parts} parts, ${t.phrases} phrases, ${t.chars} chars`); }
