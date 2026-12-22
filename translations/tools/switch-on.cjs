// Switches French and Arabic on across the apps and the server, once build.cjs has written their words. Run once:
//   node translations/tools/switch-on.cjs
// Every edit is anchored on text that must be found exactly once; a missing anchor stops the run before anything is half done
// only within that file, so run it on a clean tree (git diff shows what it did).
const fs = require('fs');
const path = require('path');
const P = 'C:/Users/yukel/Documents/Projects/GLOS/04_platform/';
const CR = String.fromCharCode(13), NL = String.fromCharCode(10);
const LANGS = ['fr', 'ar'];

function read(file) {
  const raw = fs.readFileSync(P + file, 'utf8');
  const crlf = raw.includes(CR + NL);
  return { crlf, s: crlf ? raw.split(CR + NL).join(NL) : raw };
}
function write(file, s, crlf) {
  fs.writeFileSync(P + file, crlf ? s.split(NL).join(CR + NL) : s);
}
function edit(file, pairs) {
  const { crlf, s: start } = read(file);
  let s = start;
  for (const [from, to] of pairs) {
    const n = s.split(from).length - 1;
    if (n !== 1) throw new Error(`anchor found ${n} times in ${file}: ${from.slice(0, 90)}`);
    s = s.replace(from, () => (typeof to === 'function' ? to(from) : to));
  }
  write(file, s, crlf);
  console.log('edited', file);
}
for (const lang of LANGS) {
  for (const need of [`frontend/src/shared/i18n/words/${lang}/base.ts`, `backend/src/modules/pudo/notice-words/${lang}/bell.ts`, `backend/src/modules/pudo/training-content/shop-take-in.${lang}.ts`]) {
    if (!fs.existsSync(P + need)) throw new Error(`build.cjs ${lang} first: ${need} is missing`);
  }
}

/* ---------------- The apps ---------------- */

// A starter for each, as Dutch and Bulgarian have: the few words a screen shows before its words file arrives.
{
  const nlSrc = fs.readFileSync(P + 'frontend/src/shared/i18n/catalogs/nl.ts', 'utf8');
  const keys = [...nlSrc.matchAll(/^\s*'([a-zA-Z.]+)':/gm)].map((m) => m[1]);
  const HEAD = {
    fr: "/** Français — French (2026-12-22: France, Belgium, Switzerland, Luxembourg and French-speaking Africa). Partial — any missing\n *  key falls back to English; the full version 1 is words/fr/, fetched when French is chosen, and a country's review lays over it. */",
    ar: "/** العربية — Arabic, Modern Standard (2026-12-22: Egypt, Sudan, the Gulf, the Levant and the Maghreb), written right to left.\n *  Partial — any missing key falls back to English; the full version 1 is words/ar/, fetched when Arabic is chosen, and a\n *  country's review lays over it. */",
  };
  for (const lang of LANGS) {
    const words = {};
    const src = fs.readFileSync(P + `frontend/src/shared/i18n/words/${lang}/base.ts`, 'utf8');
    for (const m of src.matchAll(/^\s*("(?:[^"\\]|\\.)*"): ("(?:[^"\\]|\\.)*"),?$/gm)) words[JSON.parse(m[1])] = JSON.parse(m[2]);
    const lines = keys.filter((k) => words[k]).map((k) => {
      if (/['\n\\]/.test(words[k])) return `  '${k}': ${JSON.stringify(words[k])},`;
      return `  '${k}': '${words[k]}',`;
    });
    if (lines.length < keys.length - 2) throw new Error(`${lang} starter: only ${lines.length} of ${keys.length} words found in base.ts`);
    fs.writeFileSync(P + `frontend/src/shared/i18n/catalogs/${lang}.ts`, `import type { Messages } from './en';\n\n${HEAD[lang]}\nexport const ${lang}: Partial<Messages> = {\n${lines.join('\n')}\n};\n`);
    console.log('wrote', `catalogs/${lang}.ts`, lines.length, 'words');
  }
}

// Arabic is written with the digits a parcel's code, a PIN and a sticker carry (0-9), not the Arabic-Indic ones Intl picks.
edit('frontend/src/shared/i18n/index.ts', [
  ['export function readerLocale(): string | undefined {', (a) => `/**
 * 2026-12-22 — ARABIC WITH THE DIGITS ON THE STICKER. Intl writes Arabic with Arabic-Indic digits (٤٠); a parcel's code, a
 * PIN, a plate and every printed label carry 0-9, so the screen writes its numbers, money and dates with those too: one set of
 * digits between the screen, the sticker and the counter, as most Arabic apps for codes and money do.
 */
function withDigits(tag: string): string {
  return current === 'ar' ? \`\${tag}-u-nu-latn\` : tag;
}
const intlTag = (): string => withDigits(current);

${a}`],
  ['    return region ? `${current}-${region}` : current;\n  } catch {\n    return current;\n  }', '    return withDigits(region ? `${current}-${region}` : current);\n  } catch {\n    return withDigits(current);\n  }'],
  ['  return new Intl.NumberFormat(current, opts).format(Number(n) || 0);', '  return new Intl.NumberFormat(intlTag(), opts).format(Number(n) || 0);'],
  ['  return new Intl.NumberFormat(current, currency ?', '  return new Intl.NumberFormat(intlTag(), currency ?'],
  ["new Intl.DateTimeFormat(current, opts).format(d);", "new Intl.DateTimeFormat(intlTag(), opts).format(d);"],
]);

// The public pages in French and Arabic, at /fr/ and /ar/.
edit('frontend/src/apps/home/sitePaths.ts', [
  ["export const PAGE_LOCALES = ['sw', 'nl', 'am', 'bg'] as const;", "export const PAGE_LOCALES = ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const;"],
  ["am: 'አማርኛ', bg: 'Български' };", "am: 'አማርኛ', bg: 'Български', fr: 'Français', ar: 'العربية' };"],
  ["am: 'am_ET', bg: 'bg_BG' };", "am: 'am_ET', bg: 'bg_BG', fr: 'fr_FR', ar: 'ar_AR' };"],
]);

// The emails a reader can be written in, and the proofreader's page.
edit('frontend/src/shared/readerLanguage.tsx', [["const EMAIL_LANGS: readonly Locale[] = ['en', 'sw', 'nl', 'am', 'bg'] as Locale[];", "const EMAIL_LANGS: readonly Locale[] = ['en', 'sw', 'nl', 'am', 'bg', 'fr', 'ar'] as Locale[];"]]);
edit('frontend/src/shared/readerLanguage.test.ts', [["expect(['en', 'sw', 'nl', 'am', 'bg']).toContain(l);", "expect(['en', 'sw', 'nl', 'am', 'bg', 'fr', 'ar']).toContain(l);"]]);
edit('frontend/scripts/words-to-check.mjs', [
  ["const LANGS = ['en', 'nl', 'sw', 'am', 'bg'];", "const LANGS = ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'];"],
  ["am: 'አማርኛ', bg: 'Български' };", "am: 'አማርኛ', bg: 'Български', fr: 'Français', ar: 'العربية' };"],
]);

// The words guard: every language in it, and the words French writes as English does (filled in after the build).
edit('frontend/src/shared/i18n/words.test.ts', [
  ["expect([...byLocale.keys()].sort()).toEqual(['am', 'bg', 'nl', 'sw']);", "expect([...byLocale.keys()].sort()).toEqual(['am', 'ar', 'bg', 'fr', 'nl', 'sw']);"],
  ["      am: ['vat'],\n      bg: [],\n", "      am: ['vat'],\n      bg: [],\n      fr: [],\n      ar: [],\n"],
]);
edit('frontend/src/shared/i18n/app-languages.test.ts', [[
  "  it('are downloaded only by a phone that chooses them",
  "  it('offers French and Arabic where they are spoken, beside English — and not in Kenya (2026-12-22)', () => {\n    expect(LOCALE_ENDONYMS.fr).toBe('Français');\n    expect(LOCALE_ENDONYMS.ar).toBe('العربية');\n    expect(localesOfCountry('FR')).toEqual(['en', 'fr']);\n    expect(localesOfCountry('EG')).toEqual(['en', 'ar']);\n    expect(localesOfCountry('DJ')).toEqual(['en', 'fr', 'ar']);\n    expect(localesOfCountry('KE')).not.toContain('fr');\n    expect(localesOfCountry('KE')).not.toContain('ar');\n  });\n\n  it('are downloaded only by a phone that chooses them",
]]);

/* ---------------- The server ---------------- */

edit('backend/src/foundation/countries/app-languages.ts', [["export const APP_WORD_LANGUAGES = ['en', 'sw', 'am', 'nl', 'bg'] as const;", "export const APP_WORD_LANGUAGES = ['en', 'sw', 'am', 'nl', 'bg', 'fr', 'ar'] as const;"]]);
edit('backend/src/foundation/mail/mail.controller.ts', [["const PREVIEW_LANGS = ['sw', 'nl', 'am', 'bg'];", "const PREVIEW_LANGS = ['sw', 'nl', 'am', 'bg', 'fr', 'ar'];"]]);

// A notice in French or Arabic; Arabic figures with the digits on the sticker, as in the apps.
edit('backend/src/modules/pudo/notice-words/say.ts', [
  ["export const NOTICE_LANGS = ['en', 'sw', 'nl', 'am', 'bg'] as const;", "export const NOTICE_LANGS = ['en', 'sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const;"],
  ['/** A figure written the way a language writes it; the sender\'s English where its value cannot be written. */\nfunction shownIn(lang: NoticeLang, v: Shown): string | undefined {\n  try {', (a) => `/** 2026-12-22 — Arabic writes its figures with 0-9, the digits on the sticker and in a code (the apps do the same: frontend shared/i18n). */
const intlOf = (lang: NoticeLang): string => (lang === 'ar' ? 'ar-u-nu-latn' : lang);

${a.replace('  try {', '  const tag = intlOf(lang);\n  try {')}`],
]);
{
  const file = 'backend/src/modules/pudo/notice-words/say.ts';
  const { crlf, s } = read(file);
  const start = s.indexOf('function shownIn(lang: NoticeLang, v: Shown)');
  const end = s.indexOf('\n}\n', start);
  const body = s.slice(start, end);
  const turned = body
    .replace(/new Intl\.NumberFormat\(lang,/g, 'new Intl.NumberFormat(tag,')
    .replace(/new Intl\.DateTimeFormat\(lang,/g, 'new Intl.DateTimeFormat(tag,');
  const n = (body.match(/new Intl\.(NumberFormat|DateTimeFormat)\(lang,/g) || []).length;
  if (n < 5) throw new Error(`say.ts shownIn: only ${n} Intl calls to turn`);
  write(file, s.slice(0, start) + turned + s.slice(end), crlf);
  console.log('say.ts: shownIn writes', n, 'figures through intlOf');
}

// The notice catalogue: each part's words in French and Arabic beside the others.
{
  const file = 'backend/src/modules/pudo/notice-words/catalog.ts';
  const { crlf, s: start } = read(file);
  let s = start;
  const bgImports = [...s.matchAll(/^import \{ BG_(\w+) \} from '\.\/bg\/([\w-]+)';$/gm)];
  if (bgImports.length < 50) throw new Error('catalog.ts: the Bulgarian imports were not found');
  const last = bgImports[bgImports.length - 1];
  const lastEnd = last.index + last[0].length;
  const more = LANGS.flatMap((lang) => bgImports.map((m) => `import { ${lang.toUpperCase()}_${m[1]} } from './${lang}/${m[2]}';`));
  for (const m of bgImports) {
    if (!fs.existsSync(P + `backend/src/modules/pudo/notice-words/fr/${m[2]}.ts`) || !fs.existsSync(P + `backend/src/modules/pudo/notice-words/ar/${m[2]}.ts`)) throw new Error(`notice-words: ${m[2]} missing in fr or ar`);
  }
  s = s.slice(0, lastEnd) + '\n' + more.join('\n') + s.slice(lastEnd);
  const typeFrom = "Record<'sw' | 'nl' | 'am' | 'bg', ";
  if (s.split(typeFrom).length !== 3) throw new Error('catalog.ts: the two language records were not found');
  s = s.split(typeFrom).join("Record<'sw' | 'nl' | 'am' | 'bg' | 'fr' | 'ar', ");
  const blockStart = s.indexOf('\n  bg: {\n');
  const blockEnd = s.indexOf('\n  },\n};\n', blockStart);
  if (blockStart < 0 || blockEnd < 0) throw new Error('catalog.ts: the Bulgarian area block was not found');
  const block = s.slice(blockStart, blockEnd + '\n  },'.length);
  const blocks = LANGS.map((lang) => block.replace('\n  bg: {\n', `\n  ${lang}: {\n`).replace(/: BG_/g, `: ${lang.toUpperCase()}_`));
  s = s.slice(0, blockEnd + '\n  },'.length) + blocks.join('') + s.slice(blockEnd + '\n  },'.length);
  const bgLine = "  bg: Object.assign({}, ...Object.values(NOTICE_TRANSLATION_AREAS.bg)) as Partial<Record<NoticeKey, string>>,";
  if (s.split(bgLine).length !== 2) throw new Error('catalog.ts: the Bulgarian translations line was not found');
  s = s.replace(bgLine, () => [bgLine, ...LANGS.map((lang) => bgLine.replace('  bg:', `  ${lang}:`).replace('AREAS.bg', `AREAS.${lang}`))].join('\n'));
  write(file, s, crlf);
  console.log('catalog.ts:', more.length, 'imports,', LANGS.length, 'area blocks');
}

// The lessons for shops, hubs, drivers and fleets in French and Arabic (staff lessons stay English, as staff help is).
edit('backend/src/modules/pudo/training.types.ts', [["export const TRAINING_LANGS = ['en', 'nl', 'sw', 'am', 'bg'] as const;", "export const TRAINING_LANGS = ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'] as const;"]]);
for (const file of ['index.ts', 'apps.defs.ts', 'hub-fees.def.ts', 'shop-float.def.ts', 'shop-returns.def.ts'].map((f) => 'backend/src/modules/pudo/training-content/' + f)) {
  const { crlf, s: start } = read(file);
  let s = start;
  // import { bg as shopTakeInBg } from './shop-take-in.bg';   or   import { bg } from './hub-fees.bg';
  s = s.replace(/^import \{ bg( as (\w+)Bg)? \} from '\.\/([\w-]+)\.bg';$/gm, (line, as, name, lesson) =>
    [line, ...LANGS.map((lang) => `import { ${lang}${as ? ` as ${name}${lang[0].toUpperCase()}${lang[1]}` : ''} } from './${lesson}.${lang}';`)].join('\n'));
  const langsFrom = "langs: ['en', 'nl', 'sw', 'am', 'bg'],";
  s = s.split(langsFrom).join("langs: ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'],");
  s = s.replace(/bg: (\w+)Bg \}/g, (m, name) => `bg: ${name}Bg, fr: ${name}Fr, ar: ${name}Ar }`);
  s = s.replace('words: { en, nl, sw, am, bg },', 'words: { en, nl, sw, am, bg, fr, ar },');
  if (s === start) throw new Error(`training: nothing changed in ${file}`);
  write(file, s, crlf);
  console.log('edited', file);
}

// The receiver's language, as the API describes it.
for (const file of ['backend/src/modules/pudo/business-parcel.types.ts', 'backend/src/modules/pudo/pudo.dto.ts']) {
  const { crlf, s } = read(file);
  const from = 'The language the receiver reads (en, sw, nl, am, bg)';
  if (!s.includes(from)) throw new Error(`${file}: the receiver language description was not found`);
  write(file, s.split(from).join('The language the receiver reads (en, sw, nl, am, bg, fr, ar)'), crlf);
  console.log('edited', file);
}

// An email in Arabic reads right to left; the drawn mark keeps its own order.
edit('backend/src/foundation/mail/mail.blocks.ts', [
  ["    `<!doctype html><html lang=\"${doc.lang && /^[a-z]{2,3}$/.test(doc.lang) ? doc.lang : 'en'}\"><head><meta charset=\"utf-8\" />` +",
    "    `<!doctype html><html lang=\"${lang}\"${rtl ? ' dir=\"rtl\"' : ''}><head><meta charset=\"utf-8\" />` +"],
  ['  const logo = hosted ? undefined : brandLogo();\n  const html =', "  const logo = hosted ? undefined : brandLogo();\n  // 2026-12-22 — a language written right to left (Arabic) is laid out so: the side bar of a warning moves to the start of the line.\n  const lang = doc.lang && /^[a-z]{2,3}$/.test(doc.lang) ? doc.lang : 'en';\n  const rtl = RTL_MAIL_LANGS.has(lang);\n  const blocks = doc.blocks.map(blockHtml).join('');\n  const html ="],
  ["${doc.blocks.map(blockHtml).join('')}", "${rtl ? blocks.replace(/border-left:4px/g, 'border-right:4px') : blocks}"],
  ['    `<table role="presentation" cellpadding="0" cellspacing="0"><tr>` +\n    `<td style="background:${C.orange};border-radius:8px;', '    `<table role="presentation" dir="ltr" cellpadding="0" cellspacing="0"><tr>` +\n    `<td style="background:${C.orange};border-radius:8px;'],
  ['export function renderDocument(', '/** The languages an email is laid out right to left in. */\nconst RTL_MAIL_LANGS: ReadonlySet<string> = new Set([\'ar\']);\n\nexport function renderDocument('],
]);

/* ---------------- The server's checks: every language in them ---------------- */

edit('backend/src/foundation/mail/mail-language.spec.ts', [
  ["const LANGS = ['sw', 'nl', 'am', 'bg'] as const;", "const LANGS = ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const;"],
  ["describe('every email in the reader’s language', () => {\n", (a) => `${a}  it('in Arabic, an email reads right to left, and the drawn mark keeps its order (2026-12-22)', () => {
    const ar = renderMail('password-reset', MAIL_TEMPLATES['password-reset'].sample, undefined, { lang: 'ar' });
    expect(ar.html).toContain('<html lang="ar" dir="rtl">');
    const fr = renderMail('password-reset', MAIL_TEMPLATES['password-reset'].sample, undefined, { lang: 'fr' });
    expect(fr.html).toContain('<html lang="fr">');
    expect(fr.html).not.toContain('dir="rtl"');
  });

`],
]);
edit('backend/src/modules/pudo/notice-words/notice-words.spec.ts', [
  ["const LANGS = ['sw', 'nl', 'am', 'bg'] as const;", "const LANGS = ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const;"],
  ["      am: [],\n      bg: [],\n    };", "      am: [],\n      bg: [],\n      fr: [],\n      ar: [],\n    };"],
]);
edit('backend/src/modules/pudo/notice-words/refusal-reasons.spec.ts', [["const LANGS: Array<Exclude<NoticeLang, 'en'>> = ['sw', 'nl', 'am', 'bg'];", "const LANGS: Array<Exclude<NoticeLang, 'en'>> = ['sw', 'nl', 'am', 'bg', 'fr', 'ar'];"]]);
for (const file of ['backend/src/modules/pudo/id-numbers.spec.ts', 'backend/src/modules/pudo/national-rules-wired.spec.ts']) {
  edit(file, [["for (const lang of ['sw', 'nl', 'am', 'bg'] as const) expect(NOTICE_TRANSLATIONS[lang])", "for (const lang of ['sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const) expect(NOTICE_TRANSLATIONS[lang])"]]);
}
console.log('ok — now: the right-to-left page step (build-all), the widget packs, SAME_WORDS, npm run spec, and the tests');
