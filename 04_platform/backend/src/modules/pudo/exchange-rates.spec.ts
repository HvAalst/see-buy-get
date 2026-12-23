import { FX_BY_HAND, FxService } from '../../foundation/money/fx.service';
import type { PresenceService } from '../../foundation/presence/presence.service';
import { FxService as SettlementFx } from '../sse/fx.service';
import { ExchangeRatesService, type RateFetcher } from './exchange-rates.service';

/**
 * 2026-12-24 — THE EXCHANGE RATES, READ AND KEPT (the owner: "If exchange is automated then build it"): the daily rate goes into the book by
 * itself; one that cannot be trusted is held and told; a rate by hand takes two people and stands until somebody goes back.
 */
const NOW = Date.parse('2026-12-24T09:00:00Z');
const H = 3_600_000;
const day = '2026-12-23';
const amina = { name: 'Amina Otieno', key: 'operator:amina' };
const brian = { name: 'Brian Mwangi', key: 'operator:brian' };
const rates = (o: Record<string, number>, d = day) => Object.fromEntries(Object.entries(o).map(([c, perBase]) => [c, { perBase, day: d }]));

/** Kenya and the Netherlands switched on, Ethiopia taking sign-ups, Uganda only observed. */
const presence = {
  list: () => [
    { jurisdiction: 'KE', capabilities: { signUp: true } },
    { jurisdiction: 'NL', capabilities: { signUp: true } },
    { jurisdiction: 'ET', capabilities: { signUp: true } },
    { jurisdiction: 'UG', capabilities: { signUp: false } },
  ],
} as unknown as PresenceService;

describe('the exchange rates', () => {
  const env = { ...process.env };
  let fx: FxService;
  let svc: ExchangeRatesService;
  const of = (currency: string, me?: { name: string; key: string }, now = NOW) => svc.list(me, now).items.find((i) => i.currency === currency)!;
  const refusal = (f: () => unknown): string => {
    try {
      f();
    } catch (e) {
      return `${(e as { code: string }).code} ${(e as Error).message}`;
    }
    return 'not refused';
  };
  beforeEach(() => {
    process.env.FX_FEED = 'on';
    fx = new FxService();
    fx.seed();
    svc = new ExchangeRatesService(fx, presence);
  });
  afterEach(() => void (process.env = { ...env }));

  it('a day’s reading goes into the book: every price stands on it from then on, with its source and day', () => {
    svc.take(rates({ KES: 130.16, ETB: 161.77, EUR: 0.935, UGX: 4334.9, XAU: 0.0002 }), rates({ KES: 130.27, ETB: 161.6, EUR: 0.934, UGX: 4130.6 }), NOW);
    expect(fx.point('ETB')).toMatchObject({ perBase: 161.77, source: 'central_banks', day, at: new Date(NOW).toISOString() });
    expect(fx.convert(100, 'EUR', 'KES')).toBe(Math.round((100 * 130.16 * 100) / 0.935) / 100);
    // A currency new to the book that both know is ready before its country is switched on; one no country pays with is not kept.
    expect(fx.point('UGX')?.perBase).toBe(4334.9);
    expect(fx.point('XAU')).toBeUndefined();
    expect(of('KES')).toMatchObject({ countries: ['KE'], perBase: 130.16, from: 'central_banks', day, old: false });
    expect(svc.toLookAt(NOW)).toEqual([]);
  });

  it('lists the money of our own countries first, never the dollar it is all counted in; a typed rate says so until it is confirmed', () => {
    const l = svc.list(undefined, NOW);
    expect(l.items.slice(0, 3).map((i) => i.currency)).toEqual(['ETB', 'EUR', 'KES']);
    expect(l.items[3].countries).toEqual([]);
    expect(l.items.some((i) => i.currency === 'USD')).toBe(false);
    expect(l.base).toBe('USD');
    expect(of('KES')).toMatchObject({ from: 'start', perBase: 129, old: false });
    expect(of('UGX').perBase).toBeUndefined();
  });

  it('a figure far off on one source’s word is held and told: the rate in use stays, and the next day’s good reading clears it', () => {
    svc.take(rates({ KES: 130, EUR: 0.93, ETB: 160 }), rates({ KES: 130, EUR: 0.93, ETB: 160 }), NOW);
    svc.take(rates({ KES: 13, EUR: 0.93, ETB: 160 }), rates({ KES: 130.2, EUR: 0.93, ETB: 160 }), NOW + 12 * H);
    expect(fx.point('KES')?.perBase).toBe(130);
    expect(of('KES')).toMatchObject({ perBase: 130, held: { perBase: 13, other: 130.2, why: 'differs', since: new Date(NOW + 12 * H).toISOString() } });
    expect(svc.toLookAt(NOW + 12 * H)).toEqual([{ currency: 'KES', why: 'held' }]);
    // Still wrong at the next reading: held since the first time.
    svc.take(rates({ KES: 13.1, EUR: 0.93, ETB: 160 }), rates({ KES: 130.2, EUR: 0.93, ETB: 160 }), NOW + 24 * H);
    expect(of('KES').held).toMatchObject({ perBase: 13.1, since: new Date(NOW + 12 * H).toISOString() });
    svc.take(rates({ KES: 130.4, EUR: 0.93, ETB: 160 }), rates({ KES: 130.2, EUR: 0.93, ETB: 160 }), NOW + 36 * H);
    expect(of('KES').held).toBeUndefined();
    expect(fx.point('KES')?.perBase).toBe(130.4);
  });

  it('two days with no answer about a currency of ours is told; before anything was asked, or where nothing is read, nothing is old', () => {
    expect(svc.toLookAt(Date.now() + 72 * H)).toEqual([]);
    const both = rates({ KES: 130, EUR: 0.93, ETB: 160 });
    svc.take(both, both, NOW);
    svc.take(rates({ EUR: 0.93, ETB: 160 }), rates({ EUR: 0.93, ETB: 160 }), NOW + 49 * H);
    expect(svc.toLookAt(NOW + 47 * H)).toEqual([]);
    expect(svc.toLookAt(NOW + 49 * H)).toEqual([{ currency: 'KES', why: 'old' }]);
    expect(of('KES', undefined, NOW + 49 * H).old).toBe(true);
    process.env.FX_FEED = 'off';
    expect(svc.toLookAt(NOW + 49 * H)).toEqual([]);
    expect(svc.list(undefined, NOW).feed.on).toBe(false);
  });

  it('by hand: one asks with why, a different one approves; then the daily rate stands beside it and no longer replaces it', () => {
    const both = rates({ KES: 130, EUR: 0.93, ETB: 160 });
    svc.take(both, both, NOW);
    expect(refusal(() => svc.propose('KES', 0, 'our contract', amina, NOW))).toMatch(/^AMOUNT_INVALID/);
    expect(refusal(() => svc.propose('KES', Number.NaN, 'our contract', amina, NOW))).toMatch(/^AMOUNT_INVALID/);
    expect(refusal(() => svc.propose('KES', 133, ' no ', amina, NOW))).toMatch(/^FIELD_REQUIRED/);
    expect(refusal(() => svc.propose('USD', 2, 'our contract', amina, NOW))).toMatch(/^INVALID_INPUT/);
    expect(refusal(() => svc.propose('QQQ', 2, 'our contract', amina, NOW))).toMatch(/^NOT_FOUND/);
    svc.propose(' kes ', 133, 'The bank’s rate in our contract', amina, NOW);
    // Asked, it changes nothing yet; a second ask waits its turn.
    expect(fx.point('KES')?.perBase).toBe(130);
    expect(refusal(() => svc.propose('KES', 134, 'another', brian, NOW))).toMatch(/^INVALID_STATE/);
    expect(svc.staffWaiting()).toEqual([{ currency: 'KES', at: new Date(NOW).toISOString(), first: { name: amina.name, key: amina.key } }]);
    expect(of('KES', amina).proposal).toMatchObject({ perBase: 133, by: amina.name, mine: true, movePct: 2.3 });
    expect(of('KES', brian).proposal?.mine).toBe(false);
    expect(refusal(() => svc.approve('KES', amina, NOW))).toMatch(/^FORBIDDEN/);
    svc.approve('KES', brian, NOW + H);
    expect(fx.point('KES')).toMatchObject({ perBase: 133, source: FX_BY_HAND });
    expect(svc.staffWaiting()).toEqual([]);
    svc.take(rates({ KES: 131, EUR: 0.93, ETB: 160 }), rates({ KES: 131, EUR: 0.93, ETB: 160 }), NOW + 12 * H);
    expect(fx.point('KES')?.perBase).toBe(133);
    expect(of('KES')).toMatchObject({ from: 'hand', perBase: 133, daily: { perBase: 131, from: 'central_banks' }, apartPct: 1.5, hand: { askedBy: amina.name, approvedBy: brian.name } });
    expect(svc.toLookAt(NOW + 12 * H)).toEqual([]);
    // Days later the daily one has moved away from it: told, and never put in by itself.
    svc.take(rates({ KES: 141, EUR: 0.93, ETB: 160 }), rates({ KES: 141, EUR: 0.93, ETB: 160 }), NOW + 24 * H);
    expect(of('KES')).toMatchObject({ perBase: 133, apartPct: -5.7 });
    expect(of('KES').held).toBeUndefined();
    expect(svc.toLookAt(NOW + 24 * H)).toEqual([{ currency: 'KES', why: 'drifted' }]);
    expect(of('KES').changes).toEqual([{ at: new Date(NOW + H).toISOString(), kind: 'hand', by: brian.name, askedBy: amina.name, from: 130, to: 133, reason: 'The bank’s rate in our contract' }]);
  });

  it('declined by another, or taken back by its asker: the rate in use stays, and why is kept', () => {
    svc.propose('KES', 140, 'A guess of mine', amina, NOW);
    expect(refusal(() => svc.decline('KES', 'x', brian, NOW))).toMatch(/^FIELD_REQUIRED/);
    svc.decline('KES', 'Far from the market', brian, NOW);
    svc.propose('KES', 141, 'Another guess', amina, NOW);
    svc.decline('KES', 'I was wrong', amina, NOW + H);
    expect(fx.point('KES')?.perBase).toBe(129);
    expect(of('KES').changes.map((c) => [c.kind, c.by, c.askedBy, c.to, c.reason])).toEqual([
      ['withdrawn', amina.name, undefined, 141, 'I was wrong'],
      ['declined', brian.name, amina.name, 140, 'Far from the market'],
    ]);
    expect(refusal(() => svc.approve('KES', brian, NOW))).toMatch(/^INVALID_STATE/);
    expect(refusal(() => svc.decline('KES', 'nothing here', brian, NOW))).toMatch(/^INVALID_STATE/);
  });

  it('back to the daily rate: one person’s act, as old as its reading; refused where there is none, or where the sources disagree', () => {
    const byHand = (perBase: number, at: number) => {
      svc.propose('KES', perBase, 'A rate by hand', amina, at);
      svc.approve('KES', brian, at);
    };
    expect(refusal(() => svc.backToDaily('KES', amina, NOW))).toMatch(/^INVALID_STATE .*not set by hand/);
    byHand(150, NOW);
    expect(refusal(() => svc.backToDaily('KES', amina, NOW))).toMatch(/^INVALID_STATE .*no recent daily rate/);
    // The two sources far apart, and the daily one far from the rate by hand: nobody can say which is right.
    svc.take(rates({ KES: 130, EUR: 0.93 }), rates({ KES: 170, EUR: 0.93 }), NOW + H);
    expect(refusal(() => svc.backToDaily('KES', amina, NOW + H))).toMatch(/^INVALID_STATE .*do not agree/);
    svc.take(rates({ KES: 130, EUR: 0.93 }), rates({ KES: 131, EUR: 0.93 }), NOW + 2 * H);
    svc.backToDaily('KES', amina, NOW + 5 * H);
    expect(fx.point('KES')).toMatchObject({ perBase: 130, source: 'central_banks', at: new Date(NOW + 2 * H).toISOString() });
    expect(of('KES')).toMatchObject({ from: 'central_banks' });
    expect(of('KES').hand).toBeUndefined();
    expect(of('KES').changes[0]).toMatchObject({ kind: 'daily', by: amina.name, from: 150, to: 130 });
    // And the next reading goes in by itself again.
    svc.take(rates({ KES: 132, EUR: 0.93 }), rates({ KES: 132, EUR: 0.93 }), NOW + 14 * H);
    expect(fx.point('KES')?.perBase).toBe(132);
    // A daily rate too many days old is none to go back to.
    byHand(140, NOW + 15 * H);
    expect(refusal(() => svc.backToDaily('KES', amina, NOW + 11 * 24 * H))).toMatch(/no recent daily rate/);
  });

  it('back to the market’s rate too, for a currency only the market knows', () => {
    svc.take({ EUR: { perBase: 0.93, day } }, rates({ ETB: 118, EUR: 0.93 }), NOW);
    svc.propose('ETB', 120, 'A rate by hand', amina, NOW);
    svc.approve('ETB', brian, NOW);
    svc.backToDaily('ETB', amina, NOW + H);
    expect(fx.point('ETB')).toMatchObject({ perBase: 118, source: 'market' });
  });

  describe('the reading itself', () => {
    const official = [{ date: day, base: 'USD', quote: 'KES', rate: 130.16 }];
    const market = { result: 'success', base_code: 'USD', time_last_update_unix: NOW / 1000, rates: { KES: 130.3 } };
    const answers = (o: unknown, m: unknown) => {
      const asked: string[] = [];
      const fetcher: RateFetcher = async (url) => {
        asked.push(url);
        const body = url.includes('frankfurter') ? o : m;
        if (body instanceof Error) throw body;
        return typeof body === 'number' ? { ok: false, status: body, json: async () => ({}) } : { ok: true, status: 200, json: async () => body };
      };
      return { asked, svc: new ExchangeRatesService(fx, presence, fetcher) };
    };

    it('asks both, nothing of ours in the address, twice a day', async () => {
      const { asked, svc: s } = answers(official, market);
      expect(await s.tick(NOW)).toBe(true);
      expect(asked).toEqual(['https://api.frankfurter.dev/v2/rates?base=USD', 'https://open.er-api.com/v6/latest/USD']);
      expect(fx.point('KES')?.perBase).toBe(130.16);
      expect(s.list(undefined, NOW).feed).toEqual({ on: true, lastAt: new Date(NOW).toISOString(), silent: [] });
      expect(await s.tick(NOW + 11 * H)).toBe(false);
      expect(await s.tick(NOW + 12 * H)).toBe(true);
    });

    it('a source that fails is asked again at the next look; the other still goes in where it may, and the book is never emptied', async () => {
      fx.setRate('KES', 130, 'central_banks', day, NOW - 12 * H);
      const down = answers(official, new Error('no route'));
      await down.svc.tick(NOW);
      expect(fx.point('KES')?.perBase).toBe(130.16);
      expect(down.svc.list(undefined, NOW).feed).toMatchObject({ silent: ['market'], lastAt: new Date(NOW).toISOString() });
      expect(await down.svc.tick(NOW + H)).toBe(true);
      const both = answers(503, 503);
      await both.svc.tick(NOW);
      expect(fx.point('KES')?.perBase).toBe(130.16);
      expect(both.svc.list(undefined, NOW).feed).toEqual({ on: true, silent: ['central_banks', 'market'] });
    });
  });

  it('the settlement engine reads the same book: no second table of its own, and no currency counted as a dollar', () => {
    const both = rates({ KES: 130, EUR: 0.93, ETB: 160 });
    svc.take(both, both, NOW);
    const settle = new SettlementFx(fx);
    expect(settle.convert(100, 'USD', 'EUR').rate).toBe(0.93);
    expect(settle.supported('KES')).toBe(true);
    expect(() => settle.quote('USD', 'QQQ')).toThrow(/No exchange rate for QQQ/);
  });
});
