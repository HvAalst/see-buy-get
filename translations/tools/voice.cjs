// Reads a finished language for forms that guess whether somebody is a man or a woman, and for words of another alphabet or language.
//   node voice.cjs <pl|ru> [<id> …]   → "id | key | the form | the phrase"; it corrects nothing: a person rewrites each one
const fs = require('fs');
const path = require('path');
const [lang, ...ids] = process.argv.slice(2);
const HERE = path.join(__dirname, '..', lang);
const all = fs.readdirSync(path.join(HERE, 'out')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
const L = '[\\p{L}]';
const RULES = {
  pl: [
    ['you, past', new RegExp(`${L}+(łeś|łaś|łbyś|łabyś)(?!${L})`, 'iu')],
    ['I, past', new RegExp(`(?<!${L})${L}+(iłem|iłam|ałem|ałam|ąłem|ęłam|yłem|yłam|szedłem|szłam|ułem|ułam)(?!${L})`, 'iu')],
    ['you, adjective', new RegExp(`(?<!${L})(powinieneś|powinnaś|jesteś (gotowy|gotowa|pewny|pewna|pewien|zarejestrowany|zarejestrowana|zalogowany|zalogowana|zmęczony|zmęczona|zadowolony|sam|sama|połączony|winny))(?!${L})`, 'iu')],
    ['a name, past', new RegExp(`\\{(name|who|driver|by|person|from)\\} (nie )?${L}+(ał|ała|ił|iła|ył|yła|ął|ęła|zedł|szła)(?!${L})`, 'iu')],
    ['both forms', /\((-?[aą]ś?|-?łaś|-?a)\)/iu],
    ['Pan / Pani', /(?<!\p{L})(Pan|Pani|Pana|Panu|Państwo|Państwa)(?!\p{L})/u],
    ['Cyrillic', /\p{Script=Cyrillic}/u],
  ],
  ru: [
    ['I, past', new RegExp(`(?<!${L})я (не |уже |ещё |сам |сама )*${L}+(л|ла|лся|лась)(?!${L})`, 'iu')],
    ['a name, past', new RegExp(`\\{(name|who|driver|by|person|from)\\} (не |уже |ещё )?${L}+(л|ла|лся|лась)(?!${L})`, 'iu')],
    ['one form', new RegExp(`(?<!${L})(я|вы) (не )?(готов|готова|согласен|согласна|должен|должна|уверен|уверена|рад|рада|сам|сама)(?!${L})`, 'iu')],
    ['both forms', /\((-?а|-?ла|-?ась)\)/iu],
    ['ты', new RegExp(`(?<!${L})(ты|тебе|тебя|твой|твоя|твоё|твои|тобой)(?!${L})`, 'iu')],
    ['another Cyrillic', /[іїєґ]/iu],
  ],
};
let n = 0;
for (const id of ids.length ? ids : all) {
  const o = JSON.parse(fs.readFileSync(path.join(HERE, 'out', id + '.json'), 'utf8'));
  for (const [k, v] of Object.entries(o)) for (const [what, re] of RULES[lang]) {
    const m = re.exec(v);
    if (m) { n += 1; console.log(`${id} | ${k} | ${what}: ${m[0]} | ${v}`); }
  }
}
console.log(`${n} to look at`);
