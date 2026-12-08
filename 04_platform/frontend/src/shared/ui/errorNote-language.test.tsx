// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { setLocale, t, wordsReady } from '../i18n';
import { ErrorNote, RefusalNote } from './ErrorNote';

/*
 * 2026-12-08 — A REFUSAL ON SCREEN, DRAWN AGAIN IN THE LANGUAGE CHOSEN (the second review of W1; the owner: "Still many
 * weaknesses, fix them as well"). The note's sentence and its "Try again" are words now (catalogs/en.ts, `error.*`): a note
 * already on screen says them in the language chosen next, as every other line on the screen does.
 */
describe('a refusal on screen follows the language chosen', () => {
  let host: HTMLElement;
  beforeEach(() => {
    // The country's reviewed words are asked for when a language is chosen: no answer here, version 1 stands.
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined)));
    host = document.createElement('div');
    document.body.appendChild(host);
  });
  afterEach(async () => {
    await act(async () => render(null, host));
    host.remove();
    setLocale('en');
    vi.unstubAllGlobals();
  });

  // No answer came: the browser's own English is in `detail`, and never said.
  const noSignal: SbgError = { code: 'NETWORK', status: 0, title: 'error.offline', detail: 'Failed to fetch', retryable: true };
  const choose = async (l: 'nl' | 'sw') => {
    await act(async () => {
      setLocale(l);
      await wordsReady(l);
    });
  };

  it('the note, and its way to try again', async () => {
    await act(async () => render(<ErrorNote error={noSignal} onRetry={() => undefined} />, host));
    const english = { said: t('error.offline'), retry: t('common.retry') };
    expect(host.textContent).toContain(english.said);
    expect(host.textContent).toContain(english.retry);
    await choose('nl');
    expect(t('error.offline')).not.toBe(english.said);
    expect(host.textContent).toContain(t('error.offline'));
    expect(host.textContent).toContain(t('common.retry'));
    expect(host.textContent).not.toContain(english.said);
    expect(host.textContent).not.toContain(english.retry);
    expect(host.textContent).not.toContain('Failed to fetch');
  });

  it('a refusal said by name, too', async () => {
    await act(async () => render(<RefusalNote error={noSignal} />, host));
    const english = t('error.offline');
    expect(host.textContent).toContain(english);
    await choose('sw');
    expect(t('error.offline')).not.toBe(english);
    expect(host.textContent).toContain(t('error.offline'));
    expect(host.textContent).not.toContain(english);
  });
});
