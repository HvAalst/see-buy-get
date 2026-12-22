/**
 * PWA icon generator — the SeeBuyGet app family.
 *
 * ONE identity, SEVEN distinguishable apps. Every icon is the brand tile's field — Bright Orange,
 * the same corner radius — and they differ by a glyph in the ink. A shop owner, a driver and an
 * operator can have several of these installed at once, so identical icons would be unusable; a
 * different colour each would not be a brand. The field says who we are, the glyph says which app.
 * Since 2026-12-22 the launcher sizes also carry the word: the glyph stands on "seebuyget", "buy" in navy (see the
 * wordmark section). The tab favicons keep the glyph alone.
 *
 * `home` is the exception and it is the rule that makes the family legible: that app IS SeeBuyGet's
 * front door, so it carries the actual tile art from brand/png, resampled here rather than redrawn.
 *
 * Written with nothing but node:zlib — no canvas, no sharp, no network, so the repo builds on a
 * clean checkout. That constraint came with the original placeholder generator and is worth keeping:
 * an asset pipeline that needs a native module is an asset pipeline that breaks on somebody's laptop.
 *
 *   node scripts/gen-icons.mjs            # all seven
 *   node scripts/gen-icons.mjs agent mdp  # a subset
 *   node scripts/gen-icons.mjs --to <dir> # a look first: every app's icons in <dir>/<app>, the apps untouched
 */
import { deflateSync, inflateSync } from 'node:zlib';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
/** The identity's own art, three directories up from the frontend — the same masters the
 *  illustrations are synced from. Read, never written. */
const BRAND_TILE = resolve(ROOT, '../../brand/png/tile-512w.png');

// brand/README.md. The field is Bright Orange and the glyph is white — the identity's own pairing,
// and the only one with enough contrast to survive being 48 px on a launcher in daylight. Navy on
// orange is the identity's other pairing and it is deliberately NOT used here: it is beautiful at
// wordmark size and turns to mud at icon size.
const ORANGE = [0xfb, 0x62, 0x00];
const WHITE = [0xff, 0xff, 0xff];
const NAVY = [0x00, 0x09, 0x63];
/** The wordmark's letters, outlined in the brand's own SVG. Read, never written. */
const BRAND_WORDMARK = resolve(ROOT, '../../brand/svg/wordmark.svg');

/* ------------------------------------------------------------------ PNG ---- */

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** @param {number} size @param {Uint8Array} rgb size*size*3 */
function encodePng(size, rgb) {
  const stride = size * 3;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(rgb.buffer, rgb.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type: truecolour
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Decode an 8-bit RGBA, non-interlaced PNG to flat RGBA bytes.
 *
 * Deliberately narrow: it refuses anything else rather than guessing, because the only input it will
 * ever be handed is the brand tile, and a decoder that silently mis-reads a format produces a subtly
 * wrong icon instead of an error. If the brand pack ever ships a different encoding, this should stop.
 */
function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const [depth, colour, , , interlace] = [buf[24], buf[25], buf[26], buf[27], buf[28]];
  if (depth !== 8 || colour !== 6 || interlace !== 0) {
    throw new Error(`unsupported PNG (depth ${depth}, colour type ${colour}, interlace ${interlace}) — expected 8-bit RGBA, non-interlaced`);
  }
  if (width !== height) throw new Error('the tile must be square');

  const idat = [];
  for (let off = 8; off < buf.length; ) {
    const len = buf.readUInt32BE(off);
    const type = buf.toString('ascii', off + 4, off + 8);
    if (type === 'IDAT') idat.push(buf.subarray(off + 8, off + 8 + len));
    off += 12 + len;
    if (type === 'IEND') break;
  }
  const raw = inflateSync(Buffer.concat(idat));

  // Un-filter. All five PNG filter types, applied per scanline against the reconstructed line above.
  const bpp = 4;
  const stride = width * bpp;
  const out = new Uint8Array(width * height * bpp);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride);
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? out[y * stride + i - bpp] : 0; // left
      const b = y > 0 ? out[(y - 1) * stride + i] : 0; // up
      const c = y > 0 && i >= bpp ? out[(y - 1) * stride + i - bpp] : 0; // up-left
      let v = line[i];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (filter !== 0) throw new Error(`unknown PNG filter ${filter}`);
      out[y * stride + i] = v & 0xff;
    }
  }
  return { size: width, rgba: out };
}

/**
 * Area-average resample. Correct for DOWNscaling, which is the only direction here — the masters are
 * 512 and every target is smaller. Nearest-neighbour would alias the letterforms into gravel at 48 px,
 * which is the size that matters most and the one nobody checks.
 */
function resample(rgba, from, to) {
  const out = new Uint8Array(to * to * 4);
  const ratio = from / to;
  for (let y = 0; y < to; y++) {
    const y0 = Math.floor(y * ratio);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * ratio));
    for (let x = 0; x < to; x++) {
      const x0 = Math.floor(x * ratio);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * ratio));
      const acc = [0, 0, 0, 0];
      let n = 0;
      for (let sy = y0; sy < y1; sy++) {
        for (let sx = x0; sx < x1; sx++) {
          const i = (sy * from + sx) * 4;
          for (let c = 0; c < 4; c++) acc[c] += rgba[i + c];
          n++;
        }
      }
      const o = (y * to + x) * 4;
      for (let c = 0; c < 4; c++) out[o + c] = Math.round(acc[c] / n);
    }
  }
  return out;
}

/* -------------------------------------------------------------- wordmark ---- */
// 2026-12-22 — the owner: the icons are only a picture; "seebuyget" should be in them, in a creative way. The picture
// stands on the word, and the word is the brand's two-tone cut turned for an orange field: "see" and "get" in white,
// "buy" in navy (the two-tone logo sets "buy" apart in orange on light ground). Launcher sizes only: below 110 px wide
// the brand drops the wordmark (brand/README.md), so the tab favicons keep the picture alone.

/**
 * The wordmark's letters as polygons, from brand/svg/wordmark.svg. Its paths are font outlines in absolute M L H V Q Z
 * only; anything else stops the run rather than drawing a wrong letter. Curves are cut into 12 straight pieces.
 */
function readWordmark(svg) {
  const base = Number(svg.match(/<g transform="translate\(0,([\d.]+)\)">/)?.[1]);
  if (!Number.isFinite(base)) throw new Error('wordmark.svg: no baseline group');
  const letters = [];
  for (const m of svg.matchAll(/<path[^>]*transform="translate\(([\d.]+),([\d.]+)\) scale\(([\d.]+),(-?[\d.]+)\)" d="([^"]+)"/g)) {
    const [tx, ty, sx, sy] = [m[1], m[2], m[3], m[4]].map(Number);
    const at = (x, y) => [tx + x * sx, base + ty + y * sy];
    const toks = m[5].match(/[A-Za-z]|-?[\d.]+/g);
    const contours = [];
    let cur = null;
    let x = 0;
    let y = 0;
    let cmd = '';
    for (let i = 0; i < toks.length; ) {
      if (/[A-Za-z]/.test(toks[i])) {
        cmd = toks[i++];
        if (!'MLHVQZ'.includes(cmd)) throw new Error(`wordmark.svg: path command ${cmd} is not read here`);
        if (cmd === 'Z') { cur = null; continue; }
      }
      const n = () => Number(toks[i++]);
      if (cmd === 'M') { x = n(); y = n(); cur = [at(x, y)]; contours.push(cur); cmd = 'L'; }
      else if (cmd === 'L') { x = n(); y = n(); cur.push(at(x, y)); }
      else if (cmd === 'H') { x = n(); cur.push(at(x, y)); }
      else if (cmd === 'V') { y = n(); cur.push(at(x, y)); }
      else if (cmd === 'Q') {
        const [cx, cy, ex, ey] = [n(), n(), n(), n()];
        for (let k = 1; k <= 12; k++) {
          const t = k / 12;
          cur.push(at((1 - t) ** 2 * x + 2 * (1 - t) * t * cx + t * t * ex, (1 - t) ** 2 * y + 2 * (1 - t) * t * cy + t * t * ey));
        }
        x = ex;
        y = ey;
      } else throw new Error(`wordmark.svg: a number after ${cmd}`);
    }
    letters.push(contours);
  }
  if (letters.length !== 9) throw new Error(`wordmark.svg: ${letters.length} letters, expected the nine of seebuyget`);
  return letters;
}

/**
 * Some letters filled (non-zero, as fonts are) into a bitmap, `res` samples across the ink, and a shape that looks a
 * point up in it. The shape takes the icon's own 0..1 box: the ink is set `width` wide, centred, its top at `top`.
 */
function wordShape(contours, ink, res, width, top) {
  const [x0, y0, x1, y1] = ink;
  const rows = Math.ceil((res * (y1 - y0)) / (x1 - x0));
  const bits = new Uint8Array(res * rows);
  const edges = contours.flatMap((c) => c.map((p, i) => [p, c[(i + 1) % c.length]]));
  for (let r = 0; r < rows; r++) {
    const sy = y0 + ((r + 0.5) / rows) * (y1 - y0);
    const hits = [];
    for (const [[ax, ay], [bx, by]] of edges) {
      if (ay <= sy && by > sy) hits.push([ax + ((sy - ay) / (by - ay)) * (bx - ax), 1]);
      else if (by <= sy && ay > sy) hits.push([ax + ((sy - ay) / (by - ay)) * (bx - ax), -1]);
    }
    hits.sort((a, b) => a[0] - b[0]);
    let wind = 0;
    for (let k = 0; k < hits.length - 1; k++) {
      wind += hits[k][1];
      if (!wind) continue;
      const from = Math.max(0, Math.ceil(((hits[k][0] - x0) / (x1 - x0)) * res - 0.5));
      const to = Math.min(res - 1, Math.floor(((hits[k + 1][0] - x0) / (x1 - x0)) * res - 0.5));
      for (let c = from; c <= to; c++) bits[r * res + c] = 1;
    }
  }
  const left = (1 - width) / 2;
  const height = (width * (y1 - y0)) / (x1 - x0);
  return (u, v) => {
    const c = Math.floor(((u - left) / width) * res);
    const r = Math.floor(((v - top) / height) * rows);
    return c >= 0 && c < res && r >= 0 && r < rows && bits[r * res + c] === 1;
  };
}

/** The word in two inks, laid out `width` wide with its top at `top`: [white part, navy part]. */
function wordmark(letters, width, top) {
  const all = letters.flat(2);
  const ink = [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))];
  const BUY = [3, 4, 5];
  return [
    wordShape(letters.filter((_, i) => !BUY.includes(i)).flat(), ink, 2400, width, top),
    wordShape(letters.filter((_, i) => BUY.includes(i)).flat(), ink, 2400, width, top),
  ];
}

/* ---------------------------------------------------------------- shapes ---- */
// Every glyph is a list of primitives in a normalised 0..1 box. `inside(x, y)` is
// sampled 4x4 per pixel, so edges anti-alias by coverage instead of stair-stepping.

const roundRect = (x0, y0, x1, y1, r) => (x, y) => {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
};

const disc = (cx, cy, r) => (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r;

/** Isosceles triangle, apex up. */
const triangle = (cx, apexY, baseY, halfW) => (x, y) => {
  if (y < apexY || y > baseY) return false;
  const t = (y - apexY) / (baseY - apexY);
  return Math.abs(x - cx) <= halfW * t;
};

const union =
  (...parts) =>
  (x, y) =>
    parts.some((p) => p(x, y));

/* ------------------------------------------------------------------ apps ---- */

/** Some shapes with others cut out of them — the field shows through the cut, so a detail costs no second colour. */
const minus =
  (shape, ...cuts) =>
  (x, y) =>
    shape(x, y) && !cuts.some((c) => c(x, y));

/** Only the part of a shape inside a box. */
const clip = (shape, x0, y0, x1, y1) => (x, y) => x >= x0 && x <= x1 && y >= y0 && y <= y1 && shape(x, y);

/** A line with round ends, `w` thick. */
const capsule = (x0, y0, x1, y1, w) => (x, y) => {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return (x0 + t * dx - x) ** 2 + (y0 + t * dy - y) ** 2 <= (w / 2) ** 2;
};

/** The band between two circles. */
const ring = (cx, cy, r0, r1) => (x, y) => {
  const d = (x - cx) ** 2 + (y - cy) ** 2;
  return d >= r0 * r0 && d <= r1 * r1;
};

/** Any straight-sided shape, by its corners in order (even-odd). */
const polygon = (pts) => (x, y) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

/**
 * A delivery truck, side on, in the box (ox, oy) to (ox + s, oy + s): the load box, the cab with its window, two wheels
 * with the field around them so they read as wheels and not as a blob.
 */
function truck(ox, oy, s) {
  const X = (v) => ox + v * s;
  const Y = (v) => oy + v * s;
  const body = union(
    roundRect(X(0), Y(0.2), X(0.6), Y(0.7), 0.04 * s),
    polygon([
      [X(0.63), Y(0.34)],
      [X(0.83), Y(0.34)],
      [X(1), Y(0.53)],
      [X(1), Y(0.7)],
      [X(0.63), Y(0.7)],
    ]),
  );
  const window = polygon([
    [X(0.68), Y(0.4)],
    [X(0.81), Y(0.4)],
    [X(0.92), Y(0.52)],
    [X(0.68), Y(0.52)],
  ]);
  const wheel = (cx) => disc(X(cx), Y(0.74), 0.105 * s);
  const wheelRoom = (cx) => disc(X(cx), Y(0.74), 0.15 * s);
  return union(minus(body, window, wheelRoom(0.24), wheelRoom(0.8)), wheel(0.24), wheel(0.8));
}

const GLYPHS = {
  // 2026-11-04 — a picture each, so six of them side by side on a phone are six different things.
  // The Shop: a shopfront — a scalloped awning over two windows and a door.
  agent: union(
    roundRect(0.06, 0.12, 0.94, 0.3, 0.05),
    ...[0.17, 0.39, 0.61, 0.83].map((cx) => clip(disc(cx, 0.3, 0.11), 0, 0.3, 1, 1)),
    minus(roundRect(0.13, 0.48, 0.87, 0.9, 0.04), roundRect(0.21, 0.57, 0.36, 0.71, 0.025), roundRect(0.64, 0.57, 0.79, 0.71, 0.025), roundRect(0.43, 0.6, 0.57, 0.91, 0.025)),
  ),
  // The Driver: a delivery truck.
  driver: truck(0, 0.03, 1),
  // Send: a parcel on its way — taped, with the lines of its going behind it.
  genesis: union(
    minus(roundRect(0.34, 0.24, 0.94, 0.84, 0.06), roundRect(0.6, 0.24, 0.68, 0.48, 0)),
    capsule(0.08, 0.4, 0.24, 0.4, 0.075),
    capsule(0.02, 0.54, 0.24, 0.54, 0.075),
    capsule(0.12, 0.68, 0.24, 0.68, 0.075),
  ),
  // The Fleet: more than one truck.
  fleet: union(truck(0, -0.05, 0.6), truck(0.4, 0.39, 0.6)),
  // The Hub: a hub and its spokes — bags come in from every side and go out again.
  mdp: (() => {
    const ends = Array.from({ length: 6 }, (_, i) => {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      return [0.5 + 0.36 * Math.cos(a), 0.5 + 0.36 * Math.sin(a)];
    });
    return union(disc(0.5, 0.5, 0.15), ...ends.map(([x, y]) => disc(x, y, 0.095)), ...ends.map(([x, y]) => capsule(0.5, 0.5, x, y, 0.065)));
  })(),
  // The Store: a shopping bag — somebody who sells online.
  vendor: union(roundRect(0.14, 0.36, 0.86, 0.92, 0.07), clip(ring(0.5, 0.36, 0.14, 0.215), 0, 0, 1, 0.36)),
  // Business: a business card — a face, a name and two lines.
  business: minus(
    roundRect(0.03, 0.2, 0.97, 0.8, 0.07),
    disc(0.26, 0.42, 0.085),
    clip(disc(0.26, 0.7, 0.155), 0, 0, 1, 0.7),
    capsule(0.5, 0.37, 0.85, 0.37, 0.075),
    capsule(0.5, 0.51, 0.79, 0.51, 0.055),
    capsule(0.5, 0.63, 0.7, 0.63, 0.055),
  ),
  // 2026-11-20 — The Partner: two rings linked — a company that carries for the network, and the network it carries for.
  partner: union(ring(0.33, 0.5, 0.16, 0.27), ring(0.67, 0.5, 0.16, 0.27)),
  // The console (installed on a computer for its notices since 2026-12-05): a desk with a screen.
  tower: union(
    roundRect(0.3, 0.12, 0.7, 0.3, 0.06),
    roundRect(0.43, 0.3, 0.57, 0.76, 0.05),
    roundRect(0.16, 0.76, 0.84, 0.88, 0.06),
  ),
};

/*
 * Every app installs now, and gets all six. The operator console was a tab only, its two favicons and nothing else; since
 * 2026-12-05 it installs on a computer for its notices (AppSpec.installable 'notices' in vite.config.ts), and its manifest
 * and its notices use the launcher icons too.
 */

/** `home` is the network's own front door, so it wears the real mark rather than a glyph. */
const BRAND_APPS = ['home'];

/**
 * Emitted per app.
 *
 * `scale` is the fraction of the canvas the mark occupies. The maskable variants are much smaller
 * because Android may crop a maskable icon to any shape, down to a circle inscribed in the middle
 * 80% — anything outside that can be cut. The tile art needs a tighter safe zone than a glyph does,
 * because a clipped letterform reads as a mistake where a clipped bar just reads as a bar.
 */
/**
 * A launcher icon with the word: the picture in a box (`box`: left, top, side) and the word `width` wide, its top at
 * `top`. The maskable one keeps all of it inside the circle Android may cut it to (radius 0.4 about the middle).
 */
const ON_WORD = { box: [0.25, 0.12, 0.5], word: { width: 0.76, top: 0.68 } };
const ON_WORD_MASKABLE = { box: [0.32, 0.19, 0.36], word: { width: 0.56, top: 0.6 } };

const VARIANTS = [
  { file: 'icon-192.png', size: 192, ...ON_WORD },
  { file: 'icon-512.png', size: 512, ...ON_WORD },
  { file: 'icon-512-maskable.png', size: 512, ...ON_WORD_MASKABLE },
  { file: 'apple-touch-icon.png', size: 180, ...ON_WORD },
  // Rendered at tab size rather than left to the browser to shrink a 192 down to 16: a downscaled
  // launcher icon is the standard way a careful app ends up with a smudge in the tab strip. The glyph
  // is given more of the canvas here — at 32 px the surrounding field is just wasted pixels.
  { file: 'favicon-48.png', size: 48, scale: 0.72, brandScale: 1 },
  { file: 'favicon-32.png', size: 32, scale: 0.76, brandScale: 1 },
];

const SS = 4; // supersamples per axis

/** The brand field alone. */
function field(size) {
  const rgb = new Uint8Array(size * size * 3);
  for (let i = 0; i < size * size; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = ORANGE[c];
  return rgb;
}

/** A shape in the icon's own 0..1 box painted in one ink, its edges by coverage. */
function paint(rgb, size, shape, ink) {
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) if (shape((x + (sx + 0.5) / SS) / size, (y + (sy + 0.5) / SS) / size)) hits++;
      }
      if (!hits) continue;
      const a = hits / (SS * SS);
      const i = (y * size + x) * 3;
      for (let c = 0; c < 3; c++) rgb[i + c] = Math.round(rgb[i + c] + (ink[c] - rgb[i + c]) * a);
    }
  }
  return rgb;
}

/** A glyph set in a square box (left, top, side) of the icon. */
const inBox = (glyph, [bx, by, bs]) => (u, v) => {
  const a = (u - bx) / bs;
  const b = (v - by) / bs;
  return a >= 0 && a <= 1 && b >= 0 && b <= 1 && glyph(a, b);
};

/** A glyph in white on the brand field, centred, `scale` of the icon. */
function drawGlyph(size, glyph, scale) {
  const off = (1 - scale) / 2;
  return paint(field(size), size, inBox(glyph, [off, off, scale]), WHITE);
}

/**
 * The real tile, composited onto the brand field.
 *
 * At `brandScale` 1 the tile fills the canvas and the field never shows — which is right for a
 * launcher icon, because the tile IS a rounded square. Below 1 it is inset and the field surrounds
 * it in the same orange, so the mark sits safely inside any mask with no visible seam.
 */
function drawBrand(size, tile, brandScale, box) {
  const inner = Math.max(1, Math.round(size * (box ? box[2] : brandScale)));
  const art = resample(tile.rgba, tile.size, inner);
  const padX = box ? Math.round(box[0] * size) : Math.round((size - inner) / 2);
  const padY = box ? Math.round(box[1] * size) : Math.round((size - inner) / 2);
  const rgb = field(size);
  for (let y = 0; y < inner; y++) {
    for (let x = 0; x < inner; x++) {
      const s = (y * inner + x) * 4;
      const a = art[s + 3] / 255; // the tile's own rounded corners are transparent — respect them
      const d = ((y + padY) * size + (x + padX)) * 3;
      for (let c = 0; c < 3; c++) rgb[d + c] = Math.round(rgb[d + c] * (1 - a) + art[s + c] * a);
    }
  }
  return rgb;
}

/** A launcher icon: the picture (or, for home, the tile) standing on the word. */
function drawOnWord(size, app, v, tile, letters) {
  const rgb = BRAND_APPS.includes(app) ? drawBrand(size, tile, 0, v.box) : paint(field(size), size, inBox(GLYPHS[app], v.box), WHITE);
  const [light, buy] = wordmark(letters, v.word.width, v.word.top);
  paint(rgb, size, light, WHITE);
  return paint(rgb, size, buy, NAVY);
}

const all = [...Object.keys(GLYPHS), ...BRAND_APPS].sort();
const wanted = process.argv.slice(2).filter((a, i, args) => !a.startsWith('--') && args[i - 1] !== '--to');
const unknown = wanted.filter((w) => !all.includes(w));
if (unknown.length) {
  console.error(`unknown app(s): ${unknown.join(', ')} — have: ${all.join(', ')}`);
  process.exit(1);
}
const apps = wanted.length ? wanted : all;

const tile = decodePng(readFileSync(BRAND_TILE));
const letters = readWordmark(readFileSync(BRAND_WORDMARK, 'utf8'));
// A look at the layouts without touching the apps: `--to <dir>` writes every app's icons there, one folder each.
const toAt = process.argv.indexOf('--to');
const outRoot = toAt > 0 ? resolve(process.argv[toAt + 1]) : null;

for (const app of apps) {
  const dir = outRoot ? resolve(outRoot, app) : resolve(ROOT, 'src/apps', app, 'public/icons');
  mkdirSync(dir, { recursive: true });
  const written = [];
  for (const v of VARIANTS) {
    const rgb = v.word
      ? drawOnWord(v.size, app, v, tile, letters)
      : BRAND_APPS.includes(app)
        ? drawBrand(v.size, tile, v.brandScale)
        : drawGlyph(v.size, GLYPHS[app], v.scale);
    writeFileSync(resolve(dir, v.file), encodePng(v.size, rgb));
    written.push(v.file);
  }
  // Reports what it WROTE, not what it might have: a line claiming otherwise is how a missing icon goes unnoticed.
  console.log(`icons: ${app} -> ${written.join(', ')}`);
}
