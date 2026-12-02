import { describe, expect, it } from 'vitest';
import { clockStamp, outsideVisitHours } from './visitHours';

/*
 * 2026-12-02 — a visit announced for a time the yard is shut is said before it is sent, and never refused: the hours
 * are the yard's own claim. Not knowing is not the same as closed.
 */
describe('a time judged against the hours a place gave', () => {
  const yard = { visitDays: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'], visitFrom: '08:00', visitTo: '17:00', visitHoursByDay: { sat: { from: '09:00', to: '12:00' } }, closedDates: [{ date: '2026-12-25' }, { date: '2026-12-24', from: '08:00', to: '11:00' }, { date: '2026-12-27', from: '10:00', to: '12:00' }] };

  it('says nothing for a time inside the hours, and gives the window for one before or after them', () => {
    expect(outsideVisitHours(yard, '2026-12-04T09:30')).toBeNull();
    expect(outsideVisitHours(yard, '2026-12-04T08:00')).toBeNull();
    expect(outsideVisitHours(yard, '2026-12-04T16:59')).toBeNull();
    // At closing time itself the gate is shut.
    expect(outsideVisitHours(yard, '2026-12-04T17:00')).toEqual({ from: '08:00', to: '17:00' });
    expect(outsideVisitHours(yard, '2026-12-04T07:59')).toEqual({ from: '08:00', to: '17:00' });
  });

  it('keeps a day’s own hours, and a day it receives nobody is closed — Sunday first in the week', () => {
    expect(outsideVisitHours(yard, '2026-12-05T10:00')).toBeNull();
    expect(outsideVisitHours(yard, '2026-12-05T14:00')).toEqual({ from: '09:00', to: '12:00' });
    expect(outsideVisitHours(yard, '2026-12-06T10:00')).toEqual({ closed: true });
  });

  it('a date it said it is closed is closed; a date with shorter hours keeps them, also on a day it does not usually open', () => {
    expect(outsideVisitHours(yard, '2026-12-25T10:00')).toEqual({ closed: true });
    expect(outsideVisitHours(yard, '2026-12-24T10:00')).toBeNull();
    expect(outsideVisitHours(yard, '2026-12-24T14:00')).toEqual({ from: '08:00', to: '11:00' });
    // The 27th is a Sunday, opened specially.
    expect(outsideVisitHours(yard, '2026-12-27T10:30')).toBeNull();
  });

  it('where the place said nothing to judge by, nothing is said: not knowing is not closed', () => {
    expect(outsideVisitHours(undefined, '2026-12-04T03:00')).toBeNull();
    expect(outsideVisitHours({}, '2026-12-04T03:00')).toBeNull();
    expect(outsideVisitHours({ visitDays: ['mon'] }, '2026-12-07T03:00')).toBeNull();
    expect(outsideVisitHours({ visitDays: ['mon'] }, '2026-12-08T03:00')).toEqual({ closed: true });
    expect(outsideVisitHours(yard, '')).toBeNull();
    expect(outsideVisitHours(yard, 'tomorrow')).toBeNull();
  });

  it('a moment is read on the reader’s own clock, and a moment that is none reads as nothing', () => {
    expect(clockStamp(new Date(2026, 11, 4, 23, 30).toISOString())).toBe('2026-12-04T23:30');
    expect(clockStamp(new Date(2026, 0, 5, 0, 5).toISOString())).toBe('2026-01-05T00:05');
    expect(clockStamp('soon')).toBe('');
  });
});
