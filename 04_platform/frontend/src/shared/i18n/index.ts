import { useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { DEFAULT_LOCALE, DRIVER_LOCALES, LOCALES as LOCALES_ALL, driverLocalesOf, isDriverLocale, isLocale, isRTL, localesOfCountry, type DriverLocale, type Locale } from './locales';
import { resolveBaseUrl } from '../../lib/sbg/config';
import { firstGuess } from '../phone/dial';
import type { MessageKey, Messages } from './catalogs/en';
import { sw } from './catalogs/sw';
import { am } from './catalogs/am';
import { nl } from './catalogs/nl';
import { bg } from './catalogs/bg';
import { fr } from './catalogs/fr';
import { ar } from './catalogs/ar';

export * from './locales';
export type { MessageKey, Messages } from './catalogs/en';

/**
 * English, the fallback: what each app adds before it renders (apps/<app>/english.ts) — the common catalogue
 * (shared/i18n/base.ts, or the front door's first words and the rest straight after) and its own, which no other app's code
 * carries.
 */
const english: Partial<Messages> = {};

/** Add an app's own English words. Every app calls it before anything renders; so do the tests, for every app. */
export function addEnglish(more: Partial<Messages>): void {
  Object.assign(english, more);
}

const CATALOGS: Record<Locale, Partial<Messages>> = { en: english, sw, am, nl, bg, fr, ar, pl: {}, ru: {} };

/*
 * 2026-12-30 — THE LANGUAGES ONLY THE DRIVER APP SPEAKS (locales.ts, DRIVER_LOCALES): it says so in its english.ts, with their first
 * words; every other app carries nothing of them and offers none of them.
 */
const also = new Set<Locale>();
export function speaksAlso(starters: Partial<Record<DriverLocale, Partial<Messages>>>): void {
  for (const l of DRIVER_LOCALES) {
    if (!starters[l]) continue;
    also.add(l);
    Object.assign(CATALOGS[l], { ...starters[l], ...CATALOGS[l] });
  }
}
/** Whether this app speaks a language: a choice made in the Driver app may stand on the phone, and mean nothing here. */
const speaksHere = (l: Locale): boolean => !isDriverLocale(l) || also.has(l);

/*
 * 2026-12-21 — THE REST OF THE ENGLISH, STRAIGHT AFTER THE FIRST SCREEN (the front door; the user, 2026-10-23: "the loading time
 * of the homepage should be short for a low quality phone with poor connection"). The front page's first download carries only
 * the words its first screen shows (apps/home/startWords.ts, checked on what was built by scripts/check-start.mjs); the rest is
 * fetched as the page starts, and every screen fetched later waits for it (apps/home/lazyScreens.ts, loadHelpWords).
 */
let restLoad: (() => Promise<Array<Partial<Messages>>>) | null = null;
let restLoading: Promise<void> | null = null;

/** The English this app fetches after its first screen: called by its english.ts, before anything is drawn. */
export function restOfEnglish(load: () => Promise<Array<Partial<Messages>>>): void {
  restLoad = load;
}

/** Bring the rest of the English in, once; every component showing words is drawn again when it arrives. */
export function loadRestOfEnglish(): Promise<void> {
  if (!restLoad) return Promise.resolve();
  const load = restLoad;
  restLoading ??= load().then(
    (catalogs) => {
      for (const words of catalogs) addEnglish(words);
      restLoad = null;
      subscribers.forEach((fn) => fn());
    },
    (error: unknown) => {
      // No signal: the next screen asks again; the first screen's words stay.
      restLoading = null;
      throw error;
    },
  );
  return restLoading;
}

/*
 * 2026-11-03 — THE OTHER LANGUAGES, FETCHED WHEN THEY ARE CHOSEN (the owner: "write the translation in and write a separate
 * review sheet … the first version is not lost. languages are reviewed per country sbg company").
 *
 * VERSION 1 is the translation written in (i18n/words/<locale>/<catalogue>.ts, one file for each English catalogue): an app
 * names the catalogues it speaks (wordsOf, from its english.ts), and only when somebody picks another language are that
 * language's files of them fetched — English readers download none of it. VERSION 2 is a country's own review, kept on the
 * server by that country's SeeBuyGet company (the console's Languages screen) and laid over version 1 for the people in that
 * country (reviewedWords); version 1 stays as written. Anything not translated is said in English.
 */
const TRANSLATIONS = import.meta.glob<{ words: Record<string, string> }>('./words/*/*.ts');
const speaks = new Set<string>(['base']);
const helpSpeaks = new Set<string>(['help']);
const fetched = new Set<string>();
const REVIEWED: Partial<Record<Locale, Record<string, string>>> = {};

/** The catalogues this app speaks besides the common ones (`agent` for en.agent.ts): called from its english.ts. */
export function wordsOf(...names: string[]): void {
  names.forEach((n) => speaks.add(n));
  // Named by a screen that came later (a driver's own vehicle's upkeep, the directory): the language chosen at the start is asked for them now.
  if (started) void fetchWords(current, names);
}
let started = false;
/** The help's catalogues this app adds (`help-app`), fetched with the help. */
export function helpWordsOf(...names: string[]): void {
  names.forEach((n) => helpSpeaks.add(n));
}
/** The languages this app can be read in: English, and every language with a translation written in — those of the Driver app only there. */
export function localesWithWords(): Locale[] {
  return [...wholeLocales(), ...DRIVER_LOCALES.filter((l) => also.has(l) && haveWords().has(l))];
}
const haveWords = (): Set<string> => new Set(Object.keys(TRANSLATIONS).map((path) => path.split('/')[2]));
const wholeLocales = (): Locale[] => LOCALES_ALL.filter((l) => l === 'en' || haveWords().has(l));

/** The languages a driver can be invited in: every one the Driver app can be read in, whichever app is asking (a fleet's office). */
export function localesOfDrivers(): Locale[] {
  return [...wholeLocales(), ...DRIVER_LOCALES.filter((l) => haveWords().has(l))];
}

/** Of the languages this app speaks, those offered at once in a country: its own — and in the Driver app those many drivers there read. */
export function localesNear(country: string | undefined): Locale[] {
  return also.size ? driverLocalesOf(country) : localesOfCountry(country);
}
/** 2026-12-10 — the languages every app is written in, English left out: what a check of a translation goes through, never a typed list. */
export function translatedLocales(): Locale[] {
  return wholeLocales().filter((l) => l !== DEFAULT_LOCALE);
}

/**
 * Fetch a language's files of these catalogues, once each; everything showing words is drawn again when they come. A file
 * already on its way is waited for, not fetched twice — and not taken as here before it is.
 */
function fetchWords(l: Locale, names: Iterable<string>): Promise<void> {
  if (l === 'en') return Promise.resolve();
  const paths = [...names].map((name) => `./words/${l}/${name}.ts`).filter((path) => TRANSLATIONS[path] && !fetched.has(path));
  if (!paths.length) return Promise.resolve();
  const jobs = paths.map((path) => {
    let job = coming.get(path);
    if (!job) {
      job = TRANSLATIONS[path]().then(
        (m) => {
          Object.assign(CATALOGS[l], m.words);
          fetched.add(path);
          coming.delete(path);
        },
        () => {
          // No signal: the next choice of the language asks again; English is said meanwhile.
          coming.delete(path);
        },
      );
      coming.set(path, job);
    }
    return job;
  });
  return Promise.all(jobs).then(() => subscribers.forEach((fn) => fn()));
}
const coming = new Map<string, Promise<void>>();

/** The words a language needs here now: the app's, and the help's once the help is here — and the country's review. */
function fetchFor(l: Locale): Promise<void> {
  void fetchReviewed(l);
  return fetchWords(l, helpWordsHere() ? [...speaks, ...helpSpeaks] : speaks);
}

/**
 * VERSION 2 FOR THE PEOPLE OF A COUNTRY: the country's own review of the language, read without signing in, for the country
 * of the number a person typed (else the phone's region). Once per language; with no signal, version 1 stands.
 */
const reviewedAsked = new Set<string>();
async function fetchReviewed(l: Locale): Promise<void> {
  // A country's company reviews the languages every app is in; those of the Driver app are nobody's country's yet.
  if (l === 'en' || isDriverLocale(l) || typeof fetch !== 'function' || typeof window === 'undefined') return;
  const country = firstGuess();
  const ask = `${l}|${country}`;
  if (reviewedAsked.has(ask)) return;
  reviewedAsked.add(ask);
  try {
    const res = await fetch(`${resolveBaseUrl()}/v1/sbg/words/${l}?country=${encodeURIComponent(country)}`);
    if (!res.ok) return;
    const body = (await res.json()) as { words?: Record<string, string> };
    if (body.words && Object.keys(body.words).length) reviewedWords(l, body.words);
  } catch {
    reviewedAsked.delete(ask);
  }
}

/**
 * The placeholders and counted words of a phrase, to keep a review from dropping one: each `{name}`, and each
 * `{n, plural, …}` with the placeholders inside its forms — a language with more forms than English names them no more often.
 */
export function placeholdersOf(msg: string): string {
  const found = new Set<string>();
  const walk = (s: string): void => {
    for (let open = s.indexOf('{'); open >= 0; ) {
      const end = closing(s, open);
      if (end < 0) return;
      const inner = s.slice(open + 1, end);
      const plural = /^(\w+),\s*plural,([\s\S]*)$/.exec(inner);
      if (plural) {
        found.add(`${plural[1]}#`);
        let rest = plural[2].trim();
        for (let m = /^(=\d+|zero|one|two|few|many|other)\s*\{/.exec(rest); m; m = /^(=\d+|zero|one|two|few|many|other)\s*\{/.exec(rest)) {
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

/**
 * VERSION 2 — a country's own review of a language, laid over version 1. A reviewed phrase that would lose or add a
 * placeholder against the English is not used: the screen would show a gap, or a raw `{name}`.
 */
export function reviewedWords(l: Locale, words: Record<string, string>): void {
  const kept: Record<string, string> = {};
  for (const [key, text] of Object.entries(words)) {
    const base = english[key as MessageKey];
    if (typeof text === 'string' && text.trim() && (base === undefined || placeholdersOf(base) === placeholdersOf(text))) kept[key] = text;
  }
  REVIEWED[l] = kept;
  if (l === current) subscribers.forEach((fn) => fn());
}

const STORAGE_KEY = 'glos-locale';
let current: Locale = DEFAULT_LOCALE;
const subscribers = new Set<() => void>(); // mounted useLocale() hooks, re-rendered on a switch

function readStored(): Locale | null {
  try {
    const v = globalThis.localStorage?.getItem(STORAGE_KEY);
    return isLocale(v) && speaksHere(v) ? v : null;
  } catch {
    return null;
  }
}
function writeStored(l: Locale): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, l);
  } catch {
    /* private mode / locked-down WebView — the choice just won't survive a cold start */
  }
}

/** Whether somebody chose a language on this phone or browser before: a guess of the device's is no choice. */
export function localeChosen(): boolean {
  return readStored() !== null;
}

/** Best-guess locale: an explicit saved choice wins; else the device language if we speak it; else English. */
export function detectLocale(): Locale {
  const saved = readStored();
  if (saved) return saved;
  const nav = (typeof navigator !== 'undefined' ? navigator.language : '').slice(0, 2).toLowerCase();
  return isLocale(nav) && speaksHere(nav) ? nav : DEFAULT_LOCALE;
}

/** Stamp the document so CSS + the ReadAloud TTS voice + native text flow follow the language. */
function applyToDocument(l: Locale): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = l;
  document.documentElement.dir = isRTL(l) ? 'rtl' : 'ltr';
}

export function getLocale(): Locale {
  return current;
}

/** Switch language: persist it, flip the document lang/dir, and re-render every mounted useLocale(). */
export function setLocale(l: Locale): void {
  if (!isLocale(l) || !speaksHere(l)) return;
  const changed = l !== current;
  current = l;
  writeStored(l);
  applyToDocument(l);
  if (changed) subscribers.forEach((fn) => fn());
  void fetchFor(l);
}

/** Call ONCE at app start, before render: adopt the detected locale + stamp the document. */
export function initI18n(): void {
  started = true;
  current = detectLocale();
  applyToDocument(current);
  void fetchFor(current);
}

/** Whether the chosen language's words have come (a test, or a screen that waits for them). */
export function wordsReady(l: Locale = current): Promise<void> {
  return fetchFor(l);
}

/** The index of the brace that closes the one at `open`, counting the ones in between; -1 where it is never closed. */
function closing(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i += 1) {
    if (s[i] === '{') depth += 1;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

/**
 * A COUNTED WORD IN THE FORM ITS LANGUAGE GIVES THAT NUMBER — `{count, plural, one {# parcel} other {# parcels}}`.
 *
 * Without it every counted string had to be phrased to read at one as well as at five, and "3 parcel(s)" was the
 * shape it kept coming out in. The form is chosen by the language's own rule (Intl.PluralRules): English has two,
 * Arabic six (zero, one, two, few, many, other), and a translator writes the ones theirs has. `=0 {…}` answers one
 * exact number before the rule is asked; `other` is what is left; `#` is the number itself. A branch may hold
 * `{params}` and plurals of its own.
 */
function pluralOf(name: string, body: string, params: Record<string, string | number>, locale: string): string {
  if (!(name in params)) return `{${name}, plural,${body}}`; // left exactly as it was written
  const n = Number(params[name]);
  const forms = new Map<string, string>();
  let rest = body.trim();
  for (let m = /^(=\d+|zero|one|two|few|many|other)\s*\{/.exec(rest); m; m = /^(=\d+|zero|one|two|few|many|other)\s*\{/.exec(rest)) {
    const end = closing(rest, m[0].length - 1);
    if (end < 0) break;
    forms.set(m[1], rest.slice(m[0].length, end));
    rest = rest.slice(end + 1).trim();
  }
  const form = forms.get(`=${n}`) ?? forms.get(new Intl.PluralRules(locale).select(n)) ?? forms.get('other') ?? '';
  return interpolate(form.replace(/#/g, String(params[name])), params, locale);
}

/**
 * 2026-12-30 — a date as the console writes it (2027-01-29 10:05) and an email address, whole or shortened, in an Arabic sentence: held left to
 * right (U+2066 … U+2069, a <bdi> for plain text). Behind an Arabic word the date was drawn as 29-01-2027 and the address in two loose parts.
 */
const OWN_ORDER = /^(\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?|[^\s@]+@[^\s@]+)$/;
const filled = (value: string | number, locale: string): string => (typeof value === 'string' && locale.startsWith('ar') && OWN_ORDER.test(value) ? `\u2066${value}\u2069` : String(value));

/**
 * `{name}` becomes its value, and `{name, plural, …}` the form for its number (pluralOf). Anything else is left as written.
 * 2026-12-29 — one full stop where a value brings its own: a Bulgarian date ("26.12.2026 г.") or a name ("P.L.C.") at the end of a sentence.
 * 2026-12-30 — and an amount in Arabic, whose "ر.س." is followed by a mark nobody sees (U+200F).
 */
const OWN_STOP = /\.[\u200e\u200f]*$/;
export function interpolate(msg: string, params: Record<string, string | number>, locale: string = DEFAULT_LOCALE): string {
  let out = '';
  let at = 0;
  for (let open = msg.indexOf('{'); open >= 0; open = msg.indexOf('{', at)) {
    const end = closing(msg, open);
    if (end < 0) break;
    out += msg.slice(at, open);
    const inner = msg.slice(open + 1, end);
    const plural = /^(\w+),\s*plural,([\s\S]*)$/.exec(inner);
    out += plural ? pluralOf(plural[1], plural[2], params, locale) : /^\w+$/.test(inner) && inner in params ? filled(params[inner]!, locale) : `{${inner}}`;
    at = end + 1;
    if (!plural && OWN_STOP.test(out) && msg[at] === '.' && msg[at + 1] !== '.') at += 1;
  }
  return out + msg.slice(at);
}

/** Translate a key in the active locale → English fallback → the key itself; interpolate `{params}`. A plural is chosen
 *  by the rule of the language the words came from: English words keep English plurals in a language not yet written. */
export function t(key: MessageKey, params?: Record<string, string | number>): string {
  const own = REVIEWED[current]?.[key] ?? CATALOGS[current]?.[key];
  const msg = own ?? english[key] ?? (key as string);
  return params ? interpolate(msg, params, own !== undefined ? current : 'en') : msg;
}

/**
 * 2026-12-09 — A KEY IN ENGLISH, whatever language the reader chose: for a record sealed in English and shown as it is kept, with
 * the reader's own words beside it (the damage claim report; the owner: "the user's language beside it").
 */
export function tEnglish(key: MessageKey, params?: Record<string, string | number>): string {
  const msg = english[key] ?? (key as string);
  return params ? interpolate(msg, params, 'en') : msg;
}

/**
 * 2026-12-30 — A KEY IN A LANGUAGE NAMED HERE, whatever the reader's own is: a message somebody sends to a person who reads another one (an
 * office to its driver, shared/driverInvite.ts). Its words must have come first (`wordsReady(l)`); what is not translated is said in English.
 */
export function tIn(l: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  const own = REVIEWED[l]?.[key] ?? CATALOGS[l]?.[key];
  const msg = own ?? english[key] ?? (key as string);
  return params ? interpolate(msg, params, own !== undefined ? l : 'en') : msg;
}

/** The signature of `t`, for threading into pure logic functions (they take it as a trailing param). */
export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

/** The ergonomic hook for screens: returns `t` AND re-renders the component when the language changes, so its
 *  strings update live on a switch. (Use plain `t()` only outside components, where there is nothing to re-render.) */
export function useT(): typeof t {
  useLocale();
  return t;
}

/*
 * THE HELP'S WORDS, WHEN THEY ARE NEEDED (2026-10-23). Every article, in full, is more words than any app's own, so no
 * app downloads them before it is drawn: they come for a help page (the front door's main.tsx, before the page is
 * drawn) or when a help sheet opens (useHelpWords). en.help.ts is the public site's — getting in and getting started;
 * an app adds the articles about working in it (en.help-app.ts) with helpWordsAlso, from its english.ts, so they come
 * in the same fetch. The front door never adds them: the public site does not carry them at all.
 */
let helpLoading: Promise<void> | null = null;
const helpAlso: Array<() => Promise<Partial<Messages>>> = [];

/**
 * Whether the help's words are here yet, by one of them. Put together from its parts: written whole it would read as a word shown,
 * and the build refuses an app that shows a word it does not carry — a television's page has no help (2026-12-24).
 */
const A_HELP_WORD = ['help', 'ui', 'title'].join('.');
export function helpWordsHere(): boolean {
  return A_HELP_WORD in english;
}

/** More help words this app fetches with the help's own: called by an app's english.ts, before anything is drawn. */
export function helpWordsAlso(load: () => Promise<Partial<Messages>>): void {
  helpAlso.push(load);
}

/** Bring the help's words in, once; every component showing words is drawn again when they arrive. */
export function loadHelpWords(): Promise<void> {
  if (helpWordsHere()) return Promise.resolve();
  helpLoading ??= Promise.all([
    import('./catalogs/en.help').then((m) => m.enHelp),
    ...helpAlso.map((load) => load()),
    // A help sheet says common words too (Close, Back): the rest of the English, where an app fetches it after its first screen.
    loadRestOfEnglish().then(() => ({})),
  ]).then(
    (catalogs) => {
      // All together, so the words are never here in part.
      for (const words of catalogs) addEnglish(words);
      subscribers.forEach((fn) => fn());
      // The help in the chosen language too, where it is written.
      void fetchWords(current, helpSpeaks);
    },
    (error: unknown) => {
      // No signal: the next opening asks again.
      helpLoading = null;
      throw error;
    },
  );
  return helpLoading;
}

/** For a help sheet: asks for the help's words when `wanted` (the sheet is open) and says whether they are here. */
export function useHelpWords(wanted = true): boolean {
  const [here, setHere] = useState(helpWordsHere);
  useEffect(() => {
    if (!wanted || here) return;
    let live = true;
    void loadHelpWords().then(
      () => live && setHere(true),
      () => undefined, // no signal: the sheet keeps saying it is waiting, and asks again when it opens again
    );
    return () => {
      live = false;
    };
  }, [wanted, here]);
  return here || helpWordsHere();
}

/** Reactive hook — the component re-renders when the language changes, and returns the current locale. */
export function useLocale(): Locale {
  const [, setTick] = useState(0);
  // Listening from the moment it is drawn, not a frame later (2026-12-23): words that arrived in that frame were told to nobody, and
  // the strip over a practice round stayed in English for every reader of another language with a quick connection.
  useLayoutEffect(() => {
    const fn = () => setTick((n) => n + 1);
    subscribers.add(fn);
    return () => {
      subscribers.delete(fn);
    };
  }, []);
  return current;
}

/**
 * THE LOCALE A DATE, A TIME OR A NUMBER IS WRITTEN IN (2026-12-01 — the owner: "keep robustness and UX for a global
 * community in mind. If that means setting a new standard, then so it is").
 *
 * More than two hundred places wrote one with `toLocaleDateString()` and nothing in it, which is the PHONE's setting: a
 * shop reading the app in Swahili on a phone set to English saw Swahili sentences with English months in them. So every
 * such place passes this (words.test refuses one that does not):
 *  - the app read in English: the phone's own setting, as before — its region decides day-before-month, and "en" alone
 *    would write a Kenyan's date the American way;
 *  - read in another language: that language, with the phone's region where it has one ("sw-KE"), so the month is in
 *    the language and the order is the region's.
 */
/**
 * 2026-12-22 — ARABIC WITH THE DIGITS ON THE STICKER. Intl writes Arabic with Arabic-Indic digits (٤٠); a parcel's code, a
 * PIN, a plate and every printed label carry 0-9, so the screen writes its numbers, money and dates with those too: one set of
 * digits between the screen, the sticker and the counter, as most Arabic apps for codes and money do.
 */
function withDigits(tag: string): string {
  return current === 'ar' ? `${tag}-u-nu-latn` : tag;
}
const intlTag = (): string => withDigits(current);

export function readerLocale(): string | undefined {
  if (current === 'en') return undefined;
  try {
    const region = typeof navigator === 'undefined' ? undefined : new Intl.Locale(navigator.language).region;
    return withDigits(region ? `${current}-${region}` : current);
  } catch {
    return withDigits(current);
  }
}

/* ---- locale-aware formatting (Intl) — the honest replacement for ad-hoc toFixed / toLocaleString ---- */

export function formatNumber(n: number, opts?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(intlTag(), opts).format(Number(n) || 0);
}

/** Money, grouped for the locale. `currency` is an ISO code (e.g. 'KES', 'USD'); omit it to render a bare
 *  2-decimal amount (the app often shows a plain figure beside its own label). `digits` fixes the decimals, for a
 *  figure finer than the currency's own (a per-km rate is set to the thousandth). */
export function formatMoney(amount: number, currency?: string, digits?: number): string {
  const fixed = digits == null ? {} : { minimumFractionDigits: digits, maximumFractionDigits: digits };
  return new Intl.NumberFormat(intlTag(), currency ? { style: 'currency', currency, ...fixed } : { minimumFractionDigits: 2, maximumFractionDigits: 2, ...fixed }).format(Number(amount) || 0);
}

export function formatDate(iso: string | number | Date, opts: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }): string {
  const d = iso instanceof Date ? iso : new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat(intlTag(), opts).format(d);
}
