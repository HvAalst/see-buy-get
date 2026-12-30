import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { DRIVER_LOCALES, isDriverLocale, placeholdersOf, reviewedWords, setLocale, t, wordsOf, wordsReady, type MessageKey } from './index';

/*
 * 2026-11-03 — THE OTHER LANGUAGES, WRITTEN IN (the owner: "write the translation in and write a separate review sheet …
 * the first version is not lost. languages are reviewed per country sbg company").
 *
 * Every word file (words/<locale>/<catalogue>.ts) is held to the English it translates: each phrase is still in English,
 * keeps every {placeholder} and counted word, and counts in the forms its language has. An English phrase changed later
 * shows up here as one to translate again — never as a translation that quietly says something else.
 */
const english: Record<string, string> = Object.assign(
  {},
  ...Object.values(import.meta.glob<Record<string, unknown>>('./catalogs/en*.ts', { eager: true })).flatMap((m) => Object.values(m).filter((v): v is Record<string, string> => Boolean(v) && typeof v === 'object')),
);
const files = import.meta.glob<{ words: Record<string, string> }>('./words/*/*.ts', { eager: true });

function pluralForms(msg: string): string[] {
  return [...msg.matchAll(/(?:^|[\s}])(=\d+|zero|one|two|few|many|other)\s*\{/g)].map((m) => m[1]);
}

describe('the word files', () => {
  it('reads them all — a guard that found none would pass for ever', () => {
    expect(Object.keys(english).length).toBeGreaterThan(14_000);
    const sw = Object.keys(files).filter((p) => p.startsWith('./words/sw/'));
    expect(sw.length).toBeGreaterThanOrEqual(20);
    expect(Object.values(files).reduce((n, f) => n + Object.keys(f.words).length, 0)).toBeGreaterThan(12_000);
  });

  it('each phrase is still in English, keeps its placeholders, and counts in its own language’s forms', () => {
    const problems: string[] = [];
    for (const [path, file] of Object.entries(files)) {
      const locale = path.split('/')[2];
      const forms = new Set([...new Intl.PluralRules(locale).resolvedOptions().pluralCategories]);
      for (const [key, text] of Object.entries(file.words)) {
        const base = english[key];
        if (base === undefined) problems.push(`${path}: ${key} is not in English`);
        else if (placeholdersOf(base) !== placeholdersOf(text)) problems.push(`${path}: ${key} has {${placeholdersOf(text)}}, English {${placeholdersOf(base)}}`);
        for (const f of pluralForms(text)) if (!f.startsWith('=') && !forms.has(f as Intl.LDMLPluralRule)) problems.push(`${path}: ${key} counts in "${f}", which ${locale} does not have`);
      }
    }
    expect(problems.slice(0, 20)).toEqual([]);
  });

  /*
   * 2026-12-01 — AND THE OTHER WAY ROUND (the owner: "keep robustness and UX for a global community in mind. If that means
   * setting a new standard, then so it is"). The test above holds a translation to its English; nothing held the English
   * to its translations. A phrase written in English alone was shown in English inside a Swahili or Amharic screen, and
   * no test, build or reader of the code saw it. Every language was complete on the day this was written, so the
   * standard is the plain one: a new English phrase has its word in every language, in the same commit.
   * 2026-12-30 — Polish and Russian are written for whoever drives and only for them: what the Driver app can show is held to them in the
   * same words by scripts/check-words-source.mjs (`npm run words`), which knows what that app shows.
   */
  it('every English phrase has its word in every language: none is left to fall back to English unseen', () => {
    const byLocale = new Map<string, Record<string, string>>();
    for (const [path, file] of Object.entries(files)) {
      const locale = path.split('/')[2];
      if (!isDriverLocale(locale)) byLocale.set(locale, Object.assign(byLocale.get(locale) ?? {}, file.words));
    }
    expect([...byLocale.keys()].sort()).toEqual(['am', 'ar', 'bg', 'fr', 'nl', 'sw']);
    // The driver's two are there, and hold what the Driver app shows.
    for (const l of DRIVER_LOCALES) expect(Object.keys(files).filter((p) => p.startsWith(`./words/${l}/`)).length).toBeGreaterThanOrEqual(12);
    const problems: string[] = [];
    for (const [locale, words] of byLocale) {
      for (const key of Object.keys(english)) {
        if (!(key in words)) problems.push(`${locale}: ${key} has no word`);
        else if (english[key].trim() && !words[key].trim()) problems.push(`${locale}: ${key} is empty`);
      }
    }
    expect(problems.slice(0, 20)).toEqual([]);
  });

  /*
   * 2026-12-06 — AND NO ENGLISH LEFT IN A TRANSLATION (the owner: "fixthe recommended weaknesses", the second of the five).
   * The tests above hold a translation to its English in its places and its counting, and see that every language has
   * every phrase; none of them saw a translation that is its English word for word. A Dutch phrase left in English passed
   * them all (a planted defect of the last round showed it). Now a phrase that is its English passes only when it has no
   * word in it (a number, a sign, a placeholder), when it is a name, a code or a unit, the same in every language, or when
   * each of its words is one its language writes as English does, listed below by language where a reviewer sees it.
   * Anything else is translated, or its word added to its language's list here, on purpose.
   */
  // 2026-12-23 — thirty-nine letters of the Arabic console were lost in a write (the sign a program puts where it could not read one):
  // "Sign-in code for" ended in it. Seen by nobody, because every test compared keys and places, not letters.
  it('no word in any language holds the sign of a lost letter', () => {
    const lost = Object.entries(files).flatMap(([path, file]) => Object.entries(file.words).filter(([, w]) => w.includes('\uFFFD')).map(([key]) => `${path}: ${key}`));
    expect(lost).toEqual([]);
    expect(Object.entries(english).filter(([, w]) => w.includes('\uFFFD'))).toEqual([]);
  });

  it('no phrase is left in English: one that is its English is a name, a code or a unit, or made of words its language shares', () => {
    // The apps' own names, as the owner named them; the full names of abbreviations; and examples written into a field
    // (a shop, a place, an address, a policy), the same in every language.
    const NAME_KEYS = [/^(launcher|install)\.app\.\w+$/, /^\w+\.appTitle$/, /^send\.role\.\w+\.label$/, /^business\.nav\.heading$/, /^abbr\.[\w-]+\.name$/];
    const EXAMPLE_KEYS = new Set([
      'fleet.runs.coverPolicyPh', 'fleet.own.customerPh', 'front.label.fromShop', 'front.label.toShop', 'front.label.fromPlace', 'front.label.toPlace',
      'help.electronic-note.cmrSenderValue', 'help.electronic-note.cmrConsigneeValue', 'home.join.about.phDriver', 'home.join.about.phStore',
      'home.join.about.phShop', 'home.join.about.phHub', 'tower.depots.f.searchPh', 'tower.sites.addressPh', 'tower.market.searchPh',
      'tower.contact.closed.notePh', 'dest.endpointPhS3', 'dest.endpointPhDav', 'dest.endpointPhHook', 'vendor.store.insurerEmailPh',
    ]);
    const NAMES = new Set(['Revolut Business', 'SeeBuyGet Business', 'SeeBuyGet Operator', 'SeeBuyGet Partner', 'Global Location Number']);
    // Names, codes and units, written the same in every language (as they are written, capitals and all).
    const SHARED = new Set([
      'SeeBuyGet', 'Android', 'iPhone', 'WhatsApp', 'Telegram', 'WeChat', 'VK', 'Viber', 'Mollie', 'M-Pesa', 'telebirr', 'Chapa', 'Revolut', 'Postgres',
      'Bucket', 'ISO', 'PDF', 'KB', 'MB', 'kg', 'g', 'km', 'km²', 'm', 't', 's', 'C', 'PIN', 'QR', 'SMS', 'SSCC', 'GLN', 'PUDO', 'KES', 'BE', 'E', 'sha256',
    ]);
    // Words a language writes as English does, in any case.
    const SAME_WORDS: Record<string, string[]> = {
      nl: [
        'account', 'agent', 'amber', 'badge', 'band', 'bank', 'bus', 'claim', 'code', 'contact', 'container', 'containers', 'contract', 'cookies',
        'corridor', 'corridors', 'd', 'dashboard', 'diesel', 'dispatch', 'export', 'filters', 'flyer', 'frame', 'gps', 'handshake', 'help', 'hub', 'hubs', 'id',
        'import', 'in', 'indigo', 'intact', 'lane', 'lanes', 'later', 'live', 'marketing', 'min', 'mobile', 'model', 'money', 'ok', 'open', 'order', 'orders',
        'pallet', 'pallets', 'partner', 'partners', 'per', 'percentage', 'post', 'postcode', 'poster', 'recent', 'route', 'routes', 'spam', 'stand-in',
        'status', 'stop', 'support', 'test', 'tracking', 'training', 'transit', 'type', 'via', 'violet', 'volume', 'was', 'website', 'week', 'zone', 'zones',
      ],
      sw: ['ethiopia', 'float', 'vat'],
      am: ['vat'],
      bg: [],
      fr: [
        'administration', 'article', 'articles', 'badge', 'bus', 'cage', 'cages', 'carton', 'cartons', 'clients', 'code', 'contact', 'conversations',
        'cookies', 'copies', 'corridor', 'corridors', 'date', 'dates', 'diesel', 'dimensions', 'distance', 'documents', 'export', 'exports', 'finance',
        'fragile', 'guide', 'h', 'hub', 'hubs', 'import', 'imports', 'indigo', 'instructions', 'intact', 'licence', 'licences', 'litres', 'marketing',
        'message', 'messages', 'min', 'mobile', 'money', 'net', 'note', 'notes', 'notifications', 'ok', 'orange', 'page', 'pages', 'photos', 'port',
        'questions', 'rural', 'services', 'simple', 'sites', 'situations', 'source', 'spam', 'standard', 'test', 'tests', 'total', 'train', 'tuk-tuk',
        'type', 'urgent', 'version', 'versions', 'via', 'violet', 'volume', 'voyage', 'zone', 'zones',
      ],
      ar: [],
      pl: ['diesel', 'hub', 'ok', 'spam', 'status', 'test', 'tuk-tuk'],
      ru: [],
    };
    const wordsIn = (text: string) =>
      (
        text
          .replace(/https?:\/\/\S+/g, ' ')
          .replace(/\S+@\S*/g, ' ')
          .replace(/\{\s*\w+\s*,\s*(plural|select|selectordinal)\s*,/g, ' ')
          .replace(/(^|[\s}])(=\d+|zero|one|two|few|many|other)\s*\{/g, ' ')
          .replace(/\{\s*\w+\s*\}/g, ' ')
          .match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []
      ).filter((w) => !/^\d+$/.test(w));
    // The rule itself, on phrases it must refuse and pass: a guard that passed everything would pass for ever.
    expect(wordsIn('{n, plural, one {# corridor} other {# corridors}} · {kg} kg — see https://x.example/a or a@b.c')).toEqual(['corridor', 'corridors', 'kg', 'see', 'or']);
    expect(wordsIn('{n} · 12 — {amount}')).toEqual([]);

    const byLocale = new Map<string, Record<string, string>>();
    for (const [path, file] of Object.entries(files)) {
      const locale = path.split('/')[2];
      byLocale.set(locale, Object.assign(byLocale.get(locale) ?? {}, file.words));
    }
    expect([...byLocale.keys()].sort()).toEqual(Object.keys(SAME_WORDS).sort());
    const problems: string[] = [];
    let identical = 0;
    for (const [locale, words] of byLocale) {
      const same = new Set(SAME_WORDS[locale].map((w) => w.toLowerCase()));
      for (const [key, en] of Object.entries(english)) {
        if (words[key] !== en || !en.trim()) continue;
        identical += 1;
        const inIt = wordsIn(en);
        if (!inIt.length || NAMES.has(en) || EXAMPLE_KEYS.has(key) || NAME_KEYS.some((re) => re.test(key))) continue;
        const odd = inIt.filter((w) => !SHARED.has(w) && !same.has(w.toLowerCase()));
        if (odd.length) problems.push(`${locale}: ${key} is its English, “${en}”: translate it, or add ${odd.join(', ')} to the words ${locale} writes as English does`);
      }
    }
    // Some phrases are their English on purpose (names, units, words like "Status" in Dutch): seen, so the guard read them.
    expect(identical).toBeGreaterThan(300);
    expect(problems.slice(0, 20)).toEqual([]);
  });

  it('every app names the catalogues it speaks, so its words are fetched in the chosen language', () => {
    for (const app of ['agent', 'business', 'driver', 'fleet', 'genesis', 'home', 'mdp', 'partner', 'tower', 'tv', 'vendor']) {
      expect({ app, wired: /\nwordsOf\('/.test(readFileSync(`src/apps/${app}/english.ts`, 'utf8')) }).toEqual({ app, wired: true });
    }
    // The choice is in every app's Settings.
    expect(readFileSync('src/shared/account/SettingsSheet.tsx', 'utf8')).toMatch(/<LanguageSwitcher \/>/);
  });
});

describe('choosing a language', () => {
  const key = Object.keys(files['./words/sw/base.ts'].words).find((k) => !/[{]/.test(files['./words/sw/base.ts'].words[k]) && english[k] !== files['./words/sw/base.ts'].words[k]) as MessageKey;

  it('fetches its words and says them; English again when English is chosen', async () => {
    wordsOf('send');
    setLocale('sw');
    await wordsReady('sw');
    expect(t(key)).toBe(files['./words/sw/base.ts'].words[key]);
    setLocale('en');
    expect(t(key)).toBe(english[key]);
  });

  it('lays a country’s review over version 1 — and keeps version 1 where a review would drop a placeholder', async () => {
    setLocale('sw');
    await wordsReady('sw');
    const withName = Object.keys(files['./words/sw/base.ts'].words).find((k) => (english[k] ?? '').match(/\{/g)?.length === 1 && /\{\w+\}/.test(english[k])) as MessageKey;
    const name = /\{(\w+)\}/.exec(english[withName])![1];
    reviewedWords('sw', { [key]: 'Neno lililokaguliwa', [withName]: 'Bila nafasi ya jina' });
    expect(t(key)).toBe('Neno lililokaguliwa');
    expect(t(withName)).toBe(files['./words/sw/base.ts'].words[withName]);
    reviewedWords('sw', { [withName]: `Imekaguliwa, {${name}}` });
    expect(t(withName, { [name]: 'X' })).toBe('Imekaguliwa, X');
    reviewedWords('sw', {});
    setLocale('en');
  });
});
