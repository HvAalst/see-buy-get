import { describe, expect, it } from 'vitest';
import { allScanned, labelOf, numbersSaid, readLabel, toScan, type LabelCodes } from './packageScan';

/*
 * 2026-12-24 — EACH LABEL SCANNED AS THE GOODS CHANGE HANDS (the owner: "Fix both weaknesses"). A swap with the right count is what a
 * count alone misses, so what matters here: another load's package is always known for one — by our own code and by the shipper's
 * barcode — and nothing else on a box, the maker's barcode or the ship-to code of the same label, is ever taken for one.
 */
const labels: LabelCodes = { key: 'T-AB12CD34EF', of: 3, expected: 3 };
const page = (key: string, p?: number | string) => `https://track.example.test/?track=${key}${p === undefined ? '' : `&p=${p}`}`;
/** An SSCC with its check digit, from its first 17. */
const sscc = (first: string) => {
  const sum = [...first].reverse().reduce((s, d, i) => s + Number(d) * (i % 2 ? 1 : 3), 0);
  return `${first}${(10 - (sum % 10)) % 10}`;
};
const [A, B, C, D, UNKNOWN] = [1, 2, 3, 4, 9].map((n) => sscc(`35432100000000${String(n).padStart(3, '0')}`));
const other = { code: 'FRT-2', labels: { key: 'T-99887766AA', of: 1, expected: 1, ssccs: [D] } };

describe('what our label says', () => {
  it('the load’s key and the package’s number; a key typed or printed alone has no number', () => {
    expect(labelOf(page('T-AB12CD34EF', 2))).toEqual({ key: 'T-AB12CD34EF', no: 2 });
    expect(labelOf(page('t-ab12cd34ef'))).toEqual({ key: 'T-AB12CD34EF' });
    expect(labelOf(' T-AB12CD34EF ')).toEqual({ key: 'T-AB12CD34EF' });
    for (const p of [0, 'x', '2x', 1234]) expect(labelOf(page('T-AB12CD34EF', p)), String(p)).toEqual({ key: 'T-AB12CD34EF' });
    for (const raw of ['', '8712345678906', 'https://example.test/', 'https://example.test/?track=PUD-1', 'sbg:parcel:PUD-1']) expect(labelOf(raw), raw).toBeNull();
  });
});

describe('a label in front of the camera', () => {
  it('is one of this load’s, by its number', () => {
    expect(readLabel(page('T-AB12CD34EF', 3), labels, [other])).toEqual({ is: 'package', no: 3 });
  });

  it('is another load’s: named where the driver has that one too, and said all the same where not', () => {
    expect(readLabel(page('T-99887766AA', 1), labels, [other])).toEqual({ is: 'other', load: other });
    expect(readLabel(page('T-0000000001', 1), labels, [other])).toEqual({ is: 'other' });
  });

  it('a label with no number, or one past what the load has, is this load’s and no package; of one package it is that one', () => {
    expect(readLabel(page('T-AB12CD34EF'), labels, [])).toEqual({ is: 'unnumbered' });
    expect(readLabel(page('T-AB12CD34EF', 4), labels, [])).toEqual({ is: 'unnumbered' });
    expect(readLabel(page('T-AB12CD34EF'), { ...labels, of: 1, expected: 1 }, [])).toEqual({ is: 'package', no: 1 });
  });

  it('the shipper’s barcode on it says the same, by its place in the load', () => {
    const mine = { ...labels, ssccs: [A, B, C] };
    expect(readLabel(`]C100${B}`, mine, [other])).toEqual({ is: 'package', no: 2 });
    expect(readLabel(`(00)${D}`, mine, [other])).toEqual({ is: 'other', load: other });
  });

  it('any other code on a box is not called another load’s: the maker’s barcodes, the ship-to code, an SSCC nobody here knows', () => {
    for (const raw of ['8712345678906', ']C14108712345678906', '4108712345678906', UNKNOWN, 'https://maker.example.test/item/7']) expect(readLabel(raw, labels, [other]), raw).toEqual({ is: 'none' });
  });
});

describe('how far the scanning is', () => {
  it('every package that should be there, and which are left', () => {
    expect(allScanned(labels, [1, 2])).toBe(false);
    expect(allScanned(labels, [1, 2, 3])).toBe(true);
    expect(toScan(labels, [2])).toEqual([1, 3]);
  });

  it('one not there at the pickup is not asked for at the door; where nobody knows which, how many is said and not which', () => {
    const short = { ...labels, expected: 2, missing: [2] };
    expect(toScan(short, [1])).toEqual([3]);
    expect(allScanned(short, [1, 3])).toBe(true);
    expect(toScan({ ...labels, expected: 2 }, [1])).toBeNull();
  });

  it('numbers are said as a person would write them', () => {
    expect(numbersSaid([1, 2, 3, 5])).toBe('1–3, 5');
    expect(numbersSaid([4, 5])).toBe('4, 5');
    expect(numbersSaid([])).toBe('');
  });
});
