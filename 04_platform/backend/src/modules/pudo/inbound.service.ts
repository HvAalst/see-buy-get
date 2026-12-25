import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { EntityService } from '../../foundation/entity/entity.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { ConsignmentNoteService } from './consignment-note.service';
import { DispatchService, FREIGHT_CLAIM_WINDOW_DAYS, LATE_GRACE_MIN } from './dispatch.service';
import type { Freight } from './dispatch.types';
import { clockAt, zoneName } from './fleet-clock';
import { hubClockOf } from './hub-clock';
import { INBOUND_CLOSINGS, type InboundAbroad, type InboundClosed, type InboundClosingHow, type InboundDue, type InboundRow, type InboundView, type ReceivingPointNamed, type ReceivingPointView } from './inbound.types';
import { ImportService } from './import.service';
import { incotermEntry } from '../../foundation/incoterms/catalogue';
import { NoteArchiveService } from './note-archive.service';
import { consigneeDocId } from './note-archive.types';
import { NotificationService } from './notification.service';
import { ownPackingListOf } from './own-packing-list';
import { exceptionViewsOf, stillExpectedOf } from './receiving';
import { day, noticeOf, number, said, type Said } from './notice-words/say';
import { Site, SiteService } from './site.service';
import { earliestToday } from './receiving-door';
import { refused } from './notice-words/refuse';

/** How long a load that has arrived, or was withdrawn, stays on the list after its day: a fortnight. */
const DONE_SHOWN_MS = 14 * 86_400_000;

/** What happened to a load coming in, for the receiver's bell — said by its own number where it has one. */
const STEP_EVENTS: ReadonlyArray<[string, 'picked_up' | 'delivered' | 'not_delivered' | 'withdrawn']> = [
  [GlosEvent.Pudo.FreightPickedUp, 'picked_up'],
  [GlosEvent.Pudo.FreightDelivered, 'delivered'],
  [GlosEvent.Pudo.FreightDeliveryFailed, 'not_delivered'],
  [GlosEvent.Pudo.FreightCancelled, 'withdrawn'],
];

/**
 * What a receiver closed of a load: its own record, kept beside the note and never on it (D4 — it points at the note).
 * The note says what was found at the handover, and that does not change.
 */
interface InboundClosing extends InboundClosed {
  freightId: string;
  entityId: string;
  byDid?: string;
}

/**
 * INBOUND SUPPLY, READING A (assessment.html D1–D14; the user, 2026-10-25: "Yes, A then B") — what is coming in to a
 * business at its own receiving points, and its bell told as it moves: addressed to it, on its way, delivered, not
 * delivered, withdrawn. The receiver sees the logistics half only (inbound.types.ts).
 *
 * THE RECEIVING MOMENT (D9): what the receiver found at the handover — short, over, damaged, wrong — is written on the
 * note beside its name (DispatchService.deliverFreight); what did not come, or came and is not the goods, stays here as
 * expected until the receiver closes it. ITS CLOCK (D10): when a load is expected, and whether it is late, is read on
 * the receiving place's own clock — not the carrier's, and not the supplier's.
 */
@Injectable()
export class InboundService implements OnModuleInit {
  private readonly logger = new Logger(InboundService.name);
  private readonly closings = new PersistentMap<string, InboundClosing>('inbound-closings');

  constructor(
    private readonly dispatch: DispatchService,
    private readonly sites: SiteService,
    private readonly entities: EntityService,
    private readonly notes: ConsignmentNoteService,
    @Optional() private readonly events?: EventBus,
    @Optional() private readonly notifications?: NotificationService,
    // The receiver's copy of each note (the user, 2026-10-26: "Its copy, no carriage price"): where it is kept.
    @Optional() private readonly archive?: NoteArchiveService,
    // D13 — what customs did with an import its loads carry, as its clearing agent recorded it.
    @Optional() private readonly imports?: ImportService,
  ) {}

  onModuleInit(): void {
    this.events?.subscribe<{ freightId?: string }>(GlosEvent.Pudo.InboundAddressed, (e) => this.tell(e.payload?.freightId, 'addressed'));
    for (const [type, step] of STEP_EVENTS) this.events?.subscribe<{ freightId?: string }>(type, (e) => this.tell(e.payload?.freightId, step));
  }

  /** This business's receiving points, alphabetical. */
  points(entityId: string): ReceivingPointView[] {
    return this.sites.receivingPoints(entityId).map(pointOf);
  }

  /** What a "deliver to" code names, for a supplier about to send there: the business, the place and the hours it receives goods there, nothing more. */
  named(code: string): ReceivingPointNamed | undefined {
    const site = this.sites.byReceivingCode(code);
    const entity = site ? this.entities.find(site.entityId) : undefined;
    return site && entity ? { name: entity.name, siteName: site.name, location: { lat: site.location.lat, lng: site.location.lng }, ...(site.receivingHours ? { receivingHours: site.receivingHours.hours } : {}), ...closedDaysShown(site) } : undefined;
  }

  /**
   * 2026-12-25 — A RECEIVING POINT CHANGED WHEN IT TAKES GOODS: every load already booked for a day it now keeps closed is told to
   * its sender at once (the weakness: the sender only learned of it when the carrier planned that day). How many there are.
   */
  doorChanged(siteId: string): number {
    return this.dispatch.tellDoorClosed(siteId);
  }

  /**
   * WHAT IS COMING IN to this business: every load addressed to one of its receiving points that is still on its way or
   * waiting for a carrier — or delivered with something still expected of it — the soonest first; and then what arrived,
   * failed or was withdrawn in the last fortnight.
   */
  comingTo(entityId: string, now: number = Date.now()): InboundView {
    const mine = this.dispatch.listFreight().filter((f) => f.receiver?.entityId === entityId);
    const waiting = (f: Freight) => !isDone(f) || this.stillExpected(f) > 0;
    const open = mine.filter(waiting).sort((a, b) => whenOf(a).localeCompare(whenOf(b)));
    const done = mine.filter((f) => !waiting(f) && now - Date.parse(doneAt(f)) <= DONE_SHOWN_MS).sort((a, b) => doneAt(b).localeCompare(doneAt(a)));
    return { points: this.points(entityId), items: [...open, ...done].slice(0, 200).map((f) => this.rowOf(f, now)) };
  }

  /**
   * One load as its receiver sees it: the tracking link's view, its own number, the place, who it is from — what was found
   * at the handover and what is still expected of it, and when it is expected on the place's own clock.
   */
  rowOf(f: Freight, now: number = Date.now()): InboundRow {
    // The carrier's reading of when and whether late is the tracking link's; the receiver's row reads the place's (D10).
    const { late, expectedAbout, ...track } = this.notes.trackView(f, now);
    const due = this.dueOf(f, now);
    const exceptions = exceptionViewsOf(f);
    const closing = this.closings.get(f.freightId);
    return {
      ...track,
      ...(due ? { due } : { ...(late ? { late } : {}), ...(expectedAbout ? { expectedAbout } : {}) }),
      freightId: f.freightId,
      ...(f.trackingKey ? { trackingKey: f.trackingKey } : {}),
      ...(f.receiverRef ? { reference: f.receiverRef } : {}),
      site: { siteId: f.receiver!.siteId, name: f.receiver!.siteName },
      from: this.fromOf(f),
      ...(f.packages ? { packages: f.packages } : {}),
      ...(f.packaging ? { packaging: f.packaging } : {}),
      ...(f.ownPackingList ? { ownPackingList: ownPackingListOf(f) } : {}),
      ...(exceptions.length ? { exceptions, stillExpected: closing ? 0 : stillExpectedOf(exceptions) } : {}),
      ...(closing ? { closed: { how: closing.how, ...(closing.note ? { note: closing.note } : {}), at: closing.at, by: closing.by } } : {}),
      ...this.copyAndClaimOf(f, now),
      ...this.abroadOf(f, track),
    };
  }

  /**
   * D13 — GOODS FROM ABROAD: whether they have cleared, from what the note rests on — customs letting an import go or
   * holding it, as its agent recorded; a hold on the way or a border post, as its driver said; a leg under bond — and who
   * clears them in under the agreed term. Nothing more is computed (the user, 2026-10-26). Delivered, only what was
   * recorded is said: a driver who never said "cleared" does not leave goods that came reading as still at the border.
   */
  private abroadOf(f: Freight, track: { passages?: Array<{ kind: string; post?: string; at: string }>; heldOnTheWay?: { since: string } }): { abroad?: InboundAbroad } {
    const imp = f.externalOrderId ? this.imports?.customsOnNote(f.externalOrderId) : null;
    const from = imp && imp.originCountry !== imp.destCountry ? imp.originCountry : f.pickupCountry && f.destCountry && f.pickupCountry !== f.destCountry ? f.pickupCountry : undefined;
    if (!from) return {};
    const term = f.incoterm ? incotermEntry(f.incoterm) : undefined;
    const abroadAs = (state: InboundAbroad['state'], at?: string, where?: string): { abroad: InboundAbroad } => ({
      abroad: { from, state, ...(at ? { at } : {}), ...(where ? { where } : {}), ...(term ? { clearsIn: term.importClearance === 'buyer' ? 'receiver' : 'supplier' } : {}) },
    });
    if (imp?.releasedAt) return abroadAs('cleared', imp.releasedAt, imp.port);
    if (imp?.held) return abroadAs('held', imp.held.since, imp.port);
    const border = [...(track.passages ?? [])].reverse().find((p) => p.kind === 'at_border' || p.kind === 'cleared_border');
    if (border?.kind === 'cleared_border') return abroadAs('cleared', border.at, border.post);
    if (f.status === 'delivered' || f.status === 'refused' || f.status === 'cancelled') return {};
    if (track.heldOnTheWay) return abroadAs('held', track.heldOnTheWay.since);
    if (border?.kind === 'at_border') return abroadAs('at_border', border.at, border.post);
    if (f.bonded) return abroadAs('under_bond');
    return abroadAs('not_yet');
  }

  /**
   * ITS COPY OF THE NOTE, AND WHO CLAIMS: the receiver's copy once one is frozen; the term, and — delivered — whether the
   * loss on the road is the receiver's to claim or its supplier's (CL1: the term says; with none, the sender's); and the
   * claim on it, where there is one, without money.
   */
  private copyAndClaimOf(f: Freight, now: number): Pick<InboundRow, 'noteId' | 'incoterm' | 'claimant' | 'canClaim' | 'claim'> {
    const receiverDid = f.receiver ? this.entities.find(f.receiver.entityId)?.did : undefined;
    const noteId = receiverDid && this.archive?.hasFor(consigneeDocId(f.freightId), receiverDid) ? consigneeDocId(f.freightId) : undefined;
    const delivered = f.status === 'delivered';
    const claimant = delivered ? this.dispatch.claimantOf(f).party : undefined;
    const within = f.deliveredAt ? now - Date.parse(f.deliveredAt) <= FREIGHT_CLAIM_WINDOW_DAYS * 86_400_000 : false;
    const c = f.claim;
    return {
      ...(noteId ? { noteId } : {}),
      ...(f.incoterm ? { incoterm: f.incoterm } : {}),
      ...(claimant ? { claimant, canClaim: claimant === 'receiver' && !c && within } : {}),
      ...(c ? { claim: { kind: c.kind, state: c.state, raisedAt: c.raisedAt, by: receiverDid && c.raisedBy === receiverDid ? ('receiver' as const) : ('sender' as const), ...(c.decision ? { decision: c.decision } : {}), ...(c.note ? { note: c.note } : {}), ...(c.decidedAt ? { decidedAt: c.decidedAt } : {}) } } : {}),
    };
  }

  /**
   * D9 — CLOSE WHAT IS STILL EXPECTED of a delivered load: it came after all, or it is not coming. Once, by one of the
   * receiver's people (a viewer reads it), and only where something is still expected. Its own record: the note is not
   * touched — it says what was found at the handover. Its own system hears it (inbound.closed); its supplier is not told —
   * each sees its own (D7), and the shortfall itself is on the supplier's note.
   */
  close(entityId: string, freightId: string, input: { how: InboundClosingHow; note?: string }, by: { name: string; did?: string }, now: number = Date.now()): InboundRow {
    const f = this.mineOrNone(entityId, freightId);
    if (!INBOUND_CLOSINGS.includes(input.how)) throw refused('INVALID_INPUT', said('refuse.inbound.sayWhetherItCameAfter'), { field: 'how' });
    const already = this.closings.get(freightId);
    if (already) throw refused('INVALID_STATE', said('refuse.inbound.closedThisOnItIs', { by: already.by, closedOn: day(already.at.slice(0, 10), already.at.slice(0, 10)) }));
    if (f.status !== 'delivered' || stillExpectedOf(f.proofOfDelivery?.exceptions) === 0) throw refused('INVALID_STATE', said('refuse.inbound.nothingOfThisLoadIs'));
    const note = input.note?.trim();
    this.closings.set(freightId, { freightId, entityId, how: input.how, ...(note ? { note: note.slice(0, 300) } : {}), at: new Date(now).toISOString(), by: by.name, ...(by.did ? { byDid: by.did } : {}) });
    void this.events?.publish(GlosEvent.Pudo.InboundClosed, { freightId, entityId, how: input.how }, { source: 'pudo' }).catch(() => undefined);
    return this.rowOf(f, now);
  }

  /** A load coming in to this business — or, for anybody else's, told it is not there. */
  private mineOrNone(entityId: string, freightId: string): Freight {
    let f: Freight | undefined;
    try {
      f = this.dispatch.requireFreightPublic(freightId);
    } catch {
      f = undefined;
    }
    if (!f || f.receiver?.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.inbound.nothingOfThatIsComing'));
    return f;
  }

  /** Packages still expected of a delivered load: short, and not the goods — until the receiver closes them. */
  private stillExpected(f: Freight): number {
    return f.status !== 'delivered' || this.closings.has(f.freightId) ? 0 : stillExpectedOf(f.proofOfDelivery?.exceptions);
  }

  /**
   * D10 — WHEN, ON THE PLACE'S OWN CLOCK: the day it is expected there and, once it is on the road, about when; and
   * whether that has passed there. The day an order was placed for is that day at the place; a load from the board has
   * a day once something says when it reaches the door. One clock per answer: the place's, read at one `now`.
   */
  private dueOf(f: Freight, now: number): InboundDue | undefined {
    if (isDone(f)) return undefined;
    const zone = this.placeZoneOf(f, now);
    if (!zone) return undefined;
    const at = this.dispatch.expectedAtOf(f, now);
    const day = f.deliverOn ?? (at !== undefined ? clockAt(at, zone).day : undefined);
    if (!day) return undefined;
    const today = clockAt(now, zone).day;
    const late = today > day ? 'day' : at !== undefined && now > at + LATE_GRACE_MIN * 60_000 ? 'hour' : undefined;
    return { zone, zoneName: zoneName(zone, now), day, ...(at !== undefined ? { about: clockAt(at, zone).clock } : {}), today: day === today, ...(late ? { late } : {}) };
  }

  /**
   * The receiving place's clock: that of the country the load goes to, as its note says — else its receiver's — where that
   * country keeps one clock. 2026-12-10 — in a country of several, the drop point's own pin says which, as a hub's pin does
   * (hub-clock.ts: the nearest place of a clock, clearly nearer than any other clock's); where it cannot, nothing is guessed.
   */
  private placeZoneOf(f: Freight, now: number): string | undefined {
    const country = f.destCountry ?? (f.receiver ? this.entities.find(f.receiver.entityId)?.jurisdiction : undefined);
    return hubClockOf(country, f.destLocation, now);
  }

  /** Who a load is from: the client a forwarder sent it for, else the business that posted it, else where it is collected. */
  private fromOf(f: Freight): string {
    if (f.onBehalfOf?.name) return f.onBehalfOf.name;
    const poster = f.postedByDid ? this.entities.byDid(f.postedByDid) : undefined;
    return poster?.name ?? f.pickupLabel;
  }

  /** The receiver's bell, as the load moves — by the receiver's own number for it where it has one. */
  private async tell(freightId: string | undefined, step: 'addressed' | 'picked_up' | 'delivered' | 'not_delivered' | 'withdrawn'): Promise<void> {
    if (!freightId || !this.notifications) return;
    let f: Freight;
    try {
      f = this.dispatch.requireFreightPublic(freightId);
    } catch {
      return;
    }
    const receiver = f.receiver ? this.entities.find(f.receiver.entityId) : undefined;
    if (!f.receiver || !receiver) return;
    const what = f.receiverRef ? said('inbound.what.order', { ref: f.receiverRef }) : said('inbound.what.load', { code: f.code });
    const from = this.fromOf(f);
    const packages = f.packages ? said('inbound.packages', { n: f.packages }) : '';
    // D9 — what was found at the handover, and what stays expected of it.
    const found = f.proofOfDelivery?.exceptions?.length ? f.proofOfDelivery.exceptions : undefined;
    const still = stillExpectedOf(found);
    const foundLine = found
      ? said('inbound.foundLine', {
          name: f.proofOfDelivery?.receiverName ?? said('inbound.they'),
          list: foundSaid(found),
          still: still ? said('inbound.still', { n: still }) : '',
        })
      : '';
    const lines: Record<typeof step, ReturnType<typeof noticeOf>> = {
      addressed: noticeOf(
        said('inbound.addressed.title', { what, from }),
        said('inbound.addressed.body', { packages, kg: number(f.weightKg.toLocaleString('en-GB'), f.weightKg), site: f.receiver.siteName }),
      ),
      picked_up: noticeOf(said('inbound.pickedUp.title', { what }), said('inbound.pickedUp.body', { from, site: f.receiver.siteName })),
      delivered: noticeOf(
        said(found ? 'inbound.delivered.titleFound' : 'inbound.delivered.title', { what }),
        said('inbound.delivered.body', {
          site: f.receiver.siteName,
          by: f.proofOfDelivery?.receiverName ? said('inbound.delivered.by', { name: f.proofOfDelivery.receiverName }) : '',
          found: foundLine,
        }),
      ),
      not_delivered: noticeOf(said('inbound.notDelivered.title', { what }), said('inbound.notDelivered.body', { site: f.receiver.siteName, from })),
      withdrawn: noticeOf(said('inbound.withdrawn.title', { what }), said('inbound.withdrawn.body', { from, site: f.receiver.siteName })),
    };
    try {
      await this.notifications.notify(receiver.did, { kind: 'inbound', ...lines[step], link: '/?go=inbound', tag: `inbound:${f.freightId}`, data: { freightId: f.freightId, step } });
    } catch (err) {
      this.logger.warn(`inbound notice failed for ${f.freightId}: ${(err as Error).message}`);
    }
  }
}

/** What the receiver found, as phrases: the same words as `exceptionsInWords` (receiving.ts), joined by ", ". */
function foundSaid(list: ReadonlyArray<{ kind: 'short' | 'over' | 'damaged' | 'wrong' | 'refused'; count: number }>): Said {
  const each = list.map((e) => said(`inbound.found.${e.kind}` as const, { n: e.count }));
  return each.slice(1).reduce((head, next) => said('inbound.found.join', { head, next }), each[0]);
}

function pointOf(site: Site): ReceivingPointView {
  return { siteId: site.siteId, name: site.name, location: { lat: site.location.lat, lng: site.location.lng }, code: site.receiving!.code, since: site.receiving!.since, by: site.receiving!.by, ...(site.receivingHours ? { receivingHours: site.receivingHours.hours } : {}), ...closedDaysShown(site) };
}

/** The single days a place keeps closed that are still to come: what its own people, and whoever holds its code, are shown. */
function closedDaysShown(site: Site, now = Date.now()): { closedDays?: string[] } {
  const days = (site.receivingClosedDays?.days ?? []).filter((d) => d >= earliestToday(now));
  return days.length ? { closedDays: days } : {};
}

function isDone(f: Freight): boolean {
  return f.status === 'delivered' || f.status === 'refused' || f.status === 'cancelled';
}

/** When a load still coming is expected to move: its day under a contract, its pickup date, or when it was posted. */
function whenOf(f: Freight): string {
  return f.deliverOn ?? f.scheduledPickupAt ?? f.createdAt;
}

function doneAt(f: Freight): string {
  return f.deliveredAt ?? f.cancellation?.at ?? f.createdAt;
}
