// @vitest-environment happy-dom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { LOCALE_ENDONYMS, getLocale, localesWithWords, setLocale, wordsReady } from '../../shared/i18n';
import { tap } from '../../shared/taps';
import { LanguagePanel } from './screens/LanguagePanel';

/*
 * 2026-12-17 — THE CONSOLE'S LANGUAGE, TAPPED THROUGH (the owner: "an operations staff member can not change it's language
 * settings, can you put a language picker there as well?"). Settings carries it for a member of staff and for a company alike;
 * every language with words written in is offered, named in itself; one choice flips the console and is remembered.
 */
const host = document.createElement('div');
document.body.appendChild(host);
const settings = (file: string) => readFileSync(join(__dirname, 'screens', file), 'utf8');

afterEach(async () => {
  await act(() => render(null, host));
  setLocale('en');
  await wordsReady('en');
});

describe('the console’s language, in Settings', () => {
  it('is on the settings of a member of staff and of a company', () => {
    expect(settings('StaffSettings.tsx')).toContain('<LanguagePanel />');
    expect(settings('SettingsScreen.tsx')).toContain('<LanguagePanel />');
  });

  it('offers every language with words, each in itself, and one tap flips the console and is remembered', async () => {
    setLocale('en');
    await act(() => render(<LanguagePanel />, host));
    expect(host.querySelector('.cons__panelt')?.textContent).toBe('Language');
    await tap(host.querySelector('button.cselect__btn'));
    const rows = [...document.body.querySelectorAll('button.crow')].map((r) => r.querySelector('.crow__name')?.textContent);
    expect(rows).toEqual(localesWithWords().map((l) => LOCALE_ENDONYMS[l]));
    await tap([...document.body.querySelectorAll('button.crow')].find((r) => r.querySelector('.crow__name')?.textContent === LOCALE_ENDONYMS.nl));
    await act(() => wordsReady('nl'));
    expect(getLocale()).toBe('nl');
    expect(document.documentElement.lang).toBe('nl');
    expect(localStorage.getItem('glos-locale')).toBe('nl'); // remembered on this computer, as in the apps
    // The panel itself now reads in Dutch, and its picker says the language chosen.
    expect(host.querySelector('.cons__panelt')?.textContent).toBe('Taal');
    expect(host.querySelector('.cselect__val')?.textContent).toBe(LOCALE_ENDONYMS.nl);
  });
});
