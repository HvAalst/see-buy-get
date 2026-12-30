import { cleanLines, figuresOf, KIND_ENGLISH, linesInWords, loadingMetresOf, PACKAGE_KINDS, packagesOneByOne, packingView, sizeInWords, withPacking, type PackageLine } from './packing';
import { NOTICE_EN, type NoticeKey } from './notice-words/catalog';
import { NOTICE_LANGS, said, sayIn } from './notice-words/say';

/** 2026-12-24 — one consignment, several packages of different kinds: the lines, and every figure worked out from them. */
describe('what a load is made of', () => {
  const euro: PackageLine = { count: 2, kind: 'euro_pallet', weightKg: 240, lengthCm: 120, widthCm: 80, heightCm: 145 };
  const cage: PackageLine = { count: 1, kind: 'roll_cage', weightKg: 160.5, lengthCm: 80, widthCm: 70, heightCm: 180 };
  const boxes: PackageLine = { count: 4, kind: 'box', weightKg: 12.25 };
  const code = (act: () => unknown): string => {
    try {
      act();
      return 'accepted';
    } catch (e) {
      const said = (e as { getResponse(): { code: string; params?: { field?: string } } }).getResponse();
      return `${said.code} ${said.params?.field ?? ''}`.trim();
    }
  };

  it('works out how many, the weight together, the space, the biggest one and the loading floor', () => {
    expect(figuresOf([euro, cage])).toEqual({
      packages: 3,
      weightKg: 640.5,
      packaging: 'palletised',
      // The biggest of each side, longest first: what the vehicle must take.
      dimensionsCm: [180, 120, 80],
      volumeM3: 3.792,
      // 2 × 1.2 × 0.8 + 0.8 × 0.7 = 2.48 m² ÷ 2.4 m = 1.033 m, up to the next tenth.
      loadingMetres: 1.1,
    });
    // One line nobody measured: no space, no measurements and no loading metres, rather than a figure for part of the load.
    expect(figuresOf([euro, boxes])).toEqual({ packages: 6, weightKg: 529, packaging: 'palletised' });
    expect(figuresOf([boxes]).packaging).toBe('piece');
    expect(figuresOf([{ ...boxes, kind: 'drum' }]).packaging).toBe('drummed');
  });

  it('reckons loading metres as European road freight does: 0.4 of a metre a euro pallet, a full trailer 13.6', () => {
    expect(loadingMetresOf([{ ...euro, count: 1 }])).toBe(0.4);
    expect(loadingMetresOf([{ ...euro, count: 33 }])).toBe(13.2);
    expect(loadingMetresOf([{ ...euro, count: 34 }])).toBe(13.6);
    // The floor alone is enough: the height may be left out.
    expect(loadingMetresOf([{ count: 1, kind: 'pallet', weightKg: 1, lengthCm: 120, widthCm: 100 }])).toBe(0.5);
    expect(loadingMetresOf([])).toBeUndefined();
  });

  it('keeps the lines clean, and refuses the ones nobody could load by', () => {
    expect(cleanLines([{ ...boxes, contents: '  Tiles ', marks: '   ' }])).toEqual([{ ...boxes, contents: 'Tiles' }]);
    expect(cleanLines([])).toBeUndefined();
    expect(code(() => cleanLines([{ ...boxes, count: 0 }]))).toBe('INVALID_INPUT packageLines');
    expect(code(() => cleanLines([{ ...boxes, count: 1.5 }]))).toBe('INVALID_INPUT packageLines');
    expect(code(() => cleanLines([{ ...boxes, weightKg: 0 }]))).toBe('INVALID_INPUT packageLines');
    expect(code(() => cleanLines([{ ...boxes, kind: 'sack' as never }]))).toBe('INVALID_INPUT packageLines');
    // A length without its width says nothing of the floor it takes; nor does a height alone.
    expect(code(() => cleanLines([{ ...boxes, lengthCm: 40 }]))).toBe('INVALID_INPUT packageLines');
    expect(code(() => cleanLines([{ ...boxes, heightCm: 40 }]))).toBe('INVALID_INPUT packageLines');
    expect(code(() => cleanLines(Array.from({ length: 21 }, () => boxes)))).toBe('INVALID_INPUT packageLines');
    expect(code(() => cleanLines(Array.from({ length: 20 }, () => boxes)))).toBe('accepted');
    expect(code(() => cleanLines([{ ...boxes, count: 300 }, { ...boxes, count: 201 }]))).toBe('INVALID_INPUT packageLines');
    expect(code(() => cleanLines([{ ...boxes, count: 300 }, { ...boxes, count: 200 }]))).toBe('accepted');
  });

  it('a count or a weight that says something else than the lines is refused, never quietly put right', () => {
    const lines = [euro, cage];
    expect(code(() => withPacking({ weightKg: 640.5, packages: 4, packageLines: lines }))).toBe('INVALID_INPUT packages');
    expect(code(() => withPacking({ weightKg: 700, packageLines: lines }))).toBe('INVALID_INPUT weightKg');
    expect(code(() => withPacking({ weightKg: 640.5, packaging: 'loose', packageLines: lines }))).toBe('INVALID_INPUT packageLines');
    // Rounded to whole kilograms, line by line: the same load.
    const { load } = withPacking({ weightKg: 642, packages: 3, packageLines: lines });
    expect(load).toMatchObject({ weightKg: 640.5, packages: 3, packaging: 'palletised', volumeM3: 3.79 });
    // What the sender said of the space and of the handling stands.
    expect(withPacking({ weightKg: 640.5, packaging: 'piece', volumeM3: 2, packageLines: lines }).load).toMatchObject({ packaging: 'piece', volumeM3: 2 });
  });

  it('a load without lines goes through as it was', () => {
    const load = { weightKg: 25, packages: 2, packaging: 'bagged' as const };
    expect(withPacking({ ...load, packageLines: undefined })).toEqual({ load });
    expect(withPacking({ ...load, packageLines: [] })).toEqual({ load });
  });

  it('the board reads how many and how big — never what is in them, nor the sender’s own numbers', () => {
    const f = { packages: 2, packageLines: [{ ...euro, contents: 'Copper wire', marks: 'P-001 to P-002' }] };
    const brief = packingView(f, false);
    expect(brief).toMatchObject({ packages: 2, loadingMetres: 0.8, packageLines: [euro] });
    expect(JSON.stringify(brief)).not.toMatch(/Copper|P-00/);
    expect(JSON.stringify(packingView(f, true))).toMatch(/Copper wire.*P-001/);
    expect(packingView({}, true)).toEqual({});
  });

  it('says them in words, and one by one in the order of their labels', () => {
    expect(linesInWords([euro, cage])).toBe('2 × Euro pallet, 1 × Roll cage');
    expect(sizeInWords(euro)).toBe('120 × 80 × 145 cm');
    expect(sizeInWords(boxes)).toBe('');
    expect(packagesOneByOne([euro, cage]).map((l) => l.kind)).toEqual(['euro_pallet', 'euro_pallet', 'roll_cage']);
  });

  it('every kind has its word in every language, and the English is the note’s', () => {
    for (const kind of PACKAGE_KINDS) {
      const key = `packing.kind.${kind}` as NoticeKey;
      expect(NOTICE_EN[key]).toBe(KIND_ENGLISH[kind]);
      // The languages everybody reads: the packing list is printed, and no driver is told its kinds by a notice (driver-phrases.ts).
      for (const lang of NOTICE_LANGS) expect(`${lang} ${Boolean(sayIn(lang, said(key)))}`).toBe(`${lang} true`);
    }
  });
});
