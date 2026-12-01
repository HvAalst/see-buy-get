import { afterEach, describe, expect, it, vi } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { readerLocale, setLocale } from './index';

/*
 * 2026-12-01 — A DATE, A TIME AND A NUMBER ARE WRITTEN IN THE LANGUAGE THE APP IS READ IN (the owner: "keep robustness
 * and UX for a global community in mind. If that means setting a new standard, then so it is"). They were written in the
 * phone's own setting: Swahili sentences with English months in them.
 */
describe('the locale a date is written in', () => {
  afterEach(() => {
    setLocale('en');
    vi.unstubAllGlobals();
  });

  it('read in English: the phone’s own setting, whose region decides the order of day and month', () => {
    setLocale('en');
    expect(readerLocale()).toBeUndefined();
  });

  it('read in another language: that language, with the phone’s region where it has one', () => {
    vi.stubGlobal('navigator', { language: 'en-KE' });
    setLocale('sw');
    expect(readerLocale()).toBe('sw-KE');
    setLocale('am');
    expect(readerLocale()).toBe('am-KE');
    vi.stubGlobal('navigator', { language: 'nl' });
    setLocale('nl');
    expect(readerLocale()).toBe('nl');
  });

  it('a phone that says nothing usable of itself still gets the language', () => {
    vi.stubGlobal('navigator', { language: '' });
    setLocale('bg');
    expect(readerLocale()).toBe('bg');
  });

  it('the month is then in the language', () => {
    vi.stubGlobal('navigator', { language: 'en-KE' });
    setLocale('nl');
    expect(new Date('2026-12-01T12:00:00Z').toLocaleDateString(readerLocale(), { month: 'long', timeZone: 'UTC' })).toBe('december');
    setLocale('sw');
    expect(new Date('2026-12-01T12:00:00Z').toLocaleDateString(readerLocale(), { month: 'long', timeZone: 'UTC' })).toBe('Desemba');
  });
});

describe('every place that writes a date, a time or a number', () => {
  const sources = (dir: string, out: string[] = []): string[] => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) sources(p, out);
      else if (/\.(ts|tsx)$/.test(e.name) && !/\.test\.|\.d\.ts$/.test(e.name)) out.push(p);
    }
    return out;
  };

  it('says in which locale: none is left to the phone’s own setting by saying nothing', () => {
    const files = sources('src');
    expect(files.length).toBeGreaterThan(500);
    const bare = /\.toLocale(?:Date|Time)?String\(\s*(?:undefined|\[\])?\s*(?:\)|,)/;
    const left: string[] = [];
    let said = 0;
    for (const file of files) {
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (bare.test(line)) left.push(`${file.replace(/\\/g, '/')}:${i + 1}`);
        if (line.includes('String(readerLocale()')) said += 1;
      });
    }
    expect(left).toEqual([]);
    // The guard read the sources: the places that do say it are among what it found.
    expect(said).toBeGreaterThan(150);
  });
});
