import { decideRate, farApart, fxFeedOn, readCentralBanks, readMarket } from './fx-feed';
import { FX_BY_HAND, FxService, type FxPoint } from './fx.service';

/** 2026-12-24 — what is taken from outside, what is held back, and what is ignored: prices stand on it. */
const NOW = Date.parse('2026-12-24T09:00:00Z');
const today = '2026-12-23';
const point = (perBase: number, source = 'central_banks', at = '2026-12-23T21:00:00Z'): FxPoint => ({ currency: 'KES', perBase, source, at });

describe('the daily rate of one currency', () => {
  it('is the central banks’, where the market says about the same — also the first real one, over a typed rate far off', () => {
    expect(decideRate(point(118.5, 'seed'), { perBase: 161.77, day: today }, { perBase: 161.6, day: today }, NOW)).toEqual({ act: 'take', perBase: 161.77, day: today, from: 'central_banks' });
    expect(decideRate(undefined, { perBase: 26.4, day: today }, { perBase: 26.9, day: today }, NOW)).toMatchObject({ act: 'take', perBase: 26.4 });
  });

  it('a real move of the money, said by both, is taken however far it is', () => {
    expect(decideRate(point(130), { perBase: 190, day: today }, { perBase: 188, day: today }, NOW)).toMatchObject({ act: 'take', perBase: 190 });
  });

  it('close to the rate in use, it is taken on the central banks’ word alone, whatever the market says', () => {
    expect(decideRate(point(4300), { perBase: 4330, day: today }, undefined, NOW)).toMatchObject({ act: 'take', perBase: 4330, from: 'central_banks' });
    expect(decideRate(point(4300), { perBase: 4330, day: today }, { perBase: 3600, day: today }, NOW)).toMatchObject({ act: 'take', perBase: 4330 });
  });

  it('far from the rate in use on one source’s word, it is held: the two disagree, or only one spoke', () => {
    expect(decideRate(point(130), { perBase: 13.0, day: today }, { perBase: 130.3, day: today }, NOW)).toEqual({ act: 'hold', perBase: 13.0, day: today, from: 'central_banks', why: 'differs', other: 130.3 });
    expect(decideRate(point(130), { perBase: 160, day: today }, undefined, NOW)).toEqual({ act: 'hold', perBase: 160, day: today, from: 'central_banks', why: 'unchecked' });
    // New to the book, with one source: nobody has checked it.
    expect(decideRate(undefined, { perBase: 26.4, day: today }, undefined, NOW)).toMatchObject({ act: 'hold', why: 'unchecked' });
    expect(decideRate(point(129, 'seed'), { perBase: 130, day: today }, undefined, NOW)).toMatchObject({ act: 'hold', why: 'unchecked' });
  });

  it('the market stands in only after the central banks have been silent for days', () => {
    expect(decideRate(point(130), undefined, { perBase: 131, day: today }, NOW)).toEqual({ act: 'keep', why: 'no_answer' });
    expect(decideRate(point(130, 'central_banks', '2026-12-21T10:00:00Z'), undefined, { perBase: 131, day: today }, NOW)).toEqual({ act: 'keep', why: 'no_answer' });
    expect(decideRate(point(130, 'central_banks', '2026-12-21T08:00:00Z'), undefined, { perBase: 131, day: today }, NOW)).toEqual({ act: 'take', perBase: 131, day: today, from: 'market' });
  });

  it('a rate of a day too long ago, of a day to come, or that is no number, is nothing said', () => {
    expect(decideRate(point(130), { perBase: 131, day: '2026-12-10' }, undefined, NOW)).toEqual({ act: 'keep', why: 'old_day' });
    expect(decideRate(point(130), { perBase: 131, day: '2026-12-17' }, undefined, NOW)).toMatchObject({ act: 'take' });
    expect(decideRate(point(130), { perBase: 131, day: '2027-01-24' }, undefined, NOW)).toMatchObject({ act: 'keep' });
    for (const bad of [0, -1, Number.NaN, Number.POSITIVE_INFINITY]) expect(decideRate(point(130), { perBase: bad, day: today }, undefined, NOW)).toMatchObject({ act: 'keep' });
    expect(decideRate(undefined, undefined, undefined, NOW)).toEqual({ act: 'keep', why: 'no_answer' });
  });

  it('far apart is measured the same from either side', () => {
    expect(farApart(110, 100)).toBeCloseTo(0.1, 9);
    expect(farApart(100, 110)).toBeCloseTo(0.1, 9);
    expect(farApart(5, 5)).toBe(0);
  });
});

describe('what the two sources answer', () => {
  it('the central banks: each currency with the day it is of; what does not read is left out', () => {
    const body = [
      { date: '2026-12-23', base: 'USD', quote: 'KES', rate: 130.16 },
      { date: '2026-12-22', base: 'USD', quote: 'EUR', rate: 0.935 },
      { date: '2026-12-23', base: 'EUR', quote: 'GBP', rate: 0.86 },
      { date: '2026-12-23', base: 'USD', quote: 'AAVE', rate: 0.01 },
      { date: 'yesterday', base: 'USD', quote: 'UGX', rate: 4330 },
      { date: '2026-12-23', base: 'USD', quote: 'TZS', rate: '2785' },
      null,
    ];
    expect(readCentralBanks(body)).toEqual({ KES: { perBase: 130.16, day: '2026-12-23' }, EUR: { perBase: 0.935, day: '2026-12-22' } });
    expect(readCentralBanks({ message: 'not found' })).toEqual({});
  });

  it('the market: only an answer that says it worked, against the dollar', () => {
    const body = { result: 'success', base_code: 'USD', time_last_update_unix: Date.parse('2026-12-23T00:02:31Z') / 1000, rates: { USD: 1, KES: 130.27, BAD: 0, ETB: '161' } };
    expect(readMarket(body)).toEqual({ USD: { perBase: 1, day: '2026-12-23' }, KES: { perBase: 130.27, day: '2026-12-23' } });
    expect(readMarket({ ...body, result: 'error' })).toEqual({});
    expect(readMarket({ ...body, base_code: 'EUR' })).toEqual({});
    expect(readMarket('<html>')).toEqual({});
    expect(readMarket(null)).toEqual({});
  });
});

describe('where the daily rates are read', () => {
  const env = { ...process.env };
  afterEach(() => void (process.env = { ...env }));
  it('on a real server, not on a laptop — unless its settings say otherwise', () => {
    delete process.env.FX_FEED;
    process.env.GLOS_ENV = 'production';
    expect(fxFeedOn()).toBe(true);
    process.env.GLOS_ENV = 'sandbox';
    expect(fxFeedOn()).toBe(false);
    process.env.FX_FEED = 'on';
    expect(fxFeedOn()).toBe(true);
    process.env.GLOS_ENV = 'production';
    process.env.FX_FEED = 'off';
    expect(fxFeedOn()).toBe(false);
  });
});

describe('how old a rate is, in the book', () => {
  it('a rate set by hand does not go cold by age, nor does the dollar: only a read one does', () => {
    const book = new FxService();
    const old = Date.now() - 100 * 3_600_000;
    book.setRate('USD', 1, 'seed', undefined, old);
    book.setRate('KES', 140, FX_BY_HAND, undefined, old);
    book.setRate('EUR', 0.93, 'central_banks', '2026-12-23');
    expect(book.rateFor('USD', 'KES').stale).toBe(false);
    expect(book.rateFor('EUR', 'KES')).toMatchObject({ stale: false, at: book.point('EUR')!.at });
    book.setRate('EUR', 0.93, 'central_banks', '2026-12-19', old);
    expect(book.rateFor('EUR', 'KES')).toMatchObject({ stale: true, at: new Date(old).toISOString() });
    expect(book.point('EUR')?.day).toBe('2026-12-19');
  });
});
