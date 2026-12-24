import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { NoticeKey } from './notice-words/catalog';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import type { Packaging } from './packaging';

/**
 * 2026-12-24 — WHAT A LOAD IS MADE OF: ONE CONSIGNMENT, SEVERAL PACKAGES OF DIFFERENT KINDS (the owner: "when a freight is booked it may
 * consist of different pallets etc under one consignment … Our freight booking takes only one while one delivery could exist of 3 or
 * whatever colli").
 *
 * As a forwarder's booking asks it: a line for each kind — how many, what they are, the weight of one, and its size where it is known.
 * One line of three pallets, or a line each for two pallets, a roll cage and four boxes. The load's own figures are worked out from the
 * lines and never asked twice: how many packages (CMR box 7), the weight together (box 11), the space (box 12), the biggest one's
 * measurements (what the vehicle must take) and the length of loading floor.
 *
 * Every line is one kind at one weight: two pallets that weigh differently are two lines, so each package's label says its own weight.
 */
export const PACKAGE_KINDS = ['euro_pallet', 'pallet', 'roll_cage', 'crate', 'box', 'drum', 'bag', 'bale', 'ibc', 'bundle', 'piece'] as const;
export type PackageKind = (typeof PACKAGE_KINDS)[number];

/** A load has at most so many lines, and so many packages in all (the most labels it prints). */
export const MAX_PACKAGE_LINES = 20;
export const MAX_PACKAGES = 500;

/** One line of a load: so many packages of one kind, each at this weight and size. */
export class PackageLine {
  @ApiProperty({ minimum: 1, maximum: MAX_PACKAGES, description: 'How many packages of this kind' }) @IsInt() @Min(1) @Max(MAX_PACKAGES) count!: number;
  @ApiProperty({ enum: PACKAGE_KINDS }) @IsIn(PACKAGE_KINDS) kind!: PackageKind;
  @ApiProperty({ description: 'What ONE of them weighs, packing included, in kg' }) @IsNumber() @Min(0.01) @Max(100_000) weightKg!: number;
  @ApiPropertyOptional({ description: 'The size of one, in cm. Length and width go together; the height may be left out' }) @IsOptional() @IsNumber() @Min(1) @Max(2_000) lengthCm?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(1_000) widthCm?: number;
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(1) @Max(1_000) heightCm?: number;
  /** What is in them, where the packages hold different goods: on the packing list and on each one's label. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) contents?: string;
  /** The sender's own numbers on them ("P-001 to P-003"): the marks of box 6. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) marks?: string;
}

/** What anybody deciding on a load may read of its packages: never what is in them, nor the sender's own numbers. */
export class PackageLineBrief {
  @ApiProperty() count!: number;
  @ApiProperty({ enum: PACKAGE_KINDS }) kind!: PackageKind;
  @ApiProperty() weightKg!: number;
  @ApiPropertyOptional() lengthCm?: number;
  @ApiPropertyOptional() widthCm?: number;
  @ApiPropertyOptional() heightCm?: number;
}

/** How the packages are told apart, as the sender said: our label, the receiver's name written on each, or the sender's own labels. */
export const MARKINGS = ['labels', 'name', 'own'] as const;
export type Marking = (typeof MARKINGS)[number];

export class PackageLineDto extends PackageLine {}

/** The load's figures, as its lines give them. */
export interface PackingFigures {
  packages: number;
  weightKg: number;
  packaging: Packaging;
  /** The biggest of them, longest side first: what the vehicle must take. Only where every line is measured. */
  dimensionsCm?: [number, number, number];
  volumeM3?: number;
  loadingMetres?: number;
}

const two = (n: number) => Math.round(n * 100) / 100;

const PACKED: Record<PackageKind, Packaging> = { euro_pallet: 'palletised', pallet: 'palletised', roll_cage: 'palletised', crate: 'piece', box: 'piece', drum: 'drummed', bag: 'bagged', bale: 'baled', ibc: 'ibc', bundle: 'piece', piece: 'piece' };

/** How it is presented for handling (packaging.ts): one way where every line is; a mixed load with something on a base is lifted as pallets are. */
function packagingOf(lines: readonly PackageLine[]): Packaging {
  const ways = new Set(lines.map((l) => PACKED[l.kind]));
  if (ways.size === 1) return [...ways][0];
  return ways.has('palletised') || ways.has('ibc') ? 'palletised' : 'piece';
}

const measured = (l: PackageLine): l is PackageLine & { lengthCm: number; widthCm: number; heightCm: number } => Boolean(l.lengthCm && l.widthCm && l.heightCm);

/** The usable width of a trailer's floor, by which European road freight reckons loading metres. */
const TRAILER_WIDTH_CM = 240;

/**
 * LOADING METRES: the length of a trailer's floor the packages take side by side, nothing stacked (length × width ÷ 2.4 m) — what a haulier
 * asks before a price. Only where every line gives its floor size.
 */
export function loadingMetresOf(lines: readonly PackageLineBrief[] | undefined): number | undefined {
  if (!lines?.length || !lines.every((l) => l.lengthCm && l.widthCm)) return undefined;
  const cm = lines.reduce((sum, l) => sum + (l.count * l.lengthCm! * l.widthCm!) / TRAILER_WIDTH_CM, 0);
  return Math.max(0.1, Math.ceil(cm / 10 - 1e-9) / 10);
}

export function volumeOf(lines: readonly PackageLine[] | undefined): number | undefined {
  if (!lines?.length || !lines.every(measured)) return undefined;
  const m3 = lines.reduce((sum, l) => sum + (l.count * l.lengthCm! * l.widthCm! * l.heightCm!) / 1_000_000, 0);
  return Math.max(0.001, Math.round(m3 * 1000) / 1000);
}

export function figuresOf(lines: readonly PackageLine[]): PackingFigures {
  const all = lines.every(measured);
  const sides = all ? lines.map((l) => [l.lengthCm!, l.widthCm!, l.heightCm!].sort((a, b) => b - a)) : [];
  const volumeM3 = volumeOf(lines);
  const loadingMetres = loadingMetresOf(lines);
  return {
    packages: lines.reduce((sum, l) => sum + l.count, 0),
    weightKg: two(lines.reduce((sum, l) => sum + l.count * l.weightKg, 0)),
    packaging: packagingOf(lines),
    ...(all ? { dimensionsCm: [0, 1, 2].map((i) => Math.max(...sides.map((s) => s[i]))) as [number, number, number] } : {}),
    ...(volumeM3 ? { volumeM3 } : {}),
    ...(loadingMetres ? { loadingMetres } : {}),
  };
}

/** The lines as they are kept: checked, their texts trimmed. Refused in words where one cannot be read. */
export function cleanLines(lines: readonly PackageLine[] | undefined): PackageLine[] | undefined {
  if (!lines?.length) return undefined;
  if (lines.length > MAX_PACKAGE_LINES) throw refused('INVALID_INPUT', said('refuse.dispatch.tooManyPackageLines', { most: MAX_PACKAGE_LINES }), { field: 'packageLines' });
  const clean = lines.map((l) => {
    if (!Number.isInteger(l.count) || l.count < 1 || !(PACKAGE_KINDS as readonly string[]).includes(l.kind) || !(l.weightKg > 0)) {
      throw refused('INVALID_INPUT', said('refuse.dispatch.packageLineIncomplete'), { field: 'packageLines' });
    }
    // A length without its width says nothing of the floor it takes, nor a height alone of anything.
    if (Boolean(l.lengthCm) !== Boolean(l.widthCm) || (l.heightCm && !l.lengthCm)) throw refused('INVALID_INPUT', said('refuse.dispatch.packageSizeIncomplete'), { field: 'packageLines' });
    return {
      count: l.count,
      kind: l.kind,
      weightKg: two(l.weightKg),
      ...(l.lengthCm && l.widthCm ? { lengthCm: Math.round(l.lengthCm), widthCm: Math.round(l.widthCm) } : {}),
      ...(l.heightCm ? { heightCm: Math.round(l.heightCm) } : {}),
      ...(l.contents?.trim() ? { contents: l.contents.trim().slice(0, 120) } : {}),
      ...(l.marks?.trim() ? { marks: l.marks.trim().slice(0, 80) } : {}),
    };
  });
  const packages = clean.reduce((sum, l) => sum + l.count, 0);
  if (packages > MAX_PACKAGES) throw refused('INVALID_INPUT', said('refuse.dispatch.tooManyPackages', { most: MAX_PACKAGES }), { field: 'packageLines' });
  return clean;
}

/** Kilograms a load's own weight may differ from its lines' sum: a system that rounds each of them to a whole kilogram. */
const ROUNDING_KG = 1;

/**
 * THE LOAD WITH ITS LINES' FIGURES, asked at every door before anything is worked out from its weight. A count or a weight that says
 * something else than the lines is refused, never quietly put right: one of the two is wrong, and only the sender knows which.
 */
export function withPacking<T extends { weightKg: number; packages?: number; packaging?: Packaging; volumeM3?: number; packageLines?: PackageLine[] }>(load: T): { load: T; figures?: PackingFigures } {
  const lines = cleanLines(load.packageLines);
  if (!lines) {
    const { packageLines: _none, ...rest } = load;
    return { load: rest as T };
  }
  const figures = figuresOf(lines);
  if (load.packaging === 'loose') throw refused('INVALID_INPUT', said('refuse.dispatch.looseHasNoPackages'), { field: 'packageLines' });
  if (load.packages != null && load.packages !== figures.packages) throw refused('INVALID_INPUT', said('refuse.dispatch.packagesDoNotAddUp', { lines: figures.packages, load: load.packages }), { field: 'packages' });
  if (Math.abs(load.weightKg - figures.weightKg) > Math.max(ROUNDING_KG, lines.length)) throw refused('INVALID_INPUT', said('refuse.dispatch.weightDoesNotAddUp', { lines: figures.weightKg, load: load.weightKg }), { field: 'weightKg' });
  return {
    load: {
      ...load,
      packageLines: lines,
      packages: figures.packages,
      weightKg: figures.weightKg,
      packaging: load.packaging ?? figures.packaging,
      // The space the sender gave stands (what is stacked takes less); else the packages' own.
      ...(load.volumeM3 == null && figures.volumeM3 && figures.volumeM3 <= 150 ? { volumeM3: Math.max(0.01, two(figures.volumeM3)) } : {}),
    },
    figures,
  };
}

/** The packages as anybody deciding on the load reads them. */
export function briefOf(lines: readonly PackageLine[]): PackageLineBrief[] {
  return lines.map(({ count, kind, weightKg, lengthCm, widthCm, heightCm }) => ({ count, kind, weightKg, ...(lengthCm ? { lengthCm } : {}), ...(widthCm ? { widthCm } : {}), ...(heightCm ? { heightCm } : {}) }));
}

/** What a list or a card says of a load's packages: how many, of what, and the loading floor they take. */
export function packingView(f: { packages?: number; packageLines?: PackageLine[] }, whole: boolean): { packages?: number; packageLines?: PackageLine[]; loadingMetres?: number } {
  const loadingMetres = loadingMetresOf(f.packageLines);
  return {
    ...(f.packages ? { packages: f.packages } : {}),
    ...(f.packageLines?.length ? { packageLines: whole ? f.packageLines.map((l) => ({ ...l })) : briefOf(f.packageLines) } : {}),
    ...(loadingMetres ? { loadingMetres } : {}),
  };
}

/** The word for a kind, in every language (notice-words note-boxes.ts). */
export const kindKey = (kind: PackageKind): NoticeKey => `packing.kind.${kind}`;

/** A kind in English: the label, the note and the packing list are in English first. */
export const KIND_ENGLISH: Record<PackageKind, string> = {
  euro_pallet: 'Euro pallet',
  pallet: 'Pallet',
  roll_cage: 'Roll cage',
  crate: 'Crate',
  box: 'Box',
  drum: 'Drum',
  bag: 'Bag',
  bale: 'Bale',
  ibc: 'IBC tank',
  bundle: 'Bundle',
  piece: 'Piece',
};

/** "2 × Euro pallet, 1 × Roll cage": a count before a word, so no language needs a plural. */
export function linesInWords(lines: readonly PackageLineBrief[]): string {
  return lines.map((l) => `${l.count} × ${KIND_ENGLISH[l.kind]}`).join(', ');
}

/** The size of one, as it is printed: "120 × 80 × 145 cm". */
export function sizeInWords(l: PackageLineBrief): string {
  return l.lengthCm && l.widthCm ? `${[l.lengthCm, l.widthCm, l.heightCm].filter(Boolean).join(' × ')} cm` : '';
}

/** Each package by itself, in the order its label is numbered: the line it is on, for its own weight, kind and contents. */
export function packagesOneByOne(lines: readonly PackageLine[]): PackageLine[] {
  return lines.flatMap((l) => Array.from({ length: l.count }, () => l));
}
