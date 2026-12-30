import { expect, it } from 'vitest';
import { fetchProfile } from './api';

/*
 * 2026-12-30 — the page of our made-up seller is asked for before the screen that draws it is there, and the words come with that screen: its
 * three things stood on it as "order.example.what". Nothing else is loaded here, as in a browser that opens the address first.
 */
it('names what the example sells in words, with nothing of the page loaded before', async () => {
  const { data } = await fetchProfile('@hana-fashion');
  expect(data?.sale?.links.map((l) => l.what)).toEqual(['Dress with flowers', 'White shoes', 'Leather bag']);
});
