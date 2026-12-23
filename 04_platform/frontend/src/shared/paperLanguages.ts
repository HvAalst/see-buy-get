/*
 * 2026-12-23 — THE CONSIGNMENT NOTE'S BOX NAMES IN MORE LANGUAGES THAN ENGLISH, FOR WHO ASKS FOR IT (the owner: "Add the languages
 * but keep them optionally to be selected by the user").
 *
 * The note comes from the server with every language in it, all but English put away, and a tick for each before the page
 * (consignment-note.page.ts). Opened on a page of its own, its reader ticks there. In an app the page is a picture that takes no
 * finger, so the app ticks for them: the choice is made beside the paper, and kept on this phone for the next note. A paper
 * that offers no languages — an invoice, a label, a note kept before today — is left exactly as it came.
 */
import { isLocale, type Locale } from './i18n/locales';

/** English and two more is what a box's name has room for: the note is made to fit one page with two, never with six. */
export const MOST_LANGUAGES = 2;

const TICK = /<input class="in pick" type="checkbox" id="in-([a-z]{2})">/g;

/** The languages this paper can show its names in, in its own order: those of the two countries first. */
export function languagesOffered(html: string): Locale[] {
  return [...html.matchAll(TICK)].map((m) => m[1]).filter(isLocale);
}

/** The paper with those languages ticked: shown so, printed so, opened on a page of its own so. */
export function withLanguages(html: string, langs: readonly Locale[]): string {
  if (!langs.length) return html;
  return html.replace(TICK, (tick, lang: string) => ((langs as readonly string[]).includes(lang) ? tick.replace('>', ' checked>') : tick));
}

/** Tick one, or take its tick away. A third is not taken: the page has no room for it. */
export function toggled(langs: readonly Locale[], lang: Locale): Locale[] {
  if (langs.includes(lang)) return langs.filter((l) => l !== lang);
  return langs.length < MOST_LANGUAGES ? [...langs, lang] : [...langs];
}

const KEY = 'sbg-paper-languages';

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function local(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** What was chosen for the last note on this phone; none until somebody chooses. */
export function keptLanguages(store: Store | null = local()): Locale[] {
  try {
    return [...new Set((store?.getItem(KEY) ?? '').split(',').filter(isLocale))].slice(0, MOST_LANGUAGES);
  } catch {
    return [];
  }
}

export function keepLanguages(langs: readonly Locale[], store: Store | null = local()): void {
  try {
    if (langs.length) store?.setItem(KEY, langs.join(','));
    else store?.removeItem(KEY);
  } catch {
    /* blocked or full: it is asked again next time */
  }
}
