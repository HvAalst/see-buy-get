import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { WORDS_WAIT_MS, wordsFirst } from './practice-words';

/**
 * 2026-12-30 — an example world answers in the reader's words, or not before them (found in Arabic: "Driver A" in English on
 * every screen, because the world was quicker than the language).
 */
describe('the words before the first answer of a practice round', () => {
  afterEach(() => vi.useRealTimers());

  it('waits until the words are here', async () => {
    let come: () => void = () => undefined;
    let done = false;
    const waiting = wordsFirst(() => new Promise<void>((ok) => (come = ok))).then(() => void (done = true));
    await Promise.resolve();
    expect(done).toBe(false);
    come();
    await waiting;
    expect(done).toBe(true);
  });

  it('goes on without them where they cannot come, or do not come in time', async () => {
    await expect(wordsFirst(() => Promise.reject(new Error('no signal')))).resolves.toBeUndefined();
    vi.useFakeTimers();
    let done = false;
    void wordsFirst(() => new Promise<void>(() => undefined)).then(() => void (done = true));
    await vi.advanceTimersByTimeAsync(WORDS_WAIT_MS - 1);
    expect(done).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(done).toBe(true);
  });

  it.each(['agent', 'business', 'driver', 'fleet', 'mdp', 'partner', 'vendor'])('the round of %s waits for them', (app) => {
    const boot = readFileSync(resolve(process.cwd(), 'src/apps', app, 'learn/boot.ts'), 'utf8');
    expect(boot).toMatch(/import\('\.\/world'\)\.then\(\(m\) => m\.wordsFirst\(\)\.then\(\(\) => m\.\w+Lesson\(lesson, asked\)\)\)/);
  });
});
