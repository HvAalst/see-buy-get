import { useEffect, useState } from 'preact/hooks';
import { useT } from './i18n';
import { onLaunch } from './launch';

/**
 * 2026-12-17 (q4 2) — A BOX NOTICE POINTS AT THE BOX. A closed box's notice opens its screen (the driver's loads, the hub's "Drop a bag",
 * the console's Awaiting disposal) and names the boxes it is about (`?box=…`, shared/launch.ts). The card that lists them asks here:
 * each box named is marked — the edge the screens already draw for a row a notice named (`row--sought` on a phone, an outline in the
 * console) and "This one" in words, never a colour alone — and the first is brought into the middle of the screen, the reader's place
 * moved to it. The common practice of a deep link to a record: the list it is on, opened at the record and the record marked.
 */
export interface SoughtBoxes {
  ids: readonly string[];
  /** A new link each time, though it names the same box: brought into sight again. */
  seq: number;
}

/** The boxes the last link named, for the card that lists them; null until one does. Call it before any early return. */
export function useSoughtBoxes(): SoughtBoxes | null {
  const [sought, setSought] = useState<SoughtBoxes | null>(null);
  useEffect(() => onLaunch('box', (ids) => setSought((was) => ({ ids, seq: (was?.seq ?? 0) + 1 }))), []);
  return sought;
}

/**
 * 2026-12-17 (round 5, V1/V2) — THE RECORD-CHECK LINE A NOTICE POINTS AT (`?record=<id>`, shared/launch.ts): a driver's in the Fleet app, a
 * fleet office's in the console. The same marking as a box — "This one" in words and the edge, brought into sight — read by the card
 * that lists the line. Call it before any early return.
 */
export function useSoughtRecord(): SoughtBoxes | null {
  const [sought, setSought] = useState<SoughtBoxes | null>(null);
  useEffect(() => onLaunch('record', (id) => setSought((was) => ({ ids: [id], seq: (was?.seq ?? 0) + 1 }))), []);
  return sought;
}

/** The element id of a record-check line, the same in every card: what the screen brings into sight. */
export function recordRowId(id: string): string {
  return `record-${id}`;
}

/** Brings the named line into the middle of the screen and moves the reader's place to it, once per link, as soon as it is drawn. */
export function useBringIntoSight(rowId: string | undefined, seq: number | undefined, drawn: boolean): void {
  useEffect(() => {
    if (!rowId || !drawn || typeof document === 'undefined') return;
    const row = document.getElementById(rowId);
    row?.scrollIntoView?.({ block: 'center' });
    row?.focus?.({ preventScroll: true });
  }, [rowId, seq, drawn]);
}

/** Whether this box is one the link named. */
export function isSought(sought: SoughtBoxes | null, parcelId: string): boolean {
  return Boolean(sought?.ids.includes(parcelId));
}

/** The first box named that is among these rows: the one brought into sight. */
export function leadOf(sought: SoughtBoxes | null, rows: ReadonlyArray<{ parcelId: string }>): string | undefined {
  return sought?.ids.find((id) => rows.some((r) => r.parcelId === id));
}

/** The element id of a box's row, the same in every card: what the screen brings into sight. */
export function boxRowId(parcelId: string): string {
  return `box-${parcelId}`;
}

/**
 * "This one", inside the marked row — a pill on a phone, a tag in the console. The lead box's mark brings its row into the middle of
 * the screen and moves the reader's place to it as it is drawn: on whichever page the row turns up, once per link.
 */
export function SoughtMark({ parcelId, sought, lead, inConsole = false }: { parcelId: string; sought: SoughtBoxes; lead: boolean; inConsole?: boolean }) {
  const t = useT();
  useEffect(() => {
    if (!lead || typeof document === 'undefined') return;
    const row = document.getElementById(boxRowId(parcelId));
    row?.scrollIntoView?.({ block: 'center' });
    row?.focus?.({ preventScroll: true });
  }, [lead, sought.seq, parcelId]);
  return <span class={inConsole ? 'ctag ctag--info' : 'pill pill--info'}>{t('common.thisOne')}</span>;
}
