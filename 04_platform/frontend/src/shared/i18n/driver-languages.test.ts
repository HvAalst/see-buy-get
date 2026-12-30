// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';

/*
 * 2026-12-30 — TWO LANGUAGES OF THE DRIVER APP ALONE (the owner: "I know many drivers from the east who speak russian as their second
 * language", "driver apps is what they will mostly use"). The apps share one choice of language on one address: a driver who chose Polish
 * and opens the Send app must not find it half in Polish, and must find Polish again when they come back.
 */
const KEY = 'glos-locale';

describe('Polish and Russian', () => {
  beforeEach(() => {
    vi.resetModules();
    localStorage.clear();
  });

  it('are not offered, and not spoken, by an app that does not say so — and the choice on the phone is left alone', async () => {
    const i18n = await import('./index');
    expect(i18n.localesWithWords()).not.toContain('pl');
    localStorage.setItem(KEY, 'pl');
    i18n.initI18n();
    expect(i18n.getLocale()).toBe('en');
    expect(i18n.localeChosen()).toBe(false);
    i18n.setLocale('ru');
    expect(i18n.getLocale()).toBe('en');
    expect(localStorage.getItem(KEY)).toBe('pl');
    // Only a check of every app's words goes by this list: the seven.
    expect(i18n.translatedLocales().sort()).toEqual(['am', 'ar', 'bg', 'fr', 'nl', 'sw']);
    expect(i18n.localesNear('NL')).toEqual(['en', 'nl']);
  });

  it('are the Driver app’s, which says so before anything is drawn', async () => {
    const i18n = await import('./index');
    await import('../../apps/driver/english');
    expect(i18n.localesWithWords()).toEqual(['en', 'sw', 'am', 'nl', 'bg', 'fr', 'ar', 'pl', 'ru']);
    expect(i18n.localesNear('NL')).toEqual(['en', 'nl', 'pl', 'ru']);
    expect(i18n.localesNear('KE')).toEqual(['en', 'sw']);
    localStorage.setItem(KEY, 'pl');
    i18n.initI18n();
    expect(i18n.getLocale()).toBe('pl');
    // Its first words are here before the rest comes.
    expect(i18n.t('common.next')).toBe('Dalej');
    await i18n.wordsReady('pl');
    expect(i18n.t('driver.home.goOffDuty' as never)).not.toBe('');
    i18n.setLocale('ru');
    await i18n.wordsReady('ru');
    expect(i18n.t('common.save')).toBe('Сохранить');
    expect(localStorage.getItem(KEY)).toBe('ru');
  });

  it('a phone in Ukrainian is not answered in Russian', async () => {
    const i18n = await import('./index');
    await import('../../apps/driver/english');
    const was = Object.getOwnPropertyDescriptor(navigator, 'language');
    Object.defineProperty(navigator, 'language', { value: 'uk-UA', configurable: true });
    expect(i18n.detectLocale()).toBe('en');
    Object.defineProperty(navigator, 'language', { value: 'ru-RU', configurable: true });
    expect(i18n.detectLocale()).toBe('ru');
    if (was) Object.defineProperty(navigator, 'language', was);
    else delete (navigator as { language?: string }).language;
  });

  it('a fleet’s office may invite a driver in them, in an app that is not in them', async () => {
    const i18n = await import('./index');
    await import('../../apps/fleet/english');
    expect(i18n.localesWithWords()).not.toContain('pl');
    expect(i18n.localesOfDrivers()).toEqual(['en', 'sw', 'am', 'nl', 'bg', 'fr', 'ar', 'pl', 'ru']);
    await i18n.wordsReady('pl');
    const said = i18n.tIn('pl', 'fleet.invite.message', { name: 'Jan', fleet: 'Kilima' });
    expect(said).toContain('Kilima');
    expect(said).not.toBe(i18n.tIn('en', 'fleet.invite.message', { name: 'Jan', fleet: 'Kilima' }));
  });
});
