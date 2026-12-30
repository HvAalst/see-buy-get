import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DRIVER_LOCALES, LOCALES, LOCALE_ENDONYMS, driverLocalesOf, localesOfCountry } from './locales';

/*
 * 2026-11-09 — A COMPANY'S LANGUAGE, WIRED IN (the owner: "when we draft a company; the language should be wired in"). The
 * server asks, before a company of ours switches its country on, whether the apps are written in that country's main
 * language — from its own list (backend/src/foundation/countries/app-languages.ts). That list must be the languages these
 * apps really carry words for: English, and every folder in words/. Read off disk, from the frontend folder the tests run in.
 */
describe('the languages the apps are written in', () => {
  it('are the server’s list: English and every words/ folder — so a draft company’s readiness tells the truth', () => {
    const server = readFileSync('../backend/src/foundation/countries/app-languages.ts', 'utf8');
    const listed = /APP_WORD_LANGUAGES = \[([^\]]+)\]/.exec(server)?.[1].match(/'([a-z]{2,3})'/g)?.map((s) => s.slice(1, -1)) ?? [];
    expect(listed.length).toBeGreaterThan(1); // read the real list
    const written = readdirSync('src/shared/i18n/words', { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    // 2026-12-30 — Polish and Russian are the Driver app's alone: a country that reads one of them does not have its apps in it yet.
    expect([...listed, ...DRIVER_LOCALES].sort()).toEqual(['en', ...written].sort());
    for (const l of DRIVER_LOCALES) expect(listed).not.toContain(l);
    // Each is a language the apps offer, named in itself.
    for (const l of listed) expect(LOCALES as readonly string[]).toContain(l);
  });

  it('offers Dutch in the Netherlands and Belgium, beside English — and not in Kenya (2026-11-09)', () => {
    expect(LOCALE_ENDONYMS.nl).toBe('Nederlands');
    expect(localesOfCountry('NL')).toEqual(['en', 'nl']);
    expect(localesOfCountry('BE')).toContain('nl');
    expect(localesOfCountry('BE')).toContain('fr');
    expect(localesOfCountry('KE')).not.toContain('nl');
  });

  it('offers Bulgarian in Bulgaria, beside English — and nowhere else (2026-11-22)', () => {
    expect(LOCALE_ENDONYMS.bg).toBe('Български');
    expect(localesOfCountry('BG')).toEqual(['en', 'bg']);
    expect(localesOfCountry('NL')).not.toContain('bg');
  });

  it('offers French and Arabic where they are spoken, beside English — and not in Kenya (2026-12-22)', () => {
    expect(LOCALE_ENDONYMS.fr).toBe('Français');
    expect(LOCALE_ENDONYMS.ar).toBe('العربية');
    expect(localesOfCountry('FR')).toEqual(['en', 'fr']);
    expect(localesOfCountry('EG')).toEqual(['en', 'ar']);
    expect(localesOfCountry('DJ').join(' ')).toBe('en fr ar');
    expect(localesOfCountry('KE')).not.toContain('fr');
    expect(localesOfCountry('KE')).not.toContain('ar');
  });

  it('are downloaded only by a phone that chooses them — named for their language, left out of every app’s offline copy (2026-11-09)', () => {
    const config = readFileSync('vite.config.ts', 'utf8');
    expect(config).toContain("'**/words-*.js'");
    expect(config).toContain('`assets/words-${m[1]}-${m[2]}-[hash].js`');
    expect(config).toMatch(/cacheName: 'sbg-words'/);
  });

  it('to whoever drives, Polish and Russian are offered at once in the countries of Europe’s road freight, and further on elsewhere', () => {
    expect(driverLocalesOf('NL')).toEqual(['en', 'nl', 'pl', 'ru']);
    expect(driverLocalesOf('bg')).toEqual(['en', 'bg', 'pl', 'ru']);
    expect(driverLocalesOf('PL')).toEqual(['en', 'pl', 'ru']);
    expect(driverLocalesOf('KE')).toEqual(['en', 'sw']);
    expect(driverLocalesOf(undefined)).toEqual(['en']);
    expect([LOCALE_ENDONYMS.pl, LOCALE_ENDONYMS.ru]).toEqual(['Polski', 'Русский']);
  });
});
