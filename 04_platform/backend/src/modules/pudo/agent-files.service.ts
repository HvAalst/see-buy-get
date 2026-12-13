import { Injectable, Optional } from '@nestjs/common';
import { endedFileOf, exportFileOf, parcelFileOf, roadFileOf, type AgentFile } from './agent-record';
import { ExportService } from './export.service';
import { FreightClearingService } from './freight-clearing.service';
import { ImportService } from './import.service';
import { ParcelService } from './parcel.service';

/**
 * 2026-12-12 — EVERY FILE OF A CLEARING AGENT'S WORK BESIDE ITS CONTAINERS (the clearing-agent plan, part 8): the exports it is
 * appointed on, each side of a road load it clears at a border, and the parcels whose customs decision it recorded at an
 * airport. Read straight off those records each time, as the containers are — nothing kept beside the facts.
 *
 * It hands itself to the ImportService, which owns the record and every door that shows it (the agent's own record, the
 * directory, the finder), so those doors count all the work without each one learning where it lives.
 */
@Injectable()
export class AgentFilesService {
  constructor(
    imports: ImportService,
    @Optional() private readonly exports?: ExportService,
    @Optional() private readonly freight?: FreightClearingService,
    @Optional() private readonly parcels?: ParcelService,
  ) {
    imports.useAgentFiles(this);
  }

  /** The agent's files other than its containers, in one shape (agent-record.ts). */
  filesOf(entityId: string): AgentFile[] {
    return [...this.exportFiles(entityId), ...this.endedExports(entityId), ...this.roadFiles(entityId), ...this.endedRoad(entityId), ...this.parcelFiles(entityId)];
  }

  /** Every company that has such a file: an agent by its work, as a container makes one. */
  agentIds(): string[] {
    const ids = new Set<string>();
    for (const c of this.exports?.all() ?? []) {
      if (c.agent?.entityId) ids.add(c.agent.entityId);
      for (const a of c.formerAgents ?? []) ids.add(a.entityId);
    }
    for (const id of this.freight?.agentIds() ?? []) ids.add(id);
    for (const p of this.parcels?.list() ?? []) if (p.border?.clearance?.byEntityId) ids.add(p.border.clearance.byEntityId);
    return [...ids];
  }

  private exportFiles(entityId: string): AgentFile[] {
    return (this.exports?.clearedBy(entityId) ?? []).filter((x) => x.consignment.agent?.appointedAt).map((x) => exportFileOf(x.consignment));
  }

  /** 2026-12-12 — the exports whose appointment the exporter ended: on this agent's record still, as ended, or cleared where it had given the export entry. */
  private endedExports(entityId: string): AgentFile[] {
    return (this.exports?.all() ?? []).flatMap((c) =>
      (c.formerAgents ?? []).filter((a) => a.entityId === entityId).map((a) => endedFileOf({ kind: 'export', appointedAt: a.appointedAt, port: c.loadingPort, mode: c.mode ?? 'sea', cleared: Boolean(a.declaredAt) })),
    );
  }

  /** 2026-12-12 — the sides of road loads whose appointment the shipper ended: as ended, or cleared where its own act did. */
  private endedRoad(entityId: string): AgentFile[] {
    return (this.freight?.endedAppointmentsOf(entityId) ?? []).map((a) => endedFileOf({ kind: 'road', appointedAt: a.appointedAt, port: a.border, mode: 'road', cleared: a.cleared }));
  }

  private roadFiles(entityId: string): AgentFile[] {
    return (this.freight?.appointmentsOf(entityId) ?? []).map(({ freight: f, side, appointedAt, record, border }) => {
      const declared = this.freight!.declaredOf(f, side);
      const fee = record.fees?.[side];
      return roadFileOf({
        side,
        appointedAt,
        border,
        ...(fee ? { quotedAt: fee.quotedAt } : {}),
        ...(declared ? { declaredAt: declared.at } : {}),
        released: Boolean(record.release && record.release.entityId === entityId),
        pickedUp: Boolean(f.pickedUpAt),
        closed: f.status === 'delivered' || f.status === 'cancelled',
      });
    });
  }

  private parcelFiles(entityId: string): AgentFile[] {
    return (this.parcels?.clearedByAgent(entityId) ?? []).map((p) => {
      const b = p.border!;
      const c = b.clearance!;
      return parcelFileOf({ decidedAt: c.at, airport: b.arrival.airport || b.arrival.name, outcome: c.outcome, paid: Boolean(c.paidAt), givenUp: c.decision?.choice === 'give_up' });
    });
  }
}
