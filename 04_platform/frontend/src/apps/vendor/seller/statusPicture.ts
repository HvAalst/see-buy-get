import { linesOf } from '../../../shared/numbers/recapPicture';
import { PALETTE } from '../../../shared/palette';
import { BRAND_LETTERS } from '../../../shared/ui/BrandMark';

/**
 * 2026-12-30 — WHAT SOMEBODY SELLS, AS A PICTURE THAT FILLS A STATUS (the owner: "it would be great if it would fit the format of the WhatsApp
 * status"). Drawn on the phone itself from the seller's own photo: nothing is sent to make it, and it goes nowhere until they hand it to an app
 * of theirs.
 *
 * A status is 1080 by 1920. The app lays the seller's own name over the top of it and the answer box over the bottom, so whatever must be read
 * stands between TOP and BOTTOM: above that is photo, below it only our name.
 */
export interface StatusSays {
  what: string;
  price: string;
  /** "Look first, then pay", where the buyer does; and where it is collected. */
  points: string[];
  /** "Order at", and the address in letters: a picture cannot be tapped. */
  ask: string;
  address: string;
}

export const STATUS_W = 1080;
export const STATUS_H = 1920;
export const TOP = 250;
export const BOTTOM = 1620;
const PHOTO_H = 1000;
const EDGE = 80;
const WHITE = '#FFFFFF';
const FONT = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const DISPLAY = `'Bricolage Grotesque Variable', ${FONT}`;

/** Where a photo is drawn: it fills its part, unless more than a third of it would fall outside; then it is shown whole, a little enlarged. */
export function photoAt(w: number, h: number): { x: number; y: number; w: number; h: number } {
  const fill = Math.max(STATUS_W / w, PHOTO_H / h);
  const whole = Math.min(STATUS_W / w, PHOTO_H / h);
  const lost = 1 - (STATUS_W * PHOTO_H) / (w * fill * (h * fill));
  const scale = lost > 1 / 3 ? whole * 1.15 : fill;
  return { x: (STATUS_W - w * scale) / 2, y: (PHOTO_H - h * scale) / 2, w: w * scale, h: h * scale };
}

export interface StatusPhoto {
  image: CanvasImageSource;
  width: number;
  height: number;
}

/** Draws it. Right to left for a reader of Arabic; a line too long is set in smaller letters, never cut. */
export function drawStatus(ctx: CanvasRenderingContext2D, says: StatusSays, photo: StatusPhoto | null, rtl: boolean): void {
  const room = STATUS_W - 2 * EDGE;
  const line = (words: string, y: number, size: number, weight: number, family: string, colour: string, ltr = false): void => {
    let s = size;
    for (ctx.font = `${weight} ${s}px ${family}`; s > 24 && ctx.measureText(words).width > room; ctx.font = `${weight} ${s}px ${family}`) s -= 2;
    ctx.fillStyle = colour;
    // An address keeps its own order inside a page that is read from the right, and stands on that side of it.
    ctx.direction = rtl && !ltr ? 'rtl' : 'ltr';
    ctx.textAlign = rtl && ltr ? 'right' : 'start';
    ctx.fillText(words, rtl ? STATUS_W - EDGE : EDGE, y);
  };
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.navy;
  ctx.fillRect(0, 0, STATUS_W, STATUS_H);
  if (photo) {
    const at = photoAt(photo.width, photo.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, STATUS_W, PHOTO_H);
    ctx.clip();
    ctx.drawImage(photo.image, at.x, at.y, at.w, at.h);
    ctx.restore();
  }

  let y = PHOTO_H + 100;
  ctx.font = `700 72px ${DISPLAY}`;
  linesOf(says.what, room, (s) => ctx.measureText(s).width).forEach((w, i) => {
    if (i) y += 80;
    line(w, y, 72, 700, DISPLAY, WHITE);
  });
  y += 112;
  line(says.price, y, 96, 800, DISPLAY, PALETTE.sand);
  y += 24;
  says.points.slice(0, 2).forEach((p) => {
    y += 52;
    line(p, y, 38, 600, FONT, WHITE);
  });
  y += 76;
  line(says.ask, y, 34, 400, FONT, WHITE);
  y += 58;
  line(says.address, y, 50, 700, FONT, WHITE, true);

  // Our own tile and name, under what must be read: an app may lay its answer box over it.
  const tile = 72;
  const left = rtl ? STATUS_W - EDGE - tile : EDGE;
  const at = BOTTOM + 50;
  ctx.save();
  ctx.translate(left, at);
  ctx.scale(tile / 100, tile / 100);
  ctx.fillStyle = PALETTE.org;
  ctx.fill(new Path2D('M20 0H80Q100 0 100 20V80Q100 100 80 100H20Q0 100 0 80V20Q0 0 20 0Z'));
  for (const l of BRAND_LETTERS) {
    ctx.save();
    ctx.translate(l.x, l.y);
    ctx.scale(l.scale, -l.scale);
    ctx.fillStyle = l.fill;
    ctx.fill(new Path2D(l.d));
    ctx.restore();
  }
  ctx.restore();
  ctx.direction = 'ltr';
  ctx.textAlign = rtl ? 'right' : 'left';
  ctx.font = `700 42px ${DISPLAY}`;
  ctx.fillStyle = WHITE;
  ctx.fillText('SeeBuyGet', rtl ? left - 22 : left + tile + 22, at + 51);
}

/** The seller's photo, ready to be drawn; null where this phone cannot read it: the picture is then made without. */
function photoOf(blob: Blob): Promise<StatusPhoto | null> {
  return new Promise((done) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    const end = (p: StatusPhoto | null) => {
      URL.revokeObjectURL(url);
      done(p);
    };
    img.onload = () => end(img.naturalWidth && img.naturalHeight ? { image: img, width: img.naturalWidth, height: img.naturalHeight } : null);
    img.onerror = () => end(null);
    img.src = url;
  });
}

/** The picture as a file, or null where this phone cannot draw one. */
export async function statusPicture(says: StatusSays, photo: Blob | null, rtl: boolean): Promise<Blob | null> {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = STATUS_W;
    canvas.height = STATUS_H;
    const ctx = canvas.getContext?.('2d');
    if (!ctx || typeof Path2D !== 'function') return null;
    // A face still on its way is drawn as another: wait for it, and draw without it where it does not come.
    const [drawn] = await Promise.all([photo ? photoOf(photo) : null, ...[`700 72px 'Bricolage Grotesque Variable'`, `600 38px 'Inter'`].map((f) => document.fonts?.load(f).catch(() => undefined))]);
    drawStatus(ctx, says, drawn as StatusPhoto | null, rtl);
    // A photo: as a JPEG it is a tenth of what it is as a PNG, and that is what goes over somebody's data.
    return await new Promise((done) => canvas.toBlob((b) => done(b), 'image/jpeg', 0.9));
  } catch {
    return null;
  }
}
