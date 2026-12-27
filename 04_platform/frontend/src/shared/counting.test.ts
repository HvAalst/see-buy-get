import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COUNT_HEADER, countHeader, countedHere, onCounted, setCountedHere } from './counting';
import { readerHeaders } from '../lib/sbg/client';

/** "HELP IMPROVE THE APP" (2026-12-27): on unless turned off, off where the browser asks for it, and said on every request once it is. */
describe('whether this phone is counted', () => {
  const kept = new Map<string, string>();
  beforeEach(() => {
    kept.clear();
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is on until somebody turns it off, and then every request says so', () => {
    expect(countedHere()).toBe(true);
    expect(countHeader()).toEqual({});
    expect(setCountedHere(false)).toBe(true);
    expect(countedHere()).toBe(false);
    expect(readerHeaders()).toEqual({ 'x-sbg-lang': 'en', [COUNT_HEADER]: 'off' });
    setCountedHere(true);
    expect(readerHeaders()).toEqual({ 'x-sbg-lang': 'en' });
  });

  it('is off where the browser asks not to be followed, until they turn it on themselves', () => {
    vi.stubGlobal('navigator', { globalPrivacyControl: true });
    expect(countedHere()).toBe(false);
    setCountedHere(true);
    expect(countedHere()).toBe(true);
  });

  it('says when the browser keeps no choice, and tells every open screen of a change', () => {
    let told = 0;
    const stop = onCounted(() => (told += 1));
    setCountedHere(false);
    stop();
    setCountedHere(true);
    expect(told).toBe(1);
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('full'); } });
    expect(setCountedHere(false)).toBe(false);
    // It holds all the same, until the page is closed.
    expect(countedHere()).toBe(false);
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    expect(setCountedHere(true)).toBe(true);
  });

  it('is asked by every way out: a call, a step kept without signal, the live line, and a step of a sign-up', () => {
    // The first two say the reader's headers (client.test.ts); the live line and the sign-up say it themselves.
    expect(readFileSync('src/shared/live.ts', 'utf8')).toMatch(/\.\.\.countHeader\(\)/);
    expect(readFileSync('src/apps/home/api.ts', 'utf8')).toMatch(/if \(!countedHere\(\)\) return/);
    // And the name is the one the server reads.
    expect(readFileSync('../backend/src/modules/pudo/use-days.middleware.ts', 'utf8')).toContain(`'${COUNT_HEADER}'`);
  });
});
