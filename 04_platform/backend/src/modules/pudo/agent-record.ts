import { ImportConsignment, modeOf } from './import.types';
import { AGENT_MIN_CONTAINERS } from './pudo.config';

/**
 * CL4 item 1 — THE CLEARING AGENT'S OWN RECORD, and the line through the middle of it.
 *
 * Pure functions over plain records, in the market series' and mobilisation's style: no clock, no store,
 * no service, so a figure somebody's livelihood is judged on can be reproduced exactly from the
 * containers it came from.
 *
 * WHAT MAKES THIS SLICE DIFFERENT FROM MOBILISATION is that the thing a shipper most wants to know here
 * is the thing we must never claim to know. §6:
 *
 *   > If we score clearing agents on elapsed time at the border, we systematically advertise whoever pays
 *   > bribes. An agent who is fast because they grease the queue beats a clean agent on any dashboard we
 *   > could build, and we would be publishing that as competence.
 *
 * And its general form: **absence of a seizure is not evidence of compliance.** A clean record at a
 * border is an unfalsifiable positive, and unfalsifiable positives must never be scored. So this file
 * measures NOTHING that happens at the counter. Every figure in it is about what the agent did with the
 * work in front of them, on our own timestamps, before the state was involved at all.
 *
 * THE MEASURE IS FOREKNOWLEDGE, because that is what the two real imports turned on. One agent knew every
 * document before the clearance started and a factory cleared in a morning; the other was pleasant,
 * reliable and simply did not know, and one container sat for two weeks. Nothing about the second agent
 * was slow — they were LATE TO KNOW, which is visible in our own record as a list that kept growing after
 * the importer had already started supplying it.
 *
 * FOUR RULES.
 *
 *  1. MEDIANS, NEVER MEANS. One container that sat over a public holiday must not define somebody's
 *     record, and a mean lets it. The median is what a shipper is actually asking about: the usual case.
 *  2. A THIN RECORD SHOWS AS THIN. Under AGENT_MIN_CONTAINERS there are counts and no typical times.
 *     Three containers shows three containers — not hidden, because hiding is polish, and not averaged,
 *     because a typical time from three containers is the same untruth wearing the opposite sign.
 *  3. WHAT THE STATE CONTROLS IS COUNTED, NEVER NETTED. Inspection selection, a physical examination, a
 *     queue: recorded, shown, attributed, and labelled as not the agent's doing. It is NOT subtracted
 *     from anything above it. A system that quietly discounts an agent's own figures by the holds they
 *     themselves reported has built the excuse field §6 was warning about; a reader weighs the context,
 *     the arithmetic does not.
 *  4. NO BLENDED SCORE, anywhere, ever. Blending is exactly what makes bribery look like competence.
 *     There is no weighted total in this file and there must not be one.
 */

/** One port, counted the same way as the whole — §6's per-lane rule, where the lane is a border. */
export interface AgentPortSlice {
  /** 'Mombasa', 'Djibouti' — the label the consignment carries. We do not model ports. */
  key: string;
  appointed: number;
  listed: number;
  cleared: number;
}

/**
 * WHAT THE STATE DID, as the two parties to a container account for it.
 *
 * Counted separately and shown separately. `disputed` is not a correction: the other party to that
 * container says it did not happen that way, both accounts stay on the record, and a reader sees the
 * disagreement rather than our adjudication of it — which is PRE's shape, for PRE's reason.
 */
export interface AgentHolds {
  /** Containers with at least one hold recorded against them. */
  containers: number;
  /** Holds recorded. More than one container's worth of holds can land on one container. */
  recorded: number;
  /** Of those, how many the other party to that container disputes. */
  disputed: number;
  /** By kind, most often first — so 'selected for examination' is distinguishable from 'queue'. */
  kinds: { key: string; times: number }[];
}

export interface AgentRecord {
  /** Files this company was appointed on — containers, exports, road loads, parcels (part 8). */
  appointed: number;
  /** 2026-12-12 — of those, the files that keep a papers list at all (imports and exports): `listed`'s denominator. */
  listable: number;
  /** Of those, how many they published a required list for at all. */
  listed: number;
  /** …and named a fee for. */
  quoted: number;
  /** …and that reached a road leg minted from the port: the container got moving. */
  cleared: number;
  /** Appointed, not yet finished. Not a failure and not a success yet. */
  inFlight: number;
  /**
   * 2026-12-12 — appointments the trader ended before the file cleared. Kept on the record of the agent it was given to: a
   * trader's change of mind is not the agent's failure, and a file that silently left the record would let an agent's
   * appointed count be shaped by whoever ends appointments. Counted, never timed, never subtracted from anything.
   */
  ended: number;
  /**
   * THE FOREKNOWLEDGE FIGURE: containers where the list GREW after the importer had begun supplying it.
   *
   * Counted always, thin record or not, because it is a count of things that happened rather than an
   * average — and because it is the one figure in this file that describes the two-week story. A paper
   * remembered at the counter is a paper the importer had no chance to have ready.
   */
  listedLate: number;
  /** How many papers those late additions were. One forgotten paper is not five. */
  latePapers: number;
  /** Median hours from being appointed to the first paper appearing on the list. Null while thin. */
  listHours: number | null;
  /** Median hours a supplied paper waited on the agent to accept or reject it. Null while thin. */
  checkHours: number | null;
  /** Median hours from appointment to a fee being quoted. Null while thin. */
  quoteHours: number | null;
  /**
   * 2026-12-12 (part 8) — median hours from the papers complete to the declaration lodged: the agent's own desk, nothing of the
   * state's. Null while thin.
   */
  declareHours: number | null;
  /** True when there are too few containers for a typical time. The counts are still real. */
  thin: boolean;
  /** How many containers a typical time would need, so a screen can say so without the config. */
  ratesNeed: number;
  ports: AgentPortSlice[];
  /**
   * WHAT THEY HAVE BEEN SEEN CLEARING, by mode — sea, air, road, rail.
   *
   * Here because the first version of this record could only describe containers, which is what this
   * system happens to record rather than what agents do. An agent whose speciality is air freight was
   * invisible in their own record. The two halves of the page now read together: what they SAY they
   * clear, and what we have seen — and they are allowed to disagree, because an empty record may only
   * mean that work never came through us. See RECORD_SAYS.
   */
  modes: AgentPortSlice[];
  /** 2026-12-12 (part 8) — by kind of work: import, export, road (one side of a load at a border), parcel. */
  kinds: AgentPortSlice[];
  /** §6's other half: what the state controlled. Never folded into the figures above. */
  holds: AgentHolds;
}

/**
 * WHAT WAS MEASURED AND WHAT WAS NOT — carried in the payload, never left to a screen's footnote.
 *
 * This record's failure mode is being read as a general endorsement of an agent's competence at a border,
 * which is the one thing it deliberately says nothing about.
 */
export const AGENT_MEASURED =
  'Measured, over imports, exports, road loads at a border and parcels: how quickly this agent said what papers ' +
  'a consignment would need, whether that list grew afterwards, how long supplied papers waited on them, and how long ' +
  'it took to declare once the papers were complete. Road loads and parcels are counted, never timed. Not measured: filing accuracy, duty, or ' +
  'anything that happened at the counter — scoring an agent on time at a border would advertise whoever ' +
  'pays bribes, and a clean customs record is not evidence of compliance. Holds are what the state did, ' +
  'shown apart and never subtracted from the figures above.';

/**
 * WHY AN EMPTY RECORD IS NOT A BAD RECORD — and this sentence is not politeness.
 *
 * We can only count the consignments that came through this network, and an agent's business is mostly
 * not ours: somebody who has cleared air freight at Nairobi for twenty years has a record here of nothing
 * at all until an importer on this platform appoints them. A finder that let silence read as incompetence
 * would be advertising our own coverage as somebody else's quality.
 *
 * Carried in the payload beside the figures, like every other caveat in this epic, so no screen can show
 * the counts without it.
 */
export const RECORD_SAYS =
  'This counts only the consignments handled through this network. An agent may have cleared thousands ' +
  'elsewhere and show nothing here — an empty record means we have not seen their work, not that there ' +
  'is none. What they say they clear is their own claim, and we do not check it.';

const HOUR_MS = 3_600_000;

/** The middle value. Even counts take the lower of the two middles, so a figure is always one real case. */
function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor((sorted.length - 1) / 2);
  return Math.round(sorted[mid] * 10) / 10;
}

function hoursBetween(from?: string, to?: string): number | null {
  if (!from || !to) return null;
  const a = Date.parse(from);
  const b = Date.parse(to);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b < a) return null;
  return (b - a) / HOUR_MS;
}

function slice(into: Map<string, AgentPortSlice>, key: string, add: { listed: boolean; cleared: boolean }): void {
  let row = into.get(key);
  if (!row) {
    row = { key, appointed: 0, listed: 0, cleared: 0 };
    into.set(key, row);
  }
  row.appointed += 1;
  if (add.listed) row.listed += 1;
  if (add.cleared) row.cleared += 1;
}

const byAppointed = (a: AgentPortSlice, b: AgentPortSlice) => b.appointed - a.appointed || b.cleared - a.cleared || a.key.localeCompare(b.key);

/**
 * 2026-12-12 — THE RECORD COVERS ALL THE WORK (the clearing-agent plan, part 8). An agent clears imports, exports, parcels at an
 * airport and road loads at a border; until now its record counted containers alone, so an agent whose work is exports looked
 * idle. Every file is turned into one shape and counted by the same four rules, by kind, by mode and by port.
 *
 * What a file carries is only what the AGENT controls: the papers it asked for (foreknowledge — the list complete the first
 * time), how long a supplied paper waited on it (time to answer), and how long it took to declare once the papers were complete.
 * Never border time: from declared to released is the state's, and a road load's release, a parcel's decision and a hold are
 * COUNTED, never timed. No blended score.
 */
export const AGENT_FILE_KINDS = ['import', 'export', 'road', 'parcel'] as const;
export type AgentFileKind = (typeof AGENT_FILE_KINDS)[number];

export interface AgentFile {
  kind: AgentFileKind;
  appointedAt: string;
  /** The port, airport or border it was cleared at: the label the file carries. */
  port: string;
  /** sea, air, road, rail. */
  mode: string;
  /**
   * The papers the agent listed, where the file has such a list (imports and exports). Absent on a road load and a parcel:
   * nothing there is listed, so neither counts in `listed` nor in a list's times.
   */
  papers?: Array<{ addedAt?: string; suppliedAt?: string; answeredAt?: string }>;
  quotedAt?: string;
  /** The last paper accepted, where every required one is. */
  papersCompleteAt?: string;
  /** The declaration lodged (its own date, as the agent says it). */
  declaredAt?: string;
  cleared: boolean;
  /** Still open: not cleared and not finished another way (a road load delivered without a release, a parcel given up). */
  inFlight: boolean;
  /** 2026-12-12 — the trader ended this appointment before the file cleared: counted on the agent's record, never timed. */
  ended?: boolean;
  holds: Array<{ kind: string; disputed: boolean }>;
}

/** An import consignment as a file of its agent's record. */
export function importFileOf(c: ImportConsignment): AgentFile {
  const papers = c.required ?? [];
  const complete = papers.length > 0 && papers.every((r) => r.acceptedAt && !r.rejectedAt);
  const declared = (c.steps ?? []).find((s) => s.key === 'declared' && !s.withdrawn);
  const cleared = Boolean(c.roadMintedAt);
  return {
    kind: 'import',
    appointedAt: c.appointedAt!,
    port: c.destPort || 'unknown',
    mode: modeOf(c),
    // Rejecting counts as answering: a paper sent back with a reason is the agent doing its job.
    papers: papers.map((p) => ({ addedAt: p.addedAt, suppliedAt: p.suppliedAt, answeredAt: p.acceptedAt ?? p.rejectedAt })),
    ...(c.fee?.quotedAt ? { quotedAt: c.fee.quotedAt } : {}),
    ...(complete ? { papersCompleteAt: papers.map((r) => r.acceptedAt!).sort().pop() } : {}),
    ...(declared ? { declaredAt: declared.at } : {}),
    cleared,
    inFlight: !cleared,
    holds: (c.customsHolds ?? []).map((h) => ({ kind: h.kind, disputed: (h.accounts ?? []).some((a) => a.stance === 'disputed') })),
  };
}

/**
 * 2026-12-12 — AN APPOINTMENT THE TRADER ENDED, as a file of the agent it was given to. Its papers and times are left out: the
 * list it kept may since be the next agent's, and a time cut short by somebody else's decision is nobody's time. It cleared
 * only where its own act did (a road load's release by this agent); otherwise it is counted as ended, and nothing else.
 */
export function endedFileOf(input: { kind: AgentFileKind; appointedAt: string; port: string; mode: string; cleared?: boolean }): AgentFile {
  const cleared = Boolean(input.cleared);
  return { kind: input.kind, appointedAt: input.appointedAt, port: input.port || 'unknown', mode: input.mode, cleared, inFlight: false, ...(cleared ? {} : { ended: true }), holds: [] };
}

/** An import's ended appointments for this agent (`formerAgents`), as files of its record. */
function endedImportsOf(consignments: ImportConsignment[], entityId: string): AgentFile[] {
  return consignments.flatMap((c) =>
    (c.formerAgents ?? []).filter((a) => a.agentEntityId === entityId).map((a) => endedFileOf({ kind: 'import', appointedAt: a.appointedAt, port: c.destPort, mode: modeOf(c) })),
  );
}

/** The shape of an export this file reads (export.types.ts), kept narrow so the record stays a pure function. */
export interface ExportForRecord {
  agent?: { entityId: string; appointedAt: string };
  loadingPort?: string;
  mode?: string;
  papers: Array<{ key: string; optional?: boolean; addedAt?: string; suppliedAt?: string; acceptedAt?: string; refusedAt?: string; reference?: string }>;
  fee?: { quotedAt: string };
  steps?: Array<{ key: string; withdrawn?: unknown }>;
  loaded?: unknown;
  customsHolds?: Array<{ kind: string; accounts?: Array<{ stance?: string }> }>;
}

/**
 * An export as a file of its agent's record. The export entry is the declaration (export.service.ts, clearanceOf), so it is not
 * one of the papers the exporter was asked for; cleared is released for export, or loaded on board.
 */
export function exportFileOf(c: ExportForRecord): AgentFile {
  const theirs = c.papers.filter((p) => p.key !== 'export_entry');
  const owed = theirs.filter((p) => !p.optional || p.suppliedAt);
  const complete = owed.length > 0 && owed.every((p) => p.acceptedAt && !p.refusedAt);
  const entry = c.papers.find((p) => p.key === 'export_entry' && p.reference && p.acceptedAt && p.suppliedAt);
  const cleared = Boolean((c.steps ?? []).some((s) => s.key === 'released' && !s.withdrawn) || c.loaded);
  return {
    kind: 'export',
    appointedAt: c.agent!.appointedAt,
    port: c.loadingPort || 'unknown',
    mode: c.mode ?? 'sea',
    papers: theirs.map((p) => ({ addedAt: p.addedAt, suppliedAt: p.suppliedAt, answeredAt: p.acceptedAt ?? p.refusedAt })),
    ...(c.fee?.quotedAt ? { quotedAt: c.fee.quotedAt } : {}),
    ...(complete ? { papersCompleteAt: owed.map((p) => p.acceptedAt!).sort().pop() } : {}),
    ...(entry ? { declaredAt: entry.suppliedAt } : {}),
    cleared,
    inFlight: !cleared,
    holds: (c.customsHolds ?? []).map((h) => ({ kind: h.kind, disputed: (h.accounts ?? []).some((a) => a.stance === 'disputed') })),
  };
}

/**
 * One side of a road load across a border, as a file of that side's agent. There is no papers list: the load's own papers are
 * the shipper's. Cleared: on the side it enters, the release recorded; on the side it leaves, its entry given and the load on its
 * way. Delivered or called off without that, it is finished and not cleared. Counted, never timed.
 */
export function roadFileOf(input: {
  side: 'export' | 'import';
  appointedAt: string;
  border: string;
  quotedAt?: string;
  declaredAt?: string;
  released: boolean;
  pickedUp: boolean;
  closed: boolean;
}): AgentFile {
  const cleared = input.side === 'import' ? input.released : Boolean(input.declaredAt && input.pickedUp);
  return {
    kind: 'road',
    appointedAt: input.appointedAt,
    port: input.border,
    mode: 'road',
    ...(input.quotedAt ? { quotedAt: input.quotedAt } : {}),
    ...(input.declaredAt ? { declaredAt: input.declaredAt } : {}),
    cleared,
    inFlight: !cleared && !input.closed,
    holds: [],
  };
}

/**
 * A parcel at an arrival airport whose customs decision the agent recorded. Nothing is listed or quoted on it (its fee is the
 * arrival country's, D12). Cleared: released, or held and its duty paid. Counted, never timed: the decision is customs'.
 */
export function parcelFileOf(input: { decidedAt: string; airport: string; outcome: 'released' | 'held'; paid: boolean; givenUp: boolean }): AgentFile {
  const cleared = input.outcome === 'released' || input.paid;
  return {
    kind: 'parcel',
    appointedAt: input.decidedAt,
    port: input.airport,
    mode: 'air',
    cleared,
    inFlight: !cleared && !input.givenUp,
    holds: [],
  };
}

/**
 * Build one agent's record from the containers they were appointed on — and (part 8) every other file of its work.
 *
 * THE AGENT IS DERIVED, EXACTLY AS THE HANDLE AND THE PRESENCE LEVEL ARE. There is no clearing-agent
 * registration, no capability flag and no licence with a date — CL2's first draft had that and it was
 * wrong, because being a clearing agent is not a status we award, it is work somebody was appointed to
 * do. A company that has been appointed on a container is an agent, and the evidence is the container.
 */
export function agentRecordOf(consignments: ImportConsignment[], entityId: string, _now: number = Date.now(), others: AgentFile[] = []): AgentRecord {
  const imports = consignments.filter((c) => c.agentEntityId === entityId && c.appointedAt).map(importFileOf);
  return agentRecordFrom([...imports, ...endedImportsOf(consignments, entityId), ...others]);
}

/** The record from its files, by the four rules. */
export function agentRecordFrom(files: AgentFile[]): AgentRecord {
  const ports = new Map<string, AgentPortSlice>();
  const modes = new Map<string, AgentPortSlice>();
  const kinds = new Map<string, AgentPortSlice>();

  let listable = 0;
  let listed = 0;
  let quoted = 0;
  let cleared = 0;
  let inFlight = 0;
  let ended = 0;
  let listedLate = 0;
  let latePapers = 0;
  const listTimes: number[] = [];
  const checkTimes: number[] = [];
  const quoteTimes: number[] = [];
  const declareTimes: number[] = [];

  let holdContainers = 0;
  let holdsRecorded = 0;
  let holdsDisputed = 0;
  const holdKinds = new Map<string, number>();

  for (const c of files) {
    const papers = c.papers ?? [];
    if (c.papers) listable += 1;
    const didList = papers.length > 0;
    const didClear = c.cleared;
    if (didList) listed += 1;
    if (c.quotedAt) quoted += 1;
    if (didClear) cleared += 1;
    if (c.inFlight) inFlight += 1;
    if (c.ended) ended += 1;
    slice(ports, c.port || 'unknown', { listed: didList, cleared: didClear });
    slice(modes, c.mode, { listed: didList, cleared: didClear });
    slice(kinds, c.kind, { listed: didList, cleared: didClear });

    // How long until they said what they would need. The first paper is the one that matters: an importer
    // can start work on a list of one, and cannot start at all on a list of none.
    const firstAdded = papers.map((p) => p.addedAt).filter(Boolean).sort()[0];
    const toList = hoursBetween(c.appointedAt, firstAdded);
    if (toList != null) listTimes.push(toList);

    // Only where a list is kept: a road load's fee is counted, its time is not one the list figures share.
    if (c.papers) {
      const toQuote = hoursBetween(c.appointedAt, c.quotedAt);
      if (toQuote != null) quoteTimes.push(toQuote);
    }

    // What a supplied paper waited on THEM. Rejecting counts as answering: a paper sent back with a
    // reason is the agent doing their job, and treating only acceptance as an answer would push an agent
    // towards accepting a paper they should have queried.
    for (const p of papers) {
      const answered = hoursBetween(p.suppliedAt, p.answeredAt);
      if (answered != null) checkTimes.push(answered);
    }

    // Part 8 — from the papers complete to the declaration: the agent's own desk, before the state is involved at all. A
    // declaration lodged before the last paper was accepted is not a time anybody waited, so it is not one.
    const toDeclare = hoursBetween(c.papersCompleteAt, c.declaredAt);
    if (toDeclare != null) declareTimes.push(toDeclare);

    /*
     * THE LIST THAT GREW AFTERWARDS — the manager's chair remembered at the counter.
     *
     * A paper added after the importer had already supplied something is a paper they could not have had
     * ready, however fast everybody then moved. Compared against the FIRST supply rather than against the
     * paper's own supply, or an agent could keep adding papers indefinitely and each new one would look
     * timely against its own arrival.
     */
    const firstSupply = papers.map((p) => p.suppliedAt).filter((s): s is string => Boolean(s)).sort()[0];
    if (firstSupply) {
      const late = papers.filter((p) => p.addedAt && p.addedAt > firstSupply).length;
      if (late > 0) {
        listedLate += 1;
        latePapers += late;
      }
    }

    if (c.holds.length) holdContainers += 1;
    for (const h of c.holds) {
      holdsRecorded += 1;
      if (h.disputed) holdsDisputed += 1;
      holdKinds.set(h.kind, (holdKinds.get(h.kind) ?? 0) + 1);
    }
  }

  // Thin counts the files that carry times at all: a hundred parcels do not make three containers' times typical.
  const thin = listable < AGENT_MIN_CONTAINERS;
  return {
    appointed: files.length,
    listable,
    listed,
    quoted,
    cleared,
    inFlight,
    ended,
    listedLate,
    latePapers,
    listHours: thin ? null : median(listTimes),
    checkHours: thin ? null : median(checkTimes),
    quoteHours: thin ? null : median(quoteTimes),
    declareHours: thin ? null : median(declareTimes),
    thin,
    ratesNeed: AGENT_MIN_CONTAINERS,
    ports: [...ports.values()].sort(byAppointed),
    modes: [...modes.values()].sort(byAppointed),
    kinds: [...kinds.values()].sort(byAppointed),
    holds: {
      containers: holdContainers,
      recorded: holdsRecorded,
      disputed: holdsDisputed,
      kinds: [...holdKinds.entries()].map(([key, times]) => ({ key, times })).sort((a, b) => b.times - a.times || a.key.localeCompare(b.key)),
    },
  };
}

/** Has this company ever been appointed to clear anything? What makes them an agent at all. */
export function isClearingAgent(consignments: ImportConsignment[], entityId: string): boolean {
  return consignments.some((c) => c.agentEntityId === entityId && c.appointedAt);
}

/** 2026-12-12 — was it ever appointed on an import, ended since or not: what keeps a record once its last appointment ends. */
export function wasClearingAgent(consignments: ImportConsignment[], entityId: string): boolean {
  return isClearingAgent(consignments, entityId) || consignments.some((c) => (c.formerAgents ?? []).some((a) => a.agentEntityId === entityId));
}
