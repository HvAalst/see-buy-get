import { describe, expect, it } from 'vitest';
import BinaryBitmap from '@zxing/library/esm/core/BinaryBitmap';
import DecodeHintType from '@zxing/library/esm/core/DecodeHintType';
import HybridBinarizer from '@zxing/library/esm/core/common/HybridBinarizer';
import QRCodeReader from '@zxing/library/esm/core/qrcode/QRCodeReader';
import RGBLuminanceSource from '@zxing/library/esm/core/RGBLuminanceSource';
import { chooseVersion, qrMatrix, qrPath, qrPayload, type EccLevel } from './qr';
import { decodePicture } from './ui/zxingDetector';
// The server's twin, as it prints a note's check code and a label (it imports nothing).
import { qrMatrix as serverQrMatrix } from '../../../backend/src/foundation/label/qr';

/* ==========================================================================
   A DECODER, written independently of the encoder, so the round-trip test
   proves the whole pipeline — bit packing, Reed–Solomon block interleaving,
   zig-zag placement, masking and format info — rather than asserting that the
   encoder agrees with itself. Nothing here corrupts modules, so the data
   codewords must already be exact, and every block must pass its Reed–Solomon
   check: a phone would otherwise be correcting our own drawing.

   2026-12-10 — and a REAL READER (ZXing, the one the iPhone scanner uses) at
   the end. The encoders wrote the format info transposed and this decoder read
   it back the same way, so every test here passed while no phone could read a
   code we drew. Agreeing with ourselves is not enough.
   ========================================================================== */

const BLOCKS: Record<EccLevel, Array<[number, ...Array<[number, number]>]>> = {
  L: [[0], [7, [1, 19]], [10, [1, 34]], [15, [1, 55]], [20, [1, 80]], [26, [1, 108]], [18, [2, 68]], [20, [2, 78]], [24, [2, 97]], [30, [2, 116]], [18, [2, 68], [2, 69]], [20, [4, 81]], [24, [2, 92], [2, 93]], [26, [4, 107]], [30, [3, 115], [1, 116]], [22, [5, 87], [1, 88]]],
  M: [[0], [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]], [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]], [30, [1, 50], [4, 51]], [22, [6, 36], [2, 37]], [22, [8, 37], [1, 38]], [24, [4, 40], [5, 41]], [24, [5, 41], [5, 42]]],
  Q: [[0], [13, [1, 13]], [22, [1, 22]], [18, [2, 17]], [26, [2, 24]], [18, [2, 15], [2, 16]], [24, [4, 19]], [18, [2, 14], [4, 15]], [22, [4, 18], [2, 19]], [20, [4, 16], [4, 17]], [24, [6, 19], [2, 20]], [28, [4, 22], [4, 23]], [26, [4, 20], [6, 21]], [24, [8, 20], [4, 21]], [20, [11, 16], [5, 17]], [30, [5, 24], [7, 25]]],
  H: [[0], [17, [1, 9]], [28, [1, 16]], [22, [2, 13]], [16, [4, 9]], [22, [2, 11], [2, 12]], [28, [4, 15]], [26, [4, 13], [1, 14]], [26, [4, 14], [2, 15]], [24, [4, 12], [4, 13]], [28, [6, 15], [2, 16]], [24, [3, 12], [8, 13]], [28, [7, 14], [4, 15]], [22, [12, 11], [4, 12]], [24, [11, 12], [5, 13]], [24, [11, 12], [7, 13]]],
};
const ALIGN: number[][] = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50], [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66], [6, 26, 48, 70]];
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

/** Mark every module claimed by a function pattern — the inverse of the encoder's reserve. */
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

function decode(m: boolean[][]): string {
  const size = m.length;
  const version = (size - 17) / 4;
  const { ecc, mask } = readFormat(m);
  const fn = functionMap(version, size);
  const maskFn = MASKS[mask];

  // Unmask, then walk the zig-zag exactly as the encoder wrote it.
  const bits: number[] = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5; // column 6 is timing: the pairs after it are (5,4), (3,2), (1,0)
    const col = right;
    for (let i = 0; i < size; i++) {
      const row = upward ? size - 1 - i : i;
      for (const c of [col, col - 1]) {
        if (fn[row][c]) continue;
        const raw = m[row][c] ? 1 : 0;
        bits.push(maskFn(row, c) ? raw ^ 1 : raw);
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

  // De-interleave back into data blocks, and the EC codewords after them into theirs: each block, its EC included,
  // must pass its Reed–Solomon check (2026-12-10).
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
  const data = blocks.flat();

  // Parse mode + length + payload.
  const dataBits: number[] = [];
  for (const byte of data) for (let j = 7; j >= 0; j--) dataBits.push((byte >> j) & 1);
  const take = (n: number) => dataBits.splice(0, n).reduce((acc, b) => (acc << 1) | b, 0);
  const mode = take(4);
  expect(mode).toBe(0b0100);
  const length = take(version <= 9 ? 8 : 16);
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) out[i] = take(8);
  return new TextDecoder().decode(out);
}

/* ------------------------------------------------------------------ tests -- */

describe('qr structure', () => {
  it('sizes follow 17 + 4v and carry the three finder patterns', () => {
    const m = qrMatrix('sbg:tote:BAG-004');
    const size = m.length;
    expect((size - 17) % 4).toBe(0);
    for (const [r0, c0] of [
      [0, 0],
      [0, size - 7],
      [size - 7, 0],
    ]) {
      // The 1:1:3:1:1 eye: dark ring, light gap, dark 3x3 core.
      expect(m[r0][c0]).toBe(true);
      expect(m[r0 + 1][c0 + 1]).toBe(false);
      expect(m[r0 + 3][c0 + 3]).toBe(true);
      expect(m[r0 + 6][c0 + 6]).toBe(true);
    }
  });

  it('timing patterns alternate and the dark module is set', () => {
    const m = qrMatrix('sbg:vehicle:VEH-0A5104D1');
    const size = m.length;
    for (let i = 8; i < size - 8; i++) {
      expect(m[6][i]).toBe(i % 2 === 0);
      expect(m[i][6]).toBe(i % 2 === 0);
    }
    expect(m[size - 8][8]).toBe(true);
  });

  it('format info reads back as the level and mask that were written', () => {
    for (const ecc of ['L', 'M', 'Q', 'H'] as EccLevel[]) {
      const { ecc: got, mask } = readFormat(qrMatrix('sbg:badge:DRV-7CFC59B2', { ecc }));
      expect(got).toBe(ecc);
      expect(mask).toBeGreaterThanOrEqual(0);
      expect(mask).toBeLessThan(8);
    }
  });
});

describe('qr round-trip', () => {
  it('decodes back to the exact payload, at every level', () => {
    const payloads = [
      'sbg:parcel:DEMO-A49BV-6',
      'sbg:tote:BAG-004',
      'sbg:vehicle:VEH-0A5104D1',
      'sbg:badge:DRV-7CFC59B2',
      'sbg:collect:COL-BA9103CC',
      'sbg:track:T-D6581F1FC3',
      'https://seebuyget.example/t/T-D6581F1FC3',
    ];
    for (const ecc of ['L', 'M', 'Q', 'H'] as EccLevel[]) {
      for (const text of payloads) {
        expect(decode(qrMatrix(text, { ecc }))).toBe(text);
      }
    }
  });

  it('handles the size boundaries — one byte, and a payload that needs a bigger version', () => {
    expect(decode(qrMatrix('x'))).toBe('x');
    const long = 'sbg:track:'.concat('A'.repeat(90));
    const m = qrMatrix(long, { ecc: 'M' });
    expect(decode(m)).toBe(long);
    expect(m.length).toBeGreaterThan(25); // needed more than version 2
  });

  it('2026-12-26 — the sizes a carrier’s own payment code needs, 11 to 15, full to the last byte at every level', () => {
    for (const ecc of ['L', 'M', 'Q', 'H'] as EccLevel[]) {
      for (let version = 11; version <= 15; version++) {
        const [, ...groups] = BLOCKS[ecc][version];
        // Mode and length take three bytes; what is left is the text's.
        const text = 'P'.repeat(groups.reduce((n, [count, len]) => n + count * len, 0) - 3);
        const m = qrMatrix(text, { ecc });
        expect([ecc, version, m.length, decode(m) === text]).toEqual([ecc, version, 17 + version * 4, true]);
      }
    }
    // The most a counter's screen can show (the server refuses a longer one: pay-code.ts PAY_CODE_MAX_BYTES).
    expect([chooseVersion(412, 'M'), chooseVersion(413, 'M')]).toEqual([15, null]);
  });

  it('carries non-ASCII text through UTF-8', () => {
    const text = 'sbg:place:goldfox calmriver blueowl · Mamá';
    expect(decode(qrMatrix(text))).toBe(text);
  });
});

describe('capacity + helpers', () => {
  it('chooseVersion picks the smallest that fits and refuses the impossible', () => {
    expect(chooseVersion(10, 'M')).toBe(1);
    expect(chooseVersion(20, 'M')).toBe(2);
    // Level H holds far less than L at the same version.
    expect(chooseVersion(100, 'H')).toBeGreaterThan(chooseVersion(100, 'L')!);
    expect(chooseVersion(5000, 'M')).toBeNull();
    expect(() => qrMatrix('A'.repeat(5000))).toThrow(/too long/);
  });

  it('qrPath emits one rect per dark module', () => {
    const m = qrMatrix('sbg:tote:BAG-004');
    const dark = m.flat().filter(Boolean).length;
    expect(qrPath(m).match(/M/g)?.length).toBe(dark);
  });

  it('payloads are namespaced so a scanner knows what it read', () => {
    expect(qrPayload('tote', 'BAG-004')).toBe('sbg:tote:BAG-004');
    expect(qrPayload('collect', 'COL-1')).toBe('sbg:collect:COL-1');
  });
});

describe('a phone’s reader reads every code we draw (2026-12-10)', () => {
  /** The code as a picture: `px` pixels a module, inside its quiet zone of four, black on white. */
  const picture = (m: boolean[][], px = 6) => {
    const span = m.length + 8;
    const w = span * px;
    const lum = new Uint8ClampedArray(w * w).fill(255);
    for (let r = 0; r < m.length; r++) {
      for (let c = 0; c < m.length; c++) {
        if (!m[r][c]) continue;
        for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) lum[((r + 4) * px + y) * w + (c + 4) * px + x] = 0;
      }
    }
    return new RGBLuminanceSource(lum, w, w);
  };
  /** ZXing's decoder on the grid itself: the symbol, not the camera's search for it, is what is being proven. */
  const readSymbol = (m: boolean[][]) => {
    try {
      return new QRCodeReader().decode(new BinaryBitmap(new HybridBinarizer(picture(m))), new Map([[DecodeHintType.PURE_BARCODE, true]])).getText();
    } catch (e) {
      return `unreadable (${(e as Error).constructor.name})`;
    }
  };
  const SHA = '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08';
  const payloads = [
    'x',
    'sbg:parcel:PUD-1',
    'sbg:parcel:DEMO-A49BV-6',
    'sbg:tote:BAG-004',
    'sbg:badge:DRV-7CFC59B2',
    'sbg:collect:COL-BA9103CC',
    'sbg:track:T-D6581F1FC3',
    'https://seebuyget.com/send?track=T-D6581F1FC3',
    // The check link a note prints: the longest code the network draws.
    `https://seebuyget.com/?note=${SHA}`,
    `sbg:track:${'A'.repeat(90)}`,
  ];
  const levels: EccLevel[] = ['L', 'M', 'Q', 'H'];

  it('the apps’ codes, at every level and size', () => {
    for (const ecc of levels) for (const text of payloads) expect(`${ecc} ${readSymbol(qrMatrix(text, { ecc }))}`).toBe(`${ecc} ${text}`);
  });

  it('2026-12-26 — a bank’s payment code, as the shop’s screen draws it for the sender’s own bank app, small and at its longest', () => {
    const bank = '00020101021126410014A000000677010111011300660123456785204421553038345802TZ5914KILIMA PARCELS6005MOSHI6304A13E';
    for (const text of [bank, bank + 'x'.repeat(150), bank + 'x'.repeat(412 - bank.length)]) {
      expect(readSymbol(qrMatrix(text, { ecc: 'M' }))).toBe(text);
      expect(decodePicture(picture(qrMatrix(text, { ecc: 'M' })))).toBe(text);
    }
  });

  it('the server’s codes — a note’s check code, a label — at every level and size', () => {
    for (const ecc of levels) for (const text of payloads) expect(`${ecc} ${readSymbol(serverQrMatrix(text, ecc))}`).toBe(`${ecc} ${text}`);
  });

  it('found in a picture the way the iPhone scanner finds one: the check code a note prints, and a parcel’s', () => {
    // What the camera reader does with a frame (zxingDetector), on the codes as the server draws them for print.
    expect(decodePicture(picture(serverQrMatrix(`https://seebuyget.com/?note=${SHA}`, 'Q')))).toBe(`https://seebuyget.com/?note=${SHA}`);
    expect(decodePicture(picture(serverQrMatrix('https://seebuyget.com/send?track=T-1234', 'Q')))).toBe('https://seebuyget.com/send?track=T-1234');
    expect(decodePicture(picture(qrMatrix('sbg:parcel:PUD-049410ED6B', { ecc: 'M' })))).toBe('sbg:parcel:PUD-049410ED6B');
  });
});
