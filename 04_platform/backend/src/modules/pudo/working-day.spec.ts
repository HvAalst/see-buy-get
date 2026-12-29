import { isWorkingDay, oneWorkingDayAfter, weekendOf } from './working-day';

/** 2026-12-29 — when an answer to an email is due: one working day later, by the days and the clock of the country it was sent to. */
describe('one working day later', () => {
  const after = (at: string, country: string, closed: Array<{ date: string; from?: string; to?: string }> = []) => new Date(oneWorkingDayAfter(Date.parse(at), country, closed as never)).toISOString();

  it('is the same time on the next working day', () => {
    // Tuesday 29 December, noon in Addis Ababa (three hours ahead).
    expect(after('2026-12-29T09:00:00Z', 'ET')).toBe('2026-12-30T09:00:00.000Z');
  });

  it('steps over that country’s own weekend: Saturday and Sunday in Ethiopia, Friday and Saturday in Egypt', () => {
    expect(weekendOf('ET')).toEqual([6, 7]);
    expect(weekendOf('EG')).toEqual([5, 6]);
    // Friday noon in Addis Ababa: Monday noon.
    expect(after('2027-01-01T09:00:00Z', 'ET')).toBe('2027-01-04T09:00:00.000Z');
    // Thursday noon in Cairo: Sunday noon.
    expect(after('2026-12-31T10:00:00Z', 'EG')).toBe('2027-01-03T10:00:00.000Z');
  });

  it('what comes on a day off counts from the start of the next working day', () => {
    // Saturday in Addis Ababa: Monday counts, so by the start of Tuesday.
    expect(after('2027-01-02T09:00:00Z', 'ET')).toBe('2027-01-04T21:00:00.000Z');
  });

  it('a date the company there is closed is no working day; one with shorter hours is', () => {
    expect(after('2026-12-29T09:00:00Z', 'ET', [{ date: '2026-12-30' }])).toBe('2026-12-31T09:00:00.000Z');
    expect(isWorkingDay('2026-12-30', 'ET', [{ date: '2026-12-30', from: '09:00', to: '12:00' }] as never)).toBe(true);
  });

  it('a calendar that is closed for ever still ends', () => {
    const closed = Array.from({ length: 400 }, (_, i) => ({ date: new Date(Date.parse('2026-12-29T00:00:00Z') + i * 86_400_000).toISOString().slice(0, 10) }));
    expect(Date.parse(after('2026-12-29T09:00:00Z', 'ET', closed))).toBeLessThan(Date.parse('2027-06-01T00:00:00Z'));
  });
});
