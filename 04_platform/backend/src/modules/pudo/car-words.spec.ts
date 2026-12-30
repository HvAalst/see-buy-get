import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { QUICK_REPLIES, MESSAGE_KINDS } from './conversation.types';
import { CAR_LANGS, CAR_WORDS, asName, carLangOf, carLineOf, carWordsFor } from './car-words';

/*
 * 2026-11-02 — WHAT THE CAR READS ALOUD IS WHAT THE CHAT SHOWS (the owner: "we start with 2"; the plan: "a quick reply
 * said in the driver's own language as the chat renders it"). The server's words for the car are read here against the
 * Driver app's own words, every language of them: where the two part, this fails.
 *
 * 2026-12-30 — read from the files the words stand in now (words/<lang>/base.ts). They had moved out of the catalogs, this
 * guard found nothing there and took English for right, and the car read every quick reply in English.
 */
const I18N = join(__dirname, '..', '..', '..', '..', 'frontend', 'src', 'shared', 'i18n');

/** The words of one file, read as text: `'key': 'words',` or `"key": "words",` — every line of it that is one. */
function catalog(file: string): Record<string, string> {
  const out: Record<string, string> = {};
  const text = readFileSync(join(I18N, file), 'utf8');
  for (const m of text.matchAll(/^\s*'([^']+)':\s*'((?:[^'\\]|\\.)*)',?\s*$/gm)) out[m[1]] = m[2].replace(/\\'/g, "'");
  for (const m of text.matchAll(/^\s*("[^"]+"):\s*("(?:[^"\\]|\\.)*"),?\s*$/gm)) out[JSON.parse(m[1]) as string] = JSON.parse(m[2]) as string;
  return out;
}

describe('what the car reads aloud', () => {
  const en = catalog('catalogs/en.ts');

  it('read the Driver app’s English, and the words it shows in a chat', () => {
    // A guard that matched nothing proves nothing.
    expect(Object.keys(en).length).toBeGreaterThan(500);
    expect(en['common.chat.quick.on_my_way']).toBe('On my way');
  });

  it('every quick reply, and how the chat names the poster and a closed chat, are the chat’s own English', () => {
    for (const q of QUICK_REPLIES) expect([q, CAR_WORDS.en.quick[q]]).toEqual([q, en[`common.chat.quick.${q}`]]);
    expect(CAR_WORDS.en.poster).toBe(en['common.chat.poster']);
    expect(CAR_WORDS.en.closed).toBe(en['common.chat.blocked']);
    expect(CAR_WORDS.en.closedByMe).toBe(en['common.chat.blockedByMe']);
  });

  it('…and in every other language the Driver app has the car says the app’s own translation, and its own sentences too', () => {
    const others = readdirSync(join(I18N, 'words')).filter((f) => /^[a-z]{2}$/.test(f)).sort();
    expect(others).toEqual(CAR_LANGS.filter((l) => l !== 'en').sort());
    for (const lang of others) {
      const theirs = catalog(`words/${lang}/base.ts`);
      const words = carWordsFor(lang);
      // No falling back to English here: a word that is not found is a guard that reads the wrong file.
      for (const q of QUICK_REPLIES) expect([lang, q, words.quick[q]]).toEqual([lang, q, theirs[`common.chat.quick.${q}`]]);
      expect([lang, words.poster]).toEqual([lang, theirs['common.chat.poster']]);
      expect([lang, words.closed]).toEqual([lang, theirs['common.chat.blocked']]);
      expect([lang, words.closedByMe]).toEqual([lang, theirs['common.chat.blockedByMe']]);
      for (const own of ['voice', 'photo', 'price', 'settlement', 'report', 'other'] as const) expect([lang, own, words[own] === CAR_WORDS.en[own]]).toEqual([lang, own, false]);
    }
  });

  it('says the words of a message; a quick reply in words; for anything else, what it is and to open the app when they stop', () => {
    const w = carWordsFor('en');
    expect(carLineOf({ kind: 'text', body: 'Gate 3, not gate 1' }, w)).toBe('Gate 3, not gate 1');
    expect(carLineOf({ kind: 'quick', quick: 'running_late' }, w)).toBe('Running late');
    expect(carLineOf({ kind: 'voice' }, w)).toBe('A voice message: open the app when you stop.');
    expect(carLineOf({ kind: 'photo' }, w)).toBe('A photo: open the app when you stop.');
    // Every kind there is has something to say — and only words and quick replies say what was written.
    for (const kind of MESSAGE_KINDS) {
      const line = carLineOf({ kind, body: 'SECRET-BODY', quick: 'paid' }, w);
      expect(line.length).toBeGreaterThan(3);
      if (kind !== 'text') expect(line).not.toContain('SECRET-BODY');
      if (kind !== 'text' && kind !== 'quick') expect(line).toMatch(/open (the app|it) when you stop/);
    }
  });

  it('a language the app does not speak is English; the poster is named with a capital, as a sender', () => {
    expect(carLangOf('xx')).toBe('en');
    expect(carLangOf(undefined)).toBe('en');
    expect(carLangOf('sw')).toBe('sw');
    expect(asName(carWordsFor('en').poster)).toBe('The poster');
  });
});
