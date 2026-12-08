// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { setLocale, wordsReady } from '../i18n';
import { tap } from '../taps';
import { Pager } from './Pager';

/*
 * 2026-12-08 — THE ARROWS UNDER A LIST, IN THE READER'S LANGUAGE (the second review of W1, the owner: "Still many weaknesses,
 * fix them as well"): the line between them — "21–40 of 143" — and what a screen reader says of each were English to every
 * reader of every list, in every app.
 */
describe('the arrows under a list', () => {
  let host: HTMLElement | null = null;
  const clear = async () => {
    const was = host;
    if (!was) return;
    await act(async () => render(null, was));
    was.remove();
    host = null;
  };
  // A language chosen on a page also asks the server for its country's review of the words: here it never answers.
  beforeEach(() => vi.stubGlobal('fetch', vi.fn(() => new Promise(() => undefined))));
  afterEach(async () => {
    await clear();
    setLocale('en');
    vi.unstubAllGlobals();
  });
  const show = async (offset: number, total: number, onOffset: (offset: number) => void = vi.fn(), busy = false) => {
    await clear();
    const el = document.createElement('div');
    document.body.appendChild(el);
    host = el;
    await act(async () => render(<Pager offset={offset} limit={20} total={total} onOffset={onOffset} busy={busy} />, el));
  };
  const line = () => host?.querySelector('.pager__label')?.textContent;
  const named = () => host?.querySelector('nav')?.getAttribute('aria-label');
  const arrows = () => [...(host?.querySelectorAll('button') ?? [])] as HTMLButtonElement[];
  const arrowNames = () => arrows().map((b) => b.getAttribute('aria-label'));

  it('says which rows are shown and how many there are, and names itself and its arrows', async () => {
    await show(20, 143);
    expect(line()).toBe('21–40 of 143');
    expect(named()).toBe('Pages');
    expect(arrowNames()).toEqual(['Previous page', 'Next page']);
  });

  it('in the reader’s language, numbers written as that language writes them', async () => {
    setLocale('nl');
    await wordsReady('nl');
    await show(20, 1434);
    expect(line()).toBe('21–40 van 1.434');
    expect(named()).toBe('Pagina’s');
    expect(arrowNames()).toEqual(['Vorige pagina', 'Volgende pagina']);
  });

  it('in the order the language puts them', async () => {
    setLocale('am');
    await wordsReady('am');
    await show(0, 143);
    expect(line()).toBe('ከ143 ውስጥ 1–20');
    expect(arrowNames()).toEqual(['የቀደመው ገጽ', 'የሚቀጥለው ገጽ']);
  });

  it('says it again when the language is changed while it is shown', async () => {
    await show(20, 143);
    expect(line()).toBe('21–40 of 143');
    await act(async () => {
      setLocale('sw');
      await wordsReady('sw');
    });
    expect(line()).toBe('21–40 kati ya 143');
    expect(arrowNames()).toEqual(['Ukurasa uliotangulia', 'Ukurasa unaofuata']);
    await act(async () => {
      setLocale('bg');
      await wordsReady('bg');
    });
    expect(line()).toBe('21–40 от 143');
  });

  it('is not there when every row fits on one page; the arrows move a page — and neither while a page is read', async () => {
    await show(0, 20);
    expect(host?.querySelector('nav')).toBeNull();
    const moved = vi.fn();
    await show(20, 143, moved);
    await tap(arrows()[0]);
    await tap(arrows()[1]);
    expect(moved.mock.calls).toEqual([[0], [40]]);
    await show(140, 143, moved);
    expect(line()).toBe('141–143 of 143');
    expect(arrows()[1].disabled).toBe(true);
    await show(20, 143, moved, true);
    expect(arrows().map((b) => b.disabled)).toEqual([true, true]);
  });
});
