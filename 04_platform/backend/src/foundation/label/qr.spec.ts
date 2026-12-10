import { decode, readQrSvg } from '../../../test/qr-read';
import { chooseVersion, qrMatrix, qrSvgGroup, type EccLevel } from './qr';

/**
 * The same independent-decoder round trip the frontend copy has: it reads a matrix back
 * out (unmask → zig-zag → de-interleave → parse) and asserts the payload survived. That
 * is what keeps the two copies of this encoder honest — a typo in either one's block
 * tables fails here rather than on a printed label nobody can scan. The reader lives in
 * test/qr-read.ts, so a printed page's own spec can read its code too.
 */

describe('label QR encoder', () => {
  it('round-trips every payload the network prints, at every level', () => {
    const payloads = ['sbg:parcel:PUD-049410ED6B', 'sbg:tote:tote_9f3a', 'sbg:vehicle:VEH-0A5104D1', 'sbg:collect:COL-BA9103CC'];
    for (const ecc of ['L', 'M', 'Q', 'H'] as EccLevel[]) {
      for (const text of payloads) expect(decode(qrMatrix(text, ecc))).toBe(text);
    }
  });

  it('agrees with the spec on structure', () => {
    const m = qrMatrix('sbg:parcel:PUD-1', 'Q');
    expect((m.length - 17) % 4).toBe(0);
    expect(m[0][0]).toBe(true);
    expect(m[1][1]).toBe(false);
    expect(m[m.length - 8][8]).toBe(true); // the always-dark module
  });

  it('emits an SVG group with a white quiet zone and one path', () => {
    const svg = qrSvgGroup('sbg:parcel:PUD-1', 12, 12, 96);
    expect(svg).toContain('<g transform="translate(12 12)');
    expect(svg).toContain('fill="#fff"');
    expect((svg.match(/<path/g) ?? []).length).toBe(1);
  });

  it('reads back off the SVG it draws, a long check link included', () => {
    const link = `https://seebuyget.com/?note=${'0123456789abcdef'.repeat(4)}`;
    expect(readQrSvg(`<svg>${qrSvgGroup(link, 0, 0, 100)}</svg>`)).toBe(link);
    expect(readQrSvg(`<svg>${qrSvgGroup('sbg:parcel:PUD-1', 12, 12, 96, 'H')}</svg>`)).toBe('sbg:parcel:PUD-1');
  });

  it('refuses a payload it cannot encode rather than truncating it', () => {
    expect(chooseVersion(5000, 'Q')).toBeNull();
    expect(() => qrMatrix('A'.repeat(5000), 'Q')).toThrow(/too long/);
  });
});
