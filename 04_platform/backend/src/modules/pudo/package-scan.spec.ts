import { labelAddress, labelCodesOf, notThere, numbersSaid, packageOnLabel, readScanned, scannedAtDeliveryWords, scannedAtPickupWords } from './package-scan';

/** 2026-12-24 — each label scanned as the goods change hands: which package a label is on, and what the note says of it. */
const URL = 'https://seebuyget.com/send/?track=T-AB12CD34EF';
const load = (over = {}) => ({ labelled: { at: 'x', by: 'did:1' }, trackingKey: 'T-AB12CD34EF', packages: 3, ...over });

describe('the package a label is on', () => {
  it('is in the label’s own code where there are several, and the tracking page still opens from it', () => {
    expect(labelAddress(URL, 2, 3)).toBe(`${URL}&p=2`);
    expect(new globalThis.URL(labelAddress(URL, 2, 3)).searchParams.get('track')).toBe('T-AB12CD34EF');
    // One package: the address as it was.
    expect(labelAddress(URL, 1, 1)).toBe(URL);
  });

  it('is read back from the code, and never made up from another', () => {
    expect(packageOnLabel(`${URL}&p=2`)).toBe(2);
    expect(packageOnLabel(`${URL}&p=12&x=1`)).toBe(12);
    expect(packageOnLabel(`https://x.nl/?p=7&track=T-1`)).toBe(7);
    for (const none of [URL, `${URL}&p=0`, `${URL}&p=2b`, `${URL}&p=1234`, 'p=2', '', undefined, null]) expect(packageOnLabel(none)).toBeUndefined();
  });
});

describe('what the driver’s phone is given', () => {
  it('nothing for a load without our labels, nor for one without a tracking key', () => {
    expect(labelCodesOf(load({ labelled: undefined }), [])).toBeUndefined();
    expect(labelCodesOf(load({ trackingKey: undefined }), [])).toBeUndefined();
  });

  it('the key, how many there are and the shipper’s own barcodes; one package where nobody said', () => {
    expect(labelCodesOf(load(), ['001', '002', '003'])).toEqual({ key: 'T-AB12CD34EF', of: 3, expected: 3, ssccs: ['001', '002', '003'] });
    expect(labelCodesOf(load({ packages: undefined }), undefined)).toEqual({ key: 'T-AB12CD34EF', of: 1, expected: 1 });
  });

  it('at the door only what was taken over is expected, and the package left behind is named where the labels said which', () => {
    expect(labelCodesOf(load({ countedAtPickup: 2, scans: { pickup: { scanned: [1, 3], of: 3 } } }), [])).toMatchObject({ of: 3, expected: 2, missing: [2] });
    // Counted by hand, or not every one of them scanned: how many, never which.
    expect(labelCodesOf(load({ countedAtPickup: 2 }), [])).toEqual({ key: 'T-AB12CD34EF', of: 3, expected: 2 });
    expect(labelCodesOf(load({ countedAtPickup: 2, scans: { pickup: { scanned: [1], of: 3 } } }), [])).not.toHaveProperty('missing');
  });
});

describe('the packages not there', () => {
  it('are known by number only where every one counted was scanned', () => {
    expect(notThere(3, [1, 3], 2)).toEqual([2]);
    expect(notThere(3, [1], 2)).toEqual([]);
    expect(notThere(3, [1, 2, 3], 3)).toEqual([]);
    expect(notThere(3, [1, 2], undefined)).toEqual([]);
  });
});

describe('the numbers a phone sends', () => {
  it('are kept once each, in order; none where the load has no labels of ours', () => {
    expect(readScanned(load(), [3, 1, 3])).toEqual([1, 3]);
    expect(readScanned(load(), undefined)).toEqual([]);
    expect(readScanned(load({ labelled: undefined }), [1, 2])).toEqual([]);
  });

  it('one that is no package of this load is refused', () => {
    for (const strange of [4, 0, 1.5]) expect(() => readScanned(load(), [1, strange])).toThrow(/not of this load/);
    expect(readScanned(load({ packages: undefined }), [1])).toEqual([1]);
    expect(() => readScanned(load({ packages: undefined }), [2])).toThrow(/not of this load/);
  });
});

describe('what the consignment note says of it', () => {
  it('numbers in runs, as they read in any language', () => {
    expect(numbersSaid([1, 2, 3, 5])).toBe('1–3, 5');
    expect(numbersSaid([1, 2, 4])).toBe('1, 2, 4');
    expect(numbersSaid([7])).toBe('7');
  });

  it('at the pickup: every label, some of them, or nothing', () => {
    expect(scannedAtPickupWords({ scanned: [1, 2, 3], of: 3 })).toBe('; the label of each scanned');
    expect(scannedAtPickupWords({ scanned: [1, 3], of: 3 })).toBe('; labels 1, 3 of 3 scanned');
    expect(scannedAtPickupWords({ scanned: [2], of: 3 })).toBe('; label 2 of 3 scanned');
    expect(scannedAtPickupWords({ scanned: [1], of: 1 })).toBe('; its label scanned');
    expect(scannedAtPickupWords(undefined)).toBe('');
  });

  it('at the delivery: scanned, scanned in part with the rest by hand, or by hand alone', () => {
    expect(scannedAtDeliveryWords({ scanned: [1, 2, 3], of: 3 })).toBe('; the label of each of the 3 packages scanned as they were handed over');
    expect(scannedAtDeliveryWords({ scanned: [1, 2], of: 3, byHand: true })).toBe('; labels 1, 2 of 3 scanned as they were handed over, the rest checked by hand');
    expect(scannedAtDeliveryWords({ scanned: [], of: 3, byHand: true })).toBe('; the packages checked by hand, no label scanned');
    expect(scannedAtDeliveryWords(undefined)).toBe('');
  });
});
