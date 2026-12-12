import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ExportConsignment } from './export.types';
import type { ImportConsignment } from './import.types';
import type { Quote } from './quote.types';
import { standing } from './clearance-steps';
import type { AbroadParcelRow } from './border-parcels.controller';

/*
 * 2026-12-11 — THE CLEARING DESK (the clearing-agent plan, part 1; the owner, D3: "one desk; the three sections stay as views of
 * it"). Every file a clearing agent holds — imports and exports it is appointed on, parcels into the countries it accepted, and a
 * country it was named for but has not yet accepted — as one list: what waits on the agent first, then what waits on customs,
 * then on the other party, then what is done.
 *
 * READ OFF THE FILES, never kept: a desk stored beside the imports could disagree with them. Pure, so a test reads the rules.
 * Nothing here is a score: "since" is how long the file has waited at its present step, shown so the oldest is seen first,
 * never added up into anybody's record.
 */

export const DESK_KINDS = ['import', 'export', 'parcel', 'country', 'mandate', 'freight'] as const;
export type DeskKind = (typeof DESK_KINDS)[number];

/** Whose move it is. Customs' own doing is apart, as holds are (agent-record.ts): never counted against anybody. */
export const DESK_WAITING = ['you', 'customs', 'them', 'done'] as const;
export type DeskWaiting = (typeof DESK_WAITING)[number];

export const DESK_STEPS = [
  // the agent's move
  'accept_country',
  'accept_mandate',
  'publish_list',
  'check_papers',
  'give_entry',
  'quote_fee',
  'answer_hold',
  'record_customs',
  // 2026-12-11 — part 4: the papers and the fee are done, and the declaration is not lodged yet.
  'declare',
  // customs'
  'held',
  'awaiting_release',
  // the other party's
  'papers_missing',
  'fee_agreement',
  'to_port',
  'on_the_way',
  'duty_unpaid',
  // done
  'released',
  'loaded',
] as const;
export type DeskStep = (typeof DESK_STEPS)[number];

export class DeskRow {
  @ApiProperty({ enum: DESK_KINDS }) kind: DeskKind;
  /** The import, export or parcel id — or the country code for a country not yet accepted. What a tap opens. */
  @ApiProperty() id: string;
  @ApiProperty() code: string;
  /** The goods, or the parcel's contents. */
  @ApiProperty() title: string;
  /** The trader on the other side; for a parcel, the carrier bringing it. */
  @ApiPropertyOptional() party?: string;
  /** Where it is cleared: the port, or the arrival country. */
  @ApiPropertyOptional() place?: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: DESK_WAITING }) waiting: DeskWaiting;
  @ApiProperty({ enum: DESK_STEPS }) step: DeskStep;
  /** How many papers the step is about, where it is about papers. */
  @ApiPropertyOptional() count?: number;
  /** When the file reached this step, as near as the file says. */
  @ApiProperty() since: string;
}

export class DeskView {
  @ApiProperty({ type: [DeskRow] }) rows: DeskRow[];
  /** How many files wait on the agent itself. */
  @ApiProperty() yours: number;
}

/** A finished file stays on the desk this long, so the agent sees what it closed this month, then leaves. */
export const DONE_KEPT_DAYS = 30;

const latest = (...at: Array<string | undefined>): string => at.filter((x): x is string => Boolean(x)).sort().pop() ?? '';
const earliest = (...at: Array<string | undefined>): string => at.filter((x): x is string => Boolean(x)).sort()[0] ?? '';

/** One import, from the agent's side. */
export function importDeskRow(c: ImportConsignment, fee: Quote | undefined, importerName: string): DeskRow {
  const base = { kind: 'import' as const, id: c.importId, code: c.code, title: c.goodsDescription, party: importerName, place: c.destPort, country: c.destCountry };
  const releasedAt = (c as { releasedAt?: string }).releasedAt;
  if (releasedAt) return { ...base, waiting: 'done', step: 'released', since: releasedAt };
  const openHolds = (c.customsHolds ?? []).filter((h) => !h.releasedAt);
  // A hold the importer recorded and the agent has not yet given its own account of: the agent's to answer.
  const unanswered = openHolds.find((h) => h.recordedBy !== c.agentEntityId && h.accounts.length < 2);
  if (unanswered) return { ...base, waiting: 'you', step: 'answer_hold', since: unanswered.recordedAt };
  if (!c.required.length) return { ...base, waiting: 'you', step: 'publish_list', since: c.appointedAt ?? c.createdAt };
  const toCheck = c.required.filter((r) => r.documentId && !r.acceptedAt && !r.rejectedAt);
  if (toCheck.length) return { ...base, waiting: 'you', step: 'check_papers', count: toCheck.length, since: earliest(...toCheck.map((r) => r.suppliedAt)) };
  const missing = c.required.filter((r) => !r.documentId || r.rejectedAt);
  if (missing.length) return { ...base, waiting: 'them', step: 'papers_missing', count: missing.length, since: latest(...missing.map((r) => r.rejectedAt ?? r.addedAt)) };
  if (!fee) return { ...base, waiting: 'you', step: 'quote_fee', since: latest(...c.required.map((r) => r.acceptedAt)) };
  if (!fee.agreedAt) return { ...base, waiting: 'them', step: 'fee_agreement', since: c.fee?.quotedAt ?? fee.createdAt };
  if (openHolds.length) return { ...base, waiting: 'customs', step: 'held', since: earliest(...openHolds.map((h) => h.at)) };
  const declared = standing(c.steps, 'declared');
  if (!declared) return { ...base, waiting: 'you', step: 'declare', since: latest(fee.agreedAt, ...c.required.map((r) => r.acceptedAt)) };
  return { ...base, waiting: 'customs', step: 'awaiting_release', since: latest(fee.agreedAt, declared.at, ...c.required.map((r) => r.acceptedAt)) };
}

/**
 * One export, from the agent's side. The export entry is the agent's own paper: given by it, it stands accepted. 2026-12-11
 * (part 4): a hold the exporter recorded is the agent's to answer; once the fee is agreed the file waits on customs' release,
 * and after the release on the exporter's box.
 */
export function exportDeskRow(c: ExportConsignment, fee: Quote | undefined, exporterName: string): DeskRow {
  const base = { kind: 'export' as const, id: c.exportId, code: c.code, title: c.goodsDescription, party: exporterName, place: c.loadingPort, country: c.originCountry };
  if (c.loaded) return { ...base, waiting: 'done', step: 'loaded', since: c.loaded.at };
  const openHolds = (c.customsHolds ?? []).filter((h) => !h.releasedAt);
  const unanswered = openHolds.find((h) => h.recordedBy !== c.agent?.entityId && h.accounts.length < 2);
  if (unanswered) return { ...base, waiting: 'you', step: 'answer_hold', since: unanswered.recordedAt };
  const toCheck = c.papers.filter((p) => p.key !== 'export_entry' && p.suppliedAt && !p.acceptedAt && !p.refusedAt);
  if (toCheck.length) return { ...base, waiting: 'you', step: 'check_papers', count: toCheck.length, since: earliest(...toCheck.map((p) => p.suppliedAt)) };
  const missing = c.papers.filter((p) => p.key !== 'export_entry' && !p.optional && (!p.suppliedAt || p.refusedAt));
  if (missing.length) return { ...base, waiting: 'them', step: 'papers_missing', count: missing.length, since: latest(c.agent?.appointedAt, ...missing.map((p) => p.refusedAt ?? p.addedAt)) };
  const entry = c.papers.find((p) => p.key === 'export_entry');
  if (entry && !entry.suppliedAt) return { ...base, waiting: 'you', step: 'give_entry', since: latest(c.agent?.appointedAt, ...c.papers.map((p) => p.acceptedAt)) };
  if (!fee) return { ...base, waiting: 'you', step: 'quote_fee', since: latest(c.agent?.appointedAt, entry?.suppliedAt) };
  if (!fee.agreedAt) return { ...base, waiting: 'them', step: 'fee_agreement', since: c.fee?.quotedAt ?? fee.createdAt };
  if (openHolds.length) return { ...base, waiting: 'customs', step: 'held', since: earliest(...openHolds.map((h) => h.at)) };
  const released = standing(c.steps, 'released');
  // 2026-12-11 (W3) — customs release goods it can examine: until the load to the port is posted, the move is the exporter's.
  if (!released && !c.ladenFreightId) return { ...base, waiting: 'them', step: 'to_port', since: latest(fee.agreedAt, entry?.suppliedAt) };
  if (!released) return { ...base, waiting: 'customs', step: 'awaiting_release', since: latest(fee.agreedAt, entry?.suppliedAt) };
  return { ...base, waiting: 'them', step: 'to_port', since: latest(fee.agreedAt, entry?.suppliedAt, released.at) };
}

/**
 * 2026-12-12 — ONE ROAD LOAD ACROSS A BORDER, from its agent's side (part 7). The import side: its declaration first — on the
 * Moyale manifest there, recorded as a step at any other border (part 7's W1) — then customs' release, which the agent records; the
 * export side: its own entry, then the load is on its way. Released, delivered or called off, it is done.
 */
export function freightDeskRow(input: {
  freight: { freightId: string; code: string; description: string; status: string; pickupCountry?: string; destCountry?: string; pickedUpAt?: string; deliveredAt?: string; createdAt?: string };
  sides: Array<'export' | 'import'>;
  appointedAt: string;
  release?: { at: string };
  shipperName: string;
  /** Each side's declaration, wherever it was given: the manifest or the agent's step. */
  declared: { export?: { at: string }; import?: { at: string } };
}): DeskRow {
  const f = input.freight;
  const importSide = input.sides.includes('import');
  const base = { kind: 'freight' as const, id: f.freightId, code: f.code, title: f.description, party: input.shipperName, country: (importSide ? f.destCountry : f.pickupCountry) ?? '' };
  if (input.release) return { ...base, waiting: 'done', step: 'released', since: input.release.at };
  if (f.status === 'delivered' || f.status === 'cancelled') return { ...base, waiting: 'done', step: 'released', since: latest(f.deliveredAt, input.appointedAt) };
  if (importSide) {
    if (!input.declared.import) return { ...base, waiting: 'you', step: 'declare', since: input.appointedAt };
    return { ...base, waiting: 'customs', step: 'awaiting_release', since: latest(input.appointedAt, input.declared.import.at) };
  }
  if (!input.declared.export) return { ...base, waiting: 'you', step: 'give_entry', since: input.appointedAt };
  return { ...base, waiting: 'them', step: 'on_the_way', since: latest(input.appointedAt, input.declared.export.at, f.pickedUpAt) };
}

/** One parcel into a country the agent clears in. */
export function parcelDeskRow(row: AbroadParcelRow, since: string): DeskRow | null {
  const base = { kind: 'parcel' as const, id: row.parcelId, code: row.parcelId, title: row.contents, party: row.carrier, place: row.arrival, country: row.to, since };
  switch (row.step) {
    case 'customs':
      return { ...base, waiting: 'you', step: 'record_customs' };
    case 'held':
      return { ...base, waiting: 'them', step: 'duty_unpaid' };
    case 'coming':
      return { ...base, waiting: 'them', step: 'on_the_way' };
    default:
      // Not yet handed to the route's carrier, or given up by its sender: nothing for the agent.
      return null;
  }
}

/** A country staff named the agent for, not yet accepted: until it is, no parcel waits for it. */
export function countryDeskRow(country: { country: string; name: string }, namedAt: string): DeskRow {
  return { kind: 'country', id: country.country, code: country.country, title: country.name, country: country.country, waiting: 'you', step: 'accept_country', since: namedAt };
}

/** 2026-12-11 — an authorisation a trader signed for this agent, not yet accepted: the agent's move (the clearing-agent plan, part 2). */
export function mandateDeskRow(m: { mandateId: string; code: string; countries: string[]; signedAt?: string }, traderName: string): DeskRow {
  return { kind: 'mandate', id: m.mandateId, code: m.code, title: traderName, party: traderName, country: m.countries[0] ?? '', waiting: 'you', step: 'accept_mandate', since: m.signedAt ?? '' };
}

const ORDER: Record<DeskWaiting, number> = { you: 0, customs: 1, them: 2, done: 3 };

/** The desk in order: the agent's own moves first, the longest-waiting at the top; done last, the newest first, a month at most. */
export function deskOf(rows: Array<DeskRow | null>, now: number = Date.now()): DeskView {
  const keptFrom = new Date(now - DONE_KEPT_DAYS * 86_400_000).toISOString();
  const shown = rows.filter((r): r is DeskRow => Boolean(r)).filter((r) => r.waiting !== 'done' || r.since >= keptFrom);
  shown.sort((a, b) => ORDER[a.waiting] - ORDER[b.waiting] || (a.waiting === 'done' ? b.since.localeCompare(a.since) : a.since.localeCompare(b.since)) || a.code.localeCompare(b.code));
  return { rows: shown, yours: shown.filter((r) => r.waiting === 'you').length };
}
