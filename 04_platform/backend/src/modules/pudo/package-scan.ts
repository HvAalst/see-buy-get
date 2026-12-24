import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Freight } from './dispatch.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-24 — EACH LABEL SCANNED AS THE GOODS CHANGE HANDS (the owner: "Fix both weaknesses"). A count alone misses a swap: three
 * packages counted and three delivered, one of them another customer's. So each of our labels says which package it is, the driver scans
 * them as they are loaded and again as they are handed over, and the note says which were scanned.
 *
 * As the parcel carriers do it: every label is asked for, and a label that cannot be read never stops the goods — the driver says they
 * checked the rest by hand, and the note says that instead.
 */

/** The address in a label's code: the load's tracking page, with the package's number where there are several. */
export function labelAddress(trackingUrl: string, no: number, count: number): string {
  return count > 1 ? `${trackingUrl}${trackingUrl.includes('?') ? '&' : '?'}p=${no}` : trackingUrl;
}

/** Which package a label's address names. A label printed before each had its number names none. */
export function packageOnLabel(text: string | null | undefined): number | undefined {
  const no = Number(/[?&]p=(\d{1,3})(?=&|#|$)/.exec(String(text ?? '').trim())?.[1]);
  return Number.isInteger(no) && no >= 1 ? no : undefined;
}

/** The packages whose label was scanned at one hand-over, of how many — and whether the driver checked the rest by hand. */
export class PackagesScanned {
  @ApiProperty({ type: [Number] }) scanned!: number[];
  @ApiProperty() of!: number;
  @ApiPropertyOptional() byHand?: boolean;
}

export class LoadScans {
  @ApiPropertyOptional({ type: PackagesScanned }) pickup?: PackagesScanned;
  @ApiPropertyOptional({ type: PackagesScanned }) delivery?: PackagesScanned;
}

/** What the driver's phone needs to know a load's labels by, kept with the load: it scans where there is no signal. */
export class LabelCodes {
  /** The tracking key in our own code on every label. */
  @ApiProperty() key!: string;
  /** How many packages the load says there are. */
  @ApiProperty() of!: number;
  /** …and how many of them were taken over: fewer, where the driver counted fewer. */
  @ApiProperty() expected!: number;
  /** Which were not there at the pickup, where the scanned labels said so. */
  @ApiPropertyOptional({ type: [Number] }) missing?: number[];
  /** The shipper's own barcode on each, in package order, where its GS1 prefix gave them. */
  @ApiPropertyOptional({ type: [String] }) ssccs?: string[];
}

type Labelled = Pick<Freight, 'labelled' | 'trackingKey' | 'packages' | 'scans' | 'countedAtPickup'>;

/** Whether a load's labels can be scanned: ours are on its packages. */
export const canScan = (f: Labelled): boolean => Boolean(f.labelled && f.trackingKey);

/** The packages not there at the pickup, where every one that was counted was also scanned: only then are they known by number. */
export function notThere(of: number, scanned: readonly number[], counted: number | undefined): number[] {
  if (counted === undefined || counted >= of || scanned.length !== counted) return [];
  return Array.from({ length: of }, (_, i) => i + 1).filter((no) => !scanned.includes(no));
}

export function labelCodesOf(f: Labelled, ssccs: readonly string[] | undefined): LabelCodes | undefined {
  if (!canScan(f)) return undefined;
  const of = f.packages ?? 1;
  const missing = notThere(of, f.scans?.pickup?.scanned ?? [], f.countedAtPickup);
  return {
    key: f.trackingKey!,
    of,
    expected: Math.max(1, Math.min(of, f.countedAtPickup ?? of)),
    ...(missing.length ? { missing } : {}),
    ...(ssccs?.length ? { ssccs: [...ssccs] } : {}),
  };
}

/** The numbers as they are kept: each once, in order. One that is not a package of this load is refused: it is another load's label. */
export function readScanned(f: Labelled, numbers: readonly number[] | undefined): number[] {
  if (!numbers?.length || !canScan(f)) return [];
  const of = f.packages ?? 1;
  const strange = numbers.find((n) => !Number.isInteger(n) || n < 1 || n > of);
  if (strange !== undefined) throw refused('INVALID_INPUT', said('refuse.dispatch.scannedPackageNotOfThisLoad', { no: strange, of }), { field: 'scannedPackages' });
  return [...new Set(numbers)].sort((a, b) => a - b);
}

/** "1–3, 5": package numbers as they read in any language. */
export function numbersSaid(numbers: readonly number[]): string {
  const runs: Array<[number, number]> = [];
  for (const n of numbers) {
    const last = runs[runs.length - 1];
    if (last && n === last[1] + 1) last[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : b === a + 1 ? `${a}, ${b}` : `${a}–${b}`)).join(', ');
}

const labels = (s: PackagesScanned): string => `label${s.scanned.length === 1 ? '' : 's'} ${numbersSaid(s.scanned)} of ${s.of} scanned`;

/** What the carrier's side of the note says of the labels at the pickup, after the count. */
export function scannedAtPickupWords(s: PackagesScanned | undefined): string {
  if (!s?.scanned.length) return '';
  if (s.scanned.length < s.of) return `; ${labels(s)}`;
  return s.of === 1 ? '; its label scanned' : '; the label of each scanned';
}

/** …and what the receiver's side says at the delivery. */
export function scannedAtDeliveryWords(s: PackagesScanned | undefined): string {
  if (!s) return '';
  if (s.scanned.length === s.of) return s.of === 1 ? '; its label scanned as it was handed over' : `; the label of each of the ${s.of} packages scanned as they were handed over`;
  if (!s.scanned.length) return s.byHand ? '; the packages checked by hand, no label scanned' : '';
  return `; ${labels(s)} as they were handed over${s.byHand ? ', the rest checked by hand' : ''}`;
}
