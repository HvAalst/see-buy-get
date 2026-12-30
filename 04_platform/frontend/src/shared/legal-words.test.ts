import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { addEnglish, t } from './i18n';
import { enAdvice } from './i18n/catalogs/en.advice';
import { LEGAL_AREAS, areaWord, pointsOf } from './legalWords';

/*
 * 2026-12-30 — how a legal question is drawn, in the console and on an adviser's page: its subject in the reader's language, and its
 * numbered points on lines of their own, with not a letter of it lost.
 */
addEnglish(enAdvice);
const BOOK = JSON.parse(readFileSync('../backend/assets/legal/questions.json', 'utf8')) as { areas: Array<{ key: string; title: string }>; questions: Array<{ id: string; area: string; q: string }> };

describe('the subjects of the book', () => {
  it('each has a word of ours, and we have no word for a subject the book does not know', () => {
    expect(BOOK.questions.length).toBeGreaterThan(100);
    expect(BOOK.areas.map((a) => a.key).sort()).toEqual([...LEGAL_AREAS].sort());
    for (const a of BOOK.areas) expect(areaWord(a.key, a.title, t)).not.toMatch(/^advice\./);
    expect(BOOK.questions.filter((q) => !(LEGAL_AREAS as readonly string[]).includes(q.area)).map((q) => q.id)).toEqual([]);
  });
  it('one we have no word for yet is said as the book writes it', () => {
    expect(areaWord('drones', 'Drones', t)).toBe('Drones');
    expect(areaWord('drones', undefined, t)).toBe('drones');
  });
});

describe('a question with numbered points', () => {
  it('is taken apart at each number that follows the one before', () => {
    expect(pointsOf('Is it allowed? (1) To carry it. (2) To keep it. (3) To sell it.')).toEqual({ lead: 'Is it allowed?', points: ['(1) To carry it.', '(2) To keep it.', '(3) To sell it.'] });
    expect(pointsOf('(1) To carry it. (2) To keep it.')).toEqual({ lead: '', points: ['(1) To carry it.', '(2) To keep it.'] });
  });
  it('a number that only refers to one starts none, and one point alone is no list', () => {
    expect(pointsOf('First (1) this. (2) Does it change (1) to (3)? (3) That.').points).toEqual(['(1) this.', '(2) Does it change (1) to (3)?', '(3) That.']);
    expect(pointsOf('Only (1) this one.')).toEqual({ lead: 'Only (1) this one.', points: [] });
    expect(pointsOf('None at all.')).toEqual({ lead: 'None at all.', points: [] });
  });
  it('loses nothing of any question in the book', () => {
    const bare = (s: string) => s.replace(/\s+/g, '');
    for (const q of BOOK.questions) {
      const { lead, points } = pointsOf(q.q);
      expect(bare(lead + points.join('')), q.id).toBe(bare(q.q));
    }
    // It was read, and some of them do have points.
    expect(BOOK.questions.filter((q) => pointsOf(q.q).points.length > 1).length).toBeGreaterThan(5);
  });
});
