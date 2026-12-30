import { NOTICE_EN, NOTICE_TRANSLATIONS, type NoticeKey } from './catalog';

/*
 * 2026-11-26 — A NOTICE IN THE READER'S LANGUAGE (the owner: "go ahead and translate the notices as well").
 *
 * Until this, every notice was written in English on the server and the apps showed it as it came, so a reader who chose
 * Bulgarian or Kiswahili read their screens in their language and their notices in English — on the bell and on the lock
 * screen alike. Now a notice is kept as PHRASES: a key of the notice catalogue (notice-words/en/*.ts) and the figures it says.
 * Its English is still worked out when it is sent and kept with it — what a reader in a language with no words for it reads,
 * what a test reads, and what an email beside it says — and every reader is told it in their own language when they read it:
 * the bell asks with the app's language (the x-sbg-lang header), and a phone is pushed in the language its app had when it
 * turned notifications on. A shared inbox (a business's, a partner's) is said to each of its people in their own.
 *
 * A notice is said in a language only when every phrase in it is written in that language; otherwise all of it in English,
 * never half and half. A figure that reads differently by language — a sum of money, a day, a time — carries its English as
 * the sender wrote it and its value, so English stays word for word what it was and every other language writes it its way.
 */

/** The languages a notice can be said in: English, and every language its phrases are written in. */
export const NOTICE_LANGS = ['en', 'sw', 'nl', 'am', 'bg', 'fr', 'ar'] as const;
/** A language every phrase is written in: what a paper, an email to a receiver and a page of ours can be in. */
export type WholeLang = (typeof NOTICE_LANGS)[number];
/**
 * 2026-12-30 — AND TWO WRITTEN FOR WHOEVER DRIVES: only what a driver reads is written in them (driver-phrases.ts), as the Driver app alone
 * is (frontend shared/i18n/locales.ts, DRIVER_LOCALES). A notice made of anything else is said in English, whole, as it always was where
 * a phrase is not written.
 */
export const DRIVER_LANGS = ['pl', 'ru'] as const;
/** Every language somebody can read their app in. */
export const READER_LANGS = [...NOTICE_LANGS, ...DRIVER_LANGS] as const;
export type NoticeLang = (typeof READER_LANGS)[number];

/** A phrase of the catalogue, and what goes into its places. */
export interface Said {
  key: NoticeKey;
  vars?: Record<string, SayValue>;
}

/**
 * A figure that is written differently by language: its English, exactly as the sender wrote it, and its value. `money` in
 * major units (12.5 is twelve and a half euros); `day` a calendar day (YYYY-MM-DD); `at` a moment with its date and time and
 * `clock` the time of day alone (ISO), in `zone` (an IANA time zone) — else said in UTC, and named so.
 */
export interface Shown {
  en: string;
  money?: { amount: number; currency: string };
  day?: string;
  /** A day said with its weekday and month in words ("Saturday 28 November"), where the weekday is the point. */
  weekday?: true;
  /** A month of a year (YYYY-MM), said with its name ("November 2026"). */
  month?: string;
  at?: string;
  clock?: string;
  zone?: string;
  /** 2026-11-27 — a plain number, grouped the language's way ("135,000" / "135.000"); `decimals` fixed where the English fixes them. */
  number?: number;
  decimals?: number;
  /** 2026-11-27 — a country, by its two letters: said by its name in the language. */
  country?: string;
}

/**
 * What fills a phrase's place: words said as they are (a name, a code, what somebody wrote), a number, a phrase, a figure.
 * A value that may be missing is written as the English text before it wrote it ("undefined"), so nothing a test or a reader
 * saw changes; it is never translated.
 */
export type SayValue = string | number | Said | Shown | SaidList | undefined;

/**
 * 2026-11-29 — A LIST SAID AS ONE (the owner: "fix the remaining weaknesses"): the kinds of goods a refusal names, the items of a
 * check, what is missing. Its English is the items joined exactly as the sender joined them; another language says each item in
 * it and joins them the same way — or, where the English chose "or", with that language's own word for it. All or nothing: one
 * item not written in the language and the list is not either.
 */
export interface SaidList {
  list: readonly SayValue[];
  sep: string;
  or?: true;
  and?: true;
}

/** Items that are all meant: the English joined by its own " and "; another language by its word for "and". */
export function andList(items: readonly SayValue[], sep = ' and '): SaidList {
  return { list: [...items], sep, and: true };
}

/** Items joined as the English joins them (", " unless said otherwise). */
export function listOf(items: readonly SayValue[], sep = ', '): SaidList {
  return { list: [...items], sep };
}

/** Items of which one is meant: the English joined by its own " or "; another language by its word for "or". */
export function orList(items: readonly SayValue[], sep = ' or '): SaidList {
  return { list: [...items], sep, or: true };
}

/**
 * 2026-11-27 — A COUNTRY'S OWN WORDS FOR THE PHRASES (the owner: "fix as recommended": the country review of version 2 covers
 * the notices too). Version 1 is what is written here (notice-words/<lang>/*.ts); a country's SeeBuyGet company may say a
 * phrase in its own words on the console's Languages screen, and its readers are told the notice in those. Keyed by the
 * phrase's key; only phrases whose places are the English's are ever in it (word-review.service.ts).
 */
export type NoticeWords = Readonly<Partial<Record<NoticeKey, string>>>;

/** A notice's title and body, as phrases — and the buttons a phone shows on it, where it has any. */
export interface SaidNotice {
  title: Said;
  body: Said;
  actions?: SaidButton[];
}

/** A button on a pushed notice: what the service worker does on it, and its label as a phrase. */
export interface SaidButton {
  action: string;
  title: Said;
}

export function said(key: NoticeKey, vars?: Record<string, SayValue>): Said {
  return vars ? { key, vars } : { key };
}

/** A sum of money: its English as the sender writes it, and the amount in major units. */
export function money(en: string, amount: number, currency: string): Shown {
  return { en, money: { amount, currency } };
}

/** 2026-12-26 — a sum in its own money, its English written here: "UGX 3,400", "EUR 12.50" — no cents where there are none. */
export function sumOfMoney(amount: number, currency: string): Shown {
  return money(`${currency} ${amount.toLocaleString('en-GB', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })}`, amount, currency);
}

/** A calendar day (YYYY-MM-DD): its English as the sender writes it. */
export function day(en: string, ymd: string, opts?: { weekday: true }): Shown {
  return opts?.weekday ? { en, day: ymd, weekday: true } : { en, day: ymd };
}

/** 2026-12-27 — the calendar day a moment falls on, on the clock every record is kept in (UTC): "3 January 2027". */
export function dayOfMoment(iso: string): Shown {
  return day(new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }), iso.slice(0, 10));
}

/** A month of a year (YYYY-MM): its English as the sender writes it. */
export function month(en: string, ym: string): Shown {
  return { en, month: ym };
}

/** A moment, by its date and time. */
export function at(en: string, iso: string, zone?: string): Shown {
  return zone ? { en, at: iso, zone } : { en, at: iso };
}

/** A time of day. */
/** 2026-11-27 — a number as the sender wrote it in English, grouped each language's way elsewhere. */
export function number(en: string, n: number, decimals?: number): Shown {
  return decimals === undefined ? { en, number: n } : { en, number: n, decimals };
}

/** 2026-11-27 — a country as the sender named it in English, and by its two letters: each language says its own name for it. */
export function countryName(en: string, iso: string): Shown {
  return { en, country: iso };
}

export function clock(en: string, iso: string, zone?: string): Shown {
  return zone ? { en, clock: iso, zone } : { en, clock: iso };
}

/**
 * A notice's title and body as phrases, with their English worked out now: spread into a notice
 * (`notify(did, { kind, ...noticeOf(said(…), said(…)), link })`).
 */
export function noticeOf(title: Said, body: Said, buttons?: SaidButton[]): { title: string; body: string; say: SaidNotice; actions?: Array<{ action: string; title: string }> } {
  if (!buttons?.length) return { title: sayEnglish(title), body: sayEnglish(body), say: { title, body } };
  return {
    title: sayEnglish(title),
    body: sayEnglish(body),
    actions: buttons.map((b) => ({ action: b.action, title: sayEnglish(b.title) })),
    say: { title, body, actions: buttons },
  };
}

/** A phrase in English: always there, since every key is an English phrase. */
export function sayEnglish(s: Said): string {
  return sayIn('en', s) ?? s.key;
}

/**
 * A phrase in a language; undefined where it, or any phrase inside it, is not written in that language. `words`: the reader's
 * country's own words for phrases of that language, laid over version 1 (never over the English).
 */
export function sayIn(lang: NoticeLang, s: Said, words?: NoticeWords): string | undefined {
  const template = lang === 'en' ? NOTICE_EN[s.key] : (words?.[s.key] ?? NOTICE_TRANSLATIONS[lang]?.[s.key]);
  if (typeof template !== 'string') return undefined;
  const params: Record<string, string | number> = {};
  const vars = lang === 'en' && s.vars ? withTheInEnglish(template, s.vars) : s.vars;
  for (const [name, value] of Object.entries(vars ?? {})) {
    if (value === undefined) {
      params[name] = String(value);
      continue;
    }
    const v = valueIn(lang, value, words);
    if (v === undefined) return undefined;
    params[name] = v;
  }
  return interpolate(template, params, lang);
}

/**
 * A notice as this reader reads it: in their language where all of it is written there, else in the English it was sent in.
 * `say` is never handed on: a phone and a screen are given the words.
 */
export function noticeIn<T extends { title: string; body: string; say?: SaidNotice; actions?: Array<{ action: string; title: string }> }>(lang: NoticeLang | undefined, n: T, words?: NoticeWords): Omit<T, 'say'> {
  const { say, ...rest } = n;
  if (!say || !lang || lang === 'en') return rest;
  const title = sayIn(lang, say.title, words);
  const body = sayIn(lang, say.body, words);
  if (title === undefined || body === undefined) return rest;
  if (!say.actions?.length) return { ...rest, title, body };
  // Its buttons too — or the whole of it in English, buttons and all.
  const actions = say.actions.map((b) => ({ action: b.action, title: sayIn(lang, b.title, words) }));
  return actions.every((a) => a.title !== undefined) ? { ...rest, title, body, actions: actions as Array<{ action: string; title: string }> } : rest;
}

/** The language an app asks in (its x-sbg-lang header), where notices are written in it; anything else is English. */
export function noticeLangOf(asked: unknown): NoticeLang | undefined {
  const tag = (Array.isArray(asked) ? asked[0] : asked) as unknown;
  if (typeof tag !== 'string') return undefined;
  const lang = tag.trim().slice(0, 2).toLowerCase();
  return (READER_LANGS as readonly string[]).includes(lang) ? (lang as NoticeLang) : undefined;
}

/** The same, for a language an email to somebody with no account of ours is written in: one that is written whole. */
export function wholeLangOf(asked: unknown): WholeLang | undefined {
  const lang = noticeLangOf(asked);
  return lang && (NOTICE_LANGS as readonly string[]).includes(lang) ? (lang as WholeLang) : undefined;
}

/*
 * 2026-12-08 — "IN THE NETHERLANDS", NOT "IN NETHERLANDS". A country's English name as the sender wrote it ("Netherlands", the
 * catalogue's and Intl's) reads wrong inside a sentence for the countries whose name takes "the". In English only, a country
 * figure (countryName) of one of these, put in a phrase after a word ("in {country}", "from {from}", "{a} and {b}") — or a list
 * of them so put — is said with "the" before it. At the start of a phrase, or after a colon, it is said as written; a name that
 * starts with "the" already is left as it is. Other languages say each country by their own name for it (shownIn), untouched.
 */
const THE_COUNTRIES: ReadonlySet<string> = new Set(['NL', 'US', 'GB', 'AE', 'PH', 'BS', 'GM', 'KM', 'MV', 'MH', 'SB', 'SC', 'DO', 'CF', 'CD', 'CG', 'VA', 'KY', 'VG', 'VI', 'TC', 'FO', 'CK', 'FK']);

function takesThe(v: SayValue): boolean {
  if (!v || typeof v !== 'object' || isSaid(v)) return false;
  if (isList(v)) return v.list.some(takesThe);
  // A bare code ("in NL") is a code, not a name: it never takes "the".
  return Boolean(v.country && THE_COUNTRIES.has(v.country.toUpperCase()) && !/^the\s/i.test(v.en) && !/^[A-Z]{2,3}$/.test(v.en.trim()));
}

function withThe(v: SayValue): SayValue {
  if (!takesThe(v) || !v || typeof v !== 'object' || isSaid(v)) return v;
  if (isList(v)) return { ...v, list: v.list.map(withThe) };
  return { ...v, en: `the ${v.en}` };
}

/** The English figures of a phrase, with "the" before a country that takes it where its place follows a word. */
function withTheInEnglish(template: string, vars: Record<string, SayValue>): Record<string, SayValue> {
  let out: Record<string, SayValue> | undefined;
  for (const [name, v] of Object.entries(vars)) {
    if (!/^\w+$/.test(name) || !takesThe(v)) continue;
    const after = new RegExp(`\\b([A-Za-z]+) \\{${name}\\}`, 'g');
    let mid = false;
    for (let m = after.exec(template); m; m = after.exec(template)) {
      if (m[1].toLowerCase() !== 'the' && m[1] === m[1].toLowerCase()) mid = true;
    }
    if (!mid) continue;
    out = out ?? { ...vars };
    out[name] = withThe(v);
  }
  return out ?? vars;
}

function isSaid(v: NonNullable<SayValue>): v is Said {
  return typeof v === 'object' && v !== null && 'key' in v;
}

function isList(v: NonNullable<SayValue>): v is SaidList {
  return typeof v === 'object' && v !== null && 'list' in v;
}

function valueIn(lang: NoticeLang, v: NonNullable<SayValue>, words?: NoticeWords): string | number | undefined {
  if (typeof v === 'string' || typeof v === 'number') return v;
  if (isSaid(v)) return sayIn(lang, v, words);
  if (isList(v)) return listIn(lang, v, words);
  return lang === 'en' ? v.en : (shownIn(lang, v) ?? v.en);
}

/** A list in a language: every item said in it, joined as the English joins them or by the language's own "or". */
function listIn(lang: NoticeLang, v: SaidList, words?: NoticeWords): string | undefined {
  const parts: string[] = [];
  for (const item of v.list) {
    const one = item === undefined ? String(item) : valueIn(lang, item, words);
    if (one === undefined) return undefined;
    parts.push(String(one));
  }
  return joinIn(lang, v, parts);
}

/** Said items joined: as the English joins them, or by the language's own "or" / "and" where the English chose one. */
export function joinIn(lang: NoticeLang, v: Pick<SaidList, 'sep' | 'or' | 'and'>, parts: string[]): string {
  if (lang === 'en' || !(v.or || v.and) || parts.length < 2) return parts.join(v.sep);
  // Read off Intl by name: the apps' own build reads this file too, and its settings predate Intl.ListFormat.
  const ListFormat = (Intl as unknown as { ListFormat?: new (lang: string, o: { type: 'disjunction' | 'conjunction' }) => { format(items: string[]): string } }).ListFormat;
  if (!ListFormat) return parts.join(v.sep);
  try {
    return new ListFormat(lang, { type: v.or ? 'disjunction' : 'conjunction' }).format(parts);
  } catch {
    return parts.join(v.sep);
  }
}

/** 2026-11-27 — a figure alone, the way a language writes it (an email's date): the sender's English where it cannot be. */
export function showIn(lang: NoticeLang, v: Shown): string {
  return lang === 'en' ? v.en : (shownIn(lang, v) ?? v.en);
}

/** 2026-12-22 — Arabic writes its figures with 0-9, the digits on the sticker and in a code (the apps do the same: frontend shared/i18n). */
export const intlOf = (lang: NoticeLang): string => (lang === 'ar' ? 'ar-u-nu-latn' : lang);

/** A figure written the way a language writes it; the sender's English where its value cannot be written. */
function shownIn(lang: NoticeLang, v: Shown): string | undefined {
  const tag = intlOf(lang);
  try {
    if (v.money) return new Intl.NumberFormat(tag, { style: 'currency', currency: v.money.currency }).format(v.money.amount);
    if (v.number !== undefined) {
      const fixed = v.decimals !== undefined ? { minimumFractionDigits: v.decimals, maximumFractionDigits: v.decimals } : undefined;
      return Number.isFinite(v.number) ? new Intl.NumberFormat(tag, fixed).format(v.number) : undefined;
    }
    if (v.country) {
      const name = /^[A-Z]{2}$/.test(v.country) ? new Intl.DisplayNames([lang], { type: 'region' }).of(v.country) : undefined;
      return name && name !== v.country ? name : undefined;
    }
    if (v.month) {
      const m = /^(\d{4})-(\d{2})$/.exec(v.month);
      return m ? new Intl.DateTimeFormat(tag, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)) : undefined;
    }
    if (v.day) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v.day);
      const style: Intl.DateTimeFormatOptions = v.weekday ? { weekday: 'long', day: 'numeric', month: 'long' } : { dateStyle: 'medium' };
      return m ? new Intl.DateTimeFormat(tag, { ...style, timeZone: 'UTC' }).format(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : undefined;
    }
    const iso = v.at ?? v.clock;
    if (iso) {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return undefined;
      const style: Intl.DateTimeFormatOptions = v.at ? { dateStyle: 'medium', timeStyle: 'short' } : { timeStyle: 'short' };
      const text = new Intl.DateTimeFormat(tag, { ...style, timeZone: v.zone ?? 'UTC' }).format(d);
      return v.zone ? text : `${text} UTC`;
    }
  } catch {
    // A currency or a time zone this server's Intl does not know: the sender's English.
  }
  return undefined;
}

/* The same way of filling a phrase as the apps' (frontend/src/shared/i18n/index.ts): `{name}`, and `{n, plural, …}` chosen by
 * the language's own rule. */

/** The index of the brace that closes the one at `open`; -1 where it is never closed. */
function closing(s: string, open: number): number {
  let depth = 0;
  for (let i = open; i < s.length; i += 1) {
    if (s[i] === '{') depth += 1;
    else if (s[i] === '}' && --depth === 0) return i;
  }
  return -1;
}

function pluralOf(name: string, body: string, params: Record<string, string | number>, locale: string): string {
  if (!(name in params)) return `{${name}, plural,${body}}`;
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
 * `{name}` becomes its value, and `{name, plural, …}` the form for its number. Anything else is left as written.
 * 2026-12-30 — one full stop where a value brings its own, as the apps write it (shared/i18n): "P.L.C.", or an amount in Arabic, whose "ر.س."
 * is followed by a mark nobody sees (U+200F).
 */
const OWN_STOP = /\.[\u200e\u200f]*$/;
export function interpolate(msg: string, params: Record<string, string | number>, locale = 'en'): string {
  let out = '';
  let at = 0;
  for (let open = msg.indexOf('{'); open >= 0; open = msg.indexOf('{', at)) {
    const end = closing(msg, open);
    if (end < 0) break;
    out += msg.slice(at, open);
    const inner = msg.slice(open + 1, end);
    const plural = /^(\w+),\s*plural,([\s\S]*)$/.exec(inner);
    out += plural ? pluralOf(plural[1], plural[2], params, locale) : /^\w+$/.test(inner) && inner in params ? String(params[inner]) : `{${inner}}`;
    at = end + 1;
    if (!plural && OWN_STOP.test(out) && msg[at] === '.' && msg[at + 1] !== '.') at += 1;
  }
  return out + msg.slice(at);
}

/** Each `{name}` and each counted `{n, plural, …}` of a phrase, sorted: a translation must have the same as its English. */
export function placesOf(msg: string): string {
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
