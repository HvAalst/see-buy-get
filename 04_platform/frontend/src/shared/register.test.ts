import { describe, expect, it } from 'vitest';
import { hasNextPage, hasPrevPage, pageSpan, toggleAll, toggleId } from './register';

describe('register helpers (R1)', () => {
  // 2026-12-08 — numbers only: the Pager says them in the reader's language (Pager.test.tsx).
  describe('pageSpan', () => {
    it('the 1-indexed human range', () => {
      expect(pageSpan(0, 20, 143)).toEqual({ start: 1, end: 20, total: 143 });
      expect(pageSpan(20, 20, 143)).toEqual({ start: 21, end: 40, total: 143 });
      expect(pageSpan(140, 20, 143)).toEqual({ start: 141, end: 143, total: 143 }); // last partial page
      expect(pageSpan(0, 20, 5)).toEqual({ start: 1, end: 5, total: 5 }); // single short page
    });
    it('handles empty + past-the-end', () => {
      expect(pageSpan(0, 20, 0)).toBeNull();
      expect(pageSpan(200, 20, 143)).toEqual({ start: 143, end: 143, total: 143 }); // offset past the end clamps to the last item
    });
  });

  describe('paging predicates', () => {
    it('prev/next', () => {
      expect(hasPrevPage(0)).toBe(false);
      expect(hasPrevPage(20)).toBe(true);
      expect(hasNextPage(0, 20, 143)).toBe(true);
      expect(hasNextPage(140, 20, 143)).toBe(false);
      expect(hasNextPage(0, 20, 20)).toBe(false); // exactly one full page
    });
  });

  describe('selection', () => {
    it('toggleId adds/removes immutably', () => {
      const a = toggleId(new Set(), 'x');
      expect([...a]).toEqual(['x']);
      const b = toggleId(a, 'x');
      expect([...b]).toEqual([]);
      expect([...a]).toEqual(['x']); // original untouched
    });
    it('toggleAll selects all visible, then clears them', () => {
      const visible = ['a', 'b', 'c'];
      const all = toggleAll(new Set(['z']), visible);
      expect([...all].sort()).toEqual(['a', 'b', 'c', 'z']); // adds visible, keeps others
      const cleared = toggleAll(all, visible);
      expect([...cleared]).toEqual(['z']); // removes visible, keeps others
    });
  });
});
