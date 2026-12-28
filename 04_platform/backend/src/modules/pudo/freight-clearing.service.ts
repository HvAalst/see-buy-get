import { Injectable, Optional } from '@nestjs/common';
import { EntityService } from '../../foundation/entity/entity.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { BorderManifestService } from './border-manifest.service';
import type { ManifestReferences } from './border-manifest.types';
import { ClearingConductService } from './clearing-conduct.service';
import type { ClearingJobFile } from './clearing-job.types';
import { ClearingLicenceService } from './clearing-licence.service';
import { ClearingMandateService, type MandateSigner, type MandateTerms } from './clearing-mandate.service';
import type { Freight } from './dispatch.types';
import { DispatchService } from './dispatch.service';
import { crossingCountries } from './load-passage.service';
import { NotificationService } from './notification.service';
import { clearLink, loadLink } from './notification.types';
import { codeSaid } from './notice-words/codes';
import { refused } from './notice-words/refuse';
import { countryName, money, noticeOf, said, type Said } from './notice-words/say';
import { catalogueEntry, isKnownCurrency } from '../../foundation/countries/catalogue';
import { dutyReceiptOf, recordStep as recordClearanceStep, standing, timelineOf, withdrawStep as withdrawClearanceStep, type ClearanceStep, type StepInput } from './clearance-steps';
import { importReaderOf, quoteShown } from './import-shown';
import { QuoteService, type QuoteActor, type QuoteLineInput } from './quote.service';
import type { Quote } from './quote.types';
import {
  CLEARING_SIDES,
  FREIGHT_STEPS,
  type ClearingSide,
  type FreightAgent,
  type FreightBorderRelease,
  type FreightClearing,
  type FreightClearingView,
  type FreightDeclared,
  type FreightFormerAgent,
  type FreightSideShown,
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
    @Optional() private readonly quotes?: QuoteService,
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
    const base = { freightId: f.freightId, code: f.code, crosses: Boolean(crossing), agents: [], mayAppoint: false, yourSides: [], mayRelease: false, manifest: false, sides: [] } as FreightClearingView;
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
      // 2026-12-12 (W1, W2) — each side's declaration, steps and fee: the shipper and staff read both, an agent its own.
      sides: CLEARING_SIDES.filter((s) => reader.staff || reader.shipper || yourSides.includes(s)).map((s) => this.sideShown(f, r, s, reader, yourSides.includes(s), yourSides.includes(s) && reader.mayAct && open)),
    };
  }

  /** One side as its reader reads it. A fee's staff names are left out for everybody but staff (import-shown.ts). */
  private sideShown(f: Freight, r: FreightClearing | undefined, side: ClearingSide, reader: { shipper: boolean; mayAct: boolean; staff?: boolean }, own: boolean, mayRecord: boolean): FreightSideShown {
    const declared = this.declaredOf(f, side);
    const fee = this.feeOf(r, side);
    const steps = r?.steps?.[side] ?? [];
    // At Moyale the declaration is the manifest's number: said on the timeline as the agent's declaration, as an export's entry is.
    const fromManifest: ClearanceStep[] = declared?.from === 'manifest' ? [{ key: 'declared', at: declared.at, reference: declared.reference, by: '', recordedAt: declared.at }] : [];
    const rel = side === 'import' ? r?.release : undefined;
    const dutyReceipt = dutyReceiptOf(fee);
    return {
      side,
      ...(declared ? { declared } : {}),
      clearance: timelineOf({
        steps: [...fromManifest, ...steps],
        ...(rel ? { release: { at: rel.at, reference: rel.reference, ...(reader.staff || own ? { by: rel.by } : {}) } } : {}),
        ...(dutyReceipt ? { dutyReceipt } : {}),
      }),
      ...(fee ? { fee: quoteShown(fee, importReaderOf(reader.staff ? { role: 'operator' } : undefined)) } : {}),
      mayRecord,
      mayAgree: Boolean(fee && reader.shipper && reader.mayAct && !fee.agreedAt && fee.status !== 'paid'),
      reportFileId: reportFileIdOf(f.freightId, side),
    };
  }

  /**
   * A side's declaration, wherever it was given: on the Moyale manifest (the number is the manifest's, and it is not recorded
   * twice), or the agent's standing `declared` step at any other border.
   */
  declaredOf(f: Freight, side: ClearingSide): FreightDeclared | undefined {
    if (this.manifests?.pairOf(f)) {
      const ref = this.manifests.referencesOf(f.freightId)[side === 'export' ? 'exportEntry' : 'importDeclaration'];
      return ref ? { reference: ref.number, at: ref.at, from: 'manifest' } : undefined;
    }
    const step = standing(this.records.get(f.freightId)?.steps?.[side], 'declared');
    return step?.reference ? { reference: step.reference, at: step.at, from: 'step' } : undefined;
  }

  /** The loads a company clears now, on either side: what its Clearing desk reads. */
  clearedBy(entityId: string): ClearedLoad[] {
    const out: ClearedLoad[] = [];
    for (const r of this.records.values()) {
      const sides = CLEARING_SIDES.filter((s) => r.agents[s]?.entityId === entityId);
      if (!sides.length) continue;
      const f = this.dispatch?.findFreight(r.freightId);
      if (!f) continue;
      const appointedAt = sides.map((s) => r.agents[s]!.appointedAt).sort()[0];
      const declared: ClearedLoad['declared'] = {};
      for (const s of CLEARING_SIDES) {
        const d = this.declaredOf(f, s);
        if (d) declared[s] = { at: d.at };
      }
      out.push({
        freight: f,
        sides,
        appointedAt,
        ...(r.release ? { release: r.release } : {}),
        shipperName: this.shipperNameOf(f) ?? '',
        references: this.manifests?.referencesOf(f.freightId) ?? {},
        manifest: Boolean(this.manifests?.pairOf(f)),
        declared,
      });
    }
    return out;
  }

  /**
   * 2026-12-12 (part 8) — EVERY SIDE OF A ROAD LOAD A COMPANY IS APPOINTED ON: what its record counts, with the border it is
   * cleared at. The agent appointed on it, as on an import or an export: an ended appointment's work stays on the load.
   */
  appointmentsOf(entityId: string): Array<{ freight: Freight; side: ClearingSide; appointedAt: string; record: FreightClearing; border: string }> {
    const out: Array<{ freight: Freight; side: ClearingSide; appointedAt: string; record: FreightClearing; border: string }> = [];
    for (const r of this.records.values()) {
      const sides = CLEARING_SIDES.filter((s) => r.agents[s]?.entityId === entityId);
      const f = sides.length ? this.dispatch?.findFreight(r.freightId) : undefined;
      const crossing = f ? crossingCountries(f) : undefined;
      if (!f || !crossing) continue;
      // The post where it is known (Moyale, for the manifest's pair); otherwise the two countries, as a lane is said.
      const border = this.manifests?.pairOf(f) ? 'Moyale' : `${crossing.from}–${crossing.to}`;
      for (const s of sides) out.push({ freight: f, side: s, appointedAt: r.agents[s]!.appointedAt, record: r, border });
    }
    return out;
  }

  /**
   * 2026-12-12 — the appointments on a side of a road load the shipper ENDED for this company, for its record: each with the
   * border, and whether its own act cleared that side before the end (the release it recorded on the side the load enters;
   * on the side it leaves, its own declaration and the load gone).
   */
  endedAppointmentsOf(entityId: string): Array<{ side: ClearingSide; appointedAt: string; border: string; cleared: boolean }> {
    const out: Array<{ side: ClearingSide; appointedAt: string; border: string; cleared: boolean }> = [];
    for (const r of this.records.values()) {
      const mine = (r.former ?? []).filter((a) => a.entityId === entityId);
      const f = mine.length ? this.dispatch?.findFreight(r.freightId) : undefined;
      const crossing = f ? crossingCountries(f) : undefined;
      if (!f || !crossing) continue;
      const border = this.manifests?.pairOf(f) ? 'Moyale' : `${crossing.from}–${crossing.to}`;
      for (const a of mine) {
        // The side it enters is cleared by the release; the side it leaves by its declaration — its own act, done whether or not the load then left.
        const cleared = a.side === 'import' ? r.release?.entityId === entityId : Boolean(a.declaredAt || standing(a.steps, 'declared'));
        out.push({ side: a.side, appointedAt: a.appointedAt, border, cleared });
      }
    }
    return out;
  }

  /** Every company appointed on a side of a road load, now or before: an agent by its work (agent-files.service.ts). */
  agentIds(): string[] {
    const ids = new Set<string>();
    for (const r of this.records.values()) {
      for (const s of CLEARING_SIDES) if (r.agents[s]) ids.add(r.agents[s]!.entityId);
      for (const a of r.former ?? []) ids.add(a.entityId);
    }
    return [...ids];
  }

  /** 2026-12-12 (part 7's W3) — the release as the driver's card says it: the agent's company, never who of its people. */
  releaseForDriver(freightId: string): { reference: string; place?: string; at: string; agent: string } | undefined {
    const rel = this.records.get(freightId)?.release;
    return rel ? { reference: rel.reference, ...(rel.place ? { place: rel.place } : {}), at: rel.at, agent: this.nameOf(rel.entityId) } : undefined;
  }

  /** Box 13 of the consignment note: the release, where it is recorded — said as the agent's record, with its name (L88). */
  noteLine(freightId: string): string | undefined {
    const rel = this.records.get(freightId)?.release;
    if (!rel) return undefined;
    return `Released by customs${rel.place ? ` at ${rel.place}` : ''}, release ${rel.reference}, ${rel.at.slice(0, 10)} (recorded by ${this.nameOf(rel.entityId)}, clearing agent)`;
  }

  /**
   * 2026-12-12 (W1) — Box 13: each side's declaration and the furthest step its agent recorded, at any border, said as the agent's
   * record with its name; then the release. What an officer down the road reads without the manifest.
   */
  noteLines(f: Freight): string[] {
    const r = this.records.get(f.freightId);
    const lines: string[] = [];
    for (const side of CLEARING_SIDES) {
      const declared = this.declaredOf(f, side);
      if (!declared) continue;
      const steps = r?.steps?.[side];
      const furthest = standing(steps, 'duty_paid') ?? standing(steps, 'assessed');
      const entry = side === 'export' ? 'Export entry' : 'Import declaration';
      const then = furthest ? `; ${furthest.key === 'duty_paid' ? 'duty paid' : 'duty assessed'} ${dayOnNote(furthest.at)}` : '';
      // A step's agent is the one appointed now: an ended appointment takes its steps with it. A manifest number is the manifest's.
      const agent = r?.agents[side];
      const who = declared.from === 'step' && agent ? ` (recorded by ${this.nameOf(agent.entityId)}, clearing agent)` : declared.from === 'manifest' ? ' (on the border manifest)' : '';
      lines.push(`${entry} ${declared.reference}, ${dayOnNote(declared.at)}${then}${who}`);
    }
    const released = this.noteLine(f.freightId);
    if (released) lines.push(released);
    return lines;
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
    // Its steps and its fee go with it onto its record: the next agent starts its own (the declaration it lodged stays customs').
    const steps = r.steps?.[input.side];
    const fee = r.fees?.[input.side];
    // 2026-12-13 — its declaration, if it made one while appointed: at Moyale the manifest's number, which a later agent may write over.
    const declared = this.declaredOf(f, input.side);
    const declaredAt = declared && (declared.from === 'step' || declared.at >= sitting.appointedAt) ? declared.at : undefined;
    const former: FreightFormerAgent = {
      ...sitting,
      endedAt: new Date(now).toISOString(),
      endedBy: by,
      ...(why ? { reason: why.slice(0, 200) } : {}),
      ...(steps?.length ? { steps } : {}),
      ...(fee ? { feeQuoteId: fee.quoteId, feeQuotedAt: fee.quotedAt } : {}),
      ...(declaredAt ? { declaredAt } : {}),
    };
    const agents = { ...r.agents };
    delete agents[input.side];
    const keptSteps = { ...(r.steps ?? {}) };
    delete keptSteps[input.side];
    const keptFees = { ...(r.fees ?? {}) };
    delete keptFees[input.side];
    this.records.set(f.freightId, { ...r, agents, steps: keptSteps, fees: keptFees, former: [...(r.former ?? []), former] });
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
   * Ethiopia customs release against the import declaration, so its number must be on the manifest first; at any other border
   * the agent records the declaration as a step first (part 7's W1). Said once; the same number sent again is answered as it
   * was, another refused.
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
    if (!this.declaredOf(f, 'import')) {
      throw refused('INVALID_STATE', said(this.manifests?.pairOf(f) ? 'refuse.freightClearing.declareFirst' : 'refuse.freightClearing.declareStepFirst'), { field: 'reference' });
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

  /* ------------------------------------------------------------------ 2026-12-12: the steps, the fee (part 7's W1, W2) -- */

  /**
   * A STEP OF ONE SIDE'S CLEARANCE — declared (with its entry number), duty assessed, duty paid — recorded by that side's agent,
   * with the day it happened; the shipper is told. On the Moyale pair the declaration is the manifest's number, so it is given
   * there and not recorded twice. Nothing is timed or scored here (agent-record.ts).
   */
  recordStep(f: Freight, agentEntityId: string, side: ClearingSide, input: StepInput, by: string, now = Date.now()): ClearanceStep {
    const r = this.requireSideAgent(f, agentEntityId, side);
    if (!isOpen(f)) throw refused('INVALID_STATE', said('refuse.freightClearing.closed', { code: f.code, status: codeSaid('freight', f.status) }));
    if (input.key === 'declared' && this.manifests?.pairOf(f)) throw refused('INVALID_INPUT', said('refuse.freightClearing.declareOnManifest'), { field: 'key' });
    const before = r.steps?.[side]?.length ?? 0;
    // The entry number as customs print it, as the Moyale manifest and the release keep theirs: one load, one way of writing.
    const typed = input.key === 'declared' && input.reference ? { ...input, reference: input.reference.trim().toUpperCase() } : input;
    const { steps, step } = recordClearanceStep(r.steps?.[side], typed, by, now, FREIGHT_STEPS);
    if (steps.length === before) return step;
    this.records.set(f.freightId, { ...r, steps: { ...(r.steps ?? {}), [side]: steps } });
    const values = { name: this.nameOf(agentEntityId), code: f.code, reference: step.reference ?? '' };
    const k = step.key as (typeof FREIGHT_STEPS)[number];
    this.tellShipper(f, noticeOf(said(`importDesk.step.${k}.title`, values), said(`importDesk.step.${k}.body`, values)), `step:${side}:${step.key}:${step.recordedAt}`);
    return step;
  }

  /** Take a step back, with why: it stays on the load, marked, and the shipper is told. */
  withdrawStep(f: Freight, agentEntityId: string, side: ClearingSide, key: string, reason: string | undefined, by: string, now = Date.now()): ClearanceStep {
    const r = this.requireSideAgent(f, agentEntityId, side);
    const { steps, step } = withdrawClearanceStep(r.steps?.[side], key, reason, by, now, FREIGHT_STEPS);
    this.records.set(f.freightId, { ...r, steps: { ...(r.steps ?? {}), [side]: steps } });
    const values = { name: this.nameOf(agentEntityId), code: f.code, reason: step.withdrawn!.reason };
    const k = step.key as (typeof FREIGHT_STEPS)[number];
    this.tellShipper(f, noticeOf(said(`importDesk.withdrawn.${k}.title`, values), said(`importDesk.withdrawn.${k}.body`, values)), `withdrawn:${side}:${step.key}:${step.withdrawn!.at}`);
    return step;
  }

  /**
   * THE AGENT'S FEE FOR ITS SIDE, quoted to the shipper as on an import: the whole figure, or line by line — its own fee apart
   * from what it pays out, each with its receipt (part 5). A quotation, never a payment through us. One per side and appointment.
   */
  quoteFee(f: Freight, agentEntityId: string, side: ClearingSide, input: { amount?: number; lines?: QuoteLineInput[]; currency?: string; note?: string; reference?: string }, by: string, now = Date.now(), quiet = false): Quote {
    const r = this.requireSideAgent(f, agentEntityId, side);
    const quotes = this.quotes!;
    if (input.currency?.trim() && !isKnownCurrency(input.currency)) throw refused('VALIDATION_FAILED', said('refuse.export.noCurrencyWeKnow', { currency: input.currency.trim() }), { field: 'currency' });
    const agent = r.agents[side]!;
    const shipperEntityId = this.shipperEntityOf(f);
    const quote = quotes.quote(
      {
        subject: { kind: 'clearing', id: `${f.freightId}@${side}@${agent.entityId}@${agent.appointedAt}`, code: f.code },
        issuer: { name: this.nameOf(agent.entityId), entityId: agent.entityId },
        payer: { name: this.shipperNameOf(f) ?? '', ...(shipperEntityId ? { entityId: shipperEntityId } : {}), ...(f.shipperDid || f.postedByDid ? { did: f.shipperDid ?? f.postedByDid } : {}) },
        amount: input.amount,
        ...(input.lines?.length ? { lines: input.lines } : {}),
        currency: input.currency?.trim() || catalogueEntry(agent.country)?.currency || 'USD',
        note: input.note,
        reference: input.reference,
      },
      by,
      now,
    );
    const was = r.fees?.[side];
    const quotedAt = was?.quoteId === quote.quoteId ? was.quotedAt : new Date(now).toISOString();
    this.records.set(f.freightId, { ...r, fees: { ...(r.fees ?? {}), [side]: { quoteId: quote.quoteId, quotedAt, agentEntityId: agent.entityId } } });
    // `quiet`: the shipper just chose this very figure (clearing-job.service.ts), so nobody tells it what it did.
    if (quiet) return quote;
    const ref = quote.reference ? said('exporter.feeRef', { ref: quote.reference }) : '';
    this.tellShipper(
      f,
      noticeOf(
        said('freightClearing.feeQuoted.title', { code: f.code }),
        said('freightClearing.feeQuoted.body', { name: this.nameOf(agent.entityId), amount: money(`${quote.amount.toLocaleString('en')} ${quote.currency}`, quote.amount, quote.currency), code: f.code, side: sideSaid(side), ref }),
      ),
      `fee:${side}:${quote.quoteId}`,
    );
    return quote;
  }

  /** The shipper agrees to a side's fee, and its agent is told. Nothing moves — agreeing is not paying. */
  agreeFee(f: Freight, side: ClearingSide, actor: QuoteActor, now = Date.now()): Quote {
    const r = this.records.get(f.freightId);
    const fee = this.feeOf(r, side);
    if (!r || !fee || !this.quotes) throw refused('INVALID_STATE', said('refuse.freightClearing.noFee', { side: sideSaid(side), code: f.code }), { field: 'side' });
    const agreed = this.quotes.agree(fee.quoteId, actor, now);
    this.tell(
      r.agents[side]!.entityId,
      f,
      noticeOf(
        said('freightClearing.feeAgreed.title', { code: f.code }),
        said('freightClearing.feeAgreed.body', { name: this.shipperNameOf(f) ?? '', amount: money(`${agreed.amount.toLocaleString('en')} ${agreed.currency}`, agreed.amount, agreed.currency), code: f.code }),
      ),
      `fee-agreed:${side}`,
    );
    return agreed;
  }

  /** A receipt given on a side's fee (quote.controller.ts): the other party to it hears it, as on an import. */
  tellReceipt(subjectId: string, quoteId: string, byEntityId: string | undefined): void {
    const [freightId, side] = subjectId.split('@') as [string, ClearingSide];
    const r = this.records.get(freightId);
    const f = r ? this.dispatch?.findFreight(freightId) : undefined;
    const agent = r?.agents[side];
    if (!r || !f || !agent || !byEntityId || r.fees?.[side]?.quoteId !== quoteId) return;
    const told = noticeOf(said('importDesk.receipt.title', { code: f.code }), said('importDesk.receipt.body', { name: this.nameOf(byEntityId), code: f.code }));
    if (byEntityId === agent.entityId) this.tellShipper(f, told, `receipt:${side}`);
    else this.tell(agent.entityId, f, told, `receipt:${side}`);
  }

  /**
   * 2026-12-12 (W2) — A SIDE OF THE LOAD AS A PAYMENT REPORT'S FILE (clearing-report.service.ts): `<freightId>:<side>`, the
   * shipper as its trader and that side's agent, cleared in that side's country.
   */
  reportFileOf(fileId: string): { code: string; country: string; traderEntityId: string; agentEntityId?: string; link: string } | undefined {
    const [freightId, side] = fileId.split(':') as [string, ClearingSide | undefined];
    if (!side || !CLEARING_SIDES.includes(side)) return undefined;
    const r = this.records.get(freightId);
    const f = r ? this.dispatch?.findFreight(freightId) : undefined;
    const crossing = f ? crossingCountries(f) : undefined;
    const trader = f ? this.shipperEntityOf(f) : undefined;
    if (!r || !f || !crossing || !trader) return undefined;
    const agent = r.agents[side];
    return {
      code: f.code,
      country: side === 'export' ? crossing.from : crossing.to,
      traderEntityId: trader,
      ...(agent ? { agentEntityId: agent.entityId } : {}),
      link: clearLink(f.freightId),
    };
  }

  /** 2026-12-28 — the load and the side behind a file's id (`<freightId>:<side>`), whether or not anybody clears it yet. */
  sideFile(fileId: string): { freight: Freight; side: ClearingSide } | undefined {
    const [freightId, side] = fileId.split(':') as [string, ClearingSide | undefined];
    const freight = side && CLEARING_SIDES.includes(side) ? this.dispatch?.findFreight(freightId) : undefined;
    return freight && side && crossingCountries(freight) ? { freight, side } : undefined;
  }

  /** 2026-12-28 — what one side's clearing is put out from (clearing-job.service.ts): until it is released, or the load is over. */
  jobFileOf(fileId: string): ClearingJobFile | undefined {
    const on = this.sideFile(fileId);
    const crossing = on ? crossingCountries(on.freight) : undefined;
    const trader = on ? this.shipperEntityOf(on.freight) : undefined;
    if (!on || !crossing || !trader) return undefined;
    const r = this.records.get(on.freight.freightId);
    const agent = r?.agents[on.side];
    return {
      code: on.freight.code,
      country: on.side === 'export' ? crossing.from : crossing.to,
      traderEntityId: trader,
      ...(agent ? { agentEntityId: agent.entityId } : {}),
      link: loadLink(on.freight.freightId, 'clearing'),
      way: on.side,
      goods: on.freight.description,
      mode: 'road',
      open: isOpen(on.freight) && !(on.side === 'import' && r?.release),
    };
  }

  /** The appointed agent's fee for a side, its quotation read whole. */
  private feeOf(r: FreightClearing | undefined, side: ClearingSide): Quote | undefined {
    const stamp = r?.fees?.[side];
    if (!stamp || !this.quotes) return undefined;
    try {
      return this.quotes.get(stamp.quoteId);
    } catch {
      return undefined;
    }
  }

  /** Only that side's agent records its steps and quotes; anybody else is told so. */
  private requireSideAgent(f: Freight, agentEntityId: string, side: ClearingSide): FreightClearing {
    if (!CLEARING_SIDES.includes(side)) throw refused('INVALID_INPUT', said('refuse.freightClearing.whichSide'), { field: 'side' });
    const r = this.records.get(f.freightId);
    if (!r || r.agents[side]?.entityId !== agentEntityId) throw refused('FORBIDDEN', said('refuse.freightClearing.onlySideAgent', { side: sideSaid(side), code: f.code }));
    return r;
  }

  private tellShipper(f: Freight, told: ReturnType<typeof noticeOf>, act: string): void {
    const did = f.shipperDid ?? f.postedByDid;
    if (did) void this.notifications?.notify(did, { kind: 'freight_problem', ...told, link: clearLink(f.freightId), tag: `freight-clearing:${f.freightId}:${act}`, data: { freightId: f.freightId } }).catch(() => undefined);
  }

  /** The shipper's company: the business behind the load. */
  shipperEntityOf(f: Freight): string | undefined {
    const did = f.shipperDid ?? f.postedByDid;
    return did ? this.entities.byDid(did)?.entityId : undefined;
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

/** A road load as its agent's Clearing desk reads it. */
export interface ClearedLoad {
  freight: Freight;
  sides: ClearingSide[];
  appointedAt: string;
  release?: FreightBorderRelease;
  shipperName: string;
  references: ManifestReferences;
  manifest: boolean;
  declared: Partial<Record<ClearingSide, { at: string }>>;
}

/** A side of a load as a payment report's file. */
export const reportFileIdOf = (freightId: string, side: ClearingSide): string => `${freightId}:${side}`;

/** A day as box 13 prints it: 12 Dec 2026. */
const dayOnNote = (iso: string): string => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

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
