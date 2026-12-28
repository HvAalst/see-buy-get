import { slotOf, slotWords } from './air-terminal.types';
import { ClearingMandateService, type MandateSigner, type MandateTerms } from './clearing-mandate.service';
import { ClearingLicenceService } from './clearing-licence.service';
import { ClearingConductService } from './clearing-conduct.service';
import type { MandateView } from './clearing-mandate.types';
import { Injectable, Optional } from '@nestjs/common';
import { catalogueEntry, isCatalogued, isKnownCurrency } from '../../foundation/countries/catalogue';
import { QuoteService, type QuoteLineInput } from './quote.service';
import { holdRailNote, railNoteView } from './rail-note';
import { journeyModes, railRefusal, railTerminalClock, type ImportByRailView } from './rail-leg.types';
import { NotificationService } from './notification.service';
import { importLink } from './notification.types';
import { at as momentAt, day as dayShown, money as moneyShown, noticeOf, said, sayEnglish, type Said, type SaidNotice } from './notice-words/say';
import { fblView, holdFbl, verifyFbl } from './fbl-note';
import type { FblDto, FblVerifiedDto } from './fbl-note.types';
import type { RailNoteDto } from './rail-note.types';
import type { Quote } from './quote.types';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { EntityService } from '../../foundation/entity/entity.service';
import { listedPublicly } from '../../foundation/entity/entity.types';
import { CompanyDocument, CompanyDocumentService, type DocumentKind } from '../../foundation/entity/company-documents.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { DispatchService } from './dispatch.service';
import { ContainerBoxService } from './container-box.service';
import { MediaService } from './media.service';
import { HandleService } from '../../foundation/handle/handle.service';
import { BoxEnding, ConditionStance, FreeDayKind, InterchangeSide } from './container-box';
import type { BoxView } from './container-box.service';
import type { GeoPoint } from './pudo.types';
import {
  BorderPaperObservation,
  CLEARANCE_SPECIALISMS,
  CONSIGNMENT_MODES,
  CUSTOMS_HOLD_KINDS,
  ClearanceOffer,
  ClearanceSpecialism,
  ConsignmentMode,
  CustomsHold,
  CustomsHoldKind,
  DocumentGrant,
  FeeState,
  HOLD_STANCES,
  HoldStance,
  ImportConsignment,
  ImportDetail,
  ImportRow,
  KnownPaper,
  RequiredPaper,
  RequiredPaperView,
} from './import.types';
import { modeOf } from './import.types';
import type { ClearingJobFile } from './clearing-job.types';
import { airAgenciesOf, airArrivalSaid, airArrivalWarning, airReleaseGaps, airReleaseGapItems, airReleaseGapsSaid, airStorageClock, releaseRefusal, vetAgencyOf, type AirReleaseStep, type ImportAir, type ImportAirView } from './air-release.types';
import { animalWords, CHICK_WINDOW_H, liveAnimalsOf, type LiveAnimalsDto } from './live-animals.types';
import { ContactCardService } from './contact-card.service';
import { offerShown, sign, signed, type ImportHand } from './import-shown';
import { clearancePlace, placesKept, worksAt } from './clearance-places';
import { handOf } from './hub-floor-shown';
import { airlineOfPrefix, airportCountry, airRegimeOf, awbDigits, awbProblem, checkAirWaybill, damageNoticeDays, formatAwb } from '../../foundation/carriage-law/air';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { AgentRecord, agentRecordOf, isClearingAgent, wasClearingAgent, type AgentFile } from './agent-record';
import { containerType, heightUnstated, outOfGauge } from './container-type';
import { CARGO_NATURES, DANGEROUS_GOODS_NATURES, type CargoNature } from './cargo.types';
import { refused } from './notice-words/refuse';
import { customsNoteLine, dutyReceiptOf, recordStep as recordClearanceStep, timelineOf, withdrawStep as withdrawClearanceStep, type ClearanceTimeline, type ListedStepKey, type StepInput } from './clearance-steps';

/**
 * CL2a — THE IMPORTER'S PAPERS, AND THE AGENT WHO CLEARS THEM.
 *
 * The user's own statement of the requirement is the scope: *share the documents digitally, grant access,
 * pay the agent, get the containers.* This service is the first three words of it — sharing and granting.
 * Paying the agent and minting the road leg from the port are CL2b, deliberately cut off here so that the
 * piece which answers the two weeks can ship without waiting on money.
 *
 * WHERE THIS STARTS AND STOPS
 *
 *  - It starts when the container is ONBOARDED and the shipping documents exist. At that moment arrival is
 *    certain, and the papers can be assembled during the voyage. That is the whole lever: the two weeks the
 *    user's first container sat at customs were two weeks nobody used while the ship was moving.
 *  - OCEAN CARRIAGE IS NOT OUR BUSINESS. We model no vessel, no schedule, no port of loading, and no port
 *    as an entity — `destPort` is a label a person types. There is no rate, no booking and no tracking of
 *    the sea leg anywhere in this file.
 *  - THE CARRIER SEAM IS NOT WIRED. `carrierRef`, `etaAt` and `etaSource` exist on the consignment so that
 *    a global carrier (Maersk and the like) could push arrival data by webhook later, and `etaSource` can
 *    then say `carrier_webhook` instead of `manual`. NOTHING FILLS THEM AUTOMATICALLY TODAY and there is no
 *    inbound route that does. It is written down here, and in the documentation, for the same reason the
 *    shipping API's callbacks section says its callbacks are queued and not delivered in a sandbox: an
 *    endpoint that never fires should be learned about in the documentation and not in production.
 *  - The road leg is minted from the port of destination, by a person, on the freight machinery that
 *    already exists. CL2b. Nothing here mints anything.
 *
 * THE LINE WE KEEP, from §10 of the design note: no tariff classification and no duty calculation, here or
 * anywhere downstream. "You will need a permit from the Ministry of Agriculture" is a list of papers, and we
 * carry it. "This chair attracts duty at X%" is regulated advice whose penalty lands on the importer, and we
 * never say it. The whole model below is lists of papers and who may read them; there is nowhere a rate
 * could even be stored.
 *
 * NO PRESENCE GATE IN THIS SLICE, on purpose. Recording a container and sharing papers commits the network
 * to nothing and moves no money, so there is nothing for presence to floor. The moment money appears —
 * paying the agent, in CL2b — it must be gated, because where we only match we cannot be the one who bills;
 * and that screen must say so at the start rather than fail at the end.
 */
@Injectable()
export class ImportService {
  private readonly imports = new PersistentMap<string, ImportConsignment>('import-consignments');
  /** 2026-12-12 (part 8) — an agent's other work — exports, road loads, parcels — handed in by AgentFilesService. */
  private agentFiles?: { filesOf(entityId: string): AgentFile[]; agentIds(): string[] };

  /** 2026-11-01 — the countries this record touches, for staff separated by country; null when there is no such record. */
  countriesOf(importId: string): string[] | null {
    const found = this.imports.get(importId);
    return found ? [found.originCountry, found.destCountry] : null;
  }
  /** Every grant ever made, live and revoked. Revoked ones are KEPT — see `DocumentGrant`. */
  private readonly grants = new PersistentMap<string, DocumentGrant>('document-grants');
  /** What agents have actually been asked for, per border. First-hand by construction. */
  private readonly observations = new PersistentMap<string, BorderPaperObservation>('border-paper-observations');
  /** CL6 — what each agent SAYS they clear, keyed by company. Their claim, never our finding. */
  private readonly offers = new PersistentMap<string, ClearanceOffer>('clearance-offers');

  constructor(
    private readonly entities: EntityService,
    private readonly documents: CompanyDocumentService,
    private readonly presence: PresenceService,
    private readonly books: BooksService,
    private readonly dispatch: DispatchService,
    private readonly boxes: ContainerBoxService,
    private readonly media: MediaService,
    private readonly handles: HandleService,
    // The agent's fee is a quotation (2026-10-04). Optional with a stand-in so the specs that build this by hand keep
    // working; the module provides the one every route shares.
    @Optional() private readonly quotes: QuoteService = new QuoteService(),
    // The rail terminal's free days are warned in the bell (2026-10-29). Optional: specs that build this by hand pass none.
    @Optional() private readonly notifications?: NotificationService,
    // The country's own calendar of closed days, for a landing on a holiday (2026-10-30). Optional, as above.
    @Optional() private readonly contacts?: ContactCardService,
    // Told when our truck takes air cargo out of the shed (2026-11-01). Optional, as above.
    @Optional() private readonly events?: EventBus,
    // 2026-12-11 — the authorisation an appointment runs under (the clearing-agent plan, part 2). Optional, as above.
    @Optional() private readonly mandates?: ClearingMandateService,
    // 2026-12-11 — where the country asks it, a new appointment needs the agent's licence checked (the clearing-agent plan, part 3).
    @Optional() private readonly licences?: ClearingLicenceService,
    // 2026-12-12 — a new appointment needs the agent's company to have agreed to the code of conduct in force (part 6's W2).
    @Optional() private readonly conduct?: ClearingConductService,
  ) {
    // 2026-11-01 — collected from the airline's shed: what was counted and noted, and the importer told its airline's deadline.
    this.events?.subscribe<{ freightId: string }>(GlosEvent.Pudo.FreightPickedUp, (e) => this.airCollected(e.payload.freightId, Date.now()));
  }

  /* ------------------------------------------------------------ the container -- */

  /**
   * Record a container that is on its way. The importer is a company; the goods are theirs.
   *
   * Countries are NOT checked against our own catalogue here, and that is deliberate: the origin is
   * routinely somewhere the network does not operate at all (the user's first container came from the
   * Netherlands), and refusing to record it would be refusing the only piece of the job that has to happen
   * before we are involved.
   */
  register(
    input: {
      importerEntityId: string;
      goodsDescription: string;
      originCountry: string;
      destCountry: string;
      /**
       * WHERE IT IS CLEARED. Not where the ship put it down — see `dischargePort`.
       *
       * This field has always meant the clearance place: it keys what a border was observed to ask for,
       * it is the place an agent is found by, and it slices the agent's record. The only thing that read
       * it as the quay was the road leg's default pickup label, which is exactly the confusion the split
       * removes.
       */
      destPort: string;
      /**
       * WHERE THE VESSEL PUT IT DOWN, when that is somewhere else.
       *
       * A LABEL, like destPort and for the same reason: ocean carriage is not ours — no vessel, no
       * schedule, no port of loading — so this is a fact copied off a bill of lading and never a booking
       * we hold. Absent means the two are the same place, which is the ordinary coastal case.
       */
      dischargePort?: string;
      containerNo?: string;
      carrierRef?: string;
      etaAt?: string;
      /** How the goods arrived. A LABEL — see CONSIGNMENT_MODES. Omitted means sea, which is what every
       *  consignment recorded before this field existed was. */
      mode?: string;
    },
    by: string,
    now = Date.now(),
  ): ImportConsignment {
    const importer = this.entities.get(input.importerEntityId);
    const goodsDescription = input.goodsDescription?.trim();
    if (!goodsDescription) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhatIsInIt'));
    const destPort = input.destPort?.trim();
    if (!destPort) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhereItIsCleared'));
    const originCountry = country(input.originCountry, said('refuse.import.which.comingFrom'));
    const destCountry = country(input.destCountry, said('refuse.import.which.going'));
    const etaAt = date(input.etaAt, said('refuse.import.what.expectedArrival'));
    /*
     * Y0 — THE CHECK DIGIT, and the cheapest honest win in the epic.
     *
     * A container number carries a mod-11 check digit precisely so that a mistyped one is detectable, and
     * until now this field was free text we shouted and stored. A wrong number is a box nobody can trace,
     * a clock nobody can stop and a dispute nobody can settle — and it is silent, because every wrong
     * number still looks exactly like a container number.
     *
     * THE ARITHMETIC ONLY. Whether the box exists, and whose it is, is the line's business and not ours.
     */
    const containerNo = input.containerNo?.trim() ? ContainerBoxService.validate(input.containerNo) : undefined;

    const consignment: ImportConsignment = {
      importId: `imp_${randomBytes(8).toString('hex')}`,
      code: this.nextCode(),
      status: 'open',
      importerEntityId: importer.entityId,
      goodsDescription,
      ...(containerNo ? { containerNo } : {}),
      originCountry,
      destCountry,
      destPort,
      ...(input.dischargePort?.trim() && input.dischargePort.trim().toLowerCase() !== destPort.toLowerCase() ? { dischargePort: input.dischargePort.trim() } : {}),
      ...(input.carrierRef?.trim() ? { carrierRef: input.carrierRef.trim() } : {}),
      ...(input.mode && (CONSIGNMENT_MODES as readonly string[]).includes(input.mode) ? { mode: input.mode as ConsignmentMode } : {}),
      // `manual` is the only source anything writes. See the class comment on the carrier seam.
      ...(etaAt ? { etaAt, etaSource: 'manual' as const } : {}),
      required: [],
      createdAt: new Date(now).toISOString(),
      createdBy: by,
    };
    this.imports.set(consignment.importId, consignment);
    // THE BOX IS DERIVED FROM ITS NUMBER, the first time anybody names one — no registry, no onboarding
    // form, nothing to keep in step. Exactly as being a clearing agent is derived from being appointed.
    if (containerNo) {
      this.boxes.see(containerNo, { importId: consignment.importId, importCode: consignment.code, importerEntityId: importer.entityId }, now);
    }
    return consignment;
  }

  /* -------------------------------------------------------------- appointment -- */

  /**
   * Appoint a clearing agent, which is what creates the two grants.
   *
   * The importer's decision alone: these are their papers. And an appointment is the ANSWER to the shared
   * login, not a softer version of one — the agent reads what these grants reach and nothing else, under
   * their own company's sign-in, with their own name on every tick.
   *
   * Replacing an agent is two acts, not one. A silent swap would move a live grant from one company to
   * another in a single call, and the importer would never be shown the moment where the first agent
   * stopped being able to read their invoices.
   */
  appoint(importId: string, agentEntityId: string, actorEntityId: string, hand: ImportHand, now = Date.now(), authorise?: { terms?: MandateTerms; signer?: MandateSigner }): ImportDetail {
    // 2026-12-08 — the name, with staff marked where an operator appointed for the importer (import-shown.ts).
    const by = handOf(hand).name;
    const consignment = this.requireImport(importId);
    this.requireImporter(consignment, actorEntityId);
    const agent = this.entities.get(agentEntityId);
    if (agent.entityId === consignment.importerEntityId) {
      throw refused('VALIDATION_FAILED', said('refuse.import.youAlreadyHoldYourOwn'));
    }
    if (consignment.agentEntityId) {
      const current = this.entities.find(consignment.agentEntityId)?.name ?? consignment.agentEntityId;
      throw refused('INVALID_STATE', said('refuse.import.isAlreadyAppointedOnRevoke', { current, code: consignment.code }));
    }
    // 2026-12-11 — D1: where the country of entry asks it, only an agent whose licence two of our staff checked against the
    // authority's list, running and not suspended. A file under way stays open when it lapses: only this, a new appointment.
    const waived = this.licences?.assertMayClear(agent.entityId, consignment.destCountry, now);
    // 2026-12-12 (part 6's W2) — and only an agent whose company agreed to the code of conduct in force.
    this.conduct?.assertKept(agent.entityId);
    // 2026-12-11 — D2: an appointment runs under the importer's signed authorisation, signed here in the same act where none
    // covers this agent and country yet. Refused before anything is written.
    const mandate = this.mandates?.forAppointment(consignment.importerEntityId, agent.entityId, { kind: 'import', id: consignment.importId, code: consignment.code, country: consignment.destCountry }, authorise?.terms, authorise?.signer, now);
    const at = new Date(now).toISOString();
    for (const scope of ['company', 'consignment'] as const) {
      // ONE standing grant per agent, however many containers they clear. A second identical grant would
      // make "who can read our company papers" a list that answers the same question twice, and it would
      // make withdrawing that access a question of how many copies happen to exist.
      if (scope === 'company' && this.liveGrants(consignment.importerEntityId, agent.entityId, consignment.importId).some((g) => g.scope === 'company')) continue;
      const grant: DocumentGrant = {
        grantId: `grn_${randomBytes(8).toString('hex')}`,
        scope,
        ownerEntityId: consignment.importerEntityId,
        readerEntityId: agent.entityId,
        ...(scope === 'consignment' ? { importId: consignment.importId } : {}),
        ...signed('grantedBy', hand),
        grantedAt: at,
      };
      this.grants.set(grant.grantId, grant);
    }
    Object.assign(consignment, { status: 'appointed', agentEntityId: agent.entityId, appointedAt: at, appointedBy: by, ...(mandate ? { mandateId: mandate.mandateId } : {}), ...(waived ? { agentLicenceWaived: waived } : {}) });
    this.imports.set(consignment.importId, consignment);
    /*
     * Y1 — WHO OWES THE RETURN, and it is the user's own answer: the agent who booked the box.
     *
     * DERIVED from this appointment rather than typed anywhere, which means it cannot drift from who is
     * actually clearing the container, and a replaced agent replaces the obligation in the same act. The
     * importer still sees the clock, because the charge lands on them — but a clock with nobody's name on
     * it is a number that annoys everybody and moves nobody.
     */
    if (consignment.containerNo) {
      this.boxes.see(consignment.containerNo, { importId: consignment.importId, owedByEntityId: agent.entityId, owedByName: agent.name }, now);
    }
    // 2026-12-11 — the agent hears it at once (the clearing-agent plan, part 1), as an export's agent already did.
    this.ring(
      consignment,
      agent.entityId,
      noticeOf(
        said('importDesk.appointed.title', { code: consignment.code }),
        said('importDesk.appointed.body', { name: this.partyName(consignment.importerEntityId), code: consignment.code, goods: consignment.goodsDescription, port: consignment.destPort }),
      ),
      'appointed',
    );
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * End the appointment. Immediate, and visible to both sides — the grants are marked revoked, never deleted.
   *
   * The agent's published list SURVIVES. It is knowledge the importer paid for in time and hassle: what this
   * border asks for does not stop being true because the appointment ended, and deleting it would put the
   * importer back where they started with the next agent. Their papers, however, are gone from that agent's
   * reach on the same call.
   */
  revoke(importId: string, actorEntityId: string, by: ImportHand, reason?: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireImporter(consignment, actorEntityId);
    if (!consignment.agentEntityId) throw refused('INVALID_STATE', said('refuse.import.noAgentIsAppointedOn', { code: consignment.code }));
    const at = new Date(now).toISOString();
    /**
     * A STANDING GRANT IS NOT THIS CONTAINER'S TO WITHDRAW while the same agent is still clearing another.
     *
     * The company papers are shared with the agent, not with the container, so revoking here would reach
     * across and cut their access to a consignment nobody touched — and it would do it silently, which is
     * the worst version. Only the LAST appointment takes the company papers back. The per-consignment
     * grant always goes, because that one really does belong to this container alone.
     */
    const stillClearing = [...this.imports.values()].some(
      (c) => c.importId !== consignment.importId && c.importerEntityId === consignment.importerEntityId && c.agentEntityId === consignment.agentEntityId,
    );
    for (const grant of this.liveGrants(consignment.importerEntityId, consignment.agentEntityId, consignment.importId)) {
      if (grant.scope === 'company' && stillClearing) continue;
      sign(grant, 'revokedBy', by);
      Object.assign(grant, { revokedAt: at, ...(reason?.trim() ? { revokedReason: reason.trim() } : {}) });
      this.grants.set(grant.grantId, grant);
    }
    // Its fee stays between the two of them, on the record of the appointment that ended; the next agent quotes its own.
    if (consignment.fee && consignment.agentEntityId) {
      consignment.formerFees = [...(consignment.formerFees ?? []), { agentEntityId: consignment.agentEntityId, quoteId: consignment.fee.quoteId, endedAt: at }];
      delete consignment.fee;
    }
    const former = consignment.agentEntityId;
    // 2026-12-12 — the file stays on the record of the agent it was given to, as ended (agent-record.ts).
    if (consignment.appointedAt) consignment.formerAgents = [...(consignment.formerAgents ?? []), { agentEntityId: former, appointedAt: consignment.appointedAt, endedAt: at }];
    Object.assign(consignment, { status: 'open' });
    delete consignment.agentEntityId;
    delete consignment.appointedAt;
    delete consignment.appointedBy;
    delete consignment.mandateId;
    delete consignment.agentLicenceWaived;
    this.imports.set(consignment.importId, consignment);
    const why = reason?.trim();
    this.ring(
      consignment,
      former,
      noticeOf(
        said('importDesk.ended.title', { code: consignment.code }),
        said('importDesk.ended.body', { name: this.partyName(consignment.importerEntityId), code: consignment.code, why: why ? said('importDesk.ended.why', { reason: why.slice(0, 200) }) : '' }),
      ),
      'ended',
    );
    return this.detail(consignment.importId, actorEntityId);
  }

  /* ------------------------------------------------------------ the required list -- */

  /**
   * The agent publishes what they will need. The one screen the whole slice exists for.
   *
   * Republishing REPLACES the list but carries forward what the importer already did against a key that
   * survives. Wiping a supplied paper because the agent added a line underneath it would teach an agent not
   * to correct their own list, which is the opposite of what this is for.
   *
   * Publishing is also what records the border observation — see `BorderPaperObservation`. Only a key that
   * is NEW to this consignment is observed, so an agent tidying their wording does not inflate the count of
   * how many times a border has asked for something.
   */
  publishRequired(
    importId: string,
    agentEntityId: string,
    items: Array<{ key?: string; label?: string; copies?: number; note?: string }>,
    by: ImportHand,
    now = Date.now(),
  ): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireAgent(consignment, agentEntityId);
    if (!Array.isArray(items) || items.length === 0) {
      throw refused('FIELD_REQUIRED', said('refuse.import.publishAtLeastOnePaper'));
    }
    const at = new Date(now).toISOString();
    const previous = new Map(consignment.required.map((r) => [r.key, r]));
    const next: RequiredPaper[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      const label = item.label?.trim();
      if (!label) throw refused('FIELD_REQUIRED', said('refuse.import.everyPaperOnTheList'));
      const key = slug(item.key ?? label);
      if (!key) throw refused('VALIDATION_FAILED', said('refuse.import.thatPaperSNameGives', { label }));
      if (seen.has(key)) throw refused('VALIDATION_FAILED', said('refuse.import.isOnTheListTwice', { label }));
      seen.add(key);
      if (item.copies != null && (!Number.isInteger(item.copies) || item.copies < 1 || item.copies > 50)) {
        throw refused('VALIDATION_FAILED', said('refuse.import.howManyCopiesOfA', { label }));
      }
      const kept = previous.get(key);
      next.push({
        key,
        label,
        ...(item.copies != null ? { copies: item.copies } : {}),
        ...(item.note?.trim() ? { note: item.note.trim() } : {}),
        // Who added it, with its staff mark (2026-12-08): carried across a republish as it was, mark and all.
        ...(kept ? { addedBy: kept.addedBy, ...(kept.addedByStaff ? { addedByStaff: true } : {}) } : signed('addedBy', by)),
        addedAt: kept?.addedAt ?? at,
        // Only what the IMPORTER did, and the decision that followed it, carries across a republish. The
        // agent's own wording is authoritative every time they publish — which is what makes republishing
        // without a copy count really drop the copy count, rather than leaving yesterday's number in place.
        ...(kept?.documentId ? { documentId: kept.documentId, suppliedAt: kept.suppliedAt, suppliedBy: kept.suppliedBy, ...(kept.suppliedByStaff ? { suppliedByStaff: true } : {}) } : {}),
        ...(kept?.acceptedAt ? { acceptedAt: kept.acceptedAt, acceptedBy: kept.acceptedBy, ...(kept.acceptedByStaff ? { acceptedByStaff: true } : {}) } : {}),
        ...(kept?.rejectedAt ? { rejectedAt: kept.rejectedAt, rejectedBy: kept.rejectedBy, ...(kept.rejectedByStaff ? { rejectedByStaff: true } : {}), rejectionReason: kept.rejectionReason } : {}),
      });
      if (!kept) this.observe(consignment, key, label, agentEntityId, at);
    }
    consignment.required = next;
    this.imports.set(consignment.importId, consignment);
    // The importer hears of a list that ASKS for something new — not of the agent tidying its own wording.
    if (next.some((line) => !previous.has(line.key))) {
      this.ring(
        consignment,
        consignment.importerEntityId,
        noticeOf(said('importDesk.listed.title', { code: consignment.code }), said('importDesk.listed.body', { name: this.partyName(agentEntityId), count: next.length, code: consignment.code })),
        `listed:${next.length}`,
      );
    }
    return this.detail(consignment.importId, agentEntityId);
  }

  /**
   * The importer attaches one of their OWN papers to a line.
   *
   * It must be a document this company already holds, which is what keeps the register the one place a
   * paper lives: there is no upload here, so a file cannot reach an agent without also being fingerprinted,
   * versioned and verifiable like every other paper the company owns.
   *
   * Supplying always clears an earlier decision. A paper that was rejected and has been replaced needs a
   * fresh look, and carrying the old rejection forward would show the importer a refusal of a document
   * nobody had read.
   */
  supply(importId: string, actorEntityId: string, key: string, documentId: string, by: ImportHand, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireImporter(consignment, actorEntityId);
    const line = this.requireLine(consignment, key);
    const document = this.documents.list(consignment.importerEntityId).find((d) => d.documentId === documentId);
    if (!document) throw refused('NOT_FOUND', said('refuse.import.noSuchPaperAmongThis'));
    if (document.status === 'superseded') {
      throw refused('INVALID_STATE', said('refuse.import.thatVersionOfHasBeen', { title: document.title }));
    }
    if (document.status === 'rejected') {
      throw refused('INVALID_STATE', document.rejectionReason ? said('refuse.import.paperRejectedOnYourRecordWhy', { title: document.title, why: document.rejectionReason }) : said('refuse.import.paperRejectedOnYourRecord', { title: document.title }));
    }
    Object.assign(line, { documentId: document.documentId, suppliedAt: new Date(now).toISOString() });
    sign(line, 'suppliedBy', by);
    delete line.acceptedAt;
    delete line.acceptedBy;
    delete line.acceptedByStaff;
    delete line.rejectedAt;
    delete line.rejectedBy;
    delete line.rejectedByStaff;
    delete line.rejectionReason;
    this.imports.set(consignment.importId, consignment);
    this.ring(
      consignment,
      consignment.agentEntityId,
      noticeOf(said('importDesk.supplied.title', { code: consignment.code, paper: line.label }), said('importDesk.supplied.body', { name: this.partyName(consignment.importerEntityId), paper: line.label, code: consignment.code })),
      `supplied:${line.key}:${document.documentId}`,
    );
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * The agent ticks one off — and this is where an expiry is caught.
   *
   * A licence that lapsed between being uploaded and being relied on is exactly the failure this refuses:
   * the importer hears it here, from their own agent's screen, and not from a counter clerk with the
   * container already on the quay.
   */
  accept(importId: string, agentEntityId: string, key: string, by: ImportHand, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireAgent(consignment, agentEntityId);
    const line = this.requireLine(consignment, key);
    const document = this.documentOf(consignment, line);
    if (!document) throw refused('INVALID_STATE', said('refuse.import.nothingHasBeenSuppliedFor', { label: line.label }));
    if (document.status === 'superseded') {
      throw refused('INVALID_STATE', said('refuse.import.hasBeenReplacedSinceIt', { title: document.title }));
    }
    if (expired(document, now)) {
      throw refused('INVALID_STATE', said('refuse.import.expiredOnItCannotBe', { title: document.title, expiresAt: dayShown(document.expiresAt!, document.expiresAt!) }));
    }
    const wasComplete = consignment.required.every((r) => r.acceptedAt);
    Object.assign(line, { acceptedAt: new Date(now).toISOString() });
    sign(line, 'acceptedBy', by);
    delete line.rejectedAt;
    delete line.rejectedBy;
    delete line.rejectedByStaff;
    delete line.rejectionReason;
    this.imports.set(consignment.importId, consignment);
    // One bell when this tick completes the list — not one per paper, which would teach an importer to ignore them.
    if (!wasComplete && consignment.required.every((r) => r.acceptedAt)) {
      this.ring(
        consignment,
        consignment.importerEntityId,
        noticeOf(said('importDesk.complete.title', { code: consignment.code }), said('importDesk.complete.body', { name: this.partyName(agentEntityId), code: consignment.code })),
        'complete',
      );
    }
    return this.detail(consignment.importId, agentEntityId);
  }

  /** Send one back, always with a reason — the same bargain a rejected company document makes. */
  reject(importId: string, agentEntityId: string, key: string, by: ImportHand, reason?: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireAgent(consignment, agentEntityId);
    const line = this.requireLine(consignment, key);
    if (!line.documentId) throw refused('INVALID_STATE', said('refuse.import.nothingHasBeenSuppliedFor', { label: line.label }));
    if (!reason?.trim()) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhyAnImporterCannot'));
    Object.assign(line, { rejectedAt: new Date(now).toISOString(), rejectionReason: reason.trim() });
    sign(line, 'rejectedBy', by);
    delete line.acceptedAt;
    delete line.acceptedBy;
    delete line.acceptedByStaff;
    this.imports.set(consignment.importId, consignment);
    this.ring(
      consignment,
      consignment.importerEntityId,
      noticeOf(
        said('importDesk.sentBack.title', { code: consignment.code, paper: line.label }),
        said('importDesk.sentBack.body', { name: this.partyName(agentEntityId), paper: line.label, code: consignment.code, reason: reason.trim() }),
      ),
      `sentBack:${line.key}:${line.rejectedAt}`,
    );
    return this.detail(consignment.importId, agentEntityId);
  }

  /* ------------------------------------------------------------------ reading -- */

  /** The consignments this company is a party to — theirs as importer, and the ones shared with them. */
  list(readerEntityId: string, opts: { all?: boolean } = {}): ImportRow[] {
    return [...this.imports.values()]
      .filter((c) => opts.all || c.importerEntityId === readerEntityId || c.agentEntityId === readerEntityId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => this.rowOf(c, readerEntityId));
  }

  /** One consignment, holding only what this reader is allowed to see of it. */
  detail(importId: string, readerEntityId: string, opts: { all?: boolean } = {}): ImportDetail {
    const consignment = this.requireImport(importId);
    const side = this.sideOf(consignment, readerEntityId);
    if (side === 'onlooker' && !opts.all) {
      // Someone else's container is as absent as one that never existed — never FORBIDDEN, which would
      // confirm to a stranger that a container with this id is on the system.
      throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    }
    const visible = this.visibleDocuments(consignment, readerEntityId, opts);
    const byId = new Map(visible.map((d) => [d.documentId, d]));
    const spec = containerType(consignment.containerType);
    return {
      ...this.rowOf(consignment, readerEntityId),
      required: consignment.required.map((line) => {
        const document = line.documentId ? byId.get(line.documentId) : undefined;
        return {
          ...line,
          ...(document ? { document } : {}),
          stale: Boolean(document?.supersededBy),
          expired: Boolean(document && expired(document, Date.now())),
          state: stateOf(line),
        } satisfies RequiredPaperView;
      }),
      documents: visible,
      grants: this.grantsOn(consignment),
      ...this.mandateOf(consignment.mandateId, readerEntityId),
      ...(consignment.agentLicenceWaived ? { agentLicenceWaived: consignment.agentLicenceWaived } : {}),
      ...(this.feeOf(consignment) ? { fee: this.feeOf(consignment) } : {}),
      ...(side === 'importer' && consignment.formerFees?.length ? { formerFees: consignment.formerFees } : {}),
      ...(consignment.roadFreightId ? { roadFreightId: consignment.roadFreightId } : {}),
      // Shown to BOTH parties, always. A hold recorded by the agent that the importer could not see would
      // be a claim made about them behind their back, and the dispute it invites could never be made.
      customsHolds: consignment.customsHolds ?? [],
      clearance: this.clearanceOf(consignment),
      // Said from the moment the container is recorded, not discovered by whoever tries to mint a leg.
      cargoGaps: this.cargoGaps(consignment),
      ...(spec
        ? {
            containerFacts: {
              code: spec.code,
              label: spec.label,
              lengthM: spec.lengthM,
              ...(spec.lengthFt != null ? { lengthFt: spec.lengthFt } : {}),
              ...(spec.heightM != null ? { heightM: spec.heightM } : {}),
              ...(spec.widthM != null ? { widthM: spec.widthM } : {}),
              palletWide: spec.palletWide,
              group: spec.group,
              kind: spec.kind,
              openTop: spec.openTop,
              needsPower: spec.needsPower,
              bodies: spec.bodies,
              equipment: spec.equipment,
              outOfGauge: outOfGauge(spec, consignment.cargoHeightM),
              // The standard itself declines to say, for four size codes. Said out loud so a screen can
              // ask for a measurement rather than showing a blank where a height should be.
              heightUnstated: heightUnstated(spec),
            },
          }
        : {}),
      // Y0/Y1 — the box itself, and the clock. Absent until a number has been recorded, because the box
      // IS its number: there is no entity to derive before somebody names one.
      ...(consignment.containerNo ? { box: this.boxes.viewOf(consignment.containerNo, Date.now(), { importId: consignment.importId }) } : {}),
      ...(consignment.rail ? { rail: railNoteView(consignment.rail, consignment.containerNo ? { containerNo: consignment.containerNo } : {}, consignment.formerRail?.length ?? 0) } : {}),
      ...(consignment.byRail ? { byRail: this.railViewOf(consignment, Date.now()) } : {}),
      ...(consignment.air ? { air: this.airViewOf(consignment, Date.now()) } : {}),
      ...(consignment.fbl ? { fbl: fblView(consignment.fbl, { ...(consignment.containerNo ? { containerNo: consignment.containerNo } : {}), port: { label: 'discharge', value: consignment.dischargePort ?? consignment.destPort }, countries: [consignment.originCountry, consignment.destCountry] }, consignment.formerFbl?.length ?? 0) } : {}),
    };
  }

  /* ------------------------------------------------- the forwarder's bill (FBL) -- */

  /**
   * THE FORWARDER'S BILL, HELD (the user, 2026-10-28: "if we optimize for FBL, we must know and report for our users"). The
   * FIATA bill — or waybill — the goods came under, kept by the importer or its agent with what is printed on it, and read
   * back with what it means. A new one replaces it; the one replaced is kept.
   */
  holdFbl(importId: string, actorEntityId: string, dto: FblDto, by: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    const held = holdFbl(dto, { ...(dto.documentId ? { document: this.ownPaper(actorEntityId, dto.documentId) } : {}), by, byEntityId: actorEntityId, now });
    if (consignment.fbl) consignment.formerFbl = [...(consignment.formerFbl ?? []), consignment.fbl];
    consignment.fbl = held;
    this.imports.set(consignment.importId, consignment);
    return this.detail(consignment.importId, actorEntityId);
  }

  /** What the importer or its agent saw on FIATA's page for an electronic bill, with the page's result attached. */
  verifyFbl(importId: string, actorEntityId: string, dto: FblVerifiedDto, by: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (!consignment.fbl) throw refused('INVALID_STATE', said('refuse.import.noBillIsHeldOn', { code: consignment.code }));
    consignment.fbl = verifyFbl(consignment.fbl, dto, this.ownPaper(actorEntityId, dto.proofDocumentId), by, actorEntityId, now);
    this.imports.set(consignment.importId, consignment);
    return this.detail(consignment.importId, actorEntityId);
  }

  private ownPaper(entityId: string, documentId: string): { documentId: string; title: string } {
    const d = this.documents.list(entityId).find((x) => x.documentId === documentId);
    if (!d) throw refused('NOT_FOUND', said('refuse.import.noSuchPaperAmongYour'));
    if (d.supersededBy) throw refused('INVALID_STATE', said('refuse.import.thatVersionOfHasBeen', { title: d.title }));
    return { documentId: d.documentId, title: d.title };
  }

  /* ------------------------------------------------- where road meets rail -- */

  /**
   * INLAND BY RAIL (the user, 2026-10-29: "build the clock with the blocker as you said"). The box goes from the port on a
   * train — Mombasa to Nairobi, Djibouti to Modjo — and our truck collects it at the rail terminal. Until the railway has
   * said the box is there (its arrival notice), the road leg from the terminal is not taken by anybody: a truck sent for a
   * box still on the train is a truck sent to wait, and somebody pays for the waiting. Recorded by the importer or its
   * agent, whoever booked the train.
   */
  setByRail(importId: string, actorEntityId: string, input: { terminal: { label: string; location: GeoPoint }; expectedAt?: string; freeDays?: number }, by: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (consignment.byRail?.arrival) throw refused('INVALID_STATE', said('refuse.import.theRailwayAlreadySaidThe', { label: consignment.byRail.terminal.label }));
    const expectedAt = input.expectedAt?.trim() ? new Date(Date.parse(input.expectedAt)).toISOString() : undefined;
    if (input.expectedAt?.trim() && Number.isNaN(Date.parse(input.expectedAt))) throw refused('VALIDATION_FAILED', said('refuse.import.whenTheRailwayExpectsIt'), { field: 'expectedAt' });
    const before = consignment.byRail;
    consignment.byRail = {
      terminal: input.terminal,
      ...(expectedAt ? { expectedAt } : {}),
      ...(input.freeDays != null ? { freeDays: input.freeDays } : {}),
      ...(before?.collectAnyway ? { collectAnyway: before.collectAnyway } : {}),
      recordedAt: new Date(now).toISOString(),
      recordedBy: by,
    };
    this.imports.set(consignment.importId, consignment);
    this.gateRoadLeg(consignment);
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * THE TRAIN LEFT THE PORT WITH IT (the gaps check, 2026-10-29): the box is out of the port's gate then, and the shipping
   * line's clock outside the terminal (detention) starts — not when our truck collects it inland.
   */
  recordRailDeparture(importId: string, actorEntityId: string, at: string, by: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (!consignment.byRail) throw refused('INVALID_STATE', said('refuse.import.doesNotComeInlandBy', { code: consignment.code }));
    if (!consignment.containerNo) throw refused('INVALID_STATE', said('refuse.import.sayTheBoxSNumber'));
    const when = Date.parse(at);
    if (Number.isNaN(when) || when > now + 5 * 60_000) throw refused('VALIDATION_FAILED', said('refuse.import.sayWhenTheTrainLeft'), { field: 'at' });
    this.boxes.see(consignment.containerNo, { importId: consignment.importId }, now);
    this.boxes.recordTrainOut(consignment.containerNo, new Date(when).toISOString(), by, { importId: consignment.importId }, now);
    consignment.byRail = { ...consignment.byRail, leftPort: { at: new Date(when).toISOString(), by, recordedAt: new Date(now).toISOString() } };
    this.imports.set(consignment.importId, consignment);
    return this.detail(consignment.importId, actorEntityId);
  }

  /** The railway's arrival notice: the box is at the rail terminal. The road leg from it opens, and the free days start. */
  recordRailArrival(importId: string, actorEntityId: string, input: { at: string; reference?: string }, by: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (!consignment.byRail) throw refused('INVALID_STATE', said('refuse.import.doesNotComeInlandBy2', { code: consignment.code }));
    const at = Date.parse(input.at);
    if (Number.isNaN(at) || at > now + 5 * 60_000) throw refused('VALIDATION_FAILED', said('refuse.import.sayWhenTheRailwaySaid'), { field: 'at' });
    const reference = input.reference?.trim();
    consignment.byRail = { ...consignment.byRail, arrival: { at: new Date(at).toISOString(), by, recordedAt: new Date(now).toISOString(), ...(reference ? { reference: reference.slice(0, 60) } : {}) } };
    this.imports.set(consignment.importId, consignment);
    this.gateRoadLeg(consignment);
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * THE IMPORTER'S WORD TO GO ANYWAY — the terminal confirmed by phone, the notice is late, the box is seen in the yard. Its
   * decision alone, because it pays for a truck that waits; kept with its reason, and shown wherever the gate would be.
   */
  collectAnyway(importId: string, actorEntityId: string, reason: string, by: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    this.requireImporter(consignment, actorEntityId);
    if (!consignment.byRail) throw refused('INVALID_STATE', said('refuse.import.doesNotComeInlandBy', { code: consignment.code }));
    if (consignment.byRail.arrival) throw refused('INVALID_STATE', said('refuse.import.theRailwayAlreadySaidThe2'));
    const why = reason?.trim();
    if (!why || why.length < 5) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhyTheTruckGoes'), { field: 'reason' });
    consignment.byRail = { ...consignment.byRail, collectAnyway: { by, at: new Date(now).toISOString(), reason: why.slice(0, 300) } };
    this.imports.set(consignment.importId, consignment);
    this.gateRoadLeg(consignment);
    return this.detail(consignment.importId, actorEntityId);
  }

  /** Where the train brings the box, when it comes inland by rail — the road leg is collected there. */
  railTerminalOf(importId: string): { label: string; location: GeoPoint } | undefined {
    return this.imports.get(importId)?.byRail?.terminal;
  }

  /** The road leg's gate, as the rail leg stands: set while the box is on the train, lifted by the arrival or the importer's word. */
  private gateRoadLeg(consignment: ImportConsignment): void {
    const r = consignment.byRail;
    if (!r || !consignment.roadFreightId) return;
    this.dispatch.setRailGate(consignment.roadFreightId, {
      importId: consignment.importId,
      importCode: consignment.code,
      terminal: r.terminal.label,
      ...(r.arrival ? { arrivedAt: r.arrival.at } : {}),
      ...(r.collectAnyway ? { collectAnyway: r.collectAnyway } : {}),
    });
  }

  private railViewOf(consignment: ImportConsignment, now: number): ImportByRailView {
    const r = consignment.byRail!;
    const leg = consignment.roadFreightId ? this.dispatch.requireFreightPublic(consignment.roadFreightId) : undefined;
    const roadWaits = railRefusal(leg);
    const takenBefore = Boolean(leg && !leg.waitsForRail && !r.arrival && !r.collectAnyway && leg.status !== 'cancelled');
    return { ...r, clock: railTerminalClock({ ...(r.arrival ? { arrivedAt: r.arrival.at } : {}), ...(r.freeDays != null ? { freeDays: r.freeDays } : {}), ...(leg?.pickedUpAt ? { leftAt: leg.pickedUpAt } : {}) }, now), ...(roadWaits ? { roadWaits } : {}), ...(takenBefore ? { takenBefore } : {}) };
  }

  /**
   * THE RAIL TERMINAL'S FREE DAYS, warned in the bell — once on the last free day, once when they ended with the box still
   * there. Keyed by the date, so a corrected figure is warned afresh. Its importer and its agent are told.
   */
  sweepRail(now = Date.now()): string[] {
    const told: string[] = [];
    for (const c of [...this.imports.values()]) {
      if (!c.byRail?.arrival || c.byRail.freeDays == null) continue;
      const clock = this.railViewOf(c, now).clock;
      if (clock.state !== 'due_soon' && clock.state !== 'over') continue;
      const key = `${clock.state}@${clock.freeUntil}`;
      if ((c.byRail.warned ?? []).includes(key)) continue;
      c.byRail = { ...c.byRail, warned: [...(c.byRail.warned ?? []), key] };
      this.imports.set(c.importId, c);
      const day = momentAt(clock.freeUntil!.slice(0, 16).replace('T', ' ') + ' UTC', clock.freeUntil!);
      const words =
        clock.state === 'over'
          ? noticeOf(said('importer.railOver.title', { code: c.code, terminal: c.byRail.terminal.label }), said('importer.railOver.body', { days: c.byRail.freeDays!, terminal: c.byRail.terminal.label, day }))
          : noticeOf(said('importer.railLast.title', { code: c.code, terminal: c.byRail.terminal.label }), said('importer.railLast.body', { days: c.byRail.freeDays!, terminal: c.byRail.terminal.label, day }));
      for (const entityId of [c.importerEntityId, c.agentEntityId].filter((x): x is string => Boolean(x))) {
        let did: string | undefined;
        try {
          did = this.entities.get(entityId).did;
        } catch {
          did = undefined;
        }
        if (did) void this.notifications?.notify(did, { kind: 'freight_problem', ...words, link: importLink(c.importId), tag: `import:${c.importId}:${key}`, data: { importId: c.importId } }).catch(() => undefined);
      }
      told.push(`${c.code}:rail:${clock.state}`);
    }
    return told;
  }

  /* ------------------------------------------------------------ the import by air (2026-10-29) -- */

  /**
   * AN IMPORT BY AIR: the waybill it came under, its flights, the handler's shed it waits in, the cargo as booked, the
   * agencies of the destination's list the goods need, and the handler's free storage as on its notice. The importer's or
   * its agent's to record; recorded again, the release steps already given are kept.
   */
  setAir(
    importId: string,
    actorEntityId: string,
    input: { awb: string; waybillKind: 'master' | 'house' | 'direct'; houseNumber?: string; airline?: string; flights: Array<{ flight: string; date: string; from: string; to: string; arrivesLocal?: string }>; handler: string; landedIn?: string; builtUp?: number; pieces: number; weightKg: number; minC?: number; maxC?: number; agencies: string[]; freeHours?: number; freeHoursSource?: string; animals?: LiveAnimalsDto; quarantine?: { label: string; location: GeoPoint } },
    by: string,
    now = Date.now(),
  ): ImportDetail {
    const c = this.requireImport(importId);
    if (this.sideOf(c, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (c.mode && c.mode !== 'air') throw refused('INVALID_STATE', said('refuse.import.cameByAnAirWaybill', { code: c.code, mode: said(c.mode === 'road' ? 'refuse.import.mode.road' : c.mode === 'sea' ? 'refuse.import.mode.sea' : 'refuse.import.mode.rail') }));
    if (c.roadFreightId && this.dispatch.requireFreightPublic(c.roadFreightId).claimedBy) throw refused('INVALID_STATE', said('refuse.import.aDriverHasTakenThe', { code: c.code }));
    // Medicines wait for the lawyer (legal.html L29); live animals are declared as live animals (2026-10-30).
    if (c.natureCode === 'HUM') throw refused('FORBIDDEN', said('refuse.import.medicinesAndVaccinesAreNot'), { reason: 'medicines' });
    if (c.natureCode === 'HAZ-BIO') throw refused('FORBIDDEN', said('refuse.import.biologicalGoodsSamplesMedicalWaste'), { reason: 'biological' });
    const problem = awbProblem(input.awb);
    if (problem === 'format') throw refused('VALIDATION_FAILED', said('refuse.import.anAirWaybillNumberIs'), { field: 'awb' });
    if (problem === 'check_digit') throw refused('VALIDATION_FAILED', said('refuse.import.thatAirWaybillNumberS'), { field: 'awb' });
    const digits = awbDigits(input.awb);
    const airline = airlineOfPrefix(digits.slice(0, 3))?.name ?? input.airline?.trim();
    if (!airline) throw refused('FIELD_REQUIRED', said('refuse.import.noAirlineForPrefix', { prefix: digits.slice(0, 3) }), { field: 'airline' });
    if (input.waybillKind === 'house' && !input.houseNumber?.trim()) throw refused('FIELD_REQUIRED', said('refuse.import.aConsolidationGiveTheForwarder'), { field: 'houseNumber' });
    const handler = input.handler?.trim();
    if (!handler) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhoseShedItWaits'), { field: 'handler' });
    const flights = (input.flights ?? []).map((f) => ({ flight: f.flight.replace(/\s+/g, ' ').trim().toUpperCase(), date: f.date, from: f.from.trim().toUpperCase(), to: f.to.trim().toUpperCase(), ...(f.arrivesLocal ? { arrivesLocal: f.arrivesLocal } : {}) }));
    if (!flights.length) throw refused('FIELD_REQUIRED', said('refuse.import.giveTheFlightItCame'), { field: 'flights' });
    if (!(input.pieces > 0) || !(input.weightKg > 0)) throw refused('FIELD_REQUIRED', said('refuse.import.sayHowManyPiecesAnd'), { field: 'pieces' });
    const temp = input.minC != null && input.maxC != null ? { minC: input.minC, maxC: input.maxC } : undefined;
    if (temp && !(temp.minC < temp.maxC)) throw refused('VALIDATION_FAILED', said('refuse.import.theLowestTemperatureMustBe'), { field: 'minC' });
    if (c.natureCode === 'FOP' && !temp) throw refused('FIELD_REQUIRED', said('refuse.import.perishableGoodsGiveTheTemperature'), { field: 'minC' });
    // The agencies of the destination's list, by key: a key the list does not hold is refused, never kept as a guess.
    const listed = airAgenciesOf(c.destCountry);
    const keys = [...new Set(input.agencies ?? [])];
    const unknown = keys.filter((k) => !listed.some((a) => a.key === k));
    if (unknown.length) throw refused('VALIDATION_FAILED', said('refuse.import.notAnAgencyWeList', { country: c.destCountry, list: unknown.join(', ') }), { field: 'agencies' });
    // 2026-11-01 — where it landed: said, or read off the airport; another country than the importer's is a run under bond.
    const landed = input.landedIn?.trim().toUpperCase() || airportCountry(flights[flights.length - 1].to) || c.destCountry;
    if (!/^[A-Z]{2}$/.test(landed) || !isCatalogued(landed)) throw refused('VALIDATION_FAILED', said('refuse.import.sayTheCountryItLanded'), { field: 'landedIn' });
    const before = c.air;
    /*
     * LIVE ANIMALS (2026-10-30): they do not leave the airport without the veterinary authority's word, so its release is
     * on the list whatever was ticked; and they go to the place the veterinary officer named — the importer's to give,
     * and fixed once a truck is posted for it.
     */
    let animals: ImportAir['animals'];
    if (input.animals) {
      if (input.quarantine && this.sideOf(c, actorEntityId) !== 'importer') throw refused('FORBIDDEN', said('refuse.import.thePlaceTheVeterinaryOfficer'), { field: 'animals.quarantineSiteId' });
      const kept = before?.animals?.destination;
      const destination = input.quarantine ?? (kept ? { label: kept.label, location: kept.location } : undefined);
      if (c.roadFreightId && kept && input.quarantine && (kept.label !== input.quarantine.label || kept.location.lat !== input.quarantine.location.lat || kept.location.lng !== input.quarantine.location.lng)) {
        throw refused('INVALID_STATE', said('refuse.import.theRoadLegIsPosted', { label: kept.label }), { field: 'animals.quarantineSiteId' });
      }
      animals = liveAnimalsOf(input.animals, 'import', by, now, destination);
      if (!input.quarantine && kept) animals = { ...animals, destination: kept };
      const vet = vetAgencyOf(c.destCountry);
      if (vet && !keys.includes(vet.key)) keys.push(vet.key);
    }
    const air: ImportAir = {
      awb: formatAwb(digits),
      waybillKind: input.waybillKind === 'house' ? 'house' : input.waybillKind === 'direct' ? 'direct' : 'master',
      ...(input.houseNumber?.trim() ? { houseNumber: input.houseNumber.trim().slice(0, 40) } : {}),
      airline: airline.slice(0, 80),
      flights,
      arrivalAirport: flights[flights.length - 1].to,
      ...(landed !== c.destCountry ? { landedIn: landed } : {}),
      handler: handler.slice(0, 80),
      pieces: Math.round(input.pieces),
      weightKg: Math.round(input.weightKg * 10) / 10,
      ...(temp ? { temp } : {}),
      ...(before?.notified ? { notified: before.notified } : {}),
      ...(before?.customs ? { customs: before.customs } : {}),
      // An agency already released keeps its release; one taken off the list goes; one added waits for its own.
      agencies: keys.map((key) => before?.agencies.find((a) => a.key === key) ?? { key, name: listed.find((a) => a.key === key)!.name }),
      ...(before?.deliveryOrder ? { deliveryOrder: before.deliveryOrder } : {}),
      ...(before?.handlerCharges ? { handlerCharges: before.handlerCharges } : {}),
      ...(before?.collectAnyway ? { collectAnyway: before.collectAnyway } : {}),
      ...(input.freeHours != null ? { freeHours: input.freeHours } : {}),
      ...(input.freeHoursSource?.trim() ? { freeHoursSource: input.freeHoursSource.trim().slice(0, 160) } : {}),
      ...(before?.warned ? { warned: before.warned } : {}),
      ...(animals ? { animals } : {}),
      // Collected built up on airline pallets: a truck with a roller floor takes them.
      ...(input.builtUp && input.builtUp > 0 ? { builtUp: Math.round(input.builtUp) } : {}),
      recordedAt: new Date(now).toISOString(),
      recordedBy: by,
    };
    c.air = air;
    c.mode = 'air';
    this.imports.set(c.importId, c);
    this.gateAirLeg(c);
    return this.detail(c.importId, actorEntityId);
  }

  /**
   * ONE STEP OF THE RELEASE, as it happened: the handler's notice of arrival (its free storage starts), customs' release,
   * an agency's release (by its key), the handler's delivery order. Its reference, when, and who said so. The importer or
   * its agent records it; a step said again is a correction, and keeps the newer word.
   */
  recordAirStep(importId: string, actorEntityId: string, input: { step: string; reference?: string; at?: string }, by: string, now = Date.now()): ImportDetail {
    const c = this.requireImport(importId);
    if (this.sideOf(c, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (!c.air) throw refused('INVALID_STATE', said('refuse.import.hasNoAirWaybillRecorded', { code: c.code }));
    const at = input.at ? Date.parse(input.at) : now;
    if (Number.isNaN(at) || at > now + 5 * 60_000) throw refused('VALIDATION_FAILED', said('refuse.import.sayWhenItHappenedA'), { field: 'at' });
    const reference = input.reference?.trim().slice(0, 60);
    const agency = c.air.agencies.find((a) => a.key === input.step);
    if (!['notified', 'customs', 'delivery_order', 'handler_charges'].includes(input.step) && !agency) {
      throw refused('VALIDATION_FAILED', said('refuse.import.whichStepTheNoticeOf'), { field: 'step' });
    }
    // A release is a paper with a number: customs' release order and the handler's delivery order are given by theirs.
    if ((input.step === 'customs' || input.step === 'delivery_order') && !(reference && reference.length >= 3)) {
      throw refused('FIELD_REQUIRED', said(input.step === 'customs' ? 'refuse.import.giveTheCustomsReleaseReference' : 'refuse.import.giveTheDeliveryOrderNumber'), { field: 'reference' });
    }
    const step: AirReleaseStep = { ...(reference ? { reference } : {}), at: new Date(at).toISOString(), by, recordedAt: new Date(now).toISOString() };
    if (input.step === 'notified') c.air = { ...c.air, notified: step };
    else if (input.step === 'customs') c.air = { ...c.air, customs: step };
    else if (input.step === 'delivery_order') c.air = { ...c.air, deliveryOrder: step };
    else if (input.step === 'handler_charges') c.air = { ...c.air, handlerCharges: step };
    else c.air = { ...c.air, agencies: c.air.agencies.map((a) => (a.key === input.step ? { ...a, released: step } : a)) };
    this.imports.set(c.importId, c);
    this.gateAirLeg(c);
    return this.detail(c.importId, actorEntityId);
  }

  /**
   * THE IMPORTER'S WORD TO SEND THE TRUCK BEFORE THE RELEASE — the agent says it will be out within the hour, the shed
   * confirmed by phone. Its decision alone, because its truck is the one that waits: kept with its reason and its own
   * acknowledgement, and shown wherever the gate would be.
   */
  collectAirAnyway(importId: string, actorEntityId: string, input: { reason: string; waitingIsMine: boolean }, by: string, now = Date.now()): ImportDetail {
    const c = this.requireImport(importId);
    if (this.sideOf(c, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    this.requireImporter(c, actorEntityId);
    if (!c.air) throw refused('INVALID_STATE', said('refuse.import.didNotComeByAir', { code: c.code }));
    if (!airReleaseGaps(c.air).length) throw refused('INVALID_STATE', said('refuse.import.itIsReleasedAlreadyNothing'));
    const why = input.reason?.trim();
    if (!why || why.length < 5) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhyTheTruckGoes2'), { field: 'reason' });
    if (input.waitingIsMine !== true) throw refused('FIELD_REQUIRED', said('refuse.import.aTruckSentBeforeThe'), { field: 'waitingIsMine' });
    c.air = { ...c.air, collectAnyway: { by, at: new Date(now).toISOString(), reason: why.slice(0, 300) } };
    this.imports.set(c.importId, c);
    this.gateAirLeg(c);
    return this.detail(c.importId, actorEntityId);
  }

  /** The road leg's gate, as the release stands: closed while something is missing, opened by the last release or the importer's word. */
  private gateAirLeg(c: ImportConsignment): void {
    if (!c.air || !c.roadFreightId) return;
    this.dispatch.setReleaseGate(c.roadFreightId, { importId: c.importId, importCode: c.code, place: c.air.handler, missing: airReleaseGaps(c.air), missingSaid: airReleaseGapItems(c.air), ...(c.air.collectAnyway ? { collectAnyway: c.air.collectAnyway } : {}) });
    // 2026-11-01 — the delivery order's number, and the handler's receipt, told to the driver as soon as they exist: the
    // shed asks for them at its counter. Only while the leg has not left the shed.
    const leg = this.dispatch.requireFreightPublic(c.roadFreightId);
    if ((leg.status === 'available' || leg.status === 'scheduled' || leg.status === 'claimed') && (c.air.deliveryOrder?.reference || c.air.handlerCharges?.reference)) {
      try {
        const importer = this.entities.get(c.importerEntityId);
        this.dispatch.setInstructions(c.roadFreightId, importer.did, { text: this.airRoadWords(c) });
      } catch {
        /* the words are a convenience: a leg the importer may no longer change keeps its own */
      }
    }
  }

  /**
   * 2026-11-01 — THE TRUCK'S SLOT AT THE SHED, as the shed gave it to the importer or its agent: kept with the import and
   * told to the driver while the leg has not left the shed. A new one replaces it; clear, there is none.
   */
  setAirSlot(importId: string, actorEntityId: string, input: { from?: string; to?: string; reference?: string; clear?: boolean }, by: string, now = Date.now()): ImportDetail {
    const c = this.imports.get(importId);
    if (!c) throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (this.sideOf(c, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (!c.air) throw refused('INVALID_STATE', said('refuse.import.hasNoAirWaybillRecorded', { code: c.code }));
    const leg = c.roadFreightId ? this.dispatch.requireFreightPublic(c.roadFreightId) : undefined;
    if (leg?.pickedUpAt) throw refused('INVALID_STATE', said('refuse.import.hasLeftTheShedAlready', { code: c.code }));
    const slot = input.clear ? undefined : slotOf(input, now);
    c.air = { ...c.air, ...(slot ? { slot } : { slot: undefined }) };
    if (!slot) delete c.air.slot;
    this.imports.set(c.importId, c);
    if (c.roadFreightId) {
      try {
        this.dispatch.setInstructions(c.roadFreightId, this.entities.get(c.importerEntityId).did, { text: this.airRoadWords(c) }, now);
      } catch {
        /* a leg the importer may no longer change keeps its words */
      }
    }
    void by;
    return this.detail(c.importId, actorEntityId);
  }

  /** What the driver collecting from the shed is told: the waybill, the delivery order and the handler's receipt by number, the cargo's needs. */
  private airRoadWords(c: ImportConsignment): string {
    const a = c.air!;
    return [
      `Import ${c.code} by air: air waybill ${a.awb} (${a.airline})${a.houseNumber ? `, house waybill ${a.houseNumber}` : ''}. Collect it at ${a.handler} against this waybill and the delivery order${a.deliveryOrder?.reference ? ` ${a.deliveryOrder.reference}` : ''}${a.handlerCharges?.reference ? `; the handler’s charges are paid, receipt ${a.handlerCharges.reference}` : ''}. Count the pieces before you leave the shed: the waybill says ${a.pieces}.`,
      a.slot ? `Your slot at the shed: ${slotWords(a.slot)}. Come inside it — a truck outside its slot waits, or is turned away.` : '',
      a.builtUp ? `${a.builtUp} built-up airline ${a.builtUp === 1 ? 'pallet' : 'pallets'}, as the airline delivered them: roll them on and off — never break them down.` : '',
      a.landedIn ? `In transit: it landed in ${catalogueEntry(a.landedIn)?.name ?? a.landedIn} and goes on under bond to ${catalogueEntry(c.destCountry)?.name ?? c.destCountry}, to be cleared there — keep the seal and the transit papers with it, and stop at no place on the way but the border.` : '',
      a.temp ? `Keep it between ${a.temp.minC} and ${a.temp.maxC} °C, the set-point inside that range, and record the temperature on the way.` : '',
      a.animals ? animalWords(a.animals) : '',
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 1500);
  }

  /**
   * 2026-11-01 — OUR TRUCK TOOK IT OUT OF THE SHED: what it counted, what the driver noted, and — where anything was — the
   * importer told the day by which the airline must have its written complaint. Once the goods leave the shed on a clean
   * receipt, damage found later looks like the road's; the airline is answerable only for what is complained of in time.
   */
  private airCollected(freightId: string, now: number): void {
    const c = [...this.imports.values()].find((x) => x.mode === 'air' && x.air && x.roadFreightId === freightId);
    if (!c?.air || c.air.collected) return;
    const leg = this.dispatch.requireFreightPublic(freightId);
    const counted = leg.countedAtPickup ?? c.air.pieces;
    const reservations = leg.reservations?.note;
    const days = reservations ? damageNoticeDays(airRegimeOf(c.originCountry, c.air.landedIn ?? c.destCountry, c.air.flights[0]?.date ?? new Date(now).toISOString().slice(0, 10))) : undefined;
    const complainBy = days ? new Date(now + days * 86_400_000).toISOString().slice(0, 10) : undefined;
    c.air = { ...c.air, collected: { at: leg.pickedUpAt ?? new Date(now).toISOString(), counted, ...(reservations ? { reservations } : {}), ...(complainBy ? { complainBy } : {}) } };
    this.imports.set(c.importId, c);
    if (!reservations) return;
    const did = this.entities.find(c.importerEntityId)?.did;
    const words = noticeOf(
      said('importer.airCollected.title', { code: c.code, handler: c.air.handler }),
      said('importer.airCollected.body', { reservations, airline: c.air.airline, when: complainBy ? said('importer.airCollected.by', { complainBy: dayShown(complainBy, complainBy), days: days! }) : said('importer.airCollected.atOnce'), awb: c.air.awb }),
    );
    if (did) void this.notifications?.notify(did, { kind: 'freight_problem', ...words, link: importLink(c.importId), tag: `import:${c.importId}:air:collected`, data: { importId: c.importId } }).catch(() => undefined);
  }

  private airViewOf(c: ImportConsignment, now: number): ImportAirView {
    const a = c.air!;
    const leg = c.roadFreightId ? this.dispatch.requireFreightPublic(c.roadFreightId) : undefined;
    const roadWaits = releaseRefusal(leg);
    const check = checkAirWaybill({ number: a.awb, kind: a.waybillKind, ...(a.houseNumber ? { houseNumber: a.houseNumber } : {}), from: c.originCountry, to: a.landedIn ?? c.destCountry, madeOutOn: a.flights[0]?.date, pieces: a.pieces, weightKg: a.weightKg }, {}, new Date(now).toISOString().slice(0, 10));
    const arrival = this.arrivalOf(c);
    const warnings = [
      ...(arrival ? [arrival.text] : []),
      ...(a.animals?.hatchedAt ? [`The chicks hatched ${a.animals.hatchedAt.slice(0, 16).replace('T', ' ')} UTC: their ${CHICK_WINDOW_H} hours — the breeder’s figure, not a law — run out at ${new Date(Date.parse(a.animals.hatchedAt) + CHICK_WINDOW_H * 3_600_000).toISOString().slice(0, 16).replace('T', ' ')} UTC. The truck must have them at ${a.animals.destination?.label ?? 'their place'} before then.`] : []),
    ];
    return {
      ...a,
      ...(arrival ? { arrival } : {}),
      warnings,
      gaps: airReleaseGaps(a),
      clock: airStorageClock({ ...(a.notified ? { notifiedAt: a.notified.at } : {}), ...(a.freeHours != null ? { freeHours: a.freeHours } : {}), ...(leg?.pickedUpAt && leg.status !== 'cancelled' ? { leftAt: leg.pickedUpAt } : {}) }, now),
      ...(roadWaits ? { roadWaits } : {}),
      check: { number: check.number, ...(check.problem ? { problem: check.problem } : {}), ...(check.airline ? { airline: check.airline.name } : {}), regime: check.regime, ...(check.rules ? { rules: check.rules } : {}), limits: check.limits, claims: check.claims, caveats: check.caveats, mismatches: check.mismatches },
    };
  }

  /** The road leg by air: from the handler's shed, the cargo as on the waybill, chilled in its own range; gated until released. */
  private mintAirRoadLeg(c: ImportConsignment, actorEntityId: string, input: { pickupLocation: GeoPoint; pickupLabel?: string; destLabel: string; destLocation?: GeoPoint; weightKg: number }, by: string, now: number): ImportDetail {
    const a = c.air!;
    if (c.roadFreightId) throw refused('CONFLICT', said('refuse.import.alreadyHasItsRoadLeg', { code: c.code, roadFreightCode: c.roadFreightCode }));
    if (c.natureCode === 'HUM' || c.natureCode === 'HAZ-BIO') throw refused('FORBIDDEN', said('refuse.import.medicinesVaccinesAndBiologicalGoods'));
    const vetPlace = a.animals?.destination;
    if (a.animals && !vetPlace) throw refused('FIELD_REQUIRED', said('refuse.import.nameThePlaceTheVeterinary'));
    if (vetPlace && input.destLabel?.trim() && input.destLabel.trim() !== vetPlace.label) throw refused('FORBIDDEN', said('refuse.import.liveAnimalsGoOnlyTo', { label: vetPlace.label }), { field: 'destSiteId' });
    if (!vetPlace && !input.destLabel?.trim()) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhereItIsGoing'));
    const destLabel = vetPlace ? vetPlace.label : input.destLabel.trim();
    const destLocation = vetPlace ? vetPlace.location : input.destLocation;
    const importer = this.entities.get(c.importerEntityId);
    const weightKg = input.weightKg > 0 ? input.weightKg : a.weightKg;
    const freight = this.dispatch.registerFreight(
      {
        description: `${c.code} — ${c.goodsDescription} (${a.pieces} pieces, by air)`.slice(0, 200),
        pickupLocation: input.pickupLocation,
        pickupLabel: input.pickupLabel?.trim() || a.handler,
        destLabel,
        destLocation,
        weightKg,
        packages: a.pieces,
        packaging: 'piece',
        ...(a.temp ? { natureCode: 'FOP' as CargoNature, tempRange: { minC: a.temp.minC, maxC: a.temp.maxC } } : c.natureCode ? { natureCode: c.natureCode as CargoNature } : {}),
        ...(c.dangerous?.properShippingName?.trim() ? { dangerousGoods: { unNumber: c.dangerous.unNumber, properShippingName: c.dangerous.properShippingName.trim(), hazardClass: c.dangerous.imdgClass } } : {}),
        ...(a.animals ? { liveAnimals: { kind: a.animals.kind, species: a.animals.species, count: a.animals.count } } : {}),
        // Landed in another country: across the border under bond, in transit through the country it landed in.
        pickupCountry: a.landedIn ?? c.destCountry,
        destCountry: c.destCountry,
        ...(a.landedIn ? { bonded: true, bondCountry: a.landedIn } : {}),
        ...(a.builtUp ? { airPallets: a.builtUp } : {}),
        instructions: this.airRoadWords(c),
        // Collected from the airline's shed under this waybill: the pieces are counted there before the goods leave it.
        airTerminal: { side: 'collection', awb: a.awb, airline: a.airline, handler: a.handler, pieces: a.pieces, ...(damageNoticeDays(airRegimeOf(c.originCountry, a.landedIn ?? c.destCountry, a.flights[0]?.date ?? new Date(now).toISOString().slice(0, 10))) ? { complainDays: damageNoticeDays(airRegimeOf(c.originCountry, a.landedIn ?? c.destCountry, a.flights[0]?.date ?? new Date(now).toISOString().slice(0, 10))) } : {}) },
        postedByDid: importer.did,
        externalOrderId: c.code,
      },
      now,
    );
    Object.assign(c, { roadFreightId: freight.freightId, roadFreightCode: freight.code, roadMintedAt: new Date(now).toISOString(), roadMintedBy: by });
    this.imports.set(c.importId, c);
    this.gateAirLeg(c);
    return this.detail(c.importId, actorEntityId);
  }

  /**
   * THE LANDING DAY, read against the offices its release waits on (2026-10-30): the last flight's day, its local time, and
   * the country's own calendar of closed days — the company that answers for the country keeps it.
   */
  private arrivalOf(c: ImportConsignment): ReturnType<typeof airArrivalWarning>;
  private arrivalOf(c: ImportConsignment, asSaid: true): ReturnType<typeof airArrivalSaid>;
  private arrivalOf(c: ImportConsignment, asSaid?: true): ReturnType<typeof airArrivalWarning> | ReturnType<typeof airArrivalSaid> {
    const a = c.air;
    if (!a) return undefined;
    const last = a.flights[a.flights.length - 1];
    // Read against the offices of the country it LANDED in — in transit, only its customs are at the airport.
    const country = a.landedIn ?? c.destCountry;
    const sister = this.entities.forJurisdiction(country);
    const closed = sister ? this.contacts?.of(sister.entityId)?.closedDates?.find((d) => d.date === last?.date) : undefined;
    const input = { country, ...(last ? { landsOn: last.date } : {}), ...(last?.arrivesLocal ? { landsAt: last.arrivesLocal } : {}), agencies: a.landedIn ? [] : a.agencies, ...(closed && sister ? { closed: { company: sister.name, ...(closed.note ? { note: closed.note } : {}) } } : {}) };
    // 2026-11-26 — as phrases for the bell; as English words for the screens that show it beside the import.
    return asSaid ? airArrivalSaid(input) : airArrivalWarning(input);
  }

  /** Where live animals on an import must go: the place the veterinary officer named. */
  animalsDestinationOf(importId: string): { label: string; location: GeoPoint } | undefined {
    const d = this.imports.get(importId)?.air?.animals?.destination;
    return d ? { label: d.label, location: d.location } : undefined;
  }

  /** A bell to the importer and its agent, once per key. */
  private tellImport(c: ImportConsignment, words: { title: string; body: string; say: SaidNotice }, key: string): void {
    for (const entityId of [c.importerEntityId, c.agentEntityId].filter((x): x is string => Boolean(x))) {
      let did: string | undefined;
      try {
        did = this.entities.get(entityId).did;
      } catch {
        did = undefined;
      }
      if (did) void this.notifications?.notify(did, { kind: 'freight_problem', ...words, link: importLink(c.importId), tag: `import:${c.importId}:air:${key}`, data: { importId: c.importId } }).catch(() => undefined);
    }
  }

  /**
   * THE HANDLER'S FREE STORAGE, warned in the bell — once in its last six hours, once when it ended with the cargo still in
   * the shed. Keyed by the end, so a corrected figure is warned afresh. Its importer and its agent are told. Hours, never money.
   */
  sweepAir(now = Date.now()): string[] {
    const told: string[] = [];
    for (const c of [...this.imports.values()]) {
      // A landing that may wait for Monday (2026-10-30): told once, in the three days before, while the agent can still ask
      // for officers out of hours — never once it has landed.
      const arrival = c.air && !c.air.notified ? this.arrivalOf(c) : undefined;
      if (arrival) {
        const lands = Date.parse(`${arrival.landsOn}T23:59:59.000Z`);
        const key = `arrival@${arrival.landsOn}`;
        if (lands >= now && lands - now <= 72 * 3_600_000 && !(c.air!.warned ?? []).includes(key)) {
          c.air = { ...c.air!, warned: [...(c.air!.warned ?? []), key] };
          this.imports.set(c.importId, c);
          // 2026-11-26 — in phrases, so the importer and its agent each read it in their own language.
          this.tellImport(c, noticeOf(said('importer.airArrival.title', { code: c.code }), this.arrivalOf(c, true)!), key);
          told.push(`${c.code}:air:arrival`);
        }
      }
      if (!c.air?.notified || c.air.freeHours == null) continue;
      const clock = this.airViewOf(c, now).clock;
      if (clock.state !== 'due_soon' && clock.state !== 'over') continue;
      const key = `${clock.state}@${clock.freeUntil}`;
      if ((c.air.warned ?? []).includes(key)) continue;
      c.air = { ...c.air, warned: [...(c.air.warned ?? []), key] };
      this.imports.set(c.importId, c);
      const end = momentAt(clock.freeUntil!.slice(0, 16).replace('T', ' ') + ' UTC', clock.freeUntil!);
      const words =
        clock.state === 'over'
          ? noticeOf(said('importer.airOver.title', { code: c.code, handler: c.air.handler }), said('importer.airOver.body', { hours: c.air.freeHours!, handler: c.air.handler, end }))
          : noticeOf(
              said('importer.airSoon.title', { code: c.code, handler: c.air.handler }),
              said('importer.airSoon.body', { hours: c.air.freeHours!, handler: c.air.handler, end, missing: airReleaseGaps(c.air).length ? said('importer.airSoon.missing', { gaps: airReleaseGapsSaid(c.air) }) : '' }),
            );
      for (const entityId of [c.importerEntityId, c.agentEntityId].filter((x): x is string => Boolean(x))) {
        let did: string | undefined;
        try {
          did = this.entities.get(entityId).did;
        } catch {
          did = undefined;
        }
        if (did) void this.notifications?.notify(did, { kind: 'freight_problem', ...words, link: importLink(c.importId), tag: `import:${c.importId}:air:${key}`, data: { importId: c.importId } }).catch(() => undefined);
      }
      told.push(`${c.code}:air:${clock.state}`);
    }
    return told;
  }

  /**
   * THE RAILWAY'S NOTE, HELD (the user, 2026-10-28: "for now we hold the note but we should be able to see whether it is
   * valid"). Where the box came inland by rail — Mombasa to Nairobi, Djibouti to Modjo — the importer or its appointed
   * agent keeps the railway's note: a copy from its own papers, or its number, and what is printed on it. A new one
   * replaces it; the one replaced is kept as it was.
   */
  holdRail(importId: string, actorEntityId: string, dto: RailNoteDto, by: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    let document: { documentId: string; title: string } | undefined;
    if (dto.documentId) {
      const d = this.documents.list(actorEntityId).find((x) => x.documentId === dto.documentId);
      if (!d) throw refused('NOT_FOUND', said('refuse.import.noSuchPaperAmongYour'));
      if (d.supersededBy) throw refused('INVALID_STATE', said('refuse.import.thatVersionOfHasBeen', { title: d.title }));
      document = { documentId: d.documentId, title: d.title };
    }
    const held = holdRailNote(dto, { ...(document ? { document } : {}), by, byEntityId: actorEntityId, now });
    if (consignment.rail) consignment.formerRail = [...(consignment.formerRail ?? []), consignment.rail];
    consignment.rail = held;
    this.imports.set(consignment.importId, consignment);
    return this.detail(consignment.importId, actorEntityId);
  }

  /* ------------------------------------------- Y0 + Y1: the box, and its clock -- */

  /**
   * WHEN IT LANDED — recorded by a person, because nothing here watches a vessel berth.
   *
   * Demurrage cannot be derived the way detention can: the out-gate is our own road leg's pickup, but an
   * arrival is somebody else's event. Approximating it from the ETA was the tempting shortcut and it
   * would have been an invented number with a real consequence — so the arrival is stated, with a name
   * against it, and until somebody states one the demurrage clock says in words that it is not running.
   */
  recordBoxArrival(importId: string, actorEntityId: string, at: string, by: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireBoxParty(consignment, actorEntityId);
    const containerNo = this.requireBox(consignment);
    this.boxes.recordArrival(containerNo, at, by, { importId }, now);
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * THE FREE DAYS — the importer's own claim, from a contract we have never seen.
   *
   * The importer's alone, and that is not an access decision but a truth one: the agreement is between
   * them and the line, so nobody else is in a position to state it. Carried and attributed the way an
   * agent's advertisement is, kept rather than overwritten, and the countdown that uses it says whose
   * number it is on every screen that shows it.
   */
  claimBoxFreeDays(importId: string, actorEntityId: string, kind: FreeDayKind, days: number, by: ImportHand, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireImporter(consignment, actorEntityId);
    const containerNo = this.requireBox(consignment);
    const hand = handOf(by);
    this.boxes.claimFreeDays(containerNo, kind, days, { entityId: consignment.importerEntityId, by: hand.name, ...(hand.byStaff ? { byStaff: true } : {}) }, { importId }, now);
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * HOW THE SPELL ENDED, and the user's correction is the whole reason this takes a kind.
   *
   *   > "In the real world containers are demanded objects and are very often sold in the market and are
   *   > never returned."
   *
   * So `bought` is not an exotic case to be handled later; it is the ordinary market and it must stop the
   * clock cleanly, because a box that was sold on is not late and telling somebody it is would be the
   * false alarm that teaches them to ignore the true one.
   *
   * EITHER PARTY MAY RECORD IT, and usually the agent will: they booked the box, they owe the return, and
   * they are the one standing at the depot gate. The importer can too, because the charge lands on them.
   */
  endBox(
    importId: string,
    actorEntityId: string,
    kind: BoxEnding,
    input: { at?: string; where?: string; note?: string },
    by: ImportHand,
    now = Date.now(),
  ): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireBoxParty(consignment, actorEntityId);
    const containerNo = this.requireBox(consignment);
    this.boxes.end(containerNo, kind, input, handOf(by), { importId }, now);
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * Y2 — THE LEG HOME, POSTED TO THE SAME BOARD AS ANY OTHER LOAD.
   *
   * The piece with the most value and the least new machinery. A laden leg inland implies a leg back to a
   * depot, we modelled the first and not the second, and so no driver was ever offered it: the agent
   * arranged it out of band, and the freight board — whose whole subject is repositioning — was blind to
   * what is a large share of real container haulage.
   *
   * AND IT IS VERY OFTEN NOT EMPTY, which is the user's correction and the thing that makes this a freight
   * slice rather than an admin one:
   *
   *   > "They are also used to carry freight to the direction of the port to keep cargo secured — theft,
   *   > rain or whatever."
   *
   * A box is a dry, lockable, weatherproof body, so cargo goes portward inside it whenever there is cargo
   * going that way. That answers the no-revenue trap with a MARKET instead of a subsidy — and the empty
   * case is published AS empty rather than dressed up, because a driver who finds out at the quay that
   * there was nothing to carry is a driver who stops taking container work.
   *
   * THE WEIGHT IS THE BOX'S OWN TARE on an empty run, and it is refused if nobody states it: a 20ft box is
   * two and a half tonnes of steel, so "empty" is not "light", and the figure is painted on the door of
   * the thing the person is standing next to.
   *
   * Priced exactly like any other leg, by distance against the claiming vehicle's own profile. That is the
   * whole answer to "a return leg with no revenue must still pay the driver": it has revenue, from whoever
   * owes the return, and the driver is paid what the board says.
   */
  mintReturnLeg(
    importId: string,
    actorEntityId: string,
    input: { depotLabel: string; depotLocation?: GeoPoint; fromLabel?: string; fromLocation?: GeoPoint; weightKg: number; cargo?: string; depotEntityId?: string },
    by: string,
    now = Date.now(),
  ): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireBoxParty(consignment, actorEntityId);
    const containerNo = this.requireBox(consignment);

    const depotLabel = input.depotLabel?.trim();
    if (!depotLabel) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhichDepotItGoes'));
    if (!(input.weightKg > 0)) {
      throw refused(
        'FIELD_REQUIRED',
        said('refuse.import.sayWhatTheTruckWill'),
      );
    }

    const box = this.boxes.viewOf(containerNo, now, { importId });
    if (box?.ending) {
      throw refused('INVALID_STATE', said('refuse.import.isAlreadyRecordedAsA', { containerNo, ending: said(box.ending === 'returned' ? 'refuse.containerBox.ending.returned' : 'refuse.containerBox.ending.bought') }));
    }
    if (box?.returnLegCode) {
      throw refused('CONFLICT', said('refuse.import.alreadyHasALegHome', { containerNo, returnLegCode: box.returnLegCode }));
    }

    /*
     * WHERE IT STARTS FROM is derived from the laden leg wherever we have one: the box goes home from
     * wherever it was stripped, which is where that leg ended. Typed only when we do not know — a person
     * re-typing a place the system already holds is a place the two can disagree about.
     */
    let fromLabel = input.fromLabel?.trim();
    let fromLocation = input.fromLocation;
    if (!fromLocation && consignment.roadFreightId) {
      try {
        const laden = this.dispatch.requireFreightPublic(consignment.roadFreightId);
        fromLocation = laden.destLocation ?? fromLocation;
        fromLabel = fromLabel || laden.destLabel;
      } catch {
        /* the leg is gone; fall through to asking */
      }
    }
    if (!fromLocation) {
      throw refused('FIELD_REQUIRED', said('refuse.import.sayWhereTheBoxIs'));
    }

    const empty = !input.cargo?.trim();
    const spec = containerType(consignment.containerType);
    const importer = this.entities.get(actorEntityId);

    const freight = this.dispatch.registerFreight(
      {
        description: empty
          ? `${containerNo} — empty box back to ${depotLabel}`
          : `${containerNo} — ${input.cargo!.trim()}, portward to ${depotLabel}`,
        pickupLocation: fromLocation,
        pickupLabel: fromLabel || consignment.destPort,
        destLabel: depotLabel,
        ...(input.depotLocation ? { destLocation: input.depotLocation } : {}),
        weightKg: input.weightKg,
        // The two facts that make this leg what it is, on the leg itself, so the BOARD can say so.
        containerNo,
        ...(empty ? { emptyRun: true } : {}),
        // Everything the box implies for the road is unchanged by whether there is anything in it: the
        // same gear lifts it, the same bodies carry it, and it is the same height under the same bridge.
        ...(spec ? { bodyHint: spec.bodies[0], packaging: 'piece' as const } : {}),
        ...(spec ? { originEquipment: spec.equipment, destEquipment: spec.equipment } : {}),
        ...(spec ? { heightM: spec.openTop ? consignment.cargoHeightM : (spec.heightM ?? consignment.cargoHeightM) } : {}),
        ...(spec ? { indivisible: true } : {}),
        pickupCountry: consignment.destCountry,
        destCountry: consignment.destCountry,
        postedByDid: importer.did,
        externalOrderId: `${consignment.code}-RET`,
      },
      now,
    );

    /*
     * Y4 — and the depot is NAMED rather than matched. Where the person posting the leg picked a yard
     * from the register, the box lands on that yard's own list; where they typed a label, it does not.
     * Matching two yards that call themselves the same thing would put somebody else's box on somebody
     * else's register, which is worse than a shorter list.
     */
    const depotEntityId = input.depotEntityId ? this.entities.get(input.depotEntityId).entityId : undefined;
    this.boxes.see(containerNo, { importId, returnFreightId: freight.freightId, returnDepot: depotLabel, ...(depotEntityId ? { returnDepotEntityId: depotEntityId } : {}) }, now);
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * Y3 — RECORD WHAT THE BOX LOOKED LIKE AT A GATE, beside whatever is already recorded there.
   *
   * The driver's half is derived from the leg and needs nobody: a securement photograph at pickup, a
   * delivery photograph at the depot, and their own reservations and remarks. This is the other half —
   * the importer who says the hole was there before it was loaded, the agent who says it was not — and it
   * is added BESIDE, never over. Nothing adjudicates them, exactly as nothing adjudicates a disputed road
   * hazard: both accounts stand and a reader weighs them.
   *
   * PHOTOGRAPHS ARE ADOPTED, NOT LINKED. `adopt` refuses a media the caller does not own or that is
   * already attached elsewhere, and returns false — so a ref that cannot be adopted is DROPPED rather
   * than cited. The alternative is a record that names evidence nobody can produce, which is the same
   * defect as a screen that says "2 photos" and shows none.
   */
  recordInterchange(
    importId: string,
    actorEntityId: string,
    byDid: string,
    input: { side: InterchangeSide; stance: ConditionStance; note?: string; photoIds?: string[] },
    hand: ImportHand,
    now = Date.now(),
  ): ImportDetail {
    const { name: by, byStaff } = handOf(hand);
    const consignment = this.requireImport(importId);
    this.requireBoxParty(consignment, actorEntityId);
    const containerNo = this.requireBox(consignment);
    // Round 31 — every photo the party sends is one we hold, its own: refused by name, never quietly left out of the record.
    const photoRefs = (input.photoIds ?? []).slice(0, 6);
    for (const id of photoRefs) this.media.requireHeld(id, byDid, { type: 'box', id: containerNo }, 'photoIds');
    for (const id of photoRefs) this.media.adopt(id, byDid, { type: 'box', id: containerNo }, 'interchange');
    this.boxes.recordInterchange(containerNo, input.side, { by, ...(byStaff ? { byStaff } : {}), byEntityId: actorEntityId, stance: input.stance, note: input.note, photoRefs }, { importId }, now);
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * MAY THIS CALLER SEE THIS PHOTOGRAPH OF THIS BOX? — the read gate, and it is membership rather than a list.
   *
   * A photograph is readable because an interchange record on a box they are a party to CITES it. There is
   * no second list of permissions to drift out of step with what is on the screen, which is the same
   * reasoning as a document grant: the record is the permission.
   *
   * THIS IS A REAL WIDENING AND IT IS PAID FOR HERE. The driver owns those bytes and the media module
   * would serve them to nobody but them and an operator — which is useless, because the whole point of
   * photographing a box at a gate is that the OTHER party can see it. So the widening is exactly as wide
   * as the record: this box, this spell, these two parties. Anything else answers NOT FOUND rather than
   * FORBIDDEN, which would confirm the media exists to somebody who should not know.
   */
  readableBoxPhoto(importId: string, readerEntityId: string, mediaId: string, opts: { all?: boolean } = {}): string {
    const consignment = this.requireImport(importId);
    const side = this.sideOf(consignment, readerEntityId);
    if (side === 'onlooker' && !opts.all) throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (!consignment.containerNo) throw refused('NOT_FOUND', said('refuse.import.noSuchPhotograph'));
    const cited = this.boxes.photosOn(consignment.containerNo, { importId });
    if (!cited.includes(mediaId)) throw refused('NOT_FOUND', said('refuse.import.noSuchPhotograph'));
    return mediaId;
  }

  /** Every box, with its clock. Operator-only at the route: it spans companies by construction. */
  boxesOut(now = Date.now()): BoxView[] {
    return this.boxes.list(now);
  }

  private requireBox(consignment: ImportConsignment): string {
    if (!consignment.containerNo) {
      throw refused('INVALID_STATE', said('refuse.import.hasNoContainerNumberYet', { code: consignment.code }));
    }
    return consignment.containerNo;
  }

  /**
   * Who may touch the box's record: the importer, the appointed agent, or network staff.
   *
   * Wider than the papers, deliberately. The agent owes the return and the importer pays for it being
   * late, so a rule that let only one of them record a gate or an ending would leave the other watching a
   * clock they cannot correct. Network staff act BY NAMING a party, exactly as they do on a customs hold,
   * so the record says which company the act was for and whose hand it was.
   */
  private requireBoxParty(consignment: ImportConsignment, actorEntityId: string): void {
    if (actorEntityId === consignment.importerEntityId) return;
    if (consignment.agentEntityId && actorEntityId === consignment.agentEntityId) return;
    throw refused('FORBIDDEN', said('refuse.import.onlyTheImporterOrThe'));
  }

  /* ------------------------------------------------------- what the state did -- */

  /**
   * CL4 — record that the state did something to this container.
   *
   * EITHER PARTY MAY RECORD ONE, and it will usually be the agent, who is the one standing at the counter.
   * That makes it a self-serving field by construction — "it was not my fault" with nothing behind it —
   * which is exactly why it is built like the road map's disputes: attributed, visible to the other party
   * the moment it is written, answerable beside rather than instead, and never erased.
   *
   * It changes NO figure on the agent's record. §6 is explicit that what the state controls is recorded,
   * shown and labelled as not the agent's doing, and never blended — a system that discounted an agent's
   * own response times by the holds they reported would have built the excuse field this design refuses.
   */
  recordCustomsHold(
    importId: string,
    actorEntityId: string,
    input: { kind: CustomsHoldKind; at?: string; note?: string },
    by: ImportHand,
    now = Date.now(),
  ): ImportDetail {
    const consignment = this.requireImport(importId);
    const side = this.sideOf(consignment, actorEntityId);
    if (side === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    if (!CUSTOMS_HOLD_KINDS.includes(input.kind)) throw refused('INVALID_INPUT', said('refuse.import.thatIsNotOneOf'));
    const at = input.at?.trim() || new Date(now).toISOString();
    if (!Number.isFinite(Date.parse(at))) throw refused('INVALID_INPUT', said('refuse.import.giveTheDateItHappened'));
    const hold: CustomsHold = {
      holdId: `hld_${randomBytes(6).toString('hex')}`,
      kind: input.kind,
      at,
      recordedBy: actorEntityId,
      recordedAt: new Date(now).toISOString(),
      accounts: [{ ...signed('by', by), at: new Date(now).toISOString(), stance: 'happened', ...(input.note?.trim() ? { note: input.note.trim() } : {}) }],
    };
    consignment.customsHolds = [...(consignment.customsHolds ?? []), hold];
    this.imports.set(consignment.importId, consignment);
    // The other party hears it, and is asked for its own account beside it.
    this.ring(
      consignment,
      this.otherSide(consignment, actorEntityId),
      noticeOf(said('importDesk.hold.title', { code: consignment.code }), said('importDesk.hold.body', { name: this.partyName(actorEntityId), code: consignment.code })),
      `hold:${hold.holdId}`,
    );
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * The other party's account of the same hold.
   *
   * NOT A DELETION, and that is the whole shape: the original account stays, this one is added, and the
   * record carries a disagreement that a reader resolves rather than one the system resolved for them.
   * One account per party per hold — somebody who says the same thing twice has not become two witnesses,
   * and changing their mind replaces what they said rather than adding to it.
   */
  answerCustomsHold(importId: string, actorEntityId: string, holdId: string, stance: HoldStance, note: string | undefined, hand: ImportHand, now = Date.now()): ImportDetail {
    const by = handOf(hand).name;
    const consignment = this.requireImport(importId);
    const side = this.sideOf(consignment, actorEntityId);
    if (side === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    const hold = (consignment.customsHolds ?? []).find((h) => h.holdId === holdId);
    if (!hold) throw refused('NOT_FOUND', said('refuse.import.noSuchHoldOnThis'));
    if (!HOLD_STANCES.includes(stance)) throw refused('INVALID_INPUT', said('refuse.import.eitherItHappenedAsDescribed'));
    if (stance === 'disputed' && !note?.trim()) {
      throw refused('FIELD_REQUIRED', said('refuse.import.sayWhatYouSayHappened'));
    }
    const entry = { ...signed('by', hand), at: new Date(now).toISOString(), stance, ...(note?.trim() ? { note: note.trim() } : {}) };
    const existing = hold.accounts.findIndex((a) => a.by === by);
    if (existing >= 0) hold.accounts[existing] = entry;
    else hold.accounts.push(entry);
    this.imports.set(consignment.importId, consignment);
    return this.detail(consignment.importId, actorEntityId);
  }

  /** It ended. Recorded by either party, and only once: a release date that moves is not a record. */
  releaseCustomsHold(importId: string, actorEntityId: string, holdId: string, at: string | undefined, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    const hold = (consignment.customsHolds ?? []).find((h) => h.holdId === holdId);
    if (!hold) throw refused('NOT_FOUND', said('refuse.import.noSuchHoldOnThis'));
    if (hold.releasedAt) throw refused('INVALID_STATE', said('refuse.import.thatHoldIsAlreadyRecorded'));
    const when = at?.trim() || new Date(now).toISOString();
    if (!Number.isFinite(Date.parse(when))) throw refused('INVALID_INPUT', said('refuse.import.giveTheDateItWas'));
    if (Date.parse(when) < Date.parse(hold.at)) throw refused('INVALID_INPUT', said('refuse.import.aHoldCannotBeReleased'));
    hold.releasedAt = when;
    this.imports.set(consignment.importId, consignment);
    this.ring(
      consignment,
      this.otherSide(consignment, actorEntityId),
      noticeOf(said('importDesk.holdEnded.title', { code: consignment.code }), said('importDesk.holdEnded.body', { name: this.partyName(actorEntityId), code: consignment.code })),
      `holdEnded:${hold.holdId}`,
    );
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * ONE AGENT'S RECORD, over every container they were appointed on.
   *
   * Read straight off the consignments, so the figures can be reproduced from the containers in front of
   * you. No store of its own, nothing cached: a record kept beside the facts is a record that can
   * disagree with them.
   */
  agentRecord(entityId: string, now = Date.now()): AgentRecord {
    return agentRecordOf([...this.imports.values()], entityId, now, this.agentFiles?.filesOf(entityId) ?? []);
  }

  /** Has this company ever been appointed to clear a container? What opens its Import & export section. */
  isAgent(entityId: string): boolean {
    return isClearingAgent([...this.imports.values()], entityId);
  }

  /**
   * 2026-12-12 (part 8) — has it cleared anything through us: a container, an export, a road load at a border, a parcel? What
   * gives it a record at all. Kept apart from `isAgent`, which opens the Imports section only for a company with an import.
   */
  hasRecord(entityId: string): boolean {
    return wasClearingAgent([...this.imports.values()], entityId) || Boolean(this.agentFiles?.agentIds().includes(entityId));
  }

  /** 2026-12-12 (part 8) — where an agent's other files are read from: AgentFilesService hands itself in once. */
  useAgentFiles(source: { filesOf(entityId: string): AgentFile[]; agentIds(): string[] }): void {
    this.agentFiles = source;
  }

  /* ------------------------------------- what kind of box, and what is in it -- */

  /**
   * SAY WHAT THE BOX IS AND WHAT IS IN IT. The importer's, because the goods are theirs.
   *
   * Everything about the BOX is derived from the code (height, roof, bodies, lifting gear), and everything
   * about the GOODS is declared, because no code distinguishes a tank of edible oil from a tank of gas
   * oil and reading it out of a description would be us classifying goods — the regulated advice this
   * epic refuses to give about duty, wearing a different hat.
   *
   * A tank declaration and a dangerous-goods declaration are separate acts on purpose. One says what the
   * box last held and that it was cleaned; the other says what it is about to hold and how it is
   * regulated. A food movement needs the first and a fuel movement the second, and a system that folded
   * them into one field would ask everybody for both.
   */
  declareCargo(
    importId: string,
    actorEntityId: string,
    input: {
      /** Usually typed later than the booking: the number arrives with the bill of lading. */
      containerNo?: string;
      /** The date on the CSC safety-approval plate. Carried, and nothing stated about it. */
      cscPlateDate?: string;
      containerType?: string;
      natureCode?: string;
      cargoHeightM?: number;
      tank?: { lastCargoes: string[]; cleanedAt?: string; certificateDocumentId?: string };
      dangerous?: { unNumber: string; imdgClass: string; properShippingName?: string };
    },
    by: string,
    now = Date.now(),
  ): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireImporter(consignment, actorEntityId);

    const cscPlateDate = date(input.cscPlateDate, said('refuse.import.what.cscPlateDate'));
    if (input.containerNo !== undefined) {
      // The number usually arrives with the bill of lading, days after the container was booked, so it is
      // settable here — and checked by the same arithmetic as at registration rather than a softer copy.
      consignment.containerNo = ContainerBoxService.validate(input.containerNo);
    }
    if (input.containerType !== undefined) {
      const spec = containerType(input.containerType);
      if (!spec) {
        // NOT "unlisted" — invalid. Every ISO 6346 code resolves from the three tables, so a code that
        // does not is a typo (45GI for 45G1) or not a container code at all, and carrying it as a label
        // would lose the height, the body and the bridge check in silence.
        throw refused('INVALID_INPUT', said('refuse.import.isNotAnIso6346', { containerType: input.containerType }));
      }
      consignment.containerType = spec.code;
    }
    if (input.natureCode !== undefined) {
      if (!(CARGO_NATURES as readonly string[]).includes(input.natureCode)) throw refused('INVALID_INPUT', said('refuse.import.pickWhatTheGoodsAre'));
      consignment.natureCode = input.natureCode;
    }
    if (input.cargoHeightM !== undefined) {
      if (!(input.cargoHeightM > 0) || input.cargoHeightM > 10) throw refused('INVALID_INPUT', said('refuse.import.giveHowTallTheCargo'));
      consignment.cargoHeightM = Math.round(input.cargoHeightM * 100) / 100;
    }
    if (input.tank) {
      const lastCargoes = input.tank.lastCargoes.map((c) => c.trim()).filter(Boolean);
      if (!lastCargoes.length) {
        throw refused('FIELD_REQUIRED', said('refuse.import.sayWhatTheTankLast'));
      }
      // The certificate is one of the importer's OWN documents, exactly as a required paper is. A file
      // uploaded into this declaration would be a second document register nobody verifies.
      if (input.tank.certificateDocumentId && !this.documents.list(consignment.importerEntityId).some((d) => d.documentId === input.tank!.certificateDocumentId)) {
        throw refused('NOT_FOUND', said('refuse.import.thatCertificateIsNotOne'));
      }
      consignment.tank = {
        lastCargoes,
        ...(input.tank.cleanedAt?.trim() ? { cleanedAt: input.tank.cleanedAt.trim() } : {}),
        ...(input.tank.certificateDocumentId ? { certificateDocumentId: input.tank.certificateDocumentId } : {}),
        declaredBy: by,
        declaredAt: new Date(now).toISOString(),
      };
    }
    if (input.dangerous) {
      const unNumber = input.dangerous.unNumber?.trim().toUpperCase().replace(/^UN\s*/, 'UN');
      if (!/^UN\d{4}$/.test(unNumber ?? '')) throw refused('INVALID_INPUT', said('refuse.import.aUnNumberLooksLike'));
      const imdgClass = input.dangerous.imdgClass?.trim();
      if (!imdgClass) throw refused('FIELD_REQUIRED', said('refuse.import.sayTheClassItDecides'));
      consignment.dangerous = {
        unNumber,
        imdgClass,
        ...(input.dangerous.properShippingName?.trim() ? { properShippingName: input.dangerous.properShippingName.trim() } : {}),
        declaredBy: by,
        declaredAt: new Date(now).toISOString(),
      };
    }
    this.imports.set(consignment.importId, consignment);
    /*
     * Everything the declaration just taught us about the BOX, handed to the box.
     *
     * The type code and the CSC plate date belong to the container and not to this consignment — the same
     * box comes back next month under a different one, and a record owned by one of them loses what we
     * knew. So the consignment keeps what was declared about the CARGO, and the box keeps what is true of
     * the box.
     */
    if (consignment.containerNo) {
      const agent = consignment.agentEntityId ? this.entities.find(consignment.agentEntityId) : undefined;
      this.boxes.see(
        consignment.containerNo,
        {
          importId: consignment.importId,
          importCode: consignment.code,
          importerEntityId: consignment.importerEntityId,
          ...(consignment.containerType ? { typeCode: consignment.containerType } : {}),
          ...(cscPlateDate ? { cscPlateDate } : {}),
          ...(agent ? { owedByEntityId: agent.entityId, owedByName: agent.name } : {}),
        },
        now,
      );
    }
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * THE BOX, whichever way we know it — the catalogue, or its owner's own measurements.
   *
   * One resolver, so nothing downstream has to know which path a box came in by. What every reader IS
   * told is the `basis`, because a catalogued height and a declared one are not equally checkable and
   * pretending otherwise is the sort of quiet equivalence this codebase keeps refusing.
   */
  /**
   * WHAT IS STILL MISSING BEFORE THIS CAN GO ON A TRUCK — derived, every read, never stored.
   *
   * Two combinations must not be minted blind, and both are the question that produced this slice:
   *
   *  - A TANK carrying FOOD with no tank declaration. A tank that last held crude can never carry food,
   *    and the difference is not visible in the code, the description or the weight. Minting it anyway
   *    puts a food load on a box nobody has said anything about.
   *  - HAZARDOUS goods with no UN number. The number decides the placards on the truck, the certificate
   *    the driver must hold and which roads are closed — so a load offered without one would be offered
   *    to vehicles that cannot lawfully take it, and the driver would find out at a checkpoint.
   *
   * Returned as a LIST OF SENTENCES rather than a boolean, because a refusal that cannot say what is
   * missing is a refusal somebody has to guess their way out of.
   */
  cargoGaps(consignment: ImportConsignment): string[] {
    return this.cargoGapsSaid(consignment).map((g) => sayEnglish(g));
  }

  /** The same sentences as phrases, so a refusal says them in the app's language. */
  private cargoGapsSaid(consignment: ImportConsignment): Said[] {
    const spec = containerType(consignment.containerType);
    const nature = consignment.natureCode;
    const gaps: Said[] = [];

    if (spec?.kind === 'tank' && (nature === 'FOD' || nature === 'FOP') && !consignment.tank) {
      gaps.push(said('refuse.import.gapTankFood'));
    }
    // The road note's box 9 prints the proper shipping name beside the UN number (the gaps check, 2026-10-29).
    if (nature && (DANGEROUS_GOODS_NATURES as readonly string[]).includes(nature) && consignment.dangerous && !consignment.dangerous.properShippingName?.trim()) {
      gaps.push(said('refuse.import.gapDangerousName'));
    }
    if (nature?.startsWith('HAZ') && !consignment.dangerous) {
      gaps.push(said('refuse.import.gapHazardousNoUn'));
    }
    /*
     * A CODE THAT DOES NOT STATE ITS OWN HEIGHT. Four size codes are open ranges — 'taller than 2896 mm'
     * — and the standard declines to be more specific. So we ask for a measurement rather than inventing
     * one, because a box that is "more than 2.9 m" tall is exactly the box a 4.2 m bridge is about.
     */
    if (spec && heightUnstated(spec) && !spec.openTop && consignment.cargoHeightM == null) {
      gaps.push(said('refuse.import.gapHeightUnstated'));
    }
    // An open box tells you the height of the floor the cargo sits on, not the height of the movement.
    if (spec?.openTop && consignment.cargoHeightM == null) {
      gaps.push(said('refuse.import.gapOpenTop'));
    }
    return gaps;
  }

  /* --------------------------------------- what an agent says they clear -- */

  /**
   * CL6 — AN AGENT'S OWN ADVERTISEMENT. The one asserted thing in this design, and deliberately so.
   *
   * Identity and record stay derived, because that is what stops squatting and stops a record that can
   * only flatter. What somebody OFFERS cannot be derived at all: nobody but the agent knows they clear
   * livestock at Mombasa, and waiting to observe it would list every agent as doing nothing until they
   * had already been hired for it — the chicken-and-egg the directory exists to end.
   *
   * Theirs to write and theirs to change. We keep the date, because a claim made two years ago and never
   * revisited is weaker than one made last week, and a reader is entitled to tell them apart.
   */
  setOffer(entityId: string, input: { specialisms: string[]; places?: string[]; placeIds?: string[]; words?: string }, by: ImportHand, now = Date.now()): ClearanceOffer {
    this.entities.get(entityId); // a company that does not exist cannot advertise
    const specialisms = [...new Set(input.specialisms ?? [])].filter((s): s is ClearanceSpecialism => (CLEARANCE_SPECIALISMS as readonly string[]).includes(s));
    if (!specialisms.length) {
      throw refused('FIELD_REQUIRED', said('refuse.import.sayAtLeastOneThing'));
    }
    // Labels, trimmed and de-duplicated; and since 2026-12-28 the places picked on the map, by their number, their names first.
    const offer: ClearanceOffer = {
      specialisms,
      ...placesKept(input),
      ...(input.words?.trim() ? { words: input.words.trim().slice(0, 600) } : {}),
      saidAt: new Date(now).toISOString(),
      // 2026-12-08 — staff marked where an operator wrote it for the company: the name is staff's alone (import-shown.ts).
      ...signed('saidBy', by),
    };
    this.offers.set(entityId, offer);
    return offer;
  }

  offerOf(entityId: string): ClearanceOffer | undefined {
    return this.offers.get(entityId);
  }

  /** 2026-12-28 — the known places an agent works at: those it picked or named, and those it was seen working at. */
  placesOfAgent(entityId: string): Set<string> {
    const record = agentRecordOf([...this.imports.values()], entityId, undefined, this.agentFiles?.filesOf(entityId) ?? []);
    return worksAt(this.offers.get(entityId), record.ports.map((p) => p.key));
  }

  /**
   * THE FINDER — and finding an agent is market dynamics, which is why it exists at all.
   *
   * §6a refused a ranked DIRECTORY and that refusal holds in full: this answers with a list of PAGES and
   * imposes no ordering that could be read as a judgement. Alphabetical, said out loud in `basis`, so
   * that advertising more cannot move anybody up the list.
   *
   * WHAT STOPS IT BEING GAMED is not a gate on the claim — we do not check claims, and an agent who
   * claims everything will appear in every list. It is that every result carries the claim NEXT TO the
   * record, so a claim with nothing behind it and a claim with forty consignments behind it are visibly
   * different things. Claiming more gets you seen; it does not get you credited.
   *
   * A company with no advertisement at all still appears when the record answers the question — somebody
   * who has been appointed on eleven consignments at Djibouti is an agent at Djibouti whether or not they
   * have got round to filling in a form.
   */
  findAgents(q: { specialism?: string; place?: string; placeId?: string; country?: string } = {}): Array<{ entityId: string; name: string; country?: string; offer?: ClearanceOffer; appointed: number; cleared: number; thin: boolean }> {
    const all = [...this.imports.values()];
    const wanted = q.specialism?.trim();
    // A place picked on the map is asked by its number; words are matched as words, for a place that is not on the list.
    const picked = clearancePlace(q.placeId)?.placeId;
    const place = picked ? undefined : q.place?.trim().toLowerCase();
    const country = q.country?.trim().toUpperCase();

    // Every company that says it clears (its activity), advertises clearance work, or has actually been appointed on a
    // consignment — the directory's own rule (DirectoryService.kindsOfCompany). 2026-12-11: the activity was missing here, so an
    // agent whose papers were checked but who had not yet filled in an offer was in the in-app pickers and not on the public page.
    const byActivity = this.entities.list().filter((e) => e.kind === 'business' && (e.business?.activities ?? []).includes('clearing_agent')).map((e) => e.entityId);
    const candidates = new Set<string>([...byActivity, ...this.offers.keys(), ...all.filter((c) => c.agentEntityId && c.appointedAt).map((c) => c.agentEntityId!), ...(this.agentFiles?.agentIds() ?? [])]);

    const rows = [...candidates].flatMap((entityId) => {
      let entity;
      try {
        entity = this.entities.get(entityId);
      } catch {
        return []; // a company that has since been removed is not a result
      }
      if (country && (entity.jurisdiction ?? '').toUpperCase() !== country) return [];
      // A business that signed itself up is listed for strangers to ring only once staff have checked who it is.
      if (!listedPublicly(entity)) return [];

      const offer = this.offers.get(entityId);
      const record = agentRecordOf(all, entityId, undefined, this.agentFiles?.filesOf(entityId) ?? []);

      // A specialism matches what they SAY. The record cannot answer it: our modes are how goods
      // arrived, not what the goods were, and 'sea' tells nobody whether they handle livestock.
      if (wanted && !(offer?.specialisms ?? []).includes(wanted as ClearanceSpecialism)) return [];
      // A place matches EITHER what they say OR where we have seen them work, because an agent who has
      // cleared eleven consignments at a port plainly works there whatever their form says.
      if (picked && !worksAt(offer, record.ports.map((p) => p.key)).has(picked)) return [];
      if (place) {
        const said = (offer?.places ?? []).some((p) => p.toLowerCase().includes(place));
        const seen = record.ports.some((p) => p.key.toLowerCase().includes(place));
        if (!said && !seen) return [];
      }
      return [
        {
          entityId,
          name: entity.name,
          ...(entity.jurisdiction ? { country: entity.jurisdiction } : {}),
          // A finder anybody may read names no person (2026-12-08): the company said it, or SeeBuyGet staff did (import-shown.ts).
          ...(offer ? { offer: offerShown(offer, 'public') } : {}),
          appointed: record.appointed,
          cleared: record.cleared,
          thin: record.thin,
        },
      ];
    });

    // ALPHABETICAL, and nothing else. Ordering by appointments would be the league table §6 refuses,
    // and ordering by "relevance" would be the same table with a name that hides it.
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }

  /**
   * May this company read this paper, and which one is it?
   *
   * The whole access rule, in one place, so the file route and the screens cannot disagree about it. A
   * company always reads its own; anybody else needs a live grant, and a `company`-scope grant reaches only
   * papers with no `relatesTo` while a `consignment`-scope one reaches only this container's.
   */
  readableDocument(importId: string, readerEntityId: string, documentId: string): { entityId: string; documentId: string } {
    const consignment = this.requireImport(importId);
    const document = this.visibleDocuments(consignment, readerEntityId).find((d) => d.documentId === documentId);
    if (!document) throw refused('NOT_FOUND', said('refuse.import.noSuchDocumentOnThis'));
    return { entityId: document.entityId, documentId: document.documentId };
  }

  /**
   * WHAT AGENTS HAVE BEEN ASKED FOR AT THIS PORT — the foreknowledge, made into a list.
   *
   * Said as counts and dates, never as a requirement and never as a percentage. "Four agents have been asked
   * for this here, most recently in September" is a fact about what happened. "This is required" would be a
   * claim about a regulation we do not read and cannot keep current.
   */
  knownPapers(countryCode: string, port?: string): KnownPaper[] {
    const c = (countryCode ?? '').trim().toUpperCase();
    const p = (port ?? '').trim().toLowerCase();
    const rows = new Map<string, { label: string; agents: Set<string>; imports: Set<string>; first: string; last: string }>();
    for (const o of this.observations.values()) {
      if (o.country !== c) continue;
      if (p && o.port.toLowerCase() !== p) continue;
      const row = rows.get(o.key) ?? { label: o.label, agents: new Set<string>(), imports: new Set<string>(), first: o.at, last: o.at };
      row.agents.add(o.byEntityId);
      row.imports.add(o.importId);
      if (o.at < row.first) row.first = o.at;
      if (o.at > row.last) {
        row.last = o.at;
        row.label = o.label; // the most recent wording wins — an agent's current words, not their first
      }
      rows.set(o.key, row);
    }
    return [...rows.entries()]
      .map(([key, r]) => ({ key, label: r.label, agents: r.agents.size, times: r.imports.size, firstAskedAt: r.first, lastAskedAt: r.last }))
      .sort((a, b) => b.agents - a.agents || b.times - a.times || b.lastAskedAt.localeCompare(a.lastAskedAt));
  }

  /** How many lines are waiting on this company across everything it is a party to. The console's badge. */
  outstandingFor(readerEntityId: string): number {
    return this.list(readerEntityId).reduce((n, row) => n + row.waitingOnYou, 0);
  }

  /* --------------------------------------------- CL2b: paying the agent -- */

  /**
   * The agent names their price — a QUOTATION, with their own reference and, if they like, the proforma attached
   * afterwards. Their decision alone. Re-quoting drops the importer's agreement: they agreed to a number, and this is a
   * different one. Refused once it is confirmed paid, until a party sets it back to open.
   */
  quoteFee(
    importId: string,
    agentEntityId: string,
    amount: number | undefined,
    note: string | undefined,
    by: ImportHand,
    now = Date.now(),
    // `quiet`: the importer just chose this very figure (clearing-job.service.ts), so nobody tells it what it did.
    opts: { currency?: string; reference?: string; lines?: QuoteLineInput[]; quiet?: boolean } = {},
  ): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireAgent(consignment, agentEntityId);
    // A currency that exists, or none said (the destination's then): "KSH" is no currency.
    if (opts.currency?.trim() && !isKnownCurrency(opts.currency)) throw refused('VALIDATION_FAILED', said('refuse.import.noCurrencyWeKnow', { currency: opts.currency.trim() }), { field: 'currency' });
    const agent = this.entities.get(agentEntityId);
    const importer = this.entities.get(consignment.importerEntityId);
    const quote = this.quotes.quote(
      {
        // One quotation per appointment: a replacement agent's quote is its own, never an edit of the former one's.
        subject: { kind: 'import', id: `${consignment.importId}@${agentEntityId}@${consignment.appointedAt}`, code: consignment.code },
        issuer: { name: agent.name, entityId: agent.entityId },
        payer: { name: importer.name, entityId: importer.entityId },
        amount,
        ...(opts.lines?.length ? { lines: opts.lines } : {}),
        currency: opts.currency?.trim() || this.currencyFor(consignment),
        note,
        reference: opts.reference,
      },
      handOf(by),
      now,
    );
    const first = consignment.fee?.quoteId === quote.quoteId ? consignment.fee.quotedAt : new Date(now).toISOString();
    consignment.fee = { quoteId: quote.quoteId, quotedAt: first, agentEntityId: agentEntityId };
    this.imports.set(consignment.importId, consignment);
    if (!opts.quiet) {
      this.ring(
        consignment,
        consignment.importerEntityId,
        noticeOf(
          said('importDesk.feeQuoted.title', { code: consignment.code }),
          said('importDesk.feeQuoted.body', { name: agent.name, amount: moneyShown(`${quote.amount.toLocaleString('en')} ${quote.currency}`, quote.amount, quote.currency), code: consignment.code }),
        ),
        `feeQuoted:${quote.amount}:${quote.currency}`,
      );
    }
    return this.detail(consignment.importId, agentEntityId);
  }

  /** The importer agrees the figure. Nothing moves — agreeing is not paying. */
  acceptFee(importId: string, actorEntityId: string, by: ImportHand, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireImporter(consignment, actorEntityId);
    const quote = this.feeOf(consignment);
    if (!quote) throw refused('INVALID_STATE', said('refuse.import.noFeeHasBeenQuoted', { code: consignment.code }));
    this.quotes.agree(quote.quoteId, { ...handOf(by), entityId: actorEntityId }, now);
    this.ring(
      consignment,
      consignment.agentEntityId,
      noticeOf(
        said('importDesk.feeAgreed.title', { code: consignment.code }),
        said('importDesk.feeAgreed.body', { name: this.partyName(consignment.importerEntityId), amount: moneyShown(`${quote.amount.toLocaleString('en')} ${quote.currency}`, quote.amount, quote.currency), code: consignment.code }),
      ),
      `feeAgreed:${quote.quoteId}`,
    );
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * PAID, OR BACK TO OPEN — the importer or the agent says so, by name, with whatever reference they give. A record of
   * what a party confirmed; nothing is received, held or owed by us.
   */
  setFeeStatus(importId: string, actorEntityId: string, status: 'open' | 'paid', by: ImportHand, reference?: string, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (actorEntityId !== consignment.importerEntityId && actorEntityId !== consignment.agentEntityId) {
      throw refused('FORBIDDEN', said('refuse.import.onlyTheImporterOrThe2'));
    }
    const quote = this.feeOf(consignment);
    if (!quote) throw refused('INVALID_STATE', said('refuse.import.noFeeHasBeenQuoted', { code: consignment.code }));
    this.quotes.setStatus(quote.quoteId, status, { ...handOf(by), entityId: actorEntityId }, reference, now);
    return this.detail(consignment.importId, actorEntityId);
  }

  /** The quotation behind a consignment's fee, if one was ever made. */
  feeOf(consignment: ImportConsignment): Quote | undefined {
    // Only the agent appointed now has one: an ended appointment's stamp is cleared, its quotation kept on formerFees.
    const fee = consignment.fee;
    if (!fee) return undefined;
    try {
      return this.quotes.get(fee.quoteId);
    } catch {
      return this.quotes.forSubject('import', consignment.importId);
    }
  }

  /* ------------------------------------- CL2b: the road leg from the port -- */

  /**
   * Mint the road shipment from the port of destination, on the freight machinery that already exists.
   *
   * A PERSON does this. We model no vessel and no arrival, so nothing here can know the box is on the quay —
   * and inventing an arrival event we cannot observe would be the same lie as minting money on a button.
   *
   * It posts with the importer as the poster and **no `shipperDid`**, which is what the consolidation lot
   * already does: the load stays unpaid on our books and the haulage is settled off-platform. Billing the
   * road leg through the network is a different decision from billing the agent's fee, and it is not this
   * slice's to take.
   */
  mintRoadLeg(
    importId: string,
    actorEntityId: string,
    input: { pickupLocation: GeoPoint; pickupLabel?: string; destLabel: string; destLocation?: GeoPoint; weightKg: number },
    by: string,
    now = Date.now(),
  ): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireImporter(consignment, actorEntityId);
    // By air (2026-10-29): one leg, from the handler's shed — posted any time, taken only once released.
    if (consignment.air) return this.mintAirRoadLeg(consignment, actorEntityId, input, by, now);
    /*
     * BL1 — WHICH LEG IS THIS? The chain decides, not the caller.
     *
     * A box discharged and cleared in the same place makes one journey: the port to the door, after it
     * has been cleared. A box discharged at Djibouti and cleared at Modjo makes TWO, and the first of
     * them runs before any customs entry exists — inside the country, not yet entered, no duty paid.
     * That is a different job with a different permission, so it is a different leg and it says so.
     *
     * The screen has been telling people this since the chain was split. Until now it could only mint
     * one leg, which made the sentence a promise the system could not keep.
     */
    const split = Boolean(consignment.dischargePort?.trim());
    // Inland by rail (2026-10-29), the train is the run from the quay: what our truck carries is the delivery leg.
    const bondedNow = split && !consignment.bondedFreightId && !consignment.byRail;

    if (bondedNow && consignment.roadFreightId) {
      throw refused('INVALID_STATE', said('refuse.import.alreadyHasItsDeliveryLeg', { code: consignment.code }));
    }
    if (!bondedNow && consignment.roadFreightId) {
      throw refused('CONFLICT', said('refuse.import.alreadyHasARoadLeg', { code: consignment.code, roadFreightCode: consignment.roadFreightCode }));
    }
    if (!bondedNow && split && !consignment.releasedAt) {
      // A truck sent to a counter that has not released the box is a truck sent to wait, and somebody
      // pays for that waiting. The agent says when it was let go; until then there is nothing to collect.
      throw refused(
        'INVALID_STATE',
        said('refuse.import.hasNotBeenReleasedAt', { code: consignment.code, destPort: consignment.destPort }),
      );
    }
    if (!(input.weightKg > 0)) throw refused('VALIDATION_FAILED', said('refuse.import.sayWhatTheLoadWeighs'));
    if (!input.destLabel?.trim()) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhereTheContainerIs'));

    /*
     * WHAT MUST BE KNOWN BEFORE A TRUCK IS OFFERED THIS — the gate the question exposed.
     *
     * Until now every container minted the same generic load: an open top, a 40ft high-cube, a food tank
     * and a crude tank produced identical legs, and whatever truck was nearest got offered all four. Two
     * of those combinations cannot be offered to anybody honestly, so they are refused HERE, with the
     * sentence saying which fact is missing rather than a validation code somebody has to interpret.
     *
     * Refused at minting rather than at declaration, deliberately: a container can be recorded the day it
     * is booked, long before anybody knows what will be in it. The moment it needs a truck is the moment
     * the facts have to exist.
     */
    const gaps = this.cargoGapsSaid(consignment);
    if (gaps.length) throw refused('INVALID_STATE', gaps.reduce((a, b) => said('refuse.import.twoSentences', { a, b })));

    const importer = this.entities.get(consignment.importerEntityId);
    const spec = containerType(consignment.containerType);

    const freight = this.dispatch.registerFreight(
      {
        description: `${consignment.code} — ${consignment.goodsDescription}${spec ? ` (${spec.label})` : ''}`,
        // By rail, the box is collected where the train brings it.
        pickupLocation: consignment.byRail ? consignment.byRail.terminal.location : input.pickupLocation,
        pickupLabel: consignment.byRail ? consignment.byRail.terminal.label : input.pickupLabel?.trim() || consignment.destPort,
        destLabel: input.destLabel.trim(),
        destLocation: input.destLocation,
        weightKg: input.weightKg,
        /*
         * THE FACTS THE BOX AND THE DECLARATION CARRY, handed over instead of dropped.
         *
         * Before this the freight machinery was given a description and a weight, so it derived a body
         * from nothing, asked for no equipment, required no capability, and told the bridge map nothing.
         * Every one of these already existed on the freight side and simply was never passed.
         *
         * `natureCode` is the importer's declaration, so a fuel tank asks for a hazmat-certified vehicle
         * and a reefer for cold chain. `bodyHint` is advisory by design, which is exactly right for a
         * container: the code says which bodies CAN carry it, and the board still derives its own answer.
         * `heightM` is the one the hazard map has been waiting for since it was built.
         */
        ...(consignment.natureCode ? { natureCode: consignment.natureCode as CargoNature } : {}),
        // The importer's own declaration, carried to the road note's box 9 (the gaps check, 2026-10-29).
        ...(consignment.dangerous?.properShippingName?.trim() ? { dangerousGoods: { unNumber: consignment.dangerous.unNumber, properShippingName: consignment.dangerous.properShippingName.trim(), hazardClass: consignment.dangerous.imdgClass } } : {}),
        ...(spec ? { bodyHint: spec.bodies[0], packaging: 'piece' as const } : {}),
        ...(spec ? { originEquipment: spec.equipment, destEquipment: spec.equipment } : {}),
        /*
         * How tall it stands. Three cases, and the third is one the tests found:
         *
         *  - a closed box states its own height, and that is the answer;
         *  - AN OPEN TOP's own height is the FLOOR its cargo sits on, so the declared cargo height wins;
         *  - A CODE THAT STATES NO HEIGHT ("taller than 2896 mm") falls back to the measured figure too —
         *    dropping it would have thrown away the one number somebody went and measured, leaving the
         *    bridge map with nothing after they had done exactly what it asked.
         *
         * `cargoGaps` has already refused every combination that would leave this undefined.
         */
        ...(spec ? { heightM: spec.openTop ? consignment.cargoHeightM : (spec.heightM ?? consignment.cargoHeightM) } : {}),
        // A box that cannot be split, which is what makes it a permit conversation rather than two trips.
        ...(spec ? { indivisible: true } : {}),
        // Both ends are inside the destination country: this is the leg from the quay inland, and the sea
        // leg that got it there is not ours and is not modelled.
        pickupCountry: consignment.destCountry,
        destCountry: consignment.destCountry,
        // BL1 — and on the first leg of a split chain, the goods have not been cleared. The board asks
        // for a transit authority in this country before it offers the load to anybody.
        ...(bondedNow ? { bonded: true, bondCountry: consignment.destCountry } : {}),
        postedByDid: importer.did,
        // No shipperDid, deliberately — see the note above.
        externalOrderId: consignment.code,
      },
      now,
    );
    Object.assign(
      consignment,
      bondedNow
        ? { bondedFreightId: freight.freightId, bondedFreightCode: freight.code, bondedMintedAt: new Date(now).toISOString(), bondedMintedBy: by }
        : { roadFreightId: freight.freightId, roadFreightCode: freight.code, roadMintedAt: new Date(now).toISOString(), roadMintedBy: by },
    );
    this.imports.set(consignment.importId, consignment);
    // Still on the train: the leg is posted, and nobody takes it until the railway said the box is there.
    if (!bondedNow) this.gateRoadLeg(consignment);
    /*
     * Y1 — THE LEG WE MINT IS WHAT STARTS THE CLOCK, and now that is true in code rather than in prose.
     *
     * The box is told which leg carries it, and the out-gate is then DERIVED from that leg's pickup. Not a
     * field anybody types: a container whose truck has not turned up has not left the terminal, however
     * long ago the paperwork was done, and a typed gate date would have been wrong in exactly the cases
     * that matter.
     */
    /*
     * Y1 — the leg that takes it off the QUAY is the one the clock keys to, and on a split chain that is
     * the bonded run. The delivery leg minted weeks later must not restart a clock that has been running
     * since the box left the terminal.
     */
    if (consignment.containerNo && (bondedNow || !consignment.bondedFreightId)) {
      this.boxes.see(consignment.containerNo, { importId: consignment.importId, roadFreightId: freight.freightId }, now);
    }
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * BL1 — THE AGENT SAYS CUSTOMS LET IT GO.
   *
   * The one act that separates a bonded run from a delivery, and it is the AGENT's: they are the party at
   * the counter, and they are the only one who knows. Recorded against their name with the moment, and
   * not derived from anything — accepting the last paper on our own list is our process finishing, which
   * is not the same event and can be days earlier.
   *
   * Idempotent: saying it twice is somebody making sure, not a second release.
   */
  recordRelease(importId: string, actorEntityId: string, by: ImportHand, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    if (consignment.agentEntityId !== actorEntityId) {
      throw refused('FORBIDDEN', said('refuse.import.onlyTheAppointedClearingAgent'));
    }
    const hand = handOf(by);
    if (!hand.name) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhoIsRecordingThe'));
    if (!consignment.releasedAt) {
      // 2026-12-08 — staff marked where an operator recorded it for the agent: the name is staff's alone (import-shown.ts).
      Object.assign(consignment, { releasedAt: new Date(now).toISOString(), ...signed('releasedBy', hand) });
      this.imports.set(consignment.importId, consignment);
      this.ring(
        consignment,
        consignment.importerEntityId,
        noticeOf(said('importDesk.released.title', { code: consignment.code }), said('importDesk.released.body', { name: this.partyName(actorEntityId), code: consignment.code })),
        'released',
      );
    }
    return this.detail(consignment.importId, actorEntityId);
  }

  /**
   * 2026-12-11 — A STEP OF THE CLEARANCE (the clearing-agent plan, part 4): declared with its entry number, the duty
   * assessed, the duty paid, released, out of the port — the appointed agent's word, with the date it happened, and the
   * importer told. A release goes the way it always went (`recordRelease`): a split chain's delivery leg waits on it.
   * Nothing is timed or scored; customs' own acts stay the holds.
   */
  recordStep(importId: string, actorEntityId: string, input: StepInput, by: ImportHand, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireStepAgent(consignment, actorEntityId);
    const hand = handOf(by);
    if (!hand.name) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhoIsRecordingThe'));
    if (input.key === 'released') return this.recordRelease(importId, actorEntityId, by, now);
    const before = consignment.steps?.length ?? 0;
    const { steps, step } = recordClearanceStep(consignment.steps, input, hand.name, now);
    if (steps.length === before) return this.detail(consignment.importId, actorEntityId);
    consignment.steps = steps;
    this.imports.set(consignment.importId, consignment);
    const values = { name: this.partyName(actorEntityId), code: consignment.code, reference: step.reference ?? '' };
    // The release went above (recordRelease): what is listed here is one of the four.
    const k = step.key as ListedStepKey;
    this.ring(consignment, consignment.importerEntityId, noticeOf(said(`importDesk.step.${k}.title`, values), said(`importDesk.step.${k}.body`, values)), `step:${step.key}:${step.recordedAt}`);
    return this.detail(consignment.importId, actorEntityId);
  }

  /** Take a step back, with why: it stays on the file, marked, and the importer is told. A release stands. */
  withdrawStep(importId: string, actorEntityId: string, key: string, reason: string | undefined, by: ImportHand, now = Date.now()): ImportDetail {
    const consignment = this.requireImport(importId);
    this.requireStepAgent(consignment, actorEntityId);
    const hand = handOf(by);
    if (!hand.name) throw refused('FIELD_REQUIRED', said('refuse.import.sayWhoIsRecordingThe'));
    const { steps, step } = withdrawClearanceStep(consignment.steps, key, reason, hand.name, now);
    consignment.steps = steps;
    this.imports.set(consignment.importId, consignment);
    const values = { name: this.partyName(actorEntityId), code: consignment.code, reason: step.withdrawn!.reason };
    const k = step.key as ListedStepKey;
    this.ring(consignment, consignment.importerEntityId, noticeOf(said(`importDesk.withdrawn.${k}.title`, values), said(`importDesk.withdrawn.${k}.body`, values)), `withdrawn:${step.key}:${step.withdrawn!.at}`);
    return this.detail(consignment.importId, actorEntityId);
  }

  /** Only the appointed agent records the steps; a stranger is told there is no such import. */
  private requireStepAgent(consignment: ImportConsignment, actorEntityId: string): void {
    if (consignment.agentEntityId && consignment.agentEntityId === actorEntityId) return;
    if (this.sideOf(consignment, actorEntityId) === 'onlooker') throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    throw refused('FORBIDDEN', said('refuse.clearance.onlyAgent'));
  }

  /** The clearance as both parties read it: papers complete, the agent's steps, the release, and customs' holds apart. */
  private clearanceOf(c: ImportConsignment): ClearanceTimeline {
    const complete = c.required.length > 0 && c.required.every((r) => r.acceptedAt && !r.rejectedAt);
    const dutyReceipt = dutyReceiptOf(this.feeOf(c));
    return timelineOf({
      steps: c.steps,
      ...(dutyReceipt ? { dutyReceipt } : {}),
      ...(complete ? { papersCompleteAt: c.required.map((r) => r.acceptedAt!).sort().pop() } : {}),
      ...(c.releasedAt
        ? { release: { at: c.releasedAt, ...(c.releasedBy ? { by: c.releasedBy } : {}), ...(c.releasedByStaff ? { byStaff: true } : {}) } }
        : // By air, customs' release is one of the shed's releases, with its reference; landed in another country, it is a
          // release for transit only, and the clearance happens at destination.
          c.air?.customs && !c.air.landedIn
          ? { release: { at: c.air.customs.at, by: c.air.customs.by, ...(c.air.customs.reference ? { reference: c.air.customs.reference } : {}) } }
          : {}),
      holds: (c.customsHolds ?? []).map((h) => ({ kind: h.kind, at: h.at, ...(h.releasedAt ? { releasedAt: h.releasedAt } : {}), disputed: h.accounts.some((a) => a.stance === 'disputed') })),
    });
  }

  /** Box 13 of a road leg's note: the furthest customs step of the import it came from, or a hold still open. */
  customsLineOnNote(code: string): string | undefined {
    const c = [...this.imports.values()].find((x) => x.code.toUpperCase() === (code ?? '').toUpperCase());
    if (!c) return undefined;
    return customsNoteLine(this.clearanceOf(c), c.destPort, (iso) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }));
  }

  /**
   * BOX 5 OF THE CONSIGNMENT NOTE — the documents attached to this container, for the leg carrying it.
   *
   * A CMR box 5 lists what travels WITH the goods, and for an imported container that is the clearance
   * pack: the bill of lading, the invoice, the permit a border asked for. Those already exist on this
   * consignment, accepted by the agent who asked for them, and until now the note listed only the
   * photographs the driver took.
   *
   * ONLY THE ACCEPTED ONES. A paper the agent has not accepted is a paper somebody may still reject, and
   * a note is not a place to publish an argument in progress — it says what is attached, and a document
   * still being argued over is not yet attached to anything.
   *
   * Named and FINGERPRINTED, never attached as bytes. The note is read by a driver at a roadside and a
   * clerk at a counter, neither of whom is entitled to the importer's document register; a title and
   * eight characters let somebody check that the copy in their hand is the copy this note means.
   */
  /**
   * BOXES 1 AND 2 — who sends this road leg, and who receives it.
   *
   * BOTH ARE THE IMPORTER, and that is not a mistake: a haulage leg from a port is the importer sending
   * their own goods to their own yard, which is an ordinary CMR and reads oddly only to somebody who has
   * not seen one. The carrier is the third party, and it is the box that is empty until a driver claims.
   *
   * Found by reading the note the drive produced. Box 1 said "Sender" — a placeholder — because the leg
   * carries no shipper DID: an importer is a COMPANY, and the freight machinery names parties by DID.
   * Box 2 was worse: the note recognises `externalOrderId` as a shop order and printed "The buyer of
   * order IMP-097", inventing a buyer for a container nobody had sold. Returning null for a code that is
   * not a consignment is what keeps the shop-order reading intact for the orders it was written for.
   */
  noteParties(code: string): { sender: { name: string; country?: string }; consignee: { name: string; country?: string } } | null {
    const consignment = [...this.imports.values()].find((c) => c.code.toUpperCase() === (code ?? '').toUpperCase());
    if (!consignment) return null;
    const importer = this.entities.find(consignment.importerEntityId);
    const party = { name: importer?.name ?? consignment.importerEntityId, ...(importer?.jurisdiction ? { country: importer.jurisdiction } : {}) };
    return { sender: party, consignee: party };
  }

  /**
   * D13 — WHAT CUSTOMS DID WITH AN IMPORT, as its clearing agent recorded it: let go (when, at which port), or held (since
   * when, what kind of hold); null for a code that is no consignment. Recorded, never worked out: no duty, no forecast.
   */
  customsOnNote(code: string): { originCountry: string; destCountry: string; port: string; releasedAt?: string; held?: { kind: string; since: string } } | null {
    const c = [...this.imports.values()].find((x) => x.code.toUpperCase() === (code ?? '').toUpperCase());
    if (!c) return null;
    const open = (c.customsHolds ?? []).filter((h) => !h.releasedAt).sort((a, b) => b.at.localeCompare(a.at))[0];
    return { originCountry: c.originCountry, destCountry: c.destCountry, port: c.destPort, ...(c.releasedAt ? { releasedAt: c.releasedAt } : {}), ...(open ? { held: { kind: open.kind, since: open.at } } : {}) };
  }

  papersOnNote(code: string): string[] {
    const consignment = [...this.imports.values()].find((c) => c.code.toUpperCase() === (code ?? '').toUpperCase());
    if (!consignment) return [];
    const byId = new Map(this.documents.list(consignment.importerEntityId).map((d) => [d.documentId, d]));
    return consignment.required
      .filter((line) => line.acceptedAt && line.documentId)
      .map((line) => {
        const doc = byId.get(line.documentId!);
        return doc ? `${line.label} — ${doc.title} (${doc.fingerprint.slice(0, 8)})` : line.label;
      });
  }

  /* ------------------------------------------------------------------ private -- */

  /** The quotation's default currency: the money of the country the goods are cleared in. The agent may name another. */
  private currencyFor(consignment: ImportConsignment): string {
    return catalogueEntry(consignment.destCountry)?.currency ?? 'USD';
  }

  private rowOf(consignment: ImportConsignment, readerEntityId: string): ImportRow {
    const youAre = this.sideOf(consignment, readerEntityId);
    const states = consignment.required.map(stateOf);
    return {
      importId: consignment.importId,
      code: consignment.code,
      status: consignment.status,
      goodsDescription: consignment.goodsDescription,
      modes: journeyModes([modeOf(consignment), consignment.byRail ? 'rail' : undefined, 'road']),
      ...(consignment.containerNo ? { containerNo: consignment.containerNo } : {}),
      originCountry: consignment.originCountry,
      destCountry: consignment.destCountry,
      destPort: consignment.destPort,
      ...(consignment.dischargePort ? { dischargePort: consignment.dischargePort } : {}),
      ...(consignment.etaAt ? { etaAt: consignment.etaAt } : {}),
      importerEntityId: consignment.importerEntityId,
      ...(this.nameOf(consignment.importerEntityId) ? { importerName: this.nameOf(consignment.importerEntityId) } : {}),
      ...(consignment.agentEntityId ? { agentEntityId: consignment.agentEntityId } : {}),
      ...(consignment.agentEntityId && this.nameOf(consignment.agentEntityId) ? { agentName: this.nameOf(consignment.agentEntityId) } : {}),
      youAre,
      accepted: states.filter((s) => s === 'accepted').length,
      asked: states.length,
      // The importer supplies and re-supplies; the agent ticks off. An operator is owed nothing by either.
      waitingOnYou:
        youAre === 'importer'
          ? states.filter((s) => s === 'waiting' || s === 'rejected').length
          : youAre === 'agent'
            ? states.filter((s) => s === 'supplied').length
            : 0,
      feeState: feeStateOf(this.feeOf(consignment)),
      ...(consignment.roadFreightCode ? { roadFreightCode: consignment.roadFreightCode } : {}),
      ...(consignment.bondedFreightId ? { bondedFreightId: consignment.bondedFreightId, bondedFreightCode: consignment.bondedFreightCode } : {}),
      ...(consignment.releasedAt ? { releasedAt: consignment.releasedAt, releasedBy: consignment.releasedBy, ...(consignment.releasedByStaff ? { releasedByStaff: true } : {}) } : {}),
      createdAt: consignment.createdAt,
    };
  }

  private visibleDocuments(consignment: ImportConsignment, readerEntityId: string, opts: { all?: boolean } = {}): CompanyDocument[] {
    const owned = this.documents.list(consignment.importerEntityId);
    // Their own papers, always. An operator reading the network's shoulder sees them too — the same reach
    // `requireReach` already gives staff over every company record, not a new privilege invented here.
    if (opts.all || readerEntityId === consignment.importerEntityId) return owned;
    const live = this.liveGrants(consignment.importerEntityId, readerEntityId, consignment.importId);
    if (!live.length) return [];
    const company = live.some((g) => g.scope === 'company');
    const perConsignment = live.some((g) => g.scope === 'consignment');
    // A paper the importer handed over on a line of this consignment's list is this consignment's, whatever its kind: giving it
    // was the importer's own act (a director's ID the agent asked for, to know its client), so this agent reads it.
    const supplied = suppliedOn(consignment);
    return owned.filter((d) => (perConsignment && ((d.relatesTo && sameRef(d.relatesTo, consignment.code)) || supplied.has(d.documentId))) || (company && reachedByCompanyGrant(d)));
  }

  /**
   * The grants on this consignment, each one saying WHO in a name rather than an id.
   *
   * `reaches` is derived on every read and not stored: it is how many papers the grant can actually open
   * today, and that changes every time a paper is uploaded. A stored count would be a number that was
   * true once.
   */
  private grantsOn(consignment: ImportConsignment): DocumentGrant[] {
    const owned = this.documents.list(consignment.importerEntityId);
    const company = owned.filter((d) => reachedByCompanyGrant(d) && d.status !== 'superseded').length;
    const supplied = suppliedOn(consignment);
    const here = owned.filter((d) => (d.relatesTo?.toUpperCase() === consignment.code.toUpperCase() || supplied.has(d.documentId)) && d.status !== 'superseded').length;
    return [...this.grants.values()]
      .filter((g) => g.ownerEntityId === consignment.importerEntityId && (!g.importId || g.importId === consignment.importId))
      .sort((a, b) => b.grantedAt.localeCompare(a.grantedAt))
      .map((g) => {
        const reader = this.entities.find(g.readerEntityId);
        const handle = this.handles.forId(g.readerEntityId)?.handle;
        return {
          ...g,
          ...(reader?.name ? { readerName: reader.name } : {}),
          ...(handle ? { readerHandle: handle } : {}),
          reaches: g.scope === 'company' ? company : here,
        };
      });
  }

  private liveGrants(ownerEntityId: string, readerEntityId: string, importId: string): DocumentGrant[] {
    return [...this.grants.values()].filter(
      (g) => !g.revokedAt && g.ownerEntityId === ownerEntityId && g.readerEntityId === readerEntityId && (g.scope === 'company' || g.importId === importId),
    );
  }

  private observe(consignment: ImportConsignment, key: string, label: string, byEntityId: string, at: string): void {
    const observation: BorderPaperObservation = {
      observationId: `obs_${randomBytes(8).toString('hex')}`,
      country: consignment.destCountry,
      port: consignment.destPort,
      key,
      label,
      byEntityId,
      at,
      importId: consignment.importId,
    };
    this.observations.set(observation.observationId, observation);
  }

  private documentOf(consignment: ImportConsignment, line: RequiredPaper): CompanyDocument | undefined {
    if (!line.documentId) return undefined;
    return this.documents.list(consignment.importerEntityId).find((d) => d.documentId === line.documentId);
  }

  /**
   * 2026-12-11 — INTO THE OTHER PARTY'S BELL (the clearing-agent plan, part 1): every hand-off between importer and agent rings
   * the one who must act next, as an export's already did. Tagged per act, so the same act said twice is one notice.
   */
  private ring(c: ImportConsignment, toEntityId: string | undefined, told: ReturnType<typeof noticeOf>, act: string): void {
    if (!toEntityId) return;
    const did = this.entities.find(toEntityId)?.did;
    if (!did) return;
    void this.notifications?.notify(did, { kind: 'freight_problem', ...told, link: importLink(c.importId), tag: `import:${c.importId}:${act}`, data: { importId: c.importId } }).catch(() => undefined);
  }

  /**
   * 2026-12-11 (R1) — A RECEIPT GIVEN ON THE CLEARING FEE: the other side of the file hears it, as it hears every other
   * step. Nothing where the quotation is not this file's fee, or the one who gave it is not one of the two companies.
   */
  tellReceipt(importId: string, quoteId: string, byEntityId: string | undefined): void {
    const c = this.imports.get(importId);
    if (!c || !byEntityId || c.fee?.quoteId !== quoteId) return;
    if (byEntityId !== c.importerEntityId && byEntityId !== c.agentEntityId) return;
    this.ring(c, this.otherSide(c, byEntityId), noticeOf(said('importDesk.receipt.title', { code: c.code }), said('importDesk.receipt.body', { name: this.partyName(byEntityId), code: c.code })), 'receipt');
  }

  /** 2026-12-11 (part 6) — an import's two parties, its code and the country it is cleared in, as a payment report reads them. */
  reportFileOf(importId: string): { code: string; country: string; traderEntityId: string; agentEntityId?: string; link: string } | undefined {
    const c = this.imports.get(importId);
    return c ? { code: c.code, country: c.destCountry, traderEntityId: c.importerEntityId, ...(c.agentEntityId ? { agentEntityId: c.agentEntityId } : {}), link: importLink(c.importId) } : undefined;
  }

  /** 2026-12-28 — what its clearing is put out from (clearing-job.service.ts): until customs released it. */
  jobFileOf(importId: string): ClearingJobFile | undefined {
    const c = this.imports.get(importId);
    const file = this.reportFileOf(importId);
    return c && file ? { ...file, way: 'import', goods: c.goodsDescription, ...(c.destPort ? { place: c.destPort } : {}), mode: modeOf(c), open: !c.releasedAt } : undefined;
  }

  /** The party that did not act: the agent when the importer did, and the other way round. */
  private otherSide(c: ImportConsignment, actorEntityId: string): string | undefined {
    return actorEntityId === c.importerEntityId ? c.agentEntityId : c.importerEntityId;
  }

  /** The authorisation an appointment runs under, for its detail: read as the reader's side of it. */
  private mandateOf(mandateId: string | undefined, readerEntityId: string): { mandate?: MandateView } {
    const m = mandateId ? this.mandates?.get(mandateId) : undefined;
    return m ? { mandate: this.mandates!.view(m, readerEntityId) } : {};
  }

  private partyName(entityId: string): string {
    return this.entities.find(entityId)?.name ?? entityId;
  }

  /** 2026-12-11 — the imports a company clears now, as their agent: what its Clearing desk reads (part 1). */
  clearedBy(entityId: string): Array<{ consignment: ImportConsignment; fee?: Quote; importerName: string }> {
    return [...this.imports.values()]
      .filter((c) => c.agentEntityId === entityId)
      .map((c) => ({ consignment: c, fee: this.feeOf(c), importerName: this.partyName(c.importerEntityId) }));
  }

  private sideOf(consignment: ImportConsignment, readerEntityId: string): 'importer' | 'agent' | 'onlooker' {
    if (readerEntityId === consignment.importerEntityId) return 'importer';
    if (readerEntityId && readerEntityId === consignment.agentEntityId) return 'agent';
    return 'onlooker';
  }

  private requireImport(importId: string): ImportConsignment {
    const consignment = this.imports.get(importId);
    if (!consignment) throw refused('NOT_FOUND', said('refuse.import.noSuchConsignment'));
    return consignment;
  }

  private requireImporter(consignment: ImportConsignment, actorEntityId: string): void {
    if (actorEntityId !== consignment.importerEntityId) {
      throw refused('FORBIDDEN', said('refuse.import.theGoodsAreTheImporter'));
    }
  }

  private requireAgent(consignment: ImportConsignment, actorEntityId: string): void {
    if (!consignment.agentEntityId || actorEntityId !== consignment.agentEntityId) {
      throw refused('FORBIDDEN', said('refuse.import.onlyTheAgentAppointedOn', { code: consignment.code }));
    }
  }

  private requireLine(consignment: ImportConsignment, key: string): RequiredPaper {
    const line = consignment.required.find((r) => r.key === slug(key));
    if (!line) throw refused('NOT_FOUND', said('refuse.import.hasNoPaperOnIts', { code: consignment.code }));
    return line;
  }

  private nameOf(entityId: string): string | undefined {
    return this.entities.find(entityId)?.name;
  }

  /** IMP-001, and derived from what is stored rather than a counter, because a counter forgets on restart. */
  private nextCode(): string {
    const highest = [...this.imports.values()].reduce((n, c) => Math.max(n, Number(c.code.slice(4)) || 0), 0);
    return `IMP-${String(highest + 1).padStart(3, '0')}`;
  }
}

/* -------------------------------------------------------------------- helpers -- */

/** `waiting` nobody has supplied it · `supplied` waiting on the agent · `accepted` · `rejected`. */
function stateOf(line: RequiredPaper): 'waiting' | 'supplied' | 'accepted' | 'rejected' {
  if (line.acceptedAt) return 'accepted';
  if (line.rejectedAt) return 'rejected';
  return line.documentId ? 'supplied' : 'waiting';
}

/** Expiry is a DATE, and a paper is good through the whole of the day it expires on. */
function expired(document: CompanyDocument, now: number): boolean {
  return Boolean(document.expiresAt) && document.expiresAt! < new Date(now).toISOString().slice(0, 10);
}

function sameRef(a: string, b: string): boolean {
  return a.trim().toUpperCase() === b.trim().toUpperCase();
}

/**
 * The company papers a clearance asks about the importer itself — who it is, its tax number, its licences and registrations, a
 * company-wide permit — and nothing else (the clearing-agent plan, part 0, 2026-12-11). Before, the standing grant reached every
 * company paper without `relatesTo`: a director's passport (`representative_id`), the bank's letter, who owns the company, the
 * insurance policy. None of those is asked at a customs counter; least privilege keeps them with the company.
 */
export const CLEARANCE_COMPANY_PAPERS: ReadonlySet<DocumentKind> = new Set<DocumentKind>([
  'certificate_of_incorporation',
  'memorandum_and_articles',
  'tax_registration_certificate',
  'licence',
  'obligation_registration',
  'import_permit',
]);

/**
 * What the standing (company) grant opens. A licence's and a registration's `relatesTo` names the licence or the registration
 * itself, never a consignment, so they are the company's papers too — before, they reached no agent at all, which kept an
 * importer's investment licence from the very agent who has to show it.
 */
/** The papers the importer handed over on this consignment's list, by id. */
function suppliedOn(consignment: ImportConsignment): Set<string> {
  return new Set(consignment.required.map((line) => line.documentId).filter((id): id is string => Boolean(id)));
}

function reachedByCompanyGrant(d: CompanyDocument): boolean {
  if (!CLEARANCE_COMPANY_PAPERS.has(d.kind)) return false;
  return !d.relatesTo || d.kind === 'licence' || d.kind === 'obligation_registration';
}

/** A filing key from an agent's own words: lower case, words joined by underscores. */
function slug(value: string): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
}

function country(value: string, which: Said): string {
  const code = (value ?? '').trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) throw refused('VALIDATION_FAILED', said('refuse.import.sayAsATwoLetter', { which }));
  return code;
}

/** How far the agent's fee has got, read off its quotation every time. */
function feeStateOf(fee?: Quote): FeeState {
  if (!fee) return 'none';
  if (fee.status === 'paid') return 'paid';
  return fee.agreedAt ? 'accepted' : 'quoted';
}

/** Money to two places. The books convert to minor units at their own boundary; this stops 0.1 + 0.2 arriving. */
function money(amount: number): number {
  return Number.isFinite(amount) ? Math.round(amount * 100) / 100 : 0;
}

function date(value: string | undefined, what: Said): string | undefined {
  const v = value?.trim();
  if (!v) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) throw refused('VALIDATION_FAILED', said('refuse.import.mustBeADateWritten', { what }));
  return v;
}
