import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-11 — THE CLEARANCE, STEP BY STEP (the clearing-agent plan, part 4; no decision needed). What a customs system
 * shows its agent — lodged, assessed, paid, released, out of the gate (ASYCUDA, KenTrade, the EU's import systems all read
 * so) — recorded on the file by the appointed agent, in its own name, with the date it happened and, for the declaration,
 * the entry number customs gave it. Customs' own acts (selected, examined, queried) stay the customs holds they already
 * are, and the timeline shows them apart as customs' doing.
 *
 * Pure, and shared by imports and exports. Nothing here is a score: no step is timed against another, none enters the
 * agent's record, and nothing is worked out — no duty, no forecast. A step recorded wrongly is taken back with a reason,
 * never erased: the file keeps what was said and that it was withdrawn. A release, once recorded, stands — a split chain
 * mints its delivery leg on it — and if customs takes it back, that is a hold.
 *
 * No order is forced between the steps: a container leaves a port under bond before it is released, and a declaration
 * may be lodged before the goods arrive. Each step is recorded once while it stands.
 */
export const CLEARANCE_STEPS = ['declared', 'assessed', 'duty_paid', 'released', 'out_of_port'] as const;
export type ClearanceStepKey = (typeof CLEARANCE_STEPS)[number];

/** The steps kept in a file's list; the release is kept where it always was (`releasedAt`), because a leg waits on it. */
export const LISTED_STEPS = ['declared', 'assessed', 'duty_paid', 'out_of_port'] as const satisfies readonly ClearanceStepKey[];
export type ListedStepKey = (typeof LISTED_STEPS)[number];

/**
 * On an export the agent records these; the declaration is the export entry it gives on the papers list, and the loading on
 * board is the exporter's word on the box. Nothing waits on an export's release, so it is kept in the list.
 */
export const EXPORT_STEPS = ['assessed', 'duty_paid', 'released'] as const satisfies readonly ClearanceStepKey[];

/** A step taken back: when, by whom and why. Declared above its user (the swagger plugin's temporal dead zone). */
export class ClearanceStepWithdrawal {
  @ApiProperty() at: string;
  @ApiProperty() by: string;
  @ApiProperty() reason: string;
}

/** One step as the agent recorded it. */
export class ClearanceStep {
  @ApiProperty({ enum: CLEARANCE_STEPS }) key: ClearanceStepKey;
  /** When it happened, as the agent says: its date, not ours — we were not at the counter. */
  @ApiProperty() at: string;
  /** The entry number of the declaration; on any other step, a reference the agent wants kept (a receipt, a gate pass). */
  @ApiPropertyOptional() reference?: string;
  @ApiPropertyOptional() note?: string;
  @ApiProperty() by: string;
  @ApiProperty() recordedAt: string;
  @ApiPropertyOptional({ type: ClearanceStepWithdrawal }) withdrawn?: ClearanceStepWithdrawal;
}

export const TIMELINE_KINDS = ['papers_complete', ...CLEARANCE_STEPS, 'loaded', 'held', 'hold_ended'] as const;
export type TimelineKind = (typeof TIMELINE_KINDS)[number];

/**
 * One line of the timeline: the agent's act, customs' doing, or the trader's word (an export's loading on board) — said apart,
 * never blended.
 */
export class ClearanceTimelineEntry {
  @ApiProperty({ enum: TIMELINE_KINDS }) kind: TimelineKind;
  @ApiProperty({ enum: ['agent', 'customs', 'trader'] }) who: 'agent' | 'customs' | 'trader';
  @ApiProperty() at: string;
  @ApiPropertyOptional() reference?: string;
  @ApiPropertyOptional() note?: string;
  @ApiPropertyOptional() by?: string;
  /** Recorded by SeeBuyGet staff (the release only, from before part 4): the name is staff's alone. */
  @ApiPropertyOptional() byStaff?: boolean;
  @ApiPropertyOptional({ type: ClearanceStepWithdrawal }) withdrawn?: ClearanceStepWithdrawal;
  /** A hold's kind, as the customs holds name it. */
  @ApiPropertyOptional() holdKind?: string;
  /** The other party disputes the hold: shown with it, always. */
  @ApiPropertyOptional() disputed?: boolean;
  /**
   * 2026-12-11 — on "duty paid", where the quotation is itemised with a duty line (part 5, W1): `given` when every duty
   * line carries its receipt, `none` when one does not. Said beside the step, never a refusal (D5).
   */
  @ApiPropertyOptional({ enum: ['given', 'none'] }) receipt?: 'given' | 'none';
}

/** The file's clearance, oldest first, and the furthest step standing (what the consignment note prints). */
export class ClearanceTimeline {
  @ApiProperty({ type: [ClearanceTimelineEntry] }) entries: ClearanceTimelineEntry[];
  @ApiPropertyOptional({ type: ClearanceTimelineEntry }) latest?: ClearanceTimelineEntry;
}

export interface StepInput {
  key: string;
  at?: string;
  reference?: string;
  note?: string;
}

const SKEW_MS = 5 * 60_000;

/** The step as it stands, if it does: recorded and not taken back. */
export function standing(steps: readonly ClearanceStep[] | undefined, key: ClearanceStepKey): ClearanceStep | undefined {
  return (steps ?? []).find((s) => s.key === key && !s.withdrawn);
}

/** Record one step; refused before anything is written. The list returned is the file's new list. `allowed`: an import's, or an export's. */
export function recordStep(
  steps: readonly ClearanceStep[] | undefined,
  input: StepInput,
  by: string,
  now: number,
  allowed: readonly ClearanceStepKey[] = LISTED_STEPS,
): { steps: ClearanceStep[]; step: ClearanceStep } {
  const key = input.key as ClearanceStepKey;
  if (!allowed.includes(key)) throw refused('INVALID_INPUT', said('refuse.clearance.notAStep'), { field: 'key' });
  const at = input.at?.trim() || new Date(now).toISOString();
  const when = Date.parse(at);
  if (!Number.isFinite(when) || when > now + SKEW_MS) throw refused('INVALID_INPUT', said('refuse.clearance.badDay'), { field: 'at' });
  const reference = input.reference?.trim().slice(0, 60);
  if (key === 'declared' && !reference) throw refused('FIELD_REQUIRED', said('refuse.clearance.needEntry'), { field: 'reference' });
  const note = input.note?.trim().slice(0, 300);
  const already = standing(steps, key);
  if (already) {
    // Saying the same again is somebody making sure, not a second step.
    if (already.at === new Date(when).toISOString() && (already.reference ?? '') === (reference ?? '')) return { steps: [...(steps ?? [])], step: already };
    throw refused('INVALID_STATE', said('refuse.clearance.already'), { field: 'key' });
  }
  const step: ClearanceStep = { key, at: new Date(when).toISOString(), ...(reference ? { reference } : {}), ...(note ? { note } : {}), by, recordedAt: new Date(now).toISOString() };
  return { steps: [...(steps ?? []), step], step };
}

/** Take a standing step back, with why. The step stays on the file, marked. */
export function withdrawStep(
  steps: readonly ClearanceStep[] | undefined,
  key: string,
  reason: string | undefined,
  by: string,
  now: number,
  allowed: readonly ClearanceStepKey[] = LISTED_STEPS,
): { steps: ClearanceStep[]; step: ClearanceStep } {
  if ((key as ClearanceStepKey) === 'released') throw refused('INVALID_STATE', said('refuse.clearance.releaseStands'));
  if (!allowed.includes(key as ClearanceStepKey)) throw refused('INVALID_INPUT', said('refuse.clearance.notAStep'), { field: 'key' });
  const why = reason?.trim().slice(0, 300);
  if (!why) throw refused('FIELD_REQUIRED', said('refuse.clearance.needWhy'), { field: 'reason' });
  const target = standing(steps, key as ClearanceStepKey);
  if (!target) throw refused('NOT_FOUND', said('refuse.clearance.notRecorded'));
  const step: ClearanceStep = { ...target, withdrawn: { at: new Date(now).toISOString(), by, reason: why } };
  return { steps: (steps ?? []).map((s) => (s === target ? step : s)), step };
}

export interface TimelineFacts {
  steps?: readonly ClearanceStep[];
  /** When the last paper on the list was accepted, where every one is: the agent's own process finishing. */
  papersCompleteAt?: string;
  /** The release, as the file keeps it. */
  release?: { at: string; by?: string; byStaff?: boolean; reference?: string };
  holds?: ReadonlyArray<{ kind: string; at: string; releasedAt?: string; disputed: boolean }>;
  /** An export's loading on board, as the exporter recorded it: the trader's word, not the agent's. */
  loaded?: { at: string; by?: string };
  /** 2026-12-11 — whether the quotation's duty lines carry their receipts: said beside "duty paid" (W1). */
  dutyReceipt?: 'given' | 'none';
}

/** The duty lines' receipts on an itemised quotation: given, none, or nothing to say where it has no duty line. */
export function dutyReceiptOf(fee: { lines?: ReadonlyArray<{ kind: string; receipt?: unknown }> } | undefined): 'given' | 'none' | undefined {
  const duty = (fee?.lines ?? []).filter((l) => l.kind === 'duty_tax');
  if (!duty.length) return undefined;
  return duty.every((l) => l.receipt) ? 'given' : 'none';
}

const ORDER: readonly TimelineKind[] = TIMELINE_KINDS;

/** The timeline, oldest first; the furthest step standing, or a hold still open, as `latest`. */
export function timelineOf(f: TimelineFacts): ClearanceTimeline {
  const entries: ClearanceTimelineEntry[] = [];
  if (f.papersCompleteAt) entries.push({ kind: 'papers_complete', who: 'agent', at: f.papersCompleteAt });
  for (const s of f.steps ?? []) {
    entries.push({ kind: s.key, who: 'agent', at: s.at, ...(s.reference ? { reference: s.reference } : {}), ...(s.note ? { note: s.note } : {}), by: s.by, ...(s.withdrawn ? { withdrawn: s.withdrawn } : {}), ...(s.key === 'duty_paid' && f.dutyReceipt ? { receipt: f.dutyReceipt } : {}) });
  }
  if (f.loaded) entries.push({ kind: 'loaded', who: 'trader', at: f.loaded.at, ...(f.loaded.by ? { by: f.loaded.by } : {}) });
  if (f.release) entries.push({ kind: 'released', who: 'agent', at: f.release.at, ...(f.release.reference ? { reference: f.release.reference } : {}), ...(f.release.by ? { by: f.release.by } : {}), ...(f.release.byStaff ? { byStaff: true } : {}) });
  for (const h of f.holds ?? []) {
    entries.push({ kind: 'held', who: 'customs', at: h.at, holdKind: h.kind, ...(h.disputed ? { disputed: true } : {}) });
    if (h.releasedAt) entries.push({ kind: 'hold_ended', who: 'customs', at: h.releasedAt, holdKind: h.kind });
  }
  entries.sort((a, b) => a.at.localeCompare(b.at) || ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  const open = [...(f.holds ?? [])].filter((h) => !h.releasedAt).sort((a, b) => b.at.localeCompare(a.at))[0];
  const furthest = entries
    .filter((e) => e.who !== 'customs' && !e.withdrawn && e.kind !== 'papers_complete')
    .sort((a, b) => ORDER.indexOf(b.kind) - ORDER.indexOf(a.kind) || b.at.localeCompare(a.at))[0];
  const latest = open ? entries.find((e) => e.kind === 'held' && e.at === open.at && e.holdKind === open.kind) : furthest;
  return { entries, ...(latest ? { latest } : {}) };
}

/** Box 13 of the consignment note: the furthest customs step, in the note's own English; a hold open says so first. */
export function customsNoteLine(t: ClearanceTimeline, port: string, day: (iso: string) => string): string | undefined {
  const l = t.latest;
  if (!l) return undefined;
  const words: Record<TimelineKind, string> = {
    papers_complete: 'papers complete',
    declared: 'declared',
    assessed: 'duty assessed',
    duty_paid: 'duty paid',
    released: 'released',
    out_of_port: 'out of the port',
    loaded: 'loaded on board',
    held: 'held by customs',
    hold_ended: 'hold ended',
  };
  const ref = l.kind === 'declared' && l.reference ? `, entry ${l.reference}` : '';
  // A hold is recorded by either party, and the loading is the exporter's word: neither is said to be the agent's.
  return `Customs at ${port}: ${words[l.kind]} on ${day(l.at)}${ref}, ${l.who === 'agent' ? 'as the clearing agent recorded it' : 'as recorded on the file'}`;
}
