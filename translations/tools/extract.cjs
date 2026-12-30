// Splits the English of every app, the server and the training lessons into parts for translators.
//   node extract.cjs <lang>     → translations/<lang>/parts/<id>.json ({ key: english }) and manifest.json
// Part ids: app "<file>.<nn>", server "srv.<file>.<nn>", training "trn.<lesson>.<nn>". About 30,000 characters a part.
// A part already translated (out/<id>.json) is never rewritten: run it once, before translators start.
const fs = require('fs');
const path = require('path');
const { appSources, srvSources, trnSources, driverPart } = require('./sources.cjs');

// --driver: only what a driver reads (Polish, Russian). Its parts are smaller, and are answered by number: beside parts/<id>.json stands
// parts/<id>.txt, "number|key|English" a line, and out/<id>.json may be { "1": "…", "2": "…" } — check.cjs gives them their keys back.
const lang = process.argv[2];
const driver = process.argv.includes('--driver');
if (!/^[a-z]{2}$/.test(lang || '')) { console.error('usage: node extract.cjs <lang>'); process.exit(2); }
const HERE = path.join(__dirname, '..', lang);
if (fs.existsSync(path.join(HERE, 'out')) && fs.readdirSync(path.join(HERE, 'out')).some((f) => f.endsWith('.json'))) {
  console.error(`${lang}/out already holds translations: extracting again would move keys between parts. Stop.`);
  process.exit(1);
}
const PART_CHARS = driver ? 20000 : 30000;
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
    if (driver) fs.writeFileSync(path.join(HERE, 'parts', id + '.txt'), Object.entries(part).map(([k, en], i) => `${i + 1}|${k}|${JSON.stringify(en).slice(1, -1).replace(/\\"/g, '"')}`).join('\n') + '\n');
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

const from = driver ? driverPart() : { app: appSources(), srv: srvSources(), trn: trnSources() };
for (const s of from.app) split(s.file, 'app', s.file, s.english);
for (const s of from.srv) split(`srv.${s.file}`, 'srv', s.file, s.english);
for (const s of from.trn) split(`trn.${s.lesson}`, 'trn', s.lesson, s.english);

fs.writeFileSync(path.join(HERE, 'manifest.json'), JSON.stringify(manifest, null, 1));
const sum = (kind) => manifest.filter((p) => !kind || p.kind === kind).reduce((a, p) => ({ parts: a.parts + 1, phrases: a.phrases + p.phrases, chars: a.chars + p.chars }), { parts: 0, phrases: 0, chars: 0 });
for (const k of ['app', 'srv', 'trn', null]) { const t = sum(k); console.log(`${k ?? 'all'}: ${t.parts} parts, ${t.phrases} phrases, ${t.chars} chars`); }
