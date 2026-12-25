import { describe, expect, it } from 'vitest';
import { asked, builtData, countriesKey, entriesKey, townsKey } from '../../../scripts/pages-stale.mjs';

/*
 * THE NIGHTLY CHECK OF THE PUBLIC PAGES (2026-10-30): what changes what a page says is a difference; what moves every
 * hour (a shop open or shut, the counts of what we have seen) is not — or the site would be rebuilt every night.
 */
describe('are the public pages out of date', () => {
  it('reads what a built page was built from, and nothing from a page that was not built', () => {
    expect(builtData('<div></div><script type="application/json" id="prerender-data">{"towns":[],"directory":{"index":{"countries":[]}}}</script>')).toEqual({ towns: [], directory: { index: { countries: [] } } });
    expect(builtData('<html><body>the front page, served for an address nobody built</body></html>')).toBeNull();
  });

  it('counts a shop opening as nothing, and a new shop as a difference', () => {
    const shop = { shopName: 'Mama Njeri', landmark: 'By the matatu stage', handle: 'mama-njeri', openState: 'open' };
    const town = (shops: object[]) => [{ slug: 'thika', town: 'Thika', country: 'KE', shops }];
    expect(townsKey(town([shop]))).toBe(townsKey(town([{ ...shop, openState: 'closed' }])));
    expect(townsKey(town([shop]))).not.toBe(townsKey(town([shop, { ...shop, shopName: 'Kamau Stores', handle: 'kamau' }])));
  });

  it('counts a delivery as nothing, and a firm’s own line or contact as a difference', () => {
    const firm = { handle: 'baobab', name: 'Baobab Haulage', kinds: ['haulier'], seen: {}, words: 'Flatbeds', checks: [] };
    expect(entriesKey([firm])).toBe(entriesKey([{ ...firm, seen: { delivered: 4 } }]));
    expect(entriesKey([firm])).not.toBe(entriesKey([{ ...firm, words: 'Flatbeds and box trucks' }]));
    expect(entriesKey([firm])).not.toBe(entriesKey([{ ...firm, contact: { phone: '+254 700 000 000' } }]));
    expect(entriesKey([firm])).not.toBe(entriesKey([]));
  });

  it('counts a country’s counts and its marker', () => {
    const ke = { country: 'KE', total: 2, forwarder: 1, clearing_agent: 1, depot: 0, haulier: 0, at: { lat: -1.3, lng: 36.8 } };
    expect(countriesKey([ke])).toBe(countriesKey([{ ...ke, name: 'Kenya' }]));
    expect(countriesKey([ke])).not.toBe(countriesKey([{ ...ke, total: 3, haulier: 1 }]));
    expect(countriesKey([ke])).not.toBe(countriesKey([{ ...ke, at: undefined }]));
  });
});

/*
 * 2026-12-25 — THE NIGHT A RELEASE CAME IN. The check started in the minute a release was put on the server; the site did
 * not answer and the night was marked as failed, though nothing was wrong. A site that is away is asked again; a site
 * that answers, whatever it answers, is not; and a site that stays away still fails the run.
 */
describe('a site that is away for a moment is asked again', () => {
  /** Answers in turn: a number is the door's answer, a word is no answer at all. No waiting is done: the waits are kept. */
  function site(...turns: Array<number | string>) {
    const waits: number[] = [];
    let asks = 0;
    const ask = async () => {
      const turn = turns[Math.min(asks, turns.length - 1)]!;
      asks += 1;
      if (typeof turn === 'string') throw new Error(turn);
      return { status: turn };
    };
    const sleep = async (ms: number) => void waits.push(ms);
    return { ask, sleep, waits, asks: () => asks };
  }

  it('waits out a restart: no answer, then the door without its server, then the page', async () => {
    const s = site('fetch failed', 502, 200);
    expect((await asked(s.ask, { sleep: s.sleep })).status).toBe(200);
    expect(s.asks()).toBe(3);
    expect(s.waits).toEqual([30_000, 30_000]);
  });

  it('takes any other answer as the answer: a page that is not there is never asked twice', async () => {
    for (const status of [200, 404, 401, 500]) {
      const s = site(status);
      expect((await asked(s.ask, { sleep: s.sleep })).status).toBe(status);
      expect(s.asks()).toBe(1);
      expect(s.waits).toEqual([]);
    }
  });

  it('gives up on a site that stays away, with the last reason, after six asks and no wait behind the last', async () => {
    const down = site(503);
    await expect(asked(down.ask, { sleep: down.sleep })).rejects.toThrow('answered 503');
    expect(down.asks()).toBe(6);
    expect(down.waits).toHaveLength(5);
    const dead = site('fetch failed');
    await expect(asked(dead.ask, { sleep: dead.sleep })).rejects.toThrow('fetch failed');
    expect(dead.asks()).toBe(6);
  });
});
