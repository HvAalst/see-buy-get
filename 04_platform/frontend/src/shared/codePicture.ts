import { pictureAt } from './media';

/**
 * 2026-12-26 — THE SQUARE CODE IN A PICTURE FROM THIS PHONE: a bank's or a wallet's app shows its code on the very phone that would have to
 * scan it, or saves it as a picture. It is read here and the picture goes nowhere. Tried large first, then smaller and smaller: a poster
 * photographed from far needs its dots, and the reader misses some codes that fill the picture (a square of six dots or more), which it
 * reads at three to five. Nothing found: null, and whoever asked says so.
 */
const EDGES = [1600, 1000, 600, 400, 250, 160] as const;

export async function codeInPicture(file: File): Promise<string | null> {
  const { readCanvas } = await import('./ui/zxingDetector');
  for (const canvas of await pictureAt(file, EDGES)) {
    const text = readCanvas(canvas);
    if (text) return text;
  }
  return null;
}
