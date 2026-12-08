import { Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { EntityService } from '../../foundation/entity/entity.service';
import { EmptyDepotService } from './empty-depot.service';
import { NotificationService } from './notification.service';
import { containerType } from './container-type';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';
import { handOf } from './hub-floor-shown';
import type { YardHand } from './yard-shown';

/**
 * 2026-12-02 — A PROFESSIONAL YARD, part 3: RELEASE AND VISIT (the owner: "professionalise the yard").
 *
 * The wasted morning at a depot is the truck that arrives for a box the yard cannot release, or arrives when the gate
 * is shut. So a haulier ANNOUNCES a visit before driving: to collect or to return, which kind of box or which release
 * reference, the truck, the driver and the time. The yard sees who is coming, accepts or declines, and its gate ticks
 * the visit off when the truck has been.
 *
 * WHAT IT IS NOT. Not a booking of a slot — we assign no time and no place, the yard only says yes or no to the time
 * the haulier named. Not a release order — the release reference is the line's own, typed by the haulier, and we check
 * nothing about it. And not custody: a visit ticked off moves no box; the gate book does that.
 */
export const ARRIVAL_PURPOSES = ['collect', 'return'] as const;
export type ArrivalPurpose = (typeof ARRIVAL_PURPOSES)[number];
/** `asked` → `accepted` | `declined`; `accepted` → `done`; the haulier may cancel what is not yet done or declined. */
export type ArrivalState = 'asked' | 'accepted' | 'declined' | 'done' | 'cancelled';
/** A visit may be announced this far ahead, and no further: beyond it nobody knows what the yard will hold. */
export const ARRIVAL_AHEAD_DAYS = 30;
/** A visit nobody ticked off is shown as missed once its time is this far behind. Worked out on the read. */
export const ARRIVAL_MISSED_HOURS = 24;

export interface DepotArrival {
  id: string;
  yardId: string;
  yardLabel: string;
  /** Who is coming: a company's id, or a fleet's own identity. Taken from the sign-in, never typed. */
  byId: string;
  byName: string;
  purpose: ArrivalPurpose;
  typeCode?: string;
  typeLabel?: string;
  /** The line's release or return reference, as the haulier typed it. Never checked by us. */
  releaseRef?: string;
  truckPlate: string;
  driverName?: string;
  /** When the haulier says the truck will be there. */
  at: string;
  note?: string;
  state: ArrivalState;
  askedAt: string;
  answeredAt?: string;
  answeredBy?: string;
  /** SeeBuyGet staff answered for the yard (2026-12-08): the name is staff's alone to read (yard-shown.ts). */
  answeredByStaff?: true;
  /** The yard's own words for a no. */
  reason?: string;
  closedAt?: string;
  /** Worked out on each read, never stored: accepted or asked, and its time long past. */
  missed?: boolean;
}

export interface ArrivalInput {
  purpose: string;
  typeCode?: string;
  releaseRef?: string;
  truckPlate: string;
  driverName?: string;
  at: string;
  note?: string;
}

const words = (raw: string | undefined, max: number): string | undefined => raw?.trim().slice(0, max) || undefined;

@Injectable()
export class DepotArrivalService {
  private readonly arrivals = new PersistentMap<string, DepotArrival>('empty-depot-arrivals');
  private readonly ofYard = this.arrivals.indexBy('yard', (a) => a.yardId);
  private readonly ofWho = this.arrivals.indexBy('who', (a) => a.byId);

  constructor(
    private readonly depots: EmptyDepotService,
    private readonly entities: EntityService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /**
   * A HAULIER ANNOUNCES A VISIT. Everything that can say no comes before anything is written: a yard off the list, the
   * yard announcing to itself, an unknown purpose or type, no truck, and a time that is no time, is past, or is too far ahead.
   */
  announce(yardId: string, who: { id: string; name: string }, input: ArrivalInput, now = Date.now()): DepotArrival {
    const depot = this.depots.of(yardId);
    if (!depot) throw refused('NOT_FOUND', said('refuse.emptyDepot.thatCompanyHasNotSaid'));
    if (depot.closedAt) throw refused('INVALID_STATE', said('refuse.emptyDepot.yardIsClosed'));
    if (who.id === yardId) throw refused('FORBIDDEN', said('refuse.depotArrival.yourOwnYard'));
    if (!(ARRIVAL_PURPOSES as readonly string[]).includes(input.purpose)) throw refused('VALIDATION_FAILED', said('refuse.depotArrival.sayWhy'));
    const typeCode = input.typeCode?.trim().toUpperCase() || undefined;
    if (typeCode && !containerType(typeCode)) throw refused('VALIDATION_FAILED', said('refuse.emptyDepot.unknownBoxType', { code: typeCode }));
    const truckPlate = words(input.truckPlate, 20)?.toUpperCase();
    if (!truckPlate) throw refused('FIELD_REQUIRED', said('refuse.depotArrival.giveTheTruck'), { field: 'truckPlate' });
    const when = Date.parse(input.at ?? '');
    if (!Number.isFinite(when)) throw refused('FIELD_REQUIRED', said('refuse.depotArrival.sayWhen'), { field: 'at' });
    if (when < now) throw refused('VALIDATION_FAILED', said('refuse.depotArrival.timeIsPast'), { field: 'at' });
    if (when > now + ARRIVAL_AHEAD_DAYS * 86_400_000) throw refused('VALIDATION_FAILED', said('refuse.depotArrival.tooFarAhead', { days: ARRIVAL_AHEAD_DAYS }), { field: 'at' });

    const releaseRef = words(input.releaseRef, 40);
    const driverName = words(input.driverName, 80);
    const note = words(input.note, 300);
    const arrival: DepotArrival = {
      id: `arr_${randomUUID()}`,
      yardId,
      yardLabel: depot.placeLabel,
      byId: who.id,
      byName: who.name.slice(0, 120),
      purpose: input.purpose as ArrivalPurpose,
      ...(typeCode ? { typeCode } : {}),
      ...(releaseRef ? { releaseRef } : {}),
      truckPlate,
      ...(driverName ? { driverName } : {}),
      at: new Date(when).toISOString(),
      ...(note ? { note } : {}),
      state: 'asked',
      askedAt: new Date(now).toISOString(),
    };
    this.arrivals.set(arrival.id, arrival);
    this.tell(this.entities.find(yardId)?.did, 'yard_arrival', 'depotArrival.asked', arrival, '/?go=yard');
    return this.read(arrival, now);
  }

  /** THE YARD ANSWERS, once: yes, or no with its reason if it gives one. */
  answer(yardId: string, id: string, input: { accept: boolean; reason?: string }, by: YardHand, now = Date.now()): DepotArrival {
    const arrival = this.ofThisYard(yardId, id);
    if (arrival.state !== 'asked') throw refused('INVALID_STATE', said('refuse.depotArrival.alreadyAnswered'));
    const reason = input.accept ? undefined : words(input.reason, 200);
    const at = new Date(now).toISOString();
    const hand = handOf(by);
    const next: DepotArrival = {
      ...arrival,
      state: input.accept ? 'accepted' : 'declined',
      answeredAt: at,
      answeredBy: hand.name,
      ...(hand.byStaff ? { answeredByStaff: true as const } : {}),
      ...(reason ? { reason } : {}),
      ...(input.accept ? {} : { closedAt: at }),
    };
    this.arrivals.set(id, next);
    const fleet = arrival.byId.startsWith('did:');
    this.tell(fleet ? arrival.byId : this.entities.find(arrival.byId)?.did, 'yard_arrival_answered', input.accept ? 'depotArrival.accepted' : 'depotArrival.declined', next, fleet ? '/?go=sites' : '/?go=yard');
    return this.read(next, now);
  }

  /** THE GATE TICKS IT OFF: the truck has been. Only a visit the yard accepted. It moves no box — the gate book does. */
  done(yardId: string, id: string, now = Date.now()): DepotArrival {
    const arrival = this.ofThisYard(yardId, id);
    if (arrival.state !== 'accepted') throw refused('INVALID_STATE', said('refuse.depotArrival.notAccepted'));
    const next: DepotArrival = { ...arrival, state: 'done', closedAt: new Date(now).toISOString() };
    this.arrivals.set(id, next);
    return this.read(next, now);
  }

  /**
   * BEFORE A GATE MOVE IS MADE FOR A VISIT (2026-12-02 — the owner: "fix them all as recommended"): it is this yard's,
   * and the yard accepted it. Asked before the move is written, so a move never stands in the book for a visit that
   * could not be ticked off.
   */
  requireAccepted(yardId: string, id: string): void {
    if (this.ofThisYard(yardId, id).state !== 'accepted') throw refused('INVALID_STATE', said('refuse.depotArrival.notAccepted'));
  }

  /** THE HAULIER CALLS IT OFF: its own visit, while it is still ahead. The yard is told. */
  cancel(id: string, byId: string, now = Date.now()): DepotArrival {
    const arrival = this.arrivals.get(id);
    // Somebody else's visit is not found, rather than forbidden: the answer must not confirm it exists.
    if (!arrival || arrival.byId !== byId) throw refused('NOT_FOUND', said('refuse.depotArrival.noSuchVisit'));
    if (arrival.state !== 'asked' && arrival.state !== 'accepted') throw refused('INVALID_STATE', said('refuse.depotArrival.cannotCancel'));
    const next: DepotArrival = { ...arrival, state: 'cancelled', closedAt: new Date(now).toISOString() };
    this.arrivals.set(id, next);
    this.tell(this.entities.find(arrival.yardId)?.did, 'yard_arrival', 'depotArrival.cancelled', next, '/?go=yard');
    return this.read(next, now);
  }

  /** The yard's own list: what is still ahead first, soonest first; then what is over, newest first. */
  forYard(yardId: string, now = Date.now()): DepotArrival[] {
    return this.sorted(this.ofYard.of(yardId), now);
  }

  /** What one company or fleet has announced, anywhere. */
  forWho(byId: string, now = Date.now()): DepotArrival[] {
    return this.sorted(this.ofWho.of(byId), now);
  }

  private sorted(rows: DepotArrival[], now: number): DepotArrival[] {
    const read = rows.map((a) => this.read(a, now));
    const open = (a: DepotArrival) => (a.state === 'asked' || a.state === 'accepted') && !a.missed;
    return [...read.filter(open).sort((a, b) => (a.at < b.at ? -1 : 1)), ...read.filter((a) => !open(a)).sort((a, b) => (a.at < b.at ? 1 : -1))];
  }

  private ofThisYard(yardId: string, id: string): DepotArrival {
    const arrival = this.arrivals.get(id);
    if (!arrival || arrival.yardId !== yardId) throw refused('NOT_FOUND', said('refuse.depotArrival.noSuchVisit'));
    return arrival;
  }

  /** As a reader gets it: the type read out of the standard's tables, and `missed` worked out from the clock. */
  private read(a: DepotArrival, now: number): DepotArrival {
    const label = a.typeCode ? containerType(a.typeCode)?.label : undefined;
    const missed = (a.state === 'asked' || a.state === 'accepted') && now - Date.parse(a.at) > ARRIVAL_MISSED_HOURS * 3_600_000;
    return { ...a, ...(label ? { typeLabel: label } : {}), ...(missed ? { missed: true } : {}) };
  }

  /** One notice in a bell. Best effort: the visit is on both lists either way. */
  private tell(did: string | undefined, kind: 'yard_arrival' | 'yard_arrival_answered', words: string, a: DepotArrival, link: string): void {
    if (!did) return;
    const vars = { name: a.byName, yard: a.yardLabel, plate: a.truckPlate, d: a.at.slice(0, 10) };
    void this.notifications
      ?.notify(did, { kind, ...noticeOf(said(`${words}.title` as never, vars), said(`${words}.body` as never, vars)), link, data: { arrivalId: a.id, entityId: a.yardId } })
      ?.catch(() => undefined);
  }
}
