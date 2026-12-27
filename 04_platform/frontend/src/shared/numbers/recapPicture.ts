import { PALETTE } from '../palette';
import { BRAND_LETTERS } from '../ui/BrandMark';

/**
 * 2026-12-27 — A YEAR AS A PICTURE (analytics.html, slice 6), drawn on the phone itself: nothing is sent to make it, and it goes nowhere until
 * its owner hands it to an app of theirs. What is on it is what recapSays gives (numbers.ts): no name, no town, no money, nobody else.
 */
export interface RecapSays {
  year: string;
  total: string;
  /** What the total counts, in the owner's own words: "parcels and loads handed over". */
  what: string;
  /** At most three, each a figure and what it is. */
  facts: Array<{ value: string; label: string }>;
}

/** Four by five: shown whole by the apps people pass a picture on with. */
export const PICTURE_W = 1080;
export const PICTURE_H = 1350;
const EDGE = 90;
const WHITE = '#FFFFFF';
const FONT = "'Inter', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
const DISPLAY = `'Bricolage Grotesque Variable', ${FONT}`;

/** The words in lines that fit, two at most: the last takes what is left, and is set in smaller letters where that is too long. */
export function linesOf(words: string, width: number, widthOf: (s: string) => number, most = 2): string[] {
  const out: string[] = [];
  let line = '';
  for (const w of words.split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${w}` : w;
    if (line && widthOf(longer) > width && out.length < most - 1) {
      out.push(line);
      line = w;
    } else line = longer;
  }
  return line ? [...out, line] : out;
}

/** Draws it. Right to left for a reader of Arabic; a line too long for the picture is set in smaller letters, never cut. */
export function drawRecap(ctx: CanvasRenderingContext2D, says: RecapSays, rtl: boolean): void {
  const x = rtl ? PICTURE_W - EDGE : EDGE;
  const room = PICTURE_W - 2 * EDGE;
  const line = (words: string, y: number, size: number, weight: number, family: string, colour: string, width = room): void => {
    let s = size;
    for (ctx.font = `${weight} ${s}px ${family}`; s > 24 && ctx.measureText(words).width > width; ctx.font = `${weight} ${s}px ${family}`) s -= 4;
    ctx.fillStyle = colour;
    ctx.fillText(words, x, y);
  };
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textAlign = 'start';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.navy;
  ctx.fillRect(0, 0, PICTURE_W, PICTURE_H);

  // The tile and the name, as the top of every app has them.
  const tile = 96;
  const left = rtl ? PICTURE_W - EDGE - tile : EDGE;
  ctx.save();
  ctx.translate(left, EDGE);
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
  ctx.font = `700 52px ${DISPLAY}`;
  ctx.fillStyle = WHITE;
  ctx.fillText('SeeBuyGet', rtl ? left - 28 : left + tile + 28, EDGE + 66);

  line(says.year, 300, 68, 700, DISPLAY, PALETTE.sand);
  line(says.total, 548, 290, 800, DISPLAY, WHITE);
  ctx.font = `600 54px ${FONT}`;
  linesOf(says.what, room, (s) => ctx.measureText(s).width).forEach((w, i) => line(w, 640 + i * 66, 54, 600, FONT, WHITE));

  ctx.fillStyle = PALETTE.sand;
  ctx.fillRect(EDGE, 764, room, 3);
  says.facts.slice(0, 3).forEach((f, i) => {
    const y = 860 + i * 146;
    line(f.value, y, 54, 700, DISPLAY, WHITE);
    line(f.label, y + 52, 34, 400, FONT, WHITE);
  });
  line('seebuyget.com', PICTURE_H - 62, 34, 600, FONT, PALETTE.sand);
}

/** The picture as a file, drawn on this canvas once its letters are there. Null where this phone cannot draw one. */
export async function pictureOf(canvas: HTMLCanvasElement, says: RecapSays, rtl: boolean): Promise<Blob | null> {
  canvas.width = PICTURE_W;
  canvas.height = PICTURE_H;
  const ctx = canvas.getContext?.('2d');
  if (!ctx || typeof Path2D !== 'function') return null;
  // A face still on its way is drawn as another: wait for it, and draw without it where it does not come.
  await Promise.all([`700 52px 'Bricolage Grotesque Variable'`, `600 54px 'Inter'`].map((f) => document.fonts?.load(f).catch(() => undefined)));
  drawRecap(ctx, says, rtl);
  return new Promise((done) => canvas.toBlob((b) => done(b), 'image/png'));
}
