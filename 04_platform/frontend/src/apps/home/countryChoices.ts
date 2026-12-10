import { dialCountries } from '../../shared/phone/dial';
import type { ChoiceOption } from '../../shared/ui/Choice';

/** A country's name in the reader's language, English where the browser has none for it, the code where neither. */
export function countryNamer(locale: string | undefined): (code: string) => string {
  let names: Intl.DisplayNames | null = null;
  try {
    // readerLocale() is undefined in English: a list of [undefined, 'en'] is refused, and every country would read as its code.
    names = new Intl.DisplayNames(locale ? [locale, 'en'] : ['en'], { type: 'region' });
  } catch {
    names = null;
  }
  return (code) => {
    try {
      return names?.of(code) ?? code;
    } catch {
      return code;
    }
  };
}

/**
 * 2026-12-09 — A COUNTRY IS CHOSEN, NEVER TYPED (the owner: "the Country should open a selector and not depend on writing").
 * The finder asked for "two letters": a reader had to know Kenya is KE and Ethiopia ET, and a typo searched a country
 * that does not exist. Now it is a list in the reader's own language, in this order:
 *  1. "Any country" — the default, so nobody is narrowed before they asked to be;
 *  2. the countries where agents are registered, each saying so in words (never a flag, never a colour alone);
 *  3. every other country, so somebody looking where nobody has joined yet is told so by the answer, not by a missing row.
 * Each row carries its two-letter code too, so a reader who does know it can search by it.
 */
export function countryChoices(locale: string | undefined, registered: readonly string[], words: { any: string; registered: string }): ChoiceOption[] {
  const name = countryNamer(locale);
  const byName = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, locale);
  const here = new Set(registered.map((c) => c.toUpperCase()).filter((c) => /^[A-Z]{2}$/.test(c)));
  const first = [...here].map((code) => ({ value: code, label: name(code), detail: `${code} · ${words.registered}` })).sort(byName);
  const rest = dialCountries()
    .filter((code) => !here.has(code))
    .map((code) => ({ value: code, label: name(code), detail: code }))
    .sort(byName);
  return [{ value: '', label: words.any }, ...first, ...rest];
}
