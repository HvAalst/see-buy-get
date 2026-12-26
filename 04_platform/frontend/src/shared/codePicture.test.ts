import { afterEach, describe, expect, it, vi } from 'vitest';
import { codeInPicture } from './codePicture';
import * as media from './media';
import { qrMatrix } from './qr';

/*
 * 2026-12-26 — THE SQUARE CODE IN A PICTURE (codePicture.ts): a wallet's app shows its code on the very phone that would have to scan it.
 * Read here with the reader the camera uses, on pictures as a canvas holds them; the largest drawing first, and nothing found is null.
 */
const BANK = '00020101021126410014A0000006770101115802TZ5914KILIMA PARCELS6005MOSHI6304A13E';

/** A canvas holding a code, `scale` dots a square, on white — or white alone. */
function canvasOf(text: string | null, scale = 4): HTMLCanvasElement {
  const m = text ? qrMatrix(text, { ecc: 'M' }) : [];
  const size = text ? Math.round((m.length + 8) * scale) : 240;
  const data = new Uint8ClampedArray(size * size * 4).fill(255);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (!m[Math.floor(y / scale) - 4]?.[Math.floor(x / scale) - 4]) continue;
      data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3);
    }
  }
  return { width: size, height: size, getContext: () => ({ getImageData: () => ({ data, width: size, height: size }) }) } as unknown as HTMLCanvasElement;
}

describe('the square code in a picture from this phone', () => {
  afterEach(() => vi.restoreAllMocks());
  const file = { name: 'code.png' } as File;

  it('is read to the last letter, from whichever drawing of it reads first', async () => {
    const at = vi.spyOn(media, 'pictureAt').mockResolvedValue([canvasOf(BANK)]);
    expect(await codeInPicture(file)).toBe(BANK);
    // Large first: a poster photographed from far needs its dots.
    const edges = at.mock.calls[0][1];
    expect([...edges]).toEqual([...edges].sort((a, b) => b - a));
    at.mockResolvedValue([canvasOf(null), canvasOf(BANK, 4)]);
    expect(await codeInPicture(file)).toBe(BANK);
  });

  it.each([['the bank’s', BANK], ['our own link', 'https://seebuyget.com/send?track=T-D6581F1FC3']])(
    'one that fills the whole picture is read as well, though the reader misses it drawn large (%s)',
    async (_, text) => {
      // The picture as it is, 1200 dots wide with nothing but the code in it, drawn at each size asked for.
      const squares = qrMatrix(text, { ecc: 'M' }).length + 8;
      const at = vi.spyOn(media, 'pictureAt').mockImplementation(async (_file, edges) => edges.map((edge) => canvasOf(text, Math.min(edge, 1200) / squares)));
      expect(await codeInPicture(file)).toBe(text);
      expect(at).toHaveBeenCalledTimes(1);
    },
  );

  it('nothing in it: null, for the screen to say so', async () => {
    vi.spyOn(media, 'pictureAt').mockResolvedValue([canvasOf(null), canvasOf(null)]);
    expect(await codeInPicture(file)).toBeNull();
  });
});
