import type { EccLevel } from '../src/foundation/label/qr';

/**
 * AN INDEPENDENT QR READER, for tests: it reads a matrix back out (unmask → zig-zag → de-interleave →
 * parse) without using the encoder's own tables, so a typo in either one fails a test rather than a
 * printed label nobody can scan. The frontend copy of the encoder has the same round trip.
 * readQrSvg reads a code straight off a printed page, which is what a phone at a border post would do.
 */

const BLOCKS: Record<EccLevel, Array<[number, ...Array<[number, number]>]>> = {
  L:[[0], [7, [1, 19]], [10, [1, 34]], [15, [1, 55]], [20, [1, 80]], [26, [1, 108]], [18, [2, 68]], [20, [2, 78]], [24, [2, 97]], [30, [2, 116]], [18, [2, 68], [2, 69]]],
  M: [[0], [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]]],
  Q: [[0], [13, [1, 13]], [22, [1, 22]], [18, [2, 17]], [26, [2, 24]], [18, [2, 15], [2, 16]], [24, [4, 19]], [18, [2, 14], [4, 15]], [22, [4, 18], [2, 19]], [20, [4, 16], [4, 17]], [24, [6, 19], [2, 20]]],
  H: [[0], [17, [1, 9]], [28, [1, 16]], [22, [2, 13]], [16, [4, 9]], [22, [2, 11], [2, 12]], [28, [4, 15]], [26, [4, 13], [1, 14]], [26, [4, 14], [2, 15]], [24, [4, 12], [4, 13]], [28, [6, 15], [2, 16]]],
};
const ALIGN: number[][] = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
const ECC_FROM_BITS: Record<number, EccLevel> = { 0b01: 'L', 0b00: 'M', 0b11: 'Q', 0b10: 'H' };
const MASKS: Array<(r: number, c: number) => boolean> = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function functionMap(version: number, size: number): boolean[][] {
  const fn = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  const claim = (r: number, c: number) => {
    if (r >= 0 && c >= 0 && r < size && c < size) fn[r][c] = true;
  };
  for (const [row, col] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) claim(row + r, col + c);
  }
  for (let i = 0; i < size; i++) {
    claim(6, i);
    claim(i, 6);
  }
  for (const r of ALIGN[version]) {
    for (const c of ALIGN[version]) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) claim(r + dr, c + dc);
    }
  }
  for (let i = 0; i < 9; i++) {
    claim(8, i);
    claim(i, 8);
  }
  for (let i = 0; i < 8; i++) {
    claim(8, size - 1 - i);
    claim(size - 1 - i, 8);
  }
  if (version >= 7) {
    for (let i = 0; i < 18; i++) {
      const a = Math.floor(i / 3);
      const b = (i % 3) + size - 11;
      claim(b, a);
      claim(a, b);
    }
  }
  return fn;
}

/**
 * The format info, read where ISO/IEC 18004 §7.9.1 puts it — bits 0–5 down column 8 from the top, 6 and 7 at (7,8) and
 * (8,8), 8 at (8,7), 9–14 along row 8 from column 5 to 0 — and its second copy (bits 0–7 along row 8 from the right
 * edge, 8–14 down column 8 to the bottom). Both copies must agree and carry a valid BCH(15,5) code: 2026-12-10 — the
 * encoders wrote them transposed and this reader read them back the same way, so a code no phone could read passed.
 */
function readFormat(m: boolean[][]): { ecc: EccLevel; mask: number } {
  const size = m.length;
  const at = (r: number, c: number) => (m[r][c] ? 1 : 0);
  let first = 0;
  for (let i = 0; i <= 5; i++) first |= at(i, 8) << i;
  first |= at(7, 8) << 6;
  first |= at(8, 8) << 7;
  first |= at(8, 7) << 8;
  for (let i = 9; i < 15; i++) first |= at(8, 14 - i) << i;
  let second = 0;
  for (let i = 0; i < 8; i++) second |= at(8, size - 1 - i) << i;
  for (let i = 8; i < 15; i++) second |= at(size - 15 + i, 8) << i;
  if (first !== second) throw new Error(`The two copies of the format info differ (${first.toString(2)} and ${second.toString(2)})`);
  const raw = (first ^ 0x5412) >>> 10;
  let rem = raw;
  for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  if ((((raw << 10) | rem) ^ 0x5412) >>> 0 !== first) throw new Error('The format info is not a valid BCH(15,5) code');
  return { ecc: ECC_FROM_BITS[(raw >> 3) & 0b11], mask: raw & 0b111 };
}

/** GF(256) with the QR polynomial 0x11d, built here rather than taken from the encoder. */
const GF_EXP: number[] = [];
const GF_LOG: number[] = new Array(256).fill(0);
for (let i = 0, x = 1; i < 255; i++, x = x & 0x80 ? ((x << 1) ^ 0x11d) & 0xff : x << 1) {
  GF_EXP[i] = x;
  GF_LOG[x] = i;
}

/**
 * A block read off the symbol (its data codewords, then its error-correction codewords) is a codeword of the
 * Reed–Solomon code only when it vanishes at α^0 … α^(ecLen−1). A reader corrects what does not; with nothing
 * damaged here, every syndrome must be zero, or a phone would be correcting our drawing.
 */
function checkSyndromes(block: number[], ecLen: number): void {
  for (let j = 0; j < ecLen; j++) {
    let s = 0;
    for (const byte of block) s = (s === 0 ? 0 : GF_EXP[(GF_LOG[s] + j) % 255]) ^ byte;
    if (s !== 0) throw new Error('A block fails its Reed–Solomon check');
  }
}
export function decode(m: boolean[][]): string {
  const size = m.length;
  const version = (size - 17) / 4;
  const { ecc, mask } = readFormat(m);
  const maskFn = MASKS[mask];
  const fn = functionMap(version, size);

  const bits: number[] = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // column 6 is timing: the pairs after it are (5,4), (3,2), (1,0)
    const col = right;
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (fn[row][c]) continue;
        const bit = m[row][c] ? 1 : 0;
        bits.push(maskFn(row, c) ? bit ^ 1 : bit);
      }
    }
    upward = !upward;
  }

  const stream: number[] = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    stream.push(byte);
  }

  const [ecLen, ...groups] = BLOCKS[ecc][version];
  const lengths: number[] = [];
  for (const [count, len] of groups) for (let i = 0; i < count; i++) lengths.push(len);
  const blocks: number[][] = lengths.map(() => []);
  let idx = 0;
  for (let i = 0; i < Math.max(...lengths); i++) {
    for (let b = 0; b < blocks.length; b++) if (i < lengths[b]) blocks[b].push(stream[idx++]);
  }
  const ec: number[][] = lengths.map(() => []);
  for (let i = 0; i < ecLen; i++) for (let b = 0; b < ec.length; b++) ec[b].push(stream[idx++]);
  blocks.forEach((block, b) => checkSyndromes([...block, ...ec[b]], ecLen));

  const dataBits: number[] = [];
  for (const byte of blocks.flat()) for (let j = 7; j >= 0; j--) dataBits.push((byte >> j) & 1);
  const take = (n: number) => dataBits.splice(0, n).reduce((acc, b) => (acc << 1) | b, 0);
  const mode = take(4);
  if (mode !== 0b0100) throw new Error(`Not a byte-mode code (mode ${mode.toString(2)})`);
  const length = take(version <= 9 ? 8 : 16);
  const out = Buffer.alloc(length);
  for (let i = 0; i < length; i++) out[i] = take(8);
  return out.toString('utf8');
}

/**
 * Reads the code a printed page carries, as printed: the dark modules of the SVG group qrSvgGroup draws
 * ("M{col} {row}h1v1h-1z" per module, inside a quiet zone of four), rebuilt into a matrix and decoded.
 * `label` picks the code by its aria-label when the page carries more than one.
 */
export function readQrSvg(page: string, label?: string): string {
  const svgs: string[] = page.match(/<svg\b[^>]*>[\s\S]*?<\/svg>/g) ?? [];
  const svg = label ? svgs.find((s) => s.slice(0, s.indexOf('>')).includes(`aria-label="${label}"`)) : svgs[0];
  if (!svg) throw new Error(`No code${label ? ` labelled "${label}"` : ''} on the page`);
  const span = Number(/<rect width="(\d+)"/.exec(svg)?.[1]);
  const quiet = 4;
  const size = span - quiet * 2;
  if (!(size >= 21)) throw new Error('Not a QR group');
  const m = Array.from({ length: size }, () => new Array<boolean>(size).fill(false));
  for (const [, c, r] of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) m[Number(r)][Number(c)] = true;
  return decode(m);
}
