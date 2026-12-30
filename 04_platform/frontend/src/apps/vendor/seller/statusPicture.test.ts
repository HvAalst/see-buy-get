import { describe, expect, it, vi } from 'vitest';
import { BOTTOM, STATUS_H, STATUS_W, TOP, drawStatus, photoAt, type StatusSays } from './statusPicture';

/*
 * 2026-12-30 — THE PICTURE FOR A STATUS: the shape a status has, what must be read kept clear of what the app lays over its top and bottom, and
 * nothing cut: a long name goes over two lines, a long address in smaller letters.
 */
const says: StatusSays = { what: 'Dress with flowers', price: 'KES 1,500', points: ['Look first, then pay', 'Collect it at a shop near you'], ask: 'Order at', address: 'seebuyget.com/@hana-fashion' };

/** A canvas that writes down what is drawn on it. A letter is taken as half as wide as it is high. */
function paper() {
  const written: Array<{ words: string; x: number; y: number; size: number; direction: string; align: string }> = [];
  const pictures: number[][] = [];
  const sizeOf = (font: string) => Number(/(\d+)px/.exec(font)![1]);
  const ctx = {
    font: '10px x', direction: 'ltr', textAlign: 'start', textBaseline: '', fillStyle: '',
    measureText(s: string) { return { width: s.length * sizeOf(this.font) * 0.5 }; },
    fillText(words: string, x: number, y: number) { written.push({ words, x, y, size: sizeOf(this.font), direction: this.direction, align: this.textAlign }); },
    drawImage: (_i: unknown, ...at: number[]) => void pictures.push(at),
    fillRect: () => undefined, save: () => undefined, restore: () => undefined, translate: () => undefined, scale: () => undefined, fill: () => undefined, beginPath: () => undefined, rect: () => undefined, clip: () => undefined,
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, written, pictures };
}
vi.stubGlobal('Path2D', class {});

describe('a picture for a status', () => {
  it('is the shape of a status, and what must be read stands clear of its top and bottom', () => {
    expect([STATUS_W, STATUS_H]).toEqual([1080, 1920]);
    for (const what of [says.what, 'A long blue evening dress with flowers and a belt, never worn, for a wedding']) {
      const p = paper();
      drawStatus(p.ctx, { ...says, what }, null, false);
      const read = p.written.filter((w) => w.words !== 'SeeBuyGet');
      expect(read.map((w) => w.words).join(' ')).toBe([what, says.price, ...says.points, says.ask, says.address].join(' '));
      for (const w of read) {
        expect(w.y - w.size, w.words).toBeGreaterThan(TOP);
        expect(w.y, w.words).toBeLessThan(BOTTOM);
        expect(w.words.length * w.size * 0.5, w.words).toBeLessThanOrEqual(STATUS_W - 160);
      }
    }
  });

  it('reads from the right in Arabic, with the address in its own order on that side', () => {
    const p = paper();
    drawStatus(p.ctx, says, null, true);
    const of = (words: string) => p.written.find((w) => w.words === words)!;
    expect(of(says.price)).toMatchObject({ direction: 'rtl', align: 'start', x: STATUS_W - 80 });
    expect(of(says.address)).toMatchObject({ direction: 'ltr', align: 'right', x: STATUS_W - 80 });
  });

  it('the photo fills its part; one that is far too tall or wide is shown nearly whole', () => {
    const fills = (w: number, h: number) => { const at = photoAt(w, h); return at.w >= STATUS_W - 1 && at.h >= 999; };
    expect([fills(1200, 1600), fills(1600, 1200), fills(1000, 1000)]).toEqual([true, true, true]);
    expect([fills(900, 1900), fills(2400, 900)]).toEqual([false, false]);
    for (const [w, h] of [[900, 1900], [2400, 900], [1200, 1600]]) {
      const at = photoAt(w!, h!);
      expect(at.w / at.h).toBeCloseTo(w! / h!, 5);
      expect(at.x + at.w / 2).toBeCloseTo(STATUS_W / 2, 5);
    }
  });
});
