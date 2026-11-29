import { WordReviewService } from './word-review.service';

/**
 * 2026-11-03 — A COUNTRY'S OWN REVIEW OF A LANGUAGE (the owner: "a review can be edited as version 2. the first version is not
 * lost. languages are reviewed per country sbg company"): version 2 per country, its whole history kept, version 1 untouched.
 */
describe('a country’s review of a language', () => {
  const at = (iso: string) => Date.parse(iso);

  it('keeps version 2 for the country that wrote it, with every step of its history', () => {
    const reviews = new WordReviewService();
    reviews.review('sw', 'ke', 'common.save', { text: 'Hifadhi sasa' }, 'Amina', at('2026-11-03T10:00:00Z'));
    reviews.review('sw', 'KE', 'common.save', { text: 'Weka' }, 'Brian', at('2026-11-03T11:00:00Z'));
    // Saying what is said already is not a step.
    reviews.review('sw', 'KE', 'common.save', { text: '  Weka ' }, 'Brian', at('2026-11-03T12:00:00Z'));
    const [one] = reviews.list('sw', 'KE');
    expect(one).toMatchObject({ country: 'KE', locale: 'sw', key: 'common.save', text: 'Weka', by: 'Brian' });
    expect(one.history.map((h) => [h.text, h.by])).toEqual([
      ['Hifadhi sasa', 'Amina'],
      ['Weka', 'Brian'],
    ]);
    expect(reviews.wordsOf('sw', 'KE')).toEqual({ 'common.save': 'Weka' });
    // Another country's people read their own country's review — none, here.
    expect(reviews.wordsOf('sw', 'TZ')).toEqual({});
  });

  it('keeps version 1 as written when the country says so — and the words it had said stay in the history', () => {
    const reviews = new WordReviewService();
    reviews.review('sw', 'KE', 'common.next', { text: 'Mbele' }, 'Amina');
    reviews.review('sw', 'KE', 'common.next', { keep: true }, 'Brian');
    expect(reviews.wordsOf('sw', 'KE')).toEqual({});
    expect(reviews.list('sw', 'KE')[0]).toMatchObject({ kept: true, history: [{ text: 'Mbele' }, { kept: true, by: 'Brian' }] });
  });

  /*
   * 2026-11-29 — read before a country opens (the owner: "fix the remaining weaknesses as recommended"): a page read is kept as
   * written in one go, never over the country's own words; and a country's company is warned how much nobody there has read.
   */
  it('keeps a page read as written in one go — never over the country’s own words, never past one page', () => {
    const reviews = new WordReviewService();
    reviews.review('sw', 'KE', 'common.save', { text: 'Weka' }, 'Amina');
    const kept = reviews.keepAll('sw', 'KE', ['common.save', 'common.next', 'notice.refuse.dispatch.noSuchOrder', 'common.next'], 'Brian', at('2026-11-29T09:00:00Z'));
    expect(kept.map((r) => r.key)).toEqual(['common.next', 'notice.refuse.dispatch.noSuchOrder']);
    expect(kept[0]).toMatchObject({ kept: true, by: 'Brian', history: [{ kept: true, by: 'Brian', at: '2026-11-29T09:00:00.000Z' }] });
    expect(reviews.wordsOf('sw', 'KE')).toEqual({ 'common.save': 'Weka' });
    // Kept already: nothing new.
    expect(reviews.keepAll('sw', 'KE', ['common.next'], 'Brian')).toEqual([]);
    expect(() => reviews.keepAll('sw', 'KE', [], 'Brian')).toThrow(/Name the phrases that were read/);
    expect(() => reviews.keepAll('sw', 'KE', Array.from({ length: 201 }, (_, i) => `common.k${i}`), 'Brian')).toThrow(/At most 200 phrases at once/);
    expect(() => reviews.keepAll('sw', 'KE', ['notice.no.such.phrase'], 'Brian')).toThrow(/no notice phrase by that key/);
    expect(reviews.list('sw', 'KE').some((r) => r.key === 'notice.no.such.phrase')).toBe(false);
  });

  it('warns a country’s company how many notices, emails and refusals nobody there has read — in each language its apps speak', () => {
    let warn: ((entity: never) => Array<{ key: string; met: boolean; label: string }>) | undefined;
    const reviews = new WordReviewService({ alsoWarn: (check: typeof warn) => (warn = check) } as never);
    const before = reviews.unreadNotices('KE');
    expect(before.map((l) => l.locale)).toEqual(['sw']);
    expect(before[0].open).toBe(before[0].total);
    expect(before[0].total).toBeGreaterThan(1000);
    reviews.keepAll('sw', 'KE', ['notice.refuse.dispatch.noSuchOrder'], 'Brian');
    expect(reviews.unreadNotices('KE')[0].open).toBe(before[0].total - 1);
    // Another country's reading is its own.
    expect(reviews.unreadNotices('TZ')[0].open).toBe(before[0].total);
    const [w] = warn!({ kind: 'sister', jurisdiction: 'KE' } as never);
    expect(w).toMatchObject({ key: 'warn:notice_words:sw', met: false });
    expect(w.label).toContain('in Swahili read by somebody in Kenya who speaks it');
    expect(w.label).toContain(`${(before[0].total - 1).toLocaleString('en-GB')} of ${before[0].total.toLocaleString('en-GB')} phrases not read yet`);
    expect(warn!({ kind: 'partner', jurisdiction: 'KE' } as never)).toEqual([]);
    expect(warn!({ kind: 'sister', jurisdiction: 'NL' } as never).map((x) => x.key)).toEqual(['warn:notice_words:nl']);
  });

  it('refuses in words what it cannot keep', () => {
    const reviews = new WordReviewService();
    expect(() => reviews.review('en', 'KE', 'common.save', { text: 'x' }, 'Amina')).toThrow(/English is the language written first/);
    expect(() => reviews.review('sw', 'Kenya', 'common.save', { text: 'x' }, 'Amina')).toThrow(/two letters/);
    expect(() => reviews.review('sw', 'KE', 'not a key!', { text: 'x' }, 'Amina')).toThrow(/by its key/);
    expect(() => reviews.review('sw', 'KE', 'common.save', { text: '   ' }, 'Amina')).toThrow(/Write the words, or keep version 1/);
  });
});
