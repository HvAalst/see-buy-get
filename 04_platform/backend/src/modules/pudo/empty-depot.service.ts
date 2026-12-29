import { Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { containerType } from './container-type';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { lookupPlace } from './geo-gazetteer';
import { EntityService } from '../../foundation/entity/entity.service';
import { ContainerBoxService } from './container-box.service';
import { CONTACT_BASIS, ContactCardService, type PublishedContactCard } from './contact-card.service';
import { normaliseContainerNo, parseContainerNo, containerNoWhySaid } from './container-box';
import type { GeoPoint } from './pudo.types';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';
import { NotificationService } from './notification.service';
import { byOf, handOf } from './hub-floor-shown';
import type { YardHand } from './yard-shown';

/**
 * A YARD THAT WANTS TO BE FINDABLE — Y4, and the user's own shape for it:
 *
 *   > "We don't hold empties, but what's up if we keep a register of where they hang around, if a yard
 *   > wants a network where they can actually be registered."
 *
 * We hold no empties and take no custody. What a yard cannot build for itself is being findable, and what
 * a gate man with a notebook cannot know is what is arriving today. Both of those are ours. Everything
 * else about a yard is not.
 *
 * ---------------------------------------------------------------------------------------------------
 * WHY THERE IS NO LAYOUT IN HERE, and it is not because yard planning is unimportant.
 *
 * The user put it exactly right: yard management is mainly smart planning. That planning answers one
 * question forty times a day — where do I put this box so I do not have to move it twice — and answering
 * it needs the yard's GEOMETRY (blocks, rows, tiers, what ground takes a four-high stack), the RULES that
 * bind a slot to a box (a reefer needs a powered row; dangerous goods need segregation distances that
 * differ by class and by jurisdiction; tier weights and ground bearing decide what may sit on what), and
 * the DEPARTURE ORDER.
 *
 * The first two are a model of somebody else's physical site. We have never seen it, we do not know what
 * machine is on it this week, and a segregation distance we got wrong is the kind of advice that hurts
 * somebody. That is the line CL7 drew refusing to certify a tank fit for food, in the same place.
 *
 * The third we already hold, because Y2 put the leg home on the board. So this service records the
 * position the yard WRITES — "C-12, third row", their handwriting — and never assigns one, and it tells
 * them what is on its way. The planning input, never the plan.
 * ---------------------------------------------------------------------------------------------------
 */

export interface EmptyDepot {
  /** A depot is a COMPANY that says it holds empties — not a fifth participant type. */
  entityId: string;
  /** What the yard calls itself. Their words: we run no yards and have nothing to check it against. */
  placeLabel: string;
  country: string;
  location?: GeoPoint;
  note?: string;
  saidAt: string;
  saidBy: string;
  /** SeeBuyGet staff listed it for the yard (2026-12-08): the name is staff's alone to read (yard-shown.ts). */
  saidByStaff?: true;
  /** Kept rather than deleted: a yard that stopped holding empties still held them last month. */
  closedAt?: string;
  closedBy?: string;
  closedByStaff?: true;
  /** The yard said again that it holds empties, over what a visitor found (2026-12-02). */
  confirmedAt?: string;
  confirmedBy?: string;
  confirmedByStaff?: true;
}

/**
 * 2026-12-02 — WHAT SOMEBODY WHO DROVE THERE FOUND (the owner: "Both can correct it. However the status can be overriden
 * by the Yard").
 *
 * A yard's entry is its own claim, and a claim goes stale: a haulier drives there and finds nothing, or a locked gate.
 * That haulier may say so — under their company's name, dated, BESIDE the yard's words and never over them. The yard
 * has the last word on its status: when it says again that it holds empties, every account before that is marked
 * answered and the entry stands as the yard's. Nothing is deleted and nothing is judged: both stay on the record.
 * One account per company per yard — correcting yourself replaces your own words and touches nobody else's.
 */
/**
 * `empties` (2026-12-02 — the owner: "fix what you can"): a haulier who FOUND empties may say that too, or an entry only
 * ever collects bad news. It stands beside the yard's words like the others, and questions nothing: there is nothing
 * for the yard to answer, so it is never marked answered and never counted among the accounts the yard answered.
 */
export const VISIT_FOUND = ['nothing', 'closed', 'empties'] as const;
/** Whether an account says otherwise than the yard does. */
export const questions = (v: { found: string }): boolean => v.found !== 'empties';
export type VisitFound = (typeof VISIT_FOUND)[number];
export interface DepotVisit {
  byId: string;
  byName: string;
  found: VisitFound;
  note?: string;
  at: string;
  /** Set when the yard said again that it holds empties: this account no longer questions the entry. */
  answeredAt?: string;
  answeredBy?: string;
  /** SeeBuyGet staff said it again for the yard (2026-12-08). */
  answeredByStaff?: true;
  /** Worked out on each read, never stored: older than VISIT_COUNTS_DAYS and unanswered, so it no longer questions the entry. */
  old?: boolean;
}
/**
 * AN ACCOUNT DOES NOT QUESTION AN ENTRY FOR EVER (2026-12-02 — the owner: "20 days and stop counting is fine"). What a
 * haulier found three weeks ago says little about a yard today, and a yard that never answers would stay marked for
 * good. After this many days an unanswered account is still shown, as old, and the entry is the yard's word again.
 */
export const VISIT_COUNTS_DAYS = 20;
/**
 * HOW OFTEN A YARD ANSWERED (2026-12-02 — the owner: "fix as recommended"). A yard may say again that it holds empties
 * every time somebody finds none, and each answer clears the mark. Nobody judges that — but whoever is deciding where
 * to drive may see it: the number of accounts the yard answered in this many days, as a count and nothing more. Kept
 * as its own list of times, because a company's newer account replaces its older one and the count must not shrink.
 */
export const ANSWERS_SHOWN_DAYS = 90;
/** `stated`: the yard's word alone. `questioned`: a visitor found otherwise since. `confirmed`: the yard said so again after one did. */
export type DepotStatus = 'stated' | 'questioned' | 'confirmed';

/**
 * ONE BOX THE YARD SAYS IS STANDING THERE — a claim, attributed and dated.
 *
 * `position` is the yard's OWN WORDS for where it is, kept so a haulier can be told where to drive and a
 * gate man can find it. It is a label and not a coordinate in a model we pretend to hold: recording a
 * position and assigning one are different jobs, and only the first is honestly ours.
 */
export interface DepotBoxSaid {
  containerNo: string;
  position?: string;
  note?: string;
  at: string;
  by: string;
  /** SeeBuyGet staff said it for the yard (2026-12-08). */
  byStaff?: true;
  /** The ISO 6346 size and type painted on the box (45G1). Selected from the standard's tables, never invented. */
  typeCode?: string;
  /** Read out of the tables on each read, never stored. */
  typeLabel?: string;
  /** Whose box it is — the shipping line or owner, in the yard's words. */
  line?: string;
  /** What state the yard says it is in. */
  condition?: YardCondition;
  /** When it came through the gate, where the yard gated it in. */
  gatedInAt?: string;
}

/**
 * 2026-12-02 — A PROFESSIONAL YARD (the owner: "professionalise the yard"; all four parts chosen).
 *
 * PART 1: STOCK BY TYPE, AND A GATE BOOK. A depot's two questions all day are "what do you have" and "who took it".
 * So a box in the yard carries its size and type, whose it is and what state it is in, and it comes and goes through
 * a gate: every move dated, with the truck, the driver, who it came from or went to, the condition at the gate and
 * photographs. The gate book is the yard's own record and is only ever added to.
 *
 * What it still is not: a yard map, a slot allocation or a stacking plan. The position stays the yard's own words.
 */
export const YARD_CONDITIONS = ['sound', 'damaged', 'repair'] as const;
export type YardCondition = (typeof YARD_CONDITIONS)[number];

/**
 * PART 2: WHAT A YARD OFFERS. Which lines' containers it takes, its services, its lifting equipment, and whether it
 * buys or sells containers. Its own claims — selected from short lists so they can be searched, and never checked.
 * Kept apart from the entry itself, so a yard that lists itself again keeps what it said it offers.
 */
export const YARD_SERVICES = ['storage', 'repair', 'cleaning', 'reefer_check', 'survey'] as const;
export const YARD_LIFTING = ['reach_stacker', 'forklift', 'crane', 'side_loader'] as const;
export const YARD_TRADE = ['buys', 'sells'] as const;
export interface YardProfile {
  lines: string[];
  services: string[];
  lifting: string[];
  trade: string[];
  saidAt: string;
  saidBy: string;
  /** SeeBuyGet staff said it for the yard (2026-12-08). */
  saidByStaff?: true;
}

/** One move through the yard's gate. Written once, never changed. */
export interface GateMove {
  id: string;
  dir: 'in' | 'out';
  containerNo: string;
  at: string;
  by: string;
  /** SeeBuyGet staff made the move for the yard (2026-12-08). */
  byStaff?: true;
  typeCode?: string;
  typeLabel?: string;
  line?: string;
  condition: YardCondition;
  truckPlate?: string;
  driverName?: string;
  /** Who it came from, or who it went to — the yard's words. */
  party?: string;
  note?: string;
  /** Media ids. Read only through the yard's own gate book. */
  photoRefs: string[];
  /** The announced visit this move was made for, where it was made for one. */
  arrivalId?: string;
}

/** How many boxes of one type, of one line, the yard says are standing there — by the state it says they are in. */
export interface StockLine {
  typeCode?: string;
  typeLabel?: string;
  line?: string;
  sound: number;
  damaged: number;
  repair: number;
  /** Listed with no state said. */
  unstated: number;
}

/** How many of the latest gate moves ride on the register. The rest are read a month at a time. */
export const GATE_SHOWN = 20;

export interface GateInInput {
  containerNo: string;
  typeCode?: string;
  line?: string;
  condition: string;
  position?: string;
  truckPlate?: string;
  driverName?: string;
  party?: string;
  note?: string;
  photoRefs?: string[];
  arrivalId?: string;
}
export type GateOutInput = Omit<GateInInput, 'containerNo' | 'typeCode' | 'line' | 'position'>;

const words = (raw: string | undefined, max: number): string | undefined => raw?.trim().slice(0, max) || undefined;

export interface DepotRegister {
  entityId: string;
  placeLabel: string;
  country: string;
  note?: string;
  closed: boolean;
  /** What the yard says is standing there. Their claim. */
  said: DepotBoxSaid[];
  /** Boxes whose leg home ended here — ours, and incomplete by construction. */
  derived: Array<{ containerNo: string; legCode: string; at?: string; empty: boolean }>;
  /** What is on its way here and has not arrived. The one thing a notebook cannot know. */
  inbound: Array<{ containerNo: string; legCode: string; state: string; empty: boolean }>;
  /** In BOTH lists — a fact, not a merge. The two sources are never added into one number. */
  inBoth: number;
  /** What the yard says is standing there, counted by type, line and state. */
  stock: StockLine[];
  /** The latest moves through the gate, newest first. */
  gate: GateMove[];
  /** What the yard says it offers. Absent where it has said nothing. */
  profile?: YardProfile;
  /** How to reach them, written by them. The finder's whole purpose, and it first shipped without it. */
  contact?: PublishedContactCard & { basis: string };
  /** One sentence saying where each number came from. Screens print it verbatim. */
  basis: string;
  status: DepotStatus;
  visits: DepotVisit[];
  /** Accounts the yard answered in the last ANSWERS_SHOWN_DAYS days. A count, never a verdict. */
  answered90: number;
  confirmedAt?: string;
  confirmedBy?: string;
  confirmedByStaff?: true;
}

export const DEPOT_BASIS =
  'Two sources, kept apart: what the yard SAYS is standing there, and what we DERIVED from legs that ended here. ' +
  'The first can be stale and the second is incomplete, so they are never added together. Where a box is standing inside the yard is the yard’s own note, never ours.';

@Injectable()
export class EmptyDepotService {
  private readonly depots = new PersistentMap<string, EmptyDepot>('empty-depots');
  /** What each yard says is standing there, keyed by company. One entry per box. */
  private readonly said = new PersistentMap<string, DepotBoxSaid[]>('empty-depot-said');
  private readonly visits = new PersistentMap<string, DepotVisit[]>('empty-depot-visits');
  /** When the yard answered an account — one time per account answered, the last ANSWERS_SHOWN_DAYS days of them. */
  private readonly answers = new PersistentMap<string, string[]>('empty-depot-answers');
  /** The gate book: one list of moves per yard per month, so no list grows for ever. Keyed `yard|YYYY-MM`. */
  private readonly gate = new PersistentMap<string, GateMove[]>('empty-depot-gate');
  private readonly profiles = new PersistentMap<string, YardProfile>('empty-depot-profiles');

  constructor(
    private readonly entities: EntityService,
    private readonly boxes: ContainerBoxService,
    // The yard's own entry — how to reach them, written by them. One card per company, never a second copy.
    private readonly contacts: ContactCardService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /**
   * A yard opts in. A CLAIM, exactly as a clearing agent's advertisement is a claim: attributed, dated,
   * and never checked, because there is nothing to check it against — we run no yards.
   */
  declare(entityId: string, input: { placeLabel: string; country: string; location?: GeoPoint; note?: string }, by: YardHand, now = Date.now()): EmptyDepot {
    const company = this.entities.get(entityId);
    const hand = handOf(by);
    const placeLabel = input.placeLabel?.trim();
    if (!placeLabel) throw refused('FIELD_REQUIRED', said('refuse.emptyDepot.sayWhatTheYardIs'));
    const country = input.country?.trim().toUpperCase();
    if (!country || country.length !== 2) throw refused('VALIDATION_FAILED', said('refuse.emptyDepot.giveTheCountryAsA'));
    const depot: EmptyDepot = {
      entityId: company.entityId,
      placeLabel: placeLabel.slice(0, 120),
      country,
      ...(input.location ? { location: input.location } : {}),
      ...(input.note?.trim() ? { note: input.note.trim().slice(0, 600) } : {}),
      saidAt: new Date(now).toISOString(),
      saidBy: hand.name,
      ...(hand.byStaff ? { saidByStaff: true as const } : {}),
      // Re-declaring RE-OPENS: the new record carries no closedAt, and a yard that comes back is the same
      // yard under the same company — its boxes and its history are where it left them.
    };
    this.depots.set(company.entityId, depot);
    return depot;
  }

  /** It stopped holding empties. Kept and marked, never deleted — it held them last month. */
  close(entityId: string, by: YardHand, now = Date.now()): EmptyDepot {
    const depot = this.require(entityId);
    const hand = handOf(by);
    depot.closedAt = new Date(now).toISOString();
    depot.closedBy = hand.name;
    if (hand.byStaff) depot.closedByStaff = true;
    else delete depot.closedByStaff;
    this.depots.set(entityId, depot);
    return depot;
  }

  /**
   * THE FINDER — alphabetical, and never ranked.
   *
   * The same refusal as the clearing-agent directory: an ordering is a judgement, and a yard that knows
   * how to climb a list will climb it. What a caller gets is the yards and what each SAYS it holds, so
   * the next step is a telephone call rather than our opinion.
   *
   * The counts travel, the numbers do not: which boxes are standing in a yard is a map of somebody
   * else's assets, and publishing it to every participant serves nobody who is deciding where to drive.
   */
  list(
    q: { country?: string; text?: string; type?: string; line?: string; service?: string } = {},
    now = Date.now(),
  ): Array<
    EmptyDepot & {
      saidCount: number;
      derivedCount: number;
      inboundCount: number;
      contact?: PublishedContactCard & { basis: string };
      /** How the point below was arrived at. Absent where there is no point at all. */
      locationFrom?: 'pin' | 'name';
      basis: string;
      status: DepotStatus;
      visits: DepotVisit[];
      answered90: number;
      stock: StockLine[];
      profile?: YardProfile;
    }
  > {
    const country = q.country?.trim().toUpperCase();
    const text = q.text?.trim().toLowerCase();
    // The finder's sharper question: who has this kind of box, of this line. Counts answer it; the numbers never travel.
    const type = q.type?.trim().toUpperCase();
    const line = q.line?.trim().toLowerCase();
    const service = q.service?.trim().toLowerCase();
    return [...this.depots.values()]
      .filter((d) => !d.closedAt)
      .filter((d) => (country ? d.country === country : true))
      .filter((d) => (text ? `${d.placeLabel} ${d.note ?? ''}`.toLowerCase().includes(text) : true))
      .map((d) => {
        const register = this.registerOf(d.entityId, now);
        const card = this.contacts.of(d.entityId);
        /*
         * WHERE IT IS, AND HOW WELL WE KNOW — a haulier is going to drive there.
         *
         * A pin the yard dropped is the yard pointing at its own gate: on its place in this register, or
         * (2026-12-29) on its own entry, "How to reach you". Everything else is their NAME
         * resolved through the gazetteer, which lands on the middle of a town and is not a gate: good
         * enough to know which side of the city to set off for, not good enough to arrive at. The
         * difference travels as `locationFrom` so no screen can show the second and imply the first.
         *
         * Absent entirely where the name resolves to nothing, rather than a pin on the capital.
         */
        const pin = d.location ?? card?.location;
        const named = pin ? undefined : lookupPlace(`${d.placeLabel}, ${d.country}`, [d.country]) ?? lookupPlace(d.placeLabel, [d.country]);
        const where = pin ?? named?.entry.location;
        return {
          ...d,
          saidCount: register.said.length,
          derivedCount: register.derived.length,
          inboundCount: register.inbound.length,
          status: register.status,
          visits: register.visits,
          answered90: register.answered90,
          stock: register.stock,
          ...(register.profile ? { profile: register.profile } : {}),
          ...(where ? { location: where, locationFrom: pin ? ('pin' as const) : ('name' as const) } : {}),
          // A finder that says "ring them" and prints no number is the defect this closes.
          ...(card ? { contact: { ...card, basis: CONTACT_BASIS } } : {}),
          basis: DEPOT_BASIS,
        };
      })
      .filter((d) => (type || line ? d.stock.some((s) => (!type || s.typeCode === type) && (!line || (s.line ?? '').toLowerCase().includes(line))) : true))
      .filter((d) => (service ? Boolean(d.profile?.services.includes(service)) : true))
      .sort((a, b) => a.placeLabel.localeCompare(b.placeLabel));
  }

  /**
   * THE YARD SAYS WHAT IT OFFERS. The whole profile each time: what is left out is no longer offered. A word that is
   * not on a list is refused, and nothing is kept — a profile that silently dropped a word would say less than the yard did.
   */
  setProfile(entityId: string, input: { lines?: string[]; services?: string[]; lifting?: string[]; trade?: string[] }, by: YardHand, now = Date.now()): DepotRegister {
    this.require(entityId);
    const hand = handOf(by);
    const chosen = (given: string[] | undefined, known: readonly string[]): string[] => {
      const list = [...new Set((given ?? []).map((w) => w.trim()).filter(Boolean))];
      const stranger = list.find((w) => !known.includes(w));
      if (stranger) throw refused('VALIDATION_FAILED', said('refuse.emptyDepot.unknownOffer', { word: stranger.slice(0, 40) }));
      return known.filter((w) => list.includes(w));
    };
    const services = chosen(input.services, YARD_SERVICES);
    const lifting = chosen(input.lifting, YARD_LIFTING);
    const trade = chosen(input.trade, YARD_TRADE);
    // The lines are the yard's own words: one of each, however it was capitalised, and no more than twenty.
    const lines: string[] = [];
    for (const raw of input.lines ?? []) {
      const line = raw.trim().slice(0, 40);
      if (line && !lines.some((l) => l.toLowerCase() === line.toLowerCase())) lines.push(line);
    }
    this.profiles.set(entityId, { lines: lines.slice(0, 20), services, lifting, trade, saidAt: new Date(now).toISOString(), saidBy: hand.name, ...(hand.byStaff ? { saidByStaff: true as const } : {}) });
    return this.registerOf(entityId, now);
  }

  /** The yard says a box is standing there — one entry per box, so saying it twice is a correction. */
  say(entityId: string, rawNo: string, input: { position?: string; note?: string; typeCode?: string; line?: string; condition?: string }, by: YardHand, now = Date.now()): DepotRegister {
    this.require(entityId);
    const hand = handOf(by);
    const parsed = parseContainerNo(rawNo);
    if (!parsed.ok) throw refused('VALIDATION_FAILED', containerNoWhySaid(parsed));
    // A correction keeps what it does not mention: the type, whose it is, its state and when it was gated in.
    const before = (this.said.get(entityId) ?? []).find((r) => r.containerNo === parsed.containerNo);
    const typeCode = input.typeCode !== undefined ? this.typeOf(input.typeCode) : before?.typeCode;
    const condition = input.condition !== undefined ? this.conditionOf(input.condition) : before?.condition;
    const line = input.line !== undefined ? words(input.line, 60) : before?.line;
    const rows = [...(this.said.get(entityId) ?? [])].filter((r) => r.containerNo !== parsed.containerNo);
    rows.push({
      containerNo: parsed.containerNo,
      ...(typeCode ? { typeCode } : {}),
      ...(line ? { line } : {}),
      ...(condition ? { condition } : {}),
      ...(before?.gatedInAt ? { gatedInAt: before.gatedInAt } : {}),
      // THEIR words. A position we generated would be a slot we assigned, which is the thing we do not do.
      ...(input.position?.trim() ? { position: input.position.trim().slice(0, 60) } : {}),
      ...(input.note?.trim() ? { note: input.note.trim().slice(0, 300) } : {}),
      at: new Date(now).toISOString(),
      ...byOf(hand),
    });
    this.said.set(entityId, rows);
    return this.registerOf(entityId, now);
  }

  /** It left. Removed from what the yard SAYS — never from what we derived, which is a movement record. */
  gone(entityId: string, rawNo: string, now = Date.now()): DepotRegister {
    this.require(entityId);
    const containerNo = normaliseContainerNo(rawNo);
    this.said.set(
      entityId,
      [...(this.said.get(entityId) ?? [])].filter((r) => r.containerNo !== containerNo),
    );
    return this.registerOf(entityId, now);
  }

  /** A size and type code, checked against the standard's tables. Nothing given is nothing kept. */
  private typeOf(raw: string | undefined): string | undefined {
    const code = raw?.trim().toUpperCase();
    if (!code) return undefined;
    if (!containerType(code)) throw refused('VALIDATION_FAILED', said('refuse.emptyDepot.unknownBoxType', { code }));
    return code;
  }

  private conditionOf(raw: string | undefined): YardCondition {
    if (!(YARD_CONDITIONS as readonly string[]).includes(raw ?? '')) throw refused('FIELD_REQUIRED', said('refuse.emptyDepot.sayTheCondition'));
    return raw as YardCondition;
  }

  private gateKey(entityId: string, month: string): string {
    return `${entityId}|${month}`;
  }

  /** One line in the gate book. Added, never changed. */
  private record(entityId: string, move: Omit<GateMove, 'id' | 'at'>, now: number): void {
    const at = new Date(now).toISOString();
    const key = this.gateKey(entityId, at.slice(0, 7));
    this.gate.set(key, [...(this.gate.get(key) ?? []), { id: `gm_${randomUUID()}`, at, ...move }]);
  }

  /**
   * GATE IN. Refused before anything is written: a number that fails its check digit, a type the standard does not
   * hold, no state said, or a box already standing here (it cannot come in twice without going out).
   */
  gateIn(entityId: string, input: GateInInput, by: YardHand, now = Date.now()): DepotRegister {
    const depot = this.require(entityId);
    const who = byOf(handOf(by));
    if (depot.closedAt) throw refused('INVALID_STATE', said('refuse.emptyDepot.yardIsClosed'));
    const parsed = parseContainerNo(input.containerNo);
    if (!parsed.ok) throw refused('VALIDATION_FAILED', containerNoWhySaid(parsed));
    const typeCode = this.typeOf(input.typeCode);
    const condition = this.conditionOf(input.condition);
    const rows = [...(this.said.get(entityId) ?? [])];
    if (rows.some((r) => r.containerNo === parsed.containerNo)) throw refused('INVALID_STATE', said('refuse.emptyDepot.alreadyStanding', { containerNo: parsed.containerNo }));
    const line = words(input.line, 60);
    const note = words(input.note, 300);
    const position = words(input.position, 60);
    const at = new Date(now).toISOString();
    this.record(
      entityId,
      {
        dir: 'in',
        containerNo: parsed.containerNo,
        ...who,
        ...(typeCode ? { typeCode } : {}),
        ...(line ? { line } : {}),
        condition,
        ...this.atTheGate(input),
        ...(note ? { note } : {}),
        photoRefs: (input.photoRefs ?? []).slice(0, 4),
      },
      now,
    );
    rows.push({ containerNo: parsed.containerNo, ...(typeCode ? { typeCode } : {}), ...(line ? { line } : {}), condition, ...(position ? { position } : {}), at, ...who, gatedInAt: at });
    this.said.set(entityId, rows);
    return this.registerOf(entityId, now);
  }

  /** GATE OUT. Only a box standing here can leave; what it is and whose it is are carried from its entry. */
  gateOut(entityId: string, rawNo: string, input: GateOutInput, by: YardHand, now = Date.now()): DepotRegister {
    this.require(entityId);
    const who = byOf(handOf(by));
    const containerNo = normaliseContainerNo(rawNo);
    const rows = [...(this.said.get(entityId) ?? [])];
    const standing = rows.find((r) => r.containerNo === containerNo);
    if (!standing) throw refused('NOT_FOUND', said('refuse.emptyDepot.notStanding', { containerNo }));
    const condition = this.conditionOf(input.condition);
    const note = words(input.note, 300);
    this.record(
      entityId,
      {
        dir: 'out',
        containerNo,
        ...who,
        ...(standing.typeCode ? { typeCode: standing.typeCode } : {}),
        ...(standing.line ? { line: standing.line } : {}),
        condition,
        ...this.atTheGate(input),
        ...(note ? { note } : {}),
        photoRefs: (input.photoRefs ?? []).slice(0, 4),
      },
      now,
    );
    this.said.set(
      entityId,
      rows.filter((r) => r.containerNo !== containerNo),
    );
    return this.registerOf(entityId, now);
  }

  private atTheGate(input: { truckPlate?: string; driverName?: string; party?: string; arrivalId?: string }): Pick<GateMove, 'truckPlate' | 'driverName' | 'party' | 'arrivalId'> {
    const truckPlate = words(input.truckPlate, 20)?.toUpperCase();
    const driverName = words(input.driverName, 80);
    const party = words(input.party, 120);
    return { ...(truckPlate ? { truckPlate } : {}), ...(driverName ? { driverName } : {}), ...(party ? { party } : {}), ...(input.arrivalId ? { arrivalId: input.arrivalId } : {}) };
  }

  private labelled<T extends { typeCode?: string }>(row: T): T & { typeLabel?: string } {
    const label = row.typeCode ? containerType(row.typeCode)?.label : undefined;
    return label ? { ...row, typeLabel: label } : row;
  }

  /** The months this yard has gate moves in, newest first. */
  private gateMonths(entityId: string): string[] {
    const prefix = `${entityId}|`;
    return [...this.gate.keys()]
      .filter((k) => k.startsWith(prefix))
      .map((k) => k.slice(prefix.length))
      .sort()
      .reverse();
  }

  /** ONE MONTH OF THE GATE BOOK, newest first — this month where none is asked for — and the months there are. */
  gateBook(entityId: string, month?: string, now = Date.now()): { month: string; months: string[]; moves: GateMove[] } {
    this.require(entityId);
    const want = month && /^\d{4}-\d{2}$/.test(month) ? month : new Date(now).toISOString().slice(0, 7);
    const moves = [...(this.gate.get(this.gateKey(entityId, want)) ?? [])].reverse().map((m) => this.labelled(m));
    return { month: want, months: this.gateMonths(entityId), moves };
  }

  /** Whether this yard's gate book cites a photograph: the citation is the permission to read it. */
  citesPhoto(entityId: string, mediaId: string): boolean {
    return this.gateMonths(entityId).some((m) => (this.gate.get(this.gateKey(entityId, m)) ?? []).some((move) => move.photoRefs.includes(mediaId)));
  }

  /** What is standing here, counted by type, line and state. Never one total across states. */
  private stockOf(rows: DepotBoxSaid[]): StockLine[] {
    const lines = new Map<string, StockLine>();
    for (const r of rows) {
      const key = `${r.typeCode ?? ''}|${(r.line ?? '').toLowerCase()}`;
      const line = lines.get(key) ?? this.labelled({ ...(r.typeCode ? { typeCode: r.typeCode } : {}), ...(r.line ? { line: r.line } : {}), sound: 0, damaged: 0, repair: 0, unstated: 0 });
      line[r.condition ?? 'unstated'] += 1;
      lines.set(key, line);
    }
    return [...lines.values()].sort((a, b) => `${a.typeCode ?? '~'} ${a.line ?? ''}`.localeCompare(`${b.typeCode ?? '~'} ${b.line ?? ''}`));
  }

  /**
   * THE REGISTER, with its two sources kept apart and a third thing a notebook cannot hold.
   *
   * `said` is the yard's claim. `derived` is ours and incomplete by construction — it only knows the legs
   * that came through us. `inbound` is the planning input: what is on its way here, whether a driver has
   * it yet, and whether there is anything in it.
   */
  /**
   * A VISITOR'S ACCOUNT. Any company but the yard itself; one per company, the newest replacing its own earlier one.
   * Refused for a yard that has taken itself off the list — there is no entry left to question.
   */
  visit(entityId: string, who: { id: string; name: string }, input: { found: string; note?: string }, now = Date.now()): DepotRegister {
    const depot = this.require(entityId);
    if (depot.closedAt) throw refused('INVALID_STATE', said('refuse.emptyDepot.yardIsClosed'));
    if (who.id === entityId) throw refused('FORBIDDEN', said('refuse.emptyDepot.yourOwnYard'));
    if (!(VISIT_FOUND as readonly string[]).includes(input.found)) throw refused('VALIDATION_FAILED', said('refuse.emptyDepot.sayWhatYouFound'));
    const rows = [...(this.visits.get(entityId) ?? [])].filter((v) => v.byId !== who.id);
    rows.push({
      byId: who.id,
      byName: who.name.slice(0, 120),
      found: input.found as VisitFound,
      ...(input.note?.trim() ? { note: input.note.trim().slice(0, 300) } : {}),
      at: new Date(now).toISOString(),
    });
    this.visits.set(entityId, rows);
    this.tellTheYard(depot, who.name, input.found as VisitFound);
    return this.registerOf(entityId, now);
  }

  /**
   * THE YARD IS TOLD (2026-12-02 — the owner: "fix the weaknesses as recommended"): an account it only finds by opening
   * its register is an account it answers a week late. One notice in the yard's bell, opening its Yard screen, where
   * the account stands with the button that answers it. Best effort: the account is on the entry either way.
   */
  private tellTheYard(depot: EmptyDepot, name: string, found: VisitFound): void {
    const yard = this.entities.find(depot.entityId);
    if (!yard?.did) return;
    void this.notifications
      ?.notify(yard.did, {
        kind: 'yard_account',
        ...noticeOf(said('emptyDepot.account.title', { name }), said(found === 'closed' ? 'emptyDepot.account.bodyClosed' : found === 'empties' ? 'emptyDepot.account.bodyEmpties' : 'emptyDepot.account.bodyNothing', { name, yard: depot.placeLabel })),
        link: '/?go=yard',
        data: { entityId: depot.entityId, found },
      })
      ?.catch(() => undefined);
  }

  /**
   * THE YARD'S LAST WORD: it holds empties, said again. Every account not yet answered is marked answered — kept, with
   * who answered and when — and the entry's status is the yard's own again.
   */
  confirm(entityId: string, by: YardHand, now = Date.now()): DepotRegister {
    const depot = this.require(entityId);
    if (depot.closedAt) throw refused('INVALID_STATE', said('refuse.emptyDepot.closedYardConfirms'));
    const hand = handOf(by);
    const staff = hand.byStaff ? { answeredByStaff: true as const } : {};
    const at = new Date(now).toISOString();
    depot.confirmedAt = at;
    depot.confirmedBy = hand.name;
    if (hand.byStaff) depot.confirmedByStaff = true;
    else delete depot.confirmedByStaff;
    this.depots.set(entityId, depot);
    const before = this.visits.get(entityId) ?? [];
    this.visits.set(
      entityId,
      before.map((v) => (v.answeredAt || !questions(v) ? v : { ...v, answeredAt: at, answeredBy: hand.name, ...staff })),
    );
    const fresh = before.filter((x) => !x.answeredAt && questions(x));
    if (fresh.length) this.answers.set(entityId, [...this.answersWithin(entityId, now), ...fresh.map(() => at)]);
    for (const v of fresh) this.tellTheVisitor(depot, v);
    return this.registerOf(entityId, now);
  }

  /**
   * …AND WHOEVER SAID IT IS TOLD THE YARD ANSWERED (2026-12-02): a fleet in the Fleet app's bell, a company in its
   * own. Best effort, like the yard's own notice.
   */
  private tellTheVisitor(depot: EmptyDepot, visit: DepotVisit): void {
    const fleet = visit.byId.startsWith('did:');
    const did = fleet ? visit.byId : this.entities.find(visit.byId)?.did;
    if (!did) return;
    void this.notifications
      ?.notify(did, {
        kind: 'yard_answered',
        ...noticeOf(said('emptyDepot.answered.title', { yard: depot.placeLabel }), said('emptyDepot.answered.body', { yard: depot.placeLabel })),
        link: fleet ? '/?go=sites' : '/?go=yard',
        data: { entityId: depot.entityId },
      })
      ?.catch(() => undefined);
  }

  /** The times this yard answered an account, no older than ANSWERS_SHOWN_DAYS at `now`. */
  private answersWithin(entityId: string, now: number): string[] {
    return (this.answers.get(entityId) ?? []).filter((at) => now - Date.parse(at) <= ANSWERS_SHOWN_DAYS * 86_400_000);
  }

  /** The accounts on a yard's entry, newest first, and what they make of its status. */
  private standingOf(depot: EmptyDepot, now: number): { status: DepotStatus; visits: DepotVisit[]; answered90: number } {
    const counts = (v: DepotVisit) => now - Date.parse(v.at) <= VISIT_COUNTS_DAYS * 86_400_000;
    const visits = [...(this.visits.get(depot.entityId) ?? [])].sort((a, b) => (a.at < b.at ? 1 : -1)).map((v) => (!v.answeredAt && !counts(v) ? { ...v, old: true } : v));
    const status: DepotStatus = visits.some((v) => questions(v) && !v.answeredAt && !v.old) ? 'questioned' : depot.confirmedAt ? 'confirmed' : 'stated';
    return { status, visits, answered90: this.answersWithin(depot.entityId, now).length };
  }

  registerOf(entityId: string, now = Date.now()): DepotRegister {
    const depot = this.require(entityId);
    const said = [...(this.said.get(entityId) ?? [])].sort((a, b) => (a.containerNo < b.containerNo ? -1 : 1)).map((r) => this.labelled(r));
    const months = this.gateMonths(entityId).slice(0, 2);
    const gate = months
      .flatMap((m) => [...(this.gate.get(this.gateKey(entityId, m)) ?? [])].reverse())
      .slice(0, GATE_SHOWN)
      .map((m) => this.labelled(m));
    const legs = this.boxes.atDepot(entityId);
    const derived = legs.filter((l) => l.state === 'arrived').map(({ containerNo, legCode, at, empty }) => ({ containerNo, legCode, ...(at ? { at } : {}), empty }));
    const inbound = legs.filter((l) => l.state !== 'arrived').map(({ containerNo, legCode, state, empty }) => ({ containerNo, legCode, state, empty }));
    const saidNos = new Set(said.map((r) => r.containerNo));
    return {
      entityId: depot.entityId,
      placeLabel: depot.placeLabel,
      country: depot.country,
      ...(depot.note ? { note: depot.note } : {}),
      closed: Boolean(depot.closedAt),
      said,
      derived,
      inbound,
      inBoth: derived.filter((d) => saidNos.has(d.containerNo)).length,
      stock: this.stockOf(said),
      gate,
      ...(this.profiles.get(entityId) ? { profile: this.profiles.get(entityId)! } : {}),
      ...(this.contacts.of(entityId) ? { contact: { ...this.contacts.of(entityId)!, basis: CONTACT_BASIS } } : {}),
      basis: DEPOT_BASIS,
      ...this.standingOf(depot, now),
      ...(depot.confirmedAt ? { confirmedAt: depot.confirmedAt, confirmedBy: depot.confirmedBy, ...(depot.confirmedByStaff ? { confirmedByStaff: true as const } : {}) } : {}),
    };
  }

  of(entityId: string): EmptyDepot | undefined {
    return this.depots.get(entityId);
  }

  private require(entityId: string): EmptyDepot {
    const depot = this.depots.get(entityId);
    if (!depot) throw refused('NOT_FOUND', said('refuse.emptyDepot.thatCompanyHasNotSaid'));
    return depot;
  }
}
