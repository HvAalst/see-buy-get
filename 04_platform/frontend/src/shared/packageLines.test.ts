import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MAX_PACKAGES, MAX_PACKAGE_LINES, PACKAGE_KINDS, cleanLines, emptyLine, lineGap, linesBody, linesGap, sizeWords, totalsOf, withKind, type PackageLineForm } from './packageLines';

/*
 * 2026-12-24 — ONE LOAD, SEVERAL PACKAGES (the owner: "when a freight is booked it may consist of different pallets etc under one
 * consignment"). The same lines in three apps, reckoned as the server reckons them.
 */
const line = (over: Partial<PackageLineForm> = {}): PackageLineForm => ({ ...emptyLine('piece', '10'), ...over });

describe('the lines of a load', () => {
  it('are the server’s own kinds and limits', () => {
    const server = readFileSync('../backend/src/modules/pudo/packing.ts', 'utf8');
    const kinds = server.slice(server.indexOf('export const PACKAGE_KINDS'), server.indexOf('as const', server.indexOf('export const PACKAGE_KINDS')));
    expect([...kinds.matchAll(/'([a-z_]+)'/g)].map((m) => m[1])).toEqual([...PACKAGE_KINDS]);
    expect(server).toContain(`export const MAX_PACKAGE_LINES = ${MAX_PACKAGE_LINES};`);
    expect(server).toContain(`export const MAX_PACKAGES = ${MAX_PACKAGES};`);
  });

  it('a pallet brings the floor it stands on, and takes it away again; a size somebody typed stays', () => {
    const euro = withKind(line(), 'euro_pallet');
    expect([euro.lengthCm, euro.widthCm, euro.heightCm]).toEqual(['120', '80', '']);
    const block = withKind(euro, 'pallet');
    expect([block.lengthCm, block.widthCm]).toEqual(['120', '100']);
    expect(withKind(block, 'box')).toMatchObject({ lengthCm: '', widthCm: '' });
    expect(withKind(line({ lengthCm: '60', widthCm: '40' }), 'euro_pallet')).toMatchObject({ lengthCm: '60', widthCm: '40' });
    // The height typed for a pallet stays with the next kind of pallet.
    expect(withKind({ ...euro, heightCm: '145' }, 'pallet')).toMatchObject({ lengthCm: '120', widthCm: '100', heightCm: '145' });
  });

  it('say what they still need: how many, how heavy, and a size whole or not at all', () => {
    expect(lineGap(line())).toBeNull();
    for (const count of ['', '0', '-1', '1.5', '501', 'three']) expect(lineGap(line({ count })), count).toBe('packages.needCount');
    for (const weightKg of ['', '0', 'heavy']) expect(lineGap(line({ weightKg })), weightKg).toBe('packages.needWeight');
    expect(lineGap(line({ lengthCm: '120' }))).toBe('packages.needSize');
    expect(lineGap(line({ heightCm: '100' }))).toBe('packages.needSize');
    expect(lineGap(line({ lengthCm: '120', widthCm: '0' }))).toBe('packages.needSize');
    expect(lineGap(line({ lengthCm: '120', widthCm: '80' }))).toBeNull();
    expect(linesGap([line(), line({ weightKg: '' })])).toBe('packages.needWeight');
    expect(linesGap([line({ count: '300' }), line({ count: '201' })])).toBe('packages.needFewer');
    expect(linesGap([line({ count: '300' }), line({ count: '200' })])).toBeNull();
  });

  it('are sent as they were said, a comma read as a point, and nothing that was not', () => {
    expect(linesBody([line({ weightKg: '12,5' })])).toEqual([{ count: 1, kind: 'piece', weightKg: 12.5 }]);
    expect(linesBody([line({ count: '3', kind: 'euro_pallet', weightKg: '240', lengthCm: '120', widthCm: '80', heightCm: '144,6', contents: ' Tiles ', marks: ' P-1 ' })])).toEqual([{ count: 3, kind: 'euro_pallet', weightKg: 240, lengthCm: 120, widthCm: 80, heightCm: 145, contents: 'Tiles', marks: 'P-1' }]);
  });

  it('are added up as the server adds them: the count, the weight, the space and the loading floor', () => {
    const three = line({ count: '3', kind: 'euro_pallet', weightKg: '240', lengthCm: '120', widthCm: '80', heightCm: '145' });
    // Three Euro pallets side by side take 1.2 m of the floor.
    expect(totalsOf([three])).toEqual({ packages: 3, weightKg: 720, volumeM3: 4.18, loadingMetres: 1.2 });
    // A roll cage of no size known: the number and the weight are still said, the space and the floor are not.
    expect(totalsOf([three, line({ kind: 'roll_cage', weightKg: '80,5' })])).toEqual({ packages: 4, weightKg: 800.5 });
    // Without a height the floor is known, and the space is not.
    expect(totalsOf([{ ...three, heightCm: '' }])).toEqual({ packages: 3, weightKg: 720, loadingMetres: 1.2 });
    // A line that is not finished is not counted, and no space or floor is said of a part of a load.
    expect(totalsOf([three, line({ weightKg: '' })])).toEqual({ packages: 3, weightKg: 720 });
    expect(totalsOf([])).toEqual({ packages: 0, weightKg: 0 });
  });

  it('kept on a phone, open again as they were; whatever cannot be read starts afresh', () => {
    const start = emptyLine();
    const kept = [line({ count: '3', kind: 'drum' })];
    expect(cleanLines(JSON.parse(JSON.stringify(kept)), start)).toEqual(kept);
    for (const bad of [undefined, null, 'x', [], [null], [{ kind: 'spaceship' }]]) expect(cleanLines(bad, start)).toEqual([start]);
    expect(cleanLines([{ kind: 'box', count: 3 }], start)).toEqual([{ count: '', kind: 'box', weightKg: '', lengthCm: '', widthCm: '', heightCm: '', contents: '', marks: '' }]);
    expect(cleanLines(Array.from({ length: 30 }, () => line()), start)).toHaveLength(MAX_PACKAGE_LINES);
  });

  it('a size is read as it is measured, with the height only where it is known', () => {
    expect(sizeWords({ lengthCm: 120, widthCm: 80, heightCm: 145 })).toBe('120 × 80 × 145 cm');
    expect(sizeWords({ lengthCm: 120, widthCm: 80 })).toBe('120 × 80 cm');
    expect(sizeWords({})).toBe('');
  });
});
