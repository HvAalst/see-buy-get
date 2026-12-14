import { describe, expect, it } from 'vitest';
import { handoutHtml, handoutName } from './handout';
import type { CheckView } from './training';

/*
 * 2026-12-14 (training, slice 2, part 2) — A LESSON'S HAND-OUT: the lesson's own words alone, each situation with the choice
 * to make (a tick AND standing apart) and the rule; never the test; nothing a reader typed can become markup.
 */

const VIEW = {
  lang: 'sw',
  summary: 'Kupokea kifurushi <kilichowekwa>.',
  module: { id: 'shop.take-in', title: 'Kupokea kifurushi', version: 3 },
  pages: [
    { id: 'booked', icon: 'parcel', title: 'Kifurushi kilichowekwa', body: 'Bei iko kwenye <skrini>.', steps: ['Gusa “Pokea” kisha pima.'], remember: 'Bei ya skrini ndiyo bei.', picture: 'shop.booked' },
  ],
  scenes: [
    {
      id: 'price',
      ask: 'Mteja anataka bei nyingine.',
      options: [
        { id: 'offer', say: 'Toa punguzo.', then: 'Duka linalipa tofauti.', right: false },
        { id: 'screen', say: 'Bei ya skrini.', then: 'Bei ilikubaliwa ilipowekwa.', right: true },
      ],
      why: 'Bei iliyowekwa haibadilishwi kaunta.',
    },
  ],
  questions: [{ id: 'q1', ask: 'SECRET QUESTION', options: [{ id: 'a', say: 'SECRET ANSWER', right: true }], why: 'SECRET WHY' }],
} as unknown as CheckView;

describe('a lesson’s hand-out', () => {
  it('is in the lesson’s words alone, with the choice to make, what happens then and the rule, in its language', () => {
    const html = handoutHtml(VIEW);
    expect(html).toContain('<html lang="sw">');
    expect(html).toContain('<h1>Kupokea kifurushi</h1>');
    expect(html).toContain('Mteja anataka bei nyingine.');
    expect(html).toContain('<b>Bei ya skrini.</b>');
    expect(html).toContain('Bei ilikubaliwa ilipowekwa.');
    expect(html).toContain('Bei iliyowekwa haibadilishwi kaunta.');
    // Only the choice to make: never the others, so nobody learns the wrong one from the wall.
    expect(html).not.toContain('Toa punguzo.');
    // The tick stands beside the choice in words, never a colour alone.
    expect(html).toMatch(/&#10003;<\/span> <b>Bei ya skrini\.<\/b>/);
    expect(html).toContain('v3 · Kiswahili');
  });

  // 2026-12-14 — the lesson itself comes first, page by page; the app's button names stay quoted, and in bold.
  it('carries the lesson page by page before the situations, with what to do and what to remember', () => {
    const html = handoutHtml(VIEW);
    expect(html).toContain('<h2>Kifurushi kilichowekwa</h2>');
    expect(html).toContain('Bei iko kwenye &lt;skrini&gt;.');
    expect(html).toContain('<li>Gusa “<b>Pokea</b>” kisha pima.</li>');
    expect(html).toContain('<p class="rule">Bei ya skrini ndiyo bei.</p>');
    expect(html.indexOf('Kifurushi kilichowekwa')).toBeLessThan(html.indexOf('Mteja anataka bei nyingine.'));
  });

  it('never carries the test, and turns nothing written into markup', () => {
    const html = handoutHtml(VIEW);
    expect(html).not.toContain('SECRET');
    expect(html).toContain('Kupokea kifurushi &lt;kilichowekwa&gt;.');
    expect(html).not.toContain('<kilichowekwa>');
    // Nothing is fetched: no script, no picture, no outside address.
    expect(html).not.toMatch(/<script|<img|<link|https?:/);
  });

  it('is named by lesson, version and language, so each sits apart in Files', () => {
    expect(handoutName(VIEW)).toBe('shop.take-in-v3-sw.html');
    expect(handoutName({ ...VIEW, module: { ...VIEW.module, id: 'a/../b c' } } as CheckView)).toBe('a-..-b-c-v3-sw.html');
  });
});
