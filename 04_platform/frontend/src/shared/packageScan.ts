import { ssccOfScan } from './scan';

/**
 * 2026-12-24 — EACH LABEL SCANNED AS THE GOODS CHANGE HANDS (the owner: "Fix both weaknesses"). A count alone misses a swap: three
 * packages counted, one of them another customer's. Our label says which package of which load it is on, so the phone can say it at
 * once — also with no signal, for what a load's labels read as comes with the load (backend package-scan.ts).
 */
export interface LabelCodes {
  /** The tracking key in the square code on every label. */
  key: string;
  /** How many packages the load says there are, and how many of them were taken over. */
  of: number;
  expected: number;
  /** Which were not there at the pickup, where the labels said so. */
  missing?: number[];
  /** The shipper's own barcode on each, in package order. */
  ssccs?: string[];
}

export interface PackagesScanned {
  scanned: number[];
  of: number;
  byHand?: boolean;
}
export interface LoadScans {
  pickup?: PackagesScanned;
  delivery?: PackagesScanned;
}

/**
 * What a code in front of the camera is:
 *   package     one of this load's, by its number;
 *   unnumbered  this load's, printed before a label said which package it is on;
 *   other       another load's — and which, where the driver has that one too;
 *   none        nothing of ours: the maker's own barcode on a box, the ship-to barcode of the same label.
 */
export type LabelRead<T> = { is: 'package'; no: number } | { is: 'unnumbered' } | { is: 'other'; load?: T } | { is: 'none' };

/** The tracking key and the package number in the square code of our label; a bare key where that is all there is. */
export function labelOf(raw: string): { key: string; no?: number } | null {
  const text = raw.trim();
  const fromUrl = /[?&]track=([^&#\s]+)/i.exec(text)?.[1];
  let key = fromUrl ?? text;
  try {
    key = decodeURIComponent(key);
  } catch {
    /* as it was read */
  }
  key = key.toUpperCase();
  if (!/^T-[0-9A-F]{6,}$/.test(key)) return null;
  const no = fromUrl ? Number(/[?&]p=(\d{1,3})(?=&|#|$)/.exec(text)?.[1]) : NaN;
  return { key, ...(Number.isInteger(no) && no >= 1 ? { no } : {}) };
}

export function readLabel<T extends { labels?: LabelCodes }>(raw: string, mine: LabelCodes, others: readonly T[]): LabelRead<T> {
  const sscc = ssccOfScan(raw);
  if (sscc) {
    const at = mine.ssccs?.indexOf(sscc) ?? -1;
    if (at >= 0) return { is: 'package', no: at + 1 };
    // A pallet often carries its maker's own SSCC beside ours: only one we know to be another load's is called that.
    const load = others.find((o) => o.labels?.ssccs?.includes(sscc));
    return load ? { is: 'other', load } : { is: 'none' };
  }
  const label = labelOf(raw);
  if (!label) return { is: 'none' };
  if (label.key !== mine.key.toUpperCase()) {
    const load = others.find((o) => o.labels?.key.toUpperCase() === label.key);
    return { is: 'other', ...(load ? { load } : {}) };
  }
  if (mine.of === 1) return { is: 'package', no: 1 };
  return label.no && label.no <= mine.of ? { is: 'package', no: label.no } : { is: 'unnumbered' };
}

/** Whether every package that should be there was scanned. */
export const allScanned = (labels: LabelCodes, scanned: readonly number[]): boolean => scanned.length >= labels.expected;

/** The packages still to scan, by number — or null where a hand count at the pickup left it open which ones are there. */
export function toScan(labels: LabelCodes, scanned: readonly number[]): number[] | null {
  const known = Array.from({ length: labels.of }, (_, i) => i + 1).filter((no) => !labels.missing?.includes(no));
  if (known.length !== labels.expected) return null;
  return known.filter((no) => !scanned.includes(no));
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
