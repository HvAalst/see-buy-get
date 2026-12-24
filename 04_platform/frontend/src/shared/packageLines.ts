import type { MessageKey } from './i18n';
import type { LoadScans } from './packageScan';

/**
 * 2026-12-24 — WHAT A LOAD IS MADE OF: one consignment, several packages (the owner: "when a freight is booked it may consist of
 * different pallets etc under one consignment … Our freight booking takes only one while one delivery could exist of 3 or whatever
 * colli").
 *
 * The same lines in the Send, Business and Shop apps: how many, of what kind, the weight of one, its size where it is known — and,
 * only for whoever says it, what is in them and the sender's own numbers. How many there are together, what they weigh, the space and
 * the loading floor are worked out here as the server works them out (backend packing.ts), and never asked twice.
 */
export const PACKAGE_KINDS = ['euro_pallet', 'pallet', 'roll_cage', 'crate', 'box', 'drum', 'bag', 'bale', 'ibc', 'bundle', 'piece'] as const;
export type PackageKind = (typeof PACKAGE_KINDS)[number];
export const MAX_PACKAGE_LINES = 20;
export const MAX_PACKAGES = 500;

/** The word for a kind, in the reader's language. */
export const kindKey = (kind: PackageKind): MessageKey => `packages.kind.${kind}` as MessageKey;

/** One line as it is typed. */
export interface PackageLineForm {
  count: string;
  kind: PackageKind;
  weightKg: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  contents: string;
  marks: string;
}

/** One line as the server keeps it. Contents and marks only where the reader may read them. */
export interface PackageLineView {
  count: number;
  kind: PackageKind;
  weightKg: number;
  lengthCm?: number;
  widthCm?: number;
  heightCm?: number;
  contents?: string;
  marks?: string;
}

/** What a list or a card is told of a load's packages. */
export interface PackingView {
  packages?: number;
  packageLines?: PackageLineView[];
  loadingMetres?: number;
  /** 2026-12-24 — how many its driver counted at the pickup, and the labels scanned at the pickup and at the delivery. */
  countedAtPickup?: number;
  scans?: LoadScans;
  /** …and the packing list its sender already had, attached to it. */
  ownPackingList?: { at: string; pdf: boolean };
}

/** The floor a pallet stands on, in cm: filled in with its kind, for the height is all anybody measures. */
const BASE: Partial<Record<PackageKind, [string, string]>> = { euro_pallet: ['120', '80'], pallet: ['120', '100'] };

export const emptyLine = (kind: PackageKind = 'piece', weightKg = ''): PackageLineForm => ({ count: '1', kind, weightKg, lengthCm: BASE[kind]?.[0] ?? '', widthCm: BASE[kind]?.[1] ?? '', heightCm: '', contents: '', marks: '' });

/** The line with another kind: a pallet's own floor comes with it, and goes with it — a size somebody typed stays. */
export function withKind(line: PackageLineForm, kind: PackageKind): PackageLineForm {
  const was = BASE[line.kind];
  const typed = (line.lengthCm.trim() || line.widthCm.trim()) && !(was && line.lengthCm === was[0] && line.widthCm === was[1]);
  return { ...line, kind, ...(typed ? {} : { lengthCm: BASE[kind]?.[0] ?? '', widthCm: BASE[kind]?.[1] ?? '' }) };
}

/** A number as people type it, with a comma or a point; not one: NaN. */
const num = (s: string): number => (s.trim() ? Number(s.trim().replace(',', '.')) : NaN);
const two = (n: number) => Math.round(n * 100) / 100;

/** What a line still needs, or null. */
export function lineGap(l: PackageLineForm): MessageKey | null {
  const count = num(l.count);
  if (!Number.isInteger(count) || count < 1 || count > MAX_PACKAGES) return 'packages.needCount';
  if (!(num(l.weightKg) >= 0.01)) return 'packages.needWeight';
  const given = [l.lengthCm, l.widthCm, l.heightCm].map((s) => Boolean(s.trim()));
  if (given[0] !== given[1] || (given[2] && !given[0])) return 'packages.needSize';
  if ([l.lengthCm, l.widthCm, l.heightCm].some((s) => s.trim() && !(num(s) >= 1))) return 'packages.needSize';
  return null;
}

/** What the packages still need, the first of it. */
export function linesGap(lines: readonly PackageLineForm[]): MessageKey | null {
  for (const l of lines) {
    const gap = lineGap(l);
    if (gap) return gap;
  }
  return lines.reduce((sum, l) => sum + num(l.count), 0) > MAX_PACKAGES ? 'packages.needFewer' : null;
}

/** One line for the request: only what was said. */
function lineBody(l: PackageLineForm): PackageLineView {
  const [length, width, height] = [num(l.lengthCm), num(l.widthCm), num(l.heightCm)];
  return {
    count: num(l.count),
    kind: l.kind,
    weightKg: two(num(l.weightKg)),
    ...(length && width ? { lengthCm: Math.round(length), widthCm: Math.round(width) } : {}),
    ...(length && width && height ? { heightCm: Math.round(height) } : {}),
    ...(l.contents.trim() ? { contents: l.contents.trim() } : {}),
    ...(l.marks.trim() ? { marks: l.marks.trim() } : {}),
  };
}
export const linesBody = (lines: readonly PackageLineForm[]): PackageLineView[] => lines.map(lineBody);

export interface PackingTotals {
  packages: number;
  weightKg: number;
  volumeM3?: number;
  loadingMetres?: number;
}

/** What they are together, of the lines that are complete: said while the form is filled in, as the server will say it. */
export function totalsOf(lines: readonly PackageLineForm[]): PackingTotals {
  const said = lines.filter((l) => !lineGap(l)).map(lineBody);
  const all = said.length > 0 && said.length === lines.length;
  const floor = all && said.every((l) => l.lengthCm && l.widthCm) ? said.reduce((sum, l) => sum + (l.count * l.lengthCm! * l.widthCm!) / 240, 0) : 0;
  const m3 = all && said.every((l) => l.heightCm) ? said.reduce((sum, l) => sum + (l.count * l.lengthCm! * l.widthCm! * l.heightCm!) / 1_000_000, 0) : 0;
  return {
    packages: said.reduce((sum, l) => sum + l.count, 0),
    weightKg: two(said.reduce((sum, l) => sum + l.count * l.weightKg, 0)),
    ...(m3 ? { volumeM3: Math.max(0.01, two(m3)) } : {}),
    ...(floor ? { loadingMetres: Math.max(0.1, Math.ceil(floor / 10 - 1e-9) / 10) } : {}),
  };
}

/** Lines kept from an earlier visit (a draft on this device): whatever cannot be read is started afresh. */
export function cleanLines(kept: unknown, start: PackageLineForm): PackageLineForm[] {
  if (!Array.isArray(kept)) return [start];
  const lines = kept.slice(0, MAX_PACKAGE_LINES).filter((l): l is PackageLineForm => Boolean(l) && typeof l === 'object' && (PACKAGE_KINDS as readonly string[]).includes((l as PackageLineForm).kind));
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  return lines.length ? lines.map((l) => ({ count: text(l.count), kind: l.kind, weightKg: text(l.weightKg), lengthCm: text(l.lengthCm), widthCm: text(l.widthCm), heightCm: text(l.heightCm), contents: text(l.contents), marks: text(l.marks) })) : [start];
}

/** The size of one, as it is read: "120 × 80 × 145 cm". */
export const sizeWords = (l: Pick<PackageLineView, 'lengthCm' | 'widthCm' | 'heightCm'>): string => (l.lengthCm && l.widthCm ? `${[l.lengthCm, l.widthCm, l.heightCm].filter(Boolean).join(' × ')} cm` : '');
