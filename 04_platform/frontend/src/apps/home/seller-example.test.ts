import { afterEach, expect, it } from 'vitest';
import { setLocale } from '../../shared/i18n';
import { fetchProfile } from './api';
import { exampleDoors } from './orderExample';

/*
 * 2026-12-30 — the page of our made-up seller is asked for before the screen that draws it is there, and the words come with that screen: its
 * three things stood on it as "order.example.what". Nothing else is loaded here, as in a browser that opens the address first.
 */
it('names what the example sells in words, with nothing of the page loaded before', async () => {
  const { data } = await fetchProfile('@hana-fashion');
  expect(data?.sale?.links.map((l) => l.what)).toEqual(['Dress with flowers', 'White shoes', 'Leather bag']);
});

afterEach(() => setLocale('en'));
// 2026-12-31 — the Arabic page of the dress said "Dress with flowers": the example answered before the reader's words had come.
it('and in the reader’s own language, asked for as the page opens', async () => {
  setLocale('sw');
  const { data } = await exampleDoors('KE').look('EXAMPLEKE1', '');
  expect(data?.what).toBe('Gauni lenye maua');
});
