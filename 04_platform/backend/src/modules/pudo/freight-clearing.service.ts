import { Injectable, Optional } from '@nestjs/common';
import { EntityService } from '../../foundation/entity/entity.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { BorderManifestService } from './border-manifest.service';
import type { ManifestReferences } from './border-manifest.types';
import { ClearingConductService } from './clearing-conduct.service';
import { ClearingLicenceService } from './clearing-licence.service';
import { ClearingMandateService, type MandateSigner, type MandateTerms } from './clearing-mandate.service';
import type { Freight } from './dispatch.types';
import { DispatchService } from './dispatch.service';
import { crossingCountries } from './load-passage.service';
import { NotificationService } from './notification.service';
import { clearLink, loadLink } from './notification.types';
import { codeSaid } from './notice-words/codes';
import { refused } from './notice-words/refuse';
import { countryName, noticeOf, said, type Said } from './notice-words/say';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import {
  CLEARING_SIDES,
  type ClearingSide,
  type FreightAgent,
  type FreightBorderRelease,
  type FreightClearing,
  type FreightClearingView,
  type FreightFormerAgent,
} from './freight-clearing.types';

/** The manifest's customs numbers each side gives: the export side its own and Kenya's eTIMS invoice, the import side its declaration. */
export const SIDE_REFERENCES: Record<ClearingSide, ReadonlyArray<'exportEntry' | 'importDeclaration' | 'etimsInvoice'>> = {
  export: ['exportEntry', 'etimsInvoice'],
  import: ['importDeclaration'],
};

const sideSaid = (side: ClearingSide): Said => said(side === 'export' ? 'freightClearing.side.export' : 'freightClearing.side.import');

/**
 * 2026-12-12 — WHO CLEARS A ROAD LOAD ACROSS A BORDER (the clearing-agent plan, part 7; freight-clearing.types.ts). The shipper
 * appoints, one agent per side; each appointment is checked at the door as an import's is — the company exists and is not the
 * shipper, the side is free, the licence where the country asks it, the code of conduct, the signed authorisation — and every
 * check that can refuse comes before anything is written. The appointed agent reads the load as a party to it, gives its side's
 * numbers on the Moyale manifest, and — on the import side — records the release by customs, which the shipper and the driver
 * hear of at once.
 */
@Injectable()
export class FreightClearingService {
  private readonly records = new PersistentMap<string, FreightClearing>('freight-clearing');

  constructor(
    private readonly entities: EntityService,
    @Optional() private readonly dispatch?: DispatchService,
    @Optional() private readonly manifests?: BorderManifestService,
    @Optional() private readonly licences?: ClearingLicenceService,
    @Optional() private readonly conduct?: ClearingConductService,
    @Optional() private readonly mandates?: ClearingMandateService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /* ------------------------------------------------------------------ reading -- */

  recordOf(freightId: string): FreightClearing | undefined {
    return this.records.get(freightId);
  }

  /** The sides a company is the agent for on this load, now. */
  sidesOf(freightId: string, entityId: string | undefined): ClearingSide[] {
    const r = this.records.get(freightId);
    if (!r || !entityId) return [];
    return CLEARING_SIDES.filter((s) => r.agents[s]?.entityId === entityId);
  }

  /** Whether this identity is an agent on the load: it reads the load as a party (ConsignmentNoteService.isParty). */
  isAgentDid(freightId: string, did: string): boolean {
    const r = this.records.get(freightId);
    if (!r) return false;
    return CLEARING_SIDES.some((s) => {
      const id = r.agents[s]?.entityId;
      return id ? this.entities.find(id)?.did === did : false;
    });
  }

  /** Whether this company clears any road load now, on either side: its Business app then shows the Clearing desk. */
  isAgent(entityId: string): boolean {
    for (const r of this.records.values()) if (CLEARING_SIDES.some((s) => r.agents[s]?.entityId === entityId)) return true;
    return false;
  }

  /** The manifest's numbers this company may give on the load: its sides' only. */
  referenceKeysOf(freightId: string, entityId: string): Array<'exportEntry' | 'importDeclaration' | 'etimsInvoice'> {
    return this.sidesOf(freightId, entityId).flatMap((s) => SIDE_REFERENCES[s]);
  }

  view(f: Freight, reader: { entityId?: string; shipper: boolean; mayAct: boolean; staff?: boolean }): FreightClearingView {
    const crossing = crossingCountries(f);
    const base = { freightId: f.freightId, code: f.code, crosses: Boolean(crossing), agents: [], mayAppoint: false, yourSides: [], mayRelease: false, manifest: false } as FreightClearingView;
    if (!crossing) return base;
    const r = this.records.get(f.freightId);
    const yourSides = this.sidesOf(f.freightId, reader.entityId);
    const open = isOpen(f);
    return {
      ...base,
      from: crossing.from,
      to: crossing.to,
      goods: f.description,
      ...(this.shipperNameOf(f) ? { shipperName: this.shipperNameOf(f) } : {}),
      status: f.status,
      agents: CLEARING_SIDES.flatMap((s) => {
        const a = r?.agents[s];
        return a ? [{ side: s, entityId: a.entityId, name: this.nameOf(a.entityId), country: a.country, appointedAt: a.appointedAt, ...(a.licenceWaived ? { licenceWaived: a.licenceWaived } : {}) }] : [];
      }),
      ...(r?.release ? { release: releaseShown(r.release, reader.staff || (reader.entityId != null && r.release.entityId === reader.entityId)) } : {}),
      mayAppoint: reader.shipper && reader.mayAct && open,
      yourSides,
      mayRelease: reader.mayAct && yourSides.includes('import') && open && !r?.release,
      manifest: Boolean(this.manifests?.pairOf(f)),
      ...(reader.shipper && r?.former?.length ? { formerAgents: r.former.length } : {}),
    };
  }

  /** The loads a company clears now, on either side: what its Clearing desk reads. */
  clearedBy(entityId: string): Array<{ freight: Freight; sides: ClearingSide[]; appointedAt: string; release?: FreightBorderRelease; shipperName: string; references: ManifestReferences; manifest: boolean }> {
    const out: Array<{ freight: Freight; sides: ClearingSide[]; appointedAt: string; release?: FreightBorderRelease; shipperName: string; references: ManifestReferences; manifest: boolean }> = [];
    for (const r of this.records.values()) {
      const sides = CLEARING_SIDES.filter((s) => r.agents[s]?.entityId === entityId);
      if (!sides.length) continue;
      const f = this.dispatch?.findFreight(r.freightId);
      if (!f) continue;
      const appointedAt = sides.map((s) => r.agents[s]!.appointedAt).sort()[0];
      out.push({ freight: f, sides, appointedAt, ...(r.release ? { release: r.release } : {}), shipperName: this.shipperNameOf(f) ?? '', references: this.manifests?.referencesOf(f.freightId) ?? {}, manifest: Boolean(this.manifests?.pairOf(f)) });
    }
    return out;
  }

  /** Box 13 of the consignment note: the release, where it is recorded — said as the agent's record, with its name (L88). */
  noteLine(freightId: string): string | undefined {
    const rel = this.records.get(freightId)?.release;
    if (!rel) return undefined;
    return `Released by customs${rel.place ? ` at ${rel.place}` : ''}, release ${rel.reference}, ${rel.at.slice(0, 10)} (recorded by ${this.nameOf(rel.entityId)}, clearing agent)`;
  }

  /* ------------------------------------------------------------------ the shipper's acts -- */

  /**
   * APPOINT an agent for one side of the load — the shipper's decision alone (the controller has checked it is the shipper,
   * by a member who may act). Every refusal before anything is written.
   */
  appoint(
    f: Freight,
    shipperEntityId: string,
    input: { side: ClearingSide; agentEntityId: string },
    by: string,
    authorise?: { terms?: MandateTerms; signer?: MandateSigner },
    now = Date.now(),
  ): FreightAgent {
    const crossing = crossingCountries(f);
    if (!crossing) throw refused('INVALID_STATE', said('refuse.freightClearing.noBorder', { code: f.code }));
    if (!isOpen(f)) throw refused('INVALID_STATE', said('refuse.freightClearing.closed', { code: f.code, status: codeSaid('freight', f.status) }));
    if (!CLEARING_SIDES.includes(input.side)) throw refused('INVALID_INPUT', said('refuse.freightClearing.whichSide'), { field: 'side' });
    const agent = this.entities.find(input.agentEntityId);
    if (!agent) throw refused('NOT_FOUND', said('refuse.freightClearing.noSuchCompany'), { field: 'agentEntityId' });
    if (agent.entityId === shipperEntityId) throw refused('VALIDATION_FAILED', said('refuse.freightClearing.ownCompany'), { field: 'agentEntityId' });
    const r = this.records.get(f.freightId) ?? { freightId: f.freightId, agents: {} };
    const sitting = r.agents[input.side];
    if (sitting) throw refused('INVALID_STATE', said('refuse.freightClearing.sideTaken', { agent: this.nameOf(sitting.entityId), side: sideSaid(input.side), code: f.code }), { field: 'side' });
    const country = input.side === 'export' ? crossing.from : crossing.to;
    // As on an import or an export: the licence where the country asks it, the code of conduct, the signed authorisation.
    const waived = this.licences?.assertMayClear(agent.entityId, country, now);
    this.conduct?.assertKept(agent.entityId);
    const mandate = this.mandates?.forAppointment(shipperEntityId, agent.entityId, { kind: 'freight', id: f.freightId, code: f.code, country }, authorise?.terms, authorise?.signer, now);
    const appointed: FreightAgent = {
      side: input.side,
      entityId: agent.entityId,
      country,
      appointedAt: new Date(now).toISOString(),
      appointedBy: by,
      ...(mandate ? { mandateId: mandate.mandateId } : {}),
      ...(waived ? { licenceWaived: waived } : {}),
    };
    this.records.set(f.freightId, { ...r, agents: { ...r.agents, [input.side]: appointed } });
    this.tell(
      agent.entityId,
      f,
      noticeOf(
        said('freightClearing.appointed.title', { code: f.code }),
        said(input.side === 'export' ? 'freightClearing.appointed.bodyExport' : 'freightClearing.appointed.bodyImport', {
          name: this.nameOf(shipperEntityId),
          code: f.code,
          goods: f.description,
          from: countryShown(crossing.from),
          to: countryShown(crossing.to),
        }),
      ),
      'appointed',
    );
    return appointed;
  }

  /** END it: at once, and the agent is told. Kept on the record — who could read the load, and until when. */
  end(f: Freight, input: { side: ClearingSide; reason?: string }, by: string, now = Date.now()): FreightFormerAgent {
    const r = this.records.get(f.freightId);
    const sitting = r?.agents[input.side];
    if (!r || !sitting) throw refused('INVALID_STATE', said('refuse.freightClearing.noneOnSide', { side: sideSaid(input.side), code: f.code }), { field: 'side' });
    const why = input.reason?.trim();
    const former: FreightFormerAgent = { ...sitting, endedAt: new Date(now).toISOString(), endedBy: by, ...(why ? { reason: why.slice(0, 200) } : {}) };
    const agents = { ...r.agents };
    delete agents[input.side];
    this.records.set(f.freightId, { ...r, agents, former: [...(r.former ?? []), former] });
    this.tell(
      sitting.entityId,
      f,
      noticeOf(said('freightClearing.ended.title', { code: f.code }), said('freightClearing.ended.body', { code: f.code, why: why ? said('freightClearing.ended.why', { reason: former.reason ?? '' }) : '' })),
      'ended',
    );
    return former;
  }

  /* ------------------------------------------------------------------ the agent's act -- */

  /**
   * THE RELEASE BY CUSTOMS, recorded by the import side's agent: the goods may go on into the country. Between Kenya and
   * Ethiopia customs release against the import declaration, so its number must be on the manifest first. Said once; the same
   * number sent again is answered as it was, another refused.
   */
  release(f: Freight, agentEntityId: string, input: { reference: string; place?: string }, by: string, now = Date.now()): FreightBorderRelease {
    const r = this.records.get(f.freightId);
    if (r?.agents.import?.entityId !== agentEntityId) throw refused('FORBIDDEN', said('refuse.freightClearing.onlyImportAgent', { code: f.code }));
    const reference = input.reference?.trim().toUpperCase();
    if (!reference) throw refused('FIELD_REQUIRED', said('refuse.freightClearing.releaseNumber'), { field: 'reference' });
    if (r.release) {
      if (r.release.reference === reference) return r.release;
      throw refused('CONFLICT', said('refuse.freightClearing.releasedAlready', { code: f.code, reference: r.release.reference }));
    }
    if (!isOpen(f)) throw refused('INVALID_STATE', said('refuse.freightClearing.closed', { code: f.code, status: codeSaid('freight', f.status) }));
    if (this.manifests?.pairOf(f) && !this.manifests.referencesOf(f.freightId).importDeclaration) {
      throw refused('INVALID_STATE', said('refuse.freightClearing.declareFirst'), { field: 'reference' });
    }
    const place = input.place?.trim().slice(0, 80);
    const rel: FreightBorderRelease = { reference, ...(place ? { place } : {}), at: new Date(now).toISOString(), entityId: agentEntityId, by };
    this.records.set(f.freightId, { ...r, release: rel });
    const told = noticeOf(
      said('freightClearing.released.title', { code: f.code }),
      said('freightClearing.released.body', { agent: this.nameOf(agentEntityId), code: f.code, place: place ? said('freightClearing.released.at', { place }) : '', reference }),
    );
    // The shipper, and the driver carrying it: both act on it now.
    for (const did of [f.postedByDid, f.claimedBy]) {
      if (did) void this.notifications?.notify(did, { kind: 'freight_problem', ...told, link: loadLink(f.freightId, 'road'), tag: `freight-clearing:${f.freightId}:released`, data: { freightId: f.freightId } }).catch(() => undefined);
    }
    return rel;
  }

  /* ------------------------------------------------------------------ helpers -- */

  private tell(entityId: string, f: Freight, told: ReturnType<typeof noticeOf>, act: string): void {
    const did = this.entities.find(entityId)?.did;
    if (!did) return;
    void this.notifications?.notify(did, { kind: 'freight_problem', ...told, link: clearLink(f.freightId), tag: `freight-clearing:${f.freightId}:${act}`, data: { freightId: f.freightId } }).catch(() => undefined);
  }

  private nameOf(entityId: string): string {
    return this.entities.find(entityId)?.name ?? entityId;
  }

  private shipperNameOf(f: Freight): string | undefined {
    return (f.shipperDid ? this.entities.byDid(f.shipperDid)?.name : undefined) ?? (f.postedByDid ? this.entities.byDid(f.postedByDid)?.name : undefined) ?? f.postedByName;
  }
}

/** A country as a notice says it: its own name in each reader's language. */
const countryShown = (code: string) => countryName(catalogueEntry(code)?.name ?? code, code);

function isOpen(f: Freight): boolean {
  return f.status !== 'delivered' && f.status !== 'cancelled';
}

/** The release as read: who of the agent's people recorded it, for the agent's own company and staff alone. */
function releaseShown(r: FreightBorderRelease, withWho: boolean): FreightBorderRelease {
  const { by, ...rest } = r;
  return withWho && by ? { ...rest, by } : rest;
}
