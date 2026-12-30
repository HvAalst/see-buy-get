import type { Translate } from '../i18n';
import { DRIVER_LOCALES } from '../i18n/locales';
import { enHelp } from '../i18n/catalogs/en.help';
import { enHelpApp } from '../i18n/catalogs/en.help-app';
import { enDirectoryCard } from '../i18n/catalogs/en.directory-card';
import { enSpecialisms } from '../i18n/catalogs/en.specialisms';
import { askFile, askPages, askSay, askStaffPages } from './askPages';

/**
 * 2026-12-24 — every file of the server's copy of the help (askPages.ts), as it should stand now: name → what is in it. Read by the script
 * that writes them and by the test that compares them; by no app, which would carry every language with it.
 */
const ENGLISH: Record<string, string> = { ...enHelp, ...enHelpApp, ...enDirectoryCard, ...enSpecialisms };
const FILES = ['help', 'help-app', 'directory-card', 'specialisms'] as const;
const others = import.meta.glob<{ words: Record<string, string> }>('../i18n/words/*/{help,help-app,directory-card,specialisms}.ts');
export const ASK_LANGS = ['en', 'nl', 'sw', 'am', 'bg', 'fr', 'ar'] as const;

async function wordsOf(lang: string, under: Record<string, string> = ENGLISH): Promise<Record<string, string>> {
  if (lang === 'en') return ENGLISH;
  const all: Record<string, string> = { ...under };
  for (const f of FILES) {
    const load = others[`../i18n/words/${lang}/${f}.ts`];
    if (!load) throw new Error(`no ${f} words in ${lang}`);
    Object.assign(all, (await load()).words);
  }
  return all;
}

/** A word as it is written; one that is missing stops the script, never a key in its place. */
const rawOf = (words: Record<string, string>, lang: string) => (key: string): string => {
  const w = words[key];
  if (w === undefined) throw new Error(`no word ${key} in ${lang}`);
  return w;
};

export async function askFiles(): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  // The kinds of goods alone: the names of the map's places stand in the same catalog since 2026-12-28.
  const does = Object.keys(enSpecialisms).flatMap((k) => (k.startsWith('home.agents.spec.') ? [k.slice('home.agents.spec.'.length)] : []));
  for (const lang of ASK_LANGS) {
    const raw = rawOf(await wordsOf(lang), lang);
    out[`${lang}.json`] = askFile(askPages(raw as unknown as Translate), askSay(raw, does));
  }
  // A language for whoever drives has the driver's own articles, and no English under them: a word it lacks stops the script.
  for (const lang of DRIVER_LOCALES) {
    const raw = rawOf(await wordsOf(lang, {}), lang);
    out[`${lang}.json`] = askFile(askPages(raw as unknown as Translate, 'driver'), askSay(raw, does));
  }
  out['staff.json'] = askFile(askStaffPages(rawOf(ENGLISH, 'en') as unknown as Translate));
  return out;
}
