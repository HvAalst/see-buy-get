import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** A point on the map, as a company put its pin. */
export class GatePin {
  @ApiProperty() lat: number;
  @ApiProperty() lng: number;
}

/**
 * HOW TO REACH A COMPANY — written by them, published by them, never verified by us.
 *
 * One card per company rather than a field set copied into each directory: a telephone number kept twice
 * drifts, and the copy on the screen drifts silently. It rides on the public profile page, in the yard
 * finder and beside an agent in the clearance directory.
 */
export class ContactCardView {
  /** Who to ask for. A role or a name, whichever the company prefers. */
  @ApiPropertyOptional() contactName?: string;
  @ApiPropertyOptional() phone?: string;
  /** The gate and the office are usually different telephones. */
  @ApiPropertyOptional() phoneAlt?: string;
  /** Round 39 — the desk a held driver rings: only on the company's own reading of its card, never in a directory. */
  @ApiPropertyOptional() deskPhone?: string;
  @ApiPropertyOptional() email?: string;
  @ApiPropertyOptional() website?: string;
  /** Where the gate is, in the words a driver needs — not the registered address, which is a legal fact. */
  @ApiPropertyOptional() address?: string;
  /** 2026-12-29 — the gate on the map, where the company put its pin: the way to it opens in one tap. */
  @ApiPropertyOptional({ type: GatePin }) location?: GatePin;
  /** When somebody is there. The second question a haulier asks, after where. */
  @ApiPropertyOptional() hours?: string;
  /** The days visitors are received — `mon` … `sun` — and from when until when (`HH:MM`). Theirs to set. */
  @ApiPropertyOptional({ type: [String] }) visitDays?: string[];
  @ApiPropertyOptional() visitFrom?: string;
  @ApiPropertyOptional() visitTo?: string;
  /** A day of the week with hours of its own — `{ sat: { from: '09:00', to: '12:00' } }`. Theirs to set. */
  @ApiPropertyOptional({ type: Object }) visitHoursByDay?: Partial<Record<string, { from: string; to: string }>>;
  /** The dates it is closed — `{ date: 'YYYY-MM-DD', note?, from?, to? }`, shorter rather than closed where it has
   *  hours — and how many visitors it sees in an hour. Theirs to set. */
  @ApiPropertyOptional({ type: [Object] }) closedDates?: Array<{ date: string; note?: string; from?: string; to?: string }>;
  @ApiPropertyOptional() visitorsPerHour?: number;
  @ApiProperty() saidAt: string;
  /**
   * Who wrote it (2026-12-08, import-shown.ts): on the company's own screen only, and never a name of staff to the company.
   * Every directory, finder and public page reads the card with no person's name on it — `saidByStaff` says staff wrote it.
   */
  @ApiPropertyOptional() saidBy?: string;
  @ApiPropertyOptional() saidByStaff?: boolean;
  /** Said out loud on every screen that shows it: this is their claim and nobody checked it. */
  @ApiProperty() basis: string;
}

/**
 * Y4 — A YARD THAT WANTS TO BE FINDABLE, and what it says is standing in it.
 *
 * What is deliberately absent from every class here is a slot, a row, a tier and a stacking plan. Yard
 * management is mainly smart planning, and that planning needs the yard's geometry, the rules that bind a
 * slot to a box (a powered row for a reefer, segregation distances for dangerous goods, tier weights and
 * ground bearing) and the departure order. The first two are a model of somebody else's physical site
 * that we have never seen; the third we already hold, because the leg home is on the board.
 *
 * So: we record the position the yard WRITES, we never assign one, and we tell them what is arriving.
 */

/** One box the yard says is standing there. A claim — attributed, dated, and never checked. */
export class DepotBoxSaidView {
  @ApiProperty() containerNo: string;
  /**
   * THE YARD'S OWN WORDS for where it is: "C-12, third row". A label so a haulier can be told where to
   * drive, not a coordinate in a model we pretend to hold.
   */
  @ApiPropertyOptional() position?: string;
  @ApiPropertyOptional() note?: string;
  @ApiProperty() at: string;
  /** Who of the yard said it — absent where SeeBuyGet staff did (2026-12-08): the yard reads `byStaff` instead. */
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() byStaff?: boolean;
  /** The ISO 6346 size and type code, and how the standard's tables read it. */
  @ApiPropertyOptional() typeCode?: string;
  @ApiPropertyOptional() typeLabel?: string;
  /** Whose box it is, in the yard's words. */
  @ApiPropertyOptional() line?: string;
  @ApiPropertyOptional({ enum: ['sound', 'damaged', 'repair'] }) condition?: string;
  @ApiPropertyOptional() gatedInAt?: string;
}

/** One move through a yard's gate (2026-12-02). Written once, never changed. */
export class GateMoveView {
  @ApiProperty() id: string;
  @ApiProperty({ enum: ['in', 'out'] }) dir: string;
  @ApiProperty() containerNo: string;
  @ApiProperty() at: string;
  /** Who of the yard made the move — absent where SeeBuyGet staff did (2026-12-08): the yard reads `byStaff` instead. */
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() byStaff?: boolean;
  @ApiPropertyOptional() typeCode?: string;
  @ApiPropertyOptional() typeLabel?: string;
  @ApiPropertyOptional() line?: string;
  @ApiProperty({ enum: ['sound', 'damaged', 'repair'] }) condition: string;
  @ApiPropertyOptional() truckPlate?: string;
  @ApiPropertyOptional() driverName?: string;
  @ApiPropertyOptional() party?: string;
  @ApiPropertyOptional() note?: string;
  @ApiProperty({ type: [String] }) photoRefs: string[];
  /** The announced visit this move was made for, where it was made for one. */
  @ApiPropertyOptional() arrivalId?: string;
}

/** How many boxes of one type and line a yard says it holds, by the state it says they are in. Counts, never numbers. */
export class StockLineView {
  @ApiPropertyOptional() typeCode?: string;
  @ApiPropertyOptional() typeLabel?: string;
  @ApiPropertyOptional() line?: string;
  @ApiProperty() sound: number;
  @ApiProperty() damaged: number;
  @ApiProperty() repair: number;
  @ApiProperty() unstated: number;
}

/** What a yard says it offers (2026-12-02). Its own claims, selected from short lists and never checked. */
export class YardProfileView {
  @ApiProperty({ type: [String] }) lines: string[];
  @ApiProperty({ type: [String] }) services: string[];
  @ApiProperty({ type: [String] }) lifting: string[];
  @ApiProperty({ type: [String] }) trade: string[];
  @ApiProperty() saidAt: string;
  /** Who of the yard said it: for the yard itself and staff only, and never a name of staff to the yard (2026-12-08). */
  @ApiPropertyOptional() saidBy?: string;
  @ApiPropertyOptional() saidByStaff?: boolean;
}

/** A visit a haulier announced to a yard (2026-12-02): to collect or to return, with the truck and the time. */
export class DepotArrivalView {
  @ApiProperty() id: string;
  @ApiProperty() yardId: string;
  @ApiProperty() yardLabel: string;
  @ApiProperty() byId: string;
  @ApiProperty() byName: string;
  @ApiProperty({ enum: ['collect', 'return'] }) purpose: string;
  @ApiPropertyOptional() typeCode?: string;
  @ApiPropertyOptional() typeLabel?: string;
  /** The line's own reference, as the haulier typed it. Never checked. */
  @ApiPropertyOptional() releaseRef?: string;
  @ApiProperty() truckPlate: string;
  @ApiPropertyOptional() driverName?: string;
  @ApiProperty() at: string;
  @ApiPropertyOptional() note?: string;
  @ApiProperty({ enum: ['asked', 'accepted', 'declined', 'done', 'cancelled'] }) state: string;
  @ApiProperty() askedAt: string;
  @ApiPropertyOptional() answeredAt?: string;
  /** Who at the yard answered: for the yard and staff only, never the haulier, and never a name of staff to the yard (2026-12-08). */
  @ApiPropertyOptional() answeredBy?: string;
  @ApiPropertyOptional() answeredByStaff?: boolean;
  @ApiPropertyOptional() reason?: string;
  @ApiPropertyOptional() closedAt?: string;
  /** Asked or accepted, and its time more than a day behind. Worked out on the read. */
  @ApiPropertyOptional() missed?: boolean;
}

export class DepotArrivalList {
  @ApiProperty({ type: [DepotArrivalView] }) items: DepotArrivalView[];
}

/** One month of a yard's gate book. */
export class GateBookView {
  @ApiProperty() month: string;
  @ApiProperty({ type: [String] }) months: string[];
  @ApiProperty({ type: [GateMoveView] }) moves: GateMoveView[];
}

/** One leg that names this yard: arrived (so we derived a box here) or still on its way. */
export class DepotLegView {
  @ApiProperty() containerNo: string;
  @ApiProperty() legCode: string;
  @ApiProperty({ enum: ['posted', 'moving', 'arrived'] }) state: string;
  @ApiPropertyOptional() at?: string;
  /** Nothing in it. A yard plans differently for an empty than for a box that has to be stripped. */
  @ApiProperty() empty: boolean;
}

/** What somebody who drove to a yard found, beside the yard's own words (2026-12-02). */
export class DepotVisitView {
  @ApiProperty() byId: string;
  @ApiProperty() byName: string;
  @ApiProperty({ enum: ['nothing', 'closed', 'empties'] }) found: string;
  @ApiPropertyOptional() note?: string;
  @ApiProperty() at: string;
  @ApiPropertyOptional() answeredAt?: string;
  /** Who of the yard answered: for the yard itself and staff only, and never a name of staff to the yard (2026-12-08). */
  @ApiPropertyOptional() answeredBy?: string;
  @ApiPropertyOptional() answeredByStaff?: boolean;
  @ApiPropertyOptional() old?: boolean;
}

export class DepotRegisterView {
  @ApiProperty({ enum: ['stated', 'questioned', 'confirmed'] }) status: string;
  @ApiProperty({ type: [DepotVisitView] }) visits: DepotVisitView[];
  /** Accounts the yard answered in the last 90 days. A count, never a verdict. */
  @ApiProperty() answered90: number;
  @ApiPropertyOptional() confirmedAt?: string;
  @ApiPropertyOptional() confirmedBy?: string;
  @ApiPropertyOptional() confirmedByStaff?: boolean;
  @ApiProperty() entityId: string;
  @ApiProperty() placeLabel: string;
  @ApiProperty() country: string;
  @ApiPropertyOptional() note?: string;
  @ApiProperty() closed: boolean;
  /** What the yard SAYS is standing there. */
  @ApiProperty({ type: [DepotBoxSaidView] }) said: DepotBoxSaidView[];
  /** What we DERIVED — legs that ended here. Incomplete by construction: it knows only our own legs. */
  @ApiProperty({ type: [DepotLegView] }) derived: DepotLegView[];
  /** What is ON ITS WAY here. The one thing a gate man with a notebook cannot know. */
  @ApiProperty({ type: [DepotLegView] }) inbound: DepotLegView[];
  /** How many appear in both lists. A fact about two sources, never a merge of them. */
  @ApiProperty() inBoth: number;
  @ApiProperty({ type: [StockLineView] }) stock: StockLineView[];
  /** The latest moves through the gate, newest first. */
  @ApiProperty({ type: [GateMoveView] }) gate: GateMoveView[];
  @ApiPropertyOptional({ type: YardProfileView }) profile?: YardProfileView;
  /** How to reach the yard, written by the yard. Their own entry, on their own screen. */
  @ApiPropertyOptional({ type: ContactCardView }) contact?: ContactCardView;
  @ApiProperty() basis: string;
}

/** One yard in the finder. Counts travel; the numbers do not — see the service. */
export class DepotRow {
  @ApiProperty({ enum: ['stated', 'questioned', 'confirmed'] }) status: string;
  @ApiProperty({ type: [DepotVisitView] }) visits: DepotVisitView[];
  /** Accounts the yard answered in the last 90 days. A count, never a verdict. */
  @ApiProperty() answered90: number;
  @ApiProperty() entityId: string;
  @ApiProperty() placeLabel: string;
  @ApiProperty() country: string;
  @ApiPropertyOptional() note?: string;
  @ApiPropertyOptional() location?: Record<string, number>;
  @ApiProperty() saidAt: string;
  /**
   * Who listed it: for staff, and for the yard itself where its own person did (2026-12-08). Anybody else reads no name, only
   * `saidByStaff` where SeeBuyGet staff listed it for the yard.
   */
  @ApiPropertyOptional() saidBy?: string;
  @ApiPropertyOptional() saidByStaff?: boolean;
  /** The yard said again that it holds empties; who did, on the same terms as `saidBy`. */
  @ApiPropertyOptional() confirmedAt?: string;
  @ApiPropertyOptional() confirmedBy?: string;
  @ApiPropertyOptional() confirmedByStaff?: boolean;
  @ApiProperty() saidCount: number;
  @ApiProperty() derivedCount: number;
  @ApiProperty() inboundCount: number;
  @ApiProperty({ type: [StockLineView] }) stock: StockLineView[];
  @ApiPropertyOptional({ type: YardProfileView }) profile?: YardProfileView;
  /** HOW TO REACH THEM — the whole point of a finder, and the thing this one first shipped without. */
  @ApiPropertyOptional({ type: ContactCardView }) contact?: ContactCardView;
  @ApiProperty() basis: string;
}

export class DepotListResponse {
  @ApiProperty({ type: [DepotRow] }) items: DepotRow[];
  /** ALPHABETICAL, and said out loud — an ordering is a judgement, and this list makes none. */
  @ApiProperty() basis: string;
}
