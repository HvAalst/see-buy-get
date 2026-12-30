import { qrMatrix } from '../qr';

/**
 * 2026-12-30 — A PAYMENT CODE AS A PICTURE FILE, drawn on the phone itself: a buyer cannot hold their camera over their own screen, and a payment
 * app reads a code out of a picture. Black on white with the white edge a reader needs, whole pixels to a square, large enough to be read back.
 * Null where this phone cannot draw one, or the code is too long to be drawn.
 */
const EDGE = 4;
const ABOUT = 900;

export function qrPicture(value: string): Promise<Blob | null> {
  try {
    const m = qrMatrix(value, { ecc: 'M' });
    const cells = m.length + EDGE * 2;
    const cell = Math.max(4, Math.round(ABOUT / cells));
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = cells * cell;
    const ctx = canvas.getContext('2d');
    if (!ctx) return Promise.resolve(null);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#000000';
    m.forEach((row, y) => row.forEach((dark, x) => dark && ctx.fillRect((x + EDGE) * cell, (y + EDGE) * cell, cell, cell)));
    return new Promise((done) => canvas.toBlob((b) => done(b), 'image/png'));
  } catch {
    return Promise.resolve(null);
  }
}
