import { afterEach, describe, expect, it } from 'vitest';
import { formatDate, formatMoney, formatNumber, readerLocale, setLocale } from './index';

/*
 * 2026-12-22 — ARABIC WITH THE DIGITS ON THE STICKER. Intl writes Arabic with Arabic-Indic digits (٤٠); a parcel's code, a
 * PIN, a plate and every printed label carry 0-9, so an Arabic screen writes its numbers, money and dates with those too.
 */
const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/;

describe('Arabic is written with 0-9', () => {
  afterEach(() => setLocale('en'));

  it('numbers, money and dates on an Arabic screen carry 0-9, never Arabic-Indic digits', () => {
    setLocale('ar');
    expect(formatNumber(1234)).not.toMatch(ARABIC_INDIC);
    expect(formatNumber(1234)).toMatch(/1.?234/);
    expect(formatMoney(40, 'EUR')).not.toMatch(ARABIC_INDIC);
    expect(formatMoney(40, 'EUR')).toMatch(/40/);
    const day = formatDate('2026-12-22T10:00:00Z');
    expect(day).not.toMatch(ARABIC_INDIC);
    expect(day).toMatch(/2026/);
  });

  it('a date written through readerLocale() carries them too', () => {
    setLocale('ar');
    const tag = readerLocale();
    expect(tag).toMatch(/^ar(-[A-Z]{2})?-u-nu-latn$/);
    expect(new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 22))).not.toMatch(ARABIC_INDIC);
  });

  it('on a phone set to Egypt, whose region writes Arabic-Indic digits by default, still 0-9', () => {
    const was = Object.getOwnPropertyDescriptor(navigator, 'language');
    Object.defineProperty(navigator, 'language', { value: 'ar-EG', configurable: true });
    try {
      setLocale('ar');
      const tag = readerLocale();
      expect(tag).toBe('ar-EG-u-nu-latn');
      expect(new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 22))).toMatch(ARABIC_INDIC);
      expect(new Intl.DateTimeFormat(tag, { dateStyle: 'medium', timeZone: 'UTC' }).format(Date.UTC(2026, 11, 22))).not.toMatch(ARABIC_INDIC);
    } finally {
      if (was) Object.defineProperty(navigator, 'language', was);
      else delete (navigator as unknown as Record<string, unknown>).language;
    }
  });

  it('every other language keeps its own way', () => {
    setLocale('fr');
    expect(readerLocale()).not.toContain('-u-nu-');
    expect(formatNumber(1234)).toBe(new Intl.NumberFormat('fr').format(1234));
  });
});
