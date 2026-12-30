/**
 * i18n — the languages the network speaks. English is the base (every key is defined there and is the
 * fallback); the rest translate incrementally, so a missing key never breaks a screen — it just shows English.
 * Arabic is right-to-left, which flips the document `dir` (per-component CSS logical-property polish follows).
 */
export const LOCALES = ['en', 'sw', 'am', 'nl', 'bg', 'fr', 'ar'] as const;

/**
 * 2026-12-30 — WRITTEN FOR WHOEVER DRIVES, AND ONLY FOR THEM (the owner: "driver apps is what they will mostly use, those assigning the
 * drivers will in many instances also speak english"). Many drivers in Europe read Polish or Russian and none of the languages above. The
 * Driver app, its help, its notices and the message that invites a driver are written in these two; no other app offers them, and one
 * that finds such a choice on a phone (the apps share it, on one address) says its own language instead and leaves the choice alone.
 * scripts/check-words-source.mjs holds them to every word the Driver app can show.
 */
export const DRIVER_LOCALES = ['pl', 'ru'] as const;
export type DriverLocale = (typeof DRIVER_LOCALES)[number];
export type Locale = (typeof LOCALES)[number] | DriverLocale;

export const DEFAULT_LOCALE: Locale = 'en';

/** Right-to-left scripts — set `dir="rtl"` on the document when active. */
export const RTL_LOCALES: readonly Locale[] = ['ar'];
export const isRTL = (locale: Locale): boolean => RTL_LOCALES.includes(locale);

/** Each language named IN ITSELF (an endonym) — what a speaker recognises in a language picker. */
export const LOCALE_ENDONYMS: Record<Locale, string> = {
  en: 'English',
  sw: 'Kiswahili',
  am: 'አማርኛ',
  nl: 'Nederlands',
  bg: 'Български',
  fr: 'Français',
  ar: 'العربية',
  pl: 'Polski',
  ru: 'Русский',
};

export const isLocale = (v: string | null | undefined): v is Locale => !!v && ((LOCALES as readonly string[]).includes(v) || isDriverLocale(v));
/** A language only the Driver app speaks. */
export const isDriverLocale = (v: string): v is DriverLocale => (DRIVER_LOCALES as readonly string[]).includes(v);

/**
 * 2026-11-03 — WHERE EACH LANGUAGE COUNTS (the owner: "the language would require a little digging for the nations where it
 * is actually not applicable. In The Netherlands swahili wouldn't make much sense since it is not a language that has legal
 * importance"). The countries where a language we write in is a national or official one: offered there at once; anywhere
 * else it is a step further, under "Other languages". English is offered everywhere.
 */
const SPOKEN_IN: Record<Exclude<Locale, 'en' | DriverLocale>, readonly string[]> = {
  sw: ['KE', 'TZ', 'UG', 'RW', 'BI', 'CD'],
  am: ['ET'],
  // 2026-11-09 — Dutch: the Netherlands, Belgium (Flanders), Suriname, Aruba, Curaçao and Sint Maarten.
  nl: ['NL', 'BE', 'SR', 'AW', 'CW', 'SX'],
  // 2026-11-22 — Bulgarian: Bulgaria (the owner: "start the translation … for bulgaria").
  bg: ['BG'],
  fr: ['FR', 'BE', 'CH', 'LU', 'MC', 'CA', 'CD', 'CG', 'CM', 'CI', 'SN', 'ML', 'BF', 'NE', 'TD', 'GN', 'BJ', 'TG', 'GA', 'MG', 'RW', 'BI', 'DJ', 'KM', 'CF', 'SC', 'HT'],
  ar: ['EG', 'SA', 'AE', 'QA', 'KW', 'BH', 'OM', 'JO', 'LB', 'SY', 'IQ', 'YE', 'SD', 'LY', 'TN', 'DZ', 'MA', 'MR', 'SO', 'DJ', 'KM', 'PS', 'TD'],
};

/** The languages that count in a country: English, and those it speaks nationally or officially. */
export function localesOfCountry(country: string | undefined): Locale[] {
  const cc = (country ?? '').toUpperCase();
  return ['en', ...(Object.keys(SPOKEN_IN) as Array<keyof typeof SPOKEN_IN>).filter((l) => SPOKEN_IN[l].includes(cc))];
}

/**
 * Where a driver is offered Polish and Russian at once, beside the country's own: the countries of Europe's road freight, whose lorries
 * are driven by people from everywhere in it. Anywhere else they are a step further, under "Other languages".
 */
const ROAD_FREIGHT_EUROPE = 'AT BE BG CH CZ DE DK EE ES FI FR GB GR HR HU IE IT LT LU LV NL NO PL PT RO SE SI SK'.split(' ');

/** The languages offered at once to whoever drives in a country. */
export function driverLocalesOf(country: string | undefined): Locale[] {
  return [...localesOfCountry(country), ...(ROAD_FREIGHT_EUROPE.includes((country ?? '').toUpperCase()) ? DRIVER_LOCALES : [])];
}
